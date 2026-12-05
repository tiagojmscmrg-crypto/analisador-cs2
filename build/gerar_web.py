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
SCRIPTS = ['mapas.js', 'cs_callouts_mw.js', 'apelidos.js', 'guias.js', 'replay3.js', 'coach.js', 'onda1.js', 'mira.js', 'abas.js'] + \
          [f'onda{i}.js' for i in range(2, 19)]
for s in SCRIPTS:
    open(os.path.join(WEB, 'js', s), 'w', encoding='utf-8').write(troca_blobs(open(f'{CS}/{s}', encoding='utf-8').read()))
shutil.copy('/home/claude/jt/node_modules/d3/dist/d3.min.js', os.path.join(WEB, 'js', 'd3.min.js'))
CSS = ['/home/claude/teste/rp2all.css', f'{CS}/coach.css', '/home/claude/teste/o1.css'] + \
      [f'{CS}/{c}' for c in ['onda2.css', 'onda4.css', 'onda6.css', 'onda7.css', 'onda9.css', 'onda10.css', 'onda11.css', 'onda12.css',
                             'onda13.css', 'onda14.css', 'onda15.css', 'onda16.css', 'onda17.css', 'onda18.css']] + \
      ['/home/claude/offline/servidor_extra.css']
open(os.path.join(WEB, 'painel.css'), 'w', encoding='utf-8').write('\n'.join(open(c, encoding='utf-8').read() for c in CSS if os.path.exists(c)))
head = open('/home/claude/prev/deb3.html', encoding='utf-8').read().split('</style>')[0] + '</style>'
head = head.replace('<head>', '<head><meta charset="utf-8"><title>Analisador CS2</title><meta name="viewport" content="width=device-width,initial-scale=1">', 1)

ABAS = [('inicio', 'Início'), ('debrief', 'Debrief'), ('replay', 'Replay 2D'), ('treino', 'Treinar decisões'), ('execs', 'Execs e táticas'),
        ('config', '⚙ Configurações')]
corpo = '''</head><body><div class="cs" data-read lang="pt-BR">
<header class="app-topo"><h1>CS2 · Análise</h1><div data-draw="app-status"></div></header>
<nav class="abas" data-x8="1" aria-label="Abas do programa">''' + ''.join(f'<button data-para="{a}">{t}</button>' for a, t in ABAS) + '''</nav>
<section class="card" data-aba="inicio"><h2>Início</h2><div data-draw="app-inicio"></div></section>
<section class="card" id="decisoes" data-aba="debrief"><h2>Três lances para revisar</h2><div data-draw="td-partida"></div></section>
<section class="card" id="lance-deb" data-aba="debrief"><h2>Debrief da partida</h2><div data-draw="lc-debrief"></div></section>
<section class="card" id="decisoes-todas" data-aba="treino"><h2>Treinar decisões</h2><div data-draw="td-lista"></div></section>
<section class="card" id="replay" data-aba="replay"><h2>Replay 2D</h2><div data-draw="replay"></div></section>
<section class="card" id="lances" data-aba="replay"><h2>Lances salvos</h2><div data-draw="ls-lista"></div></section>
<section class="card" id="playlists" data-aba="replay"><h2>Playlists</h2><div data-draw="pl14-lista"></div></section>
<section class="card" id="execs" data-aba="execs"><h2>Execs e táticas</h2><div data-draw="ex-taticas"></div></section>
<section class="card" data-aba="config"><h2>Configurações</h2><div data-draw="app-config"></div></section>
</div>
<script>
// dados vêm do programa (servidor local), carregados só quando uma aba pede
const D = {}, PEDIDO = {};
let agendado = null;
const redesenha = () => { agendado = null; for (const k of Object.keys(window.dash)) if (k.startsWith('f_')) window.dash.draw(k.slice(2)); };
const agenda = () => { if (!agendado) agendado = setTimeout(redesenha, 30); };
window.csRecarregarDados = (nomes) => { for (const n of nomes) { delete D[n]; delete PEDIDO[n]; } agenda(); };
window.dash = { colors: ['#7cc4ff', '#F2C35B'], calc: () => {}, onData: () => {},
  data(n) {
    if (n in D) return D[n] === null ? { status: 'missing' } : { status: 'ok', data: D[n] };
    if (!PEDIDO[n]) {
      PEDIDO[n] = 1;
      fetch('/api/dados/' + encodeURIComponent(n)).then((r) => (r.ok ? r.json() : null)).then((j) => { D[n] = j; agenda(); })
        .catch(() => { D[n] = null; agenda(); });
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
const ptN = (v, d = 0) => (v == null || v === '' || isNaN(+v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })); window.ptN = ptN;
window.CS_RADAR_FB = { ''' + ", ".join(f"{m}: '/radar/{m}.png'" for m in MAPAS) + ''' };
</script>
'''
html = (head + '<link rel="stylesheet" href="/web/painel.css"><link rel="stylesheet" href="/web/app.css">' + corpo +
        '<script src="/web/js/d3.min.js"></script>' + ''.join(f'<script src="/web/js/{s}"></script>' for s in SCRIPTS) +
        '<script src="/web/app.js"></script><script>abMostrar("inicio"); window.dispatchEvent(new Event("load"));</script></body></html>')
open(os.path.join(WEB, 'index.html'), 'w', encoding='utf-8').write(html)
print('web pronto:', round(sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(WEB) for f in fs) / 1e6, 2), 'MB;',
      'recursos:', round(sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(REC) for f in fs) / 1e6, 2), 'MB')
