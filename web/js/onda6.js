// onda 6: replay adaptável
// - modo compacto quando sobra pouco espaço para a planta (ex.: janela ~1078 px com o Coach aberto):
//   times viram faixas resumidas acima do mapa (recolhíveis) e o Coach vai para um painel embaixo, com altura ajustável
// - nomes no radar: em vez de sumir quando encostam, procuram outra posição em volta do jogador (a posição dele não muda)
//   e mantêm a mesma posição de um quadro para o outro enquanto ela continuar livre
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const LS_H = 'cs-rp-coach-h', LS_T = 'cs-rp-times';
  const ler = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const grava = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } };

  // ---------- modo compacto ----------
  // a decisão usa as medidas do layout largo (colunas de 195 px e Coach de 300 px), então não oscila ao trocar de modo
  const COL = 195, COACH = 300, GAP = 8, MAPA_MIN = 560;
  function avalia(st) {
    const root = st.root; if (!root || !root.isConnected) return;
    const w = root.clientWidth;
    if (!w) return;
    const coach = !root.classList.contains('sem-coach');
    const sobra = w - 2 * COL - 2 * GAP - (coach ? COACH + GAP : 0) - 20;
    const celular = w < 700 || (window.innerHeight < 600 && root.classList.contains('rp2-full'));
    const comp = !celular && sobra < MAPA_MIN;
    if (root.classList.contains('rp6-compacto') !== comp) {
      root.classList.toggle('rp6-compacto', comp);
      if (st.render) requestAnimationFrame(() => st.render());
    }
    root.dataset.rp6Sobra = Math.round(sobra);
  }

  function montaCompacto(st) {
    if (st.x6) return;
    st.x6 = { lab: new Map() };
    const root = st.root;
    root.style.setProperty('--rp6-h', Math.max(160, Math.min(700, +ler(LS_H, 260))) + 'px');
    if (ler(LS_T, '1') === '0') root.classList.add('rp6-sem-times');
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => avalia(st)); ro.observe(root); st.x6.ro = ro; }
    window.addEventListener('resize', () => avalia(st));
    // a troca de Coach aberto/fechado muda a sobra: reavalia em seguida
    const bt = root.querySelector('.rp2-coach-bt'); if (bt) bt.addEventListener('click', () => setTimeout(() => avalia(st), 0));
    // alça para ajustar a altura do Coach no modo compacto (arrastar ou setas do teclado)
    const coach = st.coachEl;
    if (coach && !coach.querySelector('.rp6-alca')) {
      const alca = el('div', 'rp6-alca'); alca.tabIndex = 0; alca.setAttribute('role', 'separator'); alca.setAttribute('aria-orientation', 'horizontal');
      alca.setAttribute('aria-label', 'Altura do painel do Coach (arraste ou use as setas)'); alca.title = 'Arraste para mudar a altura do Coach';
      coach.prepend(alca);
      const atual = () => parseFloat(getComputedStyle(root).getPropertyValue('--rp6-h')) || 260;
      const aplica = (h) => { h = Math.max(160, Math.min(Math.round(window.innerHeight * 0.65), Math.round(h))); root.style.setProperty('--rp6-h', h + 'px'); grava(LS_H, h); };
      let ini = null;
      alca.addEventListener('pointerdown', (ev) => { ini = { y: ev.clientY, h: atual() }; try { alca.setPointerCapture(ev.pointerId); } catch (e) { /* */ } ev.preventDefault(); });
      alca.addEventListener('pointermove', (ev) => { if (ini) aplica(ini.h - (ev.clientY - ini.y)); });
      const fim = () => { ini = null; };
      alca.addEventListener('pointerup', fim); alca.addEventListener('pointercancel', fim);
      alca.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowUp') { aplica(atual() + 24); ev.preventDefault(); }
        if (ev.key === 'ArrowDown') { aplica(atual() - 24); ev.preventDefault(); }
      });
    }
    // botão para recolher/mostrar as faixas dos times (só aparece no modo compacto)
    const grupo = root.querySelector('.rp3-opts .rp4-grupo');
    if (grupo && !grupo.querySelector('.rp6-times')) {
      const b = el('button', 'rp2-btn rp6-times');
      const txt = () => { const sem = root.classList.contains('rp6-sem-times'); b.textContent = sem ? 'Mostrar times' : 'Recolher times'; b.setAttribute('aria-pressed', String(!sem)); };
      b.onclick = () => { root.classList.toggle('rp6-sem-times'); grava(LS_T, root.classList.contains('rp6-sem-times') ? '0' : '1'); txt(); };
      txt(); grupo.append(b);
    }
    avalia(st);
  }

  // ---------- nomes no radar sem encavalar ----------
  // posições candidatas em volta do jogador, em unidades do grupo do jogador (antes da escala)
  const CAND = [
    { dx: 0, dy: -20, a: 'middle' }, { dx: 0, dy: 38, a: 'middle' }, { dx: 24, dy: 8, a: 'start' }, { dx: -24, dy: 8, a: 'end' },
    { dx: 20, dy: -18, a: 'start' }, { dx: -20, dy: -18, a: 'end' }, { dx: 20, dy: 34, a: 'start' }, { dx: -20, dy: 34, a: 'end' },
  ];
  const escalaDe = (g) => { const m = /scale\(([\d.]+)\)/.exec(g.getAttribute('transform') || ''); return m ? +m[1] : 1; };
  function rotulos(st) {
    if (!st.gPl || !st.svg) return;
    const vb = String(st.svg.attr('viewBox') || '0 0 1024 1024').split(/\s+/).map(Number);
    const nos = [];
    st.gPl.selectAll('g.pl').each(function (d) { const t = this.querySelector('text.nm'); if (t && d) nos.push({ g: this, t, d, s: escalaDe(this) }); });
    if (!nos.length) return;
    const sel = st.x4 ? st.x4.sel : null;
    const prio = (n) => (n.d.eu ? 3 : 0) + (n.d.p === sel ? 2 : 0);
    nos.sort((a, b) => prio(b) - prio(a));
    // obstáculos: os próprios jogadores (círculo e anéis)
    const caixas = nos.map((n) => { const r = (n.d.eu ? 27 : 15) * n.s; return [n.d.x - r, n.d.y - r, n.d.x + r, n.d.y + r]; });
    const livre = (c) => caixas.every((o) => c[2] < o[0] || c[0] > o[2] || c[3] < o[1] || c[1] > o[3]);
    const dentro = (c) => c[0] >= vb[0] && c[2] <= vb[0] + vb[2] && c[1] >= vb[1] && c[3] <= vb[1] + vb[3];
    for (const n of nos) {
      const txt = n.t.textContent || '';
      const fs = parseFloat(n.t.style.fontSize) || 20;
      const w = txt.length * fs * 0.58 * n.s + 4, h = fs * n.s;
      const caixa = (c) => {
        const x = n.d.x + c.dx * n.s, yb = n.d.y + c.dy * n.s;  // yb = linha de base
        const x0 = c.a === 'middle' ? x - w / 2 : c.a === 'start' ? x : x - w;
        return [x0, yb - h * 0.85, x0 + w, yb + h * 0.2];
      };
      const ant = st.x6.lab.get(n.d.p);
      const ordem = ant != null ? [ant, ...CAND.keys()].filter((v, i, a) => a.indexOf(v) === i) : [...CAND.keys()];
      let esc = null;
      for (const i of ordem) { const c = caixa(CAND[i]); if (dentro(c) && livre(c)) { esc = i; caixas.push(c); break; } }
      const forca = n.d.eu || n.d.p === sel;
      if (esc == null && forca) { esc = ordem.find((i) => dentro(caixa(CAND[i]))); if (esc == null) esc = 0; caixas.push(caixa(CAND[esc])); }
      if (esc == null) { n.t.style.display = 'none'; st.x6.lab.delete(n.d.p); continue; }
      const c = CAND[esc];
      n.t.style.display = null;
      n.t.setAttribute('x', c.dx); n.t.setAttribute('y', c.dy); n.t.setAttribute('text-anchor', c.a);
      st.x6.lab.set(n.d.p, esc);
    }
  }

  // ---------- encadeia no render ----------
  const anterior = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (anterior) anterior(st, o, T);
    try {
      if (!st || !st.root) return;
      montaCompacto(st);
      rotulos(st);
    } catch (e) { /* o replay segue */ }
  };
})();
