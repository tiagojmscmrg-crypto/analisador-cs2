"""P2 etapa 2: o IGL consome as relações independentes `vinga` / `vingada_por` (tempo e evidência das cadeias) e a
autoria póstuma, sem mudar os totais. Partida sintética com nomes genéricos."""
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from app.igl import analise, config, rounds  # noqa: E402
from app.correcoes import corrige_troca, ids_evento  # noqa: E402

falhas = 0


def ok(cond, nome, info=None):
    global falhas
    if cond:
        print('OK   ', nome)
    else:
        falhas += 1
        print('FALHA', nome, '' if info is None else info)


MEU = ['m1', 'm2', 'm3', 'm4', 'm5']
ADV = ['a1', 'a2', 'a3', 'a4', 'a5']
placar = [dict(partida=1, nome=n, steamid=str(100 + i), time='meu') for i, n in enumerate(MEU)] + \
         [dict(partida=1, nome=n, steamid=str(200 + i), time='inimigo') for i, n in enumerate(ADV)]
R = [dict(partida=1, r=r, lado='TR', ganhou=True, motivo='elimination', t_fim=90.0, compra_meu='full', compra_adv='full', plant=None, plant_quem='') for r in (1, 2)]
K = [  # R1: cadeia — a1 mata m1 (10 s); m2 mata a1 (11 s, vinga m1 em 1 s); a2 mata m2 (14 s, vinga a1 em 3 s)
     dict(partida=1, r=1, t=14.0, a='a2', v='m2', valida=True), dict(partida=1, r=1, t=10.0, a='a1', v='m1', valida=True),
     dict(partida=1, r=1, t=11.0, a='m2', v='a1', valida=True), dict(partida=1, r=1, t=2.0, a='m4', v='a5', valida=False),
     # R2: auto-vingança póstuma — a1 mata m3 (10 s); m3, já morto, mata a1 com granada (11,2 s)
     dict(partida=1, r=2, t=10.0, a='a1', v='m3', valida=True), dict(partida=1, r=2, t=11.2, a='m3', v='a1', valida=True, arma='hegrenade')]
deb = dict(placar=placar, rounds_deb=R, kills_all=K)
analise.configura(config.PADRAO)
with tempfile.TemporaryDirectory() as d:
    os.makedirs(os.path.join(d, 'rp'))
    rounds._CACHE.clear()
    m = rounds.partida(1, deb, d, dict(mapa='Mirage', data='01/01', ts=1))
r1 = {x['matador']: x for x in m['rounds'][0]['mortes']}
meio = r1['m2']
ok(meio['troca'] and meio['trocado'], 'IGL: o evento do meio é trade kill e trade death')
ok(meio['vinga']['dt'] == 1.0 and meio['vingada_por']['dt'] == 3.0, 'IGL: relação anterior (1 s) e posterior (3 s) independentes', (meio['vinga'], meio['vingada_por']))
ok(meio['dt_troca'] == 3.0, 'IGL: dt_troca mantido como antes para os consumidores não migrados', meio['dt_troca'])
ide = ids_evento(K, 1)
ok(meio['id_evento'] == ide[id(K[2])] == '1:1:2' and meio['vinga']['evento'] == ide[id(K[1])] and meio['vingada_por']['evento'] == ide[id(K[0])],
   'IGL: identidade do evento igual à do kills_all corrigido (inválida conta na posição)', (meio['id_evento'], meio['vinga']['evento'], meio['vingada_por']['evento']))
ks = [dict(x) for x in K]
corrige_troca(ks, placar)
ok({x['id_evento'] for x in ks} == set(ide.values()), 'kills_all corrigido e IGL usam a mesma identidade')
T = analise.trades(m['rounds'])
tr = {x['chave']: x for x in T['metricas']}
ok((tr['kills_troca']['num'], tr['kills_troca']['den']) == (2, 2) and (tr['trocadas']['num'], tr['trocadas']['den']) == (2, 3), 'totais (2 trade kills; m1 e m3 trocadas, m2 não)',
   ((tr['kills_troca']['num'], tr['kills_troca']['den']), (tr['trocadas']['num'], tr['trocadas']['den'])))
ok(T['distribuicao'][0]['n'] == 1 and T['distribuicao'][1]['n'] == 1, 'distribuição pela relação vinga: 1,0 s (até 1 s) e 1,2 s (1–2 s)', T['distribuicao'])
ev = {e['r']: e for e in tr['kills_troca']['evidencias']}
ok(ev[1]['t'] == 10.0 and ev[1]['t2'] == 11.0 and 'vingou m1' in ev[1]['texto'] and '(1.0 s)' in ev[1]['texto'],
   'evidência da cadeia: 1º evento = morte vingada (10 s), 2º = a troca (11 s)', ev[1])
ok(ev[2]['t'] == 10.0 and ev[2]['t2'] == 11.2 and 'próprio matador' in ev[2]['texto'] and 'não é apoio de colega' in ev[2]['texto'],
   'evidência póstuma: autoria própria, sem apoio de colega', ev[2])

print(f'\n{falhas} falha(s)')
sys.exit(1 if falhas else 0)
