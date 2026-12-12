/* IGL — Central Estratégica (Fases 1 e 2).
   Os números vêm prontos de /api/igl (cálculo determinístico em app/igl); esta tela só organiza, filtra e
   leva às evidências no Replay. Cada número mostra a origem (Observado, Calculado, Inferido, Indisponível),
   a amostra e a confiança; o método e as limitações ficam no "?" de cada linha. */
(function () {
  'use strict';
  const raiz = document.getElementById('igl-app'); if (!raiz) return;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const LS = 'igl.prefs';
  const pref = (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } })();
  const salva = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch (e) { /* sem armazenamento */ } };
  pref.f = Object.assign({ mapa: '', lado: '', ultimas: '', momento: 'todos', de: '', ate: '' }, pref.f || {});
  pref.aba = pref.aba || 'visao';

  const GRUPOS = [
    ['Análise', [['visao', 'Visão geral'], ['numeros', 'Situações numéricas'], ['tempo', 'Tempo dos rounds'], ['posplant', 'Pós-plant e retake'], ['economia', 'Economia'], ['trades', 'Trades e jogo coletivo']]],
    ['Módulo', [['status', 'Status e próximas etapas']]],
  ];
  const ORIG = { 'OBSERVADO': 'obs', 'CALCULADO': 'calc', 'INFERIDO': 'inf', 'MANUAL': 'man', 'IA': 'ia', 'INDISPONÍVEL': 'ind' };
  const ORIG_TX = { 'OBSERVADO': 'Observado: veio direto da demo', 'CALCULADO': 'Calculado: conta feita pelo programa sobre dados da demo', 'INFERIDO': 'Inferido: conclusão a partir de sinais indiretos', 'MANUAL': 'Manual: registrado por você', 'IA': 'IA: interpretação do assistente', 'INDISPONÍVEL': 'Indisponível: o dado não existe ainda' };
  let D = null, carregando = false, erro = '';

  // ---------- esqueleto ----------
  raiz.replaceChildren();
  const barra = el('div', 'igl-filtros'); const corpo = el('div', 'igl-corpo'); const nav = el('nav', 'igl-nav'); const area = el('div', 'igl-area');
  corpo.append(nav, area); raiz.append(barra, corpo);
  const gaveta = el('aside', 'igl-gaveta'); gaveta.hidden = true; document.body.append(gaveta);

  function sel(rot, chave, ops, dica) {
    const w = el('label', 'igl-f'); w.append(el('span', null, rot));
    const s = el('select'); s.title = dica || '';
    for (const [v, t] of ops) { const o = el('option', null, t); o.value = v; s.append(o); }
    s.value = pref.f[chave] || ''; s.onchange = () => { pref.f[chave] = s.value; salva(); carrega(); };
    w.append(s); return w;
  }
  function data(rot, chave) {
    const w = el('label', 'igl-f'); w.append(el('span', null, rot));
    const i = el('input'); i.type = 'date'; i.value = pref.f[chave] || ''; i.onchange = () => { pref.f[chave] = i.value; salva(); carrega(); };
    w.append(i); return w;
  }
  function montaFiltros() {
    barra.replaceChildren();
    const mapas = [['', 'Todos os mapas']].concat(((D && D.mapas) || []).map((m) => [m, m]));
    barra.append(
      sel('Mapa', 'mapa', mapas),
      sel('Lado', 'lado', [['', 'CT e TR'], ['TR', 'TR'], ['CT', 'CT']]),
      sel('Recorte', 'ultimas', [['', 'Todas as partidas'], ['5', 'Últimas 5'], ['10', 'Últimas 10'], ['20', 'Últimas 20']]),
      data('De', 'de'), data('Até', 'ate'));
    const res = el('span', 'igl-resumo');
    if (D && D.partidas) { const nr = D.partidas.reduce((a, p) => a + p.rounds, 0); res.textContent = `${D.partidas.length} partida(s) · ${nr} rounds no recorte`; }
    barra.append(res);
  }
  function montaNav() {
    nav.replaceChildren();
    for (const [g, itens] of GRUPOS) {
      nav.append(el('div', 'igl-ng', g));
      for (const [k, t] of itens) {
        const b = el('button', 'igl-ni' + (pref.aba === k ? ' on' : ''), t); b.type = 'button';
        b.onclick = () => { pref.aba = k; salva(); montaNav(); desenha(); };
        nav.append(b);
      }
    }
  }

  // ---------- dados ----------
  function qs() {
    const f = pref.f; const p = new URLSearchParams();
    if (f.mapa) p.set('mapa', f.mapa); if (f.lado) p.set('lado', f.lado); if (f.ultimas) p.set('ultimas', f.ultimas);
    if (f.momento && f.momento !== 'todos') p.set('momento', f.momento);
    if (f.de) p.set('de', String(Date.parse(f.de + 'T00:00:00') / 1000)); if (f.ate) p.set('ate', String(Date.parse(f.ate + 'T23:59:59') / 1000));
    return p.toString();
  }
  let pedido = 0;
  function carrega() {
    const meu = ++pedido; carregando = true; erro = ''; desenha();
    fetch('/api/igl?' + qs()).then((r) => r.json()).then((j) => {
      if (meu !== pedido) return;
      carregando = false; if (j.erro) { erro = j.erro; D = null; } else D = j;
      montaFiltros(); desenha();
    }).catch((e) => { if (meu !== pedido) return; carregando = false; erro = 'Não foi possível falar com o programa: ' + e; desenha(); });
  }

  // ---------- peças ----------
  const fmt = (m) => m.valor == null ? '—' : (m.unidade === '%' ? m.valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : m.unidade === 's' ? m.valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s' : String(m.valor));
  function selo(origem) { const s = el('span', 'igl-or ' + (ORIG[origem] || 'ind'), origem === 'INDISPONÍVEL' ? 'INDISP.' : origem); s.title = ORIG_TX[origem] || ''; return s; }
  function ajuda(m) {
    const b = el('button', 'igl-q', '?'); b.type = 'button';
    const tx = [m.metodo && ('Como é calculado: ' + m.metodo), m.n != null && `Amostra: ${m.n}`, m.alvo != null && `Objetivo experimental do projeto: ${m.menor_melhor ? 'até ' : ''}${m.alvo}% (não é média profissional)`,
      m.limitacoes && m.limitacoes.length && ('Limitações: ' + m.limitacoes.join(' ')), `Versão do algoritmo: ${m.versao}`].filter(Boolean).join('\n\n');
    b.title = tx; b.onclick = (ev) => { ev.stopPropagation(); abreTexto(m.nome, tx); };
    return b;
  }
  function linhaMetrica(m) {
    const tr = el('div', 'igl-m' + (m.valor == null ? ' ind' : ''));
    const nm = el('span', 'igl-mn', m.nome);
    const v = el('b', 'igl-mv', fmt(m));
    if (m.alvo != null && m.valor != null) { const ok = m.menor_melhor ? m.valor <= m.alvo : m.valor >= m.alvo; v.classList.add(ok ? 'ok' : 'baixo'); }
    const am = el('span', 'igl-ma', m.den != null && m.num != null ? `${m.num} de ${m.den}` : (m.n != null ? `n = ${m.n}` : ''));
    const cf = el('span', 'igl-cf ' + m.confianca, m.valor == null ? (m.limitacoes[0] || 'indisponível') : 'conf. ' + m.confianca); if (m.valor == null) cf.title = m.limitacoes.join(' ');
    tr.append(nm, v, am, selo(m.origem), cf, ajuda(m));
    if (m.evidencias && m.evidencias.length) { const b = el('button', 'igl-ev', `Ver evidências (${m.evidencias.length})`); b.type = 'button'; b.onclick = () => abreEvid(m.nome, m.evidencias, m.metodo); tr.append(b); }
    else tr.append(el('span'));
    return tr;
  }
  function bloco(titulo, ms, nota) {
    const s = el('section', 'igl-bl'); s.append(el('h3', null, titulo));
    if (nota) s.append(el('p', 'igl-nota', nota));
    const t = el('div', 'igl-tab'); ms.forEach((m) => t.append(linhaMetrica(m))); s.append(t); return s;
  }
  const porChave = (ch) => (D.visao.metricas || []).find((m) => m.chave === ch);

  // ---------- gaveta de evidências ----------
  function abreGaveta(titulo) {
    gaveta.replaceChildren(); gaveta.hidden = false;
    const h = el('div', 'igl-gh'); h.append(el('b', null, titulo));
    const x = el('button', 'igl-gx', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Fechar'); x.onclick = () => { gaveta.hidden = true; }; h.append(x);
    gaveta.append(h); return gaveta;
  }
  function abreTexto(titulo, tx) { const g = abreGaveta(titulo); const p = el('div', 'igl-gt'); p.textContent = tx; g.append(p); }
  function abreEvid(titulo, ev, metodo) {
    const g = abreGaveta(titulo);
    if (metodo) g.append(el('p', 'igl-nota', metodo));
    g.append(el('p', 'igl-nota', 'Cada linha abre o Replay 5 s antes do momento. Os momentos vêm da demo; a leitura do que eles significam é sua.'));
    const L = el('div', 'igl-gl');
    for (const e of ev.slice().reverse()) {
      const it = el('div', 'igl-gi');
      const p = D.partidas.find((x) => x.partida === e.partida);
      it.append(el('span', 'igl-gk', `${p ? p.mapa + ' ' + p.data : '#' + e.partida} · R${e.r}`), el('span', 'igl-gtx', e.texto || ''));
      const b = el('button', 'igl-ab', 'Abrir'); b.type = 'button';
      b.onclick = () => { if (window.abMostrar) window.abMostrar('replay'); setTimeout(() => window.rpIrPara && window.rpIrPara(e.r, Math.max(0, (e.t || 0) - 5), e.partida, true), 60); };
      it.append(b); L.append(it);
    }
    if (!ev.length) L.append(el('p', 'igl-nota', 'Nenhum momento neste recorte.'));
    g.append(L);
  }
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !gaveta.hidden) gaveta.hidden = true; });

  // ---------- telas ----------
  function telaVisao() {
    const V = D.visao; const w = el('div', 'igl-vg');
    const g = (ks) => ks.map(porChave).filter(Boolean);
    const col1 = el('div', 'igl-col'), col2 = el('div', 'igl-col');
    col1.append(bloco('Resultado', g(['partidas', 'rounds', 'win', 'win_tr', 'win_ct'])),
      bloco('Vantagem numérica', g(['conv_vant', 'rec_desv', 'c5x4', 'c5x3', 'devolvidas2', 'recuperados2'])),
      bloco('Tempo', g(['t_plant', 'por_tempo', 'duracao'])));
    // pontos fortes e prioridades
    const pf = el('section', 'igl-bl'); pf.append(el('h3', null, 'Pontos fortes'));
    if (!V.fortes.length) pf.append(el('p', 'igl-nota', 'Nenhum indicador com objetivo definido ficou dentro do objetivo neste recorte (ou a amostra é pequena).'));
    V.fortes.forEach((f) => { const p = el('p', 'igl-forte'); p.append(el('span', 'igl-ok', '▲'), document.createTextNode(' ' + f.texto)); pf.append(p); });
    const pr = el('section', 'igl-bl'); pr.append(el('h3', null, 'Prioridades de melhoria'));
    pr.append(el('p', 'igl-nota', 'Até cinco, ordenadas pelo impacto estimado (distância do objetivo × rounds envolvidos). Os objetivos são experimentais do projeto, não médias profissionais, e ainda não são editáveis.'));
    if (!V.prioridades.length) pr.append(el('p', 'igl-nota', 'Nenhuma prioridade com amostra suficiente neste recorte.'));
    V.prioridades.forEach((p, i) => {
      const c = el('div', 'igl-prio');
      const h = el('div', 'igl-ph'); h.append(el('b', null, `${i + 1}. ${p.titulo}`), el('span', 'igl-cf ' + p.confianca, 'confiança ' + p.confianca)); c.append(h);
      c.append(el('p', null, p.texto));
      const d = el('div', 'igl-pd');
      [['Frequência', `${p.frequencia} round(s)`], ['Impacto estimado', String(p.impacto).replace('.', ',')], ['Recorrência', `${p.recorrencia} partida(s)`], ['Facilidade de correção', p.facilidade]]
        .forEach(([a, b]) => { const x = el('span'); x.append(el('i', null, a), el('b', null, b)); d.append(x); });
      c.append(d);
      const b = el('button', 'igl-ev forte', 'Ver evidências'); b.type = 'button'; b.onclick = () => abreEvid(p.titulo, p.evidencias, (porChave(p.metrica) || {}).metodo); c.append(b);
      pr.append(c);
    });
    col2.append(pf, pr,
      bloco('Pós-plant, economia e trades', g(['posplant', 'retake', 'pistol', 'antieco', 'trocadas'])));
    const ind = el('details', 'igl-bl igl-ind'); ind.append(el('summary', null, `Ainda indisponível (${V.indisponiveis.length})`));
    const ti = el('div', 'igl-tab'); V.indisponiveis.forEach((m) => ti.append(linhaMetrica(m))); ind.append(ti); col2.append(ind);
    if (V.avisos && V.avisos.length) { const a = el('section', 'igl-bl igl-aviso'); a.append(el('h3', null, 'Avisos sobre os dados')); V.avisos.forEach((t) => a.append(el('p', 'igl-nota', t))); col2.append(a); }
    w.append(col1, col2); return w;
  }

  function telaNumeros() {
    const w = el('div', 'igl-num');
    const top = el('div', 'igl-sub');
    top.append(sel('Momento', 'momento', [['todos', 'Round inteiro'], ['antes', 'Antes do plant'], ['depois', 'Depois do plant']], 'Filtra os estados numéricos pelo momento em relação ao plant da C4'));
    top.append(el('p', 'igl-nota', 'Linha = jogadores vivos do seu time; coluna = do adversário. Cada célula conta os rounds que chegaram àquele estado (a primeira vez no round) e quantos terminaram em vitória. Clique para ver os rounds.'));
    w.append(top);
    const grade = el('div', 'igl-grade');
    grade.append(el('span', 'igl-gc cab', 'seu × adv'));
    for (let b = 5; b >= 1; b--) grade.append(el('span', 'igl-gc cab', String(b)));
    for (let a = 5; a >= 1; a--) {
      grade.append(el('span', 'igl-gc cab', String(a)));
      for (let b = 5; b >= 1; b--) {
        const c = D.situacoes.find((x) => x.meu === a && x.adv === b);
        const bt = el('button', 'igl-gc'); bt.type = 'button';
        if (!c || !c.n) { bt.classList.add('vazio'); bt.textContent = '—'; bt.disabled = true; }
        else {
          const tx = c.taxa; const h = tx >= 50 ? 130 : 0; const al = Math.min(0.85, 0.15 + Math.abs(tx - 50) / 60);
          bt.style.background = `hsla(${h},55%,40%,${al})`;
          bt.append(el('b', null, Math.round(tx) + '%'), el('small', null, `${c.v}/${c.n}`));
          bt.title = `${a}x${b}: ${c.n} round(s), ${c.v} vitória(s). Surgiu em média aos ${c.t_medio} s do round.`;
          bt.onclick = () => abreEvid(`${a}x${b}`, c.evidencias, 'Rounds em que o estado apareceu (primeira vez no round).');
        }
        if (a === b) bt.classList.add('diag');
        grade.append(bt);
      }
    }
    w.append(grade, bloco('Conversão e recuperação', D.indicadores));
    return w;
  }

  function telaTempo() {
    const T = D.tempo; const w = el('div', 'igl-tempo');
    w.append(bloco('Ritmo do lado TR', T.metricas, 'Fases de referência para treino (não são regras): ' + T.fases_def.map((f) => `${f.fase} ${mm(f.de)}–${mm(f.ate)}`).join(' · ') + '. Tempos em relógio do round (1:55 → 0:00).'));
    const s = el('section', 'igl-bl'); s.append(el('h3', null, 'Em que fase o seu time plantou'));
    const t = el('div', 'igl-tab');
    T.fases.forEach((f) => {
      const r = el('div', 'igl-m'); r.append(el('span', 'igl-mn', `${f.fase} (${mm(f.de)}–${mm(f.ate)})`), el('b', 'igl-mv', f.taxa == null ? '—' : f.taxa.toLocaleString('pt-BR') + '%'), el('span', 'igl-ma', `${f.v} de ${f.n} vencidos`), selo('CALCULADO'), el('span', 'igl-cf'), el('span'));
      if (f.evidencias.length) { const b = el('button', 'igl-ev', `Ver rounds (${f.n})`); b.type = 'button'; b.onclick = () => abreEvid('Plant na fase ' + f.fase, f.evidencias); r.replaceChild(b, r.lastChild); }
      t.append(r);
    });
    s.append(t); w.append(s);
    const R = T.ritmo; const c = el('section', 'igl-bl'); c.append(el('h3', null, 'Rounds vencidos × perdidos (TR)'));
    const ct = el('div', 'igl-cmp');
    const lin = (rot, a, na, b, nb) => { const x = el('div'); x.append(el('span', null, rot), el('b', 'ok', a == null ? '—' : mm(a) + ` (n=${na})`), el('b', 'baixo', b == null ? '—' : mm(b) + ` (n=${nb})`)); return x; };
    const cab = el('div', 'cab'); cab.append(el('span'), el('b', null, 'Vencidos'), el('b', null, 'Perdidos')); ct.append(cab);
    ct.append(lin('Primeiro contato (relógio)', R.contato_vencidos, R.n_contato_vencidos, R.contato_perdidos, R.n_contato_perdidos),
      lin('Plant (relógio)', R.plant_vencidos, R.n_plant_vencidos, R.plant_perdidos, R.n_plant_perdidos));
    c.append(ct); w.append(c);
    // linha do tempo colorida por round
    const lt = el('section', 'igl-bl'); lt.append(el('h3', null, 'Linha do tempo dos rounds TR'));
    lt.append(el('p', 'igl-nota', 'Faixas = fases. ● branco = primeira morte do round · ■ amarelo = plant do seu time · barra no fim = fim do round (verde venceu, vermelho perdeu). Clique para abrir no Replay.'));
    const lista = el('div', 'igl-lt');
    T.linha.forEach((x) => {
      const p = D.partidas.find((q) => q.partida === x.partida);
      const row = el('button', 'igl-ltr'); row.type = 'button';
      row.append(el('span', 'igl-ltk', `${p ? p.mapa.slice(0, 3) : ''} ${p ? p.data : ''} R${x.r}`));
      const tr = el('span', 'igl-ltb');
      T.fases_def.forEach((f, i) => { const z = el('i', 'f' + i); z.style.left = pct(f.de) + '%'; z.style.width = (pct(f.ate) - pct(f.de)) + '%'; tr.append(z); });
      if (x.fim != null) { const z = el('i', 'fim ' + (x.ganhou ? 'v' : 'd')); z.style.left = pct(x.fim) + '%'; tr.append(z); }
      if (x.primeiro != null) { const z = el('i', 'fk'); z.style.left = pct(x.primeiro) + '%'; tr.append(z); }
      if (x.plant_t != null) { const z = el('i', 'pl'); z.style.left = pct(x.plant_t) + '%'; tr.append(z); }
      row.append(tr);
      row.title = `R${x.r} · ${x.ganhou ? 'venceu' : 'perdeu'}${x.plant_t != null ? ' · plant ' + mm(x.plant_t) : ''}${x.motivo === 'time_ran_out' ? ' · tempo esgotado' : ''}`;
      row.onclick = () => { if (window.abMostrar) window.abMostrar('replay'); setTimeout(() => window.rpIrPara && window.rpIrPara(x.r, 0, x.partida, true), 60); };
      lista.append(row);
    });
    lt.append(lista); w.append(lt);
    return w;
  }
  const pct = (t) => Math.max(0, Math.min(100, 100 * t / 115));
  const mm = (t) => { const s = Math.max(0, Math.round(115 - t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function tabelaGrupos(titulo, G, nota) {
    const s = el('section', 'igl-bl'); s.append(el('h3', null, titulo)); if (nota) s.append(el('p', 'igl-nota', nota));
    const t = el('div', 'igl-tab');
    if (!G.length) t.append(el('p', 'igl-nota', 'Sem casos neste recorte.'));
    G.forEach((g) => {
      const r = el('div', 'igl-m'); r.append(el('span', 'igl-mn', g.grupo), el('b', 'igl-mv', g.taxa.toLocaleString('pt-BR') + '%'), el('span', 'igl-ma', `${g.v} de ${g.n}`), selo('CALCULADO'), el('span', 'igl-cf ' + (g.n < 5 ? 'baixa' : g.n < 15 ? 'moderada' : 'alta'), g.n < 5 ? 'amostra pequena' : ''), el('span'));
      const b = el('button', 'igl-ev', 'Ver rounds'); b.type = 'button'; b.onclick = () => abreEvid(titulo + ' · ' + g.grupo, g.evidencias); r.replaceChild(b, r.lastChild);
      t.append(r);
    });
    s.append(t); return s;
  }
  function telaPosplant() {
    const P = D.posplant; const w = el('div', 'igl-pp');
    const a = el('div', 'igl-col'), b = el('div', 'igl-col');
    a.append(bloco('Pós-plant e retake', P.metricas), tabelaGrupos('Pós-plant por bombsite', P.por_site, 'Bombsite pela posição do plant no radar.'), tabelaGrupos('Pós-plant pela situação no plant', P.por_numero, 'Vivos de cada lado no instante do plant.'));
    b.append(tabelaGrupos('Retake por bombsite', P.retake_por_site), tabelaGrupos('Retake pela situação no plant', P.retake_por_numero));
    w.append(a, b); return w;
  }
  function telaEconomia() { const w = el('div'); w.append(bloco('Economia', D.economia, 'Usa o tipo de compra que o analisador já calcula na aba Economia (mesma fonte). Projeções, drops por round e simulador econômico ficam para a próxima fase.')); return w; }
  function telaTrades() { const w = el('div'); w.append(bloco('Trades', D.trades, 'Mesma regra do Debrief: troca = um colega elimina o matador em até 5 s. A condição estimada de troca (distância, altura, visão) continua no Debrief, partida a partida.')); return w; }
  function telaStatus() {
    const w = el('div', 'igl-st');
    const F = [
      ['Fase 1 — Auditoria e infraestrutura', 'concluída', 'Navegação, modelo de round, confiabilidade (origem, método, versão, amostra, confiança), cache por partida, API /api/igl e documentação em docs/IGL_*.md.'],
      ['Fase 2 — Análises fundamentais', 'parcial', 'Prontos: situações numéricas, conversão e recuperação, tempo dos rounds, pós-plant e retake, economia básica, trades e visão geral com prioridades. Faltam: simulador econômico, projeção do próximo round, janela de troca configurável.'],
      ['Fase 3 — Playbook', 'pendente', 'Biblioteca de estratégias, presets, editor tático sobre o radar e o playbook inicial da Mirage.'],
      ['Fase 4 — Inteligência tática', 'pendente', 'Controle de mapa, leitura adversária, previsibilidade e planejamento × execução.'],
      ['Fase 5 — Desenvolvimento do IGL', 'pendente', 'IGL Score, simulador de IGL, comunicação, treinamentos e metas editáveis.'],
      ['Fase 6 — Assistente', 'pendente', 'IGL Coach sobre os dados calculados, com evidências clicáveis e relatórios.'],
      ['Fase 7 — Refinamento', 'pendente', 'Regressões com demos reais, desempenho e documentação.'],
    ];
    const t = el('div', 'igl-tab');
    F.forEach(([n, st, tx]) => { const r = el('div', 'igl-fase'); r.append(el('b', null, n), el('span', 'igl-stt ' + st, st), el('p', null, tx)); t.append(r); });
    w.append(t); return w;
  }

  function desenha() {
    area.replaceChildren();
    if (carregando && !D) { area.append(el('p', 'igl-nota', 'Carregando…')); return; }
    if (erro) { area.append(el('p', 'igl-erro', erro)); return; }
    if (!D) return;
    if (!D.partidas.length && pref.aba !== 'status') { area.append(el('p', 'igl-nota', 'Nenhuma partida neste recorte. Mude os filtros acima.')); return; }
    const T = { visao: telaVisao, numeros: telaNumeros, tempo: telaTempo, posplant: telaPosplant, economia: telaEconomia, trades: telaTrades, status: telaStatus };
    area.append((T[pref.aba] || telaVisao)());
  }

  montaFiltros(); montaNav();
  let primeira = true;
  const ab = window.abMostrar;
  if (ab) window.abMostrar = function (a) { const r = ab.apply(this, arguments); if (a === 'igl') carrega(); if (a !== 'igl') gaveta.hidden = true; return r; };
  if (document.querySelector('[data-aba="igl"]:not([hidden])')) { primeira = false; carrega(); }
})();
