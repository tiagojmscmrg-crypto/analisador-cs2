// onda 17: aba "Execs e táticas" (grupo Treinar)
//  biblioteca por mapa/lado/tamanho do grupo → ficha com radar animado por etapas → minha função (perguntas antes da sequência)
//  → ensaiar pelos dois pontos de vista + variação → cartão para praticar no CS2 → comparar com uma tentativa real → callouts
//  e o "Livro da Operação Fogo Amigo" (tentativas, variantes do time e treinos feitos a partir de lances do replay).
// O conteúdo das táticas vem do conjunto de dados "taticas" (taticas.json); o que o time adapta (jogadores, calls, sinais)
// fica salvo neste aparelho e pode ser exportado/importado como arquivo.
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a || {}) e.setAttribute(k, a[k]); return e; };
  const n1 = (v) => (+v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const carrega = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } };
  const tabela = (n) => { const d = dash.data(n); return d && d.status === 'ok' ? d.data : null; };
  const bool = (v) => String(v).toLowerCase() === 'true';
  const uid = (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const relogio = (k, r, t) => (window.csRelogio ? window.csRelogio(k, r, t).txt : `${n1(t)} s de round`);
  const LS_EST = 'cs-ex-estado-v1', LS_LIVRO = 'cs-livro-v1', LS_TIME = 'cs-ex-time-v1';
  const EX = Object.assign({ tat: null, modo: 'plano', etapa: 0, funcao: null, andar: 0, cam: { rotas: true, mira: true, gran: true, calls: true, real: true }, f: { mapa: '', lado: '', grupo: '' }, resp: {}, ens: {}, varEsc: null, varMotivo: '', tent: null, quiz: null, secao: 'time', cat: { mapa: '', lado: '', eco: '', tipo: '', cob: '', q: '', pag: 0, aberta: null }, notas: {} }, carrega(LS_EST, {}));
  EX.play = false;
  const guarda = () => salva(LS_EST, { tat: EX.tat, modo: EX.modo, etapa: EX.etapa, funcao: EX.funcao, andar: EX.andar, cam: EX.cam, f: EX.f, resp: EX.resp, ens: EX.ens, varEsc: EX.varEsc, varMotivo: EX.varMotivo, tent: EX.tent, secao: EX.secao, cat: EX.cat, notas: EX.notas });
  const livro = () => Object.assign({ tentativas: [], variantes: [], treinos: [] }, carrega(LS_LIVRO, {}));
  const salvaLivro = (L) => salva(LS_LIVRO, L);
  const radarImg = (rad, andar) => { const R = window.CS_RADAR_FB || {}; return R[andar === 1 && rad === 'de_nuke' ? 'de_nuke_lower' : rad] || R[rad]; };
  const calls = (rad, andar) => ((window.CS_CALLOUTS || {})[andar === 1 && rad === 'de_nuke' ? 'de_nuke_lower' : rad] || []);
  const ESCALA = { de_dust2: 4.4, de_mirage: 5, de_nuke: 7, de_inferno: 4.9, de_ancient: 5, de_anubis: 5.22, de_cache: 5.5 };
  const pxM = (rad, d) => d * (ESCALA[rad] || 5) * 0.0254;
  function callMaisPerto(rad, x, y, andar) { let b = null, bd = 1e9; for (const [cx, cy, n] of calls(rad, andar)) { const d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; b = [cx, cy, String(n).replace('|', ' ')]; } } return b; }
  const ondeCall = (rad, nome) => { for (const a of [0, 1]) for (const [x, y, n] of calls(rad, a)) if (String(n).replace('|', ' ') === nome) return [x, y, a]; return null; };
  function fala(txt) { try { if (!window.speechSynthesis) return false; const u = new SpeechSynthesisUtterance(txt); u.lang = 'pt-BR'; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); return true; } catch (e) { return false; } }

  // adaptações do time (jogador, call, sinal por função) sem mexer no código
  const timeDe = (t) => (carrega(LS_TIME, {})[t.id] || {});
  function funcaoEf(t, f) { const a = (timeDe(t).funcoes || {})[f.id] || {}; return Object.assign({}, f, Object.fromEntries(Object.entries(a).filter(([, v]) => v !== ''))); }

  // selo curto com a explicação escondida no ⓘ (onda 18)
  const selo = (txt, dica) => { const s = el('span', 'ex-selo', txt); const i = window.csInfo ? window.csInfo(dica) : null; if (i) s.append(i); else s.title = dica; return s; };
  const TD = () => { const d = tabela('taticas'); if (Array.isArray(d)) return d[0] && d[0].taticas ? d[0] : { taticas: d }; return d || {}; };
  function taticas() {
    const d = TD(); const base = d.taticas || [];
    const L = livro();
    const var_ = L.variantes.map((v) => Object.assign(JSON.parse(JSON.stringify(base.find((b) => b.id === v.base) || {})), { id: v.id, base: v.base, versao: v.versao, nome: v.nome, variante: true, variacaoNota: v.nota }));
    return base.concat(var_.filter((v) => v.funcoes));
  }
  const tatAtual = () => taticas().find((t) => t.id === EX.tat) || jogadasTat().find((t) => t.id === EX.tat) || null;

  // ====================== radar ======================
  function radar(t, opt) {
    opt = opt || {};
    const w = el('div', 'ex-radar');
    // enquadra a área jogável (callouts dos dois andares + posições da tática), em quadrado
    const xs = [], ys = [];
    for (const a of [0, 1]) for (const c of calls(t.radar, a)) { xs.push(+c[0]); ys.push(+c[1]); }
    for (const e of t.etapas) for (const p of Object.values(e.pos || {})) { xs.push(p[0]); ys.push(p[1]); }
    let vb = '0 0 1024 1024';
    if (xs.length > 3) { const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); const lado = Math.min(1024, Math.max(x1 - x0, y1 - y0) + 140); const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; vb = `${Math.max(0, Math.min(1024 - lado, cx - lado / 2))} ${Math.max(0, Math.min(1024 - lado, cy - lado / 2))} ${lado} ${lado}`; }
    const svg = sv('svg', { viewBox: vb, role: 'img', 'aria-label': `Radar de ${t.mapa} com a tática ${t.nome}` });
    const defs = sv('defs');
    for (const [id, cor] of [['exs-rota', '#E6EDF3'], ['exs-gran', '#facc15'], ['exs-real', '#ff6b9a']]) { const m = sv('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }); m.append(sv('path', { d: 'M0 0L10 5L0 10z', fill: cor })); defs.append(m); }
    svg.append(defs);
    const andar = t.radar === 'de_nuke' ? EX.andar : 0;
    const img = radarImg(t.radar, andar); if (img) { const i = sv('image', { href: img, x: 0, y: 0, width: 1024, height: 1024, class: 'ex-img' }); svg.append(i); }
    const et = t.etapas[Math.min(EX.etapa, t.etapas.length - 1)];
    const fx = (fid) => funcaoEf(t, t.funcoes.find((f) => f.id === fid) || { id: fid, nome: fid, cor: '#ccc' });
    const destaque = EX.funcao;
    const op = (fid) => (!destaque || fid === destaque || (opt.dupla && opt.dupla.includes(fid)) ? 1 : 0.28);
    // callouts tocáveis
    if (EX.cam.calls) {
      const g = sv('g', { class: 'ex-calls' });
      for (const [x, y, n] of calls(t.radar, andar)) {
        const nome = String(n).replace('|', ' ');
        const tx = sv('text', { x, y, 'text-anchor': 'middle', dy: '0.35em', class: 'ex-call', tabindex: 0, role: 'button' }); tx.textContent = nome;
        const ver = () => { if (opt.onCall) opt.onCall(nome, x, y); };
        tx.addEventListener('click', (ev) => { ev.stopPropagation(); ver(); }); tx.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ver(); });
        g.append(tx);
      }
      svg.append(g);
    }
    // granadas previstas (pontilhado) e estouro
    if (EX.cam.gran) for (const gr of et.granadas || []) {
      const [x1, y1] = gr.de, [x2, y2] = gr.para; const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 60;
      // medida na demo: percurso real com os quiques; prevista: curva pontilhada
      if (gr.pts && gr.pts.length > 1) svg.append(sv('polyline', { points: gr.pts.map((p) => p.join(',')).join(' '), class: 'ex-gran medida ' + gr.tipo, 'marker-end': 'url(#exs-gran)', opacity: op(gr.quem) }));
      else svg.append(sv('path', { d: `M${x1},${y1} Q${mx},${my} ${x2},${y2}`, class: 'ex-gran ' + gr.tipo, 'marker-end': 'url(#exs-gran)', opacity: op(gr.quem) }));
      const c = sv('circle', { cx: x2, cy: y2, r: gr.tipo === 'smoke' ? 34 : gr.estouro ? 26 : 14, class: 'ex-gest ' + gr.tipo + (gr.estouro ? ' on' : '') }); svg.append(c);
    }
    // rotas planejadas (linha cheia com seta)
    if (EX.cam.rotas) for (const [fid, pts] of et.rotas || []) svg.append(sv('polyline', { points: pts.map((p) => p.join(',')).join(' '), class: 'ex-rota', stroke: fx(fid).cor, 'marker-end': 'url(#exs-rota)', opacity: op(fid) }));
    // direção da mira (tracejado curto)
    const pos = et.pos || {};
    if (EX.cam.mira) for (const [fid, alvo] of et.miras || []) { const p = pos[fid]; if (!p) continue; svg.append(sv('line', { x1: p[0], y1: p[1], x2: alvo[0], y2: alvo[1], class: 'ex-mira', stroke: fx(fid).cor, opacity: op(fid) })); }
    // pista de som/contato
    if (et.pista) { const p = et.pista; const g = sv('g', { class: 'ex-pista', transform: `translate(${p.x},${p.y})` }); g.append(sv('circle', { r: 22 })); const tx = sv('text', { y: -28, 'text-anchor': 'middle' }); tx.textContent = `${p.txt} · andar ${p.andar ? 'de baixo' : 'de cima'}`; g.append(tx); svg.append(g); }
    // camada real (tentativa vinculada): granada real e posição dos duelos
    if (EX.cam.real && opt.real) for (const r of opt.real) {
      if (r.tipo === 'gran') { svg.append(sv('line', { x1: r.de[0], y1: r.de[1], x2: r.para[0], y2: r.para[1], class: 'ex-realg', 'marker-end': 'url(#exs-real)' })); svg.append(sv('circle', { cx: r.para[0], cy: r.para[1], r: 16, class: 'ex-realc' })); }
      if (r.tipo === 'eu') { const g = sv('g', { transform: `translate(${r.x},${r.y})`, class: 'ex-realp' }); g.append(sv('rect', { x: -9, y: -9, width: 18, height: 18 })); const tx = sv('text', { y: -14, 'text-anchor': 'middle' }); tx.textContent = r.txt; g.append(tx); svg.append(g); }
    }
    // jogadores (forma + letra + nome), com andar quando houver
    for (const [fid, p] of Object.entries(pos)) {
      const f = fx(fid); const a = p[2] == null ? null : p[2];
      const g = sv('g', { transform: `translate(${p[0]},${p[1]})`, class: 'ex-jog' + (fid === destaque ? ' on' : ''), opacity: a != null && t.radar === 'de_nuke' && a !== EX.andar ? 0.45 : op(fid), tabindex: 0, role: 'button' });
      g.append(sv('circle', { r: fid === destaque ? 17 : 13, fill: f.cor, class: a === 1 ? 'baixo' : '' }));
      const l = sv('text', { 'text-anchor': 'middle', dy: '0.35em', class: 'ex-jl' }); l.textContent = (f.nome || fid).slice(0, 1).toUpperCase(); g.append(l);
      const nm = sv('text', { y: 30, 'text-anchor': 'middle', class: 'ex-jn' }); nm.textContent = `${f.jogador ? f.jogador + ' · ' : ''}${f.jogador_pro || f.nome}${a != null && t.radar === 'de_nuke' ? (a ? ' ↓' : ' ↑') : ''}`; g.append(nm);
      const pick = () => { if (opt.onJog) opt.onJog(fid); };
      g.addEventListener('click', (ev) => { ev.stopPropagation(); pick(); }); g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') pick(); });
      svg.append(g);
    }
    // marcas do aluno
    for (const m of opt.marcas || []) { const g = sv('g', { transform: `translate(${m.x},${m.y})`, class: 'ex-marca' }); g.append(sv('circle', { r: 15 })); const tx = sv('text', { 'text-anchor': 'middle', dy: '0.35em' }); tx.textContent = m.rot || '?'; g.append(tx); svg.append(g); }
    if (opt.onClick) { svg.classList.add('ex-mira-cursor'); svg.addEventListener('click', (ev) => { const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const q = pt.matrixTransform(svg.getScreenCTM().inverse()); opt.onClick(q.x, q.y); }); }
    w.append(svg);
    return w;
  }
  function legenda(t) {
    const L = el('div', 'ex-leg');
    const it = (cls, txt, k) => { const lb = el('label', 'ex-li'); const c = el('input'); c.type = 'checkbox'; c.checked = EX.cam[k]; c.onchange = () => { EX.cam[k] = c.checked; guarda(); render(); }; lb.append(c, el('i', cls), document.createTextNode(txt)); L.append(lb); };
    it('ex-k-rota', t.demo ? 'Rota real na demo (linha cheia)' : 'Rota planejada (linha cheia)', 'rotas'); it('ex-k-mira', 'Direção da mira (tracejado)', 'mira'); it('ex-k-gran', t.demo ? 'Granada medida na demo (lançamento → estouro)' : 'Trajetória de granada (pontilhado, prevista)', 'gran'); it('ex-k-call', 'Nomes das posições', 'calls');
    if (EX.tent) it('ex-k-real', 'Tentativa real (rosa)', 'real');
    if (t.radar === 'de_nuke') {
      const s = el('div', 'rp15-bts'); for (const [a, txt] of [[0, 'Superior'], [1, 'Inferior']]) { const b = el('button', 'rp15-pill' + (EX.andar === a ? ' on' : ''), txt); b.setAttribute('aria-pressed', String(EX.andar === a)); b.onclick = () => { EX.andar = a; guarda(); render(); }; s.append(b); }
      L.append(s, el('span', 'rp15-nota', '↑ = andar de cima, ↓ = andar de baixo. Marcadores próximos no radar podem estar em andares diferentes.'));
    }
    return L;
  }
  function controles(t) {
    const c = el('div', 'ex-ctl');
    const at = Math.min(EX.etapa, t.etapas.length - 1);
    const b0 = el('button', 'rp15-act2', '⟲ Reiniciar'); b0.onclick = () => { EX.etapa = 0; EX.play = false; guarda(); render(); };
    const b1 = el('button', 'rp15-act2', '◀ Etapa'); b1.disabled = at === 0; b1.onclick = () => { EX.etapa = Math.max(0, at - 1); EX.play = false; guarda(); render(); };
    const bp = el('button', 'rp15-act', EX.play ? '⏸ Pausar' : '▶ Animar'); bp.onclick = () => { EX.play = !EX.play; if (EX.play && at >= t.etapas.length - 1) EX.etapa = 0; tick(); render(); };
    const b2 = el('button', 'rp15-act2', 'Etapa ▶'); b2.disabled = at >= t.etapas.length - 1; b2.onclick = () => { EX.etapa = Math.min(t.etapas.length - 1, at + 1); EX.play = false; guarda(); render(); };
    const pass = el('ol', 'ex-passos');
    t.etapas.forEach((e, i) => { const li = el('li', i === at ? 'on' : i < at ? 'feito' : ''); const b = el('button', null, `${i + 1}. ${e.titulo}`); b.onclick = () => { EX.etapa = i; EX.play = false; guarda(); render(); }; li.append(b); pass.append(li); });
    c.append(b0, b1, bp, b2);
    const w = el('div'); w.append(c, pass); return w;
  }
  let timer = null;
  function tick() { clearTimeout(timer); if (!EX.play) return; timer = setTimeout(() => { const t = tatAtual(); if (!t || !EX.play) return; if (EX.etapa < t.etapas.length - 1) { EX.etapa += 1; guarda(); render(); tick(); } else { EX.play = false; render(); } }, 3200); }

  // ====================== vídeo da exec: Replay 2D contínuo que para em cada jogada ======================
  // Com demo oficial toca o round real (10 jogadores a cada 0,25 s, granadas com voo, kills e plant).
  // Sem demo, anima as posições, rotas e granadas da própria tática (esquemático). Para no começo de cada etapa,
  // explica a jogada e espera "Próxima jogada".
  const VID = { id: null, t: 0, play: false, vel: 1, pausas: true, raf: 0, last: 0, parada: -1, andarAuto: true };
  const CLIPS = new Map();
  function pararVideo() { if (VID.raf) cancelAnimationFrame(VID.raf); VID.raf = 0; VID.play = false; }
  function clipSintetico(t) {
    const D = 4.5, dt = 0.25, n = t.etapas.length, dur = n * D + 1.5, N = Math.round(dur / dt) + 1;
    const ini = {}; // posição inicial de cada função: primeira posição ou primeiro ponto de rota
    for (const et of t.etapas) { for (const [fid, pts] of et.rotas || []) if (!ini[fid]) ini[fid] = pts[0]; for (const [fid, p] of Object.entries(et.pos || {})) if (!ini[fid]) ini[fid] = p; }
    const jog = t.funcoes.map((f) => {
      let prev = ini[f.id] || [512, 512]; let prevA = prev[2] || 0;
      const segs = t.etapas.map((et, i) => {
        const alvo = (et.pos || {})[f.id] || prev; const rota = ((et.rotas || []).find((r) => r[0] === f.id) || [])[1];
        let pts = rota ? rota.map((p) => [p[0], p[1]]) : [];
        if (!pts.length || Math.hypot(pts[0][0] - prev[0], pts[0][1] - prev[1]) > 4) pts.unshift([prev[0], prev[1]]);
        const ult = pts[pts.length - 1]; if (Math.hypot(ult[0] - alvo[0], ult[1] - alvo[1]) > 4) pts.push([alvo[0], alvo[1]]);
        const s = { t0: i * D + 0.6, t1: i * D + D - 0.4, pts, a0: prevA, a1: alvo[2] || 0 };
        prev = alvo; prevA = alvo[2] || 0; return s;
      });
      const x = [], y = [], hp = [], lw = [];
      for (let k = 0; k < N; k++) {
        const tt = k * dt; let s = segs[0], u = 0;
        for (const sg of segs) { if (tt >= sg.t0) { s = sg; u = Math.min(1, (tt - sg.t0) / (sg.t1 - sg.t0)); } }
        if (tt < segs[0].t0) { s = segs[0]; u = 0; }
        const L = []; let tot = 0; for (let j = 1; j < s.pts.length; j++) { const d = Math.hypot(s.pts[j][0] - s.pts[j - 1][0], s.pts[j][1] - s.pts[j - 1][1]); L.push(d); tot += d; }
        let alvoD = u * tot, j = 0, px = s.pts[0][0], py = s.pts[0][1];
        while (j < L.length && alvoD > L[j]) { alvoD -= L[j]; j++; }
        if (j < L.length && L[j] > 0) { const q = alvoD / L[j]; px = s.pts[j][0] + (s.pts[j + 1][0] - s.pts[j][0]) * q; py = s.pts[j][1] + (s.pts[j + 1][1] - s.pts[j][1]) * q; } else if (s.pts.length) { const z = s.pts[s.pts.length - 1]; px = z[0]; py = z[1]; }
        x.push(Math.round(px)); y.push(Math.round(py)); hp.push(100); lw.push(u < 0.5 ? s.a0 : s.a1);
      }
      return { n: f.jogador_pro || f.nome, f: f.id, tm: t.lado === 'CT' ? 3 : 2, x, y, hp, lw };
    });
    const gran = [];
    t.etapas.forEach((et, i) => (et.granadas || []).forEach((g, j) => {
      const tl = i * D + 0.7 + j * 0.3, det = tl + 1.3;
      gran.push({ tipo: g.tipo, f: g.quem, det, x: g.para[0], y: g.para[1], dur: g.tipo === 'smoke' ? dur : g.tipo === 'molotov' ? 7 : 0.6, pts: [[tl, g.de[0], g.de[1]], [det, g.para[0], g.para[1]]] });
    }));
    t.etapas.forEach((et, i) => { et._t0 = i * D; });
    return { dt, dur, fim: n * D, jog, gran, ev: [], sintetico: true, paradas: t.etapas.map((e, i) => i * D) };
  }
  function clipDe(t) {
    if (CLIPS.has(t.id)) return CLIPS.get(t.id);
    let c;
    if (t.clip && t.clip.jog) {
      c = Object.assign({}, t.clip);
      let a = 0; c.paradas = t.etapas.map((et) => { const s = a; a = et.t_demo != null ? et.t_demo : a; return s; });
    } else c = clipSintetico(t);
    CLIPS.set(t.id, c); return c;
  }
  const mmssR = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function etapaEm(C, tt) { let i = 0; C.paradas.forEach((p, k) => { if (tt >= p - 1e-6) i = k; }); return i; }

  function modoVideo(t, box) {
    const C = clipDe(t);
    if (VID.raf) { cancelAnimationFrame(VID.raf); VID.raf = 0; }
    if (VID.id !== t.id) { pararVideo(); Object.assign(VID, { id: t.id, t: 0, parada: -1 }); }
    const fx = (fid) => funcaoEf(t, t.funcoes.find((f) => f.id === fid) || { id: fid, nome: fid, cor: '#ccc' });
    const esc = ESCALA[t.radar] || 5;
    // enquadramento: tudo o que o time em foco percorre no trecho
    const xs = [], ys = [];
    for (const j of C.jog) if (j.f) for (let k = 0; k < j.x.length; k += 4) if (j.hp[k] > 0) { xs.push(j.x[k]); ys.push(j.y[k]); }
    for (const g of C.gran) if (g.f) { xs.push(g.x); ys.push(g.y); }
    let vb = [0, 0, 1024, 1024];
    if (xs.length > 3) { const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); const lado = Math.min(1024, Math.max(x1 - x0, y1 - y0) + 180); const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; vb = [Math.max(0, Math.min(1024 - lado, cx - lado / 2)), Math.max(0, Math.min(1024 - lado, cy - lado / 2)), lado, lado]; }
    const kBase = vb[2] / 620; let k0 = kBase; // tamanho dos marcadores: proporcional ao zoom e maior em telas estreitas
    const grid = el('div', 'ex-vgrid');
    const palco = el('div', 'ex-vpalco');
    const svg = sv('svg', { viewBox: vb.join(' '), role: 'img', 'aria-label': `Replay 2D da tática ${t.nome}`, class: 'ex-vsvg' });
    const gBase = sv('g'), gUtil = sv('g'), gTraj = sv('g'), gMarc = sv('g'), gJog = sv('g');
    svg.append(gBase, gUtil, gTraj, gMarc, gJog);
    const topo = el('div', 'ex-vtopo'); const clk = el('b', 'ex-vclk'); const etq = el('span', 'ex-vetq'); topo.append(clk, etq);
    const feed = el('div', 'ex-vfeed');
    palco.append(topo, svg, feed);
    // camada fixa: radar do andar e nomes das posições
    let andarDesenhado = -1;
    const base = (andar) => {
      if (andar === andarDesenhado) return; andarDesenhado = andar; gBase.replaceChildren();
      const img = radarImg(t.radar, andar); if (img) gBase.append(sv('image', { href: img, x: 0, y: 0, width: 1024, height: 1024, class: 'ex-img' }));
      if (EX.cam.calls) { const g = sv('g', { class: 'ex-calls ex-vcalls', opacity: 0.75 }); for (const [x, y, n] of calls(t.radar, andar)) { const tx = sv('text', { x, y, 'text-anchor': 'middle', dy: '0.35em', class: 'ex-call', style: `font-size:${11 * k0}px` }); tx.textContent = String(n).replace('|', ' '); g.append(tx); } gBase.append(g); }
    };
    // painel da direita: explicação da jogada
    const lado = el('div', 'ex-vinfo');
    const ctl = el('div', 'ex-vctl');
    const bIni = el('button', 'rp15-act2', '⟲'); bIni.title = 'Recomeçar a exec'; bIni.setAttribute('aria-label', 'Recomeçar');
    const bAnt = el('button', 'rp15-act2', '◀ Jogada anterior');
    const bPlay = el('button', 'rp15-act', '▶ Assistir');
    const bProx = el('button', 'rp15-act ex-vprox', 'Próxima jogada ▶');
    const selV = el('select', 'rp2-sel'); selV.setAttribute('aria-label', 'Velocidade'); for (const v of [0.5, 1, 1.5, 2]) selV.append(new Option(`${String(v).replace('.', ',')}x`, v)); selV.value = String(VID.vel); selV.onchange = () => { VID.vel = +selV.value; };
    const lbP = el('label', 'ex-li'); const chP = el('input'); chP.type = 'checkbox'; chP.checked = VID.pausas; chP.onchange = () => { VID.pausas = chP.checked; }; lbP.append(chP, document.createTextNode(' Pausar em cada jogada'));
    ctl.append(bIni, bAnt, bPlay, bProx, selV, lbP);
    const barra = el('div', 'ex-vbarra'); const rng = el('input'); rng.type = 'range'; rng.min = 0; rng.max = C.dur; rng.step = 0.05; rng.setAttribute('aria-label', 'Tempo da exec');
    const marcas = el('div', 'ex-vmarcas');
    C.paradas.forEach((p, i) => { const m = el('button', 'ex-vmk', String(i + 1)); m.style.left = (100 * p / C.dur) + '%'; m.title = t.etapas[i].titulo; m.onclick = () => irPara(i, true); marcas.append(m); });
    if (C.fim < C.dur) { const m = el('span', 'ex-vmk fim', '✓'); m.style.left = (100 * C.fim / C.dur) + '%'; m.title = 'Fim da exec'; marcas.append(m); }
    barra.append(marcas, rng);
    // andar (Nuke)
    const andarW = el('div', 'rp15-bts');
    const pintaAndar = () => { andarW.replaceChildren(); if (t.radar !== 'de_nuke') return; for (const [a, txt] of [[-1, 'Andar automático'], [0, 'Superior'], [1, 'Inferior']]) { const on = a === -1 ? VID.andarAuto : !VID.andarAuto && EX.andar === a; const b = el('button', 'rp15-pill' + (on ? ' on' : ''), txt); b.setAttribute('aria-pressed', String(on)); b.onclick = () => { if (a === -1) VID.andarAuto = true; else { VID.andarAuto = false; EX.andar = a; } pintaAndar(); desenhaT(); }; andarW.append(b); } };
    pintaAndar();
    palco.append(ctl, barra, andarW);
    grid.append(palco, lado);
    box.append(grid);
    topo.append(C.sintetico ? selo('Animação esquemática', 'Sem demo desta tática: a animação liga as posições, rotas e granadas do plano, sem tempos reais.') : selo('Round real', 'Trecho da demo oficial: posições a cada 0,25 s, granadas do lançamento ao estouro, kills e C4. Os jogadores do time em foco têm a cor da função; os outros aparecem menores.'));

    function info(i, fim) {
      lado.replaceChildren();
      if (fim) {
        lado.append(el('div', 'ex-st', 'Exec finalizada'), el('b', 'ex-et', t.demo ? 'Resultado' : 'Fim do plano'), el('p', 'td-p', t.demo ? t.demo.resultado : `Objetivo: ${t.objetivo}`));
        const b = el('button', 'rp15-act2', '⟲ Ver de novo'); b.onclick = () => irPara(0, true); lado.append(b);
        if (C.fim < C.dur) { const b2 = el('button', 'rp15-act2', 'Continuar o round ▶'); b2.onclick = () => { VID.parada = C.paradas.length; tocar(true); }; lado.append(b2); }
        if (t.demo) { const b3 = el('button', 'rp15-act2', 'Abrir o round inteiro no Replay 2D'); b3.onclick = () => abreReplay(t.demo.k, t.demo.r, 0); lado.append(b3); }
        return;
      }
      const et = t.etapas[i];
      lado.append(el('div', 'ex-st', `Jogada ${i + 1} de ${t.etapas.length}${et.relogio_demo ? ' · relógio ' + et.relogio_demo : ''}`), el('b', 'ex-et', et.titulo), el('p', 'td-p', et.texto));
      const ul = el('ul', 'ex-vfun');
      for (const f0 of t.funcoes) {
        const f = funcaoEf(t, f0); const li = el('li'); li.style.borderLeftColor = f.cor;
        const p = (et.pos || {})[f.id]; const onde = p ? (callMaisPerto(t.radar, p[0], p[1], p[2] || 0) || [0, 0, ''])[2] : '';
        const gr = (et.granadas || []).filter((g) => g.quem === f.id).map((g) => g.tipo);
        li.append(el('b', null, f.jogador ? `${f.jogador} (${f.jogador_pro || f.nome})` : (f.jogador_pro || f.nome)), el('span', null, `${onde ? 'termina em ' + onde + (p && p[2] ? ' ↓' : '') : 'fora da jogada'}${gr.length ? ' · ' + gr.join(', ') : ''}`));
        if (EX.funcao === f.id) li.classList.add('on');
        li.onclick = () => { EX.funcao = EX.funcao === f.id ? null : f.id; guarda(); info(i, false); desenhaT(); };
        ul.append(li);
      }
      lado.append(ul);
      if (EX.funcao) { const f = funcaoEf(t, t.funcoes.find((x) => x.id === EX.funcao)); lado.append(el('p', 'ex-sua', `Sua função (${f.nome}): ${f.responsabilidade} Call: “${f.call}”`)); }
      lado.append(el('p', 'rp15-nota', 'Toque numa função para destacá-la no radar.'));
    }
    function irPara(i, pausar) {
      VID.t = C.paradas[i] || 0; VID.parada = i; info(i, false);
      if (pausar) { VID.play = false; }
      desenhaT(); botoes();
    }
    function botoes() {
      const i = etapaEm(C, VID.t);
      bPlay.textContent = VID.play ? '❚❚ Pausar' : (VID.t >= C.dur - 0.01 ? '⟲ Ver de novo' : '▶ Assistir');
      bAnt.disabled = i === 0 && VID.t < 0.3;
      bProx.disabled = VID.parada >= C.paradas.length - 1 && VID.t >= C.fim - 0.01;
      bProx.textContent = VID.parada >= C.paradas.length - 1 ? 'Concluir a exec ▶' : 'Próxima jogada ▶';
    }
    function tocar(v) { VID.play = v; VID.last = performance.now(); botoes(); if (v && !VID.raf) VID.raf = requestAnimationFrame(loop); }
    bPlay.onclick = () => {
      if (VID.play) { tocar(false); return; }
      if (VID.t >= C.dur - 0.01) { irPara(0, false); }
      if (VID.parada < 0) { VID.parada = 0; info(0, false); }
      tocar(true);
    };
    bProx.onclick = () => {
      // termina a jogada atual tocando; se já parou numa jogada, continua até a próxima
      if (VID.parada < 0) { VID.parada = 0; info(0, false); }
      tocar(true);
    };
    bAnt.onclick = () => { const i = etapaEm(C, VID.t); const alvo = VID.t - C.paradas[i] < 1 && i > 0 ? i - 1 : i; irPara(alvo, true); };
    bIni.onclick = () => irPara(0, true);
    rng.oninput = () => { VID.t = +rng.value; tocar(false); const i = etapaEm(C, VID.t); if (i !== VID.parada) { VID.parada = i; info(i, false); } desenhaT(); };
    function loop(now) {
      VID.raf = 0;
      if (!svg.isConnected) return;
      if (VID.play) {
        const t0 = VID.t; VID.t = Math.min(C.dur, VID.t + ((now - VID.last) / 1000) * VID.vel); VID.last = now;
        // pausa automática no começo da próxima jogada e no fim da exec
        const prox = C.paradas[VID.parada + 1];
        if (VID.pausas && prox != null && t0 < prox && VID.t >= prox) { VID.t = prox; VID.parada += 1; info(VID.parada, false); VID.play = false; }
        else if (prox == null && VID.parada < C.paradas.length && t0 < C.fim && VID.t >= C.fim) { VID.t = C.fim; VID.parada = C.paradas.length; info(0, true); VID.play = !VID.pausas && false; }
        else if (!VID.pausas && prox != null && VID.t >= prox) { VID.parada += 1; info(VID.parada, false); }
        if (VID.t >= C.dur) VID.play = false;
        desenhaT(); botoes();
      }
      if (VID.play) VID.raf = requestAnimationFrame(loop);
    }
    const lerp = (arr, f) => { const a = Math.floor(f), b = Math.min(arr.length - 1, a + 1), u = f - a; return arr[a] + (arr[Math.min(b, arr.length - 1)] - arr[a]) * u; };
    function desenhaT() {
      const kN = kBase * Math.min(2.2, Math.max(1, 600 / (svg.clientWidth || 600))); if (Math.abs(kN - k0) > 0.01) { k0 = kN; andarDesenhado = -1; }
      const tt = VID.t, fi = Math.min(C.jog[0].x.length - 1, tt / C.dt), ii = Math.round(fi);
      rng.value = tt;
      clk.textContent = C.relogio0 ? mmssR(C.relogio0 - tt) : `${mmssR(tt)}`;
      const ie = etapaEm(C, tt); etq.textContent = tt >= C.fim - 0.01 && C.fim ? 'exec finalizada' : `jogada ${ie + 1}: ${t.etapas[ie].titulo}`;
      // andar automático: onde está a maioria do time em foco
      let andar = 0;
      if (t.radar === 'de_nuke') {
        if (VID.andarAuto) { let s = 0, n = 0; for (const j of C.jog) if (j.f && j.hp[ii] > 0) { s += j.lw[ii]; n++; } andar = n && s / n > 0.5 ? 1 : 0; EX.andar = andar; } else andar = EX.andar;
      }
      base(andar);
      const opF = (fid) => (!EX.funcao || fid === EX.funcao ? 1 : 0.3);
      // utilitárias que já estouraram
      gUtil.replaceChildren(); gTraj.replaceChildren();
      for (const g of C.gran) {
        const p0 = g.pts[0][0];
        if (tt < p0) continue;
        if (tt < g.det) {
          const vis = g.pts.filter((p) => p[0] <= tt); let a = vis[vis.length - 1], b = g.pts[vis.length] || a; const u = b[0] > a[0] ? (tt - a[0]) / (b[0] - a[0]) : 0;
          const x = a[1] + (b[1] - a[1]) * u, y = a[2] + (b[2] - a[2]) * u;
          const pts = vis.map((p) => `${p[1]},${p[2]}`).concat(`${x},${y}`).join(' ');
          gTraj.append(sv('polyline', { points: pts, class: 'ex-vtraj ' + g.tipo, 'stroke-width': 2 * k0, opacity: g.f ? opF(g.f) : 0.5 }));
          gTraj.append(sv('circle', { cx: x, cy: y, r: 4 * k0, class: 'ex-vgr ' + g.tipo }));
        } else {
          const dur = g.tipo === 'smoke' ? Math.max(g.dur || 18, 15) : g.tipo === 'molotov' ? (g.dur || 7) : 0.7;
          if (tt > g.det + dur) continue;
          const r = g.tipo === 'smoke' ? 144 / esc : g.tipo === 'molotov' ? 120 / esc : (40 + 220 * Math.min(1, (tt - g.det) / 0.7)) / esc;
          gUtil.append(sv('circle', { cx: g.x, cy: g.y, r, class: 'ex-vut ' + g.tipo, opacity: g.tipo === 'smoke' || g.tipo === 'molotov' ? 1 : Math.max(0, 1 - (tt - g.det) / 0.7) }));
        }
      }
      // marcas: kills e C4
      gMarc.replaceChildren(); feed.replaceChildren();
      for (const e of C.ev) {
        if (e.t > tt) continue;
        if (e.tipo === 'kill') { const g = sv('g', { transform: `translate(${e.x},${e.y})`, class: 'ex-vx' }); const s = 7 * k0; g.append(sv('path', { d: `M${-s},${-s}L${s},${s}M${s},${-s}L${-s},${s}` })); gMarc.append(g); }
        if (e.tipo === 'plant') { const g = sv('g', { transform: `translate(${e.x},${e.y})`, class: 'ex-vc4' }); g.append(sv('rect', { x: -7 * k0, y: -5 * k0, width: 14 * k0, height: 10 * k0, rx: 2 })); gMarc.append(g); }
        if (tt - e.t < 5) feed.append(el('div', 'ex-vfd', e.tipo === 'kill' ? `${mmssR((C.relogio0 || 0) - e.t)} · ${e.a} ✕ ${e.v}` : e.tipo === 'plant' ? `${mmssR((C.relogio0 || 0) - e.t)} · C4 plantada (${e.a})` : e.tipo === 'explode' ? 'C4 explodiu' : 'C4 desarmada'));
      }
      // jogadores: rastro dos últimos 3 s e posição
      gJog.replaceChildren();
      for (const j of C.jog) {
        const vivo = j.hp[ii] > 0; const x = lerp(j.x, fi), y = lerp(j.y, fi);
        const outro = t.radar === 'de_nuke' && j.lw[ii] !== andar;
        if (!vivo) continue;
        if (j.f) {
          const f = fx(j.f); const pts = [];
          for (let q = Math.max(0, ii - 12); q <= ii; q += 2) if (j.hp[q] > 0) pts.push(`${j.x[q]},${j.y[q]}`);
          pts.push(`${x},${y}`);
          if (EX.cam.rotas) gJog.append(sv('polyline', { points: pts.join(' '), class: 'ex-vrastro', stroke: f.cor, 'stroke-width': 3 * k0, opacity: (outro ? 0.35 : 0.7) * opF(j.f) }));
          const g = sv('g', { transform: `translate(${x},${y})`, class: 'ex-jog' + (EX.funcao === j.f ? ' on' : ''), opacity: (outro ? 0.4 : 1) * opF(j.f) });
          g.append(sv('circle', { r: (EX.funcao === j.f ? 13 : 10) * k0, fill: f.cor }));
          const l = sv('text', { 'text-anchor': 'middle', dy: '0.35em', class: 'ex-jl', style: `font-size:${11 * k0}px` }); l.textContent = String(j.n).slice(0, 1).toUpperCase(); g.append(l);
          const nm = sv('text', { y: 22 * k0, 'text-anchor': 'middle', class: 'ex-jn', style: `font-size:${11 * k0}px` }); nm.textContent = `${j.n}${t.radar === 'de_nuke' ? (j.lw[ii] ? ' ↓' : ' ↑') : ''}`; g.append(nm);
          gJog.append(g);
        } else {
          const g = sv('g', { transform: `translate(${x},${y})`, opacity: outro ? 0.35 : 0.85 });
          g.append(sv('circle', { r: 7 * k0, class: 'ex-vadv ' + (j.tm === 3 ? 'ct' : 'tr') }));
          const nm = sv('text', { y: 17 * k0, 'text-anchor': 'middle', class: 'ex-jn ex-vadvn', style: `font-size:${9 * k0}px` }); nm.textContent = j.n; g.append(nm);
          gJog.append(g);
        }
      }
    }
    // estado inicial: parado no começo da jogada atual
    if (VID.parada < 0) { VID.parada = 0; VID.t = C.paradas[0]; }
    if (VID.parada >= C.paradas.length) info(0, true); else info(Math.max(0, VID.parada), false);
    desenhaT(); botoes();
    if (VID.play) { VID.last = performance.now(); VID.raf = requestAnimationFrame(loop); }
  }

  // ====================== partes da ficha ======================
  function cabecalho(t) {
    const h = el('div', 'ex-fh');
    const v = el('button', 'rvoltar', '← Biblioteca'); v.onclick = () => { EX.tat = null; EX.tent = null; EX.play = false; guarda(); render(); };
    h.append(v, el('h3', 'ex-ft', t.nome), el('span', 'rp15-ds', `${t.mapa} · ${t.lado} · ${t.grupo === 2 ? 'dupla' : t.grupo === 3 ? 'trio' : 'time completo'} · versão ${t.versao}${t.variante ? ' (variante do time)' : ''}`));
    h.append(el('p', 'td-p', t.objetivo));
    if (t.pro) { const pb = el('div', 'rp15-bts'); const a1 = el('a', 'rp15-act2', '▶ Vídeo da fonte'); a1.href = `https://www.youtube.com/watch?v=${t.pro.video}`; a1.target = '_blank'; a1.rel = 'noopener'; const a2 = el('a', 'rp15-act2', 'Ficha original'); a2.href = `https://www.cs2.app/tactic-directory/${t.pro.catalogo}`; a2.target = '_blank'; a2.rel = 'noopener'; const a3 = el('button', 'rp15-act2', 'Ver no catálogo'); a3.onclick = () => { EX.tat = null; EX.secao = 'cat'; EX.cat.aberta = t.pro.catalogo; guarda(); render(); }; pb.append(a1, a2, a3); if (t.demo) { const a0 = el('button', 'rp15-act', '▶ Assistir no Replay 2D'); a0.onclick = () => abreReplay(t.demo.k, t.demo.r, 0); pb.prepend(a0); } h.append(pb); pb.append(t.demo ? selo('✓ Demo oficial', `${t.demo.titulo} · round ${t.demo.r} (${t.demo.placar_antes}). ${t.demo.resultado} ${t.notas || ''}`) : selo('Revisada pelo vídeo', `${t.pro.capitulos_aviso || ''} ${t.notas || ''}`)); }
    else if (t.jogada) { const pb = el('div', 'rp15-bts'); const a0 = el('button', 'rp15-act', '▶ Abrir o round no Replay 2D'); a0.onclick = () => abreReplay(t.demo.k, t.demo.r, 0); pb.append(a0, selo('Jogada detectada na demo', `${t.demo.titulo}. ${t.demo.resultado} ${t.notas || ''}`)); h.append(pb); }
    else if (t.adaptacao) h.append(selo('Adaptação do time', `Criada para o seu time (não é uma execução profissional documentada). ${t.notas || ''}`));
    const abas = el('div', 'ex-abas'); abas.setAttribute('role', 'tablist');
    for (const [k, txt] of [['video', '▶ Assistir a exec'], ['plano', '1 · Entender o plano'], ['funcao', '2 · Minha função'], ['ensaio', '3 · Ensaiar'], ['cartao', '4 · Cartão de jogo'], ['comparar', 'Comparar com lance real'], ['calls', 'Callouts']].filter(([k]) => !t.jogada || k === 'video' || k === 'plano')) {
      const b = el('button', 'ex-aba' + (EX.modo === k ? ' on' : ''), txt); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(EX.modo === k));
      b.onclick = () => { EX.modo = k; EX.play = false; guarda(); render(); }; abas.append(b);
    }
    h.append(abas);
    return h;
  }
  function painelFuncoes(t, onPick) {
    const w = el('div', 'ex-funcs'); w.append(el('div', 'ex-st', 'Funções'));
    for (const f0 of t.funcoes) {
      const f = funcaoEf(t, f0);
      const b = el('button', 'ex-fn' + (EX.funcao === f.id ? ' on' : '')); b.style.borderLeftColor = f.cor;
      b.append(el('b', null, f.nome), el('span', null, f.jogador ? `${f.jogador} · ${f.item}` : f.item));
      b.onclick = () => { EX.funcao = EX.funcao === f.id ? null : f.id; guarda(); if (onPick) onPick(f.id); render(); }; w.append(b);
    }
    return w;
  }
  function falaCall(nome, rad) {
    const al = (TD().aliases || {})[rad] || [];
    const a = al.find((x) => x[0] === nome);
    return a && a[2] ? `${nome} · internacional: ${a[1]}` : `${nome} (nome do time)`;
  }
  function blocoCall(t, alvo) {
    const w = el('div', 'ex-callbox'); w.hidden = true;
    return { w, mostra: (nome) => { w.hidden = false; w.replaceChildren(el('b', null, nome), el('span', 'rp15-nota', falaCall(nome, t.radar))); const b = el('button', 'rp15-act2', '🔊 Ouvir'); b.onclick = () => { if (!fala(nome)) b.textContent = 'Áudio indisponível neste aparelho: leia o nome acima'; }; w.append(b); } };
  }

  // ---- 1. entender o plano ----
  function modoPlano(t, box) {
    const cb = blocoCall(t);
    const grid = el('div', 'ex-grid');
    grid.append(painelFuncoes(t), radar(t, { onCall: (n) => cb.mostra(n), onJog: (fid) => { EX.funcao = EX.funcao === fid ? null : fid; guarda(); render(); }, real: EX.tent ? realDe(EX.tent, t) : null }));
    const et = t.etapas[Math.min(EX.etapa, t.etapas.length - 1)];
    const dir = el('div', 'ex-inst');
    dir.append(el('div', 'ex-st', `Etapa ${Math.min(EX.etapa, t.etapas.length - 1) + 1} de ${t.etapas.length}`), el('b', 'ex-et', et.titulo), el('p', 'td-p', et.texto), cb.w);
    if (EX.funcao) { const f = funcaoEf(t, t.funcoes.find((x) => x.id === EX.funcao)); dir.append(el('p', 'ex-sua', `Sua função (${f.nome}): ${f.responsabilidade}`)); }
    if (et.evid && et.evid.length) dir.append(blocoEvid(et.evid));
    dir.append(el('p', 'rp15-nota', `Utilitárias essenciais: ${t.utils.join(', ')}. Continua descoberto: ${t.regiao_descoberta}`));
    grid.append(dir);
    box.append(grid, controles(t), legenda(t));
  }

  // ---- 2. minha função: perguntas antes da sequência ----
  function modoFuncao(t, box) {
    const f0 = t.funcoes.find((x) => x.id === EX.funcao);
    if (!f0) { const g = el('div', 'ex-grid'); g.append(painelFuncoes(t)); g.append(radar(t, { onJog: (fid) => { EX.funcao = fid; guarda(); render(); } })); g.append(el('div', 'ex-inst', 'Toque numa função para começar.')); box.append(g); return; }
    const f = funcaoEf(t, f0);
    const R = EX.resp[`${t.id}|${f.id}`] = EX.resp[`${t.id}|${f.id}`] || { regiao: '', marca: null, sinal: '', comunica: '', revelado: false };
    const marcas = R.marca ? [{ x: R.marca.x, y: R.marca.y, rot: '1' }] : [];
    const dupla = t.funcoes.filter((x) => x.id !== f.id).slice(0, t.grupo === 2 ? 1 : 2).map((x) => x.id);
    const grid = el('div', 'ex-grid');
    grid.append(painelFuncoes(t), radar(t, { dupla, marcas, onClick: R.revelado ? null : (x, y) => { const c = callMaisPerto(t.radar, x, y, EX.andar); R.marca = { x, y }; R.regiao = c ? c[2] : ''; guarda(); render(); } }));
    const q = el('div', 'ex-inst');
    q.append(el('div', 'ex-st', `${f.nome}${f.jogador ? ' · ' + f.jogador : ''}`), el('p', 'rp15-nota', `Equipamento: ${f.item}. Destacados: você e ${dupla.map((d) => funcaoEf(t, t.funcoes.find((x) => x.id === d)).nome).join(' e ')}.`));
    q.append(el('b', null, '1. Qual região você pretende limpar primeiro?'), el('p', 'rp15-nota', 'Toque no radar ou escolha:'));
    const s1 = el('select', 'dash-select'); s1.setAttribute('aria-label', 'Região a limpar'); s1.append(new Option('Escolha a região…', ''));
    for (const n of [...new Set(calls(t.radar, EX.andar).map((c) => String(c[2]).replace('|', ' ')))].sort()) s1.append(new Option(n, n));
    s1.value = R.regiao; s1.onchange = () => { R.regiao = s1.value; const p = ondeCall(t.radar, s1.value); R.marca = p ? { x: p[0], y: p[1] } : null; guarda(); render(); };
    q.append(s1, el('b', null, '2. Qual sinal você precisa receber?'));
    const ch = el('div', 'td-chips'); for (const s of f.sinais || []) { const b = el('button', 'qz-op' + (R.sinal === s ? ' on' : ''), s); b.onclick = () => { R.sinal = s; guarda(); render(); }; ch.append(b); }
    const s2 = el('input', 'td-in1'); s2.placeholder = 'Ou escreva o sinal'; s2.value = (f.sinais || []).includes(R.sinal) ? '' : R.sinal; s2.onchange = () => { R.sinal = s2.value.trim(); guarda(); render(); };
    q.append(ch, s2, el('b', null, '3. O que você comunicaria?'));
    const s3 = el('textarea', 'td-in'); s3.rows = 2; s3.placeholder = `Ex.: ${t.exemplo_call}`; s3.value = R.comunica; s3.onchange = () => { R.comunica = s3.value; guarda(); };
    q.append(s3);
    const bt = el('button', 'qz-next', R.revelado ? 'Esconder a sequência' : 'Ver a sequência esperada'); bt.onclick = () => { R.comunica = s3.value; R.revelado = !R.revelado; guarda(); render(); };
    q.append(bt);
    if (R.revelado) {
      const ok = (f.angulos_ok || []).includes(R.regiao);
      const c = el('div', 'td-com ' + (R.regiao ? (ok ? 'ok' : 'bad') : ''));
      c.append(el('b', null, 'Seu plano × o combinado'));
      const ul = el('ul', 'td-ul'); const li = (x) => { const i = el('li'); i.textContent = x; ul.append(i); };
      li(R.regiao ? (ok ? `Região: ${R.regiao} — combina com o previsto (${f.angulo} primeiro; também aceitos: ${f.angulos_ok.join(', ')}).` : `Região: ${R.regiao} — o combinado é ${f.angulo} (aceitos: ${f.angulos_ok.join(', ')}). Se você tem um motivo (som, call, relógio), salve como variante.`) : `Região: você não marcou. Previsto: ${f.angulo}.`);
      li(R.sinal ? (R.sinal === f.sinal ? `Sinal: "${R.sinal}" — igual ao combinado.` : `Sinal: você disse "${R.sinal}"; o combinado é "${f.sinal}". Entendi certo? Se a dupla prefere o seu, combine e salve a variante.`) : `Sinal: sem resposta. Combinado: "${f.sinal}".`);
      if (R.comunica.trim()) { const amb = /(^|\s)só(\s|$)|\btodos?\b|certeza/i.test(R.comunica); li(`Sua call: "${R.comunica.trim()}"${amb ? ' — atenção: "só tem"/"todos" afirma o que você não viu. Prefira "vi um…".' : ''} Call combinada: "${f.call}".`); } else li(`Call combinada: "${f.call}".`);
      li(`Responsabilidade: ${f.responsabilidade}`); li(`Se atrasar: ${f.alternativa}`);
      c.append(ul); q.append(c);
    }
    grid.append(q); box.append(grid, controles(t));
  }

  // ---- 3. ensaiar pelos pontos de vista + variação ----
  function modoEnsaio(t, box) {
    const ids = Object.keys(t.ensaio || {}); if (!EX.funcao || !ids.includes(EX.funcao)) EX.funcao = ids[0];
    const f = funcaoEf(t, t.funcoes.find((x) => x.id === EX.funcao)); const E = t.ensaio[EX.funcao];
    const iEt = t.etapas.findIndex((e) => e.id === E.etapa); if (iEt >= 0) EX.etapa = iEt;
    const grid = el('div', 'ex-grid');
    grid.append(painelFuncoes(t), radar(t, {}));
    const q = el('div', 'ex-inst');
    const k = `${t.id}|${f.id}`; const r = EX.ens[k] = EX.ens[k] || { esc: '', call: '', espera: '' };
    q.append(el('div', 'ex-st', `Congelado como ${f.nome} · ${t.etapas[EX.etapa].titulo}`), el('p', 'td-pq', E.pergunta));
    const ch = el('div', 'td-chips'); for (const o of E.opcoes) { const b = el('button', 'qz-op' + (r.esc === o ? ' on' : ''), o); b.onclick = () => { r.esc = o; guarda(); render(); }; ch.append(b); } q.append(ch);
    q.append(el('p', 'rp15-nota', `Call de exemplo: "${t.exemplo_call}"`));
    if (t.grupo === 2) {
      q.append(el('b', null, 'A dupla espera o quê para sair?'));
      const c2 = el('div', 'td-chips'); for (const o of ['A call', 'O estouro']) { const b = el('button', 'qz-op' + (r.espera === o ? ' on' : ''), o); b.onclick = () => { r.espera = o; guarda(); render(); }; c2.append(b); } q.append(c2);
    }
    const ti = el('input', 'td-in1'); ti.placeholder = 'Sua call neste instante'; ti.value = r.call; ti.onchange = () => { r.call = ti.value; guarda(); }; q.append(ti);
    if (r.esc) q.append(el('p', 'ex-sua', `Combinado para ${f.nome}: sinal "${f.sinal}" · call "${f.call}". ${r.esc.includes('sem') || r.esc.includes('agora') || r.esc.includes('assim mesmo') ? 'Sair ou lançar sem o sinal quebra a combinação: o parceiro não está pronto para a janela.' : 'Coerente com o combinado.'}`));
    if (r.esc && t.pro) { const et2 = t.etapas[EX.etapa]; const pv = el('div', 'td-rev'); pv.append(el('b', null, 'Como o profissional executou'), el('p', 'td-p', et2.texto)); if (et2.evid) pv.append(blocoEvid(et2.evid)); pv.append(el('p', 'rp15-nota', `O que praticar: ${f.responsabilidade} Mais de uma leitura é defensável; o que importa é a dupla combinar o sinal antes.`)); q.append(pv); }
    { const nk = `${t.id}|${f.id}`; const nd = el('textarea', 'td-in'); nd.rows = 2; nd.placeholder = 'Call do Discord (anotação pessoal, fica só neste aparelho)'; nd.value = (EX.notas || {})[nk] || ''; nd.onchange = () => { EX.notas = EX.notas || {}; EX.notas[nk] = nd.value; guarda(); }; q.append(nd); }
    const outro = ids.find((x) => x !== f.id);
    if (outro) { const b = el('button', 'rp15-act2', `⇄ Trocar função (ensaiar como ${funcaoEf(t, t.funcoes.find((x) => x.id === outro)).nome})`); b.onclick = () => { EX.funcao = outro; guarda(); render(); }; q.append(b); }
    // variação
    const V = t.variacao;
    if (V) {
      const v = el('div', 'td-rev'); v.append(el('b', null, 'Variação: ' + V.texto));
      const c3 = el('div', 'td-chips'); for (const o of V.opcoes) { const b = el('button', 'qz-op' + (EX.varEsc === o.id ? ' on' : ''), o.txt); b.onclick = () => { EX.varEsc = o.id; guarda(); render(); }; c3.append(b); } v.append(c3);
      const mo = el('textarea', 'td-in'); mo.rows = 2; mo.placeholder = 'Motivo: relógio, cobertura ou informação recebida'; mo.value = EX.varMotivo; mo.onchange = () => { EX.varMotivo = mo.value; guarda(); render(); }; v.append(mo);
      const o = V.opcoes.find((x) => x.id === EX.varEsc);
      if (o) v.append(EX.varMotivo.trim() ? el('p', 'td-p', `Consequência: ${o.efeito}`) : el('p', 'rp15-nota', 'Escreva o motivo para ver como a escolha muda quem assume o primeiro contato.'));
      q.append(v);
    }
    grid.append(q); box.append(grid);
  }

  // ---- 4. cartão de jogo ----
  function modoCartao(t, box) {
    if (!EX.funcao) EX.funcao = t.funcoes[0].id;
    const f = funcaoEf(t, t.funcoes.find((x) => x.id === EX.funcao));
    const e0 = t.etapas[0]; const p = (e0.pos || {})[f.id];
    const c = el('div', 'ex-cartao'); c.style.borderTopColor = f.cor;
    c.append(el('div', 'ex-st', `${t.mapa} · ${t.nome}`), el('h3', null, `${f.nome}${f.jogador ? ' · ' + f.jogador : ''}`));
    const dl = el('dl', 'td-dl');
    const item = (k, v) => { dl.append(el('dt', null, k), el('dd', null, v)); };
    item('Posição inicial', p ? `${(callMaisPerto(t.radar, p[0], p[1], p[2] || 0) || [0, 0, '?'])[2]}${p[2] ? ' (andar de baixo)' : ''}` : '—');
    item('Item necessário', f.item); item('Responsabilidade', f.responsabilidade); item('Call combinada', `"${f.call}"`); item('Sinal para agir', f.sinal); item('Primeiro ângulo', f.angulo); item('Se atrasar', f.alternativa);
    c.append(dl);
    const bts = el('div', 'rp15-bts');
    const outros = t.funcoes.filter((x) => x.id !== f.id);
    if (outros.length) { const b = el('button', 'rp15-act', '⇄ Trocar função'); b.onclick = () => { const i = t.funcoes.findIndex((x) => x.id === f.id); EX.funcao = t.funcoes[(i + 1) % t.funcoes.length].id; guarda(); render(); }; bts.append(b); }
    const bl = el('button', 'rp15-act2', '📖 Abrir a lineup de referência'); bl.onclick = () => abreLineup(t); bts.append(bl);
    const bp = el('button', 'rp15-act2', '🖨 Imprimir / salvar PDF'); bp.onclick = () => window.print && window.print(); bts.append(bp);
    c.append(bts, el('p', 'rp15-nota', `Lineup: ${t.lineup.status === 'validada' ? 'validada' : t.lineup.status === 'não se aplica' ? 'não se aplica' : 'proposta, a validar no jogo'} — ${t.lineup.texto}`));
    box.append(c);
    // edição do time
    const ed = el('details', 'ex-ed'); ed.append(el('summary', null, 'Adaptar para o time (jogador, call, sinal) — salvo neste aparelho'));
    const T = carrega(LS_TIME, {}); const Ti = T[t.id] = T[t.id] || { funcoes: {} };
    for (const f1 of t.funcoes) {
      const a = Ti.funcoes[f1.id] = Ti.funcoes[f1.id] || {};
      const row = el('div', 'ex-edr'); row.append(el('b', null, f1.nome));
      for (const [k, ph] of [['jogador', 'Jogador (ex.: Nick)'], ['call', `Call (${f1.call})`], ['sinal', `Sinal (${f1.sinal})`]]) { const i = el('input', 'td-in1'); i.placeholder = ph; i.value = a[k] || ''; i.setAttribute('aria-label', `${f1.nome}: ${k}`); i.onchange = () => { a[k] = i.value.trim(); salva(LS_TIME, T); render(); }; row.append(i); }
      ed.append(row);
    }
    const bv = el('button', 'rp15-act2', 'Salvar como variante do time'); bv.onclick = () => { const L = livro(); const base = t.base || t.id; const n = L.variantes.filter((v) => v.base === base).length + 1; L.variantes.push({ id: `${base}~v${n}`, base, versao: `${t.versao}.${n}`, nome: `${t.nome} (variante ${n})`, nota: '', em: new Date().toISOString() }); salvaLivro(L); render(); };
    ed.append(bv, el('p', 'rp15-nota', 'O conteúdo padrão das táticas está no arquivo de dados "Execs e táticas" (taticas.json); trocar calls, jogadores e sinais aqui não altera o código.'));
    box.append(ed);
  }
  function abreLineup(t) {
    const G = tabela('gran_efeito') || []; const L = t.lineup || {};
    const g = G.filter((x) => x.radar === t.radar && L.origens && L.origens.includes(x.origem) && L.destinos.includes(x.destino) && (x.tipo === (t.comparar.marco === 'smoke' ? 'smoke' : 'flash'))).sort((a, b) => bool(b.eu) - bool(a.eu) || (+b.ini_cegos || 0) - (+a.ini_cegos || 0))[0];
    voltarBotao();
    if (g) { window.abMostrar('replay'); window.rpIrPara(+g.r, Math.max(0, (+g.t_lanc || +g.t) - 2), +g.partida, true); }
    else window.abMostrar('lineups');
  }
  function abreReplay(k, r, t) { voltarBotao(); window.abMostrar('replay'); window.rpIrPara(r, t, k, true); }
  // o Replay já mostra "← Voltar para Execs e táticas" na barra do topo; o botão flutuante saiu
  function voltarBotao() { return; }
  function voltarBotaoAntigo() {
    let b = document.querySelector('.ex-voltar');
    if (!b) { b = el('button', 'ex-voltar', '↩ Voltar para Execs e táticas'); b.onclick = () => { b.remove(); window.abMostrar('execs'); dash.draw('ex-taticas'); }; (document.querySelector('.cs') || document.body).append(b); }
  }

  // ---- comparar com uma tentativa real ----
  function candidatos(t) {
    const G = tabela('gran_efeito') || []; const RD = tabela('rounds_deb') || [];
    const lado = new Map(RD.map((x) => [`${x.partida}|${x.r}`, x.lado === 'T' ? 'TR' : x.lado]));
    const tipo = t.comparar.marco; const L = t.lineup || {};
    if (tipo === 'manual') return [];
    return G.filter((g) => g.radar === t.radar && g.tipo === tipo && g.lado === t.lado && lado.get(`${g.partida}|${g.r}`) === g.lado)
      .map((g) => ({ g, s: (L.origens.includes(g.origem) ? 1 : 0) + (L.destinos.includes(g.destino) ? 1 : 0) + (bool(g.eu) ? 0.5 : 0) }))
      .filter((x) => x.s >= 1).sort((a, b) => b.s - a.s || +b.g.partida - +a.g.partida).slice(0, 25).map((x) => x.g);
  }
  function linhaTentativa(T, t) {
    // marcos da tentativa: lançamento, estouro, cegueira do alvo, primeiro tiro registrado da dupla, troca; e eventos independentes
    const G = (tabela('gran_efeito') || []).find((g) => T.gid ? g.gid === T.gid : (+g.partida === +T.partida && +g.r === +T.r && Math.abs(+g.t - +T.t) < 0.02));
    const Ls = (tabela('lances') || []).filter((l) => +l.partida === +T.partida && +l.r === +T.r && l.tipo === 'duelo');
    const t0 = G ? +G.t : +T.t; const M = [];
    if (G) {
      if (G.t_lanc !== '') M.push({ t: +G.t_lanc, tipo: 'lanc', txt: `Lançamento (${G.quem}, de ${G.origem || '?'})` });
      M.push({ t: +G.t, tipo: 'estouro', txt: `Estouro (${G.destino || '?'})` });
      for (const x of String(G.cego_contato || '').split(';').map((s) => s.trim()).filter(Boolean)) {
        const nm = x.split(':')[0]; const d = String(G.cegos_nomes || '').match(new RegExp(nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' ([\\d.]+)s'));
        if (d) M.push({ t: +G.t, fim: +G.t + +d[1], tipo: 'cego', txt: `${nm} cego por ${n1(d[1])} s${/contato com/.test(x) ? ` · ${x.split(': ')[1]}` : ' · sem contato'}` });
      }
    } else M.push({ t: t0, tipo: 'manual', txt: 'Marco manual (sem granada correspondente)' });
    const regs = new Set([...(t.lineup.destinos || []), ...t.funcoes.flatMap((f) => f.angulos_ok || [])]);
    const indep = [];
    for (const l of Ls) {
      if (l.t_tiro1 === '' || +l.t_tiro1 < t0 - 4 || +l.t_tiro1 > t0 + 10) continue;
      const ev = { t: +l.t_tiro1, tipo: 'tiro', txt: `Primeiro tiro registrado (${l.quem_tiro1 === 'eu' ? 'você' : l.adv || 'adversário'}) · ${l.lugar} × ${l.lugar_adv || '?'}`, l };
      if (regs.has(l.lugar) || regs.has(l.lugar_adv)) { M.push(ev); if (l.t_troca !== '') M.push({ t: +l.t_troca, tipo: 'troca', txt: `Troca (${l.quem_troca || '?'})` }); }
      else indep.push(ev);
    }
    return { G, M: M.sort((a, b) => a.t - b.t), indep, t0 };
  }
  function realDe(T, t) {
    const R = []; const x = linhaTentativa(T, t);
    if (x.G && x.G.lx !== '') R.push({ tipo: 'gran', de: [+x.G.lx, +x.G.ly], para: [+x.G.x, +x.G.y] });
    for (const m of x.M) if (m.l && m.l.eu_x !== '') R.push({ tipo: 'eu', x: +m.l.eu_x, y: +m.l.eu_y, txt: 'você' });
    return R;
  }
  function modoComparar(t, box) {
    const P = tabela('partidas') || [];
    const nomeP = (k) => { const p = P.find((x) => +x.partida === +k); return p ? `#${k} ${p.mapa} ${p.data || ''}` : `#${k}`; };
    box.append(el('p', 'td-p', `Escolha uma tentativa sua na ${t.mapa} e confirme que ela corresponde ao plano. O alinhamento usa o ${t.comparar.marco === 'manual' ? 'marco que você marcar' : 'estouro da ' + (t.comparar.marco === 'smoke' ? 'smoke' : 'flash')}; se faltar, use um marco manual identificado.`));
    if (!P.some((p) => (p.mapa || '').toLowerCase() === t.mapa.toLowerCase())) { box.append(el('p', 'td-aviso', `Nenhuma demo da ${t.mapa} disponível: a ficha teórica funciona, mas a comparação depende de uma partida importada nesse mapa.`)); }
    const cands = candidatos(t);
    const sel = el('select', 'dash-select'); sel.setAttribute('aria-label', 'Tentativa para comparar'); sel.append(new Option(cands.length ? 'Escolha uma tentativa…' : 'Nenhuma granada parecida registrada', ''));
    for (const g of cands) sel.append(new Option(`${nomeP(g.partida)} · R${g.r} · ${relogio(+g.partida, +g.r, +g.t)} · ${g.quem}${bool(g.eu) ? ' (você)' : ''} · ${g.origem || '?'} → ${g.destino || '?'}`, `${g.partida}|${g.r}|${g.t}|${g.gid || ''}`));
    const f1 = el('div', 'fld'); f1.append(el('span', 'fld-l', 'Tentativa (granada parecida)'), sel); box.append(f1);
    // marco manual
    const RD = (tabela('rounds_deb') || []).filter((x) => { const p = P.find((y) => +y.partida === +x.partida); return p && (p.mapa || '').toLowerCase() === t.mapa.toLowerCase() && (x.lado === 'T' ? 'TR' : x.lado) === t.lado; });
    const mr = el('select', 'dash-select'); mr.setAttribute('aria-label', 'Round para marco manual'); mr.append(new Option(RD.length ? 'Ou escolha um round…' : 'Sem rounds deste lado neste mapa', ''));
    for (const r of RD) mr.append(new Option(`${nomeP(r.partida)} · R${r.r} · ${bool(r.ganhou) ? 'vencido' : 'perdido'}`, `${r.partida}|${r.r}`));
    const mt = el('input', 'td-in1'); mt.type = 'number'; mt.step = '0.1'; mt.min = '0'; mt.placeholder = 'segundos de round do marco (ex.: 25)'; mt.style.maxWidth = '220px';
    const f2 = el('div', 'rp15-bts'); f2.append(mr, mt); box.append(f2);
    const conf = el('button', 'qz-next', 'Confirmar: esta tentativa corresponde ao plano');
    conf.onclick = () => {
      if (sel.value) { const [k, r, tt, gid] = sel.value.split('|'); EX.tent = { partida: +k, r: +r, t: +tt, gid: gid || null, marco: t.comparar.marco }; }
      else if (mr.value && mt.value !== '') { const [k, r] = mr.value.split('|'); EX.tent = { partida: +k, r: +r, t: +mt.value, gid: null, marco: 'manual' }; }
      else return;
      guarda(); render();
    };
    box.append(conf);
    if (!EX.tent) return;
    const T = EX.tent; const x = linhaTentativa(T, t);
    const w = el('div', 'td-rev');
    w.append(el('b', null, `Tentativa: ${nomeP(T.partida)} · round ${T.r} · alinhada no ${T.marco === 'manual' ? 'marco manual' : 'estouro'} (${relogio(T.partida, T.r, x.t0)})`));
    const ul = el('ul', 'td-ul');
    for (const m of x.M) { const i = el('li'); i.textContent = `${m.t >= x.t0 ? '+' : '−'}${n1(Math.abs(m.t - x.t0))} s · ${m.txt}`; ul.append(i); }
    if (!x.M.some((m) => m.tipo === 'tiro')) { const i = el('li'); i.textContent = 'Nenhum tiro seu registrado na região do plano nesta janela (o tiro do parceiro aparece no replay, em Ver a dupla).'; ul.append(i); }
    w.append(ul);
    if (x.indep.length) w.append(el('p', 'rp15-nota', `Eventos independentes no mesmo intervalo (fora da região do plano): ${x.indep.map((e) => `${n1(e.t - x.t0)} s ${e.txt}`).join('; ')}.`));
    // seu plano × o que aconteceu × o que testar
    const R = EX.resp[`${t.id}|${EX.funcao || t.funcoes[0].id}`] || {};
    const f = funcaoEf(t, t.funcoes.find((y) => y.id === (EX.funcao || t.funcoes[0].id)));
    const tiro = x.M.find((m) => m.tipo === 'tiro'); const est = x.M.find((m) => m.tipo === 'estouro');
    const box3 = el('div', 'ex-3');
    const c1 = el('div'); c1.append(el('b', null, 'Seu plano'), el('p', 'td-p', `${f.nome}: ${R.regiao ? 'limpar ' + R.regiao : 'limpar ' + f.angulo}; sinal "${R.sinal || f.sinal}".`));
    const c2 = el('div'); c2.append(el('b', null, 'O que aconteceu'), el('p', 'td-p', tiro && est ? (tiro.t < est.t ? `O primeiro tiro registrado veio ${n1(est.t - tiro.t)} s antes do estouro.` : `O primeiro tiro registrado veio ${n1(tiro.t - est.t)} s depois do estouro.`) : 'Sem tiro registrado na região: confira a ocupação do espaço no replay.'));
    const c3 = el('div'); c3.append(el('b', null, 'O que testar na próxima'), el('p', 'td-p', tiro && est && tiro.t < est.t ? 'Vocês combinaram esperar o sinal. Reveja a posição dos dois: foi um pré-tiro da cobertura ou a entrada abriu antes do sinal?' : 'Repita a combinação e confira se a entrada aproveitou a janela de cegueira.'));
    const ganhou = ((tabela('rounds_deb') || []).find((r) => +r.partida === +T.partida && +r.r === +T.r) || {}).ganhou;
    if (!tiro && bool(ganhou)) c2.append(el('p', 'rp15-nota', 'O round foi vencido sem tiro seu na região: conquistar espaço sem kill também conta.'));
    if (tiro && est && tiro.t < est.t) c3.append(el('p', 'rp15-nota', 'Seu primeiro tiro veio antes do estouro: reveja se foi pré-tiro (ok) ou exposição precoce.'));
    if (ganhou !== undefined && !bool(ganhou)) c3.append(el('p', 'rp15-nota', 'Round perdido não quer dizer decisão ruim: compare o que vocês combinaram com o que dava para saber naquele instante.'));
    const camadas = [c1];
    if (t.pro) { const c0 = el('div'); c0.append(el('b', null, 'Execução profissional documentada'), el('p', 'td-p', (t.etapas.find((e) => e.id === 'entrada') || t.etapas[t.etapas.length - 1]).texto)); camadas.push(c0); }
    box3.append(...camadas, c2, c3); w.append(box3);
    const bts = el('div', 'rp15-bts');
    const b1 = el('button', 'rp15-act', '▶ Rever no replay'); b1.onclick = () => { voltarBotao(); window.abMostrar('replay'); window.rpIrPara(T.r, Math.max(0, x.t0 - 4), T.partida, true); };
    const b2 = el('button', 'rp15-act2', 'Mostrar no radar do plano'); b2.onclick = () => { EX.modo = 'plano'; EX.cam.real = true; guarda(); render(); };
    bts.append(b1, b2); w.append(bts);
    // salvar a tentativa
    const sv_ = el('div', 'ex-salvar');
    const nota = el('input', 'td-in1'); nota.placeholder = 'Nota (ex.: abrimos antes do sinal)';
    const q = (rot) => { const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); for (const [v, tx] of [['', rot], ['sim', 'sim'], ['nao', 'não'], ['?', 'não sei']]) s.append(new Option(tx, v)); return s; };
    const qe = q('Executamos o combinado?'), qo = q('Ocupamos o espaço?');
    const bs = el('button', 'qz-next', 'Salvar tentativa no Livro');
    bs.onclick = () => {
      const L2 = livro(); const rd = (tabela('rounds_deb') || []).find((r) => +r.partida === +T.partida && +r.r === +T.r);
      L2.tentativas.unshift({ id: uid('tent'), tatica: t.id, versao: t.versao, funcao: EX.funcao || t.funcoes[0].id, etapa: t.etapas[Math.min(EX.etapa, t.etapas.length - 1)].id, partida: T.partida, r: T.r, t: x.t0, gid: T.gid, marco: T.marco, jogador: (window.csTroca && window.csTroca.euDe(T.partida)) || '', nota: nota.value.trim(), executou: qe.value, ocupou: qo.value, ganhou: rd ? bool(rd.ganhou) : null, em: new Date().toISOString() });
      salvaLivro(L2); bs.textContent = 'Salva ✓'; render();
    };
    sv_.append(nota, qe, qo, bs); w.append(sv_);
    box.append(w);
  }

  // ---- callouts ----
  function modoCalls(t, box) {
    const Q = EX.quiz = EX.quiz && EX.quiz.t === t.id ? EX.quiz : { t: t.id, tipo: 'tocar', alvo: null, res: null, cena: null, call: '' };
    const lst = calls(t.radar, EX.andar).map((c) => String(c[2]).replace('|', ' '));
    const sorteia = () => { Q.alvo = lst[Math.floor(Math.random() * lst.length)]; Q.res = null; const vis = ['Vi um', 'Vi dois', 'Ouvi passos']; Q.cena = { onde: lst[Math.floor(Math.random() * lst.length)], o: vis[Math.floor(Math.random() * 3)] }; Q.call = ''; };
    if (!Q.alvo) sorteia();
    const sub = el('div', 'rp15-bts'); for (const [k, tx] of [['tocar', 'Tocar na posição'], ['call', 'Formular a call'], ['tabela', 'Seus nomes das posições']]) { const b = el('button', 'rp15-pill' + (Q.tipo === k ? ' on' : ''), tx); b.onclick = () => { Q.tipo = k; sorteia(); render(); }; sub.append(b); }
    box.append(sub);
    if (Q.tipo === 'tabela') {
      if (window.csNomesEditor) { window.csNomesEditor(box, t.radar, () => dash.draw('ex-taticas')); return; }
      const al = (TD().aliases || {})[t.radar] || [];
      const tb = el('table', 'ex-tab'); const tr0 = el('tr'); for (const h of ['Nome do time', 'Internacional', 'Equivalência']) tr0.append(el('th', 'l', h)); tb.append(tr0);
      for (const [a, b, ok] of al) { const tr = el('tr'); tr.append(el('td', 'l', a), el('td', 'l', b), el('td', 'l', ok ? 'conferida' : 'a conferir com o time')); tb.append(tr); }
      box.append(tb, el('p', 'rp15-nota', 'O painel usa os nomes oficiais do jogo (em inglês, os mesmos do radar); a tabela mostra o apelido em português de cada um. Os marcados "a conferir" ainda não foram confirmados com o time.'));
      return;
    }
    const grid = el('div', 'ex-grid ex-grid2');
    const marcas = Q.res && Q.res.x != null ? [{ x: Q.res.x, y: Q.res.y, rot: '✓' }] : [];
    const salvaCalls = EX.cam.calls; EX.cam.calls = false;
    const rd = radar(t, { marcas, onClick: Q.tipo === 'tocar' && !Q.res ? (x, y) => { const p = ondeCall(t.radar, Q.alvo); const d = p ? pxM(t.radar, Math.hypot(p[0] - x, p[1] - y)) : null; Q.res = { x, y, d, p }; render(); } : null });
    EX.cam.calls = salvaCalls;
    grid.append(rd);
    const q = el('div', 'ex-inst');
    if (Q.tipo === 'tocar') {
      q.append(el('p', 'td-pq', `Toque em: ${Q.alvo}`));
      const bo = el('button', 'rp15-act2', '🔊 Ouvir o nome'); bo.onclick = () => { if (!fala(Q.alvo)) bo.textContent = 'Áudio indisponível: leia o nome'; }; q.append(bo);
      if (Q.res) q.append(el('p', Q.res.d != null && Q.res.d <= 6 ? 'td-ok' : 'td-aviso', Q.res.d == null ? 'Posição sem coordenada.' : Q.res.d <= 6 ? `Certo: a ${n1(Q.res.d)} m do ponto.` : `A ${n1(Q.res.d)} m: o ${Q.alvo} fica onde está o círculo verde.`));
      if (Q.res && Q.res.p) { const mk = rd.querySelector('svg'); const g = sv('g', { transform: `translate(${Q.res.p[0]},${Q.res.p[1]})`, class: 'ex-certo' }); g.append(sv('circle', { r: 14 })); mk.append(g); }
    } else {
      q.append(el('p', 'td-pq', `Contato: ${Q.cena.o.toLowerCase()} adversário(s) no ${Q.cena.onde}. Você não sabe dos outros. Qual call?`));
      const ops = Q.cena.o === 'Ouvi passos' ? [`Passos no ${Q.cena.onde}`, `Estão no ${Q.cena.onde}`, `Só tem um no ${Q.cena.onde}`] : [`${Q.cena.o} no ${Q.cena.onde}`, `Só tem ${Q.cena.o === 'Vi um' ? 'um' : 'dois'} no ${Q.cena.onde}`, `${Q.cena.o === 'Vi um' ? 'Um' : 'Dois'} no ${Q.cena.onde}, sem info do resto`];
      const ch = el('div', 'td-chips'); for (const o of ops) { const b = el('button', 'qz-op' + (Q.call === o ? ' on' : ''), o); b.onclick = () => { Q.call = o; render(); }; ch.append(b); } q.append(ch);
      const ti = el('input', 'td-in1'); ti.placeholder = 'Ou escreva a sua call'; ti.value = ops.includes(Q.call) ? '' : Q.call; ti.onchange = () => { Q.call = ti.value; render(); }; q.append(ti);
      if (Q.call) { const ruim = /(^|\s)só(\s|$)|\btodos?\b|estão (todos )?no/i.test(Q.call); q.append(el('p', ruim ? 'td-aviso' : 'td-ok', ruim ? '"Só tem"/"estão no" afirma o que você não viu. Diga o que viu: "vi um no…" e, se quiser, "sem info do resto".' : 'Boa: curta, com o número e o lugar que você realmente viu ou ouviu.')); }
    }
    const nx = el('button', 'qz-next', 'Próxima'); nx.onclick = () => { sorteia(); render(); }; q.append(nx);
    grid.append(q); box.append(grid);
  }

  // ====================== biblioteca e livro ======================
  function biblioteca(box) {
    const C = tabela('catalogo');
    const sw = el('div', 'ex-abas');
    for (const [k, txt] of [['time', 'Estudos prontos (adaptações e revisadas)'], ['igl', 'Playbook do time (IGL)'], ['jog', 'Jogadas das demos pro'], ['cat', `Catálogo profissional${C ? ` (${C.totais.fichas})` : ''}`]]) { const b = el('button', 'ex-aba' + ((EX.secao || 'time') === k ? ' on' : ''), txt); b.onclick = () => { EX.secao = k; guarda(); render(); }; sw.append(b); }
    box.append(sw);
    if (EX.secao === 'cat') { catalogo(box, C); return; }
    if (EX.secao === 'igl') { if (window.IGLExecs) window.IGLExecs.secao(box); else box.append(el('p', 'note', 'O Playbook do time está na Central estratégica (IGL).')); return; }
    if (EX.secao === 'jog') { jogadasUI(box); return; }
    const T = taticas();
    const f = el('div', 'ctl');
    const sel = (rot, k, ops) => { const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); for (const [v, tx] of ops) s.append(new Option(tx, v)); s.value = EX.f[k]; s.onchange = () => { EX.f[k] = s.value; guarda(); render(); }; const d = el('div', 'fld'); d.append(el('span', 'fld-l', rot), s); f.append(d); };
    sel('Mapa', 'mapa', [['', 'Todos'], ...[...new Set(T.map((t) => t.mapa))].map((m) => [m, m])]);
    sel('Lado', 'lado', [['', 'TR e CT'], ['TR', 'TR'], ['CT', 'CT']]);
    sel('Grupo', 'grupo', [['', 'Qualquer tamanho'], ['2', 'Dupla'], ['3', 'Trio'], ['5', 'Time completo']]);
    box.append(f);
    const S = T.filter((t) => (!EX.f.mapa || t.mapa === EX.f.mapa) && (!EX.f.lado || t.lado === EX.f.lado) && (!EX.f.grupo || +t.grupo === +EX.f.grupo))
      .sort((a, b) => (b.treino_dupla === true) - (a.treino_dupla === true));
    if (!S.length) box.append(el('p', 'note', 'Nenhuma tática com esses filtros.'));
    const g = el('div', 'ex-cards');
    for (const t of S) {
      const c = el('button', 'ex-card');
      c.append(el('span', 'ex-tag', `${t.mapa} · ${t.lado} · ${t.grupo === 2 ? 'dupla' : t.grupo === 3 ? 'trio' : 'time'}${t.treino_dupla ? ' · dá para treinar em 2' : ''}${t.variante ? ' · variante do time' : ''}`),
        el('b', null, t.nome + (t.pro ? ' · execução profissional revisada' : t.adaptacao ? ' · adaptação para o time' : '')), el('span', null, t.objetivo), el('span', 'rp15-nota', `Jogadores: ${t.funcoes.length} · Região: ${t.regiao} · Utilitárias: ${t.utils.join(', ')} · Lineup: ${t.lineup.status === 'validada' ? 'validada' : t.lineup.status === 'não se aplica' ? 'não se aplica' : 'a validar no jogo'}`));
      c.onclick = () => { EX.tat = t.id; EX.modo = 'video'; VID.id = null; EX.etapa = 0; EX.funcao = null; EX.tent = null; EX.andar = 0; guarda(); render(); };
      g.append(c);
    }
    box.append(g);
    livroUI(box);
  }
  // ====================== jogadas detectadas nas demos profissionais ======================
  const JD = () => { const d = tabela('jogadas'); return Array.isArray(d) ? d[0] : d; };
  const jogadasTat = () => ((JD() || {}).jogadas || []).map((j) => j.tatica);
  function jogadasUI(box) {
    const D = JD();
    if (!D) { box.append(el('p', 'note', 'Carregando as jogadas…')); return; }
    const J = D.jogadas || [];
    const F = EX.jf = Object.assign({ time: '', mapa: '' }, EX.jf || {});
    const ctl = el('div', 'ctl');
    const sel = (rot, k, ops) => { const d = el('div', 'fld'); d.append(el('span', 'fld-l', rot)); const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); for (const [v, tx] of ops) s.append(new Option(tx, v)); s.value = F[k]; s.onchange = () => { F[k] = s.value; guarda(); render(); }; d.append(s); ctl.append(d); };
    sel('Time', 'time', [['', 'Todos'], ...[...new Set(J.map((j) => j.time))].sort().map((x) => [x, x])]);
    sel('Mapa', 'mapa', [['', 'Todos'], ...[...new Set(J.map((j) => j.mapa))].sort().map((x) => [x, x])]);
    const dem = D.demos || [];
    ctl.append(window.csInfo ? window.csInfo(`Cada round de ataque (TR) das demos profissionais guardadas vira uma jogada. O bomb vem do plant; a entrada é o lugar por onde o time desceu ao B (Nuke) ou onde estava nos 8 s antes do plant; ritmo: rápida até 1:25 no relógio, lenta depois de 0:50. Compra: pistol, eco, force ou compra cheia pelas armas no começo do round. Demos: ${dem.map((d) => `${d.evento} · ${Object.keys(d.times).join(' x ')} (${d.mapa})`).join('; ')}. Coloque mais demos na pasta para ver as jogadas que se repetem.`) : el('span'));
    box.append(ctl);
    const V = J.filter((j) => (!F.time || j.time === F.time) && (!F.mapa || j.mapa === F.mapa));
    if (!V.length) { box.append(el('p', 'note', 'Nenhuma jogada com esses filtros.')); return; }
    const pct = (a, b) => (b ? Math.round(100 * a / b) + '%' : '—');
    // resumo por time e mapa
    const res = el('div', 'jg-res');
    const porTM = new Map(); for (const j of V) { const k = `${j.time} · ${j.mapa} ${j.lado}`; if (!porTM.has(k)) porTM.set(k, []); porTM.get(k).push(j); }
    for (const [k, js] of porTM) {
      const c = el('div', 'jg-rc'); const v = js.filter((j) => j.venceu).length;
      c.append(el('b', null, k), el('span', null, `${js.length} rounds de ataque · ${v} vitórias (${pct(v, js.length)})`));
      const sites = {}; for (const j of js) { const s = j.site || 'sem plant'; sites[s] = sites[s] || [0, 0]; sites[s][0]++; if (j.venceu) sites[s][1]++; }
      c.append(el('span', 'jg-rs', Object.entries(sites).map(([s, [n, w]]) => `${s === 'sem plant' ? 'sem plant' : 'bomb ' + s}: ${n} (${w} V)`).join(' · ')));
      res.append(c);
    }
    box.append(res);
    // grupos de jogadas parecidas
    const grupos = new Map(); for (const j of V) { const k = `${j.time}|${j.mapa}|${j.grupo}`; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(j); }
    const lista = [...grupos.values()].sort((a, b) => a[0].time.localeCompare(b[0].time) || (a[0].grupo === 'Sem plant') - (b[0].grupo === 'Sem plant') || b.length - a.length);
    for (const js of lista) {
      const g = el('div', 'jg-g'); const v = js.filter((j) => j.venceu).length;
      const h = el('div', 'jg-gh'); h.append(el('b', null, `${js[0].time} · ${js[0].mapa} TR · ${js[0].grupo}`), el('span', 'jg-n', `${js.length} ${js.length > 1 ? 'vezes' : 'vez'} · ${v} ${v === 1 ? 'vitória' : 'vitórias'} (${pct(v, js.length)})`));
      g.append(h);
      for (const j of js.sort((a, b) => a.r - b.r)) {
        const it = el('div', 'jg-it ' + (j.venceu ? 'v' : 'd'));
        it.append(el('span', 'jg-r', `R${j.r}`), el('span', 'jg-tx', `${j.rotulo} · ${j.compra} · ${j.ritmo}${j.site ? ' · plant ' + j.relogio_hit : ''} · placar ${j.placar}`), el('span', 'jg-res2', j.venceu ? '✓' : '✕'));
        const b1 = el('button', 'rp15-act', '▶ Assistir'); b1.onclick = () => { EX.tat = j.id; EX.modo = 'video'; VID.id = null; EX.funcao = null; EX.tent = null; EX.andar = 0; guarda(); render(); };
        const b2 = el('button', 'rp15-act2', 'Replay 2D'); b2.onclick = () => abreReplay(j.k, j.r, 0);
        it.append(b1, b2); g.append(it);
      }
      box.append(g);
    }
    // setups de defesa: onde os 5 CTs estavam aos 20 s de round
    const S = (D.setups || []).filter((s) => (!F.time || s.time === F.time) && (!F.mapa || s.mapa === F.mapa));
    if (S.length) {
      const hd = el('div', 'jg-gh'); hd.append(el('b', null, 'Setups de defesa (CT)'));
      if (window.csInfo) hd.append(window.csInfo('Onde os 5 CTs estavam aos 20 s de round (relógio 1:35), agrupados por quantos ficaram em cada região. É uma leitura automática: quem ainda estava rodando conta na região onde estava naquele instante.'));
      box.append(hd);
      const gs = new Map(); for (const s of S) { const k = `${s.time}|${s.mapa}|${s.setup}`; if (!gs.has(k)) gs.set(k, []); gs.get(k).push(s); }
      for (const ss of [...gs.values()].sort((a, b) => a[0].time.localeCompare(b[0].time) || b.length - a.length)) {
        const g = el('div', 'jg-g'); const v = ss.filter((s) => s.venceu).length;
        const h = el('div', 'jg-gh'); h.append(el('b', null, `${ss[0].time} · ${ss[0].mapa} CT · ${ss[0].setup}`), el('span', 'jg-n', `${ss.length} ${ss.length > 1 ? 'vezes' : 'vez'} · ${v} ${v === 1 ? 'vitória' : 'vitórias'} (${pct(v, ss.length)})`));
        g.append(h);
        for (const s of ss.sort((a, b) => a.r - b.r)) {
          const it = el('div', 'jg-it ' + (s.venceu ? 'v' : 'd'));
          it.append(el('span', 'jg-r', `R${s.r}`), el('span', 'jg-tx', `${s.detalhe} · ${s.compra} · placar ${s.placar}`), el('span', 'jg-res2', s.venceu ? '✓' : '✕'));
          const b2 = el('button', 'rp15-act2', 'Replay 2D'); b2.onclick = () => abreReplay(s.k, s.r, 15);
          it.append(b2); g.append(it);
        }
        box.append(g);
      }
    }
  }
  // ====================== evidências e catálogo profissional (398 fichas) ======================
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const ytLink = (vid, s) => `https://www.youtube.com/watch?v=${vid}${s ? `&t=${Math.floor(s)}s` : ''}`;
  function blocoEvid(ev) {
    const w = el('div', 'ex-evid'); w.append(el('div', 'ex-st', 'Evidência desta etapa'));
    for (const e of ev) {
      const d = el('div', 'ex-ev ' + (e.origem === 'hipótese' ? 'hip' : ''));
      d.append(el('span', 'ex-evn', `${e.natureza}${e.pov ? ' · POV ' + e.pov : ''}${e.relogio ? ' · relógio ' + e.relogio : ''}`), el('span', null, e.texto));
      if (e.replay) { const b = el('button', 'rp15-act2', `▶ Ver no Replay 2D (${e.relogio || ''})`); b.onclick = () => abreReplay(e.replay.k, e.replay.r, e.replay.t); d.append(b); }
      if (e.video) { const a = el('a', 'rp15-act2', `▶ Abrir trecho ${mmss(e.ini)}${e.fim != null && e.fim !== e.ini ? '–' + mmss(e.fim) : ''}`); a.href = ytLink(e.video, e.ini); a.target = '_blank'; a.rel = 'noopener'; d.append(a); }
      w.append(d);
    }
    return w;
  }
  function catalogo(box, C) {
    if (!C) { box.append(el('p', 'note', 'Carregando o catálogo…')); return; }
    const F = EX.cat = Object.assign({ mapa: '', lado: '', eco: '', tipo: '', cob: '', q: '', pag: 0, aberta: null }, EX.cat || {});
    if (F.aberta) { const f = C.fichas.find((x) => x.id === F.aberta); if (f) { fichaCat(box, f, C); return; } F.aberta = null; }
    const tot = C.totais;
    box.append(el('p', 'rp15-nota', `${tot.fichas} fichas do diretório cs2.app (consulta em ${C.consulta}) · ${tot.com_resumo} com resumo em português · ${tot.videos_unicos} vídeos únicos identificados (${tot.com_capitulos} fichas com capítulos) · ${tot.revisadas} revisada(s). Vídeo identificado não quer dizer vídeo assistido.`));
    const ctl = el('div', 'ctl');
    const uniq = (k) => [...new Set(C.fichas.map((f) => f[k]).filter(Boolean))].sort();
    const sel = (rot, k, ops) => { const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); for (const [v, tx] of ops) s.append(new Option(tx, v)); s.value = F[k]; s.onchange = () => { F[k] = s.value; F.pag = 0; guarda(); render(); }; const d = el('div', 'fld'); d.append(el('span', 'fld-l', rot), s); ctl.append(d); };
    sel('Mapa', 'mapa', [['', 'Todos'], ...uniq('mapa').map((m) => [m, m])]);
    sel('Lado', 'lado', [['', 'TR e CT'], ['TR', 'TR'], ['CT', 'CT'], ['?', 'Sem lado na ficha']]);
    sel('Compra', 'eco', [['', 'Qualquer'], ...uniq('economia').map((m) => [m, m]), ['?', 'Sem compra na ficha']]);
    sel('Tipo', 'tipo', [['', 'Todos'], ...uniq('tipo').map((m) => [m, m])]);
    sel('Cobertura das fontes', 'cob', [['', 'Qualquer'], ['rev', 'Revisada (evidência por etapa)'], ['cap', 'Vídeo com capítulos'], ['res', 'Com resumo em português'], ['meta', 'Só metadados (sem resumo)']]);
    const qi = el('input', 'td-in1'); qi.placeholder = 'Buscar time, jogador (função) ou região'; qi.value = F.q; qi.setAttribute('aria-label', 'Buscar no catálogo'); qi.onchange = () => { F.q = qi.value.trim(); F.pag = 0; guarda(); render(); };
    const dq = el('div', 'fld'); dq.append(el('span', 'fld-l', 'Busca'), qi); ctl.append(dq);
    box.append(ctl);
    const q = F.q.toLowerCase();
    const S = C.fichas.filter((f) => (!F.mapa || f.mapa === F.mapa) && (!F.lado || (F.lado === '?' ? !f.lado : f.lado === F.lado)) && (!F.eco || (F.eco === '?' ? !f.economia : f.economia === F.eco)) && (!F.tipo || f.tipo === F.tipo)
      && (!F.cob || (F.cob === 'rev' ? f.estados.revisao !== 'não revisada' : F.cob === 'cap' ? f.video && f.video.capitulos.length : F.cob === 'res' ? !!f.resumo_pt_br : !f.resumo_pt_br))
      && (!q || [f.titulo, f.resumo_pt_br || '', f.video ? f.video.titulo : '', ...(f.video ? f.video.capitulos.map((c) => c[1]) : [])].join(' ').toLowerCase().includes(q)));
    const POR = 24; const np = Math.max(1, Math.ceil(S.length / POR)); F.pag = Math.min(F.pag, np - 1);
    box.append(el('p', 'rp15-nota', `${S.length} ficha(s) com estes filtros.`));
    const g = el('div', 'ex-cards');
    for (const f of S.slice(F.pag * POR, F.pag * POR + POR)) {
      const c = el('button', 'ex-card');
      const cob = f.estados.revisao !== 'não revisada' ? 'revisada' : f.video && f.video.capitulos.length ? 'capítulos' : f.resumo_pt_br ? 'resumo' : 'só metadados';
      c.append(el('span', 'ex-tag', `${f.mapa} · ${f.tipo} · ${f.lado || 'lado ?'} · ${f.economia || 'compra ?'} · ${f.data_diretorio.split('-').reverse().join('/')}`), el('b', null, f.titulo), el('span', null, f.resumo_pt_br || 'Sem resumo: abra para ver os metadados e a fonte.'), el('span', 'ex-cob ' + cob.replace(/\s/g, ''), `Cobertura: ${cob}`));
      c.onclick = () => { F.aberta = f.id; guarda(); render(); };
      g.append(c);
    }
    box.append(g);
    if (np > 1) { const pg = el('div', 'rp15-bts'); const b1 = el('button', 'rp15-act2', '◀ Anteriores'); b1.disabled = F.pag === 0; b1.onclick = () => { F.pag--; guarda(); render(); }; const b2 = el('button', 'rp15-act2', 'Próximas ▶'); b2.disabled = F.pag >= np - 1; b2.onclick = () => { F.pag++; guarda(); render(); }; pg.append(b1, el('span', 'rp15-nota', `Página ${F.pag + 1} de ${np}`), b2); box.append(pg); }
  }
  function fichaCat(box, f, C) {
    const F = EX.cat;
    const v = el('button', 'rvoltar', '← Catálogo'); v.onclick = () => { F.aberta = null; guarda(); render(); };
    box.append(v, el('h3', 'ex-ft', f.titulo), el('span', 'rp15-ds', `${f.mapa} · ${f.tipo} · ${f.lado || 'lado não informado'} · ${f.economia || 'compra não informada'} · data no diretório ${f.data_diretorio.split('-').reverse().join('/')}`));
    box.append(el('p', 'td-p', f.resumo_pt_br || 'Esta ficha veio só com metadados. A explicação está na página original e no vídeo.'));
    if (f.resumo_pt_br) box.append(el('p', 'rp15-nota', 'Resumo: síntese da descrição pública da ficha (não inclui validação de lineups).'));
    const fx = el('div', 'rp15-bts');
    const a = el('a', 'rp15-act2', 'Ficha original'); a.href = f.fonte; a.target = '_blank'; a.rel = 'noopener'; fx.append(a);
    if (f.video) { const b = el('a', 'rp15-act', `▶ Vídeo (${f.video.canal}${f.video.duracao_s ? ', ' + mmss(f.video.duracao_s) : ''})`); b.href = ytLink(f.video.id, f.inicio_sugerido_s); b.target = '_blank'; b.rel = 'noopener'; fx.append(b); }
    if (f.tatica) { const b = el('button', 'qz-next', 'Estudar: função, ensaio e comparação'); b.onclick = () => { EX.tat = f.tatica; EX.modo = 'plano'; EX.etapa = 0; EX.funcao = null; EX.tent = null; guarda(); render(); }; fx.append(b); }
    const bp = el('button', 'rp15-act2', 'Desenhar variação na prancheta'); bp.onclick = () => { voltarBotao(); window.abMostrar('prancheta'); }; fx.append(bp);
    box.append(fx);
    const st = el('dl', 'td-dl'); const it = (k, x) => st.append(el('dt', null, k), el('dd', null, x));
    it('Importação', f.estados.importacao); it('Mídia', f.estados.midia); it('Revisão', f.estados.revisao); it('Imagens', f.estados.imagens);
    if (f.video) { it('Vídeo', `${f.video.titulo} · ${f.video.canal} · publicado em ${(f.video.publicado || '?').split('-').reverse().join('/')}`); it('Legenda', f.video.legenda_automatica ? 'automática em inglês (sem legenda manual)' : 'não encontrada'); }
    it('Data da partida', f.data_partida || 'não conferida'); it('Versão do mapa', f.versao_mapa || 'não conferida');
    if (f.intervalos_observados.length) it('Trechos conferidos', f.intervalos_observados.map((x) => `${mmss(x[0])}–${mmss(x[1])} (${x[2]})`).join('; '));
    box.append(st);
    if (f.video && f.video.capitulos.length) {
      box.append(el('div', 'ex-st', 'Capítulos do vídeo (pontos de navegação, não horários de arremesso)'));
      const l = el('div', 'rp15-bts');
      for (const [s, rot] of f.video.capitulos) { const b = el('a', 'rp15-pill', `${mmss(s)} ${rot}`); b.href = ytLink(f.video.id, s); b.target = '_blank'; b.rel = 'noopener'; l.append(b); }
      box.append(l);
    }
    const rel = [...f.video_compartilhado_com.map((x) => ['mesmo vídeo', x]), ...f.variantes_mesmo_titulo.map((x) => ['mesmo título', x])];
    if (rel.length) { box.append(el('div', 'ex-st', 'Fichas ligadas')); const l = el('div', 'rp15-bts'); for (const [k, id] of rel) { const o = C.fichas.find((x) => x.id === id); const b = el('button', 'rp15-act2', `${k}: ${o ? o.titulo + ' · ' + o.data_diretorio.split('-').reverse().join('/') : id}`); b.onclick = () => { F.aberta = id; guarda(); render(); }; l.append(b); } box.append(l); if (f.video_compartilhado_com.length) box.append(el('p', 'rp15-nota', 'O vídeo é o mesmo: o acontecimento conta uma vez só, mesmo aparecendo em duas fichas.')); }
    box.append(el('p', 'td-aviso', `O que falta: ${f.falta}`));
    const nk = `cat|${f.id}`; const nd = el('textarea', 'td-in'); nd.rows = 3; nd.placeholder = 'Sua anotação: calls do Discord, quem faz o quê no seu time, dúvidas (fica só neste aparelho e sobrevive à reimportação)'; nd.value = (EX.notas || {})[nk] || ''; nd.onchange = () => { EX.notas = EX.notas || {}; EX.notas[nk] = nd.value; guarda(); };
    box.append(el('div', 'ex-st', 'Anotação pessoal'), nd);
  }
  function livroUI(box) {
    const L = livro(); const T = taticas();
    box.append(el('h3', 'ex-h3', 'Livro da Operação Fogo Amigo'));
    // acompanhamento por tática e função
    if (L.tentativas.length) {
      const tb = el('table', 'ex-tab'); const h = el('tr'); for (const x of ['Tática · função', 'Tentativas', 'Avaliáveis', 'Desconhecidos', 'Executou o combinado', 'Ocupou o espaço', 'Round vencido']) h.append(el('th', 'l', x)); tb.append(h);
      const grupos = d3.groups(L.tentativas, (x) => `${x.tatica}|${x.funcao}`);
      for (const [k, v] of grupos) {
        const [ti, fi] = k.split('|'); const t = T.find((x) => x.id === ti); const fn = t ? (t.funcoes.find((y) => y.id === fi) || {}).nome : fi;
        const cnt = (c, val) => v.filter((x) => x[c] === val).length;
        const tr = el('tr'); for (const x of [`${t ? t.nome : ti} · ${fn}`, v.length, v.filter((x) => x.marco !== 'manual').length, v.filter((x) => x.marco === 'manual').length, `${cnt('executou', 'sim')} sim · ${cnt('executou', 'nao')} não · ${v.length - cnt('executou', 'sim') - cnt('executou', 'nao')} ?`, `${cnt('ocupou', 'sim')} sim · ${cnt('ocupou', 'nao')} não`, `${v.filter((x) => x.ganhou === true).length} de ${v.filter((x) => x.ganhou != null).length}`]) tr.append(el('td', 'l', String(x)));
        tb.append(tr);
      }
      box.append(tb);
      if (L.tentativas.length < 5) box.append(el('p', 'rp15-nota', 'Poucos exemplos: reveja cada um individualmente antes de tirar conclusões.'));
      const lst = el('div', 'rp15-lst');
      for (const x of L.tentativas.slice(0, 30)) {
        const t = T.find((y) => y.id === x.tatica); const d = el('div', 'rp15-mo');
        d.append(el('span', 'rp15-mt', `#${x.partida} R${x.r}`), el('span', 'rp15-mx', `${t ? t.nome : x.tatica} v${x.versao}${t && t.versao !== x.versao ? ' (tática mudou desde então)' : ''} · ${(t && (t.funcoes.find((f) => f.id === x.funcao) || {}).nome) || x.funcao} · ${x.nota || 'sem nota'}`));
        const b = el('button', 'rp15-act2', 'Abrir'); b.onclick = () => { EX.tat = x.tatica; EX.funcao = x.funcao; EX.etapa = Math.max(0, (t ? t.etapas.findIndex((e) => e.id === x.etapa) : 0)); EX.tent = { partida: x.partida, r: x.r, t: x.t, gid: x.gid, marco: x.marco }; EX.modo = 'comparar'; guarda(); render(); };
        const b2 = el('button', 'rp15-act2', 'Replay'); b2.onclick = () => { voltarBotao(); window.abMostrar('replay'); window.rpIrPara(x.r, Math.max(0, x.t - 4), x.partida, true); };
        const b3 = el('button', 'rp15-act2', 'Prancheta'); b3.onclick = () => { voltarBotao(); if (window.csGran && window.csGran.prancheta && x.gid) { const g = (tabela('gran_efeito') || []).find((y) => y.gid === x.gid); if (g) { window.csGran.prancheta(g); return; } } window.abMostrar('prancheta'); };
        d.append(b, b2, b3); lst.append(d);
      }
      box.append(lst);
    } else box.append(el('p', 'note', 'Nenhuma tentativa salva ainda. Abra uma tática, vá em "Comparar com lance real" e salve uma tentativa.'));
    // treinos feitos a partir de lances do replay
    if (L.treinos.length) {
      box.append(el('div', 'ex-st', 'Treinos criados a partir de lances'));
      const lst = el('div', 'rp15-lst');
      for (const x of L.treinos) {
        const d = el('div', 'rp15-mo'); d.append(el('span', 'rp15-mt', `#${x.k} R${x.r}`), el('span', 'rp15-mx', `${x.nome} · ${x.objetivo || ''}`));
        const b = el('button', 'rp15-act', 'Treinar (desfecho escondido)'); b.onclick = () => treinaLance(x);
        const b2 = el('button', 'rp15-act2', 'Rever a demo original'); b2.onclick = () => { voltarBotao(); window.abMostrar('replay'); window.rpIrPara(x.r, x.inicio, x.k, true); };
        const b3 = el('button', 'rp15-act2', 'Duplicar variante'); b3.onclick = () => { const L2 = livro(); L2.treinos.push(Object.assign({}, x, { id: uid('trn'), nome: x.nome + ' (variante)', versao: (x.versao || 1) + 1 })); salvaLivro(L2); render(); };
        const b4 = el('button', 'rvoltar', 'remover'); b4.onclick = () => { const L2 = livro(); L2.treinos = L2.treinos.filter((y) => y.id !== x.id); salvaLivro(L2); render(); };
        d.append(b, b2, b3, b4); lst.append(d);
      }
      box.append(lst);
    }
    const io = el('div', 'rp15-bts');
    const bx = el('button', 'rp15-act2', '⬇ Exportar o Livro (arquivo)'); bx.onclick = () => { const blob = new Blob([JSON.stringify({ livro: livro(), time: carrega(LS_TIME, {}) }, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'livro_operacao_fogo_amigo.json'; document.body.append(a); a.click(); a.remove(); };
    const fi = el('input'); fi.type = 'file'; fi.accept = 'application/json,.json'; fi.hidden = true; fi.onchange = () => { const f = fi.files && fi.files[0]; if (!f) return; f.text().then((tx) => { try { const o = JSON.parse(tx); if (o.livro) salvaLivro(o.livro); if (o.time) salva(LS_TIME, o.time); render(); } catch (e) { bi.textContent = 'Arquivo inválido'; } }); };
    const bi = el('button', 'rp15-act2', '⬆ Importar Livro'); bi.onclick = () => fi.click();
    io.append(bx, bi, fi); box.append(io, el('p', 'rp15-nota', 'O Livro fica salvo neste aparelho (sobrevive a fechar o painel e a reimportar uma partida, porque guarda partida, round e tempo). Exporte para levar a outro aparelho ou mandar ao Nick.'));
  }

  // ====================== treinar um lance do replay (desfecho escondido) ======================
  const TL = { ativo: null, fase: '' };
  function treinaLance(x) {
    TL.ativo = null; voltarBotao();
    window.abMostrar('replay'); window.rpIrPara(x.r, x.inicio, x.k, true);
    let n = 0;
    const vai = () => { const st = window.rpSt; if (!st || !st.idx || +st.k !== +x.k || +st.r !== +x.r) { if (n++ < 40) setTimeout(vai, 250); return; } TL.ativo = x; TL.fase = 'assistindo'; TL.resp = ''; st.t = x.inicio; if (st.render) st.render(); if (st.setPlay) st.setPlay(true); };
    setTimeout(vai, 300);
  }
  function overlayTL(st) {
    let o = st.mapBox && st.mapBox.querySelector('.ex-tl');
    if (!TL.ativo || +st.k !== +TL.ativo.k || st.r !== +TL.ativo.r) { if (o) o.remove(); return; }
    if (TL.fase === 'assistindo' && st.t >= TL.ativo.pausa) { st.t = TL.ativo.pausa; if (st.setPlay) st.setPlay(false); TL.fase = 'pergunta'; }
    const esconde = TL.fase !== 'revelado';
    const eu = [...st.names].find(([, v]) => v.eu); const o_ = st.idx.get(st.r); const tm = (p) => { const a = o_ && o_.players.get(+p); return a && a.length ? a[0][5] : null; };
    if (esconde && eu) st.gPl.selectAll('g.pl').style('display', (d) => (d && tm(d.p) !== tm(eu[0]) ? 'none' : null));
    else st.gPl.selectAll('g.pl').style('display', null);
    st.root.classList.toggle('ex-tl-on', esconde);
    if (TL.fase === 'assistindo') { if (o) o.remove(); return; }
    if (!o) { o = el('div', 'ex-tl'); st.mapBox.append(o); o.k = ''; }
    if (o.k === TL.fase) return; o.k = TL.fase; o.replaceChildren();
    o.append(el('b', null, `📘 ${TL.ativo.nome}`));
    if (TL.fase === 'pergunta') {
      o.append(el('p', null, TL.ativo.pergunta || 'O que você faria agora?'));
      if (TL.ativo.sinal) o.append(el('p', 'rp15-nota', `Sinal combinado: ${TL.ativo.sinal}`));
      const ta = el('textarea', 'td-in'); ta.rows = 2; ta.placeholder = 'Sua resposta'; o.append(ta);
      const b = el('button', 'qz-next', 'Revelar a jogada'); b.onclick = () => { TL.resp = ta.value; TL.fase = 'revelado'; if (st.setPlay) st.setPlay(true); }; o.append(b);
    } else {
      o.append(el('p', null, `Sua resposta: ${TL.resp || '—'}. Objetivo do treino: ${TL.ativo.objetivo || '—'}.`));
      const b = el('button', 'rp15-act2', 'Encerrar treino'); b.onclick = () => { TL.ativo = null; st.render(); }; o.append(b);
    }
  }
  function formTreino(st, s, box) {
    const w = el('details', 'rp16-bl ex-form'); w.append(el('summary', null, '📘 Transformar este lance em treino'));
    const ini = el('input', 'td-in1'); ini.type = 'number'; ini.step = '0.5'; ini.value = String(Math.max(0, +(s.t - 6).toFixed(1)));
    const pau = el('input', 'td-in1'); pau.type = 'number'; pau.step = '0.5'; pau.value = String(Math.max(0, +(s.t - 1).toFixed(1)));
    const fim = el('input', 'td-in1'); fim.type = 'number'; fim.step = '0.5'; fim.value = String(+(s.t + 3).toFixed(1));
    const lin = (rot, inp) => { const d = el('label', 'ex-fl'); d.append(el('span', 'fld-l', rot), inp); return d; };
    const nome = el('input', 'td-in1'); nome.placeholder = 'Nome (ex.: Fundo com flash do Nick)';
    const obj = el('input', 'td-in1'); obj.placeholder = 'Objetivo';
    const jog = el('input', 'td-in1'); jog.placeholder = 'Jogadores e funções (ex.: Ana entrada, Bia apoio)';
    const sin = el('input', 'td-in1'); sin.placeholder = 'Sinal combinado';
    const per = el('input', 'td-in1'); per.placeholder = 'Pergunta da pausa'; per.value = 'O que você faria agora?';
    const g = el('div', 'ex-fg'); g.append(lin('Início (s)', ini), lin('Pausa de decisão (s)', pau), lin('Fim (s)', fim));
    const ok = el('button', 'qz-next', 'Salvar no Livro');
    ok.onclick = () => {
      const P = (tabela('partidas') || []).find((p) => +p.partida === +st.k) || {}; const rd = (tabela('rounds_deb') || []).find((r) => +r.partida === +st.k && +r.r === s.r) || {};
      const L = livro(); L.treinos.unshift({ id: uid('trn'), versao: 1, k: +st.k, r: s.r, inicio: +ini.value, pausa: +pau.value, fim: +fim.value, mapa: P.mapa || '', lado: rd.lado === 'T' ? 'TR' : rd.lado || '', nome: nome.value.trim() || `#${st.k} R${s.r}`, objetivo: obj.value.trim(), jogadores: jog.value.trim(), sinal: sin.value.trim(), pergunta: per.value.trim(), em: new Date().toISOString() });
      salvaLivro(L); ok.textContent = 'Salvo no Livro ✓ (aba Execs e táticas)';
    };
    w.append(g, nome, obj, jog, sin, per, ok);
    box.append(w);
  }

  // ====================== desenho principal ======================
  let host = null;
  function render() { if (host) desenha(host); }
  function desenha(box) {
    box.replaceChildren();
    const d = dash.data('taticas');
    if (d.status !== 'ok') { box.append(el('p', 'note', d.status === 'error' ? 'Não foi possível carregar as táticas.' : 'Carregando as táticas…')); return; }
    const t = EX.tat ? tatAtual() : null;
    if (!t) { biblioteca(box); return; }
    if (EX.funcao && !t.funcoes.some((f) => f.id === EX.funcao)) EX.funcao = null;
    if (!['video', 'plano', 'funcao', 'ensaio', 'cartao', 'comparar', 'calls'].includes(EX.modo)) EX.modo = 'video';
    if (EX.modo !== 'video' && VID.raf) pararVideo();
    const w = el('div', 'ex-ficha'); w.append(cabecalho(t));
    const corpo = el('div', 'ex-corpo');
    ({ video: modoVideo, plano: modoPlano, funcao: modoFuncao, ensaio: modoEnsaio, cartao: modoCartao, comparar: modoComparar, calls: modoCalls })[EX.modo](t, corpo);
    w.append(corpo);
    box.append(w);
  }
  dash.draw('ex-taticas', (box) => { host = box; desenha(box); });

  // ganchos no replay: transformar lance em treino e o treino com desfecho escondido
  window.rp15Extras = (window.rp15Extras || []).concat([formTreino]);
  const ant = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) { if (ant) ant(st, o, T); try { overlayTL(st); } catch (e) { if (window.console) console.warn('onda17', e); } };
  window.csExecs = { EX, treinaLance, linhaTentativa, candidatos };
})();
