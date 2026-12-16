/* SYNQ — primeira fatia da integração (protótipo SYNQ-Central 2.2C-4).
   - Navegação em seis áreas (Início, Desempenho, Treino, Evolução, Explorer, IGL) na barra lateral, com opção de voltar à
     navegação anterior (guardada em localStorage 'synq.nav' = 'synq' | 'anterior').
   - Central pessoal ligada aos dados reais do aplicativo por /api/synq/central (contrato em app/synq/__init__.py):
     partida = número k do aplicativo, jogador = SteamID; nunca nome visível ou índice.
   - "Rever" abre o Replay real no round e instante, com o recuo de 5 s aplicado UMA vez, aqui, limitado ao início.
   - Destinos sem módulo equivalente abrem uma página de lacuna que aponta o módulo mais próximo.
   Esta interface não guarda dados de partida; só a preferência de navegação e a última seleção (synq.central.sel). */
(function () {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const LSN = 'synq.nav'; const LSS = 'synq.central.sel';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } } };
  const RECUO = 5; // s — só no player

  // ---------------------------------------------------------------- formatação (precisão original nos dados)
  const pct = (n, d) => (d ? `${(100 * n / d).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : '—');
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  /** Relógio de exibição: restante (arredondado para cima) quando a referência é confiável; senão, tempo decorrido. */
  function relogio(t, rd) {
    const p = rd && rd.plant;
    const dec = () => ({ txt: `+${mmss(Math.max(0, Math.floor(t)))} decorrido`, tipo: 'decorrido' });
    if (p && p.estado === 'incerto') return dec();                       // sem horário do plant: nenhum relógio restante é confiável
    if (p && p.estado === 'registrado' && t >= p.t) return { txt: 'C4 ' + mmss(Math.max(0, Math.ceil(+(40 - (t - p.t)).toFixed(6)))), tipo: 'bomba' };
    if (t >= 0 && t <= 115) return { txt: mmss(Math.ceil(+(115 - t).toFixed(6))), tipo: 'round' };
    return dec();
  }

  // ---------------------------------------------------------------- navegação SYNQ
  const ext = (aba, extra, estado, nota) => ({ aba, extra, estado, nota });
  const igl = (item) => () => { const go = () => { const b = [...document.querySelectorAll('#igl-app .igl-ni')].find((x) => x.textContent.trim() === item); if (b) { b.click(); return true; } return false; }; if (!go()) { let n = 0; const t = setInterval(() => { if (go() || ++n > 30) clearInterval(t); }, 150); } };
  const AREAS = [
    ['Início', [['centralN', 'Central pessoal', ext('synq', null, 'novo')]]],
    ['Desempenho', [['profile', 'Perfil do jogador', ext('placar', null, 'parcial', 'Placar da partida; o radar de frequências por round do protótipo ainda não existe.')],
      ['rounds', 'Por round', ext('nota', null, 'compatível')],
      ['patternsL', 'Padrões', ext('debrief', null, 'parcial', 'Debrief da partida; a lista de casos com denominadores está na Central (03).')],
      ['duels', 'Mortes e duelos', ext('duelos', null, 'compatível')],
      ['mech', 'Mecânica e mira', ext('mira', null, 'compatível')],
      ['utility', 'Utilitárias', ext('util', null, 'compatível')],
      ['identity', 'Identidade competitiva', ext(null, null, 'lacuna', 'Não há módulo equivalente. Mais próximo: Placar e Nota por round.')]]],
    ['Treino', [['routineM', 'Plano de hoje', ext(null, null, 'lacuna', 'O plano diário (Academy → Replay → Meta) ainda não existe no aplicativo. Mais próximo: Treinar decisões.')],
      ['individualJ', 'Academy individual', ext('treino', null, 'parcial', 'Treinar decisões do aplicativo (o treino cego só recebe dados até o corte).')],
      ['coach', 'Coach pessoal', ext(null, null, 'lacuna', 'O Coach pessoal do protótipo não existe. O Coach por partida aparece no Debrief e no Replay.')]]],
    ['Evolução', [['progressK', 'Evolução e metas', ext('evolucao', null, 'parcial', 'Evolução entre partidas; metas pessoais ainda não existem.')],
      ['log', 'Meu histórico', ext('inicio', null, 'parcial', 'Lista das partidas analisadas. O registro manual de partidas do protótipo não existe aqui.')]]],
    ['Explorer', [['explorer', 'Explorer', ext('mapa', null, 'parcial', 'Mapa de erros e acertos; a análise espacial do protótipo ainda não existe.')]]],
    ['IGL', [['igl0', 'Treinar decisões', ext('igl', igl('Treinar'), 'compatível')], ['igl1', 'Tentativas', ext('igl', igl('Histórico de treinos'), 'compatível')],
      ['igl2', 'Biblioteca', ext('igl', igl('Aprendizados e revisões'), 'parcial')], ['igl3', 'Perfil IGL', ext(null, null, 'lacuna', 'Não há perfil IGL. Mais próximo: Funções dos jogadores.')],
      ['igl4', 'Intelligence', ext('igl', igl('Visão geral'), 'parcial')], ['igl5', 'Diagnóstico', ext(null, null, 'lacuna', 'Não há diagnóstico do IGL. Mais próximo: Padrões e previsibilidade.')],
      ['igl6', 'Evolução do IGL', ext('igl', igl('Evolução'), 'compatível')]]],
  ];
  const OUTROS = [['replay', 'Replay 2D'], ['placar', 'Placar'], ['economia', 'Economia'], ['comparar', 'Comparar rounds'], ['execs', 'Execs e táticas'], ['lineups', 'Lineups'], ['prancheta', 'Prancheta'], ['config', 'Configurações']];
  const PROXIMOS = { identity: ['placar', 'nota'], routineM: ['treino'], coach: ['debrief', 'replay'], igl3: ['igl:Funções dos jogadores'], igl5: ['igl:Padrões e previsibilidade'] };
  const NOME_ABA = { placar: 'Placar', nota: 'Nota por round', treino: 'Treinar decisões', debrief: 'Debrief', replay: 'Replay 2D', inicio: 'Visão geral', evolucao: 'Evolução', mapa: 'Mapa de erros', igl: 'IGL', duelos: 'Duelos', mira: 'Mira', util: 'Utilitárias' };
  let atual = 'centralN';

  function modo() { return ls.get(LSN) === 'anterior' ? 'anterior' : 'synq'; }
  function irDestino(id) {
    for (const [area, ds] of AREAS) {
      const d = ds.find((x) => x[0] === id);
      if (!d) continue;
      atual = id; ls.set('synq.destino', id);
      const [, nome, alvo] = d;
      if (alvo.estado === 'lacuna') { lacuna(area, nome, alvo, PROXIMOS[id] || []); window.abMostrar('synq-lacuna'); }
      else { window.abMostrar(alvo.aba); if (alvo.extra) alvo.extra(); avisoDestino(alvo, area, nome); }
      marcaNav(); window.scrollTo(0, 0);
      return;
    }
  }
  function avisoDestino(alvo, area, nome) {
    document.querySelectorAll('.synq-aviso').forEach((x) => x.remove());
    if (alvo.estado !== 'parcial' || !alvo.nota) return;
    const sec = document.querySelector(`.cs [data-aba="${alvo.aba}"]:not([hidden])`); if (!sec) return;
    const a = el('p', 'synq-aviso'); a.setAttribute('role', 'note'); a.textContent = `SYNQ / ${area} › ${nome}: correspondência parcial. ${alvo.nota}`;
    const h = sec.querySelector('h2'); if (h) h.after(a); else sec.prepend(a);
  }
  function lacuna(area, nome, alvo, prox) {
    const s = secao('synq-lacuna'); s.replaceChildren();
    s.append(el('div', 'synq-tag', `SYNQ / ${area.toUpperCase()}`), el('h2', null, nome));
    s.append(el('p', 'synq-lac', 'Lacuna: este destino do protótipo ainda não tem módulo no aplicativo.'), el('p', 'synq-nota', alvo.nota || ''));
    const w = el('div', 'synq-acoes');
    prox.forEach((p) => {
      const ig = p.startsWith('igl:');
      const b = el('button', 'synq-b', ig ? `IGL › ${p.slice(4)} →` : `${NOME_ABA[p] || p} →`); b.type = 'button';
      b.onclick = () => { if (ig) { window.abMostrar('igl'); igl(p.slice(4))(); } else window.abMostrar(p); };
      w.append(b);
    });
    s.append(w);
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
      AREAS.forEach(([area, ds]) => {
        const g = el('div', 'synq-area'); g.append(el('div', 'hud-grupo synq-ag', area));
        ds.forEach(([id, nome, alvo]) => {
          const b = el('button', 'hud-it synq-it'); b.type = 'button'; b.dataset.synq = id;
          b.append(el('span', null, nome)); if (alvo.estado === 'lacuna') b.append(el('span', 'synq-lt', 'lacuna'));
          b.onclick = () => irDestino(id); g.append(b);
        });
        navEl.append(g);
      });
      const out = el('details', 'synq-outros'); out.append(el('summary', 'hud-grupo', 'Outros módulos'));
      OUTROS.forEach(([aba, nome]) => { const b = el('button', 'hud-it'); b.type = 'button'; b.append(el('span', null, nome)); b.onclick = () => { atual = null; window.abMostrar(aba); marcaNav(); }; out.append(b); });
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
    const aba = (() => { try { return localStorage.getItem('cs-aba'); } catch (e) { return null; } })();
    navEl.querySelectorAll('.synq-it').forEach((b) => {
      const d = AREAS.flatMap((a) => a[1]).find((x) => x[0] === b.dataset.synq);
      const on = b.dataset.synq === atual && (d[2].estado === 'lacuna' ? aba === 'synq-lacuna' : aba === d[2].aba);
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
  function abrirReplay(k, r, tEvento) {
    // origem para o "← Voltar" do Replay (barra da onda 5). O alvo é o botão "Rever": ao voltar, o foco retorna a ele.
    const rv = document.querySelector('#synq .synq-play');
    if (window.csNav) window.csNav.origem = { aba: 'synq', partida: null, rolagem: (document.scrollingElement || document.documentElement).scrollTop, listas: [],
      alvo: rv ? { si: 0, cls: 'synq-b', idx: [...document.querySelectorAll('#synq .synq-b')].indexOf(rv), chave: rv.textContent.replace(/\s+/g, ' ').trim().slice(0, 120), texto: 'Central pessoal' } : null };
    window.abMostrar('replay');
    const t = Math.max(0, +tEvento - RECUO);   // recuo aplicado uma única vez, limitado ao início do round
    if (window.rpIrPara) window.rpIrPara(+r, +t.toFixed(2), +k, true);
    const b = document.querySelector('#replay .rp5-btv'); if (b) b.textContent = '← Voltar para Central pessoal';
    window.synqUltimoReplay = { k: +k, r: +r, t_evento: +tEvento, t_aberto: +t.toFixed(2) };
  }
  window.SYNQ = { abrirReplay, irDestino, recarregar: carrega, relogio, estado: S };

  function desenha() {
    const s = secao('synq'); s.replaceChildren();
    s.append(el('div', 'synq-tag', 'SYNQ / ANÁLISE LOCAL'));
    const h = el('h2', 'synq-tit', 'Central pessoal'); h.id = 'synq-titulo'; h.tabIndex = -1; s.append(h);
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
      .forEach((j) => sj.append(new Option(`${j.nome}${j.eu ? ' (você)' : ''} · ${j.equipe === 'meu' ? 'seu time' : j.equipe === 'adversario' ? 'adversário' : '?'}${j.ambiguo ? ' · nome repetido' : ''}`, j.id)));
    sj.value = D.jogador || ''; sj.onchange = () => { S.sel.jogador = sj.value; S.r = null; carrega(); };
    const lw = el('div', 'synq-sw'); lw.setAttribute('role', 'group'); lw.setAttribute('aria-label', 'Lado');
    [['', 'Ambos'], ['CT', 'CT'], ['TR', 'TR']].forEach(([v, t]) => { const b = el('button', 'synq-b', t); b.type = 'button'; b.setAttribute('aria-pressed', String((S.sel.lado || '') === v)); b.onclick = () => { S.sel.lado = v || null; S.r = null; carrega(); }; lw.append(b); });
    f.append(sp, sj, lw);
    s.append(f);
    if (D.exemplo) s.append(el('p', 'synq-av', 'Partida de exemplo (nomes trocados): não entra em nenhuma soma pessoal.'));
    if (D.erro) { s.append(el('p', 'synq-erro', D.erro)); return; }
    const J = (D.jogadores || []).find((j) => j.id === D.jogador) || {};
    const rows = D.rounds || []; const E = D.estatisticas;
    const g = el('div', 'synq-grid'); s.append(g);

    // 01 Como estou jogando?
    const c1 = el('article', 'synq-card synq-jogo'); g.append(c1);
    c1.append(el('div', 'synq-rot', '01 / COMO ESTOU JOGANDO?'), el('h3', null, J.nome || '—'),
      el('p', 'synq-sub', `${D.partida.mapa} · ${rows.length} rounds${D.lado ? ' · ' + D.lado : ' · CT e TR'} · placar do time ${D.partida.placar_equipe || '—'}${D.partida.placar_confere === false ? ' (não confere com os rounds)' : ''}`));
    const st = el('div', 'synq-stats');
    const stat = (v, l, t) => { const d = el('div'); d.append(el('b', null, v), el('span', null, l)); if (t) d.title = t; st.append(d); };
    stat(`${E.abates.valor} / ${E.mortes.valor}`, 'Abates / mortes', `Unidade: abates e mortes nos rounds. Origem: ${E.abates.origem}.`);
    stat(pct(E.rounds_com_abate.num, E.rounds_com_abate.den), `Rounds com abate (${E.rounds_com_abate.num}/${E.rounds_com_abate.den})`, 'Rounds com ao menos um abate ÷ rounds do recorte.');
    stat(pct(E.sobrevivencia.num, E.sobrevivencia.den), `Sobrevivência (${E.sobrevivencia.num}/${E.sobrevivencia.den})`, `Rounds sem morte ÷ rounds com estado final conhecido. ${E.sobrevivencia.origem}.`);
    c1.append(st);
    if (E.sobrevivencia.desconhecidos) c1.append(el('small', 'synq-nota', `Sobrevivência com ${E.sobrevivencia.den} estados conhecidos (${E.sobrevivencia.desconhecidos} desconhecidos).`));
    if (D.conciliacao && (D.conciliacao.fora_do_round_mortes || D.conciliacao.fora_do_round_abates)) {
      const c = D.conciliacao;
      c1.append(el('small', 'synq-nota synq-conc', `O placar da partida registra ${c.placar_abates} abates e ${c.placar_mortes} mortes; ${c.fora_do_round_abates} abate(s) e ${c.fora_do_round_mortes} morte(s) aconteceram fora do tempo de round e não entram nos rounds.`));
    }
    // round escolhido
    const alvo = rows.find((a) => a.r === S.r) || rows.find((a) => a.eventos.some((e) => e.tipo === 'morte' && e.primeira_do_round)) || rows.find((a) => a.resultado === 'D' && a.morreu) || rows[0];
    if (alvo) {
      S.r = alvo.r;
      const ev = alvo.eventos.find((e) => e.tipo === 'morte') || alvo.eventos[0];
      const tEv = ev ? ev.t : 0;
      const ac = el('div', 'synq-acoes');
      const rv = el('button', 'synq-b synq-play', `▶ Rever R${alvo.r}`); rv.type = 'button'; rv.dataset.r = alvo.r; rv.dataset.t = tEv;
      rv.title = ev ? `Abre o Replay ${RECUO} s antes de: ${ev.tipo === 'morte' ? 'sua morte' : 'seu abate'} (${relogio(tEv, alvo).txt})` : 'Abre o Replay no início do round';
      rv.onclick = () => abrirReplay(D.partida.id, alvo.r, tEv);
      ac.append(rv); c1.append(ac);
      // mini-radar com os eventos do round (posições do Replay; sem posição = não desenhado)
      if (D.partida.radar) {
        const fig = el('figure', 'synq-radar');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 1024 1024'); svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', `Radar de ${D.partida.mapa}, round ${alvo.r}: ${alvo.eventos.length} evento(s) do jogador`);
        const im = document.createElementNS('http://www.w3.org/2000/svg', 'image'); im.setAttribute('href', `/radar/${D.partida.radar}.png`); im.setAttribute('width', 1024); im.setAttribute('height', 1024); svg.append(im);
        alvo.eventos.filter((e) => e.pos && e.pos[0] != null).forEach((e) => {
          const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('cx', e.pos[0]); c.setAttribute('cy', e.pos[1]); c.setAttribute('r', 16);
          c.setAttribute('class', e.tipo === 'morte' ? 'synq-m' : 'synq-k'); const tt = document.createElementNS('http://www.w3.org/2000/svg', 'title'); tt.textContent = `${e.tipo === 'morte' ? 'Morte' : 'Abate'} · ${relogio(e.t, alvo).txt}`; c.append(tt); svg.append(c);
        });
        fig.append(svg, el('figcaption', null, `R${alvo.r} · ${alvo.lado || '?'} · ${ev ? (ev.tipo === 'morte' ? 'morte ' : 'abate ') + relogio(tEv, alvo).txt : 'sem eventos seus'}${alvo.plant.estado === 'incerto' ? ' · horário do plant incerto' : ''}`));
        c1.append(fig);
      }
      // eventos do round com relógio de exibição
      if (alvo.eventos.length) {
        const ul = el('ul', 'synq-evs');
        alvo.eventos.forEach((e) => { const li = el('li'); const b = el('button', 'synq-lnk', `${relogio(e.t, alvo).txt} · ${e.tipo === 'morte' ? `morte para ${e.outro}${e.troca ? ' (trocada)' : ''}` : e.tipo === 'abate_aliado' ? `abate em aliado (${e.outro}); não conta` : `abate em ${e.outro}${e.abertura ? ' (abertura)' : ''}`}`); b.type = 'button'; b.title = `${e.t.toLocaleString('pt-BR')} s desde o início do round`; b.onclick = () => abrirReplay(D.partida.id, alvo.r, e.t); li.append(b); ul.append(li); });
        c1.append(ul);
      }
    }
    const tira = el('div', 'synq-rounds'); tira.setAttribute('role', 'group'); tira.setAttribute('aria-label', 'Rounds');
    rows.forEach((a) => {
      const res = a.resultado || '?';
      const b = el('button', `synq-r r${res === '?' ? 'X' : res}`); b.type = 'button'; b.setAttribute('aria-pressed', String(alvo && a.r === alvo.r));
      b.setAttribute('aria-label', `Round ${a.r} · ${({ V: 'vitória', D: 'derrota', '?': 'resultado ausente' })[res]}${a.plant.estado === 'incerto' ? ' · horário do plant incerto' : ''}`);
      b.append(el('span', null, String(a.r)), el('small', null, res)); b.onclick = () => { S.r = a.r; desenha(); };
      tira.append(b);
    });
    c1.append(tira);
    const inc = rows.filter((a) => a.plant.estado === 'incerto').map((a) => 'R' + a.r);
    const aus = rows.filter((a) => !a.resultado).map((a) => 'R' + a.r);
    c1.append(el('small', 'synq-nota', `V vitória · D derrota${aus.length ? ' · ? resultado ausente em ' + aus.join(', ') : ''}${inc.length ? ' · horário do plant incerto em ' + inc.join(', ') + ' (relógio mostrado como tempo decorrido)' : ''} · Selecione um round.`));

    // 02 O que treinar hoje?
    const c2 = el('article', 'synq-card'); g.append(c2);
    c2.append(el('div', 'synq-rot', '02 / O QUE TREINAR HOJE?'), el('h3', null, 'Treinar decisões'),
      el('p', 'synq-sub', 'O plano diário do protótipo (Academy → Replay → Meta) ainda não existe no aplicativo. O treino cego do aplicativo só recebe dados até o corte.'));
    const a2 = el('div', 'synq-acoes');
    [['Treinar decisões', () => irDestino('individualJ')], ['IGL Academy', () => irDestino('igl0')]].forEach(([t, fn]) => { const b = el('button', 'synq-b', t + ' →'); b.type = 'button'; b.onclick = fn; a2.append(b); });
    c2.append(a2);

    // 03 Onde estou errando?
    const c3 = el('article', 'synq-card'); g.append(c3);
    c3.append(el('div', 'synq-rot', '03 / ONDE ESTOU ERRANDO?'), el('h3', null, 'Situações para rever'),
      el('p', 'synq-sub', `As ocorrências abaixo não comprovam erro individual. Denominador: ${rows.length} rounds do recorte.`));
    (D.casos || []).forEach((c) => {
      const b = el('button', 'synq-caso'); b.type = 'button'; b.title = `${c.regra}. ${c.pergunta}`;
      const barra = el('i'); const pr = el('em'); pr.style.width = `${c.den ? 100 * c.rounds.length / c.den : 0}%`; barra.append(pr);
      b.append(el('span', null, c.nome), barra, el('b', null, `${c.rounds.length}/${c.den}`));
      b.onclick = () => { if (c.rounds.length) { S.r = c.rounds[0]; desenha(); const x = document.querySelector('#synq .synq-jogo'); if (x) x.scrollIntoView({ block: 'nearest' }); } };
      c3.append(b);
      if (c.rounds.length) c3.append(el('small', 'synq-nota synq-casos-r', c.rounds.map((r) => 'R' + r).join(' · ')));
    });
    c3.append(el('small', 'synq-nota', `Troca = um aliado abate quem te matou em até ${D.janela_troca_s} s. A coincidência de tempo não prova oportunidade, intenção ou culpa.`));

    // 04 Estou evoluindo?
    const c4 = el('article', 'synq-card'); g.append(c4);
    const ev = D.evolucao || [];
    c4.append(el('div', 'synq-rot', '04 / ESTOU EVOLUINDO?'), el('div', 'synq-fonte', 'Suas partidas analisadas · exemplos e demos profissionais ficam fora'));
    if (ev.length < 2) c4.append(el('p', 'synq-sub', 'São precisas ao menos duas partidas deste jogador para comparar.'));
    else {
      const v = ev.map((x) => (x.rounds ? x.rounds_com_abate / x.rounds : 0));
      const ult = ev[ev.length - 1]; const tot = ev.reduce((s_, x) => [s_[0] + x.rounds_com_abate, s_[1] + x.rounds], [0, 0]);
      c4.append(el('h3', null, `${pct(ult.rounds_com_abate, ult.rounds)} rounds com abate`), el('p', 'synq-sub', `Última partida (${ult.data} · ${ult.mapa}) · média das ${ev.length}: ${pct(tot[0], tot[1])} (${tot[0]}/${tot[1]} rounds).`));
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 400 110'); svg.setAttribute('class', 'synq-linha'); svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', 'Rounds com abate por partida: ' + ev.map((x) => `${x.data} ${pct(x.rounds_com_abate, x.rounds)}`).join('; '));
      const pts = v.map((y, i) => [8 + i * 384 / Math.max(1, v.length - 1), 100 - 90 * y]);
      const pl = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); pl.setAttribute('points', pts.map((p) => p.join(',')).join(' ')); svg.append(pl);
      pts.forEach((p, i) => { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', 4); const tt = document.createElementNS('http://www.w3.org/2000/svg', 'title'); tt.textContent = `${ev[i].data} · ${ev[i].mapa} · ${ev[i].rounds_com_abate}/${ev[i].rounds}`; c.append(tt); svg.append(c); });
      c4.append(svg, el('small', 'synq-nota', 'Escala de 0 a 100%. Rounds com abate ÷ rounds de cada partida. Não indica causa.'));
    }
    const a4 = el('div', 'synq-acoes'); const b4 = el('button', 'synq-b', 'Evolução →'); b4.type = 'button'; b4.onclick = () => irDestino('progressK'); a4.append(b4); c4.append(a4);
    const det = el('details', 'synq-orig'); s.append(det); det.append(el('summary', null, 'Origem dos dados e limites'));
    Object.entries(D.origem || {}).forEach(([k, v]) => det.append(el('p', 'synq-nota', `${k}: ${v}`)));
    det.append(el('p', 'synq-nota', 'Jogador identificado pelo SteamID. Tempos em segundos desde o início do round, na precisão da demo; o relógio só é arredondado (para cima) na tela e vira tempo decorrido quando falta a referência. O Replay abre 5 s antes do evento, uma única vez.'));
  }

  // ---------------------------------------------------------------- inicialização
  function inicia() {
    secao('synq'); secao('synq-lacuna');
    if (!montaNav()) return false;
    const ab = window.abMostrar;
    if (ab && !ab.synq) {
      const novo = function (aba) { const r = ab.apply(this, arguments); if (aba === 'synq' && !S.dado && !S.carregando) carrega(); setTimeout(marcaNav, 0); return r; };
      novo.synq = true; window.abMostrar = novo;
    }
    // o index chama abMostrar("inicio") e dispara "load" no fim: a área SYNQ é aberta depois disso
    const abre = () => { if (modo() === 'synq') { const d = ls.get('synq.destino'); irDestino(d && AREAS.some((a) => a[1].some((x) => x[0] === d)) ? d : 'centralN'); } };
    let feito = false; const uma = () => { if (!feito) { feito = true; setTimeout(abre, 0); } };
    window.addEventListener('load', uma); if (document.readyState === 'complete') setTimeout(uma, 50);
    return true;
  }
  if (!inicia()) { const t = setInterval(() => { if (inicia()) clearInterval(t); }, 200); setTimeout(() => clearInterval(t), 15000); }
})();
