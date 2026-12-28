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
  /** Relógio de exibição. Referência comum com o Replay: o tempo decorrido usa a MESMA função do Replay (rpMmss, que
   *  arredonda para cima só na tela) sobre o mesmo instante `t` (segundos desde o fim do freeze time, como na demo).
   *  O relógio regressivo do round só aparece quando a própria partida comprova a duração (D.relogio.oficial.round_s);
   *  depois do plant, tempo decorrido desde o plant (o temporizador da bomba não é verificável na demo). */
  const fmt = (x) => (typeof rpMmss === 'function' ? rpMmss(x) : (() => { const v = Math.max(0, Math.ceil(+(+x).toFixed(6))); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; })());
  function relogio(t, rd, ref) {
    ref = ref || (S.dado && S.dado.relogio) || {};
    const ctx = { plant: rd && rd.plant, t_fim: rd && rd.t_fim, round_s: (ref.oficial || {}).round_s || null };
    if (window.csRelogioRef) { const x = window.csRelogioRef(t, ctx); return { txt: x.txt, curto: x.decorrido, tipo: x.tipo, decorrido: x.decorrido, oficial: x.oficial, relogio: x.relogio }; }
    // sem o Replay carregado (não deveria acontecer no aplicativo): mesma regra, local
    const dec = fmt(t); const p = ctx.plant; const fim = ctx.t_fim;
    if (fim != null && t > fim + 0.05) return { txt: `${dec} (${num(t - fim)} s após o fim)`, curto: dec, tipo: 'pos_fim', decorrido: dec };
    if (p && p.estado === 'registrado' && t >= p.t) return { txt: `${dec} · plant +${fmt(t - p.t)}`, curto: dec, tipo: 'pos_plant', decorrido: dec, relogio: `plant +${fmt(t - p.t)}` };
    if (ctx.round_s && (!p || p.estado !== 'incerto') && t >= 0 && t <= ctx.round_s) return { txt: `${dec} · ${fmt(ctx.round_s - t)} no relógio`, curto: dec, tipo: 'round', decorrido: dec, oficial: fmt(ctx.round_s - t), relogio: fmt(ctx.round_s - t) };
    return { txt: `${dec} de round`, curto: dec, tipo: 'decorrido', decorrido: dec, relogio: dec };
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
  // Um modo de cada vez: o atributo hidden é reforçado no CSS (as regras display:flex das barras o anulavam) e o
  // bloco escondido fica inerte (fora do Tab). Modo SYNQ: só a assinatura SYNQ; modo clássico: "Analisador CS2".
  function aplicaModo() {
    const m = modo(); document.body.classList.toggle('synq-on', m === 'synq');
    const lista = document.querySelector('.hud-lat .hud-lista');
    const marcaApp = document.querySelector('.hud-lat .hud-marca');
    if (navEl) { navEl.hidden = m !== 'synq'; navEl.inert = m !== 'synq'; }
    if (lista) { lista.hidden = m === 'synq'; lista.inert = m === 'synq'; }
    if (marcaApp) marcaApp.hidden = m === 'synq';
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
  const S = { sel: (() => { try { return JSON.parse(ls.get(LSS) || '{}') || {}; } catch (e) { return {}; } })(), dado: null, r: null, carregando: false, pedido: 0, ctl: null };
  /** Só a resposta do ÚLTIMO pedido vale: o servidor atende em paralelo (ThreadingHTTPServer) e uma partida fora do
   *  cache responde depois de uma que está nele. O pedido anterior é cancelado e, se ainda assim chegar, é ignorado;
   *  a seleção só é gravada a partir da resposta do pedido mais recente. */
  function carrega() {
    const q = new URLSearchParams();
    if (S.sel.partida) q.set('partida', S.sel.partida);
    if (S.sel.jogador) q.set('jogador', S.sel.jogador);
    if (S.sel.lado) q.set('lado', S.sel.lado);
    const id = ++S.pedido;
    if (S.ctl) { try { S.ctl.abort(); } catch (e) { /* sem cancelamento: a resposta antiga é ignorada pelo id */ } }
    const ctl = typeof AbortController === 'function' ? new AbortController() : null; S.ctl = ctl;
    S.carregando = true; desenha();
    return fetch('/api/synq/central?' + q, ctl ? { signal: ctl.signal } : undefined).then((r) => r.json()).then((j) => {
      if (id !== S.pedido) return;
      S.dado = j; S.carregando = false; S.ctl = null;
      if (j && j.partida) { S.sel.partida = j.partida.id; S.sel.jogador = j.jogador; ls.set(LSS, JSON.stringify(S.sel)); }
      desenha();
    }).catch(() => { if (id !== S.pedido) return; S.dado = { erro: 'Não foi possível ler os dados locais.' }; S.carregando = false; S.ctl = null; desenha(); });
  }
  function abrirReplay(k, r, tEvento, origemBtn) {
    if (S.carregando) return false;
    // só abre a partida pedida e só se o Replay dela existe neste PC (nunca cai em outra demo)
    if (!S.dado || !S.dado.partida || +S.dado.partida.id !== +k || !S.dado.tem_replay || !(S.dado.replay_rounds || []).includes(+r)) return false;
    // origem para o "← Voltar" do Replay. O alvo é o botão que abriu: ao voltar, o foco retorna a ele.
    const rv = origemBtn || document.querySelector('#synq .synq-play');
    const todos = [...document.querySelectorAll('#synq .synq-b-rv')];
    if (window.csNav) window.csNav.origem = { aba: 'synq', partida: null, rolagem: (document.scrollingElement || document.documentElement).scrollTop, listas: [],
      alvo: rv && todos.includes(rv) ? { si: 0, cls: 'synq-b-rv', idx: todos.indexOf(rv), chave: rv.textContent.replace(/\s+/g, ' ').trim().slice(0, 120), texto: 'Central pessoal' } : null };
    window.abMostrar('replay');
    const t = tEvento == null ? 0 : Math.max(0, +tEvento - RECUO);   // recuo aplicado uma única vez, limitado ao início do round
    if (window.rpIrPara) window.rpIrPara(+r, +t.toFixed(2), +k, true);
    const b = document.querySelector('#replay .rp5-btv'); if (b) b.textContent = '← Voltar para Central pessoal';
    window.synqUltimoReplay = { k: +k, r: +r, t_evento: tEvento == null ? null : +tEvento, t_aberto: +t.toFixed(2) };
    return true;
  }
  window.SYNQ = { abrirReplay, irDestino, recarregar: carrega, relogio, estado: S, arrumaRounds };

  const nomeEv = (e) => ({ morte: `morte para ${e.outro}`, abate: `abate em ${e.outro}`, abate_aliado: `abate em aliado (${e.outro}); não conta`, abate_incerto: `abate em ${e.outro} (equipe incerta; não conta)` })[e.tipo] || e.tipo;
  /** Troca da morte pelo contrato compartilhado (estat.trocas.classifica + verificavel, janela estatística de 5 s):
   *  rótulo curto para a lista e explicação completa para o título. O estado mostrado é o que a fonte COMPROVA; a marca
   *  estatística histórica só aparece como nota quando o estado é desconhecido. Desconhecida nunca vira "não trocada";
   *  vingada sem par nunca é apresentada como falta de resposta. */
  const AUTORIA = {
    colega_vivo: ['trocada', 'por um colega vivo'],
    auto_vinganca_postuma: ['trocada por você, depois de morto', 'por você mesmo, depois de morto (granada ou fogo); é troca na estatística, não apoio de colega'],
    colega_ja_morto: ['trocada por colega já morto', 'por um colega que já estava morto (abate póstumo); é troca na estatística, não apoio de colega'],
    incerta: ['trocada; autoria incerta', 'mas não dá para afirmar se quem abateu já estava morto'],
  };
  const ESTAT = { trocada: 'trocada', vingada_sem_par: 'assassino abatido, troca contada em outra morte', nao_trocada: 'não trocada' };
  function trocaTxt(e) {
    if (!e || e.tipo !== 'morte') return null;
    const t = e.troca, s = e.troca_sem_par, mot = (e.troca_motivos || []).join(', ');
    if (e.troca_estado === 'houve' && t) {
      const [curto, quem] = AUTORIA[t.autoria] || AUTORIA.incerta;
      const mt = t.motivos && t.motivos.length ? ` (${t.motivos.join(', ')})` : '';
      return { curto, longo: `Trocada ${quem}${mt}: ${t.por || '?'} abateu ${e.outro} ${t.dt == null ? '' : num(t.dt, 2) + ' s '}depois da sua morte.` };
    }
    if (e.troca_estado === 'houve') {   // trocada em todo cenário compatível com a fonte, mas sem um único abate de resposta
      return { curto: 'trocada; resposta não identificada',
        longo: `Trocada em todo cenário compatível com a fonte: alguém do seu time abateu ${e.outro} a tempo, mas a fonte não permite dizer qual abate foi a resposta${(e.troca_motivos || []).length ? ` (${e.troca_motivos.join(', ')})` : ''}.` };
    }
    if (e.troca_estado === 'vingada_sem_par') {
      return { curto: 'assassino abatido; troca contada em outra morte',
        longo: `${s && s.por ? s.por : 'Um colega'} abateu ${e.outro} na janela, mas a regra conta uma troca por abate e a deu à morte mais recente: na estatística esta morte não é trocada, mas houve resposta; não conta como falta de apoio e fica fora da base de "Morte sem troca".` };
    }
    if (e.troca_estado === 'nao_houve') return { curto: null, longo: `Não trocada: ninguém do seu time abateu ${e.outro} em até ${(S.dado && S.dado.janela_troca_s) || 5} s.` };
    if (e.troca_estado === 'nao_aplicavel') {
      return { curto: null, longo: mot ? `Troca não se aplica: ${mot}.` : 'Troca não se aplica: morte por aliado, suicídio ou pelo mundo (registrado na fonte).' };
    }
    const est = ESTAT[e.troca_estatistica];
    const nota = est ? ` Na estatística histórica (placar e totais), esta morte conta como ${est}; a fonte não comprova isso.` : '';
    return { curto: 'troca desconhecida' + (mot ? `: ${mot}` : ''),
      longo: `Troca desconhecida${mot ? ` (${mot})` : ''}: a fonte não registra o suficiente para afirmar se houve troca; esta morte fica fora da base.${nota}` };
  }
  /** Base de uma situação: rounds avaliáveis (a barra), o que ficou fora e por quê, e — na morte sem troca — a taxa
   *  por morte elegível, separada do indicador por rounds. Nada fora da base aparece como negativo. */
  function casoNota(c) {
    const f = c.fora || {}, fora = [];
    if (c.sem_cobertura) fora.push(`${c.sem_cobertura} desconhecido${c.sem_cobertura > 1 ? 's' : ''}`);
    if (f.vingada_sem_par) fora.push(`${f.vingada_sem_par} com o assassino abatido e a troca contada em outra morte`);
    if (f.nao_aplicavel) fora.push(`${f.nao_aplicavel} não aplicáve${f.nao_aplicavel > 1 ? 'is' : 'l'}`);
    const pm = c.por_morte;
    if (!fora.length && !pm) return null;
    const partes = [`Base: ${c.den} round${c.den === 1 ? '' : 's'} avaliáve${c.den === 1 ? 'l' : 'is'}.`];
    if (fora.length) partes.push(`Fora da base: ${fora.join(', ')}.`);
    if (pm) partes.push(pm.den ? `Por morte elegível: ${pm.num} de ${pm.den} não trocada${pm.num === 1 ? '' : 's'}.` : 'Por morte elegível: nenhuma morte com troca comprovada ou comprovadamente ausente.');
    return partes.join(' ');
  }
  /** Lance do jogador que conta no round, mas sem instante (tempo inválido na exportação): 'morte', 'abate', 'lance'
   *  ou null. Nunca dizer "sem abate nem morte" quando o round tem morte ou abate só sem tempo. */
  const semTempo = (a) => {
    if (!a || a.cobertura || a.eventos.length) return null;
    const m = a.morreu === true, k = (a.abates || 0) + (a.abates_incertos || 0) > 0;
    return m && k ? 'morte e abate seus' : m ? 'uma morte sua' : k ? 'um abate seu' : null;
  };
  /** instante a rever num round: a sua morte, senão o primeiro evento seu; null = sem lance atribuível */
  const instante = (a) => { const e = a && (a.eventos.find((x) => x.tipo === 'morte') || a.eventos[0]); return e ? e.t : null; };
  /** O que o "Rever" faz, numa regra só para rótulos, títulos e leitores de tela: sem lance → início do round;
   *  lance antes de 5 s → início do round (o recuo não passa do início); lance aos 5 s ou depois → 5 s antes. */
  function trecho(t) {
    if (t == null) return { abre: 0, curto: 'início do round', titulo: 'Abre o Replay no início do round: não há lance seu atribuível.' };
    if (t < RECUO) return { abre: 0, curto: 'início do round', titulo: `Abre o Replay no início do round: o lance é aos ${fmt(t)}, antes de ${RECUO} s.` };
    return { abre: t - RECUO, curto: `${RECUO} s antes do lance`, titulo: `Abre o Replay ${RECUO} s antes do lance (${fmt(t)}).` };
  }
  const indisp = (motivo) => { const s = el('span', 'synq-ind', 'indisponível'); s.title = motivo || ''; return s; };
  const motivoSemRp = () => `Replay indisponível para esta partida${S.dado && S.dado.replay_motivo ? ` (${S.dado.replay_motivo})` : ''}.`;
  const temTrecho = (r) => !!(S.dado && S.dado.tem_replay && (S.dado.replay_rounds || []).includes(+r));
  const motivoRound = (r) => (S.dado && S.dado.tem_replay ? `O Replay não tem quadros do R${r}.` : motivoSemRp());
  /** botão que abre o Replay; sem trecho reproduzível do round fica desativado com o motivo (nunca abre outra demo).
   *  `aria` = nome do botão para leitores de tela; o que o botão faz (trecho) vai junto. */
  function botaoRever(cls, texto, r, t, aria) {
    const D = S.dado; const b = el('button', cls, texto); b.type = 'button'; b.dataset.r = r; b.dataset.t = t == null ? '' : t;
    const tr = trecho(t);
    if (!temTrecho(r)) { b.disabled = true; b.title = motivoRound(r); b.setAttribute('aria-label', `${aria || texto} · ${b.title}`); return b; }
    b.title = tr.titulo; b.setAttribute('aria-label', `${aria || texto} · ${tr.titulo}`);
    b.onclick = () => abrirReplay(D.partida.id, r, t, b);
    return b;
  }

  /** Faixa de rounds: uma linha se todos couberem legíveis (≥ 34 px); senão, uma linha por metade (a 1ª troca de lado
   *  marca a metade; prorrogações juntas) e, quando a metade não cabe ou o lado é desconhecido, linhas equilibradas. */
  const MIN_R = 34; const GAP_R = 5;
  function arrumaRounds(tira) {
    const rows = tira._rows || []; const n = rows.length; if (!n) return;
    const W = tira.clientWidth; if (!W) return;
    const max = Math.max(1, Math.floor((W + GAP_R) / (MIN_R + GAP_R)));
    const equil = (lst) => { const k = Math.ceil(lst.length / max); const c = Math.ceil(lst.length / k); const o = []; for (let i = 0; i < lst.length; i += c) o.push(lst.slice(i, i + c)); return o; };
    let linhas;
    if (n <= max) linhas = [rows];
    else if (rows.every((a) => a.lado) && rows.findIndex((a) => a.lado !== rows[0].lado) > 0) {
      // a 1ª troca de lado dá o tamanho da metade (12 no MR12); prorrogações seguem juntas, qualquer que seja o lado
      const h = rows.findIndex((a) => a.lado !== rows[0].lado);
      linhas = [...equil(rows.slice(0, h)), ...equil(rows.slice(h, 2 * h))];
      if (rows.length > 2 * h) linhas.push(...equil(rows.slice(2 * h)));
    } else linhas = equil(rows);
    const cols = Math.max(...linhas.map((l) => l.length));
    const chave = linhas.map((l) => l.length).join(',') + '|' + cols;
    if (tira._chave === chave) return;
    tira._chave = chave;
    tira.style.setProperty('--synq-cols', cols);
    tira.replaceChildren(...linhas.map((l) => { const d = el('div', 'synq-rl'); l.forEach((a) => d.append(a._bt)); return d; }));
  }
  const roRounds = typeof ResizeObserver === 'function' ? new ResizeObserver((es) => es.forEach((e) => arrumaRounds(e.target))) : null;

  /** Controle com foco antes de redesenhar (data-foco), para devolvê-lo depois: sem isso, cada troca de filtro pelo
   *  teclado mandava o foco para o body (a seta num select fechado já troca a opção no Chromium/WebView2). */
  function focoAtual() { const a = document.activeElement; return a && a.closest && a.closest('#synq') && a.dataset ? a.dataset.foco || null : null; }
  function devolveFoco(chave) { if (!chave) return; const e = document.querySelector(`#synq [data-foco="${chave}"]`); if (e && !e.disabled) e.focus({ preventScroll: true }); }
  function desenha() {
    const chave = focoAtual();
    desenhaTudo();
    devolveFoco(chave);
  }
  function desenhaTudo() {
    const s = secao('synq'); s.replaceChildren();
    s.setAttribute('aria-busy', String(!!S.carregando));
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
    sp.dataset.foco = 'partida';
    // enquanto o pedido novo não volta, os filtros mostram a ESCOLHA (S.sel), não os dados antigos
    sp.value = String(S.carregando && S.sel.partida ? S.sel.partida : D.partida && D.partida.id); sp.onchange = () => { S.sel = { partida: +sp.value, lado: S.sel.lado }; S.r = null; carrega(); };
    const sj = el('select'); sj.id = 'synq-jogador'; sj.setAttribute('aria-label', 'Jogador');
    (D.jogadores || []).slice().sort((a, b) => (b.eu - a.eu) || String(a.equipe).localeCompare(String(b.equipe)) || String(a.nome).localeCompare(String(b.nome)))
      .forEach((j) => { const o = new Option(`${j.nome || '(sem nome)'}${j.eu ? ' (você)' : ''} · ${j.equipe === 'meu' ? 'seu time' : j.equipe === 'adversario' ? 'adversário' : 'equipe desconhecida'}${j.ambiguo ? ' · nome repetido' : ''}${j.id_problema ? ' · sem SteamID único' : ''}`, j.id); o.disabled = !!j.id_problema || !j.id; sj.append(o); });
    sj.dataset.foco = 'jogador';
    sj.value = (S.carregando && S.sel.jogador) || D.jogador || ''; sj.onchange = () => { S.sel.jogador = sj.value; S.r = null; carrega(); };
    const lw = el('div', 'synq-sw'); lw.setAttribute('role', 'group'); lw.setAttribute('aria-label', 'Lado');
    [['', 'Ambos'], ['CT', 'CT'], ['TR', 'TR']].forEach(([v, t]) => { const b = el('button', 'synq-b', t); b.type = 'button'; b.dataset.foco = 'lado-' + (v || 'ambos'); b.setAttribute('aria-pressed', String((S.sel.lado || '') === v)); b.onclick = () => { S.sel.lado = v || null; S.r = null; carrega(); }; lw.append(b); });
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
    const st0 = el('p', 'synq-status', S.carregando ? 'Carregando o recorte escolhido…' : ''); st0.setAttribute('role', 'status'); s.append(st0);
    const g = el('div', 'synq-grid' + (S.carregando ? ' synq-carregando' : '')); g.inert = !!S.carregando; s.append(g);

    // 01 Como estou jogando?
    const c1 = el('article', 'synq-card synq-jogo'); g.append(c1);
    const c1e = el('div', 'synq-c1e'); const c1d = el('div', 'synq-c1d'); const c1b = el('div', 'synq-c1b'); c1.append(c1e, c1d, c1b);
    const sub1 = el('p', 'synq-sub', `Partida filtrada: ${recorte} · ${rows.length} rounds · `);
    sub1.append(el('span', 'synq-nw', `placar do time ${D.partida.placar_equipe || 'desconhecido'}`));
    if (D.partida.placar_confere === false) sub1.append(document.createTextNode(' (não confere com os rounds)'));
    c1e.append(el('div', 'synq-rot', '01 / COMO ESTOU JOGANDO?'), el('h3', null, J.nome || '—'), sub1);
    if (cobertura) c1e.append(el('p', 'synq-av', `Eventos indisponíveis: ${cobertura.cobertura.split(':')[0]}. Os indicadores não são zero; veja "Origem dos dados e limites".`));
    if (!D.tem_replay) c1e.append(el('p', 'synq-av synq-semrp', `${motivoSemRp()} Os atalhos para rever estão desativados.`));
    else if (rows.some((a) => !a.replay)) c1e.append(el('p', 'synq-av synq-semrp', `O Replay não tem quadros de ${rows.filter((a) => !a.replay).map((a) => 'R' + a.r).join(', ')}: esses atalhos estão desativados.`));
    const st = el('div', 'synq-stats');
    const stat = (valor, rot, det, t, motivo) => { const d = el('div'); if (valor == null) d.append(indisp(motivo)); else d.append(el('b', null, valor)); d.append(el('span', null, rot)); if (det) d.append(el('small', null, det)); if (t) d.title = t; st.append(d); };
    const ab = E.abates; const mo = E.mortes; const rca = E.rounds_com_abate; const sob = E.sobrevivencia;
    stat(ab.valor == null ? null : `${ab.valor} / ${mo.valor}`, 'Abates / mortes', ab.valor == null ? null : `em ${ab.rounds} de ${E.rounds.valor} rounds${ab.incertos ? ` · ${ab.incertos} de equipe incerta fora` : ''}`,
      `Unidade: abates e mortes nos rounds. Origem: ${ab.origem}.`, ab.indisponivel);
    stat(rca.den ? pct(rca.num, rca.den) : null, 'Rounds com abate', rca.den ? `${rca.num} de ${rca.den} rounds${rca.sem_cobertura ? ` · ${rca.sem_cobertura} sem cobertura` : ''}` : null, 'Rounds com ao menos um abate ÷ rounds em que isso pode ser verificado.', rca.indisponivel);
    stat(sob.den ? pct(sob.num, sob.den) : null, 'Sobrevivência', sob.den ? `${sob.num} de ${sob.den} rounds${sob.desconhecidos ? ` · ${sob.desconhecidos} desconhecidos` : ''}` : null, `Rounds sem morte ÷ rounds com estado final conhecido. ${sob.origem}.`, sob.indisponivel);
    c1e.append(st);
    const alvo = rows.find((a) => a.r === S.r) || rows.find((a) => a.eventos.some((e) => e.tipo === 'morte' && e.primeira_do_round)) || rows.find((a) => a.resultado === 'D' && a.morreu) || rows[0];
    if (alvo) {
      S.r = alvo.r;
      const ev = alvo.eventos.find((e) => e.tipo === 'morte') || alvo.eventos[0];
      const tEv = ev ? ev.t : null;
      const ac = el('div', 'synq-acoes');
      const doInicio = tEv == null || tEv < RECUO;
      const rv = botaoRever('synq-b synq-b-rv synq-play', doInicio ? `▶ Rever R${alvo.r} do início` : `▶ Rever R${alvo.r}`, alvo.r, tEv, `Rever round ${alvo.r}${ev ? (ev.tipo === 'morte' ? ', sua morte' : ', seu abate') : ''}`);
      const pf = el('button', 'synq-b', 'Perfil →'); pf.type = 'button'; pf.onclick = () => irDestino('profile');
      ac.append(rv, pf); c1e.append(ac);
      if (!ev) c1e.append(el('p', 'synq-nota', alvo.cobertura ? 'Eventos deste jogador indisponíveis: o Replay começa no início do round.'
        : semTempo(alvo) ? `Há ${semTempo(alvo)} no R${alvo.r} com tempo inválido na exportação: sem instante para abrir, o Replay começa no início do round.`
          : `Sem abate nem morte sua no R${alvo.r}: o Replay começa no início do round.`));
      else if (doInicio) c1e.append(el('p', 'synq-nota', `O lance é aos ${fmt(tEv)}: o Replay começa no início do round.`));
      if (alvo.eventos.length) {
        const ul = el('ul', 'synq-evs'); ul.setAttribute('aria-label', `Seus eventos no round ${alvo.r}`);
        alvo.eventos.forEach((e) => {
          const li = el('li');
          const tx = trocaTxt(e);
          const b = botaoRever('synq-lnk synq-b-rv', `${relogio(e.t, alvo).txt} · ${nomeEv(e)}${tx && tx.curto ? ` (${tx.curto})` : ''}`, alvo.r, e.t);
          if (!b.disabled) b.title = `${trecho(e.t).titulo} ${num(e.t, 3)} s desde o fim do freeze time${e.pos ? '' : '; sem posição confiável no radar'}.`;
          if (tx) { b.title = (b.title ? b.title + ' ' : '') + tx.longo; b.dataset.troca = e.troca_estado + (e.troca_estado === 'houve' && e.troca ? ':' + e.troca.autoria : ''); }
          li.append(b); ul.append(li);
        });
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
        const qual = ev ? (ev.tipo === 'morte' ? 'morte ' : 'abate ') + relogio(tEv, alvo).txt : (alvo.cobertura ? 'eventos indisponíveis' : semTempo(alvo) ? `${semTempo(alvo)}, sem tempo` : 'sem abate nem morte sua');
        leg.append(el('span', 'synq-lg', `R${alvo.r} · ${alvo.lado || '?'} · ${qual}${alvo.plant.estado === 'incerto' ? ' · horário do plant incerto' : ''}`));
        const li = el('span', 'synq-leg'); li.append(el('i', 'synq-lk'), document.createTextNode('abate'), el('i', 'synq-lm'), document.createTextNode('morte'));
        if (alvo.eventos.some((e) => e.pos && e.tipo !== 'morte' && e.tipo !== 'abate')) li.append(el('i', 'synq-lo'), document.createTextNode('aliado/incerto'));
        leg.append(li);
        if (sem) leg.append(el('span', 'synq-lg', D.tem_replay ? `${sem} evento(s) sem posição confiável (não desenhados)` : 'Replay indisponível: posições indisponíveis'));
        fig.append(svg, leg); c1d.append(fig);
      }
    }
    const tira = el('div', 'synq-rounds'); tira.setAttribute('role', 'group'); tira.setAttribute('aria-label', 'Rounds');
    rows.forEach((a) => {
      const res = a.resultado || '?';
      const b = el('button', `synq-r r${res === '?' ? 'X' : res}`); b.type = 'button'; b.dataset.r = a.r; b.setAttribute('aria-pressed', String(!!alvo && a.r === alvo.r));
      b.setAttribute('aria-label', `Round ${a.r} · ${({ V: 'vitória', D: 'derrota', '?': 'resultado ausente' })[res]}${a.lado ? ' · ' + a.lado : ''}${a.plant.estado === 'incerto' ? ' · horário do plant incerto' : ''}`);
      b.append(el('span', null, String(a.r) + (a.plant.estado === 'incerto' ? '*' : '')), el('small', null, res)); b.onclick = () => { S.r = a.r; desenha(); const x = document.querySelector('#synq .synq-play'); if (x) x.focus({ preventScroll: true }); };
      a._bt = b;
    });
    tira._rows = rows; c1b.append(tira);
    const linha0 = el('div', 'synq-rl'); rows.forEach((a) => linha0.append(a._bt)); tira.style.setProperty('--synq-cols', rows.length || 1); tira.append(linha0);   // já visível antes do arranjo
    arrumaRounds(tira);
    requestAnimationFrame(() => arrumaRounds(tira)); if (roRounds) roRounds.observe(tira);
    const inc = rows.some((a) => a.plant.estado === 'incerto'); const aus = rows.some((a) => !a.resultado);
    c1b.append(el('small', 'synq-nota', `V vitória · D derrota${aus ? ' · ? sem resultado gravado' : ''}${inc ? ' · * horário do plant incerto' : ''} · selecione um round`));

    // 02 O que treinar hoje? — só ações que existem; nenhum plano personalizado é sugerido
    const c2 = el('article', 'synq-card synq-treino'); g.append(c2);
    c2.append(el('div', 'synq-rot', '02 / O QUE TREINAR HOJE?'), el('h3', null, 'Escolha um treino'));
    const casoMorte = (D.casos || []).find((c) => c.id === 'morte_sem_troca');
    const rRever = (casoMorte && casoMorte.rounds[0]) || (alvo && alvo.r);
    const lista2 = el('div', 'synq-ops');
    const op = (cls, t, d, fn, motivo) => { const b = el('button', 'synq-b synq-op ' + cls); b.type = 'button'; b.append(el('b', null, t + ' →'), el('span', null, d)); if (fn) b.onclick = () => fn(b); else { b.disabled = true; b.title = motivo || ''; } lista2.append(b); return b; };
    op('synq-op-dest', 'Treino individual', 'Momentos das suas partidas: o Replay para antes da decisão e você responde.', () => irDestino('individualJ'));
    const aR = rows.find((x) => x.r === rRever);
    const tR = instante(aR); const trR = trecho(tR);
    const pode = rRever && temTrecho(rRever);
    const bR = op('synq-b-rv', 'Rever um round', rRever ? `R${rRever}${casoMorte && casoMorte.rounds[0] === rRever ? ' · morte sem troca' : ''} · ${pode ? trR.curto : 'Replay indisponível'}` : 'Nenhum round neste recorte.',
      pode ? (btn) => abrirReplay(D.partida.id, rRever, tR, btn) : null, rRever ? motivoRound(rRever) : 'Nenhum round neste recorte.');
    if (rRever) { bR.dataset.r = rRever; bR.dataset.t = tR == null ? '' : tR; }
    bR.setAttribute('aria-label', `Rever um round${rRever ? ` · R${rRever}` : ''} · ${pode ? trR.titulo : bR.title}`);
    if (pode) bR.title = trR.titulo;
    op('', 'Decisões de equipe', 'IGL Academy: escolha a call antes de ver o que aconteceu.', () => irDestino('igl0'));
    c2.append(lista2);

    // 03 Onde estou errando? — contagens e barras sempre visíveis; rounds sob demanda, cada um com seu atalho
    const c3 = el('article', 'synq-card synq-casos'); g.append(c3);
    c3.append(el('div', 'synq-rot', '03 / ONDE ESTOU ERRANDO?'), el('h3', null, 'Situações para rever'), el('p', 'synq-sub', `Partida filtrada · ${recorte}`));
    (D.casos || []).forEach((c) => {
      const w = el('div', 'synq-caso'); w.dataset.caso = c.id; w.title = `${c.regra}. ${c.pergunta}`;
      const barra = el('i'); const pr = el('em'); pr.style.width = `${c.den ? 100 * c.rounds.length / c.den : 0}%`; barra.append(pr);
      w.append(el('span', null, c.nome), barra, c.den ? el('b', null, `${c.rounds.length}/${c.den}`) : indisp(cobertura && cobertura.cobertura));
      c3.append(w);
      const nota = casoNota(c);
      if (nota) { const p = el('p', 'synq-caso-nota', nota); p.dataset.caso = c.id; c3.append(p); }
      if (c.rounds.length) {
        const dt = el('details', 'synq-rds'); dt.dataset.caso = c.id;
        dt.append(el('summary', null, `Rever rounds (${c.rounds.length})`));
        const rr = el('div', 'synq-rr'); rr.setAttribute('role', 'group'); rr.setAttribute('aria-label', `${c.nome}: rounds para rever`);
        c.rounds.forEach((r) => { const a = rows.find((x) => x.r === r); const b = botaoRever('synq-b synq-rv synq-b-rv', `▶ R${r}`, r, instante(a), `Rever round ${r} (${c.nome})`); const o = b.onclick; if (o) b.onclick = () => { S.r = r; o(); }; rr.append(b); });
        dt.append(rr); c3.append(dt);
      }
    });

    // 04 Estou evoluindo? — série do jogador em todas as partidas pessoais e nos dois lados
    const c4 = el('article', 'synq-card synq-evo'); g.append(c4);
    const evs = D.evolucao || []; const R = D.evolucao_resumo || {}; const ok = evs.filter((x) => x.rounds_com_abate != null);
    c4.append(el('div', 'synq-rot', '04 / ESTOU EVOLUINDO?'), el('div', 'synq-fonte', 'Série do jogador · todas as partidas pessoais · CT e TR'));
    if (ok.length < 2) c4.append(el('p', 'synq-sub', 'São precisas ao menos duas partidas deste jogador com eventos atribuíveis para comparar.'));
    else {
      const ult = evs.find((x) => x.partida === R.ultima_valida) || ok[ok.length - 1];
      c4.append(el('h3', null, `${pct(ult.rounds_com_abate, ult.rounds_com_abate_den)} rounds com abate`),
        el('p', 'synq-sub', `Última partida com dados (${ult.data} · ${ult.mapa}) · média de ${R.validas} partidas: ${pct(R.num, R.den)} (${R.num} de ${R.den} rounds)${R.sem_cobertura ? ` · ${R.sem_cobertura} sem cobertura (×)` : ''}.`));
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
      c4.append(svg, el('small', 'synq-nota', 'Ponto maior = partida filtrada.'));
    }
    const a4 = el('div', 'synq-acoes'); const b4 = el('button', 'synq-b', 'Evolução →'); b4.type = 'button'; b4.onclick = () => irDestino('progressK'); a4.append(b4); c4.append(a4);

    // Origem dos dados e limites — as explicações longas ficam aqui
    const det = el('details', 'synq-orig'); s.append(det); det.append(el('summary', null, 'Origem dos dados e limites'));
    const item = (t, x) => { const p = el('p', 'synq-nota'); p.append(el('b', null, t + ': '), document.createTextNode(x)); det.append(p); };
    Object.entries(D.origem || {}).forEach(([k, v]) => item(k, v));
    item('jogador', 'identificado pelo SteamID; os eventos guardam nomes, por isso um nome repetido na partida torna os eventos indisponíveis (nunca zero).');
    if (cobertura) item('cobertura', cobertura.cobertura);
    if (D.relogio) item('relógio', D.relogio.origem + ' O relógio só é arredondado (para cima) na tela, com a mesma função do Replay.');
    item('troca', `regra oficial do aplicativo, a mesma do Placar e do IGL: a morte é trocada quando alguém do seu time abate quem te matou em até ${D.janela_troca_s} s (inclusive o mesmo instante), uma troca por abate; se o assassino matou mais de um, a troca vai para a morte mais recente e as outras ficam como "assassino abatido; troca contada em outra morte" (não trocadas na estatística, mas houve resposta: ficam fora da base de "Morte sem troca"). Quem trocou aparece separado: colega vivo, você mesmo depois de morto ou colega já morto (abates póstumos são troca na estatística, nunca apoio de colega). A Central mostra o que a fonte comprova: quando o resultado depende do que a exportação não registra (a ordem de mortes no mesmo tempo registrado, sem tick; tempo inválido; identidade ambígua; equipe desconhecida; matador ausente), a troca fica desconhecida, qualquer que seja a ordem da lista, e a marca da estatística histórica aparece só como nota. Morte por aliado, suicídio ou pelo mundo registrado na fonte não se aplica; matador ausente não prova mundo. Desconhecidas e não aplicáveis ficam fora da base, nunca como resultado negativo. A coincidência de tempo não prova oportunidade, intenção ou culpa.`);
    item('situações', 'as ocorrências não comprovam erro individual; rounds que não podem ser avaliados ficam fora do denominador.');
    item('radar', 'um ponto só é desenhado quando um único evento do Replay tem o mesmo round, autor, vítima e instante (±0,05 s).');
    item('Replay', `abre ${RECUO} s antes do lance, uma única vez; lance antes de ${RECUO} s ou sem lance seu: início do round. Só rounds com quadros no Replay podem ser revistos${D.tem_replay ? '' : ` (${motivoSemRp()})`}.`);
    if (D.conciliacao) { const c = D.conciliacao; item('placar × rounds', `placar da partida: ${c.placar_abates} abates e ${c.placar_mortes} mortes; nos rounds: ${c.rounds_abates} e ${c.rounds_mortes}; fora do tempo de round: ${c.fora_do_round_abates} abate(s) e ${c.fora_do_round_mortes} morte(s)${c.abates_aliado ? `; ${c.abates_aliado} abate(s) em aliado não contam` : ''}.`); }
    item('série', 'rounds com abate ÷ rounds verificáveis em cada partida pessoal deste SteamID, nos dois lados; a média é ponderada pelos rounds. Partidas sem eventos atribuíveis aparecem como × e ficam fora da média. Exemplos e demos profissionais ficam fora.');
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
