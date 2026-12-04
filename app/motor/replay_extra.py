"""Dados extras do replay: tiros (e acertos), quem lançou cada granada (com a trajetória) e cegueiras por flash."""
import sys, json
from .recursos import recurso
import pandas as pd
from demoparser2 import DemoParser
from . import granadas

MD = json.load(open(recurso("map_data.json"), encoding='utf-8'))
TR = 64
NADES = {"flashbang": "flash", "smokegrenade": "smoke", "molotov": "molotov", "incgrenade": "molotov", "hegrenade": "he", "decoy": "decoy"}


def s(x):
    return "" if pd.isna(x) else str(x)


def main(path, pref):
    p = DemoParser(path)
    mp = p.parse_header()["map_name"]
    m = MD[mp]
    px = lambda x, y: (round((x - m["pos_x"]) / m["scale"], 1), round((m["pos_y"] - y) / m["scale"], 1))
    fe = p.parse_event("round_freeze_end", other=["total_rounds_played", "is_warmup_period"])
    fe = fe[~fe.is_warmup_period.astype(bool)].drop_duplicates("total_rounds_played", keep="last")
    t0 = dict(zip(fe.total_rounds_played.astype(int), fe.tick.astype(int)))
    jog = pd.read_csv(pref + "_jogadores.csv")
    # índice de jogador pelo nome do replay (os nomes são únicos na partida)
    pos = p.parse_ticks(["name"], ticks=[int(fe.tick.iloc[0])])
    pid = {str(sid): int(jog[jog.nome == n].p.iloc[0]) for sid, n in zip(pos.steamid, pos.name) if (jog.nome == n).any()}
    T = lambda r, tick: round((tick - t0[int(r)]) / TR, 3)

    # tiros
    wf = p.parse_event("weapon_fire", player=["X", "Y", "yaw"], other=["total_rounds_played", "is_warmup_period"])
    wf = wf[~wf.is_warmup_period.astype(bool) & wf.total_rounds_played.isin(t0.keys())].copy()
    wf["sid"] = wf.user_steamid.map(s)
    wf["w"] = wf.weapon.str.replace("weapon_", "", regex=False)
    hurt = p.parse_event("player_hurt", player=["X", "Y"], other=["total_rounds_played", "is_warmup_period"])
    hurt = hurt[~hurt.is_warmup_period.astype(bool) & hurt.total_rounds_played.isin(t0.keys())].copy()
    hurt["a"] = hurt.attacker_steamid.map(s)
    hurt["v"] = hurt.user_steamid.map(s)
    tiros = []
    guns = wf[~wf.w.isin(list(NADES)) & ~wf.w.str.contains("knife|bayonet|c4", regex=True)]
    for e in guns.itertuples():
        if e.sid not in pid:
            continue
        x, y = px(e.user_X, e.user_Y)
        tiros.append(dict(r=e.total_rounds_played + 1, t=T(e.total_rounds_played, e.tick), p=pid[e.sid], x=x, y=y,
                          yaw=round(e.user_yaw, 1), tipo="tiro", v="", hx="", hy="", dano=""))
    for e in hurt[~hurt.weapon.isin(["hegrenade", "inferno", "molotov", "incgrenade", "world", ""])].itertuples():
        if e.a not in pid or e.v not in pid:
            continue
        hx, hy = px(e.user_X, e.user_Y)
        tiros.append(dict(r=e.total_rounds_played + 1, t=T(e.total_rounds_played, e.tick), p=pid[e.a], x="", y="", yaw="",
                          tipo="acerto", v=pid[e.v], hx=hx, hy=hy, dano=int(e.dmg_health)))
    pd.DataFrame(tiros).sort_values(["r", "t"]).to_csv(pref + "_tiros.csv", index=False)

    # granadas: quem lançou, de onde e quando (até a detonação)
    th = wf[wf.w.isin(list(NADES))].sort_values("tick")
    util = []
    usados = set()   # cada arremesso (weapon_fire) só pode originar uma granada
    VOO = granadas.inicios(p)   # início do voo de cada projétil: liga a detonação ao arremesso certo
    dets = {}        # entityid -> ticks de detonação de flash (o entityid é reaproveitado ao longo da partida)
    for evn, tipo, dur in [("smokegrenade_detonate", "smoke", 18), ("inferno_startburn", "molotov", 7),
                           ("hegrenade_detonate", "he", 0.6), ("flashbang_detonate", "flash", 0.6), ("decoy_started", "decoy", 15)]:
        try:
            g = p.parse_event(evn, other=["total_rounds_played", "is_warmup_period"])
        except Exception:
            continue
        if not isinstance(g, pd.DataFrame) or not len(g):
            continue
        g = g[~g.is_warmup_period.astype(bool) & g.total_rounds_played.isin(t0.keys())]
        for e in g.itertuples():
            sid = s(getattr(e, "user_steamid", ""))
            v = granadas.voo(VOO, e.entityid, int(e.tick)) if hasattr(e, "entityid") and not pd.isna(e.entityid) else None
            if v:   # arremesso = weapon_fire do mesmo jogador logo antes do projétil aparecer
                cand = th[(th.sid == sid) & (th.w.map(NADES) == tipo) & (th.tick <= v[0]) & (th.tick >= v[0] - 24)]
            else:   # sem trajetória: o último arremesso ainda não usado do mesmo jogador
                cand = th[(th.sid == sid) & (th.w.map(NADES) == tipo) & (th.tick <= e.tick) & (th.tick >= e.tick - 10 * TR) & ~th.index.isin(usados)]
            x, y = px(e.x, e.y)
            # chave compartilhada da granada: tick da detonação + entityid (único na partida; o entityid sozinho se repete)
            gid = f"{int(e.tick)}:{int(e.entityid)}" if hasattr(e, "entityid") and not pd.isna(e.entityid) else ""
            if tipo == "flash" and gid: dets.setdefault(int(e.entityid), []).append(int(e.tick))
            row = dict(r=e.total_rounds_played + 1, t=T(e.total_rounds_played, e.tick), tipo=tipo, x=x, y=y, dur=dur,
                       p=pid.get(sid, ""), tl="", lx="", ly="", gid=gid)
            if len(cand):
                c = cand.iloc[-1]; usados.add(cand.index[-1])
                lx, ly = px(c.user_X, c.user_Y)
                row.update(tl=T(e.total_rounds_played, c.tick), lx=lx, ly=ly)
            util.append(row)
    pd.DataFrame(util).sort_values(["r", "t"]).to_csv(pref + "_util.csv", index=False)

    # cegueiras
    bl = p.parse_event("player_blind", other=["total_rounds_played", "is_warmup_period"])
    if not isinstance(bl, pd.DataFrame) or bl.empty:
        pd.DataFrame(columns=["r", "t", "p", "dur", "a", "gid"]).to_csv(pref + "_cegueira.csv", index=False)
        print(len(tiros), len(util), 0); return
    bl = bl[~bl.is_warmup_period.astype(bool) & bl.total_rounds_played.isin(t0.keys())]
    cg = []
    for e in bl.itertuples():
        v, a = s(e.user_steamid), s(e.attacker_steamid)
        if v not in pid or e.blind_duration < 0.3:
            continue
        # a cegueira aponta a granada pelo entityid; o tick da detonação desfaz o reaproveitamento do entityid
        dt = [d for d in dets.get(int(e.entityid), []) if abs(d - int(e.tick)) <= 2] if not pd.isna(e.entityid) else []
        cg.append(dict(r=e.total_rounds_played + 1, t=T(e.total_rounds_played, e.tick), p=pid[v], dur=round(e.blind_duration, 2),
                       a=pid.get(a, ""), gid=f"{dt[0]}:{int(e.entityid)}" if len(dt) == 1 else ""))
    pd.DataFrame(cg).sort_values(["r", "t"]).to_csv(pref + "_cegueira.csv", index=False)
    print(len(tiros), len(util), len(cg))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
