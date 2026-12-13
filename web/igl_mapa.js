/* IGL — Mapa (Fase 4): regiões táticas (editor), controle de mapa, mapas de calor, padrões e ritmo.
   Mesmo radar e mesmas coordenadas do Replay; nomes das regiões com os apelidos do jogador (csNomeVis). */
(function () {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const svgEl = (t, at) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in at || {}) e.setAttribute(k, at[k]); return e; };
  const btn = (txt, cls, fn, dica) => { const b = el('button', 'mp-b ' + (cls || ''), txt); b.type = 'button'; b.onclick = fn; if (dica) b.title = dica; return b; };
  const get = (rota, q) => fetch('/api/igl/' + rota + (q ? '?' + new URLSearchParams(q).toString() : '')).then((r) => r.json());
  const post = (rota, c) => fetch('/api/igl/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c || {}) }).then((r) => r.json());
  const sel = (rot, val, ops, onv) => { const l = el('label', 'igl-f'); l.append(el('span', null, rot)); const s = el('select'); ops.forEach(([v, t]) => { const o = el('option', null, t); o.value = v; s.append(o); }); s.value = val == null ? '' : String(val); s.onchange = () => onv(s.value); l.append(s); return l; };
  const RADARES = [['de_mirage', 'Mirage'], ['de_dust2', 'Dust2'], ['de_nuke', 'Nuke (superior)'], ['de_nuke_lower', 'Nuke (inferior)'], ['de_inferno', 'Inferno'], ['de_ancient', 'Ancient'],
    ['de_anubis', 'Anubis'], ['de_overpass', 'Overpass'], ['de_train', 'Train (superior)'], ['de_train_lower', 'Train (inferior)'], ['de_vertigo', 'Vertigo (superior)'], ['de_vertigo_lower', 'Vertigo (inferior)'], ['de_cache', 'Cache']];
  const RAD_DE = { Mirage: 'de_mirage', Dust2: 'de_dust2', Nuke: 'de_nuke', Inferno: 'de_inferno', Ancient: 'de_ancient', Anubis: 'de_anubis', Overpass: 'de_overpass', Train: 'de_train', Vertigo: 'de_vertigo', Cache: 'de_cache' };
  const nomeVis = (radar, n) => (window.csNomeVis ? window.csNomeVis(radar.replace('_lower', ''), n) : n).replace('|', ' ');
  const COR_EST = { ocupada_equipe: '#7FD26B', ocupada_adversario: '#E8505B', contestada: '#E6DF45', observada: '#4FB3FF', potencialmente_controlada: '#3E7A44',
    anteriormente_ocupada: '#9A6B3F', sem_informacao: null, indeterminada: '#4A535D' };
  const S = { radar: 'de_mirage', R: null, selId: null, multi: [], modo: null, rasc: [], editVert: false, vista: null, ctl: { partidas: null, k: '', r: '', persp: 'time', tl: null, i: 0, play: null, medio: null }, calor: {}, pad: {}, rit: {} };
  let C = null, raiz = null;

  function radarBox(radar, aoCriar) {
    const box = el('div', 'mp-q'); const img = el('img', 'mp-img'); img.src = '/radar/' + radar + '.png'; img.alt = 'Radar'; img.draggable = false;
    const svg = svgEl('svg', { viewBox: '0 0 1024 1024', class: 'mp-svg' }); box.append(img, svg); if (aoCriar) aoCriar(svg); return { box, svg };
  }
  const pt = (svg, ev) => { const r = svg.getBoundingClientRect(); const c = (v) => Math.max(0, Math.min(1024, Math.round(v * 10) / 10)); return [c((ev.clientX - r.left) / r.width * 1024), c((ev.clientY - r.top) / r.height * 1024)]; };

  function tela(aba, api) {
    C = api; raiz = el('div', 'mp');
    ({ mapa_regioes: telaRegioes, mapa_controle: telaControle, mapa_calor: telaCalor, mapa_padroes: telaPadroes, mapa_ritmo: telaRitmo }[aba] || telaRegioes)();
    return raiz;
  }
  const redesenha = () => { if (!raiz) return; const a = raiz.dataset.aba; raiz.replaceChildren(); ({ regioes: telaRegioes, controle: telaControle, calor: telaCalor, padroes: telaPadroes, ritmo: telaRitmo })[a](); };

  // ================================================================ editor de regiões
  function telaRegioes() {
    raiz.dataset.aba = 'regioes';
    if (!S.R || S.R.radar !== S.radar) { raiz.append(el('p', 'igl-nota', 'Carregando regiões…')); get('regioes', { radar: S.radar }).then((j) => { S.R = j; S.R.radar = S.radar; redesenha(); }); return; }
    const R = S.R;
    const top = el('div', 'igl-filtros');
    top.append(sel('Mapa', S.radar, RADARES, (v) => { S.radar = v; S.R = null; S.selId = null; S.multi = []; redesenha(); }));
    const st = el('p', 'igl-nota mp-orig'); st.textContent = (R.salvo ? 'Configuração salva neste PC' : 'Proposta automática ainda não salva') + ' · ' + (R.origem || '') + (R.versao_mapa ? ' · versão do mapa: ' + R.versao_mapa : '');
    top.append(st); raiz.append(top);
    if (R.erro && !(R.regioes || []).length) raiz.append(el('p', 'igl-nota', R.erro));
    const fer = el('div', 'mp-fer');
    const modo = (m, dica) => { S.modo = S.modo === m ? null : m; S.rasc = []; S.editVert = false; redesenha(); if (dica && S.modo) msg(dica); };
    fer.append(btn(S.revisao ? 'Sair da revisão assistida' : 'Revisão assistida', S.revisao ? 'on' : 'forte', () => { S.revisao = !S.revisao; S.VR = null; S.modo = null; if (S.revisao) S.selId = null; redesenha(); }));
    fer.append(btn('+ Nova região', S.modo === 'novo' ? 'on' : '', () => modo('novo', 'Clique para cada vértice; duplo clique termina.')),
      btn('Dividir', S.modo === 'dividir' ? 'on' : '', () => { if (!S.selId) return msg('Selecione a região a dividir.'); modo('dividir', 'Clique em dois pontos: a linha corta a região em duas.'); }),
      btn(`Mesclar${S.multi.length > 1 ? ` (${S.multi.length})` : ''}`, '', () => { if (S.multi.length < 2) return msg('Shift+clique em duas ou mais regiões vizinhas.'); post('regioes/mesclar', { radar: S.radar, ids: S.multi }).then(fim); }),
      btn('Exportar', '', exportar), btn('Importar', '', importar), btn(`Versões (${(R.versoes || []).length})`, '', versoes),
      btn('Voltar à proposta automática', 'perigo', () => { if (confirm('Trocar todas as regiões pela proposta automática? A configuração atual fica no histórico de versões.')) post('regioes/proposta', { radar: S.radar }).then(fim); }));
    raiz.append(fer);
    const m = el('p', 'igl-nota mp-msg'); m.id = 'mp-msg'; raiz.append(m);
    const corpo = el('div', 'mp-ed');
    const { box, svg } = radarBox(S.radar);
    corpo.append(box, S.revisao ? painelRevisao() : painelRegiao());
    raiz.append(corpo);
    const leg = el('p', 'igl-nota');
    leg.textContent = `${R.regioes.length} regiões · tracejado = proposta automática (não validada) · contínuo = editada ou validada · shift+clique seleciona várias` + (R.sobreposicoes && R.sobreposicoes.length ? ` · ⚠ ${R.sobreposicoes.length} sobreposição(ões)` : ' · sem sobreposições');
    raiz.append(leg);
    if (R.sobreposicoes && R.sobreposicoes.length) raiz.append(el('p', 'mp-av', 'Sobreposições: ' + R.sobreposicoes.map((o) => `${nomeR(o.a)} × ${nomeR(o.b)} (${o.area_px2} px²)`).join(' · ') + '. Num ponto que está nas duas, vale a região menor.'));
    desenhaRegioes(svg);
  }
  const nomeR = (id) => { const r = (S.R.regioes || []).find((x) => x.id === id); return r ? nomeVis(S.radar, r.nome) : id; };
  const msg = (t) => { const m = document.getElementById('mp-msg'); if (m) m.textContent = t; };
  const fim = (j) => { if (j && j.erro) { msg(j.erro); return; } S.R = null; S.NV = null; S.modo = null; S.rasc = []; S.multi = []; redesenha(); };
  function desenhaSugestao(svg) {
    if (!S.sug || !S.sug.poligono || S.sug.id !== S.selId) return;
    svg.append(svgEl('polygon', { points: S.sug.poligono.map((q) => q.join(',')).join(' '), class: 'mp-sug', fill: 'none', stroke: '#00E676', 'stroke-dasharray': '7 4', 'stroke-width': 3.5, 'pointer-events': 'none' }));
  }
  function desenhaRegioes(svg) {
    svg.replaceChildren();
    const R = S.R; const COR_CAT = { bombsite: '#E6DF45', base: '#9FC7F0', meio: '#C3A6F2', conector: '#F39C34', rota: '#7FD26B', 'área': '#C9CED4' };
    R.regioes.forEach((r) => {
      const on = r.id === S.selId || S.multi.includes(r.id);
      const p = svgEl('polygon', { points: r.poligono.map((q) => q.join(',')).join(' '), class: 'mp-reg' + (on ? ' on' : '') + (r.status === 'proposta' ? ' prop' : ''), stroke: COR_CAT[r.categoria] || '#C9CED4' });
      p.addEventListener('click', (ev) => {
        if (S.modo) return;
        if (ev.shiftKey) { S.multi = S.multi.includes(r.id) ? S.multi.filter((x) => x !== r.id) : S.multi.concat(r.id); if (S.selId && !S.multi.includes(S.selId)) S.multi.unshift(S.selId); }
        else { S.selId = r.id; S.multi = [r.id]; S.editVert = false; }
        redesenha();
      });
      const ti = svgEl('title'); ti.textContent = `${nomeVis(S.radar, r.nome)}${r.aliases.length ? ' (' + r.aliases.join(', ') + ')' : ''} · ${r.categoria} · ${r.status}`; p.append(ti);
      svg.append(p);
      const [cx, cy] = r.ponto || r.poligono[0];
      const t = svgEl('text', { x: cx, y: cy, class: 'mp-rot', 'text-anchor': 'middle' }); t.textContent = nomeVis(S.radar, r.nome); svg.append(t);
    });
    const sr = R.regioes.find((r) => r.id === S.selId);
    if (sr && S.editVert) {
      sr.poligono.forEach((q, i) => {
        const h = svgEl('circle', { cx: q[0], cy: q[1], r: 7, class: 'mp-v' });
        h.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); svg.setPointerCapture(ev.pointerId); S.arr = i; });
        svg.append(h);
      });
    }
    if (S.rasc.length) svg.append(svgEl('polyline', { points: S.rasc.map((q) => q.join(',')).join(' '), class: 'mp-rasc' }));
    desenhaSugestao(svg);
    if (S.pts && S.pts.id === S.selId && S.mostrarPts !== false) {   // posições observadas (evidência, não geometria completa)
      const mx = Math.max(1, ...S.pts.pontos.map((q) => q[2]));
      S.pts.pontos.forEach(([x, y, n]) => svg.append(svgEl('circle', { cx: x, cy: y, r: 2 + 3 * Math.sqrt(n / mx), class: 'mp-obs', fill: '#4FC3F7', 'fill-opacity': 0.55, 'pointer-events': 'none' })));
    }
    svg.onpointermove = (ev) => { if (S.arr != null && sr) { sr.poligono[S.arr] = pt(svg, ev); S.sujo = true; desenhaRegioes(svg); } };
    svg.onpointerup = () => { S.arr = null; };
    svg.onclick = (ev) => {
      if (S.modo === 'novo') { S.rasc.push(pt(svg, ev)); desenhaRegioes(svg); }
      else if (S.modo === 'dividir') { S.rasc.push(pt(svg, ev)); if (S.rasc.length === 2) post('regioes/dividir', { radar: S.radar, id: S.selId, linha: S.rasc }).then(fim); else desenhaRegioes(svg); }
    };
    svg.ondblclick = () => {
      if (S.modo === 'novo' && S.rasc.length >= 3) { const nome = prompt('Nome da região:', 'Nova região'); if (nome) post('regioes/salvar', { radar: S.radar, regiao: { nome, poligono: S.rasc } }).then(fim); }
    };
  }
const LIMITES_GEO = 'Limites: as posições observadas mostram só onde jogadores estiveram nas suas demos, não a geometria completa; ausência de posições não prova que a área é inacessível; a altura, sozinha, não confirma linha de visão nem ligação entre lugares. A malha de navegação do jogo não está no programa.';
  // ---------------------------------------------------------------- revisão assistida (aprovar / corrigir / rejeitar / depois)
  function painelRevisao() {
    const w = el('section', 'igl-bl mp-pn mp-rev');
    if (!S.VR || S.VR.radar !== S.radar) {
      w.append(el('p', 'igl-nota', 'Carregando a revisão…'));
      get('validacao/regioes', { radar: S.radar }).then((j) => { S.VR = j; if (!S.selId || !j.regioes.some((r) => r.id === S.selId)) S.selId = j.pendentes[0] || null; S.sug = null; S.pts = null; redesenha(); });
      return w;
    }
    const V = S.VR; const r = S.R.regioes.find((x) => x.id === S.selId); const vr = V.regioes.find((x) => x.id === S.selId);
    w.append(el('h3', null, 'Revisão assistida'));
    w.append(el('p', 'igl-nota', `${V.feitas} de ${V.total} regiões revisadas · ${V.pendentes.length} pendente(s). Clique numa região do mapa para revisar outra.`));
    if (!r) { w.append(el('p', null, V.pendentes.length ? 'Escolha uma região.' : 'Todas as regiões deste mapa foram revisadas.')); return w; }
    if (!S.pts || S.pts.id !== r.id) get('validacao/celulas', { radar: S.radar, id: r.id }).then((j) => { S.pts = j; redesenha(); });
    w.append(el('h4', 'mp-rev-n', nomeVis(S.radar, r.nome)));
    w.append(el('p', 'igl-nota', `Situação: ${vr ? vr.rotulo : 'Pendente'}${vr && vr.obs ? ' — ' + vr.obs : ''} · status no editor: ${r.status}${vr && vr.confiabilidade ? ' · ' + vr.confiabilidade : ''}`));
    const leg = el('ul', 'mp-rev-leg');
    leg.append(el('li', null, 'Contorno destacado: a região como está hoje.'), el('li', null, 'Pontos azuis: onde jogadores estiveram nas suas demos (maior = mais vezes).'),
      el('li', null, 'Tracejado verde: contorno sugerido pelas posições (aparece ao pedir).'));
    w.append(leg);
    const ob = el('textarea'); ob.rows = 2; ob.placeholder = 'Observação (opcional): o que está errado, nome melhor, etc.';
    const lbl = el('label', 'igl-f'); lbl.append(el('span', null, 'Observação'), ob); w.append(lbl);
    const envia = (acao, extra) => post('validacao/regiao', Object.assign({ radar: S.radar, id: r.id, acao, obs: ob.value }, extra || {})).then((j) => {
      if (j.erro) return msg(j.erro);
      msg(`${nomeVis(S.radar, r.nome)}: ${({ aprovar: 'aprovada', corrigir: 'corrigida', rejeitar: 'rejeitada', adiar: 'para revisar depois' })[acao]}.`);
      S.R = null; S.VR = null; S.NV = null; S.sug = null; S.pts = null; S.selId = null; redesenha();
    });
    const ac = el('div', 'mp-fer');
    ac.append(btn('Aprovar', 'forte', () => envia('aprovar')),
      btn('Ver contorno sugerido', '', () => post('navegavel/sugestao', { radar: S.radar, id: r.id }).then((j) => { S.sug = Object.assign({ id: r.id }, j); if (j.erro) msg(j.erro); redesenha(); })),
      btn('Corrigir com o contorno sugerido', '', () => { if (!S.sug || !S.sug.poligono) return msg('Peça o contorno sugerido primeiro, ou use "Sair da revisão" e o editor para desenhar.'); envia('corrigir', { poligono: S.sug.poligono }); }),
      btn('Rejeitar', 'perigo', () => envia('rejeitar')), btn('Revisar depois', '', () => envia('adiar')));
    w.append(ac);
    w.append(el('p', 'igl-nota', 'Aprovar marca a região como validada por você; corrigir grava o novo contorno (o nome continua o mesmo). Rejeitar e revisar depois não mudam a região. Tudo fica no histórico deste PC.'));
    w.append(el('p', 'igl-nota', (S.pts && S.pts.aviso) || '') );
    if (S.pts && S.pts.sem_altura) w.append(el('p', 'mp-av', 'Mapa de dois andares e demos sem altura: posições dos dois andares aparecem juntas.'));
    w.append(el('p', 'igl-nota', V.aviso), el('p', 'igl-nota mp-lim', LIMITES_GEO));
    const h = el('details'); h.append(el('summary', null, `Histórico da revisão (${V.historico.length})`));
    V.historico.slice().reverse().slice(0, 40).forEach((x) => h.append(el('p', 'igl-nota', `${x.quando.replace('T', ' ')} · ${nomeVis(S.radar, x.nome)}: ${({ aprovar: 'aprovada', corrigir: 'corrigida', rejeitar: 'rejeitada', adiar: 'revisar depois' })[x.acao]}${x.obs ? ' — ' + x.obs : ''}`)));
    w.append(h);
    return w;
  }
  function painelRegiao() {
    const w = el('section', 'igl-bl mp-pn'); const r = S.R.regioes.find((x) => x.id === S.selId);
    if (!r) { w.append(el('h3', null, 'Região'), el('p', 'igl-nota', 'Clique numa região do radar para ver e editar. As regiões alimentam o controle de mapa, os mapas de calor e os padrões.')); return w; }
    w.append(el('h3', null, nomeVis(S.radar, r.nome)));
    w.append(el('p', 'igl-nota', `ID permanente: ${r.id}`));
    const nm = el('input'); nm.value = r.nome; const al = el('input'); al.value = r.aliases.join(', ');
    const lbl = (t, i) => { const l = el('label', 'igl-f'); l.append(el('span', null, t), i); return l; };
    const zn = el('input'); zn.value = r.zona || ''; zn.placeholder = 'automática: ' + (S.R.zonas_macro && S.R.zonas_macro[r.id] || '—');
    w.append(lbl('Nome principal', nm), lbl('Nomes alternativos (vírgula)', al), lbl('Zona (Bomb A, Bomb B, Meio, Base TR, Base CT…)', zn));
    let cat = r.categoria, stt = r.status;
    w.append(sel('Categoria', cat, S.R.categorias.map((c) => [c, c]), (v) => { cat = v; }), sel('Status', stt, [['proposta', 'Proposta (não validada)'], ['editada', 'Editada'], ['validada', 'Validada por você']], (v) => { stt = v; }));
    w.append(el('p', 'igl-nota', `Andar: ${r.andar || '—'} · Altura: ${r.altura ? r.altura : 'indisponível (os dados gravados não têm Z)'}`));
    w.append(el('p', 'igl-nota', 'Vizinhas: ' + ((r.vizinhas || []).map(nomeR).join(', ') || '—')));
    // confiabilidade e evidência observada (motor espacial): nunca altera a região sozinha
    const cf = el('p', 'igl-nota mp-conf'); w.append(cf);
    const nv = S.NV && S.NV.radar === S.radar ? S.NV : null;
    if (!nv) { cf.textContent = 'Confiabilidade: calculando…'; get('navegavel/relatorio', { radar: S.radar }).then((j) => { S.NV = j; S.NV.radar = S.radar; if (S.selId === r.id) redesenha(); }); }
    else {
      const x = (nv.regioes || []).find((y) => y.id === r.id);
      cf.textContent = x ? `Confiabilidade: ${x.rotulo} · ${x.motivo} (${x.observadas}/${x.celulas} células de ${8} px com posições observadas, ${x.amostras} amostras)` : 'Confiabilidade: indisponível.';
      w.append(el('p', 'igl-nota mp-lim', LIMITES_GEO));
      if (nv.andares && nv.andares.limite != null) w.append(el('p', 'igl-nota', `Andares: separação oficial em z = ${nv.andares.limite} (${nv.andares.origem}). ${nv.andares.posicoes_com_z ? nv.andares.posicoes_com_z + ' posições com altura.' : 'As demos atuais não têm altura: processe de novo para separar os andares.'}`));
    }
    if (S.sug && S.sug.id === r.id) {
      const sg = el('p', 'mp-av', S.sug.erro || `Contorno sugerido (${S.sug.poligono.length} vértices, tracejado verde no radar): ${S.sug.aviso}`); w.append(sg);
    }
    const ac = el('div', 'mp-fer');
    ac.append(btn('Sugerir contorno pelas posições observadas', '', () => post('navegavel/sugestao', { radar: S.radar, id: r.id }).then((j) => { S.sug = Object.assign({ id: r.id }, j); redesenha(); })));
    if (S.sug && S.sug.id === r.id && S.sug.poligono) ac.append(btn('Aplicar sugestão (fica como editada; nome mantido)', '', () => { r.poligono = S.sug.poligono; S.sug = null; S.editVert = true; msg('Sugestão aplicada no rascunho. Confira os vértices e clique em Salvar.'); redesenha(); }));
    ac.append(btn(S.editVert ? 'Parar de mover vértices' : 'Editar polígono', S.editVert ? 'on' : '', () => { S.editVert = !S.editVert; redesenha(); }),
      btn('Salvar', 'forte', () => post('regioes/salvar', { radar: S.radar, regiao: { id: r.id, nome: nm.value, aliases: al.value.split(',').map((x) => x.trim()).filter(Boolean), categoria: cat, status: stt, zona: zn.value.trim(), poligono: r.poligono } }).then((j) => { if (j.erro) return msg(j.erro); fim(j); S.selId = r.id; })),
      btn('Excluir', 'perigo', () => { if (confirm(`Excluir a região ${r.nome}?`)) post('regioes/excluir', { radar: S.radar, id: r.id }).then(fim); }));
    w.append(ac);
    const h = el('details'); h.append(el('summary', null, `Histórico (${(r.historico || []).length})`));
    (r.historico || []).slice().reverse().forEach((x) => h.append(el('p', 'igl-nota', `${x.quando.replace('T', ' ')} · ${x.acao}: ${x.resumo}`)));
    w.append(h);
    return w;
  }
  function exportar() { get('regioes/exportar', { radar: S.radar }).then((j) => { const b = new Blob([JSON.stringify(j, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `regioes-${S.radar}.json`; a.click(); }); }
  function importar() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json';
    i.onchange = () => i.files[0] && i.files[0].text().then((t) => { let d; try { d = JSON.parse(t); } catch (e) { return msg('Arquivo inválido.'); } post('regioes/importar', { radar: S.radar, dados: d }).then(fim); });
    i.click();
  }
  function versoes() {
    const g = C.abreGaveta('Versões das regiões'); const L = el('div', 'igl-gl');
    (S.R.versoes || []).slice().reverse().forEach((v) => { const r = el('div', 'pb-pl'); r.append(el('b', null, 'v' + v.v), el('span', null, `${v.quando.replace('T', ' ')} · ${v.resumo}`), btn('Restaurar', '', () => post('regioes/restaurar', { radar: S.radar, v: v.v }).then((j) => { g.hidden = true; fim(j); }))); L.append(r); });
    if (!(S.R.versoes || []).length) L.append(el('p', 'igl-nota', 'Nenhuma versão salva ainda (a proposta automática só é gravada quando você edita algo).'));
    g.append(L);
  }

  // ================================================================ controle de mapa
  function seletorRound(alvo, depois, extra) {
    const w = el('div', 'igl-filtros');
    if (!alvo.partidas) { w.append(el('p', 'igl-nota', 'Carregando partidas…')); get('mapa/partidas').then((j) => { alvo.partidas = j.partidas; redesenha(); }); return w; }
    w.append(sel('Partida', alvo.k, [['', 'Escolha…']].concat(alvo.partidas.map((p) => [p.partida, `${p.mapa} · ${p.data} · ${p.placar} (#${p.partida})`])), (v) => { alvo.k = v; alvo.r = ''; alvo.tl = null; redesenha(); }));
    const P = alvo.partidas.find((p) => String(p.partida) === String(alvo.k));
    if (P) w.append(sel('Round', alvo.r, [['', 'Escolha…']].concat(P.rounds.map((x) => [x.r, `R${x.r} · ${x.lado}`])), (v) => { alvo.r = v; alvo.tl = null; redesenha(); if (depois) depois(); }));
    if (extra) extra(w);
    return w;
  }
  function telaControle() {
    raiz.dataset.aba = 'controle'; const X = S.ctl;
    raiz.append(seletorRound(X, null, (w) => w.append(sel('Perspectiva', X.persp, [['time', 'O que o time sabia'], ['espectador', 'Espectador (tudo)']], (v) => { X.persp = v; X.tl = null; redesenha(); }))));
    raiz.append(el('p', 'igl-nota', 'Estado de cada região a cada segundo. Ocupar não é controlar: o controle efetivo exige permanência, apoio e ausência de combate recente. Sem geometria das paredes, "observada" é uma estimativa pela direção da mira (confiança baixa).'));
    if (X.k && X.r) {
      if (!X.tl) { raiz.append(el('p', 'igl-nota', 'Calculando…')); get('mapa/controle', { k: X.k, r: X.r, perspectiva: X.persp }).then((j) => { X.tl = j; X.i = Math.min(X.i, (j.frames || [1]).length - 1); redesenha(); }); }
      else if (X.tl.erro) raiz.append(el('p', 'igl-erro', X.tl.erro));
      else desenhaControle();
    }
    const md = el('section', 'igl-bl'); md.append(el('h3', null, 'Controle médio por região'));
    const P = (X.partidas || []).find((p) => String(p.partida) === String(X.k));
    const mapa = P ? P.mapa : 'Mirage';
    md.append(btn(`Calcular para ${mapa} (${X.persp === 'time' ? 'visão do time' : 'espectador'})`, '', () => { md.lastChild.textContent = 'Calculando…'; Promise.all(['TR', 'CT'].map((l) => get('mapa/controle_medio', { mapa, lado: l, perspectiva: X.persp }))).then((js) => { X.medio = js; redesenha(); }); }), el('span', 'igl-nota', ''));
    if (X.medio) {
      X.medio.forEach((M) => {
        md.append(el('h4', 'mp-h4', `${M.lado} · ${M.rounds} rounds`));
        const t = C.miniTabela(['Região', 'Controle efetivo da equipe', 'Ocupada pela equipe', 'Ocupada pelo adversário', 'Contestada', 'Sem informação'],
          M.regioes.slice(0, 15).map((r) => [nomeVis(RAD_DE[M.mapa] || 'de_mirage', r.nome), r.controle_equipe + '%', r.estados.ocupada_equipe + '%', r.estados.ocupada_adversario + '%', r.estados.contestada + '%', r.estados.sem_informacao + '%']));
        md.append(t);
      });
      md.append(el('p', 'igl-nota', X.medio[0].metodo));
    }
    raiz.append(md);
  }
  function desenhaControle() {
    const X = S.ctl, T = X.tl; const f = T.frames[X.i];
    const corpo = el('div', 'mp-ed');
    const { box, svg } = radarBox(T.radar);
    T.regioes.forEach((r) => {
      const e = f.e[r.id]; const est = T.estados[e[0]]; const cor = COR_EST[est];
      const p = svgEl('polygon', { points: r.poligono.map((q) => q.join(',')).join(' '), class: 'mp-cst' + (e[3] === 'e' ? ' ctl' : '') + (r.status === 'proposta' ? ' prop' : ''), fill: cor || 'transparent', stroke: cor || '#3A434D' });
      const ti = svgEl('title'); ti.textContent = `${nomeVis(T.radar, r.nome)}: ${T.rotulos[est]} (confiança ${T.confianca[est]})${e[3] === 'e' ? ' · controle efetivo da equipe' : e[3] === 'a' ? ' · controle do adversário' : e[3] === 'd' ? ' · disputada' : ''} · aliados ${e[1]}, adversários ${e[2]}`;
      p.append(ti); svg.append(p);
    });
    corpo.append(box);
    const lado = el('section', 'igl-bl mp-pn');
    const mm = (t) => { const s = Math.max(0, Math.ceil(+(115 - t).toFixed(6))); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    lado.append(el('h3', null, `R${T.r} · ${T.lado} · relógio ${mm(f.t)}`));
    const sl = el('input'); sl.type = 'range'; sl.min = 0; sl.max = T.frames.length - 1; sl.value = X.i; sl.className = 'mp-sl'; sl.setAttribute('aria-label', 'Instante do round');
    sl.oninput = () => { X.i = +sl.value; redesenha(); };
    const ctr = el('div', 'mp-fer');
    ctr.append(btn(X.play ? '⏸' : '▶', 'forte', () => { if (X.play) { clearInterval(X.play); X.play = null; redesenha(); return; } X.play = setInterval(() => { X.i = (X.i + 1) % T.frames.length; redesenha(); }, 450); redesenha(); }, 'Reproduzir'),
      btn('Abrir no Replay', '', () => { window.abMostrar && window.abMostrar('replay'); setTimeout(() => window.rpIrPara && window.rpIrPara(T.r, f.t, T.partida, true), 60); }));
    lado.append(sl, ctr);
    const cont = {}; Object.values(f.e).forEach((e) => { cont[e[0]] = (cont[e[0]] || 0) + 1; });
    const leg = el('div', 'mp-leg');
    T.estados.forEach((s, i) => { const x = el('div', 'mp-li'); const q = el('i'); q.style.background = COR_EST[s] || 'transparent'; q.style.borderColor = COR_EST[s] || '#3A434D'; x.append(q, el('span', null, `${T.rotulos[s]} · ${cont[i] || 0}`), el('small', null, `confiança ${T.confianca[s]}`)); leg.append(x); });
    lado.append(leg, el('p', 'igl-nota', 'Borda grossa = controle efetivo da equipe. Tracejado = região ainda em proposta.'));
    T.limitacoes.forEach((l) => lado.append(el('p', 'igl-nota', l)));
    corpo.append(lado); raiz.append(corpo);
  }

  // ================================================================ mapas de calor, padrões e ritmo (preenchidos abaixo)
  function telaCalor() { raiz.dataset.aba = 'calor'; (window.IGLMapaCalor || (() => raiz.append(el('p', 'igl-nota', 'Carregando…'))))(raiz, { el, btn, get, sel, radarBox, redesenha, S, C, nomeVis, RAD_DE }); }
  function telaPadroes() { raiz.dataset.aba = 'padroes'; (window.IGLMapaPadroes || (() => 0))(raiz, { el, btn, get, post, sel, redesenha, S, C, nomeVis, RAD_DE }); }
  function telaRitmo() { raiz.dataset.aba = 'ritmo'; (window.IGLMapaRitmo || (() => 0))(raiz, { el, btn, get, sel, redesenha, S, C, nomeVis, RAD_DE }); }

  window.IGLMapa = { tela, estado: S, util: { el, btn, get, post, sel, radarBox, nomeVis, RAD_DE } };
})();
