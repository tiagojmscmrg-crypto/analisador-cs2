"""Dados de projeção dos radares (pos_x, pos_y, scale): os que vêm com o programa e os que o programa
monta sozinho para mapas novos (guardados na pasta de dados). Todos os módulos usam este mesmo dicionário."""
import json
import os

from .recursos import recurso

MD = json.load(open(recurso('map_data.json'), encoding='utf-8'))
_BASE = dict(MD)


def pasta():
    b = os.environ.get('LOCALAPPDATA') or os.path.join(os.path.expanduser('~'), '.local', 'share')
    p = os.path.join(b, 'AnalisadorCS2', 'mapas')
    os.makedirs(p, exist_ok=True)
    return p


def _arq():
    return os.path.join(pasta(), 'map_data.json')


def carrega_extras():
    try:
        ex = json.load(open(_arq(), encoding='utf-8'))
    except (OSError, ValueError):
        ex = {}
    for k, v in ex.items():
        if k not in _BASE:
            MD[k] = v
    return ex


def registra(radar, dados):
    ex = carrega_extras()
    ex[radar] = dados
    json.dump(ex, open(_arq(), 'w', encoding='utf-8'), ensure_ascii=False)
    MD[radar] = dados


carrega_extras()
