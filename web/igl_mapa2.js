/* IGL — Mapa (parte 2): mapas de calor, padrões e previsibilidade, ritmo e sincronização. */
(function () {
  'use strict';
  const MAPAS = ['Mirage', 'Dust2', 'Nuke', 'Inferno', 'Ancient', 'Anubis', 'Overpass', 'Train', 'Vertigo'];
  const COMPRAS = [['', 'Todas'], ['pistol', 'Pistol'], ['eco', 'Eco'], ['force', 'Force'], ['half', 'Meia'], ['full', 'Completa']];
  const SITS = [''].concat(['5x5', '5x4', '4x5', '4x4', '4x3', '3x4', '3x3', '3x2', '2x3', '2x2', '2x1', '1x2', '1x1']);
  let base = null;   // { partidas, jogadores, estrategias }
  const carregaBase = (u, depois) => { if (base) return true; u.get('mapa/partidas').then((j) => { base = j; depois(); }); return false; };

  function filtros(u, F, onv, opc) {
    const o = opc || {}; const w = u.el('div', 'igl-filtros');
    w.append(u.sel('Mapa', F.mapa, MAPAS.map((m) => [m, m]), (v) => onv('mapa', v)));
    if (!o.semEquipe) w.append(u.sel('Equipe', F.equipe || 'meu', [['meu', 'Seu time'], ['adv', 'Adversário']], (v) => onv('equipe', v)));
    w.append(u.sel('Lado', F.lado, [['', 'CT e TR'], ['TR', 'TR'], ['CT', 'CT']], (v) => onv('lado', v)));
    if (!o.semJogador) w.append(u.sel('Jogador', F.jogador, [['', 'Todos']].concat((base.jogadores || []).map((n) => [n, n])), (v) => onv('jogador', v)));
    w.append(u.sel('Estratégia', F.estrategia, [['', 'Todas']].concat((base.estrategias || []).filter((e) => !e.mapa || e.mapa === F.mapa).map((e) => [e.id, e.nome])), (v) => onv('estrategia', v)));
    if (!o.semSituacao) w.append(u.sel('Situação', F.situacao, SITS.map((s) => [s, s || 'Todas']), (v) => onv('situacao', v)));
    w.append(u.sel('Compra', F.compra, COMPRAS, (v) => onv('compra', v)), u.sel('Compra adversária', F.compra_adv, COMPRAS, (v) => onv('compra_adv', v)));
    w.append(u.sel('Resultado', F.resultado, [['', 'Todos'], ['vencidos', 'Vencidos'], ['perdidos', 'Perdidos']], (v) => onv('resultado', v)));
    const tempo = (rot, k) => { const l = u.el('label', 'igl-f'); l.append(u.el('span', null, rot)); const i = u.el('input'); i.type = 'number'; i.min = 0; i.max = 175; i.step = 5; i.value = F[k] || ''; i.placeholder = 's'; i.onchange = () => onv(k, i.value); l.append(i); return l; };
    if (!o.semIntervalo) w.append(tempo('De (s)', 'de'), tempo('Até (s)', 'ate'));
    return w;
  }
  const limpa = (F) => { const q = {}; Object.keys(F).forEach((k) => { if (F[k] !== '' && F[k] != null) q[k] = F[k]; }); return q; };
  const abreReplay = (k, r, t) => { window.abMostrar && window.abMostrar('replay'); setTimeout(() => window.rpIrPara && window.rpIrPara(r, t, k, true), 60); };
  function evid(u, lista) {
    const w = u.el('span', 'mp-ev');
    (lista || []).slice(0, 12).forEach((e) => { const b = u.btn(`#${e.k} R${e.r}`, '', () => abreReplay(e.k, e.r, Math.max(0, (e.t || 0) - 2)), `Abrir no Replay (partida ${e.k}, round ${e.r}, ${Math.round(e.t || 0)} s)`); b.classList.add('mp-evb'); w.append(b); });
    if ((lista || []).length > 12) w.append(u.el('small', null, ` +${lista.length - 12}`));
    return w;
  }
  const fmtP = (x) => (x.n ? `${x.k}/${x.n} · ${String(x.pct).replace('.', ',')}% · IC ${x.ic ? x.ic.map((v) => String(v).replace('.', ',')).join('–') : '—'}%` : 'sem amostra');
  const selo = (u, x) => { const s = u.el('span', 'mp-selo ' + (x.amostra === 'tendência observada' ? 'ok' : x.amostra === 'indício' ? 'med' : 'peq'), x.amostra); return s; };

  // ================================================================ mapas de calor
  const RAMPA = [[0, [20, 30, 60, 0]], [0.15, [40, 90, 160, 120]], [0.4, [80, 190, 170, 170]], [0.7, [230, 223, 69, 210]], [1, [232, 80, 91, 235]]];
  function cor(v) { for (let i = 1; i < RAMPA.length; i++) { if (v <= RAMPA[i][0]) { const [a, ca] = RAMPA[i - 1]; const [b, cb] = RAMPA[i]; const f = (v - a) / (b - a); return ca.map((c, j) => Math.round(c + (cb[j] - c) * f)); } } return RAMPA[RAMPA.length - 1][1]; }
  function pintaCalor(canvas, d, maxComum) {
    const n = d.n; const cv = document.createElement('canvas'); cv.width = n; cv.height = n; const cx = cv.getContext('2d');
    // suavização leve (média 3x3) só para a leitura visual; os números ficam nas evidências e no total
    const g = d.grade; const s = g.map((lin, i) => lin.map((_, j) => { let a = 0, c = 0; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const v = (g[i + di] || [])[j + dj]; if (v != null) { a += v * (di || dj ? 0.5 : 1); c += di || dj ? 0.5 : 1; } } return a / c; }));
    const mx = maxComum || Math.max(1e-9, ...s.map((l) => Math.max(...l)));
    const im = cx.createImageData(n, n);
    s.forEach((lin, i) => lin.forEach((v, j) => { const q = v > 0 ? cor(Math.min(1, Math.sqrt(v / mx))) : [0, 0, 0, 0]; im.data.set(q, (i * n + j) * 4); }));
    cx.putImageData(im, 0, 0);
    canvas.width = 512; canvas.height = 512; const c2 = canvas.getContext('2d'); c2.imageSmoothingEnabled = true; c2.imageSmoothingQuality = 'high'; c2.drawImage(cv, 0, 0, 512, 512);
    return mx;
  }
  window.IGLMapaCalor = function (raiz, u) {
    if (!carregaBase(u, u.redesenha)) { raiz.append(u.el('p', 'igl-nota', 'Carregando…')); return; }
    const S = u.S.calor;
    if (!S.camadas) { u.get('mapa/calor', { camada: 'lista' }).then((j) => { S.camadas = j.camadas; u.redesenha(); }); raiz.append(u.el('p', 'igl-nota', 'Carregando…')); return; }
    S.A = S.A || { mapa: 'Mirage', equipe: 'meu', lado: '' }; S.B = S.B || { mapa: 'Mirage', equipe: 'meu', lado: '', resultado: 'perdidos' };
    S.camada = S.camada || 'movimentacao'; S.norm = S.norm || 'round';
    const top = u.el('div', 'igl-filtros');
    top.append(u.sel('Camada', S.camada, S.camadas.map((c) => [c.id, c.nome]), (v) => { S.camada = v; S.dA = S.dB = null; u.redesenha(); }),
      u.sel('Normalização', S.norm, [['round', 'Por round'], ['minuto', 'Por minuto observado'], ['bruto', 'Total (sem normalizar)']], (v) => { S.norm = v; S.dA = S.dB = null; u.redesenha(); }),
      u.sel('Comparar', S.comparar ? '1' : '', [['', 'Um mapa'], ['1', 'Lado a lado (A × B)']], (v) => { S.comparar = !!v; u.redesenha(); }),
      u.sel('Escala', S.escala || 'comum', [['comum', 'Mesma escala em A e B'], ['propria', 'Escala própria de cada lado']], (v) => { S.escala = v; u.redesenha(); }));
    raiz.append(top);
    const lados = S.comparar ? ['A', 'B'] : ['A'];
    const grade = u.el('div', S.comparar ? 'mp-par' : 'mp-um');
    const dados = {};
    let pend = 0;
    lados.forEach((L) => {
      const F = S[L]; const col = u.el('section', 'igl-bl');
      if (S.comparar) col.append(u.el('h3', null, `Recorte ${L}`));
      col.append(filtros(u, F, (k, v) => { F[k] = v; S['d' + L] = null; u.redesenha(); }));
      const d = S['d' + L];
      if (!d) { pend++; u.get('mapa/calor', Object.assign({ camada: S.camada, normalizar: S.norm }, limpa(F))).then((j) => { S['d' + L] = j; u.redesenha(); }); col.append(u.el('p', 'igl-nota', 'Calculando…')); }
      else if (d.erro) col.append(u.el('p', 'igl-erro', d.erro));
      else dados[L] = { d, col };
      grade.append(col);
    });
    raiz.append(grade);
    if (pend) return;
    const mxC = S.escala !== 'propria' && S.comparar ? Math.max(...Object.values(dados).map((x) => x.d.maximo || 0)) || null : null;
    Object.values(dados).forEach(({ d, col }) => {
      const rad = d.radar || u.RAD_DE[S.A.mapa] || 'de_mirage';
      const { box } = u.radarBox(rad); const cv = document.createElement('canvas'); cv.className = 'mp-cv'; box.append(cv);
      const mx = pintaCalor(cv, d, mxC);
      col.append(box);
      const leg = u.el('div', 'mp-rampa'); leg.append(u.el('span', null, '0'), u.el('i'), u.el('span', null, `${String(+mx.toFixed(3)).replace('.', ',')} ${d.unidade}`)); col.append(leg);
      col.append(u.el('p', 'igl-nota', `${d.rotulo} · ${d.rounds} rounds de ${d.partidas} partida(s) · ${Math.round(d.segundos_observados / 60)} min observados (jogador × tempo) · ${d.pontos} pontos · ${d.visao}`));
      if (d.amostra) col.append(u.el('p', 'mp-av', d.amostra));
      if (d.evidencias && d.evidencias.length) { const e = u.el('p', 'igl-nota'); e.append('Ocorrências: ', evid(u, d.evidencias)); col.append(e); }
    });
    raiz.append(u.el('p', 'igl-nota', 'A cor usa raiz quadrada da intensidade e suavização leve entre células vizinhas (16 px do radar); compare sempre o número de rounds e o tempo observado. Posições 2D: em mapas com andares (Nuke, Vertigo, Train) os andares se sobrepõem.'));
  };

  // ================================================================ padrões e previsibilidade
  window.IGLMapaPadroes = function (raiz, u) {
    if (!carregaBase(u, u.redesenha)) { raiz.append(u.el('p', 'igl-nota', 'Carregando…')); return; }
    const S = u.S.pad; S.F = S.F || { mapa: 'Mirage', equipe: 'adv', t: 20 }; S.vista = S.vista || 'adv';
    const tabs = u.el('div', 'mp-fer');
    [['adv', 'Padrões do adversário'], ['meu', 'Previsibilidade do seu time'], ['visao', 'Como o adversário enxergaria nosso time?']].forEach(([v, t]) => tabs.append(u.btn(t, S.vista === v ? 'on' : '', () => { S.vista = v; S.d = null; u.redesenha(); })));
    raiz.append(tabs);
    const F = S.F;
    const fl = filtros(u, F, (k, v) => { F[k] = v; S.d = null; u.redesenha(); }, { semEquipe: true, semJogador: true, semSituacao: true, semIntervalo: true });
    if (S.vista !== 'visao') {
      fl.append(u.sel('Instante da distribuição', F.t, [[15, '15 s'], [20, '20 s'], [30, '30 s'], [45, '45 s']], (v) => { F.t = v; S.d = null; u.redesenha(); }),
        u.sel('Agrupar por', F.granularidade || 'macro', [['macro', 'Zona (Bomb A, B, Meio, bases)'], ['regiao', 'Região']], (v) => { F.granularidade = v; S.d = null; u.redesenha(); }));
      if (S.vista === 'adv') {
        if (!S.grupos) u.get('mapa/padroes/adversarios', { mapa: F.mapa }).then((j) => { S.grupos = j.grupos || []; u.redesenha(); });
        else fl.append(u.sel('Adversário', F.adversario, [['', 'Todos os adversários']].concat(S.grupos.map((g) => [g.id, `${g.nome.slice(0, 40)} (${g.partidas.length} partida${g.partidas.length > 1 ? 's' : ''})`])), (v) => { F.adversario = v; S.d = null; u.redesenha(); }));
      }
    }
    raiz.append(fl);
    if (S.vista === 'adv' || S.vista === 'meu') raiz.append(u.el('p', 'igl-nota', 'Filtro de lado = lado do time analisado. Cada indicador mostra ocorrências / rounds, percentual, intervalo de confiança de 95% (Wilson), número de partidas e as rodadas de evidência (clique para abrir no Replay). Nenhum padrão é confirmado automaticamente: classifique você.'));
    if (!S.d) {
      const q = Object.assign({}, limpa(F)); q.equipe = S.vista === 'meu' ? 'meu' : 'adv';
      u.get(S.vista === 'visao' ? 'mapa/padroes/visao_adversario' : 'mapa/padroes', q).then((j) => { S.d = j; u.redesenha(); });
      raiz.append(u.el('p', 'igl-nota', 'Calculando…')); return;
    }
    const d = S.d;
    if (d.erro) { raiz.append(u.el('p', 'igl-erro', d.erro)); return; }
    raiz.append(u.el('p', 'igl-nota', `${d.rounds} rounds de ${d.partidas} partida(s) no recorte.`));
    if (S.vista === 'visao') return visao(raiz, u, d);
    if (!d.tem_regioes) raiz.append(u.el('p', 'mp-av', 'Este mapa não tem regiões: as distribuições ficam vazias. Crie ou aceite a proposta em Regiões do mapa.'));
    const tab = (titulo, cab, linhas, nota) => { const b = u.el('section', 'igl-bl'); b.append(u.el('h3', null, titulo)); const t = u.el('table', 'mp-tab'); const h = u.el('tr'); cab.forEach((c) => h.append(u.el('th', null, c))); t.append(h); linhas.forEach((l) => { const tr = u.el('tr'); l.forEach((c) => { const td = u.el('td'); if (c instanceof Node) td.append(c); else td.textContent = c == null ? '—' : c; tr.append(td); }); t.append(tr); }); if (!linhas.length) { const tr = u.el('tr'); const td = u.el('td', null, 'Sem ocorrências no recorte.'); td.colSpan = cab.length; tr.append(td); t.append(tr); } b.append(u.el('div', 'tw')); b.lastChild.append(t); if (nota) b.append(u.el('p', 'igl-nota', nota)); return b; };
    const cls = (chave) => { const c = (d.classificacao || {})[chave]; const s = u.el('select', 'mp-cls'); [['', 'Sem classificação'], ['tendência', 'Tendência (sua leitura)'], ['confirmado', 'Confirmado por você'], ['descartado', 'Descartado']].forEach(([v, t]) => { const o = u.el('option', null, t); o.value = v; s.append(o); }); s.value = c ? c.status : ''; s.setAttribute('aria-label', 'Classificação manual'); s.onchange = () => u.post('mapa/padroes/classificar', { chave, status: s.value }).then((j) => { d.classificacao = j.classificacao; }); return s; };
    const quem = S.vista === 'adv' ? 'adv' : 'meu';
    const pref = `${quem}:${F.mapa}:`;
    raiz.append(tab(`Distribuições iniciais (${d.t_distribuicao} s)`, ['Distribuição', 'Ocorrências', 'Amostra', 'Partidas', 'Classificação', 'Evidências'],
      d.distribuicoes.map((x) => [x.chave, fmtP(x), selo(u, x), x.partidas, cls(pref + 'dist:' + x.chave), evid(u, x.evidencias)]),
      d.diversidade_por_lado ? 'Diversidade (número efetivo ÷ rounds, 0 a 1): ' + Object.entries(d.diversidade_por_lado).map(([l, v]) => v ? `${l} ${String(v.indice).replace('.', ',')} — ${v.leitura} (${v.distintos} distribuições diferentes em ${v.n} rounds)` : '').join(' · ') : ''));
    raiz.append(tab('Regiões / zonas ocupadas', ['Zona', 'Rounds com presença', 'Amostra', 'Evidências'], d.regioes.map((x) => [x.regiao, fmtP(x), selo(u, x), evid(u, x.evidencias)])));
    raiz.append(tab('Finalizações (plant por bombsite)', ['Bombsite', 'Plants', 'Amostra', 'Classificação', 'Evidências'], d.finalizacoes.map((x) => [x.chave, fmtP(x), selo(u, x), cls(pref + 'site:' + x.chave), evid(u, x.evidencias)]),
      [...d.finalizacoes_apos.map((x) => `${x.contexto}: ` + Object.entries(x.sites).map(([s, p]) => `${s} ${fmtP(p)}`).join(' · ')), ...d.finalizacoes_por_compra.map((x) => `compra ${x.compra}: ` + Object.entries(x.sites).map(([s, p]) => `${s} ${fmtP(p)}`).join(' · '))].join('  |  ')));
    const rt = d.ritmo; const fm = (x) => (x ? `mediana ${x.mediana} s (25%–75%: ${x.p25}–${x.p75} s; n=${x.n})` : 'sem ocorrências');
    raiz.append(tab('Ritmo e rotação', ['Medida', 'Valor'], [['Primeiro contato', fm(rt.primeiro_contato)], ['Plant', fm(rt.plant)], ['Rotação (até 25 m do plant, a partir do primeiro abate)', fm(rt.rotacao)]], d.metodo.rotacao));
    raiz.append(tab('Mudança de distribuição em relação ao round anterior (mesmo lado)', ['Contexto', 'Mudou', 'Amostra'], d.mudanca_apos.map((x) => [x.contexto, fmtP(x), selo(u, x)])));
    raiz.append(tab('Dependência de jogadores (abates de abertura)', ['Jogador', 'Aberturas', 'Amostra', 'Evidências'], d.dependencia.map((x) => [x.jogador, fmtP(x), selo(u, x), evid(u, x.evidencias)])));
    raiz.append(tab(`Padrões individuais (zona mais frequente aos ${d.t_distribuicao} s)`, ['Jogador', 'Zona', 'Frequência', 'Amostra', 'Evidências'], d.individuais.map((x) => [x.jogador, x.zona, fmtP(x), selo(u, x), evid(u, x.evidencias)])));
    if (S.vista === 'meu') {
      if (d.estrategias) raiz.append(tab('Repetição de estratégias (Playbook)', ['Estratégia', 'Rounds', 'Amostra'], d.estrategias.lista.map((x) => [((base.estrategias || []).find((e) => e.id === x.estrategia) || {}).nome || x.estrategia, fmtP(x), selo(u, x)]), d.estrategias.lista.length ? '' : 'Nenhum round associado a estratégia: associe em Playbook › Biblioteca para medir a repetição do plano.'));
      if (d.repeticao_desempenho) { const rr = d.repeticao_desempenho; raiz.append(tab('Repetição × desempenho', ['Recorte', 'Vitórias', 'Amostra'], [[`Com ${rr.distribuicao_mais_usada}`, fmtP(rr.com), selo(u, rr.com)], ['Demais rounds', fmtP(rr.demais), selo(u, rr.demais)]], rr.nota)); }
    }
    raiz.append(u.el('p', 'igl-nota', `Método: ${d.metodo.distribuicao}; diversidade = ${d.metodo.diversidade}; ${d.metodo.amostra}.`));
  };
  function visao(raiz, u, d) {
    const b = u.el('section', 'igl-bl'); b.append(u.el('h3', null, 'Como o adversário enxergaria nosso time?'));
    b.append(u.el('p', 'igl-nota', d.fontes));
    const lst = (tit, xs, f) => { b.append(u.el('h4', 'mp-h4', tit)); if (!xs.length) b.append(u.el('p', 'igl-nota', 'Sem ocorrências.')); xs.forEach((x) => { const p = u.el('p', 'mp-lin'); p.append(u.el('b', null, f(x)), u.el('span', null, ' ' + fmtP(x) + ' '), selo(u, x)); if (x.evidencias) p.append(evid(u, x.evidencias)); b.append(p); }); };
    lst('Onde plantamos', d.plants, (x) => x.chave);
    lst('Onde nossos jogadores morreram', d.onde_morremos, (x) => x.zona);
    lst('De onde nossos jogadores mataram', d.onde_matamos, (x) => x.zona);
    lst('Armas vistas nos nossos abates', d.armas, (x) => x.arma);
    b.append(u.el('p', 'igl-nota', d.primeiro_contato ? `Primeiro contato do round (qualquer lado): mediana ${d.primeiro_contato.mediana} s em ${d.primeiro_contato.n} rounds.` : ''));
    raiz.append(b);
  }

  // ================================================================ ritmo
  window.IGLMapaRitmo = function (raiz, u) {
    if (!carregaBase(u, u.redesenha)) { raiz.append(u.el('p', 'igl-nota', 'Carregando…')); return; }
    const S = u.S.rit; S.F = S.F || { mapa: 'Mirage', equipe: 'meu' };
    const fl = filtros(u, S.F, (k, v) => { S.F[k] = v; S.d = null; u.redesenha(); }, { semJogador: true, semSituacao: true, semIntervalo: true });
    fl.append(u.sel('Cortes das categorias', S.cortes || '0.1,0.35,0.65,0.9', [['0.1,0.35,0.65,0.9', '10/35/65/90%'], ['0.2,0.4,0.6,0.8', '20/40/60/80%'], ['0.05,0.25,0.75,0.95', '5/25/75/95%']], (v) => { S.cortes = v; S.d = null; u.redesenha(); }));
    raiz.append(fl);
    if (!S.d) { u.get('mapa/ritmo', Object.assign(limpa(S.F), { cortes: S.cortes || '', round: S.round || '' })).then((j) => { S.d = j; u.redesenha(); }); raiz.append(u.el('p', 'igl-nota', 'Calculando…')); return; }
    const d = S.d;
    raiz.append(u.el('p', 'igl-nota', `${d.rounds} rounds. ${d.metodo}`));
    const b = u.el('section', 'igl-bl'); b.append(u.el('h3', null, 'Tempos por lado'));
    const t = u.el('table', 'mp-tab'); const h = u.el('tr'); ['Lado', 'Medida', 'Ocorreu', 'Mediana', '25%–75%', 'Limites das categorias (s)'].forEach((c) => h.append(u.el('th', null, c))); t.append(h);
    d.resumo.forEach((x) => { const tr = u.el('tr'); [x.lado, x.nome, fmtP(x.ocorreu), x.mediana != null ? x.mediana + (x.metrica === 'mudancas_velocidade' ? '' : ' s') : '—', x.p25 != null ? `${x.p25}–${x.p75}` : '—', x.limites ? x.limites.limites.join(' · ') : (x.metrica === 'mudancas_velocidade' ? 'contagem' : 'amostra insuficiente')].forEach((c) => tr.append(u.el('td', null, String(c)))); t.append(tr); });
    b.append(u.el('div', 'tw')); b.lastChild.append(t); b.append(u.el('p', 'igl-nota', 'Categorias, do menor tempo para o maior: ' + d.categorias.join(' · ') + '. São relativas a esta amostra (mesmo mapa e lado), não a um padrão universal.'));
    raiz.append(b);
    const rb = u.el('section', 'igl-bl'); rb.append(u.el('h3', null, 'Intensidade coletiva ao longo do round'));
    rb.append(u.sel('Round', S.round || '', [['', 'Escolha…']].concat(d.linhas.map((x) => [`${x.k}:${x.r}`, `#${x.k} R${x.r} · ${x.lado} · ${x.ganhou ? 'vencido' : 'perdido'}`])), (v) => { S.round = v; S.d = null; u.redesenha(); }));
    if (d.serie) {
      const L = d.linhas.find((x) => `${x.k}:${x.r}` === S.round);
      rb.append(grafico(u, d.serie, L));
      if (L) {
        const p = u.el('div', 'mp-cats');
        Object.entries(L.valores).forEach(([k, v]) => { const c = L.categorias[k]; const x = u.el('span', 'mp-cat'); x.append(u.el('b', null, d.rotulos[k] + ': '), `${v}${k === 'mudancas_velocidade' ? '' : ' s'}`, c ? u.el('em', null, ' · ' + c) : ''); p.append(x); });
        rb.append(p, u.btn('Abrir este round no Replay', '', () => abreReplay(L.k, L.r, 0)));
      }
    }
    raiz.append(rb);
  };
  function grafico(u, serie, L) {
    const W = 900, H = 170, P = 28; const tmax = serie[serie.length - 1][0] || 1;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'mp-graf'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Velocidade média do time por segundo do round');
    const x = (t) => P + (t / tmax) * (W - P - 8); const y = (v) => H - 20 - (Math.min(v, 7) / 7) * (H - 34);
    const mk = (t, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); return e; };
    [1.5, 3.5].forEach((v) => { mk('line', { x1: P, x2: W - 8, y1: y(v), y2: y(v), stroke: '#3A434D', 'stroke-dasharray': '4 4' }); mk('text', { x: 2, y: y(v) + 4, fill: '#8C949E', 'font-size': 10 }).textContent = v + ' m/s'; });
    let dpath = ''; serie.forEach(([t, v]) => { if (v == null) return; dpath += (dpath ? 'L' : 'M') + x(t).toFixed(1) + ',' + y(v).toFixed(1); });
    mk('path', { d: dpath, fill: 'none', stroke: '#E6DF45', 'stroke-width': 2 });
    if (L) Object.entries(L.valores).forEach(([k, v]) => { if (k === 'mudancas_velocidade' || k.startsWith('intervalo') || k === 'tempo_mudanca' || v == null || v < 0) return; mk('line', { x1: x(v), x2: x(v), y1: 10, y2: H - 20, stroke: '#4FB3FF', 'stroke-width': 1 }); const tx = mk('text', { x: x(v) + 3, y: 14 + (['primeiro_contato', 'primeiro_abate', 'primeira_morte', 'primeiro_reagrupamento', 'acao_coletiva', 'plant'].indexOf(k) * 11), fill: '#9FC7F0', 'font-size': 10 }); tx.textContent = ({ primeiro_contato: 'contato', primeiro_abate: '1º abate', primeira_morte: '1ª morte', primeiro_reagrupamento: 'reagrupa', acao_coletiva: 'ação coletiva', plant: 'plant' })[k] || k; });
    for (let t = 0; t <= tmax; t += 20) mk('text', { x: x(t) - 6, y: H - 5, fill: '#8C949E', 'font-size': 10 }).textContent = t + 's';
    return svg;
  }
})();
