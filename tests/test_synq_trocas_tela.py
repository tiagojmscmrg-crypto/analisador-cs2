"""P2 etapa 3 — textos e navegação da troca na Central (componentes reais, servidor local, perfil SINTÉTICO).

Para cada categoria do contrato canônico, reescreve o round 4 da partida sintética 1 no disco, recarrega a Central e
confere, na lista de eventos do round: rótulo curto, título (explicação completa), data-troca, a situação "Morte sem
troca" e a origem dos dados. Depois abre o Replay pela morte (round e instante certos) e volta à Central.
Nenhuma categoria desconhecida pode aparecer como "não trocada"; nenhuma relação de ordem não registrada pode aparecer
como comprovada; abates póstumos nunca são descritos como apoio de colega."""
import json
import os
import sys
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import synq_fixture as F  # noqa: E402
from test_academy_tela import porta_livre, sobe  # noqa: E402

M = (4, 20.0, 'Rival 1', 'Você')
CASOS = [
    # nome, kills extras do R4, data-troca, rótulo curto esperado (None = sem sufixo), trechos do título, em "morte sem troca"
    ('colega vivo', [M, (4, 22.5, 'Aliado 2', 'Rival 1')], 'houve:colega_vivo', 'trocada por colega vivo', ['Trocada por colega vivo', 'Aliado 2 eliminou Rival 1 2,5 s depois da sua morte', 'foi apoio de colega'], False),
    ('auto-vingança póstuma', [M, (4, 21.0, 'Você', 'Rival 1')], 'houve:auto_vinganca_postuma', 'troca póstuma sua',
     ['Troca póstuma da própria vítima: você mesmo eliminou Rival 1 1,0 s após a sua morte', 'não foi apoio de colega'], False),
    ('abate póstumo de colega', [(4, 17.0, 'Rival 1', 'Aliado 2'), M, (4, 21.0, 'Aliado 2', 'Rival 1')], 'houve:colega_ja_morto',
     'troca póstuma de colega', ['Troca póstuma de colega: Aliado 2, que já tinha morrido', 'não foi apoio de colega vivo'], False),
    ('autoria incerta (morte do autor depois na lista)', [M, (4, 22.0, 'Aliado 2', 'Rival 1'), (4, 22.0, 'Rival 2', 'Aliado 2')], 'houve:incerta',
     'trocada; autoria incerta', ['não dá para afirmar se Aliado 2 já tinha morrido', 'ordem não comprovada'], False),
    ('autoria incerta (morte do autor antes na lista)', [M, (4, 22.0, 'Rival 2', 'Aliado 2'), (4, 22.0, 'Aliado 2', 'Rival 1')], 'houve:incerta',
     'trocada; autoria incerta', ['não dá para afirmar se Aliado 2 já tinha morrido'], False),
    ('mesmo instante sem tick', [M, (4, 20.0, 'Aliado 2', 'Rival 1')], 'incerto', 'troca desconhecida: ordem não comprovada',
     ['a fonte não registra o suficiente', 'Não é um erro seu', 'No placar, a regra estatística conta esta morte como trocada; a fonte não comprova isso'], False),
    ('vingada sem par', [(4, 18.0, 'Rival 1', 'Você'), (4, 20.0, 'Rival 1', 'Aliado 3'), (4, 21.0, 'Aliado 2', 'Rival 1')], 'vingada_sem_par',
     'vingada sem par', ['deu a outra morte, mais recente', 'houve resposta: não é falta de apoio'], False),
    ('não trocada', [M, (4, 25.5, 'Aliado 2', 'Rival 1')], 'nao_houve', None, ['Sem troca: ninguém do seu time eliminou Rival 1 nos 5 s seguintes'], True),
    ('mesmo instante, troca listada antes da morte', [(4, 20.0, 'Aliado 2', 'Rival 1'), M], 'incerto', 'troca desconhecida: ordem não comprovada',
     ['No placar, a regra estatística conta esta morte como não trocada; a fonte não comprova isso'], False),
    ('matador ausente (caso real 13:10:0)', [(4, 20.0, '', 'Você')], 'incerto', 'troca desconhecida: matador ausente', ['fica fora da base'], False),
    ('trocada, resposta não identificada', [M, (4, 21.0, 'Aliado 3', None), (4, 22.0, 'Aliado 2', 'Rival 1')], 'houve', 'trocada; resposta não identificada',
     ['não permite dizer qual abate foi a resposta'], False),
    ('não aplicável', [(4, 20.0, 'Aliado 2', 'Você')], 'nao_aplicavel', None, ['não se aplica'], False),
]
DESCONHECIDA = ('desconhecida', [M, (4, 21.0, 'Aliado 3', 'Rival 1')], 'incerto', 'troca desconhecida: equipe desconhecida', ['fica fora da base'], False)
# nota da situação "Morte sem troca" (base, fora da base, por morte) esperada em cada categoria
NOTA = {'vingada sem par': ['Fora da base: 1 vingada sem par (houve resposta; a troca foi contada em outra morte)'],
        'não aplicável': ['Fora da base: 1 não aplicável'], 'não trocada': ['Por morte elegível: 2 de 3 não trocadas.'],
        'colega vivo': ['Por morte elegível: 1 de 3 não trocada.'], 'desconhecida': ['Fora da base: 1 desconhecido']}


_ORIG = {}


def grava_r4(pasta, kills, sem_equipe_aliado3=False):
    p = os.path.join(pasta, 'rp', 'deb_1.json')
    if p not in _ORIG:
        _ORIG[p] = json.load(open(p, encoding='utf8'))
    d = json.loads(json.dumps(_ORIG[p]))
    K, P = d['kills_all'], d['placar']
    K['v'] = [v for v in K['v'] if v[K['c'].index('r')] != 4] + [[1 if c == 'partida' else dict(r=r, t=t, a=a, v=v, valida=True)[c] for c in K['c']]
                                                                  for r, t, a, v in kills]
    if sem_equipe_aliado3:
        P['v'][2][P['c'].index('time')] = ''
    mt = os.stat(p).st_mtime_ns
    json.dump(d, open(p, 'w', encoding='utf8'))
    os.utime(p, ns=(mt + 10_000_000, mt + 10_000_000))   # mtime novo: o cache da Central relê


LE = """()=>{const ul=document.querySelector('#synq .synq-evs'); if(!ul) return null;
  const b=[...ul.querySelectorAll('button')].find(x=>/morte para/.test(x.textContent)); if(!b) return null;
  const caso=(SYNQ.estado.dado.casos||[]).find(c=>c.id==='morte_sem_troca');
  const nota=document.querySelector('#synq .synq-caso-nota[data-caso="morte_sem_troca"]');
  return {txt:b.textContent, title:b.title||'', troca:b.dataset.troca||'', caso:caso?caso.rounds.includes(4):null, nota:nota?nota.textContent:'',
          orig:[...document.querySelectorAll('#synq .synq-orig p')].map(p=>p.textContent).find(t=>t.startsWith('troca:'))||''}}"""


def main():
    from playwright.sync_api import sync_playwright
    falhas, n, vistos = [], 0, {}
    with tempfile.TemporaryDirectory() as base:
        pasta = F.monta(base)
        porta = porta_livre()
        sv = sobe(base, porta)
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                pg = nav.new_page(viewport={'width': 1366, 'height': 768})
                erros = []
                pg.on('pageerror', lambda e: erros.append(str(e)[:160]))
                pg.goto(f'http://127.0.0.1:{porta}/')
                pg.wait_for_function("()=>window.SYNQ && document.querySelector('#synq .synq-grid')", timeout=15000)
                for nome, kills, troca, curto, trechos, em_caso in CASOS + [DESCONHECIDA]:
                    grava_r4(pasta, kills, sem_equipe_aliado3=nome == 'desconhecida')
                    pg.evaluate("()=>{SYNQ.irDestino('centralN'); SYNQ.estado.sel.partida=1; SYNQ.estado.sel.jogador=null; return SYNQ.recarregar()}")
                    pg.wait_for_function("()=>document.querySelector('#synq .synq-r[data-r=\"4\"]')", timeout=8000)
                    pg.wait_for_timeout(150)
                    pg.click('#synq .synq-r[data-r="4"]')
                    pg.wait_for_timeout(120)
                    v = pg.evaluate(LE)
                    vistos[nome] = v
                    n += 1
                    if not v:
                        falhas.append(f'{nome}: morte não listada no R4')
                        continue
                    sufixo = f' ({curto})' if curto else ''
                    if not (v['txt'].endswith(sufixo) if curto else not v['txt'].endswith(')')):
                        falhas.append(f'{nome}: rótulo {v["txt"]!r}, esperado sufixo {sufixo!r}')
                    if v['troca'] != troca:
                        falhas.append(f'{nome}: data-troca {v["troca"]!r}, esperado {troca!r}')
                    for tr in trechos:
                        if tr not in v['title']:
                            falhas.append(f'{nome}: título sem {tr!r}: {v["title"]!r}')
                    if v['caso'] is not em_caso:
                        falhas.append(f'{nome}: "Morte sem troca" inclui R4 = {v["caso"]}, esperado {em_caso}')
                    if (troca != 'nao_houve' or curto) and 'Sem troca:' in v['title']:
                        falhas.append(f'{nome}: aparece como sem troca')
                    if ('postuma' in troca or 'colega_ja_morto' in troca) and 'não foi apoio de colega' not in v['title']:
                        falhas.append(f'{nome}: abate póstumo descrito como apoio')
                    if troca != 'houve:colega_vivo' and 'foi apoio de colega.' in v['title'] and 'não foi apoio' not in v['title']:
                        falhas.append(f'{nome}: apoio de colega vivo fora do colega vivo')
                    if troca.startswith('houve') and 'ordem não comprovada' in (curto or '') and ' s depois da sua morte' in v['title']:
                        falhas.append(f'{nome}: ordem não registrada apresentada como "depois da sua morte"')
                    for tr in NOTA.get(nome, []):
                        if tr and tr not in v['nota']:
                            falhas.append(f'{nome}: nota da situação sem {tr!r}: {v["nota"]!r}')
                    for tr in ('regra oficial do aplicativo', 'inclusive o mesmo instante', 'troca contada em outra morte', 'nunca apoio de colega',
                               'qualquer que seja a ordem da lista', 'matador ausente não prova mundo', 'nunca como resultado negativo'):
                        if tr not in v['orig']:
                            falhas.append(f'{nome}: origem dos dados sem {tr!r}')
                # CR 3.1: round só com morte de tempo inválido — a tela não pode dizer "sem abate nem morte sua"
                grava_r4(pasta, [(4, float('nan'), 'Rival 1', 'Você')])
                pg.evaluate("()=>{SYNQ.irDestino('centralN'); SYNQ.estado.sel.partida=1; SYNQ.estado.sel.jogador=null; return SYNQ.recarregar()}")
                pg.wait_for_function("()=>document.querySelector('#synq .synq-r[data-r=\"4\"]')", timeout=8000)
                pg.wait_for_timeout(150)
                pg.click('#synq .synq-r[data-r="4"]')
                pg.wait_for_timeout(150)
                notas = pg.evaluate("()=>[...document.querySelectorAll('#synq .synq-nota, #synq figcaption')].map(x=>x.textContent).join(' | ')")
                if 'sem abate nem morte' in notas.lower() or 'tempo inválido' not in notas:
                    falhas.append(f'morte sem tempo: {notas!r}')
                # navegação: com a autoria incerta (caso 9:13), Rever pela morte abre o R4 no instante certo e volta
                grava_r4(pasta, CASOS[3][1])
                pg.evaluate("()=>{SYNQ.irDestino('centralN'); SYNQ.estado.sel.partida=1; SYNQ.estado.sel.jogador=null; return SYNQ.recarregar()}")
                pg.wait_for_function("()=>document.querySelector('#synq .synq-r[data-r=\"4\"]')", timeout=8000)
                pg.wait_for_timeout(150)
                pg.click('#synq .synq-r[data-r="4"]')
                pg.wait_for_timeout(120)
                pg.evaluate("()=>{window.synqUltimoReplay=null; [...document.querySelectorAll('#synq .synq-evs button')].find(x=>/morte para/.test(x.textContent)).click()}")
                pg.wait_for_function("()=>window.rpSt && window.synqUltimoReplay", timeout=8000)
                pg.wait_for_timeout(300)
                st = pg.evaluate("()=>({r:+rpSt.r, k:+rpSt.k, t:+rpSt.t, u:window.synqUltimoReplay})")
                if st['r'] != 4 or st['k'] != 1 or st['u']['t_evento'] != 20.0 or abs(st['t'] - 15.0) > 0.02:
                    falhas.append(f'Rever pela morte trocada: {st}')
                pg.wait_for_timeout(700)
                if pg.evaluate("()=>{const h=document.querySelector('#replay .hud-volta'); return !!h && !h.hidden}"):
                    pg.click('#replay .hud-volta')
                else:
                    pg.evaluate("()=>{const b=document.querySelector('#replay .rp5-btv'); if(b) b.click()}")
                pg.wait_for_timeout(300)
                if pg.evaluate("()=>localStorage.getItem('cs-aba')") != 'synq':
                    falhas.append('Voltar do Replay não retornou à Central')
                if erros:
                    falhas.append(f'erros de página: {erros}')
                nav.close()
        finally:
            sv.terminate()
    if os.environ.get('SYNQ_TROCAS_SAIDA'):   # evidência opcional: o que a tela mostrou em cada categoria
        json.dump(vistos, open(os.environ['SYNQ_TROCAS_SAIDA'], 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    for f in falhas:
        print('FALHA', f)
    print(f'{n} categorias na tela; {len(falhas)} falha(s)')
    return 1 if falhas else 0


if __name__ == '__main__':
    sys.exit(main())
