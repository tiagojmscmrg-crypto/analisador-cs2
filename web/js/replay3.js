// Replay 2D de qualquer partida, em estilo de painel de transmissão: placar e relógio no topo,
// cartões dos jogadores dos dois lados, trajetória real das granadas (com quiques), killfeed e linha do tempo.
// Cada partida vem de um pacote próprio (dataset rp_<n>), carregado só quando é escolhida.
const RP_TROCA_M = 15; // distância (m) até um colega para ainda dar tempo de trocar
const RP_CACHE = new Map();
// imagens do radar de cada mapa (as mesmas da aba Mapa)
const RP_RADARES = { de_overpass: '/radar/de_overpass.png', de_train: '/radar/de_train.png', de_vertigo: '/radar/de_vertigo.png',
  de_dust2: '/radar/de_dust2.png',
  de_inferno: '/radar/de_inferno.png',
  de_cache: '/radar/de_cache.png',
  de_ancient: '/radar/de_ancient.png',
  de_nuke: '/radar/de_nuke.png',
  de_mirage: '/radar/de_mirage.png',
  de_anubis: '/radar/de_anubis.png',
};
// Mesma regra de app/synq/__init__.py (_info_replay), com os mesmos motivos: o que o servidor recusa, o player recusa,
// e a Central desativa os atalhos. Nada é consertado nem ignorado em silêncio.
const RP_TABELAS = ['replay_eventos', 'replay_tiros', 'replay_util', 'replay_cegueira', 'replay_traj', 'replay_estado', 'replay_jogadores', 'replay_rounds'];
// número de um campo da demo (mesma gramática de _num, Python): números e textos decimais simples; o resto é NaN
const RP_RE_NUM = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/;
const rpNum = (v) => (typeof v === 'number' ? v : typeof v === 'string' && RP_RE_NUM.test(v) ? +v : NaN);
const rpInt = (v) => { const n = rpNum(v); return Number.isInteger(n) ? n : null; };
function rpValidaPacote(P, k) {
  const nada = (motivo) => ({ ok: false, motivo, rounds: new Set() });
  if (!P || typeof P !== 'object' || Array.isArray(P) || !P.tabelas || typeof P.tabelas !== 'object' || Array.isArray(P.tabelas)) return nada('arquivo do Replay sem tabelas');
  if (P.partida != null && P.partida !== '' && String(rpInt(P.partida)) !== String(k)) return nada('arquivo do Replay de outra partida');
  const T = P.tabelas;
  if (RP_TABELAS.some((n) => !(n in T))) return nada('arquivo do Replay incompleto');
  for (const [n, t] of Object.entries(T)) {
    if (!t || typeof t !== 'object' || Array.isArray(t) || !Array.isArray(t.c) || !Array.isArray(t.v) || !t.v.every(Array.isArray)) return nada(`tabela malformada no arquivo do Replay (${n})`);
  }
  const rounds = new Set();
  if ('quadros' in P && P.quadros != null) {
    if (!Array.isArray(P.quadros)) return nada('quadros do Replay malformados');
    for (const q of P.quadros) {
      if (!Array.isArray(q) || q.length < 9 || ![5, 6, 7, 8].every((i) => Array.isArray(q[i]))) return nada('quadros do Replay malformados');
      const r = rpInt(q[0]), t0 = rpNum(q[3]), dt = rpNum(q[4]), n = q[5].length;
      if (r != null && r >= 1 && isFinite(t0) && isFinite(dt) && dt > 0 && n > 0 && q[6].length === n && q[7].length === n && q[8].length === n) rounds.add(r);
    }
  } else if (T.replay_frames) {
    const c = T.replay_frames.c; const ir = c.indexOf('r'), it = c.indexOf('t');
    for (const v of T.replay_frames.v) { const r = rpInt(v[ir]); if (r != null && r >= 1 && isFinite(rpNum(v[it]))) rounds.add(r); }
  }
  if (!rounds.size) return nada('Replay sem quadros reproduzíveis');
  return { ok: true, motivo: null, rounds };
}
function rpPacote(k) {
  if (RP_CACHE.has(k)) return { status: 'ok', D: RP_CACHE.get(k) };
  const d = dash.data('rp_' + k);
  if (d.status === 'missing') {
    // a fonte já respondeu (o shim só marca "missing" depois da resposta): ausência ou arquivo ilegível, nunca "ainda carregando"
    const M = { nao_encontrado: 'Arquivo do Replay não encontrado', ilegivel: 'arquivo do Replay ilegível (JSON inválido)', rede: 'não foi possível ler o arquivo do Replay' };
    return { status: 'missing', motivo: M[d.motivo] || 'Arquivo do Replay não encontrado' };
  }
  if (d.status !== 'ok') return { status: d.status === 'error' ? 'error' : d.status, motivo: d.status === 'error' ? 'arquivo do Replay não encontrado ou ilegível' : null };
  const val = rpValidaPacote(d.data, k);
  if (!val.ok) return { status: 'error', motivo: val.motivo };
  const P = d.data; const D = {};
  for (const [n, t] of Object.entries(P.tabelas)) {
    const c = t.c;
    D[n] = { status: 'ok', data: t.v.map((v) => { const o = {}; for (let i = 0; i < c.length; i++) o[c[i]] = v[i]; return o; }) };
  }
  // pacote compacto: posições vêm em blocos (round, jogador) com passo fixo de tempo
  if (P.quadros) {
    const rows = [];
    for (const [r, p, tm, t0, dt, xs, ys, ws, hs] of P.quadros) {
      for (let i = 0; i < xs.length; i++) rows.push({ r, p, tm, t: Math.round((t0 + i * dt) * 100) / 100, x: xs[i], y: ys[i], yaw: ws[i], hp: hs[i] });
    }
    D.replay_frames = { status: 'ok', data: rows };
  }
  D.rounds_ok = val.rounds;
  D.meta = { partida: +P.partida, mapa: P.mapa, radar: P.radar, escala: +P.escala, pro: !!P.pro, times: P.times || null, titulo: P.titulo || '' };
  RP_CACHE.set(k, D);
  return { status: 'ok', D };
}
// tudo o que é da partida mostrada sai da tela (troca de partida, carregamento e erro): camadas do mapa, listas,
// faixa de fim de round, etiquetas e lista do Coach (a interface do Coach fica: só o conteúdo sai) e os extras das
// outras ondas registrados em window.rpLimpaExtras (ações de fim de round, compra, Lances).
function rpLimpaPartida(st) {
  st.gFant = null; // o grupo filho de gPl é removido abaixo
  for (const g of [st.gRot, st.gElo, st.gUtil, st.gTraj, st.gKill, st.gBomb, st.gShot, st.gBlind, st.gPl, st.gDmg, st.gTag]) if (g) g.selectAll('*').remove();
  if (st.feed) { st.feed.replaceChildren(); st.feedKey = ''; }
  if (st.colL) st.colL.replaceChildren(); if (st.colR) st.colR.replaceChildren(); if (st.marks) st.marks.replaceChildren();
  if (st.banner) { st.banner.hidden = true; st.banner.replaceChildren(); } st.bannerKey = '';
  if (st.coachLista) st.coachLista.replaceChildren(); st.coachKey = ''; st.coachRound = null;
  if (st.wp) st.wp.hidden = true;
  if (st.selR) st.selR.replaceChildren();
  if (st.root) st.root.querySelectorAll('.rp2-curva, .rp2-mmarks').forEach((g) => g.replaceChildren());
  for (const f of window.rpLimpaExtras || []) { try { f(st); } catch (e) { if (window.console) console.warn('rpLimpaExtras', e); } }
}
// aviso único no Coach enquanto não há Replay; a interface do Coach (cabeçalho, modos, lista) continua montada
function rpCoachAviso(st, txt) {
  if (!st.coachEl) return;
  let n = st.coachEl.querySelector('.rp2-erro-coach');
  const cin = st.coachLista && st.coachLista.parentNode;
  if (txt) {
    if (!n) { n = rpEl('p', 'rp2-erro-coach'); st.coachEl.prepend(n); }
    n.textContent = txt;
    if (cin) cin.hidden = true;
  } else {
    if (n) n.remove();
    if (cin) cin.hidden = false;
  }
}
// controles do Replay desativados enquanto não há dados reproduzíveis (erro ou carregamento depois de um erro),
// menos a troca de partida e os botões de voltar
function rpDesativa(st) {
  if (!st.root) return;
  st.root.querySelectorAll('button, select, input').forEach((b) => {
    if (b === st.selP || b.closest('.rp15-selbt, .rp15-sel, .rp5-volta, .rp2-erro') || b.classList.contains('rp15-selbt') || b.disabled) return;
    b.disabled = true; b.dataset.erroOff = '1';
  });
}
// outras abas abrem o replay numa partida, round e momento: rpIrPara(round, segundos, partida)
window.rpIrPara = (r, t, k, pausa) => {
  const st = window.rpSt;
  const kk = +(k || (window.csAba && window.csAba.partida) || (st && st.k) || 0);
  window.rpPendente = { r: +r, t: t == null || t === '' ? null : +t, pausa: !!pausa };
  if (!st) { if (kk) window.rpPartida = kk; return; }
  if (kk && kk !== st.k) { st.trocar(kk); return; }
  rpAplicaPendente(st);
};
function rpAplicaPendente(st) {
  let p = window.rpPendente;
  if (p == null || !st.idx) return;
  if (typeof p === 'number') p = { r: p, t: null };
  window.rpPendente = null;
  if (!st.idx.has(p.r)) return;
  st.goto(p.r);
  if (p.t != null && p.pausa) { st.t = Math.max(0, p.t); st.render(); }
  else if (p.t != null) { st.t = Math.max(0, p.t - 3); st.render(); st.setPlay(true); }
  if (st.el.scrollIntoView) st.el.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
const RP_COR = { 2: '#F39C34', 3: '#4FB3FF' }; // TR laranja, CT azul (tema HUD)
const RP_LADO = { 2: 'TR', 3: 'CT' };
// arredonda para cima só na tela; toFixed(6) evita que um erro de representação (ex.: 12.000000000000002) suba 1 s
const rpMmss = (s) => { s = Math.max(0, Math.ceil(+(+s).toFixed(6))); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ===== referência de tempo comum (Replay, killfeed e Central SYNQ) =====
// t = segundos desde o fim do freeze time (como na demo). Os tempos do motor e os dados não são alterados.
// - regressivo do round só quando a própria partida comprova a duração: rounds terminados por tempo (time_ran_out),
//   com fim válido, todos no mesmo instante (±0,1 s); senão, tempo decorrido;
// - depois de um plant confirmado: "plant +m:ss" (o temporizador da bomba não é verificável na demo);
//   plant incerto (round terminou por bomba sem horário): decorrido;
// - depois do fim do round: "+x,x s" após o fim.
const rpFimValido = (v) => { const n = v === '' || v == null ? NaN : +v; return isFinite(n) && n > 0 ? n : null; };
/** média em centésimos, meia unidade para cima, em microssegundos inteiros: igual a media_centesimos (Python) */
window.csMediaCentesimos = (vs) => { const m = vs.map((v) => Math.round(v * 1e6)); const n = m.length; return Math.floor((m.reduce((a, b) => a + b, 0) + 5000 * n) / (10000 * n)) / 100; };
window.csDuracaoRound = (k) => {
  const d = window.dash && dash.data('rounds_deb');
  const RD = d && d.status === 'ok' ? d.data : null;
  if (!RD || k == null) return null;
  // só registros com round inteiro positivo e fim válido (mesma regra de referencia_relogio)
  const tr = RD.filter((x) => String(x.partida) === String(k) && x.motivo === 'time_ran_out' && rpInt(x.r) != null && rpInt(x.r) >= 1)
    .map((x) => rpFimValido(x.t_fim)).filter((x) => x != null);
  if (!tr.length || Math.max(...tr) - Math.min(...tr) > 0.1 + 1e-9) return null;
  return window.csMediaCentesimos(tr);
};
/** plant do round (mesma regra de estado_plant, Python): registrado só com horário finito, ≥ 0 e até o fim conhecido;
 *  registro com horário inválido ou round terminado por bomba sem horário = incerto; sem registro = não houve */
window.csEstadoPlant = (v, motivo, fim) => {
  const vazio = v == null || (typeof v === 'string' && !v.trim());
  const n = vazio ? NaN : rpNum(v);
  if (isFinite(n) && n >= 0 && (fim == null || n <= fim)) return { estado: 'registrado', t: n };
  if (!vazio || String(motivo || '').startsWith('bomb_')) return { estado: 'incerto', t: null };
  return { estado: 'nao_houve', t: null };
};
/** contexto de um round para a referência: {plant: {estado, t}, t_fim, round_s} a partir de rounds_deb (a mesma fonte
 *  da Central). Sem a linha do round, plant/fim ficam desconhecidos e o relógio mostra decorrido. */
window.csRelogioCtx = (k, r) => {
  const d = window.dash && dash.data('rounds_deb');
  const RD = d && d.status === 'ok' ? d.data : null;
  const x = RD && RD.find((q) => String(q.partida) === String(k) && +q.r === +r);
  if (!x) {
    // sem a linha do round em rounds_deb (demos profissionais, deb ausente ou ainda carregando): o plant vem dos
    // eventos do Replay já carregado. Um único plant com horário finito ≥ 0 = registrado; mais de um ou só horários
    // inválidos = incerto; nenhum = não houve. Assim relógio grande, killfeed, linha do tempo e listas usam o mesmo.
    const D = RP_CACHE.get(+k) || RP_CACHE.get(String(k));
    const ev = D && D.replay_eventos && Array.isArray(D.replay_eventos.data) ? D.replay_eventos.data : [];
    const pl = ev.filter((e) => e.tipo === 'plant' && rpInt(e.r) === +r);
    const ok = pl.filter((e) => isFinite(rpNum(e.t)) && rpNum(e.t) >= 0);
    const plant = ok.length === 1 ? { estado: 'registrado', t: rpNum(ok[0].t) } : pl.length ? { estado: 'incerto', t: null } : { estado: 'nao_houve', t: null };
    return { plant, t_fim: null, round_s: null };
  }
  const fim = rpFimValido(x.t_fim);
  return { plant: window.csEstadoPlant(x.plant, x.motivo, fim), t_fim: fim, round_s: window.csDuracaoRound(k) };
};
/** {relogio (texto do relógio grande e do killfeed), decorrido, oficial, tipo, txt} para o instante t */
window.csRelogioRef = (t, ctx) => {
  ctx = ctx || {};
  const dec = rpMmss(t); const p = ctx.plant; const fim = ctx.t_fim;
  const n1 = (v) => (+v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (fim != null && t > fim + 0.05) return { tipo: 'pos_fim', decorrido: dec, oficial: null, relogio: `+${n1(t - fim)}s`, txt: `${dec} (${n1(t - fim)} s após o fim)` };
  if (p && p.estado === 'registrado' && t >= p.t) { const pp = `plant +${rpMmss(t - p.t)}`; return { tipo: 'pos_plant', decorrido: dec, oficial: null, relogio: pp, txt: `${dec} · ${pp}` }; }
  if (ctx.round_s && (!p || p.estado !== 'incerto') && t >= 0 && t <= ctx.round_s) {
    const of = rpMmss(ctx.round_s - t); return { tipo: 'round', decorrido: dec, oficial: of, relogio: of, txt: `${dec} · ${of} no relógio` };
  }
  return { tipo: 'decorrido', decorrido: dec, oficial: null, relogio: dec, txt: `${dec} de round` };
};
const rpBool = (v) => String(v).toLowerCase() === 'true';

// ícones próprios (silhuetas simples), desenhados em branco
const RP_IC = {
  rifle: ['0 0 48 16', 'M1 7L9 5.5V10L3 12Z M9 5h21v4H9Z M30 6h16v1.6H30Z M18 9h4l2.5 6h-4Z M12 9h3l-1 4h-3Z'],
  sniper: ['0 0 48 16', 'M1 7L8 5.5V10L2 12Z M8 5.5h20v3.5H8Z M28 6.4h19v1.3H28Z M12 2h10v2.2H12Z M14 4h2v1.5h-2Z M19 9h3l-1 4h-3Z'],
  smg: ['6 0 34 16', 'M6 6L12 5V9L7 10Z M12 4.5h16v4.5H12Z M28 5.6h8v1.6h-8Z M17 9h3.5l1 5.5h-3.5Z M13 9h3l-1 4h-3Z'],
  shotgun: ['0 0 48 16', 'M1 7L9 5.5V10L3 12Z M9 5.5h14v3H9Z M23 5.8h22v1.8H23Z M24 7.8h14v1.6H24Z M12 8.5h3l-1 4h-3Z'],
  pistol: ['0 0 24 16', 'M3 3h18v4H9l-1 1 1 6H4l1-7H3Z'],
  zeus: ['0 0 24 16', 'M3 4h14v4H9l-1 5H4l1-5H3Z M17 5h5v2h-5Z'],
  knife: ['0 0 24 16', 'M2 9h8v3H2Z M10 9.5h3v2h-3Z M13 8L23 5L20 10L13 11.5Z'],
  he: ['0 0 12 16', 'M4 1h4v2.2H4Z M6 3.5a4.5 5.8 0 1 0 .01 0Z'],
  flash: ['0 0 12 16', 'M4.5 0.5h3v2h-3Z M3 2.5h6v13H3Z'],
  smoke: ['0 0 12 16', 'M4.5 0.5h3v2h-3Z M2.2 2.5h7.6v13H2.2Z M3.5 7h5v1.2h-5Z'],
  molotov: ['0 0 12 16', 'M5 0.5h2v4l2.8 3v8H2.2v-8L5 4.5Z'],
  incgrenade: ['0 0 12 16', 'M4.5 0.5h3v2h-3Z M2.2 2.5h7.6v13H2.2Z M3.5 6h5v1.4h-5Z M3.5 10h5v1.4h-5Z'],
  decoy: ['0 0 12 16', 'M4 1h4v2H4Z M3 3h6v12H3Z M5 6h2v6H5Z'],
  c4: ['0 0 16 16', 'M1 4h14v9H1Z M3 6h4v2H3Z M9 6h4v1H9Z M9 8.5h4v1H9Z'],
  colete: ['0 0 16 16', 'M4 1h3l1 2 1-2h3l3 4-2 2v8H3V7L1 5Z'],
  capacete: ['0 0 27 16', 'M1 11a6 6.5 0 0 1 12 0v1H1Z M15 1h3l1 2 1-2h3l3 4-2 2v8h-9V7l-2-2Z'],
  kit: ['0 0 16 16', 'M2 5h12v8H2Z M5 2.5h6V5H5Z M4 8h8v1.5H4Z'],
  hs: ['0 0 16 16', 'M8 1a6 6.2 0 1 1-.01 0Z M4.5 6.5h2.5v2.5H4.5Z M9 6.5h2.5v2.5H9Z M6 12h4v1.5H6Z'],
  fogo: ['0 0 16 16', 'M8 1c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-2 1-3 2-4 0 1.5 1 2.5 1.5 2.5C7 6 8 4 8 1Z'],
};
function rpSvg(nome, h, cls) {
  const ic = RP_IC[nome]; if (!ic) return null;
  const [vb, d] = ic; const w = h * (+vb.split(' ')[2] / +vb.split(' ')[3]);
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', vb); s.setAttribute('width', w.toFixed(1)); s.setAttribute('height', h);
  s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); p.setAttribute('fill-rule', 'evenodd'); p.setAttribute('fill', 'currentColor');
  s.append(p); return s;
}
// ícones oficiais do CS2 (SVG do killfeed/HUD extraídos dos arquivos do jogo, © Valve), carregados uma vez
window.RP_ICV = window.RP_ICV || 0;
let RP_SVGS = null;
fetch('/recursos/icones.json').then((r) => r.json()).then((j) => {
  const o = {};
  for (const [k, v] of Object.entries(j)) o[k] = v; // SVG em texto: vira elemento na página (imagens data: podem ser bloqueadas pela página publicada)
  RP_SVGS = o; window.RP_ICV += 1;
}).catch(() => {});
// nome da arma como vem da demo ("Glock-18" no inventário, "glock" na kill) -> arquivo do ícone
const RP_ARQ = {
  ak47: 'ak47', aug: 'aug', awp: 'awp', ssg08: 'ssg08', scar20: 'scar20', g3sg1: 'g3sg1', m4a4: 'm4a1', m4a1: 'm4a1', m4a1s: 'm4a1_silencer',
  m4a1silencer: 'm4a1_silencer', galilar: 'galilar', galil: 'galilar', famas: 'famas', sg553: 'sg556', sg556: 'sg556', m249: 'm249', negev: 'negev',
  mac10: 'mac10', mp9: 'mp9', mp7: 'mp7', mp5sd: 'mp5sd', ump45: 'ump45', p90: 'p90', ppbizon: 'bizon', bizon: 'bizon',
  nova: 'nova', xm1014: 'xm1014', mag7: 'mag7', sawedoff: 'sawedoff',
  glock18: 'glock', glock: 'glock', usps: 'usp_silencer', uspsilencer: 'usp_silencer', p2000: 'hkp2000', hkp2000: 'hkp2000', p250: 'p250',
  deserteagle: 'deagle', deagle: 'deagle', fiveseven: 'fiveseven', tec9: 'tec9', cz75auto: 'cz75a', cz75a: 'cz75a', dualberettas: 'elite',
  elite: 'elite', r8revolver: 'revolver', revolver: 'revolver', zeusx27: 'taser', taser: 'taser',
  highexplosivegrenade: 'hegrenade', hegrenade: 'hegrenade', he: 'hegrenade', flashbang: 'flashbang', flash: 'flashbang',
  smokegrenade: 'smokegrenade', smoke: 'smokegrenade', molotov: 'molotov', inferno: 'inferno', incendiarygrenade: 'incgrenade',
  incgrenade: 'incgrenade', decoygrenade: 'decoy', decoy: 'decoy', c4explosive: 'c4', c4: 'c4', plantedc4: 'planted_c4', c4vermelho: 'c4',
  defuser: 'defuser', defuserazul: 'defuser', defusekit: 'defuser', kevlar: 'armor', kevlarvest: 'armor', assaultsuit: 'armor_helmet', kevlarhelmet: 'armor_helmet', headshot: 'headshot',
  knife: 'knife', knifet: 'knife_t', bayonet: 'bayonet', m9bayonet: 'knife_m9_bayonet', karambitknife: 'knife_karambit', karambit: 'knife_karambit',
  butterflyknife: 'knife_butterfly', falchionknife: 'knife_falchion', bowieknife: 'knife_survival_bowie', navajaknife: 'knife_gypsy_jackknife',
  stilettoknife: 'knife_stiletto', talonknife: 'knife_widowmaker', ursusknife: 'knife_ursus', kukriknife: 'knife_kukri', paracordknife: 'knife_cord',
  nomadknife: 'knife_outdoor', survivalknife: 'knife_canis', classicknife: 'knife_css', shadowdaggers: 'knife_push', flipknife: 'knife_flip',
  gutknife: 'knife_gut', huntsmanknife: 'knife_tactical', skeletonknife: 'knife_skeleton',
};
function rpArqDe(n) {
  const raw = String(n || '').toLowerCase().replace('weapon_', '').trim();
  if (!raw) return null;
  const k = raw.replace(/[^a-z0-9]/g, '');
  if (RP_ARQ[k]) return RP_ARQ[k];
  if (RP_SVGS && RP_SVGS[raw]) return raw;
  if (/knife|bayonet|dagger/.test(raw)) return raw.includes('_t') ? 'knife_t' : 'knife';
  return null;
}
// ícones do pacote "Icones_CS2_adicionais" (silhuetas brancas) numa imagem só; usados quando falta o SVG oficial
const RP_SPR = {"url":"/recursos/sprite.png","w":4627,"h":64,"i":{"c4":[0,55],"colete-capacete":[59,93],"colete":[156,50],"cz75-auto":[210,102],"decoy":[316,54],"desert-eagle":[374,114],"dual-berettas":[492,182],"faca":[678,273],"famas":[955,171],"five-seven":[1130,89],"flashbang":[1223,54],"g3sg1":[1281,241],"galinha":[1526,65],"glock-18":[1595,102],"granada-he":[1701,49],"headshot":[1754,71],"incendiaria":[1829,30],"kit-desarme":[1863,72],"m249":[1939,228],"mac-10":[2171,89],"mag-7":[2264,171],"molotov":[2439,44],"mp7":[2487,102],"negev":[2593,164],"pistola-g":[2761,84],"pistola-i":[2849,84],"pp-bizon":[2937,206],"refem":[3147,40],"revolver-r8":[3191,117],"sawed-off":[3312,293],"scar-20":[3609,234],"sg-553":[3847,179],"smoke":[4030,30],"tec-9":[4064,111],"ump-45":[4179,178],"usp-s":[4361,171],"zeus-x27":[4536,87]}};
const RP_PNGK = {"famas":"famas","negev":"negev","sawedoff":"sawed-off","m249":"m249","usps":"usp-s","uspsilencer":"usp-s","ump45":"ump-45","g3sg1":"g3sg1","sg553":"sg-553","sg556":"sg-553","mp7":"mp7","r8revolver":"revolver-r8","revolver":"revolver-r8","ppbizon":"pp-bizon","bizon":"pp-bizon","deserteagle":"desert-eagle","deagle":"desert-eagle","fiveseven":"five-seven","cz75auto":"cz75-auto","cz75a":"cz75-auto","mac10":"mac-10","tec9":"tec-9","scar20":"scar-20","glock18":"glock-18","glock":"glock-18","zeusx27":"zeus-x27","taser":"zeus-x27","mag7":"mag-7","dualberettas":"dual-berettas","elite":"dual-berettas","highexplosivegrenade":"granada-he","hegrenade":"granada-he","he":"granada-he","flashbang":"flashbang","flash":"flashbang","smokegrenade":"smoke","smoke":"smoke","molotov":"molotov","incendiarygrenade":"incendiaria","incgrenade":"incendiaria","decoygrenade":"decoy","decoy":"decoy","c4explosive":"c4","c4":"c4","c4vermelho":"c4","plantedc4":"c4","kevlar":"colete","kevlarvest":"colete","assaultsuit":"colete-capacete","kevlarhelmet":"colete-capacete","defuser":"kit-desarme","defuserazul":"kit-desarme","defusekit":"kit-desarme","headshot":"headshot","chicken":"galinha","hostage":"refem"};
function rpPngDe(n) {
  const raw = String(n || '').toLowerCase().replace('weapon_', '').trim(); if (!raw) return null;
  const k = raw.replace(/[^a-z0-9]/g, '');
  if (RP_PNGK[k]) return RP_PNGK[k];
  if (/knife|bayonet|dagger|karambit|falchion|bowie|butterfly|navaja|stiletto|talon|ursus|kukri/.test(raw)) return 'faca';
  return null;
}
function rpPng(key, h, cls) {
  const it = RP_SPR.i[key]; if (!it) return null;
  const [x, w0] = it; const s = Math.min(h / RP_SPR.h, (h * 2.6) / w0);
  const W = Math.max(1, Math.round(w0 * s)), H = Math.max(1, Math.round(RP_SPR.h * s));
  const sp = document.createElement('span'); sp.className = 'rp2-spr' + (cls ? ' ' + cls : ''); sp.setAttribute('aria-hidden', 'true');
  sp.style.cssText = `display:inline-block;vertical-align:middle;flex:none;width:${W}px;height:${H}px;background-image:url(${RP_SPR.url});background-repeat:no-repeat;background-size:${(RP_SPR.w * s).toFixed(2)}px ${H}px;background-position:${(-x * s).toFixed(2)}px 0;margin:${Math.max(0, Math.round((h - H) / 2))}px 0`;
  return sp;
}
// ícone da arma: SVG oficial quando já carregou; senão a silhueta simples da classe
function rpIcone(nome, classe, h, cls) {
  const f = rpArqDe(nome);
  if (RP_SVGS && f && RP_SVGS[f]) {
    const tp = document.createElement('template'); tp.innerHTML = RP_SVGS[f].trim();
    const im = tp.content.querySelector('svg');
    if (im) {
      const vb = String(im.getAttribute('viewBox') || '0 0 32 32').split(/[\s,]+/).map(Number);
      const iw = Math.round(h * (vb[2] || 32) / (vb[3] || 32));
      im.setAttribute('height', h); im.setAttribute('width', iw);
      // tamanho fixo mesmo dentro do radar (as regras do mapa esticam qualquer svg)
      for (const [p, v] of [['width', iw + 'px'], ['height', h + 'px'], ['max-height', 'none'], ['min-height', '0'], ['padding', '0'], ['margin', '0']]) im.style.setProperty(p, v, 'important');
      im.setAttribute('aria-hidden', 'true'); im.setAttribute('focusable', 'false');
      im.setAttribute('class', 'rp2-png' + (cls ? ' ' + cls : ''));
      return im;
    }
  }
  // sem o SVG oficial (ainda carregando ou item sem ícone): pacote de silhuetas, depois a forma simples
  const pk = rpPngDe(nome); if (pk) { const e = rpPng(pk, h, cls); if (e) return e; }
  return classe ? rpSvg(classe, h, cls) : null;
}
// nome da arma (inventário, arma em mãos ou arma da kill) -> ícone
function rpClasse(n) {
  const s = String(n || '').toLowerCase().replace('weapon_', '');
  if (!s) return null;
  if (/awp|ssg|g3sg1|scar/.test(s)) return 'sniper';
  if (/ak-?47|m4a|m4a1|galil|famas|aug|sg ?55|m249|negev/.test(s)) return 'rifle';
  if (/mac-?10|mp9|mp7|mp5|ump|p90|bizon/.test(s)) return 'smg';
  if (/nova|xm1014|mag-?7|sawed/.test(s)) return 'shotgun';
  if (/high explosive|^hegrenade/.test(s)) return 'he';
  if (/flash/.test(s)) return 'flash';
  if (/smoke/.test(s)) return 'smoke';
  if (/incendiary|incgrenade/.test(s)) return 'incgrenade';
  if (/molotov|inferno/.test(s)) return 'molotov';
  if (/decoy/.test(s)) return 'decoy';
  if (/c4/.test(s)) return 'c4';
  if (/zeus|taser/.test(s)) return 'zeus';
  if (/glock|usp|p2000|hkp2000|p250|deagle|desert|five|tec|cz75|elite|beretta|revolver/.test(s)) return 'pistol';
  if (/knife|bayonet|karambit|dagger|falchion|bowie|butterfly|navaja|stiletto|talon|ursus|kukri|daggers/.test(s)) return 'knife';
  return null;
}
const RP_PRIM = ['rifle', 'sniper', 'smg', 'shotgun'];
const RP_GRAN = ['he', 'flash', 'smoke', 'molotov', 'incgrenade', 'decoy'];

function rpIndex(frames, eventos) {
  const R = new Map();
  for (const f of frames) {
    const r = +f.r;
    if (!R.has(r)) R.set(r, { players: new Map(), dur: 0, ev: [] });
    const o = R.get(r);
    const p = +f.p;
    if (!o.players.has(p)) o.players.set(p, []);
    o.players.get(p).push([+f.t, f.x == null || f.x === "" ? null : +f.x, f.y == null || f.y === "" ? null : +f.y, +f.yaw, +f.hp, +f.tm]); // sem posição continua null (não vira 0,0)
    if (+f.t > o.dur) o.dur = +f.t;
  }
  for (const o of R.values()) for (const a of o.players.values()) a.sort((x, y) => x[0] - y[0]);
  for (const e of eventos) { const o = R.get(+e.r); if (o) o.ev.push(e); }
  for (const o of R.values()) o.ev.sort((a, b) => +a.t - +b.t);
  return R;
}

function rpAt(arr, t) {
  if (!arr.length) return null;
  let lo = 0, hi = arr.length - 1;
  if (t <= arr[0][0]) return arr[0];
  if (t >= arr[hi][0]) return arr[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m][0] <= t) lo = m; else hi = m; }
  const a = arr[lo], b = arr[hi];
  if (a[4] <= 0) return a;
  // lacuna de posição: não interpola nem inventa (0,0); devolve a última posição conhecida separada
  if (a[1] == null || b[1] == null) {
    let j = lo; while (j >= 0 && arr[j][1] == null) j--;
    const u = j >= 0 ? arr[j] : null;
    return [t, null, null, a[3], a[4], a[5], u ? { t: u[0], x: u[1], y: u[2] } : null];
  }
  const k = (t - a[0]) / (b[0] - a[0] || 1);
  let dy = b[3] - a[3]; if (dy > 180) dy -= 360; if (dy < -180) dy += 360;
  return [t, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + dy * k, a[4], a[5]];
}
// última linha com t <= T
function rpUlt(arr, T) {
  if (!arr || !arr.length) return null;
  let lo = 0, hi = arr.length - 1;
  if (T < +arr[0].t) return arr[0];
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (+arr[m].t <= T) lo = m; else hi = m - 1; }
  return arr[lo];
}

function rpEl(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

dash.draw('replay', {
  mount(el) {
    const st = { r: 1, t: 0, play: false, speed: 1, tiros: true, elo: true, idx: null, raf: 0, last: 0, k: 0 };
    window.rpSt = st;
    const root = rpEl('div', 'rp2'); root.setAttribute('data-source', 'replays_pro');
    // topo: round, placar e relógio
    const top = rpEl('div', 'rp2-top');
    const nav = rpEl('div', 'rp2-nav');
    const selP = rpEl('select', 'rp2-sel rp2-selp'); selP.setAttribute('aria-label', 'Partida do replay');
    const selR = rpEl('select', 'rp2-sel'); selR.setAttribute('aria-label', 'Round');
    const prev = rpEl('button', 'rp2-btn', '◀'); prev.title = 'Round anterior';
    const next = rpEl('button', 'rp2-btn', '▶'); next.title = 'Próximo round';
    nav.append(selP, prev, selR, next);
    const tL = rpEl('div', 'rp2-team ct'); const nL = rpEl('span', 'rp2-tn'); const sL = rpEl('span', 'rp2-sc'); tL.append(nL, sL);
    const clk = rpEl('div', 'rp2-clock'); const clkT = rpEl('div', 'rp2-clock-t', '1:55'); const clkR = rpEl('div', 'rp2-clock-r', 'Round 1'); clk.append(clkT, clkR);
    const tR = rpEl('div', 'rp2-team t'); const sR = rpEl('span', 'rp2-sc'); const nR = rpEl('span', 'rp2-tn'); tR.append(sR, nR);
    const opts = rpEl('div', 'rp2-opt');
    const lb1 = rpEl('label'); const chk = rpEl('input'); chk.type = 'checkbox'; chk.checked = true; lb1.append(chk, document.createTextNode(' tiros'));
    const lb2 = rpEl('label'); lb2.title = `Linhas de você até cada colega vivo: verde = até ${RP_TROCA_M} m (dá para trocar), vermelha = longe demais`;
    const chkE = rpEl('input'); chkE.type = 'checkbox'; chkE.checked = true; lb2.append(chkE, document.createTextNode(' distância p/ troca'));
    opts.append(lb1, lb2);
    // tela cheia: tenta a do navegador e, se não der (iPhone, app), ocupa a janela inteira
    const btFull = rpEl('button', 'rp2-btn rp2-full-bt', '⛶ Tela cheia'); btFull.title = 'Ver o replay em tela cheia';
    // o replay vai para uma camada própria no fim da página (assim cobre tudo mesmo dentro do app)
    let portal = null, marca = null;
    const sairFull = () => {
      root.classList.remove('rp2-full'); btFull.textContent = '⛶ Tela cheia'; document.documentElement.classList.remove('rp2-trava');
      if (marca) { marca.replaceWith(root); marca = null; }
      if (portal) { portal.remove(); portal = null; }
    };
    btFull.onclick = () => {
      if (root.classList.contains('rp2-full')) {
        if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
        sairFull(); return;
      }
      marca = document.createComment('replay'); root.before(marca);
      portal = document.createElement('div'); portal.className = 'cs rp2-portal'; portal.setAttribute('lang', 'pt-BR');
      document.body.append(portal); portal.append(root);
      root.classList.add('rp2-full'); btFull.textContent = '🗗 Sair da tela cheia'; document.documentElement.classList.add('rp2-trava');
      try { if (portal.requestFullscreen) portal.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch (e) { /* segue com a camada da janela */ }
      portal.scrollTop = 0;
    };
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && root.classList.contains('rp2-full')) sairFull(); });
    opts.append(btFull);
    top.append(nav, tL, clk, tR, opts);
    // meio: cartões CT | mapa | cartões TR
    const main = rpEl('div', 'rp2-main');
    const colL = rpEl('div', 'rp2-col l'); const colR = rpEl('div', 'rp2-col r');
    const mapBox = rpEl('div', 'rp2-map');
    const feed = rpEl('div', 'rp2-feed');
    mapBox.append(feed);
    main.append(colL, mapBox, colR);
    // base: play, linha do tempo, tempo, velocidade
    const bot = rpEl('div', 'rp2-bot');
    const play = rpEl('button', 'rp2-play', '▶'); play.title = 'Play / pausa';
    const tl = rpEl('div', 'rp2-tl');
    const range = rpEl('input', 'rp2-range'); range.type = 'range'; range.min = 0; range.step = 0.05; range.value = 0; range.setAttribute('aria-label', 'Linha do tempo do round');
    const marks = rpEl('div', 'rp2-marks');
    tl.append(marks, range);
    const tempo = rpEl('span', 'rp2-tempo', '0:00');
    const selV = rpEl('select', 'rp2-sel'); selV.setAttribute('aria-label', 'Velocidade');
    for (const v of [0.25, 0.5, 1, 2, 4, 8]) { const o = new Option(`${String(v).replace('.', ',')}x`, v); if (v === 1) o.selected = true; selV.append(o); }
    bot.append(play, tl, tempo, selV);
    const body = rpEl('div', 'rp2-body'); const left = rpEl('div', 'rp2-left'); left.append(main, bot);
    const coachEl = rpEl('div', 'rp2-coach'); body.append(left, coachEl);
    root.append(top, body);
    Object.assign(st, { root, coachEl, optsEl: opts, mapBox });
    el.append(root);

    const svg = d3.select(mapBox).append('svg').attr('viewBox', '0 0 1024 1024').attr('role', 'img').attr('aria-label', 'Replay 2D do round no radar');
    st.img = svg.append('image').attr('width', 1024).attr('height', 1024).attr('class', 'rp2-radar');
    st.gRot = svg.append('g');
    st.gElo = svg.append('g');
    st.gUtil = svg.append('g'); st.gTraj = svg.append('g'); st.gKill = svg.append('g'); st.gBomb = svg.append('g');
    st.gShot = svg.append('g'); st.gBlind = svg.append('g'); st.gPl = svg.append('g'); st.gDmg = svg.append('g');
    Object.assign(st, { el, svg, selR, play, selV, range, marks, tempo, clkT, clkR, clk, nL, sL, nR, sR, colL, colR, feed });

    const setPlay = (v) => { st.play = v; play.textContent = v ? '❚❚' : '▶'; st.last = performance.now(); };
    const setPlay0 = setPlay;
    play.onclick = () => { if (st.idx) { if (st.t >= st.dur) st.t = 0; setPlay0(!st.play); } };
    selV.onchange = () => { st.speed = +selV.value; };
    chk.onchange = () => { st.tiros = chk.checked; if (st.render) st.render(); };
    chkE.onchange = () => { st.elo = chkE.checked; if (st.render) st.render(); };
    selP.onchange = () => st.trocar(+selP.value);
    st.selP = selP;
    // troca de partida: limpa o que estava desenhado e carrega o pacote da nova
    st.trocar = (k) => {
      if (!k || k === st.k) { rpAplicaPendente(st); return; }
      setPlay(false); st.k = k; st.idx = null; st.render = null; st.prob = null;
      rpLimpaPartida(st);
      selP.value = String(k);
      rpAtualiza(el, st);
    };
    dash.onData(() => { if (!st.idx && st.k) rpAtualiza(el, st); });
    range.oninput = () => { st.t = +range.value; st.render(); };
    selR.onchange = () => st.goto(+selR.value);
    prev.onclick = () => st.goto(Math.max(1, st.r - 1));
    next.onclick = () => st.goto(Math.min(st.maxR || 1, st.r + 1));
    const loop = (now) => {
      if (st.play && st.idx && st.render) {
        st.t += ((now - st.last) / 1000) * st.speed;
        if (st.t >= st.dur) { st.t = st.dur; setPlay(false); }
        st.render();
      }
      st.last = now;
      st.raf = requestAnimationFrame(loop);
    };
    st.raf = requestAnimationFrame(loop);
    st.setPlay = setPlay;
    return st;
  },
  update(el, st) { rpAtualiza(el, st); },
  unmount(el, st) { if (st && st.raf) cancelAnimationFrame(st.raf); if (window.rpSt === st) window.rpSt = null; },
});

function rpAtualiza(el, st) {
    // lista de partidas
    const dp = dash.data('partidas'); const dpro = dash.data('replays_pro');
    const proOk = dpro.status === 'ok' && Array.isArray(dpro.data);
    if (dp.status === 'ok' && (!st.selPOk || (proOk && !st.selProOk))) {
      const ps = [...dp.data].sort((a, b) => +b.partida - +a.partida);
      // suas partidas e, num grupo à parte, as demos profissionais guardadas no painel
      const g1 = document.createElement('optgroup'); g1.label = 'Suas partidas';
      g1.append(...ps.map((p) => new Option(`#${p.partida} · ${p.mapa} · ${p.placar} ${p.resultado === 'Vitória' ? 'V' : p.resultado === 'Derrota' ? 'D' : 'E'}`, String(p.partida))));
      const grupos = [g1];
      if (proOk && dpro.data.length) {
        const g2 = document.createElement('optgroup'); g2.label = 'Demos profissionais';
        g2.append(...dpro.data.map((x) => new Option(`PRO · ${x.mapa} · ${x.rotulo}`, String(x.k)))); grupos.push(g2); st.selProOk = true;
      }
      st.selP.replaceChildren(...grupos);
      st.selPOk = true;
      if (!st.k) {
        const pend = +(window.rpPartida || (window.csAba && window.csAba.partida) || 0);
        st.k = pend && (ps.some((p) => +p.partida === pend) || pend >= 900) ? pend : (ps.length ? +ps[0].partida : 0);
        window.rpPartida = null;
      }
      st.selP.value = String(st.k);
    }
    if (!st.k) { st.clkR.textContent = 'Carregando…'; return; }
    const pk = rpPacote(st.k);
    // ausência só é declarada quando a fonte respondeu e a lista de partidas também já chegou
    if (pk.status === 'missing' && dp.status === 'loading') { pk.status = 'loading'; }
    if (pk.status === 'error' || pk.status === 'missing') {
      // nada da partida anterior fica na tela: camadas, listas e cabeçalho são limpos e o motivo aparece
      st.idx = null; st.render = null; st.erro = pk.motivo || 'arquivo do Replay ilegível';
      rpLimpaPartida(st);
      if (st.img) st.img.attr('href', '');
      st.D = null; st.maxR = 0;   // os dados da partida anterior deixam de ser usados por qualquer parte da tela
      st.root.setAttribute('data-erro', st.erro);
      const ausente = pk.status === 'missing';
      const msg = `Replay indisponível para a partida #${st.k}: ${st.erro}.`;
      // placares e nomes das equipes no cabeçalho antigo (goto os refaz numa partida válida)
      for (const n of [st.nL, st.sL, st.nR, st.sR]) if (n) n.textContent = '';
      st.cards = null;
      st.clkR.textContent = msg;
      if (st.clkT) st.clkT.textContent = '—';
      if (st.tempo) st.tempo.textContent = '—';
      if (st.range) { st.range.value = 0; st.range.style.setProperty('--p', '0%'); }
      let caixa = st.mapBox && st.mapBox.querySelector('.rp2-erro');
      if (!caixa && st.mapBox) { caixa = rpEl('div', 'rp2-erro'); caixa.setAttribute('role', 'alert'); st.mapBox.append(caixa); }
      // mensagem amigável; o motivo técnico original fica em "Detalhes técnicos" (e em data-erro e no topo, para diagnóstico)
      if (caixa && caixa.dataset.msg !== msg) {   // só refaz se o motivo mudou: "Detalhes técnicos" aberto continua aberto
        caixa.dataset.msg = msg;
        const tit = rpEl('b', 'rp2-erro-t', ausente && /não encontrado/.test(st.erro) ? `Arquivo do Replay não encontrado (partida #${st.k}).` : `Não foi possível abrir o Replay da partida #${st.k}.`);
        const txt = rpEl('p', 'rp2-erro-p', ausente && /não encontrado/.test(st.erro)
          ? 'O arquivo do Replay desta partida não está na pasta de dados. As demais telas continuam funcionando com os dados já analisados; o motivo exato está em Detalhes técnicos.'
          : 'O arquivo do Replay desta partida não pôde ser aberto com segurança. As demais telas continuam funcionando com os dados já analisados; o motivo exato está em Detalhes técnicos.');
        const det = document.createElement('details'); det.className = 'rp2-erro-d';
        const sum = document.createElement('summary'); sum.textContent = 'Detalhes técnicos';
        const cod = rpEl('code', 'rp2-erro-m', msg);
        det.append(sum, cod);
        caixa.replaceChildren(tit, txt, det);
      }
      if (window.rpErroTopo) window.rpErroTopo(st);   // cabeçalho (onda15): partida pedida, sem rounds da anterior
      // nada da partida anterior e nada que tente tocar um replay que não existe:
      // - render/goto viram funções vazias (Coach, onda13/15/16 e atalhos chamam st.render()/st.goto() sem verificar);
      // - Coach, chance de vitória, seletor de rounds, curva e marcas são esvaziados;
      // - todo controle do Replay fica desativado, menos a troca de partida e os botões de voltar.
      st.render = () => {}; st.goto = () => {}; st.play = false;
      rpCoachAviso(st, 'Coach indisponível: o Replay desta partida não pôde ser aberto.');
      rpDesativa(st);
      window.rpPendente = null;
      return;
    }
    if (st.erro) {
      // saiu de um erro: a caixa sai, mas os controles só voltam quando houver dados reproduzíveis (abaixo)
      st.erro = null; st.root.removeAttribute('data-erro');
      const caixa = st.mapBox && st.mapBox.querySelector('.rp2-erro'); if (caixa) caixa.remove();
    }
    if (pk.status !== 'ok') {
      st.clkR.textContent = `Carregando a partida #${st.k}…`;
      if (!st.idx) {
        // nada da partida anterior enquanto a nova carrega; o Coach avisa e os controles esperam os dados
        st.render = () => {}; st.goto = () => {}; st.play = false; st.D = null;
        if (st.clkT) st.clkT.textContent = '—';
        rpCoachAviso(st, 'Carregando o Replay desta partida…');
        if (window.rpErroTopo) window.rpErroTopo(st, 'CARREGANDO…');
        rpDesativa(st);
      }
      return;
    }
    if (st.root) st.root.querySelectorAll('[data-erro-off]').forEach((b) => { b.disabled = false; delete b.dataset.erroOff; });
    rpCoachAviso(st, null);
    const D = pk.D;
    st.root.setAttribute('data-source', 'rp_' + st.k + ' replays_pro');
    if (!st.idx) {
      st.D = D; st.escala = D.meta.escala || 4.4;
      st.img.attr('href', RP_RADARES[D.meta.radar] || ('/radar/' + D.meta.radar + '.png'));
      // enquadra só a área desenhada do radar (sem a borda vazia)
      const RP_VB = { de_dust2: [30, 0, 966, 1024], de_inferno: [46, 43, 949, 928], de_mirage: [84, 133, 883, 762], de_cache: [7, 152, 982, 747],
        de_nuke: [39, 256, 985, 537], de_ancient: [104, 53, 792, 906], de_anubis: [132, 4, 776, 1004] };
      st.svg.attr('viewBox', (RP_VB[String(D.meta.radar).replace('_lower', '')] || [0, 0, 1024, 1024]).join(' '));
      st.gRot.selectAll('*').remove();
      if (window.csRotulos) { const rotR = window.csRotulos(st.gRot, D.meta.radar, 14); if (rotR) rotR.style('opacity', 0.35); }
      st.idx = rpIndex(D.replay_frames.data, D.replay_eventos.data);
      const porRound = (rows) => { const m = new Map(); for (const x of rows) { const r = +x.r; if (!m.has(r)) m.set(r, []); m.get(r).push(x); } return m; };
      st.tiros_ = porRound(D.replay_tiros.data); st.ut = porRound(D.replay_util.data); st.cg = porRound(D.replay_cegueira.data);
      // trajetórias: round -> [{g, tipo, p, pts}]
      st.traj = new Map();
      for (const [r, rows] of porRound(D.replay_traj.data)) {
        const m = new Map();
        for (const x of rows) { if (!m.has(x.g)) m.set(x.g, { g: x.g, tipo: x.tipo, p: x.p, pts: [] }); m.get(x.g).pts.push([+x.t, +x.x, +x.y]); }
        for (const o of m.values()) o.pts.sort((a, b) => a[0] - b[0]);
        st.traj.set(r, [...m.values()]);
      }
      // estado: round -> jogador -> linhas
      st.est = new Map();
      for (const x of D.replay_estado.data) {
        const r = +x.r; if (!st.est.has(r)) st.est.set(r, new Map());
        const m = st.est.get(r); if (!m.has(+x.p)) m.set(+x.p, []); m.get(+x.p).push(x);
      }
      for (const m of st.est.values()) for (const a of m.values()) a.sort((x, y) => +x.t - +y.t);
      st.names = new Map(D.replay_jogadores.data.map((j) => [+j.p, { nome: j.nome, eu: rpBool(j.eu) }]));
      st.rounds = new Map(D.replay_rounds.data.map((r) => [+r.r, r]));
      // placar no começo de cada round (seu time x adversários)
      st.placar = new Map(); let v = 0, d = 0;
      for (const r of [...st.rounds.keys()].sort((a, b) => a - b)) {
        st.placar.set(r, { v, d, lado: st.rounds.get(r).side === 'T' ? 2 : 3 });
        if (rpBool(st.rounds.get(r).won)) v++; else d++;
      }
      st.maxR = Math.max(...st.idx.keys());
      st.selR.replaceChildren(...[...st.idx.keys()].sort((a, b) => a - b).map((r) => {
        const info = st.rounds.get(r);
        const TM = D.meta.times; const res = info ? (TM ? `vitória ${rpBool(info.won) ? TM.foco : TM.adv}` : (rpBool(info.won) ? 'vitória' : 'derrota')) : '';
        return new Option(`Round ${r} · ${info ? (info.side === 'T' ? 'TR' : 'CT') : ''} · ${res}`, r);
      }));
      st.goto = (r) => {
        st.r = r; st.t = 0; st.selR.value = r;
        const o = st.idx.get(r); st.dur = o ? o.dur : 0;
        st.range.max = st.dur; st.setPlay(false);
        const pc = st.placar.get(r) || { v: 0, d: 0, lado: 3 };
        // esquerda = CT, direita = TR
        const meuCT = pc.lado === 3;
        const TMS = st.D.meta.times; const nMeu = TMS ? TMS.foco : 'Seu time', nAdv = TMS ? TMS.adv : 'Adversários';
        st.nL.textContent = meuCT ? nMeu : nAdv; st.sL.textContent = meuCT ? pc.v : pc.d;
        st.nR.textContent = meuCT ? nAdv : nMeu; st.sR.textContent = meuCT ? pc.d : pc.v;
        st.clkR.textContent = `Round ${r}`;
        rpCartoes(st); st.drawMarks(); st.render();
      };
      st.drawMarks = () => {
        st.marks.replaceChildren();
        const o = st.idx.get(st.r); if (!o) return;
        for (const e of o.ev) {
          if (!['kill', 'plant', 'defuse', 'explode'].includes(e.tipo)) continue;
          const m = rpEl('span', 'rp2-mark ' + (e.tipo === 'kill' ? (rpBool(e.eu) ? 'eu' : 'k') : 'b'));
          m.style.left = (100 * +e.t / (st.dur || 1)) + '%';
          m.title = e.tipo === 'kill' ? `${e.a} matou ${e.v}` : (e.tipo === 'plant' ? 'C4 plantada' : e.tipo === 'defuse' ? 'C4 desarmada' : 'C4 explodiu');
          m.onclick = () => { st.t = Math.max(0, +e.t - 3); st.render(); };
          st.marks.append(m);
        }
      };
      st.render = () => rpRender(st);
      if (window.rpCoachInit) window.rpCoachInit(st, D);
      st.goto(Math.min(...st.idx.keys()));
      rpAplicaPendente(st);
    } else if (st.render) st.render();
}

// cartões dos jogadores do round (montados uma vez por round, atualizados a cada quadro)
function rpCartoes(st) {
  const o = st.idx.get(st.r); if (!o) return;
  st.colL.replaceChildren(); st.colR.replaceChildren();
  st.cards = new Map();
  const ps = [...o.players.keys()].sort((a, b) => (st.names.get(a) || {}).nome.localeCompare((st.names.get(b) || {}).nome));
  for (const p of ps) {
    const tm = o.players.get(p)[0][5];
    const info = st.names.get(p) || { nome: '?', eu: false };
    const c = rpEl('div', 'rp2-card ' + (tm === 3 ? 'ct' : 't') + (info.eu ? ' eu' : ''));
    const l1 = rpEl('div', 'rp2-l1');
    const nm = rpEl('span', 'rp2-nm', info.eu ? `${info.nome} (você)` : info.nome);
    const c4 = rpIcone('c4_vermelho', 'c4', 13, 'rp2-c4'); const kit = rpIcone('defuser_azul', 'kit', 13, 'rp2-kit');
    const kad = rpEl('span', 'rp2-kad', '0 / 0 / 0');
    l1.append(nm, c4, kit, kad);
    const l2 = rpEl('div', 'rp2-l2'); const hpw = rpEl('span', 'rp2-hpw'); const hp = rpEl('span', 'rp2-hp'); hpw.append(hp);
    const hpn = rpEl('span', 'rp2-hpn', '100'); l2.append(hpw, hpn);
    const l3 = rpEl('div', 'rp2-l3'); const arW = rpEl('span', 'rp2-ar'); const arI = rpEl('span', 'rp2-ari'); const arN = rpEl('span', 'rp2-arn', '0');
    arW.append(arI, arN); const din = rpEl('span', 'rp2-din', '$0'); l3.append(arW, din);
    const l4 = rpEl('div', 'rp2-inv');
    c.append(l1, l2, l3, l4);
    (tm === 3 ? st.colL : st.colR).append(c);
    st.cards.set(p, { c, c4, kit, kad, hp, hpn, arI, arN, din, l4, key: '', arKey: '' });
  }
}

function rpInv(st, card, e) {
  const itens = String(e.inv || '').split('|').filter(Boolean);
  const ativa = rpClasse(e.arma);
  const key = itens.join('|') + '#' + e.arma + '#' + window.RP_ICV;
  if (key === card.key) return;
  card.key = key;
  card.l4.replaceChildren();
  const cls = itens.map((n) => [n, rpClasse(n)]).filter(([, c]) => c && c !== 'c4');
  const add = (c, n, qtd) => {
    const s = rpIcone(n, c, 13, 'rp2-w' + (c === ativa ? ' on' : ''));
    if (!s) return;
    const w = rpEl('span', 'rp2-wi'); w.title = n; w.append(s);
    if (qtd > 1) w.append(rpEl('span', 'rp2-x', `×${qtd}`));
    card.l4.append(w);
  };
  for (const [n, c] of cls) if (RP_PRIM.includes(c)) add(c, n, 1);
  for (const [n, c] of cls) if (c === 'pistol') add(c, n, 1);
  const gr = new Map();
  for (const [n, c] of cls) if (RP_GRAN.includes(c)) gr.set(c, { n, q: ((gr.get(c) || {}).q || 0) + 1 });
  for (const c of RP_GRAN) if (gr.has(c)) add(c, gr.get(c).n, gr.get(c).q);
  for (const [n, c] of cls) if (c === 'zeus') add(c, n, 1);
  const kn = cls.find(([, c]) => c === 'knife'); if (kn) add('knife', kn[0], 1);
}

function rpRender(st) {
  const o = st.idx && st.idx.get(st.r); if (!o) return;
  const T = st.t;
  st.range.value = T;
  st.range.style.setProperty('--p', (100 * T / (st.dur || 1)) + '%');
  st.tempo.textContent = rpMmss(T);
  const plant = o.ev.find((e) => e.tipo === 'plant' && +e.t <= T);
  const fim = o.ev.find((e) => ['defuse', 'explode'].includes(e.tipo) && +e.t <= T);
  // relógio grande: referência comum (window.csRelogioRef); sem rounds_deb da partida, plant pelos eventos do Replay
  const ctxR = window.csRelogioCtx(st.k, st.r);   // inclui o plant dos eventos quando falta a linha do round
  const refR = window.csRelogioRef(T, ctxR);
  st.clkT.textContent = refR.relogio;
  st.clk.title = refR.tipo === 'round' ? `${refR.oficial} no relógio do round (${refR.decorrido} decorridos)` : refR.tipo === 'pos_plant' ? `${refR.relogio} (${refR.decorrido} de round)` : refR.tipo === 'pos_fim' ? refR.txt : `${refR.decorrido} de round: sem duração do round confirmada nesta partida`;
  st.clk.classList.toggle('c4', refR.tipo === 'pos_plant');
  st.clk.classList.toggle('dec', refR.tipo === 'decorrido');
  const quem = (p) => st.names.get(+p) || { nome: '?', eu: false };
  const tmDe = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : 3; };

  // jogadores agora
  const pl = [];
  for (const [p, arr] of o.players) {
    const s = rpAt(arr, T); if (!s) continue;
    pl.push({ p, x: s[1], y: s[2], yaw: s[3], hp: s[4], tm: s[5], semPos: s[1] == null && s[4] > 0, ult: s[6] || null, ...(st.names.get(p) || { nome: '?', eu: false }) });
  }
  const estR = (st.est && st.est.get(st.r)) || new Map();
  const temC4 = new Set();

  // cartões
  for (const d of pl) {
    const card = st.cards && st.cards.get(d.p); if (!card) continue;
    const e = rpUlt(estR.get(d.p), T) || {};
    const vivo = d.hp > 0;
    card.c.classList.toggle('morto', !vivo);
    card.c.classList.toggle('sem-pos', !!d.semPos);
    if (d.semPos) card.c.title = `Posição desconhecida neste instante${d.ult ? ` (última conhecida há ${(T - d.ult.t).toFixed(1).replace('.', ',')} s)` : ''}`; else card.c.removeAttribute('title');
    card.kad.textContent = `${e.k || 0} / ${e.a || 0} / ${e.d || 0}`;
    card.hp.style.width = d.hp + '%';
    card.hp.classList.toggle('baixo', d.hp > 0 && d.hp <= 30);
    card.hpn.textContent = vivo ? d.hp : '0';
    const ar = vivo ? +e.ar || 0 : 0, hl = vivo && +e.hl;
    const arKey = ar > 0 ? (hl ? 'capacete' : 'colete') : '';
    if (arKey + window.RP_ICV !== card.arKey) { card.arKey = arKey + window.RP_ICV; card.arI.replaceChildren(...(arKey ? [rpIcone(arKey === 'capacete' ? 'assaultsuit' : 'kevlar', arKey, arKey === 'capacete' ? 12 : 13)] : [])); }
    card.arN.textContent = ar > 0 ? ar : '';
    card.din.textContent = '$' + (+e.din || 0).toLocaleString('pt-BR');
    const c4 = vivo && +e.c4 === 1; if (c4) temC4.add(d.p);
    card.c4.style.display = c4 ? null : 'none';
    card.kit.style.display = vivo && +e.kit === 1 ? null : 'none';
    if (vivo) rpInv(st, card, e); else if (card.key !== 'morto') { card.key = 'morto'; card.l4.replaceChildren(); }
  }

  // granadas: área depois que estouraram
  const UTr = (st.ut && st.ut.get(st.r)) || [];
  const DUR = { smoke: 18, molotov: 7, he: 0.6, flash: 0.6, decoy: 0 };
  const efeito = UTr.filter((e) => DUR[e.tipo] && +e.t <= T && T < +e.t + DUR[e.tipo]);
  const ug = st.gUtil.selectAll('g.ef').data(efeito, (e) => e.tipo + e.t + e.x).join((en) => {
    const g = en.append('g').attr('class', 'ef');
    g.append('circle').attr('class', 'a');
    g.append('circle').attr('class', 'b');
    g.append('path').attr('class', 'ic').attr('fill-rule', 'evenodd');
    return g;
  });
  ug.attr('transform', (e) => `translate(${+e.x},${+e.y})`);
  ug.select('circle.a')
    .attr('r', (e) => (e.tipo === 'smoke' ? 33 : e.tipo === 'molotov' ? 27 : 8 + 40 * Math.min(1, (T - +e.t) / DUR[e.tipo])))
    .style('fill', (e) => (e.tipo === 'smoke' ? 'rgba(196,203,210,.62)' : e.tipo === 'molotov' ? 'rgba(214,104,44,.5)' : 'none'))
    .style('stroke', (e) => (e.tipo === 'he' ? '#ff5a4a' : e.tipo === 'flash' ? '#ffffff' : RP_COR[tmDe(e.p)]))
    .style('stroke-width', (e) => (e.tipo === 'smoke' || e.tipo === 'molotov' ? 2.5 : 4))
    .style('opacity', (e) => (e.tipo === 'he' || e.tipo === 'flash' ? 1 - (T - +e.t) / DUR[e.tipo] : (T > +e.t + DUR[e.tipo] - 1.5 ? (+e.t + DUR[e.tipo] - T) / 1.5 : 1)));
  // selo no centro: cinza com ícone (smoke), marrom com fogo (molotov)
  ug.select('circle.b').attr('r', (e) => (e.tipo === 'molotov' ? 13 : e.tipo === 'smoke' ? 0 : 0))
    .style('fill', '#a3552c').style('stroke', '#2a1a12').style('stroke-width', 1.5);
  ug.select('path.ic').attr('d', (e) => (e.tipo === 'smoke' ? RP_IC.smoke[1] : e.tipo === 'molotov' ? RP_IC.fogo[1] : ''))
    .attr('transform', (e) => (e.tipo === 'smoke' ? 'scale(1.5) translate(-6,-8)' : 'scale(1.2) translate(-8,-8.5)'))
    .style('fill', '#fff').style('stroke', '#20262c').style('stroke-width', 0.8);

  // granadas em voo: trajetória real (com quiques na parede), na cor do time de quem lançou
  const TJ = (st.traj && st.traj.get(st.r)) || [];
  const voo = TJ.filter((g) => g.pts[0][0] <= T && T <= g.pts[g.pts.length - 1][0] + 1.2);
  const tg = st.gTraj.selectAll('g.tj').data(voo, (g) => g.g).join((en) => {
    const g = en.append('g').attr('class', 'tj');
    g.append('path').attr('class', 'ln').style('fill', 'none').style('stroke-width', 2.2).style('stroke-dasharray', '5 5');
    g.append('path').attr('class', 'gi').attr('fill-rule', 'evenodd').style('fill', '#fff').style('stroke', '#20262c').style('stroke-width', 0.9);
    return g;
  });
  tg.each(function (g) {
    const pts = g.pts; const fimG = pts[pts.length - 1][0];
    const vis = [];
    for (const q of pts) { if (q[0] <= T) vis.push([q[1], q[2]]); else break; }
    let cur = vis.length ? vis[vis.length - 1] : [pts[0][1], pts[0][2]];
    const i = vis.length;
    if (i > 0 && i < pts.length) {
      const a = pts[i - 1], b = pts[i]; const k = (T - a[0]) / ((b[0] - a[0]) || 1);
      cur = [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; vis.push(cur);
    }
    const s = d3.select(this);
    const cor = quem(g.p).eu ? '#F2C35B' : RP_COR[tmDe(g.p)];
    s.select('path.ln').attr('d', vis.length > 1 ? d3.line()(vis) : null).style('stroke', cor)
      .style('opacity', T > fimG ? Math.max(0, 1 - (T - fimG) / 1.2) : 0.95);
    const ic = RP_IC[g.tipo === 'molotov' ? 'molotov' : g.tipo] || RP_IC.he;
    s.select('path.gi').attr('d', ic[1]).attr('transform', `translate(${cur[0]},${cur[1]}) scale(2.6) translate(-6,-8)`)
      .style('display', T <= fimG ? null : 'none');
  });

  // tiros: traço curto na direção da mira; acertos: linha vermelha até a vítima e o dano subindo
  const TIr = st.tiros ? (st.tiros_.get(st.r) || []) : [];
  const tiros = TIr.filter((e) => e.tipo === 'tiro' && +e.t <= T && T - +e.t < 0.12);
  st.gShot.selectAll('line.tr').data(tiros, (e) => e.p + '_' + e.t).join('line').attr('class', 'tr')
    .attr('x1', (e) => +e.x).attr('y1', (e) => +e.y)
    .attr('x2', (e) => +e.x + 120 * Math.cos(-e.yaw * Math.PI / 180)).attr('y2', (e) => +e.y + 120 * Math.sin(-e.yaw * Math.PI / 180))
    .style('stroke', '#ffe9a8').style('stroke-width', 1.6).style('opacity', 0.85);
  const ac = TIr.filter((e) => e.tipo === 'acerto' && +e.t <= T && T - +e.t < 0.9);
  const posAgora = (p) => { const s = rpAt(o.players.get(+p) || [], T); return s && s[1] != null ? [s[1], s[2]] : null; };
  st.gShot.selectAll('line.hit').data(ac.filter((e) => T - +e.t < 0.25 && posAgora(e.p)), (e) => e.p + '_' + e.v + '_' + e.t).join('line').attr('class', 'hit')
    .attr('x1', (e) => posAgora(e.p)[0]).attr('y1', (e) => posAgora(e.p)[1]).attr('x2', (e) => +e.hx).attr('y2', (e) => +e.hy)
    .style('stroke', '#ff4b3e').style('stroke-width', 2);
  st.gDmg.selectAll('text').data(ac, (e) => e.p + '_' + e.v + '_' + e.t).join('text')
    .attr('x', (e) => +e.hx + 12).attr('y', (e) => +e.hy - 12 - 28 * (T - +e.t)).text((e) => `-${e.dano}`)
    .style('font-size', '22px').style('font-weight', '800').style('fill', '#ff6a5e').style('paint-order', 'stroke').style('stroke', '#0b0f14').style('stroke-width', 3.5)
    .style('opacity', (e) => 1 - (T - +e.t) / 0.9);

  // mortes: X no lugar
  const kills = o.ev.filter((e) => e.tipo === 'kill' && +e.t <= T);
  st.gKill.selectAll('path').data(kills, (e) => e.t + e.v).join('path')
    .attr('d', 'M-7,-7L7,7M7,-7L-7,7').attr('transform', (e) => `translate(${+e.x},${+e.y})`)
    .style('stroke', (e) => { const v = pl.find((d) => d.nome === e.v); return v ? RP_COR[v.tm] : '#ccc'; })
    .style('stroke-width', 3.5).style('opacity', 0.75);

  // C4 plantada
  const bomb = o.ev.filter((e) => ['plant', 'defuse', 'explode'].includes(e.tipo) && +e.t <= T);
  const desarmada = bomb.some((e) => e.tipo === 'defuse');
  const pulso = plant && !fim ? 1 + 0.18 * Math.abs(Math.sin(T * 4)) : 1;
  st.gBomb.selectAll('g').data(bomb.filter((e) => e.tipo === 'plant')).join((en) => {
    const g = en.append('g');
    g.append('circle').attr('r', 15).style('stroke', '#0b0f14').style('stroke-width', 2);
    g.append('path').attr('d', RP_IC.c4[1]).attr('fill-rule', 'evenodd').attr('transform', 'scale(1.3) translate(-8,-8.5)').style('fill', '#fff');
    return g;
  }).attr('transform', (e) => `translate(${+e.x},${+e.y}) scale(${pulso})`)
    .select('circle').style('fill', desarmada ? '#5aa9f5' : '#e5483b');

  // cegueira (mantida do original): disco branco esvaziando até a visão voltar
  const CGr = (st.cg && st.cg.get(st.r)) || [];
  const cego = new Map();
  for (const e of CGr) if (+e.t <= T && T < +e.t + +e.dur) cego.set(+e.p, e);
  const bl = pl.filter((d) => cego.has(d.p) && d.hp > 0 && !d.semPos).map((d) => {
    const e = cego.get(d.p);
    return { p: d.p, x: d.x, y: d.y, frac: 1 - (T - +e.t) / +e.dur, rest: +e.dur - (T - +e.t) };
  });
  const arco = d3.arc().innerRadius(0).outerRadius(27).startAngle(0);
  const bg = st.gBlind.selectAll('g').data(bl, (d) => d.p).join((en) => {
    const g = en.append('g');
    g.append('circle').attr('r', 27).style('fill', 'rgba(0,0,0,.25)').style('stroke', '#fff').style('stroke-width', 2);
    g.append('path').style('fill', '#fff').style('opacity', 0.8);
    g.append('text').attr('y', 48).attr('text-anchor', 'middle').style('font-size', '22px').style('font-weight', '800')
      .style('fill', '#fff').style('paint-order', 'stroke').style('stroke', '#000').style('stroke-width', 4);
    return g;
  });
  bg.attr('transform', (d) => `translate(${d.x},${d.y}) scale(0.7)`);
  bg.select('path').attr('d', (d) => arco({ endAngle: 2 * Math.PI * Math.max(0, d.frac) }));
  bg.select('text').text('');

  // jogadores: bolinha na cor do time, cone de visão e nome em cima
  const vivos = pl.filter((d) => d.hp > 0 && !d.semPos);
  // sem posição: fantasma tracejado na última posição conhecida, com "?" (não é a posição atual)
  const fant = pl.filter((d) => d.semPos && d.ult);
  if (!st.gFant) st.gFant = st.gPl.append('g').attr('class', 'fantasmas');
  const gf = st.gFant.selectAll('g.fant').data(fant, (d) => d.p).join((en) => {
    const g = en.append('g').attr('class', 'fant');
    g.append('circle').attr('r', 15).style('fill', 'none').style('stroke-width', 2.5).style('stroke-dasharray', '4 4');
    g.append('text').attr('class', 'q').attr('text-anchor', 'middle').attr('y', 6).text('?').style('font-size', '18px').style('font-weight', '800');
    g.append('text').attr('class', 'nm').attr('text-anchor', 'middle').attr('y', -22).style('font-size', '14px').style('paint-order', 'stroke').style('stroke', '#0b0f14').style('stroke-width', 4);
    g.append('title');
    return g;
  });
  gf.attr('transform', (d) => `translate(${d.ult.x},${d.ult.y})`).style('opacity', 0.55);
  gf.select('circle').style('stroke', (d) => RP_COR[d.tm]);
  gf.select('text.q').style('fill', (d) => RP_COR[d.tm]);
  gf.select('text.nm').text((d) => `${d.nome}: posição desconhecida`).style('fill', '#ddd');
  gf.select('title').text((d) => `${d.nome}: sem posição na demo neste instante; o círculo é a última posição conhecida, de ${(T - d.ult.t).toFixed(1).replace('.', ',')} s atrás`);
  // distância para troca: linha de você até cada colega vivo (verde perto, vermelha longe)
  const eu = vivos.find((d) => d.eu);
  const elos = st.elo && eu ? vivos.filter((d) => !d.eu && d.tm === eu.tm).map((d) => {
    const m = Math.hypot(d.x - eu.x, d.y - eu.y) * (st.escala || 4.4) * 0.0254;
    return { p: d.p, x1: eu.x, y1: eu.y, x2: d.x, y2: d.y, m, ok: m <= RP_TROCA_M };
  }) : [];
  const ge = st.gElo.selectAll('g.elo').data(elos, (d) => d.p).join((en) => {
    const g = en.append('g').attr('class', 'elo');
    g.append('line'); g.append('text');
    return g;
  });
  ge.select('line').attr('x1', (d) => d.x1).attr('y1', (d) => d.y1).attr('x2', (d) => d.x2).attr('y2', (d) => d.y2)
    .style('stroke', (d) => (d.ok ? '#6fdc7f' : '#ff6b7a')).style('stroke-width', (d) => (d.ok ? 3 : 2))
    .style('stroke-dasharray', (d) => (d.ok ? null : '7 6')).style('opacity', 0.8);
  ge.select('text').attr('x', (d) => (d.x1 + d.x2) / 2).attr('y', (d) => (d.y1 + d.y2) / 2 - 6).attr('text-anchor', 'middle')
    .text((d) => `${Math.round(d.m)} m`).style('font-size', '17px').style('font-weight', '800')
    .style('fill', (d) => (d.ok ? '#b8f5c0' : '#ffb3bb')).style('paint-order', 'stroke').style('stroke', '#0b0f14').style('stroke-width', 4);
  const sozinho = st.elo && eu && elos.length > 0 && !elos.some((d) => d.ok);
  st.gElo.selectAll('circle.soz').data(sozinho ? [eu] : []).join('circle').attr('class', 'soz')
    .attr('cx', (d) => d.x).attr('cy', (d) => d.y).attr('r', 34)
    .style('fill', 'none').style('stroke', '#ff6b7a').style('stroke-width', 3).style('stroke-dasharray', '6 5');
  st.gElo.selectAll('text.soz').data(sozinho ? [eu] : []).join('text').attr('class', 'soz')
    .attr('x', (d) => d.x).attr('y', (d) => d.y + 58).attr('text-anchor', 'middle').text('sem troca')
    .style('font-size', '19px').style('font-weight', '800').style('fill', '#ff6b7a').style('paint-order', 'stroke').style('stroke', '#0b0f14').style('stroke-width', 4);
  const cone = d3.arc().innerRadius(0).outerRadius(48);
  const g = st.gPl.selectAll('g.pl').data(vivos, (d) => d.p).join((en) => {
    const g = en.append('g').attr('class', 'pl');
    g.append('path').attr('class', 'cone');
    g.append('circle').attr('class', 'eu');
    g.append('circle').attr('class', 'body');
    g.append('path').attr('class', 'c4').attr('fill-rule', 'evenodd').attr('d', RP_IC.c4[1]);
    g.append('text').attr('class', 'nm');
    return g;
  });
  // tamanho dos jogadores e nomes acompanha o tamanho do radar na tela (tela cheia e celular ficam legíveis)
  const vbW = +String(st.svg.attr('viewBox') || '0 0 1024 1024').split(' ')[2] || 1024; const pxW = (st.svg.node() && st.svg.node().clientWidth) || 800;
  const esc = Math.max(0.62, Math.min(1.7, 0.55 * vbW / pxW)); const ke = esc / 0.62;
  g.attr('transform', (d) => `translate(${d.x},${d.y}) scale(${esc})`);
  g.select('path.cone').attr('d', (d) => { const a = (90 - d.yaw) * Math.PI / 180; return cone({ startAngle: a - 0.6, endAngle: a + 0.6 }); })
    .style('fill', (d) => RP_COR[d.tm]).style('opacity', 0.38);
  g.select('circle.eu').attr('r', (d) => (d.eu ? 19 : 0)).style('fill', 'none').style('stroke', '#F2C35B').style('stroke-width', 3);
  g.select('circle.body').attr('r', 13).style('fill', (d) => RP_COR[d.tm]).style('stroke', '#0b0f14').style('stroke-width', 2.2);
  g.select('path.c4').attr('transform', 'translate(10,6) scale(1.2)').style('fill', '#ff5a4a').style('stroke', '#0b0f14').style('stroke-width', 0.8)
    .style('display', (d) => (temC4.has(d.p) ? null : 'none'));
  // nomes curtos e sem encavalar (o seu sempre aparece); nomes do mapa somem quando há jogador em cima
  const rotulo = (d) => (d.eu ? 'VOCÊ' : (String(d.nome).length > 11 ? String(d.nome).slice(0, 10) + '…' : String(d.nome)));
  const comNome = new Set(); const caixas = [];
  const livre = (c, lst) => lst.every((o) => c[2] < o[0] || c[0] > o[2] || c[3] < o[1] || c[1] > o[3]);
  const selP = st.x4 ? st.x4.sel : null, prio = (d) => (d.eu ? 2 : 0) + (d.p === selP ? 1 : 0);
  [...vivos].sort((a, b) => prio(b) - prio(a)).forEach((d) => {
    const w = (rotulo(d).length * 12.5 + 8) * ke; const c = [d.x - w / 2, d.y - 44 * ke, d.x + w / 2, d.y - 12 * ke];
    if (livre(c, caixas)) { caixas.push(c); comNome.add(d.p); }
  });
  for (const d of vivos) caixas.push([d.x - 22 * ke, d.y - 22 * ke, d.x + 22 * ke, d.y + 22 * ke]);
  st.gRot.selectAll('text').style('display', (r) => {
    const n = String(r[2]).split('|'); const w = Math.max(...n.map((s) => s.length)) * 8.5 + 4; const h = 17 * n.length;
    return livre([r[0] - w / 2, r[1] - h / 2, r[0] + w / 2, r[1] + h / 2], caixas) ? null : 'none';
  });
  g.select('text.nm').style('display', (d) => (comNome.has(d.p) ? null : 'none'))
    .attr('y', -20).attr('text-anchor', 'middle').text(rotulo)
    .style('font-size', '20px').style('font-weight', '700').style('fill', '#fff').style('paint-order', 'stroke').style('stroke', '#0b0f14').style('stroke-width', 5);

  if (window.rpCoachRender) window.rpCoachRender(st, o, T);
  if (window.rpExtraRender) window.rpExtraRender(st, o, T);
  // killfeed no canto do mapa: kills dos últimos 6 s
  const recentes = kills.filter((e) => T - +e.t < 6).slice(-5);
  const fk = recentes.map((e) => e.t + e.v).join('|') + '#' + window.RP_ICV;
  if (fk !== st.feedKey) {
    st.feedKey = fk;
    st.feed.replaceChildren(...recentes.map((e) => {
      const row = rpEl('div', 'rp2-k' + (rpBool(e.eu) ? ' eu' : ''));
      const ta = pl.find((d) => d.nome === e.a), tv = pl.find((d) => d.nome === e.v);
      row.append(rpEl('span', 'rp2-kt', window.csRelogioRef(+e.t, ctxR).relogio));
      const a = rpEl('span', 'rp2-kn', e.a || 'mundo'); if (ta) a.style.color = RP_COR[ta.tm]; row.append(a);
      const kc = rpClasse(e.arma) || 'rifle';
      const w = rpIcone(e.arma, kc, 15, 'rp2-kw'); if (w) { w.setAttribute('title', e.arma); row.append(w); }
      if (rpBool(e.hs)) row.append(rpIcone('headshot', 'hs', 14, 'rp2-kw'));
      const v = rpEl('span', 'rp2-kn', e.v); if (tv) v.style.color = RP_COR[tv.tm]; row.append(v);
      return row;
    }));
  }
}
