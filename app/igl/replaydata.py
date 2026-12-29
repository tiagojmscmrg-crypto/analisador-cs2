"""Leitura do replay já gravado (rp/rp_<k>.json) para o IGL, Playbook e snapshots. Sem reler a demo.

- quadros: posição de cada jogador a cada 0,25 s (x, y em pixels do radar), time no round (2 = TR, 3 = CT) e vida;
- tiros: disparos e acertos (quem acertou quem, dano);
- eventos: kill, plant, defuse, explode e granadas, com posição.
Altura (z): só demos processadas a partir da 0.1.46 trazem o índice 9 opcional dos quadros (unidades do jogo); nas antigas
não há altura e, em mapas de vários andares (Nuke, Vertigo), distâncias no plano podem juntar pisos.
"""
import json
import os
import re

_C = {}


def _tab(t, nome):
    x = (t or {}).get(nome) or {}
    c = x.get('c') or []
    ix = {n: i for i, n in enumerate(c)}
    return ix, x.get('v') or []


def _f(v):
    try:
        f = float(v)
        return f if f == f else None
    except (TypeError, ValueError):
        return None


def carrega(pasta, k):
    from ..estat.ids import assinatura
    f = os.path.join(pasta, 'rp', f'rp_{k}.json')
    mt = assinatura(f)   # origem, data em ns, tamanho e índice: muda com o arquivo substituído
    if mt is None:
        return None
    c = _C.get(int(k))
    if c and c[0] == mt:
        return c[1]
    try:
        d = json.load(open(f, encoding='utf-8'))
    except (OSError, ValueError):
        return None
    from ..estat.ids import do_arquivo
    if not do_arquivo(d, k):   # arquivo de outra partida: nunca mistura os dados (a mesma regra da Central)
        return None
    t = d.get('tabelas') or {}
    ixj, vj = _tab(t, 'replay_jogadores')
    nomes = {int(v[ixj['p']]): str(v[ixj['nome']]).strip() for v in vj} if ixj else {}
    quadros, yaw, alt = {}, {}, {}
    for q in d.get('quadros') or []:
        if len(q) > 9 and q[9]:
            alt.setdefault((int(q[0]), int(q[1])), []).append((float(q[3]), float(q[4]), q[9]))
        r, p, tm, t0, dt, xs, ys = q[0], q[1], q[2], q[3], q[4], q[5], q[6]
        hs = q[8] if len(q) > 8 else None
        quadros.setdefault((int(r), int(p)), []).append((int(tm), float(t0), float(dt), xs, ys, hs))
        if len(q) > 7 and q[7]:
            yaw.setdefault((int(r), int(p)), []).append((float(t0), float(dt), q[7]))
    ixt, vt = _tab(t, 'replay_tiros')
    acertos = []
    if ixt:
        for v in vt:
            if v[ixt['tipo']] == 'acerto' and str(v[ixt['v']]) != '':
                acertos.append((int(v[ixt['r']]), _f(v[ixt['t']]), int(v[ixt['p']]), int(_f(v[ixt['v']])), _f(v[ixt['dano']]) or 0))
    ixe, ve = _tab(t, 'replay_eventos')
    eventos = []
    if ixe:
        for v in ve:
            eventos.append(dict(r=int(v[ixe['r']]), t=_f(v[ixe['t']]), tipo=v[ixe['tipo']], x=_f(v[ixe['x']]), y=_f(v[ixe['y']]),
                                a=str(v[ixe['a']]).strip() if 'a' in ixe else '', v=str(v[ixe['v']]).strip() if 'v' in ixe else ''))
    ixs, vs = _tab(t, 'replay_estado')
    estado = {}
    if ixs:
        for v in vs:
            estado.setdefault((int(v[ixs['r']]), int(v[ixs['p']])), []).append(
                (_f(v[ixs['t']]) or 0.0, _f(v[ixs['ar']]) or 0, str(v[ixs['hl']]) in ('1', 'True', 'true'), _f(v[ixs['din']]),
                 str(v[ixs['inv']] or ''), str(v[ixs['c4']]) in ('1', 'True', 'true'), str(v[ixs['kit']]) in ('1', 'True', 'true'), str(v[ixs['arma']] or '')))
        for lst in estado.values():
            lst.sort(key=lambda x: x[0])
    ixu, vu = _tab(t, 'replay_util')
    util = []
    if ixu:
        for v in vu:
            util.append(dict(r=int(v[ixu['r']]), t=_f(v[ixu['t']]), tipo=v[ixu['tipo']], x=_f(v[ixu['x']]), y=_f(v[ixu['y']]), dur=_f(v[ixu['dur']]) or 0,
                             p=int(_f(v[ixu['p']]) or -1) if str(v[ixu['p']]) != '' else -1))
    out = dict(partida=int(k), mapa=d.get('mapa'), estado=estado, yaw=yaw, z=alt, util=util, radar=d.get('radar'), escala=_f(d.get('escala')) or 5.0,
               nomes=nomes, quadros=quadros, acertos=acertos, eventos=eventos)
    _C[int(k)] = (mt, out)
    return out


def posicao_antes(rp, r, p, t):
    """Como `posicao`, mas pelo último quadro ESTRITAMENTE anterior a t (nunca arredonda para frente)."""
    for tm, t0, dt, xs, ys, hs in rp['quadros'].get((r, p), []):
        if not dt:
            continue
        i = int((t - t0 - 1e-6) // dt)
        if 0 <= i < len(xs):
            x, y = xs[i], ys[i]
            if x is None or y is None:
                return None
            return float(x), float(y), tm, (hs[i] if hs and i < len(hs) else None), round(t0 + i * dt, 3)
    return None


def estado_antes(rp, r, p, t):
    """Último estado do jogador (colete, capacete, dinheiro, inventário, C4, kit, arma na mão) antes de t."""
    ult = None
    for x in rp.get('estado', {}).get((r, p), []):
        if x[0] < t:
            ult = x
        else:
            break
    if not ult:
        return None
    return dict(colete=ult[1], capacete=ult[2], dinheiro=ult[3], inventario=[i for i in ult[4].split('|') if i and not re.search(r'knife|bayonet|karambit|dagger|C4', i, re.I)],
                c4=ult[5], kit=ult[6], arma=ult[7])


def yaw_antes(rp, r, p, t):
    """Direção da mira (graus do jogo) no último quadro antes de t, ou None."""
    for t0, dt, ws in rp.get('yaw', {}).get((r, p), []):
        i = int((t - t0 - 1e-6) // dt) if dt else -1
        if 0 <= i < len(ws) and ws[i] is not None:
            return float(ws[i])
    return None


def z_antes(rp, r, p, t):
    """Altura (unidades do jogo) no último quadro até t, ou None (demo antiga, morto ou sem dado)."""
    for t0, dt, zs in (rp.get('z') or {}).get((r, p), []):
        i = int((t - t0 - 1e-6) // dt) if dt else -1
        if 0 <= i < len(zs) and zs[i] is not None:
            return zs[i]
    return None


def m_por_px(rp):
    """Metros por pixel do radar (escala = unidades do jogo por pixel; 1 unidade = 2,54 cm)."""
    return (rp.get('escala') or 5.0) * 0.0254


def posicao(rp, r, p, t):
    """(x, y, tm, hp) do jogador p no segundo t do round r, ou None se não houver quadro."""
    for tm, t0, dt, xs, ys, hs in rp['quadros'].get((r, p), []):
        i = int(round((t - t0) / dt)) if dt else 0
        if 0 <= i < len(xs):
            x, y = xs[i], ys[i]
            if x is None or y is None:
                return None
            return float(x), float(y), tm, (hs[i] if hs and i < len(hs) else None)
    return None


def trilha(rp, r, p):
    """Lista (t, x, y, hp) do jogador no round."""
    out = []
    for tm, t0, dt, xs, ys, hs in rp['quadros'].get((r, p), []):
        for i, (x, y) in enumerate(zip(xs, ys)):
            if x is None or y is None:
                continue
            out.append((round(t0 + i * dt, 2), float(x), float(y), hs[i] if hs and i < len(hs) else None))
    return out


def time_no_round(rp, r, p):
    for tm, *_ in rp['quadros'].get((r, p), []):
        return tm
    return None
