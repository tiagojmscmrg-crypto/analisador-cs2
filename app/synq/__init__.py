"""SYNQ — adaptadores de dados da Central pessoal (primeira fatia da integração do protótipo SYNQ 2.2C-4).

A interface (web/synq_central.js) não lê tabelas do analisador: recebe daqui um contrato estável.

Identificadores estáveis
- partida: número `k` do índice do aplicativo (o mesmo do Replay: rp_<k>.json / deb_<k>.json).
- jogador: SteamID64 (coluna `steamid` da tabela `placar` de cada partida). Nunca o nome visível nem a posição na
  lista. O nome só serve para ligar os eventos `kills_all` (que guardam nomes) ao SteamID dentro da MESMA partida;
  nomes repetidos numa partida tornam o jogador "ambíguo" e os eventos dele não são contados.
- equipe: `meu` / `adversario`, relativa ao dono dos dados (coluna `time` da tabela `placar`, ou o foco da partida);
  None quando não há como saber. Equipe desconhecida nunca é tratada como adversário.
- Cobertura: quando os eventos não podem ser atribuídos ao SteamID (nome repetido, SteamID vazio/repetido, tabela
  kills_all ausente), lado/resultado/plant são mantidos, mas abates/mortes ficam None com o motivo em `cobertura`;
  os indicadores trazem `indisponivel` e esses rounds não entram em denominadores, casos nem médias.
- Troca: a Central não tem regra própria nem de confiabilidade. Ela lê o contrato compartilhado (correcoes.corrige_troca
  → estat.trocas.classifica e estat.trocas.verificavel, janela estatística fixa de 5 s) sobre uma cópia da tabela
  kills_all da partida e só traduz `troca_verificavel` em `troca_estado`: `houve` (trocada, comprovado),
  `vingada_sem_par` (o assassino foi abatido na janela, mas a troca foi contada para outra morte: não é sinal de falta
  de apoio), `nao_houve` (comprovadamente não trocada), `nao_aplicavel` (team kill, suicídio, mundo com evidência
  explícita ou evento pós-round) e `incerto` (depende do que a fonte não registra: ordem, identidade, equipe ou tempo;
  motivos em `troca_motivos`). A marca estatística histórica (placar, totais) fica em `troca_estatistica`. Em `houve`,
  `troca.autoria` separa quem vingou: `colega_vivo`, `auto_vinganca_postuma` (a própria vítima, depois de morta),
  `colega_ja_morto` (abate póstumo de colega) e `incerta` (não dá para afirmar se o autor já estava morto).
- round: número `r` da demo. Lado por round: o lado do time do dono (`rounds_deb.lado`), invertido para o adversário.

Precisão e relógio
- Tempos saem em segundos desde o início do round (fim do freeze), com a precisão original da demo. A tela arredonda
  só na exibição.
- `plant.estado`: `registrado` (há horário), `incerto` (o round terminou por bomba mas o horário não foi gravado),
  `nao_houve`. Resultado ausente (`resultado: null`) é outra coisa: o round não tem vencedor gravado.

Exemplos e demos profissionais nunca entram nas somas pessoais.
"""
import os
from math import isclose

from .. import fato_troca as _ft
from ..correcoes import corrige_troca, fora_do_round, identidade, rodada, tempo
from ..estat import ids as _ids
from ..estat.trocas import JANELA_ESTATISTICA

ORIGEM = dict(
    placar='tabela placar da partida (SteamID, nome, equipe)',
    rounds='tabela rounds_deb (lado e resultado do time do dono, plant, fim do round)',
    abates='tabela kills_all (abates válidos, autor e vítima por nome, tempo em segundos)',
)
JANELA_TROCA = JANELA_ESTATISTICA   # s; só exibição: a regra é a canônica (estat.trocas.classifica)
AUTORIA_TROCA = ('colega_vivo', 'auto_vinganca_postuma', 'colega_ja_morto', 'incerta')
RECUO_REPLAY = 5.0   # s; aplicado UMA vez, só ao abrir o Replay (synq_central.js), nunca nos dados


def _ate(delta, limite):
    # Inclui a borda decimal sem arredondar timestamps da partida.
    return delta <= limite or isclose(delta, limite, rel_tol=0.0, abs_tol=1e-9)


def _linhas(T):
    """Linhas de uma tabela opcional, sem nunca lançar: tabela compacta {c, v} com v que não é lista vale vazia, e
    linha que não é registro fica de fora (a leitura do servidor, servidor._deb)."""
    try:
        if isinstance(T, dict) and isinstance(T.get('c'), list):
            vv = T.get('v')
            return [dict(zip(T['c'], v)) for v in vv if isinstance(v, list)] if isinstance(vv, list) else []
        return [x for x in T if isinstance(x, dict)] if isinstance(T, list) else []
    except Exception:
        return []


def _tab(T):
    if isinstance(T, dict) and 'c' in T:
        return [dict(zip(T['c'], v)) for v in T['v']]
    return list(T or [])


_LIDOS = {}   # f -> (mtime_ns, tamanho, conteúdo); poucos arquivos (a partida aberta), só em memória
_LIDOS_MAX = 6


class _Ilegivel:
    """Marca de arquivo que existe mas não pôde ser lido (vazio, JSON inválido, erro de disco)."""
    def __init__(self, erro):
        self.erro = erro


def _ler(f, extrai):
    """Lê um arquivo de dados uma vez enquanto ele não mudar (data de modificação + tamanho). Nunca grava.
    Erro de leitura não interrompe a Central: `extrai` recebe um _Ilegivel e decide o que devolver."""
    from ..motor.pacote import ler_json
    try:
        st = os.stat(f)
    except OSError:
        _LIDOS.pop(f, None)
        return None
    c = _LIDOS.get(f)
    if c and c[0] == st.st_mtime_ns and c[1] == st.st_size:
        return c[2]
    try:
        d = ler_json(f)
    except Exception as e:   # noqa: BLE001 — qualquer falha de leitura vira "ilegível", nunca exceção na Central
        d = _Ilegivel(f'{type(e).__name__}: {e}'[:200])
    v = extrai(d)
    _LIDOS[f] = (st.st_mtime_ns, st.st_size, v)
    while len(_LIDOS) > _LIDOS_MAX:
        _LIDOS.pop(next(iter(_LIDOS)))
    return v


def _deb_lido(d, k):
    """(tabelas, motivo) de um deb_<k>.json lido: a identidade do ARQUIVO vem antes das linhas (o mesmo do servidor):
    cabeçalho de outra partida ou ilegível → sem tabelas, com o motivo."""
    if not isinstance(d, dict):
        return None, 'arquivo da partida ilegível'
    mot = _ids.identidade_arquivo(d, k)
    return (None, mot) if mot else (_ids.tabelas_deb(d), None)


def _deb_e_motivo(pasta, k):
    v = _ler(os.path.join(pasta, 'rp', f'deb_{k}.json'), lambda d: _deb_lido(d, k))
    return v if v is not None else (None, None)


def _deb(pasta, k):
    """Tabelas do deb_<k>.json (None se ausente, ilegível ou de outra partida). Quem usa não altera o conteúdo (é
    compartilhado pelo cache)."""
    return _deb_e_motivo(pasta, k)[0]


def _finito(n):
    return n is not None and n == n and abs(n) != float('inf')


def _int(v):
    """Inteiro exato (aceita 3, 3.0, '3'); None para vazio, fração, texto ou não finito."""
    n = _num(v)
    return int(n) if n is not None and n == n and abs(n) != float('inf') and float(n).is_integer() else None


# Tabelas que o player do Replay (web/js/replay3.js, rpAtualiza) lê sem verificar: se faltar uma, o player quebra.
TABELAS_PLAYER = ('replay_eventos', 'replay_tiros', 'replay_util', 'replay_cegueira', 'replay_traj', 'replay_estado', 'replay_jogadores', 'replay_rounds')


def _info_replay(d, k):
    """O que o player consegue reproduzir de um rp_<k>.json, espelhando rpPacote/rpIndex/rpAplicaPendente:
    - formato atual: `quadros` [r, p, tm, t0, dt, xs, ys, yaw, hp, (z)]; se a chave existir (mesmo vazia), o player
      usa só ela. Formato antigo: sem `quadros`, a tabela `replay_frames` (colunas r, t, …) dentro de `tabelas`.
    - um round só é reproduzível se tiver ao menos um segmento válido (t0 e dt > 0 numéricos, listas xs/ys/yaw/hp do
      mesmo tamanho e não vazias); rpAplicaPendente ignora pedidos para rounds sem quadros.
    - segmento estruturalmente quebrado (não é lista, listas ausentes) faz o player lançar exceção: Replay inteiro fora."""
    nada = lambda motivo: dict(ok=False, motivo=motivo, rounds=set(), eventos=[])   # noqa: E731
    if isinstance(d, _Ilegivel):
        return nada('arquivo do Replay ilegível')
    if not isinstance(d, dict) or not isinstance(d.get('tabelas'), dict):
        return nada('arquivo do Replay sem tabelas')
    if _ids.identidade_arquivo(d, k):   # a regra única da identidade do arquivo (cabeçalho de outra partida ou ilegível)
        return nada('arquivo do Replay de outra partida' if _ids.identidade_arquivo(d, k) == _ids.OUTRA_PARTIDA else 'arquivo do Replay com a partida ilegível')
    T = d['tabelas']
    if any(n not in T for n in TABELAS_PLAYER):
        return nada('arquivo do Replay incompleto')
    # rpPacote percorre TODAS as tabelas (inclusive extras) e indexa cada linha: tabela ou linha fora do formato
    # {c: [...], v: [[...], ...]} faria o player lançar exceção, então o arquivo inteiro é recusado (mesma regra no player)
    for n, t in T.items():
        if not isinstance(t, dict) or not isinstance(t.get('c'), list) or not isinstance(t.get('v'), list) or not all(isinstance(x, list) for x in t['v']):
            return nada(f'tabela malformada no arquivo do Replay ({n})')
    rounds = set()
    if 'quadros' in d and d['quadros'] is not None:
        Q = d['quadros']
        if not isinstance(Q, list):
            return nada('quadros do Replay malformados')
        for q in Q:
            if not isinstance(q, list) or len(q) < 9 or not all(isinstance(q[i], list) for i in (5, 6, 7, 8)):
                return nada('quadros do Replay malformados')
            r, t0, dt = _int(q[0]), _num(q[3]), _num(q[4])
            n = len(q[5])
            if r is not None and r >= 1 and _finito(t0) and _finito(dt) and dt > 0 and n > 0 and len(q[6]) == len(q[7]) == len(q[8]) == n:
                rounds.add(r)
    else:
        F = T.get('replay_frames')
        if isinstance(F, dict) and 'r' in F['c'] and 't' in F['c']:
            for f in _tab(F):
                r = _int(f.get('r'))
                if r is not None and r >= 1 and _finito(_num(f.get('t'))):
                    rounds.add(r)
    if not rounds:
        return nada('Replay sem quadros reproduzíveis')
    return dict(ok=True, motivo=None, rounds=rounds, eventos=_tab(T.get('replay_eventos')))


def info_replay(pasta, k):
    """{ok, motivo, rounds (reproduzíveis), eventos} do Replay da partida; arquivo ausente → ok False."""
    v = _ler(os.path.join(pasta, 'rp', f'rp_{k}.json'), lambda d: _info_replay(d, k))
    return v if v is not None else dict(ok=False, motivo='arquivo do Replay não encontrado neste PC', rounds=set(), eventos=[])


def _eventos_replay(pasta, k):
    """Linhas de replay_eventos de um Replay reproduzível, ou None."""
    i = info_replay(pasta, k)
    return i['eventos'] if i['ok'] else None


def _bool(v):
    if v in (True, 'True', 'true', 1, '1'):
        return True
    if v in (False, 'False', 'false', 0, '0'):
        return False
    return None


_RE_NUM = _ids.RE_NUM   # gramática numérica única (estat.ids.RE_NUM: ASCII estrito)


def _num(v):
    """Número de um campo da demo; None se vazio ou inválido. Mesma gramática de rpNum (replay3.js): números e textos
    decimais simples; booleanos, textos vazios, hexadecimais, '1_0', 'nan' e 'inf' em texto não são números."""
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str) and _RE_NUM.match(v):
        try:
            return float(v)
        except ValueError:
            return None
    return None


def tipo_partida(ix_item):
    if ix_item.get('pro'):
        return 'profissional'
    if ix_item.get('exemplo'):
        return 'exemplo'
    return 'pessoal'


def lista_partidas(ix):
    out = []
    for d in ix.get('demos', {}).values():
        if d.get('estado') != 'ok' or not d.get('linha'):
            continue
        L = d['linha']
        out.append(dict(id=int(d['k']), mapa=L.get('mapa'), radar=L.get('radar'), data=L.get('data'), ano=L.get('ano'), ts=L.get('ts') or 0,
                        placar=L.get('placar'), resultado=L.get('resultado'), tipo=tipo_partida(d)))
    out.sort(key=lambda x: (x['ts'] or 0, x['id']))
    return out


COORD_MAX = 1024.0   # radar em pixels (0–1024); 0 é uma coordenada válida (borda), não "ausente"
TOL_EVENTO = 0.05    # s; tolerância de tempo entre kills_all e replay_eventos (na cópia real a diferença medida é 0)
SEM_COBERTURA = dict(
    nome_repetido='nome repetido na partida: os eventos guardam nomes e não podem ser atribuídos a este SteamID',
    sem_steamid='jogador sem SteamID no placar',
    steamid_repetido='SteamID repetido no placar da partida',
    sem_tabela='tabela de abates ausente nesta partida',
    sem_nome='jogador sem nome no placar',
)


def jogadores(T, linha, meu_sid):
    """[{id, nome, eu, equipe, ambiguo, id_problema}] a partir do placar. `equipe` relativa ao dono dos dados;
    None quando não há como saber (nunca presumida como adversário)."""
    pl = _tab(T.get('placar'))
    meu_sid = str(meu_sid or '')
    foco = (linha or {}).get('foco')
    sids = [str(p.get('steamid') or '') for p in pl]
    meu_time = None
    for p, sid in zip(pl, sids):
        if (meu_sid and sid == meu_sid) or _bool(p.get('eu')):
            meu_time = p.get('time')
    # rótulos fora do padrão ('CT'/'T' gravados de um instante) só valem relativos ao dono quando o placar tem
    # exatamente dois rótulos distintos; vazio ou três ou mais rótulos = equipe desconhecida (nunca presumida)
    rot = {str(p.get('time')).strip() for p in pl if str(p.get('time') or '').strip() and _ids.equipe(p.get('time')) is None}
    dois = len(rot) == 2 and not any(_ids.equipe(p.get('time')) for p in pl)
    out = []
    for p, sid in zip(pl, sids):
        t = p.get('time')
        e = _ids.equipe(t)
        if e is not None:
            eq = 'meu' if e == 'meu' else 'adversario'
        elif dois and str(t or '').strip() in rot and str(meu_time or '').strip() in rot:
            eq = 'meu' if str(t).strip() == str(meu_time).strip() else 'adversario'
        elif dois and str(t or '').strip() in rot and foco is not None and str(foco).strip() in rot:
            eq = 'meu' if str(t).strip() == str(foco).strip() else 'adversario'
        else:
            eq = None
        prob = 'sem_steamid' if not sid else ('steamid_repetido' if sids.count(sid) > 1 else None)
        out.append(dict(id=sid, nome=p.get('nome'), eu=bool(meu_sid and sid == meu_sid) or bool(_bool(p.get('eu'))), equipe=eq, id_problema=prob))
    nomes = [p['nome'] for p in out]
    for p in out:
        p['ambiguo'] = nomes.count(p['nome']) > 1
    return out


def selecionavel(j):
    return bool(j and j['id'] and not j['id_problema'])


def _equipes_por_nome(js):
    """nome -> equipe quando o nome identifica uma única equipe conhecida; senão o nome fica fora (equipe desconhecida)."""
    m = {}
    for p in js:
        m.setdefault(p['nome'], set()).add(p['equipe'])
    return {n: next(iter(s)) for n, s in m.items() if len(s) == 1 and None not in s}


def motivo_sem_cobertura(T, j):
    if j is None:
        return None
    if j['id_problema']:
        return SEM_COBERTURA[j['id_problema']]
    if not j['nome']:
        return SEM_COBERTURA['sem_nome']
    if j['ambiguo']:
        return SEM_COBERTURA['nome_repetido']
    if T.get('kills_all') is None:
        return SEM_COBERTURA['sem_tabela']
    return None


def rounds_do_jogador(T, js, sid, partida=None):
    """Linhas por round na perspectiva do jogador `sid` (SteamID). Mantém a precisão original dos tempos.
    Lado, resultado e plant vêm do round e são preservados mesmo quando os eventos do jogador não podem ser atribuídos;
    nesse caso `cobertura` traz o motivo e abates/morreu ficam None (indisponível, não zero)."""
    if partida is not None and isinstance(T, dict) and 'partida' in T and _ids.identidade_arquivo(T, partida):
        return []   # conteúdo de outra partida (cabeçalho): nada entra nesta
    j = next((p for p in js if p['id'] == str(sid) and p['id']), None)
    if not j:
        return None
    cob = motivo_sem_cobertura(T, j)
    eqn = _equipes_por_nome(js)
    nome = j['nome']
    rds = _tab(T.get('rounds_deb'))
    canon = _canonico(T, partida)
    por_id = {x['id_evento']: x for x in canon}
    # linhas com round ou tempo ilegível ficam fora (não derrubam a Central); valida = False = fora do tempo de round
    # tempo e round pela mesma leitura do contrato (correcoes.tempo/rodada): mesma ordem e mesmo id_evento do servidor
    # linha de tempo inválido fica fora da lista de eventos (sem instante), mas CONTA: abate dela entra no total e
    # morte dela faz o round ter morte (com troca desconhecida); a ordem do round passa a ser incerta
    # evento pós-round ou inválido (correcoes.fora_do_round) fica fora dos indicadores do round, como fica fora do
    # pareamento: um abate depois do encerramento não gera troca nem conta como morte ou abate do round
    ks = [k for k in canon if k.get('id_evento') and not fora_do_round(k)]
    out = []
    for rd in sorted((x for x in rds if _int(x.get('r')) is not None), key=lambda x: _int(x['r'])):
        r = _int(rd['r'])
        lado_meu = rd.get('lado') if rd.get('lado') in ('CT', 'TR') else None
        g = _bool(rd.get('ganhou'))
        if j['equipe'] == 'meu':
            lado, venceu = lado_meu, g
        elif j['equipe'] == 'adversario':
            lado = {'CT': 'TR', 'TR': 'CT'}.get(lado_meu)
            venceu = None if g is None else not g
        else:
            lado, venceu = None, None
        motivo = str(rd.get('motivo') or '')
        plant = estado_plant(rd.get('plant'), motivo, _fim_valido(rd.get('t_fim')))
        base = dict(r=r, lado=lado, resultado=None if venceu is None else ('V' if venceu else 'D'), plant=plant, t_fim=_fim_valido(rd.get('t_fim')),
                    motivo=motivo or None, cobertura=cob)
        if cob:
            out.append(dict(base, abates=None, abates_incertos=None, morreu=None, eventos=[]))
            continue
        kr = sorted((k for k in ks if rodada(k) == r and tempo(k) is not None), key=tempo)
        sem_t = [k for k in ks if rodada(k) == r and tempo(k) is None]
        eventos, abates, incertos, morte = [], 0, 0, None
        primeira = kr[0] if kr and not sem_t else None   # com tempo inválido no round, a primeira eliminação é desconhecida
        morte_sem_tempo = any(_quem(k.get('v')) == nome for k in sem_t)
        for k in sem_t:
            a_, v_ = _quem(k.get('a')), _quem(k.get('v'))
            if a_ == nome and v_ != nome:
                eq_v = eqn.get(v_)
                if eq_v is not None and j['equipe'] is not None and eq_v != j['equipe']:
                    abates += 1
                elif eq_v is None or j['equipe'] is None:
                    incertos += 1
        for k in kr:
            t = tempo(k)
            a_, v_ = _quem(k.get('a')), _quem(k.get('v'))
            if a_ == nome and v_ != nome:
                eq_v = eqn.get(v_)
                tipo = 'abate_aliado' if eq_v is not None and eq_v == j['equipe'] else ('abate' if eq_v is not None and j['equipe'] is not None else 'abate_incerto')
                if tipo == 'abate':
                    abates += 1
                elif tipo == 'abate_incerto':
                    incertos += 1   # a equipe da vítima não pode ser determinada: não conta como abate nem como aliado
                eventos.append(dict(t=t, tipo=tipo, outro=v_, autor=a_, vitima=v_,
                                    abertura=(None if sem_t else k is primeira) if tipo == 'abate' else False))
            if v_ == nome and morte is None:
                morte = k
                # o estado vem do contrato compartilhado (correcoes.corrige_troca → estat.trocas.verificavel): a Central
                # só traduz; a marca estatística histórica vai à parte, em troca_estatistica
                estado, motivos = _ft.estado(k), _ft.motivos(k)
                fk = _ft.fato(k, por_id)   # as mesmas relações do fato compartilhado (inclusive com lacuna no round)
                eventos.append(dict(t=t, tipo='morte', outro=a_ or 'desconhecido', autor=a_, vitima=v_,
                                    primeira_do_round=None if sem_t else k is primeira,
                                    # relações da camada VERIFICÁVEL, coerentes com o estado mostrado; as históricas
                                    # (ordem da lista) ficam à parte em troca_historica
                                    troca=fk['troca'],
                                    troca_estado=estado, troca_motivos=motivos, troca_estatistica=_estatistica(k),
                                    troca_sem_par=fk['sem_par'], troca_resposta=fk['resposta'],
                                    troca_historica=_historica(k), id_evento=k['id_evento']))
        if morte is not None and morte_sem_tempo:
            # duas mortes do jogador no round, uma sem tempo: não dá para saber qual veio antes
            for e in eventos:
                if e['tipo'] == 'morte':
                    e.update(troca_estado='incerto', troca_motivos=sorted(set(e['troca_motivos']) | {'tempo inválido'}))
        out.append(dict(base, abates=abates, abates_incertos=incertos, morreu=morte is not None or morte_sem_tempo,
                        morte_sem_tempo=morte is None and morte_sem_tempo, ordem_incerta=bool(sem_t),
                        eventos=sorted(eventos, key=lambda e: e['t'])))
    return out


def _canonico(T, k=None):
    """Cópia de kills_all da partida com as relações e a confiabilidade do contrato canônico (correcoes.corrige_troca,
    janela estatística). Nunca altera T (o conteúdo do deb_<k>.json é compartilhado pelo cache). Linhas com round
    ilegível ficam fora: não pertencem a round nenhum. A partida de cada linha é a mesma que o servidor usa no
    kills_all servido (servidor._deb): o campo da linha e, quando falta, o número do arquivo `k` — assim `id_evento`
    é o mesmo k:r:o servido, inclusive em partidas antigas sem o campo."""
    if k is not None and _ids.identidade_arquivo(T, k) is not None and isinstance(T, dict) and 'partida' in T:
        return []   # conteúdo de outra partida (cabeçalho): nada entra nesta
    rows = _tab(T.get('kills_all'))
    k0 = k if k is not None else 0
    ks, parcial = [], None
    for x in rows:
        if not isinstance(x, dict):
            parcial = parcial or 'linha que não é registro'
            continue
        r = rodada(x)
        if r is None:   # não pertence a round nenhum: a partida fica com cobertura parcial, como no servidor
            parcial = parcial or 'eliminação sem round legível'
            continue
        p = x.get('partida')
        if p in (None, '') or _ids.inteiro(p) is None:
            p = k0   # ausente ou ilegível: vale a partida do arquivo (servidor._normaliza_partida)
        elif _ids.inteiro(p) != k0 and k is not None:
            parcial = parcial or 'linha de outra partida no arquivo'   # fica de fora, como no servidor
            continue
        ks.append(dict(x, partida=p))   # round e tempo crus: o contrato os lê
    def norm(linhas):   # a regra única (estat.ids.da_partida, a mesma de servidor._normaliza_partida)
        if k is not None:
            return [dict(y, partida=_ids.inteiro(y.get('partida'))) if _ids.inteiro(y.get('partida')) is not None else y
                    for y in _ids.da_partida(linhas, k0)]
        return [dict(y, partida=_ids.inteiro(y.get('partida')) if _ids.inteiro(y.get('partida')) is not None else k0) for y in linhas]
    pl = norm(_linhas(T.get('placar')))
    corrige_troca(ks, pl, JANELA_ESTATISTICA)
    # cobertura do round pelas notas (a mesma regra do KAST e do servidor): lacuna comprovada tira a certeza da troca
    notas = norm(_linhas(T.get('nota_rounds')))
    cob = {_ids.inteiro(k0) if _ids.inteiro(k0) is not None else 0: dict(kills='ok', parcial=parcial)}
    _ft.prepara(ks, pl, notas, cob)
    return ks


# contrato (troca_verificavel) → estado da morte na Central: a tradução única do contrato (fato_troca), a mesma do
# Debrief, das causas de morte e do Replay
ESTADO_CENTRAL = _ft.ESTADO
_estatistica = _ft.estatistica
_autoria = _ft.autoria
_troca_canonica = _ft.troca
_sem_par = _ft.sem_par
_historica = _ft.historica


def _quem(v):
    """Nome da linha para comparar com o placar: texto como está; ausente (None, NaN, booleano) → ''."""
    return v if isinstance(v, str) else identidade(v)


def _caso_morte_sem_troca(a):
    """True = morte comprovadamente não trocada; False = round avaliável sem o caso (sem morte, ou morte trocada);
    None = desconhecido (sem cobertura ou troca indeterminada); texto = fora da base por categoria própria
    ('vingada_sem_par': alguém respondeu, só a troca foi contada em outra morte; 'nao_aplicavel'). Nenhum desses dois
    nem o desconhecido entra como resultado negativo."""
    if a['cobertura'] or a['morreu'] is None:
        return None
    if not a['morreu']:
        return False
    e = next((e for e in a['eventos'] if e['tipo'] == 'morte'), None)
    st = e and e['troca_estado']
    return {'nao_houve': True, 'houve': False, 'vingada_sem_par': 'vingada_sem_par', 'nao_aplicavel': 'nao_aplicavel'}.get(st)


def _morte_sem_troca_por_morte(rows):
    """Taxa por MORTE elegível (morte por adversário com troca comprovada ou comprovadamente ausente), separada do
    indicador por rounds avaliáveis; as demais mortes são contadas à parte, nunca como negativas."""
    c = {}
    for a in rows:
        if a['cobertura'] or not a['morreu']:
            continue
        e = next((e for e in a['eventos'] if e['tipo'] == 'morte'), None)
        st = e['troca_estado'] if e else 'incerto'
        c[st] = c.get(st, 0) + 1
    return dict(num=c.get('nao_houve', 0), den=c.get('nao_houve', 0) + c.get('houve', 0), vingadas_sem_par=c.get('vingada_sem_par', 0),
                nao_aplicaveis=c.get('nao_aplicavel', 0), desconhecidas=c.get('incerto', 0))


def _caso_primeira_morte(a):
    if a['cobertura'] or a['morreu'] is None or a.get('ordem_incerta'):
        return None   # com tempo inválido no round, não dá para saber de quem foi a primeira morte
    return any(e.get('primeira_do_round') for e in a['eventos'] if e['tipo'] == 'morte')


def _sabe_se_abateu(a):
    return not a['cobertura'] and a['abates'] is not None and (a['abates'] > 0 or not a['abates_incertos'])


def _caso_sem_abate(a):
    return (a['abates'] == 0) if _sabe_se_abateu(a) else None


CASOS = [
    ('morte_sem_troca', 'Morte sem troca', _caso_morte_sem_troca,
     'Quando você morreu, alguém estava perto o suficiente para responder?', 'morte para um adversário comprovadamente não trocada (ninguém do seu time abateu o assassino em até 5 s); a vingada sem par, a morte não aplicável e a de troca desconhecida ficam fora da base'),
    ('primeira_morte', 'Primeira morte', _caso_primeira_morte,
     'Que informação você tinha antes do primeiro contato?', 'a primeira morte do round foi sua'),
    ('sem_abate', 'Sem abate', _caso_sem_abate, 'Qual foi sua contribuição além dos abates?', 'round sem abate seu'),
]


def _coord(v):
    n = _num(v)
    return n if n is not None and n == n and 0.0 <= n <= COORD_MAX else None


def posicoes_eventos(pasta, k, rows, js=None):
    """Posição (pixels do radar, 0–1024) de cada evento do jogador, do Replay da partida (rp_<k>.json).
    replay_eventos não tem identificador compartilhado com kills_all; a ligação exige o mesmo round, tipo 'kill',
    autor e vítima na mesma direção e tempo dentro de ±0,05 s. Sem correspondência, com mais de uma correspondência
    ou com coordenada inválida, o evento fica sem posição (`pos` None + `pos_motivo`): nada é desenhado.
    Convenção do replay_eventos: x,y = vítima; ox,oy = autor. Abate (inclusive em aliado) → posição do autor; morte → da vítima."""
    E = _eventos_replay(pasta, k)
    if E is None:
        for a in rows:
            for ev in a['eventos']:
                ev['pos'], ev['pos_motivo'] = None, 'sem_replay'
        return False
    idx = {}
    for e in E:
        if e.get('tipo') == 'kill':
            r = _int(e.get('r'))
            if r is not None:
                idx.setdefault(r, []).append(e)
    for a in rows:
        for ev in a['eventos']:
            cand = [e for e in idx.get(a['r'], []) if (e.get('a') or '') == ev['autor'] and (e.get('v') or '') == ev['vitima']
                    and _num(e.get('t')) is not None and _ate(abs(_num(e['t']) - ev['t']), TOL_EVENTO)]
            if not cand:
                ev['pos'], ev['pos_motivo'] = None, 'sem_correspondencia'
                continue
            if len(cand) > 1:
                ev['pos'], ev['pos_motivo'] = None, 'correspondencia_ambigua'
                continue
            e = cand[0]
            x, y = (e.get('x'), e.get('y')) if ev['tipo'] == 'morte' else (e.get('ox'), e.get('oy'))
            x, y = _coord(x), _coord(y)
            if x is None or y is None:
                ev['pos'], ev['pos_motivo'] = None, 'coordenada_invalida'
            else:
                ev['pos'], ev['pos_motivo'] = [x, y], None
    return True


def _ind(num, den, unidade, origem, sem_cob, motivo, **extra):
    d = dict(num=num, den=den, unidade=unidade, origem=origem, sem_cobertura=sem_cob, **extra)
    d['indisponivel'] = motivo if den == 0 and sem_cob else None
    return d


def estatisticas(rows):
    cob = [a for a in rows if not a['cobertura']]
    sem = len(rows) - len(cob)
    motivo = next((a['cobertura'] for a in rows if a['cobertura']), None)
    sabe = [a for a in cob if _sabe_se_abateu(a)]
    conhecidos = [a for a in cob if a['morreu'] is not None]
    val = lambda f: sum(f(a) for a in cob) if cob else None  # noqa: E731
    return dict(
        rounds=dict(valor=len(rows), unidade='rounds'),
        abates=dict(valor=val(lambda a: a['abates']), rounds=len(cob), incertos=val(lambda a: a['abates_incertos']), sem_cobertura=sem,
                    indisponivel=motivo if not cob and rows else None, unidade='abates', origem=ORIGEM['abates']),
        mortes=dict(valor=val(lambda a: 1 if a['morreu'] else 0), rounds=len(cob), sem_cobertura=sem,
                    indisponivel=motivo if not cob and rows else None, unidade='mortes', origem=ORIGEM['abates']),
        rounds_com_abate=_ind(sum(1 for a in sabe if a['abates'] > 0), len(sabe), 'rounds', ORIGEM['abates'], len(rows) - len(sabe), motivo,
                              incertos=len(cob) - len(sabe)),
        sobrevivencia=_ind(sum(1 for a in conhecidos if not a['morreu']), len(conhecidos), 'rounds', ORIGEM['abates'] + '; sem morte registrada = sobreviveu',
                           len(rows) - len(conhecidos), motivo, desconhecidos=len(rows) - len(conhecidos)),
        vitorias=dict(num=sum(1 for a in rows if a['resultado'] == 'V'), den=sum(1 for a in rows if a['resultado']), sem_resultado=sum(1 for a in rows if not a['resultado']),
                      unidade='rounds', origem=ORIGEM['rounds']),
    )


def estado_plant(v, motivo, fim):
    """Plant do round (mesma regra em csRelogioCtx, replay3.js):
    - registrado: horário finito, ≥ 0 e não posterior ao fim conhecido do round;
    - incerto: houve registro de plant com horário inválido (negativo, não finito, depois do fim) OU o round terminou
      por bomba (bomb_*) sem horário — o relógio usa tempo decorrido;
    - nao_houve: sem registro de plant e o round não terminou por bomba."""
    vazio = v is None or (isinstance(v, str) and not v.strip())
    n = None if vazio else _num(v)
    if n is not None and n == n and abs(n) != float('inf') and n >= 0 and (fim is None or n <= fim):
        return dict(t=n, estado='registrado')
    if not vazio or str(motivo or '').startswith('bomb_'):
        return dict(t=None, estado='incerto')
    return dict(t=None, estado='nao_houve')


def media_centesimos(vs):
    """Média arredondada em centésimos, meia unidade para cima, com aritmética inteira sobre microssegundos: o mesmo
    resultado em Python e no JavaScript (csDuracaoRound), sem depender da ordem das operações em ponto flutuante
    (115,00 e 115,01 → 115,01 nos dois). Os valores originais continuam sendo usados em todos os cálculos."""
    micro = [int(round(v * 1_000_000)) for v in vs]
    n = len(micro)
    return ((sum(micro) + 5000 * n) // (10000 * n)) / 100


def _fim_valido(v):
    """t_fim do round. O motor grava 0 quando não sabe o fim (debrief: `t_fim=_n(fim) or 0`): 0, negativo, vazio ou
    não finito = desconhecido (None)."""
    n = _num(v)
    return n if n is not None and n == n and 0 < n < float('inf') else None


def referencia_relogio(T, pasta=None, k=None):
    """Referência de tempo da partida. Os instantes `t` contam do fim do freeze time (round_freeze_end) e vêm da demo
    com 0,01 s de resolução; o fim do round é `t_fim` (evento de término). O aplicativo NÃO guarda as regras do
    servidor (mp_roundtime, mp_c4timer), então separamos:
    - oficial.round_s: duração do round confirmada pela própria partida (rounds terminados por tempo, motivo
      time_ran_out, com fim válido, todos no mesmo instante ±0,1 s). Permite o relógio regressivo do round.
    - oficial.bomba_s: sempre None. O intervalo entre os eventos de plant e explosão NÃO é o temporizador oficial.
    - observado: medições, só para informação. Pares plant/explosão só contam com exatamente um plant e uma explosão
      no round, round existente na partida e plant antes da explosão; o resto é descartado e contado.
    Dados auxiliares malformados nunca interrompem a Central."""
    rds = _tab(T.get('rounds_deb'))
    nums = [_int(r.get('r')) for r in rds]
    validos = {n for n in nums if n is not None and n >= 1}
    fins = [_fim_valido(r.get('t_fim')) for r in rds]
    # só registros com round inteiro positivo e fim válido entram na referência (mesma regra em csDuracaoRound)
    tr = [f for r, n, f in zip(rds, nums, fins) if r.get('motivo') == 'time_ran_out' and n is not None and n >= 1 and f is not None]
    obs = dict(rounds_n=len(rds), rounds_com_fim_n=sum(1 for f in fins if f is not None), round_por_tempo_n=len(tr), round_por_tempo_s=None,
               plant_explosao_n=0, plant_explosao_s=None, plant_explosao_variacao_s=None,
               plant_explosao_eventos_invalidos=0, plant_explosao_rounds_rejeitados=0)
    if tr:
        obs['round_por_tempo_s'] = media_centesimos(tr)
    E = _eventos_replay(pasta, k) if pasta is not None and k is not None else None
    if E:
        pares, invalidos, rejeitados = {}, 0, 0
        for e in E:
            tipo = e.get('tipo')
            if tipo not in ('plant', 'explode'):
                continue
            r, t = _int(e.get('r')), _num(e.get('t'))
            if r is None or r not in validos or t is None or t != t or abs(t) == float('inf') or t < 0:
                invalidos += 1   # unidade: evento (plant ou explosão) descartado antes de formar pares
                continue
            pares.setdefault(r, {'plant': [], 'explode': []})[tipo].append(t)
        ds = []
        for par in pares.values():
            if not par['explode']:
                continue   # plant sem explosão: nada a medir (não é descarte)
            if len(par['plant']) == 1 and len(par['explode']) == 1 and par['plant'][0] < par['explode'][0]:
                ds.append(par['explode'][0] - par['plant'][0])
            else:
                rejeitados += 1   # unidade: round (grupo com plant/explosão repetidos ou explosão antes do plant)
        obs.update(plant_explosao_eventos_invalidos=invalidos, plant_explosao_rounds_rejeitados=rejeitados)
        if ds:
            obs.update(plant_explosao_n=len(ds), plant_explosao_s=media_centesimos(ds), plant_explosao_variacao_s=round(max(ds) - min(ds), 3))
    round_s = obs['round_por_tempo_s'] if tr and _ate(max(tr) - min(tr), 0.1) else None
    origem = ('instantes desde o fim do freeze time (resolução da demo: 0,01 s); '
              + f"fim do round conhecido em {obs['rounds_com_fim_n']} de {obs['rounds_n']} rounds. "
              + (f"Relógio do round: {len(tr)} round(s) terminaram por tempo em {round_s} s nesta partida." if round_s
                 else ('Relógio do round: rounds terminados por tempo em instantes diferentes; sem referência segura.' if tr
                       else 'Relógio do round: nenhum round terminou por tempo nesta partida; sem referência segura.'))
              + ' Depois do plant: tempo decorrido desde o plant (a demo não guarda o temporizador da bomba'
              + (f"; o intervalo observado entre plant e explosão foi {obs['plant_explosao_s']} s em {obs['plant_explosao_n']} round(s), uma medição entre eventos, não a regra" if obs['plant_explosao_n'] else '')
              + (f"; {obs['plant_explosao_eventos_invalidos']} evento(s) de plant/explosão inválidos descartados" if obs['plant_explosao_eventos_invalidos'] else '')
              + (f"; {obs['plant_explosao_rounds_rejeitados']} round(s) com plant/explosão repetidos ou fora de ordem rejeitados" if obs['plant_explosao_rounds_rejeitados'] else '')
              + ').')
    return dict(oficial=dict(round_s=round_s, bomba_s=None), observado=obs, origem=origem)


def _relogio_seguro(T, pasta, k):
    try:
        return referencia_relogio(T, pasta, k)
    except Exception as e:   # noqa: BLE001 — dado auxiliar: a Central continua com tempo decorrido
        return dict(oficial=dict(round_s=None, bomba_s=None), observado={}, origem=f'referência de tempo indisponível ({type(e).__name__}); tempo decorrido.')


def conciliar(T, js, sid, rows):
    """Placar da partida (bruto) × eventos dos rounds (ajustado), sempre na partida inteira (sem filtro de lado).
    Ajuste: abates/mortes fora do round (correcoes.fora_do_round: valida falso ou pós-round) e abates em aliado não
    entram nos rounds."""
    j = next((p for p in js if p['id'] == str(sid)), None)
    if not j or motivo_sem_cobertura(T, j) or any(a['cobertura'] for a in rows):
        return None
    pl = next((p for p in _tab(T.get('placar')) if str(p.get('steamid')) == str(sid)), None)
    if pl is None:
        return None
    eqn = _equipes_por_nome(js)
    # a mesma exclusão dos rounds (correcoes.fora_do_round): o que sai dos rounds entra aqui, sem diferença fantasma
    inval = [k for k in _tab(T.get('kills_all')) if fora_do_round(k)]
    fa = sum(1 for k in inval if _quem(k.get('a')) == j['nome'] and _quem(k.get('v')) != j['nome'] and eqn.get(_quem(k.get('v'))) is not None
             and eqn.get(_quem(k.get('v'))) != j['equipe'])
    fm = sum(1 for k in inval if _quem(k.get('v')) == j['nome'])
    ra = sum(a['abates'] for a in rows)
    rm = sum(1 for a in rows if a['morreu'])
    pa, pm = _num(pl.get('kills')), _num(pl.get('deaths'))
    return dict(placar_abates=pa, placar_mortes=pm, rounds_abates=ra, rounds_mortes=rm, fora_do_round_abates=fa, fora_do_round_mortes=fm,
                abates_aliado=sum(1 for a in rows for e in a['eventos'] if e['tipo'] == 'abate_aliado'),
                abates_incertos=sum(a['abates_incertos'] for a in rows),
                diferenca_abates=None if pa is None else pa - (ra + fa), diferenca_mortes=None if pm is None else pm - (rm + fm), origem=ORIGEM['placar'])


def central(ix, pasta, meu_sid, k=None, sid=None, lado=None):
    ps = lista_partidas(ix)
    pessoais = [p for p in ps if p['tipo'] == 'pessoal']
    escolhivel = pessoais or [p for p in ps if p['tipo'] == 'exemplo']
    if not escolhivel:
        return dict(vazio=True, partidas=[], aviso='Nenhuma partida analisada ainda.')
    try:
        alvo = next((p for p in escolhivel if p['id'] == int(k)), None) if k not in (None, '') else None
    except (TypeError, ValueError):
        alvo = None
    alvo = alvo or escolhivel[-1]
    T, mot = _deb_e_motivo(pasta, alvo['id'])
    if T is None:
        return dict(erro=('O arquivo desta partida está identificado como de outra partida e ficou de fora.' if mot == _ids.OUTRA_PARTIDA
                          else 'O arquivo desta partida tem a identificação ilegível e ficou de fora.' if mot == _ids.CABECALHO_ILEGIVEL
                          else 'Dados da partida não encontrados neste PC.'), partidas=escolhivel, partida=alvo)
    linha = next((d.get('linha') for d in ix['demos'].values() if int(d.get('k', -1)) == alvo['id']), {})
    js = jogadores(T, linha, meu_sid)
    validos = [p for p in js if selecionavel(p)]
    eu = next((p for p in validos if p['eu']), None)
    pedido = next((p for p in validos if sid and p['id'] == str(sid)), None)
    jsel = pedido or eu or (validos[0] if validos else None)
    sel = jsel['id'] if jsel else None
    rows = (rounds_do_jogador(T, js, sel, alvo['id']) or []) if sel else []
    ir = info_replay(pasta, alvo['id'])
    tem_replay = posicoes_eventos(pasta, alvo['id'], rows, js) and ir['ok']
    for a in rows:
        a['replay'] = bool(tem_replay and a['r'] in ir['rounds'])
    filtrados = [a for a in rows if not lado or a['lado'] == lado]
    v = sum(1 for a in rows if a['resultado'] == 'V')
    d = sum(1 for a in rows if a['resultado'] == 'D')
    placar_equipe = None
    try:
        a_, b_ = (int(x) for x in str(alvo['placar']).split('-'))
        eq = (jsel or {}).get('equipe')
        placar_equipe = f'{a_}-{b_}' if eq == 'meu' else (f'{b_}-{a_}' if eq == 'adversario' else None)
    except (TypeError, ValueError):
        pass
    conc = conciliar(T, js, sel, rows) if sel else None
    serie = evolucao(ix, pasta, sel) if sel else []
    casos = []
    for c, n, f, q, regra in CASOS:
        av = [(a['r'], f(a)) for a in filtrados]
        fora = {}
        for _, x in av:
            if isinstance(x, str):
                fora[x] = fora.get(x, 0) + 1
        casos.append(dict(id=c, nome=n, rounds=[r for r, x in av if x is True], den=sum(1 for _, x in av if isinstance(x, bool)),
                          sem_cobertura=sum(1 for _, x in av if x is None), fora=fora, pergunta=q, regra=regra,
                          por_morte=_morte_sem_troca_por_morte(filtrados) if c == 'morte_sem_troca' else None))
    return dict(
        versao_contrato=4,
        partidas=escolhivel,
        exemplo=alvo['tipo'] == 'exemplo',
        partida=dict(alvo, rounds=len(rows), placar_equipe=placar_equipe, placar_confere=(f'{v}-{d}' == placar_equipe) if placar_equipe and not any(a['resultado'] is None for a in rows) else None),
        jogadores=js, jogador=sel, lado=lado or None,
        sem_jogador=None if sel else 'nenhum jogador com SteamID único no placar desta partida',
        rounds=filtrados, estatisticas=estatisticas(filtrados), conciliacao=None if lado else conc, casos=casos,
        evolucao=serie,
        evolucao_resumo=resumo_serie(serie),
        relogio=_relogio_seguro(T, pasta, alvo['id']),
        origem=ORIGEM, janela_troca_s=JANELA_TROCA, recuo_replay_s=RECUO_REPLAY, tem_replay=tem_replay, replay_motivo=ir['motivo'] or (None if tem_replay else 'Replay sem quadros reproduzíveis'), replay_rounds=sorted(ir['rounds']) if tem_replay else [],
    )


def resumo_serie(serie):
    """Total ponderado (soma dos numeradores ÷ soma dos denominadores) só das partidas com dados válidos."""
    ok = [x for x in serie if x['rounds_com_abate'] is not None]
    return dict(partidas=len(serie), validas=len(ok), sem_cobertura=len(serie) - len(ok),
                ultima_valida=ok[-1]['partida'] if ok else None,
                num=sum(x['rounds_com_abate'] for x in ok), den=sum(x['rounds_com_abate_den'] for x in ok))


_RESUMOS = {}   # (pasta, k) -> (assinatura, {SteamID: indicadores}); só em memória, nunca gravado nos dados


def _assinatura(pasta, k, linha):
    f = os.path.join(pasta, 'rp', f'deb_{k}.json')
    try:
        st = os.stat(f)
    except OSError:
        return None
    return (st.st_mtime_ns, st.st_size, repr((linha or {}).get('foco')))


def resumo_partida(pasta, k, linha):
    """Indicadores da série para TODOS os jogadores de uma partida, calculados uma vez e reutilizados enquanto o
    arquivo de origem (deb_<k>.json: data de modificação e tamanho) e o foco da partida não mudarem. Trocar de
    jogador, de lado ou de partida na Central não relê as demos. Retorna {} se a partida não existir."""
    sig = _assinatura(pasta, k, linha)
    if sig is None:
        _RESUMOS.pop((pasta, k), None)
        return {}
    c = _RESUMOS.get((pasta, k))
    if c and c[0] == sig:
        return c[1]
    T = _deb(pasta, k)
    out = {}
    if T is not None:
        js = jogadores(T, linha, '')
        for j in js:
            if not j['id'] or j['id'] in out:
                continue
            if not selecionavel(j):
                out[j['id']] = dict(rounds=None, abates=None, mortes=None, rounds_com_abate=None, rounds_com_abate_den=None,
                                    indisponivel=SEM_COBERTURA[j['id_problema']])
                continue
            rows = rounds_do_jogador(T, js, j['id'], k) or []
            if not rows:
                continue
            e = estatisticas(rows)
            rca = e['rounds_com_abate']
            ok = rca['den'] > 0
            out[j['id']] = dict(rounds=len(rows), abates=e['abates']['valor'], mortes=e['mortes']['valor'],
                                rounds_com_abate=rca['num'] if ok else None, rounds_com_abate_den=rca['den'] if ok else None,
                                indisponivel=None if ok else (rca['indisponivel'] or 'sem rounds avaliáveis'))
    _RESUMOS[(pasta, k)] = (sig, out)
    return out


def evolucao(ix, pasta, sid, limite=None):
    """Série do jogador: TODAS as partidas PESSOAIS em que o SteamID aparece, todos os rounds e os dois lados
    (independente do filtro da Central), em ordem cronológica. O filtro pelo SteamID vem antes de qualquer limite;
    `limite` (opcional, não usado pela Central) mantém só as N partidas mais recentes desse jogador.
    Partida sem cobertura (nome repetido, SteamID vazio/repetido, tabela ausente) aparece com os indicadores None e o
    motivo; não entra na média. Exemplos e demos profissionais ficam fora."""
    out = []
    if not sid:
        return out
    linhas = {int(d.get('k', -1)): d.get('linha') for d in ix.get('demos', {}).values() if d.get('estado') == 'ok' and d.get('linha')}
    for p in lista_partidas(ix):
        if p['tipo'] != 'pessoal':
            continue
        r = resumo_partida(pasta, p['id'], linhas.get(p['id'], {})).get(str(sid))
        if r is None:
            continue
        out.append(dict(partida=p['id'], data=p['data'], ano=p['ano'], mapa=p['mapa'], **r))
    if limite is not None:
        out = out[-limite:]
    return out


def api(metodo, rota, q, corpo, pasta, meu_sid):
    from .. import analisador
    g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
    if rota == 'central':
        lado = g('lado') if g('lado') in ('CT', 'TR') else None
        return central(analisador.ler_indice(), pasta, meu_sid, g('partida') or None, g('jogador') or None, lado)
    return dict(erro=f'rota desconhecida: {rota}')
