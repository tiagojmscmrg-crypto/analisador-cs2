"""Início do voo de cada granada pela entidade do projétil (parse_grenades), para ligar detonação ↔ arremesso.
O entityid é reaproveitado ao longo da partida, então o voo é o trecho contínuo de ticks dessa entidade que contém a detonação."""
import numpy as np


def inicios(p):
    g = p.parse_grenades()
    g = g[g.x.notna()][['grenade_entity_id', 'tick', 'steamid']]
    out = {}
    for e, d in g.groupby('grenade_entity_id'):
        t = np.sort(d.tick.values)
        quebra = np.where(np.diff(t) > 2)[0]
        ini = np.r_[t[0], t[quebra + 1]]; fim = np.r_[t[quebra], t[-1]]
        out[int(e)] = list(zip(ini.tolist(), fim.tolist()))
    return out


def voo(ini, ent, tick):
    """(tick inicial, tick final) do trecho da entidade que contém a detonação; None se não houver."""
    for a, b in ini.get(int(ent), []):
        if a - 2 <= tick <= b + 8:
            return a, b
    return None
