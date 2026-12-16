"""SYNQ na tela (componentes reais do aplicativo, servidor local, perfil SINTÉTICO de synq_fixture).

Equivalentes aos casos relevantes do teste.py do protótipo 2.2C-4 (e da revisão SYNQ Central 1.1):
- 21 destinos nas seis áreas, em 360/390/768/1366/1920 px: destino correto, só os destinos da área ativa visíveis,
  aviso quando a correspondência é parcial ou é o módulo mais próximo, nenhum rótulo "lacuna", sem largura excedente.
- Menu do celular (gaveta) com as seis áreas.
- Central em 360…3440 px com fonte raiz 100% e 130%: quatro cartões sem sobreposição e sem largura excedente.
- Placar por jogador (todos os jogadores): vitórias–derrotas = placar do time do jogador.
- Rever: o Replay real (rpSt do player) abre no round e em max(0, t − 5 s) (recuo uma só vez); "Voltar" retorna à Central.
- Cada round listado em Situações abre o Replay nesse round.
- Nome repetido: indicadores "indisponível", nada de 0; eventos simultâneos: o ponto do radar continua no lance certo;
  Replay ausente: nenhum ponto desenhado. Os arquivos sintéticos são alterados no disco durante o teste.
- Navegação anterior: alternar, recarregar (preferência mantida) e voltar.
- Escala do Windows simulada por device_scale_factor 1,25 e 1,5 (não é o Windows real).
"""
import json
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


CAP = os.environ.get('SYNQ_CAPTURAS')   # pasta opcional para as capturas dos cenários simulados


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
                dest = pg.evaluate("()=>[...document.querySelectorAll('.synq-nav .synq-it')].map(b=>[b.dataset.synq,b.querySelector('.synq-in').textContent])")
                areas = pg.evaluate("()=>[...document.querySelectorAll('.synq-nav .synq-area>.synq-ag')].map(e=>e.textContent)")
                if areas != ['Início', 'Desempenho', 'Treino', 'Evolução', 'Explorer', 'IGL'] or len(dest) != 21:
                    falhas.append(f'áreas/destinos: {areas} {len(dest)}')
                if 'lacuna' in pg.inner_text('.synq-nav').lower():
                    falhas.append('rótulo "lacuna" na navegação')
                parciais = pg.evaluate("()=>[...document.querySelectorAll('.synq-nav .synq-it')].filter(b=>/parcial|mais próximo/.test(b.textContent)).map(b=>b.dataset.synq)")
                if len(parciais) < 10:
                    falhas.append(f'indicação de parcial/mais próximo ausente: {parciais}')
                for w in (360, 390, 768, 1366, 1920):
                    pg.set_viewport_size({'width': w, 'height': 850})
                    for k, nome in dest:
                        pg.evaluate(f"()=>SYNQ.irDestino('{k}')")
                        pg.wait_for_timeout(60)
                        r = pg.evaluate(f"""()=>{{const b=document.querySelector('.synq-nav [data-synq="{k}"]'); const aba=localStorage.getItem('cs-aba');
                            const sec=document.querySelector('.cs [data-aba="'+aba+'"]'); const area=b.closest('.synq-area');
                            const visiveis=[...document.querySelectorAll('.synq-nav .synq-it')].filter(x=>getComputedStyle(x.parentElement).display!=='none').map(x=>x.closest('.synq-area').dataset.area);
                            return {{atual:b.getAttribute('aria-current'), aba, vis:!!sec&&!sec.hidden, so_area: visiveis.every(a=>a===area.dataset.area),
                              aviso: (document.querySelector('.synq-aviso')||{{}}).textContent||null, parcial:/parcial|mais próximo/.test(b.textContent)}}}}""")
                        if r['atual'] != 'page' or not r['vis'] or not r['so_area'] or (r['parcial'] and not r['aviso']):
                            falhas.append(f'[{w}] destino {k}: {r}')
                        if not pg.evaluate(SEM_SOBRA):
                            falhas.append(f'[{w}] largura excedente em {k}')
                # menu do celular: a gaveta mostra as seis áreas
                pg.set_viewport_size({'width': 390, 'height': 844})
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                if pg.evaluate("()=>!!document.querySelector('.mn-bt')"):
                    pg.click('.mn-bt')
                    pg.wait_for_timeout(250)
                    vis = pg.evaluate("()=>[...document.querySelectorAll('.synq-area>.synq-ag')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1}).length")
                    if vis != 6:
                        falhas.append(f'menu do celular mostra {vis} áreas')
                    pg.keyboard.press('Escape')
                else:
                    falhas.append('botão de menu do celular ausente em 390 px')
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
                pg.wait_for_timeout(300)
                # --- cada round listado em Situações abre o Replay nesse round (não só o primeiro)
                pg.evaluate("()=>{SYNQ.estado.sel.lado=null}")
                rvs = pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-rv')].map(b=>b.textContent.replace(/[^0-9]/g,''))")
                if len(rvs) < 3:
                    falhas.append(f'Situações: poucos rounds para rever {rvs}')
                for i, r_ in enumerate(rvs):
                    pg.evaluate("()=>{window.synqUltimoReplay=null}")
                    pg.evaluate(f"()=>document.querySelectorAll('#synq .synq-rv')[{i}].click()")
                    pg.wait_for_function("()=>window.synqUltimoReplay", timeout=8000)
                    pg.wait_for_timeout(350)
                    st = pg.evaluate("()=>({r:+rpSt.r, t:+rpSt.t, u:window.synqUltimoReplay})")
                    if st['r'] != int(r_) or abs(st['t'] - st['u']['t_aberto']) > 0.02 or abs(st['u']['t_aberto'] - max(0, st['u']['t_evento'] - 5)) > 0.006:
                        falhas.append(f'Situações R{r_}: {st}')
                    pg.evaluate("()=>SYNQ.irDestino('centralN')")
                    pg.wait_for_timeout(150)
                # --- dados alterados no disco (simulação): eventos simultâneos, nome repetido, Replay ausente
                pasta = os.path.join(base, 'AnalisadorCS2', 'rp')

                def edita(arq, func):
                    f = os.path.join(pasta, arq)
                    with open(f, encoding='utf8') as fh:
                        d = json.load(fh)
                    func(d)
                    with open(f, 'w', encoding='utf8') as fh:
                        json.dump(d, fh)

                def recarrega(sel=None):
                    pg.evaluate("(s)=>{SYNQ.estado.sel=Object.assign({partida:1,lado:null},s||{}); SYNQ.estado.r=1; return SYNQ.recarregar()}", sel or {})
                    pg.wait_for_function("()=>!SYNQ.estado.carregando && SYNQ.estado.dado && SYNQ.estado.dado.partida.id===1")
                    pg.wait_for_timeout(100)

                with open(os.path.join(pasta, 'rp_1.json'), encoding='utf8') as fh:
                    rp_orig = fh.read()
                with open(os.path.join(pasta, 'deb_1.json'), encoding='utf8') as fh:
                    deb_orig = fh.read()

                def simultaneo(d):
                    E = d['tabelas']['replay_eventos']
                    E['v'].insert(0, [dict(r=1, t=10.48, tipo='kill', a='Aliado 2', v='Rival 2', ox=111, oy=222, x=333, y=444)[c] for c in E['c']])
                edita('rp_1.json', simultaneo)
                recarrega()
                pg.click('#synq .synq-r:has(span:text-is("1"))')
                pg.wait_for_timeout(150)
                pos = pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-radar circle')].map(c=>[+c.getAttribute('cx'),+c.getAttribute('cy')])")
                if pos != [[480, 410]]:
                    falhas.append(f'eventos simultâneos: pontos {pos}')
                if CAP:
                    pg.set_viewport_size({'width': 1366, 'height': 768})
                    pg.evaluate("()=>document.querySelector('#synq .synq-jogo').scrollIntoView()")
                    pg.screenshot(path=os.path.join(CAP, 'sim-eventos-simultaneos-1366x768.png'))
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)
                edita('deb_1.json', lambda d: d['placar']['v'][1].__setitem__(2, 'Você'))   # Aliado 2 passa a se chamar "Você"
                recarrega()
                txt = pg.inner_text('#synq')
                ind = pg.evaluate("()=>document.querySelectorAll('#synq .synq-ind').length")
                if ind < 6 or 'nome repetido' not in txt or '0 / 0' in txt or 'indisponível' not in txt:
                    falhas.append(f'nome repetido: {ind} indisponíveis; texto {txt[:400]!r}')
                if pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-r small')].map(s=>s.textContent).join('')") != 'VDV?':
                    falhas.append('nome repetido: resultados dos rounds não foram preservados')
                if CAP:
                    pg.evaluate("()=>window.scrollTo(0,0)")
                    pg.screenshot(path=os.path.join(CAP, 'sim-nome-repetido-1366x768.png'))
                    pg.screenshot(path=os.path.join(CAP, 'sim-nome-repetido-1366-pagina.png'), full_page=True)
                with open(os.path.join(pasta, 'deb_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(deb_orig)
                os.rename(os.path.join(pasta, 'rp_1.json'), os.path.join(pasta, 'rp_1.bak'))
                recarrega()
                pg.click('#synq .synq-r:has(span:text-is("2"))')
                pg.wait_for_timeout(150)
                if pg.evaluate("()=>document.querySelectorAll('#synq .synq-radar circle').length") != 0 or 'sem posição confiável' not in pg.inner_text('#synq .synq-radar'):
                    falhas.append('Replay ausente: pontos desenhados ou aviso ausente')
                os.rename(os.path.join(pasta, 'rp_1.bak'), os.path.join(pasta, 'rp_1.json'))
                recarrega()
                pg.set_viewport_size({'width': 1366, 'height': 768})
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
    print('SYNQ na tela: 21 destinos x 5 larguras (só a área ativa, avisos, sem lacuna), menu do celular, Central em 10 larguras x 2 fontes, placar por jogador, '
          'Replay com recuo de 5 s e volta, rounds de Situações, eventos simultâneos, nome repetido, Replay ausente, navegação anterior e escala 125%/150% OK')


if __name__ == '__main__':
    main()
