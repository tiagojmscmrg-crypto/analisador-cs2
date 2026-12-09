"""Backup dos dados do jogador (metas, revisões, playlists, anotações…).

Os dados de estudo ficam no armazenamento da janela (localStorage). A tela monta o arquivo de backup
e o servidor só grava, lista e lê esses arquivos na pasta Documentos/Analisador CS2/Backups.
As partidas são ligadas pela assinatura da demo (tamanho + hash do 1º MB), que é a mesma em qualquer PC
e em qualquer pasta; o número local da partida (k) muda de um PC para outro.
"""
import json
import os
import re
import time

from . import analisador

LIMITE = 30 * 1024 * 1024  # 30 MB: muito acima de qualquer backup real, só barra arquivo errado


def pasta():
    docs = os.path.join(os.path.expanduser('~'), 'Documents')
    base = docs if os.path.isdir(docs) else os.path.expanduser('~')
    p = os.path.join(base, 'Analisador CS2', 'Backups')
    os.makedirs(p, exist_ok=True)
    return p


def _nome_ok(nome):
    nome = os.path.basename(str(nome or ''))
    nome = re.sub(r'[^\w\-. ()]', '_', nome)[:120]
    if not nome.lower().endswith('.json'):
        nome += '.json'
    return nome


def salvar(nome, texto):
    """Grava o backup sem sobrescrever outro arquivo. A gravação vai para um arquivo temporário e só
    depois troca de nome: se faltar espaço no meio, nenhum backup antigo fica pela metade."""
    if not isinstance(texto, str) or len(texto.encode('utf-8')) > LIMITE:
        return {'erro': 'Backup grande demais ou vazio.'}
    try:
        o = json.loads(texto)
    except ValueError:
        return {'erro': 'O conteúdo do backup não é um JSON válido.'}
    if not isinstance(o, dict) or o.get('formato') != 'analisador-cs2-backup':
        return {'erro': 'O conteúdo não é um backup do Analisador CS2.'}
    p = pasta()
    destino = os.path.join(p, _nome_ok(nome))
    base_, ext = os.path.splitext(destino)
    i = 2
    while os.path.exists(destino):
        destino = f'{base_} ({i}){ext}'
        i += 1
    tmp = destino + '.parcial'
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(texto)
    os.replace(tmp, destino)
    return {'arquivo': destino, 'pasta': p}


def lista():
    p = pasta()
    out = []
    for n in os.listdir(p):
        f = os.path.join(p, n)
        if n.lower().endswith('.json') and os.path.isfile(f):
            out.append({'nome': n, 'bytes': os.path.getsize(f), 'em': int(os.path.getmtime(f))})
    out.sort(key=lambda x: -x['em'])
    return {'pasta': p, 'arquivos': out[:50]}


def ler(nome):
    f = os.path.join(pasta(), _nome_ok(nome))
    if not os.path.isfile(f):
        return {'erro': 'Arquivo não encontrado.'}
    if os.path.getsize(f) > LIMITE:
        return {'erro': 'Arquivo grande demais para ser um backup.'}
    with open(f, encoding='utf-8') as fh:
        return {'texto': fh.read(), 'nome': os.path.basename(f)}


def assinaturas():
    """k local → assinatura e um resumo para mostrar 'Aguardando demo: Dust2 13-7 (03/12)'."""
    out = {}
    for sig, d in analisador.ler_indice()['demos'].items():
        if d.get('estado') != 'ok' or d.get('k') is None:
            continue
        ln = d.get('linha') or {}
        m = re.search(r'match730_(\d+)', ln.get('arquivo') or '')
        out[str(d['k'])] = {'sig': sig, 'mapa': ln.get('mapa', ''), 'data': ln.get('data', ''), 'ano': ln.get('ano'),
                            'placar': ln.get('placar', ''), 'pro': bool(d.get('pro')), 'exemplo': bool(d.get('exemplo')),
                            'partida_id': m.group(1) if m else ''}
    return {'mapa': out, 'em': int(time.time())}
