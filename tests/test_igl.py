"""Testes do módulo IGL (situações numéricas, conversões, tempo, pós-plant, trades, filtros e confiabilidade).

Usa uma partida sintética com nomes genéricos (sem dados de jogadores reais). Com CS2_DADOS_REAIS apontando para
a pasta de dados do programa, confere também a coerência dos números com as partidas reais analisadas.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from app.igl import analise, rounds  # noqa: E402
from app.igl.confiab import taxa  # noqa: E402
from app.correcoes import corrige_troca  # noqa: E402

MEU = ['m1', 'm2', 'm3', 'm4', 'm5']
ADV = ['a1', 'a2', 'a3', 'a4', 'a5']


def deb_sintetico():
    placar = [dict(partida=1, nome=n, steamid=str(100 + i), time='meu') for i, n in enumerate(MEU)] + \
             [dict(partida=1, nome=n, steamid=str(200 + i), time='inimigo') for i, n in enumerate(ADV)]
    R = [
        # R1 TR: 5x4 -> 5x3 -> plant aos 40 s -> 4x3 -> vence
        dict(partida=1, r=1, lado='TR', ganhou=True, motivo='bomb_exploded', t_fim=80.0, compra_meu='pistol', compra_adv='pistol', plant=40.0, plant_quem='m1'),
        # R2 TR: 4x5 -> 4x4 -> 3x4 ... perde por tempo
        dict(partida=1, r=2, lado='TR', ganhou=False, motivo='time_ran_out', t_fim=115.0, compra_meu='eco', compra_adv='full', plant=None, plant_quem=''),
        # R3 CT: adv planta aos 50 s com 4x4; perdemos o retake
        dict(partida=1, r=3, lado='CT', ganhou=False, motivo='bomb_exploded', t_fim=95.0, compra_meu='full', compra_adv='eco', plant=50.0, plant_quem='a1'),
    ]
    K = [
        dict(partida=1, r=1, t=10.0, a='m1', v='a1', valida=True), dict(partida=1, r=1, t=20.0, a='m2', v='a2', valida=True),
        dict(partida=1, r=1, t=45.0, a='a3', v='m3', valida=True), dict(partida=1, r=1, t=47.0, a='m4', v='a3', valida=True),  # troca de m3 em 2 s
        dict(partida=1, r=1, t=60.0, a='m4', v='a4', valida=True), dict(partida=1, r=1, t=61.0, a='m5', v='a5', valida=True),
        dict(partida=1, r=1, t=50.0, a='m1', v='a9', valida=True),  # vítima desconhecida: não muda a contagem
        dict(partida=1, r=1, t=99.0, a='x', v='m2', valida=True, pos_round=True),  # depois do fim: ignorada
        dict(partida=1, r=2, t=15.0, a='a1', v='m1', valida=True), dict(partida=1, r=2, t=30.0, a='m2', v='a1', valida=False),  # inválida
        dict(partida=1, r=2, t=31.0, a='m2', v='a2', valida=True), dict(partida=1, r=2, t=40.0, a='a3', v='m2', valida=True),
        dict(partida=1, r=3, t=20.0, a='a1', v='m1', valida=True), dict(partida=1, r=3, t=25.0, a='m2', v='a2', valida=True),
        dict(partida=1, r=3, t=70.0, a='a3', v='m2', valida=True),
    ]
    return dict(placar=placar, rounds_deb=R, kills_all=K)


def modelo():
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, 'rp'))
        return rounds.partida(1, deb_sintetico(), d, dict(mapa='Mirage', data='01/01', ts=1000, placar='1-2'))


def test_estados():
    m = modelo()
    r1, r2, r3 = m['rounds']
    assert [(e['meu'], e['adv']) for e in r1['estados']] == [(5, 5), (5, 4), (5, 3), (4, 3), (4, 2), (4, 1), (4, 0)]
    assert r1['eventos_sem_time'] == 1, 'vítima fora do elenco não pode virar morte de um time'
    assert r1['vivos_plant'] == (5, 3) and r1['plant_time'] == 'meu'
    assert [e['pos_plant'] for e in r1['estados']] == [False, False, False, True, True, True, True]
    assert [(e['meu'], e['adv']) for e in r2['estados']] == [(5, 5), (4, 5), (4, 4), (3, 4)], 'kill inválida ignorada'
    assert r3['plant_time'] == 'adv' and r3['vivos_plant'] == (4, 4)
    # troca recalculada: m4 vingou m3 (a3 matou m3 e morreu 2 s depois para m4)
    mortes = {(x['matador'], x['vitima']): x for x in r1['mortes']}
    assert mortes[('m4', 'a3')]['troca'] and mortes[('a3', 'm3')]['trocado']
    assert not mortes[('m1', 'a1')]['troca']


def test_conversoes_primeira_ocorrencia():
    rs = modelo()['rounds']
    ind = {m['chave']: m for m in analise.indicadores_numericos(rs)}
    assert (ind['c5x4']['num'], ind['c5x4']['den']) == (1, 1)
    assert (ind['r4x5']['num'], ind['r4x5']['den']) == (0, 2)  # R2 e R3 chegaram a 4x5 e perderam
    assert ind['c3x2']['valor'] is None and ind['c3x2']['origem'] == 'INDISPONÍVEL', 'sem casos é indisponível, não 0%'
    cel = {(c['meu'], c['adv']): c for c in analise.situacoes(rs)}
    assert cel[(5, 5)]['n'] == 3, 'o estado inicial conta uma vez por round'
    assert cel[(4, 4)]['n'] == 2
    depois = {(c['meu'], c['adv']): c for c in analise.situacoes(rs, 'depois')}
    assert depois[(4, 3)]['n'] == 1 and depois[(5, 3)]['n'] == 0


def test_tempo_posplant_economia_trades():
    rs = modelo()['rounds']
    t = analise.tempo(rs)
    tm = {m['chave']: m for m in t['metricas']}
    assert (tm['por_tempo']['num'], tm['por_tempo']['den']) == (1, 2)
    assert tm['t_plant']['valor'] == 40.0
    fases = {f['fase']: f for f in t['fases']}
    assert fases['Desenvolvimento']['n'] == 1  # plant aos 40 s (1:15)
    pp = {m['chave']: m for m in analise.posplant(rs)['metricas']}
    assert (pp['posplant']['num'], pp['posplant']['den']) == (1, 1)
    assert (pp['retake']['num'], pp['retake']['den']) == (0, 1)
    assert (pp['saves_ct']['num'], pp['saves_ct']['den']) == (1, 1) and pp['saves_ct']['origem'] == 'INFERIDO'
    eco = {m['chave']: m for m in analise.economia(rs)}
    assert (eco['pistol']['num'], eco['pistol']['den']) == (1, 1)
    assert (eco['antieco']['num'], eco['antieco']['den']) == (0, 1)
    tr = {m['chave']: m for m in analise.trades(rs)}
    assert tr['trocadas']['den'] == 5 and tr['trocadas']['num'] == 1  # só a morte de m3 foi trocada


def test_filtros_e_confiabilidade():
    m = modelo()
    m2 = dict(m, partida=2, mapa='Nuke', ts=2000)
    sel, rs = analise.filtra([m, m2], mapa='Mirage')
    assert len(sel) == 1 and len(rs) == 3
    sel, rs = analise.filtra([m, m2], ultimas=1)
    assert sel[0]['mapa'] == 'Nuke'
    sel, rs = analise.filtra([m, m2], lado='CT')
    assert all(r['lado'] == 'CT' for r in rs) and len(rs) == 2
    x = taxa('k', 'n', 0, 0)
    assert x['valor'] is None and x['origem'] == 'INDISPONÍVEL' and x['confianca'] == 'nenhuma'
    vg = analise.visao_geral(sel, rs)
    assert all(i['valor'] is None for i in vg['indisponiveis'])
    assert len(vg['prioridades']) <= 5


def test_correcao_troca_legada():
    K = [dict(partida=1, r=1, t=10.0, a='a1', v='m1', troca=False), dict(partida=1, r=1, t=12.0, a='m2', v='a1', troca=False),
         dict(partida=1, r=1, t=30.0, a='m3', v='a2', troca=False)]
    P = [dict(partida=1, nome=n, time='meu') for n in MEU] + [dict(partida=1, nome=n, time='inimigo') for n in ADV]
    corrige_troca(K, P)
    assert [k['troca'] for k in K] == [False, True, False]


def test_dados_reais():
    pasta = os.environ.get('CS2_DADOS_REAIS')
    if not pasta:
        print('  (dados reais: CS2_DADOS_REAIS não definido, pulado)')
        return
    import json
    import glob
    from app import igl
    P = []
    for f in sorted(glob.glob(os.path.join(pasta, 'rp', 'deb_*.json'))):
        k = int(os.path.basename(f)[4:-5])
        P.append(dict(partida=k, mapa='?', data='', ts=k))
    ms = igl.modelos(P, pasta)
    total = 0
    for m in ms:
        deb = json.load(open(os.path.join(pasta, 'rp', f'deb_{m["partida"]}.json'), encoding='utf-8'))
        assert len(m['rounds']) == len(deb['rounds_deb'])
        venc = sum(1 for r in deb['rounds_deb'] if r['ganhou'] in (True, 'True', 'true'))
        assert venc == sum(1 for r in m['rounds'] if r['ganhou'])
        for r in m['rounds']:
            for e in r['estados']:
                assert 0 <= e['meu'] <= 5 and 0 <= e['adv'] <= 5
            assert all(a['meu'] >= b['meu'] and a['adv'] >= b['adv'] for a, b in zip(r['estados'], r['estados'][1:])), 'vivos só diminuem'
        total += len(m['rounds'])
    rs = [r for m in ms for r in m['rounds']]
    cel = {(c['meu'], c['adv']): c for c in analise.situacoes(rs)}
    assert cel[(5, 5)]['n'] == total, '5x5 aparece uma vez em todo round'
    print(f'  dados reais: {len(ms)} partidas, {total} rounds conferidos')


if __name__ == '__main__':
    n = 0
    for nome, f in list(globals().items()):
        if nome.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'{n} testes do IGL passaram')
