"""SYNQ — contrato dos adaptadores da Central pessoal (dados sintéticos de synq_fixture)."""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import synq_fixture as F  # noqa: E402
from app import synq  # noqa: E402


def _central(d, **kw):
    ix = json.load(open(os.path.join(d, 'indice.json')))
    return synq.central(ix, d, F.EU, **kw)


def test_identidade_estavel_e_exemplo_fora():
    with tempfile.TemporaryDirectory() as b:
        d = F.monta(b)
        c = _central(d, k=1)
        assert c['jogador'] == F.EU and [j for j in c['jogadores'] if j['eu']][0]['id'] == F.EU
        assert {p['id'] for p in c['partidas']} == {1, 2}, 'com partidas pessoais, o exemplo não entra na lista'
        ev = c['evolucao']
        assert [e['partida'] for e in ev] == [1, 2], 'mesmo SteamID com outro nome na partida 2 continua sendo você; exemplo fora'
        assert ev[1]['abates'] == 2 and sum(e['abates'] for e in ev) == 3, 'os 10 abates do exemplo nunca entram'
        # escolher pelo nome visível não funciona: a chave é o SteamID
        c2 = _central(d, k=1, sid='Você')
        assert c2['jogador'] == F.EU


def test_rounds_resultado_ausente_e_plant_incerto_sao_diferentes():
    with tempfile.TemporaryDirectory() as b:
        d = F.monta(b)
        rs = {a['r']: a for a in _central(d, k=1)['rounds']}
        assert rs[1]['plant'] == {'t': 40.0, 'estado': 'registrado'} and rs[1]['resultado'] == 'V'
        assert rs[2]['plant'] == {'t': None, 'estado': 'incerto'} and rs[2]['resultado'] == 'D', 'plant incerto, resultado conhecido'
        assert rs[4]['resultado'] is None and rs[4]['plant']['estado'] == 'nao_houve', 'resultado ausente, sem plant'
        assert rs[2]['eventos'][0]['t'] == 30.25, 'precisão original preservada'


def test_troca_janela_0_5_e_primeira_morte():
    with tempfile.TemporaryDirectory() as b:
        d = F.monta(b)
        c = _central(d, k=1)
        rs = {a['r']: a for a in c['rounds']}
        tr = rs[2]['eventos'][0]['troca']
        assert {x: tr[x] for x in ('t', 'por', 'autoria', 'ordem_comprovada')} == {'t': 33.0, 'por': 'Aliado 2', 'autoria': 'colega_vivo', 'ordem_comprovada': True}, tr
        assert rs[3]['eventos'][0]['troca'] is None, 'resposta aos 6 s não é troca'
        assert rs[3]['eventos'][0]['primeira_do_round'] is True
        casos = {x['id']: x for x in c['casos']}
        assert casos['morte_sem_troca']['rounds'] == [3] and casos['primeira_morte']['rounds'] == [2, 3]
        assert casos['sem_abate']['rounds'] == [2, 3, 4] and all(x['den'] == 4 for x in casos.values())


def test_estatisticas_com_unidade_denominador_e_conciliacao():
    with tempfile.TemporaryDirectory() as b:
        d = F.monta(b)
        c = _central(d, k=1)
        e = c['estatisticas']
        assert e['abates']['valor'] == 1 and e['mortes']['valor'] == 2, 'o abate fora do round (valida = False) não entra'
        assert (e['rounds_com_abate']['num'], e['rounds_com_abate']['den']) == (1, 4)
        assert (e['sobrevivencia']['num'], e['sobrevivencia']['den']) == (2, 4)
        assert (e['vitorias']['num'], e['vitorias']['den'], e['vitorias']['sem_resultado']) == (2, 3, 1)
        assert all('origem' in v for k, v in e.items() if k != 'rounds') and all('unidade' in v for v in e.values())
        assert c['conciliacao']['placar_abates'] == 2 and c['conciliacao']['fora_do_round_abates'] == 1
        assert c['partida']['placar_confere'] is None, 'com resultado ausente não dá para conferir o placar'


def test_perspectiva_do_adversario_inverte_lado_e_resultado():
    with tempfile.TemporaryDirectory() as b:
        d = F.monta(b)
        eu = {a['r']: a for a in _central(d, k=2)['rounds']}
        adv = _central(d, k=2, sid=F.R1)
        assert adv['partida']['placar_equipe'] == '1-1'
        for a in adv['rounds']:
            assert a['lado'] == {'CT': 'TR', 'TR': 'CT'}[eu[a['r']]['lado']]
            assert a['resultado'] == {'V': 'D', 'D': 'V'}[eu[a['r']]['resultado']]
        v = sum(1 for a in adv['rounds'] if a['resultado'] == 'V')
        dd = sum(1 for a in adv['rounds'] if a['resultado'] == 'D')
        assert f'{v}-{dd}' == adv['partida']['placar_equipe'] and adv['partida']['placar_confere'] is True
        assert adv['rounds'][1]['eventos'][0]['tipo'] == 'abate'


def test_filtro_de_lado_e_posicoes_do_replay():
    with tempfile.TemporaryDirectory() as b:
        d = F.monta(b)
        c = _central(d, k=1, lado='TR')
        assert [a['r'] for a in c['rounds']] == [3, 4] and c['conciliacao'] is None
        assert all(e.get('pos') for a in _central(d, k=1)['rounds'] for e in a['eventos']), 'cada evento ligado a uma posição do Replay'


def test_abate_em_aliado_nao_conta():
    with tempfile.TemporaryDirectory() as b:
        d = F.monta(b)
        f = os.path.join(d, 'rp', 'deb_1.json')
        T = json.load(open(f))
        T['kills_all']['v'].append([1, 3, 2.0, 'Você', 'Aliado 2', True])
        json.dump(T, open(f, 'w'))
        c = _central(d, k=1)
        r3 = [a for a in c['rounds'] if a['r'] == 3][0]
        assert r3['abates'] == 0 and r3['eventos'][0]['tipo'] == 'abate_aliado'
        assert c['estatisticas']['abates']['valor'] == 1


def test_nome_repetido_fica_ambiguo():
    with tempfile.TemporaryDirectory() as b:
        d = F.monta(b)
        f = os.path.join(d, 'rp', 'deb_1.json')
        T = json.load(open(f))
        T['placar']['v'][1][2] = 'Você'   # Aliado 2 com o mesmo nome visível
        json.dump(T, open(f, 'w'))
        c = _central(d, k=1)
        assert [j for j in c['jogadores'] if j['id'] == F.EU][0]['ambiguo']
        assert all(a['morreu'] is None and not a['eventos'] for a in c['rounds']), 'sem ligação segura, nada é contado'
        assert c['estatisticas']['sobrevivencia']['den'] == 0


if __name__ == '__main__':
    n = 0
    for nome, f in list(globals().items()):
        if nome.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'{n} testes do adaptador SYNQ passaram')
