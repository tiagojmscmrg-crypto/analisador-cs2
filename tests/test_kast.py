"""P2 etapa 4 — KAST pela definição única (estat.kast) lendo o contrato de trocas (correcoes.corrige_kast).

Componentes verdadeiros, falsos ou desconhecidos; falta de informação nunca vira falso; eventos pós-round (gravados no
round seguinte com t < 0) fora de round nenhum; assistência verificada (assistente do player_death, pela nota do round),
estimada (contador do placar no replay) ou desconhecida; resultado e qualidade por round; valor gravado preservado ao
lado do recalculado (kast_v = 2), sem misturar versões. Dados sintéticos."""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.correcoes import contadores_assist_replay, corrige_kast, corrige_troca  # noqa: E402
from app.estat import kast  # noqa: E402

falhas = 0


def ok(c, msg, extra=''):
    global falhas
    print(('OK   ' if c else 'FALHA') + ' ' + msg + ('' if c else f' {extra}'))
    falhas += 0 if c else 1


# ---------------------------------------------------------------- 1. definição (estat.kast.round_jogador)
EU = dict(id='eu', equipe='meu')


def E(a, v, ta='meu', tv='adv', troca='nao_trocada', **kw):
    return dict(dict(a=a, v=v, ta=ta, tv=tv, amb_a=False, amb_v=False, mundo=False, troca=troca), **kw)


DEMO_N = dict(valor=False, fonte='demo')
r = kast.round_jogador(EU, [E('eu', 'b1')], DEMO_N)
ok((r['K'], r['S'], r['T'], r['kast'], r['qualidade']) == (True, True, 'n/a', True, 'verificado'), '1. abate de adversário: K; sobreviveu: T não se aplica', r)
r = kast.round_jogador(EU, [E('eu', 'a2', tv='meu')], DEMO_N)
ok(r['K'] is False and r['kast'] is True, '1. team kill não é K (e sobreviveu)', r)
r = kast.round_jogador(EU, [E('eu', 'eu', tv='meu')], DEMO_N)
ok((r['K'], r['S'], r['T'], r['kast']) == (False, False, False, False), '1. suicídio: nem K nem S; T falso (morte não trocada)', r)
r = kast.round_jogador(EU, [E('b1', 'eu', 'adv', 'meu', troca='trocada')], DEMO_N)
ok((r['S'], r['T'], r['kast'], r['qualidade']) == (False, True, True, 'verificado'), '1. morte trocada pelo contrato: T', r)
for st in ('nao_trocada', 'vingada_sem_par', 'nao_aplicavel'):
    r = kast.round_jogador(EU, [E('b1', 'eu', 'adv', 'meu', troca=st)], DEMO_N)
    ok(r['T'] is False and r['kast'] is False and r['qualidade'] == 'verificado', f'1. morte {st}: T falso, round não conta', r)
r = kast.round_jogador(EU, [E('b1', 'eu', 'adv', 'meu', troca='indeterminado')], DEMO_N)
ok(r['T'] is None and r['kast'] is None and r['qualidade'] == 'indeterminado' and any(m.startswith('T:') for m in r['motivos']),
   '1. troca indeterminada no contrato: T desconhecido, round indeterminado (não vira falso)', r)
r = kast.round_jogador(EU, [E('b1', 'eu', 'adv', 'meu', troca='indeterminado'), E('eu', 'b2')], DEMO_N)
ok(r['T'] is None and r['kast'] is True and r['qualidade'] == 'verificado', '1. um componente verdadeiro basta, mesmo com outro desconhecido', r)
# identidade/equipe desconhecida
r = kast.round_jogador(EU, [E('', 'b1', ta=None), E('b2', 'eu', 'adv', 'meu')], DEMO_N)
ok(r['K'] is None and r['kast'] is None, '1. matador ausente de um adversário: K desconhecido (pode ser ele)', r)
r = kast.round_jogador(EU, [E('', 'a2', ta=None, tv='meu'), E('b2', 'eu', 'adv', 'meu')], DEMO_N)
ok(r['K'] is False, '1. matador ausente de um aliado: não pode ser abate de adversário dele', r)
r = kast.round_jogador(EU, [E('', 'a2', ta=None, tv='meu', mundo=True), E('b2', 'eu', 'adv', 'meu')], DEMO_N)
ok(r['K'] is False, '1. morte pelo mundo com evidência explícita: não é abate de ninguém', r)
r = kast.round_jogador(EU, [E('eu', 'nome:Y', tv=None), E('b2', 'eu', 'adv', 'meu')], DEMO_N)
ok(r['K'] is None, '1. vítima sem equipe conhecida: K desconhecido', r)
r = kast.round_jogador(EU, [E('b1', '', 'adv', None)], DEMO_N)
ok(r['S'] is None and r['T'] is None and r['kast'] is None, '1. vítima ausente pode ser ele: S e T desconhecidos', r)
r = kast.round_jogador(dict(id='76561190000000001', equipe='meu', chave_ambigua='nome:Ana'),
                       [E('nome:Ana', 'b1', amb_a=True), E('b2', '76561190000000001', 'adv', 'meu')], DEMO_N)
ok(r['K'] is None, '1. abate de um nome de homônimos: K desconhecido para cada homônimo', r)
r = kast.round_jogador(dict(id='eu', equipe=None), [E('eu', 'b1', ta=None), E('b2', 'eu', None, None)], DEMO_N)
ok(r['K'] is None, '1. jogador sem equipe reconhecida: o abate dele não é comprovadamente de adversário', r)
# assistência e qualidade
r = kast.round_jogador(EU, [E('b1', 'eu', 'adv', 'meu')], dict(valor=True, fonte='demo'))
ok((r['A'], r['A_fonte'], r['kast'], r['qualidade']) == (True, 'demo', True, 'verificado'), '1. assistência verificada (demo)', r)
r = kast.round_jogador(EU, [E('b1', 'eu', 'adv', 'meu')], dict(valor=True, fonte='replay'))
ok((r['kast'], r['qualidade']) == (True, 'estimado'), '1. só a assistência estimada conta: round estimado', r)
r = kast.round_jogador(EU, [E('b1', 'eu', 'adv', 'meu')], dict(valor=False, fonte='replay'))
ok((r['kast'], r['qualidade']) == (False, 'estimado'), '1. todos falsos, um deles estimado: não conta, estimado', r)
r = kast.round_jogador(EU, [E('eu', 'b1')], dict(valor=True, fonte='replay'))
ok((r['kast'], r['qualidade']) == (True, 'verificado'), '1. componente verificado decide: a estimativa não rebaixa', r)
r = kast.round_jogador(EU, [E('b1', 'eu', 'adv', 'meu')], dict(valor=None, motivo='x'))
ok(r['A'] is None and r['kast'] is None and 'A: x' in r['motivos'], '1. sem fonte de assistência: A desconhecida', r)
rs = kast.resumo([dict(kast=True, qualidade='verificado'), dict(kast=True, qualidade='estimado'), dict(kast=None, qualidade='indeterminado'),
                  dict(kast=False, qualidade='verificado')])
ok(rs == dict(rounds=4, kast=2, verificados=2, estimados=1, indeterminados=1, lacunas=0, pct=50, pct_max=75, estado='indeterminado'),
   '1. resumo: conta verificados e estimados; indeterminados à parte (faixa até pct_max)', rs)

# ---------------------------------------------------------------- 2. leitura (corrige_kast sobre o contrato)
PL = [dict(partida=1, nome=n, steamid=f'7656119000000{i:04d}', time=t, kast=9, kast_pct=99, rounds=2) for i, (n, t) in enumerate(
    [('A1', 'meu'), ('A2', 'meu'), ('B1', 'inimigo'), ('B2', 'inimigo'), ('A3', 'meu'), ('B3', 'inimigo')])]
SID = {p['nome']: p['steamid'] for p in PL}


def K(r, t, a, v, **kw):
    return dict(dict(partida=1, r=r, t=t, a=a, v=v, valida=True, pos_round=False), **kw)


def N(r, nome, det=''):
    return dict(partida=1, round=r, steamid=SID[nome], nome=nome, eu=nome == 'A1', detalhe=det)


def roda(kills, notas, pl=None, replay=None):
    pl = [dict(p) for p in (pl or PL)]
    corrige_troca(kills, pl)
    linhas = corrige_kast(kills, notas, pl, replay)
    return {(x['r'], x['nome']): x for x in linhas}, {p['nome']: p for p in pl}


# round 1: B1 mata A1 (10 s), A2 vinga (12 s); round 2: começa com um abate pós-round do round 1 (A1 mata B2 com t < 0)
ks = [K(1, 10.0, 'B1', 'A1'), K(1, 12.0, 'A2', 'B1'), K(2, -3.5, 'A1', 'B2', valida=False), K(2, 20.0, 'B2', 'A1')]
ns = [N(r, n) for r in (1, 2) for n in ('A1', 'A2', 'B1', 'B2')]
L, P = roda(ks, ns)
ok(L[(1, 'A1')]['T'] is True and L[(1, 'A1')]['kast'] is True and L[(1, 'A2')]['K'] is True,
   '2. T lê o contrato verificável (trocada), sem regra própria', (L[(1, 'A1')], ks[0]['troca_verificavel']))
ok(L[(1, 'B2')]['S'] is True and L[(2, 'B2')]['S'] is True and L[(2, 'A1')]['K'] is False,
   '2. evento pós-round (round seguinte, t < 0): B2 sobreviveu ao round 1, não morreu no 2, e o abate não é K de A1 no 2',
   (L[(1, 'B2')], L[(2, 'B2')], L[(2, 'A1')]))
ok(L[(2, 'A1')]['kast'] is False and L[(2, 'A1')]['qualidade'] == 'verificado', '2. A1 no round 2: morte não trocada, sem K/A: não conta')
p = P['A1']
ok((p['kast'], p['kast_pct'], p['kast_gravado'], p['kast_pct_gravado'], p['kast_v'], p['kast_estado']) == (1, 50, 9, 99, 2, 'verificado'),
   '2. placar: recalculado (v2) com o gravado preservado ao lado', {k: p.get(k) for k in ('kast', 'kast_pct', 'kast_gravado', 'kast_pct_gravado', 'kast_v', 'kast_estado')})
pl2 = [dict(x) for x in PL]
corrige_troca(ks, pl2)
corrige_kast(ks, ns, pl2)
corrige_kast(ks, ns, pl2)
ok(pl2[0]['kast_gravado'] == 9 and pl2[0]['kast'] == 1, '2. idempotente: a segunda leitura não sobrescreve o gravado')
# assistência pela nota: o round da nota avança no pós-round, então só prova a assistência acima do que ele explica
ns_a = [N(1, 'A1'), N(1, 'A2'), N(1, 'B1'), N(1, 'B2'), N(2, 'A1'), N(2, 'A2', '+3 assistência'), N(2, 'B1'), N(2, 'B2', '+6 assistências')]
ks_a = ks + [K(2, 15.0, 'A3', 'B3'), K(2, 25.0, 'B1', 'A2')]   # A2 morre sem troca no round 2: a assistência decide
L, _ = roda([dict(x) for x in ks_a], ns_a)
ok(L[(2, 'B2')]['A'] is True and L[(2, 'B2')]['A_fonte'] == 'demo', '2. duas assistências na nota e um evento pós-round: ao menos uma é do round (verificada)', L[(2, 'B2')])
ok(L[(2, 'A2')]['A'] is None and L[(2, 'A2')]['kast'] is None and any('pós-round' in m for m in L[(2, 'A2')]['motivos']),
   '2. uma assistência e um evento pós-round que ela pode ter assistido: sem prova (indeterminado)', L[(2, 'A2')])
ok(L[(2, 'B1')]['A'] is False and L[(2, 'B1')]['A_fonte'] == 'demo', '2. nota sem assistência: A falso verificado')
# o abate pós-round que A2 poderia ter assistido é de A1 contra B2: o contador do replay decide como estimativa
# amostras do contador (t, valor): o abate de A3 em B3 (15 s) é o único que A2 pode ter assistido
rep_dentro = {(2, 'A2'): [(0.0, 0), (14.5, 0), (15.5, 1), (30.0, 1)]}
rep_fora = {(2, 'A2'): [(0.0, 0), (14.5, 0), (15.5, 0), (19.5, 0), (20.5, 1), (30.0, 1)]}   # subida só junto da morte de A1 (aliado)
for nome, rep, esp in (('perto de um abate de adversário no round', rep_dentro, True), ('só perto da morte de um aliado', rep_fora, False)):
    L, P = roda([dict(x) for x in ks_a], ns_a, replay=lambda k, rep=rep: rep)
    ok(L[(2, 'A2')]['A'] is esp and L[(2, 'A2')]['A_fonte'] == 'replay', f'2. contador do replay com subida {nome}: A estimada {esp}', L[(2, 'A2')])
ok(P['A2']['kast_estado'] == 'estimado' and P['A2']['kast_estimados'] == 1, '2. placar marca o KAST que depende de estimativa', P['A2'])
chamadas = []
roda([dict(x) for x in ks], ns, replay=lambda k: chamadas.append(k) or {})
ok(chamadas == [], '2. o replay só é lido quando a nota não decide a assistência')
ns_x = [dict(N(1, 'A1'), detalhe=None)]
L, _ = roda([dict(x) for x in ks], ns_x)
ok(L[(1, 'A1')]['A'] is None and any('detalhe' in m for m in L[(1, 'A1')]['motivos']), '2. nota sem detalhe: assistência desconhecida, não falsa')
# partida sem nota_rounds: sem KAST v2 (nunca o gravado como se fosse recalculado)
L, P = roda([dict(x) for x in ks], [])
ok(all(p['kast'] is None and p['kast_pct'] is None and p['kast_estado'] == 'sem_dados' and p['kast_gravado'] == 9 for p in P.values()),
   '2. sem nota_rounds: kast None (sem_dados), gravado preservado', P['A1'])
# presença: denominador = rounds em que a nota registra o jogador
L, P = roda([dict(x) for x in ks], [N(1, 'A1'), N(1, 'A2'), N(2, 'A2'), N(1, 'B1'), N(2, 'B1'), N(1, 'B2'), N(2, 'B2')])
ok((P['A1']['kast_base'], P['A1']['kast_lacunas'], P['A1']['kast_pct'], P['A1']['kast_pct_max'], P['A1']['kast_estado'], P['A1']['kast_presenca'])
   == (2, 1, 50, 100, 'indeterminado', 'lacuna'), '2. denominador: presença do placar (2) com uma nota só: lacuna indeterminada, nunca 100%', P['A1'])
pl_sr = [{c: v for c, v in p.items() if c != 'rounds'} for p in PL]
L, P = roda([dict(x) for x in ks], [N(1, 'A1'), N(1, 'A2'), N(2, 'A2'), N(1, 'B1'), N(2, 'B1'), N(1, 'B2'), N(2, 'B2')], pl=pl_sr)
ok((P['A1']['kast_base'], P['A1']['kast_pct'], P['A1']['kast_presenca']) == (1, 100, 'so_notas'), '2. placar sem rounds legível: a base são as notas', P['A1'])
# matador ausente (sem evidência de mundo) num adversário: K desconhecido para quem pode ter matado
L, P = roda([K(1, 5.0, '', 'B1', arma='worldent'), K(1, 9.0, 'B2', 'A1'), K(1, 30.0, 'B2', 'A2')], [N(1, n) for n in ('A1', 'A2', 'B1', 'B2')])
ok(L[(1, 'A1')]['K'] is None and L[(1, 'A1')]['kast'] is None and L[(1, 'B2')]['K'] is True,
   '2. matador ausente: K desconhecido para os adversários da vítima', (L[(1, 'A1')]['K'], L[(1, 'B2')]['K']))
ok(P['A1']['kast_estado'] == 'indeterminado' and P['A1']['kast'] == 0 and P['A1']['kast_pct_max'] == 100, '2. placar: indeterminado com faixa', P['A1'])
# contador do replay
tab = dict(replay_jogadores=dict(c=['p', 'nome'], v=[[0, 'A2']]),
           replay_estado=dict(c=['r', 't', 'p', 'a'], v=[[2, 0, 0, 3], [2, 10.0, 0, 3], [2, 10.5, 0, 4], [2, -1, 0, 9], [2, 'x', 0, 9]]))
ok(contadores_assist_replay(tab) == {(2, 'A2'): [(0.0, 3.0), (10.0, 3.0), (10.5, 4.0)]}, '2. contador do replay: amostras do round em ordem (t ≥ 0)',
   contadores_assist_replay(tab))

# ---------------------------------------------------------------- CR da etapa 4
# CR 1. homônimos: o contador do replay não é de um jogador só → sem estimativa
PLH = [dict(partida=1, nome=n, steamid=f'7656119000000{i:04d}', time=t, rounds=1) for i, (n, t) in enumerate(
    [('Ana', 'meu'), ('Ana', 'meu'), ('B1', 'inimigo'), ('B2', 'inimigo')])]
ksh = [K(1, -2.0, 'B1', 'B2', valida=False), K(1, 10.0, 'Ana', 'B1'), K(1, 20.0, 'B2', 'nome:x')]
nsh = [dict(partida=1, round=1, steamid=p['steamid'], nome=p['nome'], detalhe='+3 assistência') for p in PLH]
chamou = []
L = corrige_kast(corrige_troca([dict(x) for x in ksh], PLH) or ksh, nsh, [dict(p) for p in PLH], lambda k: chamou.append(k) or {(1, 'Ana'): [(0.0, 0), (9.5, 0), (10.5, 1)]})
la = [x for x in L if x['nome'] == 'Ana']
ok(all(x['A'] is None for x in la), 'CR 1. homônimos: a assistência não é estimada pelo contador do replay', [(x['A'], x['A_fonte']) for x in la])
tabh = dict(replay_jogadores=dict(c=['p', 'nome'], v=[[0, 'Ana'], [1, 'Ana'], [2, 'B1']]),
            replay_estado=dict(c=['r', 't', 'p', 'a'], v=[[1, 0, 0, 0], [1, 0, 1, 1], [1, 11, 0, 0], [1, 11, 1, 1], [1, 0, 2, 0], [1, 5, 2, 1]]))
ok(contadores_assist_replay(tabh) == {(1, 'B1'): [(0.0, 0.0), (5.0, 1.0)]}, '2. contador do replay: nome repetido no replay fica sem estimativa', contadores_assist_replay(tabh))
# CR 2. abate sem tempo no round: com subida do contador, não dá para dizer que não houve assistência
ks_t = ks + [K(2, None, 'A3', 'B3'), K(2, 25.0, 'B1', 'A2')]
L, _ = roda([dict(x) for x in ks_t], ns_a, replay=lambda k: {(2, 'A2'): [(0.0, 0), (30.0, 0), (30.5, 1)]})
ok(L[(2, 'A2')]['A'] is None and L[(2, 'A2')]['kast'] is None and any('sem tempo' in m for m in L[(2, 'A2')]['motivos']),
   'CR 2. subida do contador e abate de adversário sem tempo: assistência desconhecida (não falsa)', L[(2, 'A2')])
L, _ = roda([dict(x) for x in ks_t], ns_a, replay=lambda k: {(2, 'A2'): [(0.0, 0), (30.0, 0)]})
ok(L[(2, 'A2')]['A'] is None, 'CR 2. sem subida, mas com abate sem tempo: o contador não cobre (desconhecida)', L[(2, 'A2')])
L, _ = roda([dict(x) for x in ks_a], ns_a, replay=lambda k: {(2, 'A2'): [(0.0, 0), (30.0, 0)]})
ok(L[(2, 'A2')]['A'] is False and L[(2, 'A2')]['A_fonte'] == 'replay', 'CR 2. sem subida e com amostras que cobrem o abate: estimada falsa', L[(2, 'A2')])
# CR 3. rounds indeterminados: o valor é só um limite — fora das notas, do histórico e das médias
from app import notas, servidor  # noqa: E402
PLI = [dict(partida=1, nome=n, steamid=f'7656119000000{i:04d}', time=t, eu=n == 'Eu', rounds=2, ini_cegados=0, kast=2) for i, (n, t) in enumerate(
    [('Eu', 'meu'), ('Bia', 'meu'), ('Caio', 'inimigo'), ('Davi', 'inimigo')])]
ki = [K(r, 10.0, 'Caio', 'Eu') for r in (1, 2)] + [K(r, 12.0, '', 'Caio') for r in (1, 2)]
corrige_troca(ki, PLI)
corrige_kast(ki, [dict(partida=1, round=r, steamid=p['steamid'], nome=p['nome'], detalhe=None if p['nome'] == 'Eu' else '') for r in (1, 2) for p in PLI], PLI)
ok(PLI[0]['kast_estado'] == 'indeterminado' and PLI[0]['kast'] == 0 and PLI[0]['kast_pct_max'] == 100, 'CR 3. placar: indeterminado com faixa 0–100%', PLI[0])
it = next(i for p in notas.calcula([dict(partida=1, rounds=2)], lambda n: PLI if n == 'placar' else [])[0]['pilares'] for i in p['itens'] if i['k'] == 'kast')
ok(it['v'] is None and it['nota'] is None, 'CR 3. notas: KAST indeterminado fica sem valor (nunca 0%)', it)
deb_orig = servidor._deb
servidor._deb = lambda n: PLI if n == 'placar' else []
try:
    hp = servidor._partidas_kast([dict(partida=1, rounds=2, kast_rounds=1), dict(partida=2, rounds=3, kast_rounds=2)])
finally:
    servidor._deb = deb_orig
ok((hp[0]['kast_rounds'], hp[0]['kast_pct'], hp[0]['kast_rounds_min'], hp[0]['kast_rounds_max'], hp[0]['kast_rounds_gravado']) == (None, None, 0, 2, 1),
   'CR 3. histórico: indeterminado fora das médias (faixa em min/max), gravado preservado', hp[0])
ok((hp[1]['kast_rounds'], hp[1]['kast_pct'], hp[1]['kast_estado'], hp[1]['kast_rounds_gravado']) == (None, None, 'sem_dados', 2),
   'CR 3. histórico: partida sem KAST v2 fica sem KAST (nunca a versão gravada)', hp[1])
# CR 4. linha malformada não derruba o cálculo: a linha sem partida legível fica fora
pl4 = [dict(p) for p in PL]
corrige_troca(ks, pl4)
L4 = corrige_kast(ks, ns + [dict(N(1, 'A1'), partida=None), dict(N(1, 'A1'), partida='x')], pl4)
ok(len(L4) == len(ns) and pl4[0]['kast_v'] == 2, 'CR 4. nota com partida ilegível: ignorada, sem derrubar o KAST', (len(L4), pl4[0].get('kast_v')))

# CR 4. no servidor: com o cálculo, o placar servido é o v2 e há kast_rounds; se o cálculo falhar, o placar fica sem KAST
#       (gravado preservado), nunca a versão gravada sem marca
import json  # noqa: E402
import os  # noqa: E402
import tempfile  # noqa: E402
from app import correcoes  # noqa: E402


def servido(pasta):
    servidor._CACHE_DEB.clear()
    pd0, pt0 = servidor.config.pasta_dados, servidor.analisador.partidas
    servidor.config.pasta_dados = lambda: pasta
    servidor.analisador.partidas = lambda: [dict(partida=1)]
    try:
        return servidor._deb('placar'), servidor._deb('kast_rounds')
    finally:
        servidor.config.pasta_dados, servidor.analisador.partidas = pd0, pt0
        servidor._CACHE_DEB.clear()


with tempfile.TemporaryDirectory() as pasta:
    os.makedirs(os.path.join(pasta, 'rp'))
    pl_s = [{k: v for k, v in p.items() if k != 'partida'} for p in PL]   # partida antiga sem o campo: vem do arquivo
    json.dump(dict(placar=pl_s, kills_all=[{k: v for k, v in x.items() if k != 'partida'} for x in ks],
                   nota_rounds=[{k: v for k, v in n.items() if k != 'partida'} for n in ns]), open(os.path.join(pasta, 'rp', 'deb_1.json'), 'w'))
    sp, sk = servido(pasta)
    a1 = next(p for p in sp if p['nome'] == 'A1')
    ok(a1['kast_v'] == 2 and a1['kast'] == 1 and a1['kast_gravado'] == 9 and len(sk) == len(ns),
       'CR 4. servidor: placar v2 (gravado ao lado) e kast_rounds servidos, também sem o campo partida', (a1.get('kast_v'), a1.get('kast'), len(sk)))
    orig = correcoes.corrige_kast
    correcoes.corrige_kast = lambda *a, **k: (_ for _ in ()).throw(TypeError('falha simulada'))
    try:
        sp, sk = servido(pasta)
    finally:
        correcoes.corrige_kast = orig
    ok(all(p['kast'] is None and p['kast_pct'] is None and p['kast_estado'] == 'sem_dados' and p['kast_gravado'] == 9 for p in sp) and sk == [],
       'CR 4. servidor: falha no cálculo deixa o placar sem KAST (gravado preservado), nunca a v1 sem marca', sp[0])

# CR 2 da etapa 4 — partida malformada: sem o contrato de trocas não há KAST; nada fica com o gravado sem marca
pl5 = [dict(p) for p in PL]
cru = [{c: x[c] for c in ('partida', 'r', 't', 'a', 'v', 'valida', 'pos_round')} for x in ks]
L5 = corrige_kast(cru, ns, pl5)   # kills_all sem corrige_troca: sem troca_verificavel
ok(L5 == [] and all(p['kast'] is None and p['kast_estado'] == 'sem_dados' and p['kast_gravado'] == 9 for p in pl5),
   'CR2 1. sem o contrato de trocas na partida: placar sem KAST (T não tem de onde ler)', pl5[0])
pl6 = [dict(p) for p in PLI] + [dict({c: v for c, v in PLI[1].items() if not c.startswith('kast')}, nome='Ze', steamid='76561190000000099', partida=1.5, kast=0)]
corrige_troca(ki, pl6[:4])
corrige_kast(ki, [dict(partida=1, round=r, steamid=p['steamid'], nome=p['nome'], detalhe='+3 assistência') for r in (1, 2) for p in PLI], pl6)
ok(pl6[4]['kast'] is None and pl6[4]['kast_estado'] == 'sem_dados' and pl6[4]['kast_gravado'] == 0,
   'CR2 2. jogador do placar sem nota no cálculo: sem KAST, gravado preservado', pl6[4])
it = next(i for p in notas.calcula([dict(partida=1, rounds=2)], lambda n: pl6 if n == 'placar' else [])[0]['pilares'] for i in p['itens'] if i['k'] == 'kast')
ok(it['ref'] == 100.0, 'CR2 2. notas: a média dos outros usa só o KAST da versão 2', it)
# CR 3 da etapa 4 — o KAST lê a partida como o contrato de trocas: a mesma linha não entra no T e fica fora do K/S
pl7 = [{c: v for c, v in p.items() if not c.startswith('kast')} for p in PLI]
k7 = [K(1, 10.0, 'Caio', 'Eu'), dict(K(1, 12.0, 'Bia', 'Caio'), partida=1.5)]
corrige_troca(k7, pl7)
L7 = {x['nome']: x for x in corrige_kast(k7, [dict(partida=1, round=1, steamid=p['steamid'], nome=p['nome'], detalhe='') for p in pl7], pl7)}
ok(k7[1]['troca_verificavel'] == 'invalida' and k7[1]['troca_motivos'] == ['partida ilegível'] and L7['Eu']['T'] is False
   and L7['Caio']['S'] is True and L7['Bia']['K'] is False,
   'CR3/E4.1. partida 1.5 é ilegível (sem truncar): fora do contrato e do KAST ao mesmo tempo', {n: (x['K'], x['S'], x['T']) for n, x in L7.items()})
pl8 = [dict(p) for p in PL] + [dict(PL[0], nome='Z', steamid='76561190000000098', partida='x')]
corrige_kast([], [], pl8)
ok(pl8[-1]['kast'] is None and pl8[-1]['kast_estado'] == 'sem_dados', 'CR3. placar com partida que o contrato não lê: sem KAST', pl8[-1])
with tempfile.TemporaryDirectory() as pasta:
    os.makedirs(os.path.join(pasta, 'rp'))
    json.dump(dict(placar=[dict(p, partida='1.0', eu=p['nome'] == 'A1') for p in PL], kills_all=[dict(x, partida='1.0') for x in ks], nota_rounds=ns),
              open(os.path.join(pasta, 'rp', 'deb_1.json'), 'w'))
    sp, sk = servido(pasta)
    servidor._CACHE_DEB.clear()
    pd0, pt0 = servidor.config.pasta_dados, servidor.analisador.partidas
    servidor.config.pasta_dados = lambda: pasta
    servidor.analisador.partidas = lambda: [dict(partida=1)]
    try:
        hp = servidor._partidas_kast([dict(partida=1, rounds=2, kast_rounds=1)])
    finally:
        servidor.config.pasta_dados, servidor.analisador.partidas = pd0, pt0
        servidor._CACHE_DEB.clear()
    a1 = next(p for p in sp if p['nome'] == 'A1')
    ok(a1['kast_v'] == 2 and a1['kast'] == 1 and len(sk) == len(ns) and hp[0]['kast_rounds'] == 1 and hp[0]['kast_rounds_gravado'] == 1,
       'E4.1. servidor: partida "1.0" é a partida 1 (inteiro exato); placar e histórico com o KAST v2', (a1, hp[0]))

# ---------------------------------------------------------------- 3. propriedade: T é o contrato, K/S são os eventos do round
rnd = random.Random(4)
pl = [dict(partida=1, nome=n, steamid=f'765611900000{i:05d}', time='meu' if n[0] == 'a' else 'inimigo') for i, n in enumerate(
    [f'a{i}' for i in range(5)] + [f'b{i}' for i in range(5)])]
sid = {p['nome']: p['steamid'] for p in pl}
n_rounds = div = 0
for it in range(400):
    vivos, t, ks = [p['nome'] for p in pl], 0.0, []
    for _ in range(rnd.randint(1, 8)):
        if len(vivos) < 2:
            break
        v = rnd.choice(vivos)
        a = rnd.choice([x for x in vivos if x != v]) if rnd.random() > 0.08 else ''
        t = round(t + rnd.choice((0.0, 1.0, 3.0, 6.0)), 2)
        ks.append(K(1, t, a, v))
        vivos.remove(v)
    if rnd.random() < 0.3:
        ks.append(K(1, -2.0, rnd.choice(vivos), rnd.choice([p['nome'] for p in pl]), valida=False))
    pl_ = [dict(p) for p in pl]
    corrige_troca(ks, pl_)
    linhas = corrige_kast(ks, [dict(partida=1, round=1, steamid=sid[n], nome=n, detalhe='') for n in sid], pl_)
    n_rounds += 1
    dentro = [x for x in ks if x.get('valida') is not False]
    for x in linhas:
        nm = x['nome']
        mortes = [k for k in dentro if k['v'] == nm]
        esp_t = 'n/a' if not mortes and not any(k['v'] == '' for k in dentro) else (
            None if not mortes else (True if mortes[0]['troca_verificavel'] == 'trocada' else (
                False if mortes[0]['troca_verificavel'] in ('nao_trocada', 'vingada_sem_par', 'nao_aplicavel') else None)))
        abates = any(k['a'] == nm and k['v'] and k['v'][0] != nm[0] for k in dentro)
        pode = any(k['a'] == '' and k['v'] and k['v'][0] != nm[0] for k in dentro)
        esp_k = True if abates else (None if pode else False)
        if x['T'] != esp_t or x['K'] != esp_k or (x['S'] is True) != (not mortes and esp_t == 'n/a'):
            div += 1
            if div <= 3:
                print('   divergência', x, ks)
ok(div == 0, f'3. {n_rounds} rounds aleatórios: T igual ao estado verificável da morte; K e S pelos eventos dentro do round; pós-round fora', div)

print(f'\n{falhas} falha(s)')
sys.exit(1 if falhas else 0)
