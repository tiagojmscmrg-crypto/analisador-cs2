"""Configuração do jogador e pasta de dados (%LOCALAPPDATA%\\AnalisadorCS2)."""
import json
import os
import re

PADRAO = {'steam_id': '', 'pasta_demos': '', 'pasta_pro': '', 'atualizar_sozinho': True, 'nome': '', 'faceit_nick': '', 'faceit_chave': '', 'importar_downloads': True}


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


REPLAYS = os.path.join('steamapps', 'common', 'Counter-Strike Global Offensive', 'game', 'csgo', 'replays')
PASTA_PRO = r'C:\Demos Profissionais CS2'


def _bibliotecas_steam():
    """Pastas das bibliotecas da Steam: a da instalação (registro do Windows) e as listadas em libraryfolders.vdf."""
    raizes = []
    try:
        import winreg
        for chave, nome in [(winreg.HKEY_CURRENT_USER, r'Software\Valve\Steam'), (winreg.HKEY_LOCAL_MACHINE, r'SOFTWARE\WOW6432Node\Valve\Steam')]:
            try:
                with winreg.OpenKey(chave, nome) as k:
                    for v in ('SteamPath', 'InstallPath'):
                        try:
                            raizes.append(os.path.normpath(winreg.QueryValueEx(k, v)[0]))
                        except OSError:
                            pass
            except OSError:
                pass
    except ImportError:  # fora do Windows
        pass
    for raiz in list(raizes):
        vdf = os.path.join(raiz, 'steamapps', 'libraryfolders.vdf')
        try:
            for m in re.finditer(r'"path"\s+"([^"]+)"', open(vdf, encoding='utf-8', errors='ignore').read()):
                raizes.append(os.path.normpath(m.group(1).replace('\\\\', '\\')))
        except OSError:
            pass
    # caminhos comuns em todos os discos
    for letra in 'CDEFGHIJ':
        for sub in ['Steam', 'SteamLibrary', r'Program Files (x86)\Steam', r'Games\Steam', r'Jogos\Steam']:
            raizes.append(f'{letra}:\\{sub}')
    vistos, out = set(), []
    for r in raizes:
        k = r.lower()
        if k not in vistos:
            vistos.add(k)
            out.append(r)
    return out


def pastas_sugeridas():
    """Pastas onde o CS2 guarda as demos baixadas pelo jogo (csgo\\replays), em todas as bibliotecas da Steam."""
    out = []
    for raiz in _bibliotecas_steam():
        p = os.path.join(raiz, REPLAYS)
        if os.path.isdir(p) and p not in out:
            out.append(p)

    # a que tem mais demos primeiro; empate: disco C:, o mais comum
    def ordem(p):
        try:
            n = sum(1 for a in os.listdir(p) if a.lower().endswith('.dem'))
        except OSError:
            n = 0
        return (-n, not p.upper().startswith('C:'))
    return sorted(out, key=ordem)


def criar_pasta_pro():
    os.makedirs(PASTA_PRO, exist_ok=True)
    return PASTA_PRO


def contas_steam():
    """Contas que já entraram na Steam neste PC (config/loginusers.vdf): Steam ID e nome, a mais recente primeiro."""
    out, vistos = [], set()
    for raiz in _bibliotecas_steam():
        arq = os.path.join(raiz, 'config', 'loginusers.vdf')
        try:
            txt = open(arq, encoding='utf-8', errors='ignore').read()
        except OSError:
            continue
        for m in re.finditer(r'"(7656\d{13})"\s*\{([^}]*)\}', txt):
            sid, corpo = m.group(1), m.group(2)
            if sid in vistos:
                continue
            vistos.add(sid)
            campo = lambda k: (re.search(rf'"{k}"\s+"([^"]*)"', corpo, re.I) or [None, ''])[1]  # noqa: E731
            out.append(dict(steam_id=sid, nome=campo('PersonaName'), conta=campo('AccountName'), recente=campo('MostRecent') == '1'))
    return sorted(out, key=lambda c: not c['recente'])


def contar_demos(p):
    try:
        return sum(1 for a in os.listdir(p) if a.lower().endswith('.dem'))
    except OSError:
        return 0


def pasta_importadas():
    """Demos trazidas da pasta Downloads (FACEIT, Gamers Club…), já descompactadas."""
    p = os.path.join(pasta_dados(), 'importadas')
    os.makedirs(p, exist_ok=True)
    return p


def pasta_downloads():
    if os.name == 'nt':
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r'Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders') as k:
                return winreg.QueryValueEx(k, '{374DE290-123F-4565-9164-39C4925E467B}')[0]
        except OSError:
            pass
    return os.path.join(os.path.expanduser('~'), 'Downloads')
