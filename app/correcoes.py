"""Correções aplicadas na leitura de dados já gravados, para não exigir reanálise das partidas.

kills_all.troca / trocado: recalculados pela regra única de troca (app/estat/trocas.py), com a janela das
configurações do IGL (padrão 5 s). Até a 0.1.43 a regra gravada conferia se o matador tinha morrido antes e marcava
só ~0,5% das eliminações; "trocado" contava qualquer morte do matador, até por colega ou pelo mundo.
Cada linha também recebe `id_evento` (partida:round:posição no round, na ordem estável por tempo usada pela regra) e
as relações independentes `vinga` (como trade kill) e `vingada_por` (como trade death), com intervalo exato, autoria
(`autor_relacao`: 'colega' ou 'propria_vitima', a auto-vingança póstuma) e proveniência. Linha inválida, pós-round
ou duplicada: sem relação.

rounds_deb.compra_meu / compra_adv e economia.tipo: reclassificados pela regra única de compra
(app/estat/economia.py) sobre o equipamento e o caixa observados no fim do tempo de compra (eco_jog). O valor gravado fica em
compra_meu_gravada / compra_adv_gravada / tipo_gravado.

placar.kast / kast_pct: KAST pela definição única (app/estat/kast.py, versão 2), lendo o contrato de trocas e a nota de
cada round; o valor gravado fica em kast_gravado / kast_pct_gravado (ver docs/P2_KAST.md).
"""
import math
import re

from .estat import economia as eco_e
from .estat import ids, kast as kast_e, trocas

# Mesma gramática numérica da Central (synq._num) e do Replay (rpNum): números e textos decimais simples; booleanos,
# texto vazio, hexadecimal, '1_0', 'nan' e 'inf' em texto não são números. Assim a regra de troca, o kills_all servido
# e a Central leem o mesmo tempo e o mesmo round de cada linha (mesma ordem, mesmo id_evento).
_RE_NUM = ids.RE_NUM   # gramática numérica única (estat.ids.RE_NUM: ASCII estrito)


def numero(v):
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


def tempo(x):
    """Tempo da linha (s), ou None se não for um número finito pela gramática acima."""
    n = numero(x.get('t'))
    return n if n is not None and math.isfinite(n) else None


def rodada(x):
    """Round da linha (inteiro exato), ou None."""
    n = numero(x.get('r'))
    return int(n) if n is not None and math.isfinite(n) and n.is_integer() else None


def identidade(v):
    """Nome de jogador da linha, normalizado; '' quando ausente. None, texto vazio, booleano e número não finito (NaN,
    inf) são identidade AUSENTE; um número finito é identidade legítima (0 → '0')."""
    if v is None or isinstance(v, bool):
        return ''
    if isinstance(v, float):
        if not math.isfinite(v):
            return ''
        return str(int(v)) if v.is_integer() else repr(v)
    if isinstance(v, int):
        return str(v)
    return ids.norm(v)


_VERDADE = frozenset({'true', '1', 'sim', 's', 'yes', 'y'})
_FALSO = frozenset({'false', '0', 'nao', 'não', 'n', 'no'})


def logico(v):
    """Valor lógico da fonte: True/False, 1/0 (inclusive em texto), 'true'/'false', 'sim'/'não', sem diferenciar
    maiúsculas nem espaços; None se outro. Cobre a união do que synq._bool e igl.rounds._b aceitam; é a leitura do
    contrato de trocas e dos indicadores de round da Central (os outros leitores não foram alterados)."""
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return True if v == 1 else (False if v == 0 else None)
    if isinstance(v, str):
        t = v.strip().lower()
        return True if t in _VERDADE else (False if t in _FALSO else None)
    return None


def fora_do_round(x):
    """Evento excluído do pareamento e dos indicadores de round: inválido (valida falso) ou depois do fim do round
    (pos_round verdadeiro, com valida verdadeiro ou ausente). Um abate comprovadamente posterior ao encerramento não
    gera troca, mesmo dentro da janela."""
    return logico(x.get('valida')) is False or logico(x.get('pos_round')) is True


def _contexto(el, placar, k):
    """O que o elenco sabe para montar os mundos de `trocas.verificavel`: equipe de cada identidade, candidatos a uma
    identidade ausente e os homônimos de cada nome ambíguo (com a equipe de cada um)."""
    equipes = {(el['sid'].get(n) or 'nome:' + n): t for n, t in el['time'].items()}
    homon = {}
    for x in placar:
        if ids.partida(x, k) != k:
            continue
        n = ids.norm(x.get('nome'))
        if n in el['ambiguos']:
            s = ids.steamid64(x.get('steamid')) or f'nome:{n}#{len(homon.get("nome:" + n, []))}'
            homon.setdefault('nome:' + n, []).append(s)
            equipes[s] = ids.equipe(x.get('time'))
    return dict(equipes=equipes, rotulos=('meu', 'adv'), candidatos=sorted(equipes), homonimos=homon)


def _chave_t(x):
    # tempo inválido segue valendo 0 na ordem e no pareamento (como na P1), sem desordenar o round (NaN)
    t = tempo(x)
    return 0.0 if t is None else t


def _rel(r):
    """Relação de troca como fica gravada na linha de kills_all (sem índices internos)."""
    if not r:
        return None
    return {k: v for k, v in r.items() if k != 'indice'}


def _finito(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return False
    return f == f and f not in (float('inf'), float('-inf'))


def _por_round(kills, k=0):
    """{(partida, round): linhas}; linha sem round ou partida legível fica fora (não pertence a round nenhum). A partida
    segue a gramática única de ids.partida (inteiro exato; ausente = `k`)."""
    por_round = {}
    for x in kills:
        r, kk = rodada(x), ids.partida(x, k)
        if r is not None and kk is not None:
            por_round.setdefault((kk, r), []).append(x)
    return por_round


def ids_evento(kills, k=0):
    """Identidade estável de cada linha de kills_all: partida:round:posição no round, com a ordem estável por tempo que a
    regra usa (todas as linhas do round contam, inclusive inválidas e pós-round). Devolve {id(linha): 'k:r:o'}."""
    out = {}
    for (kk, r), ks in _por_round(kills, k).items():
        for o, x in enumerate(sorted(ks, key=_chave_t)):
            out[id(x)] = f'{kk}:{r}:{o}'
    return out


# Evidência EXPLÍCITA de morte pelo mundo na fonte (o parser grava a queda como matador = vítima, arma 'world'; a
# explosão da bomba como arma 'planted_c4'). Matador ausente sozinho não prova nada: sem essa evidência, fica
# desconhecido (ex.: arma 'worldent' com matador vazio).
ARMAS_MUNDO = frozenset({'world', 'planted_c4'})


def _mundo(x):
    return str(x.get('arma') or '').strip().lower() in ARMAS_MUNDO


def _rel_verificavel(d, q, rv, janela):
    """Relação verificável morte d → abate de resposta q (comprovada em todo mundo). A ordem vem do tempo ou, no mesmo
    tempo, do tick (e da sequência no mesmo tick): sempre comprovada, senão a morte não seria 'trocada'."""
    td, tq = trocas._exato(d.get('t')), trocas._exato(q.get('t'))
    dt = float(tq - td) if td is not None and tq is not None else None
    if dt is not None and dt > 0:
        ordem = 'tempo'
    elif trocas._ordinal(d.get('tick')) is not None and trocas._ordinal(d.get('tick')) == trocas._ordinal(q.get('tick')):
        ordem = 'tick e sequência'
    else:
        ordem = 'tick'
    rel, pos = rv['autor_relacao'], rv['postumo']
    return dict(evento=q['id'], autor=q.get('a'), autor_relacao=rel, postumo=pos,
                postumo_incerto=[] if pos is not None else ['ordem não comprovada'],
                apoio_colega=(pos is False) if rel == 'colega' and pos is not None else (None if rel in ('colega', None) else False),
                dt=dt, proveniencia=dict(regra=f'troca em [0, {janela:g}] s', ordem=ordem), ordem_comprovada=True)


def corrige_troca(kills, placar, janela=trocas.JANELA_PADRAO):
    els = {}
    ide = ids_evento(kills)
    def invalida(x, motivo):
        x.update(id_evento=None, vinga=None, vingada_por=None, vingada_sem_par=False, troca=False, trocado=False,
                 troca_verificavel='invalida', troca_motivos=[motivo], troca_kill_verificavel=None,
                 vinga_verificavel=None, vingada_por_verificavel=None, vingada_sem_par_verificavel=None)
    for x in kills:   # round ou partida ilegível: fora de qualquer round, sem identidade nem troca
        if rodada(x) is None:
            invalida(x, 'round ilegível')
        elif ids.partida(x, 0) is None:
            invalida(x, 'partida ilegível')
    for (k, r), ks in _por_round(kills).items():
        try:
            _troca_round(k, r, ks, kills, placar, janela, els, ide)
        except Exception as e:   # falha num round não derruba os demais: o round fica sem troca, com o motivo
            for x in ks:
                invalida(x, f'falha na leitura do round ({type(e).__name__})')
    return kills


def _troca_round(k, r, ks, kills, placar, janela, els, ide):
    el = els.get(k) or els.setdefault(k, ids.elenco(placar, k))
    ms = []
    for x in sorted(ks, key=_chave_t):
        # identidade estável do evento: partida:round:posição no round (ordem estável por tempo, a mesma da regra)
        x['id_evento'] = ide[id(x)]
        x['vinga'] = x['vingada_por'] = None
        x['vingada_sem_par'] = False
        x['troca_verificavel'], x['troca_motivos'], x['troca_kill_verificavel'] = 'fora_do_round', [], None
        for c in ('vinga_verificavel', 'vingada_por_verificavel', 'vingada_sem_par_verificavel'):
            x[c] = None
        # leitura única da fonte para as duas camadas: exclusão canônica (decisão de produto: o abate depois do
        # encerramento não gera troca, nem estatística) e identidade ausente/NaN/booleano como ausente. Só muda a
        # marca histórica em entradas que a fonte não sustenta (ver docs/P2_TROCAS_CONFIABILIDADE.md)
        if fora_do_round(x):
            x['troca'] = x['trocado'] = False
            continue
        a, v = identidade(x.get('a')), identidade(x.get('v'))
        # tempo ausente segue valendo 0 no pareamento (como na P1), mas fica marcado: não comprova ordem de morte
        ms.append(dict(id=x['id_evento'], t=_chave_t(x), a=(el['sid'].get(a) or 'nome:' + a) if a else '', v=(el['sid'].get(v) or 'nome:' + v) if v else '',
                       ta=el['time'].get(a), tv=el['time'].get(v), ambigua=a in el['ambiguos'] or v in el['ambiguos'],
                       amb_a=a in el['ambiguos'], amb_v=v in el['ambiguos'],
                       tempo_invalido=tempo(x) is None, mundo=_mundo(x), tick=x.get('tick'), seq=x.get('seq'), _x=x))
    vistos = set()
    cl = trocas.classifica(ms, janela)
    # duas camadas: acima, a marca estatística histórica (ordem da lista); aqui, a evidência verificável (o que vale
    # em todo mundo compatível com a fonte), com as relações próprias — nunca derivadas do pareamento histórico.
    # A verificável parte das mesmas linhas, sem a deduplicação que só se apoia no 0 artificial do tempo inválido:
    # a linha sem tempo pode ser outro evento, e a evidência dela pesa na confiabilidade (ver sem_duplicadas)
    cl_v = trocas.classifica([dict(m) for m in ms], janela, tempo_marcado=True)
    verificadas = set()
    for m, c in zip(cl_v, trocas.verificavel(cl_v, janela, _contexto(el, placar, k))):
        verificadas.add(id(m['_x']))
        x = m['_x']
        x['troca_verificavel'], x['troca_motivos'], x['troca_kill_verificavel'] = c['estado'], c['motivos'], c['troca_kill']
        if c['vinga'] is not None:
            x['vinga_verificavel'] = dict(evento=cl_v[c['vinga']]['id'])
        if c['vingada_por'] is not None:
            q = cl_v[c['vingada_por']['indice']]
            x['vingada_por_verificavel'] = _rel_verificavel(m, q, c['vingada_por'], janela)
        if c['sem_par'] is not None:
            p = c['sem_par']['pareada_com']
            x['vingada_sem_par_verificavel'] = dict(evento=cl_v[c['sem_par']['indice']]['id'], pareada_com=cl_v[p]['id'] if p is not None else None)
    for m in cl:
        m['_x']['troca'], m['_x']['trocado'] = bool(m['trade_kill']), bool(m['trade_death'])
        m['_x']['vinga'] = _rel(m['vinga'])
        m['_x']['vingada_por'] = _rel(m['vingada_por'])
        m['_x']['vingada_sem_par'] = bool(m['vingada_sem_par'])   # assassino abatido na janela, mas pareado com outra morte
        vistos.add(id(m['_x']))
    for m in ms:  # duplicadas: ficam sem troca (a morte é a mesma da linha que ficou)
        if id(m['_x']) not in vistos:
            m['_x']['troca'] = m['_x']['trocado'] = False
            if id(m['_x']) not in verificadas:   # repetição de fato (mesmo tempo válido); a de tempo inválido foi avaliada
                m['_x']['troca_verificavel'] = 'duplicada'


# Assistências de um jogador-round no detalhe da nota (motor/extras: "+3 assistência", "+6 assistências"; 3 pontos por
# assistência em abate de adversário, contada pelo assistente do player_death da demo, inclusive a de flash)
_RE_ASSIST = re.compile(r'([+-]?\d+(?:\.\d+)?) assistências?\b')


def _assists_nota(n):
    """Número de assistências gravado na nota do round, ou None quando a nota não informa (sem detalhe ou ilegível)."""
    det = n.get('detalhe')
    if not isinstance(det, str):
        return None
    m = _RE_ASSIST.search(det)
    if not m:
        return 0
    v = float(m.group(1)) / 3
    return int(v) if v.is_integer() and v >= 0 else None


def contadores_assist_replay(tabelas):
    """Amostras do contador de assistências do placar no replay (replay_estado), por round e jogador:
    {(round, nome): [(t, contador), ...]} em ordem de tempo (t ≥ 0). É o contador do jogo, não o evento: serve como
    estimativa (ver _assist_pelo_contador). Nome repetido no replay (homônimos) fica de fora: o contador não seria de um
    jogador só."""
    def tab(t):
        return [dict(zip(t['c'], v)) for v in t.get('v') or []] if isinstance(t, dict) and isinstance(t.get('c'), list) else (t or [])
    js = [j for j in tab(tabelas.get('replay_jogadores')) if isinstance(j, dict)]
    nomes = [ids.norm(j.get('nome')) for j in js]
    jog = {numero(j.get('p')): ids.norm(j.get('nome')) for j in js if nomes.count(ids.norm(j.get('nome'))) == 1}
    amostras = {}
    for e in tab(tabelas.get('replay_estado')):
        if not isinstance(e, dict):
            continue
        r, t, a, p = rodada(e), tempo(e), numero(e.get('a')), numero(e.get('p'))
        if r is None or t is None or a is None or p not in jog or t < 0:
            continue
        amostras.setdefault((r, jog[p]), []).append((t, a))
    return {ch: sorted(xs) for ch, xs in amostras.items()}


def _assist_pelo_contador(amostras, alvos):
    """Estimativa da assistência pelo contador do placar. `alvos`: tempos dos abates de dentro do round que o jogador
    pode ter assistido (None = sem tempo). Verdadeira se o contador sobe logo depois de um deles; falsa só se TODOS os
    alvos ficam entre duas amostras sem subida (ausência de subida observada não basta: sem amostras que cubram um
    abate, não dá para dizer que não houve). Devolve dict(valor, fonte, motivo)."""
    if not amostras:
        return dict(valor=None, motivo='sem o contador do replay')
    pares = list(zip(amostras, amostras[1:]))
    if any(t is not None and t0 - 0.02 <= t <= t1 for (t0, a0), (t1, a1) in pares if a1 > a0 for t in alvos):
        return dict(valor=True, fonte='replay')
    if any(t is None for t in alvos):
        return dict(valor=None, motivo='abate sem tempo no round: o contador não cobre')
    if all(any(t0 <= t < t1 and a1 == a0 for (t0, a0), (t1, a1) in pares) for t in alvos):
        return dict(valor=False, fonte='replay')
    return dict(valor=None, motivo='contador do replay sem amostras que cubram os abates do round')


def _partida(x):
    """Partida da linha pela gramática única (ids.partida: inteiro exato, campo ausente = 0, como no contrato)."""
    return ids.partida(x, 0)


def _ident_nota(n):
    """Identidade do jogador numa nota: o SteamID64; sem ele, o nome normalizado."""
    sid = ids.steamid64(n.get('steamid'))
    return sid or 'nome:' + identidade(n.get('nome'))


def _sem_kast(motivo, **extra):
    return dict(dict(kast=None, kast_pct=None, kast_v=None, kast_estado='sem_dados', kast_verificados=None, kast_estimados=None,
                     kast_indeterminados=None, kast_pct_max=None, kast_rounds_presente=0, kast_base=None, kast_rounds_cobertos=0,
                     kast_lacunas=None, kast_presenca=None, kast_motivo=motivo), **extra)


def corrige_kast(kills, nota_rounds, placar, assist_replay=None, cobertura=None, exclusoes=None, parciais=None):
    """KAST pela definição única (estat.kast, versão 2), calculado na leitura a partir do contrato de trocas
    (kills_all depois de corrige_troca) e da presença e das assistências de nota_rounds. Não precisa de reanálise.

    Em cada linha do placar: kast / kast_pct recalculados (rounds que contam, verificados ou estimados) sobre a BASE
    única (kast_base: rounds presentes), com o valor gravado preservado em kast_gravado / kast_pct_gravado; kast_v (2),
    kast_estado ('verificado' | 'estimado' | 'indeterminado' | 'sem_dados'), kast_verificados, kast_estimados,
    kast_indeterminados (inclui as lacunas), kast_pct_max, kast_rounds_cobertos, kast_lacunas, kast_presenca e
    kast_motivo. Sem dados para o cálculo, kast / kast_pct ficam None — nunca a versão gravada misturada com a nova.

    Presença: um jogador-round por (partida, round, identidade) nas notas; notas repetidas iguais contam uma vez, e
    as conflitantes também contam uma vez, sem a assistência. A base é a presença gravada no placar (`rounds`, que já
    descarta desconexão e substituição); round da base sem nota é LACUNA (indeterminado), nunca round sem KAST. Placar
    sem `rounds` legível: a base são as notas (kast_presenca 'so_notas'); mais notas do que o placar: as notas
    ('divergente').

    `cobertura`: {partida: dict(kills='ok' | 'ausente' | 'invalida', parcial=motivo ou None)} — o que o arquivo trouxe
    (servidor). Sem ela, a lista recebida vale como a tabela completa. Fora da cobertura completa, a fonte não prova
    ausência de abate, de morte ou de troca (ver estat.kast). Um round também fica com cobertura parcial quando a nota
    registra uma morte ou um abate do jogador que a tabela não tem, ou quando o contrato não leu o round.
    `assist_replay(partida)`: opcional, devolve contadores_assist_replay da partida (só é chamado quando a nota não
    decide a assistência). `exclusoes`: lista opcional que recebe o que ficou fora, com o motivo. `parciais`: opcional,
    o resultado de cobertura_rounds (o servidor calcula uma vez para o KAST e para o fato).
    Uma partida que falha não derruba as outras. Devolve as linhas por jogador-round (tabela kast_rounds)."""
    exc = exclusoes if exclusoes is not None else []
    por_k, eventos = {}, {}
    for x in nota_rounds or []:   # nota sem round ou partida legível: fora (não pertence a round nenhum)
        if not isinstance(x, dict) or rodada(dict(r=x.get('round'))) is None or _partida(x) is None:
            exc.append(dict(tabela='nota_rounds', partida=_partida(x) if isinstance(x, dict) else None, motivo='nota sem round ou partida legível'))
            continue
        por_k.setdefault(_partida(x), []).append(x)
    sem_round = {}   # eliminações da partida que não pertencem a round nenhum: a cobertura da partida fica parcial
    for x in kills or []:
        if isinstance(x, dict) and _partida(x) is not None:
            if rodada(x) is not None:
                eventos.setdefault((_partida(x), rodada(x)), []).append(x)
            else:
                sem_round[_partida(x)] = sem_round.get(_partida(x), 0) + 1
    pl_ok = [p for p in placar if isinstance(p, dict)]
    linhas, novos = [], []
    novos += [(p, _sem_kast('partida ilegível')) for p in pl_ok if _partida(p) is None]
    for k in sorted({_partida(p) for p in pl_ok if _partida(p) is not None} | set(por_k)):
        pl = [p for p in pl_ok if _partida(p) == k]
        try:
            cob = dict((cobertura or {}).get(k) or dict(kills='ausente')) if cobertura is not None else dict(kills='ok')
            if sem_round.get(k):
                exc.append(dict(tabela='kills_all', partida=k, motivo='eliminação sem round legível', n=sem_round[k]))
                cob['parcial'] = cob.get('parcial') or 'eliminação sem round legível'
            # as parciais já calculadas valem só para a partida que cobertura_rounds avaliou sem falha; nas outras o KAST
            # calcula as próprias (nunca trata como completa uma partida que não foi avaliada)
            pk = {r: m for (kk, r), m in parciais['rounds'].items() if kk == k} if parciais and k in parciais.get('calculadas', ()) else None
            ls, nv = _kast_partida(k, pl, por_k.get(k, []), {r: xs for (kk, r), xs in eventos.items() if kk == k}, cob, assist_replay, exc, pk)
        except Exception as e:   # falha numa partida não derruba as outras: ela fica sem KAST, com o motivo
            exc.append(dict(tabela='kast', partida=k, motivo=f'falha no cálculo ({type(e).__name__})'))
            ls, nv = [], [(p, _sem_kast(f'falha no cálculo ({type(e).__name__})')) for p in pl]
        linhas += ls
        novos += nv
    # aplica só depois de calcular tudo: nunca fica parte do placar numa versão e parte na outra
    for p, v in novos:
        if 'kast_gravado' not in p:
            p['kast_gravado'], p['kast_pct_gravado'] = p.get('kast'), p.get('kast_pct')
        p.update(v)
    return linhas


def cobertura_rounds(kills, nota_rounds, placar, cobertura=None):
    """Cobertura das eliminações por round, a MESMA que o KAST usa (corrige_kast): um round fica com cobertura parcial
    quando o contrato não leu alguma linha dele ou quando as notas registram mortes ou abates que os eventos distintos
    da tabela não explicam (_rounds_parciais); a partida inteira, quando o arquivo veio parcial (`cobertura`, do
    servidor) ou tem eliminação sem round legível. Sem notas não há prova de lacuna: a cobertura vale completa.
    Devolve {'partidas': {k: motivo}, 'rounds': {(k, r): motivo}, 'calculadas': {k}} ('calculadas': partidas cujos
    rounds foram avaliados sem falha). Lê kills_all já corrigido (corrige_troca)."""
    por_k, ev_k, sem_round = {}, {}, {}
    for x in nota_rounds or []:
        if isinstance(x, dict) and rodada(dict(r=x.get('round'))) is not None and _partida(x) is not None:
            por_k.setdefault(_partida(x), []).append(x)
    for x in kills or []:
        if isinstance(x, dict) and _partida(x) is not None:
            if rodada(x) is not None:
                ev_k.setdefault(_partida(x), {}).setdefault(rodada(x), []).append(x)
            else:
                sem_round[_partida(x)] = True
    out = dict(partidas={}, rounds={}, calculadas=set())
    # todas as partidas que o KAST percorre (placar e notas), inclusive as de tabela de eliminações vazia
    pks = {_partida(p) for p in placar if isinstance(p, dict) and _partida(p) is not None}
    for k in sorted(set(ev_k) | set(sem_round) | pks | set(por_k)):
        c = (cobertura or {}).get(k) or {}
        if c.get('parcial') or sem_round.get(k):
            out['partidas'][k] = c.get('parcial') or 'eliminação sem round legível'
        pl = [p for p in placar if isinstance(p, dict) and _partida(p) == k]
        if not pl or not por_k.get(k):
            out['calculadas'].add(k)   # sem notas (ou sem placar) não há prova de lacuna
            continue
        try:
            C = _contexto_notas(pl, por_k[k])
            for r, mot in _rounds_parciais(C['grupos'], ev_k.get(k, {}), C['jogador'], C['ev']).items():
                out['rounds'][(k, r)] = mot
            out['calculadas'].add(k)
        except Exception as e:   # uma partida que falha fica inteira com cobertura parcial (nunca completa sem prova)
            out['partidas'][k] = f'falha na leitura da cobertura ({type(e).__name__})'
    return out


def anota_cobertura(kills, cob):
    """Grava em cada linha de kills_all a cobertura do round dela (`cobertura_round`: 'completa' | 'parcial', com
    `cobertura_motivo`). O fato de troca (fato_troca) e o KAST leem a mesma marca."""
    for x in kills or []:
        if not isinstance(x, dict):
            continue
        k, r = _partida(x), rodada(x)
        mot = cob['partidas'].get(k) or cob['rounds'].get((k, r))
        x['cobertura_round'], x['cobertura_motivo'] = ('parcial', mot) if mot else ('completa', None)
    return kills


def _eventos_do_round_do_jogo(ev_k, r):
    """Eventos que o jogo conta no round r — o round das notas (total_rounds_played + 1 no momento do evento). O evento
    depois do fim de um round já é do round seguinte do jogo: o gravado no round r com t < 0 (pós-round do anterior) é
    do r; o marcado pos_round no r-1 sem t negativo também. Repetição ('duplicada') é o mesmo evento e não conta."""
    def pos(x):
        t = tempo(x)
        return logico(x.get('pos_round')) is True and not (t is not None and t < 0)
    xs = [x for x in ev_k.get(r, []) if isinstance(x, dict) and not pos(x)]
    xs += [x for x in ev_k.get(r - 1, []) if isinstance(x, dict) and pos(x)]
    return [x for x in xs if x.get('troca_verificavel') != 'duplicada']


def _notas_cobertas(jogs, eventos):
    """As mortes e os abates que as notas do round registram cabem nos eventos da tabela? `jogs`: [(jogador, notas)];
    `eventos`: os do round do jogo, já resolvidos (ev). Cada evento DISTINTO serve a uma só contagem de abate (a de um
    matador possível) e a uma só morte (a de uma vítima possível): matador ou vítima ausente pode ser qualquer um, mas
    não dois ao mesmo tempo. Abate na nota é de adversário (motor/extras): morte pelo mundo, suicídio e team kill não
    servem. Morte na nota é qualquer morte. Uma atribuição completa (emparelhamento) prova que a tabela pode explicar
    as notas; se não existe, falta evento na tabela."""
    def pode(e, q, j):
        if e[f'amb_{q}']:
            return j['chave_ambigua'] is not None and e[q] == j['chave_ambigua']
        return e[q] == j['id'] or (e[q] == '' and not (q == 'a' and e['mundo'] is True))

    def adv_possivel(e, j):   # a vítima pode ser adversária de j (nem ele, nem colega conhecido)
        if pode(e, 'v', j) and not (e['v'] == '' or e['amb_v']):
            return False
        return not (j['equipe'] is not None and not e['amb_v'] and e['v'] != '' and e['tv'] == j['equipe'])
    abates, mortes = [], []
    for j, ns in jogs:
        k = max([int(numero(m.get('kills')) or 0) for m in ns] + [0])
        abates += [j] * max(k, 0)
        if any(logico(m.get('morreu')) is True for m in ns):
            mortes.append(j)

    def ok_abate(e, j):
        return e['mundo'] is not True and not (e['a'] != '' and e['a'] == e['v']) and pode(e, 'a', j) and adv_possivel(e, j)
    return _atribuicao_conjunta(abates, mortes, eventos, ok_abate, lambda e, j: pode(e, 'v', j))


LIMITE_ATRIBUICAO = 200000   # passos da busca (atribuição das mortes e emparelhamento dos abates); acima, o round fica com cobertura parcial (nunca afirma completa)


def _atribuicao_conjunta(abates, mortes, eventos, ok_abate, ok_morte):
    """Existe uma atribuição em que cada vaga de abate e cada vaga de morte recebe um evento DISTINTO para o seu papel
    (um evento serve a no máximo um abate e a no máximo uma morte) e nenhum evento é ao mesmo tempo o abate e a morte do
    MESMO jogador, nem o abate de um jogador e a morte de um colega conhecido dele (a nota só conta abate de adversário)?
    Um evento pode explicar o abate de um jogador e a morte de um adversário dele. Busca exata com poda: primeiro as
    mortes (poucas, e quase sempre com um só evento possível), depois um emparelhamento dos abates sem os pares
    proibidos. Se a busca passa do limite, responde False (cobertura parcial: a fonte não comprova a completa)."""
    passos = [0]

    def proibido(j_morte, j_abate):   # o mesmo evento não é o abate de j e a morte de j, nem de um colega conhecido de j
        if j_morte is None:
            return False
        if j_morte['id'] == j_abate['id']:
            return True
        return j_morte.get('equipe') is not None and j_morte.get('equipe') == j_abate.get('equipe')   # a nota só conta abate de adversário

    def abates_cabem(morte_de):   # morte_de[e] = jogador cuja morte o evento e explica (ou None)
        dono = [None] * len(eventos)

        def tenta(i, visto):
            for e in range(len(eventos)):
                passos[0] += 1
                if passos[0] > LIMITE_ATRIBUICAO:
                    raise OverflowError
                if e not in visto and ok_abate(eventos[e], abates[i]) and not proibido(morte_de[e], abates[i]):
                    visto.add(e)
                    if dono[e] is None or tenta(dono[e], visto):
                        dono[e] = i
                        return True
            return False
        return all(tenta(i, set()) for i in range(len(abates)))

    morte_de = [None] * len(eventos)
    ordem = sorted(range(len(mortes)), key=lambda i: sum(1 for e in eventos if ok_morte(e, mortes[i])))

    def busca(n):
        passos[0] += 1
        if passos[0] > LIMITE_ATRIBUICAO:
            raise OverflowError
        if n == len(ordem):
            return abates_cabem(morte_de)
        j = mortes[ordem[n]]
        for e in range(len(eventos)):
            if morte_de[e] is None and ok_morte(eventos[e], j):
                morte_de[e] = j
                if busca(n + 1):
                    return True
                morte_de[e] = None
        return False
    try:
        return busca(0)
    except OverflowError:
        return False


def _contexto_notas(pl, notas_k):
    """O que o KAST e a cobertura do round precisam do placar e das notas de UMA partida: elenco, identidade única do
    placar (repetida = conflito), notas agrupadas por (round, jogador), o jogador de uma nota e o evento resolvido."""
    el = ids.elenco(pl)
    idp = {}
    for p in pl:
        idp.setdefault(_ident_nota(p), []).append(p)
    repetidos = [p for i, ps in idp.items() if len(ps) > 1 for p in ps]
    idp = {i: ps[0] for i, ps in idp.items() if len(ps) == 1}

    def chave(nome):
        n = identidade(nome)
        return (el['sid'].get(n) or 'nome:' + n) if n else ''

    def ev(x):
        a, v = identidade(x.get('a')), identidade(x.get('v'))
        return dict(a=chave(x.get('a')), v=chave(x.get('v')), ta=el['time'].get(a), tv=el['time'].get(v),
                    amb_a=a in el['ambiguos'], amb_v=v in el['ambiguos'], mundo=_mundo(x), troca=x.get('troca_verificavel'), t=tempo(x))
    # um registro por (round, jogador): repetidas iguais contam uma vez; conflitantes, uma vez e sem a assistência
    grupos = {}
    for n in notas_k:
        grupos.setdefault((rodada(dict(r=n.get('round'))), _ident_nota(n)), []).append(n)

    def jogador(ident, n):
        p_ = idp.get(ident)
        nm = identidade((p_ or n).get('nome'))
        amb = nm in el['ambiguos']
        sid = ids.steamid64((p_ or n).get('steamid'))
        return dict(id=(sid or 'nome:' + nm) if amb else chave((p_ or n).get('nome')),
                    equipe=ids.equipe((p_ or n).get('time')) if amb else el['time'].get(nm), chave_ambigua='nome:' + nm if amb else None)
    return dict(el=el, idp=idp, repetidos=repetidos, grupos=grupos, jogador=jogador, ev=ev)


MOTIVO_LACUNA = 'faltam eliminações no registro deste round (as notas registram eventos que ele não tem)'


def _rounds_parciais(grupos, ev_k, jogador, ev):
    """Rounds com cobertura parcial: o contrato não leu alguma linha do round, ou as mortes e os abates que as notas
    registram não cabem nos eventos DISTINTOS da tabela (ver _notas_cobertas). {round: motivo}."""
    parciais = {}
    por_r = {}
    for (r, ident), ns in grupos.items():
        por_r.setdefault(r, []).append((ident, ns))
    for r, gs in por_r.items():
        if any(isinstance(x, dict) and x.get('troca_verificavel') == 'invalida' for x in ev_k.get(r, [])):
            parciais[r] = 'round que o contrato de trocas não leu'
        elif not _notas_cobertas([(jogador(i, ns[0]), ns) for i, ns in gs], [ev(x) for x in _eventos_do_round_do_jogo(ev_k, r)]):
            parciais[r] = MOTIVO_LACUNA
    return parciais


def _kast_partida(k, pl, notas_k, ev_k, cob, assist_replay, exc, parciais=None):
    """KAST de uma partida: (linhas por jogador-round, [(linha do placar, campos novos)])."""
    cob = cob or dict(kills='ausente')
    if not pl:
        if notas_k:
            exc.append(dict(tabela='nota_rounds', partida=k, motivo='notas de partida sem placar', n=len(notas_k)))
        return [], []
    # sem o contrato de trocas nesta partida (corrige_troca não rodou), T não tem de onde ler: sem KAST
    if any('troca_verificavel' not in x for xs in ev_k.values() for x in xs):
        return [], [(p, _sem_kast('sem o contrato de trocas')) for p in pl]
    C = _contexto_notas(pl, notas_k)
    el, idp, grupos, jogador, ev = C['el'], C['idp'], C['grupos'], C['jogador'], C['ev']
    novos = [(p, _sem_kast('jogador repetido no placar')) for p in C['repetidos']]
    # cobertura de cada ROUND (vale para todos os jogadores dele e é a mesma do fato de troca): ver _rounds_parciais
    if parciais is None:
        parciais = _rounds_parciais(grupos, ev_k, jogador, ev)
    replay = None
    por_jog = {}
    linhas = []
    for (r, ident), ns in sorted(grupos.items(), key=lambda g: (g[0][0], g[0][1])):
        if ident not in idp:
            exc.append(dict(tabela='nota_rounds', partida=k, r=r, motivo='nota de jogador fora do placar' if ident not in {_ident_nota(p) for p in pl}
                            else 'jogador repetido no placar'))
            continue
        n = ns[0]
        conflito = any(m != n for m in ns[1:])
        p_ = idp[ident]
        nm = identidade(p_.get('nome'))
        amb = nm in el['ambiguos']
        jog = jogador(ident, n)
        todos = [x for x in ev_k.get(r, []) if isinstance(x, dict)]
        E = [(x, ev(x)) for x in todos]
        dentro = [e for x, e in E if not fora_do_round(x) and x.get('troca_verificavel') not in ('duplicada', 'invalida')]
        # cobertura do round: o que o arquivo trouxe, o que o contrato leu e o que a nota do round registra
        if cob.get('kills') in ('ausente', 'invalida'):
            c_r = 'sem_eventos'
        elif cob.get('parcial') or r in parciais:   # parciais: {round: motivo}
            c_r = 'parcial'
        else:
            c_r = 'completa'
        # assistência: a nota conta pelo round do jogo, que já avançou nos eventos pós-round do round anterior
        # (gravados aqui com t < 0). Só prova assistência DENTRO do round se houver mais do que esses eventos explicam
        nas = {_assists_nota(m) for m in ns}
        na = nas.pop() if len(nas) == 1 else None
        fora = [e for x, e in E if fora_do_round(x)]
        pode = sum(1 for e in fora if e['a'] != jog['id'] and e['v'] != jog['id']
                   and not (jog['equipe'] is not None and not e['amb_v'] and e['tv'] == jog['equipe']))
        if conflito and len({_assists_nota(m) for m in ns}) > 1:
            assist = dict(valor=None, motivo='notas conflitantes do mesmo jogador-round')
        elif na is None:
            assist = dict(valor=None, motivo='nota do round sem o detalhe das assistências')
        elif na == 0:
            assist = dict(valor=False, fonte='demo')
        elif c_r != 'completa':
            assist = dict(valor=None, motivo='eliminações do round sem cobertura completa: a assistência da nota pode ser pós-round')
        elif na > pode:
            assist = dict(valor=True, fonte='demo')
        else:
            assist = dict(valor=None, motivo='assistência da nota pode ser de evento pós-round do round anterior')
        if assist['valor'] is None and c_r == 'completa' and not conflito and not amb:
            # quem ele pode ter assistido dentro do round: abate de adversário dele, por outro jogador
            alvos = [e['t'] for e in dentro if e['a'] != jog['id'] and e['v'] != jog['id'] and not e['mundo']
                     and not (jog['equipe'] is not None and not e['amb_v'] and e['tv'] == jog['equipe'])]
            if not alvos:
                assist = dict(valor=False, fonte='eventos')
            elif assist_replay is not None:   # homônimos ficam de fora: o contador não é de um só jogador
                if replay is None:
                    try:
                        replay = assist_replay(k) or {}
                    except Exception:
                        replay = {}
                est = _assist_pelo_contador(replay.get((r, nm)), alvos)
                assist = est if est['valor'] is not None else dict(assist, motivo=assist['motivo'] + '; ' + est['motivo'])
        res = kast_e.round_jogador(jog, dentro, assist, c_r)
        lin = dict(partida=k, r=r, steamid=p_.get('steamid'), nome=p_.get('nome'), eu=p_.get('eu'), kast_v=kast_e.VERSAO, cobertura=c_r,
                   registros=len(ns), conflito=conflito, **res)
        linhas.append(lin)
        por_jog.setdefault(ident, []).append(lin)
    for ident, p in idp.items():
        ls = por_jog.get(ident, [])
        pr = ids.inteiro(p.get('rounds'))
        if pr is None or pr < 0:
            base, pres = len(ls), 'so_notas'
        elif pr >= len(ls):
            base, pres = pr, ('lacuna' if pr > len(ls) else 'ok')
        else:
            base, pres = len(ls), 'divergente'
        if not ls:   # nenhum round com nota: não há o que recalcular (nunca 0% nem a faixa 0–100%)
            novos.append((p, _sem_kast('sem rounds presentes' if pr == 0 else 'sem nota do jogador', kast_v=kast_e.VERSAO, kast_base=base,
                                       kast_presenca=pres)))
            continue
        rs = kast_e.resumo(ls, base)
        novos.append((p, dict(kast=rs['kast'], kast_pct=rs['pct'], kast_v=kast_e.VERSAO, kast_estado=rs['estado'], kast_verificados=rs['verificados'],
                              kast_estimados=rs['estimados'], kast_indeterminados=rs['indeterminados'], kast_pct_max=rs['pct_max'],
                              kast_rounds_presente=rs['rounds'], kast_base=rs['rounds'], kast_rounds_cobertos=len(ls), kast_lacunas=rs['lacunas'],
                              kast_presenca=pres, kast_motivo=None)))
    return linhas, novos


def corrige_compras(rounds_deb, economia, lim=None, eco_jog=None, placar=None):
    """Compra de cada time pela regra única (fim do tempo de compra; senão 0,5 s após o freeze). Valor gravado preservado."""
    if not economia and not eco_jog:
        return
    n_por_k, ks = {}, set()
    for rd in rounds_deb:
        k = int(rd.get('partida', 0))
        n_por_k[k] = n_por_k.get(k, 0) + 1
        ks.add(k)
    for e in economia or []:
        ks.add(int(e.get('partida', 0)))
    cls = {}
    for k in ks:
        for (r, t), c in eco_e.por_time([e for e in economia or [] if int(e.get('partida', 0)) == k],
                                        [e for e in eco_jog or [] if int(e.get('partida', 0)) == k],
                                        placar or [], k, n_por_k.get(k, 24), lim).items():
            if c['classe']:
                cls[(k, r, t)] = c['classe']
    for e in economia or []:
        c = cls.get((int(e.get('partida', 0)), int(e['r']), e.get('time')))
        if c is None:
            continue
        if 'tipo_gravado' not in e:
            e['tipo_gravado'] = e.get('tipo')
        e['tipo'] = c
    # "force ruim": force perdido seguido de eco do mesmo time (regra mantida da tela de Economia)
    idx = {(int(e.get('partida', 0)), int(e['r']), e.get('time')): e for e in economia or []}
    for (k, r, t), e in idx.items():
        nx = idx.get((k, r + 1, t))
        if e['tipo'] == 'force' and not (e.get('venceu') is True or str(e.get('venceu')).lower() == 'true') and nx and nx['tipo'] == 'eco':
            e['tipo'] = 'force_ruim'
    for rd in rounds_deb:
        k, r = int(rd.get('partida', 0)), int(rd['r'])
        for lado, t in (('compra_meu', 'meu'), ('compra_adv', 'adv')):
            c = cls.get((k, r, t))
            if c:
                if lado + '_gravada' not in rd:
                    rd[lado + '_gravada'] = rd.get(lado)
                rd[lado] = c
