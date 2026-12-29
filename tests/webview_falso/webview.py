"""pywebview falso para os testes da validação da candidata (tests/test_candidata_validacao.py).

Imita o que importa do pywebview no Windows: start(func, w) roda `func` numa thread À PARTE, sem daemon, e só volta
quando a janela fecha; guilib é o winforms, com o motor em guilib.renderer; evaluate_js depois de a janela fechar
falha. Como o pywebview 6.2.1 (webview/window.py): a ponte JS fica pronta (eventos loaded e _pywebviewready) só
depois do evento load da página, e evaluate_js espera _pywebviewready por no máximo LIMITE_API segundos (20 no
pywebview) e então levanta WebViewException('Main window failed to start').
MODO (atributo do módulo) escolhe o cenário:
- 'completa': responde a todos os passos; a janela fecha quando o executor chama destroy();
- 'fecha_cedo': a janela fecha sozinha depois de 2 passos (o usuário fechou): start() volta e evaluate_js falha;
- 'trava': depois de 2 passos a janela fecha e o passo seguinte nunca responde (a thread fica presa);
- 'incompleta': window.__ordem sem um dos passos obrigatórios;
- 'sem_resposta': um passo devolve vazio;
- 'mshtml': o winforms caiu para o MSHTML;
- 'ponte_lenta': a ponte só fica pronta PONTE_ATRASO s depois de a janela aparecer (mais que LIMITE_API: a página
  demora a chegar ao evento load, como com um perfil grande);
- 'sem_ponte': a ponte nunca fica pronta;
- 'fecha_na_carga': a janela fecha sozinha antes de a ponte ficar pronta.
CHAMADAS_ANTES_DA_PONTE conta as chamadas de evaluate_js feitas antes de a ponte ficar pronta."""
import json
import threading
import types

MODO = 'completa'
UA_EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
ORDEM = ['carregou', 'central', 'placar_abre', 'placar', 'igl_abre', 'igl_trades_abre', 'igl_trades', 'replay_abre', 'replay', 'troca_textos', 'sem_erros']
guilib = None
LIMITE_API = 20
PONTE_ATRASO = 0.0
CHAMADAS_ANTES_DA_PONTE = 0


class WebViewException(Exception):
    pass


class _Pronto:
    """Um evento do pywebview (set, is_set, wait)."""
    def __init__(self):
        self._e = threading.Event()

    def set(self):
        self._e.set()

    def is_set(self):
        return self._e.is_set()

    def wait(self, t=None):
        return self._e.wait(t)


class _Evento:
    def __init__(self):
        self.fs = []

    def __iadd__(self, f):
        self.fs.append(f)
        return self

    def dispara(self):
        for f in self.fs:
            f()


class _Janela:
    def __init__(self):
        self.events = types.SimpleNamespace(closed=_Evento(), shown=_Pronto(), before_load=_Pronto(), loaded=_Pronto(), _pywebviewready=_Pronto())
        self.aberta = threading.Event()
        self.aberta.set()
        self.fechada = threading.Event()
        self.passos = 0

    def fecha(self):
        if self.aberta.is_set():
            self.aberta.clear()
            self.events.closed.dispara()
            self.fechada.set()

    def destroy(self):
        self.fecha()

    def evaluate_js(self, codigo):
        global CHAMADAS_ANTES_DA_PONTE
        if not self.events._pywebviewready.is_set():
            CHAMADAS_ANTES_DA_PONTE += 1
        if not self.events._pywebviewready.wait(LIMITE_API):
            raise WebViewException('Main window failed to start')
        if not self.aberta.is_set():
            raise RuntimeError('WebView: a janela foi fechada')
        if codigo == 'navigator.userAgent':
            return UA_EDGE
        if codigo == 'window.__ordem':
            return [n for n in ORDEM if n != 'replay'] if MODO == 'incompleta' else list(ORDEM)
        if codigo.startswith('JSON.stringify(window.__passos['):
            self.passos += 1
            if MODO in ('fecha_cedo', 'trava') and self.passos > 2:
                self.fecha()
                if MODO == 'trava':
                    threading.Event().wait()   # nunca responde
                raise RuntimeError('WebView: a janela foi fechada')
            if MODO == 'sem_resposta' and self.passos == 5:
                return None
            nome = json.loads(codigo[len('JSON.stringify(window.__passos['):codigo.index(']')])
            return json.dumps(dict(ok=True, det=f'{nome} (falso)'))
        return True


def create_window(titulo, url, **kw):
    return _Janela()


def start(func=None, w=None, gui=None, **kw):
    global guilib
    guilib = types.ModuleType('webview.platforms.winforms')
    guilib.renderer = 'mshtml' if MODO == 'mshtml' else 'edgechromium'
    global CHAMADAS_ANTES_DA_PONTE
    CHAMADAS_ANTES_DA_PONTE = 0
    w.events.shown.set()

    def carrega():   # o evento load da página; então o NavigationCompleted injeta a ponte
        if MODO == 'sem_ponte':
            return
        if MODO == 'fecha_na_carga':
            threading.Event().wait(PONTE_ATRASO)
            w.fecha()
            return
        if MODO == 'ponte_lenta':
            threading.Event().wait(PONTE_ATRASO)
        for n in ('before_load', 'loaded', '_pywebviewready'):
            getattr(w.events, n).set()

    threading.Thread(target=carrega, daemon=True).start()
    th = threading.Thread(target=func, args=(w,), daemon=False)   # como o pywebview: sem daemon
    th.start()
    w.fechada.wait()   # como o pywebview: start() só volta quando a janela fecha
