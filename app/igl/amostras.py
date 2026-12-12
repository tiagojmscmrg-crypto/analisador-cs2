"""Amostras por round para mapas de calor, padrões e ritmo (Fase 4).

Um round vira: para cada jogador, a trilha (t, x, y) a cada 0,5 s enquanto vivo, o time ('meu'/'adv') e o contexto do
round (lado, resultado, compras, estratégia associada, estados numéricos). Tudo vem do que o analisador já grava: não
relê a demo. Posições são 2D (sem Z): em mapas com andares, os dois andares se sobrepõem no plano do radar.
"""
import json
import math
import os

from . import modelos, replaydata

PASSO = 0.5


def _assoc(pasta):
    try:
        return json.load(open(os.path.join(pasta, 'playbook', 'rounds.json'), encoding='utf-8'))
    except (OSError, ValueError):
        return {}


def filtros_de(q):
    g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
    return {k: g(k) for k in ('mapa', 'lado', 'equipe', 'jogador', 'estrategia', 'situacao', 'compra', 'compra_adv', 'resultado', 'de', 'ate', 'partida', 'adversario')}


def rounds_filtrados(pasta, partidas, f):
    """Gera (modelo, round, rp) dos rounds que passam nos filtros de round (não aplica intervalo nem jogador)."""
    assoc = _assoc(pasta)
    ps = [p for p in partidas if not f.get('mapa') or p.get('mapa') == f['mapa']]
    if f.get('partida'):
        ps = [p for p in ps if str(p['partida']) in str(f['partida']).split(',')]
    for m in modelos(ps, pasta):
        if not m.get('replay'):
            continue
        rp = replaydata.carrega(pasta, m['partida'])
        if not rp:
            continue
        for rd in m['rounds']:
            if f.get('lado') and rd['lado'] != f['lado']:
                continue
            if f.get('resultado') == 'vencidos' and not rd['ganhou']:
                continue
            if f.get('resultado') == 'perdidos' and rd['ganhou']:
                continue
            if f.get('compra') and rd.get('compra_meu') != f['compra']:
                continue
            if f.get('compra_adv') and rd.get('compra_adv') != f['compra_adv']:
                continue
            est = (assoc.get(f"{m['partida']}:{rd['r']}") or {}).get('estrategia', '')
            if f.get('estrategia') and est != f['estrategia']:
                continue
            rd = dict(rd, estrategia=est)
            yield m, rd, rp


def estado_num(rd, t):
    """(vivos meu, vivos adv) logo antes de t."""
    a = (5, 5)
    for e in rd.get('estados') or []:
        if e['t'] < t:
            a = (e['meu'], e['adv'])
        else:
            break
    return a


def trilhas(m, rd, rp):
    """{p: dict(nome, time, pts=[(t,x,y)])} a cada PASSO s, do início do round até a morte ou o fim."""
    r = rd['r']
    el = {x['nome']: x['time'] for x in m['elenco']}
    mortes = {x['vitima']: x['t'] for x in rd['mortes']}
    fim = rd['t_fim'] or 115.0
    out = {}
    for (rr, p), segs in rp['quadros'].items():
        if rr != r:
            continue
        nm = rp['nomes'].get(p, '')
        tm = el.get(nm)
        if tm not in ('meu', 'adv'):
            continue
        lim = min(fim, mortes.get(nm, fim))
        pts = []
        for _tm, t0, dt, xs, ys, _hs in segs:
            if not dt:
                continue
            passo = max(1, int(round(PASSO / dt)))
            for i in range(0, len(xs), passo):
                t = t0 + i * dt
                if t > lim + 1e-6:
                    break
                if xs[i] is None or ys[i] is None:
                    continue
                pts.append((round(t, 2), float(xs[i]), float(ys[i])))
        out[p] = dict(nome=nm, time=tm, pts=pts)
    return out


def pos_em(tr, t):
    """Posição da trilha no último ponto <= t (tolerância 1 s)."""
    ult = None
    for q in tr['pts']:
        if q[0] <= t + 1e-6:
            ult = q
        else:
            break
    return (ult[1], ult[2]) if ult and t - ult[0] <= 1.0 else None


def velocidade(tr, mpp):
    """[(t, m/s)] entre amostras consecutivas."""
    v = []
    pts = tr['pts']
    for a, b in zip(pts, pts[1:]):
        dt = b[0] - a[0]
        if 0 < dt <= 1.01:
            v.append((b[0], math.hypot(b[1] - a[1], b[2] - a[2]) * mpp / dt))
    return v


def wilson(k, n, z=1.96):
    if not n:
        return None
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(100 * max(0, c - h), 1), round(100 * min(1, c + h), 1)]


def prop(k, n):
    """Numerador, denominador, %, IC de Wilson 95% e rótulo de amostra (nunca 'confirmado' automático)."""
    rot = 'sem amostra' if not n else 'amostra pequena' if n < 8 else 'indício' if n < 20 else 'tendência observada'
    return dict(k=k, n=n, pct=round(100.0 * k / n, 1) if n else None, ic=wilson(k, n), amostra=rot)
