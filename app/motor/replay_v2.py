"""Dados extras do replay 2D (estilo painel de transmissão): trajetória real das granadas (com quiques)
e estado de cada jogador (colete, capacete, dinheiro, K/A/D, inventário, C4, kit)."""
import sys, json
from .recursos import recurso
import numpy as np
import pandas as pd
from demoparser2 import DemoParser

MD = json.load(open(recurso("map_data.json"), encoding='utf-8'))
TR = 64
PROJ = {"CSmokeGrenadeProjectile": "smoke", "CFlashbangProjectile": "flash", "CHEGrenadeProjectile": "he",
        "CMolotovProjectile": "molotov", "CDecoyProjectile": "decoy"}


def main(path, pref):
    p = DemoParser(path)
    m = MD[p.parse_header()["map_name"]]
    px = lambda x, y: ((x - m["pos_x"]) / m["scale"], (m["pos_y"] - y) / m["scale"])
    fe = p.parse_event("round_freeze_end", other=["total_rounds_played", "is_warmup_period"])
    fe = fe[~fe.is_warmup_period.astype(bool)].drop_duplicates("total_rounds_played", keep="last")
    roe = sorted(p.parse_event("round_officially_ended").tick.astype(int))
    rounds = []
    for r, t0 in zip(fe.total_rounds_played.astype(int), fe.tick.astype(int)):
        t1 = next((e for e in roe if e > t0), t0 + 130 * TR)
        rounds.append((r + 1, t0, t1))
    jog = pd.read_csv(pref + "_jogadores.csv")
    nm2p = dict(zip(jog.nome, jog.p))

    def rnd_of(tick):
        for r, t0, t1 in rounds:
            if t0 - 15 * TR <= tick < t1:
                return r, t0
        return None, None

    # trajetórias
    g = p.parse_grenades()
    g = g[g.grenade_type.isin(PROJ) & g.x.notna()].copy()
    out = []
    for gid, d in g.groupby(["grenade_entity_id", "grenade_type"], sort=False):
        d = d.sort_values("tick")
        # o mesmo id de entidade pode ser reaproveitado: separa quando há salto grande de tick
        cortes = np.where(np.diff(d.tick.values) > 32)[0]
        partes = [d.iloc[a:b] for a, b in zip([0] + list(cortes + 1), list(cortes + 1) + [len(d)])]
        for k, d2 in enumerate(partes):
            r, t0 = rnd_of(int(d2.tick.iloc[0]))
            if r is None:
                continue
            xs, ys, ts = d2.x.values, d2.y.values, d2.tick.values
            # corta quando a granada para (ficou parada por 0,25 s)
            fim = len(d2)
            parado = 0
            for i in range(1, len(d2)):
                if abs(xs[i] - xs[i - 1]) + abs(ys[i] - ys[i - 1]) < 0.5:
                    parado += ts[i] - ts[i - 1]
                    if parado >= 16:
                        fim = i + 1
                        break
                else:
                    parado = 0
            d2 = d2.iloc[:fim]
            gname = f"{gid[0]}_{k}_{int(d2.tick.iloc[0])}"
            tipo = PROJ[gid[1]]
            pp = nm2p.get(d2.name.iloc[0], "")
            sel = list(range(0, len(d2), 4))
            if sel[-1] != len(d2) - 1:
                sel.append(len(d2) - 1)
            for i in sel:
                row = d2.iloc[i]
                x, y = px(row.x, row.y)
                out.append((r, gname, tipo, pp, round((row.tick - t0) / TR, 3), round(x, 1), round(y, 1)))
    tj = pd.DataFrame(out, columns=["r", "g", "tipo", "p", "t", "x", "y"])
    # ids curtos
    tj["g"] = tj.groupby("g", sort=False).ngroup()
    tj.sort_values(["r", "g", "t"]).to_csv(pref + "_traj.csv", index=False)

    # estado dos jogadores a cada 0,5 s
    ticks, meta = [], {}
    for r, t0, t1 in rounds:
        for t in range(t0, t1, 32):
            ticks.append(t); meta[t] = (r, t0)
    st = p.parse_ticks(["armor_value", "has_helmet", "balance", "inventory", "kills_total", "deaths_total", "assists_total",
                        "has_defuser", "name", "team_num", "active_weapon_name"], ticks=ticks)
    st = st[st.team_num.isin([2, 3])]
    rows = []
    for e in st.itertuples():
        if e.name not in nm2p:
            continue
        r, t0 = meta[e.tick]
        inv = list(e.inventory) if e.inventory is not None else []
        rows.append((r, round((e.tick - t0) / TR, 2), nm2p[e.name], int(e.armor_value), int(bool(e.has_helmet)), int(e.balance),
                     int(e.kills_total), int(e.assists_total), int(e.deaths_total), "|".join(inv),
                     int("C4 Explosive" in inv), int(bool(e.has_defuser)), e.active_weapon_name if isinstance(e.active_weapon_name, str) else ""))
    es = pd.DataFrame(rows, columns=["r", "t", "p", "ar", "hl", "din", "k", "a", "d", "inv", "c4", "kit", "arma"])
    es.to_csv(pref + "_estado.csv", index=False)
    print(len(tj), tj.g.nunique(), len(es))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
