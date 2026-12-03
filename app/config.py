"""Configuração do jogador e pasta de dados (%LOCALAPPDATA%\\AnalisadorCS2)."""
import json
import os
import re

PADRAO = {'steam_id': '', 'pasta_demos': '', 'pasta_pro': '', 'atualizar_sozinho': True, 'nome': ''}


def pasta_dados():
    base = os.environ.get('LOCALAPPDATA') or os.path.join(os.path.expanduser('~'), '.local', 'share')
    p = os.path.join(base, 'AnalisadorCS2')
    os.makedirs(p, exist_ok=True)
    return p


def _arq():
    return os.path.join(pasta_dados(), 'config.json')


def ler():
    try:
        c = json.load(open(_arq(), encoding='utf-8'))
    except (OSError, ValueError):
        c = {}
    return {**PADRAO, **c}


def salvar(novo):
    c = ler()
    for k in PADRAO:
        if k in novo:
            c[k] = novo[k]
    m = re.search(r'7656\d{13}', str(c['steam_id']))  # aceita o número ou o link do perfil
    c['steam_id'] = m.group(0) if m else ''.join(ch for ch in str(c['steam_id']) if ch.isdigit())
    json.dump(c, open(_arq(), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return c


def pastas_sugeridas():
    """Pastas onde o CS2 costuma guardar demos e replays."""
    out = []
    for raiz in [os.environ.get('ProgramFiles(x86)', r'C:\Program Files (x86)'), r'D:\SteamLibrary', r'E:\SteamLibrary', r'C:\SteamLibrary']:
        for sub in [r'Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\replays',
                    r'steamapps\common\Counter-Strike Global Offensive\game\csgo\replays']:
            p = os.path.join(raiz, sub)
            if os.path.isdir(p):
                out.append(p)
    for p in [os.path.join(os.path.expanduser('~'), 'Documents', 'Demos'), os.path.join(os.path.expanduser('~'), 'Downloads')]:
        if os.path.isdir(p):
            out.append(p)
    return out
