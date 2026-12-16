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
    if (S.ex.estado === 'respondida' && S.pl && S.pl.id === S.ex.id && S.pl.ativo) { const q = quadroCont(); if (q) return { F: q, alvo: false, completo: true, cont: true }; }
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
    // celular: tamanho do mapa (compacto por padrão antes da resposta, para as alternativas caberem na tela)
    const LSM = 'igl.academy.mapa_mob'; let mm = null; try { mm = localStorage.getItem(LSM); } catch (e) { /* sem armazenamento */ }
    if (!['compacto', 'grande', 'oculto'].includes(mm)) mm = 'compacto';
    if (E.estado === 'respondida' && mm === 'oculto') mm = 'compacto';
    ['compacto', 'grande', 'oculto'].forEach((k) => raiz.classList.toggle('mm-' + k, k === mm));
    S.mapaMob = mm; S.setMapaMob = (v) => { try { localStorage.setItem(LSM, v); } catch (e) { /* sem armazenamento */ } atualizaQuadro(); };
    if (!sit) { raiz.append(topoSimples(), el('p', 'igl-nota aci-sem', 'A situação desta tentativa não está mais disponível neste PC.')); return; }
    // preparação: antes do relógio, ajustar o mapa sem ver a situação (exercício com tempo, ou celular)
    const precisaPrep = E.estado === 'aberta' && !S.prepOk && !E.iniciado && (E.tempo_limite > 0 || window.innerWidth <= 900);
    raiz.classList.toggle('prep', precisaPrep);
    if (precisaPrep) { raiz.append(topoSimples(), preparacao()); return; }
    const { F, alvo, completo } = quadro();
    raiz.append(cabecalho(sit, F, alvo));
    const esq = el('aside', 'aci-esq'); esq.setAttribute('aria-label', 'O que o seu time sabia');
    esq.append(painelTime(sit, F, completo));
    const centro = el('main', 'aci-centro'); centro.append(radarBox(sit, F));
    const dir = el('section', 'aci-dir');
    if (E.estado === 'respondida') revelacao(dir); else decisao(dir);
    const bot = el('footer', 'aci-bot'); bot.append(controles(sit, F, alvo));
    const mob = el('div', 'aci-mm'); mob.setAttribute('role', 'group'); mob.setAttribute('aria-label', 'Tamanho do mapa no celular');
    [['compacto', 'Compacto'], ['grande', 'Grande']].concat(E.estado === 'respondida' ? [] : [['oculto', 'Recolher']]).forEach(([k, t]) => {
      const b = el('button', 'aci-b' + (S.mapaMob === k ? ' on' : ''), t); b.type = 'button'; b.setAttribute('aria-pressed', String(S.mapaMob === k)); b.onclick = () => S.setMapaMob(k); mob.append(b);
    });
    mob.prepend(el('span', 'aci-mml', 'Mapa:'));
    bot.append(mob);
    // no celular, o painel do time fica recolhível e as alternativas vêm logo depois do radar
    const det = el('details', 'aci-esq-m'); det.append(el('summary', null, 'Seu time e adversários'), painelTime(sit, F, completo));
    raiz.append(esq, centro, bot, dir, det);
    if (E.estado !== 'respondida') iniciaTimer();
  }
  function preparacao() {
    const S = A.S; const E = S.ex;
    const w = el('section', 'aci-prep'); w.setAttribute('aria-label', 'Preparar exercício');
    w.append(el('h2', null, 'Preparar exercício'));
    w.append(el('p', null, E.tempo_limite ? `Você terá ${E.tempo_limite} s para escolher. O relógio começa quando você tocar em Começar e o mapa terminar de carregar.` : 'Sem limite de tempo. A situação aparece quando você tocar em Começar.'));
    w.append(el('p', 'igl-nota', 'Nada da situação é mostrado nesta etapa.'));
    const g = el('div', 'aci-prep-mapa'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Tamanho do mapa');
    g.append(el('span', 'aci-mml', 'Tamanho do mapa no celular:'));
    [['compacto', 'Compacto', 'mapa menor, todas as alternativas perto'], ['grande', 'Grande', 'mapa na largura da tela'], ['oculto', 'Recolher', 'só as alternativas; o mapa volta pelos botões "Mapa"']].forEach(([k, t, d]) => {
      const b = el('button', 'aci-b' + (S.mapaMob === k ? ' on' : ''), t); b.type = 'button'; b.title = d; b.setAttribute('aria-pressed', String(S.mapaMob === k)); b.onclick = () => S.setMapaMob(k); g.append(b);
    });
    w.append(g);
    w.append(el('p', 'igl-nota aci-prep-desk', 'No computador, o ⚙ do cabeçalho ajusta zoom, brilho e rótulos do radar depois de começar.'));
    const go = el('button', 'ac-b forte aci-prep-go', 'Começar'); go.type = 'button'; go.id = 'aci-comecar';
    go.onclick = () => { S.prepOk = true; S.tPedido = performance.now(); desenha(); };
    w.append(go);
    setTimeout(() => { try { go.focus(); } catch (e) { /* */ } }, 0);
    return w;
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
      el('span', 'aci-rels', alvo ? `${sit.mapa} · Round ${sit.round}` : F.cont ? `continuação +${n1(F.t_rel)} s · ${A.S.pl.persp === 'espectador' ? 'espectador' : 'visão do time'}` : `revendo · decisão em ${sit.relogio_txt}`));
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
    w.append(J.lista('Seu time · ' + sit.lado, base.aliados, J.aliado, { lado: sit.lado, perfil: F.cont ? 'academy_depois' : (A.S.ex.estado === 'respondida' ? 'academy_depois' : 'academy_antes'), semEquip: !!F.cont }));
    const esp = F.cont && A.S.pl && A.S.pl.persp === 'espectador';
    w.append(J.lista(esp ? 'Adversários · visão do espectador' : 'Adversários · o que o time sabia', base.adversarios, esp ? J.adversarioCompleto : J.adversario, { lado: outro(sit.lado), perfil: esp ? 'replay' : 'academy_depois' }));
    const inf = el('div', 'aci-inf');
    const c4 = base.c4 || sit.c4;
    inf.append(el('p', null, c4.plantada ? `C4 plantada${c4.site ? ' no ' + c4.site : ''}` : (sit.lado === 'TR' ? (c4.com_aliado ? 'C4 com o seu time' : 'C4 não está com um aliado vivo') : 'C4 não plantada')));
    inf.append(el('p', null, sit.compra_time ? `Compra: ${({ pistol: 'pistol', eco: 'eco', semi: 'half buy', force: 'force buy', full: 'full buy' })[sit.compra_time] || sit.compra_time}` : 'Compra: ' + (sit.compra_aviso || '—')));
    // null = sem dados para este instante (tentativa antiga, servidor sem killfeed): dizer que está indisponível, nunca "nenhum"
    let ab = Array.isArray(base.abates) ? base.abates : null;
    const f = el('div', 'aci-feed'); f.append(el('b', null, ab == null ? 'Histórico de abates indisponível neste instante' : ab.length ? `Abates até aqui (${ab.length})` : 'Nenhum abate até aqui'));
    if (ab == null) ab = [];
    // lista completa (sem corte), em ordem; rola quando não cabe e fica no abate mais recente
    const L = el('ol', 'aci-feed-l'); L.tabIndex = 0; L.setAttribute('aria-label', `Todos os abates até este instante (${ab.length})`);
    let marcou = false;
    ab.forEach((x) => {
      if (F.cont && !marcou && x.t_rel != null && x.t_rel >= 0) { marcou = true; L.append(el('li', 'aci-feed-sep', '— instante da decisão —')); }
      L.append(el('li', x.t_rel != null && x.t_rel < 0 ? 'antes' : '', `${x.relogio} · ${x.matador} → ${x.vitima}${x.troca ? ' (troca)' : ''}`));
    });
    if (ab.length) f.append(L);
    inf.append(f);
    // fica no abate mais recente; a dica aparece sempre que a lista não cabe (inclusive quando o painel do celular é aberto)
    const ajusta = () => {
      if (!L.isConnected || !L.clientHeight) return;
      const rola = L.scrollHeight > L.clientHeight + 1;
      if (rola && !L.classList.contains('rola')) { L.classList.add('rola'); f.querySelector('b').append(el('span', 'aci-feed-dica', ' · role para ver os anteriores')); }
      L.scrollTop = L.scrollHeight;
    };
    requestAnimationFrame(() => requestAnimationFrame(ajusta));
    if (window.ResizeObserver) new ResizeObserver(ajusta).observe(L);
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
    if (!A.S.pronto && A.S.ex && A.S.ex.estado === 'aberta') { img.addEventListener('load', marcaPronto, { once: true }); img.addEventListener('error', marcaPronto, { once: true }); setTimeout(marcaPronto, 4000); }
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
    if (S.ex.estado === 'respondida') { controlesCont(w); return w; }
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
      r.disabled = !S.pronto || (S.travada && S.escolha !== o.id);
      r.onchange = () => {
        if (!S.pronto || S.travada) { atualizaDecisao(); return; }
        const agora = performance.now();
        if (S.tEscolha == null) S.tEscolha = agora; else S.mudancas = (S.mudancas || 0) + 1;
        S.tUltima = agora; S.escolha = o.id;
        if (S.expirou) S.travada = true;   // sem escolha até o limite: a primeira depois dele vale e trava
        fs.querySelectorAll('.ac-op').forEach((x) => x.classList.toggle('on', x.contains(r)));
        outraBox.hidden = o.id !== 'outra';
        const c = document.getElementById('ac-confirma'); if (c) c.disabled = false;
        A.post('academy/escolha', { id: E.id, opcao: o.id, cliente_s: Math.round((agora - S.t0) / 10) / 100 }).then((j) => {
          if (j && j.travada && j.escolha) { S.escolha = j.escolha.opcao; S.travada = true; atualizaDecisao(); }
        }).catch(() => {});
        if (S.travada) atualizaDecisao(); else atualizaTimer();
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
    const confirma = el('button', 'ac-b forte aci-conf', 'Confirmar decisão'); confirma.type = 'button'; confirma.id = 'ac-confirma'; confirma.disabled = !S.escolha || !S.pronto; confirma.onclick = responder;
    const pular = el('button', 'ac-b', 'Pular'); pular.type = 'button'; pular.title = 'Sair sem responder'; pular.onclick = () => { A.pular(); };
    const ac = el('div', 'ac-acoes'); ac.append(confirma, pular); pe.append(ac);
    w.append(corpo, pe);
    atualizaTimer();
  }
  // ---- temporizador (relógio monotônico performance.now(); o servidor guarda o instante em que ficou utilizável) ----
  // Começa só quando radar, dados e alternativas estão na tela. No modo cronometrado: a escolha existente no limite
  // trava; sem escolha, a primeira depois do limite é aceita como "fora do tempo" e trava. A justificativa continua livre.
  let marcando = false;
  function marcaPronto() {
    const S = A.S; if (!S.ex || S.pronto || marcando || S.ex.estado !== 'aberta') return;
    if (!raiz || !raiz.querySelector('.ac-op')) { setTimeout(marcaPronto, 100); return; }
    marcando = true;
    const carregamento = S.tPedido ? Math.round(performance.now() - S.tPedido) : null;
    A.post('academy/pronto', { id: S.ex.id, carregamento_ms: carregamento }).then((j) => {
      marcando = false; if (!S.ex || j.erro) return;
      S.pronto = true; S.carregamento_ms = carregamento; S.t0 = performance.now() - (j.decorrido_s || 0) * 1000; S.ultTick = performance.now();
      if (j.escolha) { S.escolha = j.escolha.opcao; S.travada = true; S.expirou = !!j.escolha.fora_do_tempo; S.tEscolha = S.tEscolha || S.t0; }
      else if (j.limite_s && j.decorrido_s > j.limite_s) S.expirou = true;
      atualizaDecisao();
    }).catch(() => { marcando = false; });
  }
  function atualizaDecisao() { const d = raiz && raiz.querySelector('.aci-dir.aci-dec'); if (!d) return; const n = el('section', 'aci-dir'); decisao(n); d.replaceWith(n); iniciaTimer(); }
  document.addEventListener('visibilitychange', () => {   // janela minimizada ou outra aba: o tempo continua; fica registrado à parte
    const S = A && A.S; if (!S || !S.ex || S.ex.estado !== 'aberta' || !S.pronto) return;
    if (document.hidden) S.ocultoDesde = performance.now(); else if (S.ocultoDesde) { S.oculto = (S.oculto || 0) + (performance.now() - S.ocultoDesde); S.ocultoDesde = null; }
  });
  function iniciaTimer() {
    const S = A.S; const E = S.ex;
    atualizaTimer();
    if (E.estado !== 'aberta' || !S.pronto) return;
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      const agora = performance.now();
      if (S.ultTick) { const gap = agora - S.ultTick - 200; if (gap > (S.maxGap || 0)) S.maxGap = gap; }   // travamento da interface
      S.ultTick = agora;
      if (!E.tempo_limite) { atualizaTimer(); return; }
      const passado = (agora - S.t0) / 1000; S.restante = Math.max(0, E.tempo_limite - passado);
      if (S.restante <= 0) {
        if (S.escolha && !S.travada) { S.travada = true; atualizaDecisao(); return; }
        if (!S.escolha && !S.expirou) S.expirou = true;
      }
      atualizaTimer();
    }, 200);
  }
  function atualizaTimer() {
    const S = A.S; const E = S.ex; if (!E) return;
    const tb = document.getElementById('aci-timer'); const tx = document.getElementById('aci-tempo');
    const esc = S.tEscolha != null ? (S.tEscolha - S.t0) / 1000 : null;
    if (tb && !S.pronto) { tb.querySelector('b').textContent = '…'; tb.querySelector('span').textContent = 'Preparando'; }
    else if (tb) {
      const b = tb.querySelector('b');
      const sp = tb.querySelector('span');
      if (esc != null) { b.textContent = `${n1(esc.toFixed(1))} s`; tb.classList.add('ok'); sp.textContent = 'Decidido em'; }
      else if (S.expirou) { b.textContent = '0 s'; tb.classList.add('fim'); sp.textContent = 'Tempo esgotado'; }
      else if (sp.textContent !== 'Tempo para decidir') sp.textContent = 'Tempo para decidir';
      if (esc == null && !S.expirou) b.textContent = `${Math.ceil(S.restante == null ? E.tempo_limite : S.restante)} s`;
    }
    if (tx && !S.pronto) { tx.textContent = 'Preparando o exercício: o tempo começa quando o radar e as alternativas estiverem prontos.'; }
    else if (tx) {
      tx.textContent = S.travada && esc != null ? `Escolha travada no limite de ${E.tempo_limite} s${S.expirou ? ' (feita fora do tempo)' : ''}. Você pode terminar a justificativa e confirmar.` : esc != null ? `Decisão registrada em ${n1(esc.toFixed(1))} s${S.expirou ? ' (fora do tempo)' : ''}. A justificativa não conta no tempo.`
        : S.expirou ? 'Tempo esgotado: ainda dá para responder; fica registrado como fora do tempo.' : (E.tempo_limite ? 'O tempo para quando você escolhe uma alternativa.' : 'Sem limite de tempo.');
      tx.classList.toggle('fim', !!S.expirou && esc == null);
    }
  }
  function responder() {
    const S = A.S; if (!S.escolha || !S.pronto) return;
    const agora = performance.now();
    const r1 = (ms) => Math.round(ms / 100) / 10;
    const corpo = { id: S.ex.id, opcao: S.escolha, outra: S.outra, justificativa: S.just, expirou: !!S.expirou, confianca: S.conf,
      tempo_resposta_s: r1((S.tEscolha || agora) - S.t0), tempo_justificativa_s: r1(agora - (S.tUltima || S.tEscolha || agora)),
      tempo_ultima_escolha_s: r1((S.tUltima || S.tEscolha || agora) - S.t0), tempo_definitivo_s: r1(agora - S.t0), mudancas: S.mudancas || 0,
      tempo_oculto_s: r1((S.oculto || 0) + (S.ocultoDesde ? agora - S.ocultoDesde : 0)), maior_travamento_ms: Math.round(Math.max(0, S.maxGap || 0)), carregamento_ms: S.carregamento_ms };
    const b = document.getElementById('ac-confirma'); if (b) b.disabled = true;
    A.enviar(corpo);
  }

  // ---------------------------------------------------------------- revelação (4 áreas)
  const AREAS = [
    ['decisao', 'Decisão', [['minha', 'Minha decisão'], ['info', 'Informações disponíveis'], ['conf', 'Confiança'], ['just', 'Justificativa']]],
    ['exec', 'Execução real', [['imediatas', 'Consequências imediatas'], ['novas', 'Novas informações'], ['seq', 'Sequência histórica'], ['res', 'Resultado']]],
    ['analise', 'Análise', [['evid', 'Evidências'], ['alt', 'Alternativas'], ['lim', 'Limitações'], ['comp', 'Comparações objetivas'], ['coach', 'Coach']]],
    ['apr', 'Aprendizado', [['refl', 'Reflexão'], ['notas', 'Anotações'], ['rev', 'Revisões'], ['hist', 'Histórico de aprendizagem']]],
  ];
  function revelacao(w) {
    const S = A.S; const E = S.ex; const Rv = S.rev || {}; const resp = E.resposta || {};
    w.classList.add('aci-revp');
    const areas = AREAS.map((x) => (x[0] === 'decisao' && S.linha ? [x[0], x[1], [['linha', 'Linha do tempo']].concat(x[2])] : x));
    if (!S.area || !areas.some((x) => x[0] === S.area)) { S.area = S.linha ? 'decisao' : 'decisao'; S.sub = S.linha ? 'linha' : 'minha'; }
    const ar = areas.find((x) => x[0] === S.area);
    if (!ar[2].some(([k]) => k === S.sub)) S.sub = ar[2][0][0];
    const abas = el('div', 'ac-abas'); abas.setAttribute('role', 'tablist');
    areas.forEach(([k, t, subs]) => { const b = el('button', 'ac-b' + (S.area === k ? ' on' : ''), t); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(S.area === k)); b.onclick = () => { S.area = k; S.sub = subs[0][0]; redesRev(); }; abas.append(b); });
    const fav = el('button', 'ac-b fav' + (E.favorito ? ' on' : ''), E.favorito ? '★ Favorito' : '☆ Favoritar'); fav.type = 'button';
    fav.onclick = () => A.post('academy/favorito', { id: E.id, valor: !E.favorito }).then(() => { E.favorito = !E.favorito; redesRev(); });
    abas.append(fav); w.append(abas);
    const sub = el('div', 'aci-sub'); sub.setAttribute('role', 'tablist');
    ar[2].forEach(([k, t]) => { const b = el('button', 'aci-sb' + (S.sub === k ? ' on' : ''), t); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(S.sub === k)); b.onclick = () => { S.sub = k; redesRev(); }; sub.append(b); });
    w.append(sub);
    const p = el('div', 'aci-revc'); w.append(p);
    const fato = (t) => { const x = el('span', 'aci-tag fato', 'fato'); x.title = 'Registrado na demo'; return [x, document.createTextNode(' ' + t)]; };
    const sec = (t, d) => { const h = el('h3', 'aci-h'); h.append(t); if (d) h.append(' ', info(d)); p.append(h); };
    const ver = (t) => { const b = el('button', 'aci-ver', '▶'); b.type = 'button'; b.title = 'Ver no replay da revelação'; b.onclick = () => irPara(t); return b; };
    const evLista = (evs, vazio) => { if (!evs || !evs.length) { p.append(el('p', 'igl-nota', vazio || 'Nenhum evento registrado.')); return; } const L = el('ol', 'aci-evs'); evs.forEach((x) => { const li = el('li', 'ac-' + x.tipo); li.append(ver(x.depois_s), el('b', null, `+${n1(x.depois_s)} s · ${x.relogio}`), document.createTextNode(' ' + x.texto)); L.append(li); }); p.append(L); };
    const dl = (pares) => { const d = el('dl', 'aci-dl'); pares.forEach(([a, b]) => { if (b == null || b === '') return; d.append(el('dt', null, a), el('dd', null, String(b))); }); p.append(d); };
    const tp = E.tempos || {};
    const sit = E.situacao;
    switch (S.sub) {
      case 'linha': {
        sec('Linha do tempo: suas decisões × o que aconteceu', 'A reprodução sempre seguiu os eventos reais. Quando a sua escolha foi diferente do que o time fez, nada foi simulado.');
        const L = el('ol', 'ac-linha');
        (S.linha || []).forEach((x) => { const li = el('li'); li.append(el('b', null, `Ponto ${x.ponto} · ${x.relogio} · ${x.vivos ? x.vivos.join(' x ') : ''}`), el('span', null, `Sua decisão: ${x.decisao}${x.confianca ? ` (confiança ${x.confianca}%)` : ''}${x.tempo_resposta_s != null ? ` · ${n1(x.tempo_resposta_s)} s` : ''}`), el('span', 'igl-nota', `Depois: ${x.eventos_ate_proximo.length ? x.eventos_ate_proximo.join(' · ') : 'sem abates nem plant até o próximo ponto'}`)); L.append(li); });
        p.append(L); break;
      }
      case 'minha':
        sec('Minha decisão', 'Gravada antes da revelação; não muda depois.');
        p.append(el('p', 'ac-dec', resp.opcao === 'outra' ? `Outra decisão: ${resp.outra || '—'}` : (resp.opcao_texto || '—')));
        dl([['Instante', sit ? `${sit.relogio_txt} · ${sit.vivos.join(' x ')} · ${sit.lado}` : ''], ['Tempo até a primeira escolha', resp.tempo_resposta_s != null ? `${n1(resp.tempo_resposta_s)} s${resp.expirou ? ' (fora do tempo)' : ''}` : '—'],
          ['Confiança', resp.confianca ? resp.confianca + '%' : 'não informada'], ['Como o momento foi escolhido', E.selecao ? (({ evento: 'antes de um ponto de decisão', aleatorio: 'instante aleatório', replay: 'escolhido no Replay (resultado conhecido)' })[E.selecao.metodo] || E.selecao.metodo) : '']]);
        if (Rv.disponivel) { const q = el('p'); q.append(...fato(Rv.observado)); p.append(q, el('p', 'ac-cmp ' + (Rv.coincide === true ? 'ok' : Rv.coincide === false ? 'dif' : ''), Rv.comparacao)); }
        break;
      case 'info': {
        sec('Informações disponíveis no instante', 'É o que o painel da esquerda e o radar mostravam no instante da decisão.');
        if (sit) {
          const advs = sit.adversarios.filter((x) => x.vivo); const L = el('ul', 'aci-ul');
          [`${sit.vivos[0]} x ${sit.vivos[1]} · ${sit.relogio_tipo === 'bomba' ? 'C4 explode em ' : 'relógio '}${sit.relogio_txt} · placar ${sit.placar_corte || '—'}`,
            `Vistos agora: ${advs.filter((x) => x.conhecimento === 'visto agora').map((x) => x.rotulo).join(', ') || 'nenhum'}`,
            `Última posição vista: ${advs.filter((x) => x.conhecimento === 'última posição vista').map((x) => `${x.rotulo} (há ${n1(x.idade_s)} s)`).join(', ') || 'nenhuma'}`,
            `Sem informação: ${advs.filter((x) => x.conhecimento === 'desconhecido').map((x) => x.rotulo).join(', ') || 'nenhum'}`,
            `C4: ${sit.c4.plantada ? 'plantada' + (sit.c4.site ? ' no ' + sit.c4.site : '') : sit.lado === 'TR' ? (sit.c4.com_aliado ? 'com o seu time' : 'não está com um aliado vivo') : 'não plantada'}`,
            `Compra do seu time: ${sit.compra_time || sit.compra_aviso || '—'}`].forEach((t) => L.append(el('li', null, t)));
          p.append(L);
        }
        break;
      }
      case 'conf':
        sec('Confiança e tempos', 'Relógio monotônico da tela; o servidor guarda o instante em que o exercício ficou utilizável (sobrevive a recarregar e a sair com Esc).');
        dl([['Confiança registrada', resp.confianca ? resp.confianca + '%' : 'não informada'], ['Carregamento até ficar utilizável', tp.carregamento_ms != null ? `${n1((tp.carregamento_ms / 1000).toFixed(2))} s` : null],
          ['Limite configurado', tp.limite_s ? `${tp.limite_s} s` : 'sem limite'], ['Primeira escolha', tp.primeira_escolha_s != null ? `${n1(tp.primeira_escolha_s.toFixed(1))} s` : null],
          ['Última alteração', tp.ultima_alteracao_s != null ? `${n1(tp.ultima_alteracao_s.toFixed(1))} s` : null], ['Decisão definitiva (confirmar)', tp.decisao_definitiva_s != null ? `${n1(tp.decisao_definitiva_s.toFixed(1))} s` : null],
          ['Justificativa', resp.tempo_justificativa_s != null ? `${n1(resp.tempo_justificativa_s)} s` : null], ['Alterações de resposta', tp.alteracoes != null ? tp.alteracoes : resp.mudancas],
          ['Alterações bloqueadas depois do limite', tp.bloqueadas || null], ['Janela fora de foco', tp.cliente && tp.cliente.tempo_oculto_s ? `${n1(tp.cliente.tempo_oculto_s)} s` : null],
          ['Maior travamento da tela', tp.cliente && tp.cliente.maior_travamento_ms > 300 ? `${tp.cliente.maior_travamento_ms} ms` : null], ['Aberturas (recarregar/voltar)', tp.aberturas > 1 ? tp.aberturas : null]]);
        p.append(el('p', 'igl-nota', 'A calibração (confiança × acerto) só existirá quando houver avaliação validada das decisões.'));
        break;
      case 'just':
        sec('Justificativa');
        p.append(el('p', 'igl-nota', resp.pergunta_just || ''), el('p', 'ac-just-t', resp.justificativa || 'Sem justificativa.'));
        if (resp.opcao === 'outra') p.append(el('p', null, 'Decisão descrita: ' + (resp.outra || '—')));
        break;
      case 'imediatas': {
        sec('Consequências imediatas observadas', 'Comparação entre o instante da decisão e o fim do período. A sequência é histórica: aconteceu do mesmo jeito qualquer que fosse a sua resposta.');
        const comp = Rv.comparativo || [];
        if (!comp.length) { p.append(el('p', 'igl-nota', 'Indisponível para esta tentativa.')); break; }
        if (S.janela === undefined) S.janela = 10;
        const ch = el('div', 'aci-sub');
        comp.forEach((c) => { const b = el('button', 'aci-sb' + (S.janela === c.janela ? ' on' : ''), c.nome); b.type = 'button'; b.onclick = () => { S.janela = c.janela; redesRev(); }; ch.append(b); });
        p.append(ch);
        const c = comp.find((x) => x.janela === S.janela) || comp[1];
        const t = el('table', 'aci-tab'); const h = el('tr'); ['', 'No instante da decisão', c.janela ? `Ao fim de ${c.janela} s${c.fim_round_antes ? ' (round já terminado)' : ''}` : 'Fim do round'].forEach((x) => h.append(el('th', null, x))); t.append(h);
        const lin = (a, b, d) => { const r = el('tr'); [a, b, d].forEach((x) => r.append(el('td', null, String(x)))); t.append(r); };
        lin('Relógio', c.corte.relogio, c.fim.relogio); lin('Vivos (seu time x adversário)', c.corte.vivos.join(' x '), c.fim.vivos.join(' x ')); lin('Situação numérica', c.corte.situacao, c.fim.situacao);
        lin('C4', c.corte.c4, c.fim.c4); lin('Posições do seu time', c.corte.zonas_aliados, c.fim.zonas_aliados); lin('Vida somada dos aliados vivos', c.corte.hp_aliados, c.fim.hp_aliados);
        lin('Utilitárias dos aliados vivos', c.corte.utilitarias_aliados, c.fim.utilitarias_aliados); lin('Adversários já vistos pelo time', c.corte.adversarios_conhecidos, c.fim.adversarios_conhecidos);
        lin('Eventos no período', '—', `${c.eventos} (abates do seu time ${c.abates_meu}, do adversário ${c.abates_adv}, informações novas ${c.info_nova})`);
        p.append(t);
        evLista((Rv.eventos_pos || []).filter((x) => !c.janela || x.depois_s < c.janela), 'Nenhum abate, plant ou informação nova no período.');
        if (c.janela === 10 && Rv.consequencias && Rv.consequencias.deslocamentos.length) {
          const t2 = el('table', 'aci-tab'); const h2 = el('tr'); ['Aliado', 'Deslocamento em 10 s', 'De → para'].forEach((x) => h2.append(el('th', null, x))); t2.append(h2);
          Rv.consequencias.deslocamentos.forEach((d) => { const r = el('tr'); [d.jogador, `${n1(d.metros)} m em ${n1(d.ate_s)} s`, `${d.de || '—'} → ${d.para || '—'}`].forEach((x) => r.append(el('td', null, x))); t2.append(r); });
          p.append(t2);
        }
        p.append(el('p', 'igl-nota', Rv.aviso_historico || ''));
        break;
      }
      case 'novas':
        sec('Novas informações depois do corte', 'Adversários que o seu time viu pela primeira vez depois do instante da decisão.');
        evLista((Rv.novas_informacoes || []).map((x) => Object.assign({}, x, { depois_s: x.depois_s != null ? x.depois_s : 0 })), 'O time não viu nenhum adversário novo depois do corte.');
        break;
      case 'seq':
        sec('Sequência histórica por períodos', 'Só fatos da demo. Um acontecimento muito depois do corte não basta para julgar a decisão inicial.');
        if (!Rv.disponivel) { p.append(el('p', 'igl-nota', Rv.motivo || 'Replay indisponível.')); break; }
        (Rv.periodos || []).forEach((pz) => {
          const d = el('details', 'aci-per'); d.open = pz.eventos.length > 0 && pz.de < 20;
          d.append(el('summary', null, `${pz.nome} · ${pz.eventos.length} evento(s) · vivos ao fim ${pz.vivos_ao_fim.join(' x ')} · ${pz.relogio_fim}`));
          const L = el('ol', 'aci-evs'); pz.eventos.forEach((x) => { const li = el('li', 'ac-' + x.tipo); li.append(ver(x.depois_s), el('b', null, `+${n1(x.depois_s)} s · ${x.relogio}`), document.createTextNode(' ' + x.texto)); L.append(li); });
          if (!pz.eventos.length) L.append(el('li', 'igl-nota', 'Sem abates, plant ou informações novas.'));
          d.append(L); p.append(d);
        });
        break;
      case 'res': {
        sec('Resultado do round');
        if (!Rv.disponivel) { p.append(el('p', 'igl-nota', Rv.motivo || 'Indisponível.')); break; }
        const q = el('p', 'aci-fim'); q.append(...fato(`${Rv.ganhou ? 'Seu time venceu' : 'Seu time perdeu'} (${Rv.motivo}).`)); p.append(q);
        dl([['Partida', `${Rv.mapa} · ${Rv.data}`], ['Round', Rv.r], ['Placar final da partida', Rv.placar_final]]);
        if (Rv.rotulos && Object.keys(Rv.rotulos).length) p.append(el('p', 'igl-nota', 'Quem era quem: ' + Object.entries(Rv.rotulos).map(([x, y]) => `${x} = ${y}`).join(' · ')));
        p.append(el('p', 'igl-nota', 'O resultado não diz se a decisão era boa.'), acoesReplay(Rv));
        break;
      }
      case 'evid':
        sec('Evidências', 'Eventos registrados na demo depois do corte. ▶ leva o replay da revelação até o momento.');
        evLista(Rv.eventos_pos || [], 'Sem eventos depois do corte.');
        break;
      case 'alt': {
        sec('Alternativas apresentadas', 'Escolhidas só pelo estado no instante (lado, C4, vivos, relógio, compra, utilitárias e estratégia registrada). Nenhuma é a "certa" para o programa.');
        // validação assistida: a sua opinião sobre cada alternativa deste caso (fica neste PC, com histórico)
        const V = S.valAlt && S.valAlt.id === E.id ? S.valAlt : null;
        if (!V) { S.valAlt = { id: E.id, carregando: true }; A.get('validacao/alternativas', { tentativa: E.id }).then((j) => { S.valAlt = Object.assign({ id: E.id }, j); if (S.sub === 'alt') redesRev(); }); }
        const at = (V && V.atual) || {};
        const L = el('ul', 'ac-alts aci-val');
        (E.opcoes || []).forEach((o) => {
          const li = el('li', o.id === resp.opcao ? 'on' : '');
          li.append(el('span', 'aci-val-t', o.texto + (o.id === resp.opcao ? ' — sua escolha' : '')));
          if (o.id !== 'outra') {
            const g = el('span', 'aci-val-b'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Sua avaliação de: ' + o.texto);
            [['adequada', 'Adequada'], ['redundante', 'Redundante'], ['inadequada', 'Inadequada']].forEach(([m, t]) => {
              const cur = at[o.id] && at[o.id].marca === m;
              const b = el('button', 'aci-sb' + (cur ? ' on' : ''), t); b.type = 'button'; b.setAttribute('aria-pressed', String(!!cur));
              b.onclick = () => { const obs = (li.querySelector('input') || {}).value || ''; A.post('validacao/alternativa', { tentativa: E.id, opcao: o.id, marca: m, obs }).then(() => { S.valAlt = null; redesRev(); }); };
              g.append(b);
            });
            const ob = el('input', 'aci-val-o'); ob.type = 'text'; ob.placeholder = 'Observação (opcional)'; ob.value = (at[o.id] && at[o.id].obs) || ''; ob.setAttribute('aria-label', 'Observação sobre ' + o.texto);
            li.append(g, ob);
          }
          L.append(li);
        });
        p.append(L);
        const sg = el('div', 'aci-val-sug'); const si = el('input', 'aci-val-o'); si.type = 'text'; si.placeholder = 'Alternativa que faltou neste instante'; si.setAttribute('aria-label', 'Sugerir alternativa ausente');
        const so = el('input', 'aci-val-o'); so.type = 'text'; so.placeholder = 'Por quê? (opcional)'; so.setAttribute('aria-label', 'Observação da sugestão');
        const sb = el('button', 'ac-b', 'Sugerir alternativa ausente'); sb.type = 'button';
        sb.onclick = () => { if (!si.value.trim()) { si.focus(); return; } A.post('validacao/alternativa', { tentativa: E.id, marca: 'sugestao', texto: si.value, obs: so.value }).then(() => { S.valAlt = null; redesRev(); }); };
        sg.append(si, so, sb); p.append(sg);
        if (V && (V.sugestoes || []).length) { const L3 = el('ul', 'aci-ul'); V.sugestoes.forEach((x) => L3.append(el('li', null, `Sugerida por você: ${x.texto}${x.obs ? ' — ' + x.obs : ''}`))); p.append(L3); }
        p.append(el('p', 'igl-nota', (V && V.aviso) || 'A sua marcação vale para este caso, neste PC. Não é uma validação estatística e não muda as regras automaticamente.' + (V && V.historico ? ` Marcações registradas neste exercício: ${V.historico.length}.` : '')));
        if ((E.alternativas_omitidas || []).length) { p.append(el('h3', 'aci-h', 'Não apresentadas neste instante')); const L2 = el('ul', 'aci-ul'); E.alternativas_omitidas.forEach((o) => L2.append(el('li', null, `${o.texto}: ${o.motivo}`))); p.append(L2); }
        break;
      }
      case 'lim': {
        sec('Limitações');
        const L = el('ul', 'aci-ul');
        ['Sem paredes, linha de visão nem altura nos dados gravados: "visto" vem da tabela de visibilidade da demo; regiões e "observado" são aproximações.',
          'Regiões automáticas são propostas geométricas, não limites validados.', `Ações registradas mais de ${Rv.horizonte_s || 20} s depois do corte não são usadas para comparar a decisão.`,
          'Não há rubrica validada: nenhuma decisão recebe nota.', 'A sequência é histórica; não mostra o que aconteceria com outra escolha.', `Precisão: eventos 0,01 s, posições 0,25 s, relógio arredondado para cima.`].forEach((t) => L.append(el('li', null, t)));
        p.append(L); break;
      }
      case 'comp': {
        sec('Comparações objetivas', 'Só comparações que os dados permitem, sem atribuir causa à sua escolha.');
        const L = el('ul', 'aci-ul');
        L.append(el('li', null, Rv.comparacao || '—'));
        if (Rv.acao_t_depois != null) L.append(el('li', null, `Ação registrada do time/adversário: ${n1(Rv.acao_t_depois)} s depois do corte (horizonte: ${Rv.horizonte_s} s).`));
        if (tp.limite_s) L.append(el('li', null, `Tempo até a primeira escolha ${tp.primeira_escolha_s != null ? n1(tp.primeira_escolha_s.toFixed(1)) : '—'} s × limite ${tp.limite_s} s${resp.expirou ? ' (fora do tempo)' : ''}.`));
        const c10 = (Rv.comparativo || []).find((x) => x.janela === 10); if (c10) L.append(el('li', null, `Situação numérica: ${c10.corte.situacao} no corte → ${c10.fim.situacao} 10 s depois (histórico).`));
        p.append(L); break;
      }
      case 'coach':
        coachPainel(p); break;
      case 'refl':
        aprendizado(p); break;
      case 'notas': {
        sec('Anotações', 'Texto livre seu, guardado com a tentativa.');
        const ta = el('textarea'); ta.rows = 6; ta.value = E.reflexao || ''; ta.setAttribute('aria-label', 'Anotações');
        const ok = el('span', 'igl-nota'); const b = el('button', 'ac-b forte', 'Salvar anotações'); b.type = 'button';
        b.onclick = () => A.post('academy/reflexao', { id: E.id, texto: ta.value }).then(() => { E.reflexao = ta.value; ok.textContent = 'Anotações salvas.'; });
        p.append(ta, b, ok); break;
      }
      case 'rev': {
        sec('Revisões', 'Revisão espaçada em 1, 3, 7, 14, 30 e 60 dias. Revisões não contam como progresso estratégico.');
        const box = el('div'); p.append(box); box.append(el('p', 'igl-nota', 'Carregando…'));
        A.get('academy2/revisoes').then((j) => {
          box.replaceChildren(); const x = (j.revisoes || []).find((r) => r.origem === E.id || r.origem === (E.revisao || {}).origem);
          if (x) box.append(el('p', null, `Em revisão: próxima em ${x.pendente ? 'hoje' : x.proxima} (intervalo ${x.intervalo} dias, ${x.revisoes} revisão(ões) feitas).`));
          else { const b = el('button', 'ac-b forte', 'Incluir na revisão espaçada'); b.type = 'button'; b.onclick = () => A.post('academy2/revisao/incluir', { id: E.id }).then(() => redesRev()); box.append(el('p', null, 'Este exercício não está em revisão.'), b); }
        });
        break;
      }
      case 'hist': {
        sec('Histórico de aprendizagem', 'Reflexões anteriores deste exercício e outras tentativas no mesmo round.');
        (E.reflexoes_anteriores || []).forEach((r) => p.append(el('p', 'aci-rsum', `${(r.quando || '').replace('T', ' ')} · ${({ manteria: 'Manteria', mudaria_parcial: 'Mudaria parcialmente', mudaria_total: 'Mudaria completamente', estudar: 'Preciso estudar' })[r.decisao] || r.decisao}${r.aprendi ? ' · aprendi: ' + r.aprendi : ''}`)));
        if (E.reflexao2) p.append(el('p', 'aci-rsum', `Atual · ${E.reflexao2.decisao}${E.reflexao2.aprendi ? ' · aprendi: ' + E.reflexao2.aprendi : ''}`));
        const box = el('div'); p.append(box);
        A.get('academy/historico').then((j) => {
          const xs = (j.tentativas || []).filter((x) => x.id !== E.id && x.estado === 'respondida' && x.mapa === Rv.mapa && x.r === Rv.r);
          box.append(el('h3', 'aci-h', `Outras tentativas neste round (${xs.length})`));
          xs.slice(0, 10).forEach((x) => box.append(el('p', 'igl-nota', `${x.criada.replace('T', ' ').slice(0, 16)} · ${x.relogio} · ${x.decisao || '—'}${x.reflexao ? ' · com reflexão' : ''}`)));
        });
        break;
      }
      default: break;
    }
    const nav = el('div', 'ac-acoes aci-nav');
    const b1 = el('button', 'ac-b forte', 'Próximo exercício'); b1.type = 'button'; b1.onclick = () => A.proximo();
    const b2 = el('button', 'ac-b', 'Escolher outro momento'); b2.type = 'button'; b2.onclick = () => A.escolherOutro();
    nav.append(b1, b2); w.append(nav);
  }
  function redesRev() { const d = raiz && raiz.querySelector('.aci-dir'); if (!d) { desenha(); return; } const n = el('section', 'aci-dir'); revelacao(n); d.replaceWith(n); }
  function coachPainel(p) {
    const S = A.S; const E = S.ex;
    const h = el('h3', 'aci-h'); h.append('Coach', ' ', info('Leitura automática feita por regras fixas, sem nota. Cada frase diz se é um fato da demo, um valor calculado, uma leitura por regra ou uma hipótese. Integração com modelos de linguagem: preparada e desligada.')); p.append(h);
    if (!S.coach || S.coach.id !== E.id) { p.append(el('p', 'igl-nota', 'Montando a análise…')); A.get('academy2/coach', { id: E.id }).then((j) => { S.coach = j; if (S.sub === 'coach') redesRev(); }); return; }
    const C = S.coach; if (C.erro) { p.append(el('p', 'igl-erro', C.erro)); return; }
    const TAG = { fato: 'Fato', calculo: 'Calculado', interpretacao: 'Leitura por regra', hipotese: 'Hipótese', recomendacao: 'Sugestão de estudo' };
    const tec = el('label', 'ac-chk aci-tec'); const ci = el('input'); ci.type = 'checkbox'; ci.checked = !!S.coachTec; ci.onchange = () => { S.coachTec = ci.checked; redesRev(); };
    tec.append(ci, document.createTextNode(' Ver detalhes técnicos (origem de cada frase, regras e valores)')); p.append(tec);
    const ABERTAS = ['resumo', 'informacoes', 'decisao', 'justificativa', 'confianca', 'alteracoes', 'perguntas', 'aprendizado'];
    Object.entries(C.secoes).forEach(([k, its]) => {
      if (!its.length) return;
      const d = el('details', 'aci-per aci-cs aci-cs-' + k); d.open = ABERTAS.includes(k) || (k === 'evidencias' && its.length <= 4);
      d.append(el('summary', null, `${C.titulos[k] || k}${its.length > 1 ? ` (${its.length})` : ''}`));
      const L = el('ul', 'aci-coach');
      its.forEach((it) => {
        const li = el('li', 'aci-ci ' + it.tipo);
        if (it.tipo !== 'fato' || S.coachTec) li.append(el('span', 'aci-tag ' + it.tipo, TAG[it.tipo] || it.tipo), document.createTextNode(' '));
        li.append(document.createTextNode(it.texto));
        if (S.coachTec) {
          const o = (it.origem || []).map((x) => `${x.fonte}: ${x.campo}${x.t != null ? ' @' + n1((+x.t).toFixed(2)) + ' s' : ''}${x.valor != null ? ' = ' + JSON.stringify(x.valor) : ''}`).join(' · ');
          li.append(el('small', 'aci-orig', `[${it.id}] ${o || 'sem origem de dados (texto fixo)'}${it.regra ? ' · regra: ' + it.regra : ''}`));
        }
        L.append(li);
      });
      d.append(L); p.append(d);
    });
    p.append(el('p', 'igl-nota', 'Sem nota: não há critério validado para dizer qual decisão era melhor. Uma decisão diferente da que o time tomou não é erro.'));
  }
  function aprendizado(p) {
    const S = A.S; const E = S.ex; const resp = E.resposta || {};
    const h = el('h3', 'aci-h'); h.append('Reflexão', ' ', info('Depois de ver o que aconteceu. A resposta original não muda; esta reflexão fica ao lado dela e vai para a biblioteca de aprendizados.')); p.append(h);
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
    sv.onclick = () => { if (!F.decisao) { ok.textContent = 'Escolha uma das quatro opções.'; return; } A.post('academy2/refletir', Object.assign({ id: E.id, biblioteca: ib.checked, revisar: ir.checked }, F)).then((j) => { if (j.erro) { ok.textContent = j.erro; return; } if (E.reflexao2) E.reflexoes_anteriores = (E.reflexoes_anteriores || []).concat([E.reflexao2]); E.reflexao2 = j.reflexao2; ok.textContent = 'Reflexão salva' + (ir.checked || F.decisao === 'estudar' ? ' e incluída na revisão.' : '.'); }); };
    p.append(sv, ok);
    if (window.IGLAcademy2) p.append(window.IGLAcademy2.vinculoEstrategia(E));
  }
  function acoesReplay(Rv) {
    const w = el('div', 'ac-acoes');
    const vai = (t) => { fechar(); A.irReplay(Rv.partida, Rv.r, Math.max(0, t)); };
    const b1 = el('button', 'ac-b', 'Abrir no Replay 2D completo'); b1.type = 'button'; b1.onclick = () => vai(Rv.t - 1);
    w.append(b1);
    return w;
  }

  // ---------------------------------------------------------------- player da continuação (só depois da resposta)
  // Os quadros posteriores ao corte vêm de academy2/continuacao, que o servidor só libera para tentativa respondida.
  function pl() { const S = A.S; if (!S.pl || S.pl.id !== S.ex.id) S.pl = { id: S.ex.id, persp: 'time', i: 0, vel: 1, loop: false, de: 0, ate: null, play: false, cont: {} }; return S.pl; }
  function contAtual() { const P = pl(); return P.cont[P.persp]; }
  function carregaCont(cb) {
    const P = pl(); if (P.cont[P.persp] || P.carregando) { if (cb) cb(); return; }
    P.carregando = true;
    A.get('academy2/continuacao', { id: A.S.ex.id, perspectiva: P.persp }).then((j) => { P.carregando = false; if (j.erro) { P.erro = j.erro; } else P.cont[P.persp] = j; if (cb) cb(); else atualizaQuadro(); });
  }
  function quadroCont() {
    const C = contAtual(); if (!C || !C.quadros.length) return null; const P = pl();
    const q = C.quadros[Math.max(0, Math.min(C.quadros.length - 1, P.i))];
    return { t_rel: q.t_rel, relogio_txt: q.relogio_txt, relogio_tipo: q.relogio_tipo, vivos: q.vivos, cont: true,
      aliados: q.al.map(([rot, x, y, vida, vivo, yaw]) => ({ rotulo: rot, x, y, vida, vivo, yaw, voce: rot === 'Você', inventario: [] })),
      adversarios: q.ad.map(([rot, x, y, vida, vivo, con, idade]) => ({ rotulo: rot, x, y, vida, vivo, conhecimento: con === 'espectador' ? 'visto agora' : con, idade_s: idade, visto_relogio: '' })),
      abates: Array.isArray(C.abates) && q.n_abates != null ? C.abates.slice(0, q.n_abates) : null, c4: { plantada: q.relogio_tipo === 'bomba' } };
  }
  function tocarCont() {
    const P = pl(); const C = contAtual(); if (!C) return; pararRev();
    P.play = true;
    const passo = (C.passo || 0.5) * 1000 / P.vel;
    play = setInterval(() => {
      const fimI = P.ate != null ? Math.round(P.ate / C.passo) : C.quadros.length - 1;
      P.i++;
      if (P.i > fimI) { if (P.loop) P.i = Math.round(P.de / C.passo); else { P.i = fimI; P.play = false; pararRev(); } }
      atualizaQuadro();
    }, passo);
    atualizaQuadro();
  }
  function irPara(seg) { const P = pl(); P.ativo = true; carregaCont(() => { const C = contAtual(); if (!C) return; pararRev(); P.play = false; P.i = Math.round(Math.max(0, seg - 1) / C.passo); atualizaQuadro(); }); }
  function controlesCont(w) {
    const P = pl(); const C = contAtual();
    const bt = (t, fn, d, cls) => { const b = el('button', 'aci-b ' + (cls || ''), t); b.type = 'button'; b.onclick = fn; if (d) { b.title = d; b.setAttribute('aria-label', d); } return b; };
    if (!P.ativo) { w.append(bt('▶ Assistir a continuação', () => { P.ativo = true; carregaCont(() => { atualizaQuadro(); }); }, 'Assistir o que aconteceu depois do corte aqui mesmo', 'forte'), el('span', 'aci-inst aci-inst-q', 'Continuação histórica da demo, dentro do Academy')); return; }
    if (!C) { w.append(el('span', 'aci-inst', P.erro || 'Carregando a continuação…')); return; }
    const n = C.quadros.length - 1;
    w.append(bt('⟲', () => { pararRev(); P.play = false; P.i = 0; atualizaQuadro(); }, 'Voltar ao instante da decisão'),
      bt('◀', () => { pararRev(); P.play = false; P.i = Math.max(0, P.i - 1); atualizaQuadro(); }, 'Quadro anterior'),
      bt(P.play ? '⏸' : '▶', () => { if (P.play) { P.play = false; pararRev(); atualizaQuadro(); } else tocarCont(); }, P.play ? 'Pausar' : 'Reproduzir', 'forte'),
      bt('▶|', () => { pararRev(); P.play = false; P.i = Math.min(n, P.i + 1); atualizaQuadro(); }, 'Próximo quadro'));
    const vel = el('select', 'aci-sel'); vel.setAttribute('aria-label', 'Velocidade'); [0.25, 0.5, 1, 2].forEach((v) => vel.append(new Option(`${n1(v)}x`, v))); vel.value = String(P.vel);
    vel.onchange = () => { P.vel = +vel.value; if (P.play) tocarCont(); };
    const per = el('select', 'aci-sel'); per.setAttribute('aria-label', 'Período'); per.append(new Option('Round todo', ''));
    (C.periodos || []).forEach((x) => { if (x.de <= C.duracao) per.append(new Option(x.nome, `${x.de}:${Math.min(x.ate, C.duracao)}`)); });
    per.value = P.ate != null ? `${P.de}:${P.ate}` : ''; per.onchange = () => { if (!per.value) { P.de = 0; P.ate = null; } else { const [a, b] = per.value.split(':').map(Number); P.de = a; P.ate = b; P.i = Math.round(a / C.passo); } atualizaQuadro(); };
    const loop = bt(P.loop ? '🔁 Repetindo' : '🔁', () => { P.loop = !P.loop; atualizaQuadro(); }, 'Repetir o período escolhido', P.loop ? 'on' : '');
    const persp = el('select', 'aci-sel'); persp.setAttribute('aria-label', 'Perspectiva'); [['time', 'Visão do time'], ['espectador', 'Visão do espectador']].forEach(([v, t]) => persp.append(new Option(t, v))); persp.value = P.persp;
    persp.onchange = () => { P.persp = persp.value; carregaCont(() => atualizaQuadro()); };
    w.append(vel, per, loop, persp);
    const tl = el('div', 'aci-tl');
    const sl = el('input'); sl.type = 'range'; sl.min = 0; sl.max = n; sl.value = P.i; sl.className = 'aci-sl2'; sl.setAttribute('aria-label', 'Linha do tempo da continuação');
    sl.oninput = () => { pararRev(); P.play = false; P.i = +sl.value; atualizaQuadro(); };
    tl.append(sl);
    (C.marcas || []).forEach((m) => { const k = el('button', 'aci-mk ' + m.tipo + (m.lado ? ' ' + m.lado : '')); k.type = 'button'; k.style.left = `${(m.t_rel / Math.max(0.01, C.duracao)) * 100}%`; k.title = `+${n1(m.t_rel)} s · ${m.texto}`; k.setAttribute('aria-label', k.title); k.onclick = () => { pararRev(); P.play = false; P.i = Math.round(m.t_rel / C.passo); atualizaQuadro(); }; tl.append(k); });
    w.append(tl);
    const q = C.quadros[P.i];
    w.append(el('span', 'aci-inst', `+${n1(q.t_rel)} s · ${q.relogio_txt} · ${q.vivos.join(' x ')}`));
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
    if (raiz.classList.contains('prep')) { if (ev.key === 'Enter') { const g = document.getElementById('aci-comecar'); if (g) { ev.preventDefault(); g.click(); } } return; }
    const emTexto = /TEXTAREA|INPUT|SELECT/.test((ev.target && ev.target.tagName) || '') && ev.target.type !== 'radio' && ev.target.type !== 'range';
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); responder(); return; }
    if (emTexto) return;
    const n = parseInt(ev.key, 10);
    if (n >= 1 && n <= A.S.ex.opcoes.length) { const r = raiz.querySelectorAll('input[name="ac-op"]')[n - 1]; if (r) { r.checked = true; r.dispatchEvent(new Event('change')); r.focus(); } }
  }, true);

  window.IGLAcademyIm = { abrir, fechar, aberto, desenha, regra_relogio: 'segundos restantes arredondados para cima (como o Replay 2D e o HUD do jogo)' };
})();
