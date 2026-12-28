"""P2 etapa 4.1 — correções do KAST v2 pedidas na revisão da etapa 4 (dados SINTÉTICOS, caminho real do servidor).

1. partida: gramática única de inteiro exato; origem do arquivo; linha ou partida inválida isolada, com o motivo.
2. cobertura da tabela de eliminações: ausente, inválida, parcial e completa são diferentes; fonte indisponível não
   prova sobrevivência, ausência de abate nem ausência de troca (um componente comprovado ainda decide).
3. contador do replay: sem amostras que cubram os abates do round, a assistência fica desconhecida.
4. presença: um registro por (partida, round, jogador); lacuna ≠ ausência legítima; denominador único.
5. qualidade: notas e recomendações só com o verificado; estimado identificado; ausente nunca vira zero."""
import os
import sys
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import kast_fixture as F  # noqa: E402
from app.correcoes import _assist_pelo_contador, corrige_troca  # noqa: E402
from app.estat import ids  # noqa: E402

falhas = 0


def ok(c, msg, extra=''):
    global falhas
    print(('OK   ' if c else 'FALHA') + ' ' + msg + ('' if c else f' {extra}'))
    falhas += 0 if c else 1


def K(r, t, a, v, k=1, **kw):
    return dict(dict(partida=k, r=r, t=t, a=a, v=v, valida=True), **kw)


def servido(partidas, *nomes):
    with tempfile.TemporaryDirectory() as base:
        F.perfil(base, partidas)
        return [F.dados(base, n) for n in nomes]


def eu(placar, k=1):
    return next(p for p in placar if p.get('eu') and int(p['partida']) == k)


def item_kast(notas, k):
    p = next((p for p in notas['partidas'] if p['partida'] == k), None)
    return p and next(i for pi in p['pilares'] for i in pi['itens'] if i['k'] == 'kast')


# ---------------------------------------------------------------- 1. partida: gramática única e isolamento
ok([ids.inteiro(v) for v in (1, 2.0, '3', ' 4 ', '5.0', '6e0', 1.5, True, False, '1.5', 'x', '', None, float('nan'), float('inf'), '0x1')]
   == [1, 2, 3, 4, 5, 6, None, None, None, None, None, None, None, None, None, None],
   '1. inteiro exato: aceita 1, 2.0, "3", "5.0"; recusa fração, booleano, texto, vazio e não finito (sem truncar)')
ok([ids.inteiro(v) for v in ('2.0000000000000001', '1e-400', '9007199254740993', '1e30', '0E-50')] == [None, None, 9007199254740993, None, 0],
   'CR 4.1: inteiro exato em decimal — sem arredondar pelo float', [ids.inteiro(v) for v in ('2.0000000000000001', '1e-400', '9007199254740993', '1e30')])
ok((ids.partida({}, 7), ids.partida(dict(partida=''), 7), ids.partida(dict(partida='x'), 7), ids.partida(dict(partida='2.0'))) == (7, 7, None, 2),
   '1. partida da linha: ausente = origem; ilegível = None (nunca a origem por engano); "2.0" = 2')
pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'])
ks = [K(1, 5.0, 'B1', 'Eu'), K(1, 6.0, 'A2', 'B1'), dict(K(1, 7.0, 'B2', 'A2'), partida=1.5), dict(K(1, 8.0, 'Eu', 'B2'), partida=True)]
corrige_troca(ks, pl)
ok(ks[0]['troca_verificavel'] == 'trocada' and [ks[i]['troca_motivos'] for i in (2, 3)] == [['partida ilegível'], ['partida ilegível']],
   '1. contrato: partidas 1.5 e True ficam fora (inválidas, com o motivo), sem derrubar as demais linhas', [x['troca_motivos'] for x in ks])
pl1, pl2 = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=1), F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=2)
pl3 = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=3)
P = [dict(k=1, deb=dict(placar=pl1, nota_rounds=F.notas(pl1, (1,), k=1), kills_all=[K(1, 5.0, 'Eu', 'B1', k=1)])),
     dict(k=2, deb=dict(placar=pl2, nota_rounds=F.notas(pl2, (1,), k=2), kills_all=[K(1, 5.0, 'Eu', 'B1', k='x'), K(1, 6.0, 'B2', 'Eu', k='2.0')])),
     dict(k=3, deb=dict(placar=[dict(p, partida=True) if p['nome'] == 'B2' else p for p in pl3], nota_rounds=F.notas(pl3, (1,), k=3),
                        kills_all=[K(1, 5.0, 'Eu', 'B1', k=3), K(1, 6.0, 'A2', 'B2', k=1)]))]
sp, sk, sh, sn, se = servido(P, 'placar', 'kills_all', 'partidas', 'notas', 'exclusoes')
ok(all(eu(sp, k)['kast_v'] == 2 and eu(sp, k)['kast'] == 1 for k in (1, 2, 3)),
   '1. servidor: linhas malformadas da partida 2 e 3 não derrubam o KAST de nenhuma partida', [(eu(sp, k)['kast'], eu(sp, k)['kast_estado']) for k in (1, 2, 3)])
k2 = [x for x in sk if x['partida'] == 2]
ok(len(k2) == 2 and all(x['troca_verificavel'] != 'invalida' for x in k2),
   '1. servidor: partida "x" e "2.0" no arquivo deb_2 valem a partida do arquivo (origem confiável)', [(x['partida'], x['troca_verificavel']) for x in k2])
ok(not any(x['partida'] == 1 and x['a'] == 'A2' for x in sk) and any(e['motivo'] == 'linha de outra partida no arquivo' and e['partida'] == 3 for e in se),
   '1. servidor: linha de outra partida no arquivo fica de fora (não se misturam partidas), com o motivo', se)
ok(any(e['motivo'].startswith('partida ilegível') and e['tabela'] == 'kills_all' for e in se) and any(e['tabela'] == 'placar' for e in se),
   '1. servidor: exclusões e reparos registrados (conjunto exclusoes)', se)
ok(all(item_kast(sn, k) is not None for k in (1, 2, 3)) and len(sh) == 3, '1. notas e histórico de todas as partidas, mesmo com linhas malformadas',
   [p['partida'] for p in sn['partidas']])
b2 = next(p for p in sp if p['nome'] == 'B2' and p['partida'] == 3)
ok(b2['partida'] == 3 and b2['kast_v'] == 2, '1. servidor: placar com partida True no arquivo deb_3 vale a partida 3', b2)

# CR 4.1: tabela compacta com 'v' que não é lista: só ela fica de fora (inválida), as outras partidas seguem
pa1 = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=1)
pa2 = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=2)
sp, se, sn = servido([dict(k=1, deb=dict(placar=pa1, nota_rounds=F.notas(pa1, (1,), k=1), kills_all=[K(1, 5.0, 'Eu', 'B1', k=1)])),
                      dict(k=2, deb=dict(placar=pa2, nota_rounds=F.notas(pa2, (1,), k=2), kills_all=dict(c=['r', 't'], v=5)))], 'placar', 'exclusoes', 'notas')
ok(eu(sp, 1)['kast_estado'] == 'verificado' and eu(sp, 2)['kast_estado'] == 'indeterminado' and any(e['tabela'] == 'kills_all' and e['motivo'] == 'tabela inválida' for e in se)
   and len(sn['partidas']) == 2, 'CR 4.1: tabela compacta malformada na partida 2 vira inválida; a partida 1 fica intacta', (eu(sp, 1), eu(sp, 2), se))
# CR 4.1 (rodada 2): 'v' falso ({}, 0, '', None, ausente) também não é tabela: inválida, nunca "vazia comprovada"
for vv in ({}, 0, '', None, 'ausente'):
    kt = dict(c=['partida', 'r', 't', 'a', 'v']) if vv == 'ausente' else dict(c=['partida', 'r', 't', 'a', 'v'], v=vv)
    sp, se = servido([dict(k=1, deb=dict(placar=pa1, nota_rounds=F.notas(pa1, (1,), k=1), kills_all=kt))], 'placar', 'exclusoes')
    ok(eu(sp)['kast_estado'] == 'indeterminado' and any(e['motivo'] == 'tabela inválida' for e in se),
       f'CR 4.1: kills_all compacta com v={vv!r}: inválida, sem provar sobrevivência', (eu(sp), se))
# CR 4.1 (rodada 2): arquivo antigo sem partida em rounds_deb e economia — a regra de compra segue aplicada
pa5 = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=3, k=5)
rd = [dict(r=r, compra_meu='GRAVADO', compra_adv='GRAVADO') for r in (1, 2, 3)]
eco = [dict(r=r, time=t, eq=4800, dinheiro=3000) for r in (1, 2, 3) for t in ('meu', 'adv')]
srd, = servido([dict(k=5, deb=dict(placar=pa5, nota_rounds=F.notas(pa5, (1, 2, 3), k=5), kills_all=[], rounds_deb=rd, economia=eco))], 'rounds_deb')
ok(all(x['partida'] == 5 and x['compra_meu'] != 'GRAVADO' and x.get('compra_meu_gravada') == 'GRAVADO' for x in srd),
   'CR 4.1: rounds_deb e economia sem partida recebem a do arquivo juntos: a compra segue recalculada', srd)
# CR 4.1: tabela sem o campo partida recebe a do arquivo (as notas leem cada partida)
pa = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=4)
sp, srd = servido([dict(k=4, deb=dict(placar=pa, nota_rounds=F.notas(pa, (1,), k=4), kills_all=[K(1, 5.0, 'Eu', 'B1', k=4)],
                                      rounds_deb=[dict(r=1, ganhou=True)]))], 'placar', 'rounds_deb')
ok(srd and srd[0]['partida'] == 4, 'CR 4.1: rounds_deb sem o campo partida recebe a partida do arquivo', srd)

# ---------------------------------------------------------------- 2. cobertura da tabela de eliminações
pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=2)
sp, kr = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=F.notas(pl, (1, 2))))], 'placar', 'kast_rounds')
e = eu(sp)
ok(e['kast_estado'] == 'indeterminado' and e['kast'] == 0 and e['kast_pct_max'] == 100 and all(x['cobertura'] == 'sem_eventos' for x in kr),
   '2. sem a tabela kills_all: nada de "100% verificado" — sobrevivência e ausência de abate não comprovadas', e)
r1 = next(x for x in kr if x['eu'] and x['r'] == 1)
ok((r1['K'], r1['S'], r1['T'], r1['A'], r1['kast']) == (None, None, None, False, None), '2. sem a tabela: K, S e T desconhecidos; A falso pela nota', r1)
ns = F.notas(pl, (1, 2), detalhe='+3 assistência')
sp, kr = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=ns, kills_all='quebrada'))], 'placar', 'kast_rounds')
ok(all(x['cobertura'] == 'sem_eventos' and x['A'] is None for x in kr if x['eu']),
   '2. tabela inválida: igual à ausente; a assistência da nota não prova que foi dentro do round', [(x['A'], x['motivos']) for x in kr if x['eu']])
# um componente comprovado ainda decide: o abate gravado conta mesmo com a cobertura parcial
ks = [K(1, 5.0, 'Eu', 'B1'), 'lixo', K(2, 5.0, 'B1', 'Eu')]
sp, kr = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=F.notas(pl, (1, 2)), kills_all=ks))], 'placar', 'kast_rounds')
L = {x['r']: x for x in kr if x['eu']}
ok(L[1]['cobertura'] == 'parcial' and L[1]['K'] is True and L[1]['kast'] is True and L[1]['qualidade'] == 'verificado',
   '2. cobertura parcial: o abate gravado ainda decide o round (verificado)', L[1])
ok(L[2]['S'] is False and L[2]['T'] is None and L[2]['K'] is None and L[2]['kast'] is None,
   '2. cobertura parcial: a morte gravada vale (S falso), mas a troca e a ausência de abate ficam desconhecidas', L[2])
# a nota registra uma morte que a tabela não tem: o round fica com cobertura parcial
ns = F.notas(pl, (1, 2))
for n in ns:
    if n['nome'] == 'A2' and n['round'] == 1:
        n['morreu'] = True
sp, kr = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=ns, kills_all=[K(1, 5.0, 'Eu', 'B1'), K(2, 5.0, 'B1', 'Eu')]))], 'placar', 'kast_rounds')
a2 = next(x for x in kr if x['nome'] == 'A2' and x['r'] == 1)
ok(a2['cobertura'] == 'parcial' and a2['S'] is None, '2. nota com morte que a tabela não tem: cobertura parcial, S desconhecido', a2)
ok(all(x['cobertura'] == ('parcial' if x['r'] == 1 else 'completa') for x in kr),
   '2. a cobertura é do round: todos do round 1 ficam parciais; o round 2 segue completo', [(x['nome'], x['r'], x['cobertura']) for x in kr])
# CR 4.1: a cobertura é do ROUND — a nota de outro jogador que prova um evento ausente vale para todos
ns = F.notas(pl, (1,))
for n in ns:
    if n['nome'] == 'A2':
        n['kills'] = 1
    if n['nome'] == 'B1':
        n['morreu'] = True
pl1r = [dict(p, rounds=1) for p in pl]
sp, kr = servido([dict(k=1, deb=dict(placar=pl1r, nota_rounds=ns, kills_all=[K(1, 5.0, 'B1', 'Eu')]))], 'placar', 'kast_rounds')
x = next(x for x in kr if x['eu'])
ok(x['cobertura'] == 'parcial' and x['T'] is None and x['kast'] is None and eu(sp)['kast_estado'] == 'indeterminado',
   'CR 4.1: a troca que falta na tabela (provada pelas notas de A2 e B1) deixa o T do dono desconhecido, não falso', x)
ns = F.notas(pl, (1,))
ns[0]['detalhe'] = None
for n in ns:
    if n['nome'] == 'A2':
        n['kills'] = 1
sp, kr = servido([dict(k=1, deb=dict(placar=pl1r, nota_rounds=ns, kills_all=[K(1, 5.0, 'B1', 'Eu')]))], 'kast_rounds')[0], None
x = next(x for x in sp if x['eu'])
ok(x['A'] is None and x['A_fonte'] is None and x['kast'] is None, 'CR 4.1: abate ausente da tabela: sem assistência falsa "pelos eventos"', x)
sp, kr = servido([dict(k=1, deb=dict(placar=pl1r, nota_rounds=F.notas(pl, (1,)), kills_all=[K(1, 5.0, 'B1', 'Eu'), K('x', 6.0, 'A2', 'B1')]))],
                 'placar', 'kast_rounds')
x = next(x for x in kr if x['eu'])
ok(x['cobertura'] == 'parcial' and x['T'] is None and eu(sp)['kast_estado'] == 'indeterminado',
   'CR 4.1: eliminação sem round legível deixa a partida com cobertura parcial', x)
sp, kr = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=F.notas(pl, (1, 2)), kills_all=[]))], 'placar', 'kast_rounds')
ok(eu(sp)['kast'] == 2 and eu(sp)['kast_estado'] == 'verificado' and all(x['cobertura'] == 'completa' for x in kr),
   '2. tabela presente e vazia, sem contradição nas notas: ausência comprovada de eventos (sobreviveu)', eu(sp))

# ---------------------------------------------------------------- 3. cobertura do contador do replay
pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1)
ns = F.notas(pl, (1,))
ns[0]['detalhe'] = None
kills = [K(1, 10.0, 'B1', 'Eu'), K(1, 12.0, 'A2', 'B2')]


def rp(amostras, nome='Eu'):
    return dict(tabelas=dict(replay_jogadores=dict(c=['p', 'nome'], v=[[0, nome]]), replay_estado=dict(c=['r', 't', 'p', 'a'], v=[[1, t, 0, a] for t, a in amostras])))


for am, esp, txt in (([(1.0, 0)], None, 'uma amostra em 1 s'), ([(1.0, 0), (2.0, 0)], None, 'amostras em 1 e 2 s'),
                     ([(1.0, 0), (11.5, 0), (12.5, 0)], False, 'amostras cobrindo o abate de 12 s, sem subida'),
                     ([(1.0, 0), (11.5, 0), (12.5, 1)], True, 'subida logo depois do abate de 12 s')):
    sp, kr = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=ns, kills_all=kills), rp=rp(am))], 'placar', 'kast_rounds')
    x = next(x for x in kr if x['eu'])
    q = {None: 'indeterminado', False: 'estimado', True: 'estimado'}[esp]
    ok(x['A'] is esp and x['qualidade'] == q and (esp is not None or x['A_fonte'] is None),
       f'3. contador do replay com {txt}: assistência {esp} ({q})', (x['A'], x['A_fonte'], x['qualidade'], x['motivos']))
ok(_assist_pelo_contador([(0.0, 0), (5.0, 0), (20.0, 0)], [4.0, 21.0])['valor'] is None,
   '3. um dos abates depois da última amostra: não coberto (desconhecida)')
ok(_assist_pelo_contador([(0.0, 0), (5.0, 0), (20.0, 0)], [4.0, 19.0]) == dict(valor=False, fonte='replay'), '3. todos os abates cobertos sem subida: falsa estimada')
kills2 = [K(1, -1.0, 'A2', 'B2', valida=False), K(1, 10.0, 'B1', 'Eu')]
ns2 = F.notas(pl, (1,), detalhe='+3 assistência')
sp, kr = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=ns2, kills_all=kills2))], 'kast_rounds')[0], None
x = next(x for x in sp if x['eu'])
ok(x['A'] is False and x['A_fonte'] == 'eventos' and x['qualidade'] == 'verificado',
   '3. assistência da nota explicada pelo pós-round e nenhum abate do round que ele pudesse assistir: falsa (eventos)', x)

# ---------------------------------------------------------------- 4. presença e denominador único
pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=2)
kills = [K(1, 5.0, 'Eu', 'B1'), K(2, 5.0, 'B1', 'Eu')]
sp, sh, sn = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=F.notas(pl, (1,)), kills_all=kills))], 'placar', 'partidas', 'notas')
e, h = eu(sp), sh[0]
ok((e['kast_base'], e['kast_rounds_cobertos'], e['kast_lacunas'], e['kast_pct'], e['kast_pct_max'], e['kast_estado']) == (2, 1, 1, 50, 100, 'indeterminado'),
   '4. presença 2 no placar e 1 nota: base 2, lacuna indeterminada (50–100%), nunca 100%', e)
ok(h['kast_base'] == 2 and h['kast_rounds'] is None and h['kast_rounds_min'] == 1 and h['kast_rounds_max'] == 2 and item_kast(sn, 1)['nota'] is None,
   '4. histórico e notas com a mesma base: indeterminado fora das médias, faixa 1–2 de 2', (h, item_kast(sn, 1)))
ns = F.notas(pl, (1, 2))
ns.append(dict(ns[0]))
sp, sh, kr = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=ns, kills_all=kills))], 'placar', 'partidas', 'kast_rounds')
e = eu(sp)
ok((e['kast'], e['kast_base'], e['kast_pct']) == (1, 2, 50) and sh[0]['kast_pct'] == 50.0 and sum(1 for x in kr if x['eu']) == 2,
   '4. nota repetida igual conta uma vez (2 rounds, não 3)', (e, sh[0]))
ns = F.notas(pl, (1, 2), detalhe='+3 assistência')
ns.append(dict(ns[0], detalhe=''))
sp, kr = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=ns, kills_all=[K(1, 5.0, 'A2', 'B1'), K(1, 9.0, 'B2', 'Eu'), K(2, 5.0, 'Eu', 'B1')]))],
                 'placar', 'kast_rounds')
x = next(x for x in kr if x['eu'] and x['r'] == 1)
ok(x['conflito'] and x['registros'] == 2 and x['A'] is None and x['kast'] is None and eu(sp)['kast_base'] == 2,
   '4. notas conflitantes do mesmo jogador-round: um round, sem a assistência (indeterminado)', x)
pl_d = [dict(p, rounds=1) if p['eu'] else p for p in pl]   # saiu no round 2 (desconexão): ausência legítima
sp, sh, sn = servido([dict(k=1, deb=dict(placar=pl_d, nota_rounds=[n for n in F.notas(pl, (1, 2)) if not (n['eu'] and n['round'] == 2)],
                                         kills_all=[K(1, 5.0, 'Eu', 'B1')]))], 'placar', 'partidas', 'notas')
e = eu(sp)
ok((e['kast_base'], e['kast_lacunas'], e['kast_pct'], e['kast_estado'], e['kast_presenca']) == (1, 0, 100, 'verificado', 'ok')
   and sh[0]['kast_pct'] == 100.0 and item_kast(sn, 1)['v'] == 100.0,
   '4. ausência legítima (presença 1 no placar, 1 nota): base 1, sem lacuna — a mesma no placar, no histórico e nas notas', (e, sh[0]))
pl_s = [{c: v for c, v in p.items() if c != 'rounds'} for p in pl]
sp, = servido([dict(k=1, deb=dict(placar=pl_s, nota_rounds=F.notas(pl, (1,)), kills_all=kills))], 'placar')
ok((eu(sp)['kast_base'], eu(sp)['kast_presenca']) == (1, 'so_notas'), '4. placar sem presença legível: a base são as notas (marcado)', eu(sp))
pl_m = [dict(p, rounds=1) for p in pl]
sp, = servido([dict(k=1, deb=dict(placar=pl_m, nota_rounds=F.notas(pl, (1, 2)), kills_all=kills))], 'placar')
ok((eu(sp)['kast_base'], eu(sp)['kast_presenca']) == (2, 'divergente'), '4. mais notas do que a presença do placar: base nas notas, marcada divergente', eu(sp))

# ---------------------------------------------------------------- 5. qualidade nas notas e no histórico
pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1)
ns = F.notas(pl, (1,), detalhe='+3 assistência')
kills = [K(1, -2.0, 'A2', 'B2', valida=False), K(1, 8.0, 'A2', 'B1'), K(1, 10.0, 'B2', 'Eu')]
sp, sh, sn = servido([dict(k=1, deb=dict(placar=pl, nota_rounds=ns, kills_all=kills), rp=rp([(0.0, 0), (7.5, 0), (8.5, 1), (30, 1)]))],
                     'placar', 'partidas', 'notas')
it = item_kast(sn, 1)
ok(eu(sp)['kast_estado'] == 'estimado' and it['v'] is None and it['nota'] is None and it['qualidade'] == 'estimado' and 'fora da nota' in it['obs'],
   '5. notas: KAST estimado não entra na nota, mas aparece identificado', it)
ok(sh[0]['kast_estado'] == 'estimado' and sh[0]['kast_pct'] == 100.0, '5. histórico pode mostrar o estimado, identificado (kast_estado)', sh[0])
for p in sn['partidas']:
    for pi in p['pilares']:
        ok(all(i['k'] != 'kast' or i['nota'] is None for i in pi['itens']) or pi['k'] != 'posicao', '5. o pilar não usa o KAST estimado')

# ---------------------------------------------------------------- 6. etapa 5 (preparatória): contagens da nota contra eventos distintos
# A cobertura do round exige um evento DISTINTO e compatível para cada abate e cada morte que as notas registram (um
# evento serve a um só jogador; duplicata, morte pelo mundo e team kill não contam como abate de adversário).
def cob(ks, ajusta, rounds=(1,)):
    pl_ = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=len(rounds))
    ns_ = F.notas(pl_, rounds)
    for n in ns_:
        ajusta(n)
    kr_, = servido([dict(k=1, deb=dict(placar=pl_, nota_rounds=ns_, kills_all=ks))], 'kast_rounds')
    return {(x['nome'], x['r']): x for x in kr_}


L = cob([K(1, 5.0, 'Eu', 'B1')], lambda n: n.update(kills=2) if n['nome'] == 'Eu' else None)
ok(L[('Eu', 1)]['cobertura'] == 'parcial' and L[('Eu', 1)]['K'] is True and L[('Eu', 1)]['kast'] is True,
   'E5.0 dois abates na nota e um só evento: cobertura parcial (o abate gravado continua valendo)', L[('Eu', 1)])
ok(L[('A2', 1)]['cobertura'] == 'parcial' and L[('A2', 1)]['S'] is None, 'E5.0 ... e vale para o round inteiro: sobrevivência de A2 não afirmada', L[('A2', 1)])
L = cob([K(1, 5.0, 'Eu', 'B1'), K(1, 5.0, 'Eu', 'B1')], lambda n: n.update(kills=2) if n['nome'] == 'Eu' else None)
ok(L[('Eu', 1)]['cobertura'] == 'parcial', 'E5.0 dois abates na nota e o evento duplicado: cobertura parcial', L[('Eu', 1)])
L = cob([K(1, 5.0, 'Eu', 'B1'), K(1, 7.0, 'Eu', 'B2')], lambda n: n.update(kills=2) if n['nome'] == 'Eu' else n.update(morreu=n['nome'] in ('B1', 'B2')))
ok(all(x['cobertura'] == 'completa' for x in L.values()) and L[('A2', 1)]['S'] is True,
   'E5.0 dois abates distintos e compatíveis (e as duas mortes): cobertura completa', {k: x['cobertura'] for k, x in L.items()})
L = cob([K(1, 5.0, '', 'B1', arma='world')], lambda n: n.update(kills=1) if n['nome'] == 'A2' else None)
ok(L[('A2', 1)]['cobertura'] == 'parcial', 'E5.0 morte pelo mundo não satisfaz o abate de um jogador', L[('A2', 1)])
L = cob([K(1, 5.0, 'Eu', 'A2')], lambda n: n.update(kills=1) if n['nome'] == 'Eu' else None)
ok(L[('Eu', 1)]['cobertura'] == 'parcial', 'E5.0 team kill não satisfaz o abate de adversário que a nota conta', L[('Eu', 1)])
L = cob([K(1, 5.0, '', 'B1')], lambda n: n.update(kills=1) if n['nome'] in ('Eu', 'A2') else None)
ok(L[('Eu', 1)]['cobertura'] == 'parcial', 'E5.0 um só evento de matador desconhecido não satisfaz a contagem de dois jogadores', L[('Eu', 1)])
L = cob([K(1, 5.0, '', 'B1')], lambda n: n.update(kills=1) if n['nome'] == 'A2' else None)
ok(L[('A2', 1)]['cobertura'] == 'completa' and L[('A2', 1)]['K'] is None,
   'E5.0 matador desconhecido satisfaz a contagem de UM jogador (cobertura completa, K segue desconhecido)', L[('A2', 1)])
L = cob([K(1, 5.0, '', '')], lambda n: n.update(morreu=n['nome'] in ('A2', 'B1')))
ok(L[('A2', 1)]['cobertura'] == 'parcial', 'E5.0 uma só morte de vítima ausente não satisfaz a morte de dois jogadores', L[('A2', 1)])
# pós-round: o jogo conta o evento depois do fim do round 1 no round 2 (gravado no 2 com t < 0)
pos = [K(2, -3.0, 'Eu', 'B1', valida=False), K(2, 10.0, 'B2', 'A2')]
L = cob(pos, lambda n: n.update(kills=1 if (n['nome'], n['round']) == ('Eu', 2) else 0, morreu=(n['nome'], n['round']) in (('B1', 2), ('A2', 2))), rounds=(1, 2))
ok(all(x['cobertura'] == 'completa' for x in L.values()) and L[('Eu', 2)]['K'] is False and L[('B1', 1)]['S'] is True,
   'E5.0 pós-round: o abate gravado no round 2 com t < 0 satisfaz a nota do round 2 do jogo, sem virar K do round 2 nem morte do 1',
   {k: (x['cobertura'], x['K'], x['S']) for k, x in L.items()})
L = cob(pos, lambda n: n.update(kills=1 if (n['nome'], n['round']) == ('Eu', 1) else 0), rounds=(1, 2))
ok(L[('Eu', 1)]['cobertura'] == 'parcial', 'E5.0 pós-round: a nota do round 1 não é satisfeita pelo evento contado no round 2 do jogo', L[('Eu', 1)])

print(f'\n{falhas} falha(s)')
sys.exit(1 if falhas else 0)
