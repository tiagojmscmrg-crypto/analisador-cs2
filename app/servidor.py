"""Servidor local (só neste computador) que entrega o painel e os dados analisados."""
import json
import mimetypes
import os
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import analisador, atualizador, config
from .motor.recursos import recurso, web
from .versao import VERSAO

mimetypes.add_type('application/javascript', '.js')
mimetypes.add_type('text/css', '.css')
mimetypes.add_type('image/png', '.png')
JANELA = {'w': None}  # janela do pywebview (para o seletor de pasta)


def _exemplo(arq, vazio):
    try:
        return json.load(open(recurso(arq), encoding='utf-8'))
    except (OSError, ValueError):
        return vazio


def _dados(nome):
    """Conteúdo de um conjunto de dados pelo nome que o painel usa (dash.data)."""
    pd_ = config.pasta_dados()
    if nome == 'partidas':
        return analisador.partidas()
    if nome == 'replays_pro':
        return _exemplo('replays_pro_exemplo.json', []) + analisador.replays_pro()
    if nome == 'jogadas':
        p = os.path.join(pd_, 'jogadas.json')
        J = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {'demos': [], 'jogadas': [], 'setups': []}
        E = _exemplo('jogadas_exemplo.json', {'demos': [], 'jogadas': [], 'setups': []})
        return {k: E.get(k, []) + J.get(k, []) for k in ('demos', 'jogadas', 'setups')}
    if nome in ('taticas', 'catalogo'):
        p = recurso(nome + '.json')
        return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else None
    if nome.startswith('rp_') and nome[3:].isdigit():
        k = int(nome[3:])
        if k == 901:
            return recurso('pro_901.json')  # demo de exemplo que vem com o programa
        p = os.path.join(pd_, 'rp', 'pro', f'compacto_{k}.json') if k >= 900 else os.path.join(pd_, 'rp', f'rp_{k}.json')
        if not os.path.exists(p):
            return None
        try:  # arquivo grande: vai direto do disco (os antigos, gravados fora do UTF-8, são convertidos antes)
            with open(p, 'rb') as f:
                f.read().decode('utf-8')
        except UnicodeDecodeError:
            from .motor.pacote import ler_json
            ler_json(p)
        return p
    return None


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _env(self, codigo, corpo, tipo='application/json; charset=utf-8'):
        if isinstance(corpo, (dict, list)) or corpo is None:
            corpo = json.dumps(corpo, ensure_ascii=False).encode('utf-8')
        elif isinstance(corpo, str):
            corpo = corpo.encode('utf-8')
        self.send_response(codigo)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(corpo)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(corpo)

    def _arquivo(self, caminho):
        if not os.path.isfile(caminho):
            return self._env(404, {'erro': 'não encontrado'})
        tipo = mimetypes.guess_type(caminho)[0] or 'application/octet-stream'
        if tipo.startswith('text/') or tipo.endswith('javascript'):
            tipo += '; charset=utf-8'
        with open(caminho, 'rb') as f:
            self._env(200, f.read(), tipo)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        p = urllib.parse.unquote(u.path)
        if p in ('/', '/index.html'):
            return self._arquivo(web('index.html'))
        if p.startswith('/web/'):
            return self._arquivo(web(*p[5:].split('/')))
        if p.startswith('/radar/'):
            return self._arquivo(recurso('radares', os.path.basename(p)))
        if p.startswith('/recursos/'):
            return self._arquivo(recurso(os.path.basename(p)))
        if p.startswith('/api/dados/'):
            nome = p[len('/api/dados/'):]
            d = _dados(nome)
            if d is None:
                return self._env(404, None)
            if isinstance(d, str):
                return self._arquivo(d)
            return self._env(200, d)
        if p == '/api/estado':
            c = config.ler()
            return self._env(200, dict(versao=VERSAO, config=c, analise=analisador.ESTADO, atualizacao=atualizador.ESTADO,
                                       pendentes=len(analisador.pendentes()) if not analisador.ESTADO['rodando'] else None,
                                       erros=analisador.erros(), sugestoes=config.pastas_sugeridas(), pasta_pro_sugerida=config.PASTA_PRO,
                                       dados=config.pasta_dados()))
        if p == '/api/atualizacao':
            return self._env(200, atualizador.verificar())
        return self._env(404, {'erro': 'não encontrado'})

    def do_POST(self):
        p = urllib.parse.urlparse(self.path).path
        n = int(self.headers.get('Content-Length') or 0)
        try:
            corpo = json.loads(self.rfile.read(n) or b'{}')
        except ValueError:
            corpo = {}
        if p == '/api/config':
            return self._env(200, config.salvar(corpo))
        if p == '/api/analisar':
            return self._env(200, {'iniciou': analisador.analisar_tudo()})
        if p == '/api/atualizar':
            return self._env(200, {'iniciou': atualizador.instalar()})
        if p == '/api/escolher_pasta':
            w = JANELA['w']
            if not w:
                return self._env(200, {'pasta': None})
            try:
                import webview
                r = w.create_file_dialog(webview.FOLDER_DIALOG)
                return self._env(200, {'pasta': r[0] if r else None})
            except Exception as e:
                return self._env(200, {'pasta': None, 'erro': str(e)})
        if p == '/api/criar_pasta_pro':
            try:
                return self._env(200, {'pasta': config.criar_pasta_pro()})
            except OSError as e:
                return self._env(200, {'pasta': None, 'erro': str(e)})
        if p == '/api/abrir_pasta':
            try:
                os.startfile(config.pasta_dados())  # só existe no Windows
            except Exception:
                pass
            return self._env(200, {})
        return self._env(404, {'erro': 'não encontrado'})


def iniciar(porta=0):
    srv = ThreadingHTTPServer(('127.0.0.1', porta), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]
