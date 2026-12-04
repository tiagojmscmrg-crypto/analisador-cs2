"""Chance de vitória do round (lado TR) a cada 0,5 s: vivos, vida, equipamento, bomba e tempo."""
import numpy as np
import pandas as pd

TR = 64


def rounds_of(p):
    fe = p.parse_event("round_freeze_end", other=["total_rounds_played", "is_warmup_period"])
    fe = fe[~fe.is_warmup_period.astype(bool)].drop_duplicates("total_rounds_played", keep="last")
    re_ = p.parse_event("round_end")
    re_ = re_[re_.tick > fe.tick.min()].drop_duplicates("round", keep="last")
    end = {int(r): (int(t), w, rs) for r, t, w, rs in zip(re_["round"], re_.tick, re_.winner, re_.reason)}
    try:
        bp = p.parse_event("bomb_planted", other=["total_rounds_played"])
        plant = {int(r) + 1: int(t) for r, t in zip(bp.total_rounds_played, bp.tick)}
    except Exception:
        plant = {}
    out = []
    for r0, t0 in zip(fe.total_rounds_played.astype(int), fe.tick.astype(int)):
        r = r0 + 1
        if r in end and end[r][1] in ("T", "CT"):
            out.append(dict(r=r, t0=t0, t1=end[r][0], win=end[r][1], motivo=end[r][2], plant=plant.get(r)))
    return out


def estados(p, rounds, ticks_extra=None):
    """Estados nos ticks de amostra (a cada 0,5 s) de cada round."""
    ticks, meta = [], {}
    for R in rounds:
        for t in range(R["t0"], R["t1"], 32):
            ticks.append(t); meta[t] = R
    if ticks_extra:
        for t, R in ticks_extra:
            if t not in meta:
                ticks.append(t); meta[t] = R
    st = p.parse_ticks(["team_num", "is_alive", "health", "current_equip_value"], ticks=sorted(set(ticks)))
    st = st[st.team_num.isin([2, 3])]
    st["al"] = st.is_alive.astype(bool) & (st.health > 0)
    rows = []
    for tick, g in st.groupby("tick"):
        R = meta[int(tick)]
        a = g[g.al]
        aT = int((a.team_num == 2).sum()); aC = int((a.team_num == 3).sum())
        hT = a[a.team_num == 2].health.sum() / 100; hC = a[a.team_num == 3].health.sum() / 100
        eT = a[a.team_num == 2].current_equip_value.sum() / 1000; eC = a[a.team_num == 3].current_equip_value.sum() / 1000
        pl = R["plant"] is not None and tick >= R["plant"]
        tl = (40 - (tick - R["plant"]) / TR) if pl else (115 - (tick - R["t0"]) / TR)
        rows.append(dict(tick=int(tick), r=R["r"], aT=aT, aC=aC, hT=hT, hC=hC, eT=eT, eC=eC, pl=int(pl), tl=max(0.0, tl),
                         y=int(R["win"] == "T")))
    return pd.DataFrame(rows)


def feats(d):
    X = pd.DataFrame({
        "aT": d.aT, "aC": d.aC, "dif": d.aT - d.aC,
        "hdif": d.hT - d.hC,
        "eq": np.log((d.eT + 0.5) / (d.eC + 0.5)),
        "pl": d.pl,
        "pl_tl": d.pl * d.tl / 40,
        "npl_tl": (1 - d.pl) * d.tl / 115,
        "pl_aC": d.pl * d.aC,
        "npl_aT_tl": (1 - d.pl) * d.aT * (1 - d.tl / 115),
    })
    return X.values


# modelo treinado com as demos do painel (regressão logística); coeficientes guardados aqui para não depender do scikit-learn
COEF = np.array([-0.006775704672475036, -0.16198614034666514, 0.1552104356741463, 0.8437958927330524, 1.1893351889255817,
                 3.0515995039315884, 0.5204996243549115, 2.0537417493779464, -0.21495673752703848, 0.2674621431576416])
INTERC = -1.2015202568804875


def prob_T(model, d):
    pT = 1 / (1 + np.exp(-(feats(d) @ COEF + INTERC)))
    pT = np.where(d.aC == 0, 1.0, pT)
    pT = np.where((d.aT == 0) & (d.pl == 0), 0.0, pT)
    return pT


