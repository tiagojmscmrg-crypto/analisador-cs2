// Guias por mapa: princípios do Guia prático de CS2 + funções e utilitárias desenhadas no radar.
const GU_RADAR = {
  de_dust2: '/radar/de_dust2.png', de_inferno: '/radar/de_inferno.png',
  de_cache: '/radar/de_cache.png', de_ancient: '/radar/de_ancient.png',
  de_nuke: '/radar/de_nuke.png', de_mirage: '/radar/de_mirage.png',
  de_anubis: '/radar/de_anubis.png',
};
const GU_COR_UTIL = { smoke: '#cbd5e1', flash: '#facc15', molotov: '#fb923c', he: '#ef4444' };
const GU_COR_LADO = { CT: '#5b9bd5', TR: '#e8a33d' };
window.csGuia = { mapa: 'Dust2', lado: 'TR' };

dash.calc('hist_mapa', {
  title: 'Seu histórico por mapa',
  description: 'Partidas, vitórias, K/D e ADR por mapa, somados da tabela de partidas.',
  inputs: ['partidas'],
  fn: (partidas) => {
    const m = new Map();
    for (const r of partidas) {
      const o = m.get(r.mapa) || { mapa: r.mapa, partidas: 0, vitorias: 0, kills: 0, deaths: 0, dano: 0, rounds: 0 };
      o.partidas += 1; o.vitorias += r.resultado === 'Vitória' ? 1 : 0;
      o.kills += +r.kills; o.deaths += +r.deaths; o.dano += +r.dano; o.rounds += +r.rounds;
      m.set(r.mapa, o);
    }
    return [...m.values()].map((o) => ({ mapa: o.mapa, partidas: o.partidas, vitorias: o.vitorias,
      kd: +(o.kills / Math.max(o.deaths, 1)).toFixed(2), adr: +(o.dano / Math.max(o.rounds, 1)).toFixed(1) }));
  },
});

for (const [id, key] of [['g-mapa', 'mapa'], ['g-lado', 'lado']]) {
  document.querySelectorAll('#' + id).forEach((sel) => {
    sel.addEventListener('change', () => {
      csGuia[key] = sel.value;
      for (const n of ['guia-radar', 'guia-lista', 'guia-hist']) dash.draw(n);
    });
  });
}

function guEl(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
const guRows = () => { const d = dash.data('guias'); return d.status === 'ok' ? (Array.isArray(d.data) ? d.data : (d.data && d.data.rows) || []) : null; };

dash.draw('guia-principios', (el) => {
  const rows = guRows();
  if (!rows) { el.textContent = '—'; return; }
  el.replaceChildren(...rows.filter((r) => r.tipo === 'principio').sort((a, b) => a.ordem - b.ordem).map((r) => {
    const c = guEl('div', 'gu-card');
    c.append(guEl('div', 'gu-card-h', r.titulo), guEl('div', 'gu-card-t', r.texto));
    return c;
  }));
});

dash.draw('guia-radar', (el) => {
  const rows = guRows();
  if (!rows) { el.textContent = '—'; return; }
  el.replaceChildren();
  const mapRows = rows.filter((r) => r.mapa === csGuia.mapa);
  const radar = (mapRows.find((r) => r.radar) || {}).radar;
  if (!radar) {
    el.append(guEl('div', 'gu-vazio', 'Ainda não há radar desta versão nova da Cobble nem demo sua nela. Assim que tiver uma demo da Cobble na pasta, eu desenho as posições aqui.'));
    return;
  }
  const base = radar.replace('_lower', '');
  const box = guEl('div', 'rmap'); const det = guEl('div', 'rdet', 'Passe o mouse num número ou numa seta para ler a dica.');
  el.append(box, det);
  const svg = d3.select(box).append('svg').attr('viewBox', '0 0 1024 1024').attr('role', 'img')
    .attr('aria-label', `Radar de ${csGuia.mapa} com funções e utilitárias do lado ${csGuia.lado}`);
  const defs = svg.append('defs');
  for (const [k, c] of Object.entries(GU_COR_UTIL)) {
    defs.append('marker').attr('id', 'gu-seta-' + k).attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5)
      .attr('markerWidth', 5).attr('markerHeight', 5).attr('orient', 'auto-start-reverse')
      .append('path').attr('d', 'M 0 0 L 10 5 L 0 10 z').style('fill', c);
  }
  svg.append('image').attr('href', GU_RADAR[base]).attr('width', 1024).attr('height', 1024);
  const show = (r) => {
    det.replaceChildren(guEl('div', 'rdet-h', r.tipo === 'util' ? `${r.lado} · ${r.titulo} · ${r.local}` : `${r.lado} · ${r.titulo} (${r.local}${String(r.radar).endsWith('_lower') ? ', andar de baixo' : ''})`),
      guEl('div', '', r.texto));
  };
  const utils = mapRows.filter((r) => r.tipo === 'util' && r.lado === csGuia.lado);
  svg.append('g').selectAll('line').data(utils).join('line')
    .attr('x1', (r) => +r.x).attr('y1', (r) => +r.y).attr('x2', (r) => +r.ox).attr('y2', (r) => +r.oy)
    .style('stroke', (r) => GU_COR_UTIL[r.granada]).style('stroke-width', 6).style('stroke-dasharray', '14 8')
    .attr('marker-end', (r) => `url(#gu-seta-${r.granada})`).style('cursor', 'pointer')
    .on('pointerenter', (ev, r) => show(r)).on('click', (ev, r) => show(r));
  svg.append('g').selectAll('circle').data(utils).join('circle')
    .attr('cx', (r) => +r.ox).attr('cy', (r) => +r.oy).attr('r', (r) => (r.granada === 'smoke' ? 30 : 18))
    .style('fill', (r) => GU_COR_UTIL[r.granada]).style('opacity', 0.45).style('pointer-events', 'none');
  const fun = mapRows.filter((r) => r.tipo === 'funcao' && r.lado === csGuia.lado).sort((a, b) => a.ordem - b.ordem);
  const g = svg.append('g').selectAll('g').data(fun).join('g').attr('transform', (r) => `translate(${+r.x},${+r.y})`).style('cursor', 'pointer')
    .on('pointerenter', (ev, r) => show(r)).on('click', (ev, r) => show(r));
  g.append('circle').attr('r', 20).style('fill', GU_COR_LADO[csGuia.lado]).style('stroke', '#000').style('stroke-width', 3);
  g.append('text').attr('text-anchor', 'middle').attr('dy', '0.36em').text((r, i) => i + 1)
    .style('font-size', '20px').style('font-weight', '800').style('fill', '#000').style('pointer-events', 'none');
  g.append('text').attr('x', 26).attr('dy', '0.36em').text((r) => r.titulo)
    .style('font-size', '20px').style('font-weight', '700').style('fill', '#fff').style('paint-order', 'stroke').style('stroke', '#000').style('stroke-width', 5)
    .style('pointer-events', 'none');
});

dash.draw('guia-lista', (el) => {
  const rows = guRows();
  if (!rows) { el.textContent = '—'; return; }
  el.replaceChildren();
  const mapRows = rows.filter((r) => r.mapa === csGuia.mapa);
  const res = mapRows.find((r) => r.tipo === 'resumo');
  if (res) el.append(guEl('p', 'gu-resumo', res.texto));
  const fun = mapRows.filter((r) => r.tipo === 'funcao' && r.lado === csGuia.lado).sort((a, b) => a.ordem - b.ordem);
  if (fun.length) {
    el.append(guEl('div', 'gu-sub', `Funções no ${csGuia.lado} (números no mapa)`));
    const ol = guEl('ol', 'gu-ol');
    for (const r of fun) { const li = guEl('li'); li.append(guEl('b', '', r.titulo + ': '), document.createTextNode(r.texto)); ol.append(li); }
    el.append(ol);
  }
  const ut = mapRows.filter((r) => r.tipo === 'util' && r.lado === csGuia.lado);
  if (ut.length) {
    el.append(guEl('div', 'gu-sub', 'Utilitárias-chave (setas no mapa)'));
    const ul = guEl('ul', 'gu-ol');
    for (const r of ut) {
      const li = guEl('li'); const sw = guEl('span', 'gu-sw'); sw.style.background = GU_COR_UTIL[r.granada];
      li.append(sw, guEl('b', '', r.titulo + ': '), document.createTextNode(r.texto)); ul.append(li);
    }
    el.append(ul);
  }
  const dicas = mapRows.filter((r) => r.tipo === 'dica');
  if (dicas.length) { const ul = guEl('ul', 'gu-ol'); dicas.forEach((r) => ul.append(guEl('li', '', r.texto))); el.append(guEl('div', 'gu-sub', 'Como começar'), ul); }
  const er = mapRows.filter((r) => r.tipo === 'erro');
  if (er.length) { el.append(guEl('div', 'gu-sub', 'Seu padrão neste mapa')); er.forEach((r) => el.append(guEl('p', 'gu-erro', r.texto))); }
});

dash.draw('guia-hist', (el) => {
  const d = dash.data('hist_mapa');
  if (d.status !== 'ok' || !d.data) { el.textContent = '—'; return; }
  el.classList.remove('dash-skeleton');
  const r = d.data.find((x) => x.mapa === csGuia.mapa);
  el.textContent = r ? `Suas partidas aqui: ${r.partidas} (${r.vitorias} vitórias) · K/D ${r.kd.toFixed(2).replace('.', ',')} · ADR ${r.adr.toFixed(1).replace('.', ',')}`
    : 'Você ainda não tem partida neste mapa nas demos analisadas.';
});

dash.draw('tb-funcoes', (tb) => {
  const d = dash.data('funcoes');
  if (d.status !== 'ok') { tb.replaceChildren(); return; }
  const fmt = (v, u) => (+v).toFixed(1).replace('.', ',') + (u ? ' ' + u : '');
  const cls = (r) => {
    if (r.melhor === 'neutro' || +r.voce === +r.colegas) return null;
    const bom = r.melhor === 'maior' ? +r.voce > +r.colegas : +r.voce < +r.colegas;
    return bom ? 'good' : 'bad';
  };
  d3.select(tb).selectAll('tr').data(d.data).join('tr').attr('data-key', (r) => encodeURIComponent(r.metrica))
    .selectAll('td').data((r) => [{ t: r.metrica }, { t: fmt(r.voce, r.unidade), c: cls(r) }, { t: fmt(r.colegas, r.unidade) }, { t: r.leitura, c: 'l wrap' }]).join('td')
    .attr('class', (x) => x.c || null).text((x) => x.t);
});
