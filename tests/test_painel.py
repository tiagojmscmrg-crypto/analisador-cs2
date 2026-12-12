"""Teste de fumaça do painel: instala a partida de exemplo numa pasta temporária, sobe o servidor,
confere os dados principais e abre todas as abas num navegador sem janela, falhando se a tela der erro.

Uso: python tests/test_painel.py
"""
import json
import os
import sys
import tempfile
import threading
import urllib.request

AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, AQUI)
os.environ['LOCALAPPDATA'] = tempfile.mkdtemp(prefix='acs2_')

from app import analisador, config, servidor  # noqa: E402

DADOS = ['partidas', 'notas', 'lances', 'rounds_deb', 'placar', 'kills_all', 'gran_efeito', 'mira_jogadores', 'mortes_causa',
         'economia', 'nota_rounds', 'lineups', 'duelos', 'neblina', 'corpo', 'spray', 'rounds_busca', 'trilhas', 'oportunidades',
         'reacao', 'situacoes', 'quando', 'mortes_treino', 'decisoes', 'treino', 'rp_9001', 'trilhas_pro', 'faceit', 'rt_9001_3', 'leitura', 'quiz_eco', 'relogio', 'jogadas_rank']


def main():
    config.salvar({'steam_id': '76561190000000001', 'pasta_demos': '', 'pasta_pro': ''})
    analisador.instalar_exemplo()
    srv, porta = servidor.iniciar(0)
    base = f'http://127.0.0.1:{porta}'
    falhas = []
    for n in DADOS:
        try:
            with urllib.request.urlopen(f'{base}/api/dados/{n}', timeout=60) as r:
                d = json.loads(r.read())
                if d is None or (isinstance(d, list) and n in ('partidas', 'lances', 'rounds_deb', 'placar', 'kills_all', 'rounds_busca', 'trilhas') and not d):
                    falhas.append(f'dados {n}: vazio')
        except Exception as e:
            falhas.append(f'dados {n}: {e}')
    print('dados conferidos:', len(DADOS), 'falhas:', len(falhas))

    from playwright.sync_api import sync_playwright
    erros = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for larg in (1400, 420):
            pg = b.new_page(viewport={'width': larg, 'height': 1000})
            pg.on('pageerror', lambda e: erros.append(f'[{larg}px] {e}'))
            pg.goto(base + '/')
            pg.wait_for_timeout(4000)
            abas = pg.evaluate("()=>[...document.querySelectorAll('.abas button[data-para]')].map(b=>b.dataset.para)")
            for a in abas:
                pg.evaluate(f"()=>abMostrar('{a}')")
                pg.wait_for_timeout(1500)
                pg.evaluate("()=>window.scrollTo(0, document.body.scrollHeight)")
                pg.wait_for_timeout(300)
            pg.evaluate("()=>abMostrar('replay')")
            pg.wait_for_timeout(3000)
            if not pg.evaluate("()=>!!(window.rpSt && rpSt.idx && rpSt.idx.size)"):
                falhas.append(f'[{larg}px] o replay não carregou a partida de exemplo')
            # nível 3 (tela): A/B por marco a partir do momento do replay, nas duas larguras
            pg.evaluate("()=>{const u=(dash.data(`rt_${rpSt.k}_1`).data||{}).util||[]; const f=u.find(x=>x.tipo==='flash')||u[0]; rpIrPara(1, f?f.t:5, rpSt.k, true)}")
            pg.wait_for_timeout(2500)
            pg.evaluate("()=>{const b=[...document.querySelectorAll('#ab-marcos button')].find(x=>x.textContent.includes('como A')); b && b.click()}")
            pg.wait_for_timeout(2500)
            if not pg.evaluate("()=>!!document.querySelector('#ab-marcos .abm-marco, #ab-marcos .abm-erro')"):
                falhas.append(f'[{larg}px] a comparação A/B por marco não montou o lado A')
            # O que cada granada causou (aba Utilitárias)
            pg.evaluate("()=>abMostrar('util')")
            pg.wait_for_timeout(1500)
            if not pg.evaluate("()=>!!document.querySelector('#efeito-gran .eg-stats, #efeito-gran .eg-lista')"):
                falhas.append(f'[{larg}px] a seção "O que cada granada causou" não montou')
            # IGL — Central estratégica: visão geral, grade 5x5 e gaveta de evidências
            pg.evaluate("()=>abMostrar('igl')")
            pg.wait_for_timeout(2500)
            if not pg.evaluate("()=>!!document.querySelector('#igl-app .igl-m')"):
                falhas.append(f'[{larg}px] a Central estratégica (IGL) não montou')
            if pg.evaluate("()=>{const g=document.querySelector('.igl-gaveta'); return !!(g && g.offsetWidth)}"):
                falhas.append(f'[{larg}px] a gaveta de evidências do IGL aparece aberta sem clique')
            pg.evaluate("()=>{const b=[...document.querySelectorAll('#igl-app button')].find(x=>x.textContent.includes('Situações numéricas')); b && b.click()}")
            pg.wait_for_timeout(1500)
            if not pg.evaluate("()=>document.querySelectorAll('#igl-app button.igl-gc').length===25"):
                falhas.append(f'[{larg}px] a grade 5x5 do IGL não tem 25 células')
            for tela_, sel_ in (('Vantagens e desvantagens', '#igl-app .igl-m'), ('Trades e jogo coletivo', '#igl-app .igl-barras'), ('Economia', '#igl-app .igl-grade.eco'),
                                ('Configurações do IGL', '#igl-app .igl-fs'), ('Biblioteca de estratégias', '#igl-app .pb-acoes'), ('Funções dos jogadores', '#igl-app .pb, #igl-app .igl-nota')):
                pg.evaluate(f"()=>{{const b=[...document.querySelectorAll('#igl-app .igl-ni')].find(x=>x.textContent.includes('{tela_}')); b && b.click()}}")
                pg.wait_for_timeout(1800)
                if not pg.evaluate(f"()=>!!document.querySelector('{sel_}')"):
                    falhas.append(f'[{larg}px] IGL: a tela "{tela_}" não montou')
            # Academy: tela inicial e backup completo com o bloco do IGL
            for tela_, sel_ in (('Regiões do mapa', '#igl-app .mp-svg'), ('Controle de mapa', '#igl-app .mp .igl-filtros'), ('Mapas de calor', '#igl-app .mp .igl-filtros'),
                                ('Padrões e previsibilidade', '#igl-app .mp .mp-fer'), ('Ritmo e sincronização', '#igl-app .mp .igl-filtros'),
                                ('Memória tática', '#igl-app .ac-apres'), ('Evolução', '#igl-app .ac'), ('Aprendizados e revisões', '#igl-app .ac')):
                pg.evaluate(f"()=>{{const b=[...document.querySelectorAll('#igl-app .igl-ni')].find(x=>x.textContent.trim()==='{tela_}'); b && b.click()}}")
                pg.wait_for_timeout(1800)
                if not pg.evaluate(f"()=>!!document.querySelector('{sel_}')"):
                    falhas.append(f'[{larg}px] IGL: a tela "{tela_}" não montou')
            pg.evaluate("()=>{const b=[...document.querySelectorAll('#igl-app .igl-ni')].find(x=>x.textContent.trim()==='Treinar'); b && b.click()}")
            pg.wait_for_timeout(1800)
            if not pg.evaluate("()=>!!document.querySelector('#igl-app .ac-cards')"):
                falhas.append(f'[{larg}px] IGL: a tela do Academy não montou')
            if not pg.evaluate("()=>window.csMeusDados.carregaMapa().then(()=>window.csMeusDados.montaCompleto()).then(b=>!!(b.igl && Array.isArray(b.igl.estrategias)))"):
                falhas.append(f'[{larg}px] o backup de Meus dados não trouxe o bloco do IGL')
            # Meus dados e "Como foi calculado?" na nota
            pg.evaluate("()=>abMostrar('config')")
            pg.wait_for_timeout(800)
            if not pg.evaluate("()=>!!document.querySelector('#meus-dados .md-prim')"):
                falhas.append(f'[{larg}px] Meus dados não apareceu nas Configurações')
            pg.close()
        b.close()
    srv.shutdown()
    falhas += [f'erro na tela: {e}' for e in erros]
    for f in falhas:
        print('FALHA', f)
    print('TESTE OK' if not falhas else f'{len(falhas)} falha(s)')
    sys.exit(1 if falhas else 0)


if __name__ == '__main__':
    threading.excepthook = lambda a: print('thread:', a.exc_value)
    main()
