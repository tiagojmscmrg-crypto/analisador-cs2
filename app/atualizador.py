"""Atualização pelo GitHub Releases: compara a versão instalada com a última publicada,
baixa o instalador novo e roda em modo silencioso (ele fecha o programa, atualiza e abre de novo)."""
import json
import os
import subprocess
import sys
import tempfile
import threading
import urllib.request

from .versao import REPO, VERSAO

ESTADO = {'verificado': False, 'nova': None, 'notas': '', 'url': None, 'baixando': False, 'progresso': 0, 'erro': ''}


def _v(t):
    import re
    m = re.match(r'\s*[vV]?(\d+)\.(\d+)\.(\d+)', str(t))  # aceita compilação candidata: 0.1.46-rc1 -> (0, 1, 46)
    return tuple(int(x) for x in m.groups()) if m else (0, 0, 0)


def verificar():
    try:
        req = urllib.request.Request(f'https://api.github.com/repos/{REPO}/releases/latest',
                                     headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'AnalisadorCS2'})
        with urllib.request.urlopen(req, timeout=8) as r:
            j = json.load(r)
        tag = j.get('tag_name', '')
        asset = next((a for a in j.get('assets', []) if a['name'].lower().endswith('.exe') and 'setup' in a['name'].lower()), None)
        ESTADO.update(verificado=True, erro='')
        if asset and _v(tag) > _v(VERSAO):
            ESTADO.update(nova=tag.lstrip('vV'), notas=(j.get('body') or '')[:2000], url=asset['browser_download_url'])
        else:
            ESTADO.update(nova=None, url=None)
    except Exception as e:  # sem internet ou sem versão publicada: segue sem atualizar
        ESTADO.update(verificado=True, erro=str(e)[:200])
    return dict(ESTADO, atual=VERSAO)


def instalar(ao_sair=None):
    if not ESTADO.get('url') or ESTADO['baixando']:
        return False

    def tarefa():
        try:
            ESTADO.update(baixando=True, progresso=0, erro='')
            destino = os.path.join(tempfile.gettempdir(), f"AnalisadorCS2-Setup-{ESTADO['nova']}.exe")
            req = urllib.request.Request(ESTADO['url'], headers={'User-Agent': 'AnalisadorCS2'})
            with urllib.request.urlopen(req, timeout=30) as r, open(destino, 'wb') as f:
                total = int(r.headers.get('Content-Length') or 0)
                feito = 0
                while True:
                    b = r.read(1 << 16)
                    if not b:
                        break
                    f.write(b)
                    feito += len(b)
                    if total:
                        ESTADO['progresso'] = round(100 * feito / total)
            if sys.platform == 'win32':
                subprocess.Popen([destino, '/SILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CLOSEAPPLICATIONS'],
                                 creationflags=0x00000008)  # DETACHED_PROCESS
            if ao_sair:
                ao_sair()
            os._exit(0)
        except Exception as e:
            ESTADO.update(baixando=False, erro=f'Não foi possível baixar a atualização: {e}'[:300])

    threading.Thread(target=tarefa, daemon=True).start()
    return True
