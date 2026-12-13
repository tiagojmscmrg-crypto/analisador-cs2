"""Temporizador do Academy na tela (navegador real, perfil SINTÉTICO): o relógio começa quando o exercício está utilizável,
mudanças antes do limite, travamento depois, Esc e retomada (o tempo continua), recarregar, justificativa depois do limite e
gravação dos tempos separados no servidor."""
import json
import os
import sys
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import test_academy as T  # noqa: E402
from test_academy_tela import monta_perfil, porta_livre, sobe, abre_exercicio  # noqa: E402

LIMITE = 5


def main():
    from playwright.sync_api import sync_playwright
    deb, rp = T.base()
    falhas = []
    with tempfile.TemporaryDirectory() as a:
        monta_perfil(a, deb, rp)
        porta = porta_livre()
        sv = sobe(a, porta)
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                pg = nav.new_page(viewport={'width': 1366, 'height': 768})
                erros = []
                pg.on('pageerror', lambda e: erros.append(str(e)))
                pg.add_init_script(f"if(!localStorage.getItem('igl.academy')) localStorage.setItem('igl.academy', JSON.stringify({{tempo:{LIMITE}}}))")
                abre_exercicio(pg, f'http://127.0.0.1:{porta}')
                radios = "document.querySelectorAll('#ac-im input[name=\"ac-op\"]')"
                pg.wait_for_timeout(600)
                pg.keyboard.press('1')
                pg.wait_for_timeout(700)
                pg.keyboard.press('2')                      # mudança antes do limite
                pg.wait_for_timeout(300)
                pg.keyboard.press('Escape')                 # sai no meio; o tempo continua
                pg.wait_for_timeout(1500)
                pg.click('.acx-andamento .ac-b:has-text("Voltar ao exercício")')
                pg.wait_for_function(f"()=>{{const r={radios}; return r.length && [...r].some(x=>x.checked)}}", timeout=8000)
                if not pg.evaluate(f"()=>{radios}[1].checked"):
                    falhas.append('a escolha feita antes de sair se perdeu')
                pg.wait_for_timeout(int((LIMITE + 0.8) * 1000))  # passa do limite
                pg.evaluate(f"()=>{{const r={radios}[2]; if(!r.disabled){{r.click()}}}}")
                pg.wait_for_timeout(400)
                if not pg.evaluate(f"()=>{radios}[1].checked") or pg.evaluate(f"()=>{radios}[2].checked"):
                    falhas.append('depois do limite a escolha não ficou travada')
                st = pg.evaluate("()=>document.querySelector('#aci-tempo') && document.querySelector('#aci-tempo').textContent")
                if not st or 'travada' not in st:
                    falhas.append(f'aviso de escolha travada ausente: {st!r}')
                pg.reload()                                 # recarregar não destrava nem zera
                pg.wait_for_timeout(2500)
                pg.evaluate("abMostrar('igl')")
                pg.wait_for_timeout(1200)
                pg.evaluate("()=>{const b=[...document.querySelectorAll('.igl-ni')].find(x=>x.textContent.trim()==='Treinar'); b.click()}")
                try:
                    pg.wait_for_function(f"()=>{{const r={radios}; return r.length && [...r].some(x=>x.checked)}}", timeout=8000)
                except Exception:
                    print('DEBUG', pg.evaluate("()=>({im:!!document.querySelector('#ac-im'), ls:localStorage.getItem('igl.academy'), S:JSON.stringify({p:IGLAcademy.estado.pronto,e:IGLAcademy.estado.escolha,est:IGLAcademy.estado.ex&&IGLAcademy.estado.ex.estado,t:IGLAcademy.estado.travada}), r:[...document.querySelectorAll('#ac-im input[name=ac-op]')].map(x=>x.checked+'/'+x.disabled).join(',')})"))
                    x = json.load(open(os.path.join(a, 'AnalisadorCS2', 'academy', 'tentativas.json')))[-1]
                    print('DEBUG2', x.get('tempo_limite'), x.get('tempos'))
                    raise
                if not pg.evaluate(f"()=>{radios}[1].checked && {radios}[2].disabled"):
                    falhas.append('depois de recarregar, a escolha travada não voltou')
                pg.fill('#ac-im .ac-just textarea', 'escrita depois do limite')
                pg.keyboard.press('Control+Enter')
                pg.wait_for_selector('#ac-im .ac-abas', timeout=8000)
                pg.click('#ac-im .ac-abas .ac-b:has-text("Decisão")')
                pg.click('#ac-im .aci-sub .aci-sb:text-is("Confiança")')
                pg.wait_for_timeout(200)
                txt = pg.evaluate("()=>document.querySelector('#ac-im .aci-revc').innerText")
                for k in ('Limite configurado', 'Primeira escolha', 'Última alteração', 'Decisão definitiva', 'Alterações de resposta', 'Aberturas'):
                    if k not in txt:
                        falhas.append(f'tempos: falta "{k}"')
                x = json.load(open(os.path.join(a, 'AnalisadorCS2', 'academy', 'tentativas.json')))[-1]
                tp = x['tempos']
                if not (tp['limite_s'] == LIMITE and tp['alteracoes'] == 1 and tp['primeira_escolha_s'] < tp['ultima_alteracao_s'] <= LIMITE):
                    falhas.append(f'tempos gravados incoerentes: {tp}')
                if x['resposta']['justificativa'] != 'escrita depois do limite':
                    falhas.append('justificativa escrita depois do limite não foi aceita')
                if tp.get('aberturas', 1) < 2:   # 1ª abertura + recarregar (Esc/voltar na mesma página mantém o relógio em memória)
                    falhas.append(f'reabrir/recarregar não foi contado: {tp.get("aberturas")}')
                if tp['decisao_definitiva_s'] < LIMITE + 2:
                    falhas.append('o tempo recomeçou ao voltar/recarregar')
                if erros:
                    falhas.append(f'erro na tela: {erros[:2]}')
                nav.close()
        finally:
            sv.kill()
    for f in falhas:
        print('FALHA', f)
    assert not falhas
    print(f'Temporizador na tela: início ao ficar utilizável, mudança antes do limite, travamento depois de {LIMITE} s, Esc/retomada, recarregar e justificativa posterior OK')


if __name__ == '__main__':
    main()
