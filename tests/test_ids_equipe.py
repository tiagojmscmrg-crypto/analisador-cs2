"""P2 etapa 3.1 — equipe desconhecida nunca vira adversário (estat.ids.elenco). Elenco sintético."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.estat import ids, trocas  # noqa: E402

falhas = 0


def ok(c, msg, extra=''):
    global falhas
    print(('OK   ' if c else 'FALHA') + ' ' + msg + ('' if c else f' {extra}'))
    falhas += 0 if c else 1


for r, esp in (('meu', 'meu'), ('inimigo', 'adv'), ('adv', 'adv'), ('adversario', 'adv'), (' Inimigo ', 'adv'),
               ('', None), (None, None), ('CT', None), ('T', None), ('?', None), ('time 2', None)):
    ok(ids.equipe(r) == esp, f'rótulo {r!r} → {esp}', ids.equipe(r))

pl = [dict(partida=1, nome=f'M{i}', steamid=f'7656119000000010{i}', time='meu') for i in range(4)] + \
     [dict(partida=1, nome=f'A{i}', steamid=f'7656119000000020{i}', time='inimigo') for i in range(5)] + \
     [dict(partida=1, nome='X', steamid='76561190000000300', time='')]
el = ids.elenco(pl, 1)
ok(el['time']['X'] is None and el['desconhecidos'] == {'X'} and (el['n_meu'], el['n_adv'], el['n_desconhecido']) == (4, 5, 1),
   'jogador sem equipe: time None, fora das contagens de meu/adv', (el['time'].get('X'), el['n_meu'], el['n_adv']))
ok(any('sem equipe reconhecida' in a for a in el['avisos']), 'aviso de equipe desconhecida')
amb = ids.elenco(pl + [dict(partida=1, nome='A0', steamid='76561190000000299', time='')], 1)
ok((amb['n_adv'], amb['n_desconhecido']) == (5, 2), 'nome repetido: cada linha conta pela própria equipe', (amb['n_adv'], amb['n_desconhecido']))
# consequência na regra: o abate do assassino por alguém sem equipe não pareia (antes: 'adv' → pareava contra adversário)
ms = [dict(t=10.0, a='A1', v='M1', ta='adv', tv='meu'), dict(t=11.0, a='X', v='A1', ta=el['time']['X'], tv='adv')]
cl = trocas.classifica(ms)
ok(cl[1]['tipo'] == 'desconhecido' and not cl[0]['trade_death'], 'sem equipe: tipo desconhecido, sem troca estatística', [m['tipo'] for m in cl])
# consumidores: economia por time não põe o jogador sem equipe na média do adversário
from app.estat import economia  # noqa: E402
ej = [dict(partida=1, r=2, nome='A0', eq_fim=4000, saldo=0), dict(partida=1, r=2, nome='X', eq_fim=0, saldo=0)]
pt = economia.por_time([], ej, pl, 1, 24)
ok(pt[(2, 'adv')]['eq'] == 4000 and pt[(2, 'adv')]['n'] == 1, 'economia: equipe desconhecida fora da média do adversário', pt.get((2, 'adv')))
print(f'\n{falhas} falha(s)')
sys.exit(1 if falhas else 0)
