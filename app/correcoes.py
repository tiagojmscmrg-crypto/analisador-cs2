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
_RE_NUM = re.compile(r'^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$')


def numero(v):
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str) and _RE_NUM.match(v):
        return float(v)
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
    """Subidas do contador de assistências do placar no replay (replay_estado), por round e jogador:
    {(round, nome): [(t_antes, t_depois), ...]} — entre duas amostras seguidas em que o contador aumentou. É o contador
    do jogo, não o evento: serve como estimativa (corrige_kast só aceita a subida que acompanha um abate do round)."""
    def tab(t):
        return [dict(zip(t['c'], v)) for v in t.get('v') or []] if isinstance(t, dict) and isinstance(t.get('c'), list) else (t or [])
    js = tab(tabelas.get('replay_jogadores'))
    nomes = [ids.norm(j.get('nome')) for j in js]
    # nome repetido no replay: o contador não é de um jogador só (homônimos) — fica sem estimativa
    jog = {numero(j.get('p')): ids.norm(j.get('nome')) for j in js if nomes.count(ids.norm(j.get('nome'))) == 1}
    amostras = {}
    for e in tab(tabelas.get('replay_estado')):
        r, t, a, p = rodada(e), tempo(e), numero(e.get('a')), numero(e.get('p'))
        if r is None or t is None or a is None or p not in jog or t < 0:
            continue
        amostras.setdefault((r, jog[p]), []).append((t, a))
    out = {}
    for ch, xs in amostras.items():
        xs.sort()
        out[ch] = [(t0, t1) for (t0, a0), (t1, a1) in zip(xs, xs[1:]) if a1 > a0]
    return out


def _partida(x):
    """Partida da linha pela gramática única (ids.partida: inteiro exato, campo ausente = 0, como no contrato)."""
    return ids.partida(x, 0)


def corrige_kast(kills, nota_rounds, placar, assist_replay=None):
    """KAST pela definição única (estat.kast, versão 2), calculado na leitura a partir do contrato de trocas
    (kills_all depois de corrige_troca) e da presença e das assistências de nota_rounds. Não precisa de reanálise.

    Em cada linha do placar: kast / kast_pct recalculados (rounds que contam, verificados ou estimados), com o valor
    gravado preservado em kast_gravado / kast_pct_gravado; kast_v (2), kast_estado ('verificado' | 'estimado' |
    'indeterminado'), kast_verificados, kast_estimados, kast_indeterminados e kast_pct_max. Partida sem nota_rounds:
    kast / kast_pct ficam None (nunca a versão gravada misturada com a recalculada), kast_estado 'sem_dados'.
    `assist_replay(partida)`: opcional, devolve contadores_assist_replay da partida (só é chamado quando a nota não
    decide a assistência). Devolve as linhas por jogador-round (tabela kast_rounds)."""
    por_k = {}
    for x in nota_rounds or []:   # linha sem round ou partida legível: fora (não pertence a round nenhum)
        if rodada(dict(r=x.get('round'))) is None or _partida(x) is None:
            continue
        por_k.setdefault(_partida(x), []).append(x)
    eventos = {}
    for x in kills:
        r = rodada(x)
        if r is not None and _partida(x) is not None:
            eventos.setdefault((_partida(x), r), []).append(x)
    linhas, novos = [], []
    sem = dict(kast=None, kast_pct=None, kast_v=None, kast_estado='sem_dados', kast_verificados=None, kast_estimados=None,
               kast_indeterminados=None, kast_pct_max=None, kast_rounds_presente=0)
    novos += [(p, dict(sem)) for p in placar if _partida(p) is None]   # linha sem partida legível: fora do cálculo, sem KAST
    for k in sorted({_partida(p) for p in placar if _partida(p) is not None}):   # nota de partida sem placar: fora
        pl = [p for p in placar if _partida(p) == k]
        # sem o contrato de trocas nesta partida (corrige_troca não rodou), T não tem de onde ler: sem KAST
        if any('troca_verificavel' not in x for (kk, _r), xs in eventos.items() if kk == k for x in xs):
            novos += [(p, dict(sem)) for p in pl]
            continue
        el = ids.elenco(pl)
        notas_k = por_k.get(k, [])

        def chave(nome):
            n = identidade(nome)
            return (el['sid'].get(n) or 'nome:' + n) if n else ''

        def ev(x):
            a, v = identidade(x.get('a')), identidade(x.get('v'))
            return dict(a=chave(x.get('a')), v=chave(x.get('v')), ta=el['time'].get(a), tv=el['time'].get(v),
                        amb_a=a in el['ambiguos'], amb_v=v in el['ambiguos'], mundo=_mundo(x), troca=x.get('troca_verificavel'))
        replay = None
        por_jog = {}
        for n in sorted(notas_k, key=lambda n: (rodada(dict(r=n.get('round'))), str(n.get('steamid')))):
            r = rodada(dict(r=n.get('round')))
            nm = identidade(n.get('nome'))
            sid = ids.steamid64(n.get('steamid'))
            amb = nm in el['ambiguos']
            pj = next((p for p in pl if sid and ids.steamid64(p.get('steamid')) == sid), None) if amb else None
            jog = dict(id=(sid or 'nome:' + nm) if amb else chave(n.get('nome')),
                       equipe=ids.equipe(pj.get('time')) if pj else el['time'].get(nm),
                       chave_ambigua='nome:' + nm if amb else None)
            todos = eventos.get((k, r), [])
            dentro = [ev(x) for x in todos if not fora_do_round(x) and x.get('troca_verificavel') != 'duplicada']
            # assistência: a nota conta pelo round do jogo, que já avançou nos eventos pós-round do round anterior
            # (gravados aqui com t < 0). Só prova assistência DENTRO do round se houver mais do que esses eventos explicam
            na = _assists_nota(n)
            fora = [ev(x) for x in todos if fora_do_round(x)]
            pode = sum(1 for e in fora if e['a'] != jog['id'] and e['v'] != jog['id']
                       and not (jog['equipe'] is not None and not e['amb_v'] and e['tv'] == jog['equipe']))
            if na is None:
                assist = dict(valor=None, motivo='nota do round sem o detalhe das assistências')
            elif na == 0:
                assist = dict(valor=False, fonte='demo')
            elif na > pode:
                assist = dict(valor=True, fonte='demo')
            else:
                assist = dict(valor=None, motivo='assistência da nota pode ser de evento pós-round do round anterior')
            if assist['valor'] is None and assist_replay is not None and not amb:   # homônimos: o contador não é de um só jogador
                if replay is None:
                    try:
                        replay = assist_replay(k) or {}
                    except Exception:
                        replay = {}
                subidas = replay.get((r, nm))
                if subidas is not None:
                    # estimativa: o contador subiu logo depois de um abate de dentro do round que ele pode ter assistido (a
                    # subida sem um abate desses por perto é do pós-round, que o contador do jogo também conta). Abate sem
                    # tempo pode estar em qualquer lugar: com subida, não dá para dizer que não houve
                    alvos = [tempo(x) for x, e in zip(todos, map(ev, todos)) if not fora_do_round(x) and x.get('troca_verificavel') != 'duplicada'
                             and e['a'] != jog['id'] and e['v'] != jog['id']
                             and not (jog['equipe'] is not None and not e['amb_v'] and e['tv'] == jog['equipe'])]
                    if any(t is not None and t0 - 0.02 <= t <= t1 for t0, t1 in subidas for t in alvos):
                        assist = dict(valor=True, fonte='replay')
                    elif subidas and any(t is None for t in alvos):
                        assist = dict(valor=None, motivo='contador subiu e há abate sem tempo no round')
                    else:
                        assist = dict(valor=False, fonte='replay')
            res = kast_e.round_jogador(jog, dentro, assist)
            lin = dict(partida=k, r=r, steamid=n.get('steamid'), nome=n.get('nome'), eu=n.get('eu'), kast_v=kast_e.VERSAO, **res)
            linhas.append(lin)
            por_jog.setdefault(str(n.get('steamid')), []).append(lin)
        for p in pl:
            ls = por_jog.get(str(p.get('steamid')))
            if not ls:
                novos.append((p, dict(kast=None, kast_pct=None, kast_v=kast_e.VERSAO, kast_estado='sem_dados', kast_verificados=None,
                                      kast_estimados=None, kast_indeterminados=None, kast_pct_max=None, kast_rounds_presente=0)))
                continue
            rs = kast_e.resumo(ls)
            novos.append((p, dict(kast=rs['kast'], kast_pct=rs['pct'], kast_v=kast_e.VERSAO, kast_estado=rs['estado'], kast_verificados=rs['verificados'],
                                  kast_estimados=rs['estimados'], kast_indeterminados=rs['indeterminados'], kast_pct_max=rs['pct_max'],
                                  kast_rounds_presente=rs['rounds'])))
    # aplica só depois de calcular tudo: nunca fica parte do placar numa versão e parte na outra
    for p, v in novos:
        if 'kast_gravado' not in p:
            p['kast_gravado'], p['kast_pct_gravado'] = p.get('kast'), p.get('kast_pct')
        p.update(v)
    return linhas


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
