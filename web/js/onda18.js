// onda 18: painel mais enxuto
//  - explicações longas viram um "ⓘ" ao lado do título (passe o mouse ou toque para ler)
//  - textos de legenda longos dentro dos quadros também viram "ⓘ"
//  - Duelos + Mapa e Execs + Lineups + Prancheta ficam juntos, com sub-abas no topo
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  // ---------- balão do ⓘ ----------
  let balao = null, dono = null, fixo = false;
  function mostra(b) {
    if (!balao) { balao = el('div', 'cs-balao'); balao.setAttribute('role', 'tooltip'); balao.id = 'cs-balao'; document.body.append(balao); }
    dono = b; balao.textContent = b.dataset.info || ''; balao.hidden = false;
    b.setAttribute('aria-describedby', 'cs-balao');
    const r = b.getBoundingClientRect(); const W = Math.min(380, window.innerWidth - 16);
    balao.style.maxWidth = W + 'px';
    const bw = balao.offsetWidth, bh = balao.offsetHeight;
    let x = r.left + r.width / 2 - bw / 2; x = Math.max(8, Math.min(window.innerWidth - bw - 8, x));
    let y = r.bottom + 8; if (y + bh > window.innerHeight - 8) y = Math.max(8, r.top - bh - 8);
    balao.style.left = x + 'px'; balao.style.top = y + 'px';
  }
  function esconde() { if (balao) balao.hidden = true; if (dono) dono.removeAttribute('aria-describedby'); dono = null; fixo = false; }
  window.csInfo = function (txt, rotulo) {
    const b = el('button', 'cs-i', rotulo || 'ⓘ'); b.type = 'button'; b.dataset.info = String(txt || '').trim();
    b.setAttribute('aria-label', 'Mais informações: ' + b.dataset.info.slice(0, 80));
    b.addEventListener('mouseenter', () => { if (!fixo) mostra(b); });
    b.addEventListener('mouseleave', () => { if (!fixo) esconde(); });
    b.addEventListener('focus', () => mostra(b));
    b.addEventListener('blur', () => { if (!fixo) esconde(); });
    b.addEventListener('click', (ev) => { ev.stopPropagation(); ev.preventDefault(); if (fixo && dono === b) { esconde(); return; } mostra(b); fixo = true; });
    return b;
  };
  document.addEventListener('click', (ev) => { if (fixo && balao && !balao.contains(ev.target)) esconde(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') esconde(); });
  window.addEventListener('scroll', () => { if (balao && !balao.hidden) esconde(); }, true);

  // ---------- explicações fixas das seções: saem do corpo e vão para o ⓘ do título ----------
  const LIM = 110; // abaixo disso a nota é curta o bastante para ficar à vista
  function enxugaSecoes() {
    for (const sec of document.querySelectorAll('.cs section')) {
      const notas = [...sec.querySelectorAll('p.note')].filter((p) => !p.hasAttribute('data-draw') && !p.closest('[data-draw]') && !p.querySelector('[data-draw]') && !p.querySelector('button, a') && p.textContent.trim().length >= LIM);
      if (!notas.length) continue;
      const txt = notas.map((p) => p.textContent.trim()).join('\n\n');
      notas.forEach((p) => p.remove());
      const h = sec.querySelector('h2');
      if (h) { if (!h.querySelector('.cs-i')) h.append(' ', window.csInfo(txt)); else { const i = h.querySelector('.cs-i'); i.dataset.info += '\n\n' + txt; } }
      else sec.prepend(window.csInfo(txt));
    }
  }

  // ---------- legendas longas desenhadas pelos módulos (Mapa, Duelos, Execs, Replay) ----------
  const SEL = '.rp15-nota, .note, .du-s, .legenda > p, .legenda > div, .mi-i, .pc-s, .rp7-s';
  const FICA = /carregando|não foi possível|nenhum|nenhuma|^\s*$/i;
  function enxugaDinamico(raiz) {
    for (const e of raiz.querySelectorAll(SEL)) {
      if (e.dataset.x18 || e.closest('.cs-balao') || e.closest('.rp2-coach') || e.querySelector('button, input, select, a, svg, img, table')) continue;
      e.dataset.x18 = '1';
      const t = e.textContent.trim();
      if (t.length < 140 || FICA.test(t.slice(0, 40))) continue;
      // junta com um ⓘ vizinho que já exista
      const ant = e.previousElementSibling;
      if (ant && ant.classList.contains('cs-ilinha')) { const i = ant.querySelector('.cs-i'); i.dataset.info += '\n\n' + t; e.remove(); continue; }
      const w = el('div', 'cs-ilinha'); w.append(window.csInfo(t, 'ⓘ Como ler'));
      e.replaceWith(w);
    }
  }

  // ---------- abas juntas: Duelos + Mapa; Execs + Lineups + Prancheta ----------
  const JUNTAS = [
    { titulo: 'Partida', abas: [['debrief', 'Debrief'], ['replay', 'Replay 2D'], ['placar', 'Placar'], ['economia', 'Economia'], ['util', 'Utilitárias'], ['nota', 'Nota por round']] },
    { titulo: 'Estudar', abas: [['comparar', 'Comparar rounds'], ['treino', 'Treinar decisões'], ['mira', 'Mira'], ['duelos', 'Duelos'], ['mapa', 'Mapa de erros e acertos'], ['evolucao', 'Evolução']] },
    { titulo: 'Táticas', abas: [['execs', 'Execs e táticas'], ['lineups', 'Lineups'], ['prancheta', 'Prancheta']] },
  ];
  const paiDe = {};
  for (const J of JUNTAS) for (const [a] of J.abas) paiDe[a] = J;
  function juntaAbas() {
    for (const J of JUNTAS) {
      const [principal] = J.abas[0];
      const bp = document.querySelector(`.abas button[data-para="${principal}"]`);
      if (bp) bp.textContent = J.titulo;
      for (const [a] of J.abas.slice(1)) { const b = document.querySelector(`.abas button[data-para="${a}"]`); if (b) b.hidden = true; }
      for (const [a] of J.abas) {
        const sec = document.querySelector(`.cs section[data-aba="${a}"]`); if (!sec || sec.previousElementSibling && sec.previousElementSibling.classList.contains('cs-sub')) continue;
        const bar = el('div', 'cs-sub'); bar.dataset.aba = a; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', J.titulo);
        bar.hidden = sec.hidden;
        for (const [b, rot] of J.abas) { const x = el('button', 'cs-subb' + (b === a ? ' on' : ''), rot); x.setAttribute('role', 'tab'); x.setAttribute('aria-selected', String(b === a)); x.onclick = () => window.abMostrar(b); bar.append(x); }
        sec.before(bar);
      }
    }
  }
  function marcaPai() {
    document.querySelectorAll('.abas button.on2').forEach((b) => b.classList.remove('on2'));
    const vis = document.querySelector('.cs section[data-aba]:not([hidden])'); if (!vis) return;
    const J = paiDe[vis.dataset.aba]; if (!J) return;
    const b = document.querySelector(`.abas button[data-para="${J.abas[0][0]}"]`); if (b && !b.classList.contains('on')) b.classList.add('on2');
  }
  const abOrig = window.abMostrar;
  if (abOrig && !abOrig.x18) {
    const novo = function (aba) { const r = abOrig.apply(this, arguments); marcaPai(); return r; };
    novo.x18 = true; window.abMostrar = novo;
  }
  document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', () => setTimeout(marcaPai, 0)));

  // ---------- botão flutuante antigo de "voltar" (a barra do Replay já faz isso) ----------
  const tiraFlutuante = () => document.querySelectorAll('.ex-voltar').forEach((b) => b.remove());

  function tudo() { try { enxugaSecoes(); juntaAbas(); marcaPai(); enxugaDinamico(document); tiraFlutuante(); } catch (e) { if (window.console) console.warn('onda18', e); } }
  tudo();
  let pend = false;
  new MutationObserver(() => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; try { enxugaDinamico(document); tiraFlutuante(); } catch (e) { /* */ } }); })
    .observe(document.querySelector('.cs') || document.body, { childList: true, subtree: true });
})();
