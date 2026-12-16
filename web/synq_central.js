/* SYNQ Central 1.1 — integração do protótipo SYNQ-Central 2.2C-4 (primeira fatia + revisão).
   - Navegação: as seis áreas sempre visíveis na barra lateral; só os destinos da área ativa aparecem (as outras se
     expandem ao clicar). Cada destino mostra o módulo do aplicativo que abre e, quando a correspondência é parcial,
     diz isso. Destinos sem módulo próprio abrem o módulo mais próximo com aviso; não há rótulo interno na navegação.
     "Outros módulos" e "Usar a navegação anterior" continuam (localStorage 'synq.nav' = 'synq' | 'anterior').
   - Central pessoal ligada aos dados reais por /api/synq/central (contrato v2 em app/synq/__init__.py): partida = k
     do aplicativo, jogador = SteamID. Indicador sem cobertura aparece como indisponível, com o motivo; nunca zero.
   - Relógio: restante (arredondado para cima só na tela) quando a própria partida comprova a regra de tempo
     (D.relogio, medida na demo); senão, tempo decorrido.
   - "Rever" abre o Replay real no round e instante, com o recuo de 5 s aplicado UMA vez, aqui, limitado ao início.
   Esta interface não guarda dados de partida; só a navegação e a última seleção (synq.nav, synq.destino, synq.central.sel). */
(function () {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (t, a) => { const e = document.createElementNS(NS, t); Object.entries(a || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  const LSN = 'synq.nav'; const LSS = 'synq.central.sel';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } } };
  const RECUO = 5; // s — só no player
  const LOGO = ["M46.04 -44.04L46.12 -44.17L46.09 -44.33L45.47 -45.84L45.38 -45.97L45.22 -46.00L44.67 -46.00L41.00 -46.00L-10.11 -46.00L-10.33 -45.98L-10.46 -45.95L-10.66 -45.89L-14.57 -44.27L-14.76 -44.17L-14.87 -44.10L-15.04 -43.96L-46.64 -12.36L-46.88 -12.00L-46.97 -11.58L-46.97 -8.81L-46.88 -8.39L-46.64 -8.04L-29.56 9.05L-26.65 11.96L-26.57 12.04L-26.48 12.10L-26.37 12.17L-26.28 12.23L-26.18 12.27L-22.27 13.89L-22.17 13.93L-22.07 13.95L-21.94 13.98L-21.83 14.00L-21.72 14.00L-17.61 14.00L5.15 14.00L5.57 13.92L5.93 13.68L6.17 13.32L6.36 12.84L6.45 12.42L6.36 12.00L6.13 11.64L-14.40 -8.88L-14.47 -8.97L-14.77 -9.42L-14.85 -9.61L-14.94 -10.09L-14.94 -10.30L-14.85 -10.78L-14.77 -10.97L-14.47 -11.42L-14.40 -11.51L-3.87 -22.03L-3.79 -22.10L-3.34 -22.40L-3.14 -22.48L-2.61 -22.59L-2.51 -22.60L21.71 -22.60L21.93 -22.62L22.06 -22.65L22.26 -22.71L26.17 -24.33L26.36 -24.43L26.47 -24.50L26.64 -24.64L45.64 -43.64Z", "M-46.04 44.04L-46.12 44.17L-46.09 44.33L-45.47 45.84L-45.38 45.97L-45.22 46.00L-44.67 46.00L-41.00 46.00L10.11 46.00L10.33 45.98L10.46 45.95L10.66 45.89L14.57 44.27L14.76 44.17L14.87 44.10L15.04 43.96L46.64 12.36L46.88 12.00L46.97 11.58L46.97 8.81L46.88 8.39L46.64 8.04L29.56 -9.05L26.65 -11.96L26.57 -12.04L26.48 -12.10L26.37 -12.17L26.28 -12.23L26.18 -12.27L22.27 -13.89L22.17 -13.93L22.07 -13.95L21.94 -13.98L21.83 -14.00L21.72 -14.00L17.61 -14.00L-5.15 -14.00L-5.57 -13.92L-5.93 -13.68L-6.17 -13.32L-6.36 -12.84L-6.45 -12.42L-6.36 -12.00L-6.13 -11.64L14.40 8.88L14.47 8.97L14.77 9.42L14.85 9.61L14.94 10.09L14.94 10.30L14.85 10.78L14.77 10.97L14.47 11.42L14.40 11.51L3.87 22.03L3.79 22.10L3.34 22.40L3.14 22.48L2.61 22.59L2.51 22.60L-21.71 22.60L-21.93 22.62L-22.06 22.65L-22.26 22.71L-26.17 24.33L-26.36 24.43L-26.47 24.50L-26.64 24.64L-45.64 43.64Z"];
  function marca() {
    const w = el('div', 'synq-marca'); const s = sv('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true', class: 'synq-logo' });
    LOGO.forEach((d) => s.append(sv('path', { d, fill: 'currentColor' })));
    w.append(s, el('strong', null, 'SYNQ'), el('small', null, '/ CS2')); return w;
  }

  // ---------------------------------------------------------------- formatação (precisão original nos dados)
  const num = (v, d = 1) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: d });
  const pct = (n, d) => (d ? `${num(100 * n / d)}%` : '—');
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  /** Relógio de exibição. `ref` = D.relogio (medido na partida). Restante arredondado para cima só quando a referência
   *  existe e o instante está dentro dela; senão, tempo decorrido desde o início do round. */
  function relogio(t, rd, ref) {
    ref = ref || (S.dado && S.dado.relogio) || {};
    const p = rd && rd.plant;
    const dec = () => ({ txt: `+${mmss(Math.max(0, Math.floor(t)))} decorrido`, tipo: 'decorrido' });
    if (p && p.estado === 'incerto') return dec();
    if (p && p.estado === 'registrado' && t >= p.t) {
      if (ref.bomba_s && t - p.t <= ref.bomba_s) return { txt: 'C4 ' + mmss(Math.max(0, Math.ceil(+(ref.bomba_s - (t - p.t)).toFixed(6)))), tipo: 'bomba' };
      return dec();
    }
    if (ref.round_s && t >= 0 && t <= ref.round_s) return { txt: mmss(Math.ceil(+(ref.round_s - t).toFixed(6))), tipo: 'round' };
    return dec();
  }

  // ---------------------------------------------------------------- navegação SYNQ
  // ext(aba do aplicativo, ação extra, estado, nota, nome do módulo que abre)
  const ext = (aba, extra, estado, nota, modulo) => ({ aba, extra, estado, nota, modulo });
  const igl = (item) => () => { const go = () => { const b = [...document.querySelectorAll('#igl-app .igl-ni')].find((x) => x.textContent.trim() === item); if (b) { b.click(); return true; } return false; }; if (!go()) { let n = 0; const t = setInterval(() => { if (go() || ++n > 30) clearInterval(t); }, 150); } };
  const AREAS = [
    ['Início', [['centralN', 'Central pessoal', ext('synq', null, 'novo', null, 'Central')]]],
    ['Desempenho', [['profile', 'Perfil do jogador', ext('placar', null, 'parcial', 'Abre o Placar da partida. O radar de frequências por round do protótipo ainda não existe.', 'Placar')],
      ['rounds', 'Por round', ext('nota', null, 'compatível', null, 'Nota por round')],
      ['patternsL', 'Padrões', ext('debrief', null, 'parcial', 'Abre o Debrief da partida. A lista de situações com denominadores está na Central (03).', 'Debrief')],
      ['duels', 'Mortes e duelos', ext('duelos', null, 'compatível', null, 'Duelos')],
      ['mech', 'Mecânica e mira', ext('mira', null, 'compatível', null, 'Mira')],
      ['utility', 'Utilitárias', ext('util', null, 'compatível', null, 'Utilitárias')],
      ['identity', 'Identidade competitiva', ext('placar', null, 'mais_proximo', 'Ainda não existe no aplicativo. Abrimos o módulo mais próximo, o Placar; a Nota por round também ajuda.', 'Placar')]]],
    ['Treino', [['routineM', 'Plano de hoje', ext('igl', igl('Treinar'), 'mais_proximo', 'O plano diário ainda não existe no aplicativo. Abrimos Treinar decisões (IGL Academy).', 'Treinar decisões')],
      ['individualJ', 'Academy individual', ext('treino', null, 'parcial', 'Abre o Treino do aplicativo; o treino cego só recebe dados até o corte.', 'Treino')],
      ['coach', 'Coach pessoal', ext('debrief', null, 'mais_proximo', 'O Coach pessoal ainda não existe. Abrimos o Debrief, onde fica o Coach por partida (também no Replay).', 'Debrief')]]],
    ['Evolução', [['progressK', 'Evolução e metas', ext('evolucao', null, 'parcial', 'Abre a Evolução entre partidas; metas pessoais ainda não existem.', 'Evolução')],
      ['log', 'Meu histórico', ext('inicio', null, 'parcial', 'Abre a lista das partidas analisadas. O registro manual de partidas ainda não existe.', 'Visão geral')]]],
    ['Explorer', [['explorer', 'Explorer', ext('mapa', null, 'parcial', 'Abre o Mapa de erros e acertos; a análise espacial do protótipo ainda não existe.', 'Mapa de erros')]]],
    ['IGL', [['igl0', 'Treinar decisões', ext('igl', igl('Treinar'), 'compatível', null, 'IGL › Treinar')], ['igl1', 'Tentativas', ext('igl', igl('Histórico de treinos'), 'compatível', null, 'IGL › Histórico')],
      ['igl2', 'Biblioteca', ext('igl', igl('Aprendizados e revisões'), 'parcial', 'Abre Aprendizados e revisões do IGL.', 'IGL › Aprendizados')], ['igl3', 'Perfil IGL', ext('igl', igl('Funções dos jogadores'), 'mais_proximo', 'O Perfil IGL ainda não existe. Abrimos Funções dos jogadores.', 'IGL › Funções')],
      ['igl4', 'Intelligence', ext('igl', igl('Visão geral'), 'parcial', 'Abre a Visão geral do IGL.', 'IGL › Visão geral')], ['igl5', 'Diagnóstico', ext('igl', igl('Padrões e previsibilidade'), 'mais_proximo', 'O Diagnóstico do IGL ainda não existe. Abrimos Padrões e previsibilidade.', 'IGL › Padrões')],
      ['igl6', 'Evolução do IGL', ext('igl', igl('Evolução'), 'compatível', null, 'IGL › Evolução')]]],
  ];
  const OUTROS = [['replay', 'Replay 2D'], ['placar', 'Placar'], ['economia', 'Economia'], ['comparar', 'Comparar rounds'], ['execs', 'Execs e táticas'], ['lineups', 'Lineups'], ['prancheta', 'Prancheta'], ['config', 'Configurações']];
  const DESTINOS = AREAS.flatMap(([a, ds]) => ds.map((d) => [a, ...d]));
  let atual = 'centralN';
  let areaAberta = 'Início';

  function modo() { return ls.get(LSN) === 'anterior' ? 'anterior' : 'synq'; }
  function irDestino(id) {
    const d = DESTINOS.find((x) => x[1] === id); if (!d) return;
    const [area, , nome, alvo] = d;
    atual = id; areaAberta = area; ls.set('synq.destino', id);
    window.abMostrar(alvo.aba); if (alvo.extra) alvo.extra();
    avisoDestino(alvo, area, nome);
    marcaNav(); window.scrollTo(0, 0);
  }
  function avisoDestino(alvo, area, nome) {
    document.querySelectorAll('.synq-aviso').forEach((x) => x.remove());
    if (!alvo.nota) return;
    const sec = document.querySelector(`.cs [data-aba="${alvo.aba}"]:not([hidden])`); if (!sec) return;
    const a = el('p', 'synq-aviso'); a.setAttribute('role', 'note');
    a.append(el('b', null, `${area} › ${nome}`), document.createTextNode(alvo.estado === 'mais_proximo' ? ' · módulo mais próximo. ' : ' · correspondência parcial. '), document.createTextNode(alvo.nota));
    const h = sec.querySelector('h2'); if (h) h.after(a); else sec.prepend(a);
  }
  function secao(id) {
    let s = document.getElementById(id);
    if (!s) { s = el('section', 'card synq-sec'); s.id = id; s.dataset.aba = id; s.hidden = true; const cs = document.querySelector('.cs'); const ref = document.getElementById('igl'); if (ref) ref.before(s); else cs.append(s); }
    return s;
  }
  let navEl = null;
  function montaNav() {
    const lat = document.querySelector('.hud-lat'); const lista = lat && lat.querySelector('.hud-lista');
    if (!lat || !lista) return false;
    if (!navEl) {
      navEl = el('nav', 'synq-nav'); navEl.setAttribute('aria-label', 'SYNQ — áreas');
      navEl.append(marca());
      AREAS.forEach(([area, ds]) => {
        const g = el('div', 'synq-area'); g.dataset.area = area;
        const ab = el('button', 'synq-ag', area); ab.type = 'button'; ab.setAttribute('aria-expanded', 'false');
        const sub = el('div', 'synq-subs'); sub.id = 'synq-sub-' + area.normalize('NFD').replace(/[^\w]/g, '');
        ab.setAttribute('aria-controls', sub.id);
        ab.onclick = () => { if (areaAberta === area && ds.some((d) => d[0] === atual)) { areaAberta = areaAberta === area ? null : area; marcaNav(); return; } irDestino(ds[0][0]); };
        ds.forEach(([id, nome, alvo]) => {
          const b = el('button', 'hud-it synq-it'); b.type = 'button'; b.dataset.synq = id;
          const tx = el('span', 'synq-itx'); tx.append(el('span', 'synq-in', nome));
          if (alvo.estado !== 'novo' && alvo.modulo && alvo.modulo !== nome) tx.append(el('small', 'synq-dest', `abre ${alvo.modulo}${alvo.estado === 'parcial' ? ' · parcial' : alvo.estado === 'mais_proximo' ? ' · mais próximo' : ''}`));
          else if (alvo.estado === 'parcial') tx.append(el('small', 'synq-dest', 'parcial'));
          b.append(tx); b.onclick = () => irDestino(id); sub.append(b);
        });
        g.append(ab, sub); navEl.append(g);
      });
      const out = el('details', 'synq-outros'); out.append(el('summary', 'synq-ag', 'Outros módulos'));
      OUTROS.forEach(([aba, nome]) => { const b = el('button', 'hud-it'); b.type = 'button'; b.append(el('span', null, nome)); b.onclick = () => { atual = null; document.querySelectorAll('.synq-aviso').forEach((x) => x.remove()); window.abMostrar(aba); marcaNav(); }; out.append(b); });
      navEl.append(out);
      const tg = el('button', 'synq-modo', 'Usar a navegação anterior'); tg.type = 'button'; tg.onclick = () => troca('anterior');
      navEl.append(tg);
      lista.before(navEl);
      const volta = el('button', 'synq-modo synq-modo2', 'Usar a navegação SYNQ'); volta.type = 'button'; volta.onclick = () => troca('synq');
      lista.append(volta);
    }
    aplicaModo();
    return true;
  }
  function troca(m) { ls.set(LSN, m); aplicaModo(); if (m === 'synq') irDestino('centralN'); }
  function aplicaModo() {
    const m = modo(); document.body.classList.toggle('synq-on', m === 'synq');
    const lista = document.querySelector('.hud-lat .hud-lista');
    if (navEl) navEl.hidden = m !== 'synq';
    if (lista) lista.hidden = m === 'synq';
  }
  function marcaNav() {
    if (!navEl) return;
    const aba = ls.get('cs-aba');
    const d = DESTINOS.find((x) => x[1] === atual);
    const ativo = d && aba === d[3].aba ? atual : null;
    navEl.querySelectorAll('.synq-area').forEach((g) => {
      const aberta = g.dataset.area === areaAberta;
      g.classList.toggle('aberta', aberta); g.querySelector('.synq-ag').setAttribute('aria-expanded', String(aberta));
      g.classList.toggle('ativa', !!d && ativo && d[0] === g.dataset.area);
    });
    navEl.querySelectorAll('.synq-it').forEach((b) => {
      const on = b.dataset.synq === ativo;
      b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  // ---------------------------------------------------------------- Central pessoal
  const S = { sel: (() => { try { return JSON.parse(ls.get(LSS) || '{}') || {}; } catch (e) { return {}; } })(), dado: null, r: null, carregando: false };
  function carrega() {
    const q = new URLSearchParams();
    if (S.sel.partida) q.set('partida', S.sel.partida);
    if (S.sel.jogador) q.set('jogador', S.sel.jogador);
    if (S.sel.lado) q.set('lado', S.sel.lado);
    S.carregando = true; desenha();
    return fetch('/api/synq/central?' + q).then((r) => r.json()).then((j) => { S.dado = j; S.carregando = false; if (j && j.partida) { S.sel.partida = j.partida.id; S.sel.jogador = j.jogador; ls.set(LSS, JSON.stringify(S.sel)); } desenha(); })
      .catch(() => { S.dado = { erro: 'Não foi possível ler os dados locais.' }; S.carregando = false; desenha(); });
  }
  function abrirReplay(k, r, tEvento, origemBtn) {
    // origem para o "← Voltar" do Replay. O alvo é o botão que abriu: ao voltar, o foco retorna a ele.
    const rv = origemBtn || document.querySelector('#synq .synq-play');
    const todos = [...document.querySelectorAll('#synq .synq-b')];
    if (window.csNav) window.csNav.origem = { aba: 'synq', partida: null, rolagem: (document.scrollingElement || document.documentElement).scrollTop, listas: [],
      alvo: rv && todos.includes(rv) ? { si: 0, cls: 'synq-b', idx: todos.indexOf(rv), chave: rv.textContent.replace(/\s+/g, ' ').trim().slice(0, 120), texto: 'Central pessoal' } : null };
    window.abMostrar('replay');
    const t = Math.max(0, +tEvento - RECUO);   // recuo aplicado uma única vez, limitado ao início do round
    if (window.rpIrPara) window.rpIrPara(+r, +t.toFixed(2), +k, true);
    const b = document.querySelector('#replay .rp5-btv'); if (b) b.textContent = '← Voltar para Central pessoal';
    window.synqUltimoReplay = { k: +k, r: +r, t_evento: +tEvento, t_aberto: +t.toFixed(2) };
  }
  window.SYNQ = { abrirReplay, irDestino, recarregar: carrega, relogio, estado: S };

  const nomeEv = (e) => ({ morte: `morte para ${e.outro}`, abate: `abate em ${e.outro}`, abate_aliado: `abate em aliado (${e.outro}); não conta`, abate_incerto: `abate em ${e.outro} (equipe incerta; não conta)` })[e.tipo] || e.tipo;
  /** instante a rever num round: a sua morte, senão o primeiro evento seu, senão o início */
  const instante = (a) => { const e = a.eventos.find((x) => x.tipo === 'morte') || a.eventos[0]; return e ? e.t : 0; };
  const indisp = (motivo) => { const s = el('span', 'synq-ind', 'indisponível'); s.title = motivo || ''; return s; };

  function desenha() {
    const s = secao('synq'); s.replaceChildren();
    const cab = el('div', 'synq-cab'); s.append(cab);
    cab.append(el('div', 'synq-tag', 'SYNQ / ANÁLISE LOCAL'));
    const h = el('h2', 'synq-tit', 'Central pessoal'); h.id = 'synq-titulo'; h.tabIndex = -1; cab.append(h);
    const D = S.dado;
    if (!D) { s.append(el('p', 'synq-nota', 'Carregando…')); return; }
    if (D.erro && !D.partidas) { s.append(el('p', 'synq-erro', D.erro)); return; }
    if (D.vazio) { s.append(el('p', 'synq-nota', D.aviso || 'Sem partidas.')); return; }
    // filtros: partida (k), jogador (SteamID), lado
    const f = el('div', 'synq-filtros'); f.append(el('span', 'synq-rot', 'PARTIDA DE REFERÊNCIA'));
    const sp = el('select'); sp.id = 'synq-partida'; sp.setAttribute('aria-label', 'Partida de referência');
    D.partidas.slice().reverse().forEach((p) => sp.append(new Option(`${p.data || '?'} · ${p.mapa} · ${p.placar}${p.tipo === 'exemplo' ? ' (exemplo)' : ''}`, String(p.id))));
    sp.value = String(D.partida && D.partida.id); sp.onchange = () => { S.sel = { partida: +sp.value, lado: S.sel.lado }; S.r = null; carrega(); };
    const sj = el('select'); sj.id = 'synq-jogador'; sj.setAttribute('aria-label', 'Jogador');
    (D.jogadores || []).slice().sort((a, b) => (b.eu - a.eu) || String(a.equipe).localeCompare(String(b.equipe)) || String(a.nome).localeCompare(String(b.nome)))
      .forEach((j) => { const o = new Option(`${j.nome || '(sem nome)'}${j.eu ? ' (você)' : ''} · ${j.equipe === 'meu' ? 'seu time' : j.equipe === 'adversario' ? 'adversário' : 'equipe desconhecida'}${j.ambiguo ? ' · nome repetido' : ''}${j.id_problema ? ' · sem SteamID único' : ''}`, j.id); o.disabled = !!j.id_problema || !j.id; sj.append(o); });
    sj.value = D.jogador || ''; sj.onchange = () => { S.sel.jogador = sj.value; S.r = null; carrega(); };
    const lw = el('div', 'synq-sw'); lw.setAttribute('role', 'group'); lw.setAttribute('aria-label', 'Lado');
    [['', 'Ambos'], ['CT', 'CT'], ['TR', 'TR']].forEach(([v, t]) => { const b = el('button', 'synq-b', t); b.type = 'button'; b.setAttribute('aria-pressed', String((S.sel.lado || '') === v)); b.onclick = () => { S.sel.lado = v || null; S.r = null; carrega(); }; lw.append(b); });
    const hist = el('button', 'synq-b synq-hist', 'Meu histórico →'); hist.type = 'button'; hist.onclick = () => irDestino('log');
    f.append(sp, sj, lw, hist);
    s.append(f);
    if (D.exemplo) s.append(el('p', 'synq-av', 'Partida de exemplo (nomes trocados): não entra em nenhuma soma pessoal.'));
    if (D.erro) { s.append(el('p', 'synq-erro', D.erro)); return; }
    if (D.sem_jogador) { s.append(el('p', 'synq-av', `Sem jogador para mostrar: ${D.sem_jogador}.`)); return; }
    const J = (D.jogadores || []).find((j) => j.id === D.jogador) || {};
    const rows = D.rounds || []; const E = D.estatisticas;
    const cobertura = rows.find((a) => a.cobertura);
    const recorte = `${D.partida.data || ''} · ${D.partida.mapa} · ${D.lado ? 'só ' + D.lado : 'CT e TR'}`;
    const g = el('div', 'synq-grid'); s.append(g);

    // 01 Como estou jogando?
    const c1 = el('article', 'synq-card synq-jogo'); g.append(c1);
    const c1e = el('div', 'synq-c1e'); const c1d = el('div', 'synq-c1d'); const c1b = el('div', 'synq-c1b'); c1.append(c1e, c1d, c1b);
    c1e.append(el('div', 'synq-rot', '01 / COMO ESTOU JOGANDO?'), el('h3', null, J.nome || '—'),
      el('p', 'synq-sub', `Partida filtrada: ${recorte} · ${rows.length} rounds · placar do time ${D.partida.placar_equipe || 'desconhecido'}${D.partida.placar_confere === false ? ' (não confere com os rounds)' : ''}`));
    if (cobertura) c1e.append(el('p', 'synq-av', `Eventos indisponíveis para este jogador: ${cobertura.cobertura}. Lado, resultado e placar continuam visíveis; os indicadores abaixo não são zero, estão indisponíveis.`));
    const st = el('div', 'synq-stats');
    const stat = (valor, rot, det, t, motivo) => { const d = el('div'); if (valor == null) d.append(indisp(motivo)); else d.append(el('b', null, valor)); d.append(el('span', null, rot)); if (det) d.append(el('small', null, det)); if (t) d.title = t; st.append(d); };
    const ab = E.abates; const mo = E.mortes; const rca = E.rounds_com_abate; const sob = E.sobrevivencia;
    stat(ab.valor == null ? null : `${ab.valor} / ${mo.valor}`, 'Abates / mortes', ab.valor == null ? null : `em ${ab.rounds} de ${E.rounds.valor} rounds${ab.incertos ? ` · ${ab.incertos} abate(s) de equipe incerta fora` : ''}`,
      `Unidade: abates e mortes nos rounds. Origem: ${ab.origem}.`, ab.indisponivel);
    stat(rca.den ? pct(rca.num, rca.den) : null, 'Rounds com abate', rca.den ? `${rca.num} de ${rca.den} rounds${rca.sem_cobertura ? ` · ${rca.sem_cobertura} sem cobertura` : ''}` : null, 'Rounds com ao menos um abate ÷ rounds em que isso pode ser verificado.', rca.indisponivel);
    stat(sob.den ? pct(sob.num, sob.den) : null, 'Sobrevivência', sob.den ? `${sob.num} de ${sob.den} rounds${sob.desconhecidos ? ` · ${sob.desconhecidos} desconhecidos` : ''}` : null, `Rounds sem morte ÷ rounds com estado final conhecido. ${sob.origem}.`, sob.indisponivel);
    c1e.append(st);
    const alvo = rows.find((a) => a.r === S.r) || rows.find((a) => a.eventos.some((e) => e.tipo === 'morte' && e.primeira_do_round)) || rows.find((a) => a.resultado === 'D' && a.morreu) || rows[0];
    if (alvo) {
      S.r = alvo.r;
      const ev = alvo.eventos.find((e) => e.tipo === 'morte') || alvo.eventos[0];
      const tEv = ev ? ev.t : 0;
      const ac = el('div', 'synq-acoes');
      const rv = el('button', 'synq-b synq-play', `▶ Rever R${alvo.r}`); rv.type = 'button'; rv.dataset.r = alvo.r; rv.dataset.t = tEv;
      rv.title = ev ? `Abre o Replay ${RECUO} s antes de: ${ev.tipo === 'morte' ? 'sua morte' : 'seu abate'} (${relogio(tEv, alvo).txt})` : 'Abre o Replay no início do round';
      rv.onclick = () => abrirReplay(D.partida.id, alvo.r, tEv, rv);
      const pf = el('button', 'synq-b', 'Perfil →'); pf.type = 'button'; pf.onclick = () => irDestino('profile');
      ac.append(rv, pf); c1e.append(ac);
      if (alvo.eventos.length) {
        const ul = el('ul', 'synq-evs'); ul.setAttribute('aria-label', `Seus eventos no round ${alvo.r}`);
        alvo.eventos.forEach((e) => { const li = el('li'); const b = el('button', 'synq-lnk', `${relogio(e.t, alvo).txt} · ${nomeEv(e)}${e.tipo === 'morte' && e.troca ? ' (trocada)' : ''}`); b.type = 'button'; b.title = `${num(e.t, 3)} s desde o início do round${e.pos ? '' : ' · sem posição confiável no Replay'}`; b.onclick = () => abrirReplay(D.partida.id, alvo.r, e.t, b); li.append(b); ul.append(li); });
        c1e.append(ul);
      }
      // mini-radar proporcional com os eventos do round (posições do Replay; sem posição confiável = não desenhado)
      if (D.partida.radar) {
        const fig = el('figure', 'synq-radar');
        const svg = sv('svg', { viewBox: '0 0 1024 1024', role: 'img', 'aria-label': `Radar de ${D.partida.mapa}, round ${alvo.r}: ${alvo.eventos.filter((e) => e.pos).length} de ${alvo.eventos.length} evento(s) com posição` });
        svg.append(sv('image', { href: `/radar/${D.partida.radar}.png`, width: 1024, height: 1024 }));
        alvo.eventos.filter((e) => e.pos).forEach((e) => {
          const c = sv('circle', { cx: e.pos[0], cy: e.pos[1], r: 18, class: e.tipo === 'morte' ? 'synq-m' : e.tipo === 'abate' ? 'synq-k' : 'synq-o' });
          const tt = sv('title'); tt.textContent = `${nomeEv(e)} · ${relogio(e.t, alvo).txt}`; c.append(tt); svg.append(c);
        });
        const sem = alvo.eventos.filter((e) => !e.pos).length;
        const leg = el('figcaption');
        leg.append(el('span', 'synq-lg', `R${alvo.r} · ${alvo.lado || '?'} · ${ev ? (ev.tipo === 'morte' ? 'morte ' : 'abate ') + relogio(tEv, alvo).txt : 'sem eventos seus'}${alvo.plant.estado === 'incerto' ? ' · horário do plant incerto' : ''}`));
        const li = el('span', 'synq-leg'); li.append(el('i', 'synq-lk'), document.createTextNode('abate'), el('i', 'synq-lm'), document.createTextNode('morte'));
        if (alvo.eventos.some((e) => e.pos && e.tipo !== 'morte' && e.tipo !== 'abate')) li.append(el('i', 'synq-lo'), document.createTextNode('aliado/incerto'));
        leg.append(li);
        if (sem) leg.append(el('span', 'synq-lg', `${sem} evento(s) sem posição confiável no Replay (não desenhados)`));
        fig.append(svg, leg); c1d.append(fig);
      }
    }
    const tira = el('div', 'synq-rounds'); tira.setAttribute('role', 'group'); tira.setAttribute('aria-label', 'Rounds');
    rows.forEach((a) => {
      const res = a.resultado || '?';
      const b = el('button', `synq-r r${res === '?' ? 'X' : res}`); b.type = 'button'; b.setAttribute('aria-pressed', String(alvo && a.r === alvo.r));
      b.setAttribute('aria-label', `Round ${a.r} · ${({ V: 'vitória', D: 'derrota', '?': 'resultado ausente' })[res]}${a.plant.estado === 'incerto' ? ' · horário do plant incerto' : ''}`);
      b.append(el('span', null, String(a.r)), el('small', null, res)); b.onclick = () => { S.r = a.r; desenha(); const x = document.querySelector('#synq .synq-play'); if (x) x.focus({ preventScroll: true }); };
      tira.append(b);
    });
    c1b.append(tira);
    const inc = rows.filter((a) => a.plant.estado === 'incerto').map((a) => 'R' + a.r);
    const aus = rows.filter((a) => !a.resultado).map((a) => 'R' + a.r);
    const ref = D.relogio || {};
    c1b.append(el('small', 'synq-nota', `V vitória · D derrota${aus.length ? ' · ? resultado ausente em ' + aus.join(', ') : ''}${inc.length ? ' · horário do plant incerto em ' + inc.join(', ') + ' (relógio mostrado como tempo decorrido)' : ''} · Selecione um round para rever.`));
    if (!ref.round_s || !ref.bomba_s) c1b.append(el('small', 'synq-nota', `Relógio: ${!ref.round_s ? 'nenhum round desta partida terminou por tempo, então o relógio do round aparece como tempo decorrido' : ''}${!ref.round_s && !ref.bomba_s ? '; ' : ''}${!ref.bomba_s ? 'sem explosão medida nesta partida, o tempo após o plant aparece como decorrido' : ''}.`));
    if (D.conciliacao && (D.conciliacao.fora_do_round_mortes || D.conciliacao.fora_do_round_abates || D.conciliacao.abates_aliado)) {
      const c = D.conciliacao;
      c1b.append(el('small', 'synq-nota synq-conc', `Placar da partida: ${c.placar_abates} abates e ${c.placar_mortes} mortes. Nos rounds: ${c.rounds_abates} e ${c.rounds_mortes}. Diferença: ${c.fora_do_round_abates} abate(s) e ${c.fora_do_round_mortes} morte(s) fora do tempo de round${c.abates_aliado ? `; ${c.abates_aliado} abate(s) em aliado não contam` : ''}.`));
    }

    // 02 O que treinar hoje? — só ações que existem; nenhum plano personalizado é sugerido
    const c2 = el('article', 'synq-card synq-treino'); g.append(c2);
    c2.append(el('div', 'synq-rot', '02 / O QUE TREINAR HOJE?'), el('h3', null, 'Escolha um treino'),
      el('p', 'synq-sub', 'Ainda não há plano diário automático. Estas ações já existem no aplicativo.'));
    const casoMorte = (D.casos || []).find((c) => c.id === 'morte_sem_troca');
    const rRever = (casoMorte && casoMorte.rounds[0]) || (alvo && alvo.r);
    const ops = [
      ['Treinar decisões', 'IGL Academy: responda antes de ver o que aconteceu.', () => irDestino('igl0')],
      ['Rever um round', rRever ? `R${rRever}${casoMorte && casoMorte.rounds[0] === rRever ? ' · morte sem troca' : ''}: abre o Replay ${RECUO} s antes do lance.` : 'Sem round para rever neste recorte.',
        rRever ? (btn) => { const a = rows.find((x) => x.r === rRever); abrirReplay(D.partida.id, rRever, a ? instante(a) : 0, btn); } : null],
      ['Academy individual', 'Treino do aplicativo; o treino cego só recebe dados até o corte.', () => irDestino('individualJ')],
    ];
    const lista2 = el('div', 'synq-ops');
    ops.forEach(([t, d, fn]) => { const b = el('button', 'synq-b synq-op'); b.type = 'button'; b.append(el('b', null, t + ' →'), el('span', null, d)); if (fn) b.onclick = () => fn(b); else b.disabled = true; lista2.append(b); });
    c2.append(lista2);

    // 03 Onde estou errando?
    const c3 = el('article', 'synq-card synq-casos'); g.append(c3);
    c3.append(el('div', 'synq-rot', '03 / ONDE ESTOU ERRANDO?'), el('h3', null, 'Situações para rever'),
      el('p', 'synq-sub', `Partida filtrada (${recorte}). As ocorrências não comprovam erro individual.`));
    (D.casos || []).forEach((c) => {
      const w = el('div', 'synq-caso'); w.title = `${c.regra}. ${c.pergunta}`;
      const barra = el('i'); const pr = el('em'); pr.style.width = `${c.den ? 100 * c.rounds.length / c.den : 0}%`; barra.append(pr);
      w.append(el('span', null, c.nome), barra, c.den ? el('b', null, `${c.rounds.length}/${c.den}`) : indisp(cobertura && cobertura.cobertura));
      c3.append(w);
      if (c.sem_cobertura && c.den) c3.append(el('small', 'synq-nota', `${c.sem_cobertura} round(s) não puderam ser avaliados e ficaram fora do denominador.`));
      if (c.rounds.length) {
        const rr = el('div', 'synq-rr'); rr.setAttribute('role', 'group'); rr.setAttribute('aria-label', `${c.nome}: rounds para rever`);
        c.rounds.forEach((r) => { const a = rows.find((x) => x.r === r); const b = el('button', 'synq-b synq-rv', `▶ R${r}`); b.type = 'button'; b.setAttribute('aria-label', `Rever round ${r} (${c.nome})`); b.title = `Abre o Replay ${RECUO} s antes do lance`; b.onclick = () => { S.r = r; abrirReplay(D.partida.id, r, a ? instante(a) : 0, b); }; rr.append(b); });
        c3.append(rr);
      }
    });
    c3.append(el('small', 'synq-nota', `Troca = um aliado abate quem te matou em até ${D.janela_troca_s} s. A coincidência de tempo não prova oportunidade, intenção ou culpa.`));

    // 04 Estou evoluindo? — série do jogador em todas as partidas pessoais e nos dois lados
    const c4 = el('article', 'synq-card synq-evo'); g.append(c4);
    const evs = D.evolucao || []; const ok = evs.filter((x) => x.rounds_com_abate != null);
    c4.append(el('div', 'synq-rot', '04 / ESTOU EVOLUINDO?'), el('div', 'synq-fonte', `Série do jogador: todas as partidas pessoais, CT e TR (não segue o filtro de partida nem de lado). Exemplos e demos profissionais ficam fora.`));
    if (ok.length < 2) c4.append(el('p', 'synq-sub', 'São precisas ao menos duas partidas deste jogador com eventos atribuíveis para comparar.'));
    else {
      const ult = ok[ok.length - 1]; const tot = ok.reduce((a, x) => [a[0] + x.rounds_com_abate, a[1] + x.rounds_com_abate_den], [0, 0]);
      c4.append(el('h3', null, `${pct(ult.rounds_com_abate, ult.rounds_com_abate_den)} rounds com abate`),
        el('p', 'synq-sub', `Última partida (${ult.data} · ${ult.mapa}) · média de ${ok.length} partidas: ${pct(tot[0], tot[1])} (${tot[0]} de ${tot[1]} rounds).`));
      const W = 400, H = 120; const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'synq-linha', role: 'img', 'aria-label': 'Rounds com abate por partida: ' + evs.map((x) => `${x.data} ${x.rounds_com_abate == null ? 'indisponível' : pct(x.rounds_com_abate, x.rounds_com_abate_den)}`).join('; ') });
      [0, 50, 100].forEach((v) => { const y = 112 - v; svg.append(sv('line', { x1: 0, x2: W, y1: y, y2: y, class: 'synq-gr' })); const t = sv('text', { x: W - 2, y: y - 3, 'text-anchor': 'end', class: 'synq-ax' }); t.textContent = v + '%'; svg.append(t); });
      const X = (i) => 10 + i * (W - 60) / Math.max(1, evs.length - 1); const Y = (x) => 112 - 100 * x.rounds_com_abate / x.rounds_com_abate_den;
      let seg = [];
      const fecha = () => { if (seg.length > 1) svg.append(sv('polyline', { points: seg.join(' ') })); seg = []; };
      evs.forEach((x, i) => { if (x.rounds_com_abate == null) { fecha(); return; } seg.push(`${X(i)},${Y(x)}`); });
      fecha();
      evs.forEach((x, i) => {
        if (x.rounds_com_abate == null) { const m = sv('text', { x: X(i), y: 108, 'text-anchor': 'middle', class: 'synq-ax' }); m.textContent = '×'; const tt = sv('title'); tt.textContent = `${x.data} · ${x.mapa}: indisponível (${x.indisponivel})`; m.append(tt); svg.append(m); return; }
        const c = sv('circle', { cx: X(i), cy: Y(x), r: x.partida === D.partida.id ? 6 : 4, class: x.partida === D.partida.id ? 'synq-atual' : '' });
        const tt = sv('title'); tt.textContent = `${x.data} · ${x.mapa} · ${x.rounds_com_abate}/${x.rounds_com_abate_den}${x.partida === D.partida.id ? ' · partida filtrada' : ''}`; c.append(tt); svg.append(c);
      });
      c4.append(svg);
      const fora = evs.length - ok.length;
      c4.append(el('small', 'synq-nota', `Rounds com abate ÷ rounds verificáveis de cada partida. Ponto maior = partida filtrada.${fora ? ` ${fora} partida(s) sem eventos atribuíveis (×) ficaram fora da média.` : ''} Não indica causa.`));
    }
    const a4 = el('div', 'synq-acoes'); const b4 = el('button', 'synq-b', 'Evolução →'); b4.type = 'button'; b4.onclick = () => irDestino('progressK'); a4.append(b4); c4.append(a4);
    const det = el('details', 'synq-orig'); s.append(det); det.append(el('summary', null, 'Origem dos dados e limites'));
    Object.entries(D.origem || {}).forEach(([k, v]) => det.append(el('p', 'synq-nota', `${k}: ${v}`)));
    if (D.relogio) det.append(el('p', 'synq-nota', `relógio: ${D.relogio.origem}. A regra do servidor não é guardada pelo aplicativo; ela é medida na própria partida.`));
    det.append(el('p', 'synq-nota', 'Jogador identificado pelo SteamID. Tempos em segundos desde o início do round, na precisão da demo; o relógio só é arredondado (para cima) na tela. Posições só são desenhadas quando um único evento do Replay tem o mesmo round, autor, vítima e instante. O Replay abre 5 s antes do evento, uma única vez.'));
  }

  // ---------------------------------------------------------------- inicialização
  function inicia() {
    secao('synq');
    if (!montaNav()) return false;
    const ab = window.abMostrar;
    if (ab && !ab.synq) {
      const novo = function (aba) { const r = ab.apply(this, arguments); if (aba === 'synq' && !S.dado && !S.carregando) carrega(); setTimeout(marcaNav, 0); return r; };
      novo.synq = true; window.abMostrar = novo;
    }
    // o index chama abMostrar("inicio") e dispara "load" no fim: a área SYNQ é aberta depois disso
    const abre = () => { if (modo() === 'synq') { const d = ls.get('synq.destino'); irDestino(d && DESTINOS.some((x) => x[1] === d) ? d : 'centralN'); } };
    let feito = false; const uma = () => { if (!feito) { feito = true; setTimeout(abre, 0); } };
    window.addEventListener('load', uma); if (document.readyState === 'complete') setTimeout(uma, 50);
    return true;
  }
  if (!inicia()) { const t = setInterval(() => { if (inicia()) clearInterval(t); }, 200); setTimeout(() => clearInterval(t), 15000); }
})();
