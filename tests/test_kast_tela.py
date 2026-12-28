"""P2 etapa 4.1 — KAST v2 nas telas (componentes reais, servidor local, perfil SINTÉTICO).

Três partidas do dono pelo caminho real do servidor: 1 verificada (50%), 2 estimada (100% só pela assistência
estimada) e 3 indeterminada (lacuna de presença: 50–100%). Confere, no navegador:
- placar da partida: o estimado com "(est.)", o indeterminado como faixa;
- Evolução: o indeterminado fora do gráfico, o estimado marcado, a cobertura e a estimativa indicadas; por mapa, a
  média sobre a base única com "(est.)" e a cobertura;
- comparação do Debrief: média do histórico sem o indeterminado, com a estimativa e a cobertura no rótulo; ausente
  nunca vira 0 nem diferença;
- nota da partida: o estimado fora da nota, identificado;
- recomendação (Recentes contra anteriores): só o KAST verificado; sem ele, "—", nunca 0%;
- web/js/kast.js (o mesmo carregado na página): texto, agregação e nota da agregação."""
import os
import sys
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import kast_fixture as F  # noqa: E402
from test_academy_tela import porta_livre, sobe  # noqa: E402


def K(r, t, a, v, k, **kw):
    return dict(dict(partida=k, r=r, t=t, a=a, v=v, valida=True), **kw)


def partidas():
    out = []
    # 1: verificada — abate no round 1, morte sem troca no round 2 (50%)
    pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=2, k=1)
    out.append(dict(k=1, deb=dict(placar=pl, nota_rounds=F.notas(pl, (1, 2), k=1), kills_all=[K(1, 5.0, 'Eu', 'B1', 1), K(2, 5.0, 'B1', 'Eu', 1)])))
    # 2: estimada — morre sem troca; a nota tem uma assistência que pode ser do pós-round; o contador sobe junto do abate
    pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=2)
    rp = dict(tabelas=dict(replay_jogadores=dict(c=['p', 'nome'], v=[[0, 'Eu']]),
                           replay_estado=dict(c=['r', 't', 'p', 'a'], v=[[1, 0.0, 0, 0], [1, 7.5, 0, 0], [1, 8.5, 0, 1], [1, 30, 0, 1]])))
    out.append(dict(k=2, deb=dict(placar=pl, nota_rounds=F.notas(pl, (1,), detalhe='+3 assistência', k=2),
                                  kills_all=[K(1, -2.0, 'A2', 'B2', 2, valida=False), K(1, 8.0, 'A2', 'B1', 2), K(1, 10.0, 'B2', 'Eu', 2)]), rp=rp,
                    linha=dict(rounds=1)))
    # 3: indeterminada — presença 2 no placar, nota só do round 1 (lacuna)
    pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=2, k=3)
    out.append(dict(k=3, deb=dict(placar=pl, nota_rounds=F.notas(pl, (1,), k=3), kills_all=[K(1, 5.0, 'Eu', 'B1', 3)])))
    return out


DESENHA = """async ([nomes, partida]) => {
  window.csAba.partida = String(partida);
  let box = document.getElementById('kast-teste'); if (box) box.remove();
  box = document.createElement('div'); box.id = 'kast-teste'; document.body.append(box);
  for (const n of nomes) { const d = document.createElement('div'); d.dataset.draw = n; box.append(d); }
  for (let i = 0; i < 80; i++) {
    for (const n of nomes) dash.draw(n);
    await new Promise((r) => setTimeout(r, 100));
    const t = [...box.children].map((d) => d.textContent);
    if (t.every((x) => x && !/Carregando/.test(x))) break;
  }
  return Object.fromEntries([...box.children].map((d) => [d.dataset.draw, d.innerText]));
}"""

TITULOS = """() => [...document.querySelectorAll('#kast-teste [data-draw="app-evolucao"] circle title')].map((t) => t.textContent)"""

FUNCOES = """() => { const K = window.csKast; const r = (o) => Object.assign({ kast_v: 2, kast_base: 2 }, o);
  return {
    txt: [K.txt(null, {}), K.txt('', {}), K.txt(50, r({ kast_estado: 'verificado' })), K.txt(100, r({ kast_estado: 'estimado' })),
          K.txt(50, r({ kast_estado: 'indeterminado', kast_pct_max: 100 })), K.txt(50, r({ kast_estado: 'indeterminado', kast_pct_max: 50 }))],
    ag: K.agrega([r({ kast_rounds: 1, kast_estado: 'verificado' }), r({ kast_rounds: 1, kast_base: 1, kast_estado: 'estimado' }),
                  r({ kast_rounds: null, kast_estado: 'indeterminado' }), r({ kast_rounds: null, kast_estado: 'sem_dados', kast_v: null })], 'kast_rounds'),
    vazio: K.agrega([], 'kast_rounds'), so_ind: K.agrega([r({ kast_rounds: 1, kast_estado: 'indeterminado' })], 'kast_rounds'),
    zero: K.agrega([r({ kast_rounds: 0, kast_estado: 'verificado' })], 'kast_rounds'),
    bool: K.usavel(r({ kast_rounds: true, kast_estado: 'verificado' }), 'kast_rounds'),
  }; }"""


def main():
    from playwright.sync_api import sync_playwright
    falhas = []

    def ok(c, msg, extra=''):
        print(('OK   ' if c else 'FALHA') + ' ' + msg + ('' if c else f' {extra!r}'[:600]))
        if not c:
            falhas.append(msg)
    with tempfile.TemporaryDirectory() as base:
        F.perfil(base, partidas())
        porta = porta_livre()
        sv = sobe(base, porta)
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                pg = nav.new_page(viewport={'width': 1366, 'height': 900})
                erros = []
                pg.on('pageerror', lambda e: erros.append(str(e)[:160]))
                pg.goto(f'http://127.0.0.1:{porta}/')
                pg.wait_for_function('() => window.dash && window.csAba && window.csKast', timeout=15000)
                # web/js/kast.js, o mesmo da página
                f = pg.evaluate(FUNCOES)
                ok(f['txt'] == ['—', '—', '50%', '100% (est.)', '50–100%', '50%'], 'kast.js: texto (ausente "—", estimado marcado, faixa)', f['txt'])
                ok(round(f['ag']['pct'], 4) == round(200 / 3, 4) and (f['ag']['n'], f['ag']['total'], f['ag']['est'], f['ag']['ind'], f['ag']['sem']) == (2, 4, 1, 1, 1),
                   'kast.js: agregação pela base única, sem indeterminado nem ausente; estimativa e cobertura contadas', f['ag'])
                ok(f['vazio']['pct'] is None and f['so_ind']['pct'] is None and f['zero']['pct'] == 0 and f['bool'] is False,
                   'kast.js: sem valor usável a média é nula (nunca 0); 0 verificado é 0; booleano não é número', f)
                ok(pg.evaluate("() => window.csKast.nota({ n: 2, total: 3, est: 1 }, 'partidas com KAST')") == 'inclui estimativa em 1 de 2; 2 de 3 partidas com KAST',
                   'kast.js: nota da agregação')
                # placar
                t = pg.evaluate(DESENHA, [['pl-placar'], 2])['pl-placar']
                ok('100% (est.)' in t, 'placar da partida 2: KAST estimado identificado', t[:400])
                t = pg.evaluate(DESENHA, [['pl-placar'], 3])['pl-placar']
                ok('50–100%' in t, 'placar da partida 3: KAST indeterminado como faixa', t[:400])
                # Evolução
                t = pg.evaluate(DESENHA, [['app-evolucao'], 1])['app-evolucao']
                tit = pg.evaluate(TITULOS)
                kast_t = [x for x in tit if x.endswith('(clique para o Debrief)') and '%' in x and ('(estimado)' in x or '50%' in x or '100%' in x)]
                ok('inclui estimativa em 1 de 2; 2 de 3 partidas com KAST' in t, 'Evolução: cartão do KAST indica a estimativa e a cobertura', t[:900])
                ok(any('(estimado)' in x for x in tit), 'Evolução: ponto estimado marcado no gráfico', kast_t)
                ok('67% (est.) · 2/3' in t, 'Evolução por mapa: média sobre a base única, com "(est.)" e a cobertura', t[-500:])
                cab = next((x for x in t.split('\n') if x.startswith('KAST %')), '')
                ok('100% (estimado)' in cab and 'média 67%' in cab, 'Evolução: valor da última partida marcado como estimado; média pela base única (a mesma do mapa)', cab)
                # comparação do Debrief (partida 1 contra o histórico: só a 2, estimada; a 3 é indeterminada)
                t = pg.evaluate(DESENHA, [['lc-debrief'], 1])['lc-debrief']
                linha = next((x for x in t.split('\n') if x.startswith('KAST %') and 'partidas com KAST' in x), '')
                ok('inclui estimativa em 1 de 1; 1 de 2 partidas com KAST' in linha and '100,0%' in linha and '50,0%' in linha,
                   'Debrief: comparação com o histórico sem o indeterminado, com estimativa e cobertura no rótulo', linha or t[-900:])
                t = pg.evaluate(DESENHA, [['lc-debrief'], 2])['lc-debrief']
                linha = next((x for x in t.split('\n') if x.startswith('KAST %') and 'partidas com KAST' in x), '')
                ok(linha.split('\t')[1:3] == ['100,0% est.', '50,0%'], 'Debrief: "est." só na coluna que tem estimativa (o histórico verificado sem marca)', linha)
                ab = [x for x in t.split('\n') if x.startswith('Aberturas vencidas')]
                hs = [x for x in t.split('\n') if x.startswith('Headshot')]
                ok(len(ab) == 2 and all(x.split('\t')[1:] == ['—', '—', '—'] for x in ab) and hs[-1].split('\t')[2:] == ['—', '—'],
                   'Debrief: sem aberturas (ou sem kills dos outros), a taxa é "—", nunca 0%', ab + hs)
                t = pg.evaluate(DESENHA, [['lc-debrief'], 3])['lc-debrief']
                linha = next((x for x in t.split('\n') if x.startswith('KAST %')), '')
                ok(linha.startswith('KAST % (indeterminado nesta partida; inclui estimativa em 1 de 2)') and linha.split('\t')[1] == '50–100%'
                   and linha.split('\t')[3] == '—', 'Debrief: partida indeterminada — faixa no valor e "—" na diferença, nunca 0%', linha or t[-900:])
                # nota da partida
                t = pg.evaluate(DESENHA, [['app-nota'], 2])['app-nota']
                ok('estimado: 100%' in t and 'fora da nota' in t, 'Nota da partida 2: KAST estimado identificado e fora da nota', t[:1200])
                t = pg.evaluate(DESENHA, [['app-nota'], 3])['app-nota']
                ok('indeterminado: entre 50% e 100%' in t, 'Nota da partida 3: KAST indeterminado com a faixa, fora da nota', t[:1200])
                # recomendação diagnóstica
                t = pg.evaluate(DESENHA, [['ev-rel'], 1])['ev-rel']
                linha = next((x for x in t.split('\n') if x.startswith('KAST')), '')
                ok(linha.startswith('KAST (só partidas verificadas) — 0 de 1 e 0 de 1') and linha.split('\t')[1:] == ['—', '—', '—'],
                   'Recentes contra anteriores: só KAST verificado, com a cobertura; sem ele "—" (nunca 0% nem "—%")', linha)
                ok(not erros, 'sem erro de JavaScript', erros)
                nav.close()
        finally:
            sv.terminate()
    # Recentes contra anteriores: média do KAST pela base única (25% = 1 de 4 rounds), não a média simples dos percentuais
    def A(k):
        pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=k)
        return dict(k=k, deb=dict(placar=pl, nota_rounds=F.notas(pl, (1,), k=k), kills_all=[K(1, 5.0, 'Eu', 'B1', k)]), linha=dict(rounds=1))

    def B(k):
        pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=3, k=k)
        return dict(k=k, deb=dict(placar=pl, nota_rounds=F.notas(pl, (1, 2, 3), k=k), kills_all=[K(r, 5.0, 'B1', 'Eu', k) for r in (1, 2, 3)]), linha=dict(rounds=3))

    def S(k):
        pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=k)
        return dict(k=k, deb=dict(placar=pl, kills_all=[]))
    with tempfile.TemporaryDirectory() as base:
        F.perfil(base, [A(1), B(2), S(3), A(4), A(5), A(6)])
        porta = porta_livre()
        sv = sobe(base, porta)
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                pg = nav.new_page(viewport={'width': 1366, 'height': 900})
                pg.goto(f'http://127.0.0.1:{porta}/')
                pg.wait_for_function('() => window.dash && window.csAba && window.csKast', timeout=15000)
                t = pg.evaluate(DESENHA, [['ev-rel'], 1])['ev-rel']
                linha = next((x for x in t.split('\n') if x.startswith('KAST')), '')
                ok(linha.startswith('KAST (só partidas verificadas) — 2 de 3 e 3 de 3') and linha.split('\t')[1:3] == ['25%', '100%'],
                   'Recentes contra anteriores: KAST pela base única (25%), com a cobertura de cada lado', linha)
                nav.close()
        finally:
            sv.terminate()
    print(f'\n{len(falhas)} falha(s)')
    sys.exit(1 if falhas else 0)


if __name__ == '__main__':
    main()
