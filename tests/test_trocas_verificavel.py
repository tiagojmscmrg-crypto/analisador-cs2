"""P2 etapa 3.1 — confiabilidade da troca no contrato compartilhado (estat.trocas.verificavel / correcoes.corrige_troca).

A marca estatística (trade_kill/trade_death/vingada_sem_par) não muda; `verificavel` diz o que a fonte comprova.
Casos sintéticos: ordem não comprovada nas duas ordens da lista, tick/sequência que comprovam a ordem, tempo
inválido, identidade ambígua, equipe desconhecida, matador ausente, mundo, eventos pós-round, morte duplicada,
disputa pelo mesmo abate e o limite de ordens; e uma bateria aleatória contra um oráculo por força bruta."""
import itertools
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.correcoes import corrige_troca  # noqa: E402
from app.estat import trocas  # noqa: E402

falhas = 0


def ok(c, msg, extra=''):
    global falhas
    print(('OK   ' if c else 'FALHA') + ' ' + msg + ('' if c else f' {extra}'))
    falhas += 0 if c else 1


def M(t, a, v, ta, tv, **kw):
    return dict(t=t, a=a, v=v, ta=ta, tv=tv, **kw)


def ver(ms):
    cl = trocas.classifica([dict(m) for m in ms])
    return cl, trocas.verificavel(cl)


def est(ms, alvo=0):
    cl, vv = ver(ms)
    return vv[alvo]['estado'], vv[alvo]['estatistico'], vv[alvo]['motivos']


# 1. básicos
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(12, 'A2', 'B', 'a', 'b')])[:2] == ('trocada', 'trocada'), 'troca comprovada pelo tempo')
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(15.01, 'A2', 'B', 'a', 'b')])[:2] == ('nao_trocada', 'nao_trocada'), 'fora da janela: não trocada')
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(11, 'B', 'A3', 'b', 'a'), M(12, 'A2', 'B', 'a', 'b')])[:2] == ('vingada_sem_par', 'vingada_sem_par'),
   'vingada sem par comprovada')
ok(est([M(10, 'A2', 'A1', 'a', 'a')])[0] == 'nao_aplicavel' and est([M(10, 'A1', 'A1', 'a', 'a')])[0] == 'nao_aplicavel'
   and est([M(10, 'A1', 'A1', 'a', 'a', mundo=True)])[0] == 'nao_aplicavel', 'team kill, suicídio e mundo: não aplicável')
# 2. ordem não comprovada, nas duas ordens da lista: o estado verificável não depende da lista; o estatístico, sim
for nome, ms in (('morte antes', [M(10, 'B', 'A1', 'b', 'a'), M(10, 'A2', 'B', 'a', 'b')]), ('troca antes', [M(10, 'A2', 'B', 'a', 'b'), M(10, 'B', 'A1', 'b', 'a')])):
    cl, vv = ver(ms)
    i = next(n for n, m in enumerate(cl) if m['v'] == 'A1')
    ok(vv[i]['estado'] == 'indeterminado' and vv[i]['motivos'] == ['ordem não comprovada'], f'mesmo tempo sem tick ({nome}): indeterminado', vv[i])
    ok(vv[i]['estatistico'] == ('trocada' if nome == 'morte antes' else 'nao_trocada'), f'mesmo tempo sem tick ({nome}): marca estatística histórica preservada', vv[i])
# 3. tick e sequência comprovam a ordem (a da fonte vale mesmo contra a da lista)
for nome, tk, sq, esp in (('tick: morte antes', (100, 101), (None, None), 'trocada'), ('tick: troca antes', (102, 101), (None, None), 'nao_trocada'),
                          ('mesmo tick, seq morte antes', (101, 101), (1, 2), 'trocada'), ('mesmo tick, seq troca antes', (101, 101), (3, 2), 'nao_trocada'),
                          ('mesmo tick sem seq', (101, 101), (None, None), 'indeterminado')):
    for lista in ('morte primeiro', 'troca primeiro'):
        m0 = M(10, 'B', 'A1', 'b', 'a', tick=tk[0], seq=sq[0])
        m1 = M(10, 'A2', 'B', 'a', 'b', tick=tk[1], seq=sq[1])
        cl, vv = ver([m0, m1] if lista == 'morte primeiro' else [m1, m0])
        i = next(n for n, m in enumerate(cl) if m['v'] == 'A1')
        ok(vv[i]['estado'] == esp, f'{nome}, {lista} na lista → {esp}', vv[i])
# CR 3.1: tick inválido (texto, misto, NaN, booleano) nunca comprova ordem nem derruba a regra
for nome, tk in (('texto e número', ('100', 101)), ('NaN', (float('nan'), 101)), ('booleano', (True, 101)), ('fração', (100.5, 101))):
    cl, vv = ver([M(10, 'B', 'A1', 'b', 'a', tick=tk[0]), M(10, 'A2', 'B', 'a', 'b', tick=tk[1])])
    ok(vv[0]['estado'] == 'indeterminado', f'tick inválido ({nome}): ordem não comprovada', vv[0])
# 4. empate que não afeta a classificação não a torna indeterminada
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(12, 'A2', 'B', 'a', 'b'), M(12, 'C', 'A4', 'b', 'a')])[0] == 'trocada', 'empate alheio não afeta')
# 5. a própria morte desconhecida
ok(est([M(10, '', 'A1', None, 'a')])[0::2] == ('indeterminado', ['matador ausente']), 'matador ausente: indeterminado, não mundo')
ok(est([M(10, 'B', 'A1', 'b', 'a', ambigua=True)])[0::2] == ('indeterminado', ['identidade ambígua']), 'identidade ambígua: indeterminado')
ok(est([M(10, 'B', 'A1', None, 'a')])[0::2] == ('indeterminado', ['equipe desconhecida']), 'equipe desconhecida: indeterminado')
# 3.2: a morte de tempo inválido só fica indeterminada se o tempo puder mudar a classificação (alguém abateu o assassino)
ok(est([M(0.0, 'B', 'A1', 'b', 'a', tempo_invalido=True)])[0::2] == ('nao_trocada', []), 'tempo inválido sem abate do assassino: não trocada em todo mundo')
ok(est([M(0.0, 'B', 'A1', 'b', 'a', tempo_invalido=True), M(12, 'A2', 'B', 'a', 'b')])[0::2] == ('indeterminado', ['tempo inválido']),
   'tempo inválido da morte com abate do assassino: indeterminado')
# 6. evento desconhecido que pode ser a morte do assassino na janela
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(12, 'X', 'B', None, 'b')])[0::2] == ('indeterminado', ['equipe desconhecida']),
   'assassino abatido por alguém sem equipe: indeterminado (nunca não trocada)')
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(12, 'nome:Z', 'B', None, 'b', ambigua=True)])[0::2] == ('indeterminado', ['identidade ambígua']),
   'assassino abatido por identidade ambígua: indeterminado')
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(0.0, 'A2', 'B', 'a', 'b', tempo_invalido=True)])[0] == 'indeterminado',
   'abate do assassino com tempo inválido: indeterminado')
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(16, 'X', 'B', None, 'b')])[0] == 'nao_trocada', 'desconhecido fora da janela não afeta')
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(12, 'C', 'B', 'b', 'b')])[0] == 'nao_trocada', 'assassino morto pelo próprio time (conhecido): não trocada')
# 7. disputa pelo mesmo abate
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(11, 'B', 'X', 'b', None), M(12, 'A2', 'B', 'a', 'b')])[0::2] == ('indeterminado', ['equipe desconhecida']),
   'outra vítima do assassino sem equipe disputaria o par: indeterminado')
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(11, '', 'A3', None, 'a'), M(12, 'A2', 'B', 'a', 'b')])[0::2] == ('indeterminado', ['matador ausente']),
   'morte de colega por matador ausente perto da troca: indeterminado')
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(11, 'C', 'A3', 'b', 'a'), M(12, 'A2', 'B', 'a', 'b')])[0] == 'trocada', 'outra morte por outro adversário não disputa')
ok(est([M(9, 'B', 'X', 'b', None), M(10, 'B', 'A1', 'b', 'a'), M(12, 'A2', 'B', 'a', 'b')], 1)[0] == 'trocada',
   'vítima desconhecida ANTES da morte não disputa o par (a mais recente leva)')
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(10, 'B', 'X', 'b', None), M(12, 'A2', 'B', 'a', 'b')])[0] == 'indeterminado',
   'vítima desconhecida no mesmo tempo disputa o par')
# 8. morte duplicada (fonte inconsistente)
ok(est([M(10, 'B', 'A1', 'b', 'a'), M(11, 'A2', 'B', 'a', 'b'), M(13, 'A3', 'B', 'a', 'b')])[0::2] == ('indeterminado', ['morte duplicada']),
   'assassino morre duas vezes: indeterminado')
# 9. limite de ordens: oito eventos no mesmo tempo
big = [M(10, 'B', 'A1', 'b', 'a')] + [M(10, f'C{i}', f'A{i + 2}', 'b', 'a') for i in range(6)] + [M(10, 'A9', 'B', 'a', 'b')]
cl, vv = ver(big)
ok(vv[0]['estado'] == 'indeterminado' and 'ordem não comprovada' in vv[0]['motivos'], 'ordens demais: indeterminado', vv[0])
ok(all(v['estatistico'] == trocas._estado_estatistico(m) for m, v in zip(cl, vv)), 'marca estatística igual à de classifica')

# 10. corrige_troca: campos por linha, pós-round e trade kill comprovada
pl = [dict(partida=1, nome=n, steamid=f'7656119000000{i:04d}', time=t) for i, (n, t) in enumerate(
    [('A1', 'meu'), ('A2', 'meu'), ('A3', 'meu'), ('B1', 'inimigo'), ('B2', 'inimigo'), ('X', '')])]
ks = [dict(partida=1, r=1, t=10.0, a='B1', v='A1', valida=True), dict(partida=1, r=1, t=12.0, a='A2', v='B1', valida=True),
      dict(partida=1, r=2, t=10.0, a='B1', v='A1', valida=True), dict(partida=1, r=2, t=10.0, a='A2', v='B1', valida=True),
      dict(partida=1, r=3, t=10.0, a='B1', v='A1', valida=True), dict(partida=1, r=3, t=12.0, a='A2', v='B1', valida=False, pos_round=True),
      dict(partida=1, r=4, t=10.0, a='B1', v='A1', valida=True), dict(partida=1, r=4, t=11.0, a='X', v='B1', valida=True),
      dict(partida=1, r=5, t=10.0, a='', v='A1', arma='worldent', valida=True), dict(partida=1, r=5, t=11.0, a='A1', v='A1', arma='world', valida=True)]
corrige_troca(ks, pl)
ok([(x['troca_verificavel'], x['trocado']) for x in ks[:2]] == [('trocada', True), ('nao_trocada', False)] and ks[1]['troca_kill_verificavel'] == 'comprovada',
   'kills_all: troca comprovada e trade kill comprovada', [(x['troca_verificavel'], x['troca_kill_verificavel']) for x in ks[:2]])
ok(ks[2]['trocado'] is True and ks[2]['troca_verificavel'] == 'indeterminado' and ks[3]['troca_kill_verificavel'] == 'indeterminada',
   'kills_all: mesmo tempo — trocado (histórico) preservado, verificável indeterminado', (ks[2]['troca_verificavel'], ks[3]['troca_kill_verificavel']))
ok(ks[4]['troca_verificavel'] == 'nao_trocada' and ks[5]['troca_verificavel'] == 'fora_do_round' and ks[5]['troca'] is False,
   'kills_all: abate pós-round não é fato de troca', (ks[4]['troca_verificavel'], ks[5]['troca_verificavel']))
ok(ks[6]['troca_verificavel'] == 'indeterminado' and ks[6]['troca_motivos'] == ['equipe desconhecida'] and ks[6]['trocado'] is False,
   'kills_all: placar com time vazio → indeterminado, nunca adversário', ks[6]['troca_motivos'])
ok((ks[8]['troca_verificavel'], ks[8]['troca_motivos'], ks[9]['troca_verificavel']) == ('indeterminado', ['matador ausente'], 'nao_aplicavel'),
   'kills_all: worldent sem matador = desconhecido; arma world = mundo', (ks[8]['troca_verificavel'], ks[9]['troca_verificavel']))

# CR 3.1: cadeia — a trade kill que também é trade death aponta a morte vingada pela relação `vinga`
kc = [dict(partida=1, r=7, t=10.0, a='B1', v='A1', valida=True), dict(partida=1, r=7, t=11.0, a='A2', v='B1', valida=True),
      dict(partida=1, r=7, t=12.0, a='B2', v='A2', valida=True), dict(partida=1, r=7, t=13.0, a='A3', v='B2', valida=True)]
corrige_troca(kc, pl)
ok([x['troca_verificavel'] for x in kc] == ['trocada', 'trocada', 'trocada', 'nao_trocada'] and
   [x['troca_kill_verificavel'] for x in kc] == [None, 'comprovada', 'comprovada', 'comprovada'],
   'cadeia: trade kill comprovada pela morte que ela vinga', [(x['troca_verificavel'], x['troca_kill_verificavel']) for x in kc])
# CR 3.1 (2ª rodada): troca comprovada pelo tick, contra a ordem da lista, também comprova o abate
kt = [dict(partida=1, r=11, t=10.0, a='B1', v='A1', valida=True, tick=100), dict(partida=1, r=11, t=10.0, a='B1', v='A3', valida=True, tick=99),
      dict(partida=1, r=11, t=12.0, a='A2', v='B1', valida=True)]
corrige_troca(kt, pl)
ok([x['troca_verificavel'] for x in kt] == ['trocada', 'vingada_sem_par', 'nao_trocada'] and kt[2]['troca_kill_verificavel'] == 'comprovada',
   'tick contra a lista: troca e abate comprovados pela ordem da fonte', [(x['troca_verificavel'], x['troca_kill_verificavel']) for x in kt])
ok(ks[3]['troca_kill_verificavel'] == 'indeterminada' and ks[1]['troca_kill_verificavel'] == 'comprovada' and ks[0]['troca_kill_verificavel'] is None,
   'abate que só a ordem não comprovada torna troca: indeterminado')
# CR 3.1: vítima ausente pode ser a morte do assassino
kv = [dict(partida=1, r=8, t=10.0, a='B1', v='A1', valida=True), dict(partida=1, r=8, t=11.0, a='A2', v='', valida=True)]
corrige_troca(kv, pl)
ok((kv[0]['troca_verificavel'], kv[1]['troca_motivos']) == ('indeterminado', ['vítima ausente']) and kv[0]['trocado'] is False,
   'abate com vítima ausente na janela: morte do assassino possível → indeterminado', (kv[0]['troca_verificavel'], kv[1]['troca_motivos']))

# CR 3.1: tempo NaN não desordena o round; gramática numérica única (texto 'inf'/'nan'/'1_0' e booleano não são tempo)
kn = [dict(partida=1, r=9, t=4.0, a='B1', v='A3', valida=True), dict(partida=1, r=9, t=float('nan'), a='B2', v='A2', valida=True),
      dict(partida=1, r=9, t=3.0, a='B1', v='A1', valida=True), dict(partida=1, r=9, t=6.0, a='A2', v='B1', valida=True)]
corrige_troca(kn, pl)
ok([x['id_evento'] for x in kn] == ['1:9:2', '1:9:0', '1:9:1', '1:9:3'] and kn[1]['troca_verificavel'] == 'nao_trocada'
   and kn[2]['troca_verificavel'] == 'vingada_sem_par',
   'NaN vale 0 na ordem (como tempo ausente) e não desordena o round', [x['id_evento'] for x in kn])
from app.correcoes import rodada, tempo  # noqa: E402
ok([tempo(dict(t=v)) for v in (1.5, '2.5', 'inf', 'nan', '1_0', True, float('inf'), None, '')] == [1.5, 2.5, None, None, None, None, None, None, None]
   and [rodada(dict(r=v)) for v in (3, 3.0, '3', '3.5', True, None)] == [3, 3, 3, None, None, None], 'gramática de tempo e round')
kb = [dict(partida=1, r=10, t=True, a='B1', v='A1', valida=True), dict(partida=1, r=10, t=2.0, a='A2', v='B1', valida=True),
      dict(partida=1, r='x', t=1.0, a='B1', v='A3', valida=True)]
corrige_troca(kb, pl)
ok(kb[0]['troca_verificavel'] == 'indeterminado' and kb[0]['troca_motivos'] == ['tempo inválido'] and kb[2]['troca_verificavel'] == 'invalida'
   and kb[2]['id_evento'] is None, 'tempo booleano: inválido; round ilegível: fora de qualquer round', (kb[0]['troca_verificavel'], kb[2]['troca_verificavel']))

# 11. oráculo por força bruta: o estado verificável é o estatístico quando ele é o mesmo em todas as ordens dos empates
def oraculo(ms):
    tx = [trocas._exato(m['t']) for m in ms]
    grupos = {}
    for i, t in enumerate(tx):
        grupos.setdefault(t, []).append(i)
    gs = [g for g in grupos.values() if len(g) > 1]
    res = {i: set() for i in range(len(ms))}
    for combo in itertools.product(*[itertools.permutations(g) for g in gs]):
        ordem = list(range(len(ms)))
        for g, p in zip(gs, combo):
            for slot, idx in zip(sorted(g), p):
                ordem[slot] = idx
        cl = trocas.classifica([dict(ms[i]) for i in ordem])
        for slot, m in enumerate(cl):
            res[ordem[slot]].add('trocada' if m['trade_death'] else 'vingada_sem_par' if m['vingada_sem_par'] else 'nao_trocada')
    return res


rnd = random.Random(31)
dif = n = 0
for _ in range(3000):
    vivos, t, ms = [f'a{i}' for i in range(5)] + [f'b{i}' for i in range(5)], 0.0, []
    for _k in range(rnd.randint(2, 7)):
        v = rnd.choice(vivos)
        ini = [p for p in vivos if p[0] != v[0]]
        a = rnd.choice(ini) if ini and rnd.random() > 0.1 else v
        t = round(t + rnd.choice((0.0, 0.0, 1.0, 2.5, 5.0, 6.0)), 2)
        ms.append(M(t, a, v, a[0], v[0]))
        vivos.remove(v)
    cl, vv = ver(ms)
    orc = oraculo(cl)
    mortes = {}
    for m in cl:
        mortes[m['v']] = mortes.get(m['v'], 0) + 1
    for i, (m, v) in enumerate(zip(cl, vv)):
        if m['tipo'] != 'inimigo':
            continue
        n += 1
        esp = next(iter(orc[i])) if len(orc[i]) == 1 else 'indeterminado'
        if v['estado'] != esp:
            dif += 1
ok(dif == 0 and n > 5000, f'oráculo de ordens: {n} mortes, {dif} diferenças')
print(f'\n{falhas} falha(s)')
sys.exit(1 if falhas else 0)
