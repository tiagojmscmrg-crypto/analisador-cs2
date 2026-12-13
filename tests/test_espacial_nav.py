"""Motor espacial: altura opcional nos quadros, separação oficial de andares e células observadas (dados sintéticos)."""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from app.igl import navegavel, replaydata  # noqa: E402


def _rp(radar, com_z):
    n = 40
    quadros = []
    for p in range(4):
        xs = [100.0 + p * 30 + j for j in range(n)]
        ys = [300.0] * n
        q = [1, p, 2, 0.0, 0.25, xs, ys, [0] * n, [100] * n]
        if com_z:
            q.append([-700 if p < 2 else -100] * n)   # dois no andar de baixo, dois em cima (Nuke: limite -495)
        quadros.append(q)
    return dict(partida=1, mapa='Nuke', radar=radar, escala=7.0, quadros=quadros,
                tabelas=dict(replay_jogadores=dict(c=['p', 'nome', 'eu'], v=[[i, f'j{i}', 'False'] for i in range(4)])))


def _perfil(d, rp):
    os.makedirs(os.path.join(d, 'rp'), exist_ok=True)
    json.dump(rp, open(os.path.join(d, 'rp', 'rp_1.json'), 'w'))
    replaydata._C.clear()
    return [dict(partida=1, mapa='Nuke', radar='de_nuke')]


def test_andares_oficiais():
    assert navegavel.secoes_verticais('de_nuke')[0] == -495.0
    assert navegavel.secoes_verticais('de_vertigo_lower')[0] == 11700.0
    assert navegavel.secoes_verticais('de_mirage')[0] is None
    assert navegavel.andar_por_z('de_nuke', -600) == 'inferior' and navegavel.andar_por_z('de_nuke', 0) == 'superior'
    assert navegavel.andar_por_z('de_nuke', None) is None and navegavel.andar_por_z('de_dust2', 50) is None


def test_z_opcional_e_celulas_por_andar():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d, _rp('de_nuke', True))
        rp = replaydata.carrega(d, 1)
        assert replaydata.z_antes(rp, 1, 0, 2.0) == -700 and replaydata.z_antes(rp, 1, 3, 2.0) == -100
        ob = navegavel.observadas(d, P, 'de_nuke', refazer=True)
        assert ob['andares']['posicoes_com_z'] > 0 and ob['andares']['posicoes_sem_z'] == 0
        assert ob['celulas']['inferior'] and ob['celulas']['superior'] and not ob['celulas']['sem_andar']
    with tempfile.TemporaryDirectory() as d:   # demo antiga: sem z, nada quebra
        P = _perfil(d, _rp('de_nuke', False))
        rp = replaydata.carrega(d, 1)
        assert replaydata.z_antes(rp, 1, 0, 2.0) is None
        ob = navegavel.observadas(d, P, 'de_nuke', refazer=True)
        assert ob['andares']['posicoes_sem_z'] > 0 and ob['celulas']['sem_andar']


def test_classificacao_respeita_o_usuario():
    cob = dict(celulas=10, observadas=9, cobertura=0.9, amostras=500)
    assert navegavel.classifica({'status': 'validada'}, cob)[0] == 'validada'
    assert navegavel.classifica({'status': 'editada'}, cob)[0] == 'editada'
    assert navegavel.classifica({'status': 'proposta'}, cob)[0] == 'proposta_observada'
    assert navegavel.classifica({'status': 'proposta'}, dict(cob, amostras=0, observadas=0, cobertura=0))[0] == 'proposta_sem_evidencia'


def test_relatorio_e_sugestao_nao_alteram_regioes():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d, _rp('de_nuke', True))
        r = navegavel.relatorio(d, P, 'de_nuke')
        assert r['regioes'] and all(x['confiabilidade'] in navegavel.ROTULOS for x in r['regioes'])
        alvo = max(r['regioes'], key=lambda x: x['amostras'])
        s = navegavel.sugestao(d, P, 'de_nuke', alvo['id'])
        assert s.get('poligono') and s['status'] == 'proposta'
        assert not os.path.exists(os.path.join(d, 'regioes', 'de_nuke.json')), 'relatório e sugestão não gravam regiões'


if __name__ == '__main__':
    n = 0
    for nome, f in list(globals().items()):
        if nome.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'{n} testes do motor espacial passaram')
