const RADAR = { de_overpass: '/radar/de_overpass.png', de_train: '/radar/de_train.png', de_vertigo: '/radar/de_vertigo.png',
  de_dust2: '/radar/de_dust2.png',
  de_inferno: '/radar/de_inferno.png',
  de_cache: '/radar/de_cache.png',
  de_ancient: '/radar/de_ancient.png',
  de_nuke: '/radar/de_nuke.png',
  de_nuke_lower: '/radar/de_nuke_lower.png',
  de_mirage: '/radar/de_mirage.png',
  de_anubis: '/radar/de_anubis.png',
};
window.csMap = { radar: 'de_dust2', camada: 'erros', lado: '', partida: '15', round: '' };

const AMARELO = '#facc15', LARANJA = '#fb923c', AZUL = '#60a5fa', CINZA_CLARO = '#cbd5e1';
const OK = 'var(--color-ok)', BAD = 'var(--color-bad)', MUTED = 'var(--cds-chart-muted)';
// pos: 'eu' = ponto principal onde você estava; 'util' = ponto principal onde a granada estourou
const CAMADAS = {
  morte: { pos: 'eu', tipos: ['morte'], cor: { morte: BAD }, nome: { morte: 'você morreu aqui' }, outro: 'quem te matou' },
  abertura: { pos: 'eu', tipos: ['abertura_vencida', 'abertura_perdida'], cor: { abertura_vencida: OK, abertura_perdida: BAD },
    nome: { abertura_vencida: 'abertura vencida', abertura_perdida: 'abertura perdida' }, outro: 'adversário do duelo' },
  kill: { pos: 'eu', tipos: ['kill'], cor: { kill: OK }, nome: { kill: 'você matou daqui' }, outro: 'onde estava a vítima' },
  flash: { pos: 'util', tipos: ['flash_aliado', 'flash_ambos', 'flash_inimigo', 'flash_nada'],
    cor: { flash_aliado: BAD, flash_ambos: AMARELO, flash_inimigo: OK, flash_nada: MUTED },
    nome: { flash_aliado: 'só cegou aliado', flash_ambos: 'cegou aliado e inimigo', flash_inimigo: 'só cegou inimigo', flash_nada: 'não cegou ninguém' },
    outro: 'onde você lançou', nota: 'O número na bolinha é quantas pessoas a flash cegou.' },
  he: { pos: 'util', tipos: ['he_inimigo', 'he_aliado', 'he_nada'], cor: { he_inimigo: OK, he_aliado: BAD, he_nada: MUTED },
    nome: { he_inimigo: 'deu dano em inimigo', he_aliado: 'acertou aliado', he_nada: 'não deu dano' },
    outro: 'onde você lançou', nota: 'O número na bolinha é o dano total em inimigos.' },
  molotov: { pos: 'util', tipos: ['molotov_inimigo', 'molotov_aliado', 'molotov_nada'], cor: { molotov_inimigo: OK, molotov_aliado: BAD, molotov_nada: MUTED },
    nome: { molotov_inimigo: 'deu dano em inimigo', molotov_aliado: 'acertou aliado', molotov_nada: 'não deu dano' },
    outro: 'onde você lançou', nota: 'A bolinha é onde o fogo pegou. O número é o dano total em inimigos.' },
  smoke: { pos: 'util', tipos: ['smoke'], cor: { smoke: CINZA_CLARO }, nome: { smoke: 'onde a smoke estourou' }, outro: 'onde você lançou' },
  reacao: { pos: 'eu', tipos: ['reacao_rapida', 'reacao_media', 'reacao_lenta', 'reacao_prefire', 'reacao_sem'],
    cor: { reacao_rapida: OK, reacao_media: AMARELO, reacao_lenta: BAD, reacao_prefire: AZUL, reacao_sem: '#111' },
    nome: { reacao_rapida: 'reagiu em até 0,25 s', reacao_media: 'reagiu entre 0,25 e 0,5 s', reacao_lenta: 'reagiu depois de 0,5 s',
      reacao_prefire: 'já estava atirando', reacao_sem: 'não reagiu' },
    outro: 'onde o inimigo estava quando apareceu',
    nota: 'Ponto = onde você estava quando o inimigo apareceu para você (sinal de "avistado" do jogo, aproximado). Reação = seu primeiro tiro ou granada depois disso.' },
  erros: { pos: 'mix', tipos: ['acerto', 'erro'], cor: { acerto: OK, erro: BAD },
    nome: { acerto: 'acerto (kill, abertura vencida, granada útil)', erro: 'erro (abertura perdida, morte isolada, granada perdida ou em aliado)' },
    outro: 'o outro lado da jogada',
    nota: 'Erros: abertura perdida, morte com colega a mais de 20 m (ou sem colega), flash que só cegou aliado, HE/molotov sem dano, reação depois de 0,5 s. Acertos: kill, abertura vencida, flash que só cegou inimigo, HE/molotov com dano em inimigo.',
    classe: (r) => {
      const c = r.camada;
      if (['kill', 'abertura_vencida', 'flash_inimigo'].includes(c)) return 'acerto';
      if ((c === 'he_dano' || c === 'molotov_dano') && !(+r.dano_aliado > 0)) return 'acerto';
      if (['abertura_perdida', 'he_nada', 'molotov_nada', 'reacao_lenta', 'reacao_sem'].includes(c)) return 'erro';
      if (c === 'flash_aliado' && !String(r.detalhe).includes('cegou inimigos')) return 'erro';
      if (c === 'morte' && (!num(r.dist_m) || +r.dist_m > 20)) return 'erro';
      return null;
    } },
  sugestao: { pos: 'eu', tipos: ['sug_mapa', 'sug_morte'], cor: { sug_mapa: AZUL, sug_morte: LARANJA },
    nome: { sug_mapa: 'sugestão de jogada (a seta mostra o que fazer)', sug_morte: 'morte com sugestão' },
    outro: 'quem te matou / alvo da seta', nota: 'Linha laranja tracejada = onde estava o colega mais perto quando você morreu.' },
};

function tipoDe(r) {
  const c = r.camada;
  if (c === 'flash_aliado' && String(r.detalhe).includes('cegou inimigos')) return 'flash_ambos';
  if (c === 'he_dano' || c === 'molotov_dano') {
    const base = c.split('_')[0];
    return (+r.dano_aliado > 0) ? base + '_aliado' : base + '_inimigo';
  }
  return c;
}

// "cegou aliados: A (1.5s); cegou inimigos: B (3.1s)"  /  "acertou inimigos: A (12), B (30)"
function itens(detalhe, verbo) {
  const out = [];
  for (const parte of String(detalhe || '').split(';')) {
    const m = parte.trim().match(new RegExp('^' + verbo + ' (aliados|inimigos): (.*)$'));
    if (!m) continue;
    const re = /(.+?) \((\d+(?:\.\d+)?)s?\)(?:, |$)/g;
    let x;
    while ((x = re.exec(m[2])) !== null) out.push({ nome: x[1], lado: m[1] === 'aliados' ? 'Aliado' : 'Inimigo', v: +x[2] });
  }
  return out.sort((a, b) => b.v - a.v);
}

dash.calc('flash_mapa', {
  title: 'Suas flashes por mapa',
  description: 'Flashes que você lançou em cada mapa, separadas por quem cegaram (mais de 1 segundo).',
  inputs: ['posicoes'],
  fn: (posicoes) => {
    const m = new Map();
    for (const r of posicoes) {
      if (!String(r.camada).startsWith('flash')) continue;
      const o = m.get(r.mapa) || { mapa: r.mapa, flashes: 0, cegou_aliado: 0, so_inimigo: 0, nada: 0 };
      o.flashes += 1;
      if (r.camada === 'flash_aliado') o.cegou_aliado += 1; else if (r.camada === 'flash_inimigo') o.so_inimigo += 1; else o.nada += 1;
      m.set(r.mapa, o);
    }
    return [...m.values()].map((o) => ({ ...o, pct_aliado: +(100 * o.cegou_aliado / o.flashes).toFixed(0) })).sort((a, b) => b.flashes - a.flashes);
  },
});

const tipoL = (r, c) => (c.classe ? c.classe(r) : tipoDe(r));
const ehUtil = (r) => /^(flash|he|molotov|smoke)/.test(String(r.camada));

function filtrar(rows) {
  const c = CAMADAS[csMap.camada];
  return rows.filter((r) => r.radar === csMap.radar && c.tipos.includes(tipoL(r, c)) && (!csMap.lado || r.lado === csMap.lado)
    && (!csMap.partida || String(r.partida) === csMap.partida) && (!csMap.round || String(r.round) === csMap.round));
}

for (const [id, key] of [['sel-mapa', 'radar'], ['sel-camada', 'camada'], ['sel-lado', 'lado'], ['sel-partida', 'partida']]) {
  document.querySelectorAll('#' + id).forEach((sel) => {
    sel.addEventListener('change', () => {
      csMap[key] = sel.value;
      if (key === 'partida' || key === 'radar') { csMap.round = ''; dash.draw('sel-round'); }
      dash.draw('ch-radar'); dash.draw('radar-legenda');
    });
  });
}

const num = (v) => v !== '' && v != null && !isNaN(+v);
const fmtT = (t) => { t = Math.max(0, Math.round(+t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

function linhaBarra(det, lado, nome, v, max, rotulo) {
  const row = document.createElement('div'); row.className = 'rdet-row';
  const tag = document.createElement('span'); tag.className = 'rdet-tag ' + (lado === 'Aliado' ? 'al' : 'in'); tag.textContent = lado;
  const n = document.createElement('span'); n.className = 'rdet-nome'; n.textContent = nome;
  const bw = document.createElement('span'); bw.className = 'rdet-barw';
  const b = document.createElement('span'); b.className = 'rdet-bar ' + (lado === 'Aliado' ? 'al' : 'in');
  b.style.width = Math.min(100, 100 * v / max) + '%'; bw.append(b);
  const s = document.createElement('span'); s.className = 'rdet-s'; s.textContent = rotulo;
  row.append(tag, n, bw, s); det.append(row);
}

function texto(det, t, cls) { const p = document.createElement('div'); if (cls) p.className = cls; p.textContent = t; det.append(p); }

function mostrarDetalhe(det, r, c) {
  det.replaceChildren();
  let h = `Partida #${r.partida} · ${r.mapa}`;
  if (num(r.round)) h += ` · round ${r.round}`;
  if (r.relogio) h += ` · relógio ${r.relogio}`;
  if (num(r.t) && +r.t >= 0) h += ` (${fmtT(r.t)} de round)`;
  if (r.lado) h += ` · ${r.lado}`;
  if (r.arma) h += ` · ${r.arma}`;
  texto(det, h, 'rdet-h');
  if (c.classe) texto(det, c.classe(r) === 'erro' ? 'Erro' : 'Acerto', 'rdet-tag2 ' + (c.classe(r) === 'erro' ? 'al' : 'in'));
  const rc = String(r.camada);
  const cam = c.classe ? (rc.startsWith('flash') ? 'flash' : rc.startsWith('he') ? 'he' : rc.startsWith('molotov') ? 'molotov' : rc.startsWith('sug') ? 'sugestao' : rc) : csMap.camada;
  if (cam === 'flash') {
    const l = itens(r.detalhe, 'cegou');
    if (!l.length) return texto(det, 'Não cegou ninguém por mais de 1 segundo.');
    l.forEach((x) => linhaBarra(det, x.lado, x.nome, x.v, 6, x.v.toFixed(1).replace('.', ',') + ' s'));
    return;
  }
  if (cam === 'he' || cam === 'molotov') {
    const l = itens(r.detalhe, 'acertou');
    if (!l.length) return texto(det, 'Não deu dano em ninguém.');
    l.forEach((x) => linhaBarra(det, x.lado, x.nome, x.v, 100, `${x.v} de dano`));
    texto(det, `Total em inimigos: ${+r.dano || 0}` + (+r.dano_aliado > 0 ? ` · em aliados: ${+r.dano_aliado}` : ''), 'rdet-tot');
    return;
  }
  if (cam === 'sugestao') return texto(det, r.detalhe, 'rdet-sug');
  String(r.detalhe || '').split(';').forEach((t) => t.trim() && texto(det, t.trim().replace(/^./, (ch) => ch.toUpperCase())));
}

dash.draw('sel-round', (sel) => {
  const d = dash.data('posicoes');
  const rs = d.status === 'ok' ? [...new Set(d.data.filter((r) => num(r.round) && r.radar.replace('_lower', '') === csMap.radar.replace('_lower', '')
    && (!csMap.partida || String(r.partida) === csMap.partida)).map((r) => +r.round))].sort((a, b) => a - b) : [];
  sel.replaceChildren(new Option('Todos os rounds', ''), ...rs.map((r) => new Option(`Round ${r}`, String(r))));
  sel.value = csMap.round;
  sel.onchange = () => { csMap.round = sel.value; dash.draw('ch-radar'); dash.draw('radar-legenda'); };
});

const resumo = (r) => {
  const t = String(r.detalhe || '').split(';')[0];
  return t.length > 70 ? t.slice(0, 68) + '…' : t;
};

dash.draw('ch-radar', (el) => {
  const d = dash.data('posicoes');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'Não foi possível carregar as posições.' : '—'; return; }
  el.replaceChildren();
  const c = CAMADAS[csMap.camada];
  const rows = filtrar(d.data).sort((a, b) => (+a.partida - +b.partida) || (+a.round - +b.round) || (+a.t - +b.t));
  const U = (r) => (c.pos === 'mix' ? ehUtil(r) : c.pos === 'util');
  const box = document.createElement('div'); box.className = 'rmap';
  const zoomBar = document.createElement('div'); zoomBar.className = 'rzoom';
  const bIn = document.createElement('button'); bIn.textContent = '+'; bIn.title = 'Aproximar';
  const bOut = document.createElement('button'); bOut.textContent = '−'; bOut.title = 'Afastar';
  const bRst = document.createElement('button'); bRst.textContent = '⟲'; bRst.title = 'Voltar ao mapa inteiro';
  zoomBar.append(bIn, bOut, bRst);
  const det = document.createElement('div'); det.className = 'rdet';
  det.textContent = 'Toque ou clique num ponto. Se houver vários juntos, aparece a lista de todos para você escolher. Use a roda do mouse (ou os botões +/−) para dar zoom e arrastar o mapa.';
  const lista = document.createElement('div'); lista.className = 'rlista';
  box.append(zoomBar);
  el.append(box, det, lista);
  const svg = d3.select(box).append('svg').attr('viewBox', '0 0 1024 1024').attr('role', 'img')
    .attr('aria-label', `Radar do mapa com ${rows.length} marcações: ${csMap.camada}`);
  svg.append('defs').append('marker').attr('id', 'cs-seta').attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5)
    .attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto-start-reverse')
    .append('path').attr('d', 'M 0 0 L 10 5 L 0 10 z').style('fill', AZUL);
  const world = svg.append('g');
  world.append('image').attr('href', RADAR[csMap.radar]).attr('width', 1024).attr('height', 1024);
  const g = world.append('g');
  const has = (r) => num(r.ox) && num(r.oy);
  const cor = (r) => c.cor[tipoL(r, c)];
  const P = (r) => (U(r) ? [+r.ox, +r.oy] : [+r.x, +r.y]);
  const O = (r) => (U(r) ? [+r.x, +r.y] : [+r.ox, +r.oy]);
  const sug = rows.filter((r) => num(r.tx) && num(r.ty) && tipoDe(r) === 'sug_morte');
  g.selectAll('line.tm').data(sug).join('line').attr('class', 'tm')
    .attr('x1', (r) => +r.x).attr('y1', (r) => +r.y).attr('x2', (r) => +r.tx).attr('y2', (r) => +r.ty)
    .attr('vector-effect', 'non-scaling-stroke').style('stroke', LARANJA).style('stroke-width', 2.5).style('stroke-dasharray', '8 6');
  const lines = g.selectAll('line.ln').data(rows.filter(has)).join('line').attr('class', 'ln')
    .attr('x1', (r) => P(r)[0]).attr('y1', (r) => P(r)[1]).attr('x2', (r) => O(r)[0]).attr('y2', (r) => O(r)[1])
    .attr('vector-effect', 'non-scaling-stroke')
    .style('stroke', (r) => (tipoDe(r) === 'sug_mapa' ? AZUL : U(r) ? cor(r) : 'rgba(255,255,255,.6)'))
    .style('stroke-width', (r) => (tipoDe(r) === 'sug_mapa' ? 4 : 2))
    .style('stroke-dasharray', (r) => (U(r) ? '6 5' : null))
    .attr('marker-end', (r) => (tipoDe(r) === 'sug_mapa' ? 'url(#cs-seta)' : null)).style('opacity', 0.8);
  const outros = g.selectAll('g.o').data(rows.filter((r) => has(r) && tipoDe(r) !== 'sug_mapa')).join('g').attr('class', 'o');
  outros.append('circle').attr('r', 5).style('fill', (r) => (U(r) ? 'white' : 'none')).style('stroke', 'white').style('stroke-width', 2).style('opacity', 0.9);
  const tms = g.selectAll('g.tm').data(sug).join('g').attr('class', 'tm');
  tms.append('circle').attr('r', 6).style('fill', LARANJA).style('stroke', 'black');
  const pts = g.selectAll('g.p').data(rows).join('g').attr('class', 'p').style('cursor', 'pointer');
  const raio = (r) => (tipoDe(r) === 'sug_mapa' ? 16 : U(r) ? 13 : 10);
  pts.append('circle').attr('r', raio).style('fill', cor).style('stroke', 'black').style('stroke-width', 2).style('opacity', 0.95);
  const rot = (r) => {
    if (c.classe) return c.classe(r) === 'erro' ? '✕' : '✓';
    if (csMap.camada === 'flash') { const n = itens(r.detalhe, 'cegou').length; return n || ''; }
    if (csMap.camada === 'he' || csMap.camada === 'molotov') return +r.dano > 0 ? +r.dano : '';
    if (tipoDe(r) === 'sug_mapa') return '!';
    return '';
  };
  const txt = pts.append('text').attr('text-anchor', 'middle').attr('dy', '0.35em').style('font-size', '13px').style('font-weight', '700')
    .style('fill', 'black').style('pointer-events', 'none').text(rot);

  // zoom: os pontos mantêm o tamanho na tela; textos de pontos sobrepostos somem até dar zoom
  let k = 1;
  const place = () => {
    pts.attr('transform', (r) => `translate(${P(r)[0]},${P(r)[1]}) scale(${1 / Math.sqrt(k)})`);
    outros.attr('transform', (r) => `translate(${O(r)[0]},${O(r)[1]}) scale(${1 / Math.sqrt(k)})`);
    tms.attr('transform', (r) => `translate(${+r.tx},${+r.ty}) scale(${1 / Math.sqrt(k)})`);
    const usados = []; const vis = new Set();
    rows.forEach((r) => { const [x, y] = P(r); if (usados.every(([a, b]) => Math.hypot(a - x, b - y) * k > 26)) { usados.push([x, y]); vis.add(r); } });
    txt.style('display', (r) => (vis.has(r) ? null : 'none'));
  };
  const zoom = d3.zoom().scaleExtent([1, 8]).translateExtent([[0, 0], [1024, 1024]])
    .on('zoom', (ev) => { k = ev.transform.k; world.attr('transform', ev.transform); place(); });
  svg.call(zoom);
  place();
  bIn.onclick = () => svg.transition().duration(250).call(zoom.scaleBy, 1.8);
  bOut.onclick = () => svg.transition().duration(250).call(zoom.scaleBy, 1 / 1.8);
  bRst.onclick = () => svg.transition().duration(250).call(zoom.transform, d3.zoomIdentity);

  let sel = null;
  const destacar = (lst) => {
    const s = new Set(lst);
    pts.select('circle').style('stroke', (x) => (s.has(x) ? 'white' : 'black')).style('stroke-width', (x) => (s.has(x) ? 5 : 2));
    pts.style('opacity', (x) => (s.size && !s.has(x) ? 0.35 : 1));
    lines.style('opacity', (x) => (s.size && !s.has(x) ? 0.15 : 0.8));
    lista.querySelectorAll('tr[data-i]').forEach((tr) => tr.classList.toggle('on', s.has(rows[+tr.dataset.i])));
  };
  const mostrarUm = (r, grupo) => {
    mostrarDetalhe(det, r, c);
    destacar([r]);
    if (grupo && grupo.length > 1) {
      const v = document.createElement('button'); v.className = 'rvoltar'; v.textContent = `← voltar para os ${grupo.length} eventos deste ponto`;
      v.onclick = () => mostrarGrupo(grupo); det.prepend(v);
    }
  };
  const mostrarGrupo = (grupo) => {
    det.replaceChildren();
    texto(det, `${grupo.length} eventos neste ponto — escolha um:`, 'rdet-h');
    for (const r of grupo) {
      const b = document.createElement('button'); b.className = 'ritem';
      const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = cor(r);
      const tx = document.createElement('span');
      tx.textContent = `#${r.partida} · R${num(r.round) ? r.round : '–'} · ${r.relogio || ''} · ${c.nome[tipoL(r, c)] || ''} · ${resumo(r)}`;
      b.append(sw, tx); b.onclick = () => mostrarUm(r, grupo); det.append(b);
    }
    destacar(grupo);
  };
  const vizinhos = (r) => { const [x, y] = P(r); return rows.filter((o) => { const [a, b] = P(o); return Math.hypot(a - x, b - y) * k <= 24; }); };
  pts.on('click', (ev, r) => {
    ev.stopPropagation();
    const grupo = vizinhos(r);
    sel = r;
    if (grupo.length > 1) mostrarGrupo(grupo); else mostrarUm(r);
  });
  pts.on('pointerenter', (ev, r) => { if (!sel) { const grupo = vizinhos(r); if (grupo.length > 1) mostrarGrupo(grupo); else mostrarDetalhe(det, r, c); } });
  svg.on('click', () => { sel = null; destacar([]); });

  // lista de eventos em ordem de tempo
  const MAX = 150;
  const h = document.createElement('div'); h.className = 'rlista-h';
  h.textContent = rows.length ? `Eventos em ordem de tempo (${rows.length}${rows.length > MAX ? `, mostrando os ${MAX} primeiros — filtre por round para ver todos` : ''}). Clique numa linha para ver no mapa.` : 'Nenhum evento neste filtro.';
  lista.append(h);
  if (rows.length) {
    const wrap = document.createElement('div'); wrap.className = 'tw rlista-tw';
    const tb = document.createElement('table');
    const th = document.createElement('tr');
    for (const t of ['Partida', 'Round', 'Relógio', 'Lado', 'O quê', 'Detalhe']) { const e = document.createElement('th'); e.textContent = t; th.append(e); }
    const thead = document.createElement('thead'); thead.append(th); tb.append(thead);
    const body = document.createElement('tbody');
    rows.slice(0, MAX).forEach((r, i) => {
      const tr = document.createElement('tr'); tr.dataset.i = i;
      const cells = [`#${r.partida}`, num(r.round) ? r.round : '–', r.relogio || '', r.lado || '', null, resumo(r)];
      cells.forEach((v, j) => {
        const td = document.createElement('td');
        if (j === 4) { const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = cor(r); td.append(sw, document.createTextNode(' ' + (c.nome[tipoL(r, c)] || ''))); td.className = 'l'; }
        else { td.textContent = v; if (j === 5) td.className = 'l wrap'; }
        tr.append(td);
      });
      tr.onclick = () => {
        sel = r; mostrarUm(r);
        const [x, y] = P(r);
        svg.transition().duration(350).call(zoom.transform, d3.zoomIdentity.translate(512, 512).scale(3).translate(-x, -y));
        box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
      body.append(tr);
    });
    tb.append(body); wrap.append(tb); lista.append(wrap);
  }
});

dash.draw('radar-legenda', (el) => {
  const d = dash.data('posicoes');
  if (d.status !== 'ok') { el.textContent = '—'; return; }
  const c = CAMADAS[csMap.camada];
  const rows = filtrar(d.data);
  el.replaceChildren();
  for (const t of c.tipos) {
    const n = rows.filter((r) => tipoL(r, c) === t).length;
    const item = document.createElement('div'); item.className = 'lg';
    const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = c.cor[t];
    const tx = document.createElement('span'); tx.textContent = `${n} · ${c.nome[t]}`;
    item.append(sw, tx); el.append(item);
  }
  const o = document.createElement('div'); o.className = 'lg';
  const sw = document.createElement('span'); sw.className = 'sw o';
  const tx = document.createElement('span'); tx.textContent = `círculo branco · ${c.outro}`;
  o.append(sw, tx); el.append(o);
  if (csMap.camada === 'reacao') {
    const v = rows.filter((r) => num(r.reacao_s) && +r.reacao_s > 0).map((r) => +r.reacao_s).sort((a, b) => a - b);
    if (v.length) {
      const med = v[Math.floor(v.length / 2)];
      const e = document.createElement('div'); e.className = 'lg';
      e.textContent = `Reação mediana neste filtro: ${med.toFixed(2).replace('.', ',')} s (${v.length} duelos).`; el.append(e);
    }
  }
  if (c.nota) { const e = document.createElement('div'); e.className = 'lg'; e.textContent = c.nota; el.append(e); }
  if (!rows.length) { const e = document.createElement('div'); e.className = 'lg'; e.textContent = 'Nada neste filtro.'; el.append(e); }
});

dash.draw('tb-flash-mapa', (tb) => {
  const d = dash.data('flash_mapa');
  if (d.status !== 'ok' || !d.data) { tb.replaceChildren(); return; }
  d3.select(tb).selectAll('tr').data(d.data).join('tr').attr('data-key', (r) => encodeURIComponent(r.mapa))
    .selectAll('td').data((r) => [r.mapa, r.flashes, r.cegou_aliado, r.so_inimigo, r.nada, r.pct_aliado + '%']).join('td').text((v) => v);
});
