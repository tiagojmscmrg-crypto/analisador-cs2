/* IGL Academy — modo imersivo do exercício (situação, revisão anterior ao corte, resposta e revelação).
   Abre por cima do programa inteiro (sem menus, filtros, demos recentes nem placares de partidas, que poderiam dar
   pistas do resultado). Sai pelo botão Voltar ou pela tecla Esc; a tentativa em andamento fica guardada.
   Instante-ALVO = o corte da decisão. Instante ATUAL = o quadro mostrado (o corte ou um quadro da revisão dos 5 s
   anteriores). Tudo o que depende do tempo (posições, vida, vivos, equipamento, abates, última informação e a idade dela,
   relógio, C4) usa o instante atual; o servidor manda o estado completo de cada quadro, sempre antes do corte. */
(function () {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const svgEl = (t, at) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in at || {}) e.setAttribute(k, at[k]); return e; };
  const COR = { TR: '#F39C34', CT: '#4FB3FF' };
  const outro = (l) => (l === 'TR' ? 'CT' : 'TR');
  const info = (txt) => (window.csInfo ? window.csInfo(txt) : Object.assign(el('span', 'aci-i', 'ⓘ'), { title: txt }));
  const n1 = (v) => String(v).replace('.', ',');
  const LSR = 'igl.academy.radar';
  const RAD0 = { brilho: 0.8, contraste: 1, marcador: 1, texto: 1, nomes: true, idioma: 'pt', apelidos: true, zoom: 1, centro: 'mapa', direcao: true, ultima: true, idade: true, aliados: true, advs: true };
  const R = Object.assign({}, RAD0, (() => { try { return JSON.parse(localStorage.getItem(LSR) || '{}'); } catch (e) { return {}; } })());
  const salvaR = () => { try { localStorage.setItem(LSR, JSON.stringify(R)); } catch (e) { /* sem armazenamento */ } };
  let EN = null; // nomes oficiais em inglês (recursos/callouts.json), carregados quando pedidos
  const NOMES_MOD = { decisao_rapida: 'Decisão rápida', analise_profunda: 'Análise profunda', vantagens: 'Vantagens desperdiçadas', desvantagens: 'Recuperar desvantagens', relogio: 'Relógio', economia: 'Economia', pos_plant: 'Pós-plant', retake: 'Retake', treinar_dificuldades: 'Treinar dificuldades', revisar_decisoes: 'Revisão', desafio_aleatorio: 'Desafio aleatório', round_guiado: 'Round completo' };

  let A = null;      // ligações com igl_academy.js (estado S, post, salvar, iniciar…)
  let raiz = null;   // overlay
  let svg = null;
  let timer = null, play = null;

  // ---------------------------------------------------------------- abrir / fechar
  function abrir(api) {
    A = api;
    if (!raiz) {
      raiz = el('div', 'cs ac ac-im'); raiz.id = 'ac-im';
      raiz.setAttribute('role', 'dialog'); raiz.setAttribute('aria-modal', 'true'); raiz.setAttribute('aria-label', 'Exercício do IGL Academy');
      document.body.append(raiz);
      document.body.classList.add('ac-imersivo');
      // o resto do programa fica inerte e escondido para leitores de tela (menus, filtros, demos recentes, placares)
      document.querySelectorAll('body > *').forEach((n) => { if (n !== raiz && n.id !== 'cs-balao' && !n.inert) { n.inert = true; n.dataset.acInerte = '1'; } });
    }
    desenha();
  }
  function fechar() {
    pararTudo();
    if (raiz) { raiz.remove(); raiz = null; svg = null; }
    document.body.classList.remove('ac-imersivo');
    document.querySelectorAll('[data-ac-inerte]').forEach((n) => { n.inert = false; delete n.dataset.acInerte; });
  }
  const aberto = () => !!raiz;
  function sair() { fechar(); if (A) A.saiu(); }
  function pararTudo() { if (timer) { clearInterval(timer); timer = null; } if (play) { clearInterval(play); play = null; } }

  // ---------------------------------------------------------------- instante atual
  function quadro() {
    const S = A.S; const sit = S.ex.situacao;
    if (S.revIdx == null || !sit.revisao || !sit.revisao[S.revIdx]) return { F: sit, alvo: true, completo: true };
    const F = sit.revisao[S.revIdx];
    return { F, alvo: false, completo: !!F.aliados };   // tentativas antigas só têm posições na revisão
  }

  // ---------------------------------------------------------------- desenho geral
  function desenha() {
    if (!raiz || !A.S.ex) return;
    if (timer) { clearInterval(timer); timer = null; }   // a reprodução da revisão continua
    const S = A.S; const E = S.ex; const sit = E.situacao;
    raiz.replaceChildren();
    raiz.classList.toggle('rev', E.estado === 'respondida');
    if (!sit) { raiz.append(topoSimples(), el('p', 'igl-nota aci-sem', 'A situação desta tentativa não está mais disponível neste PC.')); return; }
    const { F, alvo, completo } = quadro();
    raiz.append(cabecalho(sit, F, alvo));
    const esq = el('aside', 'aci-esq'); esq.setAttribute('aria-label', 'O que o seu time sabia');
    esq.append(painelTime(sit, F, completo));
    const centro = el('main', 'aci-centro'); centro.append(radarBox(sit, F));
    const dir = el('section', 'aci-dir');
    if (E.estado === 'respondida') revelacao(dir); else decisao(dir);
    const bot = el('footer', 'aci-bot'); bot.append(controles(sit, F, alvo));
    // no celular, o painel do time fica recolhível e as alternativas vêm logo depois do radar
    const det = el('details', 'aci-esq-m'); det.append(el('summary', null, 'Seu time e adversários'), painelTime(sit, F, completo));
    raiz.append(esq, centro, bot, dir, det);
    if (E.estado !== 'respondida') iniciaTimer();
  }
  function topoSimples() {
    const h = el('header', 'aci-top'); h.append(botaoVoltar()); return h;
  }
  function botaoVoltar() {
    const b = el('button', 'aci-voltar', '← Voltar'); b.type = 'button'; b.title = 'Sair do exercício (Esc). A tentativa fica guardada.'; b.onclick = sair; return b;
  }

  // ---------------------------------------------------------------- cabeçalho (placar)
  function cabecalho(sit, F, alvo) {
    const S = A.S; const E = S.ex;
    const h = el('header', 'aci-top');
    h.append(botaoVoltar());
    const pl = String(sit.placar_corte || '').split('-');
    const meu = sit.lado, adv = outro(sit.lado);
    const lado = (quem, cls, rot, vivos, gols) => {
      const b = el('div', 'aci-eq ' + cls + (quem === 'CT' ? ' ct' : ' t'));
      const t = el('div', 'aci-eqn'); t.append(el('b', null, quem), el('span', null, rot)); b.append(t);
      const v = el('div', 'aci-vivos'); v.setAttribute('aria-label', `${vivos} vivo(s)`);
      for (let i = 0; i < 5; i++) v.append(el('i', i < vivos ? 'on' : ''));
      b.append(v);
      const g = el('div', 'aci-gols', gols == null || gols === '' ? '—' : gols); g.setAttribute('aria-label', `placar ${gols}`); b.append(g);
      return b;
    };
    const vivos = F.vivos || sit.vivos;
    const blocoCT = meu === 'CT' ? lado('CT', 'meu', 'Seu time', vivos[0], pl[0]) : lado('CT', 'adv', 'Adversário', vivos[1], pl[1]);
    const blocoTR = meu === 'TR' ? lado('TR', 'meu', 'Seu time', vivos[0], pl[0]) : lado('TR', 'adv', 'Adversário', vivos[1], pl[1]);
    const rel = el('div', 'aci-rel' + ((F.relogio_tipo || sit.relogio_tipo) === 'bomba' ? ' c4' : '') + (alvo ? '' : ' revendo'));
    rel.append(el('span', 'aci-rell', (F.relogio_tipo || sit.relogio_tipo) === 'bomba' ? 'C4 explode em' : 'Relógio do round'), el('b', 'aci-relt', F.relogio_txt || sit.relogio_txt),
      el('span', 'aci-rels', alvo ? `${sit.mapa} · Round ${sit.round}` : `revendo · decisão em ${sit.relogio_txt}`));
    const placar = el('div', 'aci-placar'); placar.append(blocoCT, rel, blocoTR);
    h.append(placar);
    const meta = el('div', 'aci-meta');
    const chip = (t, d) => { const c = el('span', 'aci-chip', t); if (d) c.title = d; return c; };
    meta.append(chip('Visão do time', sit.aviso_perspectiva), chip(NOMES_MOD[E.modalidade] || 'Decisão'));
    if (E.ponto) meta.append(chip(`Ponto ${E.ponto}`, 'Round completo: ponto de decisão atual (o total aparece no fim)'));
    else if (A.progresso) meta.append(chip(A.progresso()));
    h.append(meta);
    if (E.estado !== 'respondida' && E.tempo_limite) { const t = el('div', 'aci-timer'); t.id = 'aci-timer'; t.append(el('span', null, 'Tempo para decidir'), el('b', null, `${E.tempo_limite} s`)); h.append(t); }
    const aj = el('div', 'aci-aj');
    const cfg = el('button', 'aci-ib', '⚙'); cfg.type = 'button'; cfg.title = 'Radar: brilho, contraste, nomes, zoom e camadas'; cfg.setAttribute('aria-label', 'Configurar o radar'); cfg.onclick = abreConfig;
    aj.append(cfg, info('Atalhos: 1–9 escolhem a alternativa, Ctrl+Enter confirma, Esc sai (a tentativa fica guardada). O exercício mostra só o que o seu time sabia no instante; nomes reais e o resultado aparecem depois da resposta.'));
    h.append(aj);
    return h;
  }

  // ---------------------------------------------------------------- painel esquerdo (time)
  function painelTime(sit, F, completo) {
    const w = el('div', 'aci-time');
    if (!completo) w.append(el('p', 'aci-aviso', 'Tentativa antiga: a revisão só tem posições. Os cartões mostram o instante da decisão.'));
    const base = completo ? F : sit;
    const J = window.CSJogador;
    w.append(J.lista('Seu time · ' + sit.lado, base.aliados, J.aliado, { lado: sit.lado }));
    w.append(J.lista('Adversários · o que o time sabia', base.adversarios, J.adversario, { lado: outro(sit.lado) }));
    const inf = el('div', 'aci-inf');
    const c4 = base.c4 || sit.c4;
    inf.append(el('p', null, c4.plantada ? `C4 plantada${c4.site ? ' no ' + c4.site : ''}` : (sit.lado === 'TR' ? (c4.com_aliado ? 'C4 com o seu time' : 'C4 não está com um aliado vivo') : 'C4 não plantada')));
    inf.append(el('p', null, sit.compra_time ? `Compra: ${({ pistol: 'pistol', eco: 'eco', semi: 'half buy', force: 'force buy', full: 'full buy' })[sit.compra_time] || sit.compra_time}` : 'Compra: ' + (sit.compra_aviso || '—')));
    const ab = base.abates || [];
    const f = el('div', 'aci-feed'); f.append(el('b', null, ab.length ? 'Abates até aqui' : 'Nenhum abate até aqui'));
    ab.slice(-6).forEach((x) => f.append(el('span', null, `${x.relogio} · ${x.matador} → ${x.vitima}${x.troca ? ' (troca)' : ''}`)));
    inf.append(f);
    w.append(inf);
    return w;
  }

  // ---------------------------------------------------------------- radar
  function radarBox(sit, F) {
    const w = el('div', 'aci-radar');
    svg = svgEl('svg', { class: 'ac-svg', role: 'img', 'aria-label': 'Radar com as posições conhecidas no instante mostrado', preserveAspectRatio: 'xMidYMid meet' });
    w.append(svg);
    desenhaRadar(sit, F);
    return w;
  }
  function viewBox(sit, F) {
    const z = Math.max(1, Math.min(4, +R.zoom || 1)); const lado = 1024 / z;
    let cx = 512, cy = 512;
    const vivos = (F.aliados || sit.aliados).filter((a) => a.vivo && a.x != null);
    if (R.centro === 'voce') { const v = vivos.find((a) => a.voce) || vivos[0]; if (v) { cx = v.x; cy = v.y; } }
    else if (R.centro === 'time' && vivos.length) { cx = vivos.reduce((s, a) => s + a.x, 0) / vivos.length; cy = vivos.reduce((s, a) => s + a.y, 0) / vivos.length; }
    const x = Math.max(0, Math.min(1024 - lado, cx - lado / 2)), y = Math.max(0, Math.min(1024 - lado, cy - lado / 2));
    return [x, y, lado, z];
  }
  function chamadas(radar) {
    if (R.idioma === 'en') {
      if (!EN) { EN = 'carregando'; fetch('/recursos/callouts.json').then((r) => r.json()).then((j) => { EN = j; desenha(); }).catch(() => { EN = {}; }); }
      return EN && EN !== 'carregando' ? (EN[radar] || []).map(([x, y, n]) => [x, y, String(n).replace('|', ' ')]) : [];
    }
    return ((window.CS_CALLOUTS || {})[radar] || []).map(([x, y, n]) => [x, y, (R.apelidos && window.csNomeVis ? window.csNomeVis(radar, n) : String(n)).replace('|', ' ')]);
  }
  function desenhaRadar(sit, F) {
    if (!svg) return;
    svg.replaceChildren();
    const [vx, vy, lado, z] = viewBox(sit, F);
    svg.setAttribute('viewBox', `${vx} ${vy} ${lado} ${lado}`);
    const img = svgEl('image', { href: '/radar/' + sit.radar + '.png', x: 0, y: 0, width: 1024, height: 1024, class: 'aci-img' });
    img.style.filter = `brightness(${R.brilho}) contrast(${R.contraste})`;
    svg.append(img);
    const k = 1 / z; // marcadores e textos com tamanho constante na tela, qualquer que seja o zoom
    if (R.nomes) {
      const g = svgEl('g', { class: 'aci-calls' });
      for (const [x, y, n] of chamadas(sit.radar)) { const t = svgEl('text', { x, y, 'text-anchor': 'middle', 'font-size': 13 * R.texto * k }); t.textContent = n; g.append(t); }
      svg.append(g);
    }
    const cA = COR[sit.lado], cB = COR[outro(sit.lado)];
    const ponto = (x, y, cor, rot, oco, texto, voce, yaw) => {
      const g = svgEl('g', { transform: `translate(${x},${y})`, class: 'ac-pt' });
      const r0 = 12 * R.marcador * k;
      if (R.direcao && yaw != null) {
        const L = 46 * R.marcador * k; const a = -yaw * Math.PI / 180;   // mesma convenção do Replay 2D
        g.append(svgEl('line', { x1: 0, y1: 0, x2: L * Math.cos(a), y2: L * Math.sin(a), stroke: cor, 'stroke-width': 3 * k, 'stroke-linecap': 'round', opacity: 0.85 }));
      }
      if (voce) g.append(svgEl('circle', { r: r0 + 6 * k, fill: 'none', stroke: '#E6DF45', 'stroke-width': 3 * k }));
      g.append(svgEl('circle', { r: r0, fill: oco ? 'none' : cor, stroke: oco ? cor : '#0B0D10', 'stroke-width': (oco ? 3 : 2) * k, 'stroke-dasharray': oco ? `${4 * k} ${3 * k}` : '' }));
      const t = svgEl('text', { y: -(r0 + 6 * k), 'text-anchor': 'middle', class: 'ac-rot', 'font-size': 13 * R.texto * k, 'stroke-width': 4 * k }); t.textContent = texto || rot; g.append(t);
      const ti = svgEl('title'); ti.textContent = rot + (texto && texto !== rot ? ' — ' + texto : ''); g.append(ti);
      svg.append(g);
    };
    const curto = (r) => r.replace('Adversário ', 'Adv ').replace('Aliado ', 'A');
    if (F.aliados || F === sit) {
      if (R.advs) (F.adversarios || []).forEach((a) => {
        if (!a.vivo || a.x == null) return;
        const ult = a.conhecimento === 'última posição vista';
        if (ult && !R.ultima) return;
        ponto(a.x, a.y, cB, a.rotulo, ult, ult ? (R.idade ? `${curto(a.rotulo)} · ${n1(a.idade_s)} s` : curto(a.rotulo)) : curto(a.rotulo));
      });
      if (R.aliados) (F.aliados || []).forEach((a) => { if (a.vivo && a.x != null) ponto(a.x, a.y, cA, a.rotulo, false, a.voce ? 'Você' : curto(a.rotulo), a.voce, a.yaw); });
    } else {
      (F.pos || []).forEach(([rot, x, y, kk]) => { if ((kk === 'a' && R.aliados) || (kk === 'v' && R.advs)) ponto(x, y, kk === 'a' ? cA : cB, rot, false, curto(rot), rot === 'Você'); });
    }
  }

  // ---------------------------------------------------------------- controles da revisão (instante atual × alvo)
  function controles(sit, F, alvo) {
    const S = A.S; const w = el('div', 'aci-ctl');
    const n = (sit.revisao || []).length;
    const bt = (t, fn, d, cls) => { const b = el('button', 'aci-b ' + (cls || ''), t); b.type = 'button'; b.onclick = fn; if (d) { b.title = d; b.setAttribute('aria-label', d); } return b; };
    w.append(bt(play ? '⏸' : '⏪ Rever 5 s', () => (play ? pararRev() : tocar()), play ? 'Pausar a revisão' : 'Rever os 5 s anteriores ao corte (só o que o time via)', 'forte'));
    const sl = el('input'); sl.type = 'range'; sl.min = 0; sl.max = n; sl.step = 1; sl.value = S.revIdx == null ? n : S.revIdx; sl.className = 'aci-sl';
    sl.setAttribute('aria-label', 'Instante mostrado: da revisão até o instante da decisão');
    sl.oninput = () => { pararRev(); S.revIdx = +sl.value >= n ? null : +sl.value; desenha(); };
    w.append(sl);
    const t = el('span', 'aci-inst');
    t.append(el('b', null, alvo ? 'Instante da decisão' : `Revendo ${n1(F.t_rel != null ? F.t_rel : -(n - S.revIdx) * 0.5)} s`), el('span', null, alvo ? ` ${sit.relogio_txt}` : ` · ${F.relogio_txt} (decisão ${sit.relogio_txt})`));
    w.append(t);
    if (!alvo) w.append(bt('Voltar ao instante da decisão', () => { pararRev(); S.revIdx = null; desenha(); }));
    const leg = el('span', 'aci-leg');
    const li = (tx, cor, oco) => { const x = el('span', 'l'); const d = el('i', oco ? 'oco' : ''); d.style.borderColor = cor; if (!oco) d.style.background = cor; x.append(d, document.createTextNode(tx)); return x; };
    leg.append(li('aliado', COR[sit.lado]), li('adversário visto', COR[outro(sit.lado)]), li('última posição vista', COR[outro(sit.lado)], true));
    leg.append(info('Adversário sem informação não aparece no radar. Direção: só dos aliados. Idade = quanto tempo antes do instante mostrado o adversário foi visto.'));
    w.append(leg);
    return w;
  }
  function tocar() {
    const S = A.S; const sit = S.ex.situacao; const n = (sit.revisao || []).length; if (!n) return;
    S.revIdx = 0; desenha();
    play = setInterval(() => { S.revIdx++; if (S.revIdx >= n) { pararRev(); S.revIdx = null; } atualizaQuadro(); }, 500);
    atualizaQuadro();
  }
  function pararRev() { if (play) { clearInterval(play); play = null; } }
  function atualizaQuadro() {   // redesenha sem perder o que já foi digitado na resposta
    const S = A.S; const dir = raiz && raiz.querySelector('.aci-dir');
    const foco = document.activeElement; const sel = foco && foco.closest && foco.closest('.aci-dir') ? foco : null;
    const keep = dir; desenha();
    if (keep && raiz) { const novo = raiz.querySelector('.aci-dir'); if (novo) novo.replaceWith(keep); if (sel) sel.focus(); }
    void S;
  }

  // ---------------------------------------------------------------- painel de decisão
  function decisao(w) {
    const S = A.S; const E = S.ex;
    w.classList.add('aci-dec');
    const corpo = el('div', 'aci-dec-c');
    const fs = el('fieldset', 'ac-ops'); fs.append(el('legend', 'aci-perg', E.pergunta));
    E.opcoes.forEach((o, i) => {
      const l = el('label', 'ac-op' + (S.escolha === o.id ? ' on' : ''));
      const r = el('input'); r.type = 'radio'; r.name = 'ac-op'; r.value = o.id; r.checked = S.escolha === o.id;
      r.onchange = () => {
        const agora = performance.now();
        if (S.tEscolha == null) S.tEscolha = agora; else S.mudancas = (S.mudancas || 0) + 1;
        S.tUltima = agora; S.escolha = o.id;
        fs.querySelectorAll('.ac-op').forEach((x) => x.classList.toggle('on', x.contains(r)));
        outraBox.hidden = o.id !== 'outra';
        const c = document.getElementById('ac-confirma'); if (c) c.disabled = false;
        atualizaTimer();
      };
      l.append(r, el('span', 'ac-k', String(i + 1)), el('span', 'ac-ot', o.texto)); fs.append(l);
    });
    corpo.append(fs);
    const outraBox = el('label', 'igl-f ac-outra'); outraBox.append(el('span', null, 'Descreva a sua decisão'));
    const ot = el('textarea'); ot.rows = 2; ot.value = S.outra || ''; ot.oninput = () => { S.outra = ot.value; }; outraBox.append(ot); outraBox.hidden = S.escolha !== 'outra'; corpo.append(outraBox);
    const jb = el('label', 'igl-f ac-just'); const jl = el('span', null, E.pergunta_just.texto); jb.append(jl);
    const jt = el('textarea'); jt.rows = 3; jt.value = S.just || ''; jt.placeholder = 'Justificativa (opcional; não conta no tempo de decisão)'; jt.oninput = () => { S.just = jt.value; }; jb.append(jt); corpo.append(jb);
    const cf = el('fieldset', 'ac-conf'); cf.append(el('legend', null, 'Confiança'));
    [[null, 'Pular'], [20, '20%'], [40, '40%'], [60, '60%'], [80, '80%'], [100, '100%']].forEach(([v, t]) => {
      const b = el('button', 'ac-b' + (S.conf === v ? ' on' : ''), t); b.type = 'button'; b.setAttribute('aria-pressed', String(S.conf === v));
      b.onclick = () => { S.conf = v; cf.querySelectorAll('.ac-b').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); };
      cf.append(b);
    });
    cf.append(info('Gravada junto com a resposta, antes da revelação. Ainda não há avaliação validada para comparar confiança e acerto.'));
    corpo.append(cf);
    const pe = el('div', 'aci-dec-p');
    const st = el('p', 'aci-tempo'); st.id = 'aci-tempo'; pe.append(st);
    const confirma = el('button', 'ac-b forte aci-conf', 'Confirmar decisão'); confirma.type = 'button'; confirma.id = 'ac-confirma'; confirma.disabled = !S.escolha; confirma.onclick = responder;
    const pular = el('button', 'ac-b', 'Pular'); pular.type = 'button'; pular.title = 'Sair sem responder'; pular.onclick = () => { A.pular(); };
    const ac = el('div', 'ac-acoes'); ac.append(confirma, pular); pe.append(ac);
    w.append(corpo, pe);
    atualizaTimer();
  }
  // tempo de DECISÃO = até a primeira escolha; a justificativa vem depois e não conta. No modo cronometrado, o limite só
  // vale para escolher uma alternativa.
  function iniciaTimer() {
    const S = A.S; const E = S.ex;
    atualizaTimer();
    if (!E.tempo_limite || E.estado !== 'aberta') return;
    timer = setInterval(() => {
      if (S.tEscolha != null) { clearInterval(timer); timer = null; atualizaTimer(); return; }
      const passado = (performance.now() - S.t0) / 1000; S.restante = Math.max(0, E.tempo_limite - passado);
      if (S.restante <= 0 && !S.expirou) S.expirou = true;
      atualizaTimer();
    }, 200);
  }
  function atualizaTimer() {
    const S = A.S; const E = S.ex; if (!E) return;
    const tb = document.getElementById('aci-timer'); const tx = document.getElementById('aci-tempo');
    const esc = S.tEscolha != null ? (S.tEscolha - S.t0) / 1000 : null;
    if (tb) {
      const b = tb.querySelector('b');
      if (esc != null) { b.textContent = `${n1(esc.toFixed(1))} s`; tb.classList.add('ok'); tb.querySelector('span').textContent = 'Decidido em'; }
      else if (S.expirou) { b.textContent = '0 s'; tb.classList.add('fim'); }
      else b.textContent = `${Math.ceil(S.restante == null ? E.tempo_limite : S.restante)} s`;
    }
    if (tx) {
      tx.textContent = esc != null ? `Decisão registrada em ${n1(esc.toFixed(1))} s${S.expirou ? ' (fora do tempo)' : ''}. A justificativa não conta no tempo.`
        : S.expirou ? 'Tempo esgotado: ainda dá para responder; fica registrado como fora do tempo.' : (E.tempo_limite ? 'O tempo para quando você escolhe uma alternativa.' : 'Sem limite de tempo.');
      tx.classList.toggle('fim', !!S.expirou && esc == null);
    }
  }
  function responder() {
    const S = A.S; if (!S.escolha) return;
    const agora = performance.now();
    const corpo = { id: S.ex.id, opcao: S.escolha, outra: S.outra, justificativa: S.just, expirou: !!S.expirou, confianca: S.conf,
      tempo_resposta_s: Math.round(((S.tEscolha || agora) - S.t0) / 100) / 10, tempo_justificativa_s: Math.round((agora - (S.tUltima || S.tEscolha || agora)) / 100) / 10,
      tempo_ultima_escolha_s: Math.round(((S.tUltima || S.tEscolha || agora) - S.t0) / 100) / 10, mudancas: S.mudancas || 0 };
    const b = document.getElementById('ac-confirma'); if (b) b.disabled = true;
    A.enviar(corpo);
  }

  // ---------------------------------------------------------------- revelação
  const ABAS = [['decisao', 'Minha decisão'], ['sabia', 'O que eu sabia'], ['imediatas', 'Consequências imediatas'], ['novas', 'Novas informações'], ['real', 'Sequência histórica'],
    ['alt', 'Alternativas'], ['evid', 'Evidências'], ['apr', 'Aprendizado']];
  function revelacao(w) {
    const S = A.S; const E = S.ex; const Rv = S.rev || {}; const resp = E.resposta || {};
    w.classList.add('aci-revp');
    const abas = el('div', 'ac-abas'); abas.setAttribute('role', 'tablist');
    const lista = (S.linha ? [['linha', 'Linha do tempo']] : []).concat(ABAS);
    if (!lista.some(([k]) => k === S.aba)) S.aba = lista[0][0];
    lista.forEach(([k, t]) => { const b = el('button', 'ac-b' + (S.aba === k ? ' on' : ''), t); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(S.aba === k)); b.onclick = () => { S.aba = k; desenha(); }; abas.append(b); });
    const fav = el('button', 'ac-b fav' + (E.favorito ? ' on' : ''), E.favorito ? '★ Favorito' : '☆ Favoritar'); fav.type = 'button';
    fav.onclick = () => A.post('academy/favorito', { id: E.id, valor: !E.favorito }).then(() => { E.favorito = !E.favorito; desenha(); });
    abas.append(fav);
    w.append(abas);
    const p = el('div', 'aci-revc'); w.append(p);
    const fato = (t) => { const x = el('span', 'aci-tag fato', 'fato'); x.title = 'Registrado na demo'; return [x, document.createTextNode(' ' + t)]; };
    const sec = (t, d) => { const h = el('h3', 'aci-h'); h.append(t); if (d) h.append(' ', info(d)); p.append(h); };
    const evLista = (evs, vazio) => { if (!evs || !evs.length) { p.append(el('p', 'igl-nota', vazio || 'Nenhum evento registrado.')); return; } const L = el('ol', 'aci-evs'); evs.forEach((x) => { const li = el('li', 'ac-' + x.tipo); li.append(el('b', null, `+${n1(x.depois_s)} s · ${x.relogio}`), document.createTextNode(' ' + x.texto)); L.append(li); }); p.append(L); };
    if (S.aba === 'linha') {
      sec('Linha do tempo: suas decisões × o que aconteceu', 'A reprodução sempre seguiu os eventos reais. Quando a sua escolha foi diferente do que o time fez, nada foi simulado.');
      const L = el('ol', 'ac-linha');
      (S.linha || []).forEach((x) => { const li = el('li'); li.append(el('b', null, `Ponto ${x.ponto} · ${x.relogio} · ${x.vivos ? x.vivos.join(' x ') : ''}`), el('span', null, `Sua decisão: ${x.decisao}${x.confianca ? ` (confiança ${x.confianca}%)` : ''}${x.tempo_resposta_s != null ? ` · ${n1(x.tempo_resposta_s)} s` : ''}`), el('span', 'igl-nota', `Depois: ${x.eventos_ate_proximo.length ? x.eventos_ate_proximo.join(' · ') : 'sem abates nem plant até o próximo ponto'}`)); L.append(li); });
      p.append(L);
      if (Rv.disponivel) p.append(el('p', null, `Fim: ${Rv.ganhou ? 'seu time venceu' : 'seu time perdeu'} (${Rv.motivo}).`));
    } else if (S.aba === 'decisao') {
      sec('Minha decisão', 'Gravada antes da revelação; não muda depois.');
      p.append(el('p', 'ac-dec', resp.opcao === 'outra' ? `Outra decisão: ${resp.outra || '—'}` : (resp.opcao_texto || '—')));
      if (resp.justificativa) p.append(el('p', 'igl-nota', resp.pergunta_just), el('p', 'ac-just-t', resp.justificativa));
      const dl = el('dl', 'aci-dl');
      const item = (a, b) => { dl.append(el('dt', null, a), el('dd', null, b)); };
      item('Tempo de decisão', resp.tempo_resposta_s != null ? `${n1(resp.tempo_resposta_s)} s${resp.expirou ? ' (fora do tempo)' : ''}` : '—');
      item('Confiança', resp.confianca ? resp.confianca + '%' : 'não informada');
      item('Instante', `${E.situacao ? E.situacao.relogio_txt : ''} · ${E.situacao ? E.situacao.vivos.join(' x ') : ''}`);
      if (E.selecao) item('Como o momento foi escolhido', ({ evento: 'antes de um ponto de decisão', aleatorio: 'instante aleatório', replay: 'escolhido no Replay (resultado conhecido)' })[E.selecao.metodo] || E.selecao.metodo);
      p.append(dl);
      if (Rv.disponivel) { sec('Comparação com o que o time fez'); const q = el('p'); q.append(...fato(Rv.observado)); p.append(q, el('p', 'ac-cmp ' + (Rv.coincide === true ? 'ok' : Rv.coincide === false ? 'dif' : ''), Rv.comparacao)); p.append(el('p', 'igl-nota', Rv.aviso)); }
      else if (Rv.motivo) p.append(el('p', 'igl-nota', Rv.motivo));
    } else if (S.aba === 'sabia') {
      sec('O que o seu time sabia no instante da decisão', 'É o mesmo conteúdo do painel da esquerda e do radar no instante da decisão.');
      const sit = E.situacao; if (sit) {
        const advs = sit.adversarios.filter((a) => a.vivo);
        const L = el('ul', 'aci-ul');
        [`${sit.vivos[0]} x ${sit.vivos[1]} · ${sit.relogio_tipo === 'bomba' ? 'C4 explode em ' : 'relógio '}${sit.relogio_txt} · placar ${sit.placar_corte || '—'}`,
          `Adversários vistos agora: ${advs.filter((a) => a.conhecimento === 'visto agora').map((a) => a.rotulo).join(', ') || 'nenhum'}`,
          `Última posição vista: ${advs.filter((a) => a.conhecimento === 'última posição vista').map((a) => `${a.rotulo} (há ${n1(a.idade_s)} s)`).join(', ') || 'nenhuma'}`,
          `Sem informação: ${advs.filter((a) => a.conhecimento === 'desconhecido').map((a) => a.rotulo).join(', ') || 'nenhum'}`,
          `Compra do seu time: ${sit.compra_time || sit.compra_aviso || '—'}`].forEach((t) => L.append(el('li', null, t)));
        p.append(L);
      }
    } else if (S.aba === 'imediatas') {
      sec('Consequências imediatas observadas (10 s)', 'Fatos dos 10 s seguintes ao corte: eventos e deslocamento em linha reta de cada aliado.');
      const C = Rv.consequencias;
      if (!C) p.append(el('p', 'igl-nota', 'Indisponível para esta tentativa.'));
      else {
        evLista(C.eventos, 'Nenhum abate, plant ou informação nova nos 10 s seguintes.');
        p.append(el('p', null, `Vivos 10 s depois: ${C.vivos_10s.join(' x ')}`));
        if (C.deslocamentos.length) { const t = el('table', 'aci-tab'); const h = el('tr'); ['Aliado', 'Deslocamento', 'De → para'].forEach((x) => h.append(el('th', null, x))); t.append(h); C.deslocamentos.forEach((d) => { const r = el('tr'); [d.jogador, `${n1(d.metros)} m em ${n1(d.ate_s)} s`, `${d.de || '—'} → ${d.para || '—'}${d.zona_de && d.zona_para && d.zona_de !== d.zona_para ? ` (${d.zona_de} → ${d.zona_para})` : ''}`].forEach((x) => r.append(el('td', null, x))); t.append(r); }); p.append(t); }
        p.append(el('p', 'igl-nota', C.nota));
      }
    } else if (S.aba === 'novas') {
      sec('Novas informações depois do corte', 'Adversários que o seu time viu pela primeira vez depois do instante da decisão.');
      evLista((Rv.novas_informacoes || []).map((x) => Object.assign({}, x, { depois_s: x.depois_s != null ? x.depois_s : 0 })), 'O time não viu nenhum adversário novo depois do corte.');
    } else if (S.aba === 'real') {
      sec('Sequência histórica por períodos', 'Só fatos da demo. Um acontecimento muito depois do corte não basta para julgar a decisão inicial.');
      if (!Rv.disponivel) p.append(el('p', 'igl-nota', Rv.motivo || 'Replay indisponível.'));
      else {
        p.append(el('p', 'igl-nota', `${Rv.mapa} · ${Rv.data} · placar final ${Rv.placar_final} · round ${Rv.r}`));
        if (Rv.rotulos && Object.keys(Rv.rotulos).length) p.append(el('p', 'igl-nota', 'Quem era quem: ' + Object.entries(Rv.rotulos).map(([a, b]) => `${a} = ${b}`).join(' · ')));
        (Rv.periodos || []).forEach((pz) => {
          const d = el('details', 'aci-per'); d.open = pz.eventos.length > 0 && pz.de < 20;
          d.append(el('summary', null, `${pz.nome} · ${pz.eventos.length} evento(s) · vivos ao fim ${pz.vivos_ao_fim.join(' x ')} · ${pz.relogio_fim}`));
          const L = el('ol', 'aci-evs'); pz.eventos.forEach((x) => { const li = el('li', 'ac-' + x.tipo); li.append(el('b', null, `+${n1(x.depois_s)} s · ${x.relogio}`), document.createTextNode(' ' + x.texto)); L.append(li); });
          if (!pz.eventos.length) L.append(el('li', 'igl-nota', 'Sem abates, plant ou informações novas.'));
          d.append(L); p.append(d);
        });
        const fim = (Rv.sequencia || []).find((x) => x.tipo === 'fim'); if (fim) p.append(el('p', 'aci-fim', fim.texto));
        p.append(acoesReplay(Rv));
      }
    } else if (S.aba === 'alt') {
      sec('Alternativas apresentadas', 'Várias alternativas podem ser defensáveis. O programa não tem rubrica validada para dizer qual era a melhor.');
      const L = el('ul', 'ac-alts'); (E.opcoes || []).forEach((o) => L.append(el('li', o.id === resp.opcao ? 'on' : '', o.texto + (o.id === resp.opcao ? ' — sua escolha' : '')))); p.append(L);
    } else if (S.aba === 'evid') {
      sec('Evidências');
      if (Rv.disponivel) { const q = el('p'); q.append(...fato(`Resultado do round: ${Rv.ganhou ? 'seu time venceu' : 'seu time perdeu'} (${Rv.motivo}).`)); p.append(q); if (Rv.acao_t_depois != null) p.append(el('p', 'igl-nota', `A ação registrada do time aconteceu ${n1(Rv.acao_t_depois)} s depois do corte (horizonte de comparação: ${Rv.horizonte_s} s).`)); p.append(el('p', 'igl-nota', 'O resultado não diz se a decisão era boa.')); p.append(acoesReplay(Rv)); }
      p.append(el('p', 'igl-nota', `Categoria: ${E.categoria} · rating: ${E.rating} · perspectiva: time`));
    } else if (S.aba === 'apr') {
      aprendizado(p);
    }
    const nav = el('div', 'ac-acoes aci-nav');
    const b1 = el('button', 'ac-b forte', 'Próximo exercício'); b1.type = 'button'; b1.onclick = () => A.proximo();
    const b2 = el('button', 'ac-b', 'Escolher outro momento'); b2.type = 'button'; b2.onclick = () => A.escolherOutro();
    nav.append(b1, b2); w.append(nav);
  }
  function aprendizado(p) {
    const S = A.S; const E = S.ex; const resp = E.resposta || {};
    const h = el('h3', 'aci-h'); h.append('Aprendizado', ' ', info('Reflexão depois de ver o que aconteceu. A resposta original não muda; esta reflexão fica ao lado dela e vai para a biblioteca de aprendizados.')); p.append(h);
    p.append(el('p', 'aci-rsum', `Decisão: ${resp.opcao === 'outra' ? resp.outra : resp.opcao_texto || '—'} · confiança ${resp.confianca ? resp.confianca + '%' : '—'}${resp.tempo_resposta_s != null ? ' · ' + n1(resp.tempo_resposta_s) + ' s' : ''}`));
    const r2 = E.reflexao2 || {}; const F = { decisao: r2.decisao || '', percebi: r2.percebi || '', deixei: r2.deixei || '', aprendi: r2.aprendi || '', farei: r2.farei || '' };
    const fs = el('fieldset', 'ac-ops'); fs.append(el('legend', null, 'Hoje, com o que você sabe agora, você…'));
    [['manteria', 'Manteria'], ['mudaria_parcial', 'Mudaria parcialmente'], ['mudaria_total', 'Mudaria completamente'], ['estudar', 'Preciso estudar']].forEach(([k, t]) => {
      const l = el('label', 'ac-op' + (F.decisao === k ? ' on' : '')); const r = el('input'); r.type = 'radio'; r.name = 'ac-r2'; r.checked = F.decisao === k;
      r.onchange = () => { F.decisao = k; fs.querySelectorAll('.ac-op').forEach((x) => x.classList.toggle('on', x.contains(r))); }; l.append(r, el('span', null, t)); fs.append(l);
    });
    p.append(fs);
    [['percebi', 'O que percebi'], ['deixei', 'O que deixei de perceber'], ['aprendi', 'O que aprendi'], ['farei', 'O que farei diferente']].forEach(([k, t]) => { const l = el('label', 'igl-f'); l.append(el('span', null, t)); const ta = el('textarea'); ta.rows = 2; ta.value = F[k]; ta.oninput = () => { F[k] = ta.value; }; l.append(ta); p.append(l); });
    const cb = (t, v) => { const l = el('label', 'ac-chk'); const i = el('input'); i.type = 'checkbox'; i.checked = v; l.append(i, document.createTextNode(' ' + t)); return [l, i]; };
    const [lb, ib] = cb('Guardar na biblioteca de aprendizados', true); const [lr, ir] = cb('Incluir na revisão espaçada', false);
    p.append(lb, lr);
    const ok = el('span', 'igl-nota');
    const sv = el('button', 'ac-b forte', 'Salvar reflexão'); sv.type = 'button';
    sv.onclick = () => { if (!F.decisao) { ok.textContent = 'Escolha uma das quatro opções.'; return; } A.post('academy2/refletir', Object.assign({ id: E.id, biblioteca: ib.checked, revisar: ir.checked }, F)).then((j) => { if (j.erro) { ok.textContent = j.erro; return; } E.reflexao2 = j.reflexao2; ok.textContent = 'Reflexão salva' + (ir.checked || F.decisao === 'estudar' ? ' e incluída na revisão.' : '.'); }); };
    p.append(sv, ok);
    if (window.IGLAcademy2) p.append(window.IGLAcademy2.vinculoEstrategia(E));
  }
  function acoesReplay(Rv) {
    const w = el('div', 'ac-acoes');
    const vai = (t) => { fechar(); A.irReplay(Rv.partida, Rv.r, Math.max(0, t)); };
    const b1 = el('button', 'ac-b', 'Assistir no Replay a partir do corte'); b1.type = 'button'; b1.onclick = () => vai(Rv.t - 1);
    w.append(b1);
    return w;
  }

  // ---------------------------------------------------------------- configurações do radar
  function abreConfig() {
    let pop = raiz.querySelector('.aci-cfg'); if (pop) { pop.remove(); return; }
    pop = el('div', 'aci-cfg'); pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Configurações do radar');
    const sit = A.S.ex.situacao;
    const redes = () => { salvaR(); const { F } = quadro(); desenhaRadar(sit, F); };
    const faixa = (rot, k, min, max, step) => { const l = el('label', 'aci-cf'); l.append(el('span', null, rot)); const i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = R[k]; i.oninput = () => { R[k] = +i.value; redes(); }; l.append(i); return l; };
    const chk = (rot, k) => { const l = el('label', 'aci-cf chk'); const i = el('input'); i.type = 'checkbox'; i.checked = !!R[k]; i.onchange = () => { R[k] = i.checked; redes(); }; l.append(i, el('span', null, rot)); return l; };
    const sel = (rot, k, ops) => { const l = el('label', 'aci-cf'); l.append(el('span', null, rot)); const s = el('select'); ops.forEach(([v, t]) => s.append(new Option(t, v))); s.value = R[k]; s.onchange = () => { R[k] = s.value; redes(); }; l.append(s); return l; };
    pop.append(el('b', null, 'Radar'), faixa('Brilho', 'brilho', 0.4, 1.4, 0.05), faixa('Contraste', 'contraste', 0.6, 1.6, 0.05), faixa('Marcadores', 'marcador', 0.6, 1.8, 0.1), faixa('Textos', 'texto', 0.6, 1.8, 0.1),
      faixa('Zoom', 'zoom', 1, 3, 0.25), sel('Centralizar', 'centro', [['mapa', 'Mapa inteiro'], ['voce', 'Em você'], ['time', 'No seu time']]),
      el('b', null, 'Camadas'), chk('Nomes das posições', 'nomes'), sel('Idioma das posições', 'idioma', [['pt', 'Português (seus nomes)'], ['en', 'Inglês (oficial)']]), chk('Usar meus apelidos', 'apelidos'),
      chk('Aliados', 'aliados'), chk('Adversários', 'advs'), chk('Direção dos aliados', 'direcao'), chk('Última posição vista', 'ultima'), chk('Idade da informação', 'idade'));
    const rs = el('button', 'ac-b', 'Restaurar padrão'); rs.type = 'button'; rs.onclick = () => { Object.assign(R, RAD0); salvaR(); pop.remove(); abreConfig(); redes(); };
    const fc = el('button', 'ac-b', 'Fechar'); fc.type = 'button'; fc.onclick = () => pop.remove();
    const ac = el('div', 'ac-acoes'); ac.append(rs, fc); pop.append(ac);
    raiz.append(pop);
  }

  // ---------------------------------------------------------------- teclado
  document.addEventListener('keydown', (ev) => {
    if (!raiz || !A || !A.S.ex) return;
    if (ev.key === 'Escape') { const pop = raiz.querySelector('.aci-cfg'); if (pop) { pop.remove(); return; } ev.preventDefault(); sair(); return; }
    if (A.S.ex.estado !== 'aberta') return;
    const emTexto = /TEXTAREA|INPUT|SELECT/.test((ev.target && ev.target.tagName) || '') && ev.target.type !== 'radio' && ev.target.type !== 'range';
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); responder(); return; }
    if (emTexto) return;
    const n = parseInt(ev.key, 10);
    if (n >= 1 && n <= A.S.ex.opcoes.length) { const r = raiz.querySelectorAll('input[name="ac-op"]')[n - 1]; if (r) { r.checked = true; r.dispatchEvent(new Event('change')); r.focus(); } }
  }, true);

  window.IGLAcademyIm = { abrir, fechar, aberto, desenha, regra_relogio: 'segundos restantes arredondados para cima (como o Replay 2D e o HUD do jogo)' };
})();
