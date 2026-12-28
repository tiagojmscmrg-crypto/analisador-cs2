// onda 11: fechar o ciclo do lance
// entrega 2: replay → prancheta do lance (jogada real x alternativa), comparação sincronizada entre dois lances,
//            biblioteca de lances com favorito, tags e nota
// entrega 3: "O que dava para saber?" (registro de avistamento do jogo, som, colega), exercício no replay,
//            treino local (setpos/setang), placar com leituras e ocorrências clicáveis, meta ligada à revisão
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at || {}) e.setAttribute(k, at[k]); return e; };
  const num = (v) => (v === '' || v == null || (typeof v === 'number' && isNaN(v)) ? null : +v);
  const n1 = (v, d = 1) => (v == null || isNaN(v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const relogio = (t, k, r) => (k != null && window.csRelogio ? window.csRelogio(k, r, t).txt : `${mmss(115 - t)} no relógio`);
  const bool = (v) => String(v).toLowerCase() === 'true';
  const pp = (d) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${n1(Math.abs(d), 1)} p.p.`;
  const carrega = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const tabela = (n) => { const d = dash.data(n); return d && d.status === 'ok' ? d.data : null; };
  const UI = () => window.csLanceUI || {};
  const LC = () => window.csLance || {};
  const RAD = () => window.CS_RADAR_FB || {};
  const VB = { de_dust2: [30, 0, 966, 1024], de_inferno: [46, 43, 949, 928], de_mirage: [84, 133, 883, 762], de_cache: [7, 152, 982, 747], de_nuke: [39, 256, 985, 537], de_nuke_lower: [39, 256, 985, 537], de_ancient: [104, 53, 792, 906], de_anubis: [132, 4, 776, 1004] };
  const MAPA_NOME = { de_dust2: 'Dust2', de_mirage: 'Mirage', de_inferno: 'Inferno', de_nuke: 'Nuke', de_ancient: 'Ancient', de_anubis: 'Anubis', de_cache: 'Cache' };
  const copiar = (txt, bt) => { const ok = () => { const o = bt.textContent; bt.textContent = 'Copiado ✓'; setTimeout(() => { bt.textContent = o; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(ok, () => {}); else { const ta = el('textarea'); ta.value = txt; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); ok(); } };

  // ---------- dados por lance ----------
  const C11 = { vis: null, traj: null };
  function visDe(id) {
    const V = tabela('lances_vis'); if (!V) return null;
    if (!C11.vis || C11.vis.src !== V) { const m = new Map(); for (const r of V) m.set(r.id, r); C11.vis = { src: V, m }; }
    const r = C11.vis.m.get(id); if (!r) return null;
    const o = { ...r }; for (const c of ['t_vi_eu', 't_vi_adv', 'col_ult', 'jan_ini', 'jan_fim', 'mira_err', 'tiros_antes', 'eu_wx', 'eu_wy', 'eu_wz', 'eu_pitch', 'eu_wyaw', 'adv_wx', 'adv_wy', 'adv_wz', 'adv_pitch', 'adv_wyaw']) o[c] = num(r[c]);
    const iv = (s) => String(s || '').split(';').filter(Boolean).map((x) => x.split('-').length === 2 ? x.split('-').map(Number) : (() => { const m = x.match(/^(-?[\d.]+)-(-?[\d.]+)$/); return m ? [+m[1], +m[2]] : null; })()).filter(Boolean);
    o.eu_iv = iv(r.eu_ve); o.adv_iv = iv(r.adv_ve); o.col_iv = iv(r.col_ve);
    if (r.som) { const [t, tipo, d, f] = String(r.som).split('|'); o.som_t = +t; o.som_tipo = tipo; o.som_d = +d; o.som_f = f; }
    return o;
  }
  function trajDe(id) {
    const T = tabela('lances_traj'); if (!T) return null;
    if (!C11.traj || C11.traj.src !== T) { const m = new Map(); for (const r of T) m.set(r.id, r); C11.traj = { src: T, m }; }
    const r = C11.traj.m.get(id); if (!r) return null;
    const jog = String(r.tr).split(' #').map((s) => { const [n, lado, pts] = s.split('|'); return { n, lado, pts: String(pts || '').split(';').filter(Boolean).map((q) => q.split(',').map(Number)) }; });
    return { ref: r.ref, t_ref: +r.t_ref, jog };
  }
  // carregador sob demanda (as trajetórias só baixam quando a comparação é aberta)
  const carga = el('div'); carga.hidden = true; carga.setAttribute('data-draw', 'lc11-carga'); carga.setAttribute('data-source', 'lances_vis');
  (document.querySelector('.cs') || document.body).append(carga);
  const precisa = (n) => { const s = new Set(String(carga.getAttribute('data-source') || '').split(' ').filter(Boolean)); if (!s.has(n)) { s.add(n); carga.setAttribute('data-source', [...s].join(' ')); } };
  dash.draw('lc11-carga', () => { document.querySelectorAll('.lc-card').forEach((c) => { const p = c.querySelector('.lc11-painel'); if (p && p.dataset.aba) abrePainel(c, p.dataset.aba, true); }); });

  // ================= extensões do cartão do lance =================
  const LS_BIB = 'cs-biblioteca-v1';
  const bib = () => carrega(LS_BIB, {});
  function estendeCartao(c) {
    if (c.querySelector('.lc11-ext')) return;
    const l = UI().lancePorId && UI().lancePorId(c.dataset.id); if (!l) return;
    const ext = el('div', 'lc11-ext');
    if (l.t0 < 0) ext.append(el('p', 'note lc11-aviso', 'Dados incompletos: este lance foi registrado com tempo negativo (depois do fim do round anterior, antes do congelamento). Não há trajetória nem curva de chance para ele; o relógio mostrado não vale.'));
    const b = bib()[l.id] || {};
    const fav = el('button', 'lc11-fav' + (b.fav ? ' on' : ''), b.fav ? '★ Favorito' : '☆ Favoritar'); fav.setAttribute('aria-pressed', String(!!b.fav));
    fav.onclick = () => { const B = bib(); B[l.id] = { ...(B[l.id] || {}), fav: !(B[l.id] || {}).fav, em: Date.now() }; salva(LS_BIB, B); fav.classList.toggle('on'); fav.textContent = B[l.id].fav ? '★ Favorito' : '☆ Favoritar'; fav.setAttribute('aria-pressed', String(B[l.id].fav)); dash.draw('bl-biblioteca'); };
    const abas = [['saber', 'O que dava para saber?'], ['comparar', 'Comparar com outro lance'], ['treino', 'Treinar esta posição'], ['nota', 'Nota e tags']];
    const seg = el('div', 'lc11-abas'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Mais sobre este lance');
    seg.append(fav);
    for (const [k, t] of abas) { if (l.tipo !== 'duelo' && (k === 'saber' || k === 'comparar' || k === 'treino')) continue; const bt = el('button', 'db-mc-ver', t); bt.dataset.k = k; bt.onclick = () => abrePainel(c, k); seg.append(bt); }
    const bp = el('button', 'db-mc-ver', '✎ Levar à prancheta'); bp.onclick = () => pranchetaDoLance(l, l.t0); seg.append(bp);
    const painel = el('div', 'lc11-painel'); painel.hidden = true;
    ext.append(seg, painel); c.append(ext);
    if (C11.abrir && C11.abrir.id === l.id) { abrePainel(c, C11.abrir.k); C11.abrir = null; }
  }
  function abrePainel(c, k, recarga) {
    const p = c.querySelector('.lc11-painel'); const l = UI().lancePorId(c.dataset.id); if (!p || !l) return;
    if (!recarga && p.dataset.aba === k && !p.hidden) { p.hidden = true; p.dataset.aba = ''; marca(c, ''); return; }
    p.hidden = false; p.dataset.aba = k; p.replaceChildren(); marca(c, k);
    if (C11.anim) { cancelAnimationFrame(C11.anim.raf); C11.anim = null; }
    ({ saber: painelSaber, comparar: painelComparar, treino: painelTreino, nota: painelNota })[k](p, l);
  }
  const marca = (c, k) => c.querySelectorAll('.lc11-abas [data-k]').forEach((b) => { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-pressed', String(b.dataset.k === k)); });
  new MutationObserver(() => { document.querySelectorAll('.lc-card').forEach(estendeCartao); estendeBarra(); }).observe(document.querySelector('.cs') || document.body, { childList: true, subtree: true });

  // ---------- "O que dava para saber?" ----------
  function andarNuke(z) { return z == null ? '' : z < -495 ? 'andar de baixo' : 'andar de cima'; }
  function painelSaber(p, l) {
    precisa('lances_vis');
    const v = visDe(l.id);
    if (!v) { p.append(el('p', 'note', tabela('lances_vis') ? 'Este lance não tem o registro de avistamento (a demo dele não foi processada).' : 'Carregando o registro de avistamento…')); return; }
    const ref = l.t_tiro1 != null ? l.t_tiro1 : l.t_dano1 != null ? l.t_dano1 : l.t0;
    const fim = (l.t_elim != null ? l.t_elim : l.t_fim) + 0.6;
    if (l.t0 < 0) p.append(el('p', 'note', 'Lance fora do tempo normal do round: o registro de avistamento existe, mas som e contexto do round podem faltar.'));
    const ini = Math.max(v.jan_ini, ref - 8);
    const W = 640, Lw = 168, rowH = 22, linhas = [
      { rot: 'Você avistou ' + l.adv, iv: v.eu_iv, cor: '#F2C35B', tipo: 'Registro do jogo' },
      { rot: 'Colega avistou ' + l.adv, iv: v.col_iv, cor: '#5aa9f5', tipo: 'Registro do jogo' },
      { rot: l.adv + ' avistou você', iv: v.adv_iv, cor: '#ff6b7a', tipo: 'Registro do jogo' },
      { rot: 'Som de ' + l.adv, som: true, cor: '#c084fc' },
      { rot: 'Só na visão completa', iv: complemento([...v.eu_iv, ...v.col_iv], ini, l.t_elim != null ? l.t_elim : fim), cor: '#55606b' },
    ];
    const H = linhas.length * rowH + 58;
    const x = d3.scaleLinear().domain([ini, fim]).range([Lw, W - 8]);
    const s = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lc11-tl', role: 'img', 'aria-label': 'Faixas do que cada um sabia antes do duelo' });
    linhas.forEach((ln, i) => {
      const y = 6 + i * rowH;
      const t = sv('text', { x: Lw - 8, y: y + 13, 'text-anchor': 'end', class: 'lc11-tl-r' }); t.textContent = ln.rot; s.append(t);
      s.append(sv('rect', { x: Lw, y: y + 3, width: W - 8 - Lw, height: rowH - 8, fill: '#1D2630', rx: 3 }));
      if (ln.iv) for (const [a, b] of ln.iv) { const a2 = Math.max(a, ini), b2 = Math.min(b, fim); if (b2 <= a2) continue; s.append(sv('rect', { x: x(a2), y: y + 3, width: Math.max(2, x(b2) - x(a2)), height: rowH - 8, fill: ln.cor, rx: 2 })); }
      if (ln.som) {
        if (v.som_t != null && v.som_t >= ini) { s.append(sv('circle', { cx: x(v.som_t), cy: y + rowH / 2 - 1, r: 5, fill: ln.cor })); const dir = x(v.som_t) > W - 150; const tt = sv('text', { x: x(v.som_t) + (dir ? -8 : 8), y: y + 14, class: 'lc11-tl-s', 'text-anchor': dir ? 'end' : 'start' }); tt.textContent = `${v.som_tipo} a ${n1(v.som_d, 0)} m${v.som_f === 'estimado' ? ' (estimado)' : ''}`; s.append(tt); }
        else { const tt = sv('text', { x: Lw + 8, y: y + 14, class: 'lc11-tl-s' }); tt.textContent = 'sem registro disponível a até 30 m'; s.append(tt); }
      }
    });
    const yB = 6 + linhas.length * rowH;
    let iM = 0;
    for (const [rot, t, cor] of [['1º tiro', l.t_tiro1, '#E6EDF3'], ['1º dano', l.t_dano1, '#ffb4a8'], ['eliminação', l.t_elim, '#ff6b7a']]) {
      if (t == null || t < ini || t > fim) continue;
      const yy = yB + 12 + 11 * iM++;   // rótulos em degraus para não se sobreporem
      s.append(sv('line', { x1: x(t), x2: x(t), y1: 2, y2: yy - 9, stroke: cor, 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }));
      const tt = sv('text', { x: x(t), y: yy, 'text-anchor': x(t) > W - 60 ? 'end' : 'middle', class: 'lc11-tl-s', fill: cor }); tt.textContent = `${rot} ${n1(t, 2)} s`; s.append(tt);
    }
    const eixo = sv('text', { x: Lw, y: yB + 48, class: 'lc11-tl-s' }); eixo.textContent = `${n1(ini, 1)} s de round`; s.append(eixo);
    const eixo2 = sv('text', { x: W - 8, y: yB + 48, 'text-anchor': 'end', class: 'lc11-tl-s' }); eixo2.textContent = `${n1(fim, 1)} s`; s.append(eixo2);
    p.append(s);
    // leitura com rótulos precisos
    const ul = el('ul', 'lc11-lst');
    const li = (tag, txt) => { const i = el('li'); i.append(el('span', 'lc-tag ' + (tag === 'f' ? 'lc-t-f' : 'lc-t-e'), tag === 'f' ? 'Registrado' : 'Estimativa'), document.createTextNode(txt)); ul.append(i); };
    const ms = (a, b) => Math.round(1000 * (b - a));
    if (v.t_vi_eu != null && l.quem_tiro1 === 'eu') {
      const d = ms(v.t_vi_eu, l.t_tiro1);
      li('f', d >= 0 ? `${d} ms entre o registro de você avistar ${l.adv} e o seu 1º tiro.` : `Seu 1º tiro saiu ${-d} ms antes do registro de avistamento: tiro antecipado (pré-fire), através de smoke ou de parede.`);
    } else if (v.t_vi_eu != null) li('f', `Você avistou ${l.adv} aos ${n1(v.t_vi_eu, 2)} s; o 1º tiro foi dele.`);
    else li('f', `Não há registro de você avistar ${l.adv} neste confronto.`);
    if (v.t_vi_adv != null && l.quem_tiro1 === 'adv') { const d = ms(v.t_vi_adv, l.t_tiro1); li('f', d >= 0 ? `${d} ms entre ${l.adv} te avistar e o 1º tiro dele.` : `O 1º tiro de ${l.adv} saiu ${-d} ms antes do registro de ele te avistar (tiro antecipado, através de smoke ou de parede).`); }
    else if (v.t_vi_adv != null) li('f', `${l.adv} te avistou aos ${n1(v.t_vi_adv, 2)} s.`);
    if (v.t_vi_eu != null && v.t_vi_adv != null) { const d = ms(v.t_vi_adv, v.t_vi_eu); li('f', d > 0 ? `${l.adv} te avistou ${d} ms antes de você o avistar.` : d < 0 ? `Você avistou ${l.adv} ${-d} ms antes de ele te avistar.` : 'Os dois se avistaram no mesmo registro.'); }
    if (v.col_ult != null) li('f', `Último registro de colega com ${l.adv} no radar: ${v.col_quem} aos ${n1(v.col_ult, 2)} s (${n1(ref - v.col_ult, 1)} s antes do 1º tiro). Isso não comprova que ele avisou: a voz não está na demo.`);
    else li('f', `Nenhum colega teve ${l.adv} no radar antes de você nos 8 s anteriores.`);
    const pistas = [v.t_vi_eu, v.col_ult, v.som_t].filter((t) => t != null && t <= ref);
    li('f', pistas.length ? `Tempo desde a última pista até o 1º tiro: ${n1(ref - Math.max(...pistas), 2)} s.` : 'Nenhuma pista registrada (visual, colega ou som) antes do 1º tiro.');
    if (v.tiros_antes) li('f', `Você já vinha atirando: ${v.tiros_antes} tiro${v.tiros_antes > 1 ? 's' : ''} no 1 s antes de avistar (rajada em andamento).`);
    if (v.mira_err != null) li('e', `No 1º tiro sua mira estava a ${n1(v.mira_err, 1)}° da cabeça de ${l.adv} (cabeça estimada a 64 unidades acima dos pés; não considera agachar).`);
    if (l.radar === 'de_nuke') { const dz = Math.abs(v.eu_wz - v.adv_wz); const a1 = andarNuke(v.eu_wz), a2 = andarNuke(v.adv_wz);
      li('f', `Altura: você em Z ${Math.round(v.eu_wz)} (${a1}), ${l.adv} em Z ${Math.round(v.adv_wz)} (${a2}); diferença de ${n1(dz * 0.0254, 1)} m.${a1 !== a2 ? ' Andares diferentes: o radar 2D desenha os dois no mesmo plano.' : dz >= 150 ? ' Mesmo andar, mas em níveis diferentes (rampa, plataforma ou passarela).' : ''}`); }
    p.append(ul);
    p.append(el('p', 'note', 'Fonte: a marcação do próprio jogo de quem tem cada inimigo no radar (a mesma que acende o ponto no minimapa), lida a cada 2 ticks (31 ms); o jogo atualiza essa marcação com um pequeno atraso próprio. Tiros e danos têm resolução de 1 tick (16 ms). É um registro de linha de visão do jogo, não da percepção de quem joga. Serve para estudar a jogada, não para classificar ninguém.'));
    const bx = el('button', 'qz-next', '▶ Exercício no replay: o que você sabia?');
    bx.onclick = () => iniciaExercicio(l);
    p.append(bx);
  }
  function complemento(iv, a, b) {
    const s = iv.map(([x, y]) => [Math.max(a, x), Math.min(b, y)]).filter(([x, y]) => y > x).sort((p, q) => p[0] - q[0]);
    const out = []; let cur = a;
    for (const [x, y] of s) { if (x > cur) out.push([cur, x]); cur = Math.max(cur, y); }
    if (cur < b) out.push([cur, b]);
    return out;
  }

  // ---------- exercício no replay ----------
  function iniciaExercicio(l) {
    const v = visDe(l.id); if (!v) return;
    const ref = l.t_tiro1 != null ? l.t_tiro1 : l.t0;
    UI().abreReplay(l, 'eu', Math.max(0, ref - 4));
    window.csLance.exercicio = { id: l.id, k: l.partida, r: l.r, ref, fase: 'pergunta', marcadas: new Set() };
    estendeBarra(true);
  }
  const antRender = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (antRender) antRender(st, o, T);
    try {
      const ex = window.csLance && window.csLance.exercicio;
      const vale = ex && st && +st.k === +ex.k && +st.r === +ex.r;
      if (vale && ex.fase === 'pergunta') {
        const l = UI().lancePorId(ex.id);
        const tm = (p) => { const a = o && o.players.get(+p); return a && a.length ? a[0][5] : null; };
        const meu = tm(l.eu_p);
        st.root.classList.add('rp7-oculto', meu === 3 ? 'rp7-ct' : 'rp7-tr');
        st.gPl.selectAll('g.pl').style('display', (d) => (d && tm(d.p) !== meu ? 'none' : null));
        for (const [p, c] of st.cards || []) c.c.style.visibility = tm(p) === meu ? '' : 'hidden';
        if (st.gShot) st.gShot.style('display', 'none'); if (st.gDmg) st.gDmg.style('display', 'none');
        if (T > ex.ref) { st.t = ex.ref; if (st.play && st.setPlay) st.setPlay(false); }
        C11.exAplicado = true;
      } else if (C11.exAplicado) {
        C11.exAplicado = false;
        st.root.classList.remove('rp7-oculto', 'rp7-ct', 'rp7-tr');
        if (st.gShot) st.gShot.style('display', null); if (st.gDmg) st.gDmg.style('display', null);
        st.gPl.selectAll('g.pl').style('display', null); for (const [, c] of st.cards || []) c.c.style.visibility = '';
        if (st.render) setTimeout(() => st.render(), 0);
      }
    } catch (e) { /* o replay segue */ }
  };

  // ---------- barra do lance no replay: prancheta e exercício ----------
  function estendeBarra(forca) {
    const bp = document.querySelector('.lc-pers'); if (!bp || bp.hidden) return;
    const a = window.csLance && window.csLance.ativo; if (!a) return;
    const l = UI().lancePorId(a.id); if (!l) return;
    if (!bp.querySelector('.lc11-pr')) {
      const b = el('button', 'rp2-btn lc11-pr', '✎ Levar este instante à prancheta');
      b.onclick = () => { const st = window.rpSt; pranchetaDoLance(l, st ? st.t : l.t0, st); };
      bp.append(b);
    }
    const ex = window.csLance.exercicio;
    let q = bp.querySelector('.lc11-ex');
    if (!ex || ex.id !== l.id) { if (q) q.remove(); return; }
    if (q && !forca && q.dataset.fase === ex.fase) return;
    if (q) q.remove();
    q = el('div', 'lc11-ex'); q.dataset.fase = ex.fase;
    const v = visDe(l.id);
    if (ex.fase === 'pergunta') {
      q.append(el('b', null, `Exercício: até o 1º tiro (${n1(ex.ref, 2)} s), que informação você tinha sobre ${l.adv}?`));
      q.append(el('div', 'lc11-ex-s', 'O adversário, os tiros e o resto do round ficam escondidos; o replay para no 1º tiro. Marque tudo o que se aplica.'));
      const ops = el('div', 'so-ops');
      for (const [k, t] of [['vis', 'Eu já tinha visto'], ['col', 'Um colega tinha visto'], ['som', 'Ouvi um som dele'], ['nada', 'Nenhuma informação']]) {
        const b = el('button', 'qz-op' + (ex.marcadas.has(k) ? ' on' : ''), t); b.setAttribute('aria-pressed', String(ex.marcadas.has(k)));
        b.onclick = () => { if (ex.marcadas.has(k)) ex.marcadas.delete(k); else { if (k === 'nada') ex.marcadas.clear(); else ex.marcadas.delete('nada'); ex.marcadas.add(k); } estendeBarra(true); };
        ops.append(b);
      }
      const rv = el('button', 'qz-next', 'Revelar'); rv.onclick = () => { ex.fase = 'resposta'; estendeBarra(true); const st = window.rpSt; if (st && st.render) st.render(); };
      q.append(ops, rv);
    } else {
      const real = { vis: v && v.t_vi_eu != null && v.t_vi_eu <= ex.ref, col: v && v.col_ult != null && v.col_ult <= ex.ref, som: v && v.som_t != null && v.som_t <= ex.ref };
      real.nada = !real.vis && !real.col && !real.som;
      const nome = { vis: 'visão própria', col: 'colega com ele no radar', som: 'som dele a até 30 m', nada: 'nenhuma pista' };
      const linhas = Object.keys(nome).map((k) => `${nome[k]}: ${real[k] ? 'havia' : 'não havia'}${ex.marcadas.has(k) === real[k] ? ' ✓' : ' ✗'}`);
      q.append(el('b', null, 'Revelado.'), el('div', 'lc11-ex-s', linhas.join(' · ') + '. "Colega com ele no radar" não comprova que houve aviso.'));
      const fim = el('button', 'rp2-btn', 'Encerrar exercício'); fim.onclick = () => { window.csLance.exercicio = null; estendeBarra(true); const st = window.rpSt; if (st && st.render) st.render(); };
      q.append(fim);
      const h = carrega('cs-exercicio-saber-v1', []); h.push({ id: l.id, em: Date.now(), certo: Object.keys(nome).every((k) => ex.marcadas.has(k) === real[k]) }); salva('cs-exercicio-saber-v1', h.slice(-500));
    }
    bp.append(q);
  }

  // ---------- comparar com outro lance ----------
  function painelComparar(p, l) {
    precisa('lances_traj'); precisa('lances_vis');
    const todos = (UI().lancesDe(null) || []).filter((x) => x.tipo === 'duelo' && x.adv && x.radar === l.radar && x.id !== l.id);
    const RD = tabela('rounds_deb') || [];
    const lado = (x) => { const r = RD.find((q) => +q.partida === x.partida && +q.r === x.r); return r ? r.lado : ''; };
    const meuLado = lado(l);
    const F = C11.cmpFiltro || (C11.cmpFiltro = { lado: true, lugar: false, resultado: false });
    const ctl = el('div', 'lc11-cmpf');
    for (const [k, t] of [['lado', `Mesmo lado (${meuLado})`], ['lugar', `Mesma posição (${l.lugar || '—'})`], ['resultado', 'Mesmo resultado']]) {
      const lb = el('label', 'so-chk'); const c = el('input'); c.type = 'checkbox'; c.checked = F[k]; c.onchange = () => { F[k] = c.checked; abrePainel(p.closest('.lc-card'), 'comparar', true); }; lb.append(c, document.createTextNode(' ' + t)); ctl.append(lb);
    }
    p.append(ctl);
    const cand = todos.filter((x) => (!F.lado || lado(x) === meuLado) && (!F.lugar || x.lugar === l.lugar) && (!F.resultado || x.resultado === l.resultado))
      .map((x) => ({ x, d: Math.hypot(x.eu_x - l.eu_x, x.eu_y - l.eu_y) })).sort((a, b) => a.d - b.d).slice(0, 30).map((o) => o.x);
    if (!cand.length) { p.append(el('p', 'note', 'Nenhum outro duelo seu neste mapa com esses filtros.')); return; }
    const sel = el('select', 'dash-select'); sel.setAttribute('aria-label', 'Lance para comparar');
    cand.forEach((x) => sel.append(new Option(`#${x.partida} R${x.r} · ${relogio(x.t0, x.partida, x.r)} · ${x.resultado === 'venceu' ? 'venceu' : x.resultado === 'morreu' ? 'morreu' : 'sem eliminação'} · ${x.adv} · ${x.lugar || ''}`, x.id)));
    if (C11.cmpB && cand.some((x) => x.id === C11.cmpB)) sel.value = C11.cmpB; else C11.cmpB = sel.value;
    sel.onchange = () => { C11.cmpB = sel.value; abrePainel(p.closest('.lc-card'), 'comparar', true); };
    const fl = el('div', 'fld'); fl.append(el('span', 'fld-l', 'Comparar com (mais perto primeiro)'), sel); p.append(fl);
    const B = UI().lancePorId(sel.value);
    const tA = trajDe(l.id), tB = trajDe(B.id);
    if (!tA || !tB) { p.append(el('p', 'note', tabela('lances_traj') ? 'Sem trajetória registrada para um dos lances.' : 'Carregando as trajetórias…')); return; }
    // sincroniza pelo 1º contato confiável (registro de avistamento); sem ele, 1º tiro, 1º dano ou eliminação
    // ponto de sincronia escolhido: 1º avistamento, 1º tiro, 1º dano, eliminação ou a última flash do seu time antes do contato
    const SINC = { contato: '1º registro de avistamento', tiro: '1º tiro', dano: '1º dano', elim: 'eliminação', flash: 'última flash do seu time antes do contato' };
    const flashAntes = (x, tc) => { const G = tabela('gran_efeito'); if (!G || tc == null) return null; const f = G.filter((g) => +g.partida === +x.partida && +g.r === +x.r && g.tipo === 'flash' && (!g.status || g.status === 'estourou') && +g.t <= tc && +g.t >= tc - 4 && g.lado === lado(x)); return f.length ? Math.max(...f.map((g) => +g.t)) : null; };
    const sinc = (x, tr) => {
      const v = visDe(x.id); const c = v ? [v.t_vi_eu, v.t_vi_adv].filter((t) => t != null) : []; const tc = c.length ? Math.min(...c) : null;
      const modo = C11.cmpSinc || 'contato';
      const val = { contato: tc, tiro: x.t_tiro1, dano: x.t_dano1, elim: x.t_elim, flash: flashAntes(x, tc != null ? tc : tr.t_ref) }[modo];
      if (val != null && val !== '' && !isNaN(+val)) return { t: +val, nome: SINC[modo] };
      if (tc != null) return { t: tc, nome: `1º registro de avistamento (sem ${SINC[modo]} neste lance)` };
      return { t: tr.t_ref, nome: tr.ref === 'tiro' ? '1º tiro' : tr.ref === 'dano' ? '1º dano' : 'eliminação' };
    };
    { const ss = el('select', 'dash-select'); ss.setAttribute('aria-label', 'Sincronizar por'); for (const [k2, t2] of Object.entries(SINC)) ss.append(new Option(t2, k2)); ss.value = C11.cmpSinc || 'contato';
      ss.onchange = () => { C11.cmpSinc = ss.value; abrePainel(p.closest('.lc-card'), 'comparar', true); }; const f2 = el('div', 'fld'); f2.append(el('span', 'fld-l', 'Sincronizar por'), ss); p.append(f2); if (ss.value === 'flash') precisa('gran_efeito'); }
    const sA = sinc(l, tA), sB = sinc(B, tB);
    const dA = sA.t - tA.t_ref, dB = sB.t - tB.t_ref;   // deslocamento do ponto de sincronia dentro da trajetória
    p.append(el('p', 'note', `Sincronizados: lance atual pelo ${sA.nome} (${n1(sA.t, 2)} s), comparado pelo ${sB.nome} (${n1(sB.t, 2)} s). Tempo 0 = esse instante nos dois.${sA.nome !== sB.nome ? ' As referências são diferentes nos dois lances; a comparação fica aproximada.' : ''}`));
    const pares = el('div', 'lc11-pares');
    const quadro = (x, tr, rot) => { const w = el('div', 'lc11-q'); w.append(el('div', 'lc11-q-h', `${rot}: #${x.partida} R${x.r} · ${x.resultado === 'venceu' ? 'venceu' : x.resultado === 'morreu' ? 'morreu' : 'sem eliminação'} contra ${x.adv}`)); const s = desenhoTraj(x, tr); w.append(s.svg); return { w, s }; };
    const QA = quadro(l, tA, 'Este lance'), QB = quadro(B, tB, 'Comparado');
    pares.append(QA.w, QB.w); p.append(pares);
    const ctl2 = el('div', 'lc11-ctl');
    const play = el('button', 'rp2-play', '▶'); play.setAttribute('aria-label', 'Reproduzir os dois');
    const vol = el('button', 'rp2-btn', '−0,25 s'), av = el('button', 'rp2-btn', '+0,25 s');
    const rg = el('input'); rg.type = 'range'; rg.min = -4; rg.max = 3; rg.step = 0.05; rg.value = -2; rg.className = 'rp2-range lc11-rg'; rg.setAttribute('aria-label', 'Tempo em relação à sincronia');
    const lbl = el('span', 'rp2-tempo');
    ctl2.append(play, vol, av, rg, lbl); p.append(ctl2);
    const A = { t: -2, play: false, raf: 0, last: 0 };
    const set = (t) => { A.t = Math.max(-4, Math.min(3, t)); rg.value = A.t; lbl.textContent = `${A.t >= 0 ? '+' : '−'}${n1(Math.abs(A.t), 2)} s`; QA.s.em(A.t + dA); QB.s.em(A.t + dB); };
    const passo = (ts) => { if (!A.play) return; if (A.last) set(A.t + (ts - A.last) / 1000); A.last = ts; if (A.t >= 3) { A.play = false; play.textContent = '▶'; return; } A.raf = requestAnimationFrame(passo); C11.anim = A; };
    play.onclick = () => { A.play = !A.play; play.textContent = A.play ? '❚❚' : '▶'; A.last = 0; if (A.t >= 3) set(-4); if (A.play) A.raf = requestAnimationFrame(passo); };
    vol.onclick = () => set(A.t - 0.25); av.onclick = () => set(A.t + 0.25); rg.oninput = () => set(+rg.value);
    set(-2);
    const vb = el('button', 'db-mc-ver', 'Abrir o lance comparado'); vb.onclick = () => irParaCartao(B);
    p.append(vb);
  }
  function desenhoTraj(l, tr) {
    const pts = tr.jog.flatMap((j) => j.pts.map((q) => [q[1], q[2]]));
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(240, 1.25 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
    const x0 = cx - span / 2, y0 = cy - span / 2, k = span / 260;
    const s = sv('svg', { viewBox: `${x0} ${y0} ${span} ${span}`, class: 'lc11-traj', role: 'img', 'aria-label': `Trajetórias do lance da partida ${l.partida}, round ${l.r}` });
    s.append(sv('rect', { x: x0, y: y0, width: span, height: span, fill: '#0b0f14' }));
    const img = RAD()[l.radar === 'de_nuke' && l.eu_lw === 1 ? 'de_nuke_lower' : l.radar]; if (img) s.append(sv('image', { href: img, x: 0, y: 0, width: 1024, height: 1024, class: 'lc-rimg' }));
    const COR = { e: '#F2C35B', a: '#ff6b7a', c: '#5aa9f5', o: '#ff9aa6' };
    const grupos = tr.jog.map((j) => {
      s.append(sv('polyline', { points: j.pts.map((q) => `${q[1]},${q[2]}`).join(' '), fill: 'none', stroke: COR[j.lado], 'stroke-width': k, opacity: 0.35 }));
      const g = sv('g'); const ln = sv('line', { stroke: COR[j.lado], 'stroke-width': 1.6 * k, 'stroke-linecap': 'round' });
      const c = sv('circle', { r: (j.lado === 'e' ? 7 : 5.5) * k, fill: COR[j.lado], stroke: '#0b0f14', 'stroke-width': k });
      const t = sv('text', { class: 'lc-co', 'font-size': 10 * k }); t.textContent = j.n.length > 12 ? j.n.slice(0, 11) + '…' : j.n;
      g.append(ln, c, t); s.append(g); return { j, g, ln, c, t };
    });
    return { svg: s, em(t) {
      for (const o of grupos) {
        const P = o.j.pts; let q = null;
        for (const z of P) { if (z[0] <= t + 1e-6) q = z; else break; }
        if (!q) { o.g.style.display = 'none'; continue; }
        o.g.style.display = ''; o.g.style.opacity = q[4] > 0 ? 1 : 0.35;
        const a = q[3] * Math.PI / 180;
        o.c.setAttribute('cx', q[1]); o.c.setAttribute('cy', q[2]);
        o.ln.setAttribute('x1', q[1]); o.ln.setAttribute('y1', q[2]); o.ln.setAttribute('x2', q[1] + 18 * k * Math.cos(a)); o.ln.setAttribute('y2', q[2] - 18 * k * Math.sin(a));
        o.t.setAttribute('x', q[1] + 8 * k); o.t.setAttribute('y', q[2] - 8 * k);
      }
    } };
  }

  // ---------- treinar esta posição ----------
  function painelTreino(p, l) {
    precisa('lances_vis');
    const v = visDe(l.id);
    if (!v || v.eu_wx == null) { p.append(el('p', 'note', tabela('lances_vis') ? 'Sem posição 3D para este lance.' : 'Carregando…')); return; }
    const f = (x) => (+x).toFixed(2);
    const cmdEu = `setpos ${f(v.eu_wx)} ${f(v.eu_wy)} ${f(v.eu_wz)}; setang ${f(v.eu_pitch)} ${f(v.eu_wyaw)} 0`;
    const cmdAdv = `setpos ${f(v.adv_wx)} ${f(v.adv_wy)} ${f(v.adv_wz)}; setang ${f(v.adv_pitch)} ${f(v.adv_wyaw)} 0`;
    const bloco = (rot, cmd) => { const w = el('div', 'lc11-cmd'); w.append(el('b', null, rot)); const code = el('code', null, cmd); const b = el('button', 'ln-copy', 'Copiar'); b.onclick = () => copiar(cmd, b); w.append(code, b); p.append(w); };
    bloco('Sua posição inicial (no 1º quadro do lance):', cmdEu);
    bloco(`Posição de ${l.adv} no mesmo instante:`, cmdAdv);
    const tudo = `// Partida #${l.partida}, round ${l.r}, ${relogio(l.t0, l.partida, l.r)} — ${UI().tituloLance(l)}\n// 1) vá até o adversário e deixe um bot olhando para onde ele olhava\n${cmdAdv}\nbot_place\n// 2) volte para a sua posição e mira do início do lance\n${cmdEu}`;
    const bt = el('button', 'qz-next', 'Copiar sequência para o console'); bt.onclick = () => copiar(tudo, bt); p.append(bt);
    const ul = el('ul', 'lc11-lst');
    for (const t of ['Reproduz: sua posição (X, Y, Z) e direção da mira no início do lance; a posição e a mira do adversário no mesmo instante.',
      'Não reproduz: movimento, velocidade, salto, agachar, o instante exato do duelo, utilitárias no ar, bomba e os outros jogadores. A demo tem esses dados, mas o console não tem comando para repeti-los.',
      'Use com o treino.cfg da aba Lineups (sv_cheats 1, bot_stop 1). bot_place coloca um bot onde você está mirando; se ele cair num lugar errado, posicione manualmente.'])
      { const i = el('li'); i.textContent = t; ul.append(i); }
    p.append(ul);
  }

  // ---------- nota e tags ----------
  function painelNota(p, l) {
    const B = bib(); const b = B[l.id] || {};
    const tags = el('input', 'ls-nota'); tags.placeholder = 'Tags separadas por vírgula (ex.: meio, sem troca, entrada)'; tags.value = (b.tags || []).join(', ');
    const nota = el('textarea', 'ls-nota lc11-nota'); nota.placeholder = 'Sua nota sobre o lance'; nota.value = b.nota || ''; nota.rows = 3;
    const msg = el('span', 'pt-msg');
    const grava = () => { const B2 = bib(); B2[l.id] = { ...(B2[l.id] || {}), tags: tags.value.split(',').map((x) => x.trim()).filter(Boolean), nota: nota.value, em: Date.now() }; msg.textContent = salva(LS_BIB, B2) ? 'Salvo neste aparelho.' : 'Não foi possível salvar.'; dash.draw('bl-biblioteca'); };
    tags.onchange = grava; nota.onchange = grava;
    p.append(tags, nota, msg);
  }

  // ================= prancheta do lance =================
  const LS_PL = 'cs-prancheta-lance-v1';
  const PL = { atual: null, modo: 'real', ferr: 'seta', cor: '#F2C35B' };
  window.csPL = PL;
  function pranchetaDoLance(l, T, st) {
    st = st && +st.k === +l.partida && +st.r === +l.r ? st : null;
    const jog = []; let util = [];
    if (st && st.idx) {
      const o = st.idx.get(+st.r);
      for (const [p, arr] of o.players) {
        let q = null; for (const z of arr) { if (z[0] <= T + 1e-6) q = z; else break; } if (!q) q = arr[0];
        if (!q || q[4] <= 0) continue;
        const card = st.cards && st.cards.get(p);
        jog.push({ n: (st.names.get(p) || {}).nome || '?', eu: !!(st.names.get(p) || {}).eu, tm: q[5], x: Math.round(q[1]), y: Math.round(q[2]), yaw: Math.round(q[3]), c4: !!(card && card.c.querySelector('.rp2-c4')) });
      }
      const SO = window.csSons;
      if (SO && String(SO.k) === String(l.partida)) util = (SO.porR.get(+l.r) || []).filter((e) => (e.tipo === 'smoke' && e.t <= T && T < e.t + 18) || (e.tipo === 'molotov' && e.t <= T && T < e.t + 7)).map((e) => ({ t: e.tipo, x: Math.round(e.x), y: Math.round(e.y) }));
    } else {
      // fora do replay: usa as posições guardadas no lance (início do lance)
      jog.push({ n: 'você', eu: true, tm: 0, x: Math.round(l.eu_x), y: Math.round(l.eu_y), yaw: Math.round(l.eu_yaw) });
      if (l.adv) jog.push({ n: l.adv, eu: false, tm: 1, x: Math.round(l.adv_x), y: Math.round(l.adv_y), yaw: Math.round(l.adv_yaw), adv: true });
      for (const s of String(l.outros || '').split(';').filter(Boolean)) { const p = s.split(':'); const n = p.length - 4; jog.push({ n: p.slice(0, n).join(':'), eu: false, tm: p[n] === 'c' ? 0 : 1, x: +p[n + 1], y: +p[n + 2], yaw: +p[n + 3] }); }
    }
    const meuTm = (jog.find((j) => j.eu) || {}).tm;
    const mapa = l.radar === 'de_nuke' && l.eu_lw === 1 ? 'de_nuke_lower' : l.radar;
    const P = { id: 'P' + Date.now(), lance: l.id, k: l.partida, r: l.r, t: Math.round(T * 100) / 100, mapa, meuTm, jog, util, real: [], alt: [], fonte: st ? 'replay' : 'cartão', em: new Date().toISOString(),
      nome: `#${l.partida} R${l.r} ${relogio(T, l.partida, l.r)} · ${UI().tituloLance(l)}` };
    const lst = carrega(LS_PL, []); lst.unshift(P); salva(LS_PL, lst.slice(0, 80));
    PL.atual = P.id; PL.modo = 'real';
    window.abMostrar('prancheta');
    dash.draw('pl-lance');
    setTimeout(() => { const s = document.getElementById('prancheta-lance'); if (s) s.scrollIntoView({ block: 'start' }); }, 50);
  }
  const FER = [['seta', '➜ Caminho'], ['caneta', '✎ Livre'], ['setor', '◔ Setor'], ['apoio', '◆ Apoio'], ['texto', 'T Texto'], ['apagar', '⌫ Apagar']];
  const CORES = ['#F2C35B', '#ff5a4a', '#5aa9f5', '#6fdc7f', '#ffffff'];
  function itemSvg(g, it, i, opac) {
    const gg = sv('g', { 'data-i': i }); if (opac) gg.setAttribute('opacity', opac);
    if (it.t === 'seta' || it.t === 'caneta') { const p = sv('path', { d: 'M' + it.p.map((q) => q.join(',')).join('L'), fill: 'none', stroke: it.c, 'stroke-width': it.t === 'seta' ? 6 : 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); if (it.t === 'seta') p.setAttribute('marker-end', `url(#pl-seta-${it.c.slice(1)})`); gg.append(p); }
    else if (it.t === 'setor') { const a1 = (it.a - it.w / 2) * Math.PI / 180, a2 = (it.a + it.w / 2) * Math.PI / 180; const P1 = [it.x + it.r * Math.cos(a1), it.y + it.r * Math.sin(a1)], P2 = [it.x + it.r * Math.cos(a2), it.y + it.r * Math.sin(a2)];
      gg.append(sv('path', { d: `M${it.x},${it.y}L${P1}A${it.r},${it.r} 0 0 1 ${P2}Z`, fill: it.c, 'fill-opacity': 0.22, stroke: it.c, 'stroke-width': 2 })); }
    else if (it.t === 'apoio') gg.append(sv('path', { d: `M${it.x},${it.y - 13}L${it.x + 13},${it.y}L${it.x},${it.y + 13}L${it.x - 13},${it.y}Z`, fill: it.c, stroke: '#111', 'stroke-width': 2 }));
    else if (it.t === 'texto') { const t = sv('text', { x: it.x, y: it.y, fill: it.c, 'font-size': 22, 'font-weight': 800, 'paint-order': 'stroke', stroke: '#000', 'stroke-width': 5 }); t.textContent = it.s; gg.append(t); }
    g.append(gg);
  }
  dash.draw('pl-lance', (box) => {
    box.replaceChildren();
    const lst = carrega(LS_PL, []);
    if (!lst.length) { box.append(el('p', 'note', 'Nenhum instante trazido ainda. No Replay 2D, com um lance aberto, use "Levar este instante à prancheta"; no cartão de um lance, "Levar à prancheta".')); return; }
    if (!PL.atual || !lst.some((x) => x.id === PL.atual)) PL.atual = lst[0].id;
    const P = lst.find((x) => x.id === PL.atual);
    const grava = () => { const L2 = carrega(LS_PL, []); const i = L2.findIndex((x) => x.id === P.id); if (i >= 0) { L2[i] = P; salva(LS_PL, L2); } };
    // escolha da jogada e modo
    const topo = el('div', 'lc11-pl-top');
    const sel = el('select', 'dash-select'); sel.setAttribute('aria-label', 'Instante salvo');
    lst.forEach((x) => sel.append(new Option(x.nome, x.id))); sel.value = P.id; sel.onchange = () => { PL.atual = sel.value; dash.draw('pl-lance'); };
    const seg = el('div', 'rp2-seg pc-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Versão');
    for (const [k, t] of [['real', `Jogada real (${P.real.length})`], ['alt', `Alternativa (${P.alt.length})`]]) { const b = el('button', PL.modo === k ? 'on' : '', t); b.setAttribute('aria-pressed', String(PL.modo === k)); b.onclick = () => { PL.modo = k; dash.draw('pl-lance'); }; seg.append(b); }
    topo.append(sel, seg); box.append(topo);
    box.append(el('p', 'note', `Congelado ${P.fonte === 'replay' ? 'de um instante do replay' : 'do início do lance (cartão)'}: partida #${P.k}, round ${P.r}, ${n1(P.t, 2)} s de round. ${P.jog.length} jogadores vivos${P.jog.some((j) => j.c4) ? ', C4 com ' + P.jog.find((j) => j.c4).n : ''}${P.util.length ? `, ${P.util.length} utilitária(s) ativa(s) pela duração padrão (smoke 18 s, molotov 7 s)` : P.fonte === 'replay' ? ', utilitária ativa só aparece se os sons desta partida estiverem carregados' : ''}. ${P.mapa === 'de_nuke_lower' ? 'Nuke, andar de baixo.' : P.mapa === 'de_nuke' ? 'Nuke, andar de cima.' : ''}`));
    const fer = el('div', 'pt-fer');
    for (const [k, t] of FER) { const b = el('button', 'rp2-btn' + (PL.ferr === k ? ' on' : ''), t); b.onclick = () => { PL.ferr = k; dash.draw('pl-lance'); }; fer.append(b); }
    const und = el('button', 'rp2-btn', '↶ Desfazer'); und.onclick = () => { P[PL.modo].pop(); grava(); dash.draw('pl-lance'); }; fer.append(und);
    if (PL.modo === 'alt' && !P.alt.length && P.real.length) { const cp = el('button', 'rp2-btn', 'Partir da jogada real'); cp.onclick = () => { P.alt = JSON.parse(JSON.stringify(P.real)); grava(); dash.draw('pl-lance'); }; fer.append(cp); }
    const cores = el('div', 'pt-cores');
    for (const c of CORES) { const b = el('button', 'pt-cor' + (PL.cor === c ? ' on' : '')); b.style.background = c; b.title = 'Cor'; b.setAttribute('aria-label', 'Cor ' + c); b.onclick = () => { PL.cor = c; dash.draw('pl-lance'); }; cores.append(b); }
    box.append(fer, cores);
    // quadro
    const xs = P.jog.map((j) => j.x), ys = P.jog.map((j) => j.y);
    const vb0 = VB[P.mapa] || [0, 0, 1024, 1024];
    let vb = vb0;
    if (xs.length) { const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2; const span = Math.max(420, 1.3 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))); vb = [cx - span / 2, cy - span / 2, span, span]; }
    const wrap = el('div', 'pt-wrap');
    const svg = sv('svg', { viewBox: vb.join(' '), class: 'pt-svg lc11-pl', role: 'img', 'aria-label': 'Prancheta do lance' });
    const defs = sv('defs');
    for (const c of CORES) { const m = sv('marker', { id: 'pl-seta-' + c.slice(1), viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 4, markerHeight: 4, orient: 'auto-start-reverse' }); m.append(sv('path', { d: 'M0 0L10 5L0 10z', fill: c })); defs.append(m); }
    svg.append(defs, sv('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: '#0b0f14' }));
    const img = RAD()[P.mapa]; if (img) svg.append(sv('image', { href: img, x: 0, y: 0, width: 1024, height: 1024, class: 'lc-rimg' }));
    if (window.csRotulos) { try { const g = window.csRotulos(d3.select(svg), P.mapa === 'de_nuke_lower' ? 'de_nuke' : P.mapa, 12); if (g) g.style('opacity', 0.75); } catch (e) { /* */ } }
    else { const CO = (window.CS_CALLOUTS || {})[P.mapa === 'de_nuke_lower' ? 'de_nuke' : P.mapa]; if (CO) for (const [x, y, n] of CO) { const t = sv('text', { x, y, class: 'lc-co', 'font-size': 12, 'text-anchor': 'middle' }); t.textContent = String(n).replace('|', ' '); svg.append(t); } }
    for (const u of P.util) svg.append(sv('circle', { cx: u.x, cy: u.y, r: u.t === 'smoke' ? 26 : 20, fill: u.t === 'smoke' ? 'rgba(220,226,230,.5)' : 'rgba(255,120,40,.5)', stroke: u.t === 'smoke' ? '#fff' : '#ff7a2a', 'stroke-width': 2 }));
    for (const j of P.jog) {
      const aliado = j.tm === P.meuTm; const cor = j.eu ? '#F2C35B' : aliado ? '#5aa9f5' : '#ff6b7a';
      const a = j.yaw * Math.PI / 180;
      svg.append(sv('line', { x1: j.x, y1: j.y, x2: j.x + 22 * Math.cos(a), y2: j.y - 22 * Math.sin(a), stroke: cor, 'stroke-width': 3, 'stroke-linecap': 'round' }));
      svg.append(sv('circle', { cx: j.x, cy: j.y, r: j.eu ? 10 : 8, fill: cor, stroke: '#0b0f14', 'stroke-width': 2 }));
      if (j.eu) svg.append(sv('circle', { cx: j.x, cy: j.y, r: 15, fill: 'none', stroke: cor, 'stroke-width': 2 }));
      if (j.c4) { const t = sv('text', { x: j.x, y: j.y + 26, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, fill: '#ff5a4a', 'paint-order': 'stroke', stroke: '#000', 'stroke-width': 3 }); t.textContent = 'C4'; svg.append(t); }
      const t = sv('text', { x: j.x + 13, y: j.y - 11, 'font-size': 12, 'font-weight': 700, fill: '#E6EDF3', 'paint-order': 'stroke', stroke: '#000', 'stroke-width': 3 }); t.textContent = j.n; svg.append(t);
    }
    const gI = sv('g');
    if (PL.modo === 'alt') P.real.forEach((it, i) => itemSvg(gI, it, 'r' + i, 0.25));
    P[PL.modo].forEach((it, i) => itemSvg(gI, it, i));
    svg.append(gI); wrap.append(svg); box.append(wrap);
    const ponto = (ev) => { const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const q = pt.matrixTransform(svg.getScreenCTM().inverse()); return [Math.round(q.x), Math.round(q.y)]; };
    let atual = null;
    svg.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); const [x, y] = ponto(ev); const itens = P[PL.modo];
      if (PL.ferr === 'apagar') { const g = ev.target.closest && ev.target.closest('g[data-i]'); if (g && !String(g.getAttribute('data-i')).startsWith('r')) { itens.splice(+g.getAttribute('data-i'), 1); grava(); dash.draw('pl-lance'); } return; }
      if (PL.ferr === 'seta' || PL.ferr === 'caneta' || PL.ferr === 'setor') { atual = { t: PL.ferr, c: PL.cor, p: [[x, y]], x, y }; svg.setPointerCapture(ev.pointerId); atual.g = sv('g'); gI.append(atual.g); return; }
      if (PL.ferr === 'texto') { const s = window.prompt('Texto da anotação'); if (s) { itens.push({ t: 'texto', x, y, s, c: PL.cor }); grava(); dash.draw('pl-lance'); } return; }
      itens.push({ t: 'apoio', x, y, c: PL.cor }); grava(); dash.draw('pl-lance');
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!atual) return; const q = ponto(ev);
      if (atual.t === 'setor') { atual.a = Math.atan2(q[1] - atual.y, q[0] - atual.x) * 180 / Math.PI; atual.r = Math.max(20, Math.hypot(q[0] - atual.x, q[1] - atual.y)); atual.w = 50; }
      else { const u = atual.p[atual.p.length - 1]; if (Math.hypot(q[0] - u[0], q[1] - u[1]) < 5) return; if (atual.t === 'seta') atual.p = [atual.p[0], q]; else atual.p.push(q); }
      atual.g.replaceChildren(); if (atual.t !== 'setor' || atual.r) itemSvg(atual.g, atual, -1);
    });
    const solta = () => { if (!atual) return; const it = atual; atual = null; delete it.g;
      if (it.t === 'setor') { if (it.r) P[PL.modo].push({ t: 'setor', x: it.x, y: it.y, a: Math.round(it.a), w: it.w, r: Math.round(it.r), c: it.c }); }
      else if (it.p.length > 1) P[PL.modo].push({ t: it.t, c: it.c, p: it.p });
      grava(); dash.draw('pl-lance'); };
    svg.addEventListener('pointerup', solta); svg.addEventListener('pointercancel', solta);
    // ações
    const ac = el('div', 'pt-salvar');
    const nm = el('input', 'pt-nome'); nm.value = P.nome; nm.setAttribute('aria-label', 'Nome'); nm.onchange = () => { P.nome = nm.value; grava(); };
    const bR = el('button', 'rp2-btn', '▸ Ver no replay'); bR.onclick = () => { const l = UI().lancePorId(P.lance); if (l) UI().abreReplay(l, 'tudo', P.t); };
    const bC = el('button', 'rp2-btn', 'Copiar para a Prancheta tática');
    bC.onclick = () => {
      const base = P.jog.map((j) => ({ t: j.tm === P.meuTm ? (P.meuTm === 3 ? 'ct' : 'tr') : (P.meuTm === 3 ? 'tr' : 'ct'), x: j.x, y: j.y, n: j.eu ? '★' : '' }));
      const l2 = carrega('cs2-prancheta-v1', []); l2.unshift({ nome: `${P.nome} (${PL.modo === 'alt' ? 'alternativa' : 'real'})`, mapa: P.mapa, itens: [...base, ...P[PL.modo].filter((it) => it.t === 'seta' || it.t === 'caneta' || it.t === 'texto')], em: new Date().toISOString() });
      bC.textContent = salva('cs2-prancheta-v1', l2.slice(0, 60)) ? 'Copiada ✓ (setores e apoios ficam só aqui)' : 'Não foi possível copiar';
      dash.draw('pt-quadro');
    };
    const bX = el('button', 'rp2-btn', 'Excluir'); bX.onclick = () => { if (!window.confirm('Excluir este instante e os dois desenhos?')) return; salva(LS_PL, carrega(LS_PL, []).filter((x) => x.id !== P.id)); PL.atual = null; dash.draw('pl-lance'); };
    ac.append(nm, bR, bC, bX); box.append(ac);
    box.append(el('p', 'note', 'Tudo fica salvo neste aparelho a cada traço, nas duas versões, e continua aqui depois de recarregar. Em "Alternativa", a jogada real aparece apagada por baixo para comparar.'));
  });

  // ================= biblioteca de lances =================
  window.cs11 = { abreComparar: (l) => { C11.abrir = { id: l.id, k: 'comparar' }; irParaCartao(l); } };
  function irParaCartao(l) {
    window.csAba.partida = String(l.partida);
    const s = document.querySelector('[data-draw="ab-sel"]'); if (s) { s.value = String(l.partida); }
    const lc = window.csLance; lc.k = String(l.partida); lc.round = l.r; lc.aberto = l.id; lc.filtro = '';
    window.abMostrar('debrief'); dash.draw('lc-debrief');
    setTimeout(() => { const c = document.querySelector(`.lc-card[data-id="${CSS.escape(l.id)}"]`); if (c) { c.scrollIntoView({ block: 'start' }); c.classList.add('rp5-flash'); setTimeout(() => c.classList.remove('rp5-flash'), 2400); } }, 80);
  }
  const BF = { grupo: '', mapa: '', lado: '', lugar: '', adv: '', arma: '', res: '', q: '', n: 30 };
  dash.draw('bl-biblioteca', (box) => {
    const ls = UI().lancesDe ? UI().lancesDe(null) : null; const RD = tabela('rounds_deb'); const K = tabela('kills_all');
    // abates seus que trocam a morte de um colega, pelo fato canônico servido (vinga_fato); a marca histórica antiga
    // (variável legada logo abaixo, sem uso desde a etapa 5 da P2) fica registrada como pendência de remoção
    const trocasCanon = new Set((K || []).filter((k) => k.vinga_fato && k.vinga_fato.estado === 'houve' && window.csTroca && k.a === window.csTroca.euDe(k.partida)).map((k) => `${k.partida}|${k.r}|${(+k.t).toFixed(1)}`));
    if (!ls || !RD) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const rd = new Map(RD.map((r) => [`${r.partida}|${r.r}`, r]));
    const B = bib();
    const trocasMinhas = new Set((K || []).filter((k) => k.a === 'JAMES' && bool(k.troca)).map((k) => `${k.partida}|${k.r}|${(+k.t).toFixed(1)}`));
    const grupoDe = (l) => {
      const r = rd.get(`${l.partida}|${l.r}`) || {}; const g = [];
      if (l.tipo === 'duelo' && l.resultado === 'venceu' && +r.eu_k === 2) g.push('2K');
      if (l.tipo === 'duelo' && l.resultado === 'venceu' && +r.eu_k >= 3) g.push('3K+');
      if (r.clutch) g.push('Clutch');
      // troca pelo fato canônico servido: a morte do duelo trocada (t_troca) ou o seu abate que troca a morte de um colega (vinga_fato)
      if (l.t_troca != null || (l.t_elim != null && trocasCanon.has(`${l.partida}|${l.r}|${(+l.t_elim).toFixed(1)}`))) g.push('Troca');
      if (l.coach_cat === 'flash_boa' || l.coach_cat === 'flash_kill') g.push('Flash útil');
      if (l.coach_tipo === 'ok' && l.tipo === 'momento' && l.coach_cat !== 'kill' && l.coach_cat !== 'flash_kill') g.push('Boa decisão sem eliminação');
      return g;
    };
    const itens = ls.map((l) => { const r = rd.get(`${l.partida}|${l.r}`) || {}; return { l, lado: r.lado || '', grupos: grupoDe(l), b: B[l.id] || {} }; });
    // filtros
    const GR = ['2K', '3K+', 'Clutch', 'Troca', 'Flash útil', 'Boa decisão sem eliminação', 'Favoritos', 'Com nota'];
    const chips = el('div', 'lc-filtros');
    const conta = (g) => itens.filter((i) => (g === 'Favoritos' ? i.b.fav : g === 'Com nota' ? (i.b.nota || (i.b.tags || []).length) : i.grupos.includes(g))).length;
    const tudo = el('button', 'rp2-btn' + (!BF.grupo ? ' on' : ''), `Todos (${itens.length})`); tudo.onclick = () => { BF.grupo = ''; dash.draw('bl-biblioteca'); }; chips.append(tudo);
    for (const g of GR) { const n = conta(g); const b = el('button', 'rp2-btn' + (BF.grupo === g ? ' on' : ''), `${g} (${n})`); b.disabled = !n; b.onclick = () => { BF.grupo = BF.grupo === g ? '' : g; BF.n = 30; dash.draw('bl-biblioteca'); }; chips.append(b); }
    box.append(chips);
    const ctl = el('div', 'ctl lc11-bctl');
    const selF = (rot, k, vals, fmt) => { const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); s.append(new Option(rot + ': todos', '')); [...new Set(vals)].filter(Boolean).sort().forEach((v) => s.append(new Option(fmt ? fmt(v) : v, v))); s.value = BF[k]; s.onchange = () => { BF[k] = s.value; BF.n = 30; dash.draw('bl-biblioteca'); }; const f = el('div', 'fld'); f.append(el('span', 'fld-l', rot), s); ctl.append(f); };
    selF('Mapa', 'mapa', itens.map((i) => i.l.radar), (v) => MAPA_NOME[v] || v);
    selF('Lado', 'lado', itens.map((i) => i.lado));
    selF('Posição', 'lugar', itens.filter((i) => !BF.mapa || i.l.radar === BF.mapa).map((i) => i.l.lugar));
    selF('Jogador', 'adv', itens.filter((i) => !BF.mapa || i.l.radar === BF.mapa).map((i) => i.l.adv));
    selF('Arma', 'arma', itens.map((i) => (UI().objPt ? UI().objPt(i.l.eu_arma) : i.l.eu_arma)));
    selF('Resultado', 'res', ['venceu', 'morreu', 'sem eliminação', 'ok', 'erro'], (v) => ({ venceu: 'Duelo vencido', morreu: 'Duelo perdido', 'sem eliminação': 'Sem eliminação', ok: 'Acerto do Coach', erro: 'Erro do Coach' })[v]);
    const q = el('input', 'ls-nota'); q.placeholder = 'Buscar em nota, tag, título…'; q.value = BF.q; q.onchange = () => { BF.q = q.value; dash.draw('bl-biblioteca'); };
    const fq = el('div', 'fld'); fq.append(el('span', 'fld-l', 'Busca'), q); ctl.append(fq);
    box.append(ctl);
    const tit = (l) => UI().tituloLance(l);
    const sel = itens.filter((i) => {
      if (BF.grupo === 'Favoritos' ? !i.b.fav : BF.grupo === 'Com nota' ? !(i.b.nota || (i.b.tags || []).length) : BF.grupo && !i.grupos.includes(BF.grupo)) return false;
      if (BF.mapa && i.l.radar !== BF.mapa) return false; if (BF.lado && i.lado !== BF.lado) return false; if (BF.lugar && i.l.lugar !== BF.lugar) return false;
      if (BF.adv && i.l.adv !== BF.adv) return false; if (BF.arma && (UI().objPt ? UI().objPt(i.l.eu_arma) : i.l.eu_arma) !== BF.arma) return false;
      if (BF.res && !(i.l.resultado === BF.res || i.l.coach_tipo === BF.res)) return false;
      if (BF.q) { const t = `${tit(i.l)} ${i.b.nota || ''} ${(i.b.tags || []).join(' ')} ${i.l.coach_tit || ''} ${i.l.adv || ''} ${i.l.lugar || ''}`.toLowerCase(); if (!t.includes(BF.q.toLowerCase())) return false; }
      return true;
    }).sort((a, b) => (b.b.fav ? 1 : 0) - (a.b.fav ? 1 : 0) || b.l.partida - a.l.partida || a.l.r - b.l.r || a.l.t0 - b.l.t0);
    box.append(el('p', 'note', `${sel.length} lance${sel.length === 1 ? '' : 's'}. 2K e 3K+ = duelos vencidos em rounds com 2 ou 3+ kills suas; Clutch = round em que você ficou como último vivo do time; Troca = sua morte foi trocada ou sua kill vingou um colega (até 5 s); Flash útil e Boa decisão sem eliminação vêm do Coach. Favoritos, tags e notas ficam neste aparelho; os Lances salvos do Replay continuam na aba Replay 2D.`));
    const L = el('div', 'lc11-bib');
    for (const i of sel.slice(0, BF.n)) {
      const l = i.l; const it = el('div', 'lc11-bi');
      it.append(UI().mini(l, 86));
      const tx = el('div', 'lc11-bt');
      tx.append(el('div', 'lc11-bti', `${i.b.fav ? '★ ' : ''}${tit(l)}`), el('div', 'lc11-bs', `#${l.partida} ${MAPA_NOME[l.radar] || l.radar} · R${l.r} ${i.lado} · ${relogio(l.t0, l.partida, l.r)} · ${UI().objPt ? UI().objPt(l.eu_arma) : l.eu_arma}${UI().delta(l) != null ? ' · ' + pp(UI().delta(l)) : ''}`));
      const ch = el('div', 'lc11-bch'); for (const g of i.grupos) ch.append(el('span', 'qz-chip', g)); for (const t of i.b.tags || []) ch.append(el('span', 'qz-chip lc11-tag', '#' + t)); tx.append(ch);
      if (i.b.nota) tx.append(el('div', 'lc11-bn', i.b.nota));
      const bt = el('div', 'ln-bts2');
      const bA = el('button', 'db-mc-ver', 'Abrir cartão'); bA.onclick = () => irParaCartao(l);
      const bV = el('button', 'db-mc-ver', '▸ Ver lance'); bV.onclick = () => UI().abreReplay(l, 'eu');
      const bN = el('button', 'db-mc-ver', 'Nota e tags'); bN.onclick = () => { C11.abrir = { id: l.id, k: 'nota' }; irParaCartao(l); };
      bt.append(bA, bV, bN); it.append(tx, bt); L.append(it);
    }
    box.append(L);
    if (sel.length > BF.n) { const m = el('button', 'rp2-btn', `Mostrar mais (${sel.length - BF.n})`); m.onclick = () => { BF.n += 30; dash.draw('bl-biblioteca'); }; box.append(m); }
  });

  // ================= meta ligada à revisão =================
  const LS_META = 'cs-meta-lance-v1';
  const META_DEF = {
    sozinho: { nome: 'Morrer sem colega para trocar', op: 'seus duelos', oc: 'mortes em duelo marcadas pelo Coach como "sozinho"', mede: 'proximidade: no início do lance não havia colega a até 15 m (distância no plano; nas partidas reanalisadas, colega em outro andar também não conta). Não mede a chance real de troca (visão do inimigo); a condição de troca completa está na meta "Trocar o colega".' },
    entrada: { nome: 'Entrar sem utilitária', op: 'seus duelos', oc: 'entradas marcadas pelo Coach sem utilitária usada antes', mede: 'se você morreu entrando com granada no inventário e sem utilitária sua lançada antes; não sabe se havia combinação por voz.' },
    abertura: { nome: 'Abertura perdida', op: 'seus duelos', oc: 'primeiras mortes do round que foram suas', mede: 'a primeira morte do round ser sua, num duelo.' },
    bolso: { nome: 'Morrer com utilitária no bolso', op: 'seus duelos', oc: 'mortes marcadas pelo Coach com utilitária não usada', mede: 'granadas no inventário no momento da morte.' },
    flash_aliado: { nome: 'Cegar companheiro', op: 'suas flashes lançadas', oc: 'flashes marcadas pelo Coach por cegar aliado', mede: 'aliado cego por mais de 1 s pela sua flash.' },
    he: { nome: 'HE sem efeito', op: 'seus duelos', oc: 'lances com HE marcada como erro pelo Coach', mede: 'a regra do Coach para HE.' },
  };
  dash.draw('mt-lance', (box) => {
    const ls = UI().lancesDe ? UI().lancesDe(null) : null; const P = tabela('partidas');
    if (!ls || !P) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = +((window.csAba && window.csAba.partida) || 0);
    const meta = carrega(LS_META, null);
    const porCat = d3.rollup(ls.filter((l) => l.partida === k && l.coach_tipo === 'erro' && META_DEF[l.coach_cat]), (v) => v.length, (l) => l.coach_cat);
    const sug = [...porCat].sort((a, b) => b[1] - a[1])[0];
    if (sug && (!meta || meta.cat !== sug[0])) {
      const d = META_DEF[sug[0]];
      const w = el('div', 'lc11-msug');
      w.append(el('div', null, `Desta revisão: ${sug[1]} lance${sug[1] > 1 ? 's' : ''} de "${d.nome}" na partida #${k}.`));
      const b = el('button', 'qz-next', meta ? 'Trocar a meta por esta' : 'Criar meta com este foco');
      b.onclick = () => { salva(LS_META, { cat: sug[0], base: k, criada: new Date().toISOString(), filtro: (window.csLance || {}).filtro || '', def: d }); dash.draw('mt-lance'); };
      w.append(b); box.append(w);
    }
    if (!meta) { box.append(el('p', 'note', 'Nenhuma meta criada. Ela nasce de um foco de revisão e guarda a data, a partida de partida, os filtros e a definição da oportunidade.')); return; }
    const d = META_DEF[meta.cat] || { nome: meta.cat, op: 'seus duelos', oc: 'lances do Coach nessa categoria', mede: '' };
    const ords = P.map((p) => +p.partida).sort((a, b) => a - b);
    const linha = (kk) => { const lk = ls.filter((l) => l.partida === kk); const op = meta.cat === 'flash_aliado' ? lk.filter((l) => l.coach_cat === 'flash_aliado' || l.coach_cat === 'flash_boa').length : lk.filter((l) => l.tipo === 'duelo').length; const oc = lk.filter((l) => l.coach_tipo === 'erro' && l.coach_cat === meta.cat); return { k: kk, op, oc }; };
    const base = ords.filter((x) => x <= meta.base).map(linha), dep = ords.filter((x) => x > meta.base).map(linha);
    const tx = (rows) => { const o = rows.reduce((a, r) => a + r.op, 0), c = rows.reduce((a, r) => a + r.oc.length, 0); return { o, c, t: o ? 100 * c / o : null }; };
    const B0 = tx(base), D0 = tx(dep);
    const h = el('div', 'lc11-meta');
    h.append(el('div', 'mt-h', `Meta: menos "${d.nome}"`));
    h.append(el('div', 'note', `Criada em ${new Date(meta.criada).toLocaleDateString('pt-BR')} a partir da partida #${meta.base}${meta.filtro ? ` (filtro do Debrief: ${meta.filtro.replace('f_', '').replace(/_/g, ' ')})` : ''}. Oportunidade = ${d.op}; ocorrência = ${d.oc}. O que o painel mede: ${d.mede}`));
    const t = el('table', 'lc-tab'); const th = el('tr'); ['', 'Partidas', 'Oportunidades', 'Ocorrências', 'Taxa'].forEach((x, i) => th.append(el('th', i ? null : 'l', x))); const hd = el('thead'); hd.append(th); t.append(hd);
    const tb = el('tbody');
    const ln = (rot, rows, X) => { const tr = el('tr'); tr.append(el('td', 'l', rot), el('td', null, rows.length ? `#${rows[0].k}–#${rows[rows.length - 1].k} (${rows.length})` : '—'), el('td', null, String(X.o)), el('td', null, String(X.c)), el('td', null, X.t == null ? '—' : n1(X.t, 1) + '%')); tb.append(tr); };
    ln('Linha de base (até a partida da meta)', base, B0); ln('Partidas posteriores', dep, D0);
    t.append(tb); const tw = el('div', 'tw'); tw.append(t); h.append(tw);
    if (D0.t != null && B0.t != null) h.append(el('p', 'note', `Diferença: ${pp(D0.t - B0.t)} (${D0.t < B0.t ? 'melhorou' : D0.t > B0.t ? 'piorou' : 'igual'}). Amostra posterior: ${D0.o} oportunidades em ${dep.length} partida${dep.length === 1 ? '' : 's'}${D0.o < 30 ? '; ainda pequena para concluir' : ''}.`));
    else h.append(el('p', 'note', 'Ainda não há partidas depois da partida da meta: a evolução aparece quando entrar uma demo nova.'));
    if (meta.cat === 'sozinho') { const todas = ls.filter((l) => l.tipo === 'duelo' && l.resultado === 'morreu'); const mortes = todas.filter((l) => (window.csTroca ? window.csTroca.conhecida(l) : true)); const tr = mortes.filter((l) => l.t_troca != null); const fora = todas.length - mortes.length; h.append(el('p', 'note', `Troca concretizada (à parte): ${tr.length} de ${mortes.length} mortes suas em duelo com a troca conhecida foram trocadas em até 5 s (${n1(100 * tr.length / Math.max(1, mortes.length), 1)}%)${fora ? `; ${fora} vingada(s) sem par, desconhecida(s) ou fora da regra` : ''}.`)); }
    // dois lances comparáveis: um da linha de base e um posterior
    const exB = base.flatMap((r) => r.oc).sort((a, b) => (UI().delta(a) || 0) - (UI().delta(b) || 0))[0];
    const exD = dep.flatMap((r) => r.oc).slice(-1)[0] || ls.filter((l) => dep.some((r) => r.k === l.partida) && l.tipo === 'duelo' && exB && l.lugar === exB.lugar).slice(-1)[0];
    const par = el('div', 'lc11-par');
    for (const [rot, l] of [['Linha de base', exB], ['Depois', exD]]) {
      const w = el('div', 'lc11-bi'); if (!l) { w.append(el('div', 'note', `${rot}: sem lance comparável ainda.`)); par.append(w); continue; }
      w.append(UI().mini(l, 86)); const tx = el('div', 'lc11-bt'); tx.append(el('div', 'lc11-bs', rot), el('div', 'lc11-bti', UI().tituloLance(l)), el('div', 'lc11-bs', `#${l.partida} R${l.r} · ${relogio(l.t0, l.partida, l.r)}`));
      const b = el('button', 'db-mc-ver', 'Abrir cartão'); b.onclick = () => irParaCartao(l); w.append(tx, b); par.append(w);
    }
    h.append(par);
    const x = el('button', 'rvoltar', 'apagar meta'); x.onclick = () => { if (window.confirm('Apagar esta meta?')) { salva(LS_META, null); dash.draw('mt-lance'); } };
    h.append(x); box.append(h);
  });

  // ================= placar com leituras e ocorrências =================
  const PLC = { leitura: 'geral', sel: null, ord: { k: 'kills', desc: true } };
  const LEIT = {
    geral: [['kills', 'K', 'Eliminações válidas (sem suicídio nem fogo amigo).', 'k'], ['assists', 'A', 'Assistências registradas pelo jogo.'], ['deaths', 'D', 'Mortes (inclui suicídio e fogo amigo).', 'd'],
      ['adr', 'ADR', 'Dano por round: dano causado ÷ rounds jogados.'], ['kast_pct', 'KAST', 'Rounds com kill, assistência, sobrevivência ou morte trocada ÷ rounds. Eventos depois do fim do round não contam; "est." = depende de assistência estimada pelo contador do placar; faixa = há rounds indeterminados.'],
      ['abert', 'Aberturas', 'Primeira eliminação válida do round: vencidas–perdidas.', 'ab'], ['trade_k', 'Trocou', 'Trocas estatísticas: abates do assassino de um colega em até 5 s (regra do placar; inclui as póstumas).', 'tr'], ['trocado', 'Foi trocado', 'Mortes trocadas pela regra do placar em até 5 s (inclui as trocas póstumas, que não são apoio de colega vivo).', 'td'],
      ['k2', '2K', 'Rounds com exatamente 2 eliminações.', 'k2'], ['k3', '3K+', 'Rounds com 3 ou mais eliminações.', 'k3'], ['clutch_v', 'Clutches', 'Vencidos / vezes em que ficou como último vivo.']],
    mira: [['hs_pct', 'HS%', 'Eliminações com headshot ÷ eliminações válidas.', 'hs'], ['rajadas', 'Rajadas', 'Amostra das colunas de mira: a 1ª bala de cada rajada (pausa de mais de 0,4 s entre tiros), sem escopetas. Não exige inimigo visível.'],
      ['primeira_bala_pct', '1ª bala', 'Rajadas cuja 1ª bala acertou alguém em até 3 ticks ÷ rajadas.'], ['cabeca_pct', 'Cabeça', 'Acertos na cabeça ÷ todos os acertos com arma de fogo.'],
      ['parado_pct', 'Parado', 'Rajadas com velocidade até 80 u/s (60 com sniper) na 1ª bala ÷ rajadas.'], ['mira_graus', 'Desvio (°)', 'Mediana do ângulo entre a mira e a cabeça do inimigo no instante em que ele aparece para você (registro de avistamento). Calculado só para você.']],
    util: [['flashes', 'Flashes', 'Flashes lançadas.'], ['ini_cegados', 'Inimigos cegos', 'Inimigos cegos por mais de 1 s.'], ['ali_cegados', 'Aliados cegos', 'Aliados cegos por mais de 1 s.'], ['flash_assist', 'Assist. flash', 'Assistências de flash registradas pelo jogo.'],
      ['he_dano', 'Dano HE', 'Dano causado por HE.'], ['molotov_dano', 'Dano fogo', 'Dano causado por molotov e incendiária.'], ['smokes', 'Smokes', 'Smokes lançadas (só quantidade; o painel não mede cobertura).'], ['util_perdida', 'Util. perdida ($)', 'Valor de granadas que morreram no inventário.']],
  };
  dash.draw('pl-placar', (box) => {
    const PL_ = tabela('placar'); const K = tabela('kills_all'); const MJ = tabela('mira_jogadores');
    if (!PL_) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = String((window.csAba && window.csAba.partida) || '');
    const rows = PL_.filter((r) => String(r.partida) === k).map((r) => ({ ...r, ...(MJ ? Object.fromEntries(Object.entries(MJ.find((m) => String(m.partida) === k && m.nome === r.nome) || {}).filter(([c]) => ['rajadas', 'primeira_bala_pct', 'cabeca_pct', 'parado_pct', 'mira_graus'].includes(c))) : {}) }));
    const kk = (K || []).filter((x) => String(x.partida) === k);
    const occ = {
      k: (n) => kk.filter((x) => x.a === n && bool(x.valida)), d: (n) => kk.filter((x) => x.v === n), hs: (n) => kk.filter((x) => x.a === n && bool(x.valida) && bool(x.hs)),
      ab: (n) => kk.filter((x) => bool(x.abertura) && (x.a === n || x.v === n)), tr: (n) => kk.filter((x) => x.a === n && bool(x.troca)), td: (n) => kk.filter((x) => x.v === n && bool(x.trocado)),
      k2: (n) => { const by = d3.group(kk.filter((x) => x.a === n && bool(x.valida)), (x) => x.r); return [...by.values()].filter((v) => v.length === 2).flat(); },
      k3: (n) => { const by = d3.group(kk.filter((x) => x.a === n && bool(x.valida)), (x) => x.r); return [...by.values()].filter((v) => v.length >= 3).flat(); },
    };
    const esperado = (r, c) => (c === 'abert' ? +r.abert_k + +r.abert_d : c === 'k3' ? null : c === 'k2' ? 2 * +r.k2 : +r[c === 'hs_pct' ? 'hs' : c]);
    const top = el('div', 'lc11-pl-top');
    const seg = el('div', 'rp2-seg pc-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Leitura');
    for (const [c, t] of [['geral', 'Geral'], ['mira', 'Mira'], ['util', 'Utilitárias']]) { const b = el('button', PLC.leitura === c ? 'on' : '', t); b.setAttribute('aria-pressed', String(PLC.leitura === c)); b.onclick = () => { PLC.leitura = c; const cols = LEIT[c]; if (!cols.some((x) => x[0] === PLC.ord.k)) PLC.ord = { k: cols[0][0], desc: true }; dash.draw('pl-placar'); }; seg.append(b); }
    top.append(seg); box.append(top);
    const cols = LEIT[PLC.leitura];
    const val = (r, c) => (c === 'abert' ? +r.abert_k - +r.abert_d : c === 'clutch_v' ? +r.clutch_v : num(r[c]));
    const fmt = (r, c) => (c === 'kast_pct' ? window.csKast.txt(r[c], r): c === 'abert' ? `${r.abert_k}–${r.abert_d}` : c === 'clutch_v' ? `${r.clutch_v}/${r.clutch_t}` : c === 'k3' ? String(+r.k3 + +r.k4 + +r.k5) : /pct$/.test(c) ? (r[c] === '' || r[c] == null ? '—' : n1(+r[c], 0) + '%') : c === 'adr' ? n1(+r[c], 1) : c === 'mira_graus' ? (r[c] === '' || r[c] == null ? '—' : n1(+r[c], 1)) : (r[c] === '' || r[c] == null ? '—' : String(r[c])));
    const def = el('div', 'lc11-def', 'Clique em ⓘ para ver a definição de uma coluna.');
    for (const [time, rot] of [['meu', 'Seu time'], ['adv', 'Time adversário']]) {
      const rs = rows.filter((r) => (time === 'meu' ? r.time === 'meu' : r.time !== 'meu'))
        .sort((a, b) => { const x = PLC.ord.k === 'k3' ? +a.k3 + +a.k4 + +a.k5 : val(a, PLC.ord.k), y = PLC.ord.k === 'k3' ? +b.k3 + +b.k4 + +b.k5 : val(b, PLC.ord.k); return (PLC.ord.desc ? -1 : 1) * ((x ?? -1e9) - (y ?? -1e9)); });
      const t = el('table', 'ab-tab'); const hd = el('thead'); const tr = el('tr');
      tr.append(el('th', 'l', rot));
      for (const [c, tt, dd] of cols) {
        const th = el('th', PLC.ord.k === c ? 'on' : null); th.setAttribute('aria-sort', PLC.ord.k === c ? (PLC.ord.desc ? 'descending' : 'ascending') : 'none');
        const bo = el('button', 'lc11-th', tt + (PLC.ord.k === c ? (PLC.ord.desc ? ' ▼' : ' ▲') : '')); bo.onclick = () => { PLC.ord = { k: c, desc: PLC.ord.k === c ? !PLC.ord.desc : true }; dash.draw('pl-placar'); };
        const bi = el('button', 'lc11-i', 'ⓘ'); bi.setAttribute('aria-label', 'Definição de ' + tt); bi.onclick = () => { def.textContent = `${tt}: ${dd}`; };
        th.append(bo, bi); tr.append(th);
      }
      tr.append(el('th', null, '')); hd.append(tr); t.append(hd);
      const tb = el('tbody');
      for (const r of rs) {
        const linha = el('tr', (bool(r.eu) ? 'eu ' : '') + (PLC.sel === r.nome ? 'lc11-sel' : ''));
        const nm = el('td', 'l'); const bn = el('button', 'lc11-nm', r.nome); bn.onclick = () => { PLC.sel = PLC.sel === r.nome ? null : r.nome; dash.draw('pl-placar'); }; nm.append(bn); linha.append(nm);
        for (const [c, , , o] of cols) {
          const td = el('td');
          const txt = fmt(r, c);
          if (o && occ[o] && K) {
            const lst = occ[o](r.nome); const e = esperado(r, c);
            const bate = c === 'k3' ? new Set(lst.map((x) => x.r)).size === +r.k3 + +r.k4 + +r.k5 : e == null ? true : lst.length === e;
            if (bate && lst.length) { const b = el('button', 'lc11-oc', txt); b.title = `Ver as ${lst.length} ocorrências`; b.onclick = () => mostraOc(box, r.nome, LEIT[PLC.leitura].find((x) => x[0] === c)[1], lst); td.append(b); }
            else { td.textContent = txt; if (!bate) td.title = 'As ocorrências registradas não batem com esta contagem; a lista fica desligada.'; }
          } else td.textContent = txt;
          linha.append(td);
        }
        const ac = el('td'); const bs = el('button', 'db-mc-ver', 'Seguir no radar'); bs.onclick = () => seguir(k, r.nome); ac.append(bs); linha.append(ac);
        tb.append(linha);
      }
      t.append(tb); const tw = el('div', 'tw ab-bloco'); tw.append(t); box.append(tw);
    }
    box.append(def);
    const am = PLC.leitura === 'mira' ? 'Amostra das colunas de mira: a coluna "Rajadas" de cada jogador (o critério está no ⓘ). ' : '';
    box.append(el('p', 'note', `${am}A seleção de jogador continua ao trocar de leitura. Contagens sublinhadas abrem exatamente as eliminações usadas no cálculo; "Foi trocado" só abre quando a lista bate com o número do placar.`));
    if (C11.oc && C11.oc.k === k) mostraOc(box, C11.oc.n, C11.oc.rot, C11.oc.lst);
  });
  function mostraOc(box, nome, rot, lst) {
    C11.oc = { k: String((window.csAba || {}).partida), n: nome, rot, lst };
    let w = box.querySelector('.lc11-ocs'); if (w) w.remove();
    w = el('div', 'lc11-ocs'); w.append(el('div', 'mt-h', `${rot} · ${nome}: ${lst.length} ocorrência${lst.length === 1 ? '' : 's'}`));
    const L = el('div', 'so-lista');
    for (const x of lst.slice().sort((a, b) => +a.r - +b.r || +a.t - +b.t)) {
      const it = el('div', 'so-it'); it.append(el('span', 'so-sw', '•'), el('span', 'so-tx', `R${x.r} · ${relogio(+x.t, x.partida != null ? x.partida : C11.oc && C11.oc.k, x.r)} · ${x.a} eliminou ${x.v} (${UI().arma ? UI().arma(x.arma) : x.arma}${bool(x.hs) ? ', headshot' : ''}${bool(x.abertura) ? ', abertura' : ''}${bool(x.troca) ? ', troca' : ''})`));
      const b = el('button', 'db-mc-ver', '▸'); b.title = 'Ver no replay (3 s antes)'; b.setAttribute('aria-label', 'Ver no replay'); b.onclick = () => { window.abMostrar('replay'); window.rpIrPara(+x.r, Math.max(0, +x.t - 3), +x.partida, true); };
      it.append(el('span', 'so-geo', ''), b); L.append(it);
    }
    const fx = el('button', 'rvoltar', 'fechar lista'); fx.onclick = () => { C11.oc = null; w.remove(); };
    w.append(L, fx); box.append(w);
  }
  function seguir(k, nome) {
    window.abMostrar('replay'); window.rpIrPara(1, 0, +k, true);
    const tenta = (n) => { const st = window.rpSt; if (!st || !st.names || String(st.k) !== String(k)) { if (n) setTimeout(() => tenta(n - 1), 250); return; }
      const p = [...st.names].find(([, v]) => v.nome === nome); const c = p && st.cards && st.cards.get(p[0]); if (c) c.c.click(); };
    setTimeout(() => tenta(12), 200);
  }
  document.addEventListener('change', (ev) => { if (ev.target && ev.target.matches && ev.target.matches('[data-draw="ab-sel"]')) { C11.oc = null; ['pl-placar', 'mt-lance'].forEach((n) => dash.draw(n)); } });
  document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.para === 'prancheta') dash.draw('pl-lance'); if (b.dataset.para === 'placar') dash.draw('pl-placar'); if (b.dataset.para === 'debrief') { dash.draw('bl-biblioteca'); dash.draw('mt-lance'); } }));
})();
