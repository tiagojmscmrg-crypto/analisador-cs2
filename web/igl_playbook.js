/* IGL — Playbook (Fase 3): biblioteca de estratégias, editor tático no radar, rounds × estratégia, plano × execução
   e funções dos jogadores. Dados em /api/igl/playbook*; desenho no mesmo radar e nas mesmas coordenadas do Replay. */
(function () {
  'use strict';
  const S = { lista: null, sub: 'biblioteca', ed: null, sujo: false, etapa: 0, ferr: 'mover', util: 'smoke', andar: 'superior',
    vis: { slot: 0, plan: true, reais: true, dif: true, todos: false, funcao: '' }, exec: null, rounds: null, funcoes: null, equipe: [],
    f: { mapa: '', lado: '', cat: '', dif: '', compra: '', busca: '', fav: false, tag: '', origem: '' } };
  let C = null; let raizTela = null;
  const CORES = ['#E6DF45', '#4FB3FF', '#7FD26B', '#F39C34', '#C3A6F2'];
  const UTIL = { smoke: ['Smoke', '#B8C0C8'], flash: ['Flash', '#F5F1A0'], molotov: ['Molotov', '#F07A3A'], he: ['HE', '#E8505B'] };
  const ORIG_ROT = { oficial: 'Oficial', sugerida: 'Modelo', observada: 'Observada', importada: 'Importada', treino: 'Em treino', aprovada: 'Aprovada' };
  const COMPRAS = [['', '—'], ['qualquer', 'Qualquer'], ['pistol', 'Pistol'], ['eco', 'Eco'], ['semi', 'Half buy'], ['force', 'Force buy'], ['full', 'Full buy']];
  const DIFS = [['', '—'], ['fácil', 'Fácil'], ['média', 'Média'], ['difícil', 'Difícil']];
  const RITMOS = [['', '—'], ['lento', 'Lento'], ['médio', 'Médio'], ['rápido', 'Rápido']];
  const FTR = ['IGL', 'Entry Fragger', 'Second Entry', 'Trader', 'Support', 'Lurker', 'AWPer', 'Rifler', 'Flex', 'Secondary Caller'];
  const FCT = ['Anchor A', 'Anchor B', 'Rotator', 'Support Rotator', 'AWPer', 'Flex', 'Secondary Caller'];
  const mm = (t) => { const s = Math.max(0, Math.ceil(+(115 - t).toFixed(6))); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const post = (rota, corpo) => fetch('/api/igl/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) }).then((r) => r.json());
  const get = (rota, q) => fetch('/api/igl/' + rota + (q ? '?' + new URLSearchParams(q).toString() : '')).then((r) => r.json());
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const svgEl = (t, at) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in at || {}) e.setAttribute(k, at[k]); return e; };
  const btn = (txt, cls, fn, dica) => { const b = el('button', 'pb-b ' + (cls || ''), txt); b.type = 'button'; b.onclick = fn; if (dica) b.title = dica; return b; };
  function campoSel(rot, val, ops, onv) { const l = el('label', 'igl-f'); l.append(el('span', null, rot)); const s = el('select'); ops.forEach(([v, t]) => { const o = el('option', null, t); o.value = v; s.append(o); }); s.value = val || ''; s.onchange = () => onv(s.value); l.append(s); return l; }
  function campoTx(rot, val, onv, area, ph) { const l = el('label', 'igl-f pb-tx' + (area ? ' area' : '')); l.append(el('span', null, rot)); const i = el(area ? 'textarea' : 'input'); if (!area) i.type = 'text'; i.value = val || ''; if (ph) i.placeholder = ph; i.oninput = () => onv(i.value); l.append(i); return l; }
  const radarDe = (mapa) => (S.lista && S.lista.mapas[mapa]) || ('de_' + String(mapa || '').toLowerCase());
  const lugar = (radar, x, y) => {
    const cs = (window.CS_CALLOUTS || {})[radar] || []; let m = null, d0 = 1e9;
    cs.forEach(([cx, cy, n]) => { const d = (cx - x) ** 2 + (cy - y) ** 2; if (d < d0) { d0 = d; m = n; } });
    return m ? (window.csNomeVis ? window.csNomeVis(radar, m) : m).replace('|', ' ') : '';
  };
  const marcaSujo = () => { S.sujo = true; const s = document.querySelector('.pb-sujo'); if (s) s.hidden = false; };

  // ---------------------------------------------------------------- carregamento
  function carrega(depois) {
    return get('playbook').then((j) => { S.lista = j; if (depois) depois(); else desenha(); });
  }
  function tela(aba, api) {
    C = api; raizTela = el('div', 'pb');
    if (aba === 'funcoes') { telaFuncoes(); return raizTela; }
    if (!S.lista) { raizTela.append(el('p', 'igl-nota', 'Carregando o Playbook…')); carrega(); } else desenha();
    return raizTela;
  }
  function desenha() {
    if (!raizTela) return; raizTela.replaceChildren();
    const abas = el('div', 'pb-abas');
    [['biblioteca', 'Biblioteca'], ['rounds', 'Rounds × estratégias']].forEach(([k, t]) => abas.append(btn(t, S.sub === k && !S.ed ? 'on' : '', () => { if (S.ed && S.sujo && !confirm('Sair sem salvar as alterações?')) return; S.ed = null; S.sujo = false; S.exec = null; S.sub = k; desenha(); })));
    if (S.ed) abas.append(el('span', 'pb-cam', '› ' + (S.ed.codigo ? S.ed.codigo + ' — ' : '') + (S.ed.nome || 'nova estratégia')));
    raizTela.append(abas);
    if (S.ed) return editor();
    if (S.sub === 'rounds') return telaRounds();
    biblioteca();
  }

  // ---------------------------------------------------------------- biblioteca
  function biblioteca() {
    const L = S.lista; const f = S.f;
    const bar = el('div', 'igl-filtros pb-fil');
    const mapas = [['', 'Todos os mapas']].concat(Object.keys(L.mapas).map((m) => [m, m]));
    const cats = [['', 'Todas']].concat([...new Set(L.estrategias.map((e) => e.categoria).filter(Boolean))].sort().map((c) => [c, c]));
    const tags = [['', 'Todas']].concat([...new Set(L.estrategias.flatMap((e) => e.tags))].sort().map((c) => [c, c]));
    bar.append(campoSel('Mapa', f.mapa, mapas, (v) => { f.mapa = v; desenha(); }), campoSel('Lado', f.lado, [['', 'CT e TR'], ['TR', 'TR'], ['CT', 'CT']], (v) => { f.lado = v; desenha(); }),
      campoSel('Categoria', f.cat, cats, (v) => { f.cat = v; desenha(); }), campoSel('Dificuldade', f.dif, [['', 'Todas']].concat(DIFS.slice(1)), (v) => { f.dif = v; desenha(); }),
      campoSel('Compra', f.compra, [['', 'Todas']].concat(COMPRAS.slice(1)), (v) => { f.compra = v; desenha(); }), campoSel('Tag', f.tag, tags, (v) => { f.tag = v; desenha(); }),
      campoSel('Origem', f.origem, [['', 'Todas']].concat(Object.entries(ORIG_ROT)), (v) => { f.origem = v; desenha(); }));
    const bu = campoTx('Pesquisar', f.busca, (v) => { f.busca = v; clearTimeout(bu._t); bu._t = setTimeout(desenha, 300); }); bar.append(bu);
    const fav = el('label', 'igl-chk pb-favf'); const fi = el('input'); fi.type = 'checkbox'; fi.checked = f.fav; fi.onchange = () => { f.fav = fi.checked; desenha(); }; fav.append(fi, document.createTextNode(' Só favoritas')); bar.append(fav);
    raizTela.append(bar);
    const acoes = el('div', 'igl-acoes pb-acoes');
    acoes.append(btn('+ Nova estratégia', 'forte', () => abreEditor(null)), btn('Modelos (presets)', '', abrePresets), btn('Importar', '', importar), btn('Exportar', '', exportar));
    if (L.excluidas.length) acoes.append(btn(`Excluídas (${L.excluidas.length})`, '', abreExcluidas));
    raizTela.append(acoes);
    const q = f.busca.trim().toLowerCase();
    let es = L.estrategias.filter((e) => (!f.mapa || e.mapa === f.mapa) && (!f.lado || e.lado === f.lado) && (!f.cat || e.categoria === f.cat) && (!f.dif || e.dificuldade === f.dif)
      && (!f.compra || e.compra === f.compra) && (!f.tag || e.tags.includes(f.tag)) && (!f.origem || e.tipo_origem === f.origem) && (!f.fav || e.favorito)
      && (!q || [e.codigo, e.nome, e.descricao, e.objetivo, e.categoria, e.tags.join(' ')].join(' ').toLowerCase().includes(q)));
    es = es.sort((a, b) => (b.favorito - a.favorito) || String(a.mapa).localeCompare(b.mapa) || String(a.lado).localeCompare(b.lado) || String(a.codigo).localeCompare(b.codigo, 'pt', { numeric: true }));
    if (!L.estrategias.length) {
      const v = el('div', 'igl-bl'); v.append(el('h3', null, 'Playbook vazio'), el('p', 'igl-nota', 'Comece criando uma estratégia ou use os modelos: o playbook inicial da Mirage (M01–M12 e MC01–MC08) e os modelos gerais (Default, Exec, Split, Retake…). Os modelos trazem só a estrutura; as posições você define com o seu time.'));
      v.append(btn('Ver modelos', 'forte', abrePresets)); raizTela.append(v); return;
    }
    if (!es.length) { raizTela.append(el('p', 'igl-nota', 'Nenhuma estratégia com esses filtros.')); return; }
    const grade = el('div', 'pb-grade');
    es.forEach((e) => {
      const st = L.estatisticas[e.id] || {}; const c = el('div', 'pb-card');
      const h = el('div', 'pb-ch'); h.append(el('b', 'pb-cod', e.codigo || '—'), el('span', 'pb-nome', e.nome || '(sem nome)'));
      const fv = btn(e.favorito ? '★' : '☆', 'pb-fav' + (e.favorito ? ' on' : ''), () => post('playbook/favorito', { id: e.id, valor: !e.favorito }).then(() => carrega()), 'Favoritar');
      h.append(fv); c.append(h);
      c.append(el('div', 'pb-meta', [e.mapa || 'qualquer mapa', e.lado, e.categoria, e.ritmo, (COMPRAS.find((x) => x[0] === e.compra) || [])[1]].filter((x) => x && x !== '—').join(' · ')));
      const tg = el('div', 'pb-tags'); tg.append(el('span', 'pb-orig ' + e.tipo_origem, ORIG_ROT[e.tipo_origem] || e.tipo_origem)); if (e.experimental) tg.append(el('span', 'pb-exp', 'experimental'));
      if (e.variacao_de) tg.append(el('span', 'pb-tag', 'variação')); e.tags.forEach((t) => tg.append(el('span', 'pb-tag', t))); c.append(tg);
      const sx = el('div', 'pb-st');
      sx.textContent = st.usos ? `${st.usos} uso(s) · ${st.vitorias}V ${st.derrotas}D · ${String(st.taxa).replace('.', ',')}% (IC ${Math.round(st.ic[0])}–${Math.round(st.ic[1])}%)${st.ultima ? ' · último ' + st.ultima : ''}` : 'Nenhum round ligado ainda';
      c.append(sx);
      const a = el('div', 'pb-ca');
      a.append(btn('Abrir', 'forte', () => abreEditor(e.id)), btn('Duplicar', '', () => post('playbook/duplicar', { id: e.id }).then(() => carrega())),
        btn('Variação', '', () => post('playbook/duplicar', { id: e.id, variacao: true }).then(() => carrega()), 'Cria uma variação ligada a esta estratégia'),
        btn('Excluir', 'perigo', () => { if (confirm(`Excluir "${e.nome}"? Ela vai para as excluídas e pode ser recuperada.`)) post('playbook/excluir', { id: e.id }).then(() => carrega()); }));
      c.append(a); grade.append(c);
    });
    raizTela.append(grade);
  }
  function abrePresets() {
    const g = C.abreGaveta('Modelos de estratégia');
    g.append(el('p', 'igl-nota', S.lista.aviso_modelo));
    const s1 = el('div', 'pb-pre'); s1.append(el('h4', null, 'Primeiro playbook — Mirage'));
    s1.append(btn('Criar os 20 modelos da Mirage', 'forte', () => {
      const ja = new Set(S.lista.estrategias.filter((e) => e.mapa === 'Mirage').map((e) => e.codigo));
      const cods = S.lista.presets.mirage.map((p) => p.codigo).filter((c) => !ja.has(c));
      if (!cods.length) { alert('Os modelos da Mirage já estão no seu playbook.'); return; }
      post('playbook/preset', { conjunto: 'mirage', codigos: cods }).then((r) => { g.hidden = true; carrega(); alert(`${r.criadas.length} modelo(s) criados. As posições iniciais vêm das suas demos da Mirage quando existem.`); });
    }));
    S.lista.presets.mirage.forEach((p) => { const r = el('div', 'pb-pl'); r.append(el('b', null, p.codigo), el('span', null, `${p.nome} · ${p.lado} · ${p.categoria}`), btn('Criar', '', () => post('playbook/preset', { conjunto: 'mirage', codigos: [p.codigo] }).then(() => carrega()))); s1.append(r); });
    const s2 = el('div', 'pb-pre'); s2.append(el('h4', null, 'Modelos gerais (escolha o mapa)'));
    let mapa = S.f.mapa || 'Mirage';
    s2.append(campoSel('Mapa', mapa, Object.keys(S.lista.mapas).map((m) => [m, m]), (v) => { mapa = v; }));
    S.lista.presets.gerais.forEach((p) => { const r = el('div', 'pb-pl'); r.append(el('b', null, p.codigo), el('span', null, `${p.nome} · ${p.lado} · ${p.categoria}`), btn('Criar', '', () => post('playbook/preset', { conjunto: 'gerais', codigos: [p.codigo], mapa }).then(() => carrega()))); s2.append(r); });
    const L = el('div', 'igl-gl'); L.append(s1, s2); g.append(L);
  }
  function abreExcluidas() {
    const g = C.abreGaveta('Estratégias excluídas'); const L = el('div', 'igl-gl');
    S.lista.excluidas.forEach((e) => { const r = el('div', 'pb-pl'); r.append(el('b', null, e.codigo || '—'), el('span', null, `${e.nome} · ${e.mapa} ${e.lado}`), btn('Recuperar', '', () => post('playbook/recuperar', { id: e.id }).then(() => { g.hidden = true; carrega(); }))); L.append(r); });
    g.append(L);
  }
  function exportar() {
    get('playbook/exportar').then((j) => {
      const b = new Blob([JSON.stringify(j, null, 1)], { type: 'application/json' }); const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = 'playbook.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  }
  function importar() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = () => { const f = i.files[0]; if (!f) return; f.text().then((t) => { let j; try { j = JSON.parse(t); } catch (e) { alert('Arquivo inválido.'); return; } post('playbook/importar', { estrategias: j.estrategias || [] }).then((r) => { alert(`${r.importadas || 0} estratégia(s) importadas (marcadas como "Importada").`); carrega(); }); }); };
    i.click();
  }

  // ---------------------------------------------------------------- editor
  function abreEditor(id) {
    S.exec = null; S.etapa = 0; S.sujo = false; S.andar = 'superior';
    if (!id) {
      S.ed = { id: '', codigo: '', nome: '', mapa: S.f.mapa || 'Mirage', lado: S.f.lado || 'TR', tags: [], regioes: [], referencias: [], tipo_origem: 'oficial', jogadores_rec: 5,
        quadro: { jogadores: [1, 2, 3, 4, 5].map((s) => ({ slot: s, funcao: '', responsabilidade: '', regiao: '' })), etapas: [{ id: 'e1', nome: 'Saída', t: 0, descricao: '', posicoes: {}, desenhos: [] }] } };
      desenha(); return;
    }
    get('playbook/estrategia', { id }).then((j) => { if (j.erro) { alert(j.erro); return; } S.ed = j.estrategia; desenha(); });
  }
  function salvar() {
    const e = Object.assign({}, S.ed); delete e.versoes;
    return post('playbook/salvar', { estrategia: e }).then((j) => { if (j.erro) { alert(j.erro); return; } S.ed = j.estrategia; S.sujo = false; carrega(() => desenha()); });
  }
  const etapaAtual = () => S.ed.quadro.etapas[Math.min(S.etapa, S.ed.quadro.etapas.length - 1)];
  function posEm(i, slot) { // posição do jogador na etapa i, herdando da anterior quando não foi movido
    const ets = S.ed.quadro.etapas;
    for (let j = i; j >= 0; j--) { const p = ets[j].posicoes[String(slot)]; if (p) return Object.assign({ herdada: j !== i }, p); }
    return null;
  }

  function editor() {
    const E = S.ed; const radar = radarDe(E.mapa); const multi = !!S.lista.andares[radar];
    const topo = el('div', 'pb-topo');
    const nm = el('input', 'pb-nm'); nm.value = E.nome || ''; nm.placeholder = 'Nome da estratégia'; nm.oninput = () => { E.nome = nm.value; marcaSujo(); };
    const cod = el('input', 'pb-cd'); cod.value = E.codigo || ''; cod.placeholder = 'Código'; cod.oninput = () => { E.codigo = cod.value; marcaSujo(); };
    const sujo = el('span', 'pb-sujo', '● alterações não salvas'); sujo.hidden = !S.sujo;
    topo.append(cod, nm, sujo, btn('Salvar', 'forte', salvar), btn('Versões' + (E.versoes ? ` (${E.versoes.length})` : ''), '', abreVersoes), btn('Fechar', '', () => { if (S.sujo && !confirm('Fechar sem salvar?')) return; S.ed = null; S.exec = null; desenha(); }));
    raizTela.append(topo);
    if (E.aviso) raizTela.append(el('p', 'pb-aviso', E.aviso));
    const corpo = el('div', 'pb-ed');
    corpo.append(formulario(), quadro(radar, multi), lateral(radar));
    raizTela.append(corpo);
  }

  function formulario() {
    const E = S.ed; const w = el('div', 'pb-form');
    const grp = (t, aberto) => { const d = el('details', 'pb-sec'); d.open = !!aberto; d.append(el('summary', null, t)); w.append(d); return d; };
    const set = (k) => (v) => { E[k] = v; marcaSujo(); };
    const g1 = grp('Identificação', true);
    g1.append(campoSel('Mapa', E.mapa, Object.keys(S.lista.mapas).map((m) => [m, m]), (v) => { E.mapa = v; marcaSujo(); desenha(); }),
      campoSel('Lado', E.lado, [['TR', 'TR'], ['CT', 'CT']], (v) => { E.lado = v; marcaSujo(); desenha(); }),
      campoTx('Versão do mapa', E.versao_mapa, set('versao_mapa'), false, 'ex.: atualização de 2026'),
      campoTx('Categoria', E.categoria, set('categoria'), false, 'Default, Execução, Split…'),
      campoSel('Dificuldade', E.dificuldade, DIFS, set('dificuldade')), campoSel('Ritmo', E.ritmo, RITMOS, set('ritmo')),
      campoSel('Tipo de compra', E.compra, COMPRAS, set('compra')),
      campoSel('Jogadores recomendados', String(E.jogadores_rec || 5), [1, 2, 3, 4, 5].map((n) => [String(n), String(n)]), (v) => { E.jogadores_rec = +v; marcaSujo(); }),
      campoSel('Situação', E.tipo_origem, Object.entries(S.lista.tipos_origem), set('tipo_origem')),
      campoTx('Tags (separadas por vírgula)', (E.tags || []).join(', '), (v) => { E.tags = v.split(',').map((x) => x.trim()).filter(Boolean); marcaSujo(); }),
      campoTx('Regiões envolvidas (vírgula)', (E.regioes || []).join(', '), (v) => { E.regioes = v.split(',').map((x) => x.trim()).filter(Boolean); marcaSujo(); }),
      campoTx('Descrição', E.descricao, set('descricao'), true), campoTx('Objetivo', E.objetivo, set('objetivo'), true));
    const g2 = grp('Planos e condições');
    [['condicao_inicio', 'Condição de início'], ['plano_principal', 'Plano principal'], ['plano_alternativo', 'Plano alternativo'], ['plano_emergencia', 'Plano de emergência'],
      ['condicao_cancelamento', 'Condição de cancelamento'], ['condicao_adaptacao', 'Condição de adaptação'], ['recursos', 'Recursos necessários (utilitárias, armas)']].forEach(([k, t]) => g2.append(campoTx(t, E[k], set(k), true)));
    const g3 = grp('Comunicação e chamada');
    g3.append(campoTx('Responsável pela chamada', E.responsavel_chamada, set('responsavel_chamada')), campoTx('Comunicação sugerida', E.comunicacao, set('comunicacao'), true, 'Frases curtas que o time vai usar'));
    const g4 = grp('Depois do plant, erros e notas');
    [['posplant', 'Orientações de pós-plant'], ['recuperacao', 'Orientações de recuperação'], ['erros_comuns', 'Erros comuns'], ['obs_treinador', 'Observações do treinador']].forEach(([k, t]) => g4.append(campoTx(t, E[k], set(k), true)));
    g4.append(campoTx('Vídeos ou demos de referência (um por linha)', (E.referencias || []).join('\n'), (v) => { E.referencias = v.split('\n').map((x) => x.trim()).filter(Boolean); marcaSujo(); }, true));
    return w;
  }

  // ---------- quadro tático ----------
  let svg = null; let arrasto = null; let rascunho = null; let anim = null;
  function quadro(radar, multi) {
    const E = S.ed; const w = el('div', 'pb-qw');
    const fer = el('div', 'pb-fer');
    [['mover', '✥ Mover'], ['seta', '➝ Seta'], ['traj', '〰 Trajetória'], ['regiao', '◯ Região'], ['texto', 'T Texto'], ['marca', '✕ Marca'], ['util', '● Utilitária'], ['apagar', '⌫ Apagar']]
      .forEach(([k, t]) => fer.append(btn(t, S.ferr === k ? 'on' : '', () => { S.ferr = k; rascunho = null; desenha(); }, k === 'traj' ? 'Clique para cada ponto; duplo clique termina' : '')));
    if (S.ferr === 'util') { const s = el('select', 'pb-us'); Object.entries(UTIL).forEach(([k, [t]]) => { const o = el('option', null, t); o.value = k; s.append(o); }); s.value = S.util; s.onchange = () => { S.util = s.value; }; fer.append(s); }
    if (multi) fer.append(btn(S.andar === 'superior' ? 'Andar: superior' : 'Andar: inferior', 'on2', () => { S.andar = S.andar === 'superior' ? 'inferior' : 'superior'; desenha(); }, 'Cada andar tem o próprio radar; nada é projetado de um andar no outro'));
    w.append(fer);
    const vis = el('div', 'pb-vis');
    vis.append(campoSel('Mostrar', String(S.vis.slot), [['0', 'Todos os jogadores']].concat([1, 2, 3, 4, 5].map((s) => [String(s), 'Só o jogador ' + s + (E.quadro.jogadores[s - 1].funcao ? ' (' + E.quadro.jogadores[s - 1].funcao + ')' : '')])), (v) => { S.vis.slot = +v; redesenhaQuadro(); }));
    const funcs = [...new Set(E.quadro.jogadores.map((j) => j.funcao).filter(Boolean))];
    if (funcs.length) vis.append(campoSel('Função', S.vis.funcao, [['', 'Todas']].concat(funcs.map((f) => [f, f])), (v) => { S.vis.funcao = v; redesenhaQuadro(); }));
    const ck = (rot, k) => { const l = el('label', 'igl-chk'); const i = el('input'); i.type = 'checkbox'; i.checked = S.vis[k]; i.onchange = () => { S.vis[k] = i.checked; redesenhaQuadro(); }; l.append(i, document.createTextNode(' ' + rot)); return l; };
    vis.append(ck('Trajetórias planejadas', 'plan'), ck('Desenhos de todas as etapas', 'todos'));
    if (S.exec) vis.append(ck('Trajetórias reais', 'reais'), ck('Diferenças', 'dif'));
    w.append(vis);
    const box = el('div', 'pb-q');
    const img = el('img', 'pb-img'); img.src = '/radar/' + (S.andar === 'inferior' && S.lista.andares[radar] ? S.lista.andares[radar] : radar) + '.png'; img.alt = 'Radar ' + E.mapa; img.draggable = false;
    svg = svgEl('svg', { viewBox: '0 0 1024 1024', class: 'pb-svg' });
    box.append(img, svg); w.append(box);
    svg.addEventListener('pointerdown', ptDown); svg.addEventListener('pointermove', ptMove); svg.addEventListener('pointerup', ptUp); svg.addEventListener('dblclick', ptDbl);
    w.append(linhaTempo());
    setTimeout(redesenhaQuadro, 0);
    return w;
  }
  function pt(ev) { const r = svg.getBoundingClientRect(); const c = (v) => Math.max(0, Math.min(1024, Math.round(v * 10) / 10)); return [c((ev.clientX - r.left) / r.width * 1024), c((ev.clientY - r.top) / r.height * 1024)]; }
  function visivel(slot) { const j = S.ed.quadro.jogadores[slot - 1]; return (!S.vis.slot || S.vis.slot === slot) && (!S.vis.funcao || (j && j.funcao === S.vis.funcao)); }
  function redesenhaQuadro(interp) {
    if (!svg) return; svg.replaceChildren();
    const E = S.ed; const ets = E.quadro.etapas; const i = Math.min(S.etapa, ets.length - 1); const radar = radarDe(E.mapa);
    const ok = (d) => (d.andar || 'superior') === S.andar;
    // desenhos
    const lista = S.vis.todos ? ets.flatMap((et, k) => et.desenhos.map((d, n) => [d, k, n])) : ets[i].desenhos.map((d, n) => [d, i, n]);
    lista.forEach(([d, k, n]) => { if (ok(d)) svg.append(desenho(d, k !== i, k, n)); });
    if (rascunho && rascunho.pts.length) svg.append(desenho(rascunho, false));
    // trajetórias planejadas
    if (S.vis.plan) for (let s = 1; s <= 5; s++) {
      if (!visivel(s)) continue;
      const pts = ets.map((_, k) => ets[k].posicoes[String(s)]).filter((p) => p && (p.andar || 'superior') === S.andar);
      if (pts.length > 1) svg.append(svgEl('polyline', { points: pts.map((p) => p.x + ',' + p.y).join(' '), class: 'pb-traj', stroke: CORES[s - 1] }));
    }
    // execução real
    if (S.exec && !S.exec.erro) {
      const X = S.exec; const tEt = ets[i].t;
      if (S.vis.reais) Object.entries(X.trilhas).forEach(([p, tr]) => {
        const slot = Object.keys(X.associacao).find((s) => String(X.associacao[s]) === p); if (slot && !visivel(+slot)) return;
        svg.append(svgEl('polyline', { points: tr.map((q) => q[1] + ',' + q[2]).join(' '), class: 'pb-real', stroke: slot ? CORES[slot - 1] : '#8C949E' }));
        const at = tr.reduce((a, q) => (Math.abs(q[0] - tEt) < Math.abs(a[0] - tEt) ? q : a), tr[0] || [0, 0, 0]);
        if (tr.length && Math.abs(at[0] - tEt) < 1.5) { svg.append(svgEl('rect', { x: at[1] - 7, y: at[2] - 7, width: 14, height: 14, class: 'pb-realp', stroke: slot ? CORES[slot - 1] : '#8C949E' })); if (S.vis.dif && slot) { const p = posEm(i, slot); if (p) svg.append(svgEl('line', { x1: p.x, y1: p.y, x2: at[1], y2: at[2], class: 'pb-dif' })); } }
      });
    }
    // jogadores
    for (let s = 1; s <= 5; s++) {
      if (!visivel(s)) continue;
      let p = posEm(i, s);
      if (interp && interp.de != null) { const a = posEm(interp.de, s), b = posEm(interp.para, s); if (a && b) p = { x: a.x + (b.x - a.x) * interp.f, y: a.y + (b.y - a.y) * interp.f, andar: b.andar }; }
      if (!p || (p.andar || 'superior') !== S.andar) continue;
      const g = svgEl('g', { class: 'pb-jog' + (p.herdada ? ' herd' : ''), 'data-slot': s, transform: `translate(${p.x},${p.y})` });
      g.append(svgEl('circle', { r: 15, fill: CORES[s - 1] }));
      const t = svgEl('text', { 'text-anchor': 'middle', dy: 5 }); t.textContent = String(s); g.append(t);
      const tit = svgEl('title'); const j = E.quadro.jogadores[s - 1]; tit.textContent = `Jogador ${s}${j.funcao ? ' — ' + j.funcao : ''}${j.responsabilidade ? ': ' + j.responsabilidade : ''} · ${lugar(radar, p.x, p.y)}${p.herdada ? ' (posição da etapa anterior)' : ''}`; g.append(tit);
      svg.append(g);
    }
    // jogadores ainda sem posição: bandeja
    const sem = [1, 2, 3, 4, 5].filter((s) => !posEm(i, s) && visivel(s));
    sem.forEach((s, k) => { const g = svgEl('g', { class: 'pb-jog bandeja', 'data-slot': s, transform: `translate(${40 + k * 40},40)` }); g.append(svgEl('circle', { r: 15, fill: CORES[s - 1] })); const t = svgEl('text', { 'text-anchor': 'middle', dy: 5 }); t.textContent = String(s); g.append(t); svg.append(g); });
    if (sem.length && S.ferr === 'mover') { const t = svgEl('text', { x: 40 + sem.length * 40, y: 46, class: 'pb-dica' }); t.textContent = '← arraste para o mapa'; svg.append(t); }
  }
  function desenho(d, fantasma, k, n) {
    const g = svgEl('g', { class: 'pb-des' + (fantasma ? ' fant' : ''), 'data-k': k, 'data-n': n }); const cor = d.cor || '#E8EAED';
    const P = d.pts;
    if (d.tipo === 'seta' && P.length >= 2) { g.append(svgEl('line', { x1: P[0][0], y1: P[0][1], x2: P[P.length - 1][0], y2: P[P.length - 1][1], stroke: cor, 'marker-end': 'url(#pb-ponta)', class: 'pb-l' })); }
    else if (d.tipo === 'traj' && P.length >= 2) g.append(svgEl('polyline', { points: P.map((p) => p.join(',')).join(' '), stroke: cor, class: 'pb-l', 'marker-end': 'url(#pb-ponta)' }));
    else if (d.tipo === 'regiao' && P.length >= 2) { const r = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]); g.append(svgEl('circle', { cx: P[0][0], cy: P[0][1], r, class: 'pb-reg', stroke: cor })); }
    else if (d.tipo === 'texto' && P.length) { const t = svgEl('text', { x: P[0][0], y: P[0][1], class: 'pb-txt' }); t.textContent = d.texto; g.append(t); }
    else if (d.tipo === 'marca' && P.length) { const [x, y] = P[0]; g.append(svgEl('path', { d: `M${x - 9},${y - 9}L${x + 9},${y + 9}M${x + 9},${y - 9}L${x - 9},${y + 9}`, class: 'pb-l', stroke: '#E8505B' })); }
    else if (d.tipo === 'util' && P.length) { const u = UTIL[d.util] || UTIL.smoke; g.append(svgEl('circle', { cx: P[0][0], cy: P[0][1], r: d.util === 'smoke' ? 22 : 12, class: 'pb-util', fill: u[1] })); const t = svgEl('title'); t.textContent = u[0]; g.append(t); }
    if (!svg.querySelector('defs')) { const df = svgEl('defs'); const m = svgEl('marker', { id: 'pb-ponta', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }); m.append(svgEl('path', { d: 'M0,0L10,5L0,10z', fill: '#E8EAED' })); df.append(m); svg.prepend(df); }
    return g;
  }
  function ptDown(ev) {
    const E = S.ed; const et = etapaAtual(); const p = pt(ev);
    if (S.ferr === 'mover') { const g = ev.target.closest('.pb-jog'); if (g) { arrasto = +g.dataset.slot; svg.setPointerCapture(ev.pointerId); } return; }
    if (S.ferr === 'apagar') { const g = ev.target.closest('.pb-des'); if (g && !g.classList.contains('fant')) { E.quadro.etapas[+g.dataset.k].desenhos.splice(+g.dataset.n, 1); marcaSujo(); redesenhaQuadro(); } return; }
    if (S.ferr === 'texto') { const t = prompt('Texto:'); if (t) { et.desenhos.push({ tipo: 'texto', pts: [p], texto: t, andar: S.andar }); marcaSujo(); redesenhaQuadro(); } return; }
    if (S.ferr === 'marca') { et.desenhos.push({ tipo: 'marca', pts: [p], andar: S.andar }); marcaSujo(); redesenhaQuadro(); return; }
    if (S.ferr === 'util') { et.desenhos.push({ tipo: 'util', util: S.util, pts: [p], andar: S.andar }); marcaSujo(); redesenhaQuadro(); return; }
    if (S.ferr === 'traj') { if (!rascunho) rascunho = { tipo: 'traj', pts: [p], andar: S.andar, cor: '#E6DF45' }; else rascunho.pts.push(p); redesenhaQuadro(); return; }
    if (S.ferr === 'seta' || S.ferr === 'regiao') { rascunho = { tipo: S.ferr, pts: [p, p], andar: S.andar, cor: S.ferr === 'regiao' ? '#4FB3FF' : '#E8EAED' }; svg.setPointerCapture(ev.pointerId); }
  }
  function ptMove(ev) {
    const p = pt(ev);
    if (arrasto) { const et = etapaAtual(); et.posicoes[String(arrasto)] = { x: p[0], y: p[1], andar: S.andar }; marcaSujo(); redesenhaQuadro(); return; }
    if (rascunho && (rascunho.tipo === 'seta' || rascunho.tipo === 'regiao') && ev.buttons) { rascunho.pts[1] = p; redesenhaQuadro(); }
  }
  function ptUp() {
    if (arrasto) { arrasto = null; return; }
    if (rascunho && (rascunho.tipo === 'seta' || rascunho.tipo === 'regiao')) { const [a, b] = rascunho.pts; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 6) { etapaAtual().desenhos.push(rascunho); marcaSujo(); } rascunho = null; redesenhaQuadro(); }
  }
  function ptDbl() { if (rascunho && rascunho.tipo === 'traj') { if (rascunho.pts.length > 1) { etapaAtual().desenhos.push(rascunho); marcaSujo(); } rascunho = null; redesenhaQuadro(); } }

  function linhaTempo() {
    const E = S.ed; const ets = E.quadro.etapas; const w = el('div', 'pb-lt');
    const ctr = el('div', 'pb-ltc');
    const vai = (i) => { pararAnim(); S.etapa = Math.max(0, Math.min(ets.length - 1, i)); desenha(); };
    ctr.append(btn('⏮', '', () => vai(0), 'Primeira etapa'), btn('◀', '', () => vai(S.etapa - 1), 'Etapa anterior'), btn(anim ? '⏸' : '▶', 'forte', tocar, 'Ver a movimentação planejada'), btn('▶▶', '', () => vai(S.etapa + 1), 'Próxima etapa'));
    ctr.append(btn('+ Etapa', '', () => { const u = ets[ets.length - 1]; ets.push({ id: 'e' + Date.now().toString(36), nome: 'Etapa ' + (ets.length + 1), t: Math.min(115, (u ? u.t : 0) + 10), descricao: '', posicoes: {}, desenhos: [] }); S.etapa = ets.length - 1; marcaSujo(); desenha(); }),
      btn('Duplicar etapa', '', () => { const c = JSON.parse(JSON.stringify(etapaAtual())); c.id = 'e' + Date.now().toString(36); c.nome += ' (cópia)'; ets.splice(S.etapa + 1, 0, c); S.etapa++; marcaSujo(); desenha(); }),
      btn('Remover etapa', 'perigo', () => { if (ets.length < 2) return; if (!confirm('Remover esta etapa?')) return; ets.splice(S.etapa, 1); S.etapa = Math.max(0, S.etapa - 1); marcaSujo(); desenha(); }));
    w.append(ctr);
    const barra = el('div', 'pb-ltb');
    ets.forEach((et, i) => { const b = btn(`${i + 1}. ${et.nome || 'etapa'} · ${mm(et.t)}`, i === S.etapa ? 'on' : '', () => vai(i)); b.style.left = Math.min(92, 100 * et.t / 115) + '%'; barra.append(b); });
    w.append(barra);
    const et = etapaAtual(); const ed = el('div', 'pb-etd');
    ed.append(campoTx('Nome da etapa', et.nome, (v) => { et.nome = v; marcaSujo(); }));
    const tl = el('label', 'igl-f'); tl.append(el('span', null, 'Relógio (1:55 → 0:00)')); const ti = el('input'); ti.type = 'text'; ti.value = mm(et.t); ti.placeholder = '1:30';
    ti.onchange = () => { const m = /^(\d+):(\d{1,2})$/.exec(ti.value.trim()); if (!m) { ti.value = mm(et.t); return; } et.t = Math.max(0, Math.min(115, 115 - (+m[1] * 60 + +m[2]))); ets.sort((a, b) => a.t - b.t); S.etapa = ets.indexOf(et); marcaSujo(); desenha(); };
    tl.append(ti); ed.append(tl, campoTx('O que acontece nesta etapa', et.descricao, (v) => { et.descricao = v; marcaSujo(); }, true));
    w.append(ed);
    return w;
  }
  function pararAnim() { if (anim) { if (anim > 0) cancelAnimationFrame(anim); anim = null; } }
  function tocar() {
    if (anim) { pararAnim(); desenha(); return; }
    const ets = S.ed.quadro.etapas; if (ets.length < 2) return;
    let de = S.etapa >= ets.length - 1 ? 0 : S.etapa; const DUR = 1400;
    S.etapa = de; anim = -1; desenha();
    let t0 = performance.now();
    const passo = (now) => {
      if (anim === null) return;
      const f = Math.min(1, (now - t0) / DUR);
      redesenhaQuadro({ de, para: de + 1, f });
      if (f >= 1) { de++; S.etapa = de; t0 = now; if (de >= ets.length - 1) { anim = null; desenha(); return; } }
      anim = requestAnimationFrame(passo);
    };
    anim = requestAnimationFrame(passo);
  }

  // ---------- lateral: responsabilidades e comparação ----------
  function lateral(radar) {
    const E = S.ed; const w = el('div', 'pb-lat');
    const r = el('section', 'igl-bl'); r.append(el('h3', null, 'Responsabilidades'));
    const fs = E.lado === 'CT' ? FCT : FTR;
    E.quadro.jogadores.forEach((j, i) => {
      const l = el('div', 'pb-resp'); const dot = el('span', 'pb-dot', String(i + 1)); dot.style.background = CORES[i];
      const s = el('select'); [['', 'Função…']].concat(fs.map((f) => [f, f])).forEach(([v, t]) => { const o = el('option', null, t); o.value = v; s.append(o); }); s.value = j.funcao || ''; s.onchange = () => { j.funcao = s.value; marcaSujo(); };
      const p0 = posEm(S.etapa, i + 1);
      const rg = el('input'); rg.placeholder = p0 ? 'Região: ' + lugar(radar, p0.x, p0.y) : 'Região'; rg.value = j.regiao || ''; rg.oninput = () => { j.regiao = rg.value; marcaSujo(); };
      const rs = el('textarea'); rs.rows = 2; rs.placeholder = 'Responsabilidade (o que este jogador faz)'; rs.value = j.responsabilidade || ''; rs.oninput = () => { j.responsabilidade = rs.value; marcaSujo(); };
      l.append(dot, s, rg, rs); r.append(l);
    });
    w.append(r);
    // comparação com rounds reais
    const c = el('section', 'igl-bl'); c.append(el('h3', null, 'Planejamento × execução'));
    if (!E.id) { c.append(el('p', 'igl-nota', 'Salve a estratégia para ligar rounds e comparar com a execução real.')); w.append(c); return w; }
    const st = S.lista.estatisticas[E.id] || { rounds: [] };
    c.append(el('p', 'igl-nota', st.usos ? `${st.usos} round(s) ligados: ${st.vitorias} vitória(s), ${st.derrotas} derrota(s).` : 'Nenhum round ligado. Ligue rounds em "Rounds × estratégias" ou escolha um round abaixo.'));
    const opts = [['', 'Escolha um round…']].concat(st.rounds.map((x) => [`${x.partida}:${x.r}`, `${x.mapa} ${x.data} · R${x.r} · ${x.ganhou ? 'venceu' : 'perdeu'} (ligado)`]));
    const sl = campoSel('Comparar com', S.exec ? `${S.exec.partida}:${S.exec.r}` : '', opts, (v) => { if (!v) { S.exec = null; desenha(); return; } const [k, rr] = v.split(':'); comparar(+k, +rr); });
    c.append(sl);
    const mais = btn('Outros rounds deste mapa e lado', '', () => {
      get('playbook/rounds', { mapa: E.mapa, lado: E.lado }).then((j) => {
        const sel = sl.querySelector('select'); j.rounds.slice(0, 120).forEach((x) => { const o = el('option', null, `${x.mapa} ${x.data} · R${x.r} · ${x.ganhou ? 'venceu' : 'perdeu'}`); o.value = `${x.partida}:${x.r}`; sel.append(o); }); mais.remove();
      });
    });
    c.append(mais);
    if (S.exec) {
      const X = S.exec;
      if (X.erro) c.append(el('p', 'igl-erro', X.erro));
      else {
        const t = el('table', 'igl-tt'); const h = el('tr'); ['Etapa', 'Média'].concat([1, 2, 3, 4, 5].map(String)).forEach((x) => h.append(el('th', null, x))); t.append(h);
        X.etapas.forEach((e2, i) => { const tr = el('tr'); tr.append(el('td', null, `${i + 1}. ${e2.etapa} (${mm(e2.t)})`), el('td', null, e2.media == null ? '—' : e2.media + ' m')); [1, 2, 3, 4, 5].forEach((s) => tr.append(el('td', null, e2.dist[s] == null ? '—' : e2.dist[s] + ' m'))); t.append(tr); });
        c.append(el('p', 'igl-nota', 'Distância entre a posição planejada e a real de cada jogador no relógio da etapa (— = sem posição planejada ou jogador morto).'), t);
        const as = el('p', 'igl-nota'); as.textContent = 'Associação: ' + Object.entries(X.associacao).map(([s, p]) => `${s} → ${X.jogadores[p] || p}`).join(' · '); c.append(as);
        X.limitacoes.forEach((l) => c.append(el('p', 'igl-nota', l)));
        c.append(btn('Abrir este round no Replay', 'forte', () => { if (window.abMostrar) window.abMostrar('replay'); setTimeout(() => window.rpIrPara && window.rpIrPara(X.r, Math.max(0, etapaAtual().t - 2), X.partida, true), 60); }));
      }
    }
    w.append(c);
    return w;
  }
  function comparar(k, r) { get('playbook/execucao', { id: S.ed.id, k, r }).then((j) => { S.exec = j; desenha(); }); }
  function abreVersoes() {
    const E = S.ed; const g = C.abreGaveta('Histórico de versões'); const L = el('div', 'igl-gl');
    if (!E.versoes || !E.versoes.length) L.append(el('p', 'igl-nota', 'Ainda não salva.'));
    (E.versoes || []).slice().reverse().forEach((v) => { const r = el('div', 'pb-pl'); r.append(el('b', null, 'v' + v.v), el('span', null, `${v.quando.replace('T', ' ')} · ${v.resumo}`), btn('Restaurar', '', () => { if (!confirm(`Voltar para a versão ${v.v}? A versão atual continua no histórico.`)) return; post('playbook/restaurar_versao', { id: E.id, v: v.v }).then((j) => { S.ed = j.estrategia; S.sujo = false; g.hidden = true; carrega(() => desenha()); }); })); L.append(r); });
    g.append(L);
  }

  // ---------------------------------------------------------------- rounds × estratégias
  function telaRounds() {
    const w = el('div', 'igl-tempo');
    const bar = el('div', 'igl-filtros');
    S.rf = S.rf || { mapa: S.f.mapa || '', lado: S.f.lado || '' };
    bar.append(campoSel('Mapa', S.rf.mapa, [['', 'Todos']].concat(Object.keys(S.lista.mapas).map((m) => [m, m])), (v) => { S.rf.mapa = v; S.rounds = null; desenha(); }),
      campoSel('Lado', S.rf.lado, [['', 'CT e TR'], ['TR', 'TR'], ['CT', 'CT']], (v) => { S.rf.lado = v; S.rounds = null; desenha(); }));
    w.append(bar, el('p', 'igl-nota', 'Ligue cada round à estratégia que o time executou (registro MANUAL). As estatísticas de cada estratégia e a comparação planejamento × execução usam essas ligações.'));
    raizTela.append(w);
    if (!S.rounds) { w.append(el('p', 'igl-nota', 'Carregando rounds…')); get('playbook/rounds', S.rf).then((j) => { S.rounds = j.rounds; desenha(); }); return; }
    const t = el('table', 'igl-tt pb-rt'); const h = el('tr'); ['Partida', 'Round', 'Lado', 'Resultado', 'Compra', 'Plant', 'Estratégia', 'Nota', ''].forEach((x) => h.append(el('th', null, x))); t.append(h);
    S.rounds.slice(0, 400).forEach((x) => {
      const tr = el('tr');
      const ops = [['', '—']].concat(S.lista.estrategias.filter((e) => (!e.mapa || e.mapa === x.mapa) && e.lado === x.lado).map((e) => [e.id, (e.codigo ? e.codigo + ' — ' : '') + e.nome]));
      const s = el('select'); ops.forEach(([v, tx]) => { const o = el('option', null, tx); o.value = v; s.append(o); }); s.value = x.estrategia || '';
      const nota = el('input'); nota.value = x.nota || ''; nota.placeholder = 'nota';
      const grava = () => post('playbook/associar', { partida: x.partida, r: x.r, estrategia: s.value, nota: nota.value }).then(() => { x.estrategia = s.value; x.nota = nota.value; carrega(() => {}); });
      s.onchange = grava; nota.onchange = grava;
      const ab = btn('Replay', '', () => { if (window.abMostrar) window.abMostrar('replay'); setTimeout(() => window.rpIrPara && window.rpIrPara(x.r, 0, x.partida, true), 60); });
      [`${x.mapa} ${x.data}`, 'R' + x.r, x.lado, x.ganhou ? 'venceu' : 'perdeu', x.compra || '—', x.plant || '—'].forEach((c) => tr.append(el('td', null, c)));
      const t1 = el('td'); t1.append(s); const t2 = el('td'); t2.append(nota); const t3 = el('td'); t3.append(ab); tr.append(t1, t2, t3); t.append(tr);
    });
    const sec = el('section', 'igl-bl'); sec.append(t); w.append(sec);
  }

  // ---------------------------------------------------------------- funções dos jogadores
  function telaFuncoes() {
    const w = raizTela;
    if (!S.funcoes) { w.append(el('p', 'igl-nota', 'Calculando as funções observadas…')); get('playbook/funcoes', S.equipe.length ? { equipe: S.equipe.join(',') } : null).then((j) => { S.funcoes = j; w.replaceChildren(); telaFuncoes(); }); return; }
    const F = S.funcoes;
    if (!F || F.erro || !Array.isArray(F.jogadores)) { w.append(el('p', 'igl-erro', (F && F.erro) || 'Não foi possível calcular as funções observadas.')); return; }   // resposta de erro do servidor: mensagem em vez de quebra
    const s = el('section', 'igl-bl'); s.append(el('h3', null, 'Funções observadas nas suas partidas'));
    s.append(el('p', 'igl-nota', 'Leitura INFERIDA por regras explícitas (no "?" das regras abaixo), nunca só pelo K/D. Um jogador pode ter várias funções. IGL e caller secundário não são deduzidos da movimentação: só a função que você define vale para eles. Jogadores identificados pelo SteamID64.'));
    const reg = btn('Regras usadas', '', () => C.abreGaveta('Regras das funções').append(Object.assign(el('div', 'igl-gt'), { textContent: F.doc })));
    s.append(reg);
    const t = el('table', 'igl-tt'); const h = el('tr');
    ['', 'Jogador', 'Rounds', 'Observada (TR)', 'Secundária', 'CT observada', 'Sua definição TR', 'Sua definição CT', 'Abertura', 'Trade kills', 'Recebe troca', 'Dist. ao colega', 'AWP', 'Sobrevive', 'Confiança'].forEach((x) => h.append(el('th', null, x))); t.append(h);
    const p100 = (v) => v == null ? '—' : Math.round(v * 100) + '%';
    F.jogadores.forEach((p) => {
      const tr = el('tr'); const ck = el('input'); ck.type = 'checkbox'; ck.checked = S.equipe.includes(p.steamid); ck.title = 'Incluir na montagem da equipe';
      ck.onchange = () => { S.equipe = ck.checked ? S.equipe.concat(p.steamid).slice(-5) : S.equipe.filter((x) => x !== p.steamid); S.funcoes = null; raizTela.replaceChildren(); telaFuncoes(); };
      const sf = (lista, val, k) => { const s2 = el('select'); [['', '—']].concat(lista.map((f) => [f, f])).forEach(([v, tx]) => { const o = el('option', null, tx); o.value = v; s2.append(o); }); s2.value = val || ''; s2.onchange = () => { const c = { steamid: p.steamid, funcao: p.funcao_usuario, funcao_ct: p.funcao_ct_usuario }; c[k] = s2.value; post('playbook/funcoes', c).then(() => { p[k === 'funcao' ? 'funcao_usuario' : 'funcao_ct_usuario'] = s2.value; }); }; return s2; };
      const I = p.indicadores;
      const c0 = el('td'); c0.append(ck); tr.append(c0);
      const nm = el('td'); nm.append(el('b', null, p.nome)); if (p.nomes.length > 1) nm.title = 'Também como: ' + p.nomes.join(', '); tr.append(nm);
      [I.rounds, p.principal, p.secundaria || '—', p.ct.join(', ') || '—'].forEach((x) => tr.append(el('td', null, x)));
      const a1 = el('td'); a1.append(sf(FTR, p.funcao_usuario, 'funcao')); const a2 = el('td'); a2.append(sf(FCT, p.funcao_ct_usuario, 'funcao_ct')); tr.append(a1, a2);
      [`${p100(I.entry_pct)} (${p100(I.entry_sucesso)} vence)`, p100(I.trade_kill_pct), p100(I.trocado_pct), I.dist_media_m == null ? '—' : I.dist_media_m + ' m', p100(I.awp_pct), p100(I.sobrevivencia), p.confianca].forEach((x) => tr.append(el('td', null, x)));
      t.append(tr);
      if ((p.fortes && p.fortes.length) || (p.melhorar && p.melhorar.length) || p.evidencias.length) {
        const tr2 = el('tr', 'pb-sub'); const td = el('td'); td.colSpan = 15;
        if (p.fortes && p.fortes.length) td.append(el('span', 'pb-f', '▲ ' + p.fortes.join(' · ')));
        if (p.melhorar && p.melhorar.length) td.append(el('span', 'pb-m', '▼ ' + p.melhorar.join(' · ')));
        if (p.evidencias.length) td.append(btn(`Primeiras eliminações (${p.evidencias.length})`, '', () => C.abreEvid(p.nome + ' — primeiras eliminações', p.evidencias)));
        tr2.append(td); t.append(tr2);
      }
    });
    s.append(t); w.append(s);
    const eq = el('section', 'igl-bl'); eq.append(el('h3', null, 'Montagem da equipe'));
    eq.append(el('p', 'igl-nota', 'Marque até 5 jogadores na primeira coluna. A cobertura usa a função que você definiu e, sem ela, a observada.'));
    if (F.equipe) {
      const E = F.equipe;
      eq.append(el('p', 'igl-nota', 'Jogadores: ' + E.jogadores.join(', ')));
      eq.append(el('p', 'igl-nota', 'TR: ' + Object.entries(E.tr).map(([f, ns]) => `${f} (${ns.join(', ')})`).join(' · ')));
      eq.append(el('p', 'igl-nota', 'CT: ' + (Object.entries(E.ct).map(([f, ns]) => `${f} (${ns.join(', ')})`).join(' · ') || '—')));
      if (E.faltam_tr.length) eq.append(el('p', 'pb-m', 'Falta no TR: ' + E.faltam_tr.join(', ')));
      if (E.faltam_ct.length) eq.append(el('p', 'pb-m', 'Falta no CT: ' + E.faltam_ct.join(', ')));
      if (E.repetidas.length) eq.append(el('p', 'pb-m', 'Funções repetidas: ' + E.repetidas.join(', ')));
    }
    w.append(eq);
  }

  function abrir(id, k, r) {
    S.sub = 'biblioteca'; S.exec = null; S.etapa = 0; S.sujo = false;
    get('playbook/estrategia', { id }).then((j) => { if (j.erro) { alert(j.erro); return; } S.ed = j.estrategia; if (k && r) comparar(+k, +r); else desenha(); });
  }
  window.IGLPlaybook = { tela, estado: S, abrir, recarrega: () => { S.lista = null; } };
})();
