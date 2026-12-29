/* IGL — Central Estratégica (Fases 1, 2 e 2.5; Playbook em igl_playbook.js).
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
  pref.f = Object.assign({ mapa: '', lado: '', ultimas: '', momento: 'todos', de: '', ate: '', quebra: '' }, pref.f || {});
  pref.aba = pref.aba || 'visao';

  const GRUPOS = [
    ['Análise', [['visao', 'Visão geral'], ['numeros', 'Situações numéricas'], ['vantagens', 'Vantagens e desvantagens'], ['tempo', 'Tempo dos rounds'], ['posplant', 'Pós-plant e retake'], ['economia', 'Economia'], ['trades', 'Trades e jogo coletivo']]],
    ['Academy', [['academy', 'Treinar'], ['academy_mem', 'Memória tática'], ['academy_bib', 'Aprendizados e revisões'], ['academy_evol', 'Evolução'], ['academy_hist', 'Histórico de treinos']]],
    ['Mapa', [['mapa_controle', 'Controle de mapa'], ['mapa_calor', 'Mapas de calor'], ['mapa_padroes', 'Padrões e previsibilidade'], ['mapa_ritmo', 'Ritmo e sincronização'], ['mapa_regioes', 'Regiões do mapa']]],
    ['Playbook', [['playbook', 'Biblioteca de estratégias'], ['funcoes', 'Funções dos jogadores']]],
    ['Dados', [['qualidade', 'Qualidade dos dados'], ['config', 'Configurações do IGL']]],
    ['Módulo', [['status', 'Status e próximas etapas']]],
  ];
  const ORIG = { 'OBSERVADO': 'obs', 'CALCULADO': 'calc', 'INFERIDO': 'inf', 'MANUAL': 'man', 'IA': 'ia', 'INDISPONÍVEL': 'ind' };
  const ORIG_TX = { 'OBSERVADO': 'Observado: veio direto da demo', 'CALCULADO': 'Calculado: conta feita pelo programa sobre dados da demo', 'INFERIDO': 'Inferido: conclusão a partir de sinais indiretos', 'MANUAL': 'Manual: registrado por você', 'IA': 'IA: interpretação do assistente', 'INDISPONÍVEL': 'Indisponível: o dado não existe ainda' };
  let D = null, carregando = false, erro = '';

  // ---------- esqueleto ----------
  raiz.replaceChildren();
  const barra = el('div', 'igl-filtros'); const corpo = el('div', 'igl-corpo'); const nav = el('nav', 'igl-nav'); const area = el('div', 'igl-area');
  corpo.append(nav, area);
  // telas estreitas: filtros e telas do IGL recolhidos atrás de dois botões
  const mob = el('div', 'igl-mob');
  const bFil = el('button', 'igl-mb', 'Filtros'); bFil.type = 'button'; bFil.setAttribute('aria-expanded', 'false');
  const bNav = el('button', 'igl-mb', 'Telas do IGL'); bNav.type = 'button'; bNav.setAttribute('aria-expanded', 'false');
  bFil.onclick = () => { const v = !barra.classList.contains('aberto'); barra.classList.toggle('aberto', v); bFil.setAttribute('aria-expanded', String(v)); };
  bNav.onclick = () => { const v = !nav.classList.contains('aberto'); nav.classList.toggle('aberto', v); bNav.setAttribute('aria-expanded', String(v)); };
  mob.append(bNav, bFil);
  raiz.append(mob, barra, corpo);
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
    const at = GRUPOS.flatMap(([, its]) => its).find(([k]) => k === pref.aba); bNav.textContent = '☰ ' + (at ? at[1] : 'Telas do IGL');
    for (const [g, itens] of GRUPOS) {
      nav.append(el('div', 'igl-ng', g));
      for (const [k, t] of itens) {
        const b = el('button', 'igl-ni' + (pref.aba === k ? ' on' : ''), t); b.type = 'button';
        b.onclick = () => { pref.aba = k; salva(); nav.classList.remove('aberto'); bNav.setAttribute('aria-expanded', 'false'); montaNav(); desenha(); };
        nav.append(b);
      }
    }
  }

  // ---------- dados ----------
  function qs() {
    const f = pref.f; const p = new URLSearchParams();
    if (f.mapa) p.set('mapa', f.mapa); if (f.lado) p.set('lado', f.lado); if (f.ultimas) p.set('ultimas', f.ultimas);
    if (f.momento && f.momento !== 'todos') p.set('momento', f.momento);
    if (f.quebra) p.set('quebra', f.quebra);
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
  const pc = (v) => v == null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
  function textoAjuda(m) {
    return [m.metodo && ('Como é calculado: ' + m.metodo),
      'Qualidade do dado: ' + (ORIG_TX[m.origem] || m.origem) + (m.cobertura != null ? ` · cobertura ${m.cobertura}%` : ''),
      'Observações: ' + (m.den != null ? `${m.num} de ${m.den}` : (m.n != null ? `n = ${m.n}` : '—')) + ` (quantidade: ${m.confianca})`,
      m.ic ? `Incerteza estatística: intervalo de 95% (Wilson) de ${pc(m.ic[0])} a ${pc(m.ic[1])}` : null,
      m.interpretacao && m.interpretacao !== 'não se aplica' ? `Confiança na interpretação: ${m.interpretacao} (é uma leitura indireta, não um registro da demo)` : null,
      m.alvo != null && `Objetivo experimental: ${m.menor_melhor ? 'até ' : ''}${m.alvo}% (editável em Configurações do IGL; não é média profissional)`,
      m.limitacoes && m.limitacoes.length && ('Limitações: ' + m.limitacoes.join(' ')), `Versão do algoritmo: ${m.versao}`].filter(Boolean).join('\n\n');
  }
  function ajuda(m) {
    const b = el('button', 'igl-q', '?'); b.type = 'button';
    const tx = textoAjuda(m);
    b.title = tx; b.onclick = (ev) => { ev.stopPropagation(); abreTexto(m.nome, tx); };
    return b;
  }
  function linhaMetrica(m) {
    const tr = el('div', 'igl-m' + (m.valor == null ? ' ind' : ''));
    const nm = el('span', 'igl-mn', m.nome);
    const v = el('b', 'igl-mv', fmt(m));
    if (m.alvo != null && m.valor != null) {
      const ok = m.menor_melhor ? m.valor <= m.alvo : m.valor >= m.alvo;
      const dentro = m.ic && m.ic[0] <= m.alvo && m.alvo <= m.ic[1];
      v.classList.add(dentro ? 'incerto' : ok ? 'ok' : 'baixo');
      if (dentro) v.title = 'O objetivo está dentro do intervalo de incerteza: ainda não dá para dizer se está acima ou abaixo.';
    }
    const am = el('span', 'igl-ma', m.den != null && m.num != null ? `${m.num} de ${m.den}` : (m.n != null ? `n = ${m.n}` : ''));
    if (m.ic) { am.append(el('small', 'igl-ic', `IC ${Math.round(m.ic[0])}–${Math.round(m.ic[1])}%`)); am.title = 'Intervalo de 95% (Wilson): onde o valor real provavelmente está com esta amostra.'; }
    const cf = el('span', 'igl-cf ' + m.confianca, m.valor == null ? (m.limitacoes[0] || 'indisponível') : 'amostra ' + m.confianca); if (m.valor == null) cf.title = m.limitacoes.join(' ');
    tr.append(nm, v, am, selo(m.origem), cf, ajuda(m));
    const acoes = el('span', 'igl-acs');
    if (m.grupos && m.grupos[1] && m.grupos[1].den) { const g = el('button', 'igl-ev grp', 'Grupos'); g.type = 'button'; g.title = 'Separa a situação conquistada durante o round da que já começou assim (saída ou ausência de jogador)'; g.onclick = () => abreGrupos(m); acoes.append(g); }
    if (m.evidencias && m.evidencias.length) { const b = el('button', 'igl-ev', m.evidencias_rotulo ? `Ver ${m.evidencias_rotulo} (${m.evidencias.length})` : `Ver evidências (${m.evidencias.length})`); b.type = 'button'; b.onclick = () => abreEvid(m.evidencias_rotulo ? `${m.nome}: ${m.evidencias_rotulo}` : m.nome, m.evidencias, m.metodo); acoes.append(b); }
    tr.append(acoes);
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
  function abreGrupos(m) {
    const g = abreGaveta(m.nome);
    g.append(el('p', 'igl-nota', 'O agregado soma dois grupos que não são a mesma coisa: a situação que o time conquistou durante o round e a que já existia no início do round porque um jogador saiu ou não estava (a desconexão não conta como eliminação).'));
    const L = el('div', 'igl-gl');
    m.grupos.forEach((x) => {
      const r = el('div', 'igl-gi'); r.append(el('span', 'igl-gk', x.taxa == null ? '—' : pc(x.taxa)), el('span', 'igl-gtx', `${x.nome}: ${x.num} de ${x.den}`));
      const b = el('button', 'igl-ab', 'Rounds'); b.type = 'button'; b.disabled = !x.den; b.onclick = () => abreEvid(`${m.nome} — ${x.nome}`, x.evidencias, m.metodo); r.append(b); L.append(r);
    });
    g.append(L);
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
      const vai = (t) => { if (window.abMostrar) window.abMostrar('replay'); setTimeout(() => window.rpIrPara && window.rpIrPara(e.r, Math.max(0, t), e.partida, true), 60); };
      b.onclick = () => vai((e.t || 0) - (e.t2 != null ? 2 : 5));
      if (e.t2 != null) { b.textContent = 'Os dois'; b.title = 'Abre 2 s antes do 1º evento; o 2º acontece ' + (e.t2 - e.t).toFixed(1) + ' s depois'; }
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
    pr.append(el('p', 'igl-nota', 'Até cinco, ordenadas pelo impacto estimado (distância do objetivo × rounds envolvidos). Os objetivos são experimentais (editáveis em Configurações do IGL), não médias profissionais. "Indicativa" = o objetivo ainda cabe no intervalo de incerteza: trate como hipótese, não como conclusão.'));
    if (!V.prioridades.length) pr.append(el('p', 'igl-nota', 'Nenhuma prioridade com amostra suficiente neste recorte.'));
    V.prioridades.forEach((p, i) => {
      const c = el('div', 'igl-prio');
      const h = el('div', 'igl-ph'); h.append(el('b', null, `${i + 1}. ${p.titulo}`), el('span', 'igl-cf ' + (p.indicativa ? 'baixa' : p.confianca), p.indicativa ? 'indicativa (amostra não conclusiva)' : 'amostra ' + p.confianca)); c.append(h);
      c.append(el('p', null, p.texto));
      const d = el('div', 'igl-pd');
      [['Frequência', `${p.frequencia} round(s)`], ['Impacto estimado', String(p.impacto).replace('.', ',')], ['Recorrência', `${p.recorrencia} partida(s)`], ['Facilidade de correção', p.facilidade]]
        .forEach(([a, b]) => { const x = el('span'); x.append(el('i', null, a), el('b', null, b)); d.append(x); });
      c.append(d);
      const b = el('button', 'igl-ev forte', 'Ver evidências'); b.type = 'button'; b.onclick = () => abreEvid(p.titulo, p.evidencias, (porChave(p.metrica) || {}).metodo); c.append(b);
      pr.append(c);
    });
    col2.append(pf, pr,
      bloco('Pós-plant, economia e trades', g(['posplant', 'retake', 'pistol', 'antieco', 'tat_trocadas', 'tat_apoio'])));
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
          bt.title = `${a}x${b}: ${c.n} round(s), ${c.v} vitória(s). Surgiu em média aos ${c.t_medio} s do round.` + (c.n_inicio ? ` Inclui ${c.n_inicio} round(s) que já começaram ${a}x${b} (saída ou ausência de jogador; ${c.v_inicio} vitória[s]).` : '');
          if (c.n_inicio) bt.append(el('i', 'igl-ini', `${c.n_inicio} desde o início`));
          bt.onclick = (ev) => { ev.stopPropagation(); menuCelula(bt, a, b, c); };
          bt.setAttribute('aria-haspopup', 'menu');
        }
        if (a === b) bt.classList.add('diag');
        grade.append(bt);
      }
    }
    w.append(grade, bloco('Conversão e recuperação', D.indicadores));
    return w;
  }

  // ---------- matriz × Academy: cada célula vira estudo ou treino ----------
  function menuCelula(bt, a, b, c) {
    document.querySelectorAll('.igl-cm').forEach((x) => x.remove());
    const m = el('div', 'igl-cm'); m.setAttribute('role', 'menu'); m.setAttribute('aria-label', `Situação ${a}x${b}`);
    const ev = c.evidencias || [];
    const conq = ev.filter((e) => !e.inicio), ini = ev.filter((e) => e.inicio);
    m.append(el('b', 'igl-cmt', `${a}x${b} · ${c.n} round(s)`));
    m.append(el('p', 'igl-cmn', `Conquistado durante o round: ${c.n - (c.n_inicio || 0)} · desde o início: ${c.n_inicio || 0}`));
    const it = (t, fn, d) => { const x = el('button', 'igl-cmi', t); x.type = 'button'; x.setAttribute('role', 'menuitem'); if (d) x.title = d; x.onclick = (e2) => { e2.stopPropagation(); m.remove(); fn(); }; m.append(x); return x; };
    const met = 'Rounds em que o estado apareceu (primeira vez no round).';
    it('Ver rounds', () => abreEvid(`${a}x${b}`, ev, met));
    it('Ver vitórias', () => abreEvid(`${a}x${b} · vitórias`, ev.filter((e) => e.ganhou), met));
    it('Ver derrotas', () => abreEvid(`${a}x${b} · derrotas`, ev.filter((e) => e.ganhou === false), met));
    it('Comparar rounds', () => comparaCelula(a, b, ev));
    if (ini.length) it('Ver só os que começaram assim', () => abreEvid(`${a}x${b} · desde o início`, ini, 'Rounds que já começaram com esta situação (saída ou ausência de jogador).'));
    m.append(el('span', 'igl-cms', 'Treino cego (o resultado só aparece depois da resposta)'));
    const treina = (origem) => { if (window.IGLCentral) window.IGLCentral.irPara('academy'); setTimeout(() => window.IGLAcademy && window.IGLAcademy.iniciarSituacao(`${a}x${b}`, origem), 80); };
    if (conq.length) it('Criar treinamento: conquistado no round', () => treina('conquistada'), 'Momentos depois que a situação surgiu por abates no round');
    if (ini.length) it('Criar treinamento: desde o início', () => treina('inicial'), 'Rounds que começaram nesta situação');
    if (conq.length && ini.length) it('Criar treinamento: os dois', () => treina(''));
    it('Estudar situações semelhantes', () => { if (window.IGLCentral) window.IGLCentral.irPara('academy'); setTimeout(() => window.IGLAcademy && window.IGLAcademy.iniciarSituacao('', '', a > b ? 'vantagens' : a < b ? 'desvantagens' : 'decisao_rapida'), 80); },
      a > b ? 'Treino com outras situações de vantagem numérica' : a < b ? 'Treino com outras situações de desvantagem numérica' : 'Treino com situações de igualdade e outras');
    it('Adicionar aos favoritos', () => {
      let L = []; try { L = JSON.parse(localStorage.getItem('igl.situacoes.fav') || '[]'); } catch (e) { L = []; }
      if (!L.some((x) => x.situacao === `${a}x${b}`)) L.unshift({ situacao: `${a}x${b}`, origem: '' });
      try { localStorage.setItem('igl.situacoes.fav', JSON.stringify(L.slice(0, 20))); } catch (e) { /* */ }
    });
    m.append(el('p', 'igl-cmn', 'Pista inevitável: a taxa de vitória da célula sugere o desfecho provável em situações extremas.'));
    document.body.append(m);
    const r = bt.getBoundingClientRect(); const W = Math.min(280, window.innerWidth - 16); m.style.width = W + 'px';
    m.style.left = Math.max(8, Math.min(window.innerWidth - W - 8, r.left)) + 'px';
    const h = Math.min(m.offsetHeight, window.innerHeight - 16);
    let top = r.bottom + 6 + h > window.innerHeight ? r.top - h - 6 : r.bottom + 6; top = Math.max(8, Math.min(window.innerHeight - h - 8, top));
    m.style.top = top + 'px';
    m.querySelector('.igl-cmi').focus();
    const fecha = (e) => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', fecha, true); } };
    setTimeout(() => document.addEventListener('click', fecha, true), 0);
    m.addEventListener('keydown', (e) => { if (e.key === 'Escape') { m.remove(); bt.focus(); } });
  }
  function comparaCelula(a, b, ev) {
    const g = abreGaveta(`${a}x${b} · vitórias × derrotas`);
    const cols = el('div', 'igl-cmp');
    [['Vitórias', ev.filter((e) => e.ganhou)], ['Derrotas', ev.filter((e) => e.ganhou === false)]].forEach(([t, xs]) => {
      const c = el('div'); const ts = xs.map((e) => e.t || 0);
      c.append(el('h3', null, `${t} (${xs.length})`), el('p', 'igl-nota', xs.length ? `Surgiu em média aos ${mm(ts.reduce((s1, x) => s1 + x, 0) / ts.length)} do relógio.` : 'Nenhum round.'));
      xs.slice().reverse().forEach((e) => {
        const p = D.partidas.find((x) => x.partida === e.partida);
        const it = el('div', 'igl-gi'); it.append(el('span', 'igl-gk', `${p ? p.mapa + ' ' + p.data : '#' + e.partida} · R${e.r}`), el('span', 'igl-gtx', e.inicio ? 'desde o início' : `aos ${mm(e.t || 0)}`));
        const bt = el('button', 'igl-ab', 'Abrir'); bt.type = 'button'; bt.onclick = () => { if (window.abMostrar) window.abMostrar('replay'); setTimeout(() => window.rpIrPara && window.rpIrPara(e.r, Math.max(0, (e.t || 0) - 5), e.partida, true), 60); };
        it.append(bt); c.append(it);
      });
      cols.append(c);
    });
    g.append(cols);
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
  const mm = (t) => { const s = Math.max(0, Math.ceil(+(115 - t).toFixed(6))); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function tabelaGrupos(titulo, G, nota) {
    const s = el('section', 'igl-bl'); s.append(el('h3', null, titulo)); if (nota) s.append(el('p', 'igl-nota', nota));
    const t = el('div', 'igl-tab');
    if (!G.length) t.append(el('p', 'igl-nota', 'Sem casos neste recorte.'));
    G.forEach((g) => {
      const am = el('span', 'igl-ma' + (g.n < 5 ? ' pouco' : ''), `${g.v} de ${g.n}`); if (g.n < 5) am.title = 'Amostra pequena: não tire conclusão deste grupo sozinho.';
      const r = el('div', 'igl-m'); r.append(el('span', 'igl-mn', g.grupo), el('b', 'igl-mv', g.taxa.toLocaleString('pt-BR') + '%'), am, selo('CALCULADO'), el('span', 'igl-cf ' + (g.n < 5 ? 'baixa' : g.n < 15 ? 'moderada' : 'alta'), g.n < 5 ? 'amostra pequena' : ''), el('span'));
      const b = el('button', 'igl-ev', 'Ver rounds'); b.type = 'button'; b.onclick = () => abreEvid(titulo + ' · ' + g.grupo, g.evidencias); r.replaceChild(b, r.lastChild);
      t.append(r);
    });
    s.append(t); return s;
  }
  function telaPosplant() {
    const P = D.posplant; const w = el('div', 'igl-pp');
    const a = el('div', 'igl-col'), b = el('div', 'igl-col');
    a.append(bloco('Pós-plant e retake', P.metricas, P.criterio + ' Quando a intenção não aparece na demo, o round fica como inconclusivo — nunca como retake fracassado.'));
    const cl = el('section', 'igl-bl'); cl.append(el('h3', null, 'Como terminaram os rounds com plant adversário'));
    const t = el('div', 'igl-tab');
    P.classes.forEach((c) => {
      const r = el('div', 'igl-m'); r.append(el('span', 'igl-mn', c.nome), el('b', 'igl-mv', String(c.n)), el('span', 'igl-ma', c.n ? `${c.v} vencido(s)` : ''), selo(c.classe === 'abandonado' ? 'INFERIDO' : 'CALCULADO'), el('span', 'igl-cf'), el('span'));
      if (c.n) { const bt = el('button', 'igl-ev', 'Ver rounds'); bt.type = 'button'; bt.onclick = () => abreEvid(c.nome, c.evidencias, P.criterio); r.append(bt); } else r.append(el('span'));
      t.append(r);
    });
    cl.append(t); a.append(cl);
    a.append(tabelaGrupos('Pós-plant por bombsite', P.por_site, 'Bombsite pela posição do plant no radar.'), tabelaGrupos('Pós-plant pela situação no plant', P.por_estado, 'Vivos (seu time x adversário) no instante do plant.'));
    b.append(tabelaGrupos('Retake por bombsite', P.retake_por_site), tabelaGrupos('Retake pela situação no plant', P.retake_por_estado, 'Vivos (seu time CT x adversário TR) no instante do plant.'), tabelaGrupos('Retake em vantagem, igualdade ou desvantagem', P.retake_por_numero));
    w.append(a, b); return w;
  }

  function miniTabela(cab, linhas) {
    const t = el('table', 'igl-tt'); const h = el('tr'); cab.forEach((c) => h.append(el('th', null, c))); t.append(h);
    linhas.forEach((l) => { const r = el('tr'); l.forEach((c) => { const td = el('td'); if (c instanceof Node) td.append(c); else td.textContent = c == null ? '—' : String(c); r.append(td); }); t.append(r); });
    return t;
  }

  function telaEconomia() {
    const M = D.matriz_economica; const w = el('div', 'igl-pp');
    const a = el('div', 'igl-col'), b = el('div', 'igl-col');
    const s = el('section', 'igl-bl'); s.append(el('h3', null, 'Matriz econômica'));
    s.append(el('p', 'igl-nota', `Linha = compra do seu time; coluna = do adversário. Classificação única do programa sobre o equipamento e o caixa lidos do jogo: eco abaixo de ${M.limites.eco}, full a partir de ${M.limites.full} (média por jogador); entre os dois, force quando sobrou menos de ${M.limites.caixa_force} em caixa, senão half buy. ${M.observados} de ${M.total} rounds com a compra observada dos dois lados.`));
    const g = el('div', 'igl-grade eco'); g.style.gridTemplateColumns = `96px repeat(${M.ordem.length}, minmax(64px, 1fr))`;
    g.append(el('span', 'igl-gc cab', 'seu × adv'));
    M.ordem.forEach((o) => g.append(el('span', 'igl-gc cab', M.rotulos[o])));
    M.ordem.forEach((a1) => {
      g.append(el('span', 'igl-gc cab', M.rotulos[a1]));
      M.ordem.forEach((b1) => {
        const c = M.celulas.find((x) => x.meu === a1 && x.adv === b1); const bt = el('button', 'igl-gc'); bt.type = 'button';
        if (!c || !c.n) { bt.classList.add('vazio'); bt.textContent = '—'; bt.disabled = true; }
        else {
          const h = c.taxa >= 50 ? 130 : 0; bt.style.background = `hsla(${h},55%,40%,${Math.min(0.85, 0.15 + Math.abs(c.taxa - 50) / 60)})`;
          bt.append(el('b', null, Math.round(c.taxa) + '%'), el('small', null, `${c.v}/${c.n}`));
          bt.title = `${M.rotulos[a1]} x ${M.rotulos[b1]}: ${c.n} round(s), ${c.v} vitória(s). IC 95% ${Math.round(c.ic[0])}–${Math.round(c.ic[1])}%.`;
          bt.onclick = () => abreEvid(`${M.rotulos[a1]} x ${M.rotulos[b1]}`, c.evidencias);
        }
        g.append(bt);
      });
    });
    s.append(g);
    s.append(el('p', 'igl-nota', `Diferença média de equipamento (seu − adversário): ${M.dif_vencidos == null ? '—' : M.dif_vencidos} nos rounds vencidos (n=${M.n_dif_vencidos}) e ${M.dif_perdidos == null ? '—' : M.dif_perdidos} nos perdidos (n=${M.n_dif_perdidos}).`));
    a.append(s, bloco('Conversões por compra', D.economia));
    const au = el('section', 'igl-bl'); au.append(el('h3', null, 'De onde vem cada valor econômico'));
    au.append(miniTabela(['Item', 'Origem', 'Fonte e limitação'], D.auditoria_economica.map((x) => [x.item, selo(x.origem), x.fonte])));
    b.append(au); w.append(a, b); return w;
  }

  function telaTrades() {
    const T = D.trades; const w = el('div', 'igl-pp');
    const a = el('div', 'igl-col'), b = el('div', 'igl-col');
    const TT = T.taticas || { metricas: [], categorias: [] };
    a.append(bloco('Trocas: leitura tática (o que a fonte comprova)', TT.metricas, `O que a demo comprova, morte a morte. Só as mortes com a troca conhecida (houve ou não houve) entram na base: vingada sem par, troca desconhecida e não se aplica ficam fora, e a falta de informação no registro nunca conta contra o jogador. Apoio tático é só a troca feita por colega vivo; as trocas póstumas contam no placar, mas não são apoio, e no apoio a base tem só as trocas com a autoria conhecida.`));
    if (TT.categorias.length) {
      const c = el('section', 'igl-bl'); c.append(el('h3', null, `Mortes do seu time por categoria (${TT.mortes})`));
      const tb = miniTabela(['Categoria', 'Mortes', ''], TT.categorias.map((x) => {
        let bt = '';
        if (x.n) { bt = el('button', 'igl-ev', 'Ver evidências'); bt.type = 'button'; bt.onclick = () => abreEvid(x.nome, x.evidencias); }
        return [x.nome, x.n, bt];
      }));
      c.append(tb, el('p', 'igl-nota', `Base das taxas táticas: ${TT.base} morte(s) com a troca conhecida (no apoio de colega vivo, ${TT.base_apoio != null ? TT.base_apoio : TT.base}, só com a autoria conhecida). Abates do seu time: ${TT.abates.total}, dos quais ${TT.abates.comprovadas} trade kill(s) comprovada(s)${TT.abates.sem_vitima_identificada ? ` (${TT.abates.sem_vitima_identificada} sem dizer qual morte de colega cada um trocou)` : ''}${TT.abates.desconhecidas ? `; ${TT.abates.desconhecidas} com a troca desconhecida, fora da taxa` : ''}.`));
      a.append(c);
    }
    a.append(bloco('Trocas: indicadores históricos (regra estatística do placar)', T.metricas, `A regra estatística do placar, pela ordem da lista de eliminações: é a mesma do Placar e das referências anteriores, e inclui as trocas póstumas. Janela estatística: ${String(T.janela).replace('.', ',')} s, fixa e a mesma em todas as telas. A janela das Configurações do IGL só muda o estudo de sensibilidade abaixo. Trade kill e trade death são contados separadamente: cada troca liga exatamente uma eliminação a uma morte.`));
    const d = el('section', 'igl-bl'); d.append(el('h3', null, 'Tempo entre a morte e a troca'));
    const mx = Math.max(1, ...T.distribuicao.map((x) => x.n)); const L = el('div', 'igl-barras');
    T.distribuicao.forEach((x) => { const r = el('div'); const bar = el('i'); bar.style.width = (100 * x.n / mx) + '%'; r.append(el('span', null, x.rotulo), el('span', 'igl-bar', null), el('b', null, String(x.n))); r.children[1].append(bar); L.append(r); });
    d.append(L, el('p', 'igl-nota', 'Trade kills do seu time por faixa (regra do placar). Abra as evidências em "Trade kills" para ver as duas pontas de cada troca no Replay.'));
    a.append(d);
    const i = el('section', 'igl-bl'); i.append(el('h3', null, 'Estudo de sensibilidade da janela de troca'));
    i.append(el('p', 'igl-nota', 'As mesmas mortes reclassificadas com cada janela, só para estudo: os indicadores acima usam sempre a janela estatística de 5 s (●). A linha ◀ é a configurada no IGL.'));
    const tb = miniTabela(['Janela', 'Trade deaths', '% das mortes', 'Trade kills', '% das eliminações'], T.impacto.map((x) => [`${String(x.janela).replace('.', ',')} s${x.estatistica ? ' ●' : ''}${x.configurada ? ' ◀' : ''}`, `${x.trade_deaths} de ${x.mortes}`, pc(x.pct_deaths), `${x.trade_kills} de ${x.kills}`, pc(x.pct_kills)]));
    i.append(tb); b.append(i);
    const ex = el('section', 'igl-bl'); ex.append(el('h3', null, 'Fora da conta'));
    const nomes = { suicidio: 'Suicídio ou morte pelo mundo', team_kill: 'Team kill', desconhecido: 'Jogador desconhecido ou ambíguo' };
    const lin = Object.entries(T.excluidas).map(([k, n]) => [nomes[k] || k, n]);
    lin.push(['Mortes vingadas sem par pela regra do placar (o abate do matador foi contado para outra morte, mais recente)', T.vingadas_sem_par]);
    ex.append(miniTabela(['Caso', 'Mortes'], lin)); b.append(ex);
    w.append(a, b); return w;
  }

  function telaVantagens() {
    const V = D.vantagens; const w = el('div', 'igl-num');
    const top = el('div', 'igl-sub');
    top.append(sel('Separar por', 'quebra', [['', 'Sem separação']].concat(V.quebras.map((q) => [q.chave, q.nome])), 'Mostra numerador e denominador de cada indicador por grupo'));
    top.append(el('p', 'igl-nota', 'Cada indicador conta o round uma vez, no instante em que a situação apareceu pela primeira vez. A situação é registrada quando acontece, sem olhar o resultado (sem viés de retrospecto).'));
    w.append(top);
    const s = bloco('Vantagens e desvantagens', V.indicadores);
    if (V.quebra) {
      const q = el('section', 'igl-bl'); q.append(el('h3', null, 'Por ' + (V.quebras.find((x) => x.chave === V.quebra) || {}).nome));
      const grupos = [...new Set(V.indicadores.flatMap((m) => (m.quebra || []).map((g) => g.grupo)))];
      q.append(miniTabela(['Indicador'].concat(grupos), V.indicadores.map((m) => [m.nome].concat(grupos.map((g) => { const x = (m.quebra || []).find((y) => y.grupo === g); return x ? `${pc(x.taxa)} (${x.num}/${x.den})` : '—'; })))));
      w.append(s, q);
    } else w.append(s);
    w.append(bloco('Tempos', V.tempos));
    const dd = el('section', 'igl-bl'); dd.append(el('h3', null, 'Maior vantagem e maior desvantagem por round'));
    const tx = (xs) => xs.map((x) => `${x.d > 0 ? '+' : ''}${x.d}: ${x.n}`).join(' · ');
    dd.append(el('p', 'igl-nota', 'Maior vantagem (rounds): ' + tx(V.maior_vantagem)), el('p', 'igl-nota', 'Maior desvantagem (rounds): ' + tx(V.maior_desvantagem)),
      el('p', 'igl-nota', 'Situação inicial: ' + V.inicial.map((x) => `${x.estado} em ${x.n} round(s)`).join(' · ')));
    w.append(dd); return w;
  }

  function telaQualidade() {
    const w = el('div', 'igl-tempo');
    const s = el('section', 'igl-bl'); s.append(el('h3', null, 'Qualidade dos dados por partida'));
    s.append(el('p', 'igl-nota', 'Os eventos gravados trazem o nome do jogador; o elenco da partida (lido da demo por SteamID64) liga nome a jogador. Nome repetido com SteamIDs diferentes fica ambíguo e não é associado a ninguém. Entre partidas, o jogador é sempre o SteamID64.'));
    s.append(miniTabela(['Partida', 'Rounds', 'Mortes identificadas', 'Compra observada', 'Pós-plant com posições', 'Ambíguos', 'Sem SteamID64', 'Avisos'],
      D.qualidade.map((q) => [`${q.mapa} ${q.data} (#${q.partida})`, q.rounds, q.cobertura ? `${q.cobertura.vitima_identificada}/${q.cobertura.mortes} (${pc(q.cobertura.pct)})` : '—',
        `${q.compra_observada}/${q.rounds}`, `${q.pp_cobertos}/${q.plants}`, q.ambiguos.join(', ') || '—', q.bots.join(', ') || '—', q.avisos.join(' · ') || '—'])));
    w.append(s);
    const n = el('section', 'igl-bl'); n.append(el('h3', null, 'Como ler a confiança'));
    [['Qualidade do dado', 'a origem (observado, calculado, inferido) e a cobertura: o dado existe e veio de onde?'],
      ['Quantidade de observações', 'numerador e denominador; "amostra baixa/moderada/alta" pelo limite configurado.'],
      ['Incerteza estatística', 'intervalo de 95% (Wilson). Rounds da mesma partida não são independentes, então a incerteza real é maior.'],
      ['Confiança na interpretação', 'só em leituras inferidas (save, retake tentado): mede quanto a regra pode errar a intenção.']]
      .forEach(([a, b]) => { const p = el('p', 'igl-nota'); p.append(el('b', null, a + ': '), document.createTextNode(b)); n.append(p); });
    w.append(n); return w;
  }

  function telaConfig() {
    const w = el('div', 'igl-tempo');
    const s = el('section', 'igl-bl'); s.append(el('h3', null, 'Configurações do IGL'));
    s.append(el('p', 'igl-nota', 'Valem para a Central Estratégica e para as outras telas que usam os mesmos indicadores (trocas e compras). A janela de troca daqui só muda o estudo de sensibilidade de trades (os indicadores usam a janela estatística fixa de 5 s). Mudar os critérios de retake ou os limites de compra recalcula só o modelo das partidas; metas e fases mudam só a leitura.'));
    const f = el('div', 'igl-form'); s.append(f); w.append(s);
    const msg = el('p', 'igl-nota'); s.append(msg);
    f.append(el('p', 'igl-nota', 'Carregando…'));
    fetch('/api/igl/config').then((r) => r.json()).then((j) => {
      const C = j.config; f.replaceChildren();
      const campo = (rot, val, tipo, onv, dica) => { const l = el('label', 'igl-f'); l.append(el('span', null, rot)); const i = el('input'); i.type = tipo || 'number'; i.value = val == null ? '' : val; i.step = 'any'; if (dica) i.title = dica; i.onchange = () => onv(i.value); l.append(i); return l; };
      const grupo = (t) => { const g = el('fieldset', 'igl-fs'); g.append(el('legend', null, t)); f.append(g); return g; };
      const g1 = grupo('Trocas');
      const js = el('label', 'igl-f'); js.append(el('span', null, 'Janela do estudo de sensibilidade')); const sj = el('select');
      [1, 2, 3, 4, 5, 6, 7].forEach((n) => { const o = el('option', null, n + ' s'); o.value = n; sj.append(o); }); const op = el('option', null, 'Personalizada'); op.value = 'p'; sj.append(op);
      const ij = el('input'); ij.type = 'number'; ij.step = '0.1'; ij.min = '0.5'; ij.max = '15'; ij.value = C.janela_troca;
      sj.value = [1, 2, 3, 4, 5, 6, 7].includes(+C.janela_troca) ? String(+C.janela_troca) : 'p'; ij.hidden = sj.value !== 'p';
      sj.onchange = () => { ij.hidden = sj.value !== 'p'; if (sj.value !== 'p') C.janela_troca = +sj.value; }; ij.onchange = () => { C.janela_troca = +ij.value; };
      js.append(sj, ij); g1.append(js);
      const g2 = grupo('Objetivos experimentais (%)');
      [['c5x4', 'Conversão 5x4'], ['c5x3', 'Conversão 5x3'], ['posplant', 'Pós-plant'], ['retake', 'Recuperação após plant'], ['retake_tentado', 'Retakes tentados'], ['antieco', 'Anti-eco'], ['por_tempo', 'Perdidos por tempo (até)']]
        .forEach(([k, t]) => g2.append(campo(t, C.metas[k], 'number', (v) => { C.metas[k] = v === '' ? null : +v; }, 'Vazio = sem objetivo')));
      const g3 = grupo('Amostra e confiança');
      g3.append(campo('Amostra mínima', C.amostra_minima, 'number', (v) => { C.amostra_minima = +v; }), campo('Amostra alta = mínimo ×', C.confianca_alta_multiplo, 'number', (v) => { C.confianca_alta_multiplo = +v; }));
      const g4 = grupo('Retake (critérios de tentativa)');
      g4.append(campo('Raio de tentativa (m)', C.retake.raio_tentativa_m, 'number', (v) => { C.retake.raio_tentativa_m = +v; }, 'CT vivo a até esta distância da bomba depois do plant = tentou'),
        campo('Distância de save (m)', C.retake.raio_save_m, 'number', (v) => { C.retake.raio_save_m = +v; }, 'CT vivo no fim, mais longe que isso, sem dano = abandonou'));
      const chk = (rot, k) => { const l = el('label', 'igl-chk'); const i = el('input'); i.type = 'checkbox'; i.checked = !!C.retake[k]; i.onchange = () => { C.retake[k] = i.checked; }; l.append(i, document.createTextNode(' ' + rot)); return l; };
      g4.append(chk('Dano em TR depois do plant conta como tentativa', 'usar_dano'), chk('Aproximação da bomba conta como tentativa', 'usar_aproximacao'));
      const g5 = grupo('Classificação de compra (média por jogador)');
      g5.append(campo('Eco abaixo de', C.economia.eco, 'number', (v) => { C.economia.eco = +v; }), campo('Full a partir de', C.economia.full, 'number', (v) => { C.economia.full = +v; }),
        campo('Force se caixa abaixo de', C.economia.caixa_force, 'number', (v) => { C.economia.caixa_force = +v; }));
      const g6 = grupo('Fases do round (segundos desde o fim do freeze)');
      C.fases.forEach((fz, i) => { const l = el('div', 'igl-fz'); l.append(campo('Nome', fz[0], 'text', (v) => { C.fases[i][0] = v; }), campo('De', fz[1], 'number', (v) => { C.fases[i][1] = +v; }), campo('Até', fz[2], 'number', (v) => { C.fases[i][2] = +v; })); g6.append(l); });
      const g7 = grupo('Jogador, equipe e mapas');
      g7.append(campo('Jogador principal (SteamID64)', C.jogador_principal, 'text', (v) => { C.jogador_principal = v.trim(); }),
        campo('Equipe principal (SteamID64, separados por vírgula)', C.equipe_principal.join(', '), 'text', (v) => { C.equipe_principal = v.split(',').map((x) => x.trim()).filter(Boolean); }),
        campo('Mapas favoritos (separados por vírgula)', C.mapas_favoritos.join(', '), 'text', (v) => { C.mapas_favoritos = v.split(',').map((x) => x.trim()).filter(Boolean); }));
      const g8 = grupo('Nomenclatura de posições (apelidos)');
      g8.append(el('p', 'igl-nota', 'Uma linha por região: nome que você usa = outros nomes da mesma região, separados por "/". Ex.: Janela = Window. Os nomes personalizados que você já definiu no programa não são alterados.'));
      const ta = el('textarea', 'igl-ta'); ta.rows = 6; ta.value = Object.entries(C.aliases_posicoes || {}).map(([k, v]) => `${k} = ${[].concat(v).join(' / ')}`).join('\n');
      ta.onchange = () => { const o = {}; ta.value.split('\n').forEach((l) => { const [k, v] = l.split('='); if (k && k.trim()) o[k.trim()] = (v || '').split('/').map((x) => x.trim()).filter(Boolean); }); C.aliases_posicoes = o; };
      g8.append(ta);
      const bs = el('div', 'igl-acoes');
      const sv = el('button', 'igl-ev forte', 'Salvar'); sv.type = 'button';
      sv.onclick = () => fetch('/api/igl/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(C) }).then((r) => r.json()).then((x) => {
        msg.textContent = x.erro ? x.erro : (x.mudou.length ? `Salvo. Mudou: ${x.mudou.join(', ')}. ${x.recalcula_modelo ? 'O modelo das partidas será recalculado.' : 'Só a leitura muda.'}` : 'Nada mudou.');
        D = null; carrega();
      });
      const rs = el('button', 'igl-ev', 'Restaurar padrão'); rs.type = 'button';
      rs.onclick = () => { if (!confirm('Voltar todas as configurações do IGL ao padrão? A configuração atual fica guardada como igl_config.anterior.json.')) return; fetch('/api/igl/config/restaurar', { method: 'POST', body: '{}' }).then(() => { msg.textContent = 'Configurações restauradas.'; D = null; carrega(); }); };
      bs.append(sv, rs); f.append(bs);
    });
    return w;
  }
  function telaStatus() {
    const w = el('div', 'igl-st');
    const F = [
      ['Fase 1 — Auditoria e infraestrutura', 'concluída', 'Navegação, modelo de round, confiabilidade, cache por partida, API /api/igl e documentação em docs/IGL_*.md.'],
      ['Fase 2 — Análises fundamentais', 'concluída', 'Situações numéricas, conversão e recuperação, tempo dos rounds, pós-plant e retake, economia, trades e visão geral com prioridades.'],
      ['Fase 2.5 — Confiabilidade e aprofundamento estatístico', 'concluída', 'Motor estatístico único (troca, compra, estados numéricos) usado por IGL, Debrief e Estudar; identidade por SteamID64 com nomes ambíguos isolados; presença por round (saídas e reconexões); janela de troca configurável com distribuição e impacto; vantagens aprofundadas com quebras; retake tentado, abandonado e inconclusivo; matriz econômica; intervalo de Wilson; configurações do IGL; validação independente com as partidas reais.'],
      ['Fase 3 — Playbook e presets', 'concluída', 'Biblioteca (criar, editar, duplicar, variação, excluir/recuperar, favoritos, tags, versões, exportar/importar), modelos gerais e playbook inicial da Mirage, editor tático no radar (5 jogadores, trajetórias, setas, regiões, textos, utilitárias, etapas com relógio e animação, andares), responsabilidades, rounds × estratégias com estatísticas, planejamento × execução e funções dos jogadores. Integração com a aba Execs: pendente.'],
      ['Fase 4 — Inteligência tática', 'em andamento', 'Feito: regiões táticas com editor, controle de mapa, mapas de calor, padrões do adversário, previsibilidade, ritmo. Pendente: altura (Z), tick e SteamID nas demos novas, linha de visão, regiões de Overpass e Train, mid-round calling.'],
      ['IGL Academy (seção 34)', 'em andamento', 'Disponível: decisão rápida, análise profunda, round completo, revisão das suas partidas, memória tática e leitura de mapa, revisão espaçada, reflexão e evolução, modo imersivo, treino a partir da matriz. No roteiro: desafio profissional, simulação competitiva, treinamento econômico dedicado, avaliação validada (rubrica) e calibração da confiança.'],
      ['Fase 5 — Desenvolvimento do IGL e IGL Academy', 'preparada', 'Snapshots sem informação futura (espectador, time, jogador), checkpoints de decisão, antes/depois de um evento e exercícios ligados a demos já existem na API (/api/igl/snapshot). Simulador, avaliação, rating, treino adaptativo e as demais 15 subseções da seção 34 continuam planejados no roadmap.'],
      ['Fase 6 — Assistente', 'pendente', 'IGL Coach sobre os dados calculados, com evidências clicáveis e relatórios.'],
      ['Fase 7 — Refinamento', 'pendente', 'Testes no Windows instalado, desempenho e documentação final.'],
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
    if (!D.partidas.length && !['status', 'config', 'playbook'].includes(pref.aba) && !pref.aba.startsWith('mapa_') && !pref.aba.startsWith('academy')) { area.append(el('p', 'igl-nota', 'Nenhuma partida neste recorte. Mude os filtros acima.')); return; }
    const T = { visao: telaVisao, numeros: telaNumeros, vantagens: telaVantagens, tempo: telaTempo, posplant: telaPosplant, economia: telaEconomia, trades: telaTrades,
      qualidade: telaQualidade, config: telaConfig, status: telaStatus };
    if ((pref.aba === 'playbook' || pref.aba === 'funcoes') && window.IGLPlaybook) { area.append(window.IGLPlaybook.tela(pref.aba, api)); return; }
    if (pref.aba.startsWith('mapa_') && window.IGLMapa) { area.append(window.IGLMapa.tela(pref.aba, api)); return; }
    if (pref.aba.startsWith('academy') && window.IGLAcademy) { area.append(window.IGLAcademy.tela(pref.aba, api)); return; }
    area.append((T[pref.aba] || telaVisao)());
  }

  // peças compartilhadas com o Playbook (web/igl_playbook.js)
  const api = { el, sel, selo, bloco, miniTabela, abreEvid, abreGaveta, linhaMetrica, pc, dados: () => D, recarrega: () => carrega(), redesenha: () => desenha(), pref, salva, irPara: (aba) => { pref.aba = aba; salva(); montaNav(); desenha(); } };
  window.IGLCentral = api;

  montaFiltros(); montaNav();
  let primeira = true;
  const ab = window.abMostrar;
  if (ab) window.abMostrar = function (a) { const r = ab.apply(this, arguments); if (a === 'igl') carrega(); if (a !== 'igl') gaveta.hidden = true; return r; };
  if (document.querySelector('[data-aba="igl"]:not([hidden])')) { primeira = false; carrega(); }
})();
