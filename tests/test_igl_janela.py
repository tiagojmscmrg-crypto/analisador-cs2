"""P2 etapa 2 (D1): janela estatística fixa de 5 s; a janela do IGL só muda o estudo de sensibilidade.

Partida sintética (nomes genéricos): trocas a 2,5 s, 4,0 s e 6,0 s. Com a configuração em 3, 5 ou 7 s, os
indicadores e as marcas de troca são os de 5 s; só o estudo muda. Também confere os limites da configuração."""
import copy
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from app.igl import analise, config, rounds  # noqa: E402
from app.estat import trocas  # noqa: E402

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


def deb():
    placar = [dict(partida=1, nome=n, steamid=str(100 + i), time='meu') for i, n in enumerate(MEU)] + \
             [dict(partida=1, nome=n, steamid=str(200 + i), time='inimigo') for i, n in enumerate(ADV)]
    R = [dict(partida=1, r=1, lado='TR', ganhou=True, motivo='elimination', t_fim=80.0, compra_meu='full', compra_adv='full', plant=None, plant_quem='')]
    K = [dict(partida=1, r=1, t=10.0, a='a1', v='m1', valida=True), dict(partida=1, r=1, t=12.5, a='m2', v='a1', valida=True),   # 2,5 s
         dict(partida=1, r=1, t=20.0, a='a2', v='m3', valida=True), dict(partida=1, r=1, t=24.0, a='m4', v='a2', valida=True),   # 4,0 s
         dict(partida=1, r=1, t=30.0, a='a3', v='m5', valida=True), dict(partida=1, r=1, t=36.0, a='m2', v='a3', valida=True)]   # 6,0 s
    return dict(placar=placar, rounds_deb=R, kills_all=K)


def modelo(janela):
    cfg = config.valida(copy.deepcopy(config.PADRAO) | {'janela_troca': janela})
    rounds._CACHE.clear()
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, 'rp'))
        m = rounds.partida(1, deb(), d, dict(mapa='Mirage', data='01/01', ts=1), cfg=cfg)
    analise.configura(cfg)
    return m, cfg


res = {}
for j in (3.0, 5.0, 7.0):
    m, cfg = modelo(j)
    T = analise.trades(m['rounds'])
    res[j] = (m, T)
    marcas = [(x['matador'], x['vitima'], x['troca'], x['trocado']) for x in m['rounds'][0]['mortes']]
    tr = {x['chave']: (x['num'], x['den']) for x in T['metricas']}
    ok(tr['trocadas'] == (2, 3) and tr['kills_troca'] == (2, 3), f'configuração {j:g} s: indicadores pela janela estatística de 5 s', tr)
    ok(T['janela'] == 5.0 and T['janela_estudo'] == j, f'configuração {j:g} s: janela estatística 5 s e janela do estudo {j:g} s', (T['janela'], T['janela_estudo']))
    imp = {x['janela']: x for x in T['impacto']}
    ok({3.0, 5.0, 7.0} <= set(imp) and imp[3.0]['trade_kills'] == 1 and imp[5.0]['trade_kills'] == 2 and imp[7.0]['trade_kills'] == 3,
       f'configuração {j:g} s: estudo com 3, 5 e 7 s (1, 2 e 3 trocas)', {k: v['trade_kills'] for k, v in imp.items()})
    ok([x['janela'] for x in T['impacto'] if x['estatistica']] == [5.0] and [x['janela'] for x in T['impacto'] if x['configurada']] == [j],
       f'configuração {j:g} s: estudo marca a estatística (5 s) e a configurada separadamente')
    ok(sum(x['n'] for x in T['distribuicao']) == 2, f'configuração {j:g} s: distribuição dos tempos só com as trocas estatísticas')
    res[j] = marcas
ok(res[3.0] == res[5.0] == res[7.0], 'marcas troca/trocado idênticas com 3, 5 e 7 s configurados')
ok(config.chave_modelo(config.valida(copy.deepcopy(config.PADRAO) | {'janela_troca': 3})) == config.chave_modelo(config.PADRAO),
   'a janela não entra na chave do modelo (o modelo não é recalculado por ela)')
ok(config.AFETA['janela_troca'] == 'leitura', 'a janela é parâmetro de leitura (estudo), não de modelo')
ok(trocas.JANELA_ESTATISTICA == 5.0 and set(trocas.JANELAS_ESTUDO) == {3.0, 5.0, 7.0}, 'constantes: janela estatística 5 s; estudo sempre com 3, 5 e 7 s')

# limites da configuração
casos = [(3, 3.0), ('7', 7.0), ('2,5', 2.5), (0.5, 0.5), (0.1, 0.5), (-4, 0.5), (15, 15.0), (99, 15.0), (None, 5.0), ('', 5.0),
         (0, 5.0), ('abc', 5.0), (float('nan'), 5.0), (float('inf'), 5.0), (float('-inf'), 5.0), ([1], 5.0)]
for v, esp in casos:
    got = config.valida(copy.deepcopy(config.PADRAO) | {'janela_troca': v})['janela_troca']
    ok(got == esp and math.isfinite(got), f'limite da configuração: {v!r} → {esp:g} s', got)

# o kills_all servido usa a janela estatística, nunca a configurada
src = open(os.path.join(os.path.dirname(__file__), '..', 'app', 'servidor.py'), encoding='utf-8').read()
ok("corrige_troca(tudo['kills_all'], tudo['placar'], JANELA_ESTATISTICA)" in src and "cfg['janela_troca']" not in src,
   'servidor: kills_all corrigido com a janela estatística fixa')

print(f'\n{falhas} falha(s)')
sys.exit(1 if falhas else 0)
