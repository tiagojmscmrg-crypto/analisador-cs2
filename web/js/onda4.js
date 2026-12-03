// onda 4: refinamento visual e de usabilidade do Replay 2D
// - enquadramento do radar com margem, zoom e arraste manuais, "Enquadrar mapa"
// - seu jogador com anel duplo; seleção de jogador (cartão ou radar) independente de "você"
// - cartões com nome completo ao passar o mouse, indicador "Você" e de eliminado
// - comentários antigos do coach compactos; pausa para análise dentro do painel do coach
// - cursor compartilhado entre gráfico e linha do tempo, com detalhe ao passar o mouse
// - opções agrupadas (Reprodução, Radar, Análise) e atalho de teclado (espaço)
(function () {
  const VB = { de_dust2: [30, 0, 966, 1024], de_inferno: [46, 43, 949, 928], de_mirage: [84, 133, 883, 762], de_cache: [7, 152, 982, 747],
    de_nuke: [39, 256, 985, 537], de_ancient: [104, 53, 792, 906], de_anubis: [132, 4, 776, 1004] };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  // quadro completo do mapa com ~6% de margem em cada direção
  function quadroMapa(st) {
    const b = VB[String(st.D && st.D.meta && st.D.meta.radar || '').replace('_lower', '')] || [0, 0, 1024, 1024];
    const mx = b[2] * 0.06, my = b[3] * 0.06;
    return [b[0] - mx, b[1] - my, b[2] + 2 * mx, b[3] + 2 * my];
  }
  const vbStr = (v) => v.map((n) => (+n).toFixed(1)).join(' ');
  const camAtiva = (st) => st.x3 && (st.x3.seguir || st.x3.enq);

  // ---------- zoom e arraste manuais ----------
  function ligaZoom(st) {
    const svg = st.svg && st.svg.node(); if (!svg || svg.dataset.x4) return;
    svg.dataset.x4 = '1';
    const ponto = (ev) => { const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
    const atual = () => (st.x4.man ? st.x4.man.slice() : svg.getAttribute('viewBox').split(/\s+/).map(Number));
    const desligaCam = () => {
      if (!st.x3) return;
      st.x3.seguir = false; st.x3.enq = false; st.x3.vb = null;
      st.root.querySelectorAll('.rp3-opts input[data-cam]').forEach((c) => { c.checked = false; });
    };
    svg.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const v = atual(), q = ponto(ev), f = ev.deltaY > 0 ? 1.15 : 1 / 1.15;
      const base = quadroMapa(st);
      let w = Math.max(160, Math.min(base[2] * 1.05, v[2] * f)); const h = w * v[3] / v[2];
      const k = w / v[2];
      st.x4.man = [q.x - (q.x - v[0]) * k, q.y - (q.y - v[1]) * k, w, h];
      desligaCam(); svg.setAttribute('viewBox', vbStr(st.x4.man)); mostraEnq(st);
    }, { passive: false });
    let arr = null;
    svg.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      arr = { x: ev.clientX, y: ev.clientY, v: atual(), mov: false, id: ev.pointerId };
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!arr) return;
      const dx = ev.clientX - arr.x, dy = ev.clientY - arr.y;
      if (!arr.mov && Math.hypot(dx, dy) < 5) return;
      if (!arr.mov) { arr.mov = true; try { svg.setPointerCapture(arr.id); } catch (e) { /* */ } desligaCam(); }
      const r = svg.getBoundingClientRect(); const s = Math.max(arr.v[2] / r.width, arr.v[3] / r.height);
      st.x4.man = [arr.v[0] - dx * s, arr.v[1] - dy * s, arr.v[2], arr.v[3]];
      svg.setAttribute('viewBox', vbStr(st.x4.man)); mostraEnq(st);
    });
    const solta = (ev) => {
      if (!arr) return;
      const foiClique = !arr.mov; arr = null;
      if (foiClique) clicaRadar(st, ev);
    };
    svg.addEventListener('pointerup', solta); svg.addEventListener('pointercancel', () => { arr = null; });
    svg.style.cursor = 'grab';
  }
  function mostraEnq(st) { if (st.x4.btEnq) st.x4.btEnq.classList.toggle('rp4-ativo', !!st.x4.man); }
  function enquadrarMapa(st) {
    st.x4.man = null; if (st.x3) { st.x3.vb = null; }
    st.svg.attr('viewBox', vbStr(quadroMapa(st))); mostraEnq(st);
  }

  // ---------- seleção de jogador ----------
  function clicaRadar(st, ev) {
    const g = ev.target && ev.target.closest && ev.target.closest('g.pl');
    if (!g) return;
    const d = d3.select(g).datum(); if (!d) return;
    seleciona(st, st.x4.sel === d.p ? null : d.p);
  }
  function seleciona(st, p) {
    st.x4.sel = p;
    for (const [q, c] of st.cards || []) c.c.classList.toggle('rp4-sel', q === p);
    if (st.render) st.render();
  }

  // ---------- cartões ----------
  function arrumaCartoes(st) {
    if (!st.cards) return;
    for (const [p, c] of st.cards) {
      const card = c.c;
      if (card.dataset.x4 === String(st.k) + '#' + st.r) continue;
      card.dataset.x4 = String(st.k) + '#' + st.r;
      const info = (st.names && st.names.get(p)) || { nome: '?', eu: false };
      const nm = card.querySelector('.rp2-nm');
      if (nm) { nm.textContent = info.nome; nm.title = info.nome; }
      card.title = info.nome + (info.eu ? ' (você)' : '');
      if (info.eu && !card.querySelector('.rp4-voce')) { const v = el('span', 'rp4-voce', 'Você'); if (nm) nm.after(v); }
      card.tabIndex = 0; card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `Selecionar ${info.nome}${info.eu ? ' (você)' : ''}`);
      card.onclick = () => seleciona(st, st.x4.sel === p ? null : p);
      card.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); card.onclick(); } };
      card.classList.toggle('rp4-sel', st.x4.sel === p);
    }
  }

  // ---------- radar: anel duplo em você, marcas no selecionado, nome completo ao passar o mouse ----------
  function marcaJogadores(st) {
    if (!st.gPl) return;
    const vb = String(st.svg.attr('viewBox') || '0 0 1024 1024').split(/\s+/).map(Number);
    st.gPl.selectAll('g.pl').each(function (d) {
      const g = d3.select(this);
      // nome dentro do radar: perto da borda de cima vai para baixo do jogador; o selecionado sempre mostra o nome
      const nm = g.select('text.nm');
      if (nm.size()) {
        if (st.x4.sel === d.p) nm.style('display', null);
        nm.attr('y', d.y - 50 < vb[1] ? 40 : -20);
        const ext = (String(nm.text()).length * 6.5) + 8;
        nm.attr('text-anchor', d.x - ext < vb[0] ? 'start' : d.x + ext > vb[0] + vb[2] ? 'end' : 'middle');
      }
      if (!g.select('title').size()) g.append('title');
      g.select('title').text(d.eu ? `${d.nome} (você)` : d.nome);
      // anel duplo: fino amarelo + fino branco, com separação
      let e2 = g.select('circle.rp4-eu2');
      if (d.eu && !e2.size()) e2 = g.insert('circle', 'circle.body').attr('class', 'rp4-eu2');
      if (d.eu) {
        g.select('circle.eu').attr('r', 19).style('stroke', '#F2C35B').style('stroke-width', 2.4);
        e2.attr('r', 25).style('fill', 'none').style('stroke', '#ffffff').style('stroke-width', 1.8).style('opacity', 0.9);
      } else if (e2.size()) e2.remove();
      // seleção: 4 marcas externas (não mexe no anel de "você")
      const sel = st.x4.sel === d.p;
      let tk = g.select('path.rp4-tick');
      if (sel && !tk.size()) tk = g.append('path').attr('class', 'rp4-tick');
      if (sel) {
        const R = d.eu ? 30 : 24, L = 8;
        tk.attr('d', `M0 ${-R}v${-L}M0 ${R}v${L}M${-R} 0h${-L}M${R} 0h${L}`).style('stroke', '#ffffff').style('stroke-width', 3.2).style('stroke-linecap', 'round');
      } else if (tk.size()) tk.remove();
    });
  }

  // ---------- coach: comentários antigos compactos ----------
  function compactaCoach(st) {
    const L = st.coachLista; if (!L) return;
    const cards = [...L.querySelectorAll('.rp2-cm:not(.rp3-cc)')];
    cards.forEach((c, i) => {
      const k = (c.querySelector('.rp2-cm-t') || {}).textContent + '|' + (c.querySelector('.rp2-cm-ti') || {}).textContent;
      if (!c.dataset.x4) {
        c.dataset.x4 = '1';
        const h = c.querySelector('.rp2-cm-h') || c;
        const alterna = () => { if (st.x4.abertos.has(k)) st.x4.abertos.delete(k); else st.x4.abertos.add(k); compactaCoach(st); };
        const ti = c.querySelector('.rp2-cm-ti');
        for (const t of [h, ti]) if (t) { t.style.cursor = 'pointer'; t.tabIndex = 0; t.onclick = alterna; t.onkeydown = (e) => { if (e.key === 'Enter') alterna(); }; }
      }
      const ultimo = i === cards.length - 1;
      c.classList.toggle('rp4-compacto', !ultimo && !st.x4.abertos.has(k));
    });
  }

  // ---------- linha do tempo: cursor do instante atual e prévia sob o mouse ----------
  function linhaTempo(st, T) {
    const tl = st.root.querySelector('.rp2-tl'); if (!tl) return;
    if (!st.x4.cur) {
      tl.style.position = 'relative';
      st.x4.cur = el('div', 'rp4-cur'); st.x4.prev = el('div', 'rp4-prev'); st.x4.tip = el('div', 'rp4-tip');
      st.x4.prev.hidden = true; st.x4.tip.hidden = true;
      tl.append(st.x4.cur, st.x4.prev, st.x4.tip);
      const curva = tl.querySelector('.rp2-curva');
      const alvo = curva || tl;
      alvo.addEventListener('mousemove', (ev) => {
        const r = alvo.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
        const t = f * (st.dur || 0);
        st.x4.prev.hidden = false; st.x4.prev.style.left = (100 * f) + '%';
        const pts = st.probDe ? st.probDe(st.r) : null;
        let p = null; if (pts) { for (const q of pts) { if (q[0] <= t) p = q[1]; else break; } }
        const o = st.idx && st.idx.get(st.r);
        const ev0 = o ? o.ev.find((e) => ['kill', 'plant', 'defuse', 'explode'].includes(e.tipo) && Math.abs(+e.t - t) <= 0.8) : null;
        const evTxt = ev0 ? (ev0.tipo === 'kill' ? `${ev0.a} matou ${ev0.v}` : ev0.tipo === 'plant' ? 'C4 plantada' : ev0.tipo === 'defuse' ? 'C4 desarmada' : 'C4 explodiu') : '';
        st.x4.tip.replaceChildren();
        st.x4.tip.append(el('b', null, `${mmss(t)} decorridos`), el('span', null, ` · relógio ${mmss(115 - t)}`));
        if (p != null) st.x4.tip.append(el('div', 'rp4-tip-p', `Seu time: ${Math.round(100 * p)}% de chance`));
        if (evTxt) st.x4.tip.append(el('div', 'rp4-tip-e', evTxt));
        st.x4.tip.hidden = false;
        const tw = st.x4.tip.offsetWidth || 160;
        st.x4.tip.style.left = Math.max(0, Math.min(r.width - tw, ev.clientX - r.left - tw / 2)) + 'px';
      });
      alvo.addEventListener('mouseleave', () => { st.x4.prev.hidden = true; st.x4.tip.hidden = true; });
    }
    st.x4.cur.style.left = (100 * T / (st.dur || 1)) + '%';
  }

  // ---------- opções agrupadas no rodapé ----------
  function agrupaOpcoes(st) {
    const o = st.root.querySelector('.rp3-opts'); if (!o || o.dataset.x4) return;
    o.dataset.x4 = '1';
    const acha = (txt) => [...o.querySelectorAll('label')].find((l) => l.textContent.trim().toLowerCase().startsWith(txt));
    const full = o.querySelector('.rp2-full-bt');
    const grupo = (nome) => { const g = el('div', 'rp4-grupo'); g.append(el('span', 'rp4-gt', nome)); return g; };
    const gR = grupo('Radar'), gA = grupo('Análise');
    const seg = acha('seguir'), enq = acha('enquadrar');
    for (const l of [seg, enq]) if (l) {
      const i = l.querySelector('input'); i.dataset.cam = '1';
      i.addEventListener('change', () => { if (i.checked) { st.x4.man = null; mostraEnq(st); } });
    }
    const btEnq = el('button', 'rp2-btn rp4-enq', '⤢ Enquadrar mapa'); btEnq.title = 'Volta a mostrar o mapa inteiro (desfaz zoom e arraste)';
    btEnq.onclick = () => { if (st.x3) { st.x3.seguir = false; st.x3.enq = false; } o.querySelectorAll('input[data-cam]').forEach((c) => { c.checked = false; }); enquadrarMapa(st); };
    st.x4.btEnq = btEnq;
    for (const x of [seg, enq, btEnq, full]) if (x) gR.append(x);
    for (const x of [acha('tiros'), acha('distância'), acha('pausar')]) if (x) gA.append(x);
    o.replaceChildren(gR, gA);
    const rows = st.root.querySelector('.rp3-rounds');
    if (rows && !rows.querySelector('.rp4-gt')) rows.prepend(el('span', 'rp4-gt', 'Reprodução'));
    const fl = rows && rows.querySelector(':scope > .rp3-fl'); if (fl) fl.remove();
  }

  // ---------- pausa para análise dentro do painel do coach ----------
  function sincronizaPausa(st, T) {
    const c = st.x3 && st.x3.card; if (!c) return;
    if (+c.dataset.r !== +st.r || Math.abs(+c.dataset.t - T) > 0.3) { c.remove(); st.x3.card = null; }
  }

  // ---------- encadeia no render do replay ----------
  const anterior = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (anterior) anterior(st, o, T);
    try {
      if (!st || !st.D) return;
      if (!st.x4) st.x4 = { man: null, sel: null, abertos: new Set(), k: null };
      if (st.x4.k !== st.k) {  // nova partida: volta ao quadro completo
        st.x4.k = st.k; st.x4.man = null; st.x4.sel = null; st.x4.abertos = new Set();
        if (!camAtiva(st)) st.svg.attr('viewBox', vbStr(quadroMapa(st)));
      }
      ligaZoom(st);
      agrupaOpcoes(st);
      if (st.x4.man) st.svg.attr('viewBox', vbStr(st.x4.man));
      else if (!camAtiva(st)) { const q = vbStr(quadroMapa(st)); if (st.svg.attr('viewBox') !== q) st.svg.attr('viewBox', q); }
      arrumaCartoes(st);
      marcaJogadores(st);
      compactaCoach(st);
      linhaTempo(st, T);
      sincronizaPausa(st, T);
    } catch (e) { /* o replay segue */ }
  };

  // espaço = play/pausa, quando o foco não está num campo, seletor ou botão
  document.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.code !== 'Space') return;
    const st = window.rpSt; if (!st || !st.root || !st.root.isConnected || st.root.offsetParent === null) return;
    const a = document.activeElement;
    if (a && (/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(a.tagName) || a.isContentEditable || a.getAttribute('role') === 'button')) return;
    e.preventDefault();
    if (st.play) st.setPlay(false); else { if (st.t >= st.dur) st.t = 0; st.setPlay(true); }
  });
})();
