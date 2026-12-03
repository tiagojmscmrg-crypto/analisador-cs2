// onda 9: "Escutar o lance" e "Rever meus sons"
// Dados: dataset sons_<partida> (sons.py), um evento por linha: tiros, passos registrados pela demo, corridas/saltos/
// aterrissagens estimados pelas posições, granadas (posição da explosão), recarga, zoom e C4, com a sua posição e
// orientação no mesmo tick. Sem gravação, o painel faz revisão visual. Com uma gravação sua associada e alinhada,
// libera o exercício de escuta (áudio original, sem revelar a resposta antes).
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const n1 = (v) => (+v).toFixed(1).replace('.', ',');
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const carrega = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  const NOME = { tiro: 'Tiro', passo: 'Passo (registrado pela demo)', corrida: 'Corrida (passos estimados)', salto: 'Salto (estimado)', aterrissagem: 'Aterrissagem (estimada)',
    recarga: 'Recarga', zoom: 'Zoom da mira', arremesso: 'Granada lançada', he: 'HE explodiu', flash: 'Flash estourou', smoke: 'Smoke abriu', molotov: 'Molotov/incendiária pegou fogo', decoy: 'Decoy',
    plantando: 'Começou a plantar', c4_plantada: 'C4 plantada', desarmando: 'Começou a desarmar' };
  const GRUPO = { tiro: 'tiro', passo: 'passos', corrida: 'passos', salto: 'salto', aterrissagem: 'salto', he: 'granada', flash: 'granada', smoke: 'granada', molotov: 'granada',
    decoy: 'granada', arremesso: 'granada', recarga: 'arma', zoom: 'arma', plantando: 'c4', c4_plantada: 'c4', desarmando: 'c4' };
  const GNOME = { tiro: 'tiros', passos: 'passos', salto: 'salto/aterrissagem', granada: 'granada', arma: 'recarga/zoom', c4: 'C4' };
  const COR = { tiro: '#ff6b7a', passos: '#7cc4ff', salto: '#c084fc', granada: '#facc15', arma: '#AAB6C2', c4: '#ff9f43' };
  const LETRA = { tiro: 'T', passos: 'P', salto: 'S', granada: 'G', arma: 'R', c4: 'C' };
  const ARMA = { ak47: 'AK-47', m4a1_silencer: 'M4A1-S', m4a1: 'M4A4', usp_silencer: 'USP-S', awp: 'AWP', glock: 'Glock-18', deagle: 'Desert Eagle', mac10: 'MAC-10', mp9: 'MP9', galilar: 'Galil AR', famas: 'FAMAS', ssg08: 'SSG 08', hkp2000: 'P2000', p250: 'P250', tec9: 'Tec-9', mp5sd: 'MP5-SD', elite: 'Dual Berettas', fiveseven: 'Five-SeveN', cz75a: 'CZ75-Auto', ump45: 'UMP-45', mp7: 'MP7', aug: 'AUG', sg556: 'SG 553', p90: 'P90', xm1014: 'XM1014', mag7: 'MAG-7', nova: 'Nova', negev: 'Negev', m249: 'M249', bizon: 'PP-Bizon', revolver: 'R8' };
  const GRAN = { weapon_smokegrenade: 'smoke', weapon_flashbang: 'flash', weapon_hegrenade: 'HE', weapon_molotov: 'molotov', weapon_incgrenade: 'incendiária', weapon_decoy: 'decoy' };
  const detalhe = (e) => (e.tipo === 'tiro' ? ' · ' + armaDe(e.extra) : e.tipo === 'arremesso' ? ' · ' + (GRAN[e.extra] || e.extra) : '');
  const armaDe = (extra) => { const [a, s] = String(extra || '').split('|'); const nm = ARMA[String(a).replace('weapon_', '')] || String(a).replace('weapon_', ''); return nm + (s ? ' (silenciada)' : ''); };

  const SO = { k: null, rows: [], porR: new Map(), f: carrega('cs-sons-filtro', { meus: true, aliados: true, adv: true, amb: true }), faixa: carrega('cs-sons-faixa', true), radar: carrega('cs-sons-radar', true),
    aba: 'round', abertos: new Set(), ex: null, morte: null, st: null };
  window.csSons = SO;
  const NUM = ['abs', 'r', 't', 'p', 'x', 'y', 'z', 'lw', 'dur', 'eu_x', 'eu_y', 'eu_z', 'eu_yaw', 'eu_lw', 'dist_m'];
  function dados(k) {
    let d; try { d = dash.data('sons_' + k); } catch (e) { return 'erro'; }
    if (!d || d.status !== 'ok' || !Array.isArray(d.data)) return d && d.status === 'loading' ? 'carregando' : 'sem';
    if (SO.k !== k) {
      SO.k = k;
      SO.rows = d.data.map((r, i) => { const o = { i, tipo: r.tipo, extra: r.extra || '', fonte: r.fonte, eu_vivo: String(r.eu_vivo).toLowerCase() === 'true' }; for (const c of NUM) o[c] = r[c] === '' || r[c] == null ? NaN : +r[c]; return o; });
      SO.porR = d3.group(SO.rows, (r) => r.r);
    }
    return 'ok';
  }
  const chave = (e) => `${SO.k}|${e.r}|${e.t}|${e.tipo}|${e.p}`;

  // ---------- quem é quem ----------
  function meuId(st) { const e = st && st.names ? [...st.names].find(([, n]) => n.eu) : null; return e ? e[0] : null; }
  function timeDe(st, r, p) { const o = st.idx && st.idx.get(+r); const a = o && o.players.get(+p); return a && a.length ? a[0][5] : null; }
  function cat(st, e) {
    if (e.tipo === 'c4_plantada' || isNaN(e.p)) return 'amb';
    const eu = meuId(st); if (e.p === eu) return 'meus';
    return timeDe(st, e.r, e.p) === timeDe(st, e.r, eu) ? 'aliados' : 'adv';
  }
  const nomeDe = (st, p) => (st.names && st.names.get(+p) ? st.names.get(+p).nome : '?');

  // ---------- geometria: direção em relação à sua mira no tick do som ----------
  function direcao(e) {
    if (isNaN(e.eu_x) || isNaN(e.eu_yaw)) return null;
    const dx = e.x - e.eu_x, dy = -(e.y - e.eu_y);  // radar: y para baixo; mundo: y para cima
    if (Math.hypot(dx, dy) < 0.5) return { rel: 0, setor: 'em cima de você', graus: 0 };
    const ang = Math.atan2(dy, dx) * 180 / Math.PI;
    let rel = ang - e.eu_yaw; rel = ((rel + 540) % 360) - 180;   // + = esquerda, − = direita
    const a = Math.abs(rel);
    const setor = a <= 45 ? 'frente' : a >= 135 ? 'atrás' : rel > 0 ? 'esquerda' : 'direita';
    return { rel, setor, graus: Math.round(a) };
  }
  function andar(st, e) {
    if (!st.D || !st.D.meta || st.D.meta.radar !== 'de_nuke' || isNaN(e.z) || isNaN(e.eu_z)) return null;
    const dz = e.z - e.eu_z;
    const nivel = (z) => (z < -495 ? 'andar de baixo' : 'andar de cima');
    const rel = Math.abs(dz) >= 150 ? (dz > 0 ? 'acima de você' : 'abaixo de você') : Math.abs(dz) < 60 ? 'no mesmo andar' : null;
    return { dz, rel, fonte: nivel(e.z), ouvinte: nivel(e.eu_z), confiavel: rel != null };
  }
  const descDir = (d) => (!d ? 'sem sua posição neste instante' : d.setor === 'frente' || d.setor === 'atrás' ? `${d.setor} (${d.graus}° do centro da mira)` : `à ${d.setor} (${d.graus}° do centro da mira)`);

  // ---------- gravação associada (AMD Adrenalin ou outra) ----------
  const LS_G = 'cs-gravacoes-v1';
  const gravs = () => carrega(LS_G, {});
  const GR = { video: null, url: null, k: null, canais: '?', ctx: null };
  SO.GR = GR;
  function gravDe(k) { return gravs()[k] || null; }
  function cobre(g, e) { if (!g || g.offset == null || !g.dur) return false; const v = e.abs + g.offset; return v >= 3 && v + 2 <= g.dur; }
  function mideCanais(video, k) {
    try {
      if (!GR.ctx) GR.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const ctx = GR.ctx, src = ctx.createMediaElementSource(video);
      const sp = ctx.createChannelSplitter(2), aL = ctx.createAnalyser(), aR = ctx.createAnalyser();
      src.connect(ctx.destination); src.connect(sp); sp.connect(aL, 0); sp.connect(aR, 1);
      const bL = new Float32Array(aL.fftSize), bR = new Float32Array(aR.fftSize);
      let amostras = 0, difs = 0;
      const t = setInterval(() => {
        if (video.paused) return;
        aL.getFloatTimeDomainData(bL); aR.getFloatTimeDomainData(bR);
        let eL = 0, eR = 0, d = 0; for (let i = 0; i < bL.length; i++) { eL += bL[i] * bL[i]; eR += bR[i] * bR[i]; d += (bL[i] - bR[i]) ** 2; }
        if (eL + eR < 1e-4) return;  // silêncio
        amostras++; if (d / (eL + eR) > 0.01) difs++;
        if (amostras >= 40) {
          clearInterval(t);
          GR.canais = difs / amostras > 0.2 ? 'estéreo' : 'mono';
          const all = gravs(); if (all[k]) { all[k].canais = GR.canais; salva(LS_G, all); }
          dash.draw('sons-painel');
        }
      }, 100);
    } catch (e) { GR.canais = '?'; }
  }
  function tocar(e, antes, depois) {
    const g = gravDe(SO.k); if (!GR.video || !g || g.offset == null) return false;
    const ini = Math.max(0, e.abs + g.offset - antes);
    GR.video.currentTime = ini; GR.video.play();
    clearTimeout(GR.para); GR.para = setTimeout(() => GR.video.pause(), (antes + depois) * 1000);
    return true;
  }

  // ---------- marcadores no radar e faixa na linha do tempo ----------
  function filtrados(st, rows) { return rows.filter((e) => SO.f[cat(st, e)]); }
  function desenhaRadar(st, T) {
    if (!st.svg) return;
    if (!SO.g || !SO.g.node().isConnected) { SO.g = st.svg.insert('g', () => st.gPl.node()).attr('class', 'so-g'); SO.gx = st.svg.append('g').attr('class', 'so-gx'); }
    const ocultar = SO.ex && SO.ex.fase === 'pergunta';
    const rows = (!SO.radar || ocultar || String(st.k) !== String(SO.k)) ? [] : filtrados(st, SO.porR.get(+st.r) || []).filter((e) => e.t <= T && T - (e.t + (e.dur || 0)) <= 1.5);
    // passos/corridas do mesmo jogador viram um marcador só (o mais recente)
    const marc = new Map();
    for (const e of rows) { const g = GRUPO[e.tipo]; const k = g + '|' + e.p; const o = marc.get(k); if (!o || e.t > o.e.t) marc.set(k, { e, n: (o ? o.n : 0) + 1 }); else o.n++; }
    const ds = [...marc.values()];
    const sel = SO.g.selectAll('g.so-m').data(ds, (d) => GRUPO[d.e.tipo] + '|' + d.e.p).join((en) => { const g = en.append('g').attr('class', 'so-m'); g.append('circle'); g.append('text'); g.append('title'); return g; });
    sel.attr('transform', (d) => `translate(${d.e.x},${d.e.y})`).style('opacity', (d) => Math.max(0.25, 1 - (T - (d.e.t + (d.e.dur || 0))) / 1.5));
    sel.select('circle').attr('r', 9).style('fill', '#0D1116').style('stroke', (d) => COR[GRUPO[d.e.tipo]]).style('stroke-width', 2.5);
    sel.select('text').attr('text-anchor', 'middle').attr('dy', '0.35em').text((d) => LETRA[GRUPO[d.e.tipo]] + (d.n > 1 ? d.n : '')).style('font-size', '10px').style('font-weight', 800).style('fill', (d) => COR[GRUPO[d.e.tipo]]);
    sel.select('title').text((d) => `${NOME[d.e.tipo]} · ${nomeDe(st, d.e.p)}${d.n > 1 ? ` · ${d.n} eventos agrupados` : ''}`);
    // explicação depois da resposta: você, para onde olhava e de onde veio o som
    const ex = SO.ex && SO.ex.fase === 'resposta' && String(st.k) === String(SO.k) && +st.r === SO.ex.e.r ? SO.ex.e : null;
    SO.gx.selectAll('*').remove();
    if (ex && !isNaN(ex.eu_x)) {
      const a = ex.eu_yaw * Math.PI / 180;
      SO.gx.append('line').attr('x1', ex.eu_x).attr('y1', ex.eu_y).attr('x2', ex.eu_x + 70 * Math.cos(a)).attr('y2', ex.eu_y - 70 * Math.sin(a)).style('stroke', '#F2C35B').style('stroke-width', 3);
      SO.gx.append('line').attr('x1', ex.eu_x).attr('y1', ex.eu_y).attr('x2', ex.x).attr('y2', ex.y).style('stroke', COR[GRUPO[ex.tipo]]).style('stroke-width', 2.5).style('stroke-dasharray', '6 5');
      SO.gx.append('circle').attr('cx', ex.x).attr('cy', ex.y).attr('r', 12).style('fill', 'none').style('stroke', COR[GRUPO[ex.tipo]]).style('stroke-width', 3);
      SO.gx.append('circle').attr('cx', ex.eu_x).attr('cy', ex.eu_y).attr('r', 6).style('fill', '#F2C35B');
    }
  }
  function desenhaFaixa(st) {
    const tl = st.root.querySelector('.rp2-tl'); if (!tl) return;
    let fx = tl.querySelector('.so-faixa');
    const key = `${SO.k}|${st.r}|${JSON.stringify(SO.f)}|${SO.faixa}|${SO.ex ? SO.ex.fase : ''}`;
    if (fx && fx.dataset.k === key) return;
    if (!fx) { fx = el('div', 'so-faixa'); fx.setAttribute('aria-hidden', 'true'); tl.append(fx); }
    fx.dataset.k = key; fx.replaceChildren();
    fx.hidden = !SO.faixa || (SO.ex && SO.ex.fase === 'pergunta') || String(st.k) !== String(SO.k);
    if (fx.hidden || !st.dur) return;
    for (const e of filtrados(st, SO.porR.get(+st.r) || [])) {
      if (e.tipo === 'zoom') continue;
      const m = el('i'); m.style.left = (100 * e.t / st.dur) + '%'; m.style.background = COR[GRUPO[e.tipo]];
      if (e.dur) m.style.width = Math.max(2, 100 * e.dur / st.dur) + '%';
      m.className = 'so-' + cat(st, e); fx.append(m);
    }
  }

  // ---------- exercício: esconder o desfecho ----------
  function oculta(st, liga) {
    const eu = meuId(st); const meu = timeDe(st, st.r, eu);
    st.root.classList.toggle('rp7-oculto', liga);
    st.root.classList.toggle('rp7-ct', liga && meu === 3); st.root.classList.toggle('rp7-tr', liga && meu === 2);
    st.gPl.selectAll('g.pl').style('display', (d) => (liga && d && d.tm !== meu ? 'none' : null));
    for (const g of [st.gShot, st.gDmg]) if (g) g.style('display', liga ? 'none' : null);
  }

  const anterior = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (anterior) anterior(st, o, T);
    try {
      if (!st || !st.root || !st.k) return;
      SO.st = st;
      const carga = document.getElementById('sons-carga');
      if (carga && +st.k < 900 && carga.getAttribute('data-source') !== 'sons_' + st.k) { carga.setAttribute('data-source', 'sons_' + st.k); }
      const est = dados(st.k);
      if (SO.ultK !== st.k || SO.ultR !== st.r || SO.ultE !== est) { SO.ultK = st.k; SO.ultR = st.r; SO.ultE = est; dash.draw('sons-painel'); }
      if (est !== 'ok') return;
      const ex = SO.ex;
      if (ex && String(st.k) === String(SO.k) && +st.r === ex.e.r) {
        oculta(st, ex.fase === 'pergunta');
        if (ex.fase === 'pergunta' && T > ex.e.t + 1) { st.t = ex.e.t + 1; if (st.play) st.setPlay(false); }
      } else if (st.root.classList.contains('rp7-oculto') && !(window.csRev && window.csRev.k)) oculta(st, false);
      desenhaRadar(st, T);
      desenhaFaixa(st);
    } catch (e) { /* o replay segue */ }
  };

  // ---------- painel ----------
  function seek(st, r, t) { if (window.rpIrPara) window.rpIrPara(r, Math.max(0, t), st.k, true); }
  function linhaEvento(st, e, n) {
    const d = direcao(e), a = andar(st, e);
    const it = el('div', 'so-it so-' + cat(st, e));
    const sw = el('span', 'so-sw', LETRA[GRUPO[e.tipo]]); sw.style.color = COR[GRUPO[e.tipo]]; sw.style.borderColor = COR[GRUPO[e.tipo]];
    const quem = cat(st, e) === 'meus' ? 'você' : nomeDe(st, e.p);
    const tx = el('span', 'so-tx', `${mmss(115 - e.t)} · ${quem} · ${NOME[e.tipo]}${detalhe(e)}${e.extra && e.tipo === 'aterrissagem' ? ' · ' + e.extra : ''}${n > 1 ? ` · ${n} trechos` : ''}${e.dur ? ` · ${n1(e.dur)} s` : ''}`);
    const geo = el('span', 'so-geo', cat(st, e) === 'meus' ? '' : `${isNaN(e.dist_m) ? '' : n1(e.dist_m) + ' m · '}${d ? d.setor : ''}${a && a.rel ? ' · ' + a.rel : ''}`);
    const b = el('button', 'db-mc-ver', '▸'); b.title = 'Ver no replay (1 s antes)'; b.setAttribute('aria-label', 'Ver no replay'); b.onclick = () => seek(st, e.r, e.t - 1);
    it.append(sw, tx, geo, b);
    return it;
  }
  function abaRound(st, box) {
    const rows = filtrados(st, SO.porR.get(+st.r) || []).filter((e) => e.tipo !== 'zoom');
    if (!rows.length) { box.append(el('p', 'note', 'Nenhum som neste filtro neste round.')); return; }
    // agrupa passos/corridas seguidos do mesmo jogador (até 1,5 s entre eles); os outros eventos ficam individuais
    const grupos = [];
    for (const e of rows) {
      const ult = grupos[grupos.length - 1];
      if (GRUPO[e.tipo] === 'passos' && ult && GRUPO[ult[0].tipo] === 'passos' && ult[0].p === e.p && e.t - (ult[ult.length - 1].t + (ult[ult.length - 1].dur || 0)) <= 1.5) ult.push(e);
      else grupos.push([e]);
    }
    const L = el('div', 'so-lista');
    for (const g of grupos) {
      if (g.length === 1) { L.append(linhaEvento(st, g[0], 1)); continue; }
      const k = chave(g[0]); const aberto = SO.abertos.has(k);
      const cab = linhaEvento(st, g[g.length - 1], g.length);
      const bt = el('button', 'rvoltar so-exp', aberto ? 'recolher' : `ver os ${g.length}`); bt.setAttribute('aria-expanded', String(aberto));
      bt.onclick = () => { if (aberto) SO.abertos.delete(k); else SO.abertos.add(k); dash.draw('sons-painel'); };
      cab.append(bt); L.append(cab);
      if (aberto) { const sub = el('div', 'so-sub'); g.forEach((e) => sub.append(linhaEvento(st, e, 1))); L.append(sub); }
    }
    box.append(L);
    box.append(el('p', 'note', 'Distância = distância geométrica em 3D entre a fonte e você; não considera paredes, materiais nem a mistura de áudio do jogo, então não indica se o som era audível. Direção = posição da fonte em relação ao centro da sua mira naquele tick.'));
  }
  function abaMeus(st, box) {
    const eu = meuId(st); const meuNome = nomeDe(st, eu);
    // mortes suas e aberturas (primeira kill do round) em que você participou
    const casos = [];
    for (const [r, o] of st.idx || []) {
      const ks = o.ev.filter((e) => e.tipo === 'kill').sort((a, b) => +a.t - +b.t);
      ks.forEach((k, i) => {
        if (k.v === meuNome) casos.push({ r: +r, t: +k.t, txt: `morreu para ${k.a}${i === 0 ? ' (abertura)' : ''}`, tipo: 'morte' });
        else if (i === 0 && k.a === meuNome) casos.push({ r: +r, t: +k.t, txt: `abertura: você matou ${k.v}`, tipo: 'abertura' });
      });
    }
    if (!casos.length) { box.append(el('p', 'note', 'Nenhuma morte ou abertura sua nesta partida.')); return; }
    const sel = el('select', 'dash-select'); sel.setAttribute('aria-label', 'Morte ou abertura');
    casos.forEach((c, i) => sel.append(new Option(`R${c.r} · ${mmss(115 - c.t)} · ${c.txt}`, i)));
    if (SO.morte == null || SO.morte >= casos.length) SO.morte = casos.findIndex((c) => c.r === +st.r); if (SO.morte < 0) SO.morte = 0;
    sel.value = SO.morte; sel.onchange = () => { SO.morte = +sel.value; dash.draw('sons-painel'); };
    box.append(sel);
    const c = casos[SO.morte];
    const meus = (SO.porR.get(c.r) || []).filter((e) => e.p === eu && e.t < c.t && c.t - e.t <= 12 && ['corrida', 'passo', 'salto', 'aterrissagem', 'tiro', 'recarga', 'arremesso'].includes(e.tipo));
    const ultimo = (tipos) => meus.filter((e) => tipos.includes(e.tipo)).sort((a, b) => b.t - a.t)[0];
    const itens = [['Último passo ou corrida', ultimo(['corrida', 'passo'])], ['Último salto', ultimo(['salto'])], ['Última aterrissagem', ultimo(['aterrissagem'])], ['Último disparo', ultimo(['tiro'])], ['Última granada lançada', ultimo(['arremesso'])], ['Última recarga', ultimo(['recarga'])]];
    const L = el('div', 'so-lista');
    for (const [rot, e] of itens) {
      const it = el('div', 'so-it so-meus');
      if (!e) { it.append(el('span', 'so-tx', `${rot}: nenhum nos 12 s antes do contato`)); L.append(it); continue; }
      const fim = e.t + (e.dur || 0);
      const dt = Math.max(0, c.t - fim);
      it.append(el('span', 'so-sw', LETRA[GRUPO[e.tipo]]), el('span', 'so-tx', `${rot}: ${mmss(115 - e.t)} · ${NOME[e.tipo]}${detalhe(e)} · ${n1(dt)} s antes do contato`));
      const b = el('button', 'db-mc-ver', '▸ ver'); b.onclick = () => seek(st, c.r, e.t - 1); it.append(b);
      L.append(it);
    }
    box.append(L);
    const q = el('div', 'so-coach');
    q.append(el('b', null, 'Coach: que pista sua aproximação pode ter dado?'),
      document.createTextNode(' Olhe o último som seu antes do contato e de que lado o adversário estava. A demo não registra o que cada jogador ouviu, então o painel não afirma que ele reagiu ao seu som; serve para você pensar se correr, pular ou atirar ali entregava sua posição.'));
    box.append(q);
    const vb = el('button', 'db-mc-ver', '▸ Ver os 4 s antes do contato'); vb.onclick = () => seek(st, c.r, c.t - 4); box.append(vb);
  }

  // ----- exercício de escuta -----
  const LS_E = 'cs-escuta-v1', LS_S = 'cs-escuta-salvos-v1';
  const OUVIU = [['tiro', 'Tiros'], ['passos', 'Passos'], ['salto', 'Salto ou aterrissagem'], ['granada', 'Granada'], ['arma', 'Recarga ou zoom'], ['nada', 'Não ouvi nada claro']];
  const DIR = [['esquerda', 'Esquerda'], ['direita', 'Direita'], ['frente', 'Frente'], ['atrás', 'Atrás'], ['nd', 'Não consegui distinguir']];
  const AND = [['no mesmo andar', 'Mesmo andar'], ['acima de você', 'Andar de cima'], ['abaixo de você', 'Andar de baixo'], ['nd', 'Não sei']];
  function candidatos(st) {
    const g = gravDe(SO.k);
    return SO.rows.filter((e) => e.eu_vivo && !isNaN(e.dist_m) && e.dist_m <= 30 && ['tiro', 'passo', 'corrida', 'salto', 'aterrissagem', 'he', 'flash', 'molotov', 'smoke', 'decoy', 'arremesso'].includes(e.tipo)
      && cat(st, e) === 'adv' && cobre(g, e));
  }
  function proximos(e) { return (SO.porR.get(e.r) || []).filter((x) => x !== e && Math.abs(x.t - e.t) <= 1 && x.tipo !== 'zoom'); }
  function iniciaEx(st, e) {
    SO.ex = { e, fase: 'pergunta', r: {}, inconc: false };
    if (window.rpIrPara) window.rpIrPara(e.r, Math.max(0, e.t - 3), st.k, true);
    setTimeout(() => tocar(e, 3, 1.5), 300);
    poeCarta(st);
  }
  function poeCarta(st) {
    const old = document.querySelector('.so-carta'); if (old) old.remove();
    if (!SO.ex) return;
    if (st.root.classList.contains('sem-coach')) { const bt = st.root.querySelector('.rp2-coach-bt'); if (bt) bt.click(); }
    const c = SO.ex.fase === 'pergunta' ? cartaPergunta(st) : cartaResposta(st);
    const lista = st.coachEl && st.coachEl.querySelector('.rp2-cl'); if (lista) lista.before(c); else st.coachEl.prepend(c);
  }
  function grupoBotoes(op, key, ex) {
    const g = el('div', 'so-ops'); g.setAttribute('role', 'radiogroup');
    for (const [v, t] of op) { const b = el('button', 'qz-op' + (ex.r[key] === v ? ' on' : ''), t); b.setAttribute('aria-pressed', String(ex.r[key] === v)); b.onclick = () => { ex.r[key] = v; poeCarta(SO.st); }; g.append(b); }
    return g;
  }
  function cartaPergunta(st) {
    const ex = SO.ex, e = ex.e, a = andar(st, e);
    const g = gravDe(SO.k);
    const c = el('div', 'rp7-carta so-carta'); c.setAttribute('role', 'region'); c.setAttribute('aria-label', 'Exercício de escuta');
    c.append(el('div', 'rp7-ti', 'Escutar o lance'));
    c.append(el('div', 'rp7-s', `Round ${e.r} · ${mmss(115 - e.t + 3)} no relógio, na sua visão. Áudio: gravação da partida (${g ? g.nome : '?'}), trecho de 3 s antes a 1,5 s depois.`));
    c.append(el('div', 'rp7-q', '1. O que você ouviu?')); c.append(grupoBotoes(OUVIU, 'tipo', ex));
    if (ex.r.tipo && ex.r.tipo !== 'nada') {
      c.append(el('div', 'rp7-q', '2. De que direção pareceu vir?')); c.append(grupoBotoes(DIR, 'dir', ex));
      if (g && g.canais === 'mono') c.append(el('div', 'rp7-s', 'Gravação mono: a direção fica registrada, mas não entra na pontuação.'));
      if (a && a.confiavel) { c.append(el('div', 'rp7-q', '3. Em que andar?')); c.append(grupoBotoes(AND, 'andar', ex)); }
    }
    const bts = el('div', 'qz-bts');
    const rep = el('button', 'db-mc-ver', '↻ Ouvir trecho de novo'); rep.onclick = () => tocar(e, 3, 1.5);
    const ok = el('button', 'qz-next', 'Responder'); ok.disabled = !ex.r.tipo; ok.onclick = () => { ex.fase = 'resposta'; registra(st, false); poeCarta(st); };
    const rev = el('button', 'rvoltar', 'revelar sem responder'); rev.onclick = () => { ex.fase = 'resposta'; ex.revelou = true; poeCarta(st); };
    const sv = el('button', 'rvoltar', 'salvar para repetir depois'); sv.onclick = () => { const l = carrega(LS_S, []); if (!l.some((x) => x.ch === chave(e))) { l.unshift({ ch: chave(e), k: SO.k, r: e.r, t: e.t, i: e.i, em: Date.now() }); salva(LS_S, l.slice(0, 200)); } sv.textContent = 'salvo ✓'; };
    bts.append(rep, ok, rev, sv); c.append(bts);
    c.append(el('div', 'rp7-lim', 'Até você responder ficam ocultos os adversários, o killfeed, a curva de chance, os comentários do Coach e os marcadores de som. O replay não passa de 1 s depois do som.'));
    return c;
  }
  function registra(st, so) {
    const ex = SO.ex, e = ex.e, d = direcao(e), a = andar(st, e), g = gravDe(SO.k);
    const tipoOk = ex.r.tipo === GRUPO[e.tipo];
    const dirOk = (!ex.r.dir || ex.r.dir === 'nd' || !d || (g && g.canais === 'mono')) ? null : ex.r.dir === d.setor;
    const andarOk = a && a.confiavel && ex.r.andar && ex.r.andar !== 'nd' ? ex.r.andar === a.rel : null;
    ex.res = { tipoOk, dirOk, andarOk };
    const l = carrega(LS_E, []);
    l.push({ ch: chave(e), k: SO.k, tipo: tipoOk, dir: dirOk, andar: andarOk, inconc: false, em: Date.now() });
    salva(LS_E, l.slice(-2000));
  }
  function cartaResposta(st) {
    const ex = SO.ex, e = ex.e, d = direcao(e), a = andar(st, e);
    const c = el('div', 'rp7-carta resp so-carta');
    c.append(el('div', 'rp7-ti', 'Escutar o lance · resposta'));
    const linha = (rot, txt, cls) => { const p = el('div', 'rp7-p ' + (cls || '')); p.append(el('b', null, rot + ' '), document.createTextNode(txt)); c.append(p); };
    const fonte = e.fonte === 'estimado' ? ' (estimado pelas posições; a demo não registra esse som)' : ' (registrado pela demo)';
    linha('Evento:', `${NOME[e.tipo]}${detalhe(e)} de ${nomeDe(st, e.p)}${fonte}. A ${n1(e.dist_m)} m de você (distância geométrica).`);
    if (ex.res && !ex.revelou) {
      linha('Você ouviu:', `${(OUVIU.find((x) => x[0] === ex.r.tipo) || [])[1] || '—'} · ${ex.res.tipoOk ? 'confere com o tipo registrado' : `o registrado foi ${GNOME[GRUPO[e.tipo]]}`}.`, ex.res.tipoOk ? 'ok' : 'erro');
      if (ex.r.dir) linha('Direção percebida:', `${(DIR.find((x) => x[0] === ex.r.dir) || [])[1]}${ex.res.dirOk == null ? ' (não pontuada)' : ex.res.dirOk ? ' · confere' : ' · não confere'}.`, ex.res.dirOk == null ? 'neutro' : ex.res.dirOk ? 'ok' : 'erro');
    } else linha('Revelado sem resposta:', 'não entra na pontuação.');
    linha('Direção geométrica:', `${descDir(d)}, calculada com a sua mira exatamente no tick do som${d ? ` (você olhava para ${Math.round(e.eu_yaw)}°)` : ''}.`);
    // virou depois?
    const eu = meuId(st); const o = st.idx && st.idx.get(e.r); const arr = o && o.players.get(eu);
    if (arr && d) { let f = null; for (const q of arr) { if (q[0] <= e.t + 1) f = q; else break; } if (f) { const giro = Math.abs((((f[3] - e.eu_yaw) + 540) % 360) - 180); if (giro > 30) linha('Depois:', `1 s depois você tinha girado ${Math.round(giro)}°; a direção acima usa a mira do instante do som.`); } }
    if (a) linha('Andar:', `fonte no ${a.fonte} (Z ${Math.round(e.z)}), você no ${a.ouvinte} (Z ${Math.round(e.eu_z)})${a.rel ? `: ${a.rel}` : ': diferença de altura intermediária, sem referência confiável'}.`);
    const prox = proximos(e);
    if (prox.length) {
      const tiros = prox.filter((x) => x.tipo === 'tiro').length;
      const lst = prox.slice(0, 6).map((x) => `${cat(st, x) === 'meus' ? 'você' : nomeDe(st, x.p)} (${({ meus: 'seu', aliados: 'aliado', adv: 'adversário', amb: 'ambiente' })[cat(st, x)]}): ${NOME[x.tipo].toLowerCase()}`).join('; ');
      linha('Outros sons em ±1 s:', `${lst}${prox.length > 6 ? `; +${prox.length - 6}` : ''}.${tiros ? ' Houve tiros ao mesmo tempo, o que pode ter dificultado; o painel não confirma mascaramento sem analisar o áudio.' : ''}`);
    } else linha('Outros sons em ±1 s:', 'nenhum registrado: lance limpo.');
    const bts = el('div', 'qz-bts');
    const rep = el('button', 'db-mc-ver', '↻ Ouvir de novo'); rep.onclick = () => tocar(e, 3, 1.5);
    const inc = el('button', 'rvoltar', ex.inconc ? 'marcado como inconclusivo ✓' : 'marcar como inconclusivo');
    inc.onclick = () => { ex.inconc = true; const l = carrega(LS_E, []); const u = [...l].reverse().find((x) => x.ch === chave(e)); if (u) { u.inconc = true; salva(LS_E, l); } poeCarta(st); dash.draw('sons-painel'); };
    const prx = el('button', 'qz-next', 'Próximo lance →'); prx.onclick = () => { const cs = candidatos(st); const feitos = new Set(carrega(LS_E, []).map((x) => x.ch)); const n = cs.find((x) => !feitos.has(chave(x))) || cs[Math.floor(Math.random() * cs.length)]; if (n) iniciaEx(st, n); };
    const fim = el('button', 'rp2-btn', 'Encerrar'); fim.onclick = () => { SO.ex = null; const old = document.querySelector('.so-carta'); if (old) old.remove(); oculta(st, false); dash.draw('sons-painel'); };
    bts.append(rep, inc, prx, fim); c.append(bts);
    c.append(el('div', 'rp7-lim', 'No radar: linha amarela = para onde você olhava no instante do som; tracejado = de onde o som veio.'));
    return c;
  }
  function placar() {
    const l = carrega(LS_E, []);
    const v = l.filter((x) => !x.inconc);
    const conta = (k) => { const a = v.filter((x) => x[k] != null); return `${a.filter((x) => x[k]).length} de ${a.length}`; };
    return `${l.length} exercício${l.length === 1 ? '' : 's'} (${l.length - v.length} inconclusivo${l.length - v.length === 1 ? '' : 's'}, fora da pontuação) · tipo de som: ${conta('tipo')} · direção: ${conta('dir')} · andar: ${conta('andar')}`;
  }
  function abaEscuta(st, box) {
    const g = gravDe(SO.k);
    const temAudio = g && g.offset != null && GR.video && GR.k === SO.k;
    if (!temAudio) {
      box.append(el('p', 'note', g && g.offset != null
        ? `Esta partida tem a gravação "${g.nome}" alinhada, mas o arquivo precisa ser escolhido de novo nesta sessão (o navegador não guarda o acesso ao arquivo). Use a aba Gravação.`
        : 'Esta partida não tem gravação associada, então só a revisão visual está disponível (abas "Sons do round" e "Rever meus sons"). Para ouvir, associe uma gravação sua na aba Gravação.'));
    } else {
      const cs = candidatos(st);
      box.append(el('p', 'note', `Áudio: gravação da partida (${g.nome}, ${g.canais === 'mono' ? 'mono: direção sem pontuação' : g.canais === 'estéreo' ? 'estéreo' : 'canais ainda não medidos'}). ${cs.length} sons de adversários a até 30 m dentro do trecho gravado.`));
      const b = el('button', 'qz-next', '▶ Começar exercício');
      b.disabled = !cs.length;
      b.onclick = () => { const feitos = new Set(carrega(LS_E, []).map((x) => x.ch)); const n = cs.find((x) => !feitos.has(chave(x))) || cs[0]; if (n) iniciaEx(st, n); };
      box.append(b);
      const sv = carrega(LS_S, []).filter((x) => String(x.k) === String(SO.k));
      if (sv.length) {
        box.append(el('div', 'gu-sub', 'Trechos salvos para repetir (sem revelar a resposta)'));
        const L = el('div', 'so-lista');
        sv.forEach((x, i) => { const it = el('div', 'so-it'); it.append(el('span', 'so-tx', `Trecho ${i + 1} · round ${x.r}`)); const bb = el('button', 'db-mc-ver', '▶ repetir'); bb.onclick = () => { const e = SO.rows[x.i]; if (e) iniciaEx(st, e); }; it.append(bb); L.append(it); });
        box.append(L);
      }
    }
    box.append(el('div', 'rp7-meta', 'Seu histórico de escuta: ' + placar()));
  }
  // o vídeo fica num contêiner fixo fora do painel: redesenhar o painel não tira o vídeo da página (o que o pausaria)
  function vwFixa() { let v = document.getElementById('so-vw'); if (!v) { v = el('div', 'so-vw'); v.id = 'so-vw'; const c = document.getElementById('sons-carga'); if (c) c.after(v); else document.body.append(v); } return v; }
  function abaGravacao(st, box) {
    const all = gravs(); const g = all[SO.k];
    box.append(el('p', 'note', 'Associe um vídeo ou áudio seu desta partida (por exemplo, gravado com o AMD Adrenalin). O arquivo fica no seu computador: o painel só guarda o nome, o tamanho e o alinhamento neste aparelho. Use uma gravação com os dois canais (estéreo) para treinar direção.'));
    const inp = el('input'); inp.type = 'file'; inp.accept = 'video/*,audio/*'; inp.setAttribute('aria-label', 'Escolher gravação da partida');
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      if (GR.url) URL.revokeObjectURL(GR.url);
      GR.url = URL.createObjectURL(f); GR.k = SO.k;
      const v = document.createElement('video'); v.src = GR.url; v.controls = true; v.preload = 'metadata'; v.className = 'so-video'; v.playsInline = true;
      GR.video = v; GR.canais = '?'; GR.medido = false; vwFixa().replaceChildren(v);
      v.onloadedmetadata = () => {
        const a = gravs(); const ant = a[SO.k];
        const mesma = ant && ant.nome === f.name && ant.tam === f.size;
        a[SO.k] = { nome: f.name, tam: f.size, dur: v.duration, offset: mesma ? ant.offset : null, validado: mesma ? ant.validado : false, canais: mesma ? ant.canais : '?' };
        salva(LS_G, a); dash.draw('sons-painel');
      };
      v.addEventListener('play', () => { if (!GR.medido) { GR.medido = true; mideCanais(v, SO.k); } }, { once: true });
      dash.draw('sons-painel');
    };
    box.append(inp);
    if (!g) return;
    box.append(el('div', 'rp7-s', `Arquivo: ${g.nome} · ${Math.round(g.dur / 60)} min · canais: ${g.canais}${g.offset != null ? ` · alinhado (deslocamento ${n1(g.offset)} s)${g.validado ? ' · validado no 2º evento' : ''}` : ' · ainda não alinhado'}`));
    if (!GR.video || GR.k !== SO.k) return;
    // alinhamento: um disparo seu como referência
    const eu = meuId(st);
    const tiros = SO.rows.filter((e) => e.p === eu && e.tipo === 'tiro');
    const ref = tiros.find((e) => e.r === +st.r) || tiros[0];
    if (!ref) { box.append(el('p', 'note', 'Nenhum disparo seu na partida para usar de referência.')); return; }
    const pass = el('div', 'so-alinha');
    pass.append(el('b', null, '1. Alinhar'), document.createTextNode(` Referência: seu tiro de ${armaDe(ref.extra)} no round ${ref.r}, ${mmss(115 - ref.t)} no relógio. Toque o vídeo até ouvir esse tiro, pause em cima dele e clique:`));
    const bA = el('button', 'qz-next', 'O tiro está aqui');
    bA.onclick = () => { const a = gravs(); a[SO.k].offset = GR.video.currentTime - ref.abs; a[SO.k].validado = false; a[SO.k].ref = ref.i; salva(LS_G, a); dash.draw('sons-painel'); };
    const bIr = el('button', 'db-mc-ver', 'Levar o replay até esse tiro'); bIr.onclick = () => seek(st, ref.r, ref.t - 1);
    pass.append(bA, bIr); box.append(pass);
    if (g.offset == null) return;
    const aj = el('div', 'so-alinha'); aj.append(el('b', null, 'Ajuste fino '));
    for (const dv of [-0.1, -0.02, 0.02, 0.1]) { const b = el('button', 'rp2-btn', (dv > 0 ? '+' : '−') + n1(Math.abs(dv)).replace(',0', '') + ' s'); b.onclick = () => { const a = gravs(); a[SO.k].offset += dv; a[SO.k].validado = false; salva(LS_G, a); dash.draw('sons-painel'); }; aj.append(b); }
    const bT = el('button', 'db-mc-ver', '▶ testar referência'); bT.onclick = () => tocar(ref, 1.5, 1.5); aj.append(bT); box.append(aj);
    // validação num segundo evento bem mais adiante
    const seg = tiros.filter((e) => e.abs > ref.abs + 60 && cobre(g, e)).sort((a, b) => b.abs - a.abs)[0];
    const va = el('div', 'so-alinha'); va.append(el('b', null, '2. Validar '));
    if (!seg) { va.append(document.createTextNode('Não há outro disparo seu dentro do trecho gravado, 1 min ou mais depois da referência: a gravação pode ser um clipe curto. A escuta vale só para os instantes cobertos.')); box.append(va); }
    else {
      va.append(document.createTextNode(`Segundo evento: seu tiro no round ${seg.r}, ${mmss(115 - seg.t)}. Ouça e diga se bate:`));
      const bOuve = el('button', 'db-mc-ver', '▶ ouvir 2º evento'); bOuve.onclick = () => tocar(seg, 1.5, 1.5);
      const bBate = el('button', 'qz-next', 'Bate'); bBate.onclick = () => { const a = gravs(); a[SO.k].validado = true; salva(LS_G, a); dash.draw('sons-painel'); };
      const bAqui = el('button', 'rvoltar', 'não bate: o tiro está em outro ponto (pause em cima e clique aqui)');
      bAqui.onclick = () => { const a = gravs(); const deriva = (GR.video.currentTime - seg.abs) - a[SO.k].offset; a[SO.k].deriva = deriva; a[SO.k].validado = Math.abs(deriva) < 0.15; salva(LS_G, a); dash.draw('sons-painel'); };
      va.append(bOuve, bBate, bAqui); box.append(va);
      if (g.deriva != null && !g.validado) box.append(el('p', 'note', `O 2º evento ficou ${n1(g.deriva)} s fora. A gravação provavelmente foi pausada ou cortada no meio; alinhe pelo trecho que você quer estudar.`));
    }
    const ini = -g.offset, fimA = g.dur - g.offset;
    const rs = [...new Set(SO.rows.filter((e) => e.abs >= ini && e.abs <= fimA).map((e) => e.r))];
    box.append(el('div', 'rp7-s', rs.length ? `Rounds cobertos pela gravação: ${rs[0]} a ${rs[rs.length - 1]} (${rs.length}).` : 'A gravação não cobre nenhum round desta partida com este alinhamento.'));
  }

  dash.draw('sons-painel', (box) => {
    box.replaceChildren();
    const st = window.rpSt;
    if (!st || !st.k || !st.idx) { box.append(el('p', 'note', 'Abra uma partida no Replay 2D acima.')); return; }
    const est = dados(st.k);
    if (est === 'carregando') { box.append(el('p', 'note', 'Carregando os sons desta partida…')); return; }
    if (est !== 'ok') { box.append(el('p', 'note', `A partida #${st.k} ainda não tem os sons processados. É preciso rodar o processamento de sons na demo dela; o resto do replay funciona normalmente.`)); return; }
    const ctl = el('div', 'so-ctl');
    for (const [k, t] of [['meus', 'Meus'], ['aliados', 'Aliados'], ['adv', 'Adversários'], ['amb', 'Ambiente']]) {
      const l = el('label', 'so-chk so-' + k); const c = el('input'); c.type = 'checkbox'; c.checked = !!SO.f[k];
      c.onchange = () => { SO.f[k] = c.checked; salva('cs-sons-filtro', SO.f); dash.draw('sons-painel'); }; l.append(c, document.createTextNode(' ' + t)); ctl.append(l);
    }
    for (const [k, t, ls] of [['radar', 'Marcadores no radar', 'cs-sons-radar'], ['faixa', 'Faixa na linha do tempo', 'cs-sons-faixa']]) {
      const l = el('label', 'so-chk'); const c = el('input'); c.type = 'checkbox'; c.checked = !!SO[k];
      c.onchange = () => { SO[k] = c.checked; salva(ls, c.checked); }; l.append(c, document.createTextNode(' ' + t)); ctl.append(l);
    }
    box.append(ctl);
    const leg = el('div', 'so-leg');
    for (const g of ['tiro', 'passos', 'salto', 'granada', 'arma', 'c4']) { const s = el('span'); const i = el('i', null, LETRA[g]); i.style.color = COR[g]; i.style.borderColor = COR[g]; s.append(i, document.createTextNode(' ' + GNOME[g])); leg.append(s); }
    box.append(leg);
    const tabs = el('div', 'rp2-seg so-tabs');
    for (const [k, t] of [['round', `Sons do round ${st.r}`], ['meus', 'Rever meus sons'], ['escuta', 'Escutar o lance'], ['grav', 'Gravação']]) { const b = el('button', SO.aba === k ? 'on' : '', t); b.onclick = () => { SO.aba = k; dash.draw('sons-painel'); }; tabs.append(b); }
    box.append(tabs);
    const corpo = el('div', 'so-corpo'); box.append(corpo);
    ({ round: abaRound, meus: abaMeus, escuta: abaEscuta, grav: abaGravacao })[SO.aba](st, corpo);
    const vw = document.getElementById('so-vw'); if (vw) vw.hidden = SO.aba !== 'grav';
  });
})();
