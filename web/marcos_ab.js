// Comparação A/B por marco: dois rounds no mesmo relógio relativo, com 0,0 s num marco escolhido em cada lado
// (explosão de uma granada, entrada numa região, 1º tiro, 1º dano, plant ou 1º contato visual estimado).
// Cada lado guarda o próprio relógio do round. O marco é preso à identidade do evento (partida + gid), não ao horário.
(function () {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const fmt = (v, d = 1) => (v == null || isNaN(+v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const rel = (t) => `${t < 0 ? '−' : '+'}${fmt(Math.abs(t))} s`;
  const relog = (t) => { const s = Math.max(0, t); return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
  const LS = { le: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, grava: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } } };
  const LSK = 'cs-pares-ab';
  const TIPOS = [['gran', 'Explosão de uma granada (ou início do fogo)'], ['regiao', 'Entrada numa região'], ['tiro1', '1º tiro do jogador'], ['dano1', '1º dano (dado ou recebido)'], ['plant', 'Plant da bomba'], ['visual', '1º contato visual estimado']];
  const GNOME = { flash: 'flashbang', smoke: 'smokegrenade', he: 'hegrenade', molotov: 'molotov', decoy: 'decoy' };
  const GROT = { flash: 'flash', smoke: 'smoke', he: 'HE', molotov: 'molotov', decoy: 'decoy' };
  const AB = { lados: [null, null], tipo: 'gran', regiao: null, t: 0, vez: 0, timer: null, escolheB: '', msg: '' };
  const redes = () => dash.draw('app-ab-marcos');
  const dados = (L) => (L ? dash.data(`rt_${L.k}_${L.r}`) : null);
  const geDe = (k, gid) => { const G = dash.data('gran_efeito'); return G.status === 'ok' && G.data ? G.data.find((g) => +g.partida === +k && g.gid === gid) : null; };
  const efeitos = (k, gid) => { const g = geDe(k, gid); if (!g || !g.efeitos) return null; try { return JSON.parse(g.efeitos); } catch (e) { return null; } };
  const jogDe = (d, p) => d.jog.find((j) => j.p === +p);
  const pts = (j) => (j._P || (j._P = j.pts.split(';').map((s) => (s ? s.split(',').map(Number) : null))));
  const posEm = (j, t) => { const P = pts(j); const i = Math.floor((t - (j.t0 || 0)) / j.dt); return i < 0 || i >= P.length ? null : P[i]; };
  const fimGrav = (d) => Math.max(...d.jog.map((j) => (j.t0 || 0) + pts(j).length * j.dt));
  const dentro = (p, R) => p && R && Math.hypot(p[0] - R.x, p[1] - R.y) <= R.raio;
  const entrada = (d, j, R, desde) => { const P = pts(j); for (let i = 0; i < P.length; i++) { const t = (j.t0 || 0) + i * j.dt; if (t >= desde && P[i] && P[i][2] > 0 && dentro(P[i], R)) return t; } return null; };

  // instante do marco num lado (ou o motivo de não haver)
  function marco(L, d) {
    const nome = (p) => (jogDe(d, p) || {}).nome || '?';
    if (AB.tipo === 'gran') { const u = d.util.find((x) => x.gid === L.gid); return u ? { t: +u.t, rot: `${GROT[u.tipo] || u.tipo} de ${u.quem} explodiu`, u } : { erro: L.gid ? 'A granada escolhida não está neste round.' : 'Escolha uma granada deste round.' }; }
    if (L.p == null) return { erro: 'Escolha o jogador deste lado.' };
    if (AB.tipo === 'regiao') { if (!AB.regiao) return { erro: 'Clique no radar para marcar a região (vale para os dois lados).' }; const t = entrada(d, jogDe(d, L.p), AB.regiao, 0); return t == null ? { erro: `${nome(L.p)} não entrou na região neste round.` } : { t, rot: `${nome(L.p)} entrou na região` }; }
    if (AB.tipo === 'tiro1') { const t = d.tiro1[String(L.p)]; return t == null || t < 0 ? { erro: `${nome(L.p)} não atirou neste round.` } : { t: +t, rot: `1º tiro de ${nome(L.p)}` }; }
    if (AB.tipo === 'dano1') { const x = d.dano.filter((h) => h.a === +L.p || h.v === +L.p).sort((a, b) => a.t - b.t)[0]; return x ? { t: +x.t, rot: `1º dano ${x.a === +L.p ? 'dado' : 'recebido'} por ${nome(L.p)}` } : { erro: `${nome(L.p)} não deu nem recebeu dano neste round.` }; }
    if (AB.tipo === 'plant') { const e = d.eventos.find((x) => x.tipo === 'plant'); return e ? { t: +e.t, rot: `plant de ${e.a || '?'}` } : { erro: 'Não houve plant neste round.' }; }
    if (AB.tipo === 'visual') {
      const j = jogDe(d, L.p); if (!j || !j.eu) return { erro: 'O contato visual estimado só existe para você, nas suas partidas.' };
      const V = dash.data('lances_vis'); if (V.status !== 'ok' || !V.data) return { erro: 'Carregando o registro de visão…' };
      const ts = V.data.filter((v) => String(v.id).startsWith(`L${d.partida}.${d.r}.`) && v.t_vi_eu != null).map((v) => +v.t_vi_eu).sort((a, b) => a - b);
      return ts.length ? { t: ts[0], rot: '1º contato visual estimado (você)' } : { erro: 'Sem contato visual registrado neste round.' };
    }
    return { erro: '?' };
  }
  // diferenças treináveis de um lado, a partir do marco
  function difs(L, d, M) {
    const out = {};
    const u = M.u; const tm = u ? (jogDe(d, u.p) || {}).meu : (jogDe(d, L.p) || {}).meu;
    if (AB.regiao && M.t != null) {
      const time = d.jog.filter((j) => j.meu === tm);
      const ent = time.map((j) => ({ n: j.nome, t: entrada(d, j, AB.regiao, M.t - 0.01) })).filter((x) => x.t != null).sort((a, b) => a.t - b.t);
      if (u) out.expl = ent[0] ? { v: ent[0].t - M.t, txt: `${ent[0].n}` } : null;
      out.seg = ent[1] ? { v: ent[1].t - M.t, txt: ent[1].n } : null;
    }
    if (u && u.tipo === 'flash') {
      const ef = efeitos(d.partida, u.gid);
      const c = ef ? ef.filter((e) => e.contato === 'cego') : null;
      out.ceg = ef == null ? { sem: true } : c.length ? { v: Math.max(...c.map((e) => e.resta_s)), txt: c.map((e) => e.nome).join(', ') } : { v: null, txt: 'ninguém ainda cego no contato' };
      out.cegos = d.cegueira.filter((c_) => c_.gid === u.gid && c_.dur >= 1 && (jogDe(d, c_.p) || {}).meu !== tm).map((c_) => `${c_.quem} ${fmt(c_.dur)} s`);
      out.ef = ef;
    }
    if (u && u.tipo === 'molotov') {
      const g = geDe(d.partida, u.gid); let m = null; try { m = g && g.mov ? JSON.parse(g.mov) : null; } catch (e) { m = null; }
      if (!m) out.fogo = { sem: true };
      else {
        const tr = m.inimigos.filter((e) => e.t_travessia != null && !['estava_no_fogo', 'outro_andar'].includes(e.classe)).sort((a, b) => a.t_travessia - b.t_travessia)[0];
        out.fogo = { trav: tr ? { v: tr.t_travessia - M.t, txt: tr.nome } : null, apro: `${m.grupo.vindo} vindo · ${m.grupo.interromperam} interromperam · ${m.grupo.atravessaram} atravessaram`, dur: m.fogo.dur_s };
      }
    }
    out.kills = d.eventos.filter((e) => e.tipo === 'kill' && +e.t >= M.t && +e.t <= M.t + 5).map((e) => `${e.a} → ${e.v} (${rel(+e.t - M.t)})`);
    return out;
  }

  // ---------- começar a partir do replay ----------
  function daqui(qual) {
    const st = window.rpSt; if (!st || !st.k) { AB.msg = 'Abra um round no replay primeiro.'; redes(); return; }
    const L = { k: +st.k, r: +st.r, tRef: +st.t };
    AB.lados[qual] = L; AB.t = 0; AB.msg = ''; AB.vez = qual;
    const d = dados(L);
    if (d.status === 'ok' && d.data) escolhePerto(L, d.data, st.t, AB.lados[1 - qual]);
    redes();
  }
  // escolha automática visível: granada do mesmo tipo mais perto do instante (o jogador vê e pode trocar)
  function escolhePerto(L, d, tRef, outro) {
    const tipo = outro && outro.gid && AB.tipo === 'gran' ? ((dados(outro).data || { util: [] }).util.find((u) => u.gid === outro.gid) || {}).tipo : 'flash';
    const meu = (u) => ((d.jog.find((j) => j.p === u.p) || {}).meu ? 0 : 1); // granadas do seu time primeiro
    const us = d.util.filter((u) => (!tipo || u.tipo === tipo) && !meu(u)).sort((a, b) => Math.abs(a.t - tRef) - Math.abs(b.t - tRef));
    if (us[0]) { L.gid = us[0].gid; L.auto = true; } else L.gid = null; // sem granada do seu time desse tipo: você escolhe
    const eu = d.jog.find((j) => j.eu) || d.jog.find((j) => j.meu); if (eu && L.p == null) L.p = eu.p;
  }
  window.csAbrirAB = (k, r, t, gid) => { AB.tipo = 'gran'; AB.vez = 0; AB.lados = [gid ? { k: +k, r: +r, tRef: +t, gid } : { k: +k, r: +r, tRef: +t }, null]; AB.t = 0; window.abMostrar('replay'); redes(); setTimeout(() => { const s = document.getElementById('ab-marcos'); if (s) s.scrollIntoView({ block: 'start' }); }, 50); };

  function candidatosB() {
    const A = AB.lados[0]; const dA = dados(A); if (!dA || dA.status !== 'ok') return [];
    const B = dash.data('rounds_busca').data || []; const iA = B.find((x) => +x.partida === A.k && +x.r === A.r) || {};
    const eu = (dA.data.jog.find((j) => j.eu) || {}); const lado = eu.lado || iA.lado;
    if (AB.escolheB === 'meu') return B.filter((x) => x.radar === dA.data.radar && x.lado === lado && !(+x.partida === A.k && +x.r === A.r)).map((x) => ({ k: +x.partida, r: +x.r, rot: `${x.data} · round ${x.r} · ${x.ganhou ? 'venceu' : 'perdeu'} · ${x.compra_meu || ''}` }));
    const T = (dash.data('trilhas_pro').data || {}).rows || []; const vis = new Set(); const out = [];
    for (const x of T) { if (x.radar !== dA.data.radar || x.lado !== lado) continue; const ch = x.k + '|' + x.r; if (vis.has(ch)) continue; vis.add(ch); out.push({ k: +x.k, r: +x.r, rot: `${x.time} · round ${x.r} · ${x.ganhou ? 'venceu' : 'perdeu'}`, pro: true }); }
    return out;
  }

  function painel(i, L, box, comum) {
    const c = el('div', 'abm-p');
    if (!L) {
      c.append(el('b', null, 'B · escolha o outro round'));
      const op = el('div', 'cp-ctl');
      for (const [v, r] of [['meu', 'Outra tentativa minha'], ['pro', 'Referência profissional']]) { const b = el('button', 'cp-bt' + (AB.escolheB === v ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { AB.escolheB = v; redes(); }; op.append(b); }
      c.append(op);
      if (AB.escolheB) {
        const cs = candidatosB(); const sel = el('select', 'abm-sel'); sel.append(new Option(cs.length ? `escolha entre ${cs.length} rounds` : 'nenhum round do mesmo mapa e lado', ''));
        for (const x of cs) sel.append(new Option(x.rot, x.k + '|' + x.r));
        sel.onchange = () => { if (!sel.value) return; const [k, r] = sel.value.split('|').map(Number); const dA = dados(AB.lados[0]); const mA = dA && dA.data ? marco(AB.lados[0], dA.data) : {}; AB.lados[1] = { k, r, tRef: mA.t != null ? mA.t : (AB.lados[0].tRef || 0), pro: k >= 900 && k < 9000 }; AB.vez = 1; redes(); };
        c.append(sel);
      }
      box.append(c); return null;
    }
    const D = dados(L);
    if (D.status !== 'ok' || !D.data) { c.append(el('p', 'note', D.status === 'missing' ? 'Não foi possível carregar este round.' : 'Carregando…')); box.append(c); return null; }
    const d = D.data;
    if (L.gid === undefined && L.tRef != null) escolhePerto(L, d, L.tRef, AB.lados[1 - i]);
    const M = marco(L, d);
    const tOrig = M.t != null ? M.t + AB.t : null; const fim = fimGrav(d);
    const B = (dash.data('rounds_busca').data || []).find((x) => +x.partida === L.k && +x.r === L.r) || {};
    const top = el('div', 'abm-top'); top.append(el('b', null, `${'AB'[i]} · ${L.k >= 900 && L.k < 9000 ? 'pro' : (B.data || 'partida ' + L.k)} · round ${L.r}${B.lado ? ' · ' + B.lado : ''}`));
    if (tOrig != null) top.append(el('span', 'abm-rel', `relógio do round ${relog(tOrig)}`));
    if (i === 1) { const tr = el('button', 'ai-linkb', 'trocar o round B'); tr.type = 'button'; tr.onclick = () => { AB.lados[1] = null; redes(); }; top.append(tr); }
    c.append(top);
    // ocorrência deste lado
    const oc = el('div', 'abm-oc');
    if (AB.tipo === 'gran') {
      const sel = el('select', 'abm-sel'); sel.setAttribute('aria-label', `Granada do lado ${'AB'[i]}`); sel.append(new Option('escolha a granada', ''));
      for (const u of d.util) { const g = geDe(d.partida, u.gid); sel.append(new Option(`${GROT[u.tipo] || u.tipo} · ${u.quem} · explodiu ${relog(u.t)}${g && g.destino ? ' · ' + (window.csNomeVis ? window.csNomeVis(d.radar, g.destino) : g.destino) : ''}`, u.gid)); }
      sel.value = L.gid || ''; sel.onchange = () => { L.gid = sel.value || null; L.auto = false; AB.t = 0; redes(); };
      oc.append(sel);
      if (L.auto && L.gid) oc.append(el('span', 'ai-dica', 'escolhida pela proximidade com o momento; troque se não for essa'));
    } else {
      const sel = el('select', 'abm-sel'); sel.setAttribute('aria-label', `Jogador do lado ${'AB'[i]}`); sel.append(new Option('escolha o jogador', ''));
      for (const j of d.jog) sel.append(new Option(`${j.nome}${j.eu ? ' (você)' : ''} · ${j.lado}`, j.p));
      sel.value = L.p == null ? '' : String(L.p); sel.onchange = () => { L.p = sel.value === '' ? null : +sel.value; AB.t = 0; redes(); };
      oc.append(sel);
    }
    c.append(oc);
    if (M.erro) { c.append(el('p', 'abm-erro', M.erro + ' Escolha outra ocorrência ou outro marco: o programa não troca sozinho.')); box.append(c); return null; }
    c.append(el('div', 'abm-marco', `0,0 s = ${M.rot} (${relog(M.t)} no round)`));
    const cob = el('div', 'abm-cob'); c.append(cob);
    const f = el('div', 'sb-fig abm-fig'); f.innerHTML = `<svg viewBox="0 0 1024 1024" width="100%"><image href="/radar/${d.radar}.png" width="1024" height="1024" opacity=".85"/><g class="abm-g"></g></svg>`;
    f.querySelector('svg').onclick = (ev) => { if (AB.tipo !== 'regiao' && !ev.shiftKey) return; const s = f.querySelector('svg'); const pt = s.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const q = pt.matrixTransform(s.getScreenCTM().inverse()); AB.regiao = { x: Math.round(q.x), y: Math.round(q.y), raio: 70 }; AB.t = 0; redes(); };
    c.append(f);
    const vb = el('button', 'ai-linkb', 'abrir este instante no replay'); vb.type = 'button'; vb.onclick = () => { window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(L.r, Math.max(0, M.t + AB.t), L.k, true); }; c.append(vb);
    box.append(c);
    return { L, d, M, g: f.querySelector('.abm-g'), cob, fim, df: difs(L, d, M) };
  }

  function desenhaP(P, comum) {
    const t = P.M.t + AB.t; let g = '';
    if (t < 0) P.cob.textContent = `⚠ antes do início do round (${rel(t)}): este lado não tem imagem aqui`;
    else if (t > P.fim) P.cob.textContent = `⚠ depois do fim da gravação deste round`;
    else P.cob.textContent = '';
    P.cob.hidden = !P.cob.textContent;
    if (AB.regiao) g += `<circle cx="${AB.regiao.x}" cy="${AB.regiao.y}" r="${AB.regiao.raio}" fill="rgba(250,204,21,.12)" stroke="#facc15" stroke-width="3" stroke-dasharray="10 6"/>`;
    const u = P.M.u;
    if (u && u.lx != null) g += `<path d="M${u.lx},${u.ly}L${u.x},${u.y}" stroke="#fff" stroke-width="3" stroke-dasharray="6 6" opacity=".8"/><circle cx="${u.lx}" cy="${u.ly}" r="7" fill="#fff"/>`;
    for (const j of P.d.jog) {
      const p = posEm(j, t); if (!p) continue;
      const cor = j.eu ? '#7cc4ff' : j.meu ? '#5fcf8a' : '#e66a6a';
      const cego = u && P.d.cegueira.some((c) => c.gid === u.gid && c.p === j.p && t >= c.t && t <= c.t + c.dur);
      g += p[2] > 0 ? `<circle cx="${p[0]}" cy="${p[1]}" r="${j.eu ? 13 : 10}" fill="${cor}" stroke="${cego ? '#fff' : '#111'}" stroke-width="${cego ? 5 : 2}"><title>${j.nome} · ${p[2]} HP${cego ? ' · cego' : ''}</title></circle>`
        : `<path d="M${p[0] - 8},${p[1] - 8}L${p[0] + 8},${p[1] + 8}M${p[0] + 8},${p[1] - 8}L${p[0] - 8},${p[1] + 8}" stroke="${cor}" stroke-width="4"/>`;
    }
    P.g.innerHTML = g;
    for (const e of P.d.util) {
      const te = +e.t; const dur = e.tipo === 'smoke' ? 18 : e.tipo === 'molotov' ? 7 : 1.5;
      if (te > t || t - te > dur) continue;
      const ic = window.rpIcone ? window.rpIcone(GNOME[e.tipo] || e.tipo, '', 34) : null;
      const svg = ic && (ic.tagName === 'svg' ? ic : ic.querySelector && ic.querySelector('svg'));
      if (svg) { const s = svg.cloneNode(true); s.setAttribute('x', e.x - 17); s.setAttribute('y', e.y - 17); s.setAttribute('width', 34); s.setAttribute('height', 34); s.style.color = e.gid === (u || {}).gid ? '#facc15' : '#fff'; P.g.append(s); }
      else { const cc = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); cc.setAttribute('cx', e.x); cc.setAttribute('cy', e.y); cc.setAttribute('r', 14); cc.setAttribute('fill', e.gid === (u || {}).gid ? '#facc15' : '#ddd'); P.g.append(cc); }
    }
  }

  dash.draw('app-ab-marcos', (box) => {
    box.replaceChildren();
    if (AB.timer && !document.body.contains(box)) { clearInterval(AB.timer); AB.timer = null; }
    const ini = el('div', 'cp-ctl');
    const bA = el('button', 'cp-bt', AB.lados[0] ? 'Trocar A pelo momento do replay' : 'Usar o momento do replay como A'); bA.type = 'button'; bA.onclick = () => daqui(0);
    ini.append(bA);
    if (AB.lados[0]) { const bB = el('button', 'cp-bt', 'Usar o momento do replay como B'); bB.type = 'button'; bB.onclick = () => daqui(1); ini.append(bB); }
    const sv = LS.le(LSK, []);
    if (sv.length) { const s = el('select', 'abm-sel'); s.setAttribute('aria-label', 'Comparações salvas'); s.append(new Option(`Reabrir comparação salva (${sv.length})`, '')); for (const x of sv) s.append(new Option(x.nome, x.id)); s.onchange = () => reabre(s.value); ini.append(s); }
    box.append(ini);
    if (AB.msg) box.append(el('p', 'note', AB.msg));
    if (!AB.lados[0]) { box.append(el('p', 'note', 'Abra no replay o round que quer estudar (por exemplo, um caso do "Como foi calculado?" de uma meta), pause no momento e clique em "Usar o momento do replay como A". Depois escolha B: outra tentativa sua ou uma referência profissional.')); return; }
    const ctl = el('div', 'br-ctl abm-ctl');
    const tp = el('select', 'abm-sel'); tp.setAttribute('aria-label', 'Marco (0,0 s)'); for (const [v, r] of TIPOS) tp.append(new Option('0,0 s = ' + r, v)); tp.value = AB.tipo; tp.onchange = () => { AB.tipo = tp.value; AB.t = 0; redes(); };
    const inv = el('button', 'cp-bt', '⇄ Inverter A/B'); inv.type = 'button'; inv.disabled = !AB.lados[1]; inv.onclick = () => { AB.lados.reverse(); AB.vez = 1 - AB.vez; redes(); };
    ctl.append(tp, inv); box.append(ctl);
    const grade = el('div', 'abm-grade' + (AB.vez ? ' vez-b' : ''));
    const P = [painel(0, AB.lados[0], grade), painel(1, AB.lados[1], grade)];
    const tg = el('div', 'abm-vez');
    for (const v of [0, 1]) { const b = el('button', 'cp-bt' + (AB.vez === v ? ' on' : ''), `Ver ${'AB'[v]}`); b.type = 'button'; b.setAttribute('aria-pressed', String(AB.vez === v)); b.onclick = () => { AB.vez = v; grade.classList.toggle('vez-b', v === 1); tg.querySelectorAll('button').forEach((x, i) => { x.classList.toggle('on', i === v); x.setAttribute('aria-pressed', String(i === v)); }); }; tg.append(b); }
    box.append(tg, grade);
    const ok = P.filter(Boolean);
    if (ok.length) {
      const tmin = Math.min(...ok.map((p) => -p.M.t)), tmax = Math.max(...ok.map((p) => p.fim - p.M.t));
      const rel_ = el('div', 'br-ctl');
      const play = el('button', 'ai-tre-b', AB.timer ? '❚❚ Pausar' : '▶ Tocar'); play.type = 'button';
      const sl = el('input'); sl.type = 'range'; sl.min = Math.floor(tmin); sl.max = Math.ceil(tmax); sl.step = 0.25; sl.value = AB.t; sl.className = 'cr-sl'; sl.setAttribute('aria-label', 'Tempo relativo ao marco');
      const lb = el('span', 'cr-tlbl'); const st = (n) => { const b = el('button', 'cp-bt', n > 0 ? `+${fmt(n, 2)} s` : `−${fmt(-n, 2)} s`); b.type = 'button'; b.onclick = () => { AB.t += n; sl.value = AB.t; tudo(); }; return b; };
      const z = el('button', 'cp-bt', '0,0'); z.type = 'button'; z.onclick = () => { AB.t = 0; sl.value = 0; tudo(); };
      const tudo = () => { lb.textContent = `${rel(AB.t)} do marco`; for (const p of ok) desenhaP(p); ok.forEach((p) => { const r = p.g.closest('.abm-p').querySelector('.abm-rel'); if (r) r.textContent = `relógio do round ${relog(p.M.t + AB.t)}`; }); };
      sl.oninput = () => { AB.t = +sl.value; tudo(); };
      play.onclick = () => { if (AB.timer) { clearInterval(AB.timer); AB.timer = null; play.textContent = '▶ Tocar'; return; } play.textContent = '❚❚ Pausar'; AB.timer = setInterval(() => { AB.t += 0.25; if (AB.t > tmax) AB.t = tmin; sl.value = AB.t; tudo(); if (!document.body.contains(sl)) { clearInterval(AB.timer); AB.timer = null; } }, 250); };
      rel_.append(play, st(-0.5), z, st(0.5), sl, lb); box.append(rel_);
      tudo();
    }
    if (ok.length === 2) {
      const [a, b] = ok;
      const t = el('div', 'abm-dif'); t.append(el('h4', null, 'Diferenças que dá para treinar'));
      const linha = (rot, def, va, vb, un) => { const w = el('div', 'abm-dl'); w.append(el('b', null, rot), el('span', 'ai-dica', def)); const g = el('div', 'abm-dv'); g.append(el('span', null, `A: ${va}`), el('span', null, `B: ${vb}`)); w.append(g); t.append(w); };
      const v = (x, f) => (x == null ? 'não aconteceu' : x.sem ? 'sem dado' : x.v == null ? x.txt : `${f(x.v)} (${x.txt})`);
      if (AB.tipo === 'gran') linha('Explosão → entrada', 'da explosão até o 1º jogador do time de quem lançou entrar na região marcada', AB.regiao ? v(a.df.expl, (n) => fmt(n) + ' s') : 'marque a região', AB.regiao ? v(b.df.expl, (n) => fmt(n) + ' s') : 'marque a região');
      linha('Chegada do 2º jogador', 'tempo do marco até o 2º jogador do mesmo time entrar na região', AB.regiao ? v(a.df.seg, (n) => rel(n)) : 'marque a região', AB.regiao ? v(b.df.seg, (n) => rel(n)) : 'marque a região');
      if (a.M.u && a.M.u.tipo === 'flash' || b.M.u && b.M.u.tipo === 'flash') linha('Cegueira restante no contato', 'maior cegueira que ainda restava num inimigo no 1º contato dele com o time (estimada)', v(a.df.ceg, (n) => fmt(n) + ' s'), v(b.df.ceg, (n) => fmt(n) + ' s'));
      if ((a.M.u && a.M.u.tipo === 'molotov') || (b.M.u && b.M.u.tipo === 'molotov')) {
        const fo = (x) => (!x.df.fogo ? 'não é fogo' : x.df.fogo.sem ? 'sem dado (aguardando reanálise)' : x.df.fogo.trav ? `${rel(x.df.fogo.trav.v)} (${x.df.fogo.trav.txt})` : 'ninguém atravessou');
        linha('1ª travessia adversária', 'tempo do início do fogo até o 1º adversário passar pela área do fogo', fo(a), fo(b));
        linha('Aproximação', 'adversários que vinham em direção ao fogo e o que fizeram; duração do fogo', a.df.fogo && !a.df.fogo.sem ? `${a.df.fogo.apro} · fogo ${fmt(a.df.fogo.dur)} s` : '—', b.df.fogo && !b.df.fogo.sem ? `${b.df.fogo.apro} · fogo ${fmt(b.df.fogo.dur)} s` : '—');
      }
      const mais = el('details', 'abm-mais'); mais.append(el('summary', null, 'Outras diferenças'));
      for (const [i, p] of [[0, a], [1, b]]) { mais.append(el('b', null, 'AB'[i])); if (p.df.cegos) mais.append(el('div', 'ai-dica', `Inimigos cegados (1 s ou mais): ${p.df.cegos.join(', ') || 'nenhum'}`)); mais.append(el('div', 'ai-dica', `Kills nos 5 s após o marco: ${p.df.kills.join('; ') || 'nenhuma'}`)); }
      t.append(mais);
      const sv_ = el('button', 'ai-b md-prim', 'Salvar esta comparação'); sv_.type = 'button';
      sv_.onclick = () => { const nome = (window.prompt ? window.prompt('Nome da comparação', `${TIPOS.find((x) => x[0] === AB.tipo)[1]} · ${a.M.rot} × ${b.M.rot}`) : null); if (nome === null) return; const L_ = LS.le(LSK, []); const id = 'AB' + Date.now(); const lim = (L) => ({ k: L.k, r: L.r, gid: L.gid || null, p: L.p == null ? null : L.p }); L_.unshift({ id, nome: nome || id, em: Date.now(), tipo: AB.tipo, regiao: AB.regiao, t: AB.t, a: lim(a.L), b: lim(b.L) }); LS.grava(LSK, L_.slice(0, 100)); AB.msg = 'Comparação salva. Ela vai junto no backup.'; redes(); };
      t.append(sv_); box.append(t);
    }
  });
  function reabre(id) {
    const x = LS.le(LSK, []).find((y) => y.id === id); if (!x) return;
    if (typeof x.a.k === 'string' || typeof x.b.k === 'string') { AB.msg = 'Uma das partidas desta comparação ainda está aguardando a demo neste PC.'; redes(); return; }
    AB.tipo = x.tipo; AB.regiao = x.regiao; AB.t = x.t || 0; AB.lados = [{ ...x.a }, { ...x.b }]; AB.msg = `Reaberta: ${x.nome}`; redes();
  }
  window.csAB = AB;
})();
