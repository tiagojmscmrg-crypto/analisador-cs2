"""Posições, rotas e granadas medidas na demo profissional para cada etapa de uma tática."""
import json
import pandas as pd

def clk(t):
    s = max(0, 115 - t); return f'{int(s // 60)}:{int(round(s % 60)) if round(s % 60) < 60 else 59:02d}'

def medir(k, r, func_nome, etapas):
    pref = f'rp/pro/p{k}'
    fr = pd.read_csv(pref + '_frames.csv'); jg = pd.read_csv(pref + '_jogadores.csv'); jg['nome'] = jg.nome.str.strip()
    pid = dict(zip(jg.nome, jg.p)); fid = {pid[n]: f for f, n in func_nome.items()}
    fr = fr[(fr.r == r) & fr.p.isin(fid)]
    ut = pd.read_csv(pref + '_util.csv'); ut = ut[(ut.r == r) & ut.p.isin(fid)]
    tj = pd.read_csv(pref + '_traj.csv'); tj = tj[tj.r == r]
    out = {}
    ini = 0.0
    for eid, fim in etapas:
        e = {'t': fim, 'relogio': f'{clk(ini)}–{clk(fim)}', 'pos': {}, 'rotas': [], 'granadas': []}
        for p, f in fid.items():
            g = fr[fr.p == p].sort_values('t')
            a = g[(g.t - fim).abs() < 0.13]
            if len(a) and a.hp.iloc[0] > 0:
                x = a.iloc[0]; e['pos'][f] = [int(x.x), int(x.y)] + ([1] if x.lw else [])
            w = g[(g.t >= ini) & (g.t <= fim) & (g.hp > 0)]
            w = w[((w.t - ini) % 1.0 < 0.13)]
            pts = [[int(x.x), int(x.y)] for x in w.itertuples()]
            dd = [pts[0]] if pts else []
            for q in pts[1:]:
                if abs(q[0] - dd[-1][0]) + abs(q[1] - dd[-1][1]) >= 8: dd.append(q)
            if len(dd) >= 2: e['rotas'].append([f, dd])
        for u in ut[(ut.tl >= ini) & (ut.tl < fim)].itertuples():
            if u.tipo not in ('smoke', 'flash', 'he', 'molotov', 'incgrenade'): continue
            c = tj[(tj.p == u.p) & (tj.tipo == u.tipo)]
            best = None
            for gg, h in c.groupby('g'):
                if abs(h.t.min() - u.tl) < 0.3: best = h.sort_values('t')
            pts = [[round(x.x), round(x.y)] for x in best.itertuples()] if best is not None else []
            if len(pts) > 12: pts = pts[::max(1, len(pts) // 12)] + [pts[-1]]
            e['granadas'].append(dict(tipo='molotov' if u.tipo == 'incgrenade' else u.tipo, quem=fid[u.p], de=[round(u.lx), round(u.ly)], para=[round(u.x), round(u.y)],
                                      pts=pts, previsto=False, lanc=clk(u.tl), estouro_rel=clk(u.t)))
        out[eid] = e; ini = fim
    return out

if __name__ == '__main__':
    M = {'pro-tyloo-nk-secret': dict(k=901, r=3, etapas=medir(901, 3,
        {'jamyoung': 'JamYoung', 'moseyuh': 'Moseyuh', 'jee': 'Jee', 'mercury': 'Mercury', 'zero': 'Zero'},
        [('smokes', 9.5), ('fora', 16.0), ('secret', 26.0), ('b', 37.5)]))}
    json.dump(M, open('data/pro_medidas.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for eid, e in M['pro-tyloo-nk-secret']['etapas'].items():
        print(eid, e['relogio'], e['pos'], [(g['quem'], g['tipo'], g['lanc'], g['de'], g['para'], len(g['pts'])) for g in e['granadas']], [(f, len(p)) for f, p in e['rotas']])

def clip(k, r, func_nome, fim, dur):
    """Trecho do round para tocar como vídeo na aba Execs: os 10 jogadores a cada 0,25 s, granadas com voo e estouro, kills e plant."""
    pref = f'rp/pro/p{k}'
    fr = pd.read_csv(pref + '_frames.csv'); jg = pd.read_csv(pref + '_jogadores.csv'); jg['nome'] = jg.nome.str.strip()
    N = dict(zip(jg.p, jg.nome)); fidn = {n: f for f, n in func_nome.items()}
    fr = fr[(fr.r == r) & (fr.t <= dur + 1e-6)].sort_values(['p', 't'])
    n = int(round(dur / 0.25)) + 1
    jog = []
    for p, g in fr.groupby('p'):
        g = g.set_index((g.t / 0.25).round().astype(int)).reindex(range(n)).ffill().bfill()
        jog.append(dict(n=N[p], f=fidn.get(N[p]), tm=int(g.tm.iloc[0]), x=g.x.astype(int).tolist(), y=g.y.astype(int).tolist(),
                        hp=g.hp.astype(int).tolist(), lw=g.lw.astype(int).tolist()))
    jog.sort(key=lambda j: (j['f'] is None, j['n']))
    ut = pd.read_csv(pref + '_util.csv'); ut = ut[(ut.r == r) & (ut.tl <= dur)]
    tj = pd.read_csv(pref + '_traj.csv'); tj = tj[tj.r == r]
    gran = []
    for u in ut.itertuples():
        tipo = 'molotov' if u.tipo == 'incgrenade' else u.tipo
        if tipo not in ('smoke', 'flash', 'he', 'molotov', 'decoy'): continue
        best = None
        for gg, h in tj[(tj.p == u.p) & (tj.tipo == u.tipo)].groupby('g'):
            if abs(h.t.min() - u.tl) < 0.3: best = h.sort_values('t')
        pts = [[round(x.t, 2), round(x.x), round(x.y)] for x in best.itertuples()] if best is not None else []
        if not pts or pts[-1][0] < u.t - 0.05: pts = (pts or [[round(u.tl, 2), round(u.lx), round(u.ly)]]) + [[round(u.t, 2), round(u.x), round(u.y)]]
        if len(pts) > 24: pts = pts[::max(1, len(pts) // 24)] + [pts[-1]]
        gran.append(dict(tipo=tipo, n=N[u.p], f=fidn.get(N[u.p]), det=round(u.t, 2), x=round(u.x), y=round(u.y),
                         dur=float(u.dur) if u.dur == u.dur else 0, pts=pts))
    ev = pd.read_csv(pref + '_eventos.csv'); ev = ev[(ev.r == r) & (ev.t <= dur) & ev.tipo.isin(['kill', 'plant', 'defuse', 'explode'])]
    evs = []
    for e in ev.itertuples():
        a = str(e.a).strip() if e.a == e.a else ''
        a = N.get(int(a), a) if a.isdigit() else a
        evs.append(dict(t=round(e.t, 2), tipo=e.tipo, a=a, v=str(e.v).strip() if e.v == e.v else '', arma=str(e.arma) if e.arma == e.arma else '',
                        x=round(e.x), y=round(e.y)))
    return dict(dt=0.25, dur=dur, fim=fim, relogio0=115, jog=jog, gran=gran, ev=evs)

if __name__ == '__main__':
    C = {'pro-tyloo-nk-secret': clip(901, 3, {'jamyoung': 'JamYoung', 'moseyuh': 'Moseyuh', 'jee': 'Jee', 'mercury': 'Mercury', 'zero': 'Zero'}, 37.5, 44.0)}
    json.dump(C, open('data/pro_clips.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    c = C['pro-tyloo-nk-secret']; print(len(c['jog']), len(c['gran']), c['ev'][:3], len(json.dumps(c)) // 1024, 'KB')
