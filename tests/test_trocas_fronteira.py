"""Regra oficial de troca (app/estat/trocas.py): fronteira exata da janela, identidade 0, empates, pareamento e filtros
de round. Roda sem demos nem dados pessoais (todos os casos são sintéticos).

    python tests/test_trocas_fronteira.py
"""
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)
from app.estat import trocas  # noqa: E402
from app import correcoes  # noqa: E402

FALHAS = []


def ok(cond, nome, extra=''):
    print(('OK   ' if cond else 'FALHA') + ' ' + nome + (f'  [{extra}]' if extra and not cond else ''))
    if not cond:
        FALHAS.append(nome)


def par(t1, t2, janela=trocas.JANELA_PADRAO):
    """Colega (time 2) morto por A (time 3) em t1; A morto por um colega em t2. Devolve (trocada?, dt)."""
    ms = trocas.classifica([dict(t=t1, a='A', v='V', ta=3, tv=2), dict(t=t2, a='B', v='A', ta=2, tv=3)], janela)
    return ms[0]['trade_death'], ms[0]['dt']


# 1. o caso relatado: 7,30 → 12,30 s (12,3 − 7,3 = 5,000000000000001 em ponto flutuante)
ok(par(7.30, 12.30)[0], '7,30 → 12,30 s é troca (exatamente 5,00 s)')
ok(par(7.30, 12.30)[1] == 5.0, 'dt gravado = 5,0', par(7.30, 12.30)[1])

# 2. varredura em centésimos: i/100 → (i+500)/100, i = 0…11999
fora = [i for i in range(12000) if not par(i / 100, (i + 500) / 100)[0]]
ok(not fora, 'centésimos: 0 de 12.000 pares de 5,00 s excluídos (antes: 468)', f'{len(fora)} excluídos, ex. {fora[:3]}')
ok(all(not par(i / 100, (i + 501) / 100)[0] for i in range(0, 12000, 7)), 'centésimos: 5,01 s nunca é troca')
ok(all(par(i / 100, (i + 499) / 100)[0] for i in range(0, 12000, 7)), 'centésimos: 4,99 s sempre é troca')

# 3. ticks (64/s, como o Debrief: tempo = ticks/64): um tick antes, no limite e um tick depois
for t0 in range(0, 64 * 120, 61):
    a = t0 / 64
    if not (par(a, (t0 + 319) / 64)[0] and par(a, (t0 + 320) / 64)[0] and not par(a, (t0 + 321) / 64)[0]):
        ok(False, f'ticks: 319/320/321 a partir do tick {t0}')
        break
else:
    ok(True, 'ticks: 319 e 320 ticks são troca, 321 não (120 s de inícios)')

# 4. milésimos: não arredondar tempos mais precisos para dentro da janela
ok(par(1.000, 6.000)[0] and par(1.000, 5.999)[0], 'milésimos: 5,000 e 4,999 s são troca')
ok(not par(1.000, 6.001)[0], 'milésimos: 5,001 s não é troca')
ok(not par(7.3, 12.3000001)[0], '5,0000001 s não é troca (sem arredondar para dentro)')
ok(not par(0.0, 5.0 + 2 ** -40)[0], '5 s + 2⁻⁴⁰ não é troca')

# 5. janela configurável (0,5 a 15 s no IGL)
ok(par(10.25, 13.25, 3.0)[0] and not par(10.25, 13.26, 3.0)[0], 'janela 3 s: 3,00 sim, 3,01 não')
ok(par(0.7, 3.2, 2.5)[0] and not par(0.7, 3.21, 2.5)[0], 'janela 2,5 s: 2,50 sim, 2,51 não')
ok(all(par(i / 100, (i + 70) / 100, 0.7)[0] for i in range(0, 6000, 3)), 'janela 0,7 s em centésimos: 0,70 sempre troca')
ok(par(1.0, 16.0, 15)[0] and not par(1.0, 16.01, 15)[0], 'janela 15 s (inteira): 15,00 sim, 15,01 não')

# 6. empates: mesmo instante vale se a morte veio antes na ordem dos eventos (semântica preservada)
ms = trocas.classifica([dict(t=3.0, a='A', v='V', ta=3, tv=2), dict(t=3.0, a='B', v='A', ta=2, tv=3)])
ok(ms[0]['trade_death'] and ms[1]['trade_kill'] and ms[0]['dt'] == 0.0, 'mesmo instante na ordem morte → troca: vale')
ms = trocas.classifica([dict(t=3.0, a='B', v='A', ta=2, tv=3), dict(t=3.0, a='A', v='V', ta=3, tv=2)])
ok(not ms[1]['trade_death'] and not ms[0]['trade_kill'], 'mesmo instante na ordem troca → morte: não vale')
ok(not par(5.0, 4.99)[0], 'troca antes da morte não vale')

# 7. identidade 0 legítima (inteiro) e '0' texto; vazio continua suicídio/mundo
ms = trocas.classifica([dict(t=1, a=0, v=1, ta=3, tv=2), dict(t=2, a=5, v=0, ta=2, tv=3)])
ok(ms[0]['tipo'] == 'inimigo' and ms[0]['trade_death'] and ms[1]['trade_kill'], 'matador 0 (inteiro) é identidade válida', ms[0]['tipo'])
ms = trocas.classifica([dict(t=1, a='0', v='1', ta=3, tv=2), dict(t=2, a='5', v='0', ta=2, tv=3)])
ok(ms[0]['tipo'] == 'inimigo' and ms[0]['trade_death'], "matador '0' (texto) é identidade válida")
# decisão 4 da revisão P1: matador vazio/NaN = desconhecido (não pareia; não é suicídio nem mundo sem evidência)
for vazio in (None, '', '   ', float('nan')):
    ok(trocas.tipo(dict(a=vazio, v='1', ta=3, tv=2)) == 'desconhecido', f'matador vazio {vazio!r} é desconhecido')
ok(trocas.tipo(dict(a=None, v='1', ta=3, tv=2, mundo=True)) == 'mundo', 'mundo só com evidência explícita')
ok(trocas.tipo(dict(a=3, v=3, ta=2, tv=2)) == 'suicidio', 'a == v é suicídio')
ms = trocas.classifica([dict(t=1.0, a='', v='V', ta=None, tv=2), dict(t=2.0, a='B', v='X', ta=2, tv=3)])
ok(ms[0]['tipo'] == 'desconhecido' and not ms[0]['trade_death'] and not ms[1]['trade_kill'], 'matador desconhecido não pareia')
ok(trocas.tipo(dict(a=0, v=1, ta=3, tv=2)) == 'inimigo', 'identidade 0 continua válida')

# R2-C: vítima e times desconhecidos não pareiam; 0 legítimo e rótulos simbólicos continuam válidos
NAN_ = float('nan')
for vazio in (None, '', '   ', NAN_):
    ok(trocas.tipo(dict(a='A', v=vazio, ta=3, tv=2)) == 'desconhecido', f'vítima vazia {vazio!r} é desconhecida')
    ms = trocas.classifica([dict(t=1, a='A', v=vazio, ta=3, tv=2), dict(t=2, a='B', v='A', ta=2, tv=3)])
    ok(not ms[0]['trade_death'] and not ms[1]['trade_kill'], f'vítima vazia {vazio!r} não gera troca')
for campo in ('ta', 'tv'):
    for vazio in (None, NAN_, ''):
        m = dict(a='A', v='V', ta=3, tv=2); m[campo] = vazio
        ok(trocas.tipo(m) == 'desconhecido', f'time {campo} = {vazio!r} é desconhecido')
ms = trocas.classifica([dict(t=1, a='A', v='V', ta=NAN_, tv=2), dict(t=2, a='B', v='A', ta=2, tv=3)])
ok(not ms[0]['trade_death'] and not ms[1]['trade_kill'], 'time do agressor NaN não gera troca')
ms = trocas.classifica([dict(t=1, a='A', v='V', ta=3, tv=2), dict(t=2, a='B', v='A', ta=NAN_, tv=3)])
ok(not ms[0]['trade_death'] and not ms[1]['trade_kill'], 'time de quem troca NaN não gera troca')
ok(trocas.tipo(dict(a='A', v=0, ta=3, tv=2)) == 'inimigo' and trocas.tipo(dict(a=0, v='V', ta=3, tv=2)) == 'inimigo', 'identidade 0 válida como matador e como vítima')
ms = trocas.classifica([dict(t=1, a='A', v=0, ta=3, tv=2), dict(t=2, a=0, v='A', ta=2, tv=3)])
ok(ms[0]['trade_death'] and ms[1]['trade_kill'], 'identidade 0 troca e é trocada')
ms = trocas.classifica([dict(t=1, a='A', v='V', ta='adv', tv='meu'), dict(t=2, a='B', v='A', ta='meu', tv='adv')])
ok(ms[0]['trade_death'] and ms[1]['trade_kill'], "rótulos simbólicos de time ('meu'/'adv') continuam pareando")
# evidência explícita de mundo × suicídio × desconhecido
ok(trocas.tipo(dict(a='V', v='V', ta=2, tv=2, mundo=True)) == 'mundo', 'mundo explícito vence a = v (o parser grava queda como a = v)')
ok(trocas.tipo(dict(a='V', v='V', ta=2, tv=2)) == 'suicidio', 'a = v sem evidência de mundo é suicídio')
ok(trocas.tipo(dict(a=None, v='V', ta=None, tv=2, mundo=True)) == 'mundo' and trocas.tipo(dict(a=None, v='V', ta=None, tv=2)) == 'desconhecido', 'sem matador: mundo só com evidência; senão desconhecido')

# R2-E: tempo não numérico não quebra nem pareia; as demais mortes seguem
for ruim in ('inválido', None, NAN_, float('inf'), [], {}):
    r_ = None
    try:
        ms = trocas.classifica([dict(t=ruim, a='A', v='V', ta=3, tv=2), dict(t=2, a='B', v='A', ta=2, tv=3),
                                dict(t=3, a='C', v='W', ta=3, tv=2), dict(t=4, a='D', v='C', ta=2, tv=3)])
        r_ = (ms[0]['trade_death'], ms[1]['trade_kill'], ms[2]['trade_death'], ms[3]['trade_kill'], len(ms))
    except Exception as e:  # noqa: BLE001
        r_ = f'{type(e).__name__}: {e}'
    ok(r_ == (False, False, True, True, 4), f'tempo {ruim!r}: não pareia, não quebra e não afeta as outras', r_)
ms = trocas.classifica([dict(t='x', a='A', v='V', ta=3, tv=2), dict(t='x', a='A', v='V', ta=3, tv=2)])
ok(len(ms) == 2, 'tempos inválidos não são deduplicados entre si (não há como saber se são a mesma morte)')
ms = trocas.classifica([dict(t='7.30', a='A', v='V', ta=3, tv=2), dict(t='12.30', a='B', v='A', ta=2, tv=3)])
ok(ms[0]['trade_death'] and ms[0]['dt'] == 5.0, "tempo em texto numérico ('7.30' → '12.30') segue a fronteira exata")

# 8. pareamento: o mesmo agressor elimina dois aliados e é eliminado uma vez → só a mais recente
ms = trocas.classifica([dict(t=1.0, a='A', v='V1', ta=3, tv=2), dict(t=1.5, a='A', v='V2', ta=3, tv=2),
                        dict(t=2.0, a='B', v='A', ta=2, tv=3)])
ok(ms[1]['trade_death'] and not ms[0]['trade_death'] and ms[0]['vingada_sem_par'] and ms[2]['par'] == 1,
   'dois aliados do mesmo agressor: pareia a mais recente; a outra fica vingada sem par')

# 9. cadeia: a mesma eliminação com dois papéis (troca de um lado e morte trocada do outro)
ms = trocas.classifica([dict(t=1.0, a='B1', v='A1', ta=3, tv=2),    # A1 morre
                        dict(t=2.0, a='A2', v='B1', ta=2, tv=3),    # A2 troca A1 (trade kill) e B1 morre
                        dict(t=3.0, a='B2', v='A2', ta=3, tv=2),    # B2 troca B1 (trade kill) e A2 morre
                        dict(t=4.0, a='A3', v='B2', ta=2, tv=3)])   # A3 troca A2
ok(ms[1]['trade_kill'] and ms[1]['trade_death'] and ms[2]['trade_kill'] and ms[2]['trade_death']
   and ms[0]['par'] == 1 and ms[1]['par'] in (0, 2) and ms[3]['trade_kill'], 'cadeia: a eliminação 2 é troca e morte trocada')

# 10. tempo inválido não quebra nem pareia
ms = trocas.classifica([dict(t=float('nan'), a='A', v='V', ta=3, tv=2), dict(t=2.0, a='B', v='A', ta=2, tv=3)])
ok(not ms[0]['trade_death'] and not ms[1]['trade_kill'], 'tempo NaN: sem troca e sem erro')

# 11. filtros dos chamadores (correcoes.corrige_troca): mesma partida, mesmo round, pós-round e inválidas
placar = [dict(partida=1, nome=n, time=t, steamid=s) for n, t, s in (('a1', 'meu', '76561190000000001'), ('a2', 'meu', '76561190000000002'),
                                                                     ('b1', 'adv', '76561190000000003'), ('b2', 'adv', '76561190000000004'))]
def kl(**k):
    return dict(dict(partida=1, r=1, valida=True, pos_round=False), **k)
ks = [kl(t=10.0, a='b1', v='a1'), kl(t=12.0, a='a2', v='b1', pos_round=True)]
correcoes.corrige_troca(ks, placar)
ok(not ks[0]['trocado'] and not ks[1]['troca'], 'pós-round: eliminação depois do fim não troca')
ks = [kl(t=10.0, a='b1', v='a1'), kl(t=1.0, a='a2', v='b1', r=2)]
correcoes.corrige_troca(ks, placar)
ok(not ks[0]['trocado'] and not ks[1]['troca'], 'round seguinte: a janela não passa para o próximo round')
ks = [kl(t=10.0, a='b1', v='a1'), kl(t=12.0, a='a2', v='b1', partida=2)]
correcoes.corrige_troca(ks, placar + [dict(partida=2, nome=n, time=t, steamid=s) for n, t, s in (('a2', 'meu', '76561190000000002'), ('b1', 'adv', '76561190000000003'))])
ok(not ks[0]['trocado'], 'outra partida: não troca')
ks = [kl(t=10.0, a='b1', v='a1'), kl(t=12.0, a='a2', v='b1', valida=False)]
correcoes.corrige_troca(ks, placar)
ok(not ks[0]['trocado'], 'eliminação inválida (antes do início) não troca')
ks = [kl(t=7.30, a='b1', v='a1'), kl(t=12.30, a='a2', v='b1')]
correcoes.corrige_troca(ks, placar)
ok(ks[0]['trocado'] and ks[1]['troca'], 'correções gravadas: 7,30 → 12,30 s é troca')
ks = [dict(partida=1, r=1, t=7.30, a='b1', v='a1'), dict(partida=1, r=1, t=12.30, a='a2', v='b1')]   # fim desconhecido: sem marcas
correcoes.corrige_troca(ks, placar)
ok(ks[0]['trocado'] and ks[1]['troca'], 'fim desconhecido (sem marca de pós-round): a regra usa só o round')

# nome ambíguo (mesmo nome, SteamIDs diferentes): não associa
amb = placar + [dict(partida=1, nome='b1', time='adv', steamid='76561190000000009')]
ks = [kl(t=10.0, a='b1', v='a1'), kl(t=12.0, a='a2', v='b1')]
correcoes.corrige_troca(ks, amb)
ok(not ks[0]['trocado'] and not ks[1]['troca'], 'nome ambíguo: eventos desse nome não são associados')

# 12. distribuição continua coerente com o dt exato
d = trocas.distribuicao([5.0, 4.0, 0.5])
ok([x['n'] for x in d] == [1, 0, 0, 1, 1], 'distribuição: 5,0 s cai na faixa 4–5', [x['n'] for x in d])

print(f'\n{len(FALHAS)} falha(s)')
sys.exit(1 if FALHAS else 0)
