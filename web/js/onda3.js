// onda 3: câmera no replay, pausa antes das suas mortes, conselheiro de compra, mapa de calor por tempo,
// relatório de evolução e prancheta tática
(function () {
  const RAD = () => window.CS_RADAR_FB || {};
  const VB = { de_dust2: [30, 0, 966, 1024], de_inferno: [46, 43, 949, 928], de_mirage: [84, 133, 883, 762], de_cache: [7, 152, 982, 747],
    de_nuke: [39, 256, 985, 537], de_ancient: [104, 53, 792, 906], de_anubis: [132, 4, 776, 1004] };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = (v, d = 0) => (v == null || isNaN(v) ? '—' : (+v).toFixed(d).replace('.', ','));
  const bool = (v) => String(v).toLowerCase() === 'true';
  const nomeZona = (radar, x, y) => {
    const L = (window.CS_CALLOUTS || {})[radar] || (window.CS_CALLOUTS || {})[String(radar).replace('_lower', '')];
    if (!L) return '';
    let b = null, bd = 1e9;
    for (const [lx, ly, n] of L) { const d = (lx - x) ** 2 + (ly - y) ** 2; if (d < bd) { bd = d; b = n; } }
    return b ? String(b).replace('|', ' ') : '';
  };

  // ================= REPLAY: câmera, pausa antes das mortes, compra do round =================
  const posEm = (arr, T) => {
    if (!arr || !arr.length) return null;
    let lo = 0, hi = arr.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m][0] <= T) lo = m; else hi = m - 1; }
    return arr[lo];
  };
  const posSuave = (arr, T) => {
    if (!arr || !arr.length) return null;
    let lo = 0, hi = arr.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m][0] <= T) lo = m; else hi = m - 1; }
    const a = arr[lo], b = arr[Math.min(lo + 1, arr.length - 1)];
    if (b === a || b[0] <= a[0]) return [a[1], a[2]];
    const f = Math.max(0, Math.min(1, (T - a[0]) / (b[0] - a[0])));
    return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  };
  const ARMAS = { usp_silencer: 'USP-S', ak47: 'AK-47' };
  const armaBonita = (a) => { const s = String(a || '').toLowerCase().replace('weapon_', ''); if (!s) return ''; if (ARMAS[s]) return ARMAS[s]; return /knife|bayonet|dagger/.test(s) ? 'faca' : String(a); };
  function meuId(st) { for (const [p, v] of st.names || []) if (v && v.eu) return p; return null; }

  function montaControles(st) {
    if (st.x3) return;
    st.x3 = { seguir: false, pausar: true, pausados: new Set(), vb: null, card: null, compraKey: '' };
    const lb = (txt, title, val, fn) => {
      const l = el('label'); l.title = title; const c = el('input'); c.type = 'checkbox'; c.checked = val;
      c.onchange = () => fn(c.checked); l.append(c, document.createTextNode(' ' + txt)); return l;
    };
    const o = st.optsEl;
    if (o) {
      const lSeg = lb('seguir você', 'A câmera acompanha você com zoom', false, (v) => {
        st.x3.seguir = v; if (v) { st.x3.enq = false; lEnq.querySelector('input').checked = false; } if (!v && !st.x3.enq) volta(st); st.x3.vb = null; if (st.render) st.render();
      });
      const lEnq = lb('enquadrar jogadores', 'A câmera mostra só a área onde estão os jogadores vivos (útil no meio e no fim do round)', false, (v) => {
        st.x3.enq = v; if (v) { st.x3.seguir = false; lSeg.querySelector('input').checked = false; } if (!v && !st.x3.seguir) volta(st); st.x3.vb = null; if (st.render) st.render();
      });
      o.append(lSeg, lEnq);
      o.append(lb('pausar antes de morrer', 'Pausa 2 s antes de cada morte sua e mostra o que olhar', true, (v) => { st.x3.pausar = v; }));
    }
    // faixa de compra, logo abaixo da linha do tempo
    const bot = st.root && st.root.querySelector('.rp2-bot');
    const cp = el('div', 'rp3-compra'); cp.hidden = true;
    if (bot) bot.after(cp);
    st.x3.cp = cp;
    // placar e relógio passam para cima do mapa
    const tL = st.root.querySelector('.rp2-top > .rp2-team.ct'), clk = st.root.querySelector('.rp2-top > .rp2-clock'), tR = st.root.querySelector('.rp2-top > .rp2-team.t');
    if (st.mapBox && tL && clk && tR) { const pl = el('div', 'rp3-placar'); pl.append(tL, clk, tR); st.mapBox.prepend(pl); st.root.classList.add('rp3-lay'); }
    const nav = st.root.querySelector('.rp2-nav');
    if (nav && st.selP) {
      const fld = (rot, sel) => { const f = el('label', 'rp3-fld'); f.append(el('span', 'rp3-fl', rot), sel); return f; };
      const sAno = el('select', 'rp2-sel'), sMapa = el('select', 'rp2-sel'), sPart = el('select', 'rp2-sel rp3-part');
      st.x3.sel = { sAno, sMapa, sPart, ano: '', mapa: '' };
      sAno.onchange = () => { st.x3.sel.ano = sAno.value; preencheSel(st, true); };
      sMapa.onchange = () => { st.x3.sel.mapa = sMapa.value; preencheSel(st, true); };
      sPart.onchange = () => { const k = +sPart.value; if (k && k !== st.k) { st.selP.value = String(k); st.trocar(k); } };
      st.selP.style.display = 'none';
      const novos = el('div', 'rp3-sels'); novos.append(fld('Ano', sAno), fld('Mapa', sMapa), fld('Partida', sPart));
      nav.prepend(novos);
      const rows = el('div', 'rp3-rounds'); rows.append(el('span', 'rp3-fl', 'Round'));
      for (const b of [...nav.children]) if (b !== novos && b !== st.selP) rows.append(b);
      if (st.optsEl) { st.optsEl.classList.add('rp3-opts'); rows.append(st.optsEl); }
      if (bot) bot.after(rows);
      preencheSel(st, false);
    }
  }

  const COR_RES = { 'Vitória': '#8fdca8', 'Derrota': '#f2a0a0' };
  function preencheSel(st, escolher) {
    const S = st.x3 && st.x3.sel; if (!S) return;
    const dp = dash.data('partidas'); if (dp.status !== 'ok') return;
    const todas = dp.data.slice().sort((a, b) => +b.partida - +a.partida);
    const atual = todas.find((p) => +p.partida === +st.k);
    if (!escolher && atual) { S.ano = String(atual.ano || ''); S.mapa = atual.mapa; }
    const anos = [...new Set(todas.map((p) => String(p.ano)).filter((a) => a && a !== 'undefined'))].sort().reverse();
    S.sAno.replaceChildren(new Option('Todos', ''), ...anos.map((a) => new Option(a, a))); S.sAno.value = S.ano;
    const doAno = todas.filter((p) => !S.ano || String(p.ano) === S.ano);
    const mapas = [...new Set(doAno.map((p) => p.mapa))];
    if (S.mapa && !mapas.includes(S.mapa)) S.mapa = '';
    S.sMapa.replaceChildren(new Option('Todos', ''), ...mapas.map((m) => new Option(m, m))); S.sMapa.value = S.mapa;
    const ps = doAno.filter((p) => !S.mapa || p.mapa === S.mapa);
    S.sPart.replaceChildren(...ps.map((p) => {
      const aprox = String(p.data_aprox).toLowerCase() === 'true';
      const o = new Option(`${aprox ? '~' : ''}${p.data || '?'} - ${S.mapa ? '' : p.mapa + ' '}${p.placar}`, String(p.partida));
      if (COR_RES[p.resultado]) o.style.color = COR_RES[p.resultado];
      return o;
    }));
    const pinta = () => { const o = S.sPart.selectedOptions[0]; S.sPart.style.color = (o && o.style.color) || ''; };
    if (ps.some((p) => +p.partida === +st.k)) S.sPart.value = String(st.k);
    else if (escolher && ps.length) { S.sPart.value = String(ps[0].partida); st.selP.value = S.sPart.value; st.trocar(+ps[0].partida); }
    pinta(); S.sPart.addEventListener('change', pinta);
    st.x3.selK = st.k;
  }

  function volta(st) {
    const base = VB[String(st.D && st.D.meta && st.D.meta.radar || '').replace('_lower', '')];
    if (base && st.svg) st.svg.attr('viewBox', base.join(' '));
    st.x3.vb = null;
  }

  function camera(st, o, T) {
    const eu = meuId(st); if (eu == null) return;
    const q = posSuave(o.players.get(eu), T); if (!q) return;
    const base = VB[String(st.D.meta.radar).replace('_lower', '')] || [0, 0, 1024, 1024];
    const W = Math.min(base[2], 420), H = W * base[3] / base[2];
    let [cx, cy] = q;
    const agora = performance.now(), dt = st.x3.camT ? Math.min(0.2, (agora - st.x3.camT) / 1000) : 1;
    st.x3.camT = agora;
    if (st.x3.vb && Math.hypot(cx - st.x3.vb[0], cy - st.x3.vb[1]) < 250) {
      const k = st.play ? 1 - Math.exp(-dt * 6) : 1;
      cx = st.x3.vb[0] + (cx - st.x3.vb[0]) * k; cy = st.x3.vb[1] + (cy - st.x3.vb[1]) * k;
    }
    st.x3.vb = [cx, cy];
    const x0 = Math.max(base[0], Math.min(base[0] + base[2] - W, cx - W / 2));
    const y0 = Math.max(base[1], Math.min(base[1] + base[3] - H, cy - H / 2));
    st.svg.attr('viewBox', `${x0.toFixed(1)} ${y0.toFixed(1)} ${W.toFixed(1)} ${H.toFixed(1)}`);
  }

  function enquadra(st, o, T) {
    const base = VB[String(st.D.meta.radar).replace('_lower', '')] || [0, 0, 1024, 1024];
    const pts = [];
    for (const arr of o.players.values()) {
      const q = posEm(arr, T); if (!q || q[4] <= 0) continue;
      const s = posSuave(arr, T); if (s) pts.push(s);
    }
    if (!pts.length) return;
    const M = 90, ar = base[2] / base[3];
    let x0 = Math.min(...pts.map((p) => p[0])) - M, x1 = Math.max(...pts.map((p) => p[0])) + M;
    let y0 = Math.min(...pts.map((p) => p[1])) - M, y1 = Math.max(...pts.map((p) => p[1])) + M;
    let w = Math.max(x1 - x0, 320), h = Math.max(y1 - y0, 320 / ar);
    if (w / h > ar) h = w / ar; else w = h * ar;
    w = Math.min(w, base[2]); h = Math.min(h, base[3]);
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const agora = performance.now(), dt = st.x3.camT ? Math.min(0.2, (agora - st.x3.camT) / 1000) : 1;
    st.x3.camT = agora;
    if (st.x3.vb && st.x3.vb.length === 3) {
      const k = st.play ? 1 - Math.exp(-dt * 3) : 1;
      cx = st.x3.vb[0] + (cx - st.x3.vb[0]) * k; cy = st.x3.vb[1] + (cy - st.x3.vb[1]) * k;
      w = st.x3.vb[2] + (w - st.x3.vb[2]) * k; h = w / ar;
    }
    st.x3.vb = [cx, cy, w];
    const vx = Math.max(base[0], Math.min(base[0] + base[2] - w, cx - w / 2));
    const vy = Math.max(base[1], Math.min(base[1] + base[3] - h, cy - h / 2));
    st.svg.attr('viewBox', `${vx.toFixed(1)} ${vy.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
  }

  function minhasMortes(st) {
    if (st.x3.mortesK === st.k + '#' + st.r) return st.x3.mortes;
    const eu = meuId(st); const nome = eu != null ? (st.names.get(eu) || {}).nome : null;
    const ev = (st.D && st.D.replay_eventos && st.D.replay_eventos.data) || [];
    st.x3.mortes = ev.filter((e) => +e.r === +st.r && e.tipo === 'kill' && e.v === nome);
    st.x3.mortesK = st.k + '#' + st.r;
    return st.x3.mortes;
  }

  function cartaoMorte(st, o, m) {
    const eu = meuId(st); const td = +m.t;
    const me = posEm(o.players.get(eu), td);
    const meuTm = me ? me[5] : null;
    let perto = null;
    for (const [p, arr] of o.players) {
      if (p === eu) continue;
      const q = posEm(arr, td); if (!me || !q || q[5] !== meuTm || q[4] <= 0) continue;
      const d = Math.hypot(q[1] - me[1], q[2] - me[2]) * (st.escala || 5) * 0.0254;
      if (!perto || d < perto.d) perto = { d, nome: (st.names.get(p) || {}).nome || '?' };
    }
    let inv = '';
    const es = (st.D.replay_estado && st.D.replay_estado.data) || [];
    for (const e of es) if (+e.r === +st.r && +e.p === eu && +e.t <= td) inv = e.inv;
    const gr = String(inv || '').split('|').filter((s) => /Grenade|Flashbang|Molotov/.test(s));
    const nomeG = { 'Smoke Grenade': 'smoke', 'Flashbang': 'flash', 'High Explosive Grenade': 'HE', 'Molotov': 'molotov', 'Incendiary Grenade': 'incendiária', 'Decoy Grenade': 'decoy' };
    const lugar = me ? nomeZona(st.D.meta.radar, me[1], me[2]) : '';
    const c = el('div', 'rp3-morte');
    c.dataset.r = st.r; c.dataset.t = Math.max(0, td - 2);
    c.append(el('div', 'rp3-m-ti', 'Pausa para análise'));
    c.append(el('div', 'rp3-m-h', `Você morre em 2 s${lugar ? ' na posição ' + lugar : ''}`));
    const ul = el('ul', 'rp3-m-q');
    for (const t of ['O que você está vendo agora? De onde o tiro pode vir?', 'Quem do seu time consegue trocar se você cair?',
      'Dava para jogar uma granada antes de aparecer?']) ul.append(el('li', null, t));
    c.append(ul);
    const f = el('div', 'rp3-m-f');
    const linha = (k, v) => { const d = el('div'); const b = el('b', null, k + ': '); d.append(b, document.createTextNode(v)); f.append(d); };
    linha('Quem te mata', [m.a || '?', armaBonita(m.arma), bool(m.hs) ? 'HS' : ''].filter(Boolean).join(' - '));
    linha('Colega mais perto', perto ? `${perto.nome}, a ${fmt(perto.d)} m${perto.d > 15 ? ' (longe demais para trocar)' : ' (dá para trocar)'}` : 'nenhum vivo');
    linha('Granadas no bolso', gr.length ? gr.map((g) => nomeG[g] || g).join(', ') : 'nenhuma');
    c.append(f);
    const bts = el('div', 'rp3-m-bts');
    const b1 = el('button', 'rp2-btn rp3-prim', '▶ Continuar replay'); b1.onclick = () => { c.remove(); st.x3.card = null; st.setPlay(true); };
    const b2 = el('button', 'rp2-btn', '⟲ Ver de novo (5 s antes)');
    b2.onclick = () => { c.remove(); st.x3.card = null; st.x3.pausados.delete(st.k + '#' + st.r + '#' + m.t); st.t = Math.max(0, td - 7); st.setPlay(true); };
    bts.append(b1, b2); c.append(bts);
    if (st.x3.card) st.x3.card.remove();
    st.x3.card = c;
    if (st.root.classList.contains('sem-coach')) { const bt = st.root.querySelector('.rp2-coach-bt'); if (bt) bt.click(); }
    const alvo = st.coachEl || st.mapBox;
    const lista = alvo.querySelector('.rp2-cl');
    if (lista) lista.before(c); else alvo.prepend(c);
    setTimeout(() => { try { b1.focus({ preventScroll: true }); } catch (e) { /* */ } }, 0);
  }

  function compraDoRound(st, T) {
    const cp = st.x3.cp; if (!cp) return;
    const key = st.k + '#' + st.r;
    if (key === st.x3.compraKey) return;
    st.x3.compraKey = key;
    const d = dash.data('compras_conselho');
    if (d.status !== 'ok') { cp.hidden = true; st.x3.compraKey = ''; return; }
    const row = d.data.find((x) => +x.partida === +st.k && +x.r === +st.r);
    if (!row || !row.recomendado) { cp.hidden = true; return; }
    const N = { cheia: 'compra cheia', force: 'force buy', eco: 'eco', pistol: 'pistol' };
    cp.replaceChildren();
    const h = el('div', 'rp3-c-h');
    const chip = (t, cls) => el('span', 'rp3-chip ' + (cls || ''), t);
    h.append(el('b', null, '$ Compra deste round'), chip('recomendado: ' + (N[row.recomendado] || row.recomendado), 'rec'),
      chip('time: ' + (N[row.time] || row.time || '—'), row.time === row.recomendado || row.recomendado === 'pistol' ? 'ok' : 'ruim'),
      chip('você: ' + (N[row.minha] || row.minha || '—'), (row.minha === row.time || row.recomendado === 'pistol') ? 'ok' : 'ruim'));
    cp.append(h);
    cp.append(el('div', 'rp3-c-t', row.motivo + (row.minha_desc ? ` Você comprou: ${row.minha_desc}.` : '')));
    if (row.alerta) cp.append(el('div', 'rp3-c-a', '⚠ ' + row.alerta.charAt(0).toUpperCase() + row.alerta.slice(1) + '.'));
    if (row.aviso) cp.append(el('div', 'rp3-c-t', 'ⓘ ' + row.aviso.charAt(0).toUpperCase() + row.aviso.slice(1) + '.'));
    cp.hidden = false;
  }

  const NCOMPRA = { cheia: 'compra cheia', force: 'force buy', eco: 'eco', pistol: 'round de pistola' };
  const DICA_COMPRA = { cheia: 'a', eco: 'b', force: 'c', pistol: 'd' };
  function cartaoCompra(row) {
    const ruim = !!row.alerta;
    const c = el('div', 'rp2-cm rp3-cc ' + (ruim ? 'erro' : 'neutro'));
    c.append(el('span', 'rp2-cm-ic', '$'));
    const b = el('div', 'rp2-cm-c');
    const h = el('div', 'rp2-cm-h'); h.append(el('span', 'rp2-cm-q', 'COMPRA'), el('span', 'rp2-cm-t', 'início do round'));
    b.append(h, el('div', 'rp2-cm-ti', 'Recomendado: ' + (NCOMPRA[row.recomendado] || row.recomendado)));
    b.append(el('div', 'rp2-cm-tx', row.motivo));
    const fx = el('div', 'rp2-cm-fix');
    fx.append(el('b', null, 'O que fazer: '), document.createTextNode(DICA_COMPRA[row.recomendado] || ''));
    b.append(fx);
    const quem = el('div', 'rp2-cm-tx');
    quem.textContent = `Time: ${NCOMPRA[row.time] || row.time || '—'} · Você: ${NCOMPRA[row.minha] || row.minha || '—'}${row.minha_desc ? ` (${row.minha_desc})` : ''}.`;
    b.append(quem);
    if (row.alerta) b.append(el('div', 'rp3-c-a', '⚠ ' + row.alerta));
    c.append(b);
    return c;
  }
  function compraNoCoach(st) {
    const L = st.coachLista || (st.coachEl && st.coachEl.querySelector('.rp2-cl'));
    if (!L) return false;
    const d = dash.data('compras_conselho'); if (d.status !== 'ok') return true;
    for (const sep of L.querySelectorAll('.rp2-cr')) {
      const nx = sep.nextElementSibling;
      if (nx && nx.classList.contains('rp3-cc')) continue;
      const r = +String(sep.textContent).replace(/\D+/g, '');
      const row = d.data.find((x) => +x.partida === +st.k && +x.r === r);
      if (row && row.recomendado) sep.after(cartaoCompra(row));
    }
    return true;
  }

  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function destacaNomes(st) {
    const L = st.coachLista || (st.coachEl && st.coachEl.querySelector('.rp2-cl'));
    if (!L || !st.names) return;
    if (st.x3.reK !== st.k) {
      const ns = [...st.names.values()].map((v) => String(v.nome || '')).filter((n) => n.length >= 2).sort((a, b) => b.length - a.length);
      st.x3.reNomes = ns.length ? new RegExp('(' + ns.map(escRe).join('|') + ')', 'g') : null;
      st.x3.reK = st.k;
    }
    const re = st.x3.reNomes; if (!re) return;
    for (const e of L.querySelectorAll('.rp2-cm-tx:not([data-nm]),.rp2-cm-ti:not([data-nm]),.rp2-cv-tx:not([data-nm]),.rp2-cm-fix:not([data-nm])')) {
      e.setAttribute('data-nm', '1');
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); const nodes = [];
      while (w.nextNode()) nodes.push(w.currentNode);
      for (const tn of nodes) {
        const t = tn.nodeValue; re.lastIndex = 0;
        if (!re.test(t)) continue;
        re.lastIndex = 0;
        const fr = document.createDocumentFragment(); let i = 0, m;
        while ((m = re.exec(t))) { fr.append(t.slice(i, m.index)); fr.append(el('b', 'rp3-nm', m[0])); i = m.index + m[0].length; }
        fr.append(t.slice(i)); tn.replaceWith(fr);
      }
    }
  }

  function fimDoRound(st) {
    const ban = st.root && st.root.querySelector('.rp2-banner');
    let bar = st.x3.fim;
    const visivel = ban && !ban.hidden && ban.offsetParent !== null;
    if (!visivel) { if (bar) bar.hidden = true; return; }
    const key = st.k + '#' + st.r;
    if (!bar || bar.dataset.k !== key) {
      if (bar) bar.remove();
      bar = el('div', 'rp3-fim'); bar.dataset.k = key;
      const b1 = el('button', 'rp3-fb', '⟲ Rever o round');
      b1.onclick = () => { bar.hidden = true; st.t = 0; if (st.x3) st.x3.lastT = 0; st.setPlay(true); };
      bar.append(b1);
      const mortes = minhasMortes(st);
      if (mortes.length) {
        const m = mortes[mortes.length - 1];
        const b2 = el('button', 'rp3-fb', '⏪ 5 s antes da minha morte');
        b2.onclick = () => { bar.hidden = true; st.x3.pausados.add(st.k + '#' + st.r + '#' + m.t); st.t = Math.max(0, +m.t - 5); st.x3.lastT = st.t; st.setPlay(true); };
        bar.append(b2);
      }
      const nRounds = st.idx && st.idx.size ? Math.max(...st.idx.keys()) : null;
      if (!nRounds || +st.r < nRounds) {
        const b3 = el('button', 'rp3-fb rp3-fb-p', 'Próximo round ▶');
        b3.onclick = () => { bar.hidden = true; const prox = st.idx ? [...st.idx.keys()].filter((x) => x > +st.r).sort((a, b) => a - b)[0] : null; const r = prox || +st.r + 1; if (st.goto) st.goto(r); else if (window.rpIrPara) window.rpIrPara(r, 0, st.k, true); setTimeout(() => st.setPlay(true), 60); };
        bar.append(b3);
      }
      (ban.parentElement || st.mapBox).append(bar); st.x3.fim = bar;
    }
    bar.style.top = (ban.offsetTop + ban.offsetHeight + 10) + 'px';
    bar.hidden = false;
  }

  // troca de partida, carregamento e erro: ações de fim de round, faixa de compra e cartão do jogador saem da tela
  (window.rpLimpaExtras = window.rpLimpaExtras || []).push((st) => {
    if (!st.x3) return;
    if (st.x3.fim) { st.x3.fim.remove(); st.x3.fim = null; }
    if (st.x3.cp) { st.x3.cp.hidden = true; st.x3.cp.replaceChildren(); } st.x3.compraKey = '';
    if (st.x3.card) { if (st.x3.card.remove) st.x3.card.remove(); st.x3.card = null; }
  });
  window.rpExtraRender = function (st, o, T) {
    try {
      if (!st || !st.D) return;
      montaControles(st);
      if (st.x3.sel && st.x3.selK !== st.k) preencheSel(st, false);
      if (st.x3.lastK !== st.k) { st.x3.lastK = st.k; st.x3.vb = null; }
      if (st.x3.seguir) camera(st, o, T);
      else if (st.x3.enq) enquadra(st, o, T);
      const semCoach = st.root && st.root.classList.contains('sem-coach');
      if (!semCoach && compraNoCoach(st)) { if (st.x3.cp) st.x3.cp.hidden = true; st.x3.compraKey = ''; }
      else compraDoRound(st, T);
      destacaNomes(st);
      fimDoRound(st);
      // pausa automática 2 s antes de cada morte sua
      if (st.x3.pausar && st.play) {
        const prev = st.x3.lastT == null ? T : st.x3.lastT;
        for (const m of minhasMortes(st)) {
          const tp = +m.t - 2, id = st.k + '#' + st.r + '#' + m.t;
          if (prev < tp && T >= tp && !st.x3.pausados.has(id)) {
            st.x3.pausados.add(id); st.t = tp; st.setPlay(false); cartaoMorte(st, o, m); break;
          }
        }
      }
      if (st.x3.card && st.play) { st.x3.card.remove(); st.x3.card = null; }
      st.x3.lastT = T;
    } catch (e) { /* o replay segue mesmo se algo daqui falhar */ }
  };

  // ================= ECONOMIA: resumo do conselheiro de compra =================
  dash.draw('cp-resumo', (box) => {
    const d = dash.data('compras_conselho');
    if (d.status !== 'ok') { box.textContent = d.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
    const R = d.data.filter((r) => r.recomendado && r.recomendado !== 'pistol');
    const seg = R.filter((r) => r.time === r.recomendado), nseg = R.filter((r) => r.time && r.time !== r.recomendado);
    const wr = (a) => (a.length ? Math.round(100 * a.filter((r) => bool(r.venceu)).length / a.length) : null);
    const minhas = d.data.filter((r) => r.alerta && /você/.test(r.alerta));
    const ruins = d.data.filter((r) => bool(r.compra_ruim));
    box.replaceChildren();
    const g = el('div', 'mi-grid');
    const tile = (t, v, c) => { const x = el('div', 'mi-tile'); x.append(el('div', 'mi-t', t), el('div', 'mi-v', v), el('div', 'mi-c', c)); g.append(x); };
    tile('Time seguiu a recomendação', `${seg.length} de ${R.length}`, `venceu ${wr(seg) ?? '—'}% desses rounds`);
    tile('Time fugiu da recomendação', `${nseg.length}`, `venceu ${wr(nseg) ?? '—'}% desses rounds`);
    tile('Sua compra diferente do time', `${minhas.length}`, 'rounds em que você comprou sozinho, economizou ou comprou menos que dava');
    tile('Rounds perdidos com compra ruim', `${ruins.length}`, 'do time ou sua');
    box.append(g);
    if (ruins.length) {
      box.append(el('div', 'gu-sub', 'Rounds perdidos com compra ruim'));
      const L = el('div', 'du-lista');
      for (const r of ruins.slice().reverse()) {
        const it = el('div', 'cp-it');
        it.append(el('span', 'cp-r', `#${r.partida} ${r.mapa} · R${r.r} · ${r.lado}`), el('span', 'cp-a', r.alerta));
        const b = el('button', 'db-mc-ver', '▶ Ver no replay');
        b.onclick = () => { if (window.rpIrPara) window.rpIrPara(+r.r, 0, +r.partida, true); };
        it.append(b); L.append(it);
      }
      box.append(L);
    }
  });

  // ================= MAPA DE CALOR POR TEMPO DE ROUND =================
  const PC = { mapa: '', lado: 'TR', marco: 30 };
  const MARCOS = [[15, '1:40'], [30, '1:25'], [45, '1:10'], [60, '0:55'], [75, '0:40']];
  function radarCalor(pts, radar, cor, rot) {
    const svg = document.createElementNS(NS, 'svg');
    const vb = VB[radar] || [0, 0, 1024, 1024];
    svg.setAttribute('viewBox', vb.join(' ')); svg.setAttribute('class', 'pc-svg'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', rot);
    const s = d3.select(svg);
    s.append('image').attr('href', RAD()[radar] || '').attr('width', 1024).attr('height', 1024).style('opacity', 0.55);
    if (window.csRotulos) { const g = window.csRotulos(s, radar, 15); if (g) g.style('opacity', 0.45); }
    const C = 32, m = new Map();
    for (const p of pts) { const k = Math.floor(p.x / C) + ',' + Math.floor(p.y / C); m.set(k, (m.get(k) || 0) + 1); }
    const max = Math.max(1, ...m.values());
    for (const [k, n] of m) {
      const [i, j] = k.split(',').map(Number);
      s.append('rect').attr('x', i * C).attr('y', j * C).attr('width', C).attr('height', C).attr('rx', 6)
        .style('fill', cor).style('opacity', 0.15 + 0.75 * Math.sqrt(n / max));
    }
    return svg;
  }
  function topZonas(pts, radar) {
    const m = new Map();
    for (const p of pts) { const z = nomeZona(radar, p.x, p.y); if (z) m.set(z, (m.get(z) || 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([z, n]) => `${z} (${Math.round(100 * n / pts.length)}%)`);
  }
  dash.draw('pc-calor', (box) => {
    const d = dash.data('posicao_tempo');
    if (d.status !== 'ok') { box.textContent = d.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
    const mapas = [...new Set(d.data.map((r) => r.radar))];
    if (!PC.mapa || !mapas.includes(PC.mapa)) PC.mapa = mapas.includes('de_dust2') ? 'de_dust2' : mapas[0];
    box.replaceChildren();
    const ctl = el('div', 'ctl');
    const fld = (l, sel) => { const f = el('div', 'fld'); f.append(el('span', 'fld-l', l), sel); ctl.append(f); };
    const sm = el('select', 'dash-select'); const NOME = { de_dust2: 'Dust2', de_inferno: 'Inferno', de_mirage: 'Mirage', de_cache: 'Cache', de_nuke: 'Nuke', de_ancient: 'Ancient', de_anubis: 'Anubis' };
    for (const m of mapas) sm.append(new Option(NOME[m] || m, m)); sm.value = PC.mapa; sm.onchange = () => { PC.mapa = sm.value; dash.draw('pc-calor'); };
    const sl = el('select', 'dash-select'); for (const l of ['TR', 'CT']) sl.append(new Option('Lado ' + l, l)); sl.value = PC.lado; sl.onchange = () => { PC.lado = sl.value; dash.draw('pc-calor'); };
    fld('Mapa', sm); fld('Lado', sl);
    const seg = el('div', 'rp2-seg pc-seg');
    for (const [m, rel] of MARCOS) { const b = el('button', PC.marco === m ? 'on' : '', rel); b.onclick = () => { PC.marco = m; dash.draw('pc-calor'); }; seg.append(b); }
    const f = el('div', 'fld'); f.append(el('span', 'fld-l', 'Relógio do round'), seg); ctl.append(f);
    box.append(ctl);
    const base = d.data.filter((r) => r.radar === PC.mapa && r.lado === PC.lado && +r.marco === PC.marco);
    const eu = base.filter((r) => r.quem === 'voce').map((r) => ({ x: +r.x, y: +r.y }));
    const col = base.filter((r) => r.quem === 'colega' && bool(r.venceu)).map((r) => ({ x: +r.x, y: +r.y }));
    const nR = new Set(base.filter((r) => r.quem === 'voce').map((r) => r.partida + '#' + r.round)).size;
    const w = el('div', 'pc-wrap');
    const cel = (t, sub, svg, zs) => { const c = el('div', 'pc-cel'); c.append(el('div', 'pc-h', t), el('div', 'pc-s', sub), svg, el('div', 'pc-z', zs.length ? 'Mais tempo em: ' + zs.join(', ') : 'Sem dados neste filtro.')); w.append(c); };
    cel('Você', `${eu.length} posições em ${nR} rounds`, radarCalor(eu, PC.mapa, '#F2C35B', 'Onde você estava'), topZonas(eu, PC.mapa));
    cel('Seus colegas nos rounds vencidos', `${col.length} posições`, radarCalor(col, PC.mapa, '#5aa9f5', 'Onde os colegas estavam nos rounds vencidos'), topZonas(col, PC.mapa));
    box.append(w);
  });

  // ================= RELATÓRIO DE EVOLUÇÃO =================
  const EV = { n: 3 };
  dash.draw('ev-rel', (box) => {
    const P = dash.data('partidas'), M = dash.data('mira_jogadores'), C = dash.data('mortes_causa');
    if ([P, M, C].some((x) => x.status !== 'ok')) { box.textContent = [P, M, C].some((x) => x.status === 'error') ? 'Não foi possível carregar.' : 'Carregando…'; return; }
    const ps = P.data.map((r) => +r.partida).sort((a, b) => a - b);
    const met = [
      { k: 'parado', t: 'Parado ao atirar', u: '%', melhor: 1, f: (k) => { const r = M.data.find((x) => +x.partida === k && bool(x.eu)); return r ? +r.parado_pct : null; } },
      { k: 'bala', t: 'Precisão da 1ª bala', u: '%', melhor: 1, f: (k) => { const r = M.data.find((x) => +x.partida === k && bool(x.eu)); return r ? +r.primeira_bala_pct : null; } },
      { k: 'cabeca', t: 'Acertos na cabeça', u: '%', melhor: 1, f: (k) => { const r = M.data.find((x) => +x.partida === k && bool(x.eu)); return r ? +r.cabeca_pct : null; } },
      { k: 'troca', t: 'Mortes longe do time, sem troca', u: '%', melhor: -1, f: (k) => { const m = C.data.filter((x) => +x.partida === k && (window.csTroca ? window.csTroca.conhecida(x) : true)); return m.length ? 100 * m.filter((x) => bool(x.sozinho) && (window.csTroca ? window.csTroca.semTroca(x) : !bool(x.trocado))).length / m.length : null; } },
      { k: 'abert', t: 'Aberturas vencidas', u: '%', melhor: 1, f: (k) => { const r = P.data.find((x) => +x.partida === k); const a = +r.entry_k, b = +r.entry_d; return a + b ? 100 * a / (a + b) : null; } },
      { k: 'flash', t: 'Aliados cegados por partida', u: '', melhor: -1, f: (k) => { const r = P.data.find((x) => +x.partida === k); return r ? +r.flash_aliados : null; } },
      { k: 'adr', t: 'ADR', u: '', melhor: 1, f: (k) => { const r = P.data.find((x) => +x.partida === k); return r ? +r.adr : null; } },
      // recomendação diagnóstica: só o KAST VERIFICADO (estimado não é fato comprovado; indeterminado é só um limite)
      { k: 'kast', t: 'KAST (só partidas verificadas)', u: '%', melhor: 1, f: (k) => { const r = P.data.find((x) => +x.partida === k);
        return r && window.csKast.usavel(r, 'kast_rounds') && r.kast_estado === 'verificado' ? (100 * r.kast_rounds) / r.kast_base : null; },
        // média de cada lado pela base única (kast_base), como a Evolução e o placar; só as partidas verificadas
        agrega(ks) { const rs = ks.map((k) => P.data.find((x) => +x.partida === k)).filter((r) => r && r.kast_estado === 'verificado');
          return window.csKast.agrega(rs, 'kast_rounds').pct; },
        // cobertura: quantas partidas de cada lado têm KAST verificado
        cob(a, b) { const n = (ks) => ks.filter((k) => this.f(k) != null).length; return ` — ${n(a)} de ${a.length} e ${n(b)} de ${b.length}`; } },
    ];
    const n = Math.min(EV.n, Math.floor(ps.length / 2));
    const rec = ps.slice(-n), ant = ps.slice(-2 * n, -n);
    const media = (m, ks) => { if (m.agrega) return m.agrega(ks); const v = ks.map(m.f).filter((x) => x != null && !isNaN(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    box.replaceChildren();
    const ctl = el('div', 'rp2-seg pc-seg');
    for (const v of [3, 5]) { const b = el('button', EV.n === v ? 'on' : '', `Últimas ${v} × ${v} anteriores`); b.onclick = () => { EV.n = v; dash.draw('ev-rel'); }; ctl.append(b); }
    box.append(ctl);
    const linhas = met.map((m) => {
      const a = media(m, ant), b = media(m, rec);
      const dlt = a != null && b != null ? b - a : null;
      const rel = dlt != null && a ? (dlt / Math.abs(a)) * m.melhor : 0;
      return { m, a, b, dlt, rel };
    });
    const tb = el('table', 'ev-tab'); const th = el('tr');
    for (const t of ['Métrica', `Partidas ${ant[0]}–${ant[ant.length - 1]}`, `Partidas ${rec[0]}–${rec[rec.length - 1]}`, 'Mudança']) th.append(el('th', null, t));
    const thead = el('thead'); thead.append(th); tb.append(thead);
    const tbody = el('tbody');
    for (const l of linhas) {
      const tr = el('tr');
      const fu = (v) => (v == null || isNaN(v) ? '—' : fmt(v, l.m.k === 'flash' ? 1 : 0) + l.m.u);
      tr.append(el('td', 'l', l.m.t + (l.m.cob ? l.m.cob(ant, rec) : '')), el('td', null, fu(l.a)), el('td', null, fu(l.b)));
      const td = el('td', l.rel > 0.03 ? 'good' : l.rel < -0.03 ? 'bad' : '');
      td.textContent = l.dlt == null ? '—' : `${l.rel > 0.03 ? '▲ melhorou' : l.rel < -0.03 ? '▼ piorou' : '= igual'} (${l.dlt > 0 ? '+' : ''}${fmt(l.dlt, l.m.k === 'flash' ? 1 : 0)}${l.m.u})`;
      tr.append(td); tbody.append(tr);
    }
    tb.append(tbody); const tw = el('div', 'tw'); tw.append(tb); box.append(tw);
    const DICA = {
      parado: 'Counter-strafe antes de cada tiro: solte a tecla e toque o lado oposto. 10 min de aim_botz andando de lado.',
      bala: 'Mira parada na altura da cabeça antes de abrir; primeiro tiro com calma, sem spray.',
      cabeca: 'Crosshair placement: mira sempre na altura da cabeça enquanto anda, não no chão.',
      troca: 'Antes de pegar duelo, veja no radar se um colega está a menos de 15 m para trocar.',
      abert: 'Entre com flash do colega ou espere o trader; não pegue o primeiro duelo seco.',
      flash: 'Avise no rádio antes de soltar a flash e prefira pop-flash por cima da parede.',
      adr: 'Jogue utilitária de dano (HE, molotov) nas posições comuns antes da execução.',
      kast: 'Jogue mais perto do time para ser trocado ou dar assistência; evite morrer sozinho.',
    };
    const foco = linhas.filter((l) => l.dlt != null).sort((a, b) => a.rel - b.rel).slice(0, 2);
    box.append(el('div', 'gu-sub', 'Foque nestes 2 pontos na próxima sessão'));
    const ol = el('ol', 'funcao-rec');
    for (const l of foco) {
      const li = el('li'); li.append(el('b', null, `${l.m.t} (${l.rel < -0.03 ? 'piorou' : l.rel > 0.03 ? 'melhorou pouco' : 'parado'}): `), document.createTextNode(DICA[l.m.k]));
      ol.append(li);
    }
    box.append(ol);
  });

  // ================= PRANCHETA TÁTICA =================
  const PT = { mapa: 'de_dust2', ferr: 'seta', cor: '#F2C35B', itens: [], desfeitos: [], nome: '' };
  const CHAVE = 'cs2-prancheta-v1';
  const lerSalvas = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch (e) { return []; } };
  const gravar = (l) => { try { localStorage.setItem(CHAVE, JSON.stringify(l)); return true; } catch (e) { return false; } };
  const FERR = [['seta', '➜ Seta'], ['caneta', '✎ Caneta'], ['smoke', '☁ Smoke'], ['molotov', '🔥 Molotov'], ['flash', '✸ Flash'], ['he', '● HE'],
    ['ct', '● CT'], ['tr', '● TR'], ['texto', 'T Texto'], ['apagar', '⌫ Apagar']];
  const CORES = ['#F2C35B', '#ff5a4a', '#5aa9f5', '#6fdc7f', '#ffffff'];
  function desenhaItem(g, it, i) {
    const s = d3.select(g);
    const grp = s.append('g').attr('data-i', i).style('cursor', PT.ferr === 'apagar' ? 'pointer' : null);
    if (it.t === 'seta' || it.t === 'caneta') {
      const p = grp.append('path').attr('d', 'M' + it.p.map((q) => q.join(',')).join('L')).style('fill', 'none').style('stroke', it.c)
        .style('stroke-width', it.t === 'seta' ? 7 : 5).style('stroke-linecap', 'round').style('stroke-linejoin', 'round');
      if (it.t === 'seta') p.attr('marker-end', `url(#pt-seta-${it.c.slice(1)})`);
    } else if (it.t === 'smoke') {
      grp.append('circle').attr('cx', it.x).attr('cy', it.y).attr('r', 30).style('fill', 'rgba(220,226,230,.55)').style('stroke', '#fff').style('stroke-width', 2);
    } else if (it.t === 'molotov') {
      grp.append('circle').attr('cx', it.x).attr('cy', it.y).attr('r', 24).style('fill', 'rgba(255,120,40,.55)').style('stroke', '#ff7a2a').style('stroke-width', 2);
    } else if (it.t === 'flash') {
      const R = 18, r = 7, pts = [];
      for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, rr = k % 2 ? r : R; pts.push([it.x + rr * Math.cos(a), it.y + rr * Math.sin(a)]); }
      grp.append('polygon').attr('points', pts.map((q) => q.join(',')).join(' ')).style('fill', '#fff').style('stroke', '#333');
    } else if (it.t === 'he') {
      grp.append('circle').attr('cx', it.x).attr('cy', it.y).attr('r', 12).style('fill', '#6fdc7f').style('stroke', '#111').style('stroke-width', 2);
    } else if (it.t === 'ct' || it.t === 'tr') {
      grp.append('circle').attr('cx', it.x).attr('cy', it.y).attr('r', 15).style('fill', it.t === 'ct' ? '#5aa9f5' : '#f0a640').style('stroke', '#111').style('stroke-width', 2.5);
      grp.append('text').attr('x', it.x).attr('y', it.y).attr('dy', '0.35em').attr('text-anchor', 'middle').style('font-size', '16px').style('font-weight', 800).style('fill', '#111').text(it.n || '');
    } else if (it.t === 'texto') {
      grp.append('text').attr('x', it.x).attr('y', it.y).style('font-size', '26px').style('font-weight', 800).style('fill', it.c)
        .style('paint-order', 'stroke').style('stroke', '#000').style('stroke-width', 5).text(it.s);
    }
  }
  dash.draw('pt-quadro', (box) => {
    box.replaceChildren();
    const ctl = el('div', 'ctl pt-ctl');
    const sm = el('select', 'dash-select'); const NOME = { de_dust2: 'Dust2', de_mirage: 'Mirage', de_inferno: 'Inferno', de_nuke: 'Nuke (cima)', de_nuke_lower: 'Nuke (baixo)', de_ancient: 'Ancient', de_anubis: 'Anubis', de_cache: 'Cache' };
    for (const [m, n] of Object.entries(NOME)) sm.append(new Option(n, m));
    sm.value = PT.mapa; sm.onchange = () => { PT.mapa = sm.value; PT.itens = []; PT.desfeitos = []; dash.draw('pt-quadro'); };
    const f1 = el('div', 'fld'); f1.append(el('span', 'fld-l', 'Mapa'), sm); ctl.append(f1);
    const fer = el('div', 'pt-fer');
    for (const [k, n] of FERR) { const b = el('button', 'rp2-btn' + (PT.ferr === k ? ' on' : ''), n); b.onclick = () => { PT.ferr = k; dash.draw('pt-quadro'); }; fer.append(b); }
    const cores = el('div', 'pt-cores');
    for (const c of CORES) { const b = el('button', 'pt-cor' + (PT.cor === c ? ' on' : '')); b.style.background = c; b.title = 'Cor'; b.onclick = () => { PT.cor = c; dash.draw('pt-quadro'); }; cores.append(b); }
    const acoes = el('div', 'pt-fer');
    const bU = el('button', 'rp2-btn', '↶ Desfazer'); bU.onclick = () => { if (PT.itens.length) { PT.desfeitos.push(PT.itens.pop()); dash.draw('pt-quadro'); } };
    const bR = el('button', 'rp2-btn', '↷ Refazer'); bR.onclick = () => { if (PT.desfeitos.length) { PT.itens.push(PT.desfeitos.pop()); dash.draw('pt-quadro'); } };
    const bL = el('button', 'rp2-btn', '🗑 Limpar'); bL.onclick = () => { if (PT.itens.length) { PT.desfeitos = PT.itens.slice().reverse(); PT.itens = []; dash.draw('pt-quadro'); } };
    acoes.append(bU, bR, bL);
    box.append(ctl, fer, cores, acoes);
    // quadro
    const wrap = el('div', 'pt-wrap');
    const svg = document.createElementNS(NS, 'svg');
    const vbase = PT.mapa === 'de_nuke_lower' ? VB.de_nuke : (VB[PT.mapa] || [0, 0, 1024, 1024]);
    svg.setAttribute('viewBox', vbase.join(' ')); svg.setAttribute('class', 'pt-svg'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Prancheta tática');
    const s = d3.select(svg);
    const defs = s.append('defs');
    for (const c of CORES) defs.append('marker').attr('id', 'pt-seta-' + c.slice(1)).attr('viewBox', '0 0 10 10').attr('refX', 6).attr('refY', 5)
      .attr('markerWidth', 4).attr('markerHeight', 4).attr('orient', 'auto-start-reverse').append('path').attr('d', 'M0 0L10 5L0 10z').style('fill', c);
    s.append('rect').attr('x', 0).attr('y', 0).attr('width', 1024).attr('height', 1024).style('fill', '#0b0f14');
    s.append('image').attr('href', RAD()[PT.mapa] || '').attr('width', 1024).attr('height', 1024);
    if (window.csRotulos) { const g = window.csRotulos(s, PT.mapa, 14); if (g) g.style('opacity', 0.7); }
    const gI = s.append('g').node();
    PT.itens.forEach((it, i) => desenhaItem(gI, it, i));
    wrap.append(svg); box.append(wrap);
    // desenho com dedo ou mouse
    const ponto = (ev) => { const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const q = pt.matrixTransform(svg.getScreenCTM().inverse()); return [Math.round(q.x), Math.round(q.y)]; };
    let atual = null;
    svg.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      const [x, y] = ponto(ev);
      if (PT.ferr === 'apagar') {
        const g = ev.target.closest && ev.target.closest('g[data-i]');
        if (g) { PT.desfeitos = []; PT.itens.splice(+g.getAttribute('data-i'), 1); dash.draw('pt-quadro'); }
        return;
      }
      if (PT.ferr === 'seta' || PT.ferr === 'caneta') {
        atual = { t: PT.ferr, c: PT.cor, p: [[x, y]] }; svg.setPointerCapture(ev.pointerId);
        const g = document.createElementNS(NS, 'g'); gI.append(g); atual.g = g; return;
      }
      if (PT.ferr === 'texto') {
        const inp = el('input', 'pt-inp'); inp.placeholder = 'Texto e Enter';
        const r = svg.getBoundingClientRect();
        inp.style.left = (ev.clientX - r.left) + 'px'; inp.style.top = (ev.clientY - r.top) + 'px';
        wrap.append(inp); inp.focus();
        const fim = () => { const v = inp.value.trim(); inp.remove(); if (v) { PT.itens.push({ t: 'texto', x, y, s: v, c: PT.cor }); PT.desfeitos = []; dash.draw('pt-quadro'); } };
        inp.onkeydown = (e) => { if (e.key === 'Enter') fim(); if (e.key === 'Escape') inp.remove(); };
        inp.onblur = fim; return;
      }
      const it = { t: PT.ferr, x, y, c: PT.cor };
      if (PT.ferr === 'ct' || PT.ferr === 'tr') it.n = PT.itens.filter((q) => q.t === PT.ferr).length + 1;
      PT.itens.push(it); PT.desfeitos = []; dash.draw('pt-quadro');
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!atual) return;
      const q = ponto(ev); const u = atual.p[atual.p.length - 1];
      if (Math.hypot(q[0] - u[0], q[1] - u[1]) < 6) return;
      if (atual.t === 'seta') atual.p = [atual.p[0], q]; else atual.p.push(q);
      atual.g.replaceChildren(); desenhaItem(atual.g, atual, -1);
    });
    const solta = () => { if (!atual) return; const it = atual; atual = null; delete it.g; if (it.p.length > 1) { PT.itens.push(it); PT.desfeitos = []; } dash.draw('pt-quadro'); };
    svg.addEventListener('pointerup', solta); svg.addEventListener('pointercancel', solta);
    // salvar, abrir, baixar imagem
    const sv = el('div', 'pt-salvar');
    const nm = el('input', 'pt-nome'); nm.placeholder = 'Nome da jogada (ex.: execução B com 3 smokes)'; nm.value = PT.nome; nm.oninput = () => { PT.nome = nm.value; };
    const bS = el('button', 'rp2-btn', '💾 Salvar');
    const msg = el('span', 'pt-msg');
    bS.onclick = () => {
      if (!PT.itens.length) { msg.textContent = 'Desenhe algo antes de salvar.'; return; }
      const l = lerSalvas(); const nome = nm.value.trim() || `Jogada ${l.length + 1}`;
      l.unshift({ nome, mapa: PT.mapa, itens: PT.itens, em: new Date().toISOString() });
      msg.textContent = gravar(l.slice(0, 60)) ? 'Salva neste aparelho.' : 'Não foi possível salvar neste navegador.';
      dash.draw('pt-quadro');
    };
    const bP = el('button', 'rp2-btn', '⬇ Baixar imagem');
    bP.onclick = () => {
      const clone = svg.cloneNode(true); clone.setAttribute('xmlns', NS);
      const vb = svg.getAttribute('viewBox').split(' ').map(Number);
      const img = clone.querySelector('image');
      const fazer = (href) => {
        if (img && href) img.setAttribute('href', href);
        const txt = new XMLSerializer().serializeToString(clone);
        const im = new Image(); const K = 1600 / vb[2];
        im.onload = () => {
          const cv = document.createElement('canvas'); cv.width = Math.round(vb[2] * K); cv.height = Math.round(vb[3] * K);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          const a = document.createElement('a'); a.download = (nm.value.trim() || 'prancheta') + '.png'; a.href = cv.toDataURL('image/png'); a.click();
        };
        im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(txt);
      };
      // o radar entra na imagem como dado embutido
      fetch(RAD()[PT.mapa]).then((r) => r.blob()).then((b) => { const fr = new FileReader(); fr.onload = () => fazer(fr.result); fr.readAsDataURL(b); }).catch(() => fazer(null));
    };
    sv.append(nm, bS, bP, msg); box.append(sv);
    const salvas = lerSalvas();
    if (salvas.length) {
      box.append(el('div', 'gu-sub', 'Jogadas salvas neste aparelho'));
      const L = el('div', 'pt-lista');
      salvas.forEach((j, i) => {
        const it = el('div', 'cp-it');
        it.append(el('span', 'cp-r', `${j.nome}`), el('span', 'cp-a', `${NOME[j.mapa] || j.mapa} · ${j.itens.length} marcas`));
        const bA = el('button', 'db-mc-ver', 'Abrir'); bA.onclick = () => { PT.mapa = j.mapa; PT.itens = j.itens.slice(); PT.desfeitos = []; PT.nome = j.nome; dash.draw('pt-quadro'); };
        const bX = el('button', 'db-mc-ver', 'Excluir'); bX.onclick = () => { const l = lerSalvas(); l.splice(i, 1); gravar(l); dash.draw('pt-quadro'); };
        it.append(bA, bX); L.append(it);
      });
      box.append(L);
    }
  });

  // ao abrir a aba, redesenha o que estava escondido
  const REDES3 = { prioridades: ['ev-rel'], mapa: ['pc-calor'], economia: ['cp-resumo'], prancheta: ['pt-quadro'] };
  document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', () => (REDES3[b.dataset.para] || []).forEach((n) => dash.draw(n))));
})();
