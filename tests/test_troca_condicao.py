"""Motor de condição de troca (app/motor/troca.py) com parser falso: marcação, incerteza, fim do round, pareamento
oficial e textos. Sem demos nem dados pessoais.

    python tests/test_troca_condicao.py
"""
import os
import sys
from types import SimpleNamespace

import pandas as pd

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)
from app.motor import troca as TC  # noqa: E402

FALHAS = []
TR = 64
U = 39.37


class Linha(dict):
    def __missing__(self, k):   # campo ausente (versão antiga do motor) vale None: a verificação falha sem interromper
        return None


def tenta(f):
    try:
        return f()
    except Exception as e:  # noqa: BLE001
        return f'{type(e).__name__}: {e}'


def ok(cond, nome, extra=''):
    print(('OK   ' if cond else 'FALHA') + ' ' + nome + (f'  [{extra}]' if extra and not cond else ''))
    if not cond:
        FALHAS.append(nome)


class Demo:
    """jog: sid -> (x_m, y_m, z_m, time). mortes: [(tick, matador, vítima)]. marca(tick, sid_visto) -> lista | None.
    sem_linha(tick, sid) -> True para omitir a linha do jogador nesse tick (lacuna de leitura)."""

    def __init__(s, jog, mortes, marca, sem_linha=None, vivo_nulo=None):
        s.jog, s.mortes, s.marca = jog, mortes, marca
        s.sem_linha = sem_linha or (lambda tk, sid: False)
        s.vivo_nulo = vivo_nulo or (lambda tk, sid: False)

    def morto_em(s, sid):
        return min((m[0] for m in s.mortes if m[2] == sid), default=None)

    def parse_event(s, ev):
        # morte = (tick, matador, vítima[, arma]); arma 'world'/'planted_c4' = evidência de morte pelo mundo
        return pd.DataFrame([dict(tick=m[0], attacker_steamid=m[1], user_steamid=m[2], user_name='n' + m[2], attacker_name='n' + str(m[1]),
                                  weapon=m[3] if len(m) > 3 else 'ak47') for m in s.mortes])

    def parse_ticks(s, cols, ticks):
        rows = []
        for tk in ticks:
            for sid, (x, y, z, tm) in s.jog.items():
                if s.sem_linha(tk, sid):
                    continue
                m = s.morto_em(sid)
                vivo = None if s.vivo_nulo(tk, sid) else not (m is not None and tk >= m)
                r = dict(tick=tk, steamid=sid, is_alive=vivo)
                if 'X' in cols:
                    r.update(X=x * U, Y=y * U, Z=z * U, team_num=tm, name='n' + sid)
                else:
                    r['CCSPlayerPawn.m_bSpottedByMask'] = s.marca(tk, sid)
                rows.append(r)
        return pd.DataFrame(rows)


# você = '1' (time 2), colegas '2' e '4' (time 2), adversários '3' e '5' (time 3)
JOG = {'1': (0, 0, 0, 2), '2': (1, 0, 0, 2), '4': (2, 0, 0, 2), '3': (3, 0, 0, 3), '5': (4, 0, 0, 3)}
T0 = 640   # morte do colega: 10 s depois do início do round


def roda(mortes, marca, jog=JOG, rounds=None, **kw):
    rounds = rounds or [dict(r=1, t0=0, t1=64 * 120)]
    rnd = lambda t, antes=15: next((x for x in rounds if x['t0'] - antes * TR <= t <= x['t1']), None)  # noqa: E731
    c = SimpleNamespace(p=Demo(jog, mortes, marca, **kw), ME='1', k=7, rnd=rnd, R=rounds)
    return [Linha(x) for x in TC.contexto(c)['trocas_ctx']]


def marca_a_partir(seg, visto='3'):
    return lambda tk, sid: (['1'] if tk >= T0 + round(seg * TR) else []) if sid == visto else []


def um(xs, colega='n2'):
    xs = [x for x in xs if x['colega'] == colega]
    return xs[0] if len(xs) == 1 else None


# ---------------------------------------------------------------- limite experimental de 2 s
ok(getattr(TC, 'LIMITE_MARCA_S', None) == 2.0, 'limite experimental da primeira marca = 2,000 s')
for seg, esperado in ((0.0, 'condicao'), (1.875, 'condicao'), (2.0, 'condicao'), (2.125, 'tardia'), (4.875, 'tardia')):
    x = um(roda([(T0, '3', '2')], marca_a_partir(seg)))
    ok(x and x['estado'] == esperado and x['t_viu'] == seg, f'primeira marca a +{seg:.3f} s → {esperado}', x and (x['estado'], x['t_viu']))
x = um(roda([(T0, '3', '2')], marca_a_partir(4.875)))
ok(x and x['t_restante'] == 0.125, 'tempo restante após marca a 4,875 s = 0,125 s', x and x['t_restante'])
x = um(roda([(T0, '3', '2')], marca_a_partir(1.0)))
ok(x and x['t_restante'] == 4.0, 'tempo restante após marca a 1 s = 4 s', x and x['t_restante'])

# ---------------------------------------------------------------- os quatro casos da 02B
# tardia: marca só a +2 s (tick 768) — antes virava "condição" e "você viu o assassino"
x = um(roda([(T0, '3', '2')], lambda tk, sid: ['1'] if sid == '3' and tk == T0 + 128 else []))
ok(x and x['estado'] == 'condicao' and x['t_viu'] == 2.0, 'marca exatamente a +2,000 s continua condição (limite inclusivo)')
x = um(roda([(T0, '3', '2')], lambda tk, sid: ['1'] if sid == '3' and tk == T0 + 136 else []))
ok(x and x['estado'] == 'tardia', 'marca só a +2,125 s é tardia (revisão, fora da meta)', x and x['estado'])
# máscara nula: valor desconhecido, não "não viu"
x = um(roda([(T0, '3', '2')], lambda tk, sid: None if sid == '3' else []))
ok(x and x['estado'] == 'indeterminado' and x['viu'] is None, 'máscara nula → indeterminado (não "sem visão")', x and (x['estado'], x['viu']))
x = um(roda([(T0, '3', '2')], lambda tk, sid: 'texto' if sid == '3' else []))
ok(x and x['estado'] == 'indeterminado', 'máscara em formato inesperado → indeterminado', x and x['estado'])
import numpy as _np  # noqa: E402
x = um(roda([(T0, '3', '2')], lambda tk, sid: {'1': False} if sid == '3' else []))
ok(x and x['estado'] == 'indeterminado' and x['t_viu'] is None, 'máscara em dicionário {jogador: falso} → indeterminado (não vira marca)', x and (x['estado'], x['t_viu']))
x = um(roda([(T0, '3', '2')], lambda tk, sid: ('1',) if sid == '3' else []))
ok(x and x['estado'] == 'condicao' and x['t_viu'] == 0.0, 'máscara em tupla é aceita', x and x['estado'])
x = um(roda([(T0, '3', '2')], lambda tk, sid: _np.array(['1']) if sid == '3' else []))
ok(x and x['estado'] == 'condicao', 'máscara em array numpy é aceita', x and x['estado'])
x = um(roda([(T0, '3', '2')], lambda tk, sid: _np.array([]) if sid == '3' else []))
ok(x and x['estado'] == 'sem_visao', 'array vazio = sem marca', x and x['estado'])
x = um(roda([(T0, '3', '2')], lambda tk, sid: []))
ok(x and x['estado'] == 'sem_visao' and x['viu'] is False, 'lista vazia em todas as amostras → sem marca (cobertura completa)', x and x['estado'])
# vida ausente: linha do dono ausente no tick da marca → desconhecido
x = um(roda([(T0, '3', '2')], lambda tk, sid: ['1'] if sid == '3' and tk == T0 + 128 else [], sem_linha=lambda tk, sid: sid == '1' and tk == T0 + 128))
ok(x and x['estado'] == 'indeterminado' and x['t_viu'] is None, 'sem a linha de vida do dono na única marca → indeterminado', x and (x['estado'], x['t_viu']))
x = um(roda([(T0, '3', '2')], marca_a_partir(1.0), vivo_nulo=lambda tk, sid: sid == '3' and tk < T0 + 64))
ok(x and x['estado'] == 'condicao' and x['t_lacuna'] == 0.0 and x['n_desconhecidas'] == 8, 'vida do agressor desconhecida antes da marca a 1 s: lacuna registrada; a primeira marca real é ≤ 1 s → condição', x and (x['estado'], x['t_lacuna'], x['n_desconhecidas']))
x = um(roda([(T0, '3', '2')], marca_a_partir(3.0), vivo_nulo=lambda tk, sid: sid == '3' and tk < T0 + 64))
ok(x and x['estado'] == 'indeterminado', 'vida do agressor desconhecida antes do limite e marca a 3 s → indeterminado', x and x['estado'])
# novo round: o round 1 termina a +1 s; marca e troca no round seguinte não contam
R2 = [dict(r=1, t0=0, t1=T0 + 64), dict(r=2, t0=T0 + 64 + 1, t1=64 * 200)]
x = um(roda([(T0, '3', '2'), (T0 + 128, '1', '3')], lambda tk, sid: ['1'] if sid == '3' and tk >= T0 + 128 else [], rounds=R2))
ok(x and not x['trocou'] and not x['trocada'], 'novo round: troca depois do fim do round não conta', x and (x['trocou'], x['trocada']))
ok(x and x['estado'] == 'sem_visao' and x['t_leitura'] == 1.0 and x['parada'] == 'fim_round', 'novo round: leitura para no fim do round (1 s), sem marca', x and (x['estado'], x['t_leitura'], x['parada']))
x = um(roda([(T0, '3', '2')], marca_a_partir(0.5), rounds=[dict(r=1, t0=0, t1=T0 + 96)]))
ok(x and x['estado'] == 'condicao' and x['t_restante'] == 1.0, 'fim do round a +1,5 s: tempo restante limitado ao fim (1,0 s)', x and x['t_restante'])
# pós-round e fim desconhecido: morte fora de qualquer round conhecido não gera linha (não penaliza)
xs = roda([(T0, '3', '2')], marca_a_partir(0.0), rounds=[dict(r=1, t0=0, t1=T0 - 64)])
ok(xs == [], 'morte do colega no pós-round: sem linha (fora da meta)')
# pós-round do round 1 caindo nos 15 s antes do fim do freeze do round 2 (freeze curto): sem linha
R3 = [dict(r=1, t0=0, t1=T0 - 64), dict(r=2, t0=T0 + 576, t1=64 * 200)]
xs = roda([(T0, '3', '2'), (T0 + 64, '1', '3')], marca_a_partir(0.0), rounds=R3)
ok(xs == [], 'morte antes do fim do freeze do round seguinte: sem linha (não vira "sem troca")', xs and [(x['r'], x['t'], x['estado']) for x in xs])

# ---------------------------------------------------------------- pareamento oficial (app/estat/trocas.py)
# o mesmo agressor elimina dois aliados e é eliminado uma vez por você → só a mais recente
xs = roda([(T0, '3', '2'), (T0 + 32, '3', '4'), (T0 + 96, '1', '3')], marca_a_partir(0.0))
a, b = um(xs, 'n2'), um(xs, 'n4')
ok(b and b['trocou'] and b['trocada_por'] == 'voce' and b['t_troca'] == 1.0, 'mesmo agressor: a morte mais recente é a trocada por você', b and (b['trocou'], b['t_troca']))
ok(a and not a['trocou'] and a['vingada_sem_par'] and not a['trocada'], 'mesmo agressor: a anterior fica vingada sem par (fora da penalização)', a and (a['trocou'], a['vingada_sem_par']))
# troca feita por outro aliado: separada da sua
x = um(roda([(T0, '3', '2'), (T0 + 64, '4', '3')], marca_a_partir(0.0)))
ok(x and x['trocada'] and x['trocada_por'] == 'aliado' and not x['trocou'] and x['dt_troca'] == 1.0, 'troca por outro aliado: trocada, mas não por você', x and (x['trocada'], x['trocada_por'], x['trocou']))
# cadeia: o aliado 4 troca o 2 e morre para o 5; você troca o 4
xs = roda([(T0, '3', '2'), (T0 + 64, '4', '3'), (T0 + 128, '5', '4'), (T0 + 192, '1', '5')], lambda tk, sid: ['1'])
a, b = um(xs, 'n2'), um(xs, 'n4')
ok(a and a['trocada_por'] == 'aliado' and b and b['trocada_por'] == 'voce' and b['t_troca'] == 1.0, 'cadeia: a eliminação do 3 é troca do 2; você troca o 4', (a and a['trocada_por'], b and b['trocada_por']))
# troca no limite de 5 s (320 ticks) vale; 321 não
x = um(roda([(T0, '3', '2'), (T0 + 320, '1', '3')], marca_a_partir(0.0)))
ok(x and x['trocou'] and x['t_troca'] == 5.0, 'troca a 320 ticks (5,000 s) vale')
x = um(roda([(T0, '3', '2'), (T0 + 321, '1', '3')], marca_a_partir(0.0)))
ok(x and not x['trocou'], 'troca a 321 ticks não vale')

# ---------------------------------------------------------------- lacunas e ordem
lac = lambda ini, fim: (lambda tk, sid: sid == '3' and T0 + ini * TR <= tk <= T0 + fim * TR)  # noqa: E731
x = um(roda([(T0, '3', '2')], marca_a_partir(3.0), sem_linha=lac(1.0, 1.5)))
ok(x and x['estado'] == 'indeterminado' and x['t_lacuna'] == 1.0, 'lacuna antes do limite e marca a 3 s → indeterminado (podia haver marca antes)', x and (x['estado'], x['t_lacuna']))
x = um(roda([(T0, '3', '2')], marca_a_partir(3.0), sem_linha=lac(2.5, 2.75)))
ok(x and x['estado'] == 'tardia', 'lacuna só depois do limite e marca a 3 s → tardia', x and x['estado'])
x = um(roda([(T0, '3', '2')], marca_a_partir(1.5), sem_linha=lac(0.5, 1.0)))
ok(x and x['estado'] == 'condicao' and x['t_viu'] == 1.5, 'lacuna e marca a 1,5 s → condição (a primeira real é ainda mais cedo)', x and x['estado'])
x = um(roda([(T0, '3', '2')], lambda tk, sid: [], sem_linha=lac(4.0, 4.0)))
ok(x and x['estado'] == 'indeterminado', 'sem marca com uma lacuna → indeterminado (não "sem visão")', x and x['estado'])
# marcação no mesmo tick da sua morte: ordem não comprovada
x = um(roda([(T0, '3', '2'), (T0 + 64, '5', '1')], lambda tk, sid: ['1'] if sid == '3' and tk == T0 + 64 else []))
ok(x and x['estado'] == 'indeterminado' and x['parada'] == 'ordem_incerta', 'marca no mesmo tick da sua morte → indeterminado', x and (x['estado'], x['parada']))
# marcação só no tick do seu abate do agressor (decisão de produto da revisão P1, substitui a exceção de d715107):
# a eliminação não ordena a percepção anterior e pode vir de utilitário lançado antes → ordem incerta, fora dos dois
# lados da meta; o abate continua no placar e a autoria fica registrada
x = um(roda([(T0, '3', '2'), (T0 + 32, '1', '3')], lambda tk, sid: ['1'] if sid == '3' and tk == T0 + 32 else []))
ok(x and x['estado'] == 'indeterminado' and x['parada'] == 'ordem_incerta' and x['t_viu'] is None and x['trocou'] and x['trocada_por'] == 'voce'
   and x['resposta_sua'] and x['t_resposta_sua'] == 0.5 and x['tick'] == T0,
   'marca só no tick do seu abate → ordem incerta; troca e autoria preservadas', x and (x['estado'], x['parada'], x['trocou'], x['t_resposta_sua']))
x = um(roda([(T0, '3', '2'), (T0 + 32, '1', '3')], marca_a_partir(0.125)))
ok(x and x['estado'] == 'condicao' and x['t_viu'] == 0.125 and x['trocou'], 'marca válida anterior ao abate continua utilizável', x and (x['estado'], x['t_viu']))
x = um(roda([(T0, '3', '2'), (T0 + 32, '1', '3')], marca_a_partir(0.5), sem_linha=lambda tk, sid: tk == T0 + 32 and sid == '1'))
ok(x and x['estado'] == 'indeterminado' and x['trocou'], 'marca no tick da troca sem a sua linha de vida → ordem incerta', x and (x['estado'], x['trocou']))
x = um(roda([(T0, '3', '2'), (T0 + 32, '1', '3'), (T0 + 32, '5', '1')], marca_a_partir(0.5)))
ok(x and x['estado'] == 'indeterminado' and x['trocou'], 'você e o agressor morrem no mesmo tick da marca → ordem incerta, troca preservada', x and (x['estado'], x['trocou']))
# marcação no tick em que OUTRO aliado elimina o agressor: ordem não comprovada
x = um(roda([(T0, '3', '2'), (T0 + 32, '4', '3')], lambda tk, sid: ['1'] if sid == '3' and tk == T0 + 32 else []))
ok(x and x['estado'] == 'indeterminado' and x['parada'] == 'ordem_incerta', 'marca no tick em que outro aliado elimina o agressor → indeterminado', x and (x['estado'], x['parada']))
# você morre a +1 s sem marca: leitura completa até a morte → sem marca
x = um(roda([(T0, '3', '2'), (T0 + 64, '5', '1')], lambda tk, sid: []))
ok(x and x['estado'] == 'sem_visao' and x['parada'] == 'sua_morte' and x['t_leitura'] == 1.0, 'você morre a +1 s sem marca → sem visão, leitura até a morte', x and (x['estado'], x['parada'], x['t_leitura']))
# agressor eliminado por outro aliado a +1 s: leitura para; marca depois disso não conta
x = um(roda([(T0, '3', '2'), (T0 + 64, '4', '3')], lambda tk, sid: ['1'] if sid == '3' and tk >= T0 + 96 else []))
ok(x and x['estado'] == 'sem_visao' and x['parada'] == 'morte_assassino', 'agressor morto a +1 s: marca posterior não é lida', x and (x['estado'], x['parada']))

# ---------------------------------------------------------------- fatos, altura do agressor, vínculo, textos
J6 = dict(JOG, **{'3': (3, 0, 6, 3)})
x = um(roda([(T0, '3', '2')], marca_a_partir(0.5), jog=J6))
ok(x and x['estado'] == 'condicao' and x['dz_ass'] == -6.0, 'agressor 6 m acima: registrado como fato, sem filtro automático', x and (x['estado'], x['dz_ass']))
x = um(roda([(T0, '3', '2')], lambda tk, sid: []))
ok(x and x['regra'] == 2 and x['tick'] == T0 and x['colega_id'] == '2' and x['assassino_id'] == '3' and x['observador'] == 'voce',
   'linha vinculada à partida, round, morte (tick), observador e agressor', x and {k: x.get(k) for k in ('regra', 'tick', 'colega_id', 'assassino_id', 'observador')})
ok(x and x['n_amostras'] == 41 and x['n_desconhecidas'] == 0 and x['janela_s'] == 5.0 and x['limite_marca_s'] == 2.0, 'cobertura registrada (41 amostras de 0,125 s, de 0 a 5 s)', x and (x['n_amostras'], x['n_desconhecidas']))
ok(x and x['parada'] == 'janela' and x['t_leitura'] == 5.0, 'sem marca: leitura até o fim da janela (5 s)', x and (x['parada'], x['t_leitura']))
todos = roda([(T0, '3', '2')], marca_a_partir(0.5)) + roda([(T0, '3', '2')], marca_a_partir(3.0)) + roda([(T0, '3', '2')], lambda tk, sid: None)
ok(bool(todos) and all('você viu' not in x['motivo'] and 'erro' not in x['motivo'] for x in todos), 'textos sem "você viu" nem "erro"', [x['motivo'] for x in todos])
ok(bool(todos) and all('marca' in x['motivo'] for x in todos), 'textos falam de marca do jogo', [x['motivo'] for x in todos])
# identificador 0 (bot) como agressor
JB = {'1': (0, 0, 0, 2), '2': (1, 0, 0, 2), '0': (3, 0, 0, 3), '9': (4, 0, 0, 3)}
xs = roda([(T0, '0', '2')], lambda tk, sid: ['1'], jog=JB)
ok(all(x['estado'] in ('condicao', 'indeterminado') for x in xs), 'agressor com id 0 (bot único) é lido normalmente', [x['estado'] for x in xs])

# ---------------------------------------------------------------- fonte de eventos canônica (revisão P1)
# a mesma morte registrada duas vezes (mesmo tick, matador e vítima) vale uma vez, como na regra oficial
xs = roda([(T0, '3', '2'), (T0, '3', '2'), (T0 + 32, '1', '3')], marca_a_partir(0.125))
ok(len(xs) == 1 and xs[0]['trocou'] and xs[0]['trocada_por'] == 'voce' and xs[0]['tick'] == T0 and xs[0]['estado'] == 'condicao',
   'morte duplicada com troca: uma linha, trocada por você', [(x['tick'], x['estado'], x['trocada_por']) for x in xs])
xs = roda([(T0, '3', '2'), (T0, '3', '2')], marca_a_partir(0.125))
ok(len(xs) == 1 and not xs[0]['trocada'] and xs[0]['estado'] == 'condicao', 'morte duplicada sem troca: uma linha', [(x['tick'], x['estado']) for x in xs])
xs = roda([(T0, '3', '2'), (T0, '5', '4')], marca_a_partir(0.0))
ok(sorted(x['colega'] for x in xs) == ['n2', 'n4'], 'duas vítimas distintas no mesmo tick continuam duas linhas', [x['colega'] for x in xs])

# ---------------------------------------------------------------- entradas ausentes ou NaN (revisão P1)
import json as _json  # noqa: E402
NAN = float('nan')
def sem_nan(xs):
    try:
        _json.dumps(xs, allow_nan=False)
        return True
    except ValueError:
        return False
xs = tenta(lambda: roda([(T0, '3', '2')], marca_a_partir(0.125), jog=dict(JOG, **{'2': (NAN, 0, 0, 2)})))
x = um(xs) if isinstance(xs, list) else None
ok(x and x['estado'] == 'sem_posicao' and x['d_plano'] is None and sem_nan(xs), 'X da vítima NaN → posição desconhecida (sem NaN no JSON)', xs if not x else (x['estado'], x['d_plano']))
xs = tenta(lambda: roda([(T0, '3', '2')], marca_a_partir(0.125), jog=dict(JOG, **{'2': (1, 0, NAN, 2)})))
x = um(xs) if isinstance(xs, list) else None
ok(x and x['estado'] == 'so_plano' and x['dz'] is None and x['d_plano'] == 1.0 and sem_nan(xs), 'Z da vítima NaN → altura desconhecida, plano preservado', xs if not x else (x['estado'], x['dz']))
xs = tenta(lambda: roda([(T0, '3', '2')], marca_a_partir(0.125), jog=dict(JOG, **{'3': (3, NAN, 0, 3)})))
x = um(xs) if isinstance(xs, list) else None
ok(x and x['d_ass'] is None and x['estado'] == 'condicao' and sem_nan(xs), 'Y do agressor NaN → distância até o agressor desconhecida', xs if not x else (x['d_ass'], x['estado']))
xs = tenta(lambda: roda([(T0, '3', '2'), (T0 + 640, '5', '4')], marca_a_partir(0.0), jog=dict(JOG, **{'3': (3, 0, 0, NAN)})))
ok(isinstance(xs, list) and um(xs, 'n4') is not None, 'time do agressor NaN: sem exceção, as outras mortes seguem', xs)
xs = tenta(lambda: roda([(T0, '3', '2'), (T0 + 640, '5', '4')], marca_a_partir(0.0), jog=dict(JOG, **{'2': (1, 0, 0, NAN)})))
ok(isinstance(xs, list) and um(xs, 'n2') is None and um(xs, 'n4') is not None, 'time da vítima NaN: colega não confirmado, sem linha; as outras seguem', xs)
xs = tenta(lambda: roda([(T0, '3', '2')], marca_a_partir(0.0), jog=dict(JOG, **{'1': (0, 0, 0, NAN)})))
ok(xs == [], 'seu time NaN: sem linha e sem exceção', xs)
class VidaNula(Demo):
    def parse_ticks(s, cols, ticks):
        df = Demo.parse_ticks(s, cols, ticks)
        if 'X' in cols:
            df['is_alive'] = df['is_alive'].astype(object)
            df.loc[df.steamid == '1', 'is_alive'] = None
        return df
c_ = SimpleNamespace(p=VidaNula(JOG, [(T0, '3', '2')], marca_a_partir(0.0)), ME='1', k=7, rnd=lambda t, antes=15: dict(r=1, t0=0, t1=64 * 120), R=[])
xs = tenta(lambda: [Linha(x) for x in TC.contexto(c_)['trocas_ctx']])
x = um(xs) if isinstance(xs, list) else None
ok(x and x['estado'] == 'indeterminado' and 'sua vida' in x['motivo'], 'sua vida desconhecida no instante da morte → indeterminado', xs if not x else (x['estado'], x['motivo']))

# ---------------------------------------------------------------- pareamento incerto (revisão P1)
TRADE = [(T0, '3', '2'), (T0 + 32, '1', '3')]
x = um(roda(TRADE, marca_a_partir(0.125)))
ok(x and x['pareamento'] == 'confiavel' and x['trocou'] and x['resposta_sua'] and x['t_resposta_sua'] == 0.5, 'controle: pareamento confiável, trocada por você')
x = um(roda(TRADE, marca_a_partir(0.125), sem_linha=lambda tk, sid: tk == T0 - 1 and sid == '3'))
ok(x and x['pareamento'] == 'incerto' and x['trocada'] is None and not x['trocou'] and x['resposta_sua'] and x['t_resposta_sua'] == 0.5
   and x['estado'] == 'condicao' and x['tick'] == T0 and 'time' in x['motivo_pareamento'],
   'agressor sem linha antes da morte: troca não verificável, sua resposta preservada como fato', x and {k: x[k] for k in ('pareamento', 'trocada', 'resposta_sua', 'motivo_pareamento')})
x = um(roda(TRADE, marca_a_partir(0.125), sem_linha=lambda tk, sid: tk == T0 + 31 and sid == '3'))
ok(x and x['pareamento'] == 'incerto' and x['resposta_sua'] and x['trocada'] is None, 'time ausente no tick da resposta: troca não verificável', x and (x['pareamento'], x['trocada']))
x = um(roda([(T0, '3', '2')], marca_a_partir(0.125), jog=dict(JOG, **{'3': (3, 0, 0, NAN)})))
ok(x and x['pareamento'] == 'incerto' and not x['resposta_sua'], 'time do agressor NaN: não verificável, sem resposta sua', x and (x['pareamento'], x['resposta_sua']))
x = um(roda([(T0, '3', '2'), (T0 + 64, '4', '3')], marca_a_partir(0.0), sem_linha=lambda tk, sid: tk == T0 + 63 and sid == '4'))
ok(x and x['pareamento'] == 'incerto', 'time ausente do aliado que eliminou o agressor: não verificável', x and x['pareamento'])
x = um(roda([(T0, '3', '2'), (T0 + 960, '1', '3')], marca_a_partir(0.0), sem_linha=lambda tk, sid: tk == T0 + 959 and sid == '3'))
ok(x and x['pareamento'] == 'confiavel' and not x['trocada'], 'lacuna fora da janela de 5 s não torna o pareamento incerto', x and (x['pareamento'], x['trocada']))

# ---------------------------------------------------------------- cobertura parcial × completa (revisão P1, decisão 3)
x = um(roda([(T0, '3', '2')], marca_a_partir(1.0)))
ok(x and x['cobertura'] == 'completa' and 'primeira marca a +1 s' in x['motivo'], 'sem lacuna: cobertura completa, "primeira marca"', x and (x['cobertura'], x['motivo']))
x = um(roda([(T0, '3', '2')], lambda tk, sid: None if tk == T0 else marca_a_partir(1.0)(tk, sid)))
ok(x and x['estado'] == 'condicao' and x['cobertura'] == 'parcial' and x['t_lacuna'] == 0.0 and x['n_desconhecidas'] == 1
   and 'cobertura parcial' in x['motivo'] and 'observada' in x['motivo'] and 'primeira' not in x['motivo'],
   'lacuna e marca válida a 1 s: condição com cobertura parcial, sem chamar de primeira marca', x and (x['cobertura'], x['motivo']))
x = um(roda([(T0, '3', '2')], marca_a_partir(3.0), sem_linha=lac(2.5, 2.75)))
ok(x and x['estado'] == 'tardia' and x['cobertura'] == 'parcial' and 'primeira' not in x['motivo'], 'tardia com lacuna depois do limite: cobertura parcial, sem "primeira"', x and (x['cobertura'], x['motivo']))
x = um(roda([(T0, '3', '2')], marca_a_partir(3.0), sem_linha=lac(1.0, 1.5)))
ok(x and x['estado'] == 'indeterminado' and x['cobertura'] == 'insuficiente', 'marca só tardia após lacuna precoce: indeterminado, cobertura insuficiente', x and (x['estado'], x['cobertura']))
x = um(roda([(T0, '3', '2')], lambda tk, sid: []))
ok(x and x['estado'] == 'sem_visao' and x['cobertura'] == 'completa', 'sem marca com leitura completa: cobertura completa', x and x['cobertura'])

# ---------------------------------------------------------------- R2-D: causa estruturada de cada linha
casos_causa = [
    ('posicao_ausente', lambda: roda([(T0, '3', '2')], marca_a_partir(0.125), jog=dict(JOG, **{'2': (NAN, 0, 0, 2)}))),
    ('altura_ausente', lambda: roda([(T0, '3', '2')], marca_a_partir(0.125), jog=dict(JOG, **{'2': (1, 0, NAN, 2)}))),
    ('leitura_marca_incompleta', lambda: roda([(T0, '3', '2')], lambda tk, sid: None if sid == '3' else [])),
    ('ordem_incerta', lambda: roda([(T0, '3', '2'), (T0 + 32, '1', '3')], lambda tk, sid: ['1'] if sid == '3' and tk == T0 + 32 else [])),
    ('tardia', lambda: roda([(T0, '3', '2')], marca_a_partir(3.0))),
    ('sem_marca', lambda: roda([(T0, '3', '2')], lambda tk, sid: [])),
    ('condicao', lambda: roda([(T0, '3', '2')], marca_a_partir(0.5))),
    ('longe', lambda: roda([(T0, '3', '2')], marca_a_partir(0.0), jog=dict(JOG, **{'2': (30, 0, 0, 2)}))),
    ('outro_nivel', lambda: roda([(T0, '3', '2')], marca_a_partir(0.0), jog=dict(JOG, **{'2': (1, 0, 5, 2)}))),
]
for causa, f in casos_causa:
    x = um(f())
    ok(x and x.get('causa') == causa, f'causa estruturada: {causa}', x and (x.get('estado'), x.get('causa')))
x = um(tenta(lambda: [Linha(y) for y in TC.contexto(SimpleNamespace(p=VidaNula(JOG, [(T0, '3', '2')], marca_a_partir(0.0)), ME='1', k=7, rnd=lambda t, antes=15: dict(r=1, t0=0, t1=64 * 120), R=[]))['trocas_ctx']]))
ok(x and x.get('causa') == 'vida_desconhecida' and x['estado'] == 'indeterminado', 'causa estruturada: vida desconhecida (não leitura da marca)', x and (x.get('estado'), x.get('causa')))

# ---------------------------------------------------------------- ponto 5: recorte da resposta, mundo explícito, diagnóstico
def ctx_completo(mortes, marca, jog=JOG, rounds=None, **kw):
    rounds = rounds or [dict(r=1, t0=0, t1=64 * 120)]
    rnd = lambda t, antes=15: next((x for x in rounds if x['t0'] - antes * TR <= t <= x['t1']), None)  # noqa: E731
    return TC.contexto(SimpleNamespace(p=Demo(jog, mortes, marca, **kw), ME='1', k=7, rnd=rnd, R=rounds))
# resposta sua no round seguinte (intervalo curto): não é resposta; fica como fato separado
R4 = [dict(r=1, t0=0, t1=T0 + 8), dict(r=2, t0=T0 + 16, t1=T0 + 640)]
x = um(roda([(T0, '3', '2'), (T0 + 24, '1', '3')], marca_a_partir(0), rounds=R4))
ok(x and not x['trocou'] and not x['resposta_sua'] and x['t_resposta_sua'] is None and x['t_abate_seu_fora_recorte'] == 0.375,
   'abate seu no round seguinte: não é resposta; registrado à parte (+0,375 s)', x and (x['resposta_sua'], x['t_abate_seu_fora_recorte']))
R5 = [dict(r=1, t0=0, t1=T0 + 64), dict(r=2, t0=T0 + 2000, t1=T0 + 4000)]
x = um(roda([(T0, '3', '2'), (T0 + 128, '1', '3')], marca_a_partir(0), rounds=R5))
ok(x and not x['resposta_sua'] and x['t_abate_seu_fora_recorte'] == 2.0, 'abate seu no pós-round: fato separado, não resposta', x and (x['resposta_sua'], x['t_abate_seu_fora_recorte']))
# ordem no mesmo tick: seu abate do agressor registrado ANTES da morte do colega não é resposta a ela
x = um(roda([(T0, '1', '3'), (T0, '3', '2')], marca_a_partir(0)))
ok(x is None or (not x['resposta_sua'] and not x['trocou']), 'mesmo tick, seu abate antes da morte do colega na ordem: não é resposta', x and (x['resposta_sua'], x['trocou']))
x = um(roda([(T0, '3', '2'), (T0, '1', '3')], marca_a_partir(0)))
ok(x and x['resposta_sua'] and x['t_resposta_sua'] == 0.0 and x['trocou'], 'mesmo tick, seu abate depois da morte do colega na ordem: resposta e troca', x and (x['resposta_sua'], x['trocou']))
# agressor eliminado pelo mundo (evidência do parser) dentro da janela, sem troca: interrupção conhecida
x = um(roda([(T0, '3', '2'), (T0 + 64, '3', '3', 'world')], marca_a_partir(0)))
ok(x and x['pareamento'] == 'confiavel' and x['interrompida'] == 'mundo' and not x['trocada'] and x['estado'] == 'condicao',
   'agressor morto pelo mundo (weapon=world): pareamento confiável, interrupção registrada', x and (x['pareamento'], x['interrompida']))
x = um(roda([(T0, '3', '2'), (T0 + 64, None, '3', 'planted_c4')], marca_a_partir(0)))
ok(x and x['interrompida'] == 'mundo', 'agressor morto pela bomba (weapon=planted_c4, sem matador): mundo', x and x['interrompida'])
x = um(roda([(T0, '3', '2'), (T0 + 64, None, '3', 'ak47')], marca_a_partir(0)))
ok(x and x['pareamento'] == 'incerto' and x['interrompida'] is None, 'agressor morto sem matador e sem evidência: não verificável (não inventa mundo)', x and (x['pareamento'], x['interrompida']))
x = um(roda([(T0, '3', '2'), (T0 + 64, '5', '3')], marca_a_partir(0)))
ok(x and x['interrompida'] == 'team_kill', 'agressor morto por um colega dele: interrupção conhecida (team kill)', x and x['interrompida'])
x = um(roda([(T0, '3', '2'), (T0 + 64, '3', '3', 'hegrenade')], marca_a_partir(0)))
ok(x and x['interrompida'] == 'suicidio', 'agressor se mata com a própria granada: suicídio', x and x['interrompida'])
# diagnóstico separado: colega ou você com time incerto não viram oportunidade, mas ficam registrados
o_ = ctx_completo([(T0, '3', '2'), (T0 + 640, '5', '4')], marca_a_partir(0.0), jog=dict(JOG, **{'2': (1, 0, 0, NAN)}))
dg = o_.get('trocas_diag') or []
ok(um([Linha(y) for y in o_['trocas_ctx']], 'n2') is None and any(d['tick'] == T0 and d['motivo'] == 'time_colega_desconhecido' for d in dg),
   'colega com time desconhecido: sem oportunidade, com diagnóstico', dg)
o_ = ctx_completo([(T0, '3', '2')], marca_a_partir(0.0), jog=dict(JOG, **{'1': (0, 0, 0, NAN)}))
ok(o_['trocas_ctx'] == [] and any(d['motivo'] == 'seu_time_desconhecido' for d in (o_.get('trocas_diag') or [])), 'seu time desconhecido: diagnóstico', o_.get('trocas_diag'))
o_ = ctx_completo([(T0, '3', '2')], marca_a_partir(0.0))
ok(o_.get('trocas_diag') == [], 'sem problema de identidade/time: diagnóstico vazio', o_.get('trocas_diag'))

# ---------------------------------------------------------------- consumidor: meta de troca (app/estudo.py)
from app import estudo  # noqa: E402
import tempfile  # noqa: E402

def meta(linhas, deb_atual=True):
    D = lambda nome: linhas if nome == 'trocas_ctx' else []   # noqa: E731
    with tempfile.TemporaryDirectory() as pasta:
        return estudo.oportunidades(D, [dict(partida=7, deb_atual=deb_atual)], pasta)

L = lambda xs: [dict(x) for x in xs]   # noqa: E731
st = {x['t_viu'] if x['t_viu'] is not None else x['estado']: x['status'] for x in meta(L(
    roda([(T0, '3', '2')], marca_a_partir(1.0)) + roda([(T0, '3', '2')], marca_a_partir(3.0)) + roda([(T0, '3', '2')], lambda tk, sid: None)))}
ok(st == {1.0: 'erro', 3.0: 'fora', 'indeterminado': 'inconc'}, 'meta: condição sem troca conta; tardia fora (revisão); indeterminado fora (incerto)', st)
m = meta(L(roda([(T0, '3', '2'), (T0 + 32, '3', '4'), (T0 + 96, '1', '3')], marca_a_partir(0.0))))
ok(sorted((x['colega'], x['status']) for x in m) == [('n2', 'fora'), ('n4', 'ok')], 'meta: vingada sem par fica fora; a trocada por você conta como acerto', m and [(x['colega'], x['status']) for x in m])
m = meta(L(roda([(T0, '3', '2'), (T0 + 64, '4', '3')], marca_a_partir(0.0))))
ok(m and m[0]['status'] == 'fora' and 'outro aliado' in m[0]['motivo'], 'meta: trocada por outro aliado fica fora da penalização', m and m[0]['motivo'])
m = meta(L(roda([(T0, '3', '2'), (T0 + 128, '1', '3')], marca_a_partir(3.0))))
ok(m and m[0]['status'] == 'fora' and m[0]['trocou'], 'meta: troca válida após marca tardia é preservada (trocou) e fica fora da meta', m and (m[0]['status'], m[0]['trocou']))
ok(all('erro' not in x['motivo'] for x in meta(L(roda([(T0, '3', '2')], marca_a_partir(1.0))))), 'meta: ausência de troca não é chamada de erro no texto')
antigas = [dict(partida=7, r=1, t=10.0, colega='n2', assassino='n3', d_plano=1.0, dz=0.0, estado='condicao', motivo='x', trocou=False, t_viu=3.0, viu=True)]
ok(meta(antigas) == [], 'meta: linha da regra 1 (salva antes) não é misturada com a regra 2')
m = meta(L(roda([(T0, '3', '2'), (T0 + 64, '3', '3', 'world')], marca_a_partir(0))))
ok(m and m[0]['status'] == 'fora' and m[0]['causa'] == 'assassino_eliminado_sem_troca' and 'mundo' in m[0]['motivo'],
   'meta: agressor eliminado pelo mundo sem troca fica fora (não penaliza), com motivo', m and (m[0]['status'], m[0].get('causa'), m[0]['motivo']))
m = meta(L(roda([(T0, '3', '2'), (T0 + 24, '1', '3')], marca_a_partir(0), rounds=R4)))
ok(m and m[0].get('t_abate_seu_fora_recorte') == 0.375 and m[0]['resposta_sua'] is False, 'meta: abate fora do recorte chega como fato separado', m and m[0].get('t_abate_seu_fora_recorte'))
m = meta(L(roda(TRADE, marca_a_partir(0.125), sem_linha=lambda tk, sid: tk == T0 - 1 and sid == '3')))
ok(m and m[0].get('causa') == 'pareamento_incerto', 'consumidor: causa do pareamento incerto', m and m[0].get('causa'))
m = meta(L(roda([(T0, '3', '2'), (T0 + 64, '4', '3')], marca_a_partir(0.0))))
ok(m and m[0].get('causa') == 'trocada_aliado', 'consumidor: causa da troca por outro aliado', m and m[0].get('causa'))
m = meta(L(roda([(T0, '3', '2'), (T0 + 32, '3', '4'), (T0 + 96, '1', '3')], marca_a_partir(0.0))))
ok(sorted(str(x.get('causa')) for x in m) == ['condicao', 'vingada_sem_par'], 'consumidor: causa da vingada sem par', [x.get('causa') for x in m])
# R2-B: triestado, tick e tempos chegam fiéis ao consumidor (e sobrevivem à serialização)
m = meta(L(roda(TRADE, marca_a_partir(0.125), sem_linha=lambda tk, sid: tk == T0 - 1 and sid == '3')))
ok(len(m) == 1 and m[0].get('trocada') is None and m[0].get('vingada_sem_par') is None and m[0].get('trocou') is False,
   'consumidor: desconhecido continua None (trocada, vingada_sem_par); trocou = troca individual confirmada', m and (m[0].get('trocada'), m[0].get('vingada_sem_par'), m[0].get('trocou')))
ok(m and m[0].get('tick') == T0 and m[0].get('t_resposta_sua') == 0.5 and m[0].get('motivo_pareamento') and m[0].get('pareamento') == 'incerto',
   'consumidor: tick original, tempo da resposta e motivo estruturado preservados', m and {k: m[0].get(k) for k in ('tick', 't_resposta_sua', 'motivo_pareamento')})
j = _json.loads(_json.dumps(m))
ok(j[0].get('trocada') is None and j[0].get('vingada_sem_par') is None, 'consumidor: null sobrevive à serialização JSON')
m = meta(L(roda(TRADE, marca_a_partir(0.125))))
ok(m and m[0].get('trocada') is True and m[0].get('vingada_sem_par') is False and m[0].get('t_troca') == 0.5 and m[0].get('dt_troca') == 0.5 and m[0].get('tick') == T0,
   'consumidor: confirmado continua True/False, com tempo oficial da troca (t_troca, dt_troca)', m and {k: m[0].get(k) for k in ('trocada', 'vingada_sem_par', 't_troca', 'dt_troca', 'tick')})
m = meta(L(roda([(T0, '3', '2')], lambda tk, sid: None if tk == T0 else marca_a_partir(1.0)(tk, sid))))
ok(len(m) == 1 and m[0]['status'] == 'erro' and m[0]['cobertura'] == 'parcial' and m[0]['t_lacuna'] == 0.0 and m[0]['n_desconhecidas'] == 1,
   'meta: cobertura parcial entra com t_lacuna e n_desconhecidas preservados', m and {k: m[0].get(k) for k in ('status', 'cobertura', 't_lacuna', 'n_desconhecidas')})
m = meta(L(roda([(T0, '3', '2'), (T0 + 32, '1', '3')], lambda tk, sid: ['1'] if sid == '3' and tk == T0 + 32 else [])))
ok(len(m) == 1 and m[0]['status'] == 'inconc' and m[0]['trocou'] and m[0]['estado'] == 'indeterminado', 'meta: marca só no tick da troca fica fora (incerta) e a troca é preservada', m and (m[0]['status'], m[0]['trocou']))
m = meta(L(roda(TRADE, marca_a_partir(0.125), sem_linha=lambda tk, sid: tk == T0 - 1 and sid == '3')))
ok(len(m) == 1 and m[0]['status'] == 'inconc' and 'não verificável' in m[0]['motivo'] and m[0]['resposta_sua'] and m[0]['estado'] == 'condicao',
   'meta: troca não verificável fica incerta (não "sem troca"), com o fato da sua resposta e o motivo', m and (m[0]['status'], m[0]['motivo']))
ok(meta(L(roda([(T0, '3', '2')], marca_a_partir(1.0))), deb_atual=False) == [], 'meta: partida com a parte "trocas" desatualizada fica pendente')

# elenco sintético da partida antiga (SteamIDs fictícios): você e colegas no time 'meu', o adversário A em 'adv'
PLZ = [dict(partida=9, nome='EU', eu=True, time='meu', steamid='76561190000000100')] + \
      [dict(partida=9, nome=f'C{i}', time='meu', steamid=f'765611900000001{i:02d}') for i in range(1, 11)] + \
      [dict(partida=9, nome=n, time='adv', steamid=f'7656119000000020{j}') for j, n in enumerate(('A', 'B'))]
# partida ainda na versão antiga (só radar): `trocou` é a troca oficial individual, não "abateu em até 5 s"
_rp0 = estudo._rp
try:
    kz = [dict(partida=9, r=1, t=1.0, a='A', v='C1', valida=True, pos_round=False, troca=False, trocado=False),
          dict(partida=9, r=1, t=2.0, a='A', v='C2', valida=True, pos_round=False, troca=False, trocado=True),
          dict(partida=9, r=1, t=3.0, a='EU', v='A', valida=True, pos_round=False, troca=True, trocado=False),
          dict(partida=9, r=2, t=1.0, a='B', v='C3', valida=True, pos_round=False, troca=False, trocado=False)]
    estudo._rp = lambda k, pasta: dict(radar='de_mirage', trilha={1: ('0,0;0,0;0,0;0,0', None), 2: ('0,0;0,0', None)},
                                       colegas={1: [('C1', '1,0;1,0'), ('C2', '1,0;1,0;1,0')], 2: [('C3', '999,0;999,0')]})
    Dz = lambda n: {'placar': PLZ, 'kills_all': kz}.get(n, [])   # noqa: E731
    with tempfile.TemporaryDirectory() as pasta:
        pz = {(x['r'], x['colega']): x for x in estudo.oportunidades(Dz, [dict(partida=9)], pasta)}
finally:
    estudo._rp = _rp0
ok(pz[(1, 'C1')]['trocou'] is False and pz[(1, 'C2')]['trocou'] is True,
   'versão antiga: só a morte que ficou com o par oficial é troca sua (a outra é vingada sem par)', {k: v.get('trocou') for k, v in pz.items()})
ok(pz[(1, 'C2')]['causa'] == 'versao_antiga' and pz[(2, 'C3')]['causa'] == 'longe', 'versão antiga: causa estruturada (pendente e longe)', {k: v.get('causa') for k, v in pz.items()})

# R3-F: legado transporta o fato oficial em toda linha (perto, longe, sem posição), sem segunda janela em float
_rp0 = estudo._rp
try:
    def _m(r, t, a, v, troca=False, trocado=False):
        return dict(partida=9, r=r, t=t, a=a, v=v, valida=True, pos_round=False, troca=troca, trocado=trocado)
    kz = []
    for r_ in (1, 2, 3):
        kz += [_m(r_, 1.0, 'A', f'C{r_}', trocado=True), _m(r_, 2.0, 'EU', 'A', troca=True)]
    kz += [_m(4, 0.69, 'A', 'C4', trocado=True), _m(4, 5.69, 'EU', 'A', troca=True)]           # 5,00 s exatos
    kz += [_m(5, 0.69, 'A', 'C5'), _m(5, 5.70, 'EU', 'A')]                                     # 5,01 s: regra oficial não trocou
    kz += [_m(6, 1.0, 'A', 'C6'), _m(6, 2.0, 'A', 'C7', trocado=True), _m(6, 3.0, 'EU', 'A', troca=True)]  # vingada sem par
    kz += [_m(7, 1.0, 'A', 'C8', trocado=None), _m(7, 2.0, 'EU', 'A', troca=True)]              # par não gravado
    kz += [_m(8, 1.0, 'A', 'C9', trocado=True), _m(8, 2.0, 'C10', 'A', troca=True)]            # outro aliado
    tr = lambda: ('0,0;0,0;0,0;0,0;0,0;0,0;0,0', None)  # noqa: E731
    estudo._rp = lambda k, pasta: dict(radar='de_mirage', trilha={r_: tr() for r_ in range(1, 9)},
                                       colegas={1: [('C1', '1,0;1,0')], 2: [('C2', '999,0;999,0')], 3: [('C3', ';')], 4: [('C4', '1,0;1,0')],
                                                5: [('C5', '1,0;1,0')], 6: [('C6', '1,0;1,0'), ('C7', '1,0;1,0;1,0')], 7: [('C8', '1,0;1,0')],
                                                8: [('C9', '1,0;1,0')]})
    Dz = lambda n: {'placar': PLZ, 'kills_all': kz}.get(n, [])   # noqa: E731
    with tempfile.TemporaryDirectory() as pasta:
        lz = {x['colega']: x for x in estudo.oportunidades(Dz, [dict(partida=9)], pasta)}
finally:
    estudo._rp = _rp0
ok([(lz[c]['status'], lz[c]['trocou']) for c in ('C1', 'C2', 'C3')] == [('pendente', True), ('fora', True), ('inconc', True)],
   'legado: troca oficial preservada perto, longe e sem posição', {c: (lz[c]['status'], lz[c]['trocou']) for c in ('C1', 'C2', 'C3')})
ok(lz['C4']['trocou'] is True and lz['C4']['t_troca'] == 5.0, 'legado: fronteira exata 0,69 → 5,69 s (sem janela em float)', (lz['C4']['trocou'], lz['C4']['t_troca']))
ok(lz['C5']['trocou'] is False, 'legado: 5,01 s segue a regra oficial (não trocada)', lz['C5']['trocou'])
ok(lz['C6']['trocou'] is False and lz['C6']['vingada_sem_par'] is True and lz['C7']['trocou'] is True, 'legado: vingada sem par nunca vira troca oficial', (lz['C6'], lz['C7']['trocou']))
ok(lz['C8']['trocou'] is True and lz['C9']['trocou'] is False, 'legado: sem o par gravado, a regra oficial decide; trocada por outro aliado = False', (lz['C8']['trocou'], lz['C9']['trocou']))
# par não gravado como confirmado: a regra oficial (janela fixa de 5 s) decide; envolvido fora do elenco = desconhecido
try:
    kz = [_m(1, 1.0, 'A', 'C1'), _m(1, 2.0, 'EU', 'X')]                                         # X fora do elenco
    kz += [_m(1, 1.5, 'X', 'C2'), _m(1, 3.0, 'EU', 'X')]                                        # assassino X sem time
    kz += [_m(2, 1.0, 'A', 'C3'), _m(2, 8.0, 'A', 'C4', trocado=True), _m(2, 9.0, 'EU', 'A', troca=True)]  # C3 fora da janela
    kz += [_m(3, 1.0, 'A', 'C5'), _m(3, 2.0, 'A', 'C6', trocado=True), _m(3, 3.0, 'C1', 'A', troca=True)]  # vingada; troca de aliado
    kz += [_m(4, 1.0, 'A', 'C7', trocado=True), _m(4, 7.0, 'EU', 'A', troca=True)]              # gravado com janela de 7 s (IGL)
    estudo._rp = lambda k, pasta: dict(radar='de_mirage', trilha={r_: tr() for r_ in range(1, 5)},
                                       colegas={1: [('C1', '1,0;1,0'), ('C2', '1,0;1,0')], 2: [('C3', '1,0;1,0'), ('C4', '1,0;1,0')],
                                                3: [('C5', '1,0;1,0'), ('C6', '1,0;1,0;1,0')], 4: [('C7', '1,0;1,0')]})
    with tempfile.TemporaryDirectory() as pasta:
        lw = {x['colega']: x for x in estudo.oportunidades(Dz, [dict(partida=9)], pasta)}
finally:
    estudo._rp = _rp0
ok(lw['C2']['trocou'] is None and lw['C2']['vingada_sem_par'] is None, 'legado: assassino fora do elenco = par não verificável (None), não "não trocou"', lw['C2'])
ok(lw['C3']['vingada_sem_par'] is False and lw['C4']['trocou'] is True, 'legado: morte fora da janela não é vingada sem par', (lw['C3']['vingada_sem_par'], lw['C4']['trocou']))
ok(lw['C5']['vingada_sem_par'] is True and lw['C5']['trocou'] is False and lw['C6']['trocou'] is False, 'legado: vingada sem par vale também com troca de outro aliado', (lw['C5'], lw['C6']['trocou']))
ok(lw['C7']['trocou'] is False and lw['C7']['t_troca'] is None, 'legado: par gravado com janela de 7 s não vira troca de 5 s (regra oficial fixa)', lw['C7'])
ok(all(x['proveniencia'] == 'legado' for x in lz.values()) and all(x['status'] != 'ok' and x['status'] != 'erro' for x in lz.values()),
   'legado: proveniência explícita e sempre fora do denominador', {c: (x['status'], x.get('proveniencia')) for c, x in lz.items()})
ok(all(x.get('proveniencia') == 'atual' for x in meta(L(roda([(T0, '3', '2')], marca_a_partir(1.0))))), 'atual: proveniência explícita')

# ---------------------------------------------------------------- compatibilidade
ok(TC.classifica(2.9, 0.0, True)[0] == 'condicao' and TC.classifica(12.0, 0.4, False)[0] == 'sem_visao', 'classifica(d, dz, viu) compatível')
ok(tenta(lambda: TC.classifica(2.9, 0.0, True, 'tardia')[0] == 'tardia' and TC.classifica(2.9, 0.0, None, 'indeterminada')[0] == 'indeterminado') is True, 'classifica com a categoria da marca')
ok(tenta(lambda: TC.classifica(20.0, 0.0, True, 'tardia')[0] == 'longe' and TC.classifica(5.0, 4.0, None, 'indeterminada')[0] == 'outro_nivel') is True, 'longe e outro andar têm precedência')

print(f'\n{len(FALHAS)} falha(s)')
sys.exit(1 if FALHAS else 0)
