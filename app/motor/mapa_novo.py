"""Radar para um mapa que ainda não vem com o programa (ex.: Poseidon): a planta é desenhada a partir de onde
os jogadores andaram na própria demo, e os nomes dos lugares vêm do nome que o jogo dá a cada posição."""
import math
import os
from collections import Counter

import numpy as np

from . import lugares
from .mapdata import MD, pasta, registra
from .winprob import rounds_of

N = 1024


def cria(dem, radar):
    from demoparser2 import DemoParser
    from PIL import Image, ImageFilter
    p = DemoParser(dem)
    R = rounds_of(p)
    ticks = [t for x in R for t in range(x['t0'] - 64 * 10, x['t1'], 16)]
    df = p.parse_ticks(['X', 'Y', 'Z', 'last_place_name', 'is_alive'], ticks=ticks)
    df = df[df.is_alive.astype(bool) & df.X.notna()]
    if len(df) < 500:
        raise ValueError('poucos dados para desenhar o radar deste mapa')
    xs, ys = df.X.values, df.Y.values
    x0, x1 = np.percentile(xs, [0.1, 99.9])
    y0, y1 = np.percentile(ys, [0.1, 99.9])
    span = max(x1 - x0, y1 - y0) * 1.12
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    pos_x, pos_y, scale = cx - span / 2, cy + span / 2, span / N
    px = np.clip(((xs - pos_x) / scale).astype(int), 0, N - 1)
    py = np.clip(((pos_y - ys) / scale).astype(int), 0, N - 1)
    # chão: onde alguém pisou, engordado alguns pixels e suavizado
    occ = np.zeros((N, N), dtype=np.uint8)
    occ[py, px] = 255
    img = Image.fromarray(occ).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3))
    a = np.asarray(img).astype(np.float32) / 255
    chao = a > 0.35
    borda = chao & ~np.asarray(Image.fromarray((chao * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))).astype(bool)
    rgba = np.zeros((N, N, 4), dtype=np.uint8)
    rgba[chao] = (58, 64, 72, 255)
    rgba[borda] = (120, 130, 142, 255)
    os.makedirs(os.path.join(pasta(), 'radares'), exist_ok=True)
    Image.fromarray(rgba, 'RGBA').save(os.path.join(pasta(), 'radares', radar + '.png'))
    registra(radar, {'pos_x': float(pos_x), 'pos_y': float(pos_y), 'scale': float(scale), 'gerado': True})
    # nomes dos lugares numa grade de 128 x 128 (o mesmo formato da grade dos mapas conhecidos)
    n = 128
    nomes = sorted({s for s in df.last_place_name.astype(str) if s and s != 'nan'})
    idx = {s: i for i, s in enumerate(nomes)}
    cel = [Counter() for _ in range(n * n)]
    for x, y, s in zip(px, py, df.last_place_name.astype(str)):
        if s in idx:
            cel[(y * n // N) * n + (x * n // N)][idx[s]] += 1
    v = [c.most_common(1)[0][0] if c else -1 for c in cel]
    rle = []
    for val in v:
        if rle and rle[-2] == val:
            rle[-1] += 1
        else:
            rle += [val, 1]
    lugares.registra(radar, {'n': n, 'nomes': [_bonito(s) for s in nomes], 'rle': rle})
    return MD[radar]


def _bonito(s):
    import re
    return re.sub(r'(?<=[a-z])(?=[A-Z0-9])|(?<=[A-Z])(?=[A-Z][a-z])', ' ', s).strip()


def radar_png(radar):
    """Caminho da imagem do radar gerada para um mapa novo (ou None)."""
    f = os.path.join(pasta(), 'radares', os.path.basename(radar).replace('.png', '') + '.png')
    return f if os.path.exists(f) else None


def callouts(radar):
    """Rótulos [x, y, nome] no centro de cada lugar, para escrever no radar."""
    g = lugares._grade(radar)
    if not g:
        return []
    n, nomes, cel = g
    soma = {}
    for i, v in enumerate(cel):
        if v < 0:
            continue
        y, x = divmod(i, n)
        s = soma.setdefault(v, [0, 0, 0])
        s[0] += x
        s[1] += y
        s[2] += 1
    out = []
    for v, (sx, sy, c) in soma.items():
        if c >= 3:
            out.append([round((sx / c + 0.5) * N / n), round((sy / c + 0.5) * N / n), nomes[v]])
    return out


__all__ = ['cria', 'radar_png', 'callouts', 'math']
