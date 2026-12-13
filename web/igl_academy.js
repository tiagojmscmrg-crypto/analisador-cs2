/* IGL Academy — central de treino e ligação com o modo imersivo (web/igl_academy_im.js).
   Antes da resposta, a tela só recebe do servidor o estado filtrado no corte (visão do time, nomes trocados por rótulos,
   nada posterior ao corte) e um identificador opaco. A revelação só chega depois que a resposta original foi gravada.
   Sem pontuação de decisões: comparação descritiva. */
(function () {
  'use strict';
  const LS = 'igl.academy';
  const st = (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } })();
  st.tempo = st.tempo == null ? 0 : st.tempo;
  const salva = () => { try { localStorage.setItem(LS, JSON.stringify({ tempo: st.tempo, atual: st.atual || null, filtro: st.filtro || 'todos' })); } catch (e) { /* */ } };
  const S = { ex: null, rev: null, escolha: null, outra: '', just: '', t0: 0, tEscolha: null, tUltima: null, mudancas: 0, restante: null, expirou: false, aba: 'decisao',
    partidas: null, selK: '', selR: '', revIdx: null, carregando: false, erro: '', hist: null, conf: null, linha: null, nota: '', opc: null, evol: null, fora: false, contSessao: 0,
    cfg: { modalidade: 'decisao_rapida', selecao: 'aleatorio', resultado: 'cego', situacao: '', mapa: '' } };
  let C = null; let raiz = null;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const btn = (txt, cls, fn, dica) => { const b = el('button', 'ac-b ' + (cls || ''), txt); b.type = 'button'; b.onclick = fn; if (dica) { b.title = dica; b.setAttribute('aria-label', dica); } return b; };
  const get = (rota, q) => fetch('/api/igl/' + rota + (q ? '?' + new URLSearchParams(q).toString() : '')).then((r) => r.json());
  const post = (rota, corpo) => fetch('/api/igl/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) }).then((r) => r.json());
  const info = (t) => (window.csInfo ? window.csInfo(t) : Object.assign(el('span', null, 'ⓘ'), { title: t }));

  // ligações usadas pelo modo imersivo
  const IM = {
    S, post, get,
    saiu: () => { S.fora = true; desenha(); },
    pular: () => { window.IGLAcademyIm.fechar(); st.atual = null; salva(); S.ex = null; S.fora = false; desenha(); },
    enviar: (corpo) => enviar(corpo),
    proximo: () => { st.atual = null; salva(); const ult = S.ultimoPedido || {}; S.ex = null; if (ult.guiado) iniciaGuiado({}); else inicia2(ult.extra || {}); },
    escolherOutro: () => { window.IGLAcademyIm.fechar(); st.atual = null; salva(); S.ex = null; S.fora = false; desenha(); },
    irReplay: (k, r, t) => { if (window.abMostrar) window.abMostrar('replay'); setTimeout(() => { if (window.rpIrPara) window.rpIrPara(r, t, k, true); }, 60); S.fora = true; },
    progresso: () => (S.contSessao ? `Exercício ${S.contSessao} desta sessão` : ''),
  };

  function tela(aba, api) {
    C = api; raiz = el('div', 'ac acx'); raiz.setAttribute('aria-live', 'polite');
    if (aba === 'academy_hist') { S.hist = null; historico(); return raiz; }
    if (aba === 'academy_mem' && window.IGLAcademy2) { raiz.append(window.IGLAcademy2.memoria(api)); return raiz; }
    if (aba === 'academy_bib' && window.IGLAcademy2) { raiz.append(window.IGLAcademy2.biblioteca(api)); return raiz; }
    if (aba === 'academy_evol' && window.IGLAcademy2) { raiz.append(window.IGLAcademy2.evolucao(api)); return raiz; }
    if (!S.ex && st.atual && !S.carregando) { S.tPedido = performance.now(); S.carregando = true; S.fora = false; get('academy/abrir', { id: st.atual }).then(aplicaAbrir).catch(() => { S.carregando = false; st.atual = null; salva(); desenha(); }); }
    desenha(); return raiz;
  }
  function aplicaAbrir(j) {
    S.carregando = false;
    if (j.erro) { S.erro = j.erro; st.atual = null; salva(); desenha(); return; }
    if (j.tentativa) { S.prepOk = false; S.ex = j.tentativa; S.rev = j.revelacao; S.aba = 'decisao'; S.revIdx = null; } else { novoEx(j); return; }
    Object.assign(S, { pronto: false, travada: false, oculto: 0, maxGap: 0 });
    desenha();
  }
  function desenha() {
    if (!raiz) return; raiz.replaceChildren();
    if (S.carregando) { raiz.append(el('p', 'igl-nota', 'Carregando…')); return; }
    if (S.erro) raiz.append(el('p', 'igl-erro', S.erro));
    if (S.ex && !S.fora && window.IGLAcademyIm) { window.IGLAcademyIm.abrir(IM); }
    else if (window.IGLAcademyIm && window.IGLAcademyIm.aberto()) window.IGLAcademyIm.fechar();
    inicio();
  }

  // ---------------------------------------------------------------- central de treino
  function inicio() {
    const w = el('div', 'acx-ini');
    const topo = el('div', 'acx-topo');
    const h = el('h2', 'acx-tit'); h.append('IGL Academy ', info('Treino com momentos reais das suas demos. Antes de responder você vê só o que o seu time sabia; nomes reais e o resultado aparecem depois. As decisões não recebem nota.')); topo.append(h);
    if (!S.evol) { if (!S.pedEvol) { S.pedEvol = true; get('academy2/evolucao').then((j) => { S.evol = j; S.pedEvol = false; desenha(); }).catch(() => { S.pedEvol = false; }); } }
    else {
      const E = S.evol; const ind = el('div', 'acx-ind');
      const it = (a, b, d) => { const x = el('div', 'acx-indc'); x.append(el('b', null, b == null ? '—' : String(b)), el('span', null, a)); if (d) x.title = d; ind.append(x); };
      it('decisões', E.decisoes); it('exercícios de memória', E.memoria); it('revisões para hoje', E.revisoes_pendentes); it('confiança média', E.confianca_media != null ? E.confianca_media + '%' : null, `${E.confianca_registrada} registro(s)`);
      it('último treino', E.ultimo ? E.ultimo.slice(0, 10).split('-').reverse().join('/') : null);
      topo.append(ind);
    }
    w.append(topo);
    if (S.ex) {
      const b = el('div', 'acx-andamento');
      b.append(el('span', null, S.ex.estado === 'respondida' ? 'Revelação aberta' : 'Exercício em andamento'), btn('Voltar ao exercício', 'forte', () => { S.fora = false; desenha(); }),
        btn('Descartar', '', () => { st.atual = null; salva(); S.ex = null; S.fora = false; desenha(); }, 'Fechar sem responder (a tentativa fica no histórico como sem resposta)'));
      w.append(b);
    }
    const cont = (k) => (S.evol && S.evol.por_modalidade ? S.evol.por_modalidade[k] || 0 : null);
    const tiles = el('div', 'ac-cards acx-tiles');
    const tile = (tit, desc, acao, rot, n, cls) => {
      const t = el('section', 'acx-tile ' + (cls || ''));
      const hh = el('div', 'acx-th'); hh.append(el('h3', null, tit)); if (n != null) hh.append(el('span', 'acx-n', `${n} feito${n === 1 ? '' : 's'}`)); t.append(hh);
      t.append(el('p', null, desc));
      if (acao) t.append(btn(rot, 'forte', acao));
      return t;
    };
    tiles.append(
      tile('Decisão rápida', '5 s para decidir num momento das suas partidas.', () => inicia2({ modalidade: 'decisao_rapida', tempo_limite: 5 }), 'Começar', cont('decisao_rapida')),
      tile('Análise profunda', 'Sem tempo; justificativa e reflexão completas.', () => inicia2({ modalidade: 'analise_profunda', tempo_limite: 0 }), 'Começar', cont('analise_profunda')),
      tile('Round completo', 'Vários pontos de decisão no mesmo round; resultado só no fim.', () => iniciaGuiado(S.selK && S.selR ? { partida: +S.selK, r: +S.selR } : {}), 'Começar', cont('round_guiado')),
      revisar(),
      tile('Memória tática', 'Assista 5–30 s, o mapa some e você responde o que lembra.', () => C.irPara('academy_mem'), 'Abrir', S.evol ? S.evol.memoria : null),
      tile('Minha evolução', 'Tempo de treino, confiança, revisões e memória.', () => C.irPara('academy_evol'), 'Ver'),
      favoritos(),
    );
    w.append(tiles);
    w.append(personalizado());
    w.append(el('p', 'acx-breve', 'Desafio profissional ainda não está disponível.'));
    raiz.append(w);
  }
  function revisar() {
    const t = el('section', 'acx-tile acx-rev');
    const hh = el('div', 'acx-th'); hh.append(el('h3', null, 'Revisar minhas partidas')); t.append(hh);
    const pend = S.evol ? S.evol.revisoes_pendentes : (S.opc ? S.opc.pendentes : 0);
    if (!S.partidas) { t.append(el('p', 'igl-nota', 'Carregando partidas…')); if (!S.pedPart) { S.pedPart = true; get('academy/partidas').then((j) => { S.partidas = j.partidas || []; S.pedPart = false; desenha(); }); } return t; }
    if (!S.partidas.length) { t.append(el('p', null, 'Nenhuma demo sua com replay gravado. Importe e analise uma demo pelo Início.')); return t; }
    const lin = el('div', 'acx-sel');
    const sk = el('select'); sk.id = 'ac-sel-k'; sk.setAttribute('aria-label', 'Partida'); sk.append(new Option('Partida…', ''));
    S.partidas.forEach((p) => sk.append(new Option(`${p.mapa} · ${p.data} (#${p.partida})`, p.partida))); sk.value = S.selK; sk.onchange = () => { S.selK = sk.value; S.selR = ''; desenha(); };
    lin.append(sk);
    const P = S.partidas.find((p) => String(p.partida) === String(S.selK));
    const rr = el('select'); rr.id = 'ac-sel-r'; rr.setAttribute('aria-label', 'Round'); rr.append(new Option('Round…', '')); rr.disabled = !P;
    if (P) P.rounds.forEach((x) => rr.append(new Option(`R${x.r} · ${x.lado}`, x.r))); rr.value = S.selR; rr.onchange = () => { S.selR = rr.value; desenha(); };
    lin.append(rr); t.append(lin);
    if (P && S.selR) {
      const l2 = el('div', 'acx-sel');
      const ri = el('input'); ri.id = 'ac-sel-rel'; ri.type = 'text'; ri.placeholder = '1:15'; ri.setAttribute('aria-label', 'Relógio do round (m:ss)');
      ri.onkeydown = (ev) => { if (ev.key === 'Enter') inicia({ partida: +S.selK, r: +S.selR, relogio: ri.value.trim() }); };
      l2.append(btn('Momento sugerido', 'forte', () => inicia({ partida: +S.selK, r: +S.selR, sugerido: true }), 'O programa escolhe um momento deste round'), ri,
        btn('Começar neste relógio', '', () => inicia({ partida: +S.selK, r: +S.selR, relogio: ri.value.trim() })));
      t.append(l2);
    }
    t.append(btn(`Revisões pendentes (${pend || 0})`, pend ? 'forte' : '', () => { S.erro = ''; S.carregando = true; desenha(); post('academy2/revisao/iniciar', {}).then(fimInicio); }));
    return t;
  }
  function favoritos() {
    const t = el('section', 'acx-tile');
    const hh = el('div', 'acx-th'); hh.append(el('h3', null, 'Favoritos')); t.append(hh);
    const sits = (() => { try { return JSON.parse(localStorage.getItem('igl.situacoes.fav') || '[]'); } catch (e) { return []; } })();
    t.append(el('p', null, 'Exercícios marcados com ★ e situações favoritas da matriz.'));
    t.append(btn('Exercícios favoritos', '', () => { st.filtro = 'fav'; salva(); C.irPara('academy_hist'); }));
    if (sits.length) {
      const l = el('div', 'acx-chips');
      sits.slice(0, 6).forEach((x) => l.append(btn(`${x.situacao}${x.origem === 'conquistada' ? ' conquistado' : x.origem === 'inicial' ? ' desde o início' : ''}`, '', () => inicia2({ situacao: x.situacao, origem_situacao: x.origem || '', resultado: 'cego' }), 'Treinar esta situação (resultado cego)')));
      t.append(l);
    }
    return t;
  }
  function personalizado() {
    const d = el('details', 'acx-pers'); d.append(el('summary', null, 'Treino personalizado (modalidade, seleção, resultado, situação, mapa)'));
    if (!S.opc) { d.append(el('p', 'igl-nota', 'Carregando…')); if (!S.pedOpc) { S.pedOpc = true; get('academy2/opcoes').then((j) => { S.opc = j; S.pedOpc = false; desenha(); }); } return d; }
    const cfg = S.cfg; const g = el('div', 'acx-pg');
    const sl = (rot, k, ops) => { const l = el('label', 'igl-f'); l.append(el('span', null, rot)); const x = el('select'); ops.forEach(([v, t]) => x.append(new Option(t, v))); x.value = cfg[k] == null ? '' : String(cfg[k]); x.onchange = () => { cfg[k] = x.value; }; l.append(x); return l; };
    const mods = Object.entries(S.opc.modalidades).filter(([k]) => !['memoria_tatica', 'leitura_mapa', 'revisar_decisoes'].includes(k));
    g.append(sl('Modalidade', 'modalidade', mods),
      sl('Como escolher o momento', 'selecao', [['aleatorio', 'Aleatório (sem pistas)'], ['misto', 'Misto'], ['evento', 'Evento (antes de pontos de decisão)']]),
      sl('Resultado', 'resultado', [['cego', 'Cego (vencidos e perdidos misturados)'], ['vencidos', 'Só vencidos (revela o resultado)'], ['perdidos', 'Só perdidos (revela o resultado)']]),
      sl('Situação no corte', 'situacao', [['', 'Todas'], ['5x4c', '5x4 conquistado no round'], ['5x4', '5x4'], ['4x5', '4x5'], ['4x4', '4x4'], ['3x3', '3x3'], ['2x2', '2x2'], ['1x1', '1x1'], ['2x1', '2x1'], ['1x2', '1x2']]),
      sl('Mapa', 'mapa', [['', 'Todos'], ['Mirage', 'Mirage'], ['Dust2', 'Dust2'], ['Nuke', 'Nuke'], ['Inferno', 'Inferno'], ['Ancient', 'Ancient'], ['Anubis', 'Anubis'], ['Train', 'Train'], ['Overpass', 'Overpass'], ['Vertigo', 'Vertigo']]));
    const tl = el('label', 'igl-f'); tl.append(el('span', null, 'Tempo para decidir')); const ts = el('select'); [[0, 'Livre'], [5, '5 s'], [10, '10 s'], [15, '15 s'], [30, '30 s']].forEach(([v, t]) => ts.append(new Option(t, v))); ts.value = String(st.tempo); ts.onchange = () => { st.tempo = +ts.value; salva(); }; tl.append(ts);
    g.append(tl);
    d.append(g, btn('Começar', 'forte', () => inicia2({}), 'Começar o treino personalizado'), btn('Situações parecidas com as revisadas', '', () => inicia2({ semelhantes: true })));
    return d;
  }

  // ---------------------------------------------------------------- iniciar
  function fimInicio(j) { S.carregando = false; if (j.erro) { S.erro = j.erro; desenha(); return; } novoEx(j); }
  function inicia(corpo) {
    S.tPedido = performance.now();
    S.erro = ''; S.carregando = true; desenha(); S.ultimoPedido = { extra: {} };
    post('academy/iniciar', Object.assign({ tempo_limite: st.tempo }, corpo)).then(fimInicio).catch((e) => { S.carregando = false; S.erro = 'Não foi possível falar com o programa: ' + e; desenha(); });
  }
  function inicia2(extra) {
    S.tPedido = performance.now();
    const c = Object.assign({}, S.cfg); if (c.situacao === '5x4c') { c.situacao = '5x4'; c.conquistada = true; }
    S.erro = ''; S.carregando = true; desenha(); S.ultimoPedido = { extra: extra || {} };
    post('academy2/nova', Object.assign(c, { tempo_limite: st.tempo }, extra || {})).then(fimInicio).catch((e) => { S.carregando = false; S.erro = 'Não foi possível falar com o programa: ' + e; desenha(); });
  }
  function iniciaGuiado(extra) { S.tPedido = performance.now(); S.erro = ''; S.carregando = true; desenha(); S.ultimoPedido = { guiado: true }; post('academy2/guiado/iniciar', Object.assign({ tempo_limite: st.tempo }, extra)).then(fimInicio); }
  function novoEx(j) {
    Object.assign(S, { conf: null, linha: null, nota: j.nota_continuidade || '', ex: j, rev: null, escolha: null, outra: '', just: '', t0: performance.now(), tEscolha: null, tUltima: null, mudancas: 0,
      expirou: false, restante: j.tempo_limite || null, revIdx: null, aba: 'decisao', fora: false, pronto: false, travada: false, oculto: 0, maxGap: 0, prepOk: false });
    if (!j.grupo || j.ponto === 1) S.contSessao += 1;
    st.atual = j.id; salva(); desenha();
  }
  function enviar(corpo) {
    const sit0 = S.ex.situacao;
    const fim = (j) => {
      if (j.erro && !j.tentativa && !j.proxima) { S.erro = j.erro; window.IGLAcademyIm.desenha(); return; }
      if (j.proxima) { novoEx(j.proxima); return; }
      S.ex = Object.assign({}, j.tentativa, { situacao: sit0 }); S.rev = j.revelacao; S.revIdx = null;
      if (j.linha_do_tempo) { S.linha = j.linha_do_tempo; S.aba = 'linha'; } else S.aba = 'decisao';
      S.erro = ''; S.evol = null; desenha();
    };
    post(S.ex.grupo ? 'academy2/guiado/responder' : 'academy2/responder', corpo).then(fim);
  }

  // ---------------------------------------------------------------- histórico
  function historico() {
    if (!S.hist) { raiz.append(el('p', 'igl-nota', 'Carregando…')); get('academy/historico').then((j) => { S.hist = j; raiz.replaceChildren(); historico(); }); return; }
    const H = S.hist; const f = st.filtro || 'todos';
    const s = el('section', 'igl-bl'); const h3 = el('h3', null, 'Histórico de treinos'); h3.append(' ', info(`${H.aviso} Rating: ${H.rating}.`)); s.append(h3);
    const bar = el('div', 'ac-acoes');
    [['todos', 'Todos'], ['fav', 'Favoritos'], ['abertas', 'Sem resposta']].forEach(([k, t]) => bar.append(btn(t, f === k ? 'on' : '', () => { st.filtro = k; salva(); raiz.replaceChildren(); historico(); })));
    bar.append(btn('Novo treino', 'forte', () => { st.atual = null; salva(); S.ex = null; C.irPara('academy'); }));
    s.append(bar);
    const xs = H.tentativas.filter((x) => f === 'todos' || (f === 'fav' && x.favorito) || (f === 'abertas' && x.estado === 'aberta'));
    if (!xs.length) s.append(el('p', 'igl-nota', 'Nada aqui ainda.'));
    else {
      const tw = el('div', 'tw'); const t = el('table', 'igl-tt ac-hist'); const hh = el('tr'); ['', 'Quando', 'Mapa · round · relógio', 'Sua decisão', 'Confiança', 'Comparação', 'Reflexão', ''].forEach((x) => hh.append(el('th', null, x))); t.append(hh);
      xs.forEach((x) => {
        const tr = el('tr');
        const fv = btn(x.favorito ? '★' : '☆', 'fav' + (x.favorito ? ' on' : ''), () => post('academy/favorito', { id: x.id, valor: !x.favorito }).then(() => { x.favorito = !x.favorito; raiz.replaceChildren(); historico(); }), x.favorito ? 'Tirar dos favoritos' : 'Favoritar');
        const c0 = el('td'); c0.append(fv); tr.append(c0);
        tr.append(el('td', null, x.criada.replace('T', ' ').slice(0, 16)));
        tr.append(el('td', null, x.estado === 'respondida' ? `${x.mapa} · R${x.r} · ${x.relogio} (${x.lado})` : x.estado === 'guiado_em_andamento' ? 'round completo em andamento' : 'sem resposta (situação oculta)'));
        tr.append(el('td', null, x.decisao || '—'));
        tr.append(el('td', null, x.confianca ? x.confianca + '%' : '—'));
        tr.append(el('td', null, x.coincide === true ? 'coincide com a demo' : x.coincide === false ? 'diferente da demo' : x.estado === 'respondida' ? 'sem comparação automática' : '—'));
        tr.append(el('td', null, x.reflexao ? 'sim' : '—'));
        const c = el('td'); c.append(btn(x.estado === 'respondida' ? 'Rever' : 'Retomar', '', () => { st.atual = x.id; salva(); S.ex = null; S.hist = null; C.irPara('academy'); }));
        if (!x.replay_disponivel) c.append(el('span', 'igl-nota', ' replay indisponível'));
        tr.append(c); t.append(tr);
      });
      tw.append(t); s.append(tw);
    }
    raiz.append(s);
  }

  window.IGLAcademy = { tela, estado: S, abrir: (id) => { st.atual = id; salva(); S.ex = null; S.fora = false; }, iniciarSituacao: (sit, origem, mod) => { S.cfg.situacao = ''; S.cfg.resultado = 'cego'; inicia2({ situacao: sit, origem_situacao: origem || '', resultado: 'cego', modalidade: mod || 'decisao_rapida' }); } };
})();
