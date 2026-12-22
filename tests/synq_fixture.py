"""Perfil SINTÉTICO para os testes da SYNQ (nenhum dado pessoal): duas partidas pessoais e uma de exemplo.

Partida 1 (Mirage, 4 rounds, placar 2-1 do meu time + 1 round sem resultado gravado):
- R1 CT, vitória, plant registrado (40,0 s); Você abre o round (abate aos 10,5 s).
- R2 CT, derrota, motivo bomb_exploded SEM horário de plant (incerto); Você morre aos 30,25 s e Aliado 2 troca aos 33,0 s.
- R3 TR, vitória; Você morre primeiro aos 8,0 s sem troca (a resposta chega aos 14,0 s: fora da janela de 5 s).
- R4 TR, resultado AUSENTE (ganhou = ''); um abate de Você fora do round (valida = False, t = -3,0).
Partida 2 (Dust2, 2 rounds, 1-1): mesmo SteamID de Você com OUTRO nome visível ("Você novo"): a identidade é o SteamID.
Partida 901 (exemplo): Você aparece com 10 abates; não pode entrar em nenhuma soma pessoal.
"""
import json
import os

EU = '76561190000000001'
A2 = '76561190000000002'
A3 = '76561190000000003'
R1 = '76561190000000101'
R2 = '76561190000000102'


def _t(cols, rows):
    return {'c': cols, 'v': [[r.get(c, '') for c in cols] for r in rows]}


def _deb(k, nome_eu, rounds, kills):
    placar = [dict(partida=k, steamid=EU, nome=nome_eu, eu=True, time='meu', kills=sum(1 for x in kills if x['a'] == nome_eu),
                   deaths=sum(1 for x in kills if x['v'] == nome_eu)),
              dict(partida=k, steamid=A2, nome='Aliado 2', eu=False, time='meu', kills=0, deaths=0),
              dict(partida=k, steamid=A3, nome='Aliado 3', eu=False, time='meu', kills=0, deaths=0),
              dict(partida=k, steamid=R1, nome='Rival 1', eu=False, time='inimigo', kills=0, deaths=0),
              dict(partida=k, steamid=R2, nome='Rival 2', eu=False, time='inimigo', kills=0, deaths=0)]
    return {'placar': _t(['partida', 'steamid', 'nome', 'eu', 'time', 'kills', 'deaths'], placar),
            'rounds_deb': _t(['partida', 'r', 'lado', 'ganhou', 'motivo', 't_fim', 'plant'], [dict(partida=k, **r) for r in rounds]),
            'kills_all': _t(['partida', 'r', 't', 'a', 'v', 'valida'], [dict(partida=k, **x) for x in kills])}


VAZIAS = {'replay_tiros': ['r', 't', 'p', 'x', 'y', 'yaw', 'tipo', 'v', 'hx', 'hy', 'dano'], 'replay_util': ['r', 't', 'tipo', 'x', 'y', 'dur', 'p', 'tl', 'lx', 'ly', 'gid'],
          'replay_cegueira': ['r', 't', 'p', 'dur', 'a', 'gid'], 'replay_traj': ['r', 'g', 'tipo', 'p', 't', 'x', 'y'],
          'replay_estado': ['r', 't', 'p', 'ar', 'hl', 'din', 'k', 'a', 'd', 'inv', 'c4', 'kit', 'arma'], 'replay_momentos': ['r', 't', 'tipo', 'cat', 'titulo', 'texto', 'corrigir', 'delta', 'x', 'y', 'rotulo'],
          'replay_resumo': ['r', 'ganhou', 'meu', 'adv', 'motivo', 't_fim', 'resumo'], 'replay_prob': ['r', 't', 'p']}
NOMES = {'Você': 0, 'Você novo': 0, 'Aliado 2': 1, 'Aliado 3': 2, 'Rival 1': 3, 'Rival 2': 4}


def _rp(k, radar, kills, rounds, nome_eu):
    """Replay mínimo, mas reproduzível: 5 jogadores parados, quadros a cada 0,25 s até o fim de cada round."""
    quadros = []
    for rd in rounds:
        fim = float(rd['t_fim'] or 60.0)
        n = int(fim / 0.25) + 2
        for p in range(5):
            tm = 3 if (p < 3) == (rd['lado'] == 'CT') else 2
            quadros.append([rd['r'], p, tm, 0.0, 0.25, [300.0 + 60 * p] * n, [500.0] * n, [0] * n, [100] * n])
    jog = [[0, nome_eu, 'True'], [1, 'Aliado 2', 'False'], [2, 'Aliado 3', 'False'], [3, 'Rival 1', 'False'], [4, 'Rival 2', 'False']]
    ev = [dict(r=x['r'], t=x['t'], tipo='kill', x=500 + i * 10, y=400, ox=480 + i * 10, oy=410, a=x['a'], v=x['v']) for i, x in enumerate(kills) if x.get('valida', True) is not False]
    return {'partida': k, 'mapa': radar, 'radar': radar, 'escala': 5.0, 'quadros': quadros,
            'tabelas': {'replay_eventos': _t(['r', 't', 'tipo', 'x', 'y', 'ox', 'oy', 'a', 'v'], ev),
                        'replay_jogadores': {'c': ['p', 'nome', 'eu'], 'v': jog},
                        'replay_rounds': _t(['r', 'side', 'won'], [dict(r=rd['r'], side='T' if rd['lado'] == 'TR' else rd['lado'], won=rd['ganhou']) for rd in rounds]),
                        **{n: {'c': c, 'v': []} for n, c in VAZIAS.items()}}}


P1_ROUNDS = [dict(r=1, lado='CT', ganhou=True, motivo='bomb_defused', t_fim=70.0, plant=40.0),
             dict(r=2, lado='CT', ganhou=False, motivo='bomb_exploded', t_fim=95.0, plant=''),
             dict(r=3, lado='TR', ganhou=True, motivo='ct_killed', t_fim=50.0, plant=''),
             dict(r=4, lado='TR', ganhou='', motivo='', t_fim='', plant='')]
P1_KILLS = [dict(r=1, t=10.5, a='Você', v='Rival 1', valida=True),
            dict(r=2, t=30.25, a='Rival 2', v='Você', valida=True), dict(r=2, t=33.0, a='Aliado 2', v='Rival 2', valida=True),
            dict(r=3, t=8.0, a='Rival 1', v='Você', valida=True), dict(r=3, t=14.0, a='Aliado 3', v='Rival 1', valida=True),
            dict(r=4, t=-3.0, a='Você', v='Rival 2', valida=False)]
P2_ROUNDS = [dict(r=1, lado='TR', ganhou=True, motivo='ct_killed', t_fim=40.0, plant=''),
             dict(r=2, lado='TR', ganhou=False, motivo='t_killed', t_fim=60.0, plant='')]
P2_KILLS = [dict(r=1, t=5.0, a='Você novo', v='Rival 1', valida=True), dict(r=1, t=6.0, a='Você novo', v='Rival 2', valida=True),
            dict(r=2, t=20.0, a='Rival 1', v='Você novo', valida=True)]
EX_KILLS = [dict(r=1, t=5.0 + i, a='Você', v='Rival 1', valida=True) for i in range(10)]


def _grava(f, d):
    with open(f, 'w', encoding='utf8') as fh:
        json.dump(d, fh)


def monta(base):
    from app.versao import DEB
    pasta = os.path.join(base, 'AnalisadorCS2')
    os.makedirs(os.path.join(pasta, 'rp'), exist_ok=True)
    demos = {}
    for k, mapa, radar, placar, res, rounds, kills, nome, extra in (
            (1, 'Mirage', 'de_mirage', '2-1', 'Vitória', P1_ROUNDS, P1_KILLS, 'Você', {}),
            (2, 'Dust2', 'de_dust2', '1-1', 'Empate', P2_ROUNDS, P2_KILLS, 'Você novo', {}),
            (901, 'Nuke', 'de_nuke', '1-0', 'Vitória', [dict(r=1, lado='CT', ganhou=True, motivo='t_killed', t_fim=30.0, plant='')], EX_KILLS, 'Você', {'exemplo': True})):
        _grava(os.path.join(pasta, 'rp', f'deb_{k}.json'), _deb(k, nome, rounds, kills))
        _grava(os.path.join(pasta, 'rp', f'rp_{k}.json'), _rp(k, radar, kills, rounds, nome))
        linha = dict(partida=k, mapa=mapa, radar=radar, placar=placar, rounds=len(rounds), resultado=res, data=f'0{k % 9 + 1}/12', ano=2026,
                     ts=1767225600 + k, foco='Time A', adv='Time B', titulo='Time A x Time B', arquivo=f'sint{k}.dem')
        demos[f'sintetica-{k}'] = dict(k=k, pro=False, motor=1, estado='ok', deb=DEB, linha=linha, **extra)
    _grava(os.path.join(pasta, 'indice.json'), {'demos': demos})
    os.makedirs(os.path.join(base, 'demos'), exist_ok=True)
    _grava(os.path.join(pasta, 'config.json'), {'steam_id': EU, 'pasta_demos': os.path.join(base, 'demos')})
    return pasta


def enriquece_coach(pasta, k=2):
    """Coach completo na partida k (dados sintéticos): resumo dos dois rounds (faixa de fim) e três momentos com
    etiqueta no mapa — dois abates identificáveis ("Você novo" só existe na partida 2) e um erro.
    Usado pelos testes do Replay indisponível: sem isso a faixa, as etiquetas e os cartões do Coach nunca aparecem."""
    p = os.path.join(pasta, 'rp', f'rp_{k}.json')
    with open(p, encoding='utf-8') as fh:
        d = json.load(fh)
    T = d['tabelas']
    T['replay_resumo']['v'] = [[1, 'True', 1, 0, 'ct_killed', 40.0, 'Round 1 da partida sintética 2'],
                               [2, 'False', 1, 1, 't_killed', 60.0, 'Round 2 da partida sintética 2']]
    # colunas: r, t, tipo, cat, titulo, texto, corrigir, delta, x, y, rotulo
    T['replay_momentos']['v'] = [[1, 5.0, 'ok', 'abertura', 'Você novo abriu o round', 'Abate de abertura de Você novo.', '', 9, 300, 300, 'Abertura'],
                                 [1, 6.0, 'ok', 'abertura', 'Você novo pegou o segundo', 'Segundo abate de Você novo.', '', 4, 320, 320, 'Dois abates'],
                                 [1, 39.0, 'erro', 'pos', 'Morte sem troca', 'Ficou sem troca no fim do round.', 'Jogue perto de um aliado.', -12, 150, 850, 'Sem troca']]
    _grava(p, d)
    return p
