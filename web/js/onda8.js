// onda 8: navegação por tarefa, lances salvos e meta ligada à evolução
// - as 15 abas ficam agrupadas em Visão geral, Partida, Analisar lances e Treinar (a última aba usada continua abrindo)
// - "☆ Salvar lance" no replay guarda partida + round + instante, com tema e nota; a lista reabre no ponto certo
// - a meta escolhida na revisão aparece em "Sua evolução" com linha de base, partidas depois da meta e oportunidades
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const bool = (v) => String(v).toLowerCase() === 'true';
  const n1 = (v) => (+v).toFixed(1).replace('.', ',');
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const carrega = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  // ---------- abas agrupadas por tarefa ----------
  const GRUPOS = [
    ['Visão geral', ['resumo', 'prioridades']],
    ['Partida', ['debrief', 'placar', 'economia', 'util', 'nota']],
    ['Analisar lances', ['replay', 'mira', 'duelos', 'mapa']],
    ['Treinar', ['treino', 'lineups', 'prancheta', 'guias']],
  ];
  const nav = document.querySelector('.abas');
  if (nav && !nav.dataset.x8) {
    nav.dataset.x8 = '1';
    const bt = new Map([...nav.querySelectorAll('button[data-para]')].map((b) => [b.dataset.para, b]));
    const usados = new Set();
    for (const [nome, abas] of GRUPOS) {
      const g = el('div', 'ab-grupo'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', nome);
      g.append(el('span', 'ab-gt', nome));
      for (const a of abas) { const b = bt.get(a); if (b) { g.append(b); usados.add(a); } }
      nav.append(g);
    }
    // alguma aba nova que não esteja nos grupos continua acessível no fim
    for (const [a, b] of bt) if (!usados.has(a)) nav.append(b);
    if (bt.get('treino')) bt.get('treino').textContent = 'O que você faria?';
  }

  // ---------- lances salvos ----------
  const LS = 'cs-lances-v1';
  const TEMAS = ['primeira bala', 'troca', 'abertura', 'flash', 'utilitária', 'compra', 'posição', 'pós-plant', 'outro'];
  const lista = () => carrega(LS, []);
  const nomePartida = (k) => { const P = dash.data('partidas'); const p = P.status === 'ok' ? P.data.find((x) => String(x.partida) === String(k)) : null; return p ? { mapa: p.mapa, data: p.data } : { mapa: '', data: '' }; };

  function formSalvar(st) {
    const sec = document.getElementById('replay'); if (!sec) return;
    let f = sec.querySelector('.ls-form');
    if (f) { f.remove(); return; }
    f = el('div', 'ls-form'); f.setAttribute('role', 'dialog'); f.setAttribute('aria-label', 'Salvar lance');
    const T = st.t; const info = nomePartida(st.k);
    f.append(el('b', null, `Salvar lance: #${st.k}${info.mapa ? ' ' + info.mapa : ''} · round ${st.r} · ${mmss(115 - T)} no relógio (${Math.round(T)} s de round)`));
    const sTema = el('select', 'rp2-sel'); sTema.setAttribute('aria-label', 'Tema');
    for (const t of TEMAS) sTema.append(new Option(t, t));
    const nota = el('input', 'ls-nota'); nota.type = 'text'; nota.maxLength = 140; nota.placeholder = 'Nota curta (ex.: troca chegou tarde no Caminhão)'; nota.setAttribute('aria-label', 'Nota');
    const ok = el('button', 'qz-next', 'Salvar'); const nao = el('button', 'rvoltar', 'cancelar');
    const msg = el('span', 'pt-msg');
    ok.onclick = () => {
      const l = lista();
      l.unshift({ id: `${st.k}-${st.r}-${Math.round(T * 10)}-${Date.now() % 100000}`, k: +st.k, r: +st.r, t: +(+T).toFixed(2), mapa: info.mapa, tema: sTema.value, nota: nota.value.trim(), em: new Date().toISOString() });
      if (salva(LS, l.slice(0, 300))) { msg.textContent = 'Salvo neste aparelho.'; setTimeout(() => f.remove(), 900); dash.draw('ls-lista'); }
      else msg.textContent = 'Não foi possível salvar neste navegador.';
    };
    nao.onclick = () => f.remove();
    nota.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') ok.click(); if (e.key === 'Escape') f.remove(); });
    const linha = el('div', 'ls-linha'); linha.append(sTema, nota, ok, nao, msg);
    f.append(linha);
    const ref = sec.querySelector('[data-draw="replay"]'); if (ref) ref.before(f); else sec.append(f);
    nota.focus();
  }

  const anterior = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (anterior) anterior(st, o, T);
    try {
      if (!st || !st.root || st.x8) return;
      const grupos = st.root.querySelectorAll('.rp3-opts .rp4-grupo');
      const g = grupos[grupos.length - 1]; if (!g) return;
      st.x8 = true;
      const b = el('button', 'rp2-btn ls-bt', '☆ Salvar lance'); b.title = 'Guarda este instante (partida, round e tempo) com um tema e uma nota';
      b.onclick = () => { if (st.setPlay) st.setPlay(false); formSalvar(st); };
      g.append(b);
    } catch (e) { /* o replay segue */ }
  };

  const LF = { mapa: '', tema: '' };
  dash.draw('ls-lista', (box) => {
    box.replaceChildren();
    const l = lista();
    if (!l.length) { box.append(el('p', 'note', 'Nenhum lance salvo ainda. No replay, pause no momento que quer guardar e use "☆ Salvar lance".')); return; }
    const ctl = el('div', 'ctl');
    const fld = (rot, opts, key) => { const f = el('div', 'fld'); f.append(el('span', 'fld-l', rot)); const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); s.append(new Option('Todos', '')); for (const v of opts) s.append(new Option(v, v)); s.value = LF[key]; s.onchange = () => { LF[key] = s.value; dash.draw('ls-lista'); }; f.append(s); ctl.append(f); };
    fld('Mapa', [...new Set(l.map((x) => x.mapa).filter(Boolean))].sort(), 'mapa');
    fld('Tema', [...new Set(l.map((x) => x.tema))], 'tema');
    box.append(ctl);
    const vis = l.filter((x) => (!LF.mapa || x.mapa === LF.mapa) && (!LF.tema || x.tema === LF.tema));
    box.append(el('div', 'rp5-escopo', `${vis.length} de ${l.length} lances`));
    if (!vis.length) { box.append(el('p', 'note', 'Nenhum lance com esse filtro.')); return; }
    const ul = el('div', 'du-lista ls-lista');
    for (const x of vis) {
      const it = el('div', 'du-it ls-it');
      const tx = el('span', null, `#${x.k} ${x.mapa} · R${x.r} · ${mmss(115 - x.t)} · ${x.tema}${x.nota ? ' — ' + x.nota : ''}`);
      const v = el('button', 'db-mc-ver', '▸ Ver lance'); v.onclick = () => { window.abMostrar('replay'); if (window.rpIrPara) window.rpIrPara(x.r, x.t, x.k, true); };
      const d = el('button', 'rvoltar', 'apagar'); d.setAttribute('aria-label', 'Apagar este lance salvo');
      d.onclick = () => { salva(LS, lista().filter((y) => y.id !== x.id)); dash.draw('ls-lista'); };
      it.append(el('span', 'du-r', '☆'), tx, v, d); ul.append(it);
    }
    box.append(ul);
    box.append(el('p', 'note', 'Os lances ficam salvos neste aparelho. Cada um guarda a partida, o round e o instante, e abre o replay pausado nesse ponto.'));
  });

  // ---------- meta da revisão em "Sua evolução" ----------
  const CAUSAS = new Set(['troca_justa', 'reagiu_depois', 'errou', 'sem_reagir', 'andando', 'de_costas', 'cego', 'recarregando']);
  function mede(m, k) {
    const MC = dash.data('mortes_causa'), P = dash.data('partidas'), M = dash.data('all_momentos');
    const da = (rows) => rows.filter((x) => String(x.partida) === String(k));
    if (m.cat === 'sozinho') { const ms = da(MC.data || []).filter((x) => (window.csTroca ? window.csTroca.conhecida(x) : true)); return { num: ms.filter((x) => bool(x.sozinho) && (window.csTroca ? window.csTroca.semTroca(x) : !bool(x.trocado))).length, den: ms.length, uni: 'mortes' }; }
    if (m.cat === 'abertura') { const p = da(P.data || [])[0]; return p ? { num: +p.entry_k, den: +p.entry_k + +p.entry_d, uni: 'aberturas' } : null; }
    if (CAUSAS.has(m.cat)) { const ms = da(MC.data || []); return { num: ms.filter((x) => x.causa === m.cat).length, den: ms.length, uni: 'mortes' }; }
    const p = da(P.data || [])[0]; if (!p) return null;
    return { num: da(M.data || []).filter((x) => x.tipo === 'erro' && x.cat === m.cat).length, den: +p.rounds, uni: 'rounds' };
  }
  dash.draw('mt-ativa', (box) => {
    box.replaceChildren();
    const m = carrega('cs-meta-v1', null);
    if (!m) { box.append(el('p', 'note', 'Nenhuma meta ativa. Escolha uma no fim da revisão guiada (botão "Revisar esta partida" no Resumo).')); return; }
    const P = dash.data('partidas'), MC = dash.data('mortes_causa');
    if (P.status !== 'ok' || MC.status !== 'ok') { box.textContent = 'Carregando…'; return; }
    const depois = P.data.filter((p) => +p.partida > +m.desde).sort((a, b) => +a.partida - +b.partida);
    const c = el('div', 'rp7-meta mt-ativa');
    c.append(el('b', null, 'Meta ativa: '), document.createTextNode(m.texto));
    box.append(c);
    const base = m.porRound ? `${m.num} em ${m.den} rounds (${n1(m.base)} por 100 rounds)` : `${m.num} de ${m.den} (${m.base}%)`;
    box.append(el('div', 'rp7-s', `Linha de base, partidas até a #${m.desde}: ${base}. Como é medido: ${m.def}. ${m.menor ? 'Quanto menor, melhor.' : 'Quanto maior, melhor.'}`));
    if (!depois.length) { box.append(el('div', 'rp7-s', 'Partidas depois da meta: nenhuma ainda. Quando novas demos entrarem no painel, cada partida aparece aqui com o número de oportunidades.')); return; }
    let sn = 0, sd = 0;
    const tb = el('table'); const th = el('tr'); for (const t of ['Partida', 'Oportunidades', 'Aconteceu', '%']) th.append(el('th', t === 'Partida' ? 'l' : '', t));
    const thead = el('thead'); thead.append(th); tb.append(thead); const body = el('tbody');
    for (const p of depois.slice(0, 5)) {
      const r = mede(m, p.partida); if (!r) continue; sn += r.num; sd += r.den;
      const tr = el('tr'); [`#${p.partida} ${p.mapa}`, `${r.den} ${r.uni}`, r.num, r.den ? Math.round(100 * r.num / r.den) + '%' : '—'].forEach((t, i) => tr.append(el('td', i ? '' : 'l', t))); body.append(tr);
    }
    tb.append(body); const tw = el('div', 'tw'); tw.append(tb); box.append(tw);
    const pct = sd ? 100 * sn / sd : null;
    box.append(el('div', 'rp7-s', `${depois.slice(0, 5).length} de 5 partidas jogadas depois da meta · ${sd} oportunidades observadas · ${pct == null ? '—' : n1(pct) + '%'} contra ${m.porRound ? n1(m.base) + ' por 100' : m.base + '%'} na linha de base.${sd < 10 ? ' Ainda são poucas oportunidades para concluir algo.' : ''}`));
  });

  // ---------- Resumo: período e amostra dos indicadores históricos ----------
  dash.draw('rs-escopo', (box) => {
    const P = dash.data('partidas'); if (P.status !== 'ok') { box.textContent = ''; return; }
    const ps = P.data; const rounds = ps.reduce((s, p) => s + +p.rounds, 0);
    const datas = ps.map((p) => p.data).filter(Boolean);
    box.replaceChildren(el('span', 'rp5-escopo', 'Histórico'), document.createTextNode(` ${ps.length} partidas · ${rounds.toLocaleString('pt-BR')} rounds${datas.length ? ` · de ${datas[0]} a ${datas[datas.length - 1]}` : ''}. Os seis indicadores abaixo somam todas as partidas.`));
  });
  const redes = () => ['mt-ativa', 'ls-lista'].forEach((n) => { try { dash.draw(n); } catch (e) { /* */ } });
  document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', redes));
})();
