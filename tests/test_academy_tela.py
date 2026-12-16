"""IGL Academy na tela: dois perfis com replays SINTÉTICOS de mesmo começo e futuros diferentes.

Antes da resposta, o que o componente de treino mostra (texto visível, dicas/tooltips, alternativas, desenho do radar)
e o que ele recebeu pela rede têm de ser idênticos nos dois perfis. Também confere teclado, larguras 1920/1400/420,
recarregar a página, voltar, trocar de exercício e histórico. Cada perfil roda num servidor separado (processo próprio).
"""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
sys.path.insert(0, RAIZ)
import test_academy as T  # noqa: E402


def porta_livre():
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    p = s.getsockname()[1]
    s.close()
    return p


def monta_perfil(base, deb, rp):
    pasta = os.path.join(base, 'AnalisadorCS2')
    os.makedirs(os.path.join(pasta, 'rp'), exist_ok=True)
    json.dump(deb, open(os.path.join(pasta, 'rp', 'deb_1.json'), 'w'))
    json.dump(rp, open(os.path.join(pasta, 'rp', 'rp_1.json'), 'w'))
    from app.versao import DEB
    linha = dict(partida=1, mapa='Mirage', radar='de_mirage', placar='13-9', rounds=1, resultado='Vitória', data='01/01', ano=2026, ts=1767225600,
                 times={'Time A': T.MEU, 'Time B': T.ADV}, foco='Time A', adv='Time B', titulo='Time A x Time B', arquivo='teste.dem')
    json.dump({'demos': {'sintetica-1': dict(k=1, pro=False, motor=1, estado='ok', deb=DEB, linha=linha)}}, open(os.path.join(pasta, 'indice.json'), 'w'))
    os.makedirs(os.path.join(base, 'demos'), exist_ok=True)
    json.dump({'steam_id': '76561190000000001', 'pasta_demos': os.path.join(base, 'demos')}, open(os.path.join(pasta, 'config.json'), 'w'))
    return pasta


def sobe(base, porta):
    env = dict(os.environ, LOCALAPPDATA=base, HOME=os.path.join(base, 'home'))
    os.makedirs(env['HOME'], exist_ok=True)
    cod = f"import sys,time; sys.path.insert(0,{RAIZ!r}); from app import servidor; servidor.iniciar({porta}); time.sleep(3600)"
    p = subprocess.Popen([sys.executable, '-c', cod], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            socket.create_connection(('127.0.0.1', porta), timeout=0.2).close()
            return p
        except OSError:
            time.sleep(0.1)
    raise RuntimeError('servidor não subiu')


def abre_exercicio(pg, base_url):
    pg.goto(base_url + '/')
    pg.wait_for_timeout(2500)
    pg.evaluate("abMostrar('igl')")
    pg.wait_for_timeout(1500)
    pg.evaluate("()=>{const b=[...document.querySelectorAll('.igl-ni')].find(x=>x.textContent.trim()==='Treinar'); b.click()}")
    pg.wait_for_timeout(1200)
    pg.select_option('#ac-sel-k', '1')
    pg.wait_for_timeout(300)
    pg.select_option('#ac-sel-r', '1')
    pg.wait_for_timeout(800)
    pg.fill('#ac-sel-rel', '1:25')
    pg.click('.ac-b:has-text("Começar neste relógio")')
    comecar(pg)


def comecar(pg):
    """Preparação (exercício com tempo ou celular): nada da situação aparece; "Começar" libera o exercício."""
    pg.wait_for_selector('#ac-im .ac-ops, #ac-im .aci-prep', timeout=10000)
    if pg.query_selector('#ac-im .aci-prep'):
        vaz = pg.evaluate("()=>!document.querySelector('#ac-im .aci-radar, #ac-im .csj, #ac-im .ac-op, #ac-im .aci-relt')")
        if not vaz:
            raise AssertionError('a preparação mostra parte da situação')
        pg.click('#aci-comecar')
    pg.wait_for_selector('#ac-im .ac-ops', timeout=10000)
    # o relógio só começa quando radar, dados e alternativas estão prontos; até lá as opções ficam desativadas
    pg.wait_for_function("()=>{const r=document.querySelector('#ac-im input[name=\"ac-op\"]'); return r && !r.disabled}", timeout=10000)
    pg.wait_for_timeout(300)


def captura(pg):
    return pg.evaluate("""()=>{const r=document.querySelector('#ac-im');
      const tit=[...r.querySelectorAll('[title],title,[aria-label]')].map(e=>(e.getAttribute('title')||'')+'|'+(e.getAttribute('aria-label')||'')+'|'+(e.tagName==='title'?e.textContent:''));
      return {texto:r.innerText, dicas:tit, radar:r.querySelector('.ac-svg').innerHTML, opcoes:[...r.querySelectorAll('.ac-op')].map(e=>e.innerText)};}""")


def main():
    from playwright.sync_api import sync_playwright
    deb, rp = T.base()
    deb2, rp2 = T.futuro_diferente(deb, rp)
    falhas = []
    with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
        monta_perfil(a, deb, rp)
        monta_perfil(b, deb2, rp2)
        pa, pb = porta_livre(), porta_livre()
        sa, sb = sobe(a, pa), sobe(b, pb)
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                caps, redes = [], []
                for porta in (pa, pb):
                    pg = nav.new_page(viewport={'width': 1920, 'height': 1080})
                    erros = []
                    pg.on('pageerror', lambda e: erros.append(str(e)))
                    rede = []
                    pg.on('response', lambda r: rede.append((r.url.split('/api/igl/')[1].split('?')[0], r)) if '/api/igl/academy' in r.url else None)
                    abre_exercicio(pg, f'http://127.0.0.1:{porta}')
                    caps.append(captura(pg))
                    corpo = {}
                    for rota, resp in rede:
                        try:
                            j = resp.json()
                        except Exception:
                            j = None
                        if isinstance(j, dict):
                            for k in ('id', 'criada', 'decorrido_s', 'carregamento_ms'):
                                j.pop(k, None)
                        corpo.setdefault(rota, []).append(j)
                    redes.append(corpo)
                    if erros:
                        falhas.append(f'erro na tela: {erros[:2]}')
                    pg.close()
                for k in ('texto', 'dicas', 'radar', 'opcoes'):
                    if caps[0][k] != caps[1][k]:
                        falhas.append(f'antes da resposta, "{k}" depende do futuro')
                for rota in sorted(set(redes[0]) | set(redes[1])):
                    if json.dumps(redes[0].get(rota), sort_keys=True) != json.dumps(redes[1].get(rota), sort_keys=True):
                        falhas.append(f'antes da resposta, os dados de {rota} dependem do futuro')
                if set(redes[0]) - {'academy/partidas', 'academy/iniciar', 'academy2/opcoes', 'academy2/evolucao', 'academy/pronto'}:
                    falhas.append(f'chamadas inesperadas antes da resposta: {sorted(redes[0])}')
                for proibido in ('m1', 'a3', '13-9', 'Vitória'):
                    if proibido in caps[0]['texto']:
                        falhas.append(f'texto visível revela "{proibido}" antes da resposta')
                # fluxo completo nas três larguras
                for larg, alt in ((1920, 1080), (1366, 768), (1400, 1050), (420, 900), (360, 740)):
                    pg = nav.new_page(viewport={'width': larg, 'height': alt})
                    erros = []
                    pg.on('pageerror', lambda e: erros.append(str(e)))
                    abre_exercicio(pg, f'http://127.0.0.1:{pa}')
                    pg.focus('input[name="ac-op"] >> nth=0')
                    pg.keyboard.press('2')
                    if not pg.evaluate("()=>document.querySelectorAll('input[name=\"ac-op\"]')[1].checked"):
                        falhas.append(f'[{larg}] tecla 2 não escolheu a alternativa')
                    # modo imersivo: nada do programa por baixo fica acessível; no desktop o essencial cabe na janela
                    if not pg.evaluate("()=>document.body.classList.contains('ac-imersivo') && [...document.querySelectorAll('body > *')].filter(n=>n.id!=='ac-im' && n.id!=='cs-balao' && !n.inert && n.offsetParent!==null).length===0"):
                        falhas.append(f'[{larg}] modo imersivo não isolou o resto do programa')
                    if larg >= 1000:
                        fora = pg.evaluate("""()=>['.aci-radar','#ac-confirma','.aci-top','.aci-bot','.ac-op'].filter(q=>{const e=document.querySelector('#ac-im '+q); if(!e) return true; const r=e.getBoundingClientRect(); return r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1||r.width<2})""")
                        if fora:
                            falhas.append(f'[{larg}x{alt}] fora da área visível: {fora}')
                        lado = pg.evaluate("()=>document.querySelector('#ac-im .aci-radar').getBoundingClientRect().width")
                        if larg == 1920 and lado < 800:
                            falhas.append(f'[1920] radar pequeno: {lado}')
                    if pg.evaluate("()=>document.querySelector('#ac-im').scrollWidth > innerWidth + 1"):
                        falhas.append(f'[{larg}] rolagem horizontal no exercício')
                    # Esc sai e guarda a tentativa; "Voltar ao exercício" reabre
                    pg.keyboard.press('Escape')
                    pg.wait_for_timeout(400)
                    if pg.evaluate("()=>!!document.querySelector('#ac-im') || !document.querySelector('.acx-andamento')"):
                        falhas.append(f'[{larg}] Esc não saiu do exercício guardando a tentativa')
                    pg.click('.acx-andamento .ac-b:has-text("Voltar ao exercício")')
                    pg.wait_for_selector('#ac-im .ac-ops', timeout=5000)
                    if not pg.evaluate("()=>document.querySelectorAll('#ac-im input[type=radio]')[1].checked"):
                        falhas.append(f'[{larg}] a escolha em andamento se perdeu ao sair e voltar')
                    pg.fill('#ac-im .ac-just textarea', 'justificativa de teste')
                    pg.keyboard.press('Control+Enter')
                    pg.wait_for_selector('#ac-im .ac-abas', timeout=8000)
                    # revelação em 4 áreas, cada uma com as suas seções
                    AREAS = {'Decisão': ('Minha decisão', 'Informações disponíveis', 'Confiança', 'Justificativa'),
                             'Execução real': ('Consequências imediatas', 'Novas informações', 'Sequência histórica', 'Resultado'),
                             'Análise': ('Evidências', 'Alternativas', 'Limitações', 'Comparações objetivas', 'Coach'),
                             'Aprendizado': ('Reflexão', 'Anotações', 'Revisões', 'Histórico de aprendizagem')}
                    for area, subs in AREAS.items():
                        pg.click(f'#ac-im .ac-abas .ac-b:has-text("{area}")')
                        pg.wait_for_timeout(120)
                        for secao in subs:
                            pg.click(f'#ac-im .aci-sub .aci-sb:text-is("{secao}")')
                            pg.wait_for_timeout(200)
                            if pg.evaluate("()=>!document.querySelector('#ac-im .aci-revc') || document.querySelector('#ac-im .aci-revc').innerText.trim().length<5"):
                                falhas.append(f'[{larg}] seção vazia: {area} › {secao}')
                    # tabela comparativa com períodos
                    pg.click('#ac-im .ac-abas .ac-b:has-text("Execução real")')
                    pg.click('#ac-im .aci-sub .aci-sb:text-is("Consequências imediatas")')
                    pg.wait_for_timeout(150)
                    if pg.evaluate("()=>document.querySelectorAll('#ac-im .aci-revc .aci-tab tr').length") < 8:
                        falhas.append(f'[{larg}] tabela comparativa incompleta')
                    # continuação histórica dentro do Academy: carrega, toca, passa quadro e troca a perspectiva
                    pg.click('#ac-im .aci-b:has-text("Assistir a continuação")')
                    pg.wait_for_selector('#ac-im .aci-sl2', timeout=8000)
                    pg.click('#ac-im .aci-b[aria-label="Próximo quadro"]')
                    pg.wait_for_timeout(150)
                    if 'continuação +' not in pg.evaluate("()=>document.querySelector('#ac-im').innerText"):
                        falhas.append(f'[{larg}] o quadro da continuação não apareceu')
                    pg.select_option('#ac-im select[aria-label="Perspectiva"]', 'espectador')
                    pg.wait_for_timeout(500)
                    if 'visão do espectador' not in pg.evaluate("()=>document.querySelector('#ac-im').innerText").lower():
                        falhas.append(f'[{larg}] a visão do espectador não trocou')
                    # regressão: o killfeed do painel acompanha o quadro (antes + depois do corte), em avanço, fim, retrocesso,
                    # reinício e troca de perspectiva — nunca "Nenhum abate" com jogadores já eliminados
                    FEED = """()=>{const S=IGLAcademy.estado; const C=S.pl.cont[S.pl.persp]; const q=C.quadros[S.pl.i];
                      const h=[...document.querySelectorAll('#ac-im .aci-feed b')].map(b=>b.textContent); const n=q.n_abates;
                      const esperado = n ? `Abates até aqui (${n})` : 'Nenhum abate até aqui';
                      // todos os abates listados (nenhum corte), na ordem do servidor, inclusive os anteriores ao corte
                      const lis=[...document.querySelectorAll('#ac-im .aci-esq .aci-feed-l li:not(.aci-feed-sep)')].map(l=>l.textContent);
                      const exp=C.abates.slice(0,n).map(x=>`${x.relogio} · ${x.matador} → ${x.vitima}${x.troca?' (troca)':''}`);
                      const antes=C.abates.slice(0,n).filter(x=>x.t_rel<0).length;
                      return {ok: h.length>0 && h.every(t=>t===esperado) && JSON.stringify(lis)===JSON.stringify(exp), h, esperado, lis:lis.length, antes,
                              mortos: 10-q.vivos[0]-q.vivos[1], n}}"""
                    def confere_feed(onde):
                        r = pg.evaluate(FEED)
                        if not r['ok'] or r['n'] != r['mortos']:
                            falhas.append(f'[{larg}] killfeed errado ({onde}): {r}')
                    confere_feed('início da continuação')
                    if pg.evaluate(FEED)['antes'] < 1:
                        falhas.append(f'[{larg}] abates anteriores ao corte não aparecem na continuação')
                    pg.evaluate("()=>{const s=document.querySelector('#ac-im .aci-sl2'); s.value=s.max; s.dispatchEvent(new Event('input'))}")
                    pg.wait_for_timeout(200)
                    confere_feed('fim do round')
                    pg.click('#ac-im .aci-b[aria-label="Quadro anterior"]')
                    pg.wait_for_timeout(150)
                    confere_feed('retrocesso')
                    pg.select_option('#ac-im select[aria-label="Perspectiva"]', 'time')
                    pg.wait_for_timeout(500)
                    confere_feed('troca para visão do time')
                    pg.select_option('#ac-im select[aria-label="Período"]', index=3)
                    pg.wait_for_timeout(150)
                    confere_feed('período escolhido')
                    pg.click('#ac-im .aci-b[aria-label="Voltar ao instante da decisão"]')
                    pg.wait_for_timeout(150)
                    confere_feed('reinício')
                    pg.click('#ac-im .ac-abas .ac-b.fav')
                    pg.wait_for_timeout(300)
                    pg.reload()
                    pg.wait_for_timeout(2500)
                    pg.evaluate("abMostrar('igl')")
                    pg.wait_for_timeout(1500)
                    pg.evaluate("()=>{const b=[...document.querySelectorAll('.igl-ni')].find(x=>x.textContent.trim()==='Treinar'); b.click()}")
                    pg.wait_for_timeout(1500)
                    if not pg.evaluate("()=>!!document.querySelector('#ac-im .ac-abas .fav.on')"):
                        falhas.append(f'[{larg}] depois de recarregar, a tentativa favoritada não voltou')
                    pg.click('#ac-im .ac-b:has-text("Escolher outro momento")')
                    pg.wait_for_timeout(600)
                    if not pg.evaluate("()=>!!document.querySelector('.ac-cards')"):
                        falhas.append(f'[{larg}] voltar para a escolha não funcionou')
                    pg.evaluate("()=>{const b=[...document.querySelectorAll('.igl-ni')].find(x=>x.textContent.includes('Histórico de treinos')); b.click()}")
                    pg.wait_for_timeout(1200)
                    if pg.evaluate("()=>document.querySelectorAll('.ac-hist tr').length") < 2:
                        falhas.append(f'[{larg}] histórico vazio')
                    larga = pg.evaluate("()=>{const r=document.querySelector('#igl-app'); return r.scrollWidth > r.clientWidth + 2 ? [...r.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right > window.innerWidth + 2).slice(0,3).map(e=>e.className||e.tagName) : null}")
                    if larga:
                        falhas.append(f'[{larg}] o IGL ficou mais largo que a janela: {larga}')
                    if erros:
                        falhas.append(f'[{larg}] erro na tela: {erros[:2]}')
                    pg.close()
                nav.close()
        finally:
            sa.kill()
            sb.kill()
    for f in falhas:
        print('FALHA', f)
    assert not falhas
    print('Academy na tela: conteúdo e rede iguais com futuros diferentes; teclado, recarregar, voltar e histórico em 1920x1080/1366x768/1400/420/360 OK; modo imersivo isolado, Esc e retomada OK')


if __name__ == '__main__':
    main()
