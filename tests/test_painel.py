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
