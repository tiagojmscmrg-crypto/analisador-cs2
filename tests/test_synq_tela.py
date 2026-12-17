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


EQUIPES = """()=>{const X=rpSt.x15||{}; const vis=(e)=>!!e&&!e.hidden&&e.getBoundingClientRect().width>0;
    const c=document.querySelector('#replay .rp2-erro'); const d=c&&c.querySelector('details');
    return {hA:X.hA?X.hA.textContent:null, hB:X.hB?X.hB.textContent:null, hAvis:vis(X.hA), hBvis:vis(X.hB),
      placar:[rpSt.nL,rpSt.sL,rpSt.nR,rpSt.sR].map(n=>n?n.textContent:''), erro:rpSt.root.getAttribute('data-erro'),
      titulo:c?(c.querySelector('.rp2-erro-t')||{}).textContent||'':null, det:d?d.textContent:null, aberto:d?d.open:null,
      det_vis:d?d.querySelector('.rp2-erro-m').checkVisibility():null}}"""


VISIVEL = """(sel)=>[...document.querySelectorAll(sel)].some(e=>{const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&e.checkVisibility({checkVisibilityCSS:true})})"""


def confere_modo(pg, modo, falhas):
    """Barra lateral (1366) e gaveta do celular (390): só um modo visível, uma assinatura, Tab só no modo ativo."""
    for w, h in ((1366, 768), (390, 844)):
        pg.set_viewport_size({'width': w, 'height': h})
        pg.wait_for_timeout(150)
        if w < 600:
            if not pg.evaluate("()=>!!document.querySelector('.mn-bt')"):
                falhas.append('botão de menu do celular ausente em 390 px')
                continue
            pg.click('.mn-bt')
            pg.wait_for_timeout(300)
        v = {k: pg.evaluate(VISIVEL, sel) for k, sel in (('synq', '.synq-nav'), ('antiga', '.hud-lista'), ('marca_app', '.hud-lat .hud-marca'), ('marca_synq', '.synq-marca'))}
        quer = dict(synq=modo == 'synq', antiga=modo != 'synq', marca_app=modo != 'synq', marca_synq=modo == 'synq')
        if v != quer:
            falhas.append(f'[{w}] modo {modo}: visibilidade {v}, esperado {quer}')
        if modo == 'synq':
            vis = pg.evaluate("()=>[...document.querySelectorAll('.synq-area>.synq-ag')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1}).length")
            if vis != 6:
                falhas.append(f'[{w}] {vis} áreas visíveis')
        # Tab: percorre a barra; nenhum foco pode cair no bloco escondido, e o bloco ativo precisa ser alcançado
        pg.evaluate("()=>{const a=document.querySelector('.hud-lat'); const b=document.createElement('button'); b.id='tab-ini'; b.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px'; a.prepend(b); b.focus()}")
        donos = []
        for _ in range(45):
            pg.keyboard.press('Tab')
            donos.append(pg.evaluate("()=>{const e=document.activeElement; return e.closest('.synq-nav')?'synq':e.closest('.hud-lista')?'antiga':e.closest('.hud-lat')?'lat':'fora'}"))
        pg.evaluate("()=>document.getElementById('tab-ini').remove()")
        oculto = 'antiga' if modo == 'synq' else 'synq'
        if oculto in donos or (modo == 'synq' and 'synq' not in donos) or (modo != 'synq' and 'antiga' not in donos):
            falhas.append(f'[{w}] Tab no modo {modo}: {sorted(set(donos))}')
        if w < 600:
            pg.keyboard.press('Escape')
            pg.wait_for_timeout(200)
            if pg.evaluate("()=>document.body.classList.contains('mn-aberto')||document.querySelector('.hud-lat').classList.contains('aberta')"):
                pg.evaluate("()=>{const b=document.querySelector('.mn-bt'); if(b) b.click()}")


# Excedentes de largura que já existem na main, fora da SYNQ (conferidos com os dados reais e com a main):
CONHECIDOS = {('duels', 360): 'Duelos: lista .rl-b com 413 px fixos, 53 px a mais', ('duels', 390): 'Duelos: lista .rl-b com 413 px fixos, 23 px a mais'}

CAP = os.environ.get('SYNQ_CAPTURAS')   # pasta opcional para as capturas dos cenários simulados


def main():
    from playwright.sync_api import sync_playwright
    falhas = []
    avisos = []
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
                            if (k, w) in CONHECIDOS:   # problema anterior do módulo, fora da SYNQ (docs/SYNQ_INTEGRACAO.md, seção 10)
                                avisos.append(f'[{w}] largura excedente em {k} (conhecido: {CONHECIDOS[(k, w)]})')
                            else:
                                falhas.append(f'[{w}] largura excedente em {k}')
                # menu do celular e barra lateral: visibilidade real, dimensões, assinatura única e Tab (modo SYNQ)
                confere_modo(pg, 'synq', falhas)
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
                tudo = pg.evaluate("()=>document.querySelector('#synq').textContent")   # inclui "Origem dos dados e limites" fechado
                rot = pg.evaluate("()=>Object.fromEntries([...document.querySelectorAll('#synq .synq-r')].map(b=>[b.dataset.r,b.getAttribute('aria-label')]))")
                for esperado, onde in (('? sem resultado gravado', txt), ('* horário do plant incerto', txt), ('fora do tempo de round', tudo),
                                       ('resultado ausente', rot.get('4', '')), ('horário do plant incerto', rot.get('2', ''))):
                    if esperado not in onde:
                        falhas.append(f'Central: falta "{esperado}" em: {onde[-400:]!r}')
                # --- Rever: round e instante com recuo de 5 s uma vez, e volta à Central
                for r_ in (2, 3):
                    pg.click(f'#synq .synq-r[data-r="{r_}"]')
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
                # relógio: referência comum com o Replay. Abre o lance (recuo de 5 s descontado uma vez), leva o player ao
                # instante do evento e compara o tempo do Replay com o da Central para o MESMO evento
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                pg.wait_for_timeout(200)
                pg.click('#synq .synq-r[data-r="3"]')
                pg.wait_for_timeout(100)
                t_ev = float(pg.get_attribute('#synq .synq-play', 'data-t'))
                txt_central = pg.evaluate(f"()=>SYNQ.relogio({t_ev}, SYNQ.estado.dado.rounds.find(a=>a.r===3)).decorrido")
                pg.click('#synq .synq-play')
                pg.wait_for_function("()=>window.rpSt && window.synqUltimoReplay && +rpSt.r===3", timeout=8000)
                pg.wait_for_timeout(300)
                ab = pg.evaluate("()=>+rpSt.t")
                pg.evaluate("()=>{rpSt.t = rpSt.t + 5; rpSt.render()}")   # desconta o recuo uma única vez
                pg.wait_for_timeout(150)
                rp = pg.evaluate("()=>({t:+rpSt.t, tempo:document.querySelector('#replay .rp2-tempo').textContent})")
                if abs(ab - (t_ev - 5)) > 0.02 or abs(rp['t'] - t_ev) > 0.02 or rp['tempo'] != txt_central:
                    falhas.append(f'relógio Central × Replay: aberto {ab}, evento {t_ev}, Replay {rp}, Central {txt_central}')
                ofi = pg.evaluate("()=>[SYNQ.relogio(10.5,{plant:{estado:'nao_houve'},t_fim:60},{oficial:{round_s:115}}).oficial, rpMmss(115-10.5),"
                                  " SYNQ.relogio(52,{plant:{estado:'registrado',t:40},t_fim:90},{oficial:{round_s:115}}).txt,"
                                  " SYNQ.relogio(20,{plant:{estado:'nao_houve'},t_fim:60},{oficial:{round_s:null}}).txt]")
                if ofi[0] != ofi[1] or 'plant +0:12' not in ofi[2] or 'C4' in ofi[2] or ofi[3] != '0:20 de round':
                    falhas.append(f'relógio de referência: {ofi}')
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                pg.wait_for_timeout(200)
                # faixa de rounds: uma linha se couber; senão por metade (prorrogações juntas); senão equilibrada
                lay = pg.evaluate("""()=>{const caso=(n,lados,W)=>{const t=document.createElement('div'); t.className='synq-rounds'; t.style.width=W+'px';
                    document.querySelector('#synq .synq-c1b').append(t);
                    t._rows=[...Array(n)].map((_,i)=>{const b=document.createElement('button'); b.className='synq-r'; b.textContent=i+1; return {r:i+1, lado:lados?lados(i):null, _bt:b}});
                    SYNQ.arrumaRounds(t); const L=[...t.children].map(d=>d.children.length); const min=Math.min(...[...t.querySelectorAll('.synq-r')].map(b=>b.getBoundingClientRect().width));
                    const sobra=[...t.querySelectorAll('.synq-rl')].some(d=>d.scrollWidth>d.clientWidth+1); t.remove(); return {L, min:Math.round(min), sobra}};
                  const reg=(i)=>i<12?'CT':i<24?'TR':(Math.floor((i-24)/3)%2?'CT':'TR');
                  return {um:caso(22,reg,1100), metades:caso(22,reg,700), ot:caso(30,reg,700), ot2:caso(36,reg,700), cel:caso(22,reg,300), sem_lado:caso(22,null,700), cel_ot:caso(30,reg,300)}}""")
                esp = {'um': [22], 'metades': [12, 10], 'ot': [12, 12, 6], 'ot2': [12, 12, 12], 'cel': [6, 6, 5, 5], 'sem_lado': [11, 11], 'cel_ot': [6, 6, 6, 6, 6]}
                for k, L in esp.items():
                    if lay[k]['L'] != L or lay[k]['min'] < 34 or lay[k]['sobra']:
                        falhas.append(f'faixa de rounds {k}: {lay[k]} (esperado {L})')
                # recuo limitado ao início: evento antes de 5 s abre em 0
                pg.evaluate("()=>SYNQ.abrirReplay(1, 1, 3.2)")
                pg.wait_for_timeout(300)
                if pg.evaluate("()=>window.synqUltimoReplay.t_aberto") != 0:
                    falhas.append('recuo não limitado ao início do round')
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                pg.wait_for_timeout(300)
                # --- cada round listado em Situações abre o Replay nesse round (não só o primeiro)
                pg.evaluate("()=>{SYNQ.estado.sel.lado=null}")
                if pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-rds')].some(d=>d.open)"):
                    falhas.append('Situações: rounds abertos por padrão')
                if pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-caso')].some(c=>!c.querySelector('i em')||!/\\d+\\/\\d+/.test(c.textContent))"):
                    falhas.append('Situações: contagem ou barra ausente')
                pg.click('#synq .synq-rds summary')
                if not pg.is_visible('#synq .synq-rds[open] .synq-rv'):
                    falhas.append('Situações: rounds não abrem sob demanda')
                txt2 = pg.inner_text('#synq .synq-treino')
                if 'plano diário' in txt2 or 'já existem' in txt2 or not pg.evaluate("()=>document.querySelector('#synq .synq-ops .synq-op').classList.contains('synq-op-dest')"):
                    falhas.append(f'cartão 02: texto de implementação ou ação individual sem destaque: {txt2[:200]!r}')
                rvs = pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-rv')].map(b=>b.textContent.replace(/[^0-9]/g,''))")
                if len(rvs) < 3:
                    falhas.append(f'Situações: poucos rounds para rever {rvs}')
                for i, r_ in enumerate(rvs):
                    pg.evaluate("()=>{window.synqUltimoReplay=null}")
                    pg.evaluate(f"()=>document.querySelectorAll('#synq .synq-rv')[{i}].click()")
                    pg.wait_for_function("()=>window.synqUltimoReplay", timeout=8000)
                    pg.wait_for_timeout(350)
                    st = pg.evaluate("()=>({r:+rpSt.r, t:+rpSt.t, u:window.synqUltimoReplay})")
                    if st['r'] != int(r_) or abs(st['t'] - st['u']['t_aberto']) > 0.02 or abs(st['u']['t_aberto'] - (0 if st['u']['t_evento'] is None else max(0, st['u']['t_evento'] - 5))) > 0.006:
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
                pg.click('#synq .synq-r[data-r="1"]')
                pg.wait_for_timeout(150)
                pos = pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-radar circle')].map(c=>[+c.getAttribute('cx'),+c.getAttribute('cy')])")
                if pos != [[480, 410]]:
                    falhas.append(f'eventos simultâneos: pontos {pos}')
                if CAP:
                    pg.set_viewport_size({'width': 1366, 'height': 768})
                    pg.evaluate("()=>document.querySelector('#synq .synq-jogo').scrollIntoView()")
                    pg.screenshot(path=os.path.join(CAP, 'sim-eventos-simultaneos-1366x768.png'))
                def autor_trocado(d):
                    E = d['tabelas']['replay_eventos']
                    for v in E['v']:
                        if v[E['c'].index('a')] == 'Você':
                            v[E['c'].index('a')] = 'Outro'
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)
                edita('rp_1.json', autor_trocado)
                recarrega()
                pg.click('#synq .synq-r[data-r="1"]')
                pg.wait_for_timeout(150)
                sp = pg.evaluate("()=>({pontos:document.querySelectorAll('#synq .synq-radar circle').length, lnk:[...document.querySelectorAll('#synq .synq-lnk')].map(b=>b.disabled), rv:document.querySelector('#synq .synq-play').disabled})")
                if sp['pontos'] != 0 or not sp['lnk'] or any(sp['lnk']) or sp['rv']:
                    falhas.append(f'sem posição confiável: acesso ao trecho perdido {sp}')
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)
                edita('deb_1.json', lambda d: d['placar']['v'][1].__setitem__(2, 'Você'))   # Aliado 2 passa a se chamar "Você"
                recarrega()
                txt = pg.inner_text('#synq')
                ind = pg.evaluate("()=>document.querySelectorAll('#synq .synq-ind').length")
                if ind < 6 or 'nome repetido' not in txt or '0 / 0' in txt or 'indisponível' not in txt:
                    falhas.append(f'nome repetido: {ind} indisponíveis; texto {txt[:400]!r}')
                t2 = pg.inner_text('#synq .synq-treino') + ' ' + (pg.get_attribute('#synq .synq-treino .synq-b-rv', 'aria-label') or '')
                if '5 s antes' in t2 or 'início do round' not in t2:
                    falhas.append(f'nome repetido: cartão 02 promete outro trecho: {t2!r}')
                t1 = pg.inner_text('#synq .synq-jogo')
                if 'do início' not in pg.inner_text('#synq .synq-play') or 'começa no início do round' not in t1 or 'sem abate nem morte' in t1 or 'eventos indisponíveis' not in t1:
                    falhas.append(f'nome repetido: Rever/legenda sem evento atribuível: {t1[:300]!r}')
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
                pg.click('#synq .synq-r[data-r="2"]')
                pg.wait_for_timeout(150)
                if pg.evaluate("()=>document.querySelectorAll('#synq .synq-radar circle').length") != 0 or 'Replay indisponível' not in pg.inner_text('#synq .synq-radar'):
                    falhas.append('Replay ausente: pontos desenhados ou aviso ausente')
                bts = pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-b-rv')].map(b=>[b.className.split(' ')[0], b.disabled, b.title])")
                if len(bts) < 4 or not all(d and 'Replay indisponível para esta partida' in t and 'não encontrado' in t for _, d, t in bts) or not {'synq-b', 'synq-lnk'} <= {c for c, _, _ in bts}:
                    falhas.append(f'Replay ausente: atalhos não desativados {bts}')
                if 'Replay indisponível para esta partida' not in pg.inner_text('#synq .synq-jogo') or 'Replay indisponível' not in pg.inner_text('#synq .synq-treino'):
                    falhas.append('Replay ausente: motivo não explicado')
                pg.evaluate("()=>{window.synqUltimoReplay=null; document.querySelectorAll('#synq .synq-b-rv').forEach(b=>b.click())}")
                aberto = pg.evaluate("()=>[SYNQ.abrirReplay(1,2,30), SYNQ.abrirReplay(2,1,10), window.synqUltimoReplay, localStorage.getItem('cs-aba')]")
                if aberto != [False, False, None, 'synq']:
                    falhas.append(f'Replay ausente: algum atalho abriu o Replay {aberto}')
                if CAP:
                    pg.set_viewport_size({'width': 1366, 'height': 768})
                    pg.evaluate("()=>window.scrollTo(0,0)")
                    pg.screenshot(path=os.path.join(CAP, 'sim-replay-ausente-1366x768.png'))
                os.rename(os.path.join(pasta, 'rp_1.bak'), os.path.join(pasta, 'rp_1.json'))
                # --- arquivo vazio: tudo desativado com o motivo
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write('')
                recarrega()
                bts = pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-b-rv')].map(b=>[b.disabled, b.title])")
                if not bts or not all(d and 'ilegível' in t for d, t in bts):
                    falhas.append(f'Replay vazio: atalhos {bts[:3]}')
                # --- Replay parcial: quadros só dos rounds 1 e 3
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)
                edita('rp_1.json', lambda d: d.update(quadros=[q for q in d['quadros'] if q[0] in (1, 3)]))
                recarrega()
                pg.click('#synq .synq-r[data-r="2"]')
                pg.wait_for_timeout(150)
                par = pg.evaluate("""()=>({rounds: SYNQ.estado.dado.replay_rounds, rv: [document.querySelector('#synq .synq-play').disabled, document.querySelector('#synq .synq-play').title],
                    lnk: [...document.querySelectorAll('#synq .synq-lnk')].map(b=>b.disabled), aviso: document.querySelector('#synq .synq-jogo').innerText,
                    sit: [...document.querySelectorAll('#synq .synq-rv')].map(b=>[b.dataset.r, b.disabled])})""")
                if par['rounds'] != [1, 3] or not par['rv'][0] or 'não tem quadros do R2' not in par['rv'][1] or not all(par['lnk']) or 'O Replay não tem quadros de R2, R4' not in par['aviso'] \
                        or any(d != (r not in ('1', '3')) for r, d in par['sit']):
                    falhas.append(f'Replay parcial: {par}')
                pg.evaluate("()=>{window.synqUltimoReplay=null}")
                if pg.evaluate("()=>[SYNQ.abrirReplay(1,2,30), SYNQ.abrirReplay(1,4,30), window.synqUltimoReplay]") != [False, False, None]:
                    falhas.append('Replay parcial: round sem quadros abriu')
                if CAP:
                    pg.set_viewport_size({'width': 1366, 'height': 768})
                    pg.evaluate("()=>window.scrollTo(0,0)")
                    pg.screenshot(path=os.path.join(CAP, 'sim-replay-parcial-1366x768.png'))
                pg.click('#synq .synq-r[data-r="3"]')
                pg.wait_for_timeout(150)
                pg.click('#synq .synq-play')
                pg.wait_for_function("()=>window.synqUltimoReplay && window.rpSt && +rpSt.r===3", timeout=8000)
                pg.wait_for_timeout(300)
                if pg.evaluate("()=>+rpSt.r") != 3:
                    falhas.append('Replay parcial: round com quadros não abriu')
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)
                # --- lance aos 2 s, 5 s e 7 s (morte sem troca no R3): textos, acessibilidade e o player
                for t_l, abre, curto in ((2.0, 0.0, 'início do round'), (5.0, 0.0, '5 s antes do lance'), (7.0, 2.0, '5 s antes do lance')):
                    with open(os.path.join(pasta, 'deb_1.json'), 'w', encoding='utf8') as fh:
                        fh.write(deb_orig)
                    with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                        fh.write(rp_orig)

                    def move(d, t_l=t_l):
                        K = d.get('kills_all') or d['tabelas']['replay_eventos']
                        for v in K['v']:
                            if v[K['c'].index('r')] == 3 and v[K['c'].index('v')] == 'Você':
                                v[K['c'].index('t')] = t_l
                    edita('deb_1.json', move)
                    edita('rp_1.json', move)
                    recarrega()
                    pg.click('#synq .synq-r[data-r="3"]')
                    pg.wait_for_timeout(150)
                    tx = pg.evaluate("""()=>{const q=(s)=>document.querySelector(s); const t2=q('#synq .synq-treino .synq-b-rv');
                        return {rv:q('#synq .synq-play').textContent, rv_aria:q('#synq .synq-play').getAttribute('aria-label'), c1:q('#synq .synq-jogo').innerText,
                                c2:t2.innerText, c2_aria:t2.getAttribute('aria-label'), c2_title:t2.title,
                                sit:[...document.querySelectorAll('#synq .synq-rv[data-r="3"]')].map(b=>b.getAttribute('aria-label'))}}""")
                    ok = curto in tx['c2'] and curto.split(' ')[0] in tx['c2_aria'] and tx['c2_title'] in tx['c2_aria']
                    if t_l < 5:
                        ok = ok and 'do início' in tx['rv'] and 'início do round' in tx['rv_aria'] and 'O lance é aos 0:02' in tx['c1'] and '5 s antes' not in tx['c2'] + tx['c2_aria']
                    else:
                        ok = ok and 'do início' not in tx['rv'] and '5 s antes do lance' in tx['rv_aria'] and 'O lance é aos' not in tx['c1']
                    ok = ok and all(('início do round' if t_l < 5 else '5 s antes') in a for a in tx['sit'])
                    if not ok:
                        falhas.append(f'lance aos {t_l} s: textos {tx}')
                    for alvo_btn in ('#synq .synq-play', '#synq .synq-treino .synq-b-rv'):
                        pg.evaluate("()=>{window.synqUltimoReplay=null}")
                        pg.click(alvo_btn)
                        pg.wait_for_function("()=>window.synqUltimoReplay && window.rpSt && +rpSt.r===3", timeout=8000)
                        pg.wait_for_timeout(300)
                        st_ = pg.evaluate("()=>({t:+rpSt.t, u:window.synqUltimoReplay})")
                        if abs(st_['t'] - abre) > 0.02 or abs(st_['u']['t_aberto'] - abre) > 0.006:
                            falhas.append(f'lance aos {t_l} s ({alvo_btn}): player em {st_}, esperado {abre}')
                        pg.evaluate("()=>SYNQ.irDestino('centralN')")
                        pg.wait_for_timeout(150)
                with open(os.path.join(pasta, 'deb_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(deb_orig)
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)
                recarrega()
                pg.set_viewport_size({'width': 1366, 'height': 768})
                # --- relógios no mesmo instante: Replay (grande, killfeed, decorrido) × Central. R3 passa a terminar por
                # tempo em 115 s (duração validada na partida); R1 tem plant aos 40 s e fim aos 70 s; R2 tem plant incerto.
                def por_tempo(d):
                    R = d['rounds_deb']
                    for v in R['v']:
                        if v[R['c'].index('r')] == 3:
                            v[R['c'].index('motivo')] = 'time_ran_out'
                            v[R['c'].index('t_fim')] = 115.0
                edita('deb_1.json', por_tempo)
                pg.reload()
                pg.wait_for_function("()=>document.querySelector('#synq .synq-grid')", timeout=15000)
                recarrega()
                comp = []
                for r_, T_, kill in ((3, 8.0, True), (1, 52.0, False), (2, 30.25, True), (1, 71.0, False), (1, 10.5, True)):
                    pg.evaluate(f"()=>SYNQ.abrirReplay(1, {r_}, {T_})")
                    pg.wait_for_function(f"()=>window.rpSt && +rpSt.r==={r_}", timeout=8000)
                    pg.wait_for_timeout(250)
                    pg.evaluate(f"()=>{{rpSt.t={T_}; rpSt.render()}}")
                    pg.wait_for_timeout(200)
                    x = pg.evaluate(f"""()=>{{const row=SYNQ.estado.dado.rounds.find(a=>a.r==={r_}); const c=SYNQ.relogio({T_}, row);
                        const kt=[...document.querySelectorAll('#replay .rp2-feed .rp2-kt, #replay .rp2-k .rp2-kt')].map(e=>e.textContent);
                        return {{r:{r_}, T:{T_}, grande:document.querySelector('#replay .rp2-clock-t').textContent, decorrido:document.querySelector('#replay .rp2-tempo').textContent,
                                killfeed:kt[kt.length-1]||null, marcas:[...document.querySelectorAll('#replay .tl-mk')].map(m=>m.title).join(' | '), central:c.relogio, central_dec:c.decorrido, tipo:c.tipo, c4:document.querySelector('#replay .rp2-clock').classList.contains('c4')}}}}""")
                    comp.append(x)
                    if x['grande'] != x['central'] or x['decorrido'] != x['central_dec'] or (kill and x['killfeed'] != x['central']) or x['c4'] != (x['tipo'] == 'pos_plant') or (kill and x['central'] not in x['marcas']):
                        falhas.append(f'relógios no mesmo instante: {x}')
                esperado = {(3, 8.0): ('round', '1:47'), (1, 52.0): ('pos_plant', 'plant +0:12'), (2, 30.25): ('decorrido', '0:31'), (1, 71.0): ('pos_fim', '+1,0s'), (1, 10.5): ('round', '1:45')}
                for x in comp:
                    if (x['tipo'], x['grande']) != esperado[(x['r'], x['T'])]:
                        falhas.append(f'relógio esperado {esperado[(x["r"], x["T"])]}: {x}')
                if CAP:
                    import json as _j
                    with open(os.path.join(CAP, 'comparacao-relogios.json'), 'w', encoding='utf8') as fh:
                        _j.dump(comp, fh, ensure_ascii=False, indent=1)
                    pg.evaluate("()=>{rpSt.t=8.0; rpSt.r===3||0; rpSt.render()}")
                prec = pg.evaluate("()=>[rpMmss(0.1*120), csRelogioRef(0.1*120,{}).decorrido, csRelogioRef(40+12.000000000000004,{plant:{estado:'registrado',t:40}}).relogio,"
                                   " csRelogioRef(115-103.00000000000001,{round_s:115}).relogio, csRelogioRef(14.000000000000002,{round_s:115}).relogio]")
                if prec != ['0:12', '0:12', 'plant +0:12', '1:43', '1:41']:
                    falhas.append(f'precisão decimal do relógio: {prec}')
                with open(os.path.join(pasta, 'deb_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(deb_orig)
                pg.reload()
                pg.wait_for_function("()=>document.querySelector('#synq .synq-grid')", timeout=15000)
                # --- revisão interna: respostas fora de ordem (o último pedido vence) e foco nos filtros pelo teclado
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                pg.evaluate("""()=>{ if (window.__fetchOrig) return; window.__fetchOrig = window.fetch; window.__atraso = null;
                    window.fetch = (u, o) => { const p = window.__fetchOrig(u, o); const a = window.__atraso; if (a && String(u).includes('/api/synq/central') && a.test(String(u)))
                        return p.then((r) => new Promise((ok, err) => { const t = setTimeout(() => ok(r), 1500); if (o && o.signal) o.signal.addEventListener('abort', () => { clearTimeout(t); err(new DOMException('cancelado', 'AbortError')); }); })); return p; }; }""")
                recarrega()
                pg.evaluate("()=>{window.__atraso=/partida=1(&|$)/}")
                pg.select_option('#synq-partida', '1')
                pg.wait_for_timeout(80)
                if not pg.evaluate("()=>SYNQ.estado.carregando && document.querySelector('#synq .synq-grid')?.inert"):
                    falhas.append('Cartões antigos acessíveis durante troca de partida')
                # a partida mostrada TEM Replay nesses rounds: a recusa vem do carregamento, não da falta de Replay
                dur = pg.evaluate("""()=>{const D=SYNQ.estado.dado; const b=[...document.querySelectorAll('#synq .synq-b-rv')].find(x=>!x.disabled); const r=b&&b.getBoundingClientRect();
                    return {tem:D.tem_replay, rounds:D.replay_rounds.length, abre:SYNQ.abrirReplay(D.partida.id, D.replay_rounds[0], 10), aba:localStorage.getItem('cs-aba'), bt:r?[r.x+r.width/2,r.y+r.height/2]:null,
                      filtros:[...document.querySelectorAll('#synq-partida,#synq-jogador,.synq-sw button')].map(e=>e.disabled||!!e.closest('[inert]'))}}""")
                if dur['bt']:
                    pg.mouse.click(*dur['bt'])
                    pg.wait_for_timeout(150)
                dur['aba_clique'] = pg.evaluate("()=>localStorage.getItem('cs-aba')")
                if not (dur['tem'] and dur['rounds'] and dur['abre'] is False and dur['aba'] != 'replay' and dur['bt'] and dur['aba_clique'] != 'replay' and not any(dur['filtros'])):
                    falhas.append(f'Rever durante o carregamento: {dur}')
                if dur['aba_clique'] == 'replay' or dur['aba'] == 'replay':
                    pg.evaluate("()=>SYNQ.irDestino('centralN')")
                pg.select_option('#synq-partida', '2')
                pg.wait_for_timeout(2300)
                o1 = pg.evaluate("()=>({dado:SYNQ.estado.dado.partida.id, sel:document.querySelector('#synq-partida').value, ls:JSON.parse(localStorage.getItem('synq.central.sel')).partida, carregando:SYNQ.estado.carregando})")
                if o1 != {'dado': 2, 'sel': '2', 'ls': 2, 'carregando': False}:
                    falhas.append(f'respostas fora de ordem (partida): {o1}')
                pg.evaluate("()=>{window.__atraso=/central\\?(?!.*lado=)/}")
                for rot in ('TR', 'Ambos', 'CT'):
                    pg.click(f'#synq .synq-sw button:text-is("{rot}")')
                    pg.wait_for_timeout(60)
                pg.wait_for_timeout(2300)
                o2 = pg.evaluate("""()=>({lado:SYNQ.estado.dado.lado, ct:[...document.querySelectorAll('#synq .synq-sw button')].find(b=>b.textContent==='CT').getAttribute('aria-pressed'),
                    recorte:document.querySelector('#synq .synq-jogo .synq-sub').textContent.includes('só CT'), ls:JSON.parse(localStorage.getItem('synq.central.sel')).lado})""")
                if o2 != {'lado': 'CT', 'ct': 'true', 'recorte': True, 'ls': 'CT'}:
                    falhas.append(f'respostas fora de ordem (lado): {o2}')
                pg.evaluate("()=>{window.__atraso=null; window.fetch=window.__fetchOrig; delete window.__fetchOrig}")
                recarrega({'lado': None})
                # foco: a seta num select fechado troca a opção; depois de recarregar, o foco continua no select e a próxima seta avança de novo
                pg.focus('#synq-jogador')
                v0 = pg.input_value('#synq-jogador')
                pg.keyboard.press('ArrowDown')
                pg.wait_for_function("()=>!SYNQ.estado.carregando")
                pg.wait_for_timeout(150)
                f1 = pg.evaluate("()=>[document.activeElement.id, document.activeElement.value]")
                pg.keyboard.press('ArrowDown')
                pg.wait_for_function("()=>!SYNQ.estado.carregando")
                pg.wait_for_timeout(150)
                f2 = pg.evaluate("()=>[document.activeElement.id, document.activeElement.value]")
                if f1[0] != 'synq-jogador' or f2[0] != 'synq-jogador' or len({v0, f1[1], f2[1]}) != 3:
                    falhas.append(f'foco no filtro de jogador: antes {v0}, depois {f1}, {f2}')
                pg.focus('#synq .synq-sw button:text-is("CT")')
                pg.keyboard.press('Enter')
                pg.wait_for_function("()=>!SYNQ.estado.carregando && SYNQ.estado.dado.lado==='CT'")
                pg.wait_for_timeout(150)
                f3 = pg.evaluate("()=>document.activeElement.closest('.synq-sw')?document.activeElement.textContent:document.activeElement.tagName")
                pg.keyboard.press('Tab')
                f4 = pg.evaluate("()=>document.activeElement.closest('.synq-sw')?document.activeElement.textContent:document.activeElement.tagName")
                if f3 != 'CT' or f4 != 'TR':
                    falhas.append(f'foco nos botões de lado: depois do Enter {f3}, depois do Tab {f4}')
                recarrega({'lado': None})
                # --- quarta revisão: o servidor e o player recusam o mesmo arquivo; nada da partida anterior fica na tela
                def recarrega_pagina():
                    pg.reload()
                    pg.wait_for_function("()=>document.querySelector('#synq .synq-grid')", timeout=15000)
                    recarrega()

                def replay_em(k, r, t):
                    pg.evaluate(f"()=>{{abMostrar('replay'); rpIrPara({r}, {t}, {k}, true)}}")
                    pg.wait_for_timeout(900)
                    return pg.evaluate("""()=>({k:+rpSt.k, r:+rpSt.r, idx:!!rpSt.idx, erro:document.querySelector('#replay [data-erro]')?document.querySelector('#replay [data-erro]').getAttribute('data-erro'):null,
                        aviso:(document.querySelector('#replay .rp2-clock-r')||{}).textContent||'', jogadores:document.querySelectorAll('#replay g.pl').length,
                        colunas:(document.querySelector('#replay .rp2-col')||{children:[]}).children.length, feed:(document.querySelector('#replay .rp2-feed')||{children:[]}).children.length,
                        relogio:(document.querySelector('#replay .rp2-clock-t')||{}).textContent, tempo:(document.querySelector('#replay .rp2-tempo')||{}).textContent,
                        mapa:(document.querySelector('#replay .rp15-mapa')||{}).textContent, round:(document.querySelector('#replay .rp15-rl')||{}).textContent,
                        faixa:document.querySelectorAll('#replay .rp15-r').length,
                        caixa:(()=>{const c=document.querySelector('#replay .rp2-erro'); if(!c) return null; const r=c.getBoundingClientRect(); return r.width>0&&r.height>0&&c.checkVisibility()?c.textContent:'invisível'})()})""")

                for nome, func, motivo in (('linha nula', lambda d: d['tabelas']['replay_tiros']['v'].append(None), 'tabela malformada no arquivo do Replay (replay_tiros)'),
                                           ('tabela extra nula', lambda d: d['tabelas'].update(extra=None), 'tabela malformada no arquivo do Replay (extra)')):
                    with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                        fh.write(rp_orig)
                    edita('rp_1.json', func)
                    recarrega_pagina()
                    D = pg.evaluate("()=>({tem:SYNQ.estado.dado.tem_replay, motivo:SYNQ.estado.dado.replay_motivo, bts:[...document.querySelectorAll('#synq .synq-b-rv')].map(b=>b.disabled)})")
                    if D['tem'] or D['motivo'] != motivo or not D['bts'] or not all(D['bts']):
                        falhas.append(f'{nome}: Central {D}')
                    n_erros = len(erros)
                    a = replay_em(2, 1, 5)    # primeiro um Replay válido (partida 2)…
                    rotulos_antes = pg.evaluate("()=>rpSt.gRot.selectAll('text').size()")
                    eq_a = pg.evaluate(EQUIPES)   # referência: equipes e placar da partida válida
                    b = replay_em(1, 2, 5)    # …depois o recusado (partida 1)
                    if not (a['k'] == 2 and a['idx'] and a['erro'] is None and a['caixa'] is None and a['mapa'] == 'Dust2' and a['faixa'] > 0):
                        falhas.append(f'{nome}: Replay válido da partida 2 não abriu: {a}')
                    if pg.evaluate("()=>rpSt.gRot.selectAll('*').size()"):
                        falhas.append(f'{nome}: rótulos da partida anterior no Replay recusado')
                    if not (b['k'] == 1 and not b['idx'] and b['erro'] == motivo and 'Replay indisponível para a partida #1' in b['aviso'] and motivo in b['aviso']
                            and b['jogadores'] == 0 and b['colunas'] == 0 and b['feed'] == 0 and b['relogio'] == '—' and b['tempo'] == '—'
                            and b['mapa'] == 'Mirage' and b['round'] == 'REPLAY INDISPONÍVEL' and b['faixa'] == 0 and b['caixa'] and motivo in b['caixa']) or len(erros) != n_erros:
                        falhas.append(f'{nome}: Replay recusado mostra outra coisa: {b}; erros {erros[n_erros:][:2]}')
                    n_e2 = len(erros)
                    resto = pg.evaluate("""()=>{ const R=document.querySelector('#replay');
                        const ativos=[...R.querySelectorAll('button, select, input')].filter(b=>!b.disabled && b!==rpSt.selP && !b.closest('.rp15-selbt, .rp15-sel, .rp5-volta') && !b.classList.contains('rp15-selbt') && b.getBoundingClientRect().width>0).map(b=>b.className||b.tagName);
                        const coach=(rpSt.coachEl||{}).textContent||''; const wp=rpSt.wp?rpSt.wp.hidden:true; const rounds=rpSt.selR?rpSt.selR.options.length:0;
                        // tudo o que antes lançava TypeError: chamadas diretas e cliques em qualquer controle que restou
                        const exc=[]; const tenta=(n,f)=>{try{f()}catch(e){exc.push(n+': '+e.message)}};
                        tenta('render',()=>rpSt.render()); tenta('goto',()=>rpSt.goto(2)); R.querySelectorAll('button').forEach(b=>tenta('clique '+(b.className||b.textContent),()=>b.click()));
                        if (rpSt.selR) tenta('selR',()=>rpSt.selR.dispatchEvent(new Event('change')));
                        return {ativos, coach, wp, rounds, exc, toast: !!document.querySelector('.up-toast.er')}; }""")
                    pg.wait_for_timeout(300)
                    if resto['ativos'] or resto['exc'] or 'Coach indisponível' not in resto['coach'] or not resto['wp'] or resto['rounds'] or resto['toast'] or len(erros) != n_e2:
                        falhas.append(f'{nome}: restos da partida anterior no erro do Replay: {resto}; erros {erros[n_e2:][:3]}')
                    ctl = pg.evaluate("()=>[...document.querySelectorAll('#replay .rp2-play, #replay .rp2-range, #replay .rp15-salto')].map(b=>b.disabled)")
                    ocult = pg.evaluate("()=>[...document.querySelectorAll('#replay .rp4-cur, #replay .rp5-alvo, #replay .rp2-curva, #replay .rp2-mmarks')].map(e=>getComputedStyle(e).visibility)")
                    if not ctl or not all(ctl) or any(v != 'hidden' for v in ocult):
                        falhas.append(f'{nome}: controles ou camadas da linha do tempo ativos no Replay recusado: {ctl} {ocult}')
                    # equipes no erro: títulos e placares da partida anterior ocultos; mensagem amigável; motivo técnico preservado
                    eq_b = pg.evaluate(EQUIPES)
                    fechado_ok = eq_b['aberto'] is False and eq_b['det_vis'] is False
                    if eq_b['det'] is not None:
                        pg.click('#replay .rp2-erro summary')
                        pg.wait_for_timeout(100)
                    eq_b2 = pg.evaluate(EQUIPES)
                    pg.evaluate("()=>rpAtualiza(rpSt.el, rpSt)")   # novo desenho com o erro na tela (ex.: outra tabela terminou de carregar)
                    pg.wait_for_timeout(100)
                    if not pg.evaluate("()=>!!document.querySelector('#replay .rp2-erro details')?.open"):
                        falhas.append(f'{nome}: "Detalhes técnicos" fechou sozinho num novo desenho')
                    if not (eq_a['hAvis'] and eq_a['hBvis'] and eq_a['hA'] and eq_a['placar'][0]):
                        falhas.append(f'{nome}: equipes ausentes no Replay válido antes do erro: {eq_a}')
                    if not (not eq_b['hAvis'] and not eq_b['hBvis'] and eq_b['hA'] == '' and eq_b['hB'] == '' and eq_b['placar'] == ['', '', '', '']
                            and eq_b['erro'] == motivo and 'Não foi possível abrir o Replay da partida #1' in eq_b['titulo'] and motivo not in eq_b['titulo']
                            and fechado_ok and eq_b2['aberto'] and eq_b2['det_vis'] and 'Detalhes técnicos' in eq_b2['det']
                            and f'Replay indisponível para a partida #1: {motivo}.' in eq_b2['det']):
                        falhas.append(f'{nome}: equipes/mensagem no Replay recusado: {eq_b} | aberto: {eq_b2}')
                    c2 = replay_em(2, 1, 5)   # e de volta a uma partida válida: tudo reativado
                    if rotulos_antes and not pg.evaluate("()=>rpSt.gRot.selectAll('text').size()"):
                        falhas.append(f'{nome}: rótulos ausentes após recuperação')
                    eq_c = pg.evaluate(EQUIPES)   # recuperação: títulos e placar de novo, iguais aos de antes do erro
                    if not (eq_c['hAvis'] and eq_c['hBvis'] and eq_c['hA'] == eq_a['hA'] and eq_c['hB'] == eq_a['hB'] and eq_c['placar'] == eq_a['placar']
                            and eq_c['erro'] is None and eq_c['titulo'] is None):
                        falhas.append(f'{nome}: equipes depois da recuperação: {eq_c} (antes do erro: {eq_a})')
                    ctl2 = pg.evaluate("()=>[...document.querySelectorAll('#replay .rp2-play, #replay .rp2-range, #replay .rp15-salto')].map(b=>b.disabled)")
                    off = pg.evaluate("()=>document.querySelectorAll('#replay [data-erro-off]').length")
                    if not (c2['k'] == 2 and c2['idx'] and c2['caixa'] is None and c2['erro'] is None and c2['mapa'] == 'Dust2' and ctl2 and not any(ctl2) and off == 0):
                        falhas.append(f'{nome}: partida válida depois do erro: {c2} {ctl2}')
                    pg.evaluate("()=>SYNQ.irDestino('centralN')")
                # fantasmas: Rival 2 fica sem posição a partir de 8 s no R1 da partida 2; o fantasma volta depois de um erro e de uma troca simples
                with open(os.path.join(pasta, 'rp_2.json'), encoding='utf8') as fh:
                    rp2_orig = fh.read()

                def sem_pos(d):
                    for q in d['quadros']:
                        if q[0] == 1 and q[1] == 4:
                            q[5] = [x if i < 32 else None for i, x in enumerate(q[5])]
                            q[6] = [y if i < 32 else None for i, y in enumerate(q[6])]
                edita('rp_2.json', sem_pos)
                recarrega_pagina()            # o Replay já lido fica em cache na página
                FANT = "()=>({k:+rpSt.k, fant:document.querySelectorAll('#replay g.fant').length, viva:!!(rpSt.gFant&&rpSt.gFant.node().isConnected)})"
                fx = []
                for k_ in (2, 1, 2):          # rp_1 ainda recusado aqui (último caso do laço acima)
                    replay_em(k_, 1, 12)
                    fx.append(pg.evaluate(FANT))
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)
                recarrega_pagina()
                for k_ in (2, 1, 2):          # troca entre partidas válidas
                    replay_em(k_, 1, 12)
                    fx.append(pg.evaluate(FANT))
                if [x['fant'] for x in fx] != [1, 0, 1, 1, 0, 1] or not all(x['viva'] for x in fx if x['k'] == 2):
                    falhas.append(f'fantasmas depois de erro/troca: {fx}')
                with open(os.path.join(pasta, 'rp_2.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp2_orig)
                # equipes: "Você" e os aliados sob o nome do time foco nas duas metades (CT à esquerda, TR à direita)
                recarrega_pagina()
                eq = []
                for k_, r_, lado in ((1, 1, 'CT'), (1, 3, 'TR'), (2, 1, 'TR')):
                    pg.evaluate(f"()=>{{abMostrar('replay'); rpIrPara({r_}, 2, {k_}, true)}}")
                    pg.wait_for_timeout(700)
                    e = pg.evaluate("""()=>{const col=(c)=>c.closest('.rp2-col.l')?'L':'R'; const eu=document.querySelector('#replay .rp2-card.eu');
                        const foco=rpSt.D.meta.times?rpSt.D.meta.times.foco:'Seu time';
                        return {rl:document.querySelector('#replay .rp15-rl').textContent, eu:eu?col(eu):null, foco:rpSt.nL.textContent===foco?'L':rpSt.nR.textContent===foco?'R':null,
                          aliados:[...document.querySelectorAll('#replay .rp2-card')].filter(c=>/Aliado/.test(c.textContent)).map(col),
                          rivais:[...document.querySelectorAll('#replay .rp2-card')].filter(c=>/Rival/.test(c.textContent)).map(col)}}""")
                    lc = 'L' if lado == 'CT' else 'R'
                    if not (f'· {lado} ·' in e['rl'] and e['eu'] == lc and e['foco'] == lc and e['aliados'] == [lc, lc] and e['rivais'] and all(x != lc for x in e['rivais'])):
                        eq.append((k_, r_, lado, e))
                if eq:
                    falhas.append(f'equipes no Replay: {eq}')
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                # formato antigo (sem `quadros`, posições na tabela replay_frames): aceito nos dois lados e o round abre
                def antigo(d):
                    linhas = []
                    for r_, p_, tm, t0, dt, xs, ys, ws, hs, *_ in d.pop('quadros'):
                        linhas += [[r_, p_, tm, round(t0 + i * dt, 2), xs[i], ys[i], ws[i], hs[i]] for i in range(len(xs))]
                    d['tabelas']['replay_frames'] = {'c': ['r', 'p', 'tm', 't', 'x', 'y', 'yaw', 'hp'], 'v': linhas}
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)
                edita('rp_1.json', antigo)
                recarrega_pagina()
                D = pg.evaluate("()=>({tem:SYNQ.estado.dado.tem_replay, rounds:SYNQ.estado.dado.replay_rounds})")
                n_erros = len(erros)
                ant = replay_em(1, 3, 6)
                if not D['tem'] or D['rounds'] != [1, 2, 3, 4] or not (ant['k'] == 1 and ant['r'] == 3 and ant['idx'] and ant['caixa'] is None and ant['jogadores'] > 0) or len(erros) != n_erros:
                    falhas.append(f'formato antigo: Central {D}, Replay {ant}, erros {erros[n_erros:][:2]}')
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)

                # sem a linha do round em rounds_deb (como nas demos profissionais): o plant vem dos eventos do Replay em
                # TODOS os lugares — relógio grande, killfeed (inclusive depois do onda13), marcadores e lista de eventos
                def sem_linha_r1(d):
                    R = d['rounds_deb']
                    R['v'] = [v for v in R['v'] if v[R['c'].index('r')] != 1]

                def plant_e_kill(d):
                    E = d['tabelas']['replay_eventos']
                    for kw in (dict(r=1, t=40.0, tipo='plant', x=500, y=500, ox='', oy='', a='Rival 1', v=''),
                               dict(r=1, t=50.0, tipo='kill', x=520, y=520, ox=530, oy=530, a='Aliado 2', v='Rival 2')):
                        E['v'].append([kw.get(c_, '') for c_ in E['c']])
                with open(os.path.join(pasta, 'deb_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(deb_orig)
                edita('deb_1.json', sem_linha_r1)
                edita('rp_1.json', plant_e_kill)
                recarrega_pagina()
                replay_em(1, 1, 52)
                pg.evaluate("()=>{rpSt.t=52; rpSt.render()}")
                pg.wait_for_timeout(400)   # o onda13 reescreve o killfeed no quadro seguinte
                pg.evaluate("()=>{rpSt.render()}")
                pg.wait_for_timeout(200)
                sl = pg.evaluate("""()=>({grande:document.querySelector('#replay .rp2-clock-t').textContent,
                    killfeed:[...document.querySelectorAll('#replay .rp2-kt')].map(e=>e.textContent),
                    marcas:[...document.querySelectorAll('#replay .tl-mk')].map(m=>m.title).join(' | '),
                    lista:[...document.querySelectorAll('#replay .rp15-et')].map(e=>e.textContent).join(' | '),
                    ctx:JSON.stringify(csRelogioCtx(1,1))})""")
                if sl['grande'] != 'plant +0:12' or 'plant +0:10' not in sl['killfeed'] or 'plant +0:10' not in sl['marcas'] or '"registrado"' not in sl['ctx']:
                    falhas.append(f'sem linha do round em rounds_deb: {sl}')
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                with open(os.path.join(pasta, 'deb_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(deb_orig)
                with open(os.path.join(pasta, 'rp_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(rp_orig)

                # plant = −1 num round terminado por bomb_defused: horário incerto, relógio decorrido nas duas telas
                def plant_negativo(d):
                    R = d['rounds_deb']
                    R['v'][0][R['c'].index('plant')] = -1
                edita('deb_1.json', plant_negativo)
                recarrega_pagina()
                c = pg.evaluate("()=>{const a=SYNQ.estado.dado.rounds[0]; return {estado:a.plant.estado, motivo:a.motivo, txt:SYNQ.relogio(2,a).txt, rel:SYNQ.relogio(45,a).relogio}}")
                rp = replay_em(1, 1, 2)
                pg.evaluate("()=>{rpSt.t=2; rpSt.render()}")
                g2 = pg.evaluate("()=>document.querySelector('#replay .rp2-clock-t').textContent")
                pg.evaluate("()=>{rpSt.t=45; rpSt.render()}")
                g45 = pg.evaluate("()=>document.querySelector('#replay .rp2-clock-t').textContent")
                if c['estado'] != 'incerto' or 'plant' in c['txt'] or c['rel'] != '0:45' or 'plant' in g2 or g2 != '0:02' or g45 != '0:45' or not rp['idx']:
                    falhas.append(f'plant −1: Central {c}, Replay aos 2 s {g2!r}, aos 45 s {g45!r}')
                pg.evaluate("()=>SYNQ.irDestino('centralN')")
                with open(os.path.join(pasta, 'deb_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(deb_orig)

                # time_ran_out sem round identificado: não valida a duração; inválido + válido: só o válido conta
                def rounds_extra(*linhas):
                    def f(d):
                        R = d['rounds_deb']
                        for r_, mot, fim in linhas:
                            if isinstance(r_, int) and r_ <= 4:
                                v = next(v for v in R['v'] if v[R['c'].index('r')] == r_)
                                v[R['c'].index('motivo')] = mot
                                v[R['c'].index('t_fim')] = fim
                            else:
                                R['v'].append([1 if c_ == 'partida' else dict(r=r_, lado='CT', ganhou=True, motivo=mot, t_fim=fim, plant='').get(c_, '') for c_ in R['c']])
                    return f

                for rotulo, linhas, esperado, t_, tela in (("'?' sozinho", (('?', 'time_ran_out', 115.0),), None, 15, '0:15'),
                                                         ("'?' com 100 s + R3 válido", (('?', 'time_ran_out', 100.0), (3, 'time_ran_out', 115.0)), 115.0, 15, '1:40'),
                                                         ('115,00 + 115,01', ((3, 'time_ran_out', 115.0), (2, 'time_ran_out', 115.01)), 115.01, 15, '1:41')):
                    with open(os.path.join(pasta, 'deb_1.json'), 'w', encoding='utf8') as fh:
                        fh.write(deb_orig)
                    edita('deb_1.json', rounds_extra(*linhas))
                    recarrega_pagina()
                    srv = pg.evaluate("()=>SYNQ.estado.dado.relogio.oficial.round_s")
                    cli = pg.evaluate("()=>csDuracaoRound(1)")
                    cen = pg.evaluate(f"()=>SYNQ.relogio({t_}, SYNQ.estado.dado.rounds.find(a=>a.r===4)).relogio")
                    replay_em(1, 4, t_)
                    pg.evaluate(f"()=>{{rpSt.t={t_}; rpSt.render()}}")
                    gr = pg.evaluate("()=>document.querySelector('#replay .rp2-clock-t').textContent")
                    if srv != esperado or cli != esperado or cen != tela or gr != tela:
                        falhas.append(f'duração ({rotulo}): servidor {srv}, navegador {cli}, Central {cen!r}, Replay {gr!r}; esperado {esperado} e {tela!r}')
                    pg.evaluate("()=>SYNQ.irDestino('centralN')")
                with open(os.path.join(pasta, 'deb_1.json'), 'w', encoding='utf8') as fh:
                    fh.write(deb_orig)
                recarrega_pagina()
                # --- navegação anterior (opção de retorno) e preferência mantida
                pg.click('.synq-nav .synq-modo')
                if not pg.evaluate("()=>document.querySelector('.synq-nav').hidden && !document.querySelector('.hud-lista').hidden"):
                    falhas.append('não voltou à navegação anterior')
                confere_modo(pg, 'anterior', falhas)
                pg.set_viewport_size({'width': 1366, 'height': 768})
                pg.reload()
                pg.wait_for_timeout(3000)
                if not pg.evaluate("()=>document.querySelector('.synq-nav').hidden && localStorage.getItem('cs-aba')!=='synq'"):
                    falhas.append('preferência pela navegação anterior não foi mantida')
                confere_modo(pg, 'anterior', falhas)
                pg.set_viewport_size({'width': 1366, 'height': 768})
                pg.click('.hud-lista .synq-modo2')
                pg.wait_for_timeout(500)
                if not pg.evaluate("()=>!document.querySelector('.synq-nav').hidden && localStorage.getItem('cs-aba')==='synq'"):
                    falhas.append('não voltou à navegação SYNQ')
                confere_modo(pg, 'synq', falhas)
                pg.set_viewport_size({'width': 1366, 'height': 768})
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
    for a in avisos:
        print('AVISO', a)
    for f in falhas:
        print('FALHA', f)
    assert not falhas
    print('SYNQ na tela: 21 destinos x 5 larguras (só a área ativa, avisos, sem lacuna), menu do celular, Central em 10 larguras x 2 fontes, placar por jogador, '
          'Replay com recuo de 5 s e volta, relógio igual ao do Replay, faixa de rounds, rounds de Situações sob demanda, eventos simultâneos, sem posição, nome repetido, '
          'respostas fora de ordem e foco nos filtros, plant sem linha em rounds_deb em todo o Replay, arquivos recusados iguais no servidor e no player (sem restos nem controles ativos da partida anterior), formato antigo aberto no player, plant −1, duração sem round e 115,00/115,01 nas duas telas, relógio grande, killfeed e Central no mesmo instante (regressivo, plant, incerto, pós-fim), Replay ausente, vazio e parcial (atalhos desativados por round), lance aos 2/5/7 s no player, modos com visibilidade real e Tab, navegação anterior e escala 125%/150% OK')


if __name__ == '__main__':
    main()
