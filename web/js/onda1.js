// Debrief (fluxo da partida, momentos mais caros, rounds), Economia e Biblioteca de lineups.
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const bool = (v) => String(v).toLowerCase() === 'true';
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const partidaInfo = () => { const d = dash.data('partidas'); return d.status === 'ok' ? d.data.find((r) => String(r.partida) === csAba.partida) : null; };
  const radarDe = (p) => (p ? MAPA_KEY[p.mapa] : null);
  const verNoReplay = (r, t) => { abMostrar('replay'); if (window.rpIrPara) window.rpIrPara(+r, t); else window.rpPendente = +r; };

  // ---------------- Debrief ----------------
  dash.draw('db-fluxo', (box) => {
    const P = dash.data('all_prob'), R = dash.data('all_resumo');
    if (P.status !== 'ok' || R.status !== 'ok') { box.textContent = P.status === 'error' || R.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
    box.replaceChildren();
    const rs = R.data.filter((x) => String(x.partida) === csAba.partida).sort((a, b) => +a.r - +b.r);
    if (!rs.length) { box.textContent = 'Sem dados desta partida.'; return; }
    const ps = new Map();
    for (const x of P.data) if (String(x.partida) === csAba.partida) { const r = +x.r; if (!ps.has(r)) ps.set(r, []); ps.get(r).push([+x.t, +x.p]); }
    const ult = rs[rs.length - 1];
    const ladoIni = (dash.data('economia').status === 'ok' ? dash.data('economia').data.find((e) => String(e.partida) === csAba.partida && +e.r === 1 && e.time === 'meu') : null);
    const head = el('div', 'db-placar');
    const ini = ladoIni ? ladoIni.lado : '';
    head.append(el('span', 'db-pl-l', `Seu time${ini ? ` · começou de ${ini}` : ''}`), el('span', 'db-pl-s ' + (+ult.meu > +ult.adv ? 'v' : +ult.meu < +ult.adv ? 'd' : ''), `${ult.meu} : ${ult.adv}`), el('span', 'db-pl-r', 'Adversários'));
    box.append(head);
    const W = Math.max(320, box.clientWidth || 700), H = 170, gap = 3, meio = rs.length > 12 ? 10 : 0;
    const cw = (W - gap * (rs.length - 1) - meio) / rs.length;
    const svg = d3.select(box).append('svg').attr('viewBox', `0 0 ${W} ${H + 34}`).attr('class', 'db-svg').attr('role', 'img')
      .attr('aria-label', 'Chance de vitória do seu time em cada round');
    const tip = csTip(box);
    rs.forEach((x, i) => {
      const r = +x.r; const x0 = i * (cw + gap) + (r > 12 ? meio : 0);
      const pts = (ps.get(r) || []).sort((a, b) => a[0] - b[0]);
      const dur = Math.max(1, +x.t_fim || (pts.length ? pts[pts.length - 1][0] : 1));
      const g = svg.append('g').attr('transform', `translate(${x0},0)`).style('cursor', 'pointer');
      g.append('rect').attr('width', cw).attr('height', H).attr('rx', 3).style('fill', '#141a22');
      g.append('line').attr('x1', 0).attr('x2', cw).attr('y1', H / 2).attr('y2', H / 2).style('stroke', '#2a333e').style('stroke-dasharray', '2 3');
      const xs = d3.scaleLinear().domain([0, dur]).range([0, cw]).clamp(true);
      const ys = d3.scaleLinear().domain([0, 1]).range([H - 4, 4]);
      const ganhou = bool(x.ganhou);
      const cor = ganhou ? '#c8f560' : '#ff6b7a';
      const vis = pts.filter((q) => q[0] <= dur);
      if (vis.length > 1) {
        g.append('path').attr('d', d3.area().x((q) => xs(q[0])).y0(H - 4).y1((q) => ys(q[1]))(vis)).style('fill', cor).style('opacity', 0.18);
        g.append('path').attr('d', d3.line().x((q) => xs(q[0])).y((q) => ys(q[1]))(vis)).style('fill', 'none').style('stroke', cor).style('stroke-width', 1.6);
      }
      g.append('rect').attr('y', H + 6).attr('width', cw).attr('height', 8).attr('rx', 2).style('fill', cor);
      g.append('text').attr('x', cw / 2).attr('y', H + 28).attr('text-anchor', 'middle').text(r).style('font-size', '10px').style('fill', '#8b97a3');
      g.append('rect').attr('width', cw).attr('height', H + 16).style('fill', 'transparent')
        .on('pointermove', (ev) => tip.show(ev, `Round ${r} · ${ganhou ? 'vencido' : 'perdido'} · ${x.meu}-${x.adv}`)).on('pointerleave', () => tip.hide())
        .on('click', () => { if (csAba.partida === '15') verNoReplay(r); else { const a = document.getElementById('db-r' + r); if (a) a.scrollIntoView({ block: 'center', behavior: 'smooth' }); } });
    });
    if (meio) {
      const xm = 12 * (cw + gap) - gap / 2 + meio / 2;
      svg.append('line').attr('x1', xm).attr('x2', xm).attr('y1', 0).attr('y2', H + 14).style('stroke', '#6f7b87').style('stroke-dasharray', '3 3');
    }
    box.append(el('p', 'note', 'Cada coluna é um round: a linha é a chance do seu time ganhar ao longo do round (meio = 50%). Verde = round vencido, vermelho = perdido. A linha tracejada vertical é a troca de lado. Clique num round para abri-lo.'));
  });

  function miniMapa(m, radar) {
    const s = d3.create('svg').attr('viewBox', `${+m.x - 120} ${+m.y - 120} 240 240`).attr('class', 'db-mini').attr('aria-hidden', 'true');
    if (radar && RADAR[radar]) s.append('image').attr('href', RADAR[radar]).attr('width', 1024).attr('height', 1024);
    const cor = m.tipo === 'erro' ? '#ff6b7a' : m.tipo === 'neutro' ? '#facc15' : '#c8f560';
    s.append('circle').attr('cx', +m.x).attr('cy', +m.y).attr('r', 34).style('fill', cor).style('opacity', 0.18);
    s.append('circle').attr('cx', +m.x).attr('cy', +m.y).attr('r', 11).style('fill', '#F2C35B').style('stroke', '#0b0f14').style('stroke-width', 3);
    if (m.tipo === 'erro') s.append('path').attr('d', `M${+m.x - 9},${+m.y - 9}L${+m.x + 9},${+m.y + 9}M${+m.x + 9},${+m.y - 9}L${+m.x - 9},${+m.y + 9}`).style('stroke', '#ff3b4e').style('stroke-width', 4);
    return s.node();
  }

  function cartaoMomento(m, radar) {
    const c = el('div', 'db-mc ' + (m.tipo === 'erro' ? 'erro' : m.tipo === 'neutro' ? 'neutro' : 'ok'));
    if (m.x !== '' && m.x != null) c.append(miniMapa(m, radar));
    const t = el('div', 'db-mc-t');
    const d = +m.delta;
    t.append(el('div', 'db-mc-r', `Round ${m.r} · ${mmss(115 - +m.t)}`), el('div', 'db-mc-ti', m.titulo));
    if (m.corrigir) t.append(el('div', 'db-mc-fix', m.corrigir));
    if (csAba.partida === '15') { const b = el('button', 'db-mc-ver', '▸ Ver no replay (3 s antes)'); b.onclick = () => verNoReplay(+m.r, +m.t); t.append(b); }
    c.append(t, el('div', 'db-mc-d ' + (d > 0 ? 'pos' : 'neg'), `${d > 0 ? '+' : ''}${d}%`));
    return c;
  }

  dash.draw('db-caros', (box) => {
    const M = dash.data('all_momentos');
    if (M.status !== 'ok') { box.textContent = M.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
    box.replaceChildren();
    const ms = M.data.filter((m) => String(m.partida) === csAba.partida && m.delta !== '' && m.delta != null && !isNaN(+m.delta));
    const radar = radarDe(partidaInfo());
    const neg = ms.filter((m) => +m.delta < 0 && !(m.tipo === 'neutro' && m.tipo_gravado === 'erro'))   // erro rebaixado pelo fato de troca ("Longe do time") não é erro
      .sort((a, b) => +a.delta - +b.delta).slice(0, 5);
    const pos = ms.filter((m) => +m.delta > 0 && m.tipo !== 'neutro').sort((a, b) => +b.delta - +a.delta).slice(0, 5);
    const col = (tit, arr, vazio) => { const c = el('div', 'db-col'); c.append(el('h3', 'db-h3', tit)); if (!arr.length) c.append(el('p', 'note', vazio)); arr.forEach((m) => c.append(cartaoMomento(m, radar))); return c; };
    const wrap = el('div', 'db-cols');
    wrap.append(col('Erros que mais custaram', neg, 'Nenhum erro com custo medido nesta partida.'), col('Jogadas que mais renderam', pos, 'Nenhuma jogada com ganho medido.'));
    box.append(wrap);
  });

  dash.draw('db-rounds', (box) => {
    const M = dash.data('all_momentos'), R = dash.data('all_resumo');
    if (M.status !== 'ok' || R.status !== 'ok') { box.textContent = 'Carregando…'; return; }
    box.replaceChildren();
    const rs = R.data.filter((x) => String(x.partida) === csAba.partida).sort((a, b) => +a.r - +b.r);
    for (const x of rs) {
      const it = el('details', 'db-rd'); it.id = 'db-r' + x.r;
      const s = el('summary');
      s.append(el('span', 'db-rd-chip ' + (bool(x.ganhou) ? 'v' : 'd'), `R${x.r} · ${bool(x.ganhou) ? 'Vencido' : 'Perdido'} · ${x.meu}-${x.adv}`), el('span', 'db-rd-tx', x.resumo));
      it.append(s);
      const ms = M.data.filter((m) => String(m.partida) === csAba.partida && +m.r === +x.r);
      const ul = el('ul', 'db-rd-l');
      for (const m of ms) {
        const li = el('li', m.tipo === 'erro' ? 'bad' : m.tipo === 'neutro' ? 'warn' : 'good');
        li.append(el('b', null, `${mmss(115 - +m.t)} ${m.titulo}${m.delta !== '' && +m.delta ? ` (${+m.delta > 0 ? '+' : ''}${+m.delta}%)` : ''}: `), document.createTextNode(m.texto + (m.corrigir ? ' Como corrigir: ' + m.corrigir : '')));
        ul.append(li);
      }
      if (!ms.length) ul.append(el('li', null, 'Nada de destaque seu neste round.'));
      it.append(ul);
      box.append(it);
    }
  });

  // ---------------- Economia ----------------
  const TIPO = { pistol: ['Pistol', '#8ab4f8'], full: ['Compra cheia', '#c8f560'], force: ['Force', '#f0a640'], force_ruim: ['Force ruim', '#ff6b7a'], eco: ['Eco', '#4a5563'] };
  dash.draw('ec-grade', (box) => {
    const E = dash.data('economia');
    if (E.status !== 'ok') { box.textContent = E.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
    box.replaceChildren();
    const es = E.data.filter((e) => String(e.partida) === csAba.partida);
    const rounds = [...new Set(es.map((e) => +e.r))].sort((a, b) => a - b);
    // uma coluna por round: quadrado do seu time, do adversário e o número na MESMA célula (o intervalo vale para a coluna toda)
    const troca = (r) => r === 13 || (r > 24 && (r - 25) % 3 === 0); // intervalo e meios da prorrogação (MR3)
    const grade = el('div', 'ec-grade ec-grade2');
    const nomes = el('div', 'ec-nomes'); nomes.append(el('span', 'ec-nome', 'Seu time'), el('span', 'ec-nome', 'Adversários'), el('span', 'ec-nome ec-nome-r', 'Round')); grade.append(nomes);
    for (const r of rounds) {
      const col = el('div', 'ec-col' + (troca(r) ? ' meio' : '')); col.dataset.r = r;
      for (const time of ['meu', 'adv']) {
        const e = es.find((x) => +x.r === r && x.time === time);
        const q = el('span', 'ec-q' + (e && bool(e.venceu) ? ' v' : '') + (e ? '' : ' vazio'));
        if (e) { q.style.background = TIPO[e.tipo][1]; q.title = `Round ${r} · ${time === 'meu' ? 'seu time' : 'adversário'} · ${e.lado} · ${TIPO[e.tipo][0]} · equipamento médio $${(+e.eq).toLocaleString('pt-BR')} · ${bool(e.venceu) ? 'venceu (V)' : 'perdeu (D)'}`; q.textContent = bool(e.venceu) ? 'V' : ''; }
        col.append(q);
      }
      col.append(el('span', 'ec-n', r));
      grade.append(col);
    }
    box.append(grade);
    const lg = el('div', 'ec-leg');
    for (const [k, [n, c]] of Object.entries(TIPO)) { const i = el('span', 'ec-li'); const s = el('i'); s.style.background = c; i.append(s, document.createTextNode(n)); lg.append(i); }
    const v = el('span', 'ec-li'); const vi = el('i', 'v'); v.append(vi, document.createTextNode('V e borda clara = round vencido')); lg.append(v);
    box.append(lg);
    // resumo: rounds vencidos por tipo de compra (seu time) e confrontos
    const meu = es.filter((e) => e.time === 'meu');
    const tb = el('table'); const th = el('tr');
    ['Sua compra', 'Rounds', 'Vencidos', '%'].forEach((t, i) => th.append(el('th', i ? '' : 'l', t)));
    const thead = el('thead'); thead.append(th); tb.append(thead);
    const body = el('tbody');
    for (const k of Object.keys(TIPO)) {
      const a = meu.filter((e) => e.tipo === k); if (!a.length) continue;
      const w = a.filter((e) => bool(e.venceu)).length;
      const tr = el('tr'); [TIPO[k][0], a.length, w, Math.round(100 * w / a.length) + '%'].forEach((t, i) => tr.append(el('td', i ? '' : 'l', t))); body.append(tr);
    }
    tb.append(body); const tw = el('div', 'tw'); tw.append(tb); box.append(tw);
    const ruins = meu.filter((e) => e.tipo === 'force_ruim').map((e) => e.r);
    const desv = meu.filter((e) => { const o = es.find((x) => x.time === 'adv' && +x.r === +e.r); return o && +e.eq < +o.eq - 1500 && bool(e.venceu); }).map((e) => e.r);
    const p = el('p', 'note');
    p.textContent = `Classificação pelo equipamento médio por jogador no começo do round: eco abaixo de $1.500, force até $3.500, compra cheia acima disso; force ruim é o force que perdeu e deixou o time em eco no round seguinte.` +
      (ruins.length ? ` Forces ruins do seu time: round${ruins.length > 1 ? 's' : ''} ${ruins.join(', ')}.` : '') +
      (desv.length ? ` Rounds que vocês venceram com equipamento bem pior que o deles: ${desv.join(', ')}.` : '');
    box.append(p);
  });

  // ---------------- Lineups ----------------
  window.csLin = { mapa: '', tipo: '', lado: '', rep: '2' };
  const Q = String.fromCharCode(34), NL = String.fromCharCode(10), semAspas = (t) => String(t || '').split(Q).join('');
  const TNOME = { smoke: 'Smoke', flash: 'Flash', he: 'HE', molotov: 'Molotov', decoy: 'Decoy' };
  const TCOR = { smoke: '#cbd5e1', flash: '#facc15', he: '#ff6b6b', molotov: '#f08a3c', decoy: '#a78bfa' };
  const EFN = { eficaz: 'eficaz', parcial: 'parcial', ineficaz: 'sem efeito', sem_teste: 'sem como avaliar' };
  function grupos(rows) {
    const g = new Map();
    for (const r of rows) { const k = r.grupo; if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
    return [...g.values()].map((a) => {
      const ef = a.filter((x) => x.eficacia === 'eficaz').length, aval = a.filter((x) => x.eficacia && x.eficacia !== 'sem_teste').length;
      return { a, rep: a[a.length - 1], n: a.length, ef, aval };
    }).sort((x, y) => y.n - x.n || y.ef - x.ef);
  }
  dash.draw('ln-ctl', (box) => {
    const L = dash.data('lineups');
    if (L.status !== 'ok') return;
    box.replaceChildren();
    const mapas = [...new Set(L.data.map((r) => r.mapa))].sort();
    if (!csLin.mapa) csLin.mapa = mapas.includes('Dust2') ? 'Dust2' : mapas[0];
    const fld = (rot, opts, key) => {
      const f = el('div', 'fld'); f.append(el('span', 'fld-l', rot));
      const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot);
      opts.forEach(([v, t]) => s.append(new Option(t, v))); s.value = csLin[key];
      s.onchange = () => { csLin[key] = s.value; dash.draw('ln-mapa'); dash.draw('ln-lista'); };
      f.append(s); return f;
    };
    box.append(fld('Mapa', mapas.map((m) => [m, m]), 'mapa'), fld('Granada', [['', 'Todas'], ['smoke', 'Smoke'], ['flash', 'Flash'], ['molotov', 'Molotov'], ['he', 'HE']], 'tipo'),
      fld('Lado', [['', 'CT e TR'], ['TR', 'Só TR'], ['CT', 'Só CT']], 'lado'), fld('Mostrar', [['2', 'Repetidos (2 vezes ou mais)'], ['', 'Todas as granadas']], 'rep'));
  });
  const filtroLin = () => { const L = dash.data('lineups'); return L.status === 'ok' ? L.data.filter((r) => r.mapa === csLin.mapa && (!csLin.tipo || r.tipo === csLin.tipo) && (!csLin.lado || r.lado === csLin.lado)) : []; };
  dash.draw('ln-mapa', (box) => {
    const L = dash.data('lineups');
    if (L.status !== 'ok') { box.textContent = 'Carregando…'; return; }
    box.replaceChildren();
    const gs = grupos(filtroLin()).filter((x) => !csLin.rep || x.n >= 2);
    const radar = (gs[0] && gs[0].rep.radar) || MAPA_KEY[csLin.mapa];
    const svg = d3.select(box).append('svg').attr('viewBox', '0 0 1024 1024').attr('class', 'ln-svg').attr('role', 'img').attr('aria-label', 'Lineups no radar');
    if (RADAR[radar]) svg.append('image').attr('href', RADAR[radar]).attr('width', 1024).attr('height', 1024);
    csRotulos(svg, radar, 15);
    const g = svg.append('g');
    gs.forEach((x, i) => {
      const r = x.rep; const c = TCOR[r.tipo] || '#fff';
      const gg = g.append('g').attr('class', 'ln-g').attr('data-i', i).style('cursor', 'pointer');
      gg.append('line').attr('x1', +r.tx).attr('y1', +r.ty).attr('x2', +r.lx).attr('y2', +r.ly).style('stroke', c).style('stroke-width', 2.5).style('stroke-dasharray', '7 5').style('opacity', 0.8);
      gg.append('circle').attr('cx', +r.tx).attr('cy', +r.ty).attr('r', 6).style('fill', '#F2C35B').style('stroke', '#0b0f14').style('stroke-width', 2);
      gg.append('circle').attr('cx', +r.lx).attr('cy', +r.ly).attr('r', 7 + Math.min(8, x.n * 1.5)).style('fill', c).style('opacity', 0.85).style('stroke', '#0b0f14').style('stroke-width', 2);
      gg.on('click', () => { const it = document.getElementById('ln-i' + i); if (it) { it.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); it.classList.add('on'); setTimeout(() => it.classList.remove('on'), 1500); } });
    });
  });
  dash.draw('ln-lista', (box) => {
    const L = dash.data('lineups');
    if (L.status !== 'ok') { box.textContent = 'Carregando…'; return; }
    box.replaceChildren();
    const gs = grupos(filtroLin()).filter((x) => !csLin.rep || x.n >= 2);
    if (!gs.length) { box.append(el('p', 'note', 'Nenhuma granada sua neste filtro.')); return; }
    const lista = el('div', 'ln-lista');
    gs.forEach((x, i) => {
      const r = x.rep;
      const it = el('div', 'ln-it'); it.id = 'ln-i' + i;
      const sw = el('span', 'ln-sw'); sw.style.background = TCOR[r.tipo];
      const tx = el('div', 'ln-tx');
      tx.append(el('div', 'ln-ti', `${TNOME[r.tipo]} · ${r.de || '?'}${r.para ? ' → ' + r.para : ''}`));
      const ef = x.aval ? ` · eficaz em ${x.ef} de ${x.aval}` : '';
      tx.append(el('div', 'ln-sub', `${r.lado} · usada ${x.n} vez${x.n > 1 ? 'es' : ''}${ef} · lançada ${r.movimento}`));
      const cmd = `setpos ${r.setpos}; setang ${r.setang}`;
      const code = el('code', 'ln-cmd', cmd);
      const b = el('button', 'ln-copy', 'Copiar');
      b.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(cmd).then(() => { b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar'), 1200); }); };
      tx.append(code);
      it.append(sw, tx, b);
      lista.append(it);
    });
    box.append(lista);
    // config de treino: tecla K vai para o próximo lineup
    const linhas = [`// Lineups de ${csLin.mapa} tirados das suas demos (${gs.length}). Use junto com o treino.cfg (sv_cheats 1).`,
      '// No console: exec lineups_' + csLin.mapa.toLowerCase() + '   |   tecla K = próximo lineup'];
    gs.forEach((x, i) => {
      const r = x.rep; const nx = (i + 1) % gs.length;
      linhas.push(`alias lu${i} ${Q}setpos ${r.setpos}; setang ${r.setang}; echo ${TNOME[r.tipo]} ${semAspas(r.de)} para ${semAspas(r.para)} (${r.movimento}); alias lu_prox lu${nx}${Q}`);
    });
    linhas.push('alias lu_prox lu0', 'bind k lu_prox', 'echo Lineups carregados: aperte K');
    const cfg = linhas.join(NL);
    const bx = el('div', 'ln-cfg');
    bx.append(el('h3', 'db-h3', 'Config de treino destes lineups'));
    bx.append(el('p', 'note', `Salve como lineups_${csLin.mapa.toLowerCase()}.cfg na pasta cfg do CS2 (a mesma do treino.cfg). No servidor de treino, rode exec treino e depois exec lineups_${csLin.mapa.toLowerCase()}: cada K te coloca no próximo lineup, já mirando. Jogue com o mesmo movimento indicado (parado, andando ou pulando).`));
    const ta = el('textarea', 'ln-ta'); ta.readOnly = true; ta.value = cfg; ta.rows = Math.min(12, linhas.length + 1);
    const bts = el('div', 'ln-bts');
    const c1 = el('button', 'ln-copy', 'Copiar config'); c1.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(cfg).then(() => { c1.textContent = 'Copiado'; setTimeout(() => (c1.textContent = 'Copiar config'), 1200); }); };
    const c2 = el('a', 'ln-copy', 'Baixar .cfg'); c2.download = `lineups_${csLin.mapa.toLowerCase()}.cfg`; c2.href = URL.createObjectURL(new Blob([cfg], { type: 'text/plain' }));
    bts.append(c1, c2);
    bx.append(ta, bts);
    box.append(bx);
  });

  // redesenha as abas novas quando a partida muda
  const sel = document.querySelector('select.dash-select[aria-label=Partida]');
  if (sel) sel.addEventListener('change', () => setTimeout(() => ['db-fluxo', 'db-caros', 'db-rounds', 'ec-grade'].forEach((n) => dash.draw(n)), 0));
})();
