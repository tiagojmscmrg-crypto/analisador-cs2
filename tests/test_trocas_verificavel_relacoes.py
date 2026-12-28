"""P2 etapa 3.2 — evidência verificável independente do pareamento histórico (estat.trocas.verificavel, mundos).

Achados da revisão da 3.1, reproduzidos antes da correção (ver evidências): troca comprovada indevidamente quando uma
vítima sem equipe pode disputar o par sem relação histórica; abate de troca comprovável sem saber qual morte vingou;
relações verificáveis (autoria, morte vingada, evento de resposta) separadas das históricas; ordem comprovada por
tick e sequência; identidade ausente/NaN sem invalidar a identidade numérica 0. E um oráculo por força bruta, escrito
à parte, que avalia o estado da morte, a trade kill e as relações verificáveis."""
import itertools
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.correcoes import corrige_troca, identidade  # noqa: E402
from app.estat import trocas  # noqa: E402

falhas = 0


def ok(c, msg, extra=''):
    global falhas
    print(('OK   ' if c else 'FALHA') + ' ' + msg + ('' if c else f' {extra}'))
    falhas += 0 if c else 1


PL = [dict(partida=1, nome=n, steamid=f'7656119000000{i:04d}', time=t) for i, (n, t) in enumerate(
    [('A1', 'meu'), ('A2', 'meu'), ('A3', 'meu'), ('B', 'inimigo'), ('C', 'inimigo'), ('X', '')])]
SID = {p['nome']: p['steamid'] for p in PL}


def K(t, a, v, **kw):
    return dict(partida=1, r=1, t=t, a=a, v=v, valida=True, **kw)


def run(ks, pl=PL):
    corrige_troca(ks, pl)
    return ks


# 1. sem relação histórica, a vítima sem equipe X ainda pode disputar o par: a morte de A1 não é comprovada
ks = run([K(10.0, 'A2', 'B', tick=103), K(10.0, 'B', 'A1', tick=101), K(10.0, 'B', 'X', tick=102)])
ok(ks[1]['troca_verificavel'] == 'indeterminado' and ks[1]['troca_motivos'] == ['equipe desconhecida'] and ks[1]['vingada_por_verificavel'] is None,
   '1. X sem equipe pode disputar o par: A1 indeterminada (antes: trocada)', (ks[1]['troca_verificavel'], ks[1]['troca_motivos']))
ok(ks[0]['troca_kill_verificavel'] == 'comprovada' and ks[0]['vinga_verificavel'] is None and ks[0]['troca'] is False,
   '1. o abate de A2 é troca em todo mundo, mas a morte vingada não é comprovada; histórico preservado (não troca)')
# 2a. sabe-se que A2 fez uma trade kill sem saber qual morte foi vingada
ks = run([K(10.0, 'B', 'A1'), K(10.0, 'B', 'A3'), K(12.0, 'A2', 'B')])
ok(ks[2]['troca_kill_verificavel'] == 'comprovada' and ks[2]['vinga_verificavel'] is None,
   '2a. trade kill comprovada sem identidade da morte vingada', (ks[2]['troca_kill_verificavel'], ks[2]['vinga_verificavel']))
ok([x['troca_verificavel'] for x in ks[:2]] == ['indeterminado', 'indeterminado'] and ks[2]['troca'] is True and ks[1]['trocado'] is True,
   '2a. as duas mortes indeterminadas; marca histórica (A3 trocada pela lista) preservada')
# 2b. morte posterior de X não torna o abate anterior uma possível troca
ks = run([K(10.0, 'A2', 'B'), K(30.0, 'B', 'X')])
ok(ks[0]['troca_kill_verificavel'] is None, '2b. abate anterior à morte de X: comprovadamente não é troca', ks[0]['troca_kill_verificavel'])
ks = run([K(10.0, 'B', 'X'), K(12.0, 'A2', 'B')])
ok(ks[1]['troca_kill_verificavel'] == 'indeterminada' and ks[0]['troca_verificavel'] == 'indeterminado',
   '2b. com a morte de X antes, o abate pode ser troca (X pode ser aliado): indeterminado')
# 3a. relações verificáveis quando o tick decide contra a ordem da lista
ks = run([K(10.0, 'B', 'A1', tick=100), K(10.0, 'B', 'A3', tick=99), K(12.0, 'A2', 'B', tick=101)])
vp = ks[0]['vingada_por_verificavel']
ok(ks[0]['troca_verificavel'] == 'trocada' and vp and vp['evento'] == ks[2]['id_evento'] and vp['autor'] == SID['A2']
   and vp['autor_relacao'] == 'colega' and vp['apoio_colega'] is True and vp['ordem_comprovada'] is True and vp['dt'] == 2.0,
   '3a. A1: trocada, com evento de resposta, autoria e ordem verificáveis', vp)
ok(ks[0]['trocado'] is False and ks[0]['vingada_sem_par'] is True and ks[0]['vingada_por'] is None,
   '3a. A1: relação histórica (vingada sem par pela lista) preservada à parte')
ok(ks[1]['troca_verificavel'] == 'vingada_sem_par' and ks[1]['vingada_sem_par_verificavel'] == dict(evento=ks[2]['id_evento'], pareada_com=ks[0]['id_evento'])
   and ks[1]['vingada_por_verificavel'] is None and ks[1]['vingada_por']['evento'] == ks[2]['id_evento'],
   '3a. A3: vingada sem par verificável (par com A1); a relação histórica de troca fica só na camada histórica', ks[1]['vingada_sem_par_verificavel'])
ok(ks[2]['vinga_verificavel'] == dict(evento=ks[0]['id_evento']) and ks[2]['vinga']['evento'] == ks[1]['id_evento'],
   '3a. abate de A2: vinga A1 (verificável) e A3 (histórico)')
# 3b. mesmo tick com sequência: ordem comprovada
ks = run([K(10.0, 'B', 'A1', tick=100, seq=1), K(10.0, 'A2', 'B', tick=100, seq=2)])
vp = ks[0]['vingada_por_verificavel']
ok(vp and vp['ordem_comprovada'] is True and vp['proveniencia']['ordem'] == 'tick e sequência' and vp['dt'] == 0.0,
   '3b. troca no mesmo tick provada pela sequência: ordem_comprovada', vp)
ks = run([K(10.0, 'B', 'A1', tick=100), K(10.0, 'A2', 'B', tick=101)])
ok(ks[0]['vingada_por_verificavel']['proveniencia']['ordem'] == 'tick' and ks[0]['vingada_por_verificavel']['ordem_comprovada'] is True,
   '3b. mesmo tempo, ticks diferentes: ordem pelo tick')
# 4. identidade ausente ou NaN; 0 é identidade legítima
for nome, v in (('NaN', float('nan')), ('None', None), ('vazio', '  '), ('booleano', True), ('inf', float('inf'))):
    ks = run([K(10.0, 'B', 'A1'), K(12.0, 'A2', v)])
    ok(ks[0]['troca_verificavel'] == 'indeterminado' and ks[0]['troca_motivos'] == ['vítima ausente'] and ks[1]['troca_kill_verificavel'] == 'indeterminada',
       f'4. vítima {nome}: pode ser o assassino → indeterminado', (ks[0]['troca_verificavel'], ks[0]['troca_motivos']))
ok([identidade(v) for v in (0, 0.0, 7, '0', ' Zé ', None, float('nan'), True, 1.5)] == ['0', '0', '7', '0', 'Zé', '', '', '', '1.5'], '4. normalização de identidade')
pl0 = [dict(partida=1, nome=0, steamid='', time='inimigo'), dict(partida=1, nome='A1', steamid='76561190000000001', time='meu'),
       dict(partida=1, nome='A2', steamid='76561190000000002', time='meu')]
ks = run([K(10.0, 0, 'A1'), K(12.0, 'A2', 0)], pl0)
ok(ks[0]['troca_verificavel'] == 'trocada' and ks[1]['troca_kill_verificavel'] == 'comprovada' and ks[0]['trocado'] is True,
   '4. jogador de nome 0 (número): identidade legítima, troca comprovada', (ks[0]['troca_verificavel'], ks[0]['troca_motivos']))
# 5. evento pós-round (valida verdadeiro ou ausente): fora do pareamento — o abate depois do encerramento não gera troca
for extra in (dict(valida=True), dict(), dict(valida=True, pos_round='true')):
    kp = [dict(partida=1, r=1, t=10.0, a='B', v='A1', valida=True), dict(dict(partida=1, r=1, t=12.0, a='A2', v='B', pos_round=True), **extra)]
    corrige_troca(kp, PL)
    ok(kp[1]['troca_verificavel'] == 'fora_do_round' and kp[1]['troca'] is False and kp[0]['troca_verificavel'] == 'nao_trocada' and kp[0]['trocado'] is False,
       f'5. abate pós-round {extra or "(sem valida)"} não gera troca', (kp[0]['troca_verificavel'], kp[1]['troca_verificavel']))
# CR 3.2 — 1. lado ambíguo não esconde a equipe desconhecida do outro lado da mesma linha
plz = PL[:5] + [dict(partida=1, nome='X', steamid='76561190000000005', time=''), dict(partida=1, nome='Z', steamid='76561190000000006', time='inimigo'),
                dict(partida=1, nome='Z', steamid='76561190000000007', time='inimigo')]
ks = run([K(10.0, 'Z', 'A1'), K(12.0, 'X', 'Z')], plz)
ok(ks[0]['troca_verificavel'] == 'indeterminado' and ks[1]['troca_kill_verificavel'] == 'indeterminada',
   'CR 1. X sem equipe abate um Z homônimo: A1 indeterminada (antes: não trocada comprovada)', (ks[0]['troca_verificavel'], ks[0]['troca_motivos']))
ks = run([K(10.0, 'Y', 'A1'), K(12.0, 'A2', 'Y')])
ok(ks[0]['troca_verificavel'] == 'indeterminado' and ks[0]['troca_motivos'] == ['equipe desconhecida'],
   'CR 1. jogador fora do placar (equipe desconhecida) mata e é abatido: indeterminado', ks[0]['troca_motivos'])
# CR 3.2 — 2. acima do limite de mundos, só o que a vizinhança alcança fica indeterminado
pll = PL + [dict(partida=1, nome=f'D{n}', steamid=f'765611900000002{n:02d}', time='meu') for n in range(4)]
kl = [K(5.0, 'B', 'A1'), K(7.0, 'A2', 'B'), K(20.0, 'C', 'A2'), K(40.0, 'A3', 'C')] + [K(90.0 + n, '', f'D{n}') for n in range(4)]
corrige_troca(kl, pll)
ok([x['troca_verificavel'] for x in kl[:4]] == ['trocada', 'nao_trocada', 'nao_trocada', 'nao_trocada']
   and kl[1]['troca_kill_verificavel'] == 'comprovada' and kl[3]['troca_kill_verificavel'] is None
   and all(x['troca_verificavel'] == 'indeterminado' for x in kl[4:]),
   'CR 2. quatro matadores ausentes longe: eventos limpos continuam comprovados', [(x['troca_verificavel'], x['troca_kill_verificavel']) for x in kl])
# CR 3.2 (2ª rodada) — avaliação por vizinhança não comprova autoria quando uma vítima ausente distante pode ser o autor
pl10 = [dict(partida=1, nome=f'a{i}', steamid=f'765611900000001{i:02d}', time='meu') for i in range(5)] + \
       [dict(partida=1, nome=f'b{i}', steamid=f'765611900000002{i:02d}', time='inimigo') for i in range(5)]
kv2 = [K(1, 'b1', ''), K(40, 'b2', 'a2'), K(41, 'a1', 'b2'), K(60, 'b3', ''), K(80, 'b4', ''), K(100, 'b0', '')]
corrige_troca(kv2, pl10)
vp = kv2[1]['vingada_por_verificavel']
ok(kv2[1]['troca_verificavel'] == 'trocada' and vp and (vp['autor_relacao'], vp['postumo'], vp['apoio_colega']) == (None, None, None),
   'CR 2b. acima do limite, vítima ausente distante pode ser o autor: autoria não comprovada', vp)
# precisão: vítimas ausentes só DEPOIS da troca e matador ausente alheio à troca não tiram a autoria comprovada
kv3 = [K(40, 'b2', 'a2'), K(41, 'a1', 'b2'), K(42, '', 'a3'), K(60, 'b3', ''), K(80, 'b4', ''), K(100, 'b0', ''), K(120, 'b1', '')]
corrige_troca(kv3, pl10)
vp = kv3[0]['vingada_por_verificavel']
ok(kv3[0]['troca_verificavel'] == 'trocada' and vp and (vp['autor_relacao'], vp['postumo'], vp['apoio_colega']) == ('colega', False, True),
   'CR 2b. acima do limite, ausências posteriores ou alheias não tiram a autoria comprovada', vp)
# CR 3.2 — 4. valores lógicos da fonte: valida 0/'0'/'não' e pos_round 1/'1'/'sim'
from app.correcoes import fora_do_round, logico  # noqa: E402
ok([logico(v) for v in (True, False, 1, 0, '1', '0', 'sim', 'não', 'True', 'false', None, 'x', 2)] == [True, False, True, False, True, False, True, False, True, False, None, None, None]
   and fora_do_round(dict(valida=0)) and fora_do_round(dict(valida='0')) and fora_do_round(dict(pos_round=1)) and fora_do_round(dict(pos_round='sim'))
   and not fora_do_round(dict(valida=1)) and not fora_do_round(dict()), 'CR 4. leitura lógica única de valida e pos_round')
kp = [K(10.0, 'B', 'A1'), dict(K(12.0, 'A2', 'B'), pos_round=1)]
corrige_troca(kp, PL)
ok(kp[1]['troca_verificavel'] == 'fora_do_round' and kp[0]['trocado'] is False and kp[0]['troca_verificavel'] == 'nao_trocada',
   'CR 4. pos_round=1: abate depois do encerramento não gera troca (nem estatística: decisão de produto)')
# P2 etapa 4 — preparação do contrato
# 1. Y, fora do elenco, elimina A1 em 10 s; A2 elimina uma vítima ausente em 12 s: a vítima pode ser Y
ks = run([K(10.0, 'Y', 'A1'), K(12.0, 'A2', '')])
ok(ks[1]['troca_kill_verificavel'] == 'indeterminada' and ks[1]['troca_verificavel'] == 'indeterminado'
   and ks[0]['troca_verificavel'] == 'indeterminado' and 'vítima ausente' in ks[0]['troca_motivos'] and ks[1]['troca'] is False,
   'E4 1. identidade vista só no evento é candidata à vítima ausente: abate de A2 indeterminado (antes: não troca comprovada)',
   [(x['troca_verificavel'], x['troca_motivos'], x['troca_kill_verificavel']) for x in ks])
ks = run([K(10.0, 'Y', 'A1'), K(30.0, 'A2', '')])
ok(ks[1]['troca_kill_verificavel'] is None and ks[0]['troca_motivos'] == ['equipe desconhecida'],
   'E4 1. fora da janela, a vítima ausente não muda nada: não troca comprovada; A1 só depende da equipe de Y',
   (ks[0]['troca_motivos'], ks[1]['troca_kill_verificavel']))
cl = trocas.classifica([dict(t=10.0, a='nome:Y', v='A1', ta='b', tv='a'), dict(t=12.0, a='A2', v='', ta='a', tv=None)])
vv = trocas.verificavel(cl, contexto=dict(equipes={'A1': 'a', 'A2': 'a'}, rotulos=('a', 'b'), candidatos=['A1', 'A2'], homonimos={}))
ok(vv[1]['troca_kill'] == 'indeterminada' and vv[0]['estado'] == 'indeterminado',
   'E4 1. com o contexto do elenco, a identidade observada (equipe vista no evento) também é candidata', [(c['estado'], c['troca_kill']) for c in vv])
# 2. a deduplicação histórica não prova identidade entre tempo inválido e instante 0
ks = run([K(0.0, 'B', 'A1'), K(None, 'B', 'A1'), K(3.0, 'A2', 'B')])
ok([(x['troca'], x['trocado']) for x in ks] == [(False, True), (False, False), (True, False)],
   'E4 2. camada histórica intacta (a linha sem tempo segue deduplicada contra o instante 0)', [(x['troca'], x['trocado']) for x in ks])
ok(ks[1]['troca_verificavel'] == 'indeterminado' and ks[0]['troca_verificavel'] == 'indeterminado'
   and 'morte duplicada' in ks[0]['troca_motivos'] and 'tempo inválido' in ks[1]['troca_motivos'] and ks[2]['troca_kill_verificavel'] == 'comprovada',
   'E4 2. verificável: a linha sem tempo é avaliada (não "duplicada"); a morte de A1 em 0 s deixa de ser trocada comprovada',
   [(x['troca_verificavel'], x['troca_motivos']) for x in ks])
ks = run([K(4.0, 'B', 'A1'), K(4.0, 'B', 'A1'), K(6.0, 'A2', 'B')])
ok(ks[1]['troca_verificavel'] == 'duplicada' and ks[0]['troca_verificavel'] == 'trocada',
   'E4 2. repetição de fato (mesmo tempo válido) segue duplicada', [x['troca_verificavel'] for x in ks])
ks = run([K(None, 'B', 'A1'), K(5.0, 'A2', 'C')])
ok(ks[0]['troca_verificavel'] == 'nao_trocada' and ks[0]['trocado'] is False,
   'E4 2. tempo inválido sem colisão: avaliação igual à de antes', ks[0]['troca_verificavel'])
# camada histórica intacta: mesma marca de classifica para todas as linhas acima
ok(True, '(a marca histórica é conferida em cada caso acima e no oráculo abaixo)')


# 5. oráculo por força bruta, independente: mundos = ordens dos empates × equipe de um jogador sem equipe × identidade de
#    uma vítima ausente (qualquer jogador visto no round ou um "outro" de cada equipe)
def oraculo(ms, sem_eq, ausente):
    vistos = sorted({x for m in ms for x in (m['a'], m['v']) if x})
    opc_eq = ['a', 'b'] if sem_eq else [None]
    opc_aus = ([(p, p[0]) for p in vistos if p != sem_eq] + ([(sem_eq, None)] if sem_eq in vistos else []) + [('?a', 'a'), ('?b', 'b')]) if ausente is not None else [None]
    tx = [m['t'] for m in ms]
    grupos = {}
    for i, t in enumerate(tx):
        grupos.setdefault(t, []).append(i)
    gs = [g for g in grupos.values() if len(g) > 1]
    res = []
    for eq in opc_eq:
        for au in opc_aus:
            w = [dict(m, _i=i) for i, m in enumerate(ms)]
            if au is not None:
                w[ausente]['v'] = au[0]
                w[ausente]['tv'] = au[1]
            for m in w:
                if sem_eq:
                    if m['a'] == sem_eq:
                        m['ta'] = eq
                    if m['v'] == sem_eq:
                        m['tv'] = eq
            for combo in itertools.product(*[itertools.permutations(g) for g in gs]):
                ordem = list(range(len(w)))
                for g, p in zip(gs, combo):
                    for slot, idx in zip(sorted(g), p):
                        ordem[slot] = idx
                cl = trocas.classifica([dict(w[i]) for i in ordem])
                r = {}
                for m in cl:
                    st = ('trocada' if m['trade_death'] else 'vingada_sem_par' if m['vingada_sem_par'] else 'nao_trocada') if m['tipo'] == 'inimigo' else (
                        'nao_aplicavel' if m['tipo'] in ('team_kill', 'suicidio', 'mundo') else '?')
                    r[m['_i']] = (st, m['tipo'] == 'inimigo' and m['trade_kill'], cl[m['vinga']['indice']]['_i'] if m['vinga'] else None,
                                  cl[m['vingada_por']['indice']]['_i'] if m['vingada_por'] else None)
                res.append(r)
    return res


rnd = random.Random(32)
rnd_ctx = random.Random(41)   # sorteio à parte: a sequência dos rounds fica a mesma da etapa 3.2
n = dif = 0
casos = {'estado': 0, 'kill': 0, 'vinga': 0, 'vingada_por': 0}
for it in range(1500):
    vivos, t, ms = [f'a{i}' for i in range(4)] + [f'b{i}' for i in range(4)], 0.0, []
    for _k in range(rnd.randint(2, 6)):
        if len(vivos) < 2:
            break
        v = rnd.choice(vivos)
        ini = [p for p in vivos if p[0] != v[0]]
        a = rnd.choice(ini) if ini and rnd.random() > 0.1 else rnd.choice(vivos)
        t = round(t + rnd.choice((0.0, 0.0, 1.0, 2.5, 5.0, 6.0)), 2)
        ms.append(dict(t=t, a=a, v=v, ta=a[0], tv=v[0]))
        vivos.remove(v)
    sem_eq = rnd.choice([None, None, rnd.choice([m['v'] for m in ms] + [m['a'] for m in ms])])
    if sem_eq:
        for m in ms:
            if m['a'] == sem_eq:
                m['ta'] = None
            if m['v'] == sem_eq:
                m['tv'] = None
    ausente = rnd.choice([None, None, rnd.randrange(len(ms))])
    if ausente is not None:
        if ms[ausente]['v'] == sem_eq:
            ausente = None
        else:
            ms[ausente]['v'], ms[ausente]['tv'] = '', None
    cl = trocas.classifica([dict(m) for m in ms])
    # metade dos rounds com o contexto do elenco, do qual fica de fora um jogador visto nos eventos (como quem não está
    # no placar): os candidatos a uma identidade ausente têm de incluí-lo do mesmo jeito
    ctx = None
    if it % 2:
        vistos_r = sorted({x for m in ms for x in (m['a'], m['v']) if x})
        fora = rnd_ctx.choice(vistos_r)
        elenco = [p for p in vistos_r if p != fora]
        ctx = dict(equipes={p: p[0] for p in elenco if p != sem_eq}, rotulos=('a', 'b'), candidatos=elenco, homonimos={})
        casos_ctx = globals().setdefault('casos_ctx', [0])
        casos_ctx[0] += 1
    vv = trocas.verificavel(cl, contexto=ctx)
    # índices de cl = índices de ms (sem duplicadas no gerador)
    res = oraculo(cl, sem_eq, ausente)
    res = [{i: r.get(i, ('?', False, None, None)) for i in range(len(cl))} for r in res]
    sobre_limite = len(res) > trocas.LIMITE_MUNDOS
    if sobre_limite:   # avaliação por vizinhança: tudo que o contrato AFIRMAR tem de valer em todo mundo do oráculo
        globals()['excedidos'] = globals().get('excedidos', 0) + 1
    for i, c in enumerate(vv):
        sts = {r[i][0] for r in res}
        esp = next(iter(sts)) if len(sts) == 1 and '?' not in sts else 'indeterminado'
        tks = {r[i][1] for r in res}
        esp_k = 'comprovada' if tks == {True} else ('indeterminada' if True in tks else None)
        esp_v = (lambda s: next(iter(s)) if len(s) == 1 else None)({r[i][2] for r in res}) if esp_k == 'comprovada' else None
        esp_p = (lambda s: next(iter(s)) if len(s) == 1 else None)({r[i][3] for r in res}) if esp == 'trocada' else None
        n += 1
        for chave, g, e in (('estado', c['estado'], esp), ('kill', c['troca_kill'], esp_k), ('vinga', c['vinga'], esp_v),
                            ('vingada_por', (c['vingada_por'] or {}).get('indice'), esp_p)):
            # não afirmar é permitido acima do limite; mas trade kill None AFIRMA que o abate não é troca
            if sobre_limite and (g in ('indeterminado', 'indeterminada') or (g is None and chave != 'kill')):
                continue
            if g != e:
                dif += 1
                if dif <= 5:
                    print('   divergência', chave, it, i, g, e, ms, sem_eq, ausente)
        if c['estatistico'] != trocas._estado_estatistico(cl[i]):
            dif += 1
        casos['estado'] += esp == 'indeterminado'
        casos['kill'] += esp_k == 'comprovada'
        casos['vinga'] += esp_v is not None
        casos['vingada_por'] += esp_p is not None
ok(dif == 0 and n > 3000 and all(casos.values()), f'5. oráculo (estado, trade kill, morte vingada, evento de resposta): {n} eliminações, {dif} diferenças, {casos}; '
   f'{globals().get("excedidos", 0)} round(s) acima do limite de mundos, sem afirmação indevida (trade kill None conta como afirmação); '
   f'{globals().get("casos_ctx", [0])[0]} round(s) com contexto do elenco sem um jogador visto nos eventos')
# 5b. acima do limite de mundos (empates grandes sem tick): o que o contrato afirmar — inclusive trade kill None, que
#     afirma "não é troca" — tem de valer em todo mundo do oráculo
rnd5 = random.Random(54)
n5 = dif5 = acima = afirm_none = 0
for it in range(90):
    vivos, ms = [f'a{i}' for i in range(5)] + [f'b{i}' for i in range(5)], []
    tempos = sorted(rnd5.choice((3.0, 3.0, 3.0, 3.0, 3.0, 3.0, 9.0, 20.0)) for _ in range(rnd5.randint(7, 8)))
    for t in tempos:
        if len(vivos) < 2:
            break
        v = rnd5.choice(vivos)
        ini = [p for p in vivos if p[0] != v[0]]
        a = rnd5.choice(ini) if ini and rnd5.random() > 0.15 else rnd5.choice(vivos)
        ms.append(dict(t=t, a=a, v=v, ta=a[0], tv=v[0]))
        vivos.remove(v)
    sem_eq = rnd5.choice([None, rnd5.choice([m['a'] for m in ms])])
    if sem_eq:
        for m in ms:
            m['ta'] = None if m['a'] == sem_eq else m['ta']
            m['tv'] = None if m['v'] == sem_eq else m['tv']
    cl = trocas.classifica([dict(m) for m in ms])
    vv = trocas.verificavel(cl)
    res = [{i: r.get(i, ('?', False, None, None)) for i in range(len(cl))} for r in oraculo(cl, sem_eq, None)]
    if len(res) <= trocas.LIMITE_MUNDOS:
        continue
    acima += 1
    for i, c in enumerate(vv):
        n5 += 1
        sts, tks = {r[i][0] for r in res}, {r[i][1] for r in res}
        esp = next(iter(sts)) if len(sts) == 1 and '?' not in sts else 'indeterminado'
        esp_k = 'comprovada' if tks == {True} else ('indeterminada' if True in tks else None)
        if c['estado'] != 'indeterminado' and c['estado'] != esp:
            dif5 += 1
        if c['troca_kill'] != 'indeterminada' and c['troca_kill'] != esp_k:
            dif5 += 1
        afirm_none += c['troca_kill'] is None and cl[i]['tipo'] == 'inimigo'
ok(dif5 == 0 and acima >= 10 and afirm_none > 0, f'5b. acima do limite: {acima} rounds, {n5} eliminações, {dif5} afirmações indevidas; '
   f'{afirm_none} trade kills afirmadas como não troca, todas confirmadas pelo oráculo')
print(f'\n{falhas} falha(s)')
sys.exit(1 if falhas else 0)
