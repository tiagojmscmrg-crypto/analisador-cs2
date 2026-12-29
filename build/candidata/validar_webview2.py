"""Validação da candidata no Windows, no WebView2 (Edge Chromium), com uma CÓPIA do seu perfil real.

- Identifica a candidata validada pelo commit e pela árvore Git (candidata.json, gravado ao montar o pacote).
- Exige o renderizador Edge Chromium (WebView2): qualquer outro é recusado. Motor e user-agent ficam registrados.
- Exige o perfil real (%LOCALAPPDATA%\\AnalisadorCS2, com partidas): ele é COPIADO para uma pasta temporária e o
  programa só enxerga a cópia. Sem o perfil real, a validação FALHA (perfil vazio não a substitui).
- Roda os 12 passos obrigatórios (o renderizador e os 11 de passos.js), cada um exatamente uma vez, numa thread
  própria, e só considera a validação concluída com a confirmação explícita do executor. Janela fechada antes,
  sequência incompleta, passo ausente, repetido ou fora de ordem, ou interrupção: ok=false e saída não zero.
- O relatório só é gravado depois que o executor terminou (ou foi dado como interrompido, com uma cópia do que ele
  tinha feito até ali).
- Confere, antes e depois, que nenhum arquivo do perfil original mudou (caminho, tamanho, data e SHA-256).
- Grava resultado_webview2.json ao lado deste arquivo (sem nomes de jogadores) e sai com 0 só se tudo passou.
Uso (na pasta da candidata, com as dependências instaladas):  python validar_webview2.py"""
import copy
import hashlib
import json
import os
import shutil
import sys
import tempfile
import threading
import time
import traceback

AQUI = os.path.dirname(os.path.abspath(__file__))
PASSOS_JS = 'passos.js'
# os 12 passos obrigatórios, nesta ordem, cada um uma vez (os 11 depois do renderizador vêm de passos.js)
OBRIGATORIOS = ('renderizador', 'carregou', 'central', 'placar_abre', 'placar', 'igl_abre', 'igl_trades_abre', 'igl_trades',
                'replay_abre', 'replay', 'troca_textos', 'sem_erros')
ESPERA_EXECUTOR = 120   # s: depois de a janela fechar, quanto esperar o executor terminar antes de dá-lo por interrompido
# s: quanto esperar a ponte JS do pywebview ficar pronta. O pywebview só injeta a ponte no NavigationCompleted do
# WebView2, que vem depois do evento load da página (imagens e folhas de estilo incluídas); com um perfil grande isso
# passa de 26 s. Esperar só um tempo fixo e chamar evaluate_js (que espera mais 20 s e então levanta
# WebViewException('Main window failed to start')) fechava a janela antes do primeiro passo.
ESPERA_PONTE = 600
# os eventos do pywebview que marcam a ponte pronta, do mais exato ao mais antigo (6.x: _pywebviewready; 5.x: loaded)
EVENTOS_PONTE = ('_pywebviewready', 'loaded')
# a carga da página (só tempos e caminhos de URL do próprio programa), para o diagnóstico
CARGA_JS = ("JSON.stringify((function(){var n=performance.getEntriesByType('navigation')[0]||{};"
            "var r=performance.getEntriesByType('resource').map(function(e){return [new URL(e.name).pathname,Math.round(e.startTime),Math.round(e.duration),e.initiatorType]});"
            "r.sort(function(a,b){return b[2]-a[2]});return {dom_ms:Math.round(n.domContentLoadedEventEnd||0),load_ms:Math.round(n.loadEventEnd||0),"
            "recursos:r.length,mais_lentos:r.slice(0,8)}})())")


def manifesto(pasta):
    """{caminho relativo: (tamanho, data, sha256)} de todos os arquivos (para provar que o original não mudou)."""
    out = {}
    for raiz, _, fs in os.walk(pasta):
        for f in fs:
            p = os.path.join(raiz, f)
            try:
                st = os.stat(p)
                h = hashlib.sha256()
                with open(p, 'rb') as a:
                    for b in iter(lambda: a.read(1 << 20), b''):
                        h.update(b)
                out[os.path.relpath(p, pasta)] = (st.st_size, st.st_mtime_ns, h.hexdigest())
            except OSError as e:
                out[os.path.relpath(p, pasta)] = ('erro', type(e).__name__)
    return out


def partidas(pasta):
    rp = os.path.join(pasta, 'rp')
    fs = os.listdir(rp) if os.path.isdir(rp) else []
    return sum(f.startswith('deb_') and f.endswith('.json') for f in fs), sum(f.startswith('rp_') and f.endswith('.json') for f in fs)


def avalia(res):
    """ok só com: a candidata identificada, a confirmação de conclusão do executor, os 12 passos obrigatórios exatamente
    uma vez e na ordem, todos ok, a cópia fiel e o perfil original inalterado."""
    nomes = [p.get('passo') for p in res.get('passos', [])]
    falta = [n for n in OBRIGATORIOS if n not in nomes]
    repetidos = sorted({n for n in nomes if nomes.count(n) > 1})
    fora = [n for n in nomes if n not in OBRIGATORIOS]
    res['sequencia'] = dict(esperados=len(OBRIGATORIOS), executados=len(nomes), faltando=falta, repetidos=repetidos,
                            inesperados=fora, ordem_certa=nomes == list(OBRIGATORIOS))
    perfil = res.get('perfil', {})
    res['ok'] = bool(res.get('candidata', {}).get('commit')) and res.get('executor', {}).get('concluido') is True \
        and nomes == list(OBRIGATORIOS) and all(p.get('ok') is True for p in res['passos']) \
        and perfil.get('copia_fiel') is True and perfil.get('original_inalterado') is True and not res.get('erro')
    return res['ok']


class Executor:
    """Os passos numa thread própria. `concluido` só vira True depois do último passo obrigatório; janela fechada ou
    erro interrompem. A lista de passos é protegida por trava: o relatório usa uma cópia (snapshot)."""

    def __init__(self, webview, passos_js, espera_inicial=2.0, pausa_abre=3.0, pausa=0.5, espera_ponte=ESPERA_PONTE):
        self.webview, self.passos_js = webview, passos_js
        self.espera_inicial, self.pausa_abre, self.pausa, self.espera_ponte = espera_inicial, pausa_abre, pausa, espera_ponte
        self.trava = threading.Lock()
        self.passos, self.renderizador, self.ponte, self.carga = [], {}, {}, {}
        self.concluido, self.motivo = False, None
        self.fim = threading.Event()       # o executor terminou (concluído ou interrompido)
        self.fechou = threading.Event()    # a janela fechou

    def _passo(self, nome, ok, det):
        with self.trava:
            self.passos.append(dict(passo=nome, ok=bool(ok), det=str(det)[:200]))

    def _js(self, w, codigo):
        if self.fechou.is_set():
            raise RuntimeError('janela fechada antes do fim dos passos')
        return w.evaluate_js(codigo)

    def _espera_ponte(self, w):
        """Espera a ponte JS do pywebview antes da primeira chamada: a janela fechada interrompe; o limite esgotado
        interrompe com o motivo e os eventos que dispararam."""
        ev = getattr(w, 'events', None)
        nome = next((n for n in EVENTOS_PONTE if hasattr(ev, n)), None)
        t0 = time.time()
        if nome is None:   # um pywebview sem esses eventos: fica só com a espera inicial
            self.ponte = dict(evento=None, pronta=None, segundos=0)
            return True
        alvo = getattr(ev, nome)
        while not alvo.wait(0.5):
            if self.fechou.is_set():
                raise RuntimeError(f'janela fechada antes de a ponte JS ficar pronta ({round(time.time() - t0, 1)} s)')
            if time.time() - t0 > self.espera_ponte:
                break
        disparados = {n: bool(getattr(ev, n).is_set()) for n in ('shown', 'before_load', 'loaded', '_pywebviewready') if hasattr(ev, n)}
        self.ponte = dict(evento=nome, pronta=alvo.is_set(), segundos=round(time.time() - t0, 1), eventos=disparados)
        if not alvo.is_set():
            self.motivo = f'a ponte JS do pywebview ({nome}) não ficou pronta em {self.espera_ponte} s; eventos: {disparados}'
            return False
        return True

    def roda(self, w):
        try:
            if not self._espera_ponte(w):
                return
            time.sleep(self.espera_inicial)
            try:   # diagnóstico, fora dos 12 passos: quanto a página levou até o evento load
                c = self._js(w, CARGA_JS)
                self.carga = json.loads(c) if isinstance(c, str) and c else {}
            except Exception as e:
                self.carga = dict(erro=f'{type(e).__name__}: {e}'[:200])
            gl = getattr(self.webview, 'guilib', None)   # no Windows: webview.platforms.winforms; o motor fica em guilib.renderer
            ua = str(self._js(w, 'navigator.userAgent') or '')
            with self.trava:
                self.renderizador = dict(modulo=getattr(gl, '__name__', None), motor=getattr(gl, 'renderer', None), user_agent=ua)
            # o winforms cai para o MSHTML sem avisar quando falta o WebView2: exige o motor E o user-agent do Edge
            if self.renderizador['motor'] != 'edgechromium' or 'Edg/' not in ua:
                self._passo('renderizador', False, 'renderizador alternativo recusado (exige Edge Chromium/WebView2)')
                self.motivo = 'renderizador recusado'
                return
            self._passo('renderizador', True, 'Edge Chromium/WebView2')
            self._js(w, self.passos_js)
            ordem = self._js(w, 'window.__ordem')
            if list(ordem or []) != list(OBRIGATORIOS[1:]):
                self.motivo = f'passos.js com outra sequência ({len(ordem or [])} passos)'
                return
            for nome in OBRIGATORIOS[1:]:
                r = self._js(w, f'JSON.stringify(window.__passos[{json.dumps(nome)}]())')
                r = json.loads(r) if isinstance(r, str) and r else None
                if not isinstance(r, dict):
                    self._passo(nome, False, 'sem resposta')
                    self.motivo = f'passo {nome} sem resposta'
                    return
                self._passo(nome, r.get('ok') is True, r.get('det', ''))
                time.sleep(self.pausa_abre if nome.endswith('_abre') else self.pausa)
            self.concluido = True   # a confirmação explícita: todos os passos obrigatórios foram executados
        except Exception as e:  # janela fechada, erro do JS ou do executor: interrompido
            self.motivo = f'{type(e).__name__}: {e}'[:300]
        finally:
            self.fim.set()
            try:            # fecha a janela em qualquer caso (concluído ou interrompido): start() volta e o relatório sai
                w.destroy()
            except Exception:
                pass

    def snapshot(self):
        with self.trava:
            return dict(passos=copy.deepcopy(self.passos), renderizador=dict(self.renderizador), ponte=dict(self.ponte), carga=copy.deepcopy(self.carga),
                        executor=dict(concluido=self.concluido and self.fim.is_set(), terminou=self.fim.is_set(), motivo=self.motivo))


def main(argv=None, webview=None, espera_executor=ESPERA_EXECUTOR, tempos=None):
    saida = os.path.join(AQUI, 'resultado_webview2.json')
    if os.path.exists(saida):   # um resultado antigo nunca pode passar por este
        os.remove(saida)
    res = dict(ok=False, passos=[], perfil={}, renderizador={}, executor={})
    estado = dict(base=None)

    def grava():
        avalia(res)
        json.dump(res, open(saida, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    def limpa():
        if estado['base']:
            shutil.rmtree(estado['base'], ignore_errors=True)   # a cópia do perfil (dados pessoais) não fica no %TEMP%

    def falha(motivo):
        res['erro'] = motivo
        grava()
        limpa()
        print('FALHOU:', motivo)
        return 1

    try:
        # 0) a candidata validada, sem ambiguidade
        try:
            res['candidata'] = json.load(open(os.path.join(AQUI, 'candidata.json'), encoding='utf-8'))
        except (OSError, ValueError):
            return falha('candidata.json ausente ou ilegível: não dá para identificar o commit validado')
        if not res['candidata'].get('commit'):
            return falha('candidata.json sem o commit')
        fonte = os.path.join(AQUI, 'codigo')
        orig = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'AnalisadorCS2')
        # 1) o perfil real tem de existir e ter partidas; a cópia tem de ser fiel
        if not os.path.isdir(orig):
            return falha('perfil real não encontrado em %LOCALAPPDATA%\\AnalisadorCS2: a validação com dados reais não foi feita')
        n_deb, n_rp = partidas(orig)
        if not n_deb:
            return falha('o perfil real não tem partidas analisadas (rp\\deb_*.json): a validação com dados reais não foi feita')
        antes = manifesto(orig)
        estado['base'] = tempfile.mkdtemp(prefix='synq_candidata_')
        copia_dir = os.path.join(estado['base'], 'AnalisadorCS2')
        try:
            shutil.copytree(orig, copia_dir)
        except Exception as e:   # ex.: arquivos travados porque o programa está aberto
            return falha(f'não deu para copiar o perfil ({type(e).__name__}); feche o programa e rode de novo')
        copia = manifesto(copia_dir)
        fiel = {k: v[0::2] for k, v in antes.items()} == {k: v[0::2] for k, v in copia.items()}
        res['perfil'] = dict(original_arquivos=len(antes), copia_arquivos=len(copia), partidas_deb=n_deb, replays_rp=n_rp, copia_fiel=fiel)
        if not fiel:
            return falha('a cópia do perfil não ficou igual ao original (tamanho/SHA-256)')
        os.environ['LOCALAPPDATA'] = estado['base']          # daqui em diante o programa só enxerga a cópia
        sys.path.insert(0, fonte)
        try:
            if webview is None:
                import webview as _wv
                webview = _wv
            from app import servidor
            from app.versao import VERSAO
        except Exception as e:
            return falha(f'dependências ausentes: {type(e).__name__}: {e}')
        res['versao'] = VERSAO
        passos_js = open(os.path.join(AQUI, PASSOS_JS), encoding='utf-8').read()
        try:
            srv, porta = servidor.iniciar()
        except Exception as e:
            return falha(f'o servidor do programa não subiu: {type(e).__name__}: {e}')
        ex = Executor(webview, passos_js, **(tempos or {}))
        try:
            w = webview.create_window(f'Candidata {VERSAO} (validação)', f'http://127.0.0.1:{porta}/', width=1600, height=1000)
            try:
                w.events.closed += ex.fechou.set   # pywebview 5: a janela fechada interrompe o executor
            except Exception:
                pass
            webview.start(ex.roda, w, gui='edgechromium', private_mode=True)
        except Exception as e:
            res['janela'] = f'{type(e).__name__}: {e}'[:300]
            res['traceback'] = traceback.format_exc()[-1500:]
        ex.fechou.set()   # start() voltou: a janela não existe mais; o executor não pode continuar além do passo atual
        # o relatório só depois do executor: concluído, interrompido com segurança ou dado como interrompido
        if not ex.fim.wait(espera_executor):
            res['executor_sem_resposta'] = f'o executor não terminou em {espera_executor} s depois de a janela fechar'
        s = ex.snapshot()
        res.update(passos=s['passos'], renderizador=s['renderizador'], executor=s['executor'], ponte=s['ponte'], carga=s['carga'])
        try:
            srv.shutdown()
        except Exception:
            pass
        # 2) o perfil original não pode ter mudado
        depois = manifesto(orig)
        res['perfil']['original_inalterado'] = depois == antes
        if depois != antes:
            res['perfil']['original_mudou_em'] = len(set(antes) ^ set(depois) | {k for k in antes if k in depois and antes[k] != depois[k]})
        grava()
        limpa()
        print(json.dumps(res, ensure_ascii=False, indent=1))
        return 0 if res['ok'] else 1
    except Exception as e:   # qualquer erro inesperado: o relatório diz o que houve e a cópia do perfil é apagada
        res['traceback'] = traceback.format_exc()[-1500:]
        return falha(f'{type(e).__name__}: {e}')


def sai(rc):
    """Encerra o processo com o código da validação mesmo com a thread dos passos presa num evaluate_js (o pywebview
    cria essa thread sem daemon: um sys.exit esperaria por ela para sempre). O relatório já está gravado."""
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(rc)


if __name__ == '__main__':
    sai(main())
