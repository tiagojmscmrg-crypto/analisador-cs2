"""Nível 1 (leitura de eventos): efeito de cada flash sobre cada inimigo.

Usa eventos reais de uma partida auditada (Dust2, rounds 6 e 13), com os nomes trocados por J1..Jn.
J5 e J10 lançaram flashes quase juntas (9,05 s e 9,06 s) no mesmo round; J3 é a flash do round 13 em que
J7 morre cego; J8 é a flash com assistência oficial do jogo.
Roda sem a demo: python tests/test_eventos.py
"""
import json
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))
from app.motor import flash_efeito as FE  # noqa: E402

F = json.load(open(os.path.join(AQUI, 'fixtures', 'flash_dust2.json'), encoding='utf-8'))['flashes']
POR = {x['gid']: x for x in F}


def roda(x, blinds=None):
    tm = lambda n: x['times'].get(n)  # noqa: E731
    return FE.efeitos_flash(x['t'], x['ent'], x['quem'], x['meu_tm'], blinds if blinds is not None else x['blinds'], x['hurts'], x['tiros'], x['mortes'], tm)


def por_nome(efs):
    return {e['nome']: e for e in efs}


def test_flashes_proximas_ficam_separadas_mesmo_com_a_lista_invertida():
    a, b = POR['30057:401'], POR['30058:319']  # J10 e J5, mesmo round, 15 ms de diferença
    juntos = a['blinds'] + b['blinds']
    for lista in (juntos, list(reversed(juntos))):
        ea, eb = por_nome(roda(a, lista)), por_nome(roda(b, lista))
        assert ea['J7']['resta_s'] == 2.1 and ea['J7']['contato'] == 'cego', ea   # J10 → 2,1 s
        assert eb['J7']['resta_s'] == 3.4 and eb['J7']['contato'] == 'cego', eb   # J5 → 3,4 s
        assert 'J6' not in eb  # colega cegado não entra como inimigo
    assert FE.texto_contato(roda(b)) == 'J7: contato com 3,4 s de cegueira restante'


def test_morto_cego_ligado_e_assistencia_mantem_o_tipo():
    e = por_nome(roda(POR['83328:432']))  # flash de J3 no round 13
    assert e['J7']['morto_cego'] and e['J7']['morto_por'] == 'J6', e['J7']   # J7 morto cego por J6
    assert e['J7']['assist_tipo'] == 'dano' and not e['J7']['assist_oficial']  # a assistência dessa morte é de dano, de outro jogador
    f = por_nome(roda(POR['81475:110']))  # flash de J8 com assistência de flash oficial
    assert any(x['assist_oficial'] and x['assist_tipo'] == 'flash' and x['morto_cego'] for x in f.values()), f


def test_sem_posicao_ou_sem_evento_nao_inventa_morte():
    x = dict(POR['83328:432'])
    e = por_nome(roda(x | {'mortes': []}))
    assert not any(v['morto_cego'] or v['assist_oficial'] for v in e.values())
    e = por_nome(roda(x | {'hurts': [], 'tiros': []}))
    assert all(v['contato'] == 'sem' and v['resta_s'] is None for v in e.values())


def test_mesma_granada_em_partidas_diferentes():
    # mesmo round, mesmo instante e mesmo lançador em duas partidas: a ligação é pela entidade dentro da partida,
    # e a tela junta partida + gid; aqui a outra "partida" tem outra entidade e não pode receber os efeitos
    a = POR['30058:319']
    outra = [dict(b, ent=b['ent'] + 1) for b in a['blinds']]
    assert roda(a, outra) == []
    assert roda(a, a['blinds'] + outra) == roda(a)


def test_condicao_de_troca():
    from app.motor import troca as TC
    # números de dois casos reais da Nuke (round 1: colega 7,6 m no plano e 5,7 m abaixo; round 14: mesmo nível e assassino visto)
    assert TC.classifica(7.6, 5.7, False)[0] == 'outro_nivel'
    assert TC.classifica(7.6, 5.7, True)[0] == 'outro_nivel'  # ver o assassino não compensa estar em outro andar
    assert TC.classifica(2.9, 0.0, True)[0] == 'condicao'
    assert TC.classifica(12.0, 0.4, False)[0] == 'sem_visao'
    assert TC.classifica(21.0, 0.0, True)[0] == 'longe'
    e, m = TC.classifica(7.6, None, None)
    assert e == 'so_plano' and 'a altura' in m and 'assassino' in m and '8 m no plano' in m  # mostra a proximidade e o que falta


if __name__ == '__main__':
    n = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            f()
            n += 1
            print('ok', k)
    print(n, 'testes de eventos passaram')
