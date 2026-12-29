"""P2 etapa 7 (R7-D) — a validação da candidata no Windows (build/candidata) não dá falso positivo.

O executor real (validar_webview2.py) roda aqui com o pywebview imitado por tests/webview_falso (start() volta quando
a janela fecha; a função dos passos roda numa thread à parte, como no pywebview 5). Execução completa: ok e saída 0,
com os 12 passos obrigatórios uma vez cada e a confirmação de conclusão. Fechamento antecipado, executor preso,
sequência incompleta, passo sem resposta, renderizador alternativo, candidata sem identificação e falha anterior com
resultado antigo presente: ok=false e saída não zero. O .ps1 invalida os resultados antigos antes de qualquer etapa.
Perfil SINTÉTICO; o perfil "original" é conferido intacto."""
import importlib.util
import json
import os
import shutil
import sys
import tempfile
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
sys.path.insert(0, RAIZ)
from test_partida_cabecalho import perfil  # noqa: E402

CAND = os.path.join(RAIZ, 'build', 'candidata')
# o pywebview falso entra com outro nome: nunca toma o lugar do pywebview real para os outros testes do processo
_spec = importlib.util.spec_from_file_location('webview_falso_candidata', os.path.join(AQUI, 'webview_falso', 'webview.py'))
falso = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(falso)

RAPIDO = dict(espera_inicial=0, pausa_abre=0, pausa=0)


class Base(unittest.TestCase):
    MODO = 'completa'
    INFO = True
    TEMPOS = RAPIDO
    LIMITE_API, PONTE_ATRASO = 20, 0.0

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        for f in ('validar_webview2.py', 'passos.js'):
            shutil.copy(os.path.join(CAND, f), self.dir)
        os.symlink(RAIZ, os.path.join(self.dir, 'codigo'))
        if self.INFO:
            json.dump(dict(commit='0' * 40, arvore='1' * 40), open(os.path.join(self.dir, 'candidata.json'), 'w'))
        self.lad = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.lad, True)
        perfil(self.lad, None, 1)
        self.orig = os.path.join(self.lad, 'AnalisadorCS2')
        self.env = os.environ.get('LOCALAPPDATA')
        os.environ['LOCALAPPDATA'] = self.lad
        self.addCleanup(lambda: os.environ.__setitem__('LOCALAPPDATA', self.env) if self.env is not None else os.environ.pop('LOCALAPPDATA', None))
        caminho = list(sys.path)
        self.addCleanup(lambda: sys.path.__setitem__(slice(None), caminho))
        spec = importlib.util.spec_from_file_location('validar_webview2_teste', os.path.join(self.dir, 'validar_webview2.py'))
        self.v = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.v)
        falso.MODO = self.MODO
        falso.LIMITE_API, falso.PONTE_ATRASO = self.LIMITE_API, self.PONTE_ATRASO

    def roda(self):
        from app import servidor
        servidor._CACHE_DEB.clear()
        antes = self.v.manifesto(self.orig)
        rc = self.v.main(webview=falso, espera_executor=3, tempos=self.TEMPOS)
        self.assertEqual(self.v.manifesto(self.orig), antes)            # o perfil original nunca muda
        self.assertFalse([d for d in os.listdir(tempfile.gettempdir()) if d.startswith('synq_candidata_')
                          and os.path.isdir(os.path.join(tempfile.gettempdir(), d, 'AnalisadorCS2'))])   # nenhuma cópia sobra
        return rc, json.load(open(os.path.join(self.dir, 'resultado_webview2.json'), encoding='utf-8'))


class Completa(Base):
    def test_completa(self):
        rc, d = self.roda()
        self.assertEqual((rc, d['ok']), (0, True))
        self.assertEqual([p['passo'] for p in d['passos']], list(self.v.OBRIGATORIOS))
        self.assertEqual(len(d['passos']), 12)
        self.assertEqual(d['executor'], dict(concluido=True, terminou=True, motivo=None))
        self.assertEqual(d['candidata']['commit'], '0' * 40)
        self.assertEqual((d['renderizador']['motor'], d['perfil']['copia_fiel'], d['perfil']['original_inalterado']), ('edgechromium', True, True))


class PonteLenta(Base):
    """A página demora a chegar ao evento load (perfil grande): a ponte JS fica pronta depois do limite de 20 s que o
    pywebview 6 dá a cada evaluate_js (aqui, em escala: 0,4 s de limite e 1,5 s de atraso). Antes da correção, a
    primeira chamada levantava WebViewException('Main window failed to start') e a janela fechava sem nenhum passo.
    Agora o executor espera a ponte antes da primeira chamada."""
    MODO, LIMITE_API, PONTE_ATRASO = 'ponte_lenta', 0.4, 1.5

    def test_espera_a_ponte_e_conclui(self):
        rc, d = self.roda()
        self.assertEqual((rc, d['ok']), (0, True), d['executor'])
        self.assertEqual(len(d['passos']), 12)
        self.assertEqual(falso.CHAMADAS_ANTES_DA_PONTE, 0)
        self.assertTrue(d['ponte']['pronta'])
        self.assertEqual(d['ponte']['evento'], '_pywebviewready')
        self.assertGreaterEqual(d['ponte']['segundos'], 1.0)


class SemPonte(Base):
    """A ponte nunca fica pronta: ok=false, saída não zero, o motivo diz quais eventos dispararam."""
    MODO, LIMITE_API = 'sem_ponte', 0.4
    TEMPOS = dict(RAPIDO, espera_ponte=1.5)

    def test_sem_ponte(self):
        rc, d = self.roda()
        self.assertEqual((rc, d['ok']), (1, False))
        self.assertEqual(d['passos'], [])
        self.assertFalse(d['ponte']['pronta'])
        self.assertIn('ponte JS', d['executor']['motivo'])
        self.assertEqual(d['ponte']['eventos']['shown'], True)
        self.assertEqual(falso.CHAMADAS_ANTES_DA_PONTE, 0)


class FechaNaCarga(Base):
    """A janela fecha antes de a ponte ficar pronta: ok=false e saída não zero, sem chamar evaluate_js."""
    MODO, PONTE_ATRASO = 'fecha_na_carga', 0.5

    def test_fecha_na_carga(self):
        rc, d = self.roda()
        self.assertEqual((rc, d['ok']), (1, False))
        self.assertEqual(d['passos'], [])
        self.assertIn('antes de a ponte JS ficar pronta', d['executor']['motivo'])
        self.assertEqual(falso.CHAMADAS_ANTES_DA_PONTE, 0)


class FechamentoAntecipado(Base):
    MODO = 'fecha_cedo'

    def test_fecha_cedo(self):
        rc, d = self.roda()
        self.assertEqual((rc, d['ok']), (1, False))
        self.assertFalse(d['executor']['concluido'])
        self.assertLess(len(d['passos']), 12)


class ExecutorPreso(Base):
    """A thread dos passos fica presa num evaluate_js (sem daemon, como no pywebview): o processo tem de terminar com
    o relatório gravado e saída não zero. Roda num subprocesso com limite de tempo: um travamento faz o teste falhar."""
    MODO = 'trava'

    def test_trava(self):
        import subprocess
        piloto = (f"import importlib.util, sys\n"
                  f"e = importlib.util.spec_from_file_location('v', {os.path.join(self.dir, 'validar_webview2.py')!r}); v = importlib.util.module_from_spec(e); e.loader.exec_module(v)\n"
                  f"f = importlib.util.spec_from_file_location('falso', {os.path.join(AQUI, 'webview_falso', 'webview.py')!r}); w = importlib.util.module_from_spec(f); f.loader.exec_module(w)\n"
                  f"w.MODO = 'trava'\n"
                  f"v.sai(v.main(webview=w, espera_executor=2, tempos=dict(espera_inicial=0, pausa_abre=0, pausa=0)))\n")
        antes = self.v.manifesto(self.orig)
        try:
            p = subprocess.run([sys.executable, '-c', piloto], env=dict(os.environ, LOCALAPPDATA=self.lad), capture_output=True, text=True, timeout=90)
        except subprocess.TimeoutExpired:
            self.fail('o processo da validação ficou preso com a thread dos passos travada')
        self.assertEqual(p.returncode, 1, p.stderr[-500:])
        d = json.load(open(os.path.join(self.dir, 'resultado_webview2.json'), encoding='utf-8'))
        self.assertFalse(d['ok'])
        self.assertFalse(d['executor']['terminou'])
        self.assertIn('executor_sem_resposta', d)
        self.assertEqual(self.v.manifesto(self.orig), antes)


class SequenciaIncompleta(Base):
    MODO = 'incompleta'

    def test_incompleta(self):
        rc, d = self.roda()
        self.assertEqual((rc, d['ok']), (1, False))
        self.assertIn('outra sequência', d['executor']['motivo'])


class PassoSemResposta(Base):
    MODO = 'sem_resposta'

    def test_sem_resposta(self):
        rc, d = self.roda()
        self.assertEqual((rc, d['ok']), (1, False))
        self.assertTrue(d['sequencia']['faltando'])


class RenderizadorAlternativo(Base):
    MODO = 'mshtml'

    def test_mshtml(self):
        rc, d = self.roda()
        self.assertEqual((rc, d['ok']), (1, False))
        self.assertEqual(d['passos'][0], dict(passo='renderizador', ok=False, det='renderizador alternativo recusado (exige Edge Chromium/WebView2)'))


class Avaliacao(Base):
    def test_avalia_exige_tudo(self):
        ok = dict(candidata=dict(commit='x'), executor=dict(concluido=True), perfil=dict(copia_fiel=True, original_inalterado=True),
                  passos=[dict(passo=n, ok=True) for n in self.v.OBRIGATORIOS])
        self.assertTrue(self.v.avalia(json.loads(json.dumps(ok))))
        for muda in (lambda r: r['passos'].pop(), lambda r: r['passos'].append(dict(r['passos'][-1])),
                     lambda r: r['passos'].reverse(), lambda r: r['executor'].update(concluido=False),
                     lambda r: r['candidata'].pop('commit'), lambda r: r['perfil'].update(original_inalterado=False),
                     lambda r: r['passos'][3].update(ok=False), lambda r: r.update(passos=[]), lambda r: r.update(erro='x')):
            r = json.loads(json.dumps(ok))
            muda(r)
            self.assertFalse(self.v.avalia(r))


class FalhaAnteriorComResultadoAntigo(Base):
    INFO = False   # a etapa anterior (identificação da candidata) falha

    def test_resultado_antigo_nao_passa(self):
        json.dump(dict(ok=True, passos=[dict(passo='x', ok=True)]), open(os.path.join(self.dir, 'resultado_webview2.json'), 'w'))
        rc, d = self.roda()
        self.assertEqual((rc, d['ok']), (1, False))
        self.assertIn('candidata.json', d['erro'])


class Powershell(unittest.TestCase):
    """Sem PowerShell aqui: o .ps1 é conferido no texto (a ordem das etapas)."""

    def setUp(self):
        self.t = open(os.path.join(CAND, 'validar_candidata.ps1'), encoding='utf-8-sig').read()

    def test_invalida_antes_de_qualquer_etapa(self):
        i = self.t.index('foreach ($r in $resultados) { if (Test-Path $r) { Remove-Item -Force $r } }')
        for etapa in ('py -3.12 -m venv', 'pip install', 'iniciar.py --teste', 'validar_webview2.py', 'Termina 1', 'exit '):
            self.assertLess(i, self.t.index(etapa), etapa)
        for r in ('resultado_fumaca.txt', 'resultado_webview2.json', 'fumaca_console.txt', 'resultado_candidata.txt'):
            self.assertIn(f"'{r}'", self.t[:i])

    def test_fumaca_pelo_registro_e_pelo_codigo(self):
        self.assertIn("$reg = Join-Path $tmp 'AnalisadorCS2\\registro.txt'", self.t)
        self.assertIn('if ($codigo -eq 0 -and $temOk)', self.t)
        self.assertLess(self.t.index('Get-Content -Encoding UTF8 $reg'), self.t.index('Remove-Item -Recurse -Force $tmp'))

    def test_saida_nao_zero_e_commit(self):
        self.assertIn("Termina 1 \"WEBVIEW2: FALHOU", self.t)
        self.assertIn('$info.commit', self.t)
        self.assertTrue(self.t.startswith('# Candidata'))
        self.assertTrue(open(os.path.join(CAND, 'validar_candidata.ps1'), 'rb').read().startswith(b'\xef\xbb\xbf'))   # BOM: acentos no PS 5.1


if __name__ == '__main__':
    unittest.main()
