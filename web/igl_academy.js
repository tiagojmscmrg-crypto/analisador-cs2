/* IGL Academy — Decisão rápida (primeiro fluxo da seção 34).
   Antes da resposta, a tela só recebe do servidor o estado filtrado no corte (visão do time, nomes trocados por rótulos,
   nada posterior ao corte) e um identificador opaco. A revelação (partida, sequência real, resultado) só chega depois
   que a resposta original foi gravada. Sem pontuação: comparação descritiva. */
(function () {
  'use strict';
  const LS = 'igl.academy';
  const st = (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } })();
  st.tempo = st.tempo == null ? 0 : st.tempo;
  const salva = () => { try { localStorage.setItem(LS, JSON.stringify({ tempo: st.tempo, atual: st.atual || null, filtro: st.filtro || 'todos' })); } catch (e) { /* */ } };
  const S = { ex: null, rev: null, escolha: null, outra: '', just: '', t0: 0, tEscolha: null, timer: null, restante: null, expirou: false, aba: 'decisao',
    partidas: null, selK: '', selR: '', revIdx: null, revPlay: null, carregando: false, erro: '', hist: null, conf: null, linha: null, nota: '', opc: null, cfg: { modalidade: 'decisao_rapida', selecao: 'aleatorio', resultado: 'cego', situacao: '', mapa: '' } };
  let C = null; let raiz = null;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const svgEl = (t, at) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in at || {}) e.setAttribute(k, at[k]); return e; };
  const btn = (txt, cls, fn, dica) => { const b = el('button', 'ac-b ' + (cls || ''), txt); b.type = 'button'; b.onclick = fn; if (dica) { b.title = dica; b.setAttribute('aria-label', dica); } return b; };
  const get = (rota, q) => fetch('/api/igl/' + rota + (q ? '?' + new URLSearchParams(q).toString() : '')).then((r) => r.json());
  const post = (rota, corpo) => fetch('/api/igl/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) }).then((r) => r.json());
  const COR = { TR: '#F39C34', CT: '#4FB3FF' };
  const outro = (l) => (l === 'TR' ? 'CT' : 'TR');
  const nomeArma = (a) => String(a || '').replace(/^weapon_/, '');

  function tela(aba, api) {
    C = api; raiz = el('div', 'ac'); raiz.setAttribute('aria-live', 'polite');
    if (aba === 'academy_hist') { S.hist = null; historico(); return raiz; }
    if (aba === 'academy_mem' && window.IGLAcademy2) { raiz.append(window.IGLAcademy2.memoria(api)); return raiz; }
    if (aba === 'academy_bib' && window.IGLAcademy2) { raiz.append(window.IGLAcademy2.biblioteca(api)); return raiz; }
    if (aba === 'academy_evol' && window.IGLAcademy2) { raiz.append(window.IGLAcademy2.evolucao(api)); return raiz; }
    if (!S.ex && st.atual && !S.carregando) { S.carregando = true; get('academy/abrir', { id: st.atual }).then(aplicaAbrir).catch(() => { S.carregando = false; st.atual = null; salva(); desenha(); }); }
    desenha(); return raiz;
  }
  function aplicaAbrir(j) {
    S.carregando = false;
    if (j.erro) { S.erro = j.erro; st.atual = null; salva(); desenha(); return; }
    if (j.tentativa) { S.ex = j.tentativa; S.rev = j.revelacao; S.aba = 'decisao'; } else { novoEx(j); return; }
    desenha();
  }
  function desenha() {
    if (!raiz) return; pararTimer(); raiz.replaceChildren();
    if (S.carregando) { raiz.append(el('p', 'igl-nota', 'Carregando…')); return; }
    if (S.erro) { const e = el('p', 'igl-erro', S.erro); raiz.append(e); }
    if (!S.ex) return inicio();
    if (S.ex.estado === 'respondida') return revelado();
    exercicio();
  }

  // ---------------------------------------------------------------- início: escolher o desafio
  function inicio() {
    const w = el('div', 'ac-ini');
    const h = el('section', 'igl-bl ac-apres');
    h.append(el('h3', null, 'IGL Academy'));
    h.append(el('p', 'igl-nota', 'Um momento de uma demo sua já analisada é congelado. Você vê só o que o seu time sabia naquele instante (sem nomes, sem o resultado e sem nada que veio depois), decide o que o time deve fazer e justifica. Depois de confirmar, a resposta fica gravada e a sequência real é revelada para comparar e rever no Replay.'));
    h.append(el('p', 'igl-nota', 'Sem nota nem ranking por enquanto: os exercícios ainda não têm critérios validados (categoria "Estudo livre"; rating "Em calibração").'));
    w.append(h);
    const grade = el('div', 'ac-cards');
    // tempo
    const tempo = el('label', 'igl-f'); tempo.append(el('span', null, 'Tempo para decidir'));
    const ts = el('select'); [[0, 'Livre'], [5, '5 s'], [10, '10 s'], [15, '15 s'], [30, '30 s']].forEach(([v, t]) => { const o = el('option', null, t); o.value = v; ts.append(o); });
    ts.value = String(st.tempo); ts.onchange = () => { st.tempo = +ts.value; salva(); }; tempo.append(ts);
    // treino por modalidade (Academy 2.0)
    const a = el('section', 'igl-bl ac-card');
    a.append(el('h3', null, 'Treino por modalidade'));
    if (!S.opc) { a.append(el('p', 'igl-nota', 'Carregando…')); if (!S.pedOpc) { S.pedOpc = true; get('academy2/opcoes').then((j) => { S.opc = j; S.pedOpc = false; desenha(); }); } }
    else {
      const cfg = S.cfg; const sl = (rot, k, ops) => { const l = el('label', 'igl-f'); l.append(el('span', null, rot)); const x = el('select'); ops.forEach(([v, t]) => { const o = el('option', null, t); o.value = v; x.append(o); }); x.value = cfg[k]; x.onchange = () => { cfg[k] = x.value; }; l.append(x); return l; };
      const mods = Object.entries(S.opc.modalidades).filter(([k]) => !['memoria_tatica', 'leitura_mapa', 'revisar_decisoes'].includes(k));
      a.append(sl('Modalidade', 'modalidade', mods));
      a.append(sl('Como escolher o momento', 'selecao', [['aleatorio', 'Aleatório: qualquer instante (sem pistas)'], ['misto', 'Misto: evento ou aleatório'], ['evento', 'Evento: antes de pontos de decisão']]));
      a.append(sl('Resultado do round', 'resultado', [['cego', 'Cego: vencidos e perdidos misturados'], ['vencidos', 'Só rounds vencidos (revela o resultado)'], ['perdidos', 'Só rounds perdidos (revela o resultado)']]));
      a.append(sl('Situação no corte', 'situacao', [['', 'Todas'], ['5x4c', '5x4 conquistado durante o round'], ['5x4', '5x4'], ['4x5', '4x5'], ['4x4', '4x4'], ['3x3', '3x3'], ['2x2', '2x2'], ['1x1', '1x1'], ['2x1', '2x1'], ['1x2', '1x2']]));
      a.append(sl('Mapa', 'mapa', [['', 'Todos'], ['Mirage', 'Mirage'], ['Dust2', 'Dust2'], ['Nuke', 'Nuke'], ['Inferno', 'Inferno'], ['Ancient', 'Ancient'], ['Anubis', 'Anubis'], ['Train', 'Train'], ['Overpass', 'Overpass'], ['Vertigo', 'Vertigo']]));
      a.append(tempo);
      a.append(btn('Começar', 'forte', () => inicia2({}), 'Começar um exercício da modalidade escolhida'));
      a.append(el('p', 'igl-nota', 'No modo cego, vencidos e perdidos aparecem misturados e o resultado só aparece depois da resposta. Como o momento foi escolhido só aparece depois da resposta. No modo evento o corte vem antes de um ponto de decisão, o que por si só sugere que algo vai acontecer; o aleatório não tem essa pista.'));
    }
    // round guiado, memória, revisões
    const g = el('section', 'igl-bl ac-card');
    g.append(el('h3', null, 'Round completo guiado'), el('p', 'igl-nota', 'Vários pontos de decisão no mesmo round. Cada resposta fica gravada; o round segue os eventos reais até o próximo ponto. O resultado só aparece no fim, com a linha do tempo das suas decisões.'));
    g.append(btn('Começar round guiado', 'forte', () => iniciaGuiado(S.selK && S.selR ? { partida: +S.selK, r: +S.selR } : {}), 'Começar um round completo guiado'));
    g.append(el('p', 'igl-nota', 'Se você escolheu partida e round no quadro ao lado, o round guiado usa esse round.'));
    g.append(el('h3', null, 'Memória e revisão'));
    const pend = S.opc ? S.opc.pendentes : 0;
    g.append(btn('Memória tática / leitura de mapa', '', () => C.irPara('academy_mem')),
      btn(`Revisões pendentes (${pend})`, pend ? 'forte' : '', () => { S.erro = ''; S.carregando = true; desenha(); post('academy2/revisao/iniciar', {}).then(fimInicio); }),
      btn('Situações semelhantes às revisadas', '', () => inicia2({ semelhantes: true })));
    // manual
    const m = el('section', 'igl-bl ac-card');
    m.append(el('h3', null, 'Escolher partida e round'));
    if (!S.partidas) { m.append(el('p', 'igl-nota', 'Carregando partidas…')); if (!S.pedPart) { S.pedPart = true; get('academy/partidas').then((j) => { S.partidas = j.partidas || []; S.pedPart = false; desenha(); }); } }
    else if (!S.partidas.length) {
      m.append(el('p', 'igl-nota', 'Nenhuma demo sua com replay gravado. Importe e analise uma demo (Início › suas demos); o Academy precisa das posições do replay para montar o exercício.'));
      m.append(btn('Ir para o Início', '', () => window.abMostrar && window.abMostrar('inicio')));
    } else {
      const sp = el('label', 'igl-f'); sp.append(el('span', null, 'Partida'));
      const sk = el('select'); sk.append(Object.assign(el('option', null, 'Escolha…'), { value: '' }));
      S.partidas.forEach((p) => { const o = el('option', null, `${p.mapa} · ${p.data} (#${p.partida})`); o.value = p.partida; sk.append(o); });
      sk.value = S.selK; sk.onchange = () => { S.selK = sk.value; S.selR = ''; desenha(); }; sp.append(sk); m.append(sp);
      const P = S.partidas.find((p) => String(p.partida) === String(S.selK));
      if (P) {
        const sr = el('label', 'igl-f'); sr.append(el('span', null, 'Round'));
        const rr = el('select'); rr.append(Object.assign(el('option', null, 'Escolha…'), { value: '' }));
        P.rounds.forEach((x) => { const o = el('option', null, `Round ${x.r} · ${x.lado}`); o.value = x.r; rr.append(o); });
        rr.value = S.selR; rr.onchange = () => { S.selR = rr.value; desenha(); }; sr.append(rr); m.append(sr);
      }
      if (P && S.selR) {
        m.append(btn('Momento sugerido deste round', 'forte', () => inicia({ partida: +S.selK, r: +S.selR, sugerido: true }), 'O programa escolhe um momento de decisão deste round'));
        m.append(el('p', 'igl-nota', 'O programa escolhe um momento antes de um ponto de decisão. A escolha fica no programa: a tela só recebe a situação no corte.'));
        const rel = el('label', 'igl-f'); rel.append(el('span', null, 'Ou escolha o relógio'));
        const ri = el('input'); ri.type = 'text'; ri.placeholder = '1:15'; ri.setAttribute('aria-label', 'Relógio do round no formato minutos:segundos');
        ri.onkeydown = (ev) => { if (ev.key === 'Enter') inicia({ partida: +S.selK, r: +S.selR, relogio: ri.value.trim() }); };
        rel.append(ri); m.append(rel, btn('Começar neste relógio', '', () => inicia({ partida: +S.selK, r: +S.selR, relogio: ri.value.trim() })));
      }
    }
    grade.append(a, g, m); w.append(grade);
    raiz.append(w);
  }
  function inicia(corpo) {
    S.erro = ''; S.carregando = true; desenha();
    post('academy/iniciar', Object.assign({ tempo_limite: st.tempo }, corpo)).then((j) => {
      S.carregando = false;
      if (j.erro) { S.erro = j.erro; desenha(); return; }
      novoEx(j);
    }).catch((e) => { S.carregando = false; S.erro = 'Não foi possível falar com o programa: ' + e; desenha(); });
  }
  function fimInicio(j) { S.carregando = false; if (j.erro) { S.erro = j.erro; desenha(); return; } novoEx(j); }
  function inicia2(extra) {
    const c = Object.assign({}, S.cfg); if (c.situacao === '5x4c') { c.situacao = '5x4'; c.conquistada = true; }
    S.erro = ''; S.carregando = true; desenha();
    post('academy2/nova', Object.assign(c, { tempo_limite: st.tempo }, extra || {})).then(fimInicio).catch((e) => { S.carregando = false; S.erro = 'Não foi possível falar com o programa: ' + e; desenha(); });
  }
  function iniciaGuiado(extra) { S.erro = ''; S.carregando = true; desenha(); post('academy2/guiado/iniciar', Object.assign({ tempo_limite: st.tempo }, extra)).then(fimInicio); }
  function novoEx(j) {
    Object.assign(S, { conf: null, linha: null, nota: j.nota_continuidade || '' });
    Object.assign(S, { ex: j, rev: null, escolha: null, outra: '', just: '', t0: performance.now(), tEscolha: null, expirou: false, restante: j.tempo_limite || null, revIdx: null, aba: 'decisao' });
    st.atual = j.id; salva(); desenha();
  }

  // ---------------------------------------------------------------- exercício
  function cabecalho(sit, fase) {
    const h = el('div', 'ac-cab');
    const it = (a, b) => { const x = el('span', 'ac-ci'); x.append(el('i', null, a), el('b', null, b)); return x; };
    h.append(it('Mapa', sit.mapa), it('Round', String(sit.round)), it('Placar no corte', sit.placar_corte || '—'), it(sit.relogio_tipo === 'bomba' ? 'C4 explode em' : 'Relógio', sit.relogio_txt),
      it('Vivos', `${sit.vivos[0]} x ${sit.vivos[1]}`), it('Lado', sit.lado), it('Dificuldade', 'Em calibração'));
    const pr = el('ol', 'ac-prog'); [['Situação', 'sit'], ['Resposta', 'resp'], ['Revelação', 'rev']].forEach(([t, k]) => { const li = el('li', fase === k ? 'on' : '', t); if (fase === k) li.setAttribute('aria-current', 'step'); pr.append(li); });
    h.append(pr);
    return h;
  }
  function painelEquipe(sit) {
    const w = el('section', 'igl-bl ac-eq'); w.append(el('h3', null, 'Seu time'));
    const tag = el('p', 'ac-persp', 'Visão do time'); tag.title = sit.aviso_perspectiva; w.append(tag, el('p', 'igl-nota', sit.aviso_perspectiva));
    sit.aliados.forEach((a) => {
      const r = el('div', 'ac-jog' + (a.vivo ? '' : ' morto') + (a.voce ? ' voce' : ''));
      const dot = el('span', 'ac-dot'); dot.style.background = COR[sit.lado]; r.append(dot);
      const t = el('div'); t.append(el('b', null, a.rotulo + (a.vivo ? '' : ' — eliminado')));
      if (a.vivo) {
        const eq = [a.arma ? nomeArma(a.arma) : null, a.colete ? (a.capacete ? 'colete+capacete' : 'colete') : 'sem colete', a.kit ? 'kit' : null, a.c4 ? 'C4' : null].filter(Boolean).join(' · ');
        t.append(el('span', 'ac-sub', `${a.vida != null ? a.vida + ' HP · ' : ''}${eq}`));
        if (a.inventario.length) t.append(el('span', 'ac-sub', a.inventario.map(nomeArma).join(', ')));
      }
      r.append(t); w.append(r);
    });
    const ad = el('h3', null, 'Adversários (o que o time sabia)'); w.append(ad);
    sit.adversarios.forEach((a) => {
      const r = el('div', 'ac-jog adv' + (a.vivo ? '' : ' morto'));
      const dot = el('span', 'ac-dot' + (a.conhecimento === 'última posição vista' ? ' oco' : '')); dot.style.borderColor = COR[outro(sit.lado)]; if (a.conhecimento === 'visto agora') dot.style.background = COR[outro(sit.lado)]; r.append(dot);
      const t = el('div'); t.append(el('b', null, a.rotulo + (a.vivo ? '' : ' — eliminado')));
      if (a.vivo) t.append(el('span', 'ac-sub', a.conhecimento === 'última posição vista' ? `visto às ${a.visto_relogio} (há ${String(a.idade_s).replace('.', ',')} s)` : a.conhecimento === 'visto agora' ? 'visto agora' : 'sem informação'));
      r.append(t); w.append(r);
    });
    const info = el('div', 'ac-info');
    info.append(el('p', null, sit.c4.plantada ? `C4 plantada${sit.c4.site ? ' no ' + sit.c4.site : ''}` : (sit.lado === 'TR' ? (sit.c4.com_aliado ? 'C4 com o seu time' : 'C4 não está com um aliado vivo') : 'C4 não plantada')));
    info.append(el('p', null, sit.compra_time ? `Compra do seu time: ${({ pistol: 'pistol', eco: 'eco', semi: 'half buy', force: 'force buy', full: 'full buy' })[sit.compra_time] || sit.compra_time}` : `Compra do seu time: ${sit.compra_aviso}`));
    if (sit.abates.length) { const f = el('div', 'ac-feed'); f.append(el('b', null, 'Abates até o corte')); sit.abates.forEach((x) => f.append(el('span', null, `${x.relogio} · ${x.matador} → ${x.vitima}${x.troca ? ' (troca)' : ''}`))); info.append(f); }
    else info.append(el('p', 'igl-nota', 'Nenhum abate até o corte.'));
    w.append(info);
    return w;
  }
  let svg = null;
  function radar(sit, frame) {
    const w = el('div', 'ac-rw');
    const box = el('div', 'ac-q');
    const img = el('img', 'ac-img'); img.src = '/radar/' + sit.radar + '.png'; img.alt = 'Radar de ' + sit.mapa; img.draggable = false;
    svg = svgEl('svg', { viewBox: '0 0 1024 1024', class: 'ac-svg', role: 'img', 'aria-label': 'Posições conhecidas no corte' });
    box.append(img, svg); w.append(box);
    desenhaRadar(sit, frame);
    const ctr = el('div', 'ac-rev');
    ctr.append(el('span', 'igl-nota', S.revIdx == null ? 'No corte' : `Revendo: relógio ${sit.revisao[S.revIdx].relogio}`));
    ctr.append(btn('⏪ Rever os 5 s antes do corte', '', () => tocarRevisao(sit), 'Rever os 5 segundos anteriores ao corte (só aliados e adversários vistos pelo time)'));
    if (S.revIdx != null) ctr.append(btn('Voltar ao corte', '', () => { pararRev(); S.revIdx = null; desenhaRadar(sit); }));
    w.append(ctr);
    const leg = el('div', 'ac-leg');
    const li = (t, cor, oco) => { const x = el('span', 'l'); const d = el('i', 'ac-ld' + (oco ? ' oco' : '')); d.style.borderColor = cor; if (!oco) d.style.background = cor; x.append(d, document.createTextNode(t)); return x; };
    leg.append(li('aliado', COR[sit.lado]), li('adversário visto agora', COR[outro(sit.lado)]), li('última posição vista (com a idade)', COR[outro(sit.lado)], true), el('span', 'l', 'adversário sem informação: não aparece'));
    w.append(leg);
    return w;
  }
  function desenhaRadar(sit, fr) {
    if (!svg) return; svg.replaceChildren();
    const cA = COR[sit.lado], cB = COR[outro(sit.lado)];
    const ponto = (x, y, cor, rot, oco, texto, voce) => {
      const g = svgEl('g', { transform: `translate(${x},${y})`, class: 'ac-pt' });
      if (voce) g.append(svgEl('circle', { r: 19, fill: 'none', stroke: '#E6DF45', 'stroke-width': 3 }));
      g.append(svgEl('circle', { r: 12, fill: oco ? 'none' : cor, stroke: oco ? cor : '#0B0D10', 'stroke-width': oco ? 3 : 2, 'stroke-dasharray': oco ? '4 3' : '' }));
      const t = svgEl('text', { y: -17, 'text-anchor': 'middle', class: 'ac-rot' }); t.textContent = texto || rot; g.append(t);
      const ti = svgEl('title'); ti.textContent = rot + (texto && texto !== rot ? ' — ' + texto : ''); g.append(ti);
      svg.append(g);
    };
    if (S.revIdx != null) {
      const f = sit.revisao[S.revIdx];
      f.pos.forEach(([rot, x, y, k]) => ponto(x, y, k === 'a' ? cA : cB, rot, false, rot.replace('Adversário ', 'Adv ').replace('Aliado ', 'A'), rot === 'Você'));
      return;
    }
    sit.adversarios.forEach((a) => { if (a.vivo && a.x != null) ponto(a.x, a.y, cB, a.rotulo, a.conhecimento === 'última posição vista', a.conhecimento === 'última posição vista' ? `${a.rotulo.replace('Adversário ', 'Adv ')} · ${String(a.idade_s).replace('.', ',')} s` : a.rotulo.replace('Adversário ', 'Adv ')); });
    sit.aliados.forEach((a) => { if (a.vivo && a.x != null) ponto(a.x, a.y, cA, a.rotulo, false, a.rotulo.replace('Aliado ', 'A'), a.voce); });
  }
  function pararRev() { if (S.revPlay) { clearInterval(S.revPlay); S.revPlay = null; } }
  function tocarRevisao(sit) {
    pararRev(); if (!sit.revisao.length) return; S.revIdx = 0; desenhaRev(sit);
    S.revPlay = setInterval(() => { S.revIdx++; if (S.revIdx >= sit.revisao.length) { pararRev(); S.revIdx = null; } desenhaRev(sit); }, 500);
  }
  function desenhaRev(sit) {
    desenhaRadar(sit);
    const r = raiz.querySelector('.ac-rev .igl-nota'); if (r) r.textContent = S.revIdx == null ? 'No corte' : `Revendo: relógio ${sit.revisao[S.revIdx].relogio}`;
  }

  function exercicio() {
    const E = S.ex; const sit = E.situacao;
    raiz.append(cabecalho(sit, S.escolha ? 'resp' : 'sit'));
    if (E.grupo) raiz.append(el('p', 'ac-guiado', `Round completo guiado · ponto ${E.ponto}. ${S.nota || 'O round segue os eventos reais entre os pontos; o resultado aparece só no fim.'}`));
    const corpo = el('div', 'ac-corpo');
    corpo.append(painelEquipe(sit), radar(sit), pergunta());
    raiz.append(corpo);
    iniciaTimer();
  }
  function pergunta() {
    const E = S.ex; const w = el('section', 'igl-bl ac-perg');
    w.append(el('h3', null, 'Sua decisão'));
    if (E.tempo_limite) { const t = el('p', 'ac-timer', ''); t.id = 'ac-timer'; w.append(t); atualizaTimer(); }
    const fs = el('fieldset', 'ac-ops'); fs.append(el('legend', null, E.pergunta));
    E.opcoes.forEach((o, i) => {
      const l = el('label', 'ac-op' + (S.escolha === o.id ? ' on' : ''));
      const r = el('input'); r.type = 'radio'; r.name = 'ac-op'; r.value = o.id; r.checked = S.escolha === o.id;
      r.onchange = () => { S.escolha = o.id; if (S.tEscolha == null) S.tEscolha = performance.now(); fs.querySelectorAll('.ac-op').forEach((x) => x.classList.toggle('on', x.contains(r))); outraBox.hidden = o.id !== 'outra'; confirma.disabled = false; };
      l.append(r, el('span', 'ac-k', String(i + 1)), el('span', null, o.texto)); fs.append(l);
    });
    w.append(fs);
    const outraBox = el('label', 'igl-f ac-outra'); outraBox.append(el('span', null, 'Descreva a sua decisão'));
    const ot = el('textarea'); ot.rows = 3; ot.value = S.outra; ot.oninput = () => { S.outra = ot.value; }; outraBox.append(ot); outraBox.hidden = S.escolha !== 'outra'; w.append(outraBox);
    const jb = el('label', 'igl-f ac-just'); jb.append(el('span', null, E.pergunta_just.texto));
    const jt = el('textarea'); jt.rows = 4; jt.value = S.just; jt.placeholder = 'Justificativa (opcional, mas é o que você vai rever depois)'; jt.oninput = () => { S.just = jt.value; }; jb.append(jt); w.append(jb);
    const cf = el('fieldset', 'ac-conf'); cf.append(el('legend', null, 'Confiança na decisão (opcional, gravada antes da revelação)'));
    [[null, 'Pular'], [20, '20%'], [40, '40%'], [60, '60%'], [80, '80%'], [100, '100%']].forEach(([v, t]) => { const b = btn(t, S.conf === v ? 'on' : '', () => { S.conf = v; cf.querySelectorAll('.ac-b').forEach((x) => x.classList.toggle('on', x === b)); }); b.setAttribute('aria-pressed', String(S.conf === v)); cf.append(b); });
    w.append(cf);
    const confirma = btn('Confirmar decisão', 'forte', responder, 'Confirmar decisão (a resposta fica gravada antes da revelação)'); confirma.disabled = !S.escolha; confirma.id = 'ac-confirma';
    const ac = el('div', 'ac-acoes'); ac.append(confirma, btn('Pular este momento', '', () => { st.atual = null; salva(); S.ex = null; desenha(); }, 'Voltar sem responder'));
    w.append(ac, el('p', 'igl-nota', 'Atalhos: as teclas numéricas escolhem a alternativa; Ctrl+Enter confirma.'));
    return w;
  }
  function iniciaTimer() {
    pararTimer(); if (!S.ex || !S.ex.tempo_limite || S.ex.estado !== 'aberta') return;
    S.timer = setInterval(() => {
      const passado = (performance.now() - S.t0) / 1000; S.restante = Math.max(0, S.ex.tempo_limite - passado);
      if (S.restante <= 0 && !S.expirou) S.expirou = true;
      atualizaTimer();
    }, 200);
  }
  function atualizaTimer() {
    const t = document.getElementById('ac-timer'); if (!t || !S.ex) return;
    if (S.expirou) { t.textContent = 'Tempo esgotado — você ainda pode responder; fica registrado como fora do tempo.'; t.classList.add('fim'); }
    else t.textContent = `Tempo: ${Math.ceil(S.restante == null ? S.ex.tempo_limite : S.restante)} s`;
  }
  function pararTimer() { if (S.timer) { clearInterval(S.timer); S.timer = null; } pararRev(); }
  function responder() {
    if (!S.escolha) return;
    const agora = performance.now();
    const corpo = { id: S.ex.id, opcao: S.escolha, outra: S.outra, justificativa: S.just, expirou: S.expirou,
      tempo_resposta_s: Math.round(((S.tEscolha || agora) - S.t0) / 100) / 10, tempo_justificativa_s: Math.round((agora - (S.tEscolha || agora)) / 100) / 10 };
    const b = document.getElementById('ac-confirma'); if (b) b.disabled = true;
    corpo.confianca = S.conf;
    const sit0 = S.ex.situacao;
    if (S.ex.grupo) {
      post('academy2/guiado/responder', corpo).then((j) => {
        if (j.erro) { S.erro = j.erro; desenha(); return; }
        if (j.proxima) { novoEx(j.proxima); return; }
        S.ex = Object.assign({}, j.tentativa, { situacao: sit0 }); S.rev = j.revelacao; S.linha = j.linha_do_tempo; S.aba = 'linha'; S.erro = ''; desenha();
      });
      return;
    }
    post('academy2/responder', corpo).then((j) => {
      if (j.erro && !j.tentativa) { S.erro = j.erro; desenha(); return; }
      S.ex = Object.assign({}, j.tentativa, { situacao: sit0 }); S.rev = j.revelacao; S.aba = 'decisao'; S.erro = ''; desenha();
    });
  }
  document.addEventListener('keydown', (ev) => {
    if (!raiz || !raiz.isConnected || !S.ex || S.ex.estado !== 'aberta') return;
    const emTexto = /TEXTAREA|INPUT|SELECT/.test((ev.target && ev.target.tagName) || '') && ev.target.type !== 'radio';
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); responder(); return; }
    if (emTexto) return;
    const n = parseInt(ev.key, 10);
    if (n >= 1 && n <= S.ex.opcoes.length) { const r = raiz.querySelectorAll('input[name="ac-op"]')[n - 1]; if (r) { r.checked = true; r.dispatchEvent(new Event('change')); r.focus(); } }
  });

  // ---------------------------------------------------------------- depois da resposta
  function revelado() {
    const E = S.ex; const R = S.rev || {}; const sit = E.situacao;
    if (sit) raiz.append(cabecalho(sit, 'rev'));
    const abas = el('div', 'ac-abas'); abas.setAttribute('role', 'tablist');
    [].concat(S.linha ? [['linha', 'Linha do tempo']] : [], [['decisao', 'Minha decisão'], ['real', 'Sequência real'], ['alt', 'Alternativas'], ['evid', 'Evidências'], ['apr', 'Reflexão']]).forEach(([k, t]) => {
      const b = btn(t, S.aba === k ? 'on' : '', () => { S.aba = k; desenha(); }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(S.aba === k)); abas.append(b);
    });
    const fav = btn(E.favorito ? '★ Favorito' : '☆ Favoritar', 'fav' + (E.favorito ? ' on' : ''), () => post('academy/favorito', { id: E.id, valor: !E.favorito }).then(() => { E.favorito = !E.favorito; desenha(); }), 'Favoritar este exercício');
    abas.append(fav);
    raiz.append(abas);
    const corpo = el('div', 'ac-corpo rev');
    if (sit) corpo.append(painelEquipe(sit), radar(sit));
    const p = el('section', 'igl-bl ac-perg'); corpo.append(p);
    const resp = E.resposta || {};
    if (S.aba === 'decisao') {
      p.append(el('h3', null, 'Minha decisão (gravada antes da revelação)'));
      p.append(el('p', 'ac-dec', resp.opcao === 'outra' ? `Outra decisão: ${resp.outra || '—'}` : (resp.opcao_texto || '—')));
      if (resp.justificativa) { p.append(el('p', 'igl-nota', resp.pergunta_just)); p.append(el('p', 'ac-just-t', resp.justificativa)); }
      p.append(el('p', 'igl-nota', `Tempo até escolher: ${resp.tempo_resposta_s != null ? String(resp.tempo_resposta_s).replace('.', ',') + ' s' : '—'} · tempo na justificativa: ${resp.tempo_justificativa_s != null ? String(resp.tempo_justificativa_s).replace('.', ',') + ' s' : '—'}${resp.expirou ? ' · respondida depois do tempo' : ''}`));
      p.append(el('p', 'igl-nota', `Confiança registrada: ${resp.confianca ? resp.confianca + '%' : 'não informada'} · modalidade: ${(S.opc && S.opc.modalidades[E.modalidade]) || (E.modalidade === 'round_guiado' ? 'Round completo guiado' : E.modalidade)} · tipo: ${({ primeira: 'primeira tentativa', inedita: 'inédita', revisao: 'revisão', semelhante: 'semelhante' })[E.tipo] || E.tipo}`));
      if (E.selecao) p.append(el('p', 'igl-nota', `Como o momento foi escolhido: ${({ evento: 'evento (antes de um ponto de decisão)', aleatorio: 'instante aleatório' })[E.selecao.metodo] || E.selecao.metodo}${E.selecao.pedido === 'misto' ? ' (sorteado no modo misto)' : ''}${E.selecao.revela_resultado ? ' · o filtro de resultado escolhido já indicava o desfecho' : ' · resultado cego'}.`));
      if (R.disponivel) { p.append(el('h3', null, 'Comparação'), el('p', null, R.observado), el('p', 'ac-cmp ' + (R.coincide === true ? 'ok' : R.coincide === false ? 'dif' : ''), R.comparacao), el('p', 'igl-nota', R.aviso), acoesReplay(R)); }
      else if (R.motivo) p.append(el('p', 'igl-nota', R.motivo));
    } else if (S.aba === 'real') {
      p.append(el('h3', null, 'Sequência real depois do corte'));
      if (!R.disponivel) p.append(el('p', 'igl-nota', R.motivo || 'Replay indisponível.'));
      else {
        p.append(el('p', 'igl-nota', `${R.mapa} · ${R.data} · placar final ${R.placar_final} · round ${R.r}`));
        if (R.rotulos && Object.keys(R.rotulos).length) p.append(el('p', 'igl-nota', 'Quem era quem: ' + Object.entries(R.rotulos).map(([a, b]) => `${a} = ${b}`).join(' · ')));
        const L = el('ol', 'ac-seq'); R.sequencia.forEach((x) => L.append(el('li', 'ac-' + x.tipo, `${x.relogio ? x.relogio + ' · ' : ''}${x.texto}`))); p.append(L);
        p.append(acoesReplay(R));
      }
    } else if (S.aba === 'alt') {
      p.append(el('h3', null, 'Alternativas apresentadas'));
      p.append(el('p', 'igl-nota', 'Várias alternativas podem ser defensáveis na mesma situação. O programa ainda não tem rubrica validada para dizer qual era melhor; use a sequência real e o Replay para discutir com o time.'));
      const L = el('ul', 'ac-alts'); (E.opcoes || []).forEach((o) => L.append(el('li', o.id === resp.opcao ? 'on' : '', o.texto + (o.id === resp.opcao ? ' — sua escolha' : '')))); p.append(L);
    } else if (S.aba === 'evid') {
      p.append(el('h3', null, 'Evidências'));
      p.append(el('p', 'igl-nota', 'O que estava disponível antes do corte está no painel da esquerda e no radar (visão do time). Abaixo, o que só a demo mostra depois.'));
      if (R.disponivel) { p.append(el('p', null, `Resultado do round: ${R.ganhou ? 'seu time venceu' : 'seu time perdeu'} (${R.motivo}).`), el('p', 'igl-nota', 'O resultado não diz se a decisão era boa: muitos fatores depois do corte influenciam.')); p.append(acoesReplay(R)); }
      p.append(el('p', 'igl-nota', `Categoria: ${E.categoria} · rating: ${E.rating} · perspectiva: time · versão ${'academy-1'}`));
    } else if (S.aba === 'linha') {
      p.append(el('h3', null, 'Linha do tempo: suas decisões × o que aconteceu'));
      p.append(el('p', 'igl-nota', 'A reprodução sempre seguiu os eventos reais. Quando a sua escolha foi diferente do que o time fez, nada foi simulado.'));
      const L = el('ol', 'ac-linha');
      (S.linha || []).forEach((x) => { const li = el('li'); li.append(el('b', null, `Ponto ${x.ponto} · ${x.relogio} · ${x.vivos ? x.vivos.join(' x ') : ''}`), el('span', null, `Sua decisão: ${x.decisao}${x.confianca ? ` (confiança ${x.confianca}%)` : ''}${x.tempo_resposta_s != null ? ` · ${String(x.tempo_resposta_s).replace('.', ',')} s` : ''}`), el('span', 'igl-nota', `Depois: ${x.eventos_ate_proximo.length ? x.eventos_ate_proximo.join(' · ') : 'sem abates nem plant até o próximo ponto'}`)); L.append(li); });
      p.append(L);
      if (R.disponivel) p.append(el('p', null, `Fim: ${R.ganhou ? 'seu time venceu' : 'seu time perdeu'} (${R.motivo}). ${R.observado || ''}`), acoesReplay(R));
    } else {
      p.append(el('h3', null, 'Reflexão'));
      p.append(el('p', 'igl-nota', 'Depois de ver o que aconteceu. A resposta original não muda; esta reflexão fica ao lado dela e vai para a biblioteca de aprendizados.'));
      const resumo = el('div', 'ac-rsum');
      resumo.append(el('p', null, `Decisão: ${resp.opcao === 'outra' ? resp.outra : resp.opcao_texto || '—'} · confiança ${resp.confianca ? resp.confianca + '%' : '—'} · ${resp.tempo_resposta_s != null ? String(resp.tempo_resposta_s).replace('.', ',') + ' s para decidir' : ''}`));
      if (resp.justificativa) resumo.append(el('p', 'igl-nota', 'Justificativa original: ' + resp.justificativa));
      if (R.disponivel) resumo.append(el('p', 'igl-nota', `Informação disponível: ${sit ? `${sit.vivos.join(' x ')}, ${sit.relogio_txt}, ${sit.adversarios.filter((x) => x.vivo && x.x != null).length} adversário(s) com posição conhecida` : '—'} · observado: ${R.observado} · resultado: ${R.ganhou ? 'vitória' : 'derrota'}`));
      p.append(resumo);
      const r2 = E.reflexao2 || {}; const F = { decisao: r2.decisao || '', percebi: r2.percebi || '', deixei: r2.deixei || '', aprendi: r2.aprendi || '', farei: r2.farei || '' };
      const fs = el('fieldset', 'ac-ops'); fs.append(el('legend', null, 'Hoje, com o que você sabe agora, você…'));
      Object.entries((S.opc && S.opc.reflexao) || { manteria: 'Manteria', mudaria_parcial: 'Mudaria parcialmente', mudaria_total: 'Mudaria completamente', estudar: 'Preciso estudar' }).forEach(([k, t]) => { const l = el('label', 'ac-op' + (F.decisao === k ? ' on' : '')); const r = el('input'); r.type = 'radio'; r.name = 'ac-r2'; r.checked = F.decisao === k; r.onchange = () => { F.decisao = k; fs.querySelectorAll('.ac-op').forEach((x) => x.classList.toggle('on', x.contains(r))); }; l.append(r, el('span', null, t)); fs.append(l); });
      p.append(fs);
      [['percebi', 'O que percebi'], ['deixei', 'O que deixei de perceber'], ['aprendi', 'O que aprendi'], ['farei', 'O que farei diferente']].forEach(([k, t]) => { const l = el('label', 'igl-f'); l.append(el('span', null, t)); const ta = el('textarea'); ta.rows = 2; ta.value = F[k]; ta.oninput = () => { F[k] = ta.value; }; l.append(ta); p.append(l); });
      const cb = (t, v) => { const l = el('label', 'ac-chk'); const i = el('input'); i.type = 'checkbox'; i.checked = v; l.append(i, document.createTextNode(' ' + t)); return [l, i]; };
      const [lb, ib] = cb('Guardar na biblioteca de aprendizados', true); const [lr, ir] = cb('Incluir na revisão espaçada (1, 3, 7, 14, 30 e 60 dias)', false);
      p.append(lb, lr);
      const ok = el('span', 'igl-nota');
      p.append(btn('Salvar reflexão', 'forte', () => { if (!F.decisao) { ok.textContent = 'Escolha uma das quatro opções.'; return; } post('academy2/refletir', Object.assign({ id: E.id, biblioteca: ib.checked, revisar: ir.checked }, F)).then((j) => { if (j.erro) { ok.textContent = j.erro; return; } E.reflexao2 = j.reflexao2; ok.textContent = 'Reflexão salva' + (ir.checked || F.decisao === 'estudar' ? ' e incluída na revisão.' : '.'); }); }), ok);
      if (E.reflexao) p.append(el('p', 'igl-nota', 'Reflexão livre anterior: ' + E.reflexao));
      if (window.IGLAcademy2) p.append(window.IGLAcademy2.vinculoEstrategia(E));
    }
    const nav = el('div', 'ac-acoes');
    nav.append(btn('Próximo exercício', 'forte', () => { st.atual = null; salva(); S.ex = null; inicia2({}); }), btn('Escolher outro momento', '', () => { st.atual = null; salva(); S.ex = null; desenha(); }),
      btn('Histórico', '', () => C.irPara('academy_hist')));
    p.append(nav);
    raiz.append(corpo);
  }
  function acoesReplay(R) {
    const w = el('div', 'ac-acoes');
    const vai = (t, tocar) => { if (window.abMostrar) window.abMostrar('replay'); setTimeout(() => { if (window.rpIrPara) window.rpIrPara(R.r, Math.max(0, t), R.partida, !tocar); }, 60); };
    w.append(btn('Assistir no Replay a partir do corte', 'forte', () => vai(R.t - 1, true), 'Abre o Replay da partida 1 s antes do corte'),
      btn('Rever 10 s antes do corte no Replay', '', () => vai(R.t - 10, false)));
    return w;
  }

  // ---------------------------------------------------------------- histórico
  function historico() {
    if (!S.hist) { raiz.append(el('p', 'igl-nota', 'Carregando…')); get('academy/historico').then((j) => { S.hist = j; raiz.replaceChildren(); historico(); }); return; }
    const H = S.hist; const f = st.filtro || 'todos';
    const s = el('section', 'igl-bl'); s.append(el('h3', null, 'Histórico de treinos'));
    s.append(el('p', 'igl-nota', `${H.aviso} Rating: ${H.rating}.`));
    const bar = el('div', 'ac-acoes');
    [['todos', 'Todos'], ['fav', 'Favoritos'], ['abertas', 'Sem resposta']].forEach(([k, t]) => bar.append(btn(t, f === k ? 'on' : '', () => { st.filtro = k; salva(); raiz.replaceChildren(); historico(); })));
    bar.append(btn('Novo desafio', 'forte', () => { st.atual = null; salva(); S.ex = null; C.irPara('academy'); }));
    s.append(bar);
    const xs = H.tentativas.filter((x) => f === 'todos' || (f === 'fav' && x.favorito) || (f === 'abertas' && x.estado === 'aberta'));
    if (!xs.length) s.append(el('p', 'igl-nota', 'Nada aqui ainda.'));
    else {
      const t = el('table', 'igl-tt ac-hist'); const h = el('tr'); ['', 'Quando', 'Mapa · round · relógio', 'Sua decisão', 'Comparação', 'Reflexão', ''].forEach((x) => h.append(el('th', null, x))); t.append(h);
      xs.forEach((x) => {
        const tr = el('tr');
        const fv = btn(x.favorito ? '★' : '☆', 'fav' + (x.favorito ? ' on' : ''), () => post('academy/favorito', { id: x.id, valor: !x.favorito }).then(() => { x.favorito = !x.favorito; raiz.replaceChildren(); historico(); }), x.favorito ? 'Tirar dos favoritos' : 'Favoritar');
        const c0 = el('td'); c0.append(fv); tr.append(c0);
        tr.append(el('td', null, x.criada.replace('T', ' ').slice(0, 16)));
        tr.append(el('td', null, x.estado === 'respondida' ? `${x.mapa} · R${x.r} · ${x.relogio} (${x.lado})` : 'sem resposta (situação oculta)'));
        tr.append(el('td', null, x.decisao || '—'));
        tr.append(el('td', null, x.coincide === true ? 'coincide com a demo' : x.coincide === false ? 'diferente da demo' : x.estado === 'respondida' ? 'sem comparação automática' : '—'));
        tr.append(el('td', null, x.reflexao ? 'sim' : '—'));
        const c = el('td'); c.append(btn(x.estado === 'respondida' ? 'Rever' : 'Retomar', '', () => { st.atual = x.id; salva(); S.ex = null; S.hist = null; C.irPara('academy'); }));
        if (!x.replay_disponivel) c.append(el('span', 'igl-nota', ' replay indisponível'));
        tr.append(c); t.append(tr);
      });
      s.append(t);
    }
    raiz.append(s);
  }

  window.IGLAcademy = { tela, estado: S };
})();
