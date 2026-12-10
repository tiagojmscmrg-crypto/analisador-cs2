"""Leitor compartilhado: com um demoparser simulado, cada pedido devolve as mesmas colunas e linhas que o pedido
direto devolveria, e o arquivo é percorrido uma vez para todos os eventos e uma vez para os ticks leves.
(A comparação com demos reais está em test_regressoes_local.py, que roda com os dados do usuário.)"""
import os
import sys

import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from app.motor import leitor  # noqa: E402

BASE = {'player_death': ['attacker_name', 'attacker_steamid', 'headshot', 'tick', 'user_name', 'user_steamid', 'weapon'],
        'round_freeze_end': ['tick']}
ORDEM_TICKS = ['balance', 'health', 'team_num', 'ducking', 'current_equip_value', 'X', 'pitch', 'is_alive', 'Y', 'Z', 'yaw',
               'CCSPlayerPawn.m_bSpottedByMask']


class Falso:
    def __init__(self):
        self.passadas = 0

    def _ev(self, nome, player, other):
        cols = list(BASE[nome])
        if nome == 'player_death':
            cols += [f'{p}_{x}' for p in ('attacker', 'user') for x in player]
        cols += list(other)
        cols = sorted(set(cols))
        return pd.DataFrame({c: [f'{c}{i}' if c != 'tick' else 100 * i for i in range(3)] for c in cols})

    def parse_event(self, nome, player=(), other=()):
        self.passadas += 1
        if nome not in BASE:
            raise ValueError('evento não encontrado')
        return self._ev(nome, player, other)

    def parse_events(self, nomes, player=(), other=()):
        self.passadas += 1
        return [(n, self._ev(n, player, other)) for n in nomes if n in BASE]

    def parse_ticks(self, props, ticks=None):
        self.passadas += 1
        ts = list(ticks) if ticks is not None else list(range(0, 1000))
        props = [p for p in ORDEM_TICKS if p in props]
        linhas = [dict({p: float(t) for p in props}, tick=t, steamid=s, name=f'j{s}') for t in ts for s in (1, 2)]
        return pd.DataFrame(linhas, columns=props + ['tick', 'steamid', 'name'])


def main():
    L = leitor.Leitor.__new__(leitor.Leitor)
    f = Falso()
    L.p, L.dem, L.chave, L._ev, L._fora, L._tk, L._gr, L._hd, L._denso, L.passadas, L.log = f, 'x', ('x',), None, {}, {}, None, None, None, 0, []
    pedidos = [('player_death', [], []), ('player_death', ['team_num'], ['total_rounds_played', 'is_warmup_period']),
               ('player_death', ['X', 'Y', 'Z', 'team_num'], ['is_warmup_period']), ('round_freeze_end', [], ['total_rounds_played'])]
    for nome, pl, ot in pedidos:
        a = L.parse_event(nome, player=pl, other=ot)
        b = Falso().parse_event(nome, player=pl, other=ot)
        assert list(a.columns) == list(b.columns), (nome, pl, ot, list(a.columns), list(b.columns))
        assert a.equals(b)
    assert f.passadas == 1, f.passadas  # uma passada para todos os eventos
    try:
        L.parse_event('bomb_defused')
        raise AssertionError('evento ausente deveria dar o mesmo erro do pedido direto')
    except ValueError:
        pass
    for props, ticks in [(['team_num'], [5, 7]), (['X', 'Y', 'Z', 'is_alive'], [1, 2, 3]), (['is_alive', 'X', 'name'], [9])]:
        a = L.parse_ticks(props, ticks=ticks)
        b = Falso().parse_ticks(props, ticks=ticks)
        assert list(a.columns) == list(b.columns), (props, list(a.columns), list(b.columns))
        assert a.reset_index(drop=True).equals(b), props
    antes = f.passadas
    L.parse_ticks(['team_num'], ticks=[11, 12])
    assert f.passadas == antes  # ticks leves saem da tabela já lida
    L.parse_ticks(['inventory'], ticks=[1])
    L.parse_ticks(['inventory'], ticks=[1])
    assert f.passadas == antes + 1  # pedido igual não lê de novo
    print('TESTE OK')


if __name__ == '__main__':
    main()
