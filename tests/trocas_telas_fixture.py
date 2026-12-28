"""Perfil SINTÉTICO da etapa 5 da P2 (nenhum dado pessoal): uma partida, 18 rounds, um cenário de troca por round,
com as tabelas do Debrief GRAVADAS como o motor antigo gravava (regras próprias de troca), para conferir que as telas
passam a ler o fato canônico.

Rounds (Você, Aliado 2 e Aliado 3 no meu time; Rival 1 e Rival 2 no adversário; o lado troca no R8):
- R1–R7: os 7 casos de Replay da P1 — Rival 1 elimina Aliado 2 aos 20,0 s e Você troca em dt (0,5; 2,3; 1,4; 1,1;
  1,5; 0,2; 2,0 s): colega vivo, troca oficial sua.
- R8: auto-vingança póstuma (como 8:11:1→8:11:2): Rival 1 elimina Você aos 30,0 s; Você elimina Rival 1 aos 31,0 s
  (molotov, já morto).
- R9: auto-vingança póstuma de colega (como 10:3:1→10:3:3): Rival 2 elimina Aliado 3 aos 30,0 s; Aliado 3 elimina
  Rival 2 aos 32,5 s.
- R10: vingada sem par: Rival 1 elimina Você (18,0) e Aliado 3 (20,0); Aliado 2 elimina Rival 1 (21,0).
- R11: não trocada: a resposta chega aos 25,5 s (fora dos 5 s).
- R12: desconhecida: morte e resposta no mesmo instante, sem tick (ordem não comprovada).
- R13: abate póstumo de colega: Aliado 2 morre (17,0), Você morre (20,0), Aliado 2 elimina Rival 1 (21,0).
- R14: não se aplica: Aliado 2 elimina Você (team kill).
- R15: colega vivo depois da troca de lado (o motor antigo fixava o time pelo último tick e gravava "não trocado").
- R16: momento gravado com o colega errado ("Trade do Aliado 2"); a morte vingada é a do Aliado 3.
- R17: momento "Trade do Aliado 2" gravado sem troca pela regra (resposta 6,0 s depois).
- R18: dois abates seus no mesmo instante (21,0 s); o momento "Trade do Aliado 2" nomeia a vítima (Rival 1).
Momentos de erro "Sozinho" (o motor decidia "ninguém trocou" com regra própria) nos rounds 8, 10, 11 e 15.
"""
import json
import os

EU, A2, A3, R1, R2 = ('76561190000000001', '76561190000000002', '76561190000000003', '76561190000000101', '76561190000000102')
DTS_P1 = (0.5, 2.3, 1.4, 1.1, 1.5, 0.2, 2.0)
NOMES = ['Você', 'Aliado 2', 'Aliado 3', 'Rival 1', 'Rival 2']
NR = 18


def _t(cols, rows):
    return {'c': cols, 'v': [[r.get(c, '') for c in cols] for r in rows]}


def kills():
    K = []
    for i, dt in enumerate(DTS_P1, start=1):
        K += [(i, 20.0, 'Rival 1', 'Aliado 2', 'ak47'), (i, round(20.0 + dt, 2), 'Você', 'Rival 1', 'm4a1')]
    K += [(8, 30.0, 'Rival 1', 'Você', 'ak47'), (8, 31.0, 'Você', 'Rival 1', 'molotov'),
          (9, 30.0, 'Rival 2', 'Aliado 3', 'ak47'), (9, 32.5, 'Aliado 3', 'Rival 2', 'hegrenade'),
          (10, 18.0, 'Rival 1', 'Você', 'ak47'), (10, 20.0, 'Rival 1', 'Aliado 3', 'ak47'), (10, 21.0, 'Aliado 2', 'Rival 1', 'm4a1'),
          (11, 20.0, 'Rival 1', 'Você', 'ak47'), (11, 25.5, 'Aliado 2', 'Rival 1', 'm4a1'),
          (12, 20.0, 'Rival 1', 'Você', 'ak47'), (12, 20.0, 'Aliado 2', 'Rival 1', 'm4a1'),
          (13, 17.0, 'Rival 1', 'Aliado 2', 'ak47'), (13, 20.0, 'Rival 1', 'Você', 'ak47'), (13, 21.0, 'Aliado 2', 'Rival 1', 'molotov'),
          (14, 20.0, 'Aliado 2', 'Você', 'm4a1'),
          (15, 40.0, 'Rival 2', 'Você', 'ak47'), (15, 42.0, 'Aliado 3', 'Rival 2', 'm4a1'),
          (16, 19.0, 'Rival 1', 'Aliado 3', 'ak47'), (16, 20.0, 'Rival 2', 'Aliado 2', 'ak47'), (16, 22.0, 'Você', 'Rival 1', 'm4a1'),
          (17, 20.0, 'Rival 1', 'Aliado 2', 'ak47'), (17, 26.0, 'Você', 'Rival 1', 'm4a1'),
          (18, 20.0, 'Rival 1', 'Aliado 2', 'ak47'), (18, 21.0, 'Você', 'Rival 1', 'm4a1'), (18, 21.0, 'Você', 'Rival 2', 'm4a1')]
    return K


def lado(r):
    return 'CT' if r <= 7 else 'TR'


def lances():
    """Duelos como o motor antigo gravava: t_troca = qualquer eliminação do matador em (t, t+5], de qualquer autor."""
    L = []
    for r, t, a, v, _ in kills():
        if 'Você' not in (a, v) or a == v or (a, v) == ('Aliado 2', 'Você'):
            continue
        adv = v if a == 'Você' else a
        nx = [(tt, aa) for rr, tt, aa, vv, _ in kills() if rr == r and vv == a and t < tt <= t + 5]
        L.append(dict(id=f'L1.{r}.{t:.2f}.{NOMES.index(adv)}', partida=1, r=r, tipo='duelo', t0=round(t - 1.0, 3), t_int=round(t - 0.5, 3), t_elim=t,
                      t_troca=nx[0][0] if nx else '', quem_troca=nx[0][1] if nx else '', t_fim=t, resultado='venceu' if a == 'Você' else 'morreu',
                      adv=adv, adv_p=NOMES.index(adv), eu_p=0, radar='de_mirage', lugar='Meio', lugar_adv='Meio', dist_m=10.0, colega_m=8.0,
                      colega='Aliado 2', eventos=f'{t:.3f}:kill:{a}:{v}:m4a1', outros='', antes='', depois='', prob_antes=0.5, prob_depois=0.5,
                      coach_cat='', coach_tipo='', coach_tit='', coach_tx='', adv_arma='AK-47', eu_arma='M4A1', dano_eu=0, dano_adv=100,
                      tiros_eu=1, tiros_adv=3, t_tiro1=round(t - 0.5, 3), quem_tiro1='adv', t_dano1=round(t - 0.2, 3)))
    return L


def mortes_causa():
    """Causas das suas mortes, com o `trocado` que o motor antigo gravava (time pelo último tick: errado depois da
    troca de lado; matador eliminado por qualquer um da equipe dele no último tick)."""
    grav = {8: True, 10: True, 11: False, 12: False, 13: True, 14: False, 15: False}
    M = []
    for r, t, a, v, arma in kills():
        if v == 'Você':
            M.append(dict(partida=1, mapa='Mirage', radar='de_mirage', round=r, t=t, x=400.0, y=400.0, lugar='no Meio', causa='troca_justa',
                          texto=f'Duelo disputado contra {a}.', dica='', assassino=a if a != 'Você' else '', arma=arma,
                          sozinho=r in (11, 12, 14), col_plano_m=None, col_nivel_m=None, trocado=grav[r], dist_colega=None))
    return M


def momentos():
    """Momentos do Coach gravados: "Trade do colega" do motor nos seus abates que vingam (R1–R7 e R16) e dois gravados
    errados (R16 com o colega errado; R17 sem troca)."""
    M = []
    for i, dt in enumerate(DTS_P1, start=1):
        M.append(dict(r=i, t=round(20.0 + dt, 2), tipo='ok', cat='troca', titulo='Trade do Aliado 2',
                      texto='Quando o Aliado 2 morreu, você matou Rival 1 em seguida, no Meio, com M4A1. A chance do time foi de 40% para 55%.',
                      corrigir='', delta=15, x=500.0, y=500.0, rotulo='Trade do Aliado 2'))
    M.append(dict(r=16, t=22.0, tipo='ok', cat='troca', titulo='Trade do Aliado 2', texto='Quando o Aliado 2 morreu, você matou Rival 1 em seguida, no Meio, com M4A1.',
                  corrigir='', delta=10, x=500.0, y=500.0, rotulo='Trade do Aliado 2'))
    M.append(dict(r=17, t=26.0, tipo='ok', cat='troca', titulo='Trade do Aliado 2', texto='Quando o Aliado 2 morreu, você matou Rival 1 em seguida, no Meio, com M4A1.',
                  corrigir='', delta=5, x=500.0, y=500.0, rotulo='Trade do Aliado 2'))
    M.append(dict(r=18, t=21.0, tipo='ok', cat='troca', titulo='Trade do Aliado 2', texto='Quando o Aliado 2 morreu, você matou Rival 1 em seguida, no Meio, com M4A1.',
                  corrigir='', delta=8, x=500.0, y=500.0, rotulo='Trade do Aliado 2'))
    for r, t, a in ((8, 30.0, 'Rival 1'), (10, 18.0, 'Rival 1'), (11, 20.0, 'Rival 1'), (15, 40.0, 'Rival 2')):
        M.append(dict(r=r, t=t, tipo='erro', cat='sozinho', titulo='Sozinho no Meio',
                      texto=f'Você morreu para {a} e ninguém trocou: o colega mais perto estava a 20 m. A chance do time caiu de 50% para 30%.',
                      corrigir='Jogue a até uns 10 m de um colega.', delta=-20, x=400.0, y=400.0, rotulo='Sozinho no Meio'))
    M.append(dict(r=8, t=29.0, tipo='erro', cat='pos', titulo='Posição exposta', texto='Você ficou exposto.', corrigir='Recue.', delta=-8, x=300.0, y=300.0, rotulo='Exposto'))
    return M


def deb():
    placar = [dict(partida=1, steamid=EU, nome='Você', eu=True, time='meu'), dict(partida=1, steamid=A2, nome='Aliado 2', eu=False, time='meu'),
              dict(partida=1, steamid=A3, nome='Aliado 3', eu=False, time='meu'), dict(partida=1, steamid=R1, nome='Rival 1', eu=False, time='inimigo'),
              dict(partida=1, steamid=R2, nome='Rival 2', eu=False, time='inimigo')]
    rds = [dict(partida=1, r=r, lado=lado(r), ganhou=r % 2 == 1, motivo='t_killed' if lado(r) == 'CT' else 'ct_killed', t_fim=60.0, plant='',
                trocas=sum(1 for l in lances() if l['r'] == r and l['t_troca'] != ''), f_troca=any(l['r'] == r and l['t_troca'] != '' for l in lances()),
                placar_antes='0-0', placar_depois='0-0', compra_meu='full', compra_adv='full', eq_meu=4000, eq_adv=4000, eu_k=0, eu_dano=0,
                eu_morreu=any(rr == r and v == 'Você' for rr, _, _, v, _ in kills()), clutch='', primeiro='', vant_max=0, desv_max=0, decisivo='')
           for r in range(1, NR + 1)]
    L = lances()
    dec = [dict(id='D1.10.lance', partida=1, mapa='Mirage', radar='de_mirage', sel=True, cat='abertura', r=10, tp=17.0, contato=17.5,
                lance=next(l['id'] for l in L if l['r'] == 10), adv='Rival 1', imp=5, res='morreu', troca=True, quem_troca='Aliado 2', desfecho_bom=True)]
    for q in placar:
        q['ini_cegados'] = 0   # placar completo (as notas só saem com ele)
    return {'placar': _t(['partida', 'steamid', 'nome', 'eu', 'time', 'ini_cegados'], placar),
            'rounds_deb': _t(list(rds[0]), rds),
            'kills_all': _t(['partida', 'r', 't', 'a', 'v', 'arma', 'valida'], [dict(partida=1, r=r, t=t, a=a, v=v, arma=w, valida=True) for r, t, a, v, w in kills()]),
            'lances': _t(list(L[0]), L), 'mortes_causa': _t(list(mortes_causa()[0]), mortes_causa()),
            'decisoes': _t(list(dec[0]), dec)}


VAZIAS = {'replay_tiros': ['r', 't', 'p', 'x', 'y', 'yaw', 'tipo', 'v', 'hx', 'hy', 'dano'], 'replay_util': ['r', 't', 'tipo', 'x', 'y', 'dur', 'p', 'tl', 'lx', 'ly', 'gid'],
          'replay_cegueira': ['r', 't', 'p', 'dur', 'a', 'gid'], 'replay_traj': ['r', 'g', 'tipo', 'p', 't', 'x', 'y'],
          'replay_estado': ['r', 't', 'p', 'ar', 'hl', 'din', 'k', 'a', 'd', 'inv', 'c4', 'kit', 'arma'], 'replay_prob': ['r', 't', 'p']}


def rp():
    """Replay reproduzível: 5 jogadores, quadros a cada 0,25 s; a vida cai a 0 na morte de cada um (o painel do lance
    usa a vida para listar colegas vivos)."""
    quadros = []
    K = kills()
    for r in range(1, NR + 1):
        n = int(60.0 / 0.25) + 2
        for p, nome in enumerate(NOMES):
            tm = 3 if (p < 3) == (lado(r) == 'CT') else 2
            morte = min([t for rr, t, a, v, _ in K if rr == r and v == nome] or [999])
            hp = [0 if i * 0.25 >= morte else 100 for i in range(n)]
            quadros.append([r, p, tm, 0.0, 0.25, [300.0 + 25 * p] * n, [500.0] * n, [0] * n, hp])
    jog = [[i, n, 'True' if i == 0 else 'False'] for i, n in enumerate(NOMES)]
    ev = [dict(r=r, t=t, tipo='kill', x=500 + i, y=400, ox=480 + i, oy=410, a=a, v=v, arma=w, hs='False', dur=0, eu='True' if a == 'Você' else 'False')
          for i, (r, t, a, v, w) in enumerate(K)]
    mom = momentos()
    res = [dict(r=r, ganhou=str(r % 2 == 1), meu=0, adv=0, motivo='t_killed', t_fim=60.0, resumo=f'Round {r} sintético') for r in range(1, NR + 1)]
    return {'partida': 1, 'mapa': 'de_mirage', 'radar': 'de_mirage', 'escala': 5.0, 'quadros': quadros,
            'tabelas': {'replay_eventos': _t(['r', 't', 'tipo', 'x', 'y', 'ox', 'oy', 'a', 'v', 'arma', 'hs', 'dur', 'eu'], ev),
                        'replay_jogadores': {'c': ['p', 'nome', 'eu'], 'v': jog},
                        'replay_rounds': _t(['r', 'side', 'won'], [dict(r=r, side='T' if lado(r) == 'TR' else 'CT', won=str(r % 2 == 1)) for r in range(1, NR + 1)]),
                        'replay_momentos': _t(['r', 't', 'tipo', 'cat', 'titulo', 'texto', 'corrigir', 'delta', 'x', 'y', 'rotulo'], mom),
                        'replay_resumo': _t(['r', 'ganhou', 'meu', 'adv', 'motivo', 't_fim', 'resumo'], res),
                        **{n: {'c': c, 'v': []} for n, c in VAZIAS.items()}}}


def monta(base):
    from app.versao import DEB
    pasta = os.path.join(base, 'AnalisadorCS2')
    os.makedirs(os.path.join(pasta, 'rp'), exist_ok=True)
    json.dump(deb(), open(os.path.join(pasta, 'rp', 'deb_1.json'), 'w', encoding='utf8'))
    json.dump(rp(), open(os.path.join(pasta, 'rp', 'rp_1.json'), 'w', encoding='utf8'))
    linha = dict(partida=1, mapa='Mirage', radar='de_mirage', placar='9-9', rounds=18, resultado='Vitória', data='01/12', ano=2026, ts=1767225601,
                 foco='Time A', adv='Time B', titulo='Time A x Time B', arquivo='sint1.dem')
    json.dump({'demos': {'sintetica-1': dict(k=1, pro=False, motor=1, estado='ok', deb=DEB, linha=linha)}}, open(os.path.join(pasta, 'indice.json'), 'w', encoding='utf8'))
    os.makedirs(os.path.join(base, 'demos'), exist_ok=True)
    json.dump({'steam_id': EU, 'pasta_demos': os.path.join(base, 'demos')}, open(os.path.join(pasta, 'config.json'), 'w', encoding='utf8'))
    return pasta


# esperado por round: (vítima da morte em foco, estado, autoria, quem troca)
ESPERADO = {**{i: ('Aliado 2', 'houve', 'colega_vivo', 'Você') for i in range(1, 8)},
            8: ('Você', 'houve', 'auto_vinganca_postuma', 'Você'), 9: ('Aliado 3', 'houve', 'auto_vinganca_postuma', 'Aliado 3'),
            10: ('Você', 'vingada_sem_par', None, None), 11: ('Você', 'nao_houve', None, None), 12: ('Você', 'incerto', None, None),
            13: ('Você', 'houve', 'colega_ja_morto', 'Aliado 2'), 14: ('Você', 'nao_aplicavel', None, None),
            15: ('Você', 'houve', 'colega_vivo', 'Aliado 3'), 16: ('Aliado 3', 'houve', 'colega_vivo', 'Você'), 17: ('Aliado 2', 'nao_houve', None, None),
            18: ('Aliado 2', 'houve', 'colega_vivo', 'Você')}
