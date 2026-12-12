/* IGL Academy 2.0 — memória tática, biblioteca de aprendizados, revisão espaçada, evolução e vínculo com o Playbook. */
(function () {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const svgEl = (t, at) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in at || {}) e.setAttribute(k, at[k]); return e; };
  const btn = (txt, cls, fn, dica) => { const b = el('button', 'ac-b ' + (cls || ''), txt); b.type = 'button'; b.onclick = fn; if (dica) b.title = dica; return b; };
  const get = (rota, q) => fetch('/api/igl/' + rota + (q ? '?' + new URLSearchParams(q).toString() : '')).then((r) => r.json());
  const post = (rota, c) => fetch('/api/igl/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c || {}) }).then((r) => r.json());
  const COR = { TR: '#F39C34', CT: '#4FB3FF' };
  const outro = (l) => (l === 'TR' ? 'CT' : 'TR');
  const nomeMod = { treinar_dificuldades: 'Treinar dificuldades', revisar_decisoes: 'Revisar decisões', vantagens: 'Vantagens desperdiçadas', desvantagens: 'Recuperar desvantagens', relogio: 'Relógio', economia: 'Economia', pos_plant: 'Pós-plant', retake: 'Retake', memoria_tatica: 'Memória tática', leitura_mapa: 'Leitura de mapa', decisao_rapida: 'Decisão rápida', analise_profunda: 'Análise profunda', desafio_aleatorio: 'Desafio aleatório', round_guiado: 'Round completo guiado' };

  // ================================================================ memória tática
  const M = { fase: 'config', exp: 10, mod: 'memoria_tatica', d: null, i: 0, play: null, resp: {}, colocar: null, t0: 0, res: null, erro: '' };
  let raizM = null;
  function memoria() { raizM = el('div', 'ac'); desenhaM(); return raizM; }
  function desenhaM() {
    if (!raizM) return; if (M.play && M.fase !== 'janela') { clearInterval(M.play); M.play = null; }
    raizM.replaceChildren();
    if (M.erro) raizM.append(el('p', 'igl-erro', M.erro));
    ({ config: mConfig, janela: mJanela, perguntas: mPerguntas, resultado: mResultado })[M.fase]();
  }
  function mConfig() {
    const s = el('section', 'igl-bl ac-apres');
    s.append(el('h3', null, 'Memória tática e leitura de mapa'));
    s.append(el('p', 'igl-nota', 'Um trecho real de uma demo sua passa na tela pela visão do time. Depois o mapa some e você responde o que lembra. Só entra na correção o que esteve na tela. Os indicadores medem memória (espacial, temporal, atenção, retenção e prioridades), não a qualidade de uma decisão.'));
    const l = el('div', 'mp-fer');
    [5, 10, 15, 20, 30].forEach((v) => l.append(btn(`${v} s`, M.exp === v ? 'on' : '', () => { M.exp = v; desenhaM(); }, `Assistir ${v} segundos`)));
    s.append(el('p', 'igl-nota', 'Tempo de exposição:'), l);
    const m = el('div', 'mp-fer');
    [['memoria_tatica', 'Memória tática (tudo)'], ['leitura_mapa', 'Leitura de mapa (só contato e informação)']].forEach(([v, t]) => m.append(btn(t, M.mod === v ? 'on' : '', () => { M.mod = v; desenhaM(); })));
    s.append(el('p', 'igl-nota', 'Modo:'), m);
    s.append(btn('Começar', 'forte', () => { M.erro = ''; post('academy2/memoria/iniciar', { exposicao: M.exp, modalidade: M.mod }).then((j) => { if (j.erro) { M.erro = j.erro; desenhaM(); return; } Object.assign(M, { d: j, i: 0, resp: {}, colocar: null, res: null, fase: 'janela' }); desenhaM(); }); }));
    raizM.append(s);
  }
  function quadroRadar(radar, onClick) {
    const box = el('div', 'ac-q'); const img = el('img', 'ac-img'); img.src = '/radar/' + radar + '.png'; img.alt = 'Radar'; img.draggable = false;
    const svg = svgEl('svg', { viewBox: '0 0 1024 1024', class: 'ac-svg' }); box.append(img, svg);
    if (onClick) svg.addEventListener('click', (ev) => { const r = svg.getBoundingClientRect(); onClick([Math.round((ev.clientX - r.left) / r.width * 1024), Math.round((ev.clientY - r.top) / r.height * 1024)]); });
    return { box, svg };
  }
  const ponto = (svg, x, y, cor, txt, oco) => { const g = svgEl('g', { transform: `translate(${x},${y})` }); g.append(svgEl('circle', { r: 12, fill: oco ? 'none' : cor, stroke: oco ? cor : '#0B0D10', 'stroke-width': oco ? 3 : 2, 'stroke-dasharray': oco ? '4 3' : '' })); const t = svgEl('text', { y: -17, 'text-anchor': 'middle', class: 'ac-rot' }); t.textContent = txt; g.append(t); svg.append(g); };
  function mJanela() {
    const D = M.d; const f = D.quadros[M.i];
    const cab = el('div', 'ac-cab');
    const it = (a, b) => { const x = el('span', 'ac-ci'); x.append(el('i', null, a), el('b', null, b)); return x; };
    cab.append(it('Mapa', D.mapa), it('Lado', D.lado), it('Placar', D.hud.placar || '—'), it(f.c4 ? 'C4' : 'Relógio', f.relogio), it('Vivos', f.vivos.join(' x ')), it('Compra', D.hud.compra || '—'), it('Restam', `${((D.quadros.length - 1 - M.i) * 0.5).toFixed(1).replace('.', ',')} s`));
    raizM.append(cab);
    const w = el('div', 'ac-memc');
    const { box, svg } = quadroRadar(D.radar);
    f.pos.forEach(([r, x, y, k]) => ponto(svg, x, y, k === 'a' ? COR[D.lado] : COR[outro(D.lado)], r.replace('Adversário ', 'Adv ').replace('Aliado ', 'A')));
    w.append(box);
    const fe = el('section', 'igl-bl'); fe.append(el('h3', null, 'Abates na janela')); if (!f.feed.length) fe.append(el('p', 'igl-nota', 'Nenhum.')); f.feed.forEach((x) => fe.append(el('p', 'ac-sub', `${x.relogio} · ${x.matador} → ${x.vitima}`)));
    fe.append(el('p', 'igl-nota', 'Visão do time: adversários aparecem só enquanto alguém do time os via.'));
    w.append(fe); raizM.append(w);
    if (!M.play) M.play = setInterval(() => { M.i++; if (M.i >= M.d.quadros.length) { clearInterval(M.play); M.play = null; M.fase = 'perguntas'; M.t0 = performance.now(); } desenhaM(); }, 500);
  }
  function mPerguntas() {
    const D = M.d; const s = el('section', 'igl-bl ac-perg'); s.append(el('h3', null, 'O que você lembra? (o mapa foi escondido)'));
    D.perguntas.forEach((q) => {
      const l = el('div', 'ac-mq'); l.append(el('p', 'ac-mqt', q.texto));
      if (q.tipo === 'vivos') { const a = el('input'); a.type = 'number'; a.min = 0; a.max = 5; const b = a.cloneNode(); [a, b].forEach((i, n) => { i.oninput = () => { M.resp.vivos = [+a.value, +b.value]; }; i.setAttribute('aria-label', n ? 'adversários vivos' : 'aliados vivos'); }); l.append(a, document.createTextNode(' x '), b); }
      else if (q.tipo === 'relogio' || q.tipo === 'texto') { const i = el('input'); i.placeholder = q.tipo === 'relogio' ? '1:15' : '5-3'; i.oninput = () => { M.resp[q.id] = i.value.trim(); }; l.append(i); }
      else if (q.tipo === 'opcao') { const x = el('select'); x.append(Object.assign(el('option', null, 'Escolha…'), { value: '' })); q.opcoes.forEach((o) => x.append(Object.assign(el('option', null, o), { value: o }))); x.onchange = () => { M.resp[q.id] = x.value; }; l.append(x); }
      else if (q.tipo === 'multi') { const g = el('div', 'ac-multi'); M.resp[q.id] = M.resp[q.id] || []; q.opcoes.forEach((o) => { const c = el('label', 'ac-chk'); const i = el('input'); i.type = 'checkbox'; i.onchange = () => { const L = M.resp[q.id]; if (i.checked) L.push(o); else L.splice(L.indexOf(o), 1); }; c.append(i, document.createTextNode(' ' + o)); g.append(c); }); l.append(g); }
      else if (q.tipo === 'mapa') {
        M.resp.companheiros = M.resp.companheiros || {};
        const bar = el('div', 'mp-fer'); q.rotulos.forEach((r) => bar.append(btn(r, M.colocar === r ? 'on' : '', () => { M.colocar = r; desenhaM(); }, `Selecionar ${r} e clicar no mapa`)));
        const { box, svg } = quadroRadar(D.radar, (p) => { if (!M.colocar) return; M.resp.companheiros[M.colocar] = p; const prox = q.rotulos.find((r) => !M.resp.companheiros[r]); M.colocar = prox || null; desenhaM(); });
        box.classList.add('ac-mapa-oculto');
        Object.entries(M.resp.companheiros).forEach(([r, [x, y]]) => ponto(svg, x, y, COR[D.lado], r.replace('Aliado ', 'A')));
        l.append(bar, el('p', 'igl-nota', M.colocar ? `Clique no mapa onde estava ${M.colocar}.` : 'Escolha um companheiro e clique no mapa (radar sem jogadores).'), box);
      }
      s.append(l);
    });
    s.append(btn('Confirmar respostas', 'forte', () => post('academy2/memoria/responder', { id: D.id, respostas: M.resp, tempo_resposta_s: Math.round((performance.now() - M.t0) / 100) / 10 }).then((j) => { if (j.erro) { M.erro = j.erro; desenhaM(); return; } M.res = j; M.fase = 'resultado'; desenhaM(); })));
    raizM.append(s);
  }
  function mResultado() {
    const D = M.d; const R = M.res; const s = el('section', 'igl-bl');
    s.append(el('h3', null, 'Resultado da memória'), el('p', 'igl-nota', R.resultado.aviso));
    const ind = R.resultado.indicadores; const nm = { espacial: 'Espacial', temporal: 'Temporal', atencao: 'Atenção', retencao: 'Retenção', prioridades: 'Prioridades' };
    const g = el('div', 'ac-ind');
    Object.entries(nm).forEach(([k, t]) => { const v = ind[k]; const c = el('div', 'ac-indc'); c.append(el('i', null, t), el('b', null, v ? `${v.acertos}/${v.itens}` : '—'), el('small', null, v ? (v.erro_medio_m != null ? `erro médio ${String(v.erro_medio_m).replace('.', ',')} m` : '') : 'não avaliado neste exercício')); g.append(c); });
    s.append(g);
    const L = el('ul', 'ac-mres'); R.resultado.itens.forEach((i) => L.append(el('li', i.acerto ? 'ok' : 'dif', `${i.acerto ? '✓' : '✗'} ${i.detalhe}`))); s.append(L);
    s.append(el('p', 'igl-nota', 'Critérios: ' + Object.values(R.resultado.criterios).join(' · ') + '.'));
    const w = el('div', 'ac-memc'); const { box, svg } = quadroRadar(D.radar);
    Object.entries(R.verdade.companheiros || {}).forEach(([r, [x, y]]) => ponto(svg, x, y, COR[D.lado], r.replace('Aliado ', 'A') + ' real'));
    Object.entries(M.resp.companheiros || {}).forEach(([r, [x, y]]) => ponto(svg, x, y, COR[D.lado], r.replace('Aliado ', 'A') + ' você', true));
    w.append(box, s); raizM.append(w);
    const a = el('div', 'ac-acoes');
    a.append(btn('Novo exercício', 'forte', () => { M.fase = 'config'; desenhaM(); }), btn('Abrir no Replay', '', () => { window.abMostrar && window.abMostrar('replay'); setTimeout(() => window.rpIrPara && window.rpIrPara(R.r, Math.max(0, R.t - D.exposicao), R.partida, true), 60); }));
    raizM.append(a);
  }

  // ================================================================ biblioteca + revisões
  function biblioteca(api) {
    const w = el('div', 'ac'); const B = { lib: null, rev: null, f: '' };
    const draw = () => {
      w.replaceChildren();
      if (!B.lib || !B.rev) { w.append(el('p', 'igl-nota', 'Carregando…')); return; }
      const r = el('section', 'igl-bl'); r.append(el('h3', null, `Revisão espaçada · ${B.rev.pendentes} pendente(s) hoje`), el('p', 'igl-nota', `Intervalos: ${B.rev.intervalos.join(', ')} dias. ${B.rev.aviso}`));
      const bar = el('div', 'ac-acoes'); bar.append(btn('Fazer a próxima revisão', B.rev.pendentes ? 'forte' : '', () => post('academy2/revisao/iniciar', {}).then((j) => { if (j.erro) { alertaW(j.erro); return; } abrirTentativa(api, j.id); })));
      r.append(bar);
      if (!B.rev.revisoes.length) r.append(el('p', 'igl-nota', 'Nada em revisão. Inclua exercícios pela aba Reflexão, depois de responder.'));
      else {
        const t = api.miniTabela(['Mapa', 'Lado · relógio', 'Próxima', 'Intervalo', 'Revisões', ''], B.rev.revisoes.map((x) => [x.mapa || '—', `${x.lado || ''} · ${x.relogio || ''}`, x.pendente ? 'hoje' : x.proxima, `${x.intervalo} d`, String(x.revisoes), ''])); r.append(t);
        t.querySelectorAll('tr').forEach((tr, i) => { if (!i) return; const x = B.rev.revisoes[i - 1]; const c = tr.lastChild; c.append(btn('Revisar', '', () => post('academy2/revisao/iniciar', { id: x.id }).then((j) => { if (j.erro) return alertaW(j.erro); abrirTentativa(api, j.id); })), btn('Remover', '', () => post('academy2/revisao/remover', { id: x.id }).then(carregar))); });
      }
      w.append(r);
      const b = el('section', 'igl-bl'); b.append(el('h3', null, `Biblioteca de aprendizados · ${B.lib.itens.length}`));
      const fl = el('div', 'mp-fer'); [['', 'Todos']].concat(Object.entries(B.lib.opcoes)).forEach(([k, t]) => fl.append(btn(t, B.f === k ? 'on' : '', () => { B.f = k; draw(); }))); b.append(fl);
      const xs = B.lib.itens.filter((x) => !B.f || x.reflexao.decisao === B.f);
      if (!xs.length) b.append(el('p', 'igl-nota', 'Nenhuma reflexão guardada ainda.'));
      xs.forEach((x) => {
        const c = el('article', 'ac-libi');
        c.append(el('b', null, `${x.mapa} · R${x.r} · ${x.lado} · ${x.relogio} · ${x.vivos ? x.vivos.join('x') : ''} — ${nomeMod[x.modalidade] || x.modalidade}`));
        c.append(el('p', null, `Decisão original: ${x.decisao_original || '—'}${x.confianca ? ` (confiança ${x.confianca}%)` : ''} → hoje: ${x.rotulo_reflexao}`));
        [['percebi', 'Percebi'], ['deixei', 'Deixei de perceber'], ['aprendi', 'Aprendi'], ['farei', 'Farei diferente']].forEach(([k, t]) => { if (x.reflexao[k]) c.append(el('p', 'igl-nota', `${t}: ${x.reflexao[k]}`)); });
        c.append(btn('Abrir', '', () => abrirTentativa(api, x.id)), btn('Incluir na revisão', '', () => post('academy2/revisao/incluir', { id: x.id }).then(carregar)));
        b.append(c);
      });
      w.append(b);
    };
    const alertaW = (m) => { w.prepend(el('p', 'igl-erro', m)); };
    const carregar = () => Promise.all([get('academy2/biblioteca'), get('academy2/revisoes')]).then(([a, b]) => { B.lib = a; B.rev = b; draw(); });
    draw(); carregar();
    return w;
  }
  function abrirTentativa(api, id) {
    try { const s = JSON.parse(localStorage.getItem('igl.academy') || '{}'); s.atual = id; localStorage.setItem('igl.academy', JSON.stringify(s)); } catch (e) { /* */ }
    if (window.IGLAcademy) { window.IGLAcademy.estado.ex = null; }
    api.irPara('academy');
  }

  // ================================================================ evolução
  function evolucao(api) {
    const w = el('div', 'ac'); w.append(el('p', 'igl-nota', 'Carregando…'));
    get('academy2/evolucao').then((E) => {
      w.replaceChildren();
      const s = el('section', 'igl-bl'); s.append(el('h3', null, 'Evolução no Academy'), el('p', 'igl-nota', `${E.aviso} Rating: ${E.rating}.`));
      const g = el('div', 'ac-ind');
      const c = (t, v, sub) => { const x = el('div', 'ac-indc'); x.append(el('i', null, t), el('b', null, v == null ? '—' : String(v)), el('small', null, sub || '')); g.append(x); };
      c('Exercícios', E.total, `${E.decisoes} decisões · ${E.memoria} de memória`); c('Sessões', E.sessoes); c('Tempo de treino', `${String(E.tempo_treino_min).replace('.', ',')} min`);
      c('Resposta média', E.tempo_medio_resposta_s != null ? `${String(E.tempo_medio_resposta_s).replace('.', ',')} s` : null); c('Favoritos', E.favoritos); c('Revisados', E.revisados, 'não contam como progresso');
      c('Confiança média', E.confianca_media != null ? E.confianca_media + '%' : null, `${E.confianca_registrada} registro(s)`); c('Mudou após refletir', `${E.mudou_apos_reflexao.k}/${E.mudou_apos_reflexao.n}`, 'parcial ou completamente');
      c('Revisões pendentes', E.revisoes_pendentes); c('Retenção (objetiva)', E.retencao_objetiva ? `${E.retencao_objetiva.acertos}/${E.retencao_objetiva.itens}` : null, 'memória: vivos, placar, compra');
      s.append(g);
      s.append(el('p', null, `Por tipo: primeira tentativa ${E.por_tipo.primeira} · inéditas ${E.por_tipo.inedita} · semelhantes ${E.por_tipo.semelhante} · revisões ${E.por_tipo.revisao}.` + (E.selecao_revela_resultado ? ` ${E.selecao_revela_resultado} exercício(s) foram escolhidos com filtro de resultado (não cegos).` : '')));
      s.append(el('p', null, 'Mais treinadas: ' + (E.mais_treinadas.map((x) => `${x.modalidade} (${x.n})`).join(' · ') || '—')), el('p', null, 'Ainda não treinadas: ' + (E.menos_treinadas.join(' · ') || '—')));
      s.append(el('p', 'igl-nota', E.calibracao));
      if (E.confianca_por_semana.length) s.append(el('p', null, 'Confiança por semana: ' + E.confianca_por_semana.map((x) => `${x.semana} ${x.media}% (n=${x.n})`).join(' · ')));
      if (E.memoria_evolucao.length) {
        s.append(el('h3', null, 'Memória ao longo do tempo'));
        const f = (v) => (v ? `${v[0]}/${v[1]}` : '—');
        s.append(api.miniTabela(['Data', 'Exposição', 'Espacial', 'Temporal', 'Atenção', 'Retenção', 'Prioridades'], E.memoria_evolucao.map((x) => [x.quando, x.exposicao + ' s', f(x.espacial), f(x.temporal), f(x.atencao), f(x.retencao), f(x.prioridades)])));
      }
      w.append(s);
    });
    return w;
  }

  // ================================================================ vínculo exercício × estratégia
  function vinculoEstrategia(E) {
    const w = el('div', 'ac-vinc'); w.append(el('h3', null, 'Playbook'));
    const s = el('select'); s.setAttribute('aria-label', 'Estratégia vinculada'); s.append(Object.assign(el('option', null, 'Sem estratégia vinculada'), { value: '' }));
    get('playbook').then((j) => { (j.estrategias || []).filter((e) => !e.mapa || !E.mapa || e.mapa === E.mapa).forEach((e) => s.append(Object.assign(el('option', null, `${e.codigo ? e.codigo + ' · ' : ''}${e.nome}`), { value: e.id }))); s.value = E.estrategia || ''; });
    const ok = el('span', 'igl-nota');
    s.onchange = () => post('academy2/estrategia', { id: E.id, estrategia: s.value }).then(() => { E.estrategia = s.value; ok.textContent = s.value ? 'Exercício vinculado à estratégia.' : 'Vínculo removido.'; });
    w.append(el('p', 'igl-nota', 'Vincule este exercício a uma estratégia da Biblioteca do Playbook (a mesma usada em Execs e táticas).'), s, ok);
    return w;
  }

  window.IGLAcademy2 = { memoria, biblioteca, evolucao, vinculoEstrategia };
})();
