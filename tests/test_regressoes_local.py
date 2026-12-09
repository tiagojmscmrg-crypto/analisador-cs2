"""Regressões com as partidas reais auditadas (só no PC de quem tem os dados; no GitHub é pulado).

Aponte CS2_DADOS_REAIS para a pasta de dados (a que tem indice.json e rp/), já analisada por esta versão:
    CS2_DADOS_REAIS=%LOCALAPPDATA%\\AnalisadorCS2 python tests/test_regressoes_local.py
A partida auditada "#15" é o Dust2 13-7 e a "#16" é a Nuke; elas são achadas pelo mapa e pelo placar.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.motor.pacote import ler_json  # noqa: E402

PASTA = os.environ.get('CS2_DADOS_REAIS', '')


def k_de(ix, mapa, placar):
    return next(d['k'] for d in ix['demos'].values() if not d.get('pro') and (d.get('linha') or {}).get('mapa') == mapa and (d.get('linha') or {}).get('placar') == placar)


def main():
    if not os.path.isfile(os.path.join(PASTA, 'indice.json')):
        print('pulado: defina CS2_DADOS_REAIS com a pasta de dados das partidas auditadas')
        return
    ix = json.load(open(os.path.join(PASTA, 'indice.json'), encoding='utf-8'))
    kd = k_de(ix, 'Dust2', '13-7')
    kn = next(d['k'] for d in ix['demos'].values() if not d.get('pro') and (d.get('linha') or {}).get('mapa') == 'Nuke')
    deb = ler_json(os.path.join(PASTA, 'rp', f'deb_{kd}.json'))
    G = [g for g in deb['gran_efeito'] if g['tipo'] == 'flash']
    pit = [g for g in G if g['r'] == 6 and g['destino'] == 'Pit' and abs(g['t'] - 9.05) < 0.1]
    assert len(pit) == 2 and pit[0]['gid'] != pit[1]['gid'] and pit[0]['quem'] != pit[1]['quem'], pit
    restos = sorted(e['resta_s'] for g in pit for e in json.loads(g['efeitos']) if e['contato'] == 'cego')
    assert restos == [2.1, 3.4], restos
    print('ok Dust2 r6: as duas flashes no Pit (de lançadores diferentes) separadas: 3,4 s e 2,1 s')
    fich = [json.loads(g['efeitos'])[0] for g in pit]
    assert all(f.get('leitura') == 'combate_cego' and f.get('ambiguo') for f in fich), fich
    print('ok Dust2 r6: ficha das duas flashes do Pit com combate durante a cegueira marcado como ambíguo (cegueiras sobrepostas)')
    j = next(g for g in G if g['r'] == 13 and g['eu'] and g['destino'] == 'A Ramp')
    mc = [e for e in json.loads(j['efeitos']) if e['morto_cego']]
    assert mc and mc[0]['assist_tipo'] == 'dano' and not mc[0]['assist_oficial'], mc
    assert mc[0].get('leitura') == 'morto_cego' and mc[0].get('t_morte') is not None
    print('ok Dust2 r13: inimigo morto cego ligado à sua flash; a assistência dessa morte continua de dano')
    rp = ler_json(os.path.join(PASTA, 'rp', f'rp_{kd}.json'))
    R = rp['tabelas']['replay_rounds']['v']
    w = sum(1 for v in R if v[0] < 13 and str(v[2]) == 'True')
    assert (w, 12 - w) == (5, 7), (w, 12 - w)
    w14 = sum(1 for v in R if v[0] < 14 and str(v[2]) == 'True')
    assert (w14, 13 - w14) == (6, 7)
    print('ok Dust2 r13: 5–7 no início; depois da troca de lado o placar continua somando (6–7)')
    rn = ler_json(os.path.join(PASTA, 'rp', f'rp_{kn}.json'))['tabelas']
    c = rn['replay_util']['c']
    sm = [dict(zip(c, v)) for v in rn['replay_util']['v'] if v[0] == 15 and v[c.index('tipo')] == 'smoke']
    por = {}
    for x in sm:
        por.setdefault(x['p'], []).append(x)
    duas = [v for v in por.values() if len(v) == 2]
    assert duas, 'ninguém lançou duas smokes no round 15'
    a, b = duas[0]
    assert a['gid'] != b['gid'] and a['tl'] is not None and b['tl'] is not None and a['tl'] != b['tl'] and a['lx'] is not None
    print('ok Nuke r15: as duas smokes do mesmo jogador com projétil e lançamento próprios')
    tc = ler_json(os.path.join(PASTA, 'rp', f'deb_{kn}.json')).get('trocas_ctx', [])
    assert tc, 'a Nuke ainda não foi reanalisada com a regra de troca (trocas_ctx vazio)'
    andar = [x for x in tc if x['estado'] == 'outro_nivel']
    assert andar and all(x['d_plano'] <= 15 and abs(x['dz']) > 2.5 for x in andar), andar
    print(f"ok Nuke: {len(andar)} morte(s) de colega perto no plano mas em outro andar ficam fora da condição (ex.: R{andar[0]['r']}, {andar[0]['d_plano']} m no plano e {abs(andar[0]['dz'])} m de altura)")
    tr = [x for x in tc if x['estado'] == 'condicao' and x['trocou']]
    assert tr, 'nenhuma troca registrada dentro da condição'
    print(f"ok Nuke: troca registrada com condição (ex.: R{tr[0]['r']}, trocou em {tr[0]['t_troca']} s)")


if __name__ == '__main__':
    main()
