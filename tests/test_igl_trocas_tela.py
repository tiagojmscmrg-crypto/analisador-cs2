"""P2 etapa 7.2 na tela: IGL › Trades e jogo coletivo e a Visão geral (perfil SINTÉTICO, servidor real, Chromium).

Três rounds: camadas divergentes (A1 houve na fonte e vingada sem par no placar; A3 vingada sem par na fonte e trocada
no placar), troca póstuma da própria vítima e um round com lacuna (a nota prova um abate ausente do registro). A tela
mostra a leitura tática e os indicadores históricos em blocos separados, as categorias com as evidências (que abrem no
Replay) e nunca apresenta a falta de informação como falta de troca."""
import os
import sys
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
sys.path.insert(0, RAIZ)
import kast_fixture as KF  # noqa: E402
from test_academy_tela import porta_livre, sobe  # noqa: E402

K = [dict(r=1, t=10.0, tick=100, a='B', v='A1'), dict(r=1, t=10.0, tick=99, a='B', v='A3'), dict(r=1, t=12.0, tick=101, a='A2', v='B'),
     dict(r=2, t=10.0, tick=1100, a='B', v='A1'), dict(r=2, t=11.0, tick=1110, a='A1', v='B', arma='hegrenade'),
     dict(r=3, t=10.0, tick=2100, a='B', v='A1'), dict(r=3, t=11.0, tick=2110, a='B', v='A3'), dict(r=3, t=12.0, tick=2120, a='A2', v='B')]


def deb():
    pl = KF.jogadores(('A1', 'A2', 'A3'), ('B', 'R2'), rounds=3)
    nota = [dict(partida=1, round=r, steamid=p['steamid'], nome=p['nome'], eu=p['eu'], detalhe='', kills=1 if (r == 3 and p['nome'] == 'R2') else 0, morreu=False)
            for r in (1, 2, 3) for p in pl]
    return dict(placar=pl, kills_all=[dict(partida=1, valida=True, **x) for x in K], nota_rounds=nota,
                rounds_deb=[dict(partida=1, r=r, lado='CT', ganhou=True, venc='CT', motivo='ct_killed') for r in (1, 2, 3)])


def main():
    from playwright.sync_api import sync_playwright
    falhas = []
    with tempfile.TemporaryDirectory() as b:
        import json
        pasta = KF.perfil(b, [dict(k=1, deb=deb(), linha=dict(rounds=3, times={'Time A': ['A1', 'A2', 'A3'], 'Time B': ['B', 'R2']}, foco='Time A',
                                                                adv='Time B', titulo='Time A x Time B', arquivo='teste.dem'))])
        os.makedirs(os.path.join(b, 'demos'), exist_ok=True)
        json.dump({'steam_id': KF.sid(1), 'pasta_demos': os.path.join(b, 'demos')}, open(os.path.join(pasta, 'config.json'), 'w'))
        porta = porta_livre()
        sv = sobe(b, porta)
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                pg = nav.new_page(viewport={'width': 1600, 'height': 1000})
                erros = []
                pg.on('pageerror', lambda e: erros.append(str(e)))
                pg.goto(f'http://127.0.0.1:{porta}/')
                pg.wait_for_timeout(2500)
                pg.evaluate("abMostrar('igl')")
                pg.wait_for_timeout(2500)
                vis = pg.evaluate("()=>document.querySelector('#igl, .igl')?.innerText||document.body.innerText")
                if 'Mortes do seu time com troca comprovada' not in vis:
                    falhas.append('visão geral sem a leitura tática das trocas')
                pg.evaluate("()=>{const b=[...document.querySelectorAll('.igl-ni')].find(x=>x.textContent.trim()==='Trades e jogo coletivo'); b.click()}")
                pg.wait_for_timeout(1500)
                tx = pg.evaluate("()=>document.body.innerText")
                for c in ('Trocas: leitura tática (o que a fonte comprova)', 'Trocas: indicadores históricos (regra estatística do placar)',
                          'Mortes do seu time trocadas por colega vivo (apoio tático)', 'Troca póstuma da própria vítima',
                          'Vingadas sem par: houve resposta', 'Troca desconhecida: o registro não basta', 'Estudo de sensibilidade da janela de troca',
                          'a falta de informação no registro nunca conta contra o jogador'):
                    if c.lower() not in tx.lower():
                        falhas.append(f'falta na tela: {c!r}')
                tl = tx.lower()
                if 'leitura tática' in tl and 'indicadores históricos' in tl and tl.index('leitura tática') > tl.index('indicadores históricos'):
                    falhas.append('a leitura tática deveria vir antes dos indicadores históricos')
                # categorias: contagens e evidências que abrem no Replay
                linhas = pg.evaluate("""()=>[...document.querySelectorAll('table.igl-tt tr')].map(r=>[...r.children].map(c=>c.innerText))
                                        .filter(r=>r.length===3)""")
                n = {r[0].split(':')[0]: r[1] for r in linhas}
                esper = {'Trocadas por colega vivo (apoio tático)': '1', 'Troca póstuma da própria vítima (não foi apoio de colega)': '1',
                         'Vingadas sem par': '2', 'Troca desconhecida': '1', 'Sem troca': '0'}
                for k, v in esper.items():
                    if n.get(k) != v:
                        falhas.append(f'categoria {k}: {n.get(k)!r} (esperado {v})')
                pg.evaluate("""()=>{const r=[...document.querySelectorAll('table.igl-tt tr')].find(r=>r.children[0]&&r.children[0].innerText.startsWith('Troca desconhecida'));
                                   r.querySelector('button').click()}""")
                pg.wait_for_timeout(500)
                gv = pg.evaluate("()=>{const g=document.querySelector('.igl-gaveta, #igl-gaveta, [class*=gaveta]:not([hidden])'); return g?g.innerText:''}")
                if 'não é erro do jogador' not in gv or 'Abrir' not in gv:
                    falhas.append(f'evidência da troca desconhecida sem o texto ou sem abrir no Replay: {gv[:200]!r}')
                if erros:
                    falhas.append(f'erros de página: {erros}')
                nav.close()
        finally:
            sv.kill()
    for f in falhas:
        print('FALHA', f)
    print(f'IGL › Trades na tela; {len(falhas)} falha(s)')
    return 1 if falhas else 0


if __name__ == '__main__':
    sys.exit(main())
