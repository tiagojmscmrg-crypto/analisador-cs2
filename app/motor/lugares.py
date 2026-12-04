"""Nome oficial do lugar (o mesmo do radar do jogo) para um ponto do radar, por uma grade pré-calculada."""
import json
import os

_G = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lugares.json'), encoding='utf-8'))
_GRADE = {}


def _grade(radar):
    if radar not in _GRADE:
        g = _G.get(radar)
        if not g:
            _GRADE[radar] = None
        else:
            cel = []
            r = g['rle']
            for i in range(0, len(r), 2):
                cel += [r[i]] * r[i + 1]
            _GRADE[radar] = (g['n'], g['nomes'], cel)
    return _GRADE[radar]


def nome(radar, x, y, lw=0):
    if lw and radar == 'de_nuke':
        radar = 'de_nuke_lower'
    g = _grade(radar)
    if not g or x is None or y is None or x != x or y != y:
        return None
    n, nomes, cel = g
    i = min(n - 1, max(0, int(y * n / 1024)))
    j = min(n - 1, max(0, int(x * n / 1024)))
    v = cel[i * n + j]
    return nomes[v] if v >= 0 else None
