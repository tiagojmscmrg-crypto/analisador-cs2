"""Replay indisponível, recuperação e arquivo ausente — na tela (dados sintéticos).

Reproduz os achados da validação final de 9d3d425 e a pendência do estado `missing`:
1. Coach: válida 2 → recusada 1 → válida 2 (e recusada como primeira abertura), três ciclos sem recarregar: lista ligada e
   visível com os mesmos cartões da referência, exatamente um "Ao vivo" e um "Partida inteira" que alternam o modo, sem aviso.
2. Nada da partida anterior na recusa: faixa de fim, ações "Rever o round/Próximo round", etiquetas do Coach, lista de Lances
   (inclusive pelo teclado e pelo preenchimento tardio dos rounds) — na hora, após 2,5 s, após resize e após novo desenho.
   Seletor, voltar e Detalhes técnicos continuam funcionando; faixa e etiquetas voltam só nos instantes certos.
3. Arquivo ausente confirmado pela fonte: "Arquivo do Replay não encontrado"; enquanto a resposta está pendente, só
   "Carregando"; JSON inválido vira erro; resposta antiga atrasada não apaga o Replay válido; erro → carregando → válido
   não reativa ações antes de haver dados.
Larguras 1366 e 390. O nome "Você novo" só existe na partida 2: aparecer na partida 1 é resto da anterior.
"""
import json
import os
import sys
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
sys.path.insert(0, RAIZ)
import synq_fixture as F  # noqa: E402
from test_academy_tela import porta_livre, sobe  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

MARCA = 'Você novo'

# instalado antes de qualquer script da página (add_init_script): os atrasos valem também para os pedidos feitos ao abrir
ATRASO = """(()=>{ if (window.__fetchOrig) return; window.__fetchOrig = window.fetch;
  try { window.__atraso = JSON.parse(sessionStorage.getItem('__atraso') || '{}'); } catch (e) { window.__atraso = {}; }
  window.fetch = (u, o) => { const p = window.__fetchOrig(u, o); const s = String(u);
    for (const [k, ms] of Object.entries(window.__atraso)) if (s.endsWith('/api/dados/' + k)) return p.then((r) => new Promise((ok) => setTimeout(() => ok(r), ms)));
    return p; }; })()"""

SONDA = """(marca)=>{
  const st = window.rpSt, R = st && st.root;
  const vis = (e) => !!e && e.isConnected && !e.closest('[hidden]') && e.checkVisibility() && e.getBoundingClientRect().width > 0;
  const caixa = R && R.querySelector('.rp2-erro');
  const seg = [...R.querySelectorAll('.rp2-seg button')];
  const lista = st.coachLista;
  const tags = st.gTag ? [...st.gTag.node().querySelectorAll('g.tg')].filter(vis) : [];
  const fim = [...R.querySelectorAll('.rp3-fim')].filter(vis);
  const ativos = [...R.querySelectorAll('button, select, input, summary, a[href], [tabindex]')].filter((b) => vis(b) && !b.disabled && b.tabIndex >= 0);
  const pane = (k) => { const X = st.x15; return X && X.pane && X.pane[k] ? X.pane[k] : null; };
  const lan = pane('lances');
  return {
    k: +st.k, idx: !!st.idx, erro: R.getAttribute('data-erro'),
    caixa: vis(caixa), caixaTxt: caixa ? caixa.innerText : '', topo: st.clkR ? st.clkR.textContent : '',
    marcaHTML: R.outerHTML.includes(marca), marcaVisivel: (R.innerText || '').includes(marca),
    marcaAtivos: ativos.filter((b) => (b.textContent || '').includes(marca) || (b.getAttribute('aria-label') || '').includes(marca) || (b.title || '').includes(marca)).length,
    lancesTxt: lan ? lan.textContent : null, lancesGrupos: lan ? lan.querySelectorAll('details').length : null,
    banner: vis(st.banner), bannerTxt: st.banner && !st.banner.hidden ? st.banner.textContent : '',
    fim: fim.length, fimAtivos: fim.reduce((n, b) => n + [...b.querySelectorAll('button')].filter((x) => !x.disabled).length, 0),
    tags: tags.length, tagsTxt: tags.map((g) => g.textContent).join('|'),
    aviso: R.querySelectorAll('.rp2-erro-coach').length, avisoVisivel: [...R.querySelectorAll('.rp2-erro-coach')].filter((n) => { const h = n.closest('[hidden]'); return n.isConnected && (!h || h === pane('coach')); }).length,
    r: +st.r, t: +st.t,
    listaLigada: !!lista && lista.isConnected, cartoes: lista && lista.isConnected ? lista.querySelectorAll('.rp2-cm, .rp2-cv, .rp2-cn').length : 0,
    listaTxt: lista ? lista.textContent.slice(0, 200) : '',
    aoVivo: seg.filter((b) => b.textContent === 'Ao vivo').length, inteira: seg.filter((b) => b.textContent === 'Partida inteira').length,
    play: (() => { const b = R.querySelector('.rp2-play, .rp15-play'); return b ? !b.disabled : null; })(),
    selP: !!st.selP && !st.selP.disabled,
    ativosTotal: ativos.length,
    // renderização real (não só o atributo hidden): o CSS do Coach define display e anularia [hidden]
    coachUI: lista && lista.parentNode ? getComputedStyle(lista.parentNode).display : null,
    avisoDisplay: [...R.querySelectorAll('.rp2-erro-coach')].map((n) => getComputedStyle(n).display).join('|'),
    cabecalhos: st.x15 ? [st.x15.hA, st.x15.hB].filter((h) => h && !h.hidden && h.textContent.trim()).length : null,
  };
}"""


def main():
    falhas = []

    def ok(cond, nome, info=None):
        if not cond:
            falhas.append(f'{nome}: {json.dumps(info, ensure_ascii=False)[:900] if info is not None else ""}')

    with tempfile.TemporaryDirectory() as base:
        pasta = F.monta(base)
        F.enriquece_coach(pasta, 2)
        rp = os.path.join(pasta, 'rp')
        orig = {k: open(os.path.join(rp, f'rp_{k}.json'), encoding='utf-8').read() for k in (1, 2)}

        def grava(k, texto):
            with open(os.path.join(rp, f'rp_{k}.json'), 'w', encoding='utf-8') as fh:
                fh.write(texto)

        def recusa_1():
            d = json.loads(orig[1])
            d['tabelas']['replay_tiros']['v'].append(None)
            grava(1, json.dumps(d))

        porta = porta_livre()
        sv = sobe(base, porta)
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                for larg, alt in ((1366, 768), (390, 844)):
                    tag = f'[{larg}]'
                    pg = nav.new_page(viewport={'width': larg, 'height': alt})
                    erros = []
                    pg.on('pageerror', lambda e: erros.append(str(e)[:200]))
                    pg.add_init_script(ATRASO)

                    def abre_pagina():
                        pg.goto(f'http://127.0.0.1:{porta}/')
                        pg.wait_for_function("()=>window.SYNQ && window.rpIrPara", timeout=20000)

                    def espera(cond, nome, ms=15000):   # tempo esgotado é falha registrada, não interrupção do teste
                        try:
                            pg.wait_for_function(cond, timeout=ms)
                        except Exception:
                            ok(False, f'{tag} {nome}: condição não ocorreu em {ms // 1000} s', cond)

                    def atraso(d):   # vale para a página atual e para a próxima abertura
                        pg.evaluate("(d)=>{sessionStorage.setItem('__atraso', JSON.stringify(d)); window.__atraso = d;}", d)

                    def em(k, r, t, espera=1300):
                        pg.evaluate(f"()=>{{abMostrar('replay'); rpIrPara({r}, {t}, {k}, true)}}")
                        pg.wait_for_timeout(espera)
                        return pg.evaluate(SONDA, MARCA)

                    def seletor(k, espera=900):   # troca direta pelo seletor de partida do Replay
                        pg.evaluate(f"()=>{{const s=rpSt.selP; s.value='{k}'; s.dispatchEvent(new Event('change', {{bubbles:true}}));}}")
                        pg.wait_for_timeout(espera)
                        return pg.evaluate(SONDA, MARCA)

                    def aba(k):
                        pg.evaluate(f"()=>{{const b=[...rpSt.root.querySelectorAll('.rp15-tab')].find(x=>x.textContent==='{k}'); if (b) {{ const d=b.disabled; b.disabled=false; b.click(); b.disabled=d; }}}}")
                        pg.wait_for_timeout(150)

                    def recusado(s, nome):
                        ok(s['k'] == 1 and not s['idx'] and s['erro'] and s['caixa'], f'{tag} {nome}: recusa correta', s)
                        ok(not s['marcaHTML'], f'{tag} {nome}: nada de "{MARCA}" no Replay (HTML)', s)
                        ok(not s['banner'], f'{tag} {nome}: faixa de fim oculta', s)
                        ok(s['fim'] == 0, f'{tag} {nome}: ações de fim de round ocultas', s)
                        ok(s['tags'] == 0, f'{tag} {nome}: etiquetas do Coach ocultas', s)
                        ok(s['aviso'] == 1 and s['avisoVisivel'] == 1, f'{tag} {nome}: exatamente um aviso no Coach, oculto no máximo pela aba inativa', s)
                        ok(s['coachUI'] in (None, 'none'), f'{tag} {nome}: comandos e lista do Coach não renderizados (display:none)', s)
                        ok('none' not in s['avisoDisplay'], f'{tag} {nome}: aviso do Coach renderizado', s)
                        ok(s['cabecalhos'] in (0, None), f'{tag} {nome}: sem títulos de equipe', s)
                        ok(s['selP'], f'{tag} {nome}: seletor de partida ativo', s)
                        ok(s['play'] is False, f'{tag} {nome}: play desativado sem Replay', s)
                        ok(s['lancesGrupos'] in (0, None) and MARCA not in (s['lancesTxt'] or ''), f'{tag} {nome}: Lances sem rounds da partida anterior', s)

                    def valido_coach(s, ref, nome):
                        ok(s['k'] == 2 and s['idx'] and not s['erro'] and not s['caixa'], f'{tag} {nome}: Replay válido', s)
                        ok(s['listaLigada'] and s['cartoes'] == ref['cartoes'] and s['cartoes'] > 0, f'{tag} {nome}: lista do Coach ligada com os cartões da referência ({ref["cartoes"]})', s)
                        ok(s['aoVivo'] == 1 and s['inteira'] == 1, f'{tag} {nome}: um "Ao vivo" e um "Partida inteira"', s)
                        ok(s['aviso'] == 0, f'{tag} {nome}: sem aviso residual no Coach', s)
                        ok(s['coachUI'] == 'flex', f'{tag} {nome}: Coach renderizado de novo', s)
                        ok(s['cabecalhos'] == 2, f'{tag} {nome}: títulos das equipes de volta', s)
                        ok(s['play'] is True, f'{tag} {nome}: play ativo no Replay válido', s)

                    def alterna_modo(nome):
                        res = pg.evaluate("""()=>{const bs=[...rpSt.root.querySelectorAll('.rp2-seg button')]; const v=bs.find(b=>b.textContent==='Ao vivo'), p=bs.find(b=>b.textContent==='Partida inteira');
                          if(!v||!p) return null; p.click(); const a=[rpSt.coachModo,p.classList.contains('on'),v.classList.contains('on')]; v.click(); const b=[rpSt.coachModo,v.classList.contains('on'),p.classList.contains('on')]; return {a,b}}""")
                        ok(res and res['a'] == ['tudo', True, False] and res['b'] == ['vivo', True, False], f'{tag} {nome}: botões do Coach alternam o modo', res)

                    # ---------- 1/2: válida → recusada → válida, três ciclos sem recarregar ----------
                    grava(2, orig[2]); recusa_1()
                    abre_pagina()
                    aba('Coach')
                    ref = em(2, 1, 40.5)
                    ok(ref['banner'] and 'VENCE' in ref['bannerTxt'] and ref['tags'] > 0 and ref['fim'] == 1, f'{tag} referência: faixa, ações e etiqueta visíveis na partida 2', ref)
                    ok(ref['cartoes'] > 0 and ref['aoVivo'] == 1 and ref['inteira'] == 1 and ref['marcaVisivel'], f'{tag} referência: Coach com cartões e comandos', ref)
                    pg.screenshot(path=os.path.join(CAPT, f'{larg}_1_valida_2.png')) if CAPT else None
                    for ciclo in range(3):
                        aba('Lances')
                        s = em(1, 1, 5)
                        recusado(s, f'ciclo {ciclo + 1} recusa')
                        if ciclo == 0:
                            pg.screenshot(path=os.path.join(CAPT, f'{larg}_2_recusada_1.png')) if CAPT else None
                            pg.wait_for_timeout(2500); recusado(pg.evaluate(SONDA, MARCA), 'recusa após 2,5 s')
                            pg.set_viewport_size({'width': 900, 'height': 700}); pg.wait_for_timeout(300)
                            pg.set_viewport_size({'width': larg, 'height': alt}); pg.wait_for_timeout(300)
                            recusado(pg.evaluate(SONDA, MARCA), 'recusa após resize')
                            pg.evaluate("()=>{rpAtualiza(rpSt.el, rpSt); if (window.csRedesenhaVisiveis) csRedesenhaVisiveis();}"); pg.wait_for_timeout(300)
                            recusado(pg.evaluate(SONDA, MARCA), 'recusa após novo desenho')
                            # teclado: nenhum elemento alcançável pelo Tab mostra a partida anterior
                            pg.evaluate("()=>rpSt.selP.focus()")
                            vistos = []
                            for _ in range(45):
                                pg.keyboard.press('Tab')
                                vistos.append(pg.evaluate("()=>{const a=document.activeElement; return a && rpSt.root.contains(a) ? (a.textContent||a.getAttribute('aria-label')||'').slice(0,60) : null}"))
                            ok(not any(v and MARCA in v for v in vistos), f'{tag} teclado não alcança "{MARCA}"', [v for v in vistos if v])
                            # Detalhes técnicos e voltar continuam funcionando
                            pg.click('#replay .rp2-erro summary'); pg.wait_for_timeout(120)
                            ok(pg.evaluate("()=>!!document.querySelector('#replay .rp2-erro details').open"), f'{tag} Detalhes técnicos abre')
                        aba('Coach')
                        s = em(2, 1, 40.5)
                        valido_coach(s, ref, f'ciclo {ciclo + 1} recuperação')
                        ok(s['banner'] and s['tags'] > 0, f'{tag} ciclo {ciclo + 1}: faixa e etiqueta de volta no fim do round', s)
                        alterna_modo(f'ciclo {ciclo + 1}')
                        s5 = em(2, 1, 2.0)
                        ok(not s5['banner'] and s5['tags'] == 0 and s5['fim'] == 0, f'{tag} ciclo {ciclo + 1}: sem faixa/etiqueta/ações no começo do round', s5)
                    pg.screenshot(path=os.path.join(CAPT, f'{larg}_3_recuperada_2.png')) if CAPT else None
                    # Lances da partida 2 continuam completos (preenchimento tardio por round)
                    aba('Lances')
                    s = em(2, 1, 8.0)
                    ok(s['lancesGrupos'] and s['lancesGrupos'] >= 2 and MARCA in (s['lancesTxt'] or ''), f'{tag} Lances da partida válida listam os rounds e os abates', s)

                    # ---------- recusada como primeira abertura → válida, três ciclos ----------
                    abre_pagina()
                    aba('Coach')
                    for ciclo in range(3):
                        s = em(1, 1, 5)
                        recusado(s, f'primeira abertura recusada, ciclo {ciclo + 1}')
                        s = em(2, 1, 40.5)
                        valido_coach(s, ref, f'primeira abertura recusada → válida, ciclo {ciclo + 1}')
                        alterna_modo(f'primeira abertura recusada, ciclo {ciclo + 1}')

                    # ---------- 3: arquivo ausente, JSON inválido, lento e resposta antiga ----------
                    grava(1, orig[1])
                    os.remove(os.path.join(rp, 'rp_2.json'))
                    atraso({'rp_2': 6000})   # a página já pede o arquivo ao abrir: atraso longo para ver o estado pendente
                    abre_pagina()
                    em(1, 1, 5)
                    s = seletor(2, espera=300)
                    ok(not s['erro'] and not s['caixa'] and 'Carregando' in s['topo'], f'{tag} ausente: enquanto a resposta está pendente, só "Carregando"', s)
                    ok(not s['marcaHTML'] and not s['banner'] and s['tags'] == 0, f'{tag} ausente pendente: nada da partida 1 na tela', s)
                    espera("()=>rpSt.root.getAttribute('data-erro')", 'ausente vira erro')
                    s = pg.evaluate(SONDA, MARCA)
                    ok(s['k'] == 2 and s['erro'] and s['caixa'] and 'não encontrado' in (s['caixaTxt'] + s['erro']).lower(), f'{tag} ausente: "Arquivo do Replay não encontrado"', s)
                    pg.screenshot(path=os.path.join(CAPT, f'{larg}_4_ausente.png')) if CAPT else None
                    pg.wait_for_timeout(2500)
                    s2 = pg.evaluate(SONDA, MARCA)
                    ok(s2['erro'] == s['erro'] and s2['caixa'], f'{tag} ausente: continua no erro (não volta a "Carregando")', s2)
                    # JSON inválido
                    grava(2, orig[2][: len(orig[2]) // 2])
                    atraso({})
                    abre_pagina()
                    em(1, 1, 5)
                    s = seletor(2, espera=1200)
                    ok(s['k'] == 2 and s['erro'] and s['caixa'] and ('ilegível' in s['erro'] or 'inválido' in s['erro']), f'{tag} JSON inválido: erro com motivo próprio', s)
                    # válido lento: carregando sem erro e sem ações antigas; depois válido
                    grava(2, orig[2])
                    recusa_1()
                    atraso({'rp_2': 6000})
                    abre_pagina()
                    em(1, 1, 5)          # erro…
                    s = seletor(2, espera=300)   # …→ carregando…
                    ok(not s['erro'] and not s['caixa'] and 'Carregando' in s['topo'], f'{tag} erro → carregando: sem caixa de erro', s)
                    ok(s['play'] is False and s['fimAtivos'] == 0 and s['tags'] == 0 and not s['banner'], f'{tag} erro → carregando: ações continuam desativadas sem dados', s)
                    ok(s['coachUI'] in (None, 'none') and s['cabecalhos'] in (0, None), f'{tag} erro → carregando: sem Coach nem títulos de equipe', s)
                    pg.set_viewport_size({'width': 900, 'height': 700}); pg.wait_for_timeout(300)
                    pg.set_viewport_size({'width': larg, 'height': alt}); pg.wait_for_timeout(300)
                    s = pg.evaluate(SONDA, MARCA)
                    ok(s['idx'] or (s['cabecalhos'] in (0, None) and s['coachUI'] in (None, 'none')), f'{tag} erro → carregando + resize: títulos da partida anterior não voltam', s)
                    espera("()=>rpSt.idx", 'carregando vira válido'); pg.wait_for_timeout(300)
                    s = pg.evaluate(SONDA, MARCA)
                    ok(s['k'] == 2 and s['idx'] and not s['erro'] and s['play'] is True, f'{tag} …→ válido: Replay e ações ativos', s)
                    # válido → carregando (outra partida, lenta): sem títulos/Coach da partida anterior, nem após resize
                    atraso({'rp_2': 6000})
                    abre_pagina()
                    em(901, 1, 5)
                    s = seletor(2, espera=400)
                    ok(not s['idx'] and s['cabecalhos'] in (0, None) and s['coachUI'] in (None, 'none'), f'{tag} válido → carregando: sem títulos de equipe nem Coach anteriores', s)
                    pg.set_viewport_size({'width': 900, 'height': 700}); pg.wait_for_timeout(300)
                    pg.set_viewport_size({'width': larg, 'height': alt}); pg.wait_for_timeout(300)
                    s = pg.evaluate(SONDA, MARCA)
                    ok(s['idx'] or (s['cabecalhos'] in (0, None) and s['coachUI'] in (None, 'none')), f'{tag} válido → carregando + resize: títulos da partida anterior não voltam', s)
                    espera("()=>rpSt.idx", 'carregando vira válido (2)'); pg.wait_for_timeout(300)
                    s = pg.evaluate(SONDA, MARCA)
                    ok(s['k'] == 2 and s['idx'] and s['cabecalhos'] == 2 and s['coachUI'] == 'flex', f'{tag} …→ válido: títulos e Coach de volta', s)
                    # resposta antiga atrasada não apaga o Replay válido
                    grava(1, orig[1])
                    atraso({})
                    abre_pagina()
                    em(2, 1, 5)          # Replay montado e partida 2 já carregada (em cache na página)
                    atraso({'rp_1': 2000})
                    seletor(1, espera=200)
                    s = seletor(2, espera=1000)
                    pg.wait_for_timeout(1600)
                    s = pg.evaluate(SONDA, MARCA)
                    ok(s['k'] == 2 and s['idx'] and not s['erro'] and s['marcaVisivel'], f'{tag} resposta antiga atrasada não apaga o Replay válido', s)
                    # pedido de round/instante feito durante um carregamento lento é aplicado quando os dados chegam
                    atraso({'rp_2': 3000})
                    abre_pagina()
                    em(1, 1, 5)
                    pg.evaluate("()=>{abMostrar('replay'); rpIrPara(2, 8.0, 2, true)}")
                    espera("()=>rpSt.idx && +rpSt.k===2", 'pedido durante carregamento lento')
                    pg.wait_for_timeout(400)
                    s = pg.evaluate(SONDA, MARCA)
                    ok(s['k'] == 2 and s['r'] == 2 and abs(s['t'] - 8.0) < 0.6, f'{tag} round e instante pedidos durante o carregamento são aplicados', s)
                    # demo profissional (901, vem com o programa) alternando com partida comum
                    atraso({})
                    abre_pagina()
                    for k_ in (901, 2, 901):
                        s = em(k_, 1, 5)
                        ok(s['k'] == k_ and s['idx'] and not s['erro'] and s['aviso'] == 0 and s['play'] is True, f'{tag} alterna demo 901 e partida 2 (k={k_})', s)
                    ok(not erros, f'{tag} sem erro de página', erros)
                    pg.close()
                nav.close()
        finally:
            sv.kill()
    if falhas:
        print('FALHA')
        for f in falhas:
            print(' -', f)
        sys.exit(1)
    print('Replay indisponível na tela: Coach recuperado (3 ciclos, inclusive com recusa na primeira abertura), nada da partida '
          'anterior na recusa (na hora, 2,5 s, resize, novo desenho, teclado), arquivo ausente/JSON inválido/lento/resposta antiga, '
          'em 1366 e 390 OK')


CAPT = os.environ.get('SYNQ_CAPTURAS')
if CAPT:
    os.makedirs(CAPT, exist_ok=True)

if __name__ == '__main__':
    main()
