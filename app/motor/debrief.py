"""Debrief e Treino de decisões de uma partida já analisada.

Lê rp/rp_<k>.json (o mesmo pacote do Replay 2D e do Coach) e grava rp/deb_<k>.json com:
  lances      — um registro por confronto seu (você x um adversário) e por momento do Coach sem duelo
  rounds_deb  — resumo de cada round para a faixa do Debrief
  decisoes    — momentos para o treino "O que você faria?" (abertura, flash, pós-plant, retake, guardar)
  gran_efeito — efeito de cada granada (cegos, kills e mortes do time nos 5 s seguintes)
  placar      — números de cada jogador da partida (para comparar você com os outros 9)
  extra       — KAST e aberturas da partida (somados no histórico)
Com a demo disponível, também lê do arquivo quando cada inimigo estava no radar do seu time
(registro de avistamento do jogo), para o treino mostrar só o que o time sabia.
"""
import json
import math

import pandas as pd

from . import lugares

JANELA = 4.0      # s sem interação com o mesmo adversário encerra o confronto
PRE_TIRO = 1.5    # tiros até 1,5 s antes da 1ª interação contam como abertura do duelo
TROCA = 5.0       # s para considerar troca
APOIO_M = 15.0    # colega a até 15 m consegue trocar
TR = 64

GRANADAS = {'Flashbang': 'flash', 'Smoke Grenade': 'smoke', 'High Explosive Grenade': 'HE', 'HE Grenade': 'HE', 'Molotov': 'molotov',
            'Incendiary Grenade': 'incendiária', 'Decoy Grenade': 'decoy'}
PRECO = {'Glock-18': 0, 'USP-S': 0, 'P2000': 0, 'P250': 300, 'Dual Berettas': 300, 'Tec-9': 500, 'Five-SeveN': 500, 'CZ75-Auto': 500,
         'Desert Eagle': 700, 'R8 Revolver': 600, 'MAC-10': 1050, 'MP9': 1250, 'MP7': 1500, 'MP5-SD': 1500, 'UMP-45': 1200, 'P90': 2350,
         'PP-Bizon': 1400, 'Nova': 1050, 'XM1014': 2000, 'Sawed-Off': 1100, 'MAG-7': 1300, 'M249': 5200, 'Negev': 1700,
         'Galil AR': 1800, 'FAMAS': 1950, 'AK-47': 2700, 'M4A4': 3100, 'M4A1-S': 2900, 'SG 553': 3000, 'AUG': 3300, 'SSG 08': 1700,
         'AWP': 4750, 'G3SG1': 5000, 'SCAR-20': 5000, 'Flashbang': 200, 'Smoke Grenade': 300, 'High Explosive Grenade': 300,
         'Molotov': 400, 'Incendiary Grenade': 500, 'Decoy Grenade': 50, 'Zeus x27': 200}


def _n(v):
    if v is None or v == '':
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(f) else f


def _df(t):
    df = pd.DataFrame(t['v'], columns=t['c'])
    for c in df.columns:
        conv = pd.to_numeric(df[c], errors='coerce')
        if len(df) and conv.notna().sum() >= max(1, int(0.8 * (df[c].astype(str) != '').sum())) and c not in ('nome', 'a', 'v', 'inv', 'arma', 'texto', 'titulo', 'corrigir', 'cat', 'tipo', 'resumo', 'rotulo', 'motivo', 'side', 'won', 'ganhou', 'eu', 'hs', 'gid'):
            df[c] = conv
    return df


def _bool(v):
    return str(v).lower() == 'true'


def _equip(inv, ar, hl):
    v = sum(PRECO.get(i.strip(), 0) for i in str(inv or '').split('|'))
    a = _n(ar) or 0
    if a > 0:
        v += 1000 if _bool(hl) or str(hl) == '1' else 650
    return v


def _compra(r, eq_medio, pistolas):
    if r in pistolas:
        return 'pistol'
    if eq_medio < 1500:
        return 'eco'
    if eq_medio < 3000:
        return 'force'
    if eq_medio < 4000:
        return 'semi'
    return 'full'


def gera(k, dem=None, sid=None, so=None):
    """Lê rp/rp_<k>.json e grava rp/deb_<k>.json. Devolve um resumo curto.

    so: partes da demo a refazer (None = todas); as demais são mantidas do deb_<k>.json anterior."""
    d = json.load(open(f'rp/rp_{k}.json', encoding='utf-8'))
    tab = {n: _df(t) for n, t in d['tabelas'].items()}
    radar = d['radar']
    mpx = float(d['escala']) * 0.0254
    J = tab['replay_jogadores']
    nome = {int(p): str(n) for p, n in zip(J.p, J.nome)}
    pid = {n: p for p, n in nome.items()}
    eus = [int(p) for p, e in zip(J.p, J.eu) if _bool(e)]
    if not eus:
        raise ValueError('jogador não encontrado na partida')
    EU = eus[0]
    T = tab['replay_tiros']
    E = tab['replay_eventos']
    U = tab['replay_util']
    CG = tab.get('replay_cegueira', pd.DataFrame(columns=['r', 't', 'p', 'dur', 'a', 'gid']))
    S = tab['replay_estado']
    R = tab['replay_rounds']
    P = tab.get('replay_prob', pd.DataFrame(columns=['r', 't', 'p']))
    M = tab.get('replay_momentos', pd.DataFrame(columns=['r', 't', 'tipo', 'cat', 'titulo', 'texto', 'corrigir']))
    RS0 = tab.get('replay_resumo', pd.DataFrame(columns=['r']))
    for df_, cs in ((P, ['r', 't', 'p']), (M, ['r', 't']), (RS0, ['r'])):
        for c in cs:
            if c in df_:
                df_[c] = pd.to_numeric(df_[c], errors='coerce')

    # quadros: (r, p) -> lista de trechos (tm, t0, dt, xs, ys, ws, hs)
    Q = {}
    for r, p, tm, t0, dt, xs, ys, ws, hs in d['quadros']:
        Q.setdefault((int(r), int(p)), []).append((int(tm), float(t0), float(dt), xs, ys, ws, hs))
    rounds_ = sorted({r for r, _ in Q})

    def quadro(r, p, t):
        segs = Q.get((r, p))
        if not segs:
            return None
        esc = None
        for s in segs:
            if s[1] <= t + 1e-6:
                esc = s
        if esc is None:
            esc = segs[0]
        tm, t0, dt, xs, ys, ws, hs = esc
        i = max(0, min(len(xs) - 1, int(math.floor((t - t0) / dt + 1e-6))))
        return dict(x=float(xs[i]), y=float(ys[i]), yaw=float(ws[i]), hp=int(hs[i]), lw=0, tm=tm)

    def time_de(r, p):
        segs = Q.get((r, p))
        return segs[0][0] if segs else None

    est = {r: g.sort_values('t') for r, g in S.groupby('r')}

    def estado(r, p, t):
        g = est.get(r)
        if g is None:
            return {}
        g = g[(g.p == p) & (g.t <= t + 1e-6)]
        return g.iloc[-1].to_dict() if len(g) else {}

    def pr(r, t, depois=False):
        g = P[P.r == r]
        if not len(g):
            return None
        g2 = g[g.t >= t] if depois else g[g.t <= t]
        if not len(g2):
            g2 = g
        return float(g2.iloc[0 if depois else -1].p)

    def vivos(r, t, tm):
        n = 0
        for p in nome:
            if time_de(r, p) != tm:
                continue
            q = quadro(r, p, t)
            if q and q['hp'] > 0:
                n += 1
        return n

    def lugar(x, y):
        try:
            return lugares.nome(radar, x, y) or ''
        except Exception:
            return ''

    kills = E[E.tipo == 'kill'].copy()
    kills['ap'] = kills.a.map(pid)
    kills['vp'] = kills.v.map(pid)
    for c in ('r', 't'):
        kills[c] = pd.to_numeric(kills[c], errors='coerce')
    ganhou_r = {int(r): _bool(w) for r, w in zip(R.r, R.won)}
    lado_r = {int(r): ('CT' if s == 'CT' else 'TR') for r, s in zip(R.r, R.side)}
    n_rounds = len(R)
    meio = 12 if n_rounds > 12 else 15
    pistolas = {1, meio + 1}

    # resumo por round (do Coach; sem ele, montado do resultado dos rounds)
    if len(RS0) and 'meu' in RS0:
        RS = RS0.set_index('r')
    else:
        m_ = a_ = 0
        lin = []
        for r in sorted(ganhou_r):
            m_ += ganhou_r[r]
            a_ += not ganhou_r[r]
            fim = kills[kills.r == r].t.max()
            lin.append(dict(r=r, ganhou=str(ganhou_r[r]), meu=m_, adv=a_, motivo='', t_fim=_n(fim) or 0))
        RS = pd.DataFrame(lin).set_index('r') if lin else pd.DataFrame(columns=['ganhou', 'meu', 'adv', 'motivo', 't_fim'])

    # ---------- economia por round (estimada pelo equipamento no começo do round) ----------
    eco = {}
    for r in rounds_:
        g = est.get(r)
        tot = {}
        eq_eu = None
        for p in nome:
            tm = time_de(r, p)
            if tm is None or g is None:
                continue
            gg = g[g.p == p]
            if not len(gg):
                continue
            row = gg[gg.t <= 3].iloc[-1] if len(gg[gg.t <= 3]) else gg.iloc[0]
            v = _equip(row.get('inv'), row.get('ar'), row.get('hl'))
            tot.setdefault(tm, []).append(v)
            if p == EU:
                eq_eu = v
        eco[r] = (tot, eq_eu)

    # ---------- gran_efeito: efeito de cada granada lançada ----------
    gran = []
    for q in U.itertuples():
        r = int(q.r)
        p = None if _n(q.p) is None else int(q.p)
        if p is None or p not in nome:
            continue
        tm = time_de(r, p)
        t = float(q.t)
        tipo = {'he': 'HE'}.get(str(q.tipo), str(q.tipo))
        g = dict(partida=k, mapa=d['mapa'], radar=radar, r=r, t=round(t, 2), tipo=tipo, quem=nome[p], eu=p == EU,
                 lado='CT' if tm == 3 else 'TR', x=_n(q.x), y=_n(q.y), destino=lugar(_n(q.x) or 0, _n(q.y) or 0),
                 t_lanc=_n(getattr(q, 'tl', None)), lx=_n(getattr(q, 'lx', None)), ly=_n(getattr(q, 'ly', None)), status='estourou')
        g['origem'] = lugar(g['lx'], g['ly']) if g['lx'] is not None else ''
        kk = kills[(kills.r == r) & (kills.t >= t) & (kills.t <= t + 5)]
        g['kills_5s'] = int(sum(1 for x in kk.itertuples() if not pd.isna(x.ap) and time_de(r, int(x.ap)) == tm))
        g['mortes_5s'] = int(sum(1 for x in kk.itertuples() if not pd.isna(x.vp) and time_de(r, int(x.vp)) == tm))
        if tipo == 'flash':
            gid = str(getattr(q, 'gid', '') or '')
            cg = CG[(CG.gid.astype(str) == gid)] if gid and len(CG) else CG.iloc[0:0]
            ini = ali = 0
            ini_s = ali_s = eu_c = 0.0
            nomes = []
            for c in cg.itertuples():
                v = int(c.p)
                du = float(c.dur)
                if v == EU:
                    eu_c = du
                if v == p:
                    nomes.append(f'{nome.get(v, "?")} {du:.1f}s')
                    continue
                if time_de(r, v) == tm:
                    ali += 1
                    ali_s += du
                else:
                    ini += 1
                    ini_s += du
                nomes.append(f'{nome.get(v, "?")} {du:.1f}s')
            g.update(ini_cegos=ini, ali_cegos=ali, ini_cego_s=round(ini_s, 1), ali_cego_s=round(ali_s, 1), eu_cego=round(eu_c, 1),
                     cegos_nomes=', '.join(nomes))
        gran.append(g)
    G = pd.DataFrame(gran)

    # ---------- lances ----------
    lances, rounds_out = [], []
    for r in rounds_:
        tm_eu = time_de(r, EU)
        if tm_eu is None:
            continue

        def inim(p):
            return p is not None and not (isinstance(p, float) and math.isnan(p)) and time_de(r, int(p)) not in (None, tm_eu)
        TT = T[T.r == r]
        KK = kills[kills.r == r]
        K0 = KK[KK.t >= 0]
        it = []
        for q in TT[TT.tipo == 'acerto'].itertuples():
            v = None if _n(q.v) is None else int(q.v)
            dano = _n(q.dano) or 0
            if q.p == EU and inim(v):
                it.append((float(q.t), v, 'dano', EU, v, dano))
            elif v == EU and inim(q.p):
                it.append((float(q.t), int(q.p), 'dano', int(q.p), EU, dano))
        for q in KK.itertuples():
            if q.ap == EU and inim(q.vp):
                it.append((float(q.t), int(q.vp), 'kill', EU, int(q.vp), q.arma))
            elif q.vp == EU and inim(q.ap):
                it.append((float(q.t), int(q.ap), 'kill', int(q.ap), EU, q.arma))
        it.sort(key=lambda x: (x[0], x[2]))
        grupos = {}
        for x in it:
            grupos.setdefault(x[1], []).append(x)
        confs = []
        for adv, xs in grupos.items():
            cur = [xs[0]]
            for x in xs[1:]:
                ult_k = next((y for y in reversed(cur) if y[2] == 'kill'), None)
                if ult_k is not None and x[0] - ult_k[0] <= 0.25:
                    cur.append(x)
                elif x[0] - cur[-1][0] > JANELA or ult_k is not None:
                    confs.append((adv, cur))
                    cur = [x]
                else:
                    cur.append(x)
            confs.append((adv, cur))
        for adv, xs in confs:
            t_int = xs[0][0]
            t_fim = xs[-1][0]
            tir = TT[(TT.tipo == 'tiro') & (TT.p.isin([EU, adv])) & (TT.t >= t_int - PRE_TIRO) & (TT.t <= t_fim)]
            t_tiro1 = float(tir.t.min()) if len(tir) else None
            quem_tiro1 = int(tir.sort_values('t').p.iloc[0]) if len(tir) else None
            danos = [x for x in xs if x[2] == 'dano']
            t_dano1 = danos[0][0] if danos else None
            kx = [x for x in xs if x[2] == 'kill']
            t_elim = kx[0][0] if kx else None
            morto = kx[0][4] if kx else None
            t0 = min(v for v in (t_tiro1, t_int) if v is not None)
            eu = quadro(r, EU, t0)
            av = quadro(r, adv, t0)
            if not eu or not av:
                continue
            dist = math.hypot(eu['x'] - av['x'], eu['y'] - av['y']) * mpx
            se = estado(r, EU, t0)
            sa = estado(r, adv, t0)
            t_troca = quem_troca = None
            if t_elim is not None:
                mat = EU if morto == adv else adv
                nx = KK[(KK.vp == mat) & (KK.t > t_elim) & (KK.t <= t_elim + TROCA)]
                if len(nx):
                    t_troca = float(nx.t.iloc[0])
                    quem_troca = nome.get(nx.ap.iloc[0], '?') if not pd.isna(nx.ap.iloc[0]) else '?'
            col = []
            for p in nome:
                if p == EU or time_de(r, p) != tm_eu:
                    continue
                q = quadro(r, p, t0)
                if q and q['hp'] > 0:
                    col.append((math.hypot(q['x'] - eu['x'], q['y'] - eu['y']) * mpx, nome[p]))
            col.sort()
            UU = U[(U.r == r) & (U.t >= t0 - 3) & (U.t <= t0 + 2)]
            util_col, util_minha = [], []
            for q in UU.itertuples():
                if _n(q.p) is None:
                    continue
                p = int(q.p)
                dd = min(math.hypot(q.x - eu['x'], q.y - eu['y']), math.hypot(q.x - av['x'], q.y - av['y'])) * mpx
                if dd > 25:
                    continue
                txt = f"{q.tipo} de {nome.get(p, '?')} estourou {abs(t0 - q.t):.1f} s {'antes' if q.t <= t0 else 'depois'} a {dd:.0f} m".replace('.', ',')
                if p == EU:
                    util_minha.append(txt)
                elif time_de(r, p) == tm_eu:
                    util_col.append(txt)
            ant = K0[K0.t < t0].sort_values('t').tail(2)
            dep = K0[K0.t > t_fim].sort_values('t').head(2)

            def fmtk(dd):
                return ' | '.join(f"{q.t:.1f}s {q.a} → {q.v} ({q.arma})" for q in dd.itertuples())
            tref = t_elim if t_elim is not None else t_fim
            mm = M[(M.r == r) & ((M.t - tref).abs() <= 1.0)] if len(M) else M
            mm = mm[~mm.cat.isin(['flash_boa', 'flash_aliado'])] if len(mm) else mm
            c = mm.iloc[0] if len(mm) else None
            pa, pd_ = pr(r, t0 - 0.5), pr(r, t_fim + 1, True)
            if c is not None and _n(c.get('delta')) is not None and pa is not None:
                pd_ = max(0.0, min(1.0, pa + _n(c['delta']) / 100))
            outros = []
            for p in nome:
                if p in (EU, adv):
                    continue
                q = quadro(r, p, t0)
                if q and q['hp'] > 0:
                    outros.append(f"{nome[p]}:{'c' if q['tm'] == tm_eu else 'a'}:{q['x']:.0f}:{q['y']:.0f}:{q['yaw']:.0f}")
            ev = [f"{x[0]:.3f}:{x[2]}:{nome.get(x[3], '?')}:{nome.get(x[4], '?')}:{x[5]}" for x in xs]
            res = 'venceu' if morto == adv else 'morreu' if morto == EU else 'sem eliminação'
            lances.append(dict(
                id=f"L{k}.{r}.{t0:.2f}.{EU}.{adv}", partida=k, r=r, tipo='duelo', t0=round(t0, 3), t_int=round(t_int, 3),
                t_tiro1='' if t_tiro1 is None else round(t_tiro1, 3),
                quem_tiro1='' if quem_tiro1 is None else ('eu' if quem_tiro1 == EU else 'adv'),
                t_dano1='' if t_dano1 is None else round(t_dano1, 3), t_elim='' if t_elim is None else round(t_elim, 3),
                t_troca='' if t_troca is None else round(t_troca, 3), quem_troca=quem_troca or '', t_fim=round(t_fim, 3),
                resultado=res, adv_p=adv, adv=nome.get(adv, '?'), eu_p=EU,
                eu_x=eu['x'], eu_y=eu['y'], eu_yaw=eu['yaw'], eu_hp=eu['hp'], eu_lw=0,
                adv_x=av['x'], adv_y=av['y'], adv_yaw=av['yaw'], adv_hp=av['hp'], adv_lw=0,
                lugar=lugar(eu['x'], eu['y']), lugar_adv=lugar(av['x'], av['y']), dist_m=round(dist, 1),
                eu_arma=se.get('arma', ''), adv_arma=sa.get('arma', ''), eu_inv=se.get('inv', ''), adv_inv=sa.get('inv', ''),
                eu_ar=se.get('ar', ''), adv_ar=sa.get('ar', ''),
                eu_gran='/'.join(GRANADAS[i] for i in str(se.get('inv') or '').split('|') if i in GRANADAS),
                vivos_meu=vivos(r, t0, tm_eu), vivos_adv=vivos(r, t0, av['tm']),
                colega_m='' if not col else round(col[0][0], 1), colega=col[0][1] if col else '',
                colegas_15=sum(1 for dd, _ in col if dd <= APOIO_M),
                util_col=' | '.join(util_col), util_minha=' | '.join(util_minha),
                tiros_eu=int((tir.p == EU).sum()), tiros_adv=int((tir.p == adv).sum()),
                dano_eu=int(sum(x[5] for x in xs if x[2] == 'dano' and x[3] == EU)),
                dano_adv=int(sum(x[5] for x in xs if x[2] == 'dano' and x[3] == adv)),
                antes=fmtk(ant), depois=fmtk(dep), prob_antes='' if pa is None else round(pa, 3), prob_depois='' if pd_ is None else round(pd_, 3),
                prob_fonte='coach' if c is not None else 'curva',
                coach_cat='' if c is None else c['cat'], coach_tipo='' if c is None else c['tipo'], coach_tit='' if c is None else c['titulo'],
                coach_tx='' if c is None else c['texto'], coach_fix='' if c is None or not isinstance(c.get('corrigir'), str) else c['corrigir'],
                causa='', eventos=';'.join(ev), outros=';'.join(outros), radar=radar))
        # momentos do Coach sem duelo viram lances próprios
        for c in (M[M.r == r].itertuples() if len(M) else []):
            if any(l['partida'] == k and l['r'] == r and l.get('coach_tx') == c.texto for l in lances[-60:]):
                continue
            eu = quadro(r, EU, float(c.t))
            if not eu:
                continue
            se = estado(r, EU, float(c.t))
            pa = pr(r, float(c.t) - 0.5)
            dl = _n(getattr(c, 'delta', None))
            outros = []
            for p in nome:
                if p == EU:
                    continue
                q = quadro(r, p, float(c.t))
                if q and q['hp'] > 0:
                    outros.append(f"{nome[p]}:{'c' if q['tm'] == tm_eu else 'a'}:{q['x']:.0f}:{q['y']:.0f}:{q['yaw']:.0f}")
            lances.append(dict(id=f"M{k}.{r}.{float(c.t):.2f}.{EU}", partida=k, r=r, tipo='momento', radar=radar, outros=';'.join(outros),
                               t0=float(c.t), t_int=float(c.t), t_fim=float(c.t), resultado=c.tipo,
                               eu_p=EU, eu_x=eu['x'], eu_y=eu['y'], eu_yaw=eu['yaw'], eu_hp=eu['hp'], eu_lw=0, lugar=lugar(eu['x'], eu['y']),
                               eu_arma=se.get('arma', ''), eu_inv=se.get('inv', ''),
                               eu_gran='/'.join(GRANADAS[i] for i in str(se.get('inv') or '').split('|') if i in GRANADAS),
                               vivos_meu=vivos(r, float(c.t), tm_eu), vivos_adv=vivos(r, float(c.t), 5 - tm_eu),
                               prob_antes='' if pa is None or dl is None else round(pa, 3),
                               prob_depois='' if pa is None or dl is None else round(max(0, min(1, pa + dl / 100)), 3),
                               prob_fonte='coach' if dl is not None else '',
                               coach_cat=c.cat, coach_tipo=c.tipo, coach_tit=c.titulo, coach_tx=c.texto,
                               coach_fix=c.corrigir if isinstance(c.corrigir, str) else ''))

        # ---------- resumo do round ----------
        if r not in RS.index:
            continue
        rs = RS.loc[r]
        ant = RS.loc[r - 1] if (r - 1) in RS.index else None
        vm, va = 5, 5
        adv_max = desv_max = 0
        adv_t = None
        for q in K0.sort_values('t').itertuples():
            tv = time_de(r, int(q.vp)) if not pd.isna(q.vp) else None
            if tv == tm_eu:
                vm -= 1
            else:
                va -= 1
            if vm - va > adv_max:
                adv_max, adv_t = vm - va, q.t
            desv_max = max(desv_max, va - vm)
        eu_k = int((KK.ap == EU).sum())
        eu_morreu = bool((KK.vp == EU).any())
        eu_dano = int(pd.to_numeric(TT[(TT.tipo == 'acerto') & (TT.p == EU)].dano, errors='coerce').fillna(0).sum())
        clutch = ''
        vm2, va2 = 5, 5
        for q in K0.sort_values('t').itertuples():
            tv = time_de(r, int(q.vp)) if not pd.isna(q.vp) else None
            if tv == tm_eu:
                vm2 -= 1
            else:
                va2 -= 1
            if vm2 == 1 and va2 >= 1 and not ((KK.vp == EU) & (KK.t <= q.t)).any() and not clutch:
                clutch = f"1x{va2}"
        trocas = sum(1 for l in lances if l['partida'] == k and l['r'] == r and l.get('t_troca') not in ('', None))
        er = E[(pd.to_numeric(E.r, errors='coerce') == r)]
        plant = er[(er.tipo == 'plant') & (pd.to_numeric(er.t, errors='coerce') >= 0)]
        defu = er[(er.tipo == 'defuse') & (pd.to_numeric(er.t, errors='coerce') >= 0)]
        g = P[P.r == r].sort_values('t').reset_index(drop=True)
        dec = ''
        if len(g) > 1:
            dif = g.p.diff().abs()
            i = int(dif.idxmax())
            tq = float(g.loc[i, 't'])
            kq = KK[(KK.t <= tq + 0.01) & (KK.t > tq - 1.01)]
            dec = f"{tq:.1f}|{(g.loc[i, 'p'] - g.loc[i - 1, 'p']) * 100:+.0f}|" + \
                  ('; '.join(f"{x.a} → {x.v}" for x in kq.itertuples()) or 'mudança na curva sem kill no mesmo segundo')
        pr_ = K0.sort_values('t').head(1)
        prim_txt = ''
        if len(pr_):
            q = pr_.iloc[0]
            meu_ganhou = time_de(r, int(q.vp)) != tm_eu if not pd.isna(q.vp) else None
            prim_txt = f"{q.t:.1f}|{q.a}|{q.v}|{'meu' if meu_ganhou else 'adv'}|{'eu' if q.ap == EU else 'eu_morri' if q.vp == EU else ''}"
        tot, _ = eco.get(r, ({}, None))
        lm, la = tot.get(tm_eu, []), tot.get(5 - tm_eu, [])
        eqm = round(sum(lm) / len(lm)) if lm else None   # média por jogador
        eqa = round(sum(la) / len(la)) if la else None
        ganhou = _bool(rs.ganhou)
        rounds_out.append(dict(
            partida=k, r=r, lado=lado_r.get(r, 'CT' if tm_eu == 3 else 'TR'), ganhou=ganhou,
            placar_antes=f"{int(ant.meu) if ant is not None else 0}-{int(ant.adv) if ant is not None else 0}",
            placar_depois=f"{int(rs.meu)}-{int(rs.adv)}", motivo=rs.motivo, t_fim=rs.t_fim,
            compra_meu=_compra(r, eqm, pistolas) if eqm is not None else '',
            compra_adv=_compra(r, eqa, pistolas) if eqa is not None else '',
            eq_meu=eqm, eq_adv=eqa, primeiro=prim_txt, vant_max=adv_max, vant_t='' if adv_t is None else round(adv_t, 2), desv_max=desv_max,
            plant='' if not len(plant) else round(float(plant.t.iloc[0]), 2), plant_quem='' if not len(plant) else plant.a.iloc[0],
            defuse='' if not len(defu) else round(float(defu.t.iloc[0]), 2), decisivo=dec,
            eu_k=eu_k, eu_dano=eu_dano, eu_morreu=eu_morreu, clutch=clutch, trocas=trocas,
            f_abertura_perdida=bool(prim_txt and prim_txt.split('|')[3] == 'adv'),
            f_troca=trocas > 0, f_vant_desperdicada=adv_max >= 2 and not ganhou, f_posplant=len(plant) > 0,
            f_clutch=bool(clutch), f_eq_inferior=ganhou and eqm is not None and eqa is not None and eqm < 0.75 * eqa,
            f_salvo=(not ganhou) and not eu_morreu))

    # ---------- placar de cada jogador ----------
    placar = []
    abert = {}
    for r in rounds_:
        K0 = kills[(kills.r == r) & (kills.t >= 0)].sort_values('t')
        if len(K0):
            q = K0.iloc[0]
            abert[r] = (q.ap, q.vp)
    dano_tot = pd.to_numeric(T[T.tipo == 'acerto'].dano, errors='coerce').fillna(0).groupby(T[T.tipo == 'acerto'].p).sum().to_dict()
    for p in nome:
        ks = kills[kills.ap == p]
        ds = kills[kills.vp == p]
        kast = 0
        for r in rounds_:
            if time_de(r, p) is None:
                continue
            kr = kills[kills.r == r]
            fez = (kr.ap == p).any()
            morreu = kr[kr.vp == p]
            if fez or not len(morreu):
                kast += 1
                continue
            tm_ = morreu.t.iloc[0]
            mat = morreu.ap.iloc[0]
            if len(kr[(kr.vp == mat) & (kr.t > tm_) & (kr.t <= tm_ + TROCA)]):
                kast += 1
        tms = [time_de(r, p) for r in rounds_ if time_de(r, p) is not None]
        placar.append(dict(partida=k, nome=nome[p], eu=p == EU, time=tms[0] if tms else '', rounds=len(tms),
                           kills=int(len(ks)), deaths=int(len(ds)), hs=int(sum(_bool(x) for x in ks.hs)),
                           dano=int(dano_tot.get(p, 0)), kast=kast,
                           abert_k=sum(1 for a, v in abert.values() if a == p), abert_d=sum(1 for a, v in abert.values() if v == p)))
    kills_all = []
    from ..estat import trocas as _trocas  # regra única de troca (mesma da leitura e do IGL)
    for r in rounds_:
        kr = kills[kills.r == r].sort_values('t')
        fim = _n(RS.loc[r, 't_fim']) if r in RS.index else None
        prim = True
        ms = []
        for q in kr.itertuples():
            valida = q.t >= 0
            pos = bool(fim is not None and q.t > fim)
            row = dict(partida=k, r=r, t=round(float(q.t), 2), a=q.a, v=q.v, arma=q.arma, hs=_bool(q.hs), valida=bool(valida),
                       abertura=bool(valida and prim), troca=False, pos_round=pos, trocado=False)
            kills_all.append(row)
            if valida and not pos:
                ms.append(dict(t=float(q.t), a=str(q.a or '').strip(), v=str(q.v or '').strip(),
                               ta=None if pd.isna(q.ap) else time_de(r, int(q.ap)), tv=None if pd.isna(q.vp) else time_de(r, int(q.vp)), _row=row))
            if valida:
                prim = False
        for m in _trocas.classifica(ms, TROCA):
            m['_row']['troca'], m['_row']['trocado'] = bool(m['trade_kill']), bool(m['trade_death'])
    # com a demo: placar completo, economia, granadas, mira, duelos e avistamento dos lances
    ext, falhas, partes_v, partes_ch = {}, [], {}, {}
    if dem and sid:
        from . import extras
        ant = None
        if so is not None:
            try:
                ant = json.load(open(f'rp/deb_{k}.json', encoding='utf-8'))
            except (OSError, ValueError):
                so = None  # sem o resultado anterior, refaz tudo
        ext, falhas, partes_v, partes_ch = extras.gera(dem, k, sid, d, lances, so=so, ant=ant)
        if ext.get('placar'):
            placar = ext.pop('placar')
        if ext.get('gran_efeito'):
            gran = ext.pop('gran_efeito')
            G = pd.DataFrame(gran)
            for c_ in ('ini_cegos', 'ali_cegos', 'ini_cego_s', 'ali_cego_s', 'eu_cego', 'cegos_nomes', 'origem', 'destino', 't_lanc'):
                if c_ not in G:
                    G[c_] = None
    eu_pl = next(x for x in placar if x['eu'])
    extra = dict(kast_rounds=eu_pl['kast'], entry_k=eu_pl['abert_k'], entry_d=eu_pl['abert_d'])
    if 'assists' in eu_pl:
        extra.update(assists=eu_pl['assists'], flash_assist=eu_pl.get('flash_assist', 0), flash_inimigos=eu_pl.get('ini_cegados', 0),
                     flash_aliados=eu_pl.get('ali_cegados', 0), granadas=sum(eu_pl.get(x, 0) for x in ('flashes', 'hes', 'smokes', 'molotovs')))
    vis = {v['id']: v for v in ext.get('lances_vis', [])}

    decisoes = _decisoes(k, d, nome, EU, quadro, time_de, estado, P, rounds_out, lances, G, kills, lugar, mpx, eco, vis)
    if dem:
        try:
            _avistamento(dem, sid, nome, decisoes, lances)
        except Exception as e:  # sem o registro de avistamento o treino ainda funciona
            print('debrief: avistamento falhou', e)
    for c in decisoes:
        c.pop('_tp', None)
    out = dict(lances=lances, rounds_deb=rounds_out, decisoes=decisoes, gran_efeito=gran, placar=placar, kills_all=kills_all, extra=extra,
               falhas=falhas, partes_v=partes_v, partes_chaves=partes_ch, **ext)
    json.dump(out, open(f'rp/deb_{k}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), default=_js)
    return dict(lances=len(lances), rounds=len(rounds_out), decisoes=sum(1 for x in decisoes if x['sel']), extra=extra, falhas=falhas,
                partes=partes_v)


def _js(o):
    if hasattr(o, 'item'):
        return o.item()
    return str(o)


def _decisoes(k, d, nome, EU, quadro, time_de, estado, P, RD, L, G, kills, lugar, mpx, eco, vis=None):
    radar = d['radar']
    rd = {x['r']: x for x in RD}
    tab_util = pd.DataFrame(d['tabelas']['replay_util']['v'], columns=d['tabelas']['replay_util']['c'])
    for c in ('r', 't', 'dur', 'x', 'y', 'p'):
        tab_util[c] = pd.to_numeric(tab_util[c], errors='coerce')

    def fatos_pre(r, tp):
        meu_tm = time_de(r, EU)
        me = quadro(r, EU, tp)
        if meu_tm is None or not me:
            return None
        vivos = {}
        for p in nome:
            q = quadro(r, p, tp)
            if q and q['hp'] > 0:
                vivos.setdefault(q['tm'], []).append((p, q['x'], q['y']))
        f = dict(vivos_meu=len(vivos.get(meu_tm, [])), vivos_adv=len(vivos.get(5 - meu_tm, [])), hp=me['hp'])
        cols = sorted((math.hypot(x - me['x'], y - me['y']) * mpx, nome[p]) for p, x, y in vivos.get(meu_tm, []) if p != EU)
        f['colega_m'] = round(cols[0][0], 1) if cols else None
        f['colega'] = cols[0][1] if cols else ''
        f['colegas_15'] = sum(1 for dd, _ in cols if dd <= 15)
        f['lugar'] = lugar(me['x'], me['y'])
        e = estado(r, EU, tp)
        f['arma'] = e.get('arma', '')
        f['inv'] = e.get('inv', '')
        f['dinheiro'] = _n(e.get('din'))
        pl = _n(rd.get(r, {}).get('plant'))
        f['bomba'] = pl is not None and pl <= tp
        f['plant'] = pl
        f['relogio'] = round(115 - tp, 1) if not f['bomba'] else None
        f['c4_resta'] = round(40 - (tp - pl), 1) if f['bomba'] else None
        u = tab_util[(tab_util.r == r) & (tab_util.t <= tp) & (tab_util.t + tab_util.dur.fillna(0) >= tp) & tab_util.tipo.isin(['smoke', 'molotov'])]
        lst = []
        for x in u.itertuples():
            dono = time_de(r, int(x.p)) if not pd.isna(x.p) else None
            de = 'seu time' if dono == meu_tm else 'adversário'
            lst.append(f"{'smoke' if x.tipo == 'smoke' else 'molotov'} do {de} em {lugar(x.x, x.y) or '?'}")
        f['util_ativa'] = '; '.join(lst)
        pr = P[(P.r == r) & (P.t <= tp)].tail(1)
        f['chance'] = round(100 * float(pr.p.iloc[0])) if len(pr) else None
        f['compra_meu'] = rd.get(r, {}).get('compra_meu', '')
        f['compra_adv'] = rd.get(r, {}).get('compra_adv', '')
        f['lado'] = 'CT' if meu_tm == 3 else 'TR'
        f['inimigos_vistos'] = ''
        return f

    cand = []
    for l in L:
        if l['tipo'] != 'duelo':
            continue
        v = (vis or {}).get(l['id']) or {}
        refs = [x for x in (_n(l['t_tiro1']), _n(l['t_int']), _n(v.get('t_vi_eu')), _n(v.get('t_vi_adv'))) if x is not None]
        if not refs:
            continue
        contato = min(refs)
        tp = round(contato - 0.75, 2)
        if tp < 6:
            continue
        r = l['r']
        antes = kills[(kills.r == r) & (kills.t >= 0) & (kills.t < contato)]
        pl = _n(rd.get(r, {}).get('plant'))
        if len(antes) == 0:
            cat = 'abertura'
        elif pl is not None and contato > pl:
            cat = 'posplant'
        else:
            continue
        f = fatos_pre(r, tp)
        if not f:
            continue
        if cat == 'posplant':
            if f['lado'] == 'CT':
                cat = 'retake'
            elif f['vivos_meu'] <= f['vivos_adv']:
                continue
        f['apoio'] = f['colega_m'] is not None and f['colega_m'] <= 10
        dp = (_n(l['prob_depois']) or 0) - (_n(l['prob_antes']) or 0)
        cand.append(dict(cat=cat, r=r, tp=tp, contato=contato, lance=l['id'], adv=l['adv'], f=f, imp=abs(dp),
                         res=l['resultado'], troca=_n(l['t_troca']) is not None, quem_troca=l['quem_troca'],
                         dp=round(100 * dp, 1), lugar_adv=l['lugar_adv'], dist=l['dist_m'], coach=l['coach_tit'],
                         coach_tx=l['coach_tx'], antes=l['antes'], depois=l['depois']))
    for g in (G[(G.eu) & (G.tipo == 'flash')].itertuples() if len(G) else []):
        if _n(g.t_lanc) is None:
            continue
        tp = round(float(g.t_lanc) - 1.0, 2)
        if tp < 6:
            continue
        ativ = (g.kills_5s or 0) + (g.mortes_5s or 0)
        ini = int(_n(g.ini_cegos) or 0)
        ali = int(_n(g.ali_cegos) or 0)
        if not ativ and not ini and not ali:
            continue
        f = fatos_pre(int(g.r), tp)
        if not f:
            continue
        f['flash_origem'] = g.origem if isinstance(g.origem, str) else ''
        cand.append(dict(cat='flash', r=int(g.r), tp=tp, contato=float(g.t), lance='', adv='', f=f, imp=ativ + ini + 2 * ali,
                         res=f"cegou {ini} inimigo(s) e {ali} aliado(s); time: {int(g.kills_5s)} kill(s) e {int(g.mortes_5s)} morte(s) em 5 s",
                         troca=False, quem_troca='', dp=None, lugar_adv=g.destino if isinstance(g.destino, str) else '', dist=None, coach='', coach_tx='', antes='', depois='',
                         flash=dict(destino=g.destino if isinstance(g.destino, str) else '', ini=ini, ali=ali, ini_s=float(_n(g.ini_cego_s) or 0), ali_s=float(_n(g.ali_cego_s) or 0),
                                    eu_cego=float(_n(g.eu_cego) or 0), nomes=g.cegos_nomes if isinstance(g.cegos_nomes, str) else '', k5=int(g.kills_5s), m5=int(g.mortes_5s), t_est=float(g.t))))
    meu_nome = nome[EU]
    for r in sorted(rd):
        _, eq_eu = eco.get(r, ({}, None))
        e_ = None
        pr = P[(P.r == r)].sort_values('t')
        fim_r = _n(rd[r].get('t_fim')) or 999
        baixo = pr[(pr.p < 0.12) & (pr.t > 10) & (pr.t < fim_r - 3)]
        if not len(baixo):
            continue
        tp = round(float(baixo.t.iloc[0]) + 0.5, 2)
        e_ = estado(r, EU, tp)
        eq = _equip(e_.get('inv'), e_.get('ar'), e_.get('hl')) if e_ else 0
        if eq < 2900:
            continue
        f = fatos_pre(r, tp)
        if not f or f['vivos_meu'] < 1 or not f['hp'] or f['hp'] <= 0:
            continue
        q = quadro(r, EU, fim_r - 0.1)
        vivo_fim = bool(q and q['hp'] > 0)
        ganhou = bool(rd[r].get('ganhou'))
        kk = kills[(kills.r == r) & (kills.t > tp) & (kills.a == meu_nome)]
        res = 'venceu o round' if ganhou else ('guardou' if vivo_fim else 'morreu')
        f['apoio'] = f['colega_m'] is not None and f['colega_m'] <= 10
        cand.append(dict(cat='guardar', r=r, tp=tp, contato=tp, lance='', adv='', f=f, imp=eq / 1000,
                         res=res, troca=False, quem_troca='', dp=None, lugar_adv='', dist=None, coach='', coach_tx='', antes='', depois='',
                         sv=dict(eq=int(eq), kills=int(len(kk)), vivo_fim=vivo_fim, perdeu=0, chance=round(100 * float(baixo.p.iloc[0])))))
    if not cand:
        return []
    for c in cand:
        f = c['f']
        vant = f['vivos_meu'] - f['vivos_adv']
        if c['cat'] == 'abertura':
            c['leitura'] = 'sustentada' if f['apoio'] and vant >= 0 else 'faltou' if not f['apoio'] and vant > 0 else 'defensavel'
            boa = c['res'] == 'venceu' or (c['res'] == 'morreu' and c['troca'])
        elif c['cat'] == 'posplant':
            c['leitura'] = 'sustentada' if f['apoio'] else 'faltou'
            boa = c['res'] in ('venceu', 'sem eliminação')
        elif c['cat'] == 'retake':
            c['leitura'] = 'sustentada' if f['apoio'] else ('defensavel' if (f.get('c4_resta') or 40) < 15 else 'faltou')
            boa = c['res'] == 'venceu'
        elif c['cat'] == 'guardar':
            c['leitura'] = 'sustentada' if f['vivos_meu'] < f['vivos_adv'] else 'defensavel'
            boa = c['res'] in ('guardou', 'venceu o round')
        else:
            fl = c['flash']
            c['leitura'] = 'sustentada' if f['colegas_15'] >= 1 else 'defensavel'
            boa = fl['ini'] > 0 and fl['ali'] == 0
        c['desfecho_bom'] = bool(boa)

    def combina(c):
        return (c['leitura'] in ('sustentada', 'defensavel')) != c['desfecho_bom']
    BAL = {}

    def falta(c):
        b, r = BAL.setdefault(c['cat'], [0, 0])
        return (r - b) if c['desfecho_bom'] else (b - r)
    cand.sort(key=lambda c: -c['imp'])
    esc = []
    ordem = ['abertura', 'flash', 'posplant', 'retake', 'guardar']
    ordem = ordem[:1] + ordem[1:][(k % 4):] + ordem[1:][:(k % 4)]
    for cat in ordem:
        if len(esc) >= 3:
            break
        cc = [c for c in cand if c['cat'] == cat and c not in esc and not any(e['r'] == c['r'] for e in esc)]
        if cc:
            c = sorted(cc, key=lambda c: (-falta(c), not combina(c), -c['imp']))[0]
            esc.append(c)
            BAL[c['cat']][0 if c['desfecho_bom'] else 1] += 1
    for c in sorted(cand, key=lambda c: (-falta(c), not combina(c), -c['imp'])):
        if len(esc) >= 3:
            break
        if c in esc or any(e['r'] == c['r'] for e in esc):
            continue
        esc.append(c)
        BAL[c['cat']][0 if c['desfecho_bom'] else 1] += 1
    out, vistos = [], set()
    for c in sorted(cand, key=lambda c: c not in esc):
        cid = f"D{k}.{c['r']}.{c['cat']}.{int(round(c['tp'] * 10))}"
        if cid in vistos:
            continue
        vistos.add(cid)
        sel = c in esc
        f = c.pop('f')
        fl = c.pop('flash', None) or {}
        svd = c.pop('sv', None) or {}
        row = dict(id=cid, partida=k, mapa=d['mapa'], radar=radar, sel=sel, visto='', **c)
        row.update({f'pre_{a}': b for a, b in f.items()})
        row.update({f'fl_{a}': b for a, b in fl.items()})
        row.update({f'sv_{a}': b for a, b in svd.items()})
        row['_tp'] = c['tp']
        out.append(row)
    return out


def _avistamento(dem, sid, nome, decisoes, lances):
    """Para cada momento do treino: quando cada inimigo esteve no radar do seu time nos 15 s antes da pausa."""
    if not decisoes:
        return
    from . import leitor
    p = leitor.abrir(dem)
    fe = p.parse_event('round_freeze_end', other=['total_rounds_played', 'is_warmup_period'])
    fe = fe[~fe.is_warmup_period.astype(bool)].drop_duplicates('total_rounds_played', keep='last')
    t0_of = {int(r) + 1: int(t) for r, t in zip(fe.total_rounds_played, fe.tick)}
    ticks = set()
    for c in decisoes:
        o = t0_of.get(int(c['r']))
        if o is None:
            continue
        a = int(o + (c['_tp'] - 15) * TR)
        b = int(o + c['_tp'] * TR)
        ticks.update(range(a - a % 8, b + 1, 8))
    if not ticks:
        return
    df = p.parse_ticks(['CCSPlayerPawn.m_bSpottedByMask', 'team_num', 'is_alive'], ticks=sorted(ticks)).rename(columns={'CCSPlayerPawn.m_bSpottedByMask': 'mask'})
    sid_n = df.groupby('name').steamid.first().to_dict()
    tmn = df.groupby('name').team_num.last().to_dict()
    eu_n = next((n for n, s in sid_n.items() if str(s) == str(sid)), None)
    if eu_n is None:
        return
    meu = tmn.get(eu_n)
    meus = {int(s) for n, s in sid_n.items() if tmn.get(n) == meu}
    for c in decisoes:
        o = t0_of.get(int(c['r']))
        if o is None:
            continue
        a = o + (c['_tp'] - 15) * TR
        b = o + c['_tp'] * TR
        w = df[(df.tick >= a) & (df.tick <= b)]
        iv = []
        for n, x in w.groupby('name'):
            if tmn.get(n) == meu:
                continue
            x = x.sort_values('tick')
            ts = [(t - o) / TR for t in x.tick]
            vs = [bool(set(int(s) for s in (m if m is not None else [])) & meus) and bool(al) for m, al in zip(x['mask'], x.is_alive)]
            seg, ini = [], None
            for t, vv in zip(ts, vs):
                if vv and ini is None:
                    ini = t
                if not vv and ini is not None:
                    seg.append((ini, t))
                    ini = None
            if ini is not None:
                seg.append((ini, ts[-1] + 0.13))
            if seg:
                iv.append(n + ':' + ','.join(f'{s:.2f}-{e:.2f}' for s, e in seg))
        c['visto'] = '|'.join(iv)
        ult = []
        for s in iv:
            n, segs = s.split(':', 1)
            ult.append((max(float(z.split('-')[1]) for z in segs.split(',')), n))
        c['pre_inimigos_vistos'] = '; '.join(f"{n} (há {max(0, c['_tp'] - e):.1f} s)".replace('.', ',') for e, n in sorted(ult, reverse=True))
