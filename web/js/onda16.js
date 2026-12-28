// onda 16: ferramentas de estudo no Replay 2D
//  · Ver a dupla — quem podia agir depois do primeiro contato (morte sem troca e entrada bem-sucedida)
//  · Lupa do duelo — como estava a mira antes do contato, no contato registrado e no 1º tiro (data/lupa.csv)
//  · O que aconteceu depois da granada — flash de entrada, smoke de passagem, molotov defensiva, flash para recuar
//  · Aba Estudo — melhor × pior flash lado a lado, laboratório de som e caderno de padrões com objetivo para a próxima partida
// Tudo usa só o que está nos dados; o que é estimativa aparece marcado como estimativa.
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const n1 = (v) => (+v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const n0 = (v) => Math.round(+v).toLocaleString('pt-BR');
  const bool = (v) => String(v).toLowerCase() === 'true';
  const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
  const carrega = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };
  const tabela = (n) => { try { const d = dash.data(n); return d && d.status === 'ok' ? d.data : null; } catch (e) { return null; } };
  // tela do Replay: mesma referência de tempo do relógio grande, do killfeed e da Central (csRelogioRef, em replay3.js)
  const rel = (st, r, t) => (window.csRelogioRef ? window.csRelogioRef(+t, window.csRelogioCtx(st.k, r)).relogio : n1(t) + ' s');
  const X = { dupla: null, lupa: null, som: null, intencao: carrega('cs-rp16-int', {}) };

  // ---------- auxiliares do replay ----------
  const metros = (st, d) => d * (st.escala || 4.4) * 0.0254;
  const nomeDe = (st, p) => (st.names.get(+p) || {}).nome || '?';
  const pidDe = (st, n) => { for (const [p, v] of st.names) if (v.nome === n) return +p; return null; };
  const tmDe = (o, p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; };
  function quadro(o, p, T) { const a = o.players.get(+p) || []; let q = null; for (const f of a) { if (f[0] <= T + 1e-6) q = f; else break; } return q && T - q[0] <= 3 ? q : null; }
  function morreuAte(o, n, T) { const k = o.ev.find((e) => e.tipo === 'kill' && e.v === n && +e.t <= T + 1e-6); return k ? +k.t : null; }
  function estado(st, r, p, T) { const a = st.est && st.est.get(r) && st.est.get(r).get(+p); if (!a || !a.length || +a[0].t > T + 1e-6) return null; let q = a[0]; for (const e of a) { if (+e.t <= T + 1e-6) q = e; else break; } return q; }
  const FOGO = ['rifle', 'sniper', 'smg', 'shotgun', 'pistol'];
  const armaFogo = (st, r, p, T) => { const e = estado(st, r, p, T); return e ? FOGO.includes(rpClasse(e.arma)) : null; };
  const nomeArma = (a) => (/flashbang/i.test(a) ? 'Flash' : /smoke/i.test(a) ? 'Smoke' : /molotov|incendi/i.test(a) ? 'Molotov' : /high explosive|hegrenade/i.test(a) ? 'HE' : /knife|faca/i.test(a) ? 'Faca' : a);
  function linhaTempo(st, faixas, t0, t1, onPick) {
    // faixas: [{rot, cor, marcas:[{t, txt, tipo}], intervalos:[{a,b,txt}]}]
    const NS = 'http://www.w3.org/2000/svg'; const W = 300, H = 20 + faixas.length * 30;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'rp16-lt'); svg.setAttribute('role', 'img');
    const x = (t) => 62 + (W - 70) * (t - t0) / Math.max(0.1, t1 - t0);
    const mk = (tg, a) => { const e = document.createElementNS(NS, tg); for (const k in a) e.setAttribute(k, a[k]); return e; };
    for (let s = Math.ceil(t0); s <= t1; s++) { svg.append(mk('line', { x1: x(s), x2: x(s), y1: 8, y2: H - 4, stroke: '#2A3541', 'stroke-width': 1 })); }
    faixas.forEach((f, i) => {
      const y = 20 + i * 30;
      const lb = mk('text', { x: 4, y: y + 4, fill: f.cor, 'font-size': 12, 'font-weight': 700 }); lb.textContent = f.rot.length > 8 ? f.rot.slice(0, 7) + '…' : f.rot; svg.append(lb);
      svg.append(mk('line', { x1: 62, x2: W - 8, y1: y, y2: y, stroke: '#2A3541', 'stroke-width': 2 }));
      for (const iv of f.intervalos || []) { const r = mk('rect', { x: x(Math.max(t0, iv.a)), y: y - 4, width: Math.max(2, x(Math.min(t1, iv.b)) - x(Math.max(t0, iv.a))), height: 8, rx: 3, fill: iv.cor || '#5a6b7c', opacity: 0.7 }); const tt = document.createElementNS(NS, 'title'); tt.textContent = iv.txt; r.append(tt); svg.append(r); }
      for (const m of f.marcas) {
        if (m.t < t0 - 0.01 || m.t > t1 + 0.01) continue;
        const g = mk('g', { transform: `translate(${x(m.t)},${y})`, class: 'rp16-ltm', tabindex: 0, role: 'button' });
        const forma = m.tipo === 'morte' ? mk('text', { 'text-anchor': 'middle', dy: '0.35em', fill: '#ff6b7a', 'font-size': 13, 'font-weight': 800 }) : mk('circle', { r: 4.5, fill: m.tipo === 'tiro' ? '#F2C35B' : m.tipo === 'dano' ? '#ff8a5a' : m.tipo === 'gran' ? '#fff' : m.tipo === 'kill' ? '#6fdc7f' : '#7cc4ff', stroke: '#0b0f14', 'stroke-width': 1.5 });
        if (m.tipo === 'morte') forma.textContent = '✕';
        const tt = document.createElementNS(NS, 'title'); tt.textContent = `${m.txt} (${rel(st, st.r, m.t)})`; g.append(forma, tt);
        g.addEventListener('click', () => onPick(m.t)); g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') onPick(m.t); });
        svg.append(g);
      }
    });
    return svg;
  }
  const vaiPara = (st, t) => { st.t = Math.max(0, t); if (st.setPlay) st.setPlay(false); st.render(); };

  // ================= 3. Ver a dupla =================
  function eventosDe(st, r, p, a, b) {
    const o = st.idx.get(r); const n = nomeDe(st, p); const L = [];
    for (const x of (st.tiros_ && st.tiros_.get(r)) || []) {
      const t = +x.t; if (t < a || t > b) continue;
      if (x.tipo === 'tiro' && +x.p === +p) L.push({ t, tipo: 'tiro', txt: `${n} atirou` });
      if (x.tipo === 'acerto' && +x.v === +p) L.push({ t, tipo: 'dano', txt: `${n} tomou ${x.dano} de dano de ${nomeDe(st, x.p)}` });
      if (x.tipo === 'acerto' && +x.p === +p) L.push({ t, tipo: 'acerto', txt: `${n} acertou ${nomeDe(st, x.v)} (${x.dano})` });
    }
    for (const e of o.ev) if (e.tipo === 'kill' && +e.t >= a && +e.t <= b) { if (e.v === n) L.push({ t: +e.t, tipo: 'morte', txt: `${n} foi eliminado por ${e.a || 'mundo'}` }); if (e.a === n) L.push({ t: +e.t, tipo: 'kill', txt: `${n} eliminou ${e.v}` }); }
    for (const u of (st.ut && st.ut.get(r)) || []) if (+u.p === +p && +u.t >= a - 3 && +u.t <= b) L.push({ t: +u.tl > 0 ? +u.tl : +u.t, tipo: 'gran', txt: `${n} lançou ${u.tipo} (estourou em ${rel(st, r, +u.t)})`, g: u });
    // intervalos com granada na mão (estado: arma ativa)
    const iv = []; const arr = (st.est && st.est.get(r) && st.est.get(r).get(+p)) || [];
    let ini = null, qual = '';
    for (const e of arr) { const g = /flashbang|smoke|molotov|incendi|high explosive|decoy/i.test(e.arma); if (g && ini == null) { ini = +e.t; qual = nomeArma(e.arma); } else if (!g && ini != null) { iv.push({ a: ini, b: +e.t, txt: `${n} com ${qual} na mão`, cor: '#cfd8e1' }); ini = null; } }
    if (ini != null) iv.push({ a: ini, b: b, txt: `${n} com ${qual} na mão`, cor: '#cfd8e1' });
    return { L: L.sort((x, y) => x.t - y.t), iv: iv.filter((x) => x.b >= a && x.a <= b) };
  }
  function analiseDupla(st, r, p1, p2, tRef) {
    const o = st.idx.get(r); const a = tRef - 8, b = tRef + 4;
    const A = eventosDe(st, r, p1, a, b), B = eventosDe(st, r, p2, a, b);
    const n1_ = nomeDe(st, p1), n2_ = nomeDe(st, p2);
    const expo = (E) => { const e = E.L.find((x) => ['tiro', 'dano', 'acerto'].includes(x.tipo)); return e ? e.t : null; };
    const eA = expo(A); const eB = eA == null ? expo(B) : (B.L.find((x) => ['tiro', 'dano', 'acerto'].includes(x.tipo) && x.t >= eA - 1) || {}).t ?? null;
    const mA = morreuAte(o, n1_, b), mB = morreuAte(o, n2_, b);
    const out = [];
    out.push(eA != null ? `${n1_} se expôs em ${rel(st, r, eA)} (primeiro tiro ou dano trocado).` : `${n1_} não trocou tiro nem dano nesta janela.`);
    out.push(eB != null ? `${n2_} entrou na troca em ${rel(st, r, eB)}${eA != null ? ` (${eB >= eA ? '+' : '−'}${n1(Math.abs(eB - eA))} s em relação a ${n1_})` : ''}.` : `${n2_} não trocou tiro nem dano nesta janela.`);
    // granada na mão do parceiro durante a exposição do primeiro
    const naMao = eA != null && B.iv.find((iv) => iv.a <= eA && iv.b >= eA - 1);
    const flB = B.L.filter((x) => x.tipo === 'gran' && /flash/.test(x.g.tipo));
    let pergunta = '';
    if (naMao) {
      const depois = flB.find((x) => +x.g.t >= eA - 0.2);
      pergunta = depois ? `A entrada começou cedo ou a flash veio tarde? ${n1_} se expôs com ${n2_} ainda segurando a granada; a flash de ${n2_} estourou ${n1(+depois.g.t - eA)} s depois do primeiro contato.` : `${n1_} se expôs enquanto ${n2_} segurava ${naMao.txt.split(' com ')[1].replace(' na mão', '')} na mão, e ela não foi usada a tempo.`;
    } else {
      const antes = flB.filter((x) => +x.g.t <= (eA == null ? tRef : eA)).pop();
      if (antes && eA != null) {
        const cegos = ((st.cg && st.cg.get(r)) || []).filter((c) => (antes.g.gid && c.gid ? c.gid === antes.g.gid : Math.abs(+c.t - +antes.g.t) < 0.15 && +c.a === p2) && tmDe(o, c.p) !== tmDe(o, p2));
        const fim = cegos.length ? Math.max(...cegos.map((c) => +c.t + +c.dur)) : null;
        pergunta = fim == null ? `A flash de ${n2_} estourou ${n1(eA - +antes.g.t)} s antes da exposição de ${n1_}, mas não cegou adversários.` : eA <= fim ? `${n1_} entrou com a cegueira ainda valendo: a flash de ${n2_} deixou adversários cegos até ${n1(fim - eA)} s depois do contato.` : `A entrada veio tarde: a cegueira causada pela flash de ${n2_} acabou ${n1(eA - fim)} s antes de ${n1_} aparecer.`;
      }
    }
    // primeira oportunidade do parceiro: vivo, arma de fogo na mão e a até 10 m do primeiro, depois do contato
    let op = null;
    if (eA != null) for (let t = eA; t <= Math.min(b, (mB != null ? mB : b)); t += 0.25) {
      const q1 = quadro(o, p1, t) || quadro(o, p1, Math.min(t, mA || t)); const q2 = quadro(o, p2, t);
      if (!q1 || !q2 || q2[4] <= 0) continue;
      if (metros(st, Math.hypot(q1[1] - q2[1], q1[2] - q2[2])) <= 10 && armaFogo(st, r, p2, t)) { op = t; break; }
    }
    out.push(eA == null ? '' : op != null ? `Primeira oportunidade de ${n2_} participar (vivo, arma de fogo na mão, a até 10 m de ${n1_}): ${op <= eA + 0.01 ? 'já no contato' : `+${n1(op - eA)} s depois do contato`}.` : `${n2_} não esteve a até 10 m de ${n1_} com arma de fogo na mão depois do contato.`);
    if (mA != null) out.push(`${n1_} foi eliminado em ${rel(st, r, mA)}.`);
    return { A, B, a, b, out: out.filter(Boolean), pergunta };
  }
  function blocoDupla(st, s, box) {
    if (s.tipo !== 'kill') return;
    const o = st.idx.get(s.r); const eu = [...st.names].find(([, v]) => v.eu); if (!eu) return;
    const meu = tmDe(o, eu[0]); const vp = pidDe(st, s.v), ap = pidDe(st, s.a);
    let p1 = null, rot = '';
    if (vp != null && tmDe(o, vp) === meu) { p1 = vp; rot = 'morte'; } else if (ap != null && tmDe(o, ap) === meu) { p1 = ap; rot = 'entrada'; }
    if (p1 == null) return;
    const col = [...o.players.keys()].filter((p) => +p !== +p1 && tmDe(o, p) === meu).map((p) => { const q = quadro(o, p, s.t - 0.01), q1 = quadro(o, p1, s.t - 0.01); return { p: +p, d: q && q1 && q[4] > 0 ? metros(st, Math.hypot(q[1] - q1[1], q[2] - q1[2])) : 1e9 }; }).sort((a, b) => a.d - b.d);
    if (!col.length) return;
    const w = el('div', 'rp16-bl');
    w.append(el('div', 'rp15-dh', rot === 'morte' ? '👥 Quem podia agir depois do primeiro contato?' : '👥 Entrada: quem vinha junto?'));
    const sel = el('select', 'dash-select'); sel.setAttribute('aria-label', 'Parceiro da dupla');
    for (const c of col) sel.append(new Option(`${nomeDe(st, c.p)}${c.d < 1e8 ? ` · ${n1(c.d)} m` : ' · sem posição'}`, c.p));
    const ativo = X.dupla && X.dupla.k === st.k && X.dupla.r === s.r && Math.abs(X.dupla.t - s.t) < 0.01;
    if (ativo) sel.value = String(X.dupla.p2);
    const bt = el('button', 'rp15-act', ativo ? 'Sair da visão da dupla' : '👥 Ver a dupla');
    bt.onclick = () => { if (ativo) X.dupla = null; else X.dupla = { k: st.k, r: s.r, t: s.t, p1, p2: +sel.value }; st.render(); window.dispatchEvent(new Event('rp16')); };
    sel.onchange = () => { if (X.dupla) { X.dupla.p2 = +sel.value; st.render(); } };
    const lin = el('div', 'rp15-bts'); lin.append(sel, bt); w.append(lin);
    if (ativo) {
      const D = analiseDupla(st, s.r, p1, X.dupla.p2, s.t);
      if (D.pergunta) w.append(el('p', 'rp16-q', D.pergunta));
      const ul = el('ul', 'td-ul'); for (const t of D.out) { const i = el('li'); i.textContent = t; ul.append(i); } w.append(ul);
      w.append(linhaTempo(st, [{ rot: nomeDe(st, p1), cor: '#F2C35B', marcas: D.A.L, intervalos: D.A.iv }, { rot: nomeDe(st, X.dupla.p2), cor: '#7cc4ff', marcas: D.B.L, intervalos: D.B.iv }], D.a, D.b, (t) => vaiPara(st, t)));
      w.append(el('p', 'rp15-nota', 'Marcas: amarelo = tiro, laranja = dano recebido, azul = acerto, branco = granada lançada, verde = eliminação, ✕ = morte; faixa clara = granada na mão. Toque numa marca para ir ao instante. O programa não verifica linha de visão: se uma parede ou smoke impedia o parceiro de ver o duelo, a "oportunidade" acima não existia.'));
    }
    box.append(w);
  }

  // ================= 4. Lupa do duelo =================
  function lanceDe(st, s) {
    const L = tabela('lances'); if (!L) return null;
    return L.find((l) => +l.partida === +st.k && +l.r === s.r && l.tipo === 'duelo' && l.t_elim !== '' && Math.abs(+l.t_elim - s.t) < 0.06) || null;
  }
  const lado = (eh) => (eh > 0 ? 'à esquerda da mira' : 'à direita da mira');
  const alvoTxt = (eh) => (Math.abs(eh) < 1 ? `adversário na linha da mira (${n1(Math.abs(eh))}°)` : `adversário ${n1(Math.abs(eh))}° ${lado(eh)}`);
  const vert = (ev) => (Math.abs(ev) < 1 ? 'na altura da cabeça' : ev > 0 ? `${n1(Math.abs(ev))}° acima da cabeça` : `${n1(Math.abs(ev))}° abaixo da cabeça`);
  const velTxt = (v) => (v === '' || v == null ? 'velocidade sem dado' : +v <= 0.5 ? `parado (${n1(v)} m/s)` : +v <= 1.8 ? `quase parado (${n1(v)} m/s)` : `em movimento (${n1(v)} m/s)`);
  function blocoLupa(st, s, box) {
    if (s.tipo !== 'kill') return;
    const l = lanceDe(st, s); if (!l) return;
    const Lp = tabela('lupa'); if (!Lp) { box.append(el('p', 'rp15-nota', 'Lupa do duelo: carregando os dados…')); return; }
    const z = Lp.find((x) => x.id === l.id); if (!z) return;
    const w = el('div', 'rp16-bl'); w.append(el('div', 'rp15-dh', '🔍 Lupa do duelo: como estava sua mira antes de o adversário aparecer'));
    const M = [[1, 'Antes de sair', +z.t1, '1 s antes do contato registrado'], [2, 'Contato registrado', +z.t2, bool(z.vis_registrada) ? 'registro de avistamento do jogo (radar do time)' : 'início do contato (sem registro de avistamento)'], [3, 'Seu 1º tiro', num(z.t3), 'weapon_fire da demo']];
    const tb = el('div', 'rp16-lupa');
    for (const [i, rot, t, fonte] of M) {
      const c = el('div', 'rp16-lm');
      const h = el('div', 'rp16-lh'); h.append(el('b', null, `${i} · ${rot}`), el('span', 'rp15-ds', t == null ? 'não houve' : rel(st, s.r, t)));
      if (t != null) { const b = el('button', 'rp15-act2', 'ir'); b.title = 'Ir a este instante'; b.onclick = () => { X.lupa = null; vaiPara(st, t); }; h.append(b); }
      c.append(h);
      if (t != null && z['eh' + i] !== '') {
        const eh = +z['eh' + i];
        c.append(el('span', null, `${alvoTxt(eh).replace(/^a/, 'A')} · mira ${vert(+z['ev' + i])}*`), el('span', 'rp15-nota', `${velTxt(z['vel' + i])} · ${z['arma' + i] || '—'} · ${n1(z['dist' + i])} m · ${fonte}`));
      } else if (t != null) c.append(el('span', 'rp15-nota', 'sem posição de um dos dois neste instante'));
      tb.append(c);
    }
    w.append(tb);
    // leitura curta
    const L = [];
    const eh2 = num(z.eh2), eh3 = num(z.eh3), corr = num(z.correcao), rea = num(z.reacao);
    if (eh2 != null) L.push(Math.abs(eh2) <= 5 ? `Sua mira já estava perto do adversário quando o contato foi registrado (${n1(Math.abs(eh2))}°).` : `Quando o contato foi registrado, o ${alvoTxt(eh2).replace(/^adversário /, 'adversário estava a ')}: foi preciso virar a mira.`);
    if (corr != null && rea != null) L.push(`Do contato ao 1º tiro: ${n1(rea)} s e ${n1(corr)}° de movimento de mira${corr > 15 ? ' — correção grande; reveja onde a mira estava em relação à quina antes de sair' : ''}.`);
    else if (rea != null && rea < 0) L.push(`Você atirou ${n1(-rea)} s antes do registro de avistamento (pré-tiro ou registro atrasado do radar).`);
    if (z.vel3 !== '' && z.vel3 != null) L.push(`No disparo você estava ${velTxt(z.vel3)}${+z.vel3 > 1.8 ? ': atirar andando aumenta a imprecisão' : ''}.`);
    if (eh3 != null) L.push(`No 1º tiro: ${alvoTxt(eh3)}; mira ${vert(+z.ev3)} (altura estimada).`);
    const ul = el('ul', 'td-ul'); for (const t of L) { const i = el('li'); i.textContent = t; ul.append(i); } w.append(ul);
    const bts = el('div', 'rp15-bts');
    const fim = (num(z.t3) != null ? +z.t3 : +z.t2) + 0.6;
    const lento = el('button', 'rp15-act', X.lupa && X.lupa.id === z.id ? '■ Parar câmera lenta' : '▶ Rever abertura em câmera lenta (0,25x)');
    lento.onclick = () => {
      if (X.lupa && X.lupa.id === z.id) { X.lupa = null; st.speed = 1; if (st.selV) st.selV.value = '1'; if (st.setPlay) st.setPlay(false); }
      else { X.lupa = { id: z.id, k: st.k, r: s.r, a: +z.t1 - 0.5, b: fim }; st.speed = 0.25; if (st.selV) st.selV.value = '0.25'; st.t = X.lupa.a; if (st.setPlay) st.setPlay(true); }
      st.render(); window.dispatchEvent(new Event('rp16'));
    };
    bts.append(lento); w.insertBefore(bts, tb);
    w.append(el('p', 'rp15-nota', '* Estimativa. Indeterminado pela demo: a altura exata da cabeça (estimada em pé/agachado) e o instante em que o adversário apareceu na sua tela — o registro de avistamento é do radar do jogo. Velocidade calculada pela posição a cada 62,5 ms.'));
    box.append(w);
  }

  // comparar este duelo com outra jogada parecida (mesmo mapa, lado e posição): abre o cartão do lance na comparação sincronizada
  function blocoComparar(st, s, box) {
    if (s.tipo !== 'kill' || !window.cs11) return;
    const l = lanceDe(st, s); if (!l) return;
    const bts = el('div', 'rp15-bts');
    const b = el('button', 'rp15-act', '⇄ Comparar com outra jogada aqui'); b.title = 'Sugere duelos seus parecidos (mapa, lado, posição) e abre os dois radares sincronizados pelo primeiro contato';
    b.onclick = () => window.cs11.abreComparar({ id: l.id, partida: +l.partida, r: +l.r });
    bts.append(b); box.append(bts);
  }

  // ================= 5. Utilitárias: o que aconteceu depois =================
  const INT = [['travessia', 'Cobrir uma travessia'], ['angulo', 'Cortar a visão de um ângulo'], ['atrasar', 'Atrasar um avanço'], ['outra', 'Outra']];
  function depoisGranada(st, s, box) {
    if (!['flash', 'smoke', 'molotov', 'he'].includes(s.tipo)) return;
    const r = s.r, o = st.idx.get(r); const u = ((st.ut && st.ut.get(r)) || []).find((x) => (s.gid ? x.gid === s.gid : Math.abs(+x.t - s.t) < 0.01 && +x.p === s.p)); if (!u) return;
    const tm = tmDe(o, u.p); const quem = nomeDe(st, u.p); const T0 = +u.t;
    const meus = [...o.players.keys()].filter((p) => tmDe(o, p) === tm), deles = [...o.players.keys()].filter((p) => tmDe(o, p) !== tm);
    const w = el('div', 'rp16-bl'); w.append(el('div', 'rp15-dh', '⏩ O que aconteceu depois'));
    const ul = el('ul', 'td-ul'); const li = (t) => { const i = el('li'); i.textContent = t; ul.append(i); };
    const tir = (st.tiros_ && st.tiros_.get(r)) || [];
    const abriu = (ps, a, b) => tir.filter((x) => ((x.tipo === 'tiro' && ps.includes(+x.p)) || (x.tipo === 'acerto' && (ps.includes(+x.p) || ps.includes(+x.v)))) && +x.t >= a && +x.t <= b).sort((a, b) => +a.t - +b.t)[0];
    if (s.tipo === 'flash') {
      const hits = ((st.cg && st.cg.get(r)) || []).filter((c) => (u.gid && c.gid ? c.gid === u.gid : Math.abs(+c.t - T0) < 0.15 && +c.a === +u.p)).filter((c) => !meus.includes(+c.p) && +c.dur >= 0.5);
      const f = abriu(meus, T0 - 1, T0 + 6);
      if (!hits.length) li('Nenhum adversário ficou cego por 0,5 s ou mais.');
      if (f) {
        const dt = +f.t - T0; const quemA = nomeDe(st, f.p);
        li(`Primeiro aliado a abrir: ${quemA}, ${dt < 0 ? `${n1(-dt)} s antes da flash estourar` : `+${n1(dt)} s depois do estouro`}.`);
        for (const h of hits) { const fim = +h.dur; li(`${nomeDe(st, h.p)} ficou cego até +${n1(fim)} s: ${dt < 0 ? 'a entrada começou antes da flash' : dt <= fim ? `aproveitou a janela (restavam ${n1(fim - dt)} s de cegueira)` : `entrou depois da cegueira (${n1(dt - fim)} s tarde)`}.`); }
      } else li('Nenhum aliado trocou tiro nos 6 s seguintes: a flash não teve entrada para aproveitar.');
      // flash para recuar: colega exposto (tomou dano nos 3 s antes) conseguiu voltar?
      const expostos = [...new Set(tir.filter((x) => x.tipo === 'acerto' && meus.includes(+x.v) && +x.t >= T0 - 3 && +x.t <= T0).map((x) => +x.v))];
      for (const p of expostos) {
        const n = nomeDe(st, p); const morte = morreuAte(o, n, T0 + 5);
        const inim = (t) => { const q = quadro(o, p, t); if (!q) return null; let m = 1e9; for (const d of deles) { const z = quadro(o, d, t); if (z && z[4] > 0) m = Math.min(m, metros(st, Math.hypot(z[1] - q[1], z[2] - q[2]))); } return m < 1e8 ? m : null; };
        const d0 = inim(T0), d1 = inim(T0 + 3);
        li(`Flash para recuar? ${n} tinha tomado dano nos 3 s antes: ${morte != null && morte <= T0 + 5 ? `foi eliminado ${n1(morte - T0)} s depois` : `sobreviveu aos 5 s seguintes${d0 != null && d1 != null ? ` e ${d1 > d0 + 2 ? `se afastou ${n1(d1 - d0)} m do adversário mais próximo` : 'não se afastou do adversário mais próximo'}` : ''}`} (estimativa pela posição).`);
      }
    }
    if (s.tipo === 'smoke') {
      const key = u.gid || `${st.k}|${r}|${u.p}|${T0}`; const it = X.intencao[key] || '';
      const sw = el('div', 'td-chips'); sw.append(el('span', 'td-s', 'Para que era esta smoke?'));
      for (const [v, t] of INT) { const b = el('button', 'qz-op' + (it === v ? ' on' : ''), t); b.onclick = () => { X.intencao[key] = it === v ? '' : v; salva('cs-rp16-int', X.intencao); st.render(); window.dispatchEvent(new Event('rp16')); }; sw.append(b); }
      w.append(sw);
      const raio = 5 / ((st.escala || 4.4) * 0.0254); const dur = +u.dur || 18;
      if (it === 'travessia' || !it) {
        let pr = null;
        for (const p of meus) { for (let t = T0 - 1; t <= T0 + dur; t += 0.25) { const q = quadro(o, p, t); if (q && q[4] > 0 && Math.hypot(q[1] - +u.x, q[2] - +u.y) <= raio) { if (!pr || t < pr.t) pr = { p, t }; break; } } }
        li(pr ? `${nomeDe(st, pr.p)} passou a até 5 m do centro da smoke ${pr.t < T0 + 1 ? `${pr.t < T0 ? 'antes do estouro' : 'no primeiro segundo'}, quando a fumaça ainda abria (referência aproximada: ~1 s para cobrir)` : `+${n1(pr.t - T0)} s depois do estouro, com a cobertura já formada`}.` : 'Nenhum aliado passou a até 5 m do centro enquanto a smoke durou.');
        if (!it) li('Marque a intenção acima para o comentário avaliar no contexto certo.');
      }
      if (it === 'angulo' || it === 'atrasar') {
        const perto = deles.filter((p) => { const q = quadro(o, p, T0); return q && q[4] > 0 && metros(st, Math.hypot(q[1] - +u.x, q[2] - +u.y)) <= 15; });
        const k = o.ev.filter((e) => e.tipo === 'kill' && +e.t >= T0 && +e.t <= T0 + dur);
        li(`${perto.length} adversário(s) a até 15 m da smoke no estouro; ${k.filter((e) => meus.includes(pidDe(st, e.v))).length} morte(s) do seu time e ${k.filter((e) => deles.includes(pidDe(st, e.v))).length} do outro time enquanto ela durou.`);
      }
    }
    if (s.tipo === 'molotov') {
      const dur = +u.dur || 7; const R = 12;
      const alvo = deles.filter((p) => { const q = quadro(o, p, T0); return q && q[4] > 0 && metros(st, Math.hypot(q[1] - +u.x, q[2] - +u.y)) <= R; });
      if (!alvo.length) li(`Nenhum adversário estava a até ${R} m do fogo no estouro.`);
      for (const p of alvo) {
        const d = (t) => { const q = quadro(o, p, t); return q ? metros(st, Math.hypot(q[1] - +u.x, q[2] - +u.y)) : null; };
        const v = (a, b) => { const qa = quadro(o, p, a), qb = quadro(o, p, b); return qa && qb ? metros(st, Math.hypot(qb[1] - qa[1], qb[2] - qa[2])) / (b - a) : null; };
        const antes = v(T0 - 2, T0), dep = v(T0, T0 + 3), d0 = d(T0), d3 = d(T0 + 3); const n = nomeDe(st, p);
        li(`${n}: a ${n1(d0)} m do fogo; velocidade ${antes == null ? '?' : n1(antes)} → ${dep == null ? '?' : n1(dep)} m/s nos 3 s seguintes; ${d3 == null ? 'sem posição depois' : d3 > d0 + 2 ? `se afastou para ${n1(d3)} m: recuou ou mudou de rota` : d3 < d0 - 2 ? 'avançou mesmo assim' : dep != null && dep < 0.8 ? 'parou o avanço' : 'ficou à mesma distância, andando'} (estimativa).`);
      }
      const n = quem; const q0 = quadro(o, u.p, T0), q1 = quadro(o, u.p, T0 + dur);
      const morreu = morreuAte(o, n, T0 + dur);
      li(`Enquanto o fogo durou (~${n1(dur)} s), ${n} ${morreu != null && morreu >= T0 ? `foi eliminado (+${n1(morreu - T0)} s)` : q0 && q1 ? `se moveu ${n1(metros(st, Math.hypot(q1[1] - q0[1], q1[2] - q0[2])))} m${q1[4] < q0[4] ? ` e perdeu ${q0[4] - q1[4]} de vida` : ''}` : 'seguiu vivo'}; ${meus.filter((p) => +p !== +u.p).some((p) => { const a = quadro(o, p, T0 + dur), b = q1; return a && b && a[4] > 0 && metros(st, Math.hypot(a[1] - b[1], a[2] - b[2])) <= 10; }) ? 'um colega chegou a até 10 m dele' : 'nenhum colega chegou a até 10 m dele'}.`);
    }
    if (s.tipo === 'he') {
      const G = (tabela('gran_efeito') || []).find((g) => +g.partida === +st.k && g.tipo === 'he' && (u.gid ? g.gid === u.gid : +g.r === r && Math.abs(+g.t - T0) < 0.006 && g.quem === quem));
      li(G ? `Dano: ${G.dano_ini || 0} em adversários${G.atingidos ? ` (${G.atingidos})` : ''} e ${G.dano_ali || 0} em aliados.` : 'Sem registro de dano único para esta HE.');
    }
    w.append(ul);
    w.append(el('p', 'rp15-nota', 'Leituras por posição e tempo, sem linha de visão: são estimativas. O que vem direto da demo: estouro, cegueira, tiros, danos e eliminações.'));
    box.append(w);
  }

  // ================= aba Estudo =================
  function montaEstudo(pane, st) {
    pane.classList.add('rp16-estudo');
    const sub = el('div', 'rp15-bts');
    const corpo = el('div', 'rp16-corpo');
    const PARTES = [['flash', 'Melhor × pior flash'], ['som', 'Laboratório de som'], ['caderno', 'Caderno de padrões']];
    X.parte = X.parte || 'flash';
    for (const [k, t] of PARTES) { const b = el('button', 'rp15-pill' + (X.parte === k ? ' on' : ''), t); b.onclick = () => { X.parte = k; sub.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); desenha(); }; sub.append(b); }
    pane.append(sub, corpo);
    const desenha = () => { corpo.replaceChildren(); try { ({ flash: parteFlash, som: parteSom, caderno: parteCaderno })[X.parte](corpo, window.rpSt || st); } catch (e) { corpo.append(el('p', 'rp15-nota', 'Não consegui montar esta parte: ' + e.message)); } };
    X.redesenha = desenha;
    window.addEventListener('rp16', () => { if (pane.offsetParent) desenha(); });
    desenha();
  }

  // ---- melhor × pior flash ----
  function parteFlash(box, st) {
    if (!st || !st.idx) { box.append(el('p', 'rp15-nota', 'Carregando a partida…')); return; }
    const eu = [...st.names].find(([, v]) => v.eu); if (!eu) return;
    const G = (tabela('gran_efeito') || []).filter((g) => +g.partida === +st.k && g.tipo === 'flash' && bool(g.eu));
    const F = window.csCmp && window.csCmp.flashes ? window.csCmp.flashes().filter((f) => +f.p === +eu[0]) : [];
    const av = F.map((f) => {
      const E = window.csCmp.efeito(f); const ini = E.hits.filter((h) => !h.ali && h.dur >= 1), ali = E.hits.filter((h) => h.ali && h.p !== f.p && h.dur >= 1);
      const aprov = E.kills.filter((k) => k.cego).length; const cont = E.g && +E.g.contato_cego || 0;
      return { f, E, ini, ali, aprov, nota: 2 * aprov + cont + ini.length - 1.5 * ali.length };
    });
    box.append(el('p', 'rp15-nota', `Suas ${av.length} flashes nesta partida, pelo efeito registrado: adversários cegos por 1 s ou mais, contato com o cego ainda cego, eliminações em quem estava cego (+) e aliados cegos (−).`));
    if (av.length < 2) { box.append(el('p', 'rp15-nota', 'É preciso ter pelo menos duas flashes suas nesta partida para comparar.')); return; }
    const ord = [...av].sort((a, b) => b.nota - a.nota); const mel = ord[0], pio = ord[ord.length - 1];
    const lin = (x, rot) => { const d = el('div', 'rp15-mo'); d.append(el('span', 'rp15-mt', rot), el('span', 'rp15-mx', `R${x.f.r} · ${rel(st, x.f.r, x.f.t)} · ${x.E.g.origem || '?'} → ${x.E.g.destino || '?'}`), el('span', 'rp15-nota', `${x.ini.length} adv. cego(s), ${x.ali.length} aliado(s), ${x.aprov} eliminação(ões) em cego`)); return d; };
    box.append(lin(mel, 'Bem sincronizada'), lin(pio, 'Desperdiçada'));
    const b = el('button', 'rp15-act', 'Ver lado a lado'); b.onclick = () => window.csCmp.abrePar(mel.f.gid, pio.f.gid); box.append(b);
    box.append(el('p', 'rp15-nota', 'A comparação abre com as duas sincronizadas pelo estouro. Para mostrar ao seu amigo, salve o lance (Salvar lance) e coloque numa playlist.'));
  }

  // ---- laboratório de som ----
  const SOM_T = { passo: 'passo', corrida: 'corrida', salto: 'salto', aterrissagem: 'aterrissagem', tiro: 'tiro', recarga: 'recarga', arremesso: 'arremesso de granada', zoom: 'zoom' };
  function sonsDe(st) {
    if (+st.k >= 900) return []; // demos profissionais não têm sons gravados
    let d; try { d = dash.data('sons_' + st.k); } catch (e) { return null; }
    if (!d || d.status !== 'ok') { const c = document.getElementById('sons-carga'); if (c && c.getAttribute('data-source') !== 'sons_' + st.k) c.setAttribute('data-source', 'sons_' + st.k); return d && d.status === 'error' ? [] : null; }
    return d.data;
  }
  function exerciciosSom(st) {
    const S = sonsDe(st); if (!S) return null;
    const eu = [...st.names].find(([, v]) => v.eu); if (!eu) return [];
    const out = []; const vistos = new Set();
    for (const x of S) {
      const r = +x.r, t = +x.t, p = +x.p; if (!SOM_T[x.tipo] || !st.idx.get(r)) continue;
      const o = st.idx.get(r); if (tmDe(o, p) === tmDe(o, eu[0])) continue;
      if (!bool(x.eu_vivo) || +x.dist_m > 30 || +x.dist_m < 4) continue;
      // sem troca de tiro/dano com esse adversário nos 3 s antes (senão a posição já era conhecida)
      const tr = ((st.tiros_ && st.tiros_.get(r)) || []).some((z) => z.tipo === 'acerto' && ((+z.p === p) || (+z.v === p)) && +z.t <= t && +z.t >= t - 3);
      if (tr) continue;
      const ch = `${r}|${p}|${Math.round(t / 6)}`; if (vistos.has(ch)) continue; vistos.add(ch);
      out.push({ r, t, p, x: +x.x, y: +x.y, z: +x.z, lw: +x.lw || 0, eu_lw: +x.eu_lw || 0, tipo: x.tipo, fonte: x.fonte, dist: +x.dist_m });
    }
    // na Nuke, primeiro os de andar diferente do seu (é aí que a pista engana)
    const nuke = st.D && /nuke/.test(st.D.meta.radar);
    return out.sort((a, b) => (nuke ? (b.lw !== b.eu_lw) - (a.lw !== a.eu_lw) : 0) || a.dist - b.dist).slice(0, 12);
  }
  function parteSom(box, st) {
    if (!st || !st.idx) { box.append(el('p', 'rp15-nota', 'Carregando a partida…')); return; }
    const L = exerciciosSom(st);
    if (L == null) { box.append(el('p', 'rp15-nota', 'Carregando os sons desta partida…')); setTimeout(() => window.dispatchEvent(new Event('rp16')), 1200); return; }
    const nuke = /nuke/.test(st.D.meta.radar);
    box.append(el('p', 'rp15-nota', `O replay congela logo depois de um som de adversário, esconde os adversários e pede que você marque de onde veio a pista${nuke ? ' e o andar' : ''}. Responder "informação insuficiente" também conta. ${nuke ? '' : 'O exercício é mais útil na Nuke, onde o andar engana; nesta partida só a posição conta.'}`));
    const ex = X.som;
    if (ex && ex.k === st.k) { painelSom(box, st, ex); return; }
    if (!L.length) { box.append(el('p', 'rp15-nota', 'Nenhum som de adversário entre 4 e 30 m de você, sem troca de tiros antes, nesta partida.')); return; }
    L.forEach((s, i) => {
      const d = el('div', 'rp15-mo');
      d.append(el('span', 'rp15-mt', `R${s.r} · ${rel(st, s.r, s.t)}`), el('span', 'rp15-mx', `Exercício ${i + 1}${nuke && s.lw !== s.eu_lw ? ' · outro andar' : ''}`));
      const b = el('button', 'rp15-act', 'Começar'); b.onclick = () => comecaSom(st, s); d.append(b); box.append(d);
    });
  }
  function comecaSom(st, s) {
    X.som = { k: st.k, ...s, fase: 'marcar', marca: null, andar: null, insuf: false, acao: '' };
    if (st.r !== s.r) st.goto(s.r);
    st.t = s.t + 0.15; if (st.setPlay) st.setPlay(false); st.render(); capturaSom(st); window.dispatchEvent(new Event('rp16'));
  }
  function capturaSom(st) {
    st.svg.select('rect.rp16-cap').remove();
    const ex = X.som; if (!ex || ex.fase !== 'marcar') return;
    st.svg.append('rect').attr('class', 'rp16-cap').attr('x', -50).attr('y', -50).attr('width', 1124).attr('height', 1124).style('fill', 'transparent').style('cursor', 'crosshair')
      .on('click', (ev) => { const [x, y] = d3.pointer(ev, st.svg.node()); ex.marca = { x, y }; ex.insuf = false; desenhaSom(st); window.dispatchEvent(new Event('rp16')); });
  }
  function desenhaSom(st) {
    let g = st.svg.select('g.rp16-som'); if (g.empty()) g = st.svg.append('g').attr('class', 'rp16-som');
    g.selectAll('*').remove();
    const ex = X.som; if (!ex || ex.k !== st.k || st.r !== ex.r) return;
    if (ex.marca) g.append('circle').attr('cx', ex.marca.x).attr('cy', ex.marca.y).attr('r', 14).attr('class', 'rp16-mk');
    if (ex.fase === 'revelado') {
      g.append('circle').attr('cx', ex.x).attr('cy', ex.y).attr('r', 12).attr('class', 'rp16-orig');
      if (ex.marca) g.append('line').attr('x1', ex.marca.x).attr('y1', ex.marca.y).attr('x2', ex.x).attr('y2', ex.y).attr('class', 'rp16-err');
    }
    const rc = st.svg.select('rect.rp16-cap'); if (!rc.empty()) rc.raise();
  }
  function painelSom(box, st, ex) {
    const nuke = /nuke/.test(st.D.meta.radar);
    const w = el('div', 'rp16-bl');
    w.append(el('div', 'rp15-dh', `Laboratório de som · round ${ex.r} · ${rel(st, ex.r, ex.t)}`));
    const fonte = ex.fonte === 'demo' ? 'som emitido nesta posição (evento registrado pela demo)' : 'som reconstruído pelas posições (estimado, não é um evento da demo)';
    if (ex.fase === 'marcar') {
      w.append(el('p', 'td-pq', 'Que informação esse som te dava?'), el('p', 'td-p', `Houve um som de adversário agora. ${nuke ? 'Marque no radar de onde ele veio e o andar.' : 'Marque no radar de onde ele veio.'} Os adversários estão escondidos.`));
      w.append(el('p', 'rp15-nota', 'Sem áudio aqui: o exercício é de leitura do mapa. Para ouvir, alinhe uma gravação sua em Sons do lance.'));
      if (nuke) { const c = el('div', 'td-chips'); c.append(el('span', 'td-s', 'Andar:')); for (const [v, t] of [[0, 'de cima'], [1, 'de baixo']]) { const b = el('button', 'qz-op' + (ex.andar === v ? ' on' : ''), t); b.onclick = () => { ex.andar = v; ex.insuf = false; window.dispatchEvent(new Event('rp16')); }; c.append(b); } w.append(c); }
      const c2 = el('div', 'td-chips'); c2.append(el('span', 'td-s', 'O que você faria?'));
      for (const [v, t] of [['virar', 'Virar a mira'], ['ajuda', 'Pedir ajuda'], ['segurar', 'Continuar segurando']]) { const b = el('button', 'qz-op' + (ex.acao === v ? ' on' : ''), t); b.onclick = () => { ex.acao = v; window.dispatchEvent(new Event('rp16')); }; c2.append(b); }
      w.append(c2);
      const ins = el('button', 'qz-op' + (ex.insuf ? ' on' : ''), 'Informação insuficiente'); ins.onclick = () => { ex.insuf = !ex.insuf; if (ex.insuf) { ex.marca = null; ex.andar = null; } desenhaSom(st); window.dispatchEvent(new Event('rp16')); };
      const ok = el('button', 'qz-next', 'Revelar a origem'); ok.disabled = !(ex.insuf || ex.marca); ok.onclick = () => { ex.fase = 'revelado'; capturaSom(st); st.render(); window.dispatchEvent(new Event('rp16')); };
      const bts = el('div', 'rp15-bts'); bts.append(ins, ok); w.append(bts);
      w.append(el('p', 'rp15-nota', ex.marca ? `Sua marca: ${lugar(st, ex.marca.x, ex.marca.y, ex.andar)}.` : ex.insuf ? 'Você respondeu "informação insuficiente".' : 'Toque no radar para marcar.'));
    } else {
      const ul = el('ul', 'td-ul'); const li = (t) => { const i = el('li'); i.textContent = t; ul.append(i); };
      li(`Origem: ${nomeDe(st, ex.p)}, ${SOM_T[ex.tipo]}, em ${lugar(st, ex.x, ex.y, ex.lw)}${nuke ? `, andar ${ex.lw ? 'de baixo' : 'de cima'}` : ''}, a ${n1(ex.dist)} m de você — ${fonte}.`);
      if (ex.marca) { const e = metros(st, Math.hypot(ex.marca.x - ex.x, ex.marca.y - ex.y)); li(`Sua marca ficou a ${n1(e)} m da origem${e <= 5 ? ' — leitura precisa' : e <= 12 ? ' — direção certa, distância aproximada' : ''}.`); }
      if (nuke && ex.andar != null) li(ex.andar === ex.lw ? 'Andar certo.' : `Andar errado: o som veio do andar ${ex.lw ? 'de baixo' : 'de cima'}.`);
      if (ex.insuf) li(`Você respondeu "informação insuficiente". ${ex.dist > 20 || (nuke && ex.lw !== ex.eu_lw) ? 'Faz sentido: a pista era distante ou de outro andar.' : 'A pista estava perto e no seu andar: dava para tirar uma direção.'}`);
      const outroAndar = nuke && ex.lw !== ex.eu_lw;
      li(`Leitura: ${outroAndar ? 'som de outro andar — virar a mira não ajudaria; vale avisar o time e segurar.' : ex.dist <= 15 ? 'pista forte e perto: virar a mira ou pedir ajuda era justificável.' : ex.dist <= 25 ? 'pista média: vale avisar o time antes de rotacionar.' : 'pista fraca e distante: não justifica uma rotação inteira.'}${ex.acao ? ` Você escolheu: ${({ virar: 'virar a mira', ajuda: 'pedir ajuda', segurar: 'continuar segurando' })[ex.acao]}.` : ''}`);
      w.append(ul);
      w.append(el('p', 'rp15-nota', 'A existência do evento não prova que você ouviu o som nem que daria para localizar o adversário com precisão.'));
      const bts = el('div', 'rp15-bts');
      const b1 = el('button', 'rp15-act2', 'Ver o que aconteceu'); b1.onclick = () => { st.setPlay(true); };
      const b2 = el('button', 'rp15-act2', 'Outro exercício'); b2.onclick = () => { X.som = null; capturaSom(st); desenhaSom(st); st.render(); window.dispatchEvent(new Event('rp16')); };
      bts.append(b1, b2); w.append(bts);
    }
    box.append(w);
  }
  function lugar(st, x, y, lw) {
    let rad = st.D && st.D.meta ? String(st.D.meta.radar) : ''; if (lw === 1 && /nuke/.test(rad)) rad = 'de_nuke_lower'; const L = (window.CS_CALLOUTS || {})[rad] || [];
    let b = null, bd = 1e9; for (const [cx, cy, n] of L) { const d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; b = n; } }
    return b ? String(b).replace('|', ' ') : 'ponto do mapa';
  }

  // ---- caderno de padrões ----
  const TEMAS = [
    ['abertura', 'Minhas aberturas (1º duelo do round)', (l) => !l.antes],
    ['morte_sem', 'Minhas mortes sem troca', (l) => l.resultado === 'morreu' && (window.csTroca ? window.csTroca.semTroca(l) : !l.t_troca)],   // só falta de troca comprovada
    ['com_flash', 'Duelos com flash do time até 2,5 s antes', (l) => flashAntes(l) != null],
    ['segundo', 'Quando fui o segundo (um colega morreu até 5 s antes)', (l) => colegaMorreuAntes(l) != null],
  ];
  function flashAntes(l) { const s = `${l.util_col || ''} | ${l.util_minha || ''}`; const m = [...s.matchAll(/flash de [^|]*? estourou (\d+,\d) s antes/g)].map((x) => +x[1].replace(',', '.')); return m.length && Math.min(...m) <= 2.5 ? Math.min(...m) : null; }
  function colegaMorreuAntes(l) {
    // "antes" lista eliminações do round: "20.9s A → B (arma)"; o colega é do seu time quando B não é o adversário do lance e A é do outro time — aproximação: qualquer morte de quem não é adversário conhecido
    const t0 = +l.t0; const ev = String(l.antes || '').split(' | ').map((x) => { const m = x.match(/^([\d.]+)s (.+?) → (.+?) \(/); return m ? { t: +m[1], a: m[2], v: m[3] } : null; }).filter(Boolean);
    const outros = String(l.outros || '').split(';').map((x) => x.split(':')); const aliado = new Set(outros.filter((x) => x[1] === 'c').map((x) => x[0]));
    const m = ev.filter((e) => aliado.has(e.v) && t0 - e.t <= 5 && t0 >= e.t); return m.length ? m[m.length - 1] : null;
  }
  const OBJ = [
    ['flash', 'Abrir só com uma flash (minha ou do time) até 2,5 s antes', (l) => !l.antes, (l) => flashAntes(l) != null],
    ['troca', 'Morrer perto de um colega (até 10 m) para ter troca', (l) => l.resultado === 'morreu', (l) => l.colega_m !== '' && +l.colega_m <= 10],
    ['parado', 'Estar parado ou quase parado no 1º tiro', (l) => true, (l) => { const z = lupaDe(l.id); return z && z.vel3 !== '' && +z.vel3 <= 1.8; }],
    ['pronto', 'Quando eu for o segundo, chegar com a arma pronta (não granada na mão)', (l) => colegaMorreuAntes(l) != null, (l) => !/flash|smoke|molotov|incendi|granada|he\b/i.test(l.eu_arma || '')],
  ];
  const lupaDe = (id) => (tabela('lupa') || []).find((z) => z.id === id);
  function parteCaderno(box, st) {
    const L0 = tabela('lances'); const P = tabela('partidas'); const RD = tabela('rounds_deb');
    if (!L0 || !P) { box.append(el('p', 'rp15-nota', 'Carregando os lances…')); setTimeout(() => window.dispatchEvent(new Event('rp16')), 1200); return; }
    const C = X.cad = X.cad || { tema: 'abertura', mapa: '', lado: '', compra: '' };
    const mapaDe = (k) => (P.find((p) => +p.partida === +k) || {}).mapa || '';
    const rd = (k, r) => (RD || []).find((x) => +x.partida === +k && +x.r === +r) || {};
    const L = L0.filter((l) => l.tipo === 'duelo').map((l) => ({ ...l, mapa: mapaDe(l.partida), lado: rd(l.partida, l.r).lado || '', compra: rd(l.partida, l.r).compra_meu || '' }));
    const f = el('div', 'rp15-bts');
    const sel = (rot, val, ops, on) => { const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); s.append(new Option(rot, '')); for (const o of ops) s.append(new Option(o[1], o[0])); s.value = val; s.onchange = () => { on(s.value); window.dispatchEvent(new Event('rp16')); }; return s; };
    f.append(sel('Tema', C.tema, TEMAS.map((t) => [t[0], t[1]]), (v) => { C.tema = v || 'abertura'; }),
      sel('Todos os mapas', C.mapa, [...new Set(L.map((l) => l.mapa))].filter(Boolean).sort().map((m) => [m, m]), (v) => { C.mapa = v; }),
      sel('CT e TR', C.lado, [['CT', 'CT'], ['T', 'TR']], (v) => { C.lado = v; }),
      sel('Qualquer compra', C.compra, [['full', 'Compra cheia'], ['force', 'Force'], ['eco', 'Eco'], ['pistol', 'Pistol']], (v) => { C.compra = v; }));
    box.append(f);
    const tema = TEMAS.find((t) => t[0] === C.tema) || TEMAS[0];
    const S = L.filter(tema[2]).filter((l) => (!C.mapa || l.mapa === C.mapa) && (!C.lado || l.lado === C.lado) && (!C.compra || l.compra.startsWith(C.compra)));
    box.append(el('p', 'rp15-nota', `${S.length} lance(s) neste recorte, de ${new Set(S.map((l) => l.partida)).size} partida(s).`));
    // você contra você: comparações dentro do recorte, sempre com a contagem
    const cmp = (rot, a, b) => { const g = (x) => x.filter((l) => l.resultado === 'venceu').length; return `${rot}: ${a.length ? `venceu ${g(a)} de ${a.length}` : 'nenhum caso'} × ${b.length ? `venceu ${g(b)} de ${b.length}` : 'nenhum caso'}`; };
    const ul = el('ul', 'td-ul'); const li = (t) => { const i = el('li'); i.textContent = t; ul.append(i); };
    li(cmp('Com flash do time até 2,5 s antes × sem', S.filter((l) => flashAntes(l) != null), S.filter((l) => flashAntes(l) == null)));
    li(cmp('Com colega a até 10 m × sem', S.filter((l) => l.colega_m !== '' && +l.colega_m <= 10), S.filter((l) => !(l.colega_m !== '' && +l.colega_m <= 10))));
    const todasM = S.filter((l) => l.resultado === 'morreu'), mortes = todasM.filter((l) => (window.csTroca ? window.csTroca.conhecida(l) : true));   // base: troca conhecida
    if (todasM.length) { const tr = mortes.filter((l) => l.t_troca).length, pc = mortes.filter((l) => l.colega_m !== '' && +l.colega_m <= 10); const fora = todasM.length - mortes.length; li(`Mortes trocadas: ${tr} de ${mortes.length} com a troca conhecida; com colega a até 10 m: ${pc.filter((l) => l.t_troca).length} de ${pc.length}.${fora ? ` ${fora} fora da conta (vingada sem par, troca desconhecida ou não se aplica).` : ''}`); }
    box.append(ul);
    if (S.length && S.length < 6) box.append(el('p', 'rp15-nota', `Só ${S.length} exemplo(s): servem para estudo, não para uma conclusão sobre o seu estilo.`));
    // lista para abrir cada lance (começa 3 s antes da decisão)
    const lst = el('div', 'rp15-lst');
    for (const l of S.slice(0, 40)) {
      const d = el('div', 'rp15-mo'); d.append(el('span', 'rp15-mt', `#${l.partida} R${l.r}`), el('span', 'rp15-mx', `${l.mapa} · ${l.lado || '?'} · ${l.lugar || ''} vs ${l.adv || '?'} · ${l.resultado}`));
      const b = el('button', 'rp15-act2', 'Abrir'); b.onclick = () => { const t = Math.max(0, +l.t0 - 3); if (window.rpIrPara) window.rpIrPara(+l.r, t, +l.partida, true); };
      d.append(b); lst.append(d);
    }
    box.append(lst);
    // objetivo para a próxima partida
    box.append(el('div', 'rp15-dh', '🎯 Levar um objetivo para a próxima partida'));
    const objs = carrega('cs-rp16-obj', []);
    const maxK = Math.max(...P.map((p) => +p.partida));
    const c = el('div', 'rp15-bts'); const so = el('select', 'dash-select'); so.setAttribute('aria-label', 'Objetivo'); for (const o of OBJ) so.append(new Option(o[1], o[0]));
    const add = el('button', 'rp15-act', 'Definir objetivo'); add.onclick = () => { const o = carrega('cs-rp16-obj', []); o.push({ id: so.value, desde: maxK, criado: new Date().toISOString().slice(0, 10) }); salva('cs-rp16-obj', o); window.dispatchEvent(new Event('rp16')); };
    c.append(so, add); box.append(c);
    for (const ob of objs) {
      const def = OBJ.find((o) => o[0] === ob.id); if (!def) continue;
      const w = el('div', 'rp16-bl'); w.append(el('b', null, def[1]), el('span', 'rp15-nota', ` definido depois da partida #${ob.desde} (${ob.criado})`));
      const antes = L.filter((l) => +l.partida <= ob.desde && def[2](l)), depois = L.filter((l) => +l.partida > ob.desde && def[2](l));
      const taxa = (x) => (x.length ? `${x.filter(def[3]).length} de ${x.length}` : '—');
      w.append(el('p', 'rp15-nota', `Antes: ${antes.length ? `aplicou em ${taxa(antes)} situações comparáveis` : 'nenhuma situação comparável'}. Depois: ${depois.length ? `aplicou em ${taxa(depois)}` : 'aguardando a próxima partida importada'}.`));
      const ex = depois.find(def[3]);
      if (ex) { const b = el('button', 'rp15-act2', `Ver uma vez em que você aplicou (#${ex.partida} R${ex.r})`); b.onclick = () => window.rpIrPara && window.rpIrPara(+ex.r, Math.max(0, +ex.t0 - 3), +ex.partida, true); w.append(b); }
      const rm = el('button', 'rvoltar', 'remover'); rm.onclick = () => { salva('cs-rp16-obj', carrega('cs-rp16-obj', []).filter((o) => o !== ob && !(o.id === ob.id && o.desde === ob.desde && o.criado === ob.criado))); window.dispatchEvent(new Event('rp16')); }; w.append(rm);
      box.append(w);
    }
  }


  // ---------- ações no próprio replay (todas as disposições): O que você faria? · Ver a dupla · Comparar lances ----------
  function killsDoMeuTime(st, r) {
    const o = st.idx.get(r); if (!o) return [];
    const eu = [...st.names].find(([, v]) => v.eu); if (!eu) return [];
    const meu = tmDe(o, eu[0]);
    return (window.cs15 ? window.cs15.eventos(r) : []).filter((e) => e.tipo === 'kill').filter((e) => { const v = pidDe(st, e.v), a = pidDe(st, e.a); return (v != null && tmDe(o, v) === meu) || (a != null && tmDe(o, a) === meu); });
  }
  function acaoTreino(st) {
    const D = (tabela('decisoes') || []).filter((m) => +m.partida === +st.k);
    if (!D.length || !window.csTreino) return null;
    const ord = [...D].sort((a, b) => (+a.r - +b.r) || (+a.tp - +b.tp));
    const prox = ord.find((m) => +m.r === st.r && +m.tp >= st.t - 2) || ord.find((m) => +m.r > st.r) || ord[0];
    return () => window.csTreino.inicia(prox, ord.filter((m) => m.sel === 'True' || m.sel === true || m === prox));
  }
  function acaoDupla(st) {
    const K = killsDoMeuTime(st, st.r).filter((e) => e.t <= st.t + 0.5);
    const k = K[K.length - 1] || killsDoMeuTime(st, st.r)[0]; if (!k) return null;
    return () => {
      const o = st.idx.get(st.r); const eu = [...st.names].find(([, v]) => v.eu); const meu = tmDe(o, eu[0]);
      const vp = pidDe(st, k.v), ap = pidDe(st, k.a); const p1 = vp != null && tmDe(o, vp) === meu ? vp : ap;
      const col = [...o.players.keys()].filter((p) => +p !== +p1 && tmDe(o, p) === meu).map((p) => { const q = quadro(o, p, k.t - 0.01), q1 = quadro(o, p1, k.t - 0.01); return { p: +p, d: q && q1 && q[4] > 0 ? Math.hypot(q[1] - q1[1], q[2] - q1[2]) : 1e9 }; }).sort((a, b) => a.d - b.d);
      if (!col.length) return;
      X.dupla = { k: st.k, r: st.r, t: k.t, p1: +p1, p2: col[0].p };
      if (window.cs15) window.cs15.seleciona(k);
      st.t = Math.max(0, k.t - 5); st.render(); window.dispatchEvent(new Event('rp16'));
    };
  }
  function acaoCmp(st) {
    if (!window.csCmp || !window.csCmp.flashes) return null;
    const eu = [...st.names].find(([, v]) => v.eu); if (!eu) return null;
    const F = window.csCmp.flashes().filter((f) => +f.p === +eu[0]); if (!F.length) return null;
    const noRound = F.filter((f) => f.r === st.r).sort((a, b) => Math.abs(a.t - st.t) - Math.abs(b.t - st.t));
    const f = noRound[0] || F.sort((a, b) => Math.abs(a.r - st.r) - Math.abs(b.r - st.r))[0];
    return () => window.csCmp.abre({ r: f.r, t: f.t, p: f.p, gid: f.gid });
  }
  function barraAcoes(st) {
    if (!st.mapBox) return;
    let b = st.mapBox.querySelector('.rp16-acoes');
    if (!b) {
      b = el('div', 'rp16-acoes'); b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Estudar este lance');
      const mk = (txt, tit, fn) => { const i = txt.indexOf(' '); const x = el('button', 'rp16-ab'); x.append(txt.slice(0, i), el('span', 'rp16-abt', txt.slice(i))); x.setAttribute('aria-label', txt.slice(i + 1)); x.title = tit; x.onclick = (ev) => { ev.stopPropagation(); const f = fn(window.rpSt || st); if (f) f(); }; b.append(x); return x; };
      b.tr = mk('🧠 O que você faria?', 'Treinar uma decisão desta partida: o replay para antes da escolha', acaoTreino);
      b.du = mk('👥 Ver a dupla', 'Destacar você e o colega mais perto no último duelo do seu time neste round', acaoDupla);
      b.cm = mk('⇄ Comparar lances', 'Comparar sua flash mais próxima deste instante com outra tentativa parecida', acaoCmp);
      st.mapBox.append(b);
      b.cap = el('div', 'rp16-captxt'); b.cap.hidden = true; st.mapBox.append(b.cap);
    }
    const k = `${st.k}|${st.r}|${Math.floor(st.t)}`;
    if (b.k !== k) { b.k = k; b.tr.disabled = !acaoTreino(st); b.du.disabled = !acaoDupla(st); b.cm.disabled = !acaoCmp(st); }
    const oculto = st.root.classList.contains('td13-oculto') || (X.som && X.som.fase === 'marcar');
    b.hidden = !!oculto;
    // legenda curta da dupla sobre o mapa (útil na paisagem, onde o painel lateral fica fechado)
    const D = X.dupla && X.dupla.k === st.k && X.dupla.r === st.r ? X.dupla : null;
    if (D) {
      const ck = `${D.p1}|${D.p2}|${D.t}`;
      if (b.cap.k !== ck) {
        b.cap.k = ck; b.cap.replaceChildren();
        const A = analiseDupla(st, D.r, D.p1, D.p2, D.t);
        b.cap.append(el('b', null, `👥 ${nomeDe(st, D.p1)} + ${nomeDe(st, D.p2)}`), el('span', null, A.pergunta || A.out.find((t) => /oportunidade|não esteve/.test(t)) || A.out[0] || ''));
        const x = el('button', 'rp16-capx', '✕'); x.setAttribute('aria-label', 'Sair da visão da dupla'); x.onclick = (ev) => { ev.stopPropagation(); X.dupla = null; st.render(); window.dispatchEvent(new Event('rp16')); };
        b.cap.append(x);
      }
      b.cap.hidden = oculto;
    } else { b.cap.hidden = true; b.cap.k = null; }
  }

  // ---------- registro nos ganchos da onda 15 ----------
  window.rp15Extras = (window.rp15Extras || []).concat([blocoComparar, blocoDupla, blocoLupa, depoisGranada]);
  window.rp15Abas = (window.rp15Abas || []).filter((a) => a.k !== 'estudo').concat([{ k: 'estudo', t: 'Estudo', monta: montaEstudo }]);
  const ant = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (ant) ant(st, o, T);
    try {
      // dupla: só os dois ficam em destaque no radar e nas fichas
      const D = X.dupla && X.dupla.k === st.k && X.dupla.r === st.r ? X.dupla : null;
      st.gPl.selectAll('g.pl').style('opacity', (d) => (D && d && ![D.p1, D.p2].includes(+d.p) ? 0.22 : null));
      for (const [p, c] of st.cards || []) { c.c.classList.toggle('rp16-dupla', !!D && [D.p1, D.p2].includes(+p)); c.c.classList.toggle('rp16-apaga', !!D && ![D.p1, D.p2].includes(+p)); }
      let gl = st.svg.select('g.rp16-par'); if (gl.empty()) gl = st.svg.append('g').attr('class', 'rp16-par');
      const q1 = D && quadro(o, D.p1, T), q2 = D && quadro(o, D.p2, T);
      const dados = q1 && q2 && q1[4] > 0 && q2[4] > 0 ? [{ a: q1, b: q2, d: metros(st, Math.hypot(q1[1] - q2[1], q1[2] - q2[2])) }] : [];
      gl.selectAll('line').data(dados).join('line').attr('x1', (d) => d.a[1]).attr('y1', (d) => d.a[2]).attr('x2', (d) => d.b[1]).attr('y2', (d) => d.b[2]);
      gl.selectAll('text').data(dados).join('text').attr('x', (d) => (d.a[1] + d.b[1]) / 2).attr('y', (d) => (d.a[2] + d.b[2]) / 2 - 8).attr('text-anchor', 'middle').text((d) => `${n1(d.d)} m`);
      // lupa: laço em câmera lenta
      if (X.lupa && X.lupa.k === st.k && X.lupa.r === st.r && T >= X.lupa.b) st.t = X.lupa.a;
      // laboratório de som: adversários escondidos até a revelação
      const S = X.som && X.som.k === st.k && X.som.r === st.r ? X.som : null;
      if (S && S.fase === 'marcar') {
        const eu = [...st.names].find(([, v]) => v.eu); const meu = eu ? tmDe(o, eu[0]) : null;
        st.gPl.selectAll('g.pl').style('display', (d) => (d && tmDe(o, d.p) !== meu ? 'none' : null));
        st.root.classList.add('rp16-som-on');
        if (st.t > S.t + 0.15) { st.t = S.t + 0.15; if (st.setPlay) st.setPlay(false); }
      } else if (st.root.classList.contains('rp16-som-on')) { st.root.classList.remove('rp16-som-on'); if (!st.root.classList.contains('td13-oculto')) st.gPl.selectAll('g.pl').style('display', null); }
      if (S || st.svg.select('g.rp16-som').size()) desenhaSom(st);
      barraAcoes(st);
    } catch (e) { if (window.console) console.warn('onda16', e); }
  };
  window.addEventListener('rp16', () => { if (window.cs15) window.cs15.redesenha(); });
  window.csEstudo = { X, analiseDupla, exerciciosSom, comecaSom, flashAntes, colegaMorreuAntes };
})();
