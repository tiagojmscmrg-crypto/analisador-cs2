"""Teste de migração entre versões — SÓ para máquina descartável (runner do GitHub ou Windows Sandbox).

Usa dados SINTÉTICOS (os mesmos replays de tests/test_academy.py). Nunca roda num PC de uso diário: todos os comandos
exigem ANALISADOR_TESTE_ISOLADO=1.

Comandos:
  semeia_base <pasta>                    perfil de 0.1.44: partida sintética, índice e configuração
  semeia_playbook <pasta> <raiz_codigo>  dados de 0.1.45 criados pelo código daquela versão: estratégias, lixeira,
                                         round ligado e configuração do IGL
  semeia_academy <pasta>                 dados de 0.1.46: tentativa respondida, favorito e reflexão (código atual)
  foto <pasta> <saida.json>              sha256 de cada arquivo de dados do usuário
  confere <pasta> <foto.json>            todo arquivo da foto continua igual (arquivos novos são permitidos)
  backup <pasta> <raiz_codigo> <saida>   exporta o bloco do IGL com o código de <raiz_codigo>
"""
import hashlib
import json
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IGNORAR = ('registro.txt', 'teste_backup_igl.json')
PASTAS_CACHE = ('igl/navegavel', 'cache', '__pycache__', 'backups_antes_de_restaurar', 'janela')   # janela = perfil do WebView2 (cache do navegador embutido)


def _isolado():
    if os.environ.get('ANALISADOR_TESTE_ISOLADO') != '1':
        sys.exit('recusado: defina ANALISADOR_TESTE_ISOLADO=1 (só em máquina descartável)')


def semeia_base(pasta):
    sys.path.insert(0, os.path.join(RAIZ, 'tests'))
    sys.path.insert(0, RAIZ)
    import test_academy as T
    from test_academy_tela import monta_perfil
    deb, rp = T.base()
    monta_perfil(os.path.dirname(pasta.rstrip('\\/')), deb, rp)
    print('semeado perfil base em', pasta)


def _api_de(raiz):
    """Importa o pacote app.igl de outra árvore de código (versão antiga) num processo limpo."""
    sys.path.insert(0, raiz)
    for m in [m for m in sys.modules if m == 'app' or m.startswith('app.')]:
        del sys.modules[m]
    import app.igl as igl
    return igl


def semeia_playbook(pasta, raiz):
    igl = _api_de(raiz)
    P = [dict(partida=1, mapa='Mirage', radar='de_mirage', data='01/01', ts=1767225600, placar='13-9')]
    A = lambda m, r, c=None: igl.api(m, r, {}, c, P, pasta)  # noqa: E731
    e1 = A('POST', 'playbook/salvar', {'estrategia': dict(nome='Execução A sintética', codigo='EXA', mapa='Mirage', lado='TR')})['estrategia']
    e2 = A('POST', 'playbook/salvar', {'estrategia': dict(nome='Default lento', codigo='DEF', mapa='Mirage', lado='TR')})['estrategia']
    e1 = dict(e1, descricao='editada uma vez')
    A('POST', 'playbook/salvar', {'estrategia': e1})            # gera uma versão no histórico
    A('POST', 'playbook/excluir', {'id': e2['id']})            # vai para a lixeira
    A('POST', 'playbook/associar', {'partida': 1, 'r': 1, 'estrategia': e1['id'], 'nota': 'teste'})
    A('POST', 'playbook/favorito', {'id': e1['id'], 'valor': True})
    c = A('GET', 'config')['config']
    if isinstance(c, dict):
        c = dict(c)
        for k, v in list(c.items()):
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                c[k] = v + 1
                break
        A('POST', 'config', c)
    print('semeado Playbook/config com o código de', raiz)


def semeia_academy(pasta):
    igl = _api_de(RAIZ)
    P = [dict(partida=1, mapa='Mirage', radar='de_mirage', data='01/01', ts=1767225600, placar='13-9')]
    A = lambda m, r, c=None: igl.api(m, r, {}, c, P, pasta)  # noqa: E731
    e = A('POST', 'academy/iniciar', {'partida': 1, 'r': 1, 'relogio': '1:25', 'tempo_limite': 0})
    A('POST', 'academy/responder', {'id': e['id'], 'opcao': e['opcoes'][0]['id'], 'justificativa': 'sintética', 'confianca': 60})
    A('POST', 'academy/favorito', {'id': e['id'], 'valor': True})
    A('POST', 'academy/reflexao', {'id': e['id'], 'texto': 'reflexão sintética'})
    if any(o.get('id') for o in e['opcoes']) and hasattr(igl, 'api'):
        A('POST', 'validacao/alternativa', {'tentativa': e['id'], 'opcao': e['opcoes'][0]['id'], 'marca': 'adequada', 'obs': 'sintética'})
        rv = A('GET', 'validacao/regioes')
        if rv.get('pendentes'):
            A('POST', 'validacao/regiao', {'radar': 'de_mirage', 'id': rv['pendentes'][0], 'acao': 'aprovar'})
    print('semeado Academy e validação assistida')


def _arquivos(pasta):
    for raiz, dirs, fs in os.walk(pasta):
        rel = os.path.relpath(raiz, pasta).replace('\\', '/')
        if any(rel == c or rel.startswith(c + '/') for c in PASTAS_CACHE):
            continue
        for f in fs:
            if f in IGNORAR or f.endswith('.tmp'):
                continue
            yield os.path.join(raiz, f), (rel + '/' + f if rel != '.' else f)


def foto(pasta, saida):
    d = {rel: hashlib.sha256(open(p, 'rb').read()).hexdigest() for p, rel in _arquivos(pasta)}
    json.dump(d, open(saida, 'w'), indent=1, sort_keys=True)
    print(f'{len(d)} arquivos fotografados')


def confere(pasta, ref):
    a = json.load(open(ref))
    b = {rel: hashlib.sha256(open(p, 'rb').read()).hexdigest() for p, rel in _arquivos(pasta)}
    falt = sorted(k for k in a if k not in b)
    dif = sorted(k for k in a if k in b and a[k] != b[k])
    novos = sorted(k for k in b if k not in a)
    print(f'conferidos {len(a)} arquivos: faltando={falt} alterados={dif} novos={novos}')
    if falt or dif:
        sys.exit('MIGRACAO FALHOU: dados do usuário perdidos ou alterados')
    print('MIGRACAO OK: todos os dados preservados')


def backup(pasta, raiz, saida):
    igl = _api_de(raiz)
    from app.igl import backup as bk
    b = bk.exporta(pasta)
    json.dump(b, open(saida, 'w', encoding='utf-8'), ensure_ascii=False)
    print('backup exportado com o código de', raiz, '·', igl.__name__, '·', {k: len(v) if hasattr(v, '__len__') else v for k, v in b.items() if k in ('estrategias', 'tentativas', 'rounds')})


if __name__ == '__main__':
    _isolado()
    cmd, *args = sys.argv[1:]
    if args and cmd != 'confere' and cmd != 'foto':   # o código do programa acha a pasta de dados por LOCALAPPDATA
        os.environ['LOCALAPPDATA'] = os.path.dirname(os.path.abspath(args[0]).rstrip('\\/'))
    dict(semeia_base=semeia_base, semeia_playbook=semeia_playbook, semeia_academy=semeia_academy, foto=foto, confere=confere, backup=backup)[cmd](*args)
