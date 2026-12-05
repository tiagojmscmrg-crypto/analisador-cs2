"""Momentos-chave de uma partida para o coach do replay: acertos e erros seus, com a mudança na chance de
vitória do time, o texto do coach e "como corrigir"; resumo de cada round; curva de chance de vitória."""
import json, re
import numpy as np
import pandas as pd
from demoparser2 import DemoParser
from .winprob import rounds_of, estados, prob_T
from .recursos import recurso

ME = ""  # Steam ID do jogador (definido por pacote.analisa)
TR = 64
MD = json.load(open(recurso('map_data.json'), encoding='utf-8'))
ARMA = {"ak47": "AK-47", "m4a1_silencer": "M4A1-S", "m4a1": "M4A4", "awp": "AWP", "usp_silencer": "USP-S", "glock": "Glock",
        "p250": "P250", "deagle": "Desert Eagle", "famas": "FAMAS", "galilar": "Galil", "ssg08": "Scout", "mac10": "MAC-10",
        "mp9": "MP9", "elite": "Dual Berettas", "hegrenade": "HE", "inferno": "molotov", "tec9": "Tec-9", "fiveseven": "Five-SeveN",
        "cz75a": "CZ75", "ump45": "UMP", "aug": "AUG", "sg556": "SG 553", "hkp2000": "P2000", "mp7": "MP7", "p90": "P90",
        "xm1014": "XM1014", "nova": "Nova", "mag7": "MAG-7", "taser": "Zeus", "mp5sd": "MP5-SD"}
GRAN = {"Flashbang": "flash", "Smoke Grenade": "smoke", "High Explosive Grenade": "HE", "Molotov": "molotov",
        "Incendiary Grenade": "incendiária", "Decoy Grenade": "decoy"}
NADE_W = {"flashbang", "smokegrenade", "hegrenade", "molotov", "incgrenade"}


def s(x):
    return "" if pd.isna(x) else str(x)


MAPA_ATUAL = {"mp": None}


def lugar(n, xy=None):
    n = s(n)
    if not n:
        return "no meio do mapa"
    m = re.match(r"Bombsite([AB])$", n)
    if m:
        return f"no bomb {m.group(1)}"
    n = n.replace("Topof", "TopOf").replace("of", "Of") if "of" in n else n
    t = re.sub(r"(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])", " ", n).replace("Of ", "of ")
    if t == "T Spawn":
        t = "TR Spawn"
    return "no " + t


def arma(w):
    w = s(w).replace("weapon_", "")
    if "knife" in w or "bayonet" in w:
        return "faca"
    return ARMA.get(w, w)


def pct(v):
    return "?" if v is None else f"{round(100 * v)}%"


def run(path, pref):
    p = DemoParser(path)
    MAPA_ATUAL["mp"] = p.parse_header()["map_name"]
    m = MD[MAPA_ATUAL["mp"]]
    px = lambda x, y: (round((x - m["pos_x"]) / m["scale"], 1), round((m["pos_y"] - y) / m["scale"], 1))
    model = None
    R = rounds_of(p)
    Rd = {x["r"]: x for x in R}

    de = p.parse_event("player_death", player=["X", "Y", "last_place_name", "team_num"], other=["total_rounds_played", "is_warmup_period"])
    de = de[~de.is_warmup_period.astype(bool)].copy()
    for c in ("attacker_steamid", "user_steamid", "assister_steamid"):
        de[c] = de[c].map(s)
    de["r"] = de.total_rounds_played.astype(int) + 1
    de = de[de.r.isin(Rd)]
    # só o que acontece entre o fim do freeze e o fim do round (mortes depois do fim do round ficam de fora)
    de = de[[Rd[r]["t0"] <= t <= Rd[r]["t1"] for r, t in zip(de.r, de.tick)]]
    hu = p.parse_event("player_hurt", player=["team_num"], other=["total_rounds_played", "is_warmup_period"])
    hu = hu[~hu.is_warmup_period.astype(bool)].copy()
    hu["attacker_steamid"] = hu.attacker_steamid.map(s); hu["user_steamid"] = hu.user_steamid.map(s)
    hu["r"] = hu.total_rounds_played.astype(int) + 1
    bl = p.parse_event("player_blind", player=["team_num"], other=["total_rounds_played", "is_warmup_period"])
    bl = bl[~bl.is_warmup_period.astype(bool)].copy()
    bl["attacker_steamid"] = bl.attacker_steamid.map(s); bl["user_steamid"] = bl.user_steamid.map(s)
    bl["r"] = bl.total_rounds_played.astype(int) + 1
    wf = p.parse_event("weapon_fire", other=["total_rounds_played", "is_warmup_period"])
    wf = wf[~wf.is_warmup_period.astype(bool)].copy()
    wf["user_steamid"] = wf.user_steamid.map(s); wf["w"] = wf.weapon.str.replace("weapon_", "", regex=False)
    bp = p.parse_event("bomb_planted", player=["X", "Y", "last_place_name"], other=["total_rounds_played"])
    bp["user_steamid"] = bp.user_steamid.map(s); bp["r"] = bp.total_rounds_played.astype(int) + 1
    try:
        bd = p.parse_event("bomb_defused", player=["X", "Y", "last_place_name"], other=["total_rounds_played"])
        bd["user_steamid"] = bd.user_steamid.map(s); bd["r"] = bd.total_rounds_played.astype(int) + 1
    except Exception:
        bd = pd.DataFrame(columns=["user_steamid", "r", "tick"])

    # meu time em cada round e nomes
    t0s = [x["t0"] for x in R]
    st0 = p.parse_ticks(["team_num", "name"], ticks=t0s)
    st0["steamid"] = st0.steamid.astype(str)
    t2r = {x["t0"]: x["r"] for x in R}
    st0["r"] = st0.tick.map(t2r)
    team = {(r, sid): int(t) for r, sid, t in zip(st0.r, st0.steamid, st0.team_num) if t == t and r == r}
    nome = dict(zip(st0.steamid, st0.name))
    meu = {r: team.get((r, ME)) for r in Rd}

    # chance de vitória: curva (a cada 0,5 s) e estados antes/depois de cada evento
    extra = []
    for d in de.itertuples():
        extra += [(int(d.tick) - 1, Rd[d.r]), (int(d.tick) + 1, Rd[d.r])]
    for d in bp.itertuples():
        if d.r in Rd:
            extra += [(int(d.tick) - 1, Rd[d.r]), (int(d.tick) + 1, Rd[d.r])]
    E = estados(p, R, extra)
    E["pT"] = prob_T(model, E)
    pT = dict(zip(E.tick, E.pT))
    import bisect
    tks = sorted(pT)

    def P(r, tick):
        v = pT.get(tick)
        if v is None and tks:  # instante sem leitura (jogador desconectado, fim de round): usa o mais próximo
            i = bisect.bisect_left(tks, tick)
            viz = [t for t in tks[max(0, i - 1):i + 1] if abs(t - tick) <= 64]
            if viz:
                v = pT[min(viz, key=lambda t: abs(t - tick))]
        if v is None or meu.get(r) not in (2, 3):
            return None
        return v if meu[r] == 2 else 1 - v

    curva = E[E.tick.isin({t for x in R for t in range(x["t0"], x["t1"], 32)})].copy()
    curva["p"] = [P(r, t) for r, t in zip(curva.r, curva.tick)]
    curva["t"] = [round((t - Rd[r]["t0"]) / TR, 2) for r, t in zip(curva.r, curva.tick)]
    curva[["r", "t", "p"]].round(3).sort_values(["r", "t"]).to_csv(pref + "_prob.csv", index=False)

    # posições de todos nos ticks das minhas mortes (para saber se eu estava sozinho) e inventário
    minhas = de[de.user_steamid == ME]
    pos = p.parse_ticks(["X", "Y", "team_num", "is_alive", "inventory"], ticks=[int(t) - 1 for t in minhas.tick]) if len(minhas) else pd.DataFrame()
    if len(pos):
        pos["steamid"] = pos.steamid.astype(str)

    out = []

    def add(r, tick, tipo, cat, titulo, texto, corrigir="", x=None, y=None, antes=None, depois=None, rotulo=""):
        dl = None if antes is None or depois is None else round(100 * (((depois if depois is not None else antes) - antes)))
        out.append(dict(r=r, t=round((tick - Rd[r]["t0"]) / TR, 2), tipo=tipo, cat=cat, titulo=titulo, texto=texto,
                        corrigir=corrigir, delta=dl if dl is not None else "", x=x if x is not None else "", y=y if y is not None else "",
                        rotulo=rotulo or titulo))

    for r, g in de.groupby("r"):
        g = g.sort_values("tick")
        mt = meu[r]
        planta = Rd[r]["plant"]
        primeira = g.iloc[0]
        mortes_time = []  # (tick, vítima, assassino) de colegas meus
        ultima_kill = None
        for d in g.itertuples():
            tk = int(d.tick)
            a, u = d.attacker_steamid, d.user_steamid
            antes, depois = P(r, tk - 1), P(r, tk + 1)
            if team.get((r, u)) == mt and u != ME:
                mortes_time.append((tk, u, a))
            # minhas kills
            if a == ME and u != ME and team.get((r, u)) != mt:
                xy = px(d.attacker_X, d.attacker_Y)
                lg = lugar(d.attacker_last_place_name, xy)
                ultima_kill = (tk, s(d.user_name), antes)
                det = arma(d.weapon) + (" na cabeça" if d.headshot else "") + (" através da smoke" if d.thrusmoke else "") + \
                    (" mesmo cego" if d.attackerblind else "")
                troca = [x for x in mortes_time if x[2] == u and tk - x[0] <= 5 * TR]
                ch = f"A chance do time foi de {pct(antes)} para {pct(depois)}." if antes is not None else ""
                if d.Index == primeira.name:
                    add(r, tk, "ok", "abertura", f"Abertura vencida {lg}",
                        f"Você abriu o round matando {d.user_name} com {det}. {ch}", "", *xy, antes, depois)
                elif troca:
                    col = nome.get(troca[-1][1], "colega")
                    add(r, tk, "ok", "troca", f"Trade do {col}",
                        f"Quando o {col} morreu, você matou {d.user_name} em seguida, {lg}, com {det}. {ch}", "", *xy, antes, depois)
                elif planta and tk > planta and mt == 2:
                    add(r, tk, "ok", "posplant", f"Kill pós-plant {lg}",
                        f"Com a bomba plantada, você segurou o pós-plant e matou {d.user_name} com {det}. {ch}", "", *xy, antes, depois)
                elif planta and tk > planta and mt == 3:
                    add(r, tk, "ok", "retake", f"Kill no retake {lg}",
                        f"Com a bomba plantada, você entrou no retake e matou {d.user_name} com {det}. {ch}", "", *xy, antes, depois)
                elif antes is not None and ((depois if depois is not None else antes) - antes) >= 0.08:
                    add(r, tk, "ok", "kill", f"Kill importante {lg}",
                        f"Você matou {d.user_name} com {det}. {ch}", "", *xy, antes, depois)
            # minhas mortes
            if u == ME:
                xy = px(d.user_X, d.user_Y)
                lg = lugar(d.user_last_place_name, xy)
                assassino = s(d.attacker_name) or "o mundo"
                ch = f"A chance do time caiu de {pct(antes)} para {pct(depois)}." if antes is not None else ""
                # colega mais perto
                pp = pos[pos.tick == tk - 1] if len(pos) else pd.DataFrame()
                me_row = pp[pp.steamid == ME]
                dist = None
                inv = []
                if len(me_row):
                    mx, my = float(me_row.X.iloc[0]), float(me_row.Y.iloc[0])
                    inv = list(me_row.inventory.iloc[0]) if me_row.inventory.iloc[0] is not None else []
                    col = pp[(pp.team_num == mt) & (pp.steamid != ME) & pp.is_alive.astype(bool)]
                    if len(col):
                        dist = float(np.min(np.hypot(col.X - mx, col.Y - my))) / 39.37  # metros
                gran = [GRAN[i] for i in inv if i in GRAN]
                # foi trocado?
                trocado = ((g.tick > tk) & (g.tick <= tk + 5 * TR) & (g.user_steamid == a) & (g.attacker_steamid != ME)).any()
                # usei granada nos 4 s antes?
                usei = ((wf.user_steamid == ME) & wf.w.isin(NADE_W) & (wf.tick >= tk - 4 * TR) & (wf.tick <= tk)).any()
                bolso = f" Você morreu com {', '.join(gran)} sem usar." if gran else ""
                uk = ultima_kill if (ultima_kill and tk - ultima_kill[0] <= 5 * TR) else None
                if uk and uk[2] is not None and depois is not None and depois - uk[2] > 0:
                    seg = str(round((tk - uk[0]) / TR, 1)).replace(".", ",")
                    add(r, tk, "neutro", "troca_fav", f"Troca favorável {lg}",
                        f"Você matou {uk[1]} e morreu {seg} s depois para {assassino}. No saldo, a chance do time foi de {pct(uk[2])} para {pct(depois)}: a troca valeu.{bolso}",
                        "Depois da kill, não continue avançando: recue para trás da cobertura, mire por onde a rotação chega e avise a kill para o time.",
                        *xy, uk[2], depois, rotulo="Troca favorável")
                elif d.Index == primeira.name:
                    if not usei and any(x in gran for x in ("flash", "smoke", "molotov", "incendiária")):
                        add(r, tk, "erro", "entrada", f"Entrada {lg} sem utilitária",
                            f"Você pegou o primeiro duelo {lg} sem jogar granada e {assassino} te viu primeiro. {ch}{bolso}",
                            "Antes de entrar, jogue a flash ou a smoke no ângulo, ou espere o companheiro para a troca.",
                            *xy, antes, depois, rotulo=f"Entrada sem utilitária")
                    else:
                        add(r, tk, "erro", "abertura", f"Abertura perdida {lg}",
                            f"Você foi o primeiro a morrer no round, para {assassino} com {arma(d.weapon)}. {ch}{bolso}",
                            "Evite o duelo seco no começo do round: segure o ângulo com um colega perto ou use utilitária antes de aparecer.",
                            *xy, antes, depois)
                elif not trocado and (dist is None or dist > 15) and antes is not None and antes >= 0.15:
                    longe = f"o colega mais perto estava a {round(dist)} m" if dist is not None else "não havia colega vivo"
                    add(r, tk, "erro", "sozinho", f"Sozinho {lg}",
                        f"Você morreu para {assassino} e ninguém trocou: {longe}. {ch}{bolso}",
                        "Jogue a até uns 10 m de um colega, perto o bastante para ele trocar sua morte.", *xy, antes, depois)
                elif not trocado and gran and len(gran) >= 2 and antes is not None and antes >= 0.15:
                    add(r, tk, "erro", "bolso", f"Morreu com granadas no bolso",
                        f"Você morreu {lg} para {assassino}.{bolso} {ch}",
                        "Use a utilitária antes de pegar o duelo: uma granada guardada não ajuda o time depois que você morre.", *xy, antes, depois)
        # plant e defuse meus
        for b in bp[(bp.r == r) & (bp.user_steamid == ME)].itertuples():
            tk = int(b.tick)
            e = E[E.tick == tk - 1]
            aT, aC = (int(e.aT.iloc[0]), int(e.aC.iloc[0])) if len(e) else (None, None)
            xy = px(b.user_X, b.user_Y)
            site = lugar(b.user_last_place_name)
            antes, depois = P(r, tk - 1), P(r, tk + 1)
            if aT is not None and aT > aC:
                add(r, tk, "ok", "plant", f"Plant {site} com vantagem",
                    f"Plantar com {aT} contra {aC} tirou o CT da defesa e deu tempo ao time. Repita esse plant sempre que tiver superioridade numérica.",
                    "", *xy, antes, depois)
            else:
                add(r, tk, "ok", "plant", f"Plant {site}",
                    f"Você plantou com {aT} contra {aC}. Agora o CT precisa vir até a bomba: segure um ângulo de pós-plant em vez de procurar duelo.",
                    "", *xy, antes, depois)
        for b in bd[(bd.r == r) & (bd.user_steamid == ME)].itertuples():
            add(r, int(b.tick), "ok", "defuse", "Defuse da bomba", "Você desarmou a bomba e garantiu o round.", "", *px(b.user_X, b.user_Y))

    # flashes minhas
    mb = bl[(bl.attacker_steamid == ME) & (bl.user_steamid != ME)]
    for (r, tk), g in mb.groupby(["r", "tick"]):
        if r not in Rd:
            continue
        mt = meu[r]
        ini = g[g.user_team_num != mt]; ali = g[g.user_team_num == mt]
        ini = ini[ini.blind_duration > 1.0]; ali = ali[ali.blind_duration > 1.0]
        tk = int(tk)
        mortos = de[(de.r == r) & de.user_steamid.isin(ini.user_steamid) & (de.tick >= tk) & (de.tick <= tk + 3 * TR)
                    & de.attacker_steamid.map(lambda a: team.get((r, a)) == mt)]
        if len(ali) and not len(ini):
            ns = ", ".join(nome.get(x, "?") for x in ali.user_steamid)
            add(r, tk, "erro", "flash_aliado", "Flash no companheiro",
                f"Você cegou {ns} com a flash ({ali.blind_duration.sum():.1f} s no total) e nenhum inimigo.".replace(".", ",", 1).replace(" s no", " s no"),
                "Antes de jogar a flash, espere o companheiro passar ou escolha um ponto de impacto que não toque nele.")
        elif len(mortos):
            add(r, tk, "ok", "flash_kill", "Flash que rendeu kill",
                f"Sua flash cegou {len(ini)} inimigo{'s' if len(ini) > 1 else ''} e o time matou {len(mortos)} deles logo em seguida.")
        elif len(ini) >= 2 or (len(ini) and ini.blind_duration.max() >= 4):
            add(r, tk, "ok", "flash_boa", "Flash bem jogada",
                f"Sua flash cegou {len(ini)} inimigo{'s' if len(ini) > 1 else ''} por até {ini.blind_duration.max():.1f} s.".replace(".", ",", 1).replace(", s", " s"))
    # dano que tomei de granada inimiga (parado no fogo / na HE)
    mh = hu[(hu.user_steamid == ME) & hu.weapon.isin(["inferno", "hegrenade"])]
    mh = mh[np.array([team.get((r, a)) != meu.get(r) for r, a in zip(mh.r, mh.attacker_steamid)], dtype=bool)]
    for (r, w), g in mh.groupby(["r", "weapon"]):
        if r not in Rd:
            continue
        tot = int(g.dmg_health.sum())
        if tot >= 25:
            tk = int(g.tick.min())
            if w == "inferno":
                add(r, tk, "erro", "fogo", "Parado no fogo",
                    f"Você tomou {tot} de dano do molotov inimigo.", "Saia da área do fogo pelo caminho mais curto ou recue; não troque tiro parado dentro do molotov.")
            else:
                add(r, tk, "erro", "he", "Parado na linha da HE",
                    f"Você tomou {tot} de dano de HE inimiga.", "Quando ouvir a granada quicando, saia da linha dela ou recue para trás de uma parede.")

    M = pd.DataFrame(out).sort_values(["r", "t"])
    M.to_csv(pref + "_momentos.csv", index=False)

    # resumo de cada round
    MOT = {"t_killed": "eliminando o TR", "ct_killed": "eliminando o CT", "bomb_exploded": "com a bomba explodindo",
           "bomb_defused": "com a bomba desarmada", "time_ran_out": "segurando até o tempo acabar"}
    res = []
    v = dd = 0
    for x in R:
        r = x["r"]
        ganhou = (x["win"] == "T") == (meu[r] == 2)
        v += ganhou; dd += (not ganhou)
        mr = M[M.r == r] if len(M) else M
        frase = f"Seu time {'ganhou' if ganhou else 'perdeu'} o round {MOT.get(x['motivo'], '')}."
        if x["motivo"] == "bomb_exploded" and meu[r] == 3:
            frase = "Seu time perdeu o round com a bomba explodindo."
        if x["motivo"] == "bomb_defused" and meu[r] == 2:
            frase = "Seu time perdeu o round com a bomba desarmada."
        if x["motivo"] == "time_ran_out":
            frase = "Seu time ganhou o round segurando até o tempo acabar." if ganhou else "Seu time perdeu o round: o tempo acabou sem a bomba plantada."
        if x["motivo"] in ("t_killed", "ct_killed"):
            frase = f"Seu time {'ganhou' if ganhou else 'perdeu'} o round " + ("eliminando os adversários." if ganhou else "com todos eliminados.")
        k = int(((de.r == r) & (de.attacker_steamid == ME) & de.user_steamid.map(lambda u: team.get((r, u)) != meu[r])).sum())
        morreu = bool(((de.r == r) & (de.user_steamid == ME)).any())
        frase += f" Você fez {k} kill{'s' if k != 1 else ''}" + (" e morreu." if morreu else " e sobreviveu.")
        if len(mr) and (mr.delta != "").any():
            mm = mr[mr.delta != ""].copy(); mm["d"] = mm.delta.astype(float)
            top = mm.loc[mm.d.abs().idxmax()]
            if abs(top.d) >= 5:
                frase += f" Momento que mais pesou: {top.titulo[0].lower() + top.titulo[1:]} ({'+' if top.d > 0 else ''}{int(top.d)}%)."
        res.append(dict(r=r, ganhou=ganhou, meu=v, adv=dd, motivo=x["motivo"], t_fim=round((x["t1"] - x["t0"]) / TR, 2), resumo=frase))
    pd.DataFrame(res).to_csv(pref + "_resumo.csv", index=False)
    print(len(M), M.cat.value_counts().to_dict())


