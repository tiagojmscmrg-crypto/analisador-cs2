// onda 5: navegação por lance
// - "Ver lance" em qualquer aba guarda de onde você veio (aba, partida, rolagem, item escolhido)
// - no replay aparece "← Voltar à análise" com o lance aberto (partida, round, tempo)
// - ao voltar, a aba, a partida, as listas e o item são restaurados e o item fica em destaque
// - no Mapa, o detalhe de um ponto ganha "Ver lance"
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const ITEM = '.du-it,.du-rk,.pr-lance,.db-mc,.cp-it,.mi-m,.qz-card,.ab-det,.rdet,.ln-it,.db-rd,.pr-bar';
  const LISTAS = '.du-lista,.mt-lista,.rlista-tw,.ln-lista,.tw,.rp2-cl';
  const NOME_ABA = {};
  document.querySelectorAll('.abas button').forEach((b) => { NOME_ABA[b.dataset.para] = b.textContent.trim(); });
  const abaAtual = () => { const b = document.querySelector('.abas button.on'); return b ? b.dataset.para : null; };
  const rolador = () => document.scrollingElement || document.documentElement;

  const nav = { origem: null, ref: null, clique: null, cliqueT: 0, restaurando: false };
  window.csNav = nav;

  // último clique fora da barra de abas: é ele que pede o lance
  document.addEventListener('click', (ev) => {
    const t = ev.target;
    if (!t || !t.closest || t.closest('.abas') || t.closest('.rp5-volta')) return;
    nav.clique = t; nav.cliqueT = Date.now();
  }, true);
  // clicar numa aba pela barra encerra a ida-e-volta
  document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.para !== 'replay') { nav.origem = null; mostraBarra(); }
  }));

  function fotografa(aba) {
    const secs = [...document.querySelectorAll(`.cs [data-aba="${aba}"]`)];
    const listas = [];
    secs.forEach((s, si) => s.querySelectorAll(LISTAS).forEach((l, li) => { if (l.scrollTop > 0 || l.scrollLeft > 0) listas.push({ si, li, top: l.scrollTop, left: l.scrollLeft }); }));
    let alvo = null;
    const c = nav.clique && nav.clique.closest && nav.clique.closest(ITEM);
    if (c) {
      const sec = c.closest('[data-aba]'); const si = secs.indexOf(sec);
      const cls = c.className.split(' ')[0];
      const irmaos = sec ? [...sec.querySelectorAll('.' + cls)] : [];
      const cp = c.cloneNode(true); cp.querySelectorAll('button,svg').forEach((x) => x.remove());
      alvo = { si, cls, idx: irmaos.indexOf(c), chave: c.textContent.replace(/\s+/g, ' ').trim().slice(0, 120), texto: cp.textContent.replace(/\s+/g, ' ').replace(/^[✓✕]\s*/, '').trim().slice(0, 110) };
    }
    return { aba, partida: window.csAba ? String(window.csAba.partida) : null, rolagem: rolador().scrollTop, listas, alvo };
  }

  // envolve a troca de aba: ir para o replay a partir de um clique num lance guarda a origem
  const abOriginal = window.abMostrar;
  if (abOriginal && !abOriginal.x5) {
    const novo = function (aba) {
      const de = abaAtual();
      if (aba === 'replay' && de && de !== 'replay' && !nav.restaurando && Date.now() - nav.cliqueT < 1500) nav.origem = fotografa(de);
      else if (aba !== 'replay' && !nav.restaurando) nav.origem = null;
      const r = abOriginal.apply(this, arguments);
      mostraBarra();
      return r;
    };
    novo.x5 = true;
    window.abMostrar = novo;
  }
  // envolve a abertura do replay: guarda qual lance foi pedido (partida + round + instante)
  const irOriginal = window.rpIrPara;
  if (irOriginal && !irOriginal.x5) {
    const novo = function (r, t, k, pausa) {
      const kk = +(k || (window.csAba && window.csAba.partida) || (window.rpSt && window.rpSt.k) || 0);
      nav.ref = { k: kk, r: +r, t: t == null || t === '' ? null : +t, pausa: !!pausa };
      const res = irOriginal.apply(this, arguments);
      mostraBarra();
      return res;
    };
    novo.x5 = true;
    window.rpIrPara = novo;
  }

  // ---------- barra "Voltar à análise" no topo do replay ----------
  const sec = document.getElementById('replay');
  let barra = null;
  function mostraBarra() {
    if (!sec) return;
    if (!barra) {
      barra = el('div', 'rp5-volta'); barra.setAttribute('role', 'region'); barra.setAttribute('aria-label', 'Lance aberto');
      const h2 = sec.querySelector('h2'); if (h2) h2.after(barra); else sec.prepend(barra);
    }
    const o = nav.origem, r = nav.ref;
    barra.hidden = !o && !r;
    if (barra.hidden) return;
    barra.replaceChildren();
    // barra enxuta: um único botão de volta (dizendo para onde) e o lance numa linha curta
    if (o) {
      const b = el('button', 'rp2-btn rp5-btv', `← Voltar para ${NOME_ABA[o.aba] || 'a análise'}`);
      if (o.alvo && o.alvo.texto) b.title = o.alvo.texto;
      b.onclick = voltar; barra.append(b);
    }
    if (r && r.t != null && r.t > 0) {
      const P = dash.data('partidas');
      const p = P.status === 'ok' ? P.data.find((x) => +x.partida === r.k) : null;
      barra.append(el('span', 'rp5-vd', `${p ? p.mapa + ' · ' : ''}round ${r.r} · ${mmss(115 - r.t)}`));
    }
    if (!barra.childNodes.length) barra.hidden = true;
  }

  function voltar() {
    const o = nav.origem; if (!o) return;
    const st = window.rpSt; if (st && st.play && st.setPlay) st.setPlay(false);
    nav.restaurando = true;
    try {
      // a partida da análise volta a ser a que estava escolhida (o replay pode ter trocado)
      if (o.partida && window.csAba && String(window.csAba.partida) !== o.partida) {
        window.csAba.partida = o.partida;
        const s = document.querySelector('[data-draw="ab-sel"]');
        if (s) { s.value = o.partida; s.dispatchEvent(new Event('change', { bubbles: true })); }
      }
      window.abMostrar(o.aba);
    } finally { nav.restaurando = false; }
    // espera os desenhos da aba e restaura rolagem, listas e o item
    const restaura = (tent) => {
      const secs = [...document.querySelectorAll(`.cs [data-aba="${o.aba}"]`)];
      rolador().scrollTop = o.rolagem;
      for (const l of o.listas) { const s = secs[l.si]; const alvoL = s && s.querySelectorAll(LISTAS)[l.li]; if (alvoL) { alvoL.scrollTop = l.top; alvoL.scrollLeft = l.left; } }
      let it = null;
      if (o.alvo && secs[o.alvo.si]) {
        const cand = [...secs[o.alvo.si].querySelectorAll('.' + o.alvo.cls)];
        const norm = (e) => e.textContent.replace(/\s+/g, ' ').trim();
        it = cand.find((e) => norm(e).slice(0, 120) === o.alvo.chave) || cand[o.alvo.idx] || null;
      }
      if (!it && tent < 6) { setTimeout(() => restaura(tent + 1), 120); return; }
      if (it) {
        it.classList.add('rp5-flash'); setTimeout(() => it.classList.remove('rp5-flash'), 2200);
        if (it.scrollIntoView) it.scrollIntoView({ block: 'center' });
        const f = it.matches('button') ? it : it.querySelector('button,[tabindex]');
        if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { /* */ } }
      }
      nav.origem = null; mostraBarra();
    };
    setTimeout(() => restaura(0), 60);
  }
  window.csVoltarAnalise = voltar;

  // ---------- replay: marca na linha do tempo o instante do lance aberto ----------
  const anterior = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (anterior) anterior(st, o, T);
    try {
      const tl = st.root && st.root.querySelector('.rp2-tl'); if (!tl) return;
      let m = tl.querySelector('.rp5-alvo');
      const r = nav.ref;
      const vale = r && r.t != null && +st.k === r.k && +st.r === r.r && st.dur;
      if (!vale) { if (m) m.hidden = true; return; }
      if (!m) { m = el('div', 'rp5-alvo'); m.title = 'Instante aberto a partir da análise'; tl.append(m); }
      m.hidden = false;
      const tev = r.pausa && r.t > 0 ? r.t + 3 : r.t;  // os botões abrem 3 s antes do lance
      m.style.left = (100 * Math.min(st.dur, tev) / st.dur) + '%';
    } catch (e) { /* o replay segue */ }
  };

  // ---------- Mapa: "Ver lance" no detalhe de um ponto ----------
  const mapa = document.getElementById('mapas');
  if (mapa) {
    mapa.addEventListener('click', (ev) => {
      let n = ev.target, d = null;
      while (n && n !== mapa) { try { const x = d3.select(n).datum(); if (x && x.partida != null && x.round != null && x.t != null && x.t !== '') { d = x; break; } } catch (e) { /* */ } n = n.parentNode; }
      if (!d) return;
      setTimeout(() => {
        const det = mapa.querySelector('.rdet'); if (!det) return;
        let b = det.querySelector('.rp5-ver');
        if (!b) { b = el('button', 'db-mc-ver rp5-ver', '▸ Ver lance'); det.append(b); }
        b.title = 'Abre o replay pausado 3 s antes';
        b.onclick = () => { nav.clique = b; nav.cliqueT = Date.now(); window.abMostrar('replay'); if (window.rpIrPara) window.rpIrPara(+d.round, Math.max(0, +d.t - 3), +d.partida, true); };
      }, 0);
    });
  }
})();
