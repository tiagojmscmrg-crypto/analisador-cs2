// onda 10: lance como unidade de análise
// - dataset "lances": um registro por confronto (você x um adversário: tiros, danos e eliminação agrupados)
//   e por momento do Coach sem duelo; dataset "rounds_deb": resumo por round
// - Debrief da partida: topo (mapa, placar, lado inicial), acerto / decisão / foco com evidência, comparação
//   com o seu histórico e com os outros 9 jogadores, faixa de rounds com filtros, detalhe do round
// - cartão de lance: onde, o que havia antes, o que mudou, o que observar; fato registrado x estimativa x Coach
// - "Ver lance" abre o replay pelo seu lado, pelo adversário ou na visão completa; "Voltar ao cartão" restaura tudo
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
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };

  const MOTIVO = { t_killed: 'TRs eliminados', ct_killed: 'CTs eliminados', bomb_exploded: 'bomba explodiu', bomb_defused: 'bomba desarmada', time_ran_out: 'tempo esgotado', ct_surrender: 'rendição', t_surrender: 'rendição' };
  const COMPRA = { pistol: 'pistol', eco: 'eco', force: 'force', full: 'compra cheia', semi: 'meia compra' };
  const ARMA = { ak47: 'AK-47', m4a1_silencer: 'M4A1-S', m4a1: 'M4A4', usp_silencer: 'USP-S', awp: 'AWP', glock: 'Glock-18', deagle: 'Desert Eagle', mac10: 'MAC-10', mp9: 'MP9', galilar: 'Galil AR', famas: 'FAMAS', ssg08: 'SSG 08', hkp2000: 'P2000', p250: 'P250', tec9: 'Tec-9', fiveseven: 'Five-SeveN', elite: 'Dual Berettas', cz75a: 'CZ75-Auto', mp7: 'MP7', ump45: 'UMP-45', p90: 'P90', aug: 'AUG', sg556: 'SG 553', xm1014: 'XM1014', mag7: 'MAG-7', nova: 'Nova', negev: 'Negev', mp5sd: 'MP5-SD', inferno: 'fogo', hegrenade: 'HE' };
  const arma = (a) => { const s = String(a || '').replace('weapon_', ''); return ARMA[s] || (/knife|bayonet/.test(s) ? 'faca' : s); };
  const GR_PT = { 'Smoke Grenade': 'smoke', Flashbang: 'flash', 'High Explosive Grenade': 'HE', Molotov: 'molotov', 'Incendiary Grenade': 'incendiária', 'Decoy Grenade': 'decoy', 'C4 Explosive': 'C4' };
  const objPt = (s) => GR_PT[s] || s;

  // ---------- estado (sobrevive a redesenhos e à ida ao replay) ----------
  const LC = { k: null, round: null, filtro: carrega('cs-deb-filtro', ''), aberto: null, pers: 'eu', ativo: null, aplicado: false };
  window.csLance = LC;

  function tabela(nome) { const d = dash.data(nome); return d && d.status === 'ok' ? d.data : null; }
  function lancesDe(k) {
    const L = tabela('lances'); if (!L) return null;
    if (!LC._L || LC._L.src !== L) {
      const por = new Map();
      for (const r of L) { const o = { ...r }; for (const c of ['partida', 'r', 't0', 't_int', 't_tiro1', 't_dano1', 't_elim', 't_troca', 't_fim', 'adv_p', 'eu_p', 'eu_x', 'eu_y', 'eu_yaw', 'eu_hp', 'eu_lw', 'adv_x', 'adv_y', 'adv_yaw', 'adv_hp', 'adv_lw', 'dist_m', 'vivos_meu', 'vivos_adv', 'colega_m', 'colegas_15', 'tiros_eu', 'tiros_adv', 'dano_eu', 'dano_adv', 'prob_antes', 'prob_depois', 'eu_ar', 'adv_ar']) o[c] = num(r[c]); por.set(r.id, o); }
      LC._L = { src: L, por, lista: [...por.values()] };
    }
    return k == null ? LC._L.lista : LC._L.lista.filter((l) => l.partida === +k);
  }
  const lancePorId = (id) => { lancesDe(null); return LC._L ? LC._L.por.get(id) : null; };
  const delta = (l) => (l.prob_antes != null && l.prob_depois != null ? 100 * (l.prob_depois - l.prob_antes) : null);
  const partidaSel = () => String((window.csAba && window.csAba.partida) || '');

  // ---------- quem escolher para o topo ----------
  function destaques(k) {
    const ls = lancesDe(k) || [];
    const comD = ls.filter((l) => delta(l) != null);
    const acertos = comD.filter((l) => l.coach_tipo === 'ok' || (l.tipo === 'duelo' && l.resultado === 'venceu')).sort((a, b) => delta(b) - delta(a));
    const erros = comD.filter((l) => l.coach_tipo === 'erro' || (l.tipo === 'duelo' && l.resultado === 'morreu')).sort((a, b) => delta(a) - delta(b));
    const acerto = acertos[0] || ls.find((l) => l.coach_tipo === 'ok') || null;
    const decisao = erros.find((l) => l.coach_tipo === 'erro') || erros[0] || null;
    // foco: categoria de erro do Coach mais frequente nesta partida, comparada com o histórico
    const todos = lancesDe(null) || [];
    const nPart = new Set(todos.map((l) => l.partida)).size;
    const cont = d3.rollup(ls.filter((l) => l.coach_tipo === 'erro'), (v) => v.length, (l) => l.coach_cat);
    let foco = null;
    for (const [cat, n] of cont) {
      const hist = todos.filter((l) => l.coach_tipo === 'erro' && l.coach_cat === cat && l.partida !== +k).length / Math.max(1, nPart - 1);
      const ex = ls.filter((l) => l.coach_tipo === 'erro' && l.coach_cat === cat).sort((a, b) => (delta(a) || 0) - (delta(b) || 0));
      const ev = ex.find((l) => !decisao || l.id !== decisao.id) || ex[0];
      if (!foco || n > foco.n || (n === foco.n && n - hist > foco.n - foco.hist)) foco = { cat, n, hist, ev, tit: ev.coach_tit, fix: ev.coach_fix };
    }
    return { acerto, decisao, foco, nPart };
  }
  const CAT_NOME = { sozinho: 'morte sem colega para trocar', abertura: 'abertura perdida', entrada: 'entrada sem utilitária', flash_aliado: 'flash no companheiro', posplant: 'pós-plant', retake: 'retake', troca: 'troca', kill: 'kill', bolso: 'morte com utilitária no bolso' };

  // ---------- comparação: histórico e outros jogadores da partida ----------
  function comparacao(k) {
    const P = tabela('partidas'), PL = tabela('placar'); if (!P || !PL) return null;
    const minha = P.find((p) => +p.partida === +k); if (!minha) return null;
    const outras = P.filter((p) => +p.partida !== +k);
    const s = (rows, c) => rows.reduce((a, r) => a + (+r[c] || 0), 0);
    // KAST (web/js/kast.js): média sobre a base única, só com valores da versão 2 sem rounds indeterminados; a
    // agregação guarda se inclui estimativa e a cobertura
    const K = window.csKast;
    // sem kills ou sem aberturas, a taxa não existe: nunca 0% (ausente não vira zero)
    const tx = (a, b) => (b > 0 ? (100 * a) / b : null);
    const taxa = (rows) => ({ adr: s(rows, 'dano') / s(rows, 'rounds'), kast: K.agrega(rows, 'kast_rounds').pct, kastAg: K.agrega(rows, 'kast_rounds'), hs: tx(s(rows, 'hs'), s(rows, 'kills')),
      abert: tx(s(rows, 'entry_k'), s(rows, 'entry_k') + s(rows, 'entry_d')), abertN: s(rows, 'entry_k') + s(rows, 'entry_d'), kd: s(rows, 'kills') / Math.max(1, s(rows, 'deaths')) });
    const eu = taxa([minha]), hist = taxa(outras);
    const jog = PL.filter((r) => +r.partida === +k && !bool(r.eu));
    const tj = (rows) => ({ adr: s(rows, 'dano') / s(rows, 'rounds'), kast: K.agrega(rows, 'kast').pct, kastAg: K.agrega(rows, 'kast'), hs: tx(s(rows, 'hs'), s(rows, 'kills')),
      abert: tx(s(rows, 'abert_k'), s(rows, 'abert_k') + s(rows, 'abert_d')), abertN: s(rows, 'abert_k') + s(rows, 'abert_d'), kd: s(rows, 'kills') / Math.max(1, s(rows, 'deaths')) });
    // desta partida com rounds indeterminados: a faixa no lugar do valor (fora das médias)
    const b = +minha.kast_base, kmin = minha.kast_rounds_min, kmax = minha.kast_rounds_max;
    eu.kastFaixa = minha.kast_estado === 'indeterminado' && b > 0 && kmin != null && kmax != null ? `${Math.round((100 * kmin) / b)}–${Math.round((100 * kmax) / b)}%` : null;
    return { eu, hist, outros: tj(jog), nHist: outras.length, nJog: jog.length, rounds: +minha.rounds, abertEu: eu.abertN };
  }

  // ---------- miniatura do radar ----------
  const VB = { de_dust2: [30, 0, 966, 1024], de_inferno: [46, 43, 949, 928], de_mirage: [84, 133, 883, 762], de_cache: [7, 152, 982, 747], de_nuke: [39, 256, 985, 537], de_ancient: [104, 53, 792, 906], de_anubis: [132, 4, 776, 1004] };
  function radarImg(l) { const R = window.CS_RADAR_FB || {}; const lw = l.radar === 'de_nuke' && l.eu_lw === 1; return R[lw ? 'de_nuke_lower' : l.radar] || R[l.radar]; }
  function outros(l) { return String(l.outros || '').split(';').filter(Boolean).map((s) => { const p = s.split(':'); const n = p.length - 4; return { nome: p.slice(0, n).join(':'), lado: p[n], x: +p[n + 1], y: +p[n + 2], yaw: +p[n + 3] }; }); }
  function mini(l, tam) {
    const pts = [[l.eu_x, l.eu_y]]; if (l.adv_x != null) pts.push([l.adv_x, l.adv_y]);
    const cx = d3.mean(pts, (p) => p[0]), cy = d3.mean(pts, (p) => p[1]);
    const span = Math.max(220, 1.7 * Math.max(Math.abs((l.adv_x ?? cx) - l.eu_x), Math.abs((l.adv_y ?? cy) - l.eu_y)));
    const x0 = cx - span / 2, y0 = cy - span / 2;
    const s = sv('svg', { viewBox: `${x0} ${y0} ${span} ${span}`, class: 'lc-mini', role: 'img', width: tam, height: tam });
    s.setAttribute('aria-label', `Radar no início do lance: você ${l.lugar ? 'em ' + l.lugar : ''}${l.adv ? `, ${l.adv} ${l.lugar_adv ? 'em ' + l.lugar_adv : ''}` : ''}`);
    s.append(sv('rect', { x: x0, y: y0, width: span, height: span, fill: '#0b0f14' }));
    const img = radarImg(l); if (img) s.append(sv('image', { href: img, x: 0, y: 0, width: 1024, height: 1024, class: 'lc-rimg' }));
    const k = span / 260;  // traços proporcionais ao zoom
    // nomes das posições em volta
    const CO = (window.CS_CALLOUTS || {})[l.radar];
    if (CO) for (const [x, y, n] of CO) if (x > x0 + 10 && x < x0 + span - 10 && y > y0 + 10 && y < y0 + span - 10) { const t = sv('text', { x, y, class: 'lc-co', 'font-size': 11 * k, 'text-anchor': 'middle' }); t.textContent = String(n).replace('|', ' '); s.append(t); }
    const seta = (x, y, yaw, cor, r) => { const a = yaw * Math.PI / 180; s.append(sv('line', { x1: x, y1: y, x2: x + 3.2 * r * Math.cos(a), y2: y - 3.2 * r * Math.sin(a), stroke: cor, 'stroke-width': 1.6 * k, 'stroke-linecap': 'round' })); };
    for (const o of outros(l)) { if (o.x < x0 || o.x > x0 + span || o.y < y0 || o.y > y0 + span) continue; const cor = o.lado === 'c' ? '#5aa9f5' : '#ff6b7a'; seta(o.x, o.y, o.yaw, cor, 5 * k); s.append(sv('circle', { cx: o.x, cy: o.y, r: 4.2 * k, fill: cor, stroke: '#0b0f14', 'stroke-width': k })); }
    if (l.adv_x != null) {
      s.append(sv('line', { x1: l.eu_x, y1: l.eu_y, x2: l.adv_x, y2: l.adv_y, stroke: '#ffffff', 'stroke-width': k, 'stroke-dasharray': `${4 * k} ${3 * k}`, opacity: 0.55 }));
      seta(l.adv_x, l.adv_y, l.adv_yaw, '#ff6b7a', 6 * k);
      s.append(sv('circle', { cx: l.adv_x, cy: l.adv_y, r: 6 * k, fill: '#ff6b7a', stroke: '#0b0f14', 'stroke-width': 1.2 * k }));
    }
    seta(l.eu_x, l.eu_y, l.eu_yaw, '#F2C35B', 6 * k);
    s.append(sv('circle', { cx: l.eu_x, cy: l.eu_y, r: 7 * k, fill: '#F2C35B', stroke: '#0b0f14', 'stroke-width': 1.2 * k }));
    s.append(sv('circle', { cx: l.eu_x, cy: l.eu_y, r: 11 * k, fill: 'none', stroke: '#F2C35B', 'stroke-width': 1.2 * k }));
    return s;
  }

  // ---------- cartão do lance ----------
  const TAG = { fato: ['Registrado', 'lc-t-f'], est: ['Estimativa', 'lc-t-e'], coach: ['Coach', 'lc-t-c'] };
  function linha(box, tag, rot, txt) { const p = el('div', 'lc-l'); const t = el('span', 'lc-tag ' + TAG[tag][1], TAG[tag][0]); p.append(t, el('b', null, rot + ' '), document.createTextNode(txt)); box.append(p); return p; }
  const fmtKills = (s, l) => String(s).split(' | ').map((x) => { const m = x.match(/^([\d.]+)s (.*) \((\w+)\)$/); return m ? `${relogio(+m[1], l && l.partida, l && l.r)}: ${m[2].replace(' → ', ' eliminou ')} (${arma(m[3])})` : x; }).join('; ');
  function eventosDe(l) { return String(l.eventos || '').split(';').filter(Boolean).map((s) => { const [t, tipo, a, v, x] = s.split(':'); return { t: +t, tipo, a, v, x }; }); }
  function tituloLance(l) {
    if (l.tipo === 'momento') return l.coach_tit || 'Momento';
    const r = l.resultado === 'venceu' ? `Você venceu ${l.adv}` : l.resultado === 'morreu' ? `Você morreu para ${l.adv}` : `Troca de dano com ${l.adv}, sem eliminação`;
    return `${r}${l.lugar ? ' · ' + l.lugar : ''}`;
  }
  function cartao(l, opts) {
    const c = el('article', 'lc-card'); c.dataset.id = l.id;
    const d = delta(l);
    const top = el('div', 'lc-top');
    top.append(mini(l, opts && opts.tam ? opts.tam : 230));
    const h = el('div', 'lc-h');
    const chip = el('span', 'lc-chip ' + (l.coach_tipo === 'ok' || l.resultado === 'venceu' ? 'ok' : l.coach_tipo === 'erro' || l.resultado === 'morreu' ? 'erro' : 'neu'), opts && opts.rot ? opts.rot : l.tipo === 'duelo' ? 'Duelo' : 'Momento');
    h.append(chip, el('div', 'lc-ti', tituloLance(l)), el('div', 'lc-sub', `Partida #${l.partida} · round ${l.r} · ${relogio(l.t0, l.partida, l.r)} (${n1(l.t0, 1)} s de round)`));
    if (d != null) {
      const dd = el('div', 'lc-d ' + (d > 0 ? 'pos' : 'neg'), pp(d));
      dd.title = 'Variação da chance estimada do seu time ganhar o round';
      const ds = el('div', 'lc-ds', `chance estimada do time: ${n1(100 * l.prob_antes, 0)}% → ${n1(100 * l.prob_depois, 0)}% (${l.prob_fonte === 'coach' ? 'modelo do Coach' : 'curva de chance'})`);
      h.append(dd, ds);
    }
    const bts = el('div', 'lc-bts');
    const ver = (pers, t, rot, cls) => { const b = el('button', cls || 'db-mc-ver', rot); b.onclick = () => abreReplay(l, pers, t); return b; };
    bts.append(ver('eu', null, '▸ Ver lance pelo seu lado', 'qz-next'));
    if (l.tipo === 'duelo') bts.append(ver('adv', null, '▸ Pelo adversário'));
    bts.append(ver('tudo', null, '▸ Visão completa'));
    h.append(bts);
    top.append(h); c.append(top);

    const col = el('div', 'lc-cols');
    // 1. onde
    const b1 = el('section', 'lc-b'); b1.append(el('h4', null, 'Onde aconteceu'));
    linha(b1, 'fato', 'Você:', `${l.lugar || 'posição sem nome'}${l.eu_hp != null ? `, ${l.eu_hp} de vida` : ''}${l.eu_ar ? ` e ${l.eu_ar} de colete` : ''}.`);
    if (l.adv) linha(b1, 'fato', `${l.adv}:`, `${l.lugar_adv || 'posição sem nome'}${l.adv_hp != null ? `, ${l.adv_hp} de vida` : ''}; a ${n1(l.dist_m, 1)} m de você (distância em linha reta no radar).`);
    if (l.radar === 'de_nuke') linha(b1, 'fato', 'Andar:', `você no ${l.eu_lw ? 'de baixo' : 'de cima'}${l.adv ? `, ${l.adv} no ${l.adv_lw ? 'de baixo' : 'de cima'}` : ''} (marcação de andar do quadro do replay; não é a altura exata).`);
    col.append(b1);
    // 2. o que havia antes
    const b2 = el('section', 'lc-b'); b2.append(el('h4', null, 'O que havia antes'));
    linha(b2, 'fato', 'Vivos:', `${l.vivos_meu} do seu time × ${l.vivos_adv} do adversário.`);
    const inv = String(l.eu_inv || '').split('|').filter((x) => x && !/knife/.test(x)).map(objPt);
    linha(b2, 'fato', 'Sua mão e inventário:', `${objPt(l.eu_arma) || '—'} em mãos; carregava ${inv.join(', ') || 'nada além da faca'}.`);
    if (l.adv) linha(b2, 'fato', `${l.adv}:`, `${objPt(l.adv_arma) || '—'} em mãos.`);
    if (l.colega) linha(b2, 'fato', 'Colega mais perto:', `${l.colega} a ${n1(l.colega_m, 1)} m no plano; ${l.colegas_15 || 0} colega${l.colegas_15 === 1 ? '' : 's'} a até 15 m no plano (sem altura nem visão conferidas).`);
    else linha(b2, 'fato', 'Colegas:', 'nenhum colega vivo neste instante.');
    linha(b2, 'fato', 'Utilitária de colega:', l.util_col ? l.util_col + '.' : 'nenhuma estourou a até 25 m de você ou do adversário entre 3 s antes e 2 s depois.');
    if (l.util_minha) linha(b2, 'fato', 'Sua utilitária:', l.util_minha + '.');
    if (l.antes) linha(b2, 'fato', 'Kills anteriores no round:', fmtKills(l.antes, l) + '.');
    col.append(b2);
    // 3. o que mudou
    const b3 = el('section', 'lc-b'); b3.append(el('h4', null, 'O que mudou'));
    if (l.tipo === 'duelo') {
      if (l.t_tiro1 != null) linha(b3, 'fato', '1º tiro:', `${l.quem_tiro1 === 'eu' ? 'seu' : 'de ' + l.adv} aos ${n1(l.t_tiro1, 2)} s (${l.tiros_eu || 0} tiro${l.tiros_eu === 1 ? '' : 's'} seu${l.tiros_eu === 1 ? '' : 's'}, ${l.tiros_adv || 0} dele no confronto).`);
      const ev = eventosDe(l);
      const lst = ev.map((e) => `${n1(e.t, 2)} s ${e.tipo === 'kill' ? `${e.a} eliminou ${e.v} (${arma(e.x)})` : `${e.a} acertou ${e.v} (${Math.round(+e.x)} de dano)`}`);
      linha(b3, 'fato', 'Sequência:', lst.join(' · ') + '.');
      if (l.t_tiro1 != null && l.t_dano1 != null) linha(b3, 'fato', 'Tempo até o 1º dano:', `${Math.round(1000 * (l.t_dano1 - l.t_tiro1))} ms entre o 1º tiro registrado e o 1º dano registrado (resolução dos registros: cerca de 16 ms).`);
      if (l.t_troca != null) linha(b3, 'fato', 'Troca:', `${l.quem_troca} trocou ${n1(l.t_troca - l.t_elim, 1)} s depois.`);
      else if (l.resultado === 'morreu') linha(b3, 'fato', 'Troca:', 'ninguém matou o seu matador em até 5 s.');
    }
    if (l.depois) linha(b3, 'fato', 'Kills seguintes no round:', fmtKills(l.depois, l) + '.');
    if (d != null) linha(b3, 'est', 'Chance do time:', `${n1(100 * l.prob_antes, 0)}% → ${n1(100 * l.prob_depois, 0)}% = ${pp(d)}; é a estimativa do modelo do painel a partir de vivos, equipamento, tempo e bomba; não é um registro da demo.`);
    col.append(b3);
    // 4. o que observar
    const b4 = el('section', 'lc-b'); b4.append(el('h4', null, 'O que observar no replay'));
    if (l.coach_tx) linha(b4, 'coach', 'Leitura do Coach:', l.coach_tx);
    if (l.coach_fix) linha(b4, 'coach', 'Como corrigir:', l.coach_fix);
    // checagens antes de concluir que a granada no bolso foi o erro
    if (/sem usar|granada|utilit/.test(l.coach_tx || '') && l.tipo === 'duelo') {
      const chk = [];
      chk.push(l.util_col ? `havia utilitária de colega chegando (${l.util_col.split(' | ').length})` : 'não havia utilitária de colega registrada perto');
      chk.push(l.colegas_15 ? `${l.colegas_15} colega${l.colegas_15 > 1 ? 's' : ''} a até 15 m no plano (proximidade observada; altura e visão do inimigo não conferidas, então não dá para afirmar que a troca era possível)` : 'nenhum colega a até 15 m, nem no plano: não havia quem trocasse');
      chk.push(/Grenade|Molotov|Flashbang/.test(l.eu_arma || '') ? `você estava com ${objPt(l.eu_arma)} na mão no 1º tiro: pode ter sido pego no meio do arremesso` : 'você estava com arma na mão, não com granada');
      linha(b4, 'est', 'Antes de concluir:', `granada no inventário, sozinha, não basta para classificar a decisão. Neste lance ${chk.join('; ')}. Comunicação de voz não está na demo.`);
    }
    if (l.tipo === 'duelo') linha(b4, 'est', 'Olhe no replay:', 'quem viu primeiro (o radar 2D não mostra paredes), se dava para esperar a utilitária ou o colega, e para onde cada um mirava no 1º tiro.');
    col.append(b4);
    c.append(col);
    return c;
  }

  // ---------- ida ao replay e volta ao cartão ----------
  function abreReplay(l, pers, t) {
    LC.ativo = { id: l.id, k: l.partida, r: l.r }; LC.pers = pers; LC.aberto = l.id; LC.k = l.partida; LC.round = l.r;
    const card = document.querySelector(`.lc-card[data-id="${CSS.escape(l.id)}"]`);
    const nav = window.csNav;
    if (nav) { nav.clique = card || null; nav.cliqueT = Date.now(); }
    window.abMostrar('replay');
    if (nav && nav.origem) {
      const secs = [...document.querySelectorAll('.cs [data-aba="debrief"]')];
      const sec = card && card.closest('[data-aba]');
      nav.origem.alvo = { si: Math.max(0, secs.indexOf(sec)), cls: 'lc-card', idx: 0, chave: card ? card.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : '', texto: tituloLance(l) };
    }
    const ini = t != null ? t : Math.max(0, l.t0 - 3);
    window.rpIrPara(l.r, ini, l.partida, true);
    barraPers();
  }

  // perspectiva no replay: seu lado, adversário ou completa
  const secRp = document.getElementById('replay');
  let bp = null;
  function barraPers() {
    if (!secRp) return;
    if (!bp) { bp = el('div', 'lc-pers'); bp.setAttribute('role', 'region'); bp.setAttribute('aria-label', 'Perspectiva do lance'); const alvo = secRp.querySelector('[data-draw="replay"]'); if (alvo) alvo.before(bp); else secRp.append(bp); }
    const a = LC.ativo, st = window.rpSt;
    const l = a && lancePorId(a.id);
    bp.hidden = !l;
    if (!l) return;
    bp.replaceChildren();
    const seg = el('div', 'rp2-seg lc-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Perspectiva');
    for (const [k, t] of [['eu', 'Seu lado'], ['adv', `Lado de ${l.adv || 'adversário'}`], ['tudo', 'Visão completa']]) {
      if (k === 'adv' && l.tipo !== 'duelo') continue;
      const b = el('button', LC.pers === k ? 'on' : '', t); b.setAttribute('aria-pressed', String(LC.pers === k)); b.onclick = () => { LC.pers = k; barraPers(); if (st && st.render) st.render(); }; seg.append(b);
    }
    const marcos = el('div', 'lc-marcos');
    const m = [['Antes do contato', Math.max(0, l.t0 - 3)], ['1º tiro', l.t_tiro1], ['1º dano', l.t_dano1], ['Eliminação', l.t_elim], ['Possível troca', l.t_troca]];
    for (const [rot, t] of m) { if (t == null) continue; const b = el('button', 'rp2-btn', `${rot} · ${n1(t, 2)} s`); b.onclick = () => window.rpIrPara(l.r, Math.max(0, t - (rot === 'Antes do contato' ? 0 : 0.25)), l.partida, true); marcos.append(b); }
    const txt = el('div', 'lc-ptx', LC.pers === 'tudo' ? 'Visão completa: todos os jogadores, como a demo registrou.'
      : `Radar 2D orientado ao ${LC.pers === 'eu' ? 'seu lado' : 'lado de ' + l.adv}: o outro time some, e ${LC.pers === 'eu' ? l.adv || 'o adversário' : 'você'} aparece só entre o 1º tiro ou dano registrado neste duelo e a eliminação. Não é estimativa de visibilidade nem gravação em primeira pessoa.`);
    bp.append(el('b', 'lc-pt', 'Lance aberto'), seg, marcos, txt);
  }
  function aplicaPers(st, T) {
    const a = LC.ativo;
    const vale = a && st && +st.k === +a.k && +st.r === +a.r && LC.pers !== 'tudo';
    if (!vale) {
      if (LC.aplicado) { st.gPl.selectAll('g.pl').style('display', null); for (const [, c] of st.cards || []) c.c.style.visibility = ''; LC.aplicado = false; }
      return;
    }
    const l = lancePorId(a.id); if (!l) return;
    const o = st.idx.get(+st.r); if (!o) return;
    const tm = (p) => { const arr = o.players.get(+p); return arr && arr.length ? arr[0][5] : null; };
    const meuTm = tm(l.eu_p);
    const lado = LC.pers === 'eu' ? meuTm : tm(l.adv_p);
    const alvo = LC.pers === 'eu' ? l.adv_p : l.eu_p;
    const ini = l.t_tiro1 != null ? Math.min(l.t_tiro1, l.t_dano1 ?? 1e9) : l.t0;
    const fim = l.t_elim != null ? l.t_elim + 0.5 : l.t_fim + 0.5;
    const mostraAlvo = T >= ini && T <= fim;
    st.gPl.selectAll('g.pl').style('display', (d) => (!d ? null : tm(d.p) === lado || (+d.p === +alvo && mostraAlvo) ? null : 'none'));
    for (const [p, c] of st.cards || []) c.c.style.visibility = tm(p) === lado || (+p === +alvo && mostraAlvo) ? '' : 'hidden';
    LC.aplicado = true;
  }
  const anterior = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (anterior) anterior(st, o, T);
    try { aplicaPers(st, T); if (bp && LC.ativo && st && (+st.k !== +LC.ativo.k)) bp.hidden = true; } catch (e) { /* o replay segue */ }
  };
  // sair do replay pela barra de abas encerra o lance aberto
  document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.para !== 'replay') { LC.ativo = null; if (bp) bp.hidden = true; } }));

  // ---------- Debrief ----------
  const FILTROS = [['f_abertura_perdida', 'Aberturas perdidas', 'primeira kill do round foi do adversário'], ['f_troca', 'Trocas', 'houve troca num lance seu (até 5 s)'],
    ['f_vant_desperdicada', 'Vantagens desperdiçadas', 'seu time chegou a ter 2+ jogadores a mais e perdeu'], ['f_posplant', 'Pós-plant', 'a bomba foi plantada'],
    ['f_clutch', 'Clutches', 'você ficou como o último vivo do time contra 1+'], ['f_eq_inferior', 'Vitórias com equipamento inferior', 'venceu com valor de equipamento abaixo de 75% do adversário'],
    ['f_salvo', 'Rounds salvos', 'time perdeu e você sobreviveu']];
  function cartaoDestaque(rot, cls, l, extra) {
    const b = el('button', 'lc-dest ' + cls);
    b.append(el('span', 'lc-dest-r', rot));
    if (!l) { b.append(el('span', 'lc-dest-t', 'Sem evidência nesta partida')); b.disabled = true; return b; }
    const d = delta(l);
    b.append(el('span', 'lc-dest-t', extra || l.coach_tit || tituloLance(l)), el('span', 'lc-dest-s', `Round ${l.r} · ${relogio(l.t0, l.partida, l.r)}${d != null ? ' · ' + pp(d) : ''}`));
    b.onclick = () => { LC.round = l.r; LC.aberto = l.id; dash.draw('lc-debrief'); setTimeout(() => { const c = document.querySelector(`.lc-card[data-id="${CSS.escape(l.id)}"]`); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60); };
    return b;
  }
  function compLinha(tb, rot, eu, ref, fmt, pct, fmtRef, euTxt) {
    const tr = el('tr');
    // valor ausente nunca vira zero: sem os dois lados, não há diferença
    const ok = (v) => v != null && v !== '' && isFinite(+v);
    const dif = ok(eu) && ok(ref) ? eu - ref : null;
    const c = dif == null || Math.abs(dif) < (pct ? 1 : 0.05) ? '' : dif > 0 ? 'good' : 'bad';
    tr.append(el('td', 'l', rot), el('td', null, ok(eu) ? fmt(eu) : euTxt || '—'), el('td', null, ok(ref) ? (fmtRef || fmt)(ref) : '—'),
      el('td', c, dif == null ? '—' : (pct ? pp(dif) : `${dif > 0 ? '+' : dif < 0 ? '−' : ''}${fmt(Math.abs(dif))}`)));
    tb.append(tr);
  }
  dash.draw('lc-debrief', (box) => {
    const k = partidaSel();
    const P = tabela('partidas'), RD = tabela('rounds_deb'), L = lancesDe(k);
    if (!P || !RD || !L) { box.replaceChildren(el('p', 'note', 'Carregando a partida…')); return; }
    if (String(LC.k) !== k) { LC.k = k; LC.round = null; LC.aberto = null; }
    box.replaceChildren();
    const p = P.find((x) => String(x.partida) === k); if (!p) { box.append(el('p', 'note', 'Escolha uma partida.')); return; }
    const rds = RD.filter((r) => String(r.partida) === k).map((r) => ({ ...r, r: +r.r, ganhou: bool(r.ganhou) })).sort((a, b) => a.r - b.r);
    // topo
    const topo = el('div', 'lc-topo');
    const sel = el('select', 'dash-select'); sel.setAttribute('aria-label', 'Partida');
    [...P].sort((a, b) => +b.partida - +a.partida).forEach((x) => sel.append(new Option(`#${x.partida} · ${x.data || '?'} · ${x.mapa} · ${x.placar}`, String(x.partida))));
    sel.value = k;
    sel.onchange = () => { const s = document.querySelector('[data-draw="ab-sel"]'); window.csAba.partida = sel.value; if (s) { s.value = sel.value; s.dispatchEvent(new Event('change', { bubbles: true })); } ['lc-debrief', 'rv-debrief', 'db-fluxo', 'db-caros', 'db-rounds'].forEach((n) => { try { dash.draw(n); } catch (e) { /* */ } }); };
    const lado1 = rds.length ? rds[0].lado : '';
    const res = p.resultado === 'Vitória' ? 'v' : p.resultado === 'Derrota' ? 'd' : '';
    topo.append(el('div', 'lc-mapa', p.mapa), el('div', 'lc-placar ' + res, p.placar), el('div', 'lc-info', `${p.resultado} · começou de ${lado1 === 'CT' ? 'CT' : 'TR'} · ${p.rounds} rounds · ${p.modo}${p.data ? ' · ' + p.data : ''}`), sel);
    box.append(topo);
    // acerto, decisão, foco
    const D = destaques(k);
    const g = el('div', 'lc-dests');
    g.append(cartaoDestaque('Acerto para repetir', 'ok', D.acerto));
    g.append(cartaoDestaque('Decisão para rever', 'erro', D.decisao));
    const f = D.foco;
    g.append(cartaoDestaque('Foco de treino', 'neu', f && f.ev, f ? `${CAT_NOME[f.cat] || f.cat}: ${f.n} nesta partida (média ${n1(f.hist, 1)} por partida nas outras ${D.nPart - 1})` : null));
    box.append(g);
    if (f && f.fix) box.append(el('p', 'note lc-fix', `Foco de treino · como corrigir: ${f.fix}`));
    // comparação
    const C = comparacao(k);
    if (C) {
      const w = el('div', 'lc-comp');
      const t1 = el('table', 'lc-tab'); const th = el('thead'); const h = el('tr');
      ['Nesta partida', 'Você', `Seu histórico (${C.nHist} outras partidas)`, 'Diferença'].forEach((x, i) => h.append(el('th', i === 0 ? 'l' : null, x))); th.append(h); t1.append(th);
      const tb = el('tbody');
      compLinha(tb, 'ADR', C.eu.adr, C.hist.adr, (v) => n1(v, 1));
      // rótulo da linha: a qualidade desta partida e, da referência, a estimativa e a cobertura
      const kRot = (a, b, un) => {
        const n = [a.ind ? 'indeterminado nesta partida' : a.est ? 'estimado nesta partida' : a.n ? '' : 'sem KAST nesta partida', window.csKast.nota(b, un)].filter(Boolean);
        return 'KAST %' + (n.length ? ` (${n.join('; ')})` : ''); };
      const kFmt = (ag) => (v) => n1(v, 1) + '%' + (ag.est ? ' est.' : '');
      compLinha(tb, kRot(C.eu.kastAg, C.hist.kastAg, 'partidas com KAST'), C.eu.kast, C.hist.kast, kFmt(C.eu.kastAg), true, kFmt(C.hist.kastAg), C.eu.kastFaixa);
      compLinha(tb, 'Headshot % das kills', C.eu.hs, C.hist.hs, (v) => n1(v, 1) + '%', true);
      compLinha(tb, `Aberturas vencidas (${C.abertEu} nesta partida)`, C.eu.abert, C.hist.abert, (v) => n1(v, 0) + '%', true);
      t1.append(tb);
      const t2 = el('table', 'lc-tab'); const th2 = el('thead'); const h2 = el('tr');
      ['Nesta partida', 'Você', `Média dos outros ${C.nJog} jogadores`, 'Diferença'].forEach((x, i) => h2.append(el('th', i === 0 ? 'l' : null, x))); th2.append(h2); t2.append(th2);
      const tb2 = el('tbody');
      compLinha(tb2, 'ADR', C.eu.adr, C.outros.adr, (v) => n1(v, 1));
      compLinha(tb2, kRot(C.eu.kastAg, C.outros.kastAg, 'jogadores com KAST'), C.eu.kast, C.outros.kast, kFmt(C.eu.kastAg), true, kFmt(C.outros.kastAg), C.eu.kastFaixa);
      compLinha(tb2, 'Headshot % das kills', C.eu.hs, C.outros.hs, (v) => n1(v, 1) + '%', true);
      compLinha(tb2, `Aberturas vencidas (${C.outros.abertN} deles)`, C.eu.abert, C.outros.abert, (v) => n1(v, 0) + '%', true);
      t2.append(tb2);
      const tw1 = el('div', 'tw'); tw1.append(t1); const tw2 = el('div', 'tw'); tw2.append(t2);
      w.append(tw1, tw2);
      box.append(w);
      box.append(el('p', 'note', `Amostra: ${C.rounds} rounds desta partida. Histórico = suas outras ${C.nHist} partidas somadas (esta fica de fora). Outros jogadores = os ${C.nJog} demais desta partida, dos dois times; você não entra na média deles. Taxas somadas antes de dividir (ADR = dano ÷ rounds; abertura = vencidas ÷ disputadas). Diferença de porcentagens em pontos percentuais.`));
    }
    // faixa de rounds
    const fl = el('div', 'lc-filtros'); fl.setAttribute('role', 'group'); fl.setAttribute('aria-label', 'Filtrar rounds');
    const tudo = el('button', 'rp2-btn' + (!LC.filtro ? ' on' : ''), `Todos (${rds.length})`); tudo.onclick = () => { LC.filtro = ''; salva('cs-deb-filtro', ''); dash.draw('lc-debrief'); }; fl.append(tudo);
    for (const [c, rot, def] of FILTROS) {
      const n = rds.filter((r) => bool(r[c])).length;
      const b = el('button', 'rp2-btn' + (LC.filtro === c ? ' on' : ''), `${rot} (${n})`); b.title = def; b.disabled = !n; b.setAttribute('aria-pressed', String(LC.filtro === c));
      b.onclick = () => { LC.filtro = LC.filtro === c ? '' : c; salva('cs-deb-filtro', LC.filtro); dash.draw('lc-debrief'); };
      fl.append(b);
    }
    box.append(el('h3', 'lc-h3', 'Rounds'), fl);
    const faixa = el('div', 'lc-faixa'); faixa.setAttribute('role', 'listbox'); faixa.setAttribute('aria-label', 'Rounds da partida');
    const visiveis = rds.filter((r) => !LC.filtro || bool(r[LC.filtro]));
    if (LC.round == null || !rds.some((r) => r.r === LC.round)) LC.round = (visiveis[0] || rds[0] || {}).r;
    for (const r of rds) {
      const on = r.r === LC.round; const fora = LC.filtro && !bool(r[LC.filtro]);
      const b = el('button', `lc-rd ${r.lado === 'CT' ? 'ct' : 'tr'} ${r.ganhou ? 'v' : 'd'}${on ? ' on' : ''}${fora ? ' fora' : ''}`);
      b.append(el('span', 'lc-rd-n', String(r.r)), el('span', 'lc-rd-s', r.ganhou ? 'V' : 'D'));
      b.title = `Round ${r.r} · ${r.lado} · ${r.ganhou ? 'vitória' : 'derrota'} · ${MOTIVO[r.motivo] || r.motivo}`;
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(on));
      b.onclick = () => { LC.round = r.r; LC.aberto = null; dash.draw('lc-debrief'); };
      faixa.append(b);
    }
    box.append(faixa, el('p', 'note', 'Cor da borda: azul = CT, laranja = TR. V/D = resultado do round. Os filtros usam só o que a demo registra; "Trocas" considera apenas lances seus.'));
    // detalhe do round
    const r = rds.find((x) => x.r === LC.round);
    if (r) box.append(detalheRound(k, r));
  });

  function detalheRound(k, r) {
    const w = el('div', 'lc-round');
    w.append(el('h3', 'lc-h3', `Round ${r.r} · ${r.lado} · ${r.ganhou ? 'vitória' : 'derrota'} (${MOTIVO[r.motivo] || r.motivo})`));
    const g = el('div', 'lc-rgrid');
    const item = (rot, txt) => { const d = el('div', 'lc-ri'); d.append(el('span', 'lc-ri-l', rot), el('span', 'lc-ri-v', txt)); g.append(d); };
    item('Placar antes', r.placar_antes.replace('-', ' × '));
    item('Compras', `seu time: ${COMPRA[r.compra_meu] || r.compra_meu || '—'} ($ ${n1(+r.eq_meu, 0)} em equipamento) · adversário: ${COMPRA[r.compra_adv] || r.compra_adv || '—'} ($ ${n1(+r.eq_adv, 0)})`);
    if (r.primeiro) { const [t, a, v, quem, eu] = String(r.primeiro).split('|'); item('Primeiro confronto', `${relogio(+t, k, r.r)}: ${a} eliminou ${v} (${quem === 'meu' ? 'a favor do seu time' : 'a favor do adversário'}${eu === 'eu' ? ', foi você' : eu === 'eu_morri' ? ', você morreu' : ''})`); }
    if (+r.vant_max >= 2) item('Vantagem numérica', `seu time chegou a ter ${r.vant_max} jogador${+r.vant_max > 1 ? 'es' : ''} a mais (${relogio(+r.vant_t, k, r.r)})${r.ganhou ? '' : ' e perdeu o round'}`);
    else if (+r.desv_max >= 2) item('Desvantagem numérica', `seu time chegou a ter ${r.desv_max} a menos${r.ganhou ? ' e virou o round' : ''}`);
    if (r.plant !== '' && r.plant != null) item('Bomba', `plantada por ${r.plant_quem} aos ${n1(+r.plant, 1)} s${r.defuse !== '' && r.defuse != null ? `; desarmada aos ${n1(+r.defuse, 1)} s` : ''}`);
    if (r.decisivo) { const [t, dd, txt] = String(r.decisivo).split('|'); item('Evento decisivo', `${relogio(+t, k, r.r)}: ${txt} (${dd.replace('-', '−')} p.p. na curva, a maior variação do round)`); }
    item('Motivo oficial do fim', MOTIVO[r.motivo] || r.motivo);
    w.append(g);
    const sep = el('div', 'lc-sep');
    sep.append(el('div', 'lc-pes', `Você: ${r.eu_k} kill${+r.eu_k === 1 ? '' : 's'}, ${r.eu_dano} de dano, ${bool(r.eu_morreu) ? 'morreu' : 'sobreviveu'}${r.clutch ? `, ficou num ${r.clutch}` : ''}.`),
      el('div', 'lc-col', `Time: ${r.ganhou ? 'ganhou' : 'perdeu'} o round; placar foi para ${r.placar_depois.replace('-', ' × ')}.`));
    w.append(sep);
    // lances do round
    const ls = (lancesDe(k) || []).filter((l) => l.r === r.r).sort((a, b) => a.t0 - b.t0);
    if (!ls.length) { w.append(el('p', 'note', 'Nenhum lance seu registrado neste round (sem dano trocado, kill ou momento do Coach).')); return w; }
    if (!LC.aberto || !ls.some((l) => l.id === LC.aberto)) LC.aberto = (ls.slice().sort((a, b) => Math.abs(delta(b) || 0) - Math.abs(delta(a) || 0))[0] || ls[0]).id;
    const lista = el('div', 'lc-lista');
    for (const l of ls) {
      const d = delta(l);
      const b = el('button', 'lc-it' + (l.id === LC.aberto ? ' on' : '') + (l.resultado === 'venceu' || l.coach_tipo === 'ok' ? ' ok' : l.resultado === 'morreu' || l.coach_tipo === 'erro' ? ' erro' : ''));
      b.append(el('span', 'lc-it-t', relogio(l.t0, l.partida, l.r)), el('span', 'lc-it-x', tituloLance(l)), el('span', 'lc-it-d', d != null ? pp(d) : ''));
      b.setAttribute('aria-pressed', String(l.id === LC.aberto));
      b.onclick = () => { LC.aberto = l.id; dash.draw('lc-debrief'); };
      lista.append(b);
    }
    w.append(lista);
    const l = ls.find((x) => x.id === LC.aberto);
    if (l) w.append(cartao(l));
    return w;
  }

  // a troca de partida no seletor geral também redesenha o Debrief
  document.addEventListener('change', (ev) => { if (ev.target && ev.target.matches && ev.target.matches('[data-draw="ab-sel"]')) dash.draw('lc-debrief'); });
  // peças usadas pela onda 11 (prancheta do lance, comparação, biblioteca)
  window.csLanceUI = { mini, cartao, abreReplay, lancePorId, lancesDe, tituloLance, delta, relogio, barraPers, arma, objPt };
})();
