"""Dados do replay 2D de uma partida: posições de todos a cada 0,25 s e eventos (kills, granadas, C4)."""
import sys, json
from .recursos import recurso
import pandas as pd
from . import leitor

from .mapdata import MD  # noqa: E402
ME = "76561198041630713"
TR = 64
STEP = 16


def s(x):
    return "" if pd.isna(x) else str(x)


def main(path, out_prefix):
    p = leitor.abrir(path)
    mapname = p.parse_header()["map_name"]
    m = MD[mapname]
    lower = float(m["verticalsections"]["lower"]["AltitudeMax"]) if "lower" in m.get("verticalsections", {}) else None

    def px(x, y):
        return round((x - m["pos_x"]) / m["scale"], 1), round((m["pos_y"] - y) / m["scale"], 1)

    fe = p.parse_event("round_freeze_end", other=["total_rounds_played", "is_warmup_period"])
    fe = fe[~fe.is_warmup_period.astype(bool)].drop_duplicates("total_rounds_played", keep="last")
    roe = p.parse_event("round_officially_ended")
    ends = sorted(roe.tick.astype(int).tolist())
    try:
        endtick = int(p.parse_event("cs_win_panel_match").tick.max())
    except Exception:
        endtick = None
    rounds = []
    for r, t0 in zip(fe.total_rounds_played.astype(int), fe.tick.astype(int)):
        t1 = next((e for e in ends if e > t0), endtick or t0 + 130 * TR)
        rounds.append((r, t0, t1))
    ticks, meta = [], {}
    for r, t0, t1 in rounds:
        for t in range(t0, t1, STEP):
            ticks.append(t)
            meta[t] = (r, t0)
    pos = p.parse_ticks(["X", "Y", "Z", "yaw", "health", "team_num", "is_alive", "name"], ticks=ticks)
    pos["steamid"] = pos.steamid.astype(str)
    pos = pos[pos.team_num.isin([2, 3])]
    players = pos.groupby("steamid").agg(nome=("name", "first")).reset_index()
    players["p"] = range(len(players))
    pid = dict(zip(players.steamid, players.p))
    players["eu"] = players.steamid == ME
    players[["p", "nome", "eu"]].to_csv(out_prefix + "_jogadores.csv", index=False)

    rows = []
    for rec in pos.itertuples():
        r, t0 = meta[rec.tick]
        alive = bool(rec.is_alive)
        x, y = px(rec.X, rec.Y)
        lw = 1 if (lower is not None and rec.Z < lower) else 0
        rows.append((r + 1, round((rec.tick - t0) / TR, 2), pid[rec.steamid], int(rec.team_num), int(round(x)), int(round(y)),
                     int(round(rec.yaw)) if alive else 0, int(rec.health) if alive else 0, lw,
                     int(round(rec.Z)) if alive and pd.notna(rec.Z) else ''))   # altura no mundo (unidades do jogo); opcional
    fr = pd.DataFrame(rows, columns=["r", "t", "p", "tm", "x", "y", "yaw", "hp", "lw", "z"])
    fr.to_csv(out_prefix + "_frames.csv", index=False)

    t0_of = {r: t0 for r, t0, t1 in rounds}

    def T(rnd, tick):
        return round((tick - t0_of.get(int(rnd), tick)) / TR, 2)

    ev = []
    d = p.parse_event("player_death", player=["X", "Y", "team_num"], other=["total_rounds_played", "is_warmup_period"])
    d = d[~d.is_warmup_period.astype(bool)]
    for e in d.itertuples():
        if e.total_rounds_played not in t0_of:
            continue
        x, y = px(e.user_X, e.user_Y)
        ox, oy = (px(e.attacker_X, e.attacker_Y) if pd.notna(e.attacker_X) else (None, None))
        ev.append(dict(r=e.total_rounds_played + 1, t=T(e.total_rounds_played, e.tick), tipo="kill", x=x, y=y, ox=ox, oy=oy,
                       a=s(e.attacker_name), v=s(e.user_name), arma=e.weapon, hs=bool(e.headshot), dur=0,
                       eu=(s(e.attacker_steamid) == ME or s(e.user_steamid) == ME)))
    for evn, tipo, dur in [("smokegrenade_detonate", "smoke", 18), ("inferno_startburn", "molotov", 7),
                           ("hegrenade_detonate", "he", 0.6), ("flashbang_detonate", "flash", 0.6)]:
        try:
            g = p.parse_event(evn, other=["total_rounds_played", "is_warmup_period"])
        except Exception:
            continue
        if not isinstance(g, pd.DataFrame) or not len(g):
            continue
        g = g[~g.is_warmup_period.astype(bool)]
        for e in g.itertuples():
            if e.total_rounds_played not in t0_of:
                continue
            x, y = px(e.x, e.y)
            ev.append(dict(r=e.total_rounds_played + 1, t=T(e.total_rounds_played, e.tick), tipo=tipo, x=x, y=y, ox=None, oy=None,
                           a=s(getattr(e, "user_name", "")), v="", arma=tipo, hs=False, dur=dur,
                           eu=s(getattr(e, "user_steamid", "")) == ME))
    for evn, tipo in [("bomb_planted", "plant"), ("bomb_defused", "defuse"), ("bomb_exploded", "explode")]:
        try:
            g = p.parse_event(evn, player=["X", "Y"], other=["total_rounds_played"])
        except Exception:
            continue
        if not isinstance(g, pd.DataFrame) or not len(g):
            continue
        for e in g.itertuples():
            if e.total_rounds_played not in t0_of:
                continue
            x, y = px(e.user_X, e.user_Y)
            ev.append(dict(r=e.total_rounds_played + 1, t=T(e.total_rounds_played, e.tick), tipo=tipo, x=x, y=y, ox=None, oy=None,
                           a=s(e.user_name), v="", arma="C4", hs=False, dur=0, eu=False))
    E = pd.DataFrame(ev).sort_values(["r", "t"])
    E.to_csv(out_prefix + "_eventos.csv", index=False)
    print(mapname, len(fr), len(E), fr.r.max())


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
