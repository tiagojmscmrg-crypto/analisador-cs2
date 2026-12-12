"""Teste de restauração do IGL para ambiente ISOLADO (Windows Sandbox ou máquina de teste com cópia dos dados).

Exporta o bloco do IGL, apaga do perfil o Playbook, o Academy e as configurações do IGL, restaura e confere que voltou
tudo igual. Por segurança só roda com a variável de ambiente ANALISADOR_TESTE_ISOLADO=1 (o script do Sandbox define);
num PC de uso diário, sem a variável, não apaga nada.
"""
import json
import os
import shutil
import urllib.request

from .. import config
from .backup import ARQS, _canon


def _get(url):
    with urllib.request.urlopen(url, timeout=120) as r:
        return json.loads(r.read())


def _post(url, corpo):
    req = urllib.request.Request(url, data=json.dumps(corpo).encode(), headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())


def restauracao(base):
    if os.environ.get('ANALISADOR_TESTE_ISOLADO') != '1':
        print('TESTE RESTAURACAO recusado: defina ANALISADOR_TESTE_ISOLADO=1 (só em ambiente isolado com cópia dos dados)')
        return False
    pasta = config.pasta_dados()
    antes = _get(base + 'api/igl/backup')
    json.dump(antes, open(os.path.join(pasta, 'teste_backup_igl.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    for rel in ARQS.values():
        f = os.path.join(pasta, rel)
        if os.path.exists(f):
            os.remove(f)
    vazio = _get(base + 'api/igl/backup')
    r = _post(base + 'api/igl/backup/restaurar', {'igl': antes})
    depois = _get(base + 'api/igl/backup')
    falhas = []
    if not r.get('ok'):
        falhas.append(f"restaurar: {r.get('erro')}")
    for k in ('estrategias', 'excluidas', 'rounds', 'funcoes', 'tentativas', 'exercicios', 'config'):
        if _canon(antes.get(k)) != _canon(depois.get(k)):
            falhas.append(f'{k}: diferente depois de restaurar')
    print(f"TESTE RESTAURACAO perfil apagado: estrategias={len(vazio.get('estrategias') or [])} | restaurado: estrategias={len(depois.get('estrategias') or [])} "
          f"lixeira={len(depois.get('excluidas') or [])} vinculos={len(depois.get('rounds') or {})} tentativas={len(depois.get('tentativas') or [])}")
    for f in falhas:
        print('TESTE RESTAURACAO FALHA', f)
    if r.get('copia') and os.path.isdir(r['copia']):
        shutil.rmtree(r['copia'], ignore_errors=True)
    print('TESTE RESTAURACAO OK' if not falhas else 'TESTE RESTAURACAO FALHOU')
    return not falhas
