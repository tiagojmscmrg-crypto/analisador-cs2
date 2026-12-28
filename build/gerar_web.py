"""Monta web/ e recursos/ do programa a partir do código do painel (rodar aqui no ambiente de desenvolvimento).

O resultado vai para o repositório; o GitHub só empacota (não precisa deste script).
"""
import json
import os
import re
import shutil

CS = '/home/claude/cs2'
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(APP, 'web')
REC = os.path.join(APP, 'recursos')
os.makedirs(os.path.join(WEB, 'js'), exist_ok=True)
os.makedirs(os.path.join(REC, 'radares'), exist_ok=True)

# ---------- recursos ----------
# demo profissional de exemplo (TYLOO x Astralis, Nuke) já analisada: Replay 2D, jogadas e o estudo da TYLOO funcionam desde o início
os.makedirs(REC, exist_ok=True)
shutil.copy(f'{CS}/rp/pro/compacto_901.json', f'{REC}/pro_901.json')
_j = json.load(open(f'{CS}/data/jogadas.json', encoding='utf-8'))
json.dump({'demos': [d for d in _j['demos'] if d['k'] == 901], 'jogadas': [x for x in _j['jogadas'] if x['k'] == 901],
           'setups': [x for x in _j.get('setups', []) if x['k'] == 901]}, open(f'{REC}/jogadas_exemplo.json', 'w', encoding='utf-8'),
          ensure_ascii=False, separators=(',', ':'))
_rp = json.load(open(f'{CS}/data/replays_pro.json', encoding='utf-8'))
json.dump([x for x in _rp if x['k'] == 901], open(f'{REC}/replays_pro_exemplo.json', 'w', encoding='utf-8'), ensure_ascii=False)
RADARES = '/home/claude/maps/radars'
MAPAS = ['de_dust2', 'de_mirage', 'de_inferno', 'de_nuke', 'de_nuke_lower', 'de_ancient', 'de_anubis', 'de_cache',
         'de_overpass', 'de_train', 'de_train_lower', 'de_vertigo', 'de_vertigo_lower']
for m in MAPAS:
    if os.path.exists(f'{RADARES}/{m}.png'):
        shutil.copy(f'{RADARES}/{m}.png', f'{REC}/radares/{m}.png')
shutil.copy('/home/claude/maps/map_data.json', f'{REC}/map_data.json')
os.makedirs(f'{REC}/exemplo', exist_ok=True)
for _f in os.listdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'exemplo')):  # partida de exemplo (nomes trocados)
    shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'exemplo', _f), f'{REC}/exemplo/{_f}')
for _f in os.listdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'corpo')):  # contornos dos agentes (aba Mira)
    shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'corpo', _f), f'{REC}/{_f}')
shutil.copy('/_blob/0f55b949f27996840fd1ddc01e72df42', f'{REC}/icones.json')
shutil.copy('/_blob/2e06c94f43a3d03750a5445c12ff559e', f'{REC}/sprite.png')
# estudos prontos e catálogo profissional (conteúdo geral, sem dados pessoais)
shutil.copy(f'{CS}/data/taticas.json', f'{REC}/taticas.json')
shutil.copy(f'{CS}/data/catalogo.json', f'{REC}/catalogo.json')

BLOB = {  # imagens que no painel online ficam no servidor do Claude
    '5874dc0b48d1e32006369dbc572b1bb5': '/radar/de_dust2.png', 'e92dd592b1212db757c3ecc04307bc30': '/radar/de_inferno.png',
    'f2437fad06484483b61b808dee557169': '/radar/de_cache.png', 'bfd142572893cc526a2e1727fd7fcff1': '/radar/de_ancient.png',
    '419a046cdb178f2d8c871639e6376fa5': '/radar/de_nuke.png', '0d892ff0ef1fbc740550bec75608faa4': '/radar/de_nuke_lower.png',
    '595df89d9317be8332a448ff55c13974': '/radar/de_mirage.png', '9e72481c0743d2d0b9c9819131b000a1': '/radar/de_anubis.png',
    '0f55b949f27996840fd1ddc01e72df42': '/recursos/icones.json', '2e06c94f43a3d03750a5445c12ff559e': '/recursos/sprite.png',
}
EXTRA_RADAR = ", ".join(f"{m}: '/radar/{m}.png'" for m in ['de_overpass', 'de_train', 'de_vertigo'])


AJUSTES = {  # textos do painel online que citam telas que o programa não tem
    "'🔇 Sem gravação alinhada desta partida: o treino é só visual. Para ouvir, alinhe uma gravação em Sons do lance.'": "'O treino é só visual: o replay mostra o que o seu time via até a pausa.'",
    "`sua média nas 15: ": "`sua média nas partidas: ",
    "st.img.attr('href', RP_RADARES[D.meta.radar] || '');": "st.img.attr('href', RP_RADARES[D.meta.radar] || ('/radar/' + D.meta.radar + '.png'));",
    # no programa: 4 grupos no topo (Início, Partida, Estudar, Táticas) e ⚙
    """    { titulo: 'Estatísticas', abas: [['placar', 'Placar'], ['economia', 'Economia'], ['util', 'Utilitárias'], ['nota', 'Nota por round']] },
    { titulo: 'Duelos e mapa', abas: [['duelos', 'Duelos'], ['mapa', 'Mapa de erros e acertos']] },
    { titulo: 'Execs e táticas', abas: [['execs', 'Execs e táticas'], ['lineups', 'Lineups'], ['prancheta', 'Prancheta']] },""":
    """    { titulo: 'Partida', abas: [['debrief', 'Debrief'], ['replay', 'Replay 2D'], ['placar', 'Placar'], ['economia', 'Economia'], ['util', 'Utilitárias'], ['nota', 'Nota por round']] },
    { titulo: 'Estudar', abas: [['comparar', 'Comparar rounds'], ['treino', 'Treinar decisões'], ['mira', 'Mira'], ['duelos', 'Duelos'], ['mapa', 'Mapa de erros e acertos'], ['evolucao', 'Evolução']] },
    { titulo: 'Táticas', abas: [['execs', 'Execs e táticas'], ['lineups', 'Lineups'], ['prancheta', 'Prancheta']] },""",
}


def troca_blobs(t):
    for a, b in AJUSTES.items():
        t = t.replace(a, b)
    for k, v in BLOB.items():
        t = t.replace('/_blob/' + k, v)
    t = t.replace('const RP_RADARES = {', 'const RP_RADARES = { ' + EXTRA_RADAR + ',', 1)
    t = t.replace('const RADAR = {', 'const RADAR = { ' + EXTRA_RADAR + ',', 1)
    return t


# ---------- scripts e estilos do painel ----------
_NOV = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'NOVIDADES.md'), encoding='utf-8').read()
open(os.path.join(WEB, 'novidades.js'), 'w', encoding='utf-8').write('window.CS_NOVIDADES = ' + json.dumps(_NOV, ensure_ascii=False) + ';')
SCRIPTS = ['mapas.js', 'cs_callouts_mw.js', 'compat.js', 'troca.js', 'apelidos.js', 'guias.js', 'replay3.js', 'coach.js', 'onda1.js', 'mira.js', 'kast.js', 'abas.js'] + \
          [f'onda{i}.js' for i in range(2, 19)]
for s in SCRIPTS:
    src = os.path.join(os.path.dirname(os.path.abspath(__file__)), s) if s == 'compat.js' else f'{CS}/{s}'
    open(os.path.join(WEB, 'js', s), 'w', encoding='utf-8').write(troca_blobs(open(src, encoding='utf-8').read()))
shutil.copy('/home/claude/jt/node_modules/d3/dist/d3.min.js', os.path.join(WEB, 'js', 'd3.min.js'))
CSS = ['/home/claude/teste/rp2all.css', f'{CS}/coach.css', '/home/claude/teste/o1.css'] + \
      [f'{CS}/{c}' for c in ['onda2.css', 'onda4.css', 'onda6.css', 'onda7.css', 'onda9.css', 'onda10.css', 'onda11.css', 'onda12.css',
                             'onda13.css', 'onda14.css', 'onda15.css', 'onda16.css', 'onda17.css', 'onda18.css']] + \
      ['/home/claude/offline/servidor_extra.css']
open(os.path.join(WEB, 'painel.css'), 'w', encoding='utf-8').write('\n'.join(open(c, encoding='utf-8').read() for c in CSS if os.path.exists(c)))
head = open('/home/claude/prev/deb3.html', encoding='utf-8').read().split('</style>')[0] + '</style>'
head = head.replace('<head>', '<head><meta charset="utf-8"><title>Analisador CS2</title><link rel="icon" type="image/png" href="/web/icone.png"><meta name="viewport" content="width=device-width,initial-scale=1">', 1)

ABAS = [('inicio', 'Início'), ('debrief', 'Debrief'), ('placar', 'Estatísticas'), ('economia', 'Economia'), ('util', 'Utilitárias'),
        ('nota', 'Nota por round'), ('replay', 'Replay 2D'), ('comparar', 'Comparar rounds'), ('treino', 'Treinar decisões'), ('mira', 'Mira'), ('duelos', 'Duelos e mapa'),
        ('mapa', 'Mapa de erros e acertos'), ('evolucao', 'Evolução'), ('execs', 'Execs e táticas'), ('lineups', 'Lineups'),
        ('prancheta', 'Prancheta'), ('igl', 'IGL — Central estratégica'), ('config', '⚙ Configurações')]
SECOES = '''
<section class="card" id="nota-partida" data-aba="debrief"><h2>Nota da partida</h2><div data-draw="app-nota"></div></section>
<section class="card" id="leitura-adv" data-aba="debrief"><h2>Leitura dos adversários</h2><div data-draw="app-leitura-adv"></div></section>
<section class="card" id="decisoes" data-aba="debrief"><h2>Três lances para revisar</h2><div data-draw="td-partida"></div></section>
<section class="card" id="lance-deb" data-aba="debrief"><h2>Debrief da partida</h2><p class="note">Um acerto para repetir, uma decisão para rever e um foco de treino, cada um levando ao lance real. Etiquetas: Registrado = veio da demo; Estimativa = cálculo do programa; Coach = interpretação.</p><div data-draw="lc-debrief"></div></section>
<section class="card" id="debrief-fluxo" data-aba="debrief"><h2>Fluxo da partida: onde ela virou</h2><div data-draw="db-fluxo"></div></section>
<section class="card" data-aba="debrief"><h2>Momentos mais caros</h2><p class="note">Cada morte, kill, troca e plant seu medido pela variação estimada na chance do time ganhar o round, em pontos percentuais (p.p.). "Ver lance" abre o replay pausado 3 s antes.</p><div data-draw="db-caros"></div></section>
<section class="card" data-aba="debrief"><h2>Round a round</h2><div data-draw="db-rounds"></div></section>
<section class="card" id="biblioteca" data-aba="debrief"><h2>Biblioteca de lances</h2><div data-draw="bl-biblioteca"></div></section>
<section class="card" id="meta-lance" data-aba="debrief"><h2>Sua meta de revisão</h2><div data-draw="mt-lance"></div></section>
<section class="card" id="placar" data-aba="placar"><h2>Placar da partida</h2><div data-draw="pl-placar"></div></section>
<section class="card" id="utilitarias" data-aba="util"><h2>Utilitárias de todos os jogadores</h2><div data-draw="ab-util"></div></section>
<section class="card" id="efeito-gran" data-aba="util"><h2>O que cada granada causou</h2><p class="note">Abra uma flash para ver, por adversário cegado, se houve combate, abate, contato depois ou colega entrando; abra uma molotov para ver o dano e o que fez quem vinha pela passagem. Vale mesmo quando ninguém morreu e o dano foi zero.</p><div data-draw="app-efeito-gran"></div></section>
<section class="card" id="nota" data-aba="nota"><h2>Nota de impacto por round</h2><div data-draw="ab-nota"></div></section>
<section class="card" id="mira" data-aba="mira"><h2>Sua mira nesta partida</h2><div data-draw="mi-tiles"></div></section>
<section class="card" id="corpo" data-aba="mira"><h2>Onde os tiros acertam</h2><div data-draw="app-corpo"></div></section>
<section class="card" id="spray" data-aba="mira"><h2>Análise de spray</h2><div data-draw="app-spray"></div></section>
<section class="card" id="reacao" data-aba="mira"><h2>Tempo de reação</h2><div data-draw="app-reacao"></div></section>
<section class="card" data-aba="mira"><h2>Evolução partida a partida</h2><div data-draw="mi-evol"></div></section>
<section class="card" id="mira-trilha" data-aba="mira"><h2>Sua mira por dentro: o último segundo antes do tiro</h2><p class="note">Para cada duelo desta partida em que você atirou: o caminho da sua mira em volta da cabeça do inimigo, de 1 segundo antes do 1º tiro até ele. Mira que vem de baixo e sobe mostra crosshair baixo; mira que passa do alvo e volta mostra flick exagerado. A cabeça é calculada pela posição em pé ou agachado, então o valor é aproximado.</p><div data-draw="mi-trilha"></div></section>
<section class="card" data-aba="mira"><h2>Por que você morreu</h2><div data-draw="mi-causas"></div><h2 style="margin-top:var(--cds-gap-lg)">Cada morte desta partida</h2><div data-draw="mi-mortes"></div></section>
<section class="card" id="treinar-mortes" data-aba="mira"><h2>Treine suas mortes no servidor local</h2><div data-draw="app-mortes-treino"></div></section>
<section class="card" id="economia-aba" data-aba="economia"><h2>Economia: o que cada time comprou em cada round</h2><div data-draw="ec-grade"></div></section>
<section class="card" id="ec-round-s" data-aba="economia"><h2>Round em detalhe</h2><p class="note">Escolha um round (ou clique num quadrado da matriz acima) para ver a compra de cada jogador, o equipamento carregado, drops, saldo, compras fora de sincronia, armas perdidas depois do fim do round e a regra por trás da recomendação.</p><div data-draw="ec-round"></div></section>
<section class="card" id="conselheiro" data-aba="economia"><h2>Conselheiro de compra</h2><p class="note">Para cada round, o dinheiro médio do seu time (equipamento + dinheiro) define a compra recomendada: compra cheia a partir de cerca de $3.900 no TR e $4.300 no CT; abaixo disso, eco se economizar garante compra cheia no round seguinte, senão force. No último round do tempo e em match point vale forçar.</p><div data-draw="cp-resumo"></div></section>
<section class="card" id="gr-contagem-s" data-aba="lineups"><h2>Suas granadas nesta partida: o que foi contado</h2><div data-draw="gr-contagem"></div></section>
<section class="card" id="granadas" data-aba="lineups"><h2>Granadas: efeito, exemplos e treino</h2><div data-draw="gr-efeito"></div></section>
<section class="card" id="lineups" data-aba="lineups"><h2>Sua biblioteca de lineups</h2><p class="note">Cada granada que você jogou em todas as partidas, agrupada quando saiu do mesmo lugar para o mesmo destino. A bolinha amarela é de onde você lançou; a colorida é onde caiu (maior = usada mais vezes). A demo registra a posição e a mira de onde você lançou (setpos/setang) e o movimento (parado, andando, pulando); o tipo de clique e a força não ficam registrados.</p><div class="ctl" data-draw="ln-ctl"></div><div class="ln-wrap"><div data-draw="ln-mapa"></div><div data-draw="ln-lista"></div></div></section>
<section class="card" id="mapa-agregado" data-aba="mapa"><h2>Mapa de erros e acertos</h2><p class="note">Todos os seus lances, granadas e momentos do Coach sobre o radar, agrupados por lugar: onde você mais erra, onde mais acerta e o que se repete.</p><div data-draw="mp-agregado"></div></section>
<section class="card" id="relogio" data-aba="duelos"><h2>Controle do relógio</h2><div data-draw="app-relogio"></div></section>
<section class="card" id="situacoes" data-aba="duelos"><h2>Situações numéricas</h2><div data-draw="app-situacoes"></div></section>
<section class="card" id="duelos" data-aba="duelos"><h2>Onde você ganha e onde perde duelos</h2><p class="note">Cada kill e cada morte sua contra um inimigo, agrupada pela posição onde você estava (nomes oficiais do radar ou os seus nomes).</p><div data-draw="du-mapa"></div></section>
<section class="card" id="posicao" data-aba="mapa"><h2>Onde você fica em cada momento do round</h2><p class="note">Mapa de calor das suas posições em 5 momentos do round, ao lado de onde seus colegas estavam nos rounds que o time venceu. Diferenças grandes mostram hábito de posicionamento: chegar cedo demais, ficar longe do time ou ir sempre para o mesmo lugar.</p><div data-draw="pc-calor"></div></section>
<section class="card" id="sobrepostos" data-aba="mapa"><h2>Seus caminhos sobrepostos</h2><div data-draw="app-sobrepostos"></div></section>
<section class="card" id="prancheta-lance" data-aba="prancheta"><h2>Prancheta do lance</h2><p class="note">Instantes congelados do replay ou de um cartão de lance, com a jogada real e uma alternativa desenhadas por cima.</p><div data-draw="pl-lance"></div></section>
<section class="card" id="prancheta" data-aba="prancheta"><h2>Prancheta tática</h2><p class="note">Desenhe jogadas sobre o radar com os nomes das posições. Os desenhos ficam salvos neste computador; para mandar ao time, use "Baixar imagem".</p><div data-draw="pt-quadro"></div></section>
<section class="card" id="igl" data-aba="igl"><h2>IGL — Central estratégica</h2><p class="note">Preparação tática e desenvolvimento do IGL a partir das suas partidas. Cada número mostra de onde veio (Observado, Calculado, Inferido, Indisponível), a amostra e a confiança; o "?" explica o cálculo.</p><div id="igl-app"></div></section>
<section class="card" data-aba="evolucao"><h2>Sua evolução</h2><div data-draw="app-evolucao"></div></section>
<section class="card" id="contra-nos" data-aba="evolucao"><h2>Como seria jogar contra vocês</h2><div data-draw="app-contra-nos"></div></section>
<section class="card" id="quando" data-aba="evolucao"><h2>Quando você joga melhor</h2><div data-draw="app-quando"></div></section>
<section class="card" id="evolucao-rel" data-aba="evolucao"><h2>Recentes contra anteriores</h2><p class="note">As suas partidas mais recentes comparadas com as anteriores, nas métricas que mais pesam. Verde = melhorou, vermelho = piorou.</p><div data-draw="ev-rel"></div></section>
'''

corpo = '''</head><body><div id="cs-boot" role="status" aria-live="polite"><img src="/web/carregando.svg" alt="" width="132" height="132"><b>Analisador CS2</b><span>Carregando suas partidas…</span></div><div class="cs" data-read lang="pt-BR">
<header class="app-topo"><h1>CS2 · Análise</h1><div data-draw="app-status"></div></header>
<nav class="abas" data-x8="1" aria-label="Abas do programa">''' + ''.join(f'<button data-para="{a}">{t}</button>' for a, t in ABAS) + '''</nav>
<div class="ctl" id="ab-ctl" hidden><div class="fld"><span class="fld-l">Partida</span><select class="dash-select" data-draw="ab-sel" aria-label="Partida"></select></div></div>
<section class="card" id="hero" data-aba="inicio"><h2>Reveja esta jogada</h2><div data-draw="app-hero"></div></section>
<section class="card" data-aba="inicio"><h2>Início</h2><div data-draw="app-inicio"></div></section>
<section class="card" id="semana" data-aba="inicio"><h2>Foco da semana</h2><div data-draw="app-semana"></div></section>
<section class="card" id="metas" data-aba="inicio"><h2>Suas metas</h2><div data-draw="app-metas"></div></section>
<section class="card" id="quiz-eco" data-aba="treino"><h2>Quiz de economia</h2><div data-draw="app-quiz-eco"></div></section>
<section class="card" id="decisoes-todas" data-aba="treino"><h2>Treinar decisões</h2><div data-draw="td-lista"></div></section>
''' + SECOES + '''<section class="card" id="replay" data-aba="replay"><h2>Replay 2D</h2><p class="note ai-dica-at">Atalhos: espaço toca/pausa · ← → 5 s · ↑ ↓ round · 1 a 6 velocidade · F tela cheia · <button type="button" class="ai-linkb" onclick="window.csAjudaAtalhos()">ver todos (?)</button> · <button type="button" class="ai-linkb" onclick="window.csGravarLance &amp;&amp; window.csGravarLance()">🎬 Gravar vídeo deste trecho</button> · <button type="button" class="ai-linkb neb-bt" onclick="window.csNeblina()">🌫 Neblina de guerra</button> · <button type="button" class="ai-linkb" onclick="window.csAcertoSemKill &amp;&amp; window.csAcertoSemKill()">⭐ Salvar acerto sem kill</button></p><div data-draw="replay"></div></section>
<section class="card" id="ab-marcos" data-aba="replay"><h2>Comparar A/B por marco</h2><p class="note">Dois rounds no mesmo relógio, com o 0,0 s num marco escolhido em cada lado: a explosão de uma granada, a entrada numa região, o 1º tiro, o 1º dano, o plant ou o 1º contato visual. Cada lado mostra também o relógio original do round.</p><div data-draw="app-ab-marcos"></div></section>
<section class="card" id="comparar" data-aba="comparar"><h2>Comparar rounds</h2><p class="note">Escolha os rounds (filtros, uma região arrastando no radar e uma janela de tempo) e estude a mesma seleção de quatro jeitos: caminhos sobrepostos, mapa de calor, timings e granadas. Marque dois rounds para vê-los lado a lado no mesmo relógio, salve a seleção como playlist ou como recorte para aplicar de novo depois das próximas partidas.</p><div data-draw="app-comparar"></div></section>
<section class="card" id="comparar-ab" data-aba="comparar"><h2>Comparação A/B</h2><div data-draw="app-comparar-ab"></div></section>
<section class="card" id="modo-granada" data-aba="comparar"><h2>Modo Granada</h2><div data-draw="app-granadas"></div></section>
<section class="card" id="parecidos" data-aba="comparar"><h2>Rever decisão</h2><p class="note">Treine a leitura antes de ver o resultado: veja os segundos antes do contato com a neblina de guerra, responda o que sabia e o que pretendia, revele, descubra em que fase o lance ficou difícil (preparação, compromisso ou execução) e escolha o primeiro ajuste treinável. O "lance inédito" sorteia um duelo seu que você ainda não estudou.</p><div data-draw="app-parecidos"></div></section>
<section class="card" id="momentos" data-aba="replay"><h2>Seus melhores momentos</h2><div data-draw="app-momentos"></div></section>
<section class="card" id="busca-rounds" data-aba="replay"><h2>Buscar rounds</h2><p class="note">Marque os filtros para achar os rounds que quer rever; clique num round para abri-lo no replay acima.</p><div data-draw="app-busca"></div></section>
<section class="card" id="lances" data-aba="replay"><h2>Lances salvos</h2><div data-draw="ls-lista"></div></section>
<section class="card" id="playlists" data-aba="replay"><h2>Playlists</h2><div data-draw="pl14-lista"></div></section>
<section class="card" id="mais-jogadas" data-aba="execs"><h2>Mais jogadas por mapa</h2><div data-draw="app-jogadas"></div></section>
<section class="card" id="execs" data-aba="execs"><h2>Execs e táticas</h2><div data-draw="ex-taticas"></div></section>
<section class="card" data-aba="config"><h2>Configurações</h2><div data-draw="app-config"></div></section>
<section class="card" id="meus-dados" data-aba="config"><h2>Meus dados</h2><div data-draw="app-meus-dados"></div></section>
</div>
<script>
// dados vêm do programa (servidor local), carregados só quando uma aba pede
const D = {}, PEDIDO = {}, MOTIVO = {};   // MOTIVO: por que um conjunto pedido veio vazio (só informativo)
let agendado = null;
// só redesenha o que está à vista (a aba aberta e o topo); ao trocar de aba, o resto é desenhado
const visivel = (el) => { const s = el.closest('[data-aba]'); return !s || !s.hidden; };
const redesenha = () => {
  agendado = null;
  for (const k of Object.keys(window.dash)) {
    if (!k.startsWith('f_')) continue;
    const n = k.slice(2);
    if ([...document.querySelectorAll('[data-draw="' + n + '"]')].some(visivel)) window.dash.draw(n);
  }
};
window.csRedesenhaVisiveis = redesenha;
const agenda = () => { if (!agendado) agendado = setTimeout(redesenha, 30); };
window.csRecarregarDados = (nomes) => { for (const n of nomes) { delete D[n]; delete PEDIDO[n]; delete MOTIVO[n]; } agenda(); };
const CALC = {}, CALCV = {};
window.dash = { colors: ['#7cc4ff', '#F2C35B'], onData: () => {},
  calc(n, def) { CALC[n] = def; },
  data(n) {
    if (CALC[n]) {  // conjuntos calculados no navegador a partir de outros (dash.calc do painel)
      const ins = CALC[n].inputs.map((i) => window.dash.data(i));
      if (ins.some((x) => x.status === 'loading')) return { status: 'loading' };
      if (ins.some((x) => x.status !== 'ok')) return { status: 'missing' };
      const key = ins.map((x) => x.data), c = CALCV[n];
      if (c && c.key.every((v, i) => v === key[i])) return c.r;
      let r;
      try { r = { status: 'ok', data: CALC[n].fn(...key) }; } catch (e) { console.error(n, e); r = { status: 'missing' }; }
      CALCV[n] = { key, r }; return r;
    }
    if (n in D) return D[n] === null ? { status: 'missing', motivo: MOTIVO[n] || null } : { status: 'ok', data: D[n] };
    if (!PEDIDO[n]) {
      PEDIDO[n] = 1;
      // "missing" só depois da resposta: 404 = não encontrado; corpo que não é JSON = ilegível; sem resposta = rede
      fetch('/api/dados/' + encodeURIComponent(n))
        .then((r) => (r.ok ? r.json().catch(() => { MOTIVO[n] = 'ilegivel'; return null; }) : ((MOTIVO[n] = r.status === 404 ? 'nao_encontrado' : 'http_' + r.status), null)))
        .then((j) => { D[n] = j; agenda(); })
        .catch(() => { MOTIVO[n] = 'rede'; D[n] = null; agenda(); });
    }
    return { status: 'loading' };
  },
  draw(name, fn) {
    if (fn) this['f_' + name] = fn; else fn = this['f_' + name];
    if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      try { if (fn.mount) { if (!el._st) el._st = fn.mount(el); if (fn.update) fn.update(el, el._st); } else fn(el); } catch (e) { console.error(name, e); }
    });
  } };
const N = (v) => (v === null || v === undefined || v === '' ? null : +v);
var MAPA_KEY = { Dust2: 'de_dust2', Mirage: 'de_mirage', Inferno: 'de_inferno', Nuke: 'de_nuke', Ancient: 'de_ancient', Anubis: 'de_anubis', Cache: 'de_cache',
  Overpass: 'de_overpass', Train: 'de_train', Vertigo: 'de_vertigo', Cobble: 'de_cbble' };
window.csTip = function (el) {
  let t = el.querySelector('.tip');
  if (!t) { t = document.createElement('div'); t.className = 'tip'; t.hidden = true; el.appendChild(t); }
  return {
    show(ev, txt) { const b = el.getBoundingClientRect(); t.textContent = txt; t.hidden = false;
      const x = Math.min(ev.clientX - b.left + 10, b.width - t.offsetWidth - 4); t.style.left = Math.max(0, x) + 'px'; t.style.top = (ev.clientY - b.top - 30) + 'px'; },
    hide() { t.hidden = true; },
  };
};
const ptN = (v, d = 0) => (v == null || v === '' || isNaN(+v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })); window.ptN = ptN;
window.CS_RADAR_FB = { ''' + ", ".join(f"{m}: '/radar/{m}.png'" for m in MAPAS) + ''' };
</script>
'''
html = (head + '<link rel="stylesheet" href="/web/painel.css"><link rel="stylesheet" href="/web/app.css"><link rel="stylesheet" href="/web/tema.css"><link rel="stylesheet" href="/web/recon.css"><link rel="stylesheet" href="/web/igl.css"><link rel="stylesheet" href="/web/igl_playbook.css"><link rel="stylesheet" href="/web/igl_academy.css"><link rel="stylesheet" href="/web/igl_academy_im.css"><link rel="stylesheet" href="/web/igl_mapa.css"><link rel="stylesheet" href="/web/synq_central.css">' + corpo +
        '<script src="/web/js/d3.min.js"></script>' + ''.join(f'<script src="/web/js/{s}"></script>' for s in SCRIPTS) +
        '<script src="/web/novidades.js"></script><script src="/web/evidencia.js"></script><script src="/web/app.js"></script><script src="/web/marcos_ab.js"></script><script src="/web/efeito_gran.js"></script><script src="/web/meusdados.js"></script><script src="/web/tema.js"></script><script src="/web/recon.js"></script><script src="/web/mobile_nav.js"></script><script src="/web/carregando.js"></script><script src="/web/igl_playbook.js"></script><script src="/web/cs_jogador.js"></script><script src="/web/igl_academy_im.js"></script><script src="/web/igl_academy.js"></script><script src="/web/igl_academy2.js"></script><script src="/web/igl_mapa.js"></script><script src="/web/igl_mapa2.js"></script><script src="/web/igl_integracao.js"></script><script src="/web/igl.js"></script><script src="/web/synq_central.js"></script><script>(function(){const o=window.abMostrar;window.abMostrar=function(a){o(a);setTimeout(window.csRedesenhaVisiveis,0);};'
        'document.querySelectorAll(".abas button").forEach((b)=>{b.onclick=()=>window.abMostrar(b.dataset.para);});})();'
        'abMostrar("inicio"); window.dispatchEvent(new Event("load"));</script></body></html>')
open(os.path.join(WEB, 'index.html'), 'w', encoding='utf-8').write(html)
print('web pronto:', round(sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(WEB) for f in fs) / 1e6, 2), 'MB;',
      'recursos:', round(sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(REC) for f in fs) / 1e6, 2), 'MB')
