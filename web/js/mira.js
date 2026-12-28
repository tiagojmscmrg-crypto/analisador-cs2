// Aba Mira: parar antes de atirar, primeira bala, cabeça, mira quando o inimigo aparece, reação e por que você morreu.
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const bool = (v) => String(v).toLowerCase() === 'true';
  const num = (v) => v !== '' && v != null && !isNaN(+v);
  const fmt = (v, d) => (num(v) ? (+v).toFixed(d == null ? 0 : d).replace('.', ',') : '–');
  const med = (a) => { const v = a.filter(num).map(Number).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
  const avg = (a) => { const v = a.filter(num).map(Number); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const CAUSA = {
    reagiu_depois: ['Ele acertou primeiro', '#ff6b7a'], de_costas: ['Pego de lado ou pelas costas', '#f0a640'], sem_reagir: ['Não chegou a atirar', '#e0517a'],
    errou: ['Atirou primeiro e errou', '#c084fc'], andando: ['Atirou andando', '#facc15'], cego: ['Estava cego', '#e5e7eb'],
    recarregando: ['Recarregando', '#60a5fa'], troca_justa: ['Duelo disputado', '#8fdca8'], outro: ['Outro', '#6b7280'],
  };

  function reacoes(partida) {
    // mesma fonte da seção "Tempo de reação": duelos medidos (contato estimado → 1º tiro)
    const R = dash.data('reacao'); if (R.status !== 'ok' || !R.data) return [];
    return (R.data.duelos || []).filter((d) => num(d.reacao) && +d.reacao >= 0 && (!partida || String(d.partida) === partida)).map((d) => +d.reacao);
  }

  dash.draw('mi-tiles', (box) => {
    const J = dash.data('mira_jogadores');
    if (J.status !== 'ok') { box.textContent = J.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
    box.replaceChildren();
    const eu = J.data.filter((r) => bool(r.eu));
    const euP = eu.find((r) => String(r.partida) === csAba.partida) || {};
    const lobby = J.data.filter((r) => String(r.partida) === csAba.partida && !bool(r.eu));
    const time = lobby.filter((r) => r.time === 'meu');
    const tiles = [
      { t: 'Tempo estimado do contato ao 1º tiro', v: med(reacoes(csAba.partida)), d: 2, suf: ' s', geral: med(reacoes('')), menor: true, vazio: dash.data('reacao').status === 'ok' ? 'sem duelo medido nesta partida' : 'carregando…',
        info: 'Do instante estimado em que o inimigo fica visível para você até o seu primeiro tiro (mediana dos duelos medidos).' },
      { t: 'Parado ao atirar', v: euP.parado_pct, suf: '%', geral: avg(eu.map((r) => r.parado_pct)), lob: avg(lobby.map((r) => r.parado_pct)), tim: avg(time.map((r) => r.parado_pct)),
        info: 'Rajadas em que você estava parado (ou quase) na primeira bala: o counter-strafe.' },
      { t: 'Precisão da 1ª bala', v: euP.primeira_bala_pct, suf: '%', geral: avg(eu.map((r) => r.primeira_bala_pct)), lob: avg(lobby.map((r) => r.primeira_bala_pct)), tim: avg(time.map((r) => r.primeira_bala_pct)),
        info: 'Rajadas em que a primeira bala acertou alguém.' },
      { t: 'Acertos na cabeça', v: euP.cabeca_pct, suf: '%', geral: avg(eu.map((r) => r.cabeca_pct)), lob: avg(lobby.map((r) => r.cabeca_pct)), tim: avg(time.map((r) => r.cabeca_pct)),
        info: 'De todos os seus acertos com arma de fogo, quantos foram na cabeça.' },
      { t: 'Mira quando o inimigo aparece', v: euP.mira_graus, d: 1, suf: '°', geral: avg(eu.map((r) => r.mira_graus)), menor: true,
        info: `Distância (em graus) entre sua mira e a cabeça do inimigo no instante em que ele aparece para você. ${num(euP.mira_ate_5) ? fmt(euP.mira_ate_5) + '% das vezes ficou em até 5°.' : ''}` },
    ];
    const grid = el('div', 'mi-grid');
    for (const x of tiles) {
      const c = el('div', 'mi-tile');
      c.append(el('div', 'mi-t', x.t));
      const big = el('div', 'mi-v', num(x.v) ? fmt(x.v, x.d) + x.suf : '—');
      if (!num(x.v)) big.title = x.vazio || 'dado indisponível nesta partida';
      if (num(x.v) && x.geral != null) big.classList.add((x.menor ? +x.v <= x.geral : +x.v >= x.geral) ? 'good' : 'bad');
      c.append(big);
      const cmp = [];
      if (x.geral != null) cmp.push(`sua média nas partidas: ${fmt(x.geral, x.d)}${x.suf}`);
      if (x.tim != null) cmp.push(`seu time nesta partida: ${fmt(x.tim, x.d)}${x.suf}`);
      if (x.lob != null) cmp.push(`os outros 9: ${fmt(x.lob, x.d)}${x.suf}`);
      c.append(el('div', 'mi-c', num(x.v) ? cmp.join(' · ') : (x.vazio || 'dado indisponível nesta partida')), el('div', 'mi-i', x.info));
      grid.append(c);
    }
    box.append(grid);
  });

  dash.draw('mi-evol', (box) => {
    const J = dash.data('mira_jogadores');
    if (J.status !== 'ok') { box.textContent = 'Carregando…'; return; }
    box.replaceChildren();
    const eu = J.data.filter((r) => bool(r.eu)).sort((a, b) => +a.partida - +b.partida);
    const reac = eu.map((r) => ({ partida: +r.partida, v: med(reacoes(String(r.partida))) }));
    const series = [
      ['Parado ao atirar (%)', eu.map((r) => ({ partida: +r.partida, v: num(r.parado_pct) ? +r.parado_pct : null }))],
      ['Precisão da 1ª bala (%)', eu.map((r) => ({ partida: +r.partida, v: num(r.primeira_bala_pct) ? +r.primeira_bala_pct : null }))],
      ['Acertos na cabeça (%)', eu.map((r) => ({ partida: +r.partida, v: num(r.cabeca_pct) ? +r.cabeca_pct : null }))],
      ['Tempo de reação (s)', reac],
    ];
    const grid = el('div', 'mi-evol');
    const tip = csTip(box);
    for (const [nome, pts] of series) {
      const c = el('div', 'mi-ev'); c.append(el('div', 'mi-t', nome));
      const W = 280, H = 90, M = 6;
      const v = pts.filter((p) => p.v != null);
      const svg = d3.select(c).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'mi-spark').attr('role', 'img').attr('aria-label', nome + ' por partida');
      if (v.length > 1) {
        const x = d3.scaleLinear().domain(d3.extent(v, (p) => p.partida)).range([M, W - M]);
        const y = d3.scaleLinear().domain(d3.extent(v, (p) => p.v)).nice().range([H - M - 12, M]);
        const media = d3.mean(v, (p) => p.v);
        svg.append('line').attr('x1', M).attr('x2', W - M).attr('y1', y(media)).attr('y2', y(media)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
        svg.append('path').attr('d', d3.line().x((p) => x(p.partida)).y((p) => y(p.v))(v)).style('fill', 'none').style('stroke', dash.colors[0]).style('stroke-width', 2);
        svg.selectAll('circle').data(v).join('circle').attr('cx', (p) => x(p.partida)).attr('cy', (p) => y(p.v)).attr('r', (p) => (String(p.partida) === csAba.partida ? 5 : 3))
          .style('fill', (p) => (String(p.partida) === csAba.partida ? 'var(--color-fg)' : dash.colors[0]))
          .on('pointermove', (ev, p) => tip.show(ev, `Partida #${p.partida}: ${fmt(p.v, nome.includes('(s)') ? 2 : 1)}`)).on('pointerleave', () => tip.hide());
        const ult = v[v.length - 1]; const dd = nome.includes('(s)') ? 2 : 1; const ext = d3.extent(v, (p) => p.v);
        c.append(el('div', 'mi-ev-ult', `Mais recente (partida #${ult.partida}): ${fmt(ult.v, dd)} · média ${fmt(media, dd)} · escala ${fmt(ext[0], dd)}–${fmt(ext[1], dd)} · ${v.length} partidas`));
        svg.append('text').attr('x', M).attr('y', H - 1).text('#' + v[0].partida).style('font-size', '11px').style('fill', 'var(--cds-text-secondary)');
        svg.append('text').attr('x', W - M).attr('y', H - 1).attr('text-anchor', 'end').text('#' + v[v.length - 1].partida).style('font-size', '11px').style('fill', 'var(--cds-text-secondary)');
      }
      grid.append(c);
    }
    box.append(grid);
    box.append(el('p', 'note', 'Uma bolinha por partida, da mais antiga (#1) à mais recente (#15); a maior é a partida escolhida. A linha tracejada é a sua média.'));
  });

  dash.draw('mi-causas', (box) => {
    const M = dash.data('mortes_causa');
    if (M.status !== 'ok') { box.textContent = M.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
    box.replaceChildren();
    const todas = M.data, esta = M.data.filter((m) => String(m.partida) === csAba.partida);
    const cont = (a) => { const c = {}; a.forEach((m) => { c[m.causa] = (c[m.causa] || 0) + 1; }); return c; };
    const ct = cont(todas), ce = cont(esta);
    const rows = Object.keys(CAUSA).filter((k) => ct[k]).sort((a, b) => ct[b] - ct[a]);
    const max = Math.max(...rows.map((k) => ct[k]));
    const lista = el('div', 'mi-bars');
    for (const k of rows) {
      const r = el('div', 'mi-bar');
      r.append(el('span', 'mi-bl', CAUSA[k][0]));
      const w = el('span', 'mi-bw'); const b = el('span', 'mi-bb'); b.style.width = (100 * ct[k] / max) + '%'; b.style.background = CAUSA[k][1]; w.append(b);
      r.append(w, el('span', 'mi-bn', `${ct[k]} (${Math.round(100 * ct[k] / todas.length)}%)`), el('span', 'mi-be', ce[k] ? `${ce[k]} nesta` : ''));
      lista.append(r);
    }
    box.append(lista);
    const base = todas.filter((m) => (window.csTroca ? window.csTroca.conhecida(m) : true));   // só mortes com a troca conhecida
    const soz = base.filter((m) => bool(m.sozinho) && (window.csTroca ? window.csTroca.semTroca(m) : !bool(m.trocado))).length;   // só falta de troca comprovada
    box.append(el('p', 'note', `${todas.length} mortes suas nas 15 partidas. Em ${soz} de ${base.length} com a troca conhecida (${base.length ? Math.round(100 * soz / base.length) : 0}%) nenhum colega estava a até 15 m no mesmo andar (partidas ainda não reanalisadas: distância no plano) e ninguém trocou. A causa é a primeira que se aplica, nesta ordem: cego, recarregando, pego de lado ou pelas costas, não chegou a atirar, ele acertou primeiro, atirou andando, atirou primeiro e errou, duelo disputado.`));
  });

  dash.draw('mi-mortes', (box) => {
    const M = dash.data('mortes_causa');
    if (M.status !== 'ok') { box.textContent = 'Carregando…'; return; }
    box.replaceChildren();
    const esta = M.data.filter((m) => String(m.partida) === csAba.partida).sort((a, b) => +a.round - +b.round);
    if (!esta.length) { box.append(el('p', 'note', 'Nenhuma morte sua nesta partida.')); return; }
    for (const m of esta) {
      const it = el('div', 'mi-m');
      const s = d3.create('svg').attr('viewBox', `${+m.x - 110} ${+m.y - 110} 220 220`).attr('class', 'db-mini').attr('aria-hidden', 'true');
      if (RADAR[m.radar]) s.append('image').attr('href', RADAR[m.radar]).attr('width', 1024).attr('height', 1024);
      s.append('circle').attr('cx', +m.x).attr('cy', +m.y).attr('r', 30).style('fill', CAUSA[m.causa] ? CAUSA[m.causa][1] : '#999').style('opacity', 0.22);
      s.append('path').attr('d', `M${+m.x - 9},${+m.y - 9}L${+m.x + 9},${+m.y + 9}M${+m.x + 9},${+m.y - 9}L${+m.x - 9},${+m.y + 9}`).style('stroke', '#ff3b4e').style('stroke-width', 4);
      it.append(s.node());
      const tx = el('div', 'mi-mt');
      const chip = el('span', 'mi-chip', (CAUSA[m.causa] || ['Outro'])[0]); chip.style.background = (CAUSA[m.causa] || ['', '#999'])[1];
      const h = el('div', 'mi-mh'); h.append(el('span', null, `Round ${m.round} · ${mmss(115 - +m.t)}`), chip);
      if (bool(m.sozinho) && (window.csTroca ? window.csTroca.semTroca(m) : !bool(m.trocado))) h.append(el('span', 'mi-chip soz', 'sozinho, sem troca'));
      else if (window.csTroca && m.troca_estado !== undefined && m.troca_estado !== 'nao_houve') h.append(el('span', 'mi-chip troc', window.csTroca.rotulo(m.troca_fato, { vitima: window.csTroca.euDe(m.partida), eu: window.csTroca.euDe(m.partida) })));
      else if (!window.csTroca && bool(m.trocado)) h.append(el('span', 'mi-chip troc', 'foi trocado'));
      tx.append(h, el('div', 'mi-mx', m.texto));
      if (m.dica) { const d = el('div', 'mi-md'); d.append(el('b', null, 'Como corrigir: '), document.createTextNode(m.dica)); tx.append(d); }
      if (csAba.partida === '15') {
        const b = el('button', 'db-mc-ver', '▸ Ver no replay (3 s antes)');
        b.onclick = () => { abMostrar('replay'); if (window.rpIrPara) window.rpIrPara(+m.round, +m.t); };
        tx.append(b);
      }
      it.append(tx);
      box.append(it);
    }
  });

  const sel = document.querySelector('select.dash-select[aria-label=Partida]');
  if (sel) sel.addEventListener('change', () => setTimeout(() => ['mi-tiles', 'mi-evol', 'mi-causas', 'mi-mortes'].forEach((n) => dash.draw(n)), 0));
})();
