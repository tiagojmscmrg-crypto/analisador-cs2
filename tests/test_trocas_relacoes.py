"""P2 etapa 1: relações independentes de troca (`vinga` / `vingada_por`) e auto-vingança póstuma.

Garante que as relações novas não mudam nada do que a P1 aprovou (marcas, par, dt, vingada sem par: comparação com a
implementação de referência da P1 em rounds aleatórios) e que cada eliminação guarda as duas relações numa cadeia."""
import copy
import os
import random
import sys
from decimal import Decimal

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from app.estat import trocas  # noqa: E402
from app.correcoes import corrige_troca  # noqa: E402

falhas = 0


def ok(cond, nome, info=None):
    global falhas
    if cond:
        print('OK   ', nome)
    else:
        falhas += 1
        print('FALHA', nome, '' if info is None else info)


def classifica_p1(mortes, janela=5.0):
    """Referência: o pareamento como aprovado na P1 (81f3a3f), sem as relações."""
    ms = trocas.sem_duplicadas(mortes)
    for m in ms:
        m['tipo'] = trocas.tipo(m)
        m['trade_kill'] = m['trade_death'] = m['vingada_sem_par'] = False
        m['par'] = m['dt'] = None
    jan = trocas._exato(janela)
    tx = [trocas._exato(m.get('t')) for m in ms]
    for i, q in enumerate(ms):
        if q['tipo'] != 'inimigo' or tx[i] is None:
            continue
        cand = [j for j in range(i) if ms[j]['tipo'] == 'inimigo' and ms[j]['a'] == q['v'] and ms[j]['tv'] == q['ta']
                and tx[j] is not None and 0 <= tx[i] - tx[j] <= jan]
        livres = [j for j in cand if not ms[j]['trade_death']]
        if livres:
            j = max(livres, key=lambda j: (tx[j], j))
            ms[j]['trade_death'], ms[j]['par'], ms[j]['dt'] = True, i, round(float(tx[i] - tx[j]), 2)
            q['trade_kill'], q['par'], q['dt'] = True, j, ms[j]['dt']
            for o in livres:
                if o != j:
                    ms[o]['vingada_sem_par'] = True
    return ms


def M(t, a, v, ta, tv, **kw):
    return dict(t=t, a=a, v=v, ta=ta, tv=tv, **kw)


def cl(ms, janela=5.0):
    return trocas.classifica([dict(m) for m in ms], janela)


# 1. exemplo da revisão: B1 mata A1 (10 s); A2 mata B1 (11 s); B2 mata A2 (14 s)
r = cl([M(10.0, 'B1', 'A1', 'B', 'A', id='e0'), M(11.0, 'A2', 'B1', 'A', 'B', id='e1'), M(14.0, 'B2', 'A2', 'B', 'A', id='e2')])
ok(r[1]['trade_kill'] and r[1]['trade_death'], 'cadeia: o evento do meio é trade kill e trade death')
ok(r[1]['vinga']['evento'] == 'e0' and r[1]['vinga']['dt'] == 1.0, 'cadeia: relação anterior preservada (vinga e0, 1 s)', r[1]['vinga'])
ok(r[1]['vingada_por']['evento'] == 'e2' and r[1]['vingada_por']['dt'] == 3.0, 'cadeia: relação posterior preservada (vingada por e2, 3 s)', r[1]['vingada_por'])
ok(r[1]['par'] == 2 and r[1]['dt'] == 3.0, 'compatibilidade: par/dt continuam como na P1 (relação de trade death)', (r[1]['par'], r[1]['dt']))
ok(r[0]['vingada_por']['indice'] == 1 and r[2]['vinga']['indice'] == 1 and r[0]['vinga'] is None and r[2]['vingada_por'] is None,
   'cadeia: pontas com uma relação só, recíprocas pelo índice')

# 2. cadeia com intervalos diferentes e quatro elos (relações recíprocas encadeadas)
r = cl([M(1.0, 'A1', 'B1', 'A', 'B'), M(1.25, 'B2', 'A1', 'B', 'A'), M(6.0, 'A2', 'B2', 'A', 'B'), M(6.5, 'B3', 'A2', 'B', 'A')])
ok([x['trade_kill'] for x in r] == [False, True, True, True] and [x['trade_death'] for x in r] == [True, True, True, False], 'quatro elos: marcas')
ok([x['vinga']['dt'] if x['vinga'] else None for x in r] == [None, 0.25, 4.75, 0.5], 'quatro elos: intervalos de vinga', [x['vinga'] for x in r])
ok([x['vingada_por']['dt'] if x['vingada_por'] else None for x in r] == [0.25, 4.75, 0.5, None], 'quatro elos: intervalos de vingada_por')
ok(all(r[x['vinga']['indice']]['vingada_por']['indice'] == i for i, x in enumerate(r) if x['vinga']), 'quatro elos: cada relação tem a recíproca')

# 3. auto-vingança póstuma: B mata A (10 s); A, já morto, mata B com granada (11,2 s)
r = cl([M(10.0, 'B', 'A', 'b', 'a'), M(11.2, 'A', 'B', 'a', 'b', arma='hegrenade')])
ok(r[0]['trade_death'] and r[1]['trade_kill'], 'póstuma: continua troca estatística (placar e totais)')
ok(r[0]['vingada_por']['autor_relacao'] == 'propria_vitima' and r[1]['vinga']['autor_relacao'] == 'propria_vitima', 'póstuma: autoria própria explícita nas duas pontas')
ok(r[0]['vingada_por']['postumo'] and not r[0]['vingada_por']['apoio_colega'], 'póstuma: sem apoio de colega')
r = cl([M(10.0, 'B', 'A', 'b', 'a'), M(11.2, 'C', 'B', 'a', 'b')])
ok(r[0]['vingada_por']['autor_relacao'] == 'colega' and r[0]['vingada_por']['autor'] == 'C' and r[0]['vingada_por']['apoio_colega']
   and not r[0]['vingada_por']['postumo'], 'troca por colega vivo: autoria de colega, com apoio')
# revisão interna: B mata A1 (10 s) e A2 (11 s); A1, já morto, mata B (12 s, granada) — o par fica com A2
r = cl([M(10.0, 'B', 'A1', 'b', 'a', id='e0'), M(11.0, 'B', 'A2', 'b', 'a', id='e1'), M(12.0, 'A1', 'B', 'a', 'b', id='e2', arma='hegrenade')])
ok(r[2]['vinga']['evento'] == 'e1' and r[0]['vingada_sem_par'], 'colega já morto: pareamento oficial da P1 mantido (morte mais recente)')
ok(r[2]['vinga']['autor_relacao'] == 'colega_ja_morto' and r[2]['vinga']['postumo'] and not r[2]['vinga']['apoio_colega']
   and r[1]['vingada_por']['autor_relacao'] == 'colega_ja_morto', 'colega já morto: abate póstumo, nunca apoio tático de colega', r[2]['vinga'])

# 4. fronteira exata e proveniência da ordem
r = cl([M(7.3, 'B', 'A', 'b', 'a'), M(12.3, 'C', 'B', 'a', 'b')])
ok(r[0]['vingada_por']['dt'] == 5.0 and r[0]['vingada_por']['proveniencia']['ordem'] == 'tempo', '7,30 → 12,30: intervalo exato de 5 s', r[0]['vingada_por'])
r = cl([M(5.0, 'B', 'A', 'b', 'a', tick=320), M(5.0, 'C', 'B', 'a', 'b', tick=320)])
ok(r[0]['vingada_por']['dt'] == 0.0 and r[0]['vingada_por']['proveniencia']['ordem'] == 'mesmo tick, ordem dos eventos', 'mesmo tick: ordem pela sequência dos eventos registrada')
r = cl([M(5.0, 'B', 'A', 'b', 'a'), M(5.0, 'C', 'B', 'a', 'b')])
ok(r[0]['vingada_por']['proveniencia']['ordem'] == 'mesmo tempo registrado, ordem dos eventos sem tick', 'mesmo tempo sem tick: proveniência não afirma simultaneidade nem tick')
r = cl([M(5.0, 'B', 'A', 'b', 'a'), M(10.001, 'C', 'B', 'a', 'b')])
ok(r[0]['vingada_por'] is None and r[1]['vinga'] is None, '5,001 s: sem relação')

# 5. vingada sem par, duplicada, tempo inválido, desconhecido: sem relação inventada
r = cl([M(1.0, 'B', 'A1', 'b', 'a'), M(2.0, 'B', 'A2', 'b', 'a'), M(3.0, 'C', 'B', 'a', 'b')])
ok(r[0]['vingada_sem_par'] and r[0]['vingada_por'] is None and r[1]['vingada_por']['indice'] == 2, 'vingada sem par: sem relação; a mais recente fica com o par')
r = cl([M(1.0, 'B', 'A', 'b', 'a'), M(1.0, 'B', 'A', 'b', 'a'), M(2.0, 'C', 'B', 'a', 'b')])
ok(len(r) == 2 and r[0]['vingada_por']['indice'] == 1, 'duplicada: fica fora e não cria relação')
r = cl([M('x', 'B', 'A', 'b', 'a'), M(2.0, 'C', 'B', 'a', 'b')])
ok(r[0]['vingada_por'] is None and r[1]['vinga'] is None, 'tempo inválido: sem relação')
r = cl([M(1.0, 'B', 'A', 'b', None), M(2.0, 'C', 'B', 'a', 'b')])
ok(r[0]['vingada_por'] is None and r[1]['vinga'] is None, 'time desconhecido: sem relação')

# 5b. confiabilidade da autoria póstuma (etapa 2): só morte anterior comprovada afirma que o autor já estava morto
def pos(ms):
    r = cl(ms)
    ref = classifica_p1([dict(m) for m in ms])
    iguais = all(all(x[c] == y[c] for c in ('trade_kill', 'trade_death', 'par', 'dt', 'vingada_sem_par')) for x, y in zip(r, ref))
    return r, iguais


base_ = [M(10.0, 'B', 'A2', 'b', 'a')]
casos = [
    ('morte anterior com identidade ambígua', [M(5.0, 'X', 'A1', 'b', 'a', ambigua=True)], None, ['identidade ambígua'], None),
    ('morte anterior com tempo inválido', [M('x', 'X', 'A1', 'b', 'a')], None, ['tempo inválido'], None),
    ('morte anterior no mesmo tempo, sem tick', [M(12.0, 'X', 'A1', 'b', 'a')], None, ['ordem não comprovada'], None),
    ('morte anterior comprovada por tempo menor', [M(5.0, 'X', 'A1', 'b', 'a')], True, [], False),
    ('sem morte anterior do autor', [], False, [], True),
]
for nome, extra, post, mot, apoio in casos:
    ms = base_ + extra + [M(12.0, 'A1', 'B', 'a', 'b', tick=None)]
    ms = sorted(ms, key=lambda m: (0 if m['v'] == 'A2' else 1 if m['v'] == 'A1' else 2))
    r, iguais = pos(ms)
    t = next(x for x in r if x['a'] == 'A1')
    v = t['vinga']
    esp_rel = 'colega_ja_morto' if post else 'colega'
    ok(iguais and v and v['postumo'] is post and v['postumo_incerto'] == mot and v['apoio_colega'] is apoio and v['autor_relacao'] == esp_rel,
       f'autoria: {nome} → postumo={post}, apoio_colega={apoio}; pareamento igual à P1', v)
# tempo substituído pelo chamador (ausente no dado): pareia como antes, mas não comprova a morte anterior
r, iguais = pos([M(10.0, 'B', 'A2', 'b', 'a'), M(0.0, 'X', 'A1', 'b', 'a', tempo_invalido=True), M(12.0, 'A1', 'B', 'a', 'b')])
ok(iguais and r[2]['vinga']['postumo'] is None and r[2]['vinga']['postumo_incerto'] == ['tempo inválido'], 'tempo marcado como inválido pelo chamador → postumo=None', r[2]['vinga'])
# mesmo tempo com tick: tick menor ou mesma sequência anterior comprovam; mesmo tick sem sequência não
for nome, tk, sq, esp in (('tick anterior', (318, 320), (None, None), True), ('mesmo tick, sequência anterior', (320, 320), (7, 9), True),
                          ('mesmo tick, sem sequência', (320, 320), (None, None), None)):
    ms = [M(10.0, 'B', 'A2', 'b', 'a'), M(12.0, 'X', 'A1', 'b', 'a', tick=tk[0], seq=sq[0]), M(12.0, 'A1', 'B', 'a', 'b', tick=tk[1], seq=sq[1])]
    r, iguais = pos(ms)
    v = r[2]['vinga']
    ok(iguais and v['postumo'] is esp, f'autoria no mesmo tempo: {nome} → postumo={esp}', v)
# morte do autor com o mesmo tempo registrado, nas duas ordens da lista (caso real 9:13:2 / 9:13:3, 27,77 s)
def autor_morto(ordem_morte_primeiro, tick=None, seq=None):
    morte = M(27.77, 'X', 'A1', 'b', 'a', tick=tick[0] if tick else None, seq=seq[0] if seq else None)
    troca = M(27.77, 'A1', 'B', 'a', 'b', tick=tick[1] if tick else None, seq=seq[1] if seq else None)
    ms = [M(25.0, 'B', 'A2', 'b', 'a')] + ([morte, troca] if ordem_morte_primeiro else [troca, morte])
    r, iguais = pos(ms)
    return next(x for x in r if x['a'] == 'A1')['vinga'], iguais


for primeiro in (True, False):
    lado = 'morte antes da troca na lista' if primeiro else 'morte depois da troca na lista'
    v, iguais = autor_morto(primeiro)
    ok(iguais and v['postumo'] is None and v['apoio_colega'] is None and v['postumo_incerto'] == ['ordem não comprovada'],
       f'mesmo tempo, sem tick, {lado}: autoria incerta (não é colega vivo comprovado)', v)
    for nome, tk, sq, esp in (('tick da morte anterior', (100, 101), None, True), ('tick da morte posterior', (102, 101), None, False),
                              ('mesmo tick, sequência da morte anterior', (101, 101), (3, 4), True),
                              ('mesmo tick, sequência da morte posterior', (101, 101), (5, 4), False),
                              ('mesmo tick, sem sequência', (101, 101), None, None)):
        v, iguais = autor_morto(primeiro, tk, sq)
        ok(iguais and v['postumo'] is esp and v['apoio_colega'] is ({True: False, False: True, None: None}[esp]),
           f'mesmo tempo, {nome}, {lado} → postumo={esp}', v)
# morte do autor DEPOIS no tempo: nunca torna a autoria incerta, nem com identidade ambígua ou tempo inválido da troca
for extra, nome in ((dict(ambigua=True), 'identidade ambígua'), (dict(), 'comum')):
    ms = [M(10.0, 'E', 'T', 'b', 'a'), M(12.0, 'A', 'E', 'a', 'b'), dict(M(40.0, 'Z', 'A', 'b', 'a'), **extra)]
    r, iguais = pos(ms)
    v = r[1]['vinga']
    ok(iguais and v['postumo'] is False and v['apoio_colega'] is True and v['postumo_incerto'] == [],
       f'morte posterior do autor ({nome}) não deixa a autoria incerta', v)
# tempo inválido não prova que a morte do autor foi posterior: a autoria continua incerta (inf, NaN, troca sem tempo)
for nome, morte, troca in (('morte em inf', dict(t=float('inf'), tempo_invalido=True), {}), ('morte em NaN', dict(t=float('nan'), tempo_invalido=True), {}),
                           ('troca sem tempo', dict(t=3.0), dict(t=0.0, tempo_invalido=True))):
    ms = [M(0.0 if troca else 10.0, 'E', 'T', 'b', 'a'), dict(M(12.0, 'A', 'E', 'a', 'b'), **troca), dict(M(40.0, 'Z', 'A', 'b', 'a'), **morte)]
    v = cl(ms)[1]['vinga']
    ok(v is not None and v['postumo'] is None and v['apoio_colega'] is None and v['postumo_incerto'] == ['tempo inválido'],
       f'{nome}: morte do autor depois na lista com tempo inválido → autoria incerta', v)
# auto-vingança no mesmo tempo sem tick: autoria própria pela identidade, mas "já morto" não comprovado
r, iguais = pos([M(10.0, 'B', 'A', 'b', 'a'), M(10.0, 'A', 'B', 'a', 'b')])
v = r[1]['vinga']
ok(iguais and v['autor_relacao'] == 'propria_vitima' and v['postumo'] is None and v['apoio_colega'] is False and r[0]['trade_death'],
   'auto-vingança no mesmo tempo sem tick: própria vítima, póstumo não comprovado, troca estatística mantida', v)

# 6. propriedade: em rounds aleatórios, marcas/par/dt/vingada sem par idênticos à P1 e relações coerentes
random.seed(20261226)
dif = inc = cadeias = postumas = 0
for n in range(20000):
    ev, t = [], round(random.uniform(0, 5), 2)
    vivos = {'a': ['A1', 'A2', 'A3'], 'b': ['B1', 'B2', 'B3']}
    for _ in range(random.randint(1, 6)):
        t = round(t + random.choice([0, 0, 0.01, 0.5, 1.0, 2.37, 4.99, 5.0, 5.01, 6.0]), 2)
        ta = random.choice('ab')
        tv = 'b' if ta == 'a' else 'a'
        if not vivos[tv]:
            break
        # matador do time ta (vivo ou já morto: o morto cobre a auto-vingança póstuma); 5%: identidade do outro time
        a = random.choice(['A1', 'A2', 'A3'] if ta == 'a' else ['B1', 'B2', 'B3'])
        if random.random() < 0.05:
            a = random.choice(vivos[tv])
        v = random.choice(vivos[tv])
        vivos[tv].remove(v)
        ev.append(M(t, a, v, ta if random.random() > 0.02 else None, tv, id=f'{n}:{len(ev)}'))
    r1 = classifica_p1(copy.deepcopy(ev))
    r2 = trocas.classifica(copy.deepcopy(ev))
    for x, y in zip(r1, r2):
        if any(x[c] != y[c] for c in ('tipo', 'trade_kill', 'trade_death', 'vingada_sem_par', 'par', 'dt')):
            dif += 1
    for i, y in enumerate(r2):
        cadeias += bool(y['vinga'] and y['vingada_por'])
        postumas += bool(y['vinga'] and y['vinga']['autor_relacao'] == 'propria_vitima')
        if y['vinga']:
            # autoria conferida de forma independente: o autor já tinha morrido antes no round? (sem tick no gerador:
            # morte anterior com tempo menor = comprovado; só com o mesmo tempo = não comprovado)
            ant = [r2[o]['t'] for o in range(len(r2)) if o != i and r2[o]['v'] == y['a'] and r2[o]['t'] <= y['t']]
            morto_antes = True if any(t0 < y['t'] for t0 in ant) else (None if ant else False)
            esp = 'propria_vitima' if y['a'] == r2[y['vinga']['indice']]['v'] else ('colega_ja_morto' if morto_antes else 'colega')
            apoio = (None if morto_antes is None else morto_antes is False) if esp == 'colega' else False
            inc += y['vinga']['autor_relacao'] != esp or y['vinga']['postumo'] is not morto_antes or y['vinga']['apoio_colega'] is not apoio
            postumas += esp == 'colega_ja_morto'
        bad = (bool(y['vinga']) != y['trade_kill']) or (bool(y['vingada_por']) != y['trade_death'])
        if y['vinga']:
            j = y['vinga']['indice']
            bad |= r2[j]['vingada_por'] is None or r2[j]['vingada_por']['indice'] != i or r2[j]['vingada_por']['dt'] != y['vinga']['dt']
            bad |= y['vinga']['evento'] != r2[j].get('id') or Decimal(repr(y['t'])) - Decimal(repr(r2[j]['t'])) != Decimal(repr(y['vinga']['dt']))
            if not y['vingada_por']:
                bad |= y['par'] != j or y['dt'] != round(y['vinga']['dt'], 2)
        if y['vingada_por'] and not y['vinga']:
            bad |= y['par'] != y['vingada_por']['indice']
        inc += bad
ok(dif == 0, f'20000 rounds aleatórios: marcas, par, dt e vingada sem par idênticos à P1 ({dif} diferenças)')
ok(inc == 0 and cadeias > 0 and postumas > 0, f'relações coerentes e recíprocas, intervalo exato e autoria ({inc} incoerências; {cadeias} cadeias e {postumas} póstumas exercitadas)')

# 7. kills_all corrigido: identidade do evento, relações gravadas, compatibilidade
pl = [dict(partida=1, nome='A1', time='meu', steamid='76561190000000001'), dict(partida=1, nome='A2', time='meu', steamid='76561190000000002'),
      dict(partida=1, nome='B1', time='adv', steamid='76561190000000003'), dict(partida=1, nome='B2', time='adv', steamid='76561190000000004')]
ks = [dict(partida=1, r=3, t=14.0, a='B2', v='A2', valida=True, pos_round=False), dict(partida=1, r=3, t=10.0, a='B1', v='A1', valida=True, pos_round=False),
      dict(partida=1, r=3, t=11.0, a='A2', v='B1', valida=True, pos_round=False), dict(partida=1, r=3, t=-3.0, a='A1', v='B2', valida=False, pos_round=False)]
corrige_troca(ks, pl)
by = {x['id_evento']: x for x in ks}
ok(sorted(by) == ['1:3:0', '1:3:1', '1:3:2', '1:3:3'], 'kills_all: identidade partida:round:posição', sorted(by))
meio = next(x for x in ks if x['a'] == 'A2')
ok(meio['troca'] and meio['trocado'] and meio['vinga']['evento'] == '1:3:1' and meio['vingada_por']['evento'] == '1:3:3'
   and meio['vinga']['dt'] == 1.0 and meio['vingada_por']['dt'] == 3.0, 'kills_all: as duas relações da cadeia com intervalos próprios', meio)
ok('indice' not in meio['vinga'] and meio['vinga']['proveniencia']['regra'] == 'estat.trocas.classifica', 'kills_all: relação sem índice interno, com proveniência')
inv = next(x for x in ks if x['valida'] is False)
ok(inv['vinga'] is None and inv['vingada_por'] is None and not inv['troca'], 'kills_all: linha inválida sem relação')
ok(all(x['vingada_sem_par'] is False for x in ks), 'kills_all: vingada_sem_par gravado (False sem disputa)')
# vingada sem par publicada por linha: B1 mata A1 (10,0) e A2 (11,0); o colega A3 abate B1 (12,0)
pl2 = pl + [dict(partida=1, nome='A3', time='meu', steamid='76561190000000005')]
ks2 = [dict(partida=1, r=4, t=10.0, a='B1', v='A1', valida=True), dict(partida=1, r=4, t=11.0, a='B1', v='A2', valida=True),
       dict(partida=1, r=4, t=12.0, a='A3', v='B1', valida=True)]
corrige_troca(ks2, pl2)
ok([x['trocado'] for x in ks2] == [False, True, False] and [x['vingada_sem_par'] for x in ks2] == [True, False, False]
   and ks2[0]['vingada_por'] is None and ks2[2]['vinga']['evento'] == '1:4:1',
   'kills_all: vingada_sem_par publicada na morte não pareada (a mais recente leva o par)', [(x['trocado'], x['vingada_sem_par']) for x in ks2])

# morte pelo mundo só com evidência explícita (arma); matador ausente sozinho é desconhecido
ksm = [dict(partida=1, r=5, t=8.0, a='', v='A1', arma='worldent', valida=True), dict(partida=1, r=5, t=9.0, a='A2', v='A2', arma='world', valida=True),
       dict(partida=1, r=5, t=9.5, a='', v='A3', arma='planted_c4', valida=True)]
corrige_troca(ksm, pl2)
from app.correcoes import _mundo  # noqa: E402
cm = trocas.classifica([dict(t=x['t'], a=x['a'], v=x['v'], ta='meu', tv='meu', mundo=_mundo(x)) for x in ksm])
ok([m['tipo'] for m in cm] == ['desconhecido', 'mundo', 'mundo'], 'arma world/planted_c4 = mundo; worldent sem matador = desconhecido', [m['tipo'] for m in cm])

print(f'\n{falhas} falha(s)')
sys.exit(1 if falhas else 0)
