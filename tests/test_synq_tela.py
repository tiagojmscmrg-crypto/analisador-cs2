"""SYNQ na tela (componentes reais do aplicativo, servidor local, perfil SINTÉTICO de synq_fixture).

Equivalentes aos casos relevantes do teste.py do protótipo 2.2C-4:
- 21 destinos nas seis áreas, em 360/390/768/1366/1920 px: destino correto, sem largura excedente.
- Central em 360…3440 px com fonte raiz 100% e 130%: quatro cartões sem sobreposição e sem largura excedente.
- Placar por jogador (todos os jogadores): vitórias–derrotas = placar do time do jogador.
- Rever: o Replay real abre no round e em max(0, t − 5 s) (recuo uma só vez); "Voltar" retorna à Central.
- Navegação anterior: alternar, recarregar (preferência mantida) e voltar.
- Escala do Windows simulada por device_scale_factor 1,25 e 1,5 (não é o Windows real).
"""
import os
import sys
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import synq_fixture as F  # noqa: E402
from test_academy_tela import porta_livre, sobe  # noqa: E402

SEM_SOBRA = "()=>document.documentElement.scrollWidth-innerWidth<=1"
CARTOES = """()=>{const a=[...document.querySelectorAll('#synq .synq-grid>article')].map(e=>e.getBoundingClientRect());
  return a.length===4 && a.every(r=>r.width>0&&r.height>0) && !a.some((r,i)=>a.slice(i+1).some(t=>r.x<t.right-1&&t.x<r.right-1&&r.y<t.bottom-1&&t.y<r.bottom-1))}"""


def main():
    from playwright.sync_api import sync_playwright
    falhas = []
    with tempfile.TemporaryDirectory() as base:
        F.monta(base)
        porta = porta_livre()
        sv = sobe(base, porta)
        url = f'http://127.0.0.1:{porta}/'
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                pg = nav.new_page(viewport={'width': 1366, 'height': 768})
                erros = []
                pg.on('pageerror', lambda e: erros.append(str(e)[:160]))
                pg.goto(url)
                pg.wait_for_function("()=>window.SYNQ && document.querySelector('#synq .synq-grid')", timeout=15000)
                # --- destinos
                dest = pg.evaluate("()=>[...document.querySelectorAll('.synq-nav .synq-it')].map(b=>[b.dataset.synq,b.textContent.replace('lacuna','').trim()])")
                areas = pg.evaluate("()=>[...document.querySelectorAll('.synq-nav .synq-ag')].map(e=>e.textContent)")
                if areas != ['Início', 'Desempenho', 'Treino', 'Evolução', 'Explorer', 'IGL'] or len(dest) != 21:
                    falhas.append(f'áreas/destinos: {areas} {len(dest)}')
                for w in (360, 390, 768, 1366, 1920):
                    pg.set_viewport_size({'width': w, 'height': 850})
                    for k, nome in dest:
                        pg.evaluate(f"()=>SYNQ.irDestino('{k}')")
                        pg.wait_for_timeout(60)
                        r = pg.evaluate(f"""()=>{{const b=document.querySelector('.synq-nav [data-synq="{k}"]'); const aba=localStorage.getItem('cs-aba');
                            const sec=document.querySelector('.cs [data-aba="'+aba+'"]'); return {{atual:b.getAttribute('aria-current'), aba, vis:!!sec&&!sec.hidden,
                            tit: aba==='synq-lacuna' ? document.querySelector('#synq-lacuna h2').textContent : null}}}}""")
                        if r['atual'] != 'page' or not r['vis'] or (r['tit'] is not None and r['tit'] != nome):
                            falhas.append(f'[{w}] destino {k}: {r}')
                        if not pg.evaluate(SEM_SOBRA):
                            falhas.append(f'[{w}] largura excedente em {k}')
                # --- Central em várias larguras e fontes
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                for w in (360, 390, 768, 844, 1024, 1366, 1440, 1920, 2560, 3440):
                    pg.set_viewport_size({'width': w, 'height': 900})
                    for z in (100, 130):
                        pg.evaluate(f"document.documentElement.style.fontSize='{z}%'")
                        pg.wait_for_timeout(80)
                        if not pg.evaluate(CARTOES):
                            falhas.append(f'[{w} {z}%] cartões sobrepostos ou ausentes')
                        if not pg.evaluate(SEM_SOBRA):
                            falhas.append(f'[{w} {z}%] largura excedente: ' + str(pg.evaluate("()=>[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.offsetParent).slice(0,4).map(e=>e.tagName+'.'+e.className+':'+Math.round(e.getBoundingClientRect().right))")))
                pg.evaluate("document.documentElement.style.fontSize=''")
                pg.set_viewport_size({'width': 1366, 'height': 768})
                # --- placar na perspectiva de cada jogador (partida 2: todos os resultados gravados)
                pg.select_option('#synq-partida', '2')
                pg.wait_for_function("()=>SYNQ.estado.dado && SYNQ.estado.dado.partida.id===2 && !SYNQ.estado.carregando")
                ids = pg.evaluate("()=>SYNQ.estado.dado.jogadores.map(j=>j.id)")
                for sid in ids:
                    pg.select_option('#synq-jogador', sid)
                    pg.wait_for_function(f"()=>SYNQ.estado.dado.jogador==='{sid}' && !SYNQ.estado.carregando")
                    r = pg.evaluate("""()=>{const D=SYNQ.estado.dado; const v=D.rounds.filter(a=>a.resultado==='V').length, d=D.rounds.filter(a=>a.resultado==='D').length;
                        const tela=[...document.querySelectorAll('#synq .synq-r small')].map(s=>s.textContent).join('');
                        return {ok: v+'-'+d===D.partida.placar_equipe && D.partida.placar_confere===true, tela, esp: D.rounds.map(a=>a.resultado).join('')}}""")
                    if not r['ok'] or r['tela'] != r['esp']:
                        falhas.append(f'placar/perspectiva de {sid}: {r}')
                pg.select_option('#synq-partida', '1')
                pg.wait_for_function("()=>SYNQ.estado.dado.partida.id===1 && !SYNQ.estado.carregando")
                txt = pg.inner_text('#synq')
                for esperado in ('? resultado ausente em R4', 'horário do plant incerto em R2', 'fora do tempo de round'):
                    if esperado not in txt:
                        falhas.append(f'Central: falta "{esperado}" em: {txt[-700:]!r}')
                # --- Rever: round e instante com recuo de 5 s uma vez, e volta à Central
                for r_ in (2, 3):
                    pg.click(f'#synq .synq-r:has(span:text-is("{r_}"))')
                    pg.wait_for_timeout(100)
                    t_ev = float(pg.get_attribute('#synq .synq-play', 'data-t'))
                    pg.evaluate("()=>{window.synqUltimoReplay=null}")
                    pg.click('#synq .synq-play')
                    pg.wait_for_function("()=>window.rpSt && window.synqUltimoReplay", timeout=8000)
                    pg.wait_for_timeout(300)
                    st = pg.evaluate("()=>({r:+rpSt.r, t:+rpSt.t, k:+rpSt.k, aba:localStorage.getItem('cs-aba'), u:window.synqUltimoReplay})")
                    if st['aba'] != 'replay' or st['k'] != 1 or st['r'] != r_ or abs(st['t'] - max(0, t_ev - 5)) > 0.02 or abs(st['u']['t_evento'] - t_ev) > 1e-9:
                        falhas.append(f'Rever R{r_}: {st} evento {t_ev}')
                    pg.wait_for_timeout(900)
                    if pg.evaluate("()=>{const h=document.querySelector('#replay .hud-volta'); return !!h && !h.hidden}"):
                        pg.click('#replay .hud-volta')
                    elif pg.evaluate("()=>!!document.querySelector('#replay .rp5-btv')"):
                        pg.evaluate("()=>document.querySelector('#replay .rp5-btv').click()")
                    else:
                        print('DEBUG', pg.evaluate("()=>({aba:localStorage.getItem('cs-aba'), orig:JSON.stringify(window.csNav&&csNav.origem), ref:JSON.stringify(csNav.ref), barra:!!document.querySelector('#replay .rp5-volta')})"))
                    pg.wait_for_timeout(300)
                    if pg.evaluate("()=>localStorage.getItem('cs-aba')") != 'synq':
                        falhas.append(f'Voltar do Replay (R{r_}) não retornou à Central')
                # recuo limitado ao início: evento antes de 5 s abre em 0
                pg.evaluate("()=>SYNQ.abrirReplay(1, 1, 3.2)")
                pg.wait_for_timeout(300)
                if pg.evaluate("()=>window.synqUltimoReplay.t_aberto") != 0:
                    falhas.append('recuo não limitado ao início do round')
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                # --- navegação anterior (opção de retorno) e preferência mantida
                pg.click('.synq-nav .synq-modo')
                if not pg.evaluate("()=>document.querySelector('.synq-nav').hidden && !document.querySelector('.hud-lista').hidden"):
                    falhas.append('não voltou à navegação anterior')
                pg.reload()
                pg.wait_for_timeout(3000)
                if not pg.evaluate("()=>document.querySelector('.synq-nav').hidden && localStorage.getItem('cs-aba')!=='synq'"):
                    falhas.append('preferência pela navegação anterior não foi mantida')
                pg.click('.hud-lista .synq-modo2')
                pg.wait_for_timeout(500)
                if not pg.evaluate("()=>!document.querySelector('.synq-nav').hidden && localStorage.getItem('cs-aba')==='synq'"):
                    falhas.append('não voltou à navegação SYNQ')
                # --- escala do Windows simulada
                for (w, h, dpr) in ((1092, 614, 1.25), (1536, 864, 1.25), (1280, 720, 1.5), (910, 512, 1.5)):
                    q = nav.new_page(viewport={'width': w, 'height': h}, device_scale_factor=dpr)
                    q.on('pageerror', lambda e: erros.append(str(e)[:160]))
                    q.goto(url)
                    q.wait_for_function("()=>document.querySelector('#synq .synq-grid')", timeout=15000)
                    if not q.evaluate(CARTOES) or not q.evaluate(SEM_SOBRA):
                        falhas.append(f'escala {dpr} em {w}x{h}')
                    q.close()
                if erros:
                    falhas.append(f'erros na página: {erros[:3]}')
                nav.close()
        finally:
            sv.kill()
    for f in falhas:
        print('FALHA', f)
    assert not falhas
    print('SYNQ na tela: 21 destinos x 5 larguras, Central em 10 larguras x 2 fontes, placar por jogador, Replay com recuo de 5 s e volta, navegação anterior e escala 125%/150% OK')


if __name__ == '__main__':
    main()
