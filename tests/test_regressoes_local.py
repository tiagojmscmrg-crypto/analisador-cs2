"""Regressões com as partidas reais auditadas (só no PC de quem tem os dados; no GitHub é pulado).

Aponte CS2_DADOS_REAIS para a pasta de dados (a que tem indice.json e rp/), já analisada por esta versão:
    CS2_DADOS_REAIS=%LOCALAPPDATA%\\AnalisadorCS2 python tests/test_regressoes_local.py
A partida auditada "#15" é o Dust2 13-7 e a "#16" é a Nuke; elas são achadas pelo id da partida no nome do arquivo.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.motor.pacote import ler_json  # noqa: E402

PASTA = os.environ.get('CS2_DADOS_REAIS', '')
D2, NUKE = '003856327644031221926', '003856506973948215434'


def k_de(ix, pid):
    return next(d['k'] for d in ix['demos'].values() if pid in (d.get('linha') or {}).get('arquivo', ''))


def main():
    if not os.path.isfile(os.path.join(PASTA, 'indice.json')):
        print('pulado: defina CS2_DADOS_REAIS com a pasta de dados das partidas auditadas')
        return
    ix = json.load(open(os.path.join(PASTA, 'indice.json'), encoding='utf-8'))
    kd, kn = k_de(ix, D2), k_de(ix, NUKE)
    deb = ler_json(os.path.join(PASTA, 'rp', f'deb_{kd}.json'))
    G = [g for g in deb['gran_efeito'] if g['tipo'] == 'flash']
    r6 = {g['quem']: g for g in G if g['r'] == 6 and g['destino'] == 'Pit'}
    assert r6['Nazke_']['gid'] != r6['xeretinha crazylife']['gid']
    assert 'Tio_Thom_81: contato com 3,4 s' in r6['Nazke_']['cego_contato'], r6['Nazke_']['cego_contato']
    assert 'Tio_Thom_81: contato com 2,1 s' in r6['xeretinha crazylife']['cego_contato']
    print('ok Dust2 r6: flashes de Nazke_ (3,4 s) e xeretinha (2,1 s) separadas')
    j = next(g for g in G if g['r'] == 13 and g['quem'] == 'JAMES' and g['destino'] == 'A Ramp')
    ef = {e['nome']: e for e in json.loads(j['efeitos'])}
    assert ef['Tio_Thom_81']['morto_cego'] and ef['Tio_Thom_81']['assist_tipo'] == 'dano' and not ef['Tio_Thom_81']['assist_oficial']
    print('ok Dust2 r13: Tio_Thom_81 morto cego ligado à flash de JAMES; a assistência continua de dano')
    rp = ler_json(os.path.join(PASTA, 'rp', f'rp_{kd}.json'))
    R = rp['tabelas']['replay_rounds']['v']
    w = sum(1 for v in R if v[0] < 13 and str(v[2]) == 'True')
    assert (w, 12 - w) == (5, 7), (w, 12 - w)
    w14 = sum(1 for v in R if v[0] < 14 and str(v[2]) == 'True')
    assert (w14, 13 - w14) == (6, 7)
    print('ok Dust2 r13: 5–7 no início; depois da troca de lado o placar continua somando (6–7)')
    rn = ler_json(os.path.join(PASTA, 'rp', f'rp_{kn}.json'))['tabelas']
    nomes = {v[0]: v[1] for v in rn['replay_jogadores']['v']}
    c = rn['replay_util']['c']
    sm = [dict(zip(c, v)) for v in rn['replay_util']['v'] if v[0] == 15 and v[c.index('tipo')] == 'smoke' and nomes[v[c.index('p')]] == 'Pitoco']
    assert len(sm) == 2 and sm[0]['gid'] != sm[1]['gid'] and all(s['tl'] is not None and s['lx'] is not None for s in sm), sm
    assert sm[0]['tl'] != sm[1]['tl']
    print('ok Nuke r15: as duas smokes de Pitoco com projétil e lançamento próprios')


if __name__ == '__main__':
    main()
