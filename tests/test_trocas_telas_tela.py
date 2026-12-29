"""P2 etapa 5 — telas reais (servidor local, Chromium) sobre o perfil SINTÉTICO de tests/trocas_telas_fixture.py.

Replay: abre cada round no instante da morte pelo mesmo caminho da navegação da P1 (abMostrar('replay') +
rpIrPara(round, t, partida, pausa), o que evidencia.js/abreCaso faz), confere a partida, o round e o instante, seleciona
a eliminação na aba Lances e lê o painel "Apoio e troca" (texto e data-troca): os 7 casos de Replay da P1 (troca
oficial sua, colega vivo), as duas auto-vinganças póstumas (nunca "colega" nem "Troca confirmada"), vingada sem par,
não trocada, desconhecida, abate póstumo de colega, não se aplica e colega vivo depois da troca de lado.
Coach do Replay: "Trade do colega" com o nome canônico e sem afirmar troca quando a regra não a comprova.
Debrief (lc-debrief): a linha "Troca:" do lance. Mira (mi-mortes): o selo de cada morte.
Também confere que a regra JS própria de troca não existe mais no painel do lance."""
import os
import re
import sys
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import trocas_telas_fixture as F  # noqa: E402
from test_academy_tela import porta_livre, sobe  # noqa: E402

# trechos obrigatórios e proibidos do painel do lance, por round
PAINEL = {**{i: (['Trocada por colega vivo: você eliminou Rival 1', f'{dt:.1f}'.replace('.', ',') + ' s depois da morte de Aliado 2', 'Foi apoio de colega.'], ['póstuma'])
             for i, dt in zip(range(1, 8), F.DTS_P1)},
          8: (['Troca póstuma da própria vítima: você mesmo eliminou Rival 1', 'Não foi apoio de colega.'], ['Trocada por colega vivo', 'Foi apoio de colega.']),
          9: (['Troca póstuma da própria vítima: Aliado 3, a própria vítima, eliminou Rival 2', 'Não foi apoio de colega.'], ['Trocada por colega vivo', 'Foi apoio de colega.']),
          10: (['Vingada sem par: Aliado 2 eliminou Rival 1', 'este trocou outra morte', 'não é falta de apoio'], ['Sem troca', 'Trocada por']),
          11: (['Sem troca: ninguém do seu time eliminou Rival 1'], ['Trocada']),
          12: (['Troca desconhecida', 'Não é um erro seu'], ['Sem troca', 'Trocada por']),
          13: (['Troca póstuma de colega: Aliado 2, que já tinha morrido', 'Não foi apoio de colega vivo.'], ['Trocada por colega vivo']),
          14: (['Troca não se aplica: eliminação por um colega (team kill)'], ['Sem troca', 'Trocada']),
          15: (['Trocada por colega vivo: Aliado 3 eliminou Rival 2', 'depois da sua morte'], ['póstuma']),
          16: (['Trocada por colega vivo: você eliminou Rival 1', 'da morte de Aliado 3'], []),
          17: (['Sem troca: ninguém do time de Aliado 2 eliminou Rival 1'], ['Trocada']),
          18: (['Trocada por colega vivo: você eliminou Rival 1', '1,0 s depois'], [])}


def morte(r):
    vit = F.ESPERADO[r][0]
    return min((x for x in F.kills() if x[0] == r and x[3] == vit), key=lambda x: x[1])


ABA = """()=>{const tab=[...document.querySelectorAll('#replay .rp15-tab')].find(b => /Lances/.test(b.textContent)); if (tab) tab.click()}"""
SELECIONA = """([r, a, v]) => {
  const det = [...document.querySelectorAll('#replay .rp15-rg')].find(d => d.querySelector('summary').textContent.startsWith('Round ' + r + ' ') || d.querySelector('summary').textContent === 'Round ' + r);
  if (!det) return 'sem round';
  if (!det.open) { det.open = true; det.dispatchEvent(new Event('toggle')); }
  const b = [...det.querySelectorAll('.rp15-ev.kill')].find(x => x.querySelector('.rp15-ex').textContent === `${a} eliminou ${v}`);
  if (!b) return 'sem evento'; b.click(); return 'ok'; }"""
PAINEL_LE = """()=>{const p=document.querySelector('#replay .rp15-troca'); return p?{txt:p.textContent, est:p.dataset.troca}:null}"""


def main():
    from playwright.sync_api import sync_playwright
    falhas, vistos = [], {}
    with tempfile.TemporaryDirectory() as base:
        F.monta(base)
        porta = porta_livre()
        sv = sobe(base, porta)
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                pg = nav.new_page(viewport={'width': 1400, 'height': 900})
                erros = []
                pg.on('pageerror', lambda e: erros.append(str(e)[:200]))
                pg.goto(f'http://127.0.0.1:{porta}/')
                pg.wait_for_timeout(2500)
                # a regra JS própria de troca saiu do painel do lance (onda15.js)
                js = pg.evaluate("()=>fetch('/web/js/onda15.js').then(r=>r.text())")
                if re.search(r"e\.v === s\.a && \+e\.t > s\.t", js) or 'critério do programa: um colega de quem morreu' in js:
                    falhas.append('onda15.js ainda calcula a troca')
                for r in sorted(PAINEL):
                    rr, t, a, v, _ = morte(r)
                    pg.evaluate(f"()=>{{abMostrar('replay'); rpIrPara({rr}, {t}, 1, true)}}")
                    pg.wait_for_function(f"()=>window.rpSt && rpSt.idx && +rpSt.k===1 && +rpSt.r==={rr}", timeout=15000)
                    pg.wait_for_timeout(150)
                    nv = pg.evaluate("()=>({k:+rpSt.k, r:+rpSt.r, t:+rpSt.t})")
                    if abs(nv['t'] - t) > 0.01:
                        falhas.append(f'R{r}: navegação pelo instante abriu t={nv["t"]}, esperado {t}')
                    pg.evaluate(ABA)
                    try:
                        pg.wait_for_function("([r, a, v])=>[...document.querySelectorAll('#replay .rp15-rg[open] .rp15-ev.kill .rp15-ex')].some(x=>x.textContent===`${a} eliminou ${v}`)", arg=[rr, a, v], timeout=10000)
                    except Exception:
                        pass
                    s = pg.evaluate(SELECIONA, [rr, a, v])
                    if s != 'ok':
                        falhas.append(f'R{r}: seleção do lance: {s}')
                        continue
                    pg.wait_for_function("()=>{const p=document.querySelector('#replay .rp15-troca'); return p && p.dataset.troca!=='carregando'}", timeout=15000)
                    x = pg.evaluate(PAINEL_LE)
                    vistos[r] = x
                    est = F.ESPERADO[r][1] + (':' + F.ESPERADO[r][2] if F.ESPERADO[r][2] else '')
                    if x['est'] != est:
                        falhas.append(f'R{r}: data-troca {x["est"]!r}, esperado {est!r}')
                    sim, nao = PAINEL[r]
                    for tr in sim:
                        if tr not in x['txt']:
                            falhas.append(f'R{r}: painel sem {tr!r}: {x["txt"]!r}')
                    for tr in nao:
                        if tr in x['txt']:
                            falhas.append(f'R{r}: painel com {tr!r}: {x["txt"]!r}')
                    if 'critério do programa' in x['txt'] or 'Troca confirmada' in x['txt']:
                        falhas.append(f'R{r}: texto da regra JS antiga')
                # Coach do Replay (partida inteira): momentos de troca pelo servidor
                pg.evaluate("()=>{rpIrPara(16, 22.0, 1, true)}")
                pg.wait_for_function("()=>+rpSt.r===16", timeout=8000)
                pg.evaluate("()=>{const b=[...document.querySelectorAll('#replay .rp2-seg button')].find(x=>x.textContent==='Partida inteira'); b.click()}")
                pg.wait_for_function("()=>[...document.querySelectorAll('#replay .rp2-cm-ti')].some(x=>/Aliado 3/.test(x.textContent))", timeout=15000)
                tits = pg.evaluate("()=>[...document.querySelectorAll('#replay .rp2-cm-ti')].map(x=>x.textContent)")
                vistos['coach'] = tits
                if tits.count('Trade do Aliado 2') != 8:
                    falhas.append(f'Coach: "Trade do Aliado 2" {tits.count("Trade do Aliado 2")} vezes, esperado 8 (R1–R7 e R18)')
                if tits.count('Sozinho no Meio') != 1 or tits.count('Longe do time no Meio') != 3:
                    falhas.append(f'Coach: "Sozinho" só com falta de troca comprovada (R11); R8, R10 e R15 neutros: {tits}')
                txs = pg.evaluate("()=>[...document.querySelectorAll('#replay .rp2-cm')].map(x=>x.textContent)")
                if sum(1 for t in txs if 'ninguém trocou' in t) != 1:
                    falhas.append('Coach: "ninguém trocou" fora da morte não trocada')
                # demo profissional / sem Debrief: troca desconhecida com o motivo, nunca regra própria
                pro = pg.evaluate("()=>csTroca.fatoMorte(901, 1, 5.0, 'Rival 1', 'Você')")
                if pro['fato']['estado'] != 'incerto' or 'não tem o registro' not in pro['fato']['motivos'][0]:
                    falhas.append(f'partida sem registro: {pro}')
                if 'Trade do Aliado 3' not in tits:
                    falhas.append('Coach: R16 sem o colega canônico (Aliado 3)')
                if 'Kill depois da morte do Aliado 2' not in tits:
                    falhas.append('Coach: R17 afirma troca sem a regra comprovar')
                # Debrief: linha "Troca:" do lance
                deb = {}
                for r in (8, 10, 11, 12, 13, 15):
                    lid = next(l['id'] for l in F.lances() if l['r'] == r and l['resultado'] == 'morreu')
                    pg.evaluate(f"()=>{{abMostrar('debrief'); window.csAba.partida='1'; dash.draw('lc-debrief'); csLance.round={r}; csLance.aberto={lid!r}; dash.draw('lc-debrief')}}")
                    pg.wait_for_timeout(250)
                    deb[r] = pg.evaluate("(id)=>{const c=[...document.querySelectorAll('.lc-card')].find(x=>x.dataset.id===id); if(!c) return null; return [...c.querySelectorAll('.lc-l')].map(x=>x.textContent).find(t=>t.includes('Troca:'))||''}", lid)
                vistos['debrief'] = deb
                DEB = {8: 'Troca póstuma da própria vítima: você mesmo eliminou Rival 1', 10: 'Vingada sem par', 11: 'Sem troca: ninguém do seu time', 12: 'Troca desconhecida',
                       13: 'Troca póstuma de colega: Aliado 2', 15: 'Trocada por colega vivo: Aliado 3 eliminou Rival 2'}
                for r, tr in DEB.items():
                    if not deb.get(r) or tr not in deb[r]:
                        falhas.append(f'Debrief R{r}: {deb.get(r)!r} sem {tr!r}')
                # Mira: selo de cada morte (só "sem troca" com falta comprovada; póstuma com rótulo próprio)
                pg.evaluate("()=>{abMostrar('mira'); window.csAba.partida='1'; dash.draw('mi-mortes')}")
                pg.wait_for_timeout(400)
                chips = pg.evaluate("()=>[...document.querySelectorAll('[data-draw=\"mi-mortes\"] .mi-m')].map(m=>({h:m.querySelector('.mi-mh').textContent}))")
                vistos['mira'] = chips
                lin = {int(re.match(r'Round (\d+)', c['h']).group(1)): c['h'] for c in chips if re.match(r'Round (\d+)', c['h'])}
                MIRA = {8: 'troca póstuma sua', 10: 'vingada sem par', 11: 'sozinho, sem troca', 12: 'troca desconhecida',
                        13: 'troca póstuma de colega', 14: 'troca não se aplica', 15: 'trocada por colega vivo'}
                for r, tr in MIRA.items():
                    if tr not in lin.get(r, ''):
                        falhas.append(f'Mira R{r}: {lin.get(r)!r} sem {tr!r}')
                if 'sozinho, sem troca' in lin.get(12, '') + lin.get(14, ''):
                    falhas.append('Mira: desconhecida ou team kill mostrada como "sozinho, sem troca"')
                # all_momentos tardio: as marcas do Coach na linha do tempo são refeitas uma vez (sem reconstruir a
                # cada quadro) e passam ao texto servido
                pg2 = nav.new_page(viewport={'width': 1400, 'height': 900})
                pg2.on('pageerror', lambda e: erros.append(str(e)[:200]))
                pend = []

                def segura(rota):   # a resposta fica pendente até o teste liberar
                    pend.append(rota)
                pg2.route('**/api/dados/all_momentos', segura)
                pg2.goto(f'http://127.0.0.1:{porta}/')
                pg2.wait_for_timeout(2500)
                pg2.evaluate("()=>{abMostrar('replay'); rpIrPara(16, 21.0, 1, true)}")
                pg2.wait_for_function("()=>window.rpSt && rpSt.idx && +rpSt.r===16", timeout=15000)
                pg2.wait_for_timeout(1500)   # o app já trocou st.drawMarks pelas marcas dele
                antes = pg2.evaluate("()=>[...document.querySelectorAll('#replay .rp2-mm')].map(b=>b.title)")
                for rota in pend:
                    rota.continue_()
                if not pend:
                    falhas.append('all_momentos não foi pedido pelo Replay')
                pg2.wait_for_function("()=>[...document.querySelectorAll('#replay .rp2-mm')].some(b=>/Trade do Aliado 3/.test(b.title))", timeout=15000)
                pg2.evaluate("()=>{window.__mk=document.querySelector('#replay .rp2-mm'); window.__tl=document.querySelector('#replay .tl-mk')}")
                pg2.evaluate("()=>{rpSt.setPlay(true)}")
                pg2.wait_for_timeout(800)
                fica = pg2.evaluate("()=>({mm: !!window.__mk && window.__mk.isConnected, tl: !window.__tl || window.__tl.isConnected})")
                vistos['coach_tardio'] = dict(antes=antes, fica=fica)
                if any('Trade do' in t for t in antes):
                    falhas.append(f'marca do Coach afirmou troca antes de conferir: {antes}')
                if not (fica['mm'] and fica['tl']):
                    falhas.append(f'linha do tempo reconstruída a cada quadro depois do all_momentos tardio: {fica}')
                pg2.close()
                if erros:
                    falhas.append(f'erros de página: {erros}')
                nav.close()
        finally:
            sv.terminate()
    if os.environ.get('TROCAS_TELA_SAIDA'):
        import json
        json.dump(vistos, open(os.environ['TROCAS_TELA_SAIDA'], 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    for f in falhas:
        print('FALHA', f)
    print(f'{len(PAINEL)} rounds no painel do lance, Coach, Debrief e Mira conferidos; {len(falhas)} falha(s)')
    return 1 if falhas else 0


if __name__ == '__main__':
    sys.exit(main())
