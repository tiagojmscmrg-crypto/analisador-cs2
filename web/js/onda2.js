// Onda 2: o que mais custa (prioridades), metas com progresso, "O que você faria?", duelos por zona e a mira por dentro.
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const bool = (v) => String(v).toLowerCase() === 'true';
  const n1 = (v) => (+v).toFixed(1).replace('.', ',');
  const pct = (v) => Math.round(+v) + '%';
  const ARMA_NOME = { ak47: 'AK-47', m4a1_silencer: 'M4A1-S', m4a1: 'M4A4', usp_silencer: 'USP-S', mac10: 'MAC-10', mp5sd: 'MP5-SD', awp: 'AWP', elite: 'Dual Berettas', glock: 'Glock-18', deagle: 'Desert Eagle', galilar: 'Galil AR', famas: 'FAMAS', ssg08: 'SSG 08', mp9: 'MP9', p90: 'P90', hkp2000: 'P2000', p250: 'P250', tec9: 'Tec-9', fiveseven: 'Five-SeveN', cz75a: 'CZ75-Auto', ump45: 'UMP-45', mp7: 'MP7', aug: 'AUG', sg556: 'SG 553', revolver: 'R8', xm1014: 'XM1014', mag7: 'MAG-7', nova: 'Nova', sawedoff: 'Sawed-Off', negev: 'Negev', m249: 'M249', bizon: 'PP-Bizon', inferno: 'Molotov', hegrenade: 'HE', knife: 'Faca' };
  const armaNome = (a) => ARMA_NOME[a] || a;
  const irReplay = (r, t, k, pausa) => { window.abMostrar('replay'); if (window.rpIrPara) window.rpIrPara(+r, t, +k, pausa); };

  const CAUSA = {
    troca_justa: 'Duelo disputado (os dois deram dano)', reagiu_depois: 'Ele acertou primeiro', errou: 'Atirou primeiro e errou',
    sem_reagir: 'Não chegou a atirar', andando: 'Atirou andando', de_costas: 'Pego de lado ou pelas costas', cego: 'Estava cego', recarregando: 'Recarregando',
  };
  const DECISAO = {
    sozinho: 'Morreu longe do time, sem troca', abertura: 'Perdeu o duelo de abertura', entrada: 'Entrou sem utilitária', bolso: 'Morreu com granada no bolso',
  };

  // ---------- custo dos erros ----------
  dash.calc('custo_causas', {
    title: 'Custo de cada tipo de morte',
    description: 'Soma da queda na chance de vitória do round (em rounds) causada pelas suas mortes, por causa da morte.',
    inputs: ['custo_mortes'],
    fn: (custo_mortes) => {
      const m = new Map();
      for (const r of custo_mortes) {
        const o = m.get(r.causa) || { chave: r.causa, mortes: 0, soma: 0 };
        o.mortes += 1; o.soma += +r.custo || 0; m.set(r.causa, o);
      }
      return [...m.values()].map((o) => ({ chave: o.chave, vezes: o.mortes, rounds: +(o.soma / 100).toFixed(1), media: +(o.soma / o.mortes).toFixed(1) }))
        .sort((a, b) => b.rounds - a.rounds);
    },
  });
  dash.calc('custo_decisoes', {
    title: 'Custo de cada erro de decisão',
    description: 'Soma da queda na chance de vitória do round (em rounds) nos momentos marcados como erro pelo coach, por tipo.',
    inputs: ['all_momentos'],
    fn: (all_momentos) => {
      const m = new Map();
      for (const r of all_momentos) {
        if (r.tipo !== 'erro' || r.delta === '' || isNaN(+r.delta) || +r.delta >= 0) continue;
        const o = m.get(r.cat) || { chave: r.cat, vezes: 0, soma: 0 };
        o.vezes += 1; o.soma += -r.delta; m.set(r.cat, o);
      }
      return [...m.values()].map((o) => ({ chave: o.chave, vezes: o.vezes, rounds: +(o.soma / 100).toFixed(1), media: +(o.soma / o.vezes).toFixed(1) }))
        .sort((a, b) => b.rounds - a.rounds);
    },
  });

  const prState = { modo: 'causa', sel: null, mais: false };
  dash.draw('pr-custo', (box) => {
    const fonte = prState.modo === 'causa' ? 'custo_causas' : 'custo_decisoes';
    const A = dash.data(fonte), C = dash.data('custo_mortes'), Mo = dash.data('all_momentos'), P = dash.data('partidas');
    if (A.status !== 'ok' || !A.data) { box.textContent = A.status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    box.replaceChildren();
    const NOMES = prState.modo === 'causa' ? CAUSA : DECISAO;
    const seg = el('div', 'rp2-seg pr-seg');
    const b1 = el('button', prState.modo === 'causa' ? 'on' : '', 'Por causa da morte');
    const b2 = el('button', prState.modo === 'decisao' ? 'on' : '', 'Por decisão');
    b1.onclick = () => { prState.modo = 'causa'; prState.sel = null; dash.draw('pr-custo'); };
    b2.onclick = () => { prState.modo = 'decisao'; prState.sel = null; dash.draw('pr-custo'); };
    seg.append(b1, b2); box.append(seg);
    const rows = A.data.filter((r) => NOMES[r.chave]);
    if (!rows.length) { box.append(el('p', 'note', 'Nada para mostrar.')); return; }
    if (!prState.sel) prState.sel = rows[0].chave;
    const max = d3.max(rows, (r) => r.rounds) || 1;
    const lista = el('div', 'pr-bars');
    rows.forEach((r, i) => {
      const it = el('button', 'pr-bar' + (r.chave === prState.sel ? ' on' : ''));
      it.dataset.source = fonte; it.dataset.where = 'chave=' + encodeURIComponent(r.chave);
      const nm = el('span', 'pr-nm', `${i + 1}. ${NOMES[r.chave]}`);
      const w = el('span', 'pr-bw'); const b = el('span', 'pr-bb'); b.style.width = (100 * r.rounds / max) + '%'; w.append(b);
      const v = el('span', 'pr-v'); const vr = el('b', null, n1(r.rounds)); vr.dataset.field = 'rounds'; v.append(vr, document.createTextNode(' rounds'));
      const s = el('span', 'pr-s', `${r.vezes} lance${r.vezes === 1 ? '' : 's'} · em média −${n1(r.media)} p.p. cada`);
      it.append(nm, w, v, s);
      it.onclick = () => { prState.sel = r.chave; prState.mais = false; dash.draw('pr-custo'); };
      lista.append(it);
    });
    box.append(lista);
    // lances do item escolhido
    const pmap = new Map(P.status === 'ok' ? P.data.map((p) => [String(p.partida), p]) : []);
    let lances = [];
    if (prState.modo === 'causa' && C.status === 'ok') {
      lances = C.data.filter((r) => r.causa === prState.sel).map((r) => ({ k: r.partida, r: +r.round, t: +r.t, custo: +r.custo, tit: r.texto, fix: r.dica, lugar: r.lugar,
        antes: r.antes === '' ? null : +r.antes, depois: r.depois === '' ? null : +r.depois, quem: r.assassino, arma: r.arma, sozinho: bool(r.sozinho), trocado: bool(r.trocado), troca_estado: r.troca_estado, troca_autoria: r.troca_autoria }));
    } else if (Mo.status === 'ok') {
      lances = Mo.data.filter((r) => r.tipo === 'erro' && r.cat === prState.sel && +r.delta < 0)
        .map((r) => ({ k: r.partida, r: +r.r, t: +r.t, custo: -r.delta, tit: `${r.titulo}: ${r.texto}`, fix: r.corrigir }));
    }
    lances.sort((a, b) => b.custo - a.custo);
    const det = el('div', 'pr-det');
    const linhaSel = rows.find((r) => r.chave === prState.sel);
    det.append(el('div', 'pr-det-h', `${NOMES[prState.sel]}: os lances que mais custaram`));
    if (linhaSel) det.append(el('div', 'pr-s', `${linhaSel.vezes} lances somam ${n1(linhaSel.rounds)} rounds de chance: a soma das quedas de cada lance (em p.p.) dividida por 100. É uma estimativa agregada, não rounds perdidos de fato.`));
    // a correção é a mesma para a categoria inteira: aparece uma vez aqui, não em cada cartão
    const fixes = [...new Set(lances.map((x) => x.fix).filter(Boolean))];
    if (fixes.length === 1) { const f = el('div', 'pr-lf pr-fix1'); f.append(el('b', null, 'Como corrigir (vale para todos os lances abaixo): '), document.createTextNode(fixes[0])); det.append(f); }
    const mostra = prState.mais ? lances : lances.slice(0, 8);
    for (const x of mostra) {
      const p = pmap.get(String(x.k));
      const c = el('div', 'pr-lance');
      const h = el('div', 'pr-lh');
      const pc = el('span', 'pr-lc', `−${n1(x.custo)} p.p.`);
      pc.title = 'Queda estimada na chance de vitória do round, em pontos percentuais';
      h.append(pc, el('span', null, `#${x.k}${p ? ' ' + p.mapa : ''} · round ${x.r} · ${mmss(115 - x.t)} no relógio`));
      c.append(h);
      if (x.antes != null && x.depois != null) c.append(el('div', 'pr-s', `Chance do seu time: ${n1(x.antes)}% antes → ${n1(x.depois)}% depois`));
      c.append(el('div', 'pr-lt', x.tit));
      const fatos = [];
      if (x.quem) fatos.push(`por ${x.quem}${x.arma ? ' (' + armaNome(x.arma) + ')' : ''}`);
      if (x.sozinho != null && prState.modo === 'causa') fatos.push(window.csTroca && x.troca_estado !== undefined ? window.csTroca.textoCausa(x) : x.trocado ? 'sua morte foi trocada' : x.sozinho ? 'sem colega perto para trocar' : 'colega perto, mas não trocou');
      if (fatos.length) c.append(el('div', 'pr-s', fatos.join(' · ')));
      if (x.fix && fixes.length !== 1) { const f = el('div', 'pr-lf'); f.append(el('b', null, 'Como corrigir: '), document.createTextNode(x.fix)); c.append(f); }
      const ver = el('button', 'db-mc-ver', '▸ Ver lance'); ver.title = 'Abre o replay pausado 3 s antes'; ver.onclick = () => irReplay(x.r, Math.max(0, x.t - 3), x.k, true);
      c.append(ver); det.append(c);
    }
    if (lances.length > 8) {
      const m = el('button', 'rvoltar', prState.mais ? 'mostrar menos' : `mostrar os ${lances.length}`);
      m.onclick = () => { prState.mais = !prState.mais; dash.draw('pr-custo'); }; det.append(m);
    }
    box.append(det);
  });

  // ---------- metas ----------
  const METAS = [
    { k: 'parado_pct', alvo: 65, maior: true },
    { k: 'sem_troca_pct', alvo: 40, maior: false },
    { k: 'primeira_bala_pct', alvo: 25, maior: true },
  ];
  dash.calc('metas_partida', {
    title: 'Metas por partida',
    description: 'Por partida: parado ao atirar e precisão da 1ª bala (seus) e a parte das suas mortes em que você estava longe do time e ninguém trocou.',
    inputs: ['mira_jogadores', 'mortes_causa', 'partidas'],
    fn: (mira_jogadores, mortes_causa, partidas) => partidas.map((p) => {
      const k = String(p.partida);
      const eu = mira_jogadores.find((j) => String(j.partida) === k && String(j.eu).toLowerCase() === 'true');
      const ms = mortes_causa.filter((m) => String(m.partida) === k && (window.csTroca && m.troca_estado !== undefined ? window.csTroca.conhecida(m) : true));
      const st = ms.filter((m) => String(m.sozinho).toLowerCase() === 'true' && (window.csTroca && m.troca_estado !== undefined ? window.csTroca.semTroca(m) : String(m.trocado).toLowerCase() !== 'true')).length;
      return { partida: +k, mapa: p.mapa, parado_pct: eu ? +eu.parado_pct : null, primeira_bala_pct: eu ? +eu.primeira_bala_pct : null,
        sem_troca_pct: ms.length ? +(100 * st / ms.length).toFixed(1) : null };
    }).sort((a, b) => a.partida - b.partida),
  });
  dash.calc('metas', {
    title: 'Metas: onde você está',
    description: 'Média das suas 3 partidas mais recentes e das 3 primeiras, para cada meta.',
    inputs: ['metas_partida'],
    fn: (metas_partida) => METAS.map((m) => {
      const v = metas_partida.filter((r) => r[m.k] != null).map((r) => r[m.k]);
      const med = (a) => (a.length ? +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) : null);
      return { meta: m.k, atual: med(v.slice(-3)), inicio: med(v.slice(0, 3)), alvo: m.alvo };
    }),
  });
  for (const m of METAS) {
    dash.draw('mt-' + m.k, (box) => {
      const R = dash.data('metas'), S = dash.data('metas_partida');
      if (R.status !== 'ok' || !R.data || S.status !== 'ok' || !S.data) { box.textContent = '—'; return; }
      const r = R.data.find((x) => x.meta === m.k); if (!r || r.atual == null) { box.textContent = '—'; return; }
      box.replaceChildren();
      const bateu = m.maior ? r.atual >= m.alvo : r.atual <= m.alvo;
      const top = el('div', 'mt-top');
      const v = el('span', 'mt-v ' + (bateu ? 'good' : 'bad'), n1(r.atual) + '%'); v.dataset.source = 'metas'; v.dataset.where = 'meta=' + m.k; v.dataset.field = 'atual';
      top.append(v, el('span', 'mt-a', `meta ${m.maior ? '≥' : '≤'} ${m.alvo}%`));
      box.append(top);
      // barra: do começo (3 primeiras) até a meta
      const ini = r.inicio == null ? r.atual : r.inicio;
      const dist = Math.abs(m.alvo - ini) || 1;
      const andou = m.maior ? r.atual - ini : ini - r.atual;
      const prog = bateu ? 1 : Math.max(0, Math.min(1, andou / dist));
      const bw = el('div', 'mt-bw'); const bb = el('i'); bb.style.width = (100 * prog) + '%'; bb.style.background = bateu ? '#6fdc7f' : '#facc15'; bw.append(bb);
      box.append(bw);
      const falta = Math.abs(m.alvo - r.atual);
      box.append(el('div', 'mt-s', bateu ? 'Meta batida na média das 3 partidas mais recentes. Mantenha.'
        : `Faltam ${n1(falta)} pontos. Nas 3 primeiras partidas você tinha ${pct(ini)}; ${andou > 0 ? 'está melhorando' : andou < 0 ? 'piorou desde então' : 'ainda não mudou'}.`));
      // linha partida a partida
      const pts = S.data.filter((x) => x[m.k] != null);
      const W = box.clientWidth || 260, H = 64, M = 6;
      const x = d3.scaleLinear().domain(d3.extent(pts, (p) => p.partida)).range([M, W - M]);
      const ys = [...pts.map((p) => p[m.k]), m.alvo];
      const y = d3.scaleLinear().domain([Math.min(...ys) - 3, Math.max(...ys) + 3]).range([H - 12, 6]);
      const svg = d3.select(box).append('svg').attr('class', 'mt-sp').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img')
        .attr('aria-label', 'Valor em cada partida com a linha da meta');
      svg.append('line').attr('x1', M).attr('x2', W - M).attr('y1', y(m.alvo)).attr('y2', y(m.alvo)).style('stroke', '#6fdc7f').style('stroke-dasharray', '4 4');
      svg.append('path').attr('d', d3.line().x((p) => x(p.partida)).y((p) => y(p[m.k]))(pts)).style('fill', 'none').style('stroke', dash.colors[0]).style('stroke-width', 2);
      const tip = csTip(box);
      svg.selectAll('circle').data(pts).join('circle').attr('cx', (p) => x(p.partida)).attr('cy', (p) => y(p[m.k])).attr('r', 3.5)
        .style('fill', (p) => ((m.maior ? p[m.k] >= m.alvo : p[m.k] <= m.alvo) ? '#6fdc7f' : dash.colors[0]))
        .on('pointermove', (ev, p) => tip.show(ev, `#${p.partida} ${p.mapa}: ${n1(p[m.k])}%`)).on('pointerleave', () => tip.hide());
      svg.append('text').attr('x', M).attr('y', H - 1).text(`#${pts[0].partida}`).style('font-size', '10px').style('fill', 'var(--cds-text-secondary)');
      svg.append('text').attr('x', W - M).attr('y', H - 1).attr('text-anchor', 'end').text(`#${pts[pts.length - 1].partida}`).style('font-size', '10px').style('fill', 'var(--cds-text-secondary)');
    });
  }

  // ---------- "O que você faria?" ----------
  const qz = { ordem: null, i: 0, resp: new Map(), filtro: '' };
  try { const s = JSON.parse(localStorage.getItem('cs-quiz') || '{}'); qz.resp = new Map(Object.entries(s)); } catch (e) { /* sem armazenamento */ }
  const qzSalva = () => { try { localStorage.setItem('cs-quiz', JSON.stringify(Object.fromEntries(qz.resp))); } catch (e) { /* */ } };
  dash.draw('qz', (box) => {
    const Q = dash.data('quiz');
    if (Q.status !== 'ok') { box.textContent = Q.status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    box.replaceChildren();
    // ordem: intercala os tipos para não repetir a mesma situação em sequência
    let base = Q.data.filter((q) => !qz.filtro || (qz.filtro === 'erro' ? q.tipo === 'erro' : q.tipo === 'ok'));
    if (!qz.ordem || qz.ordemKey !== qz.filtro) {
      const grupos = d3.groups(base.sort((a, b) => (+b.partida - +a.partida) || (+a.r - +b.r)), (q) => q.cat).map(([, g]) => g);
      const out = []; let j = 0;
      while (out.length < base.length) { for (const g of grupos) if (g[j]) out.push(g[j]); j++; }
      qz.ordem = out; qz.ordemKey = qz.filtro; qz.i = Math.max(0, out.findIndex((q) => !qz.resp.has(q.id)));
    }
    const L = qz.ordem; if (!L.length) { box.append(el('p', 'note', 'Nenhuma situação neste filtro.')); return; }
    const q = L[Math.min(qz.i, L.length - 1)];
    // placar e filtro
    const resp = L.filter((x) => qz.resp.has(x.id));
    const certas = resp.filter((x) => +qz.resp.get(x.id) === +x.certa).length;
    const top = el('div', 'qz-top');
    const sel = el('select', 'dash-select'); sel.setAttribute('aria-label', 'Quais situações');
    for (const [v, t] of [['', 'Todas as situações'], ['erro', 'Só onde você errou'], ['ok', 'Só onde você acertou']]) sel.append(new Option(t, v));
    sel.value = qz.filtro; sel.onchange = () => { qz.filtro = sel.value; dash.draw('qz'); };
    const pl = el('div', 'qz-pl'); pl.append(el('b', null, `${certas} de ${resp.length}`), document.createTextNode(` certas · situação ${qz.i + 1} de ${L.length}`));
    const zera = el('button', 'rvoltar', 'recomeçar'); zera.onclick = () => { qz.resp.clear(); qzSalva(); qz.ordem = null; dash.draw('qz'); };
    top.append(sel, pl, zera); box.append(top);
    // a situação
    const card = el('div', 'qz-card'); card.dataset.source = 'quiz'; card.dataset.where = 'id=' + encodeURIComponent(q.id);
    card.append(el('div', 'qz-h', `#${q.partida} ${q.mapa} · round ${q.r} · ${mmss(115 - +q.t)} no relógio · você no ${q.lado}`));
    const chips = el('div', 'qz-chips');
    const chip = (t) => chips.append(el('span', 'qz-chip', t));
    chip(`Vivos: ${q.nos} do seu time x ${q.eles} deles`); chip(`Sua vida: ${q.vida}`);
    if (q.chance !== '') chip(`Chance do seu time: ${q.chance}%`);
    if (q.lugar) chip(`Você: ${q.lugar}`);
    card.append(chips, el('div', 'qz-ctx', q.contexto), el('div', 'qz-p', 'O que você faz?'));
    const resposta = qz.resp.has(q.id) ? +qz.resp.get(q.id) : null;
    const ops = el('div', 'qz-ops');
    [q.op1, q.op2, q.op3, q.op4].forEach((t, i) => {
      const b = el('button', 'qz-op', t);
      if (resposta != null) {
        if (i + 1 === +q.certa) b.classList.add('certa');
        else if (i + 1 === resposta) b.classList.add('errada');
        b.disabled = true;
      }
      b.onclick = () => { qz.resp.set(q.id, i + 1); qzSalva(); dash.draw('qz'); };
      ops.append(b);
    });
    card.append(ops);
    const ver = el('button', 'db-mc-ver', '▸ Ver a situação no replay (pausado)');
    ver.onclick = () => irReplay(q.r, +q.t, q.partida, true);
    if (resposta == null) card.append(ver);
    if (resposta != null) {
      const ok = resposta === +q.certa;
      const fb = el('div', 'qz-fb ' + (ok ? 'ok' : 'erro'));
      fb.append(el('div', 'qz-fb-h', ok ? 'Isso. É o que o coach recomenda.' : 'Não é o que o coach recomenda.'));
      const feito = q.tipo === 'erro' ? 'O que aconteceu de verdade (você fez diferente):' : 'O que aconteceu de verdade (você acertou na partida):';
      fb.append(el('div', 'qz-fb-s', feito));
      const tx = el('div', 'qz-fb-t'); tx.append(el('b', null, q.titulo + '. '), document.createTextNode(q.texto));
      fb.append(tx);
      if (q.corrigir) { const f = el('div', 'qz-fb-t'); f.append(el('b', null, 'Como corrigir: '), document.createTextNode(q.corrigir)); fb.append(f); }
      const bts = el('div', 'qz-bts');
      const vr = el('button', 'db-mc-ver', '▸ Ver o que aconteceu no replay'); vr.onclick = () => irReplay(q.r, +q.t_lance, q.partida);
      const px = el('button', 'qz-next', 'Próxima situação →'); px.onclick = () => { qz.i = (qz.i + 1) % L.length; dash.draw('qz'); };
      bts.append(vr, px); fb.append(bts);
      card.append(fb);
    } else {
      const pul = el('button', 'rvoltar', 'pular'); pul.onclick = () => { qz.i = (qz.i + 1) % L.length; dash.draw('qz'); }; card.append(pul);
    }
    box.append(card);
  });

  // ---------- duelos por zona ----------
  dash.calc('duelos_zona', {
    title: 'Duelos por zona do mapa',
    description: 'Seus duelos (kills e mortes contra inimigos) agrupados pela posição onde você estava, com quantos você venceu.',
    inputs: ['duelos'],
    fn: (duelos) => {
      const m = new Map();
      for (const d of duelos) {
        const k = d.radar + '|' + d.zona;
        const o = m.get(k) || { radar: d.radar, mapa: d.mapa, zona: d.zona, duelos: 0, vitorias: 0, sx: 0, sy: 0 };
        o.duelos += 1; o.vitorias += String(d.ganhou).toLowerCase() === 'true' ? 1 : 0; o.sx += +d.x; o.sy += +d.y; m.set(k, o);
      }
      return [...m.values()].map((o) => ({ radar: o.radar, mapa: o.mapa, zona: o.zona, duelos: o.duelos, vitorias: o.vitorias,
        pct: Math.round(100 * o.vitorias / o.duelos), x: +(o.sx / o.duelos).toFixed(1), y: +(o.sy / o.duelos).toFixed(1) }));
    },
  });
  const duState = { radar: null, zona: null };
  const corPct = (p) => (p >= 55 ? '#6fdc7f' : p >= 40 ? '#facc15' : '#ff6b7a');
  dash.draw('du-mapa', (box) => {
    const Z = dash.data('duelos_zona'), D = dash.data('duelos');
    if (Z.status !== 'ok' || !Z.data || D.status !== 'ok') { box.textContent = '—'; return; }
    box.replaceChildren();
    const radares = d3.rollups(Z.data, (v) => d3.sum(v, (z) => z.duelos), (z) => z.radar).sort((a, b) => b[1] - a[1]);
    if (!duState.radar) duState.radar = radares.length ? radares[0][0] : null;
    const nomeMapa = (r) => (Z.data.find((z) => z.radar === r) || {}).mapa || r;
    const ctl = el('div', 'ctl');
    const f = el('div', 'fld'); f.append(el('span', 'fld-l', 'Mapa'));
    const sel = el('select', 'dash-select'); sel.setAttribute('aria-label', 'Mapa dos duelos');
    for (const [r, n] of radares) sel.append(new Option(`${nomeMapa(r)} (${n} duelos)`, r));
    sel.value = duState.radar; sel.onchange = () => { duState.radar = sel.value; duState.zona = null; dash.draw('du-mapa'); };
    f.append(sel); ctl.append(f); box.append(ctl);
    const zonas = Z.data.filter((z) => z.radar === duState.radar);
    const duels = D.data.filter((d) => d.radar === duState.radar);
    const wrap = el('div', 'maplayout'); box.append(wrap);
    const mp = el('div', 'rmap'); wrap.append(mp);
    const svg = d3.select(mp).append('svg').attr('viewBox', '0 0 1024 1024').attr('role', 'img').attr('aria-label', `Duelos por zona em ${nomeMapa(duState.radar)}`);
    svg.attr('data-source', 'duelos_zona');
    if (RADAR[duState.radar]) svg.append('image').attr('href', RADAR[duState.radar]).attr('width', 1024).attr('height', 1024).style('opacity', 0.75);
    const gL = svg.append('g'), gD = svg.append('g'), gZ = svg.append('g');
    const side = el('div', 'du-side'); wrap.append(side);
    const r_ = (n) => 14 + 7 * Math.sqrt(n);
    const zg = gZ.selectAll('g').data(zonas.sort((a, b) => b.duelos - a.duelos)).join('g').style('cursor', 'pointer')
      .attr('transform', (z) => `translate(${z.x},${z.y})`);
    zg.append('circle').attr('r', (z) => r_(z.duelos)).style('fill', (z) => corPct(z.pct)).style('fill-opacity', 0.55)
      .style('stroke', (z) => (z.zona === duState.zona ? '#fff' : '#0b0f14')).style('stroke-width', (z) => (z.zona === duState.zona ? 5 : 2));
    zg.append('text').attr('text-anchor', 'middle').attr('dy', '0.35em').text((z) => `${z.vitorias}/${z.duelos}`)
      .style('font-size', '20px').style('font-weight', '800').style('fill', '#fff').style('paint-order', 'stroke').style('stroke', '#0b0f14').style('stroke-width', 4);
    // nome só nas zonas com 3+ duelos (ou na escolhida), para não embolar
    zg.append('text').attr('text-anchor', 'middle').attr('y', (z) => r_(z.duelos) + 18).text((z) => (z.duelos >= 3 || z.zona === duState.zona ? z.zona : ''))
      .style('font-size', '17px').style('font-weight', '700').style('fill', '#fff').style('paint-order', 'stroke').style('stroke', '#0b0f14').style('stroke-width', 4);
    zg.on('click', (ev, z) => { duState.zona = duState.zona === z.zona ? null : z.zona; dash.draw('du-mapa'); });
    // lado: a zona escolhida ou o ranking
    if (duState.zona) {
      const z = zonas.find((x) => x.zona === duState.zona);
      const lst = duels.filter((d) => d.zona === duState.zona).sort((a, b) => (+a.partida - +b.partida) || (+a.round - +b.round));
      // duelos da zona: você -> inimigo
      gL.selectAll('line').data(lst).join('line').attr('x1', (d) => +d.x).attr('y1', (d) => +d.y).attr('x2', (d) => +d.ox).attr('y2', (d) => +d.oy)
        .style('stroke', (d) => (bool(d.ganhou) ? '#6fdc7f' : '#ff6b7a')).style('stroke-width', 2.5).style('opacity', 0.8);
      gD.selectAll('circle').data(lst).join('circle').attr('cx', (d) => +d.ox).attr('cy', (d) => +d.oy).attr('r', 7)
        .style('fill', '#EC7876').style('stroke', '#0b0f14').style('stroke-width', 1.5);
      zg.style('opacity', (x) => (x.zona === duState.zona ? 1 : 0.35));
      side.append(el('div', 'du-h', z.zona));
      const s = el('div', 'du-big'); const b = el('b', 'du-pct', pct(z.pct)); b.dataset.source = 'duelos_zona'; b.dataset.where = `radar=${z.radar}&zona=${encodeURIComponent(z.zona)}`; b.dataset.field = 'pct';
      s.append(b, document.createTextNode(` de vitória (${z.vitorias} de ${z.duelos} duelos)`)); side.append(s);
      const dist = d3.median(lst, (d) => +d.dist_m);
      const mortes = lst.filter((d) => !bool(d.ganhou));
      const armas = d3.rollups(mortes, (v) => v.length, (d) => d.arma).sort((a, b) => b[1] - a[1]).slice(0, 3);
      side.append(el('div', 'du-s', `Distância típica do duelo: ${Math.round(dist)} m.` + (armas.length ? ` Te mataram aqui com: ${armas.map(([a, n]) => `${armaNome(a)} (${n})`).join(', ')}.` : '')));
      side.append(el('div', 'du-s', 'No mapa: linha verde = você venceu, vermelha = perdeu; o losango vermelho é onde o inimigo estava.'));
      const ul = el('div', 'du-lista');
      for (const d of lst) {
        const it = el('div', 'du-it ' + (bool(d.ganhou) ? 'v' : 'd'));
        it.append(el('span', 'du-r', bool(d.ganhou) ? '✓' : '✕'),
          el('span', null, `#${d.partida} · R${d.round} · ${bool(d.ganhou) ? 'matou' : 'morreu para'} ${d.inimigo} · ${armaNome(d.arma)} · ${Math.round(+d.dist_m)} m`));
        const v = el('button', 'db-mc-ver', '▸ Ver lance'); v.onclick = () => irReplay(+d.round, Math.max(0, +d.t - 3), d.partida, true); it.append(v);
        ul.append(it);
      }
      side.append(ul);
      const vt = el('button', 'rvoltar', '← todas as zonas'); vt.onclick = () => { duState.zona = null; dash.draw('du-mapa'); }; side.prepend(vt);
    } else {
      side.append(el('div', 'du-h', 'Zonas onde você mais perde'));
      side.append(el('div', 'du-s', 'Bolinha = onde você estava nos duelos. Tamanho = quantos duelos; cor = quantos você venceu (verde 55%+, amarelo 40–55%, vermelho abaixo de 40%). Clique numa zona para ver cada duelo.'));
      const piores = zonas.filter((z) => z.duelos >= 3).sort((a, b) => (a.pct - b.pct) || (b.duelos - a.duelos)).slice(0, 8);
      const ul = el('div', 'du-lista');
      for (const z of piores) {
        const it = el('button', 'du-rk'); it.dataset.source = 'duelos_zona'; it.dataset.where = `radar=${z.radar}&zona=${encodeURIComponent(z.zona)}`;
        const sw = el('span', 'du-sw'); sw.style.background = corPct(z.pct);
        const p = el('b', null, pct(z.pct)); p.dataset.field = 'pct';
        it.append(sw, el('span', 'du-zn', z.zona), p, el('span', 'du-n', `${z.vitorias}/${z.duelos}`));
        it.onclick = () => { duState.zona = z.zona; dash.draw('du-mapa'); };
        ul.append(it);
      }
      if (!piores.length) ul.append(el('p', 'note', 'Poucos duelos neste mapa para comparar zonas.'));
      side.append(ul);
    }
  });

  // ---------- a mira por dentro ----------
  const mtState = { id: null, anim: 0, cheio: false };
  dash.draw('mi-trilha', (box) => {
    const L = dash.data('mira_trilha'), D = dash.data('duelos');
    if (L.status !== 'ok' || D.status !== 'ok') { box.textContent = L.status === 'error' || D.status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    box.replaceChildren();
    if (mtState.anim) { cancelAnimationFrame(mtState.anim); mtState.anim = 0; }
    const k = window.csAba ? String(window.csAba.partida) : '';
    const trilhas = d3.group(L.data, (r) => r.id);
    const duels = D.data.filter((d) => String(d.partida) === k && trilhas.has(d.id)).sort((a, b) => (+a.round - +b.round) || (+a.t - +b.t));
    if (!duels.length) { box.append(el('p', 'note', 'Nenhum duelo com tiro seu nesta partida.')); return; }
    if (!duels.some((d) => d.id === mtState.id)) mtState.id = duels[0].id;
    // resumo da partida: desvio da mira no 1º tiro (amostra da trilha mais próxima do disparo)
    const noTiro = duels.map((d) => {
      const tr = trilhas.get(d.id); const p = tr.reduce((a, b) => (Math.abs(+b.dt) < Math.abs(+a.dt) ? b : a));
      return { d, sx: +p.sx, sy: +p.sy, e: Math.hypot(+p.sx, +p.sy) };
    });
    const totalPartida = D.data.filter((x) => String(x.partida) === k).length;
    const semDado = totalPartida - noTiro.length;
    const medE = d3.median(noTiro, (x) => x.e), mediaE = d3.mean(noTiro, (x) => x.e);
    const medV = d3.median(noTiro, (x) => Math.abs(x.sy));
    const abaixo = noTiro.filter((x) => x.sy > 1).length, longe = noTiro.filter((x) => x.e > 30).length;
    const wrap = el('div', 'mt-wrap'); box.append(wrap);
    const esq = el('div', 'mt-esq'); const dir = el('div', 'mt-dir'); wrap.append(esq, dir);
    esq.append(el('div', 'rp5-escopo', 'Partida selecionada'));
    const res = el('div', 'mi-grid mt-res');
    const kpi = (t, v, c) => { const x = el('div', 'mi-tile'); x.append(el('div', 'mi-t', t), el('div', 'mi-v', v), el('div', 'mi-c', c)); res.append(x); };
    kpi('Desvio total no 1º tiro · mediana', `${n1(medE)}°`, `média ${n1(mediaE)}° (puxada pelos desvios grandes)`);
    kpi('Desvio vertical no 1º tiro · mediana', `${n1(medV)}°`, `${abaixo} de ${noTiro.length} abaixo da cabeça (mais de 1°)`);
    kpi('Duelos válidos', `${noTiro.length} de ${totalPartida}`, semDado ? `${semDado} sem dado de mira (nenhum tiro seu registrado no duelo, ex.: morreu sem atirar)` : 'todos os duelos têm dado de mira');
    esq.append(res);
    if (longe) esq.append(el('div', 'du-s', `${longe} duelo${longe > 1 ? 's' : ''} com desvio acima de 30°: em geral o 1º tiro foi em outro alvo ou durante uma virada; entram na média e quase não mexem na mediana.`));
    const lista = el('div', 'du-lista mt-lista');
    lista.append(el('div', 'du-n mt-lh', 'Cada duelo · desvio total no 1º tiro'));
    for (const x of noTiro) {
      const d = x.d;
      const it = el('button', 'du-rk' + (d.id === mtState.id ? ' on' : ''));
      it.append(el('span', 'du-r ' + (bool(d.ganhou) ? 'v' : 'd'), bool(d.ganhou) ? '✓' : '✕'),
        el('span', 'du-zn', `R${d.round} · ${bool(d.ganhou) ? 'matou' : 'morreu para'} ${d.inimigo}`), el('b', null, `${n1(x.e)}°`));
      it.setAttribute('aria-label', `Round ${d.round}, ${bool(d.ganhou) ? 'venceu' : 'perdeu'} contra ${d.inimigo}, desvio de ${n1(x.e)} graus no primeiro tiro`);
      it.onclick = () => { mtState.id = d.id; mtState.cheio = false; dash.draw('mi-trilha'); };
      lista.append(it);
    }
    esq.append(lista);
    // a trilha escolhida
    const d = duels.find((x) => x.id === mtState.id);
    const tr = (trilhas.get(d.id) || []).map((r) => ({ dt: +r.dt, sx: +r.sx, sy: +r.sy })).sort((a, b) => a.dt - b.dt);
    const t0 = tr.reduce((a, b) => (Math.abs(b.dt) < Math.abs(a.dt) ? b : a));
    const ext = d3.max(tr, (p) => Math.max(Math.abs(p.sx), Math.abs(p.sy))) || 0;
    const sai = ext > 14;
    // escala: padrão ±14° (detalhe da cabeça); "enquadrar trilha inteira" amplia até caber tudo
    const LIM = mtState.cheio && sai ? Math.ceil((ext + 2) / 10) * 10 : 14;
    const passo = LIM <= 14 ? 2 : LIM <= 40 ? 5 : LIM <= 100 ? 10 : 30;
    const S = 340;
    const sc = d3.scaleLinear().domain([-LIM, LIM]).range([0, S]);
    const svg = d3.select(dir).append('svg').attr('viewBox', `0 0 ${S} ${S}`).attr('class', 'mt-svg').attr('role', 'img')
      .attr('aria-label', `Caminho da sua mira em volta da cabeça do inimigo de 1 s antes até logo depois do 1º tiro; desvio no 1º tiro ${n1(Math.hypot(t0.sx, t0.sy))} graus`);
    for (let g = -Math.floor(LIM / passo) * passo; g <= LIM; g += passo) {
      svg.append('line').attr('x1', sc(g)).attr('x2', sc(g)).attr('y1', 0).attr('y2', S).style('stroke', g === 0 ? '#3a4552' : '#1f262e');
      svg.append('line').attr('y1', sc(g)).attr('y2', sc(g)).attr('x1', 0).attr('x2', S).style('stroke', g === 0 ? '#3a4552' : '#1f262e');
    }
    // escala angular visível
    svg.append('line').attr('x1', 10).attr('x2', 10 + (sc(passo) - sc(0))).attr('y1', 14).attr('y2', 14).style('stroke', '#E6EDF3').style('stroke-width', 2);
    svg.append('text').attr('x', 14 + (sc(passo) - sc(0))).attr('y', 18).text(`${passo}°`).style('fill', '#E6EDF3').style('font-size', '11px');
    // silhueta: cabeça (estimada) e tronco do inimigo
    svg.append('rect').attr('x', sc(-1.3)).attr('y', sc(1.2)).attr('width', sc(1.3) - sc(-1.3)).attr('height', sc(9) - sc(1.2)).attr('rx', 8).style('fill', '#EC7876').style('opacity', 0.25);
    svg.append('circle').attr('cx', sc(0)).attr('cy', sc(0)).attr('r', Math.max(2, sc(0.75) - sc(0))).style('fill', '#EC7876').style('opacity', 0.75);
    const cl = (v) => Math.max(-LIM, Math.min(LIM, v));
    const cor = d3.scaleLinear().domain([-1, 0]).range(['#3d6fa8', '#F2C35B']);
    const segs = tr.slice(1).map((p, i) => [tr[i], p]);
    svg.append('g').selectAll('line').data(segs).join('line')
      .attr('x1', (s) => sc(cl(s[0].sx))).attr('y1', (s) => sc(cl(s[0].sy))).attr('x2', (s) => sc(cl(s[1].sx))).attr('y2', (s) => sc(cl(s[1].sy)))
      .style('stroke', (s) => (s[1].dt > t0.dt ? '#8b97a3' : cor(Math.min(0, s[1].dt)))).style('stroke-width', 3).style('stroke-linecap', 'round')
      .style('stroke-dasharray', (s) => (s[1].dt > t0.dt ? '3 3' : null));
    // início da trilha (quadrado) e 1º tiro (✕)
    const p0 = tr[0];
    svg.append('rect').attr('x', sc(cl(p0.sx)) - 5).attr('y', sc(cl(p0.sy)) - 5).attr('width', 10).attr('height', 10).style('fill', '#3d6fa8').style('stroke', '#fff').style('stroke-width', 1.5);
    svg.append('path').attr('d', `M${sc(cl(t0.sx)) - 7},${sc(cl(t0.sy)) - 7}L${sc(cl(t0.sx)) + 7},${sc(cl(t0.sy)) + 7}M${sc(cl(t0.sx)) + 7},${sc(cl(t0.sy)) - 7}L${sc(cl(t0.sx)) - 7},${sc(cl(t0.sy)) + 7}`)
      .style('stroke', '#fff').style('stroke-width', 3);
    const mira = svg.append('g');
    mira.append('circle').attr('r', 6).style('fill', 'none').style('stroke', '#7CFC9A').style('stroke-width', 2);
    mira.append('circle').attr('r', 1.5).style('fill', '#7CFC9A');
    const rot = svg.append('text').attr('x', 8).attr('y', S - 8).style('fill', '#E6EDF3').style('font-size', '12px');
    const pos = (T) => { let a = tr[0]; for (const p of tr) { if (p.dt <= T) a = p; else break; } return a; };
    const mostra = (T) => {
      const p = pos(T); mira.attr('transform', `translate(${sc(cl(p.sx))},${sc(cl(p.sy))})`);
      const quando = Math.abs(p.dt - t0.dt) < 1e-6 ? 'no 1º tiro' : p.dt < t0.dt ? `${n1(p.dt)} s antes` : `${n1(p.dt)} s depois`;
      rot.text(`Desvio no instante exibido (${quando}): ${n1(Math.hypot(p.sx, p.sy))}°`);
    };
    mostra(t0.dt);  // começa parado no 1º tiro, o mesmo instante do valor da lista
    const lg = el('div', 'du-s', `Duelo: round ${d.round}, ${bool(d.ganhou) ? 'você matou' : 'você morreu para'} ${d.inimigo} (${armaNome(d.arma)}, ${Math.round(+d.dist_m)} m). Quadrado azul = início da trilha (1 s antes); linha azul → amarela até o 1º tiro (✕); tracejado cinza = depois do tiro. A cabeça (bolinha vermelha) é estimada pela posição do inimigo em pé ou agachado. Cada quadrado da grade tem ${passo}°.`);
    const bts = el('div', 'qz-bts');
    const play = el('button', 'qz-next', '▶ Ver em câmera lenta');
    play.onclick = () => {
      if (mtState.anim) cancelAnimationFrame(mtState.anim);
      const ini = performance.now(), dur = 3000, a = tr[0].dt, b = tr[tr.length - 1].dt;
      const pas = (now) => { const f = Math.min(1, (now - ini) / dur); mostra(a + (b - a) * f); if (f < 1) mtState.anim = requestAnimationFrame(pas); else { mtState.anim = 0; mostra(t0.dt); } };
      mtState.anim = requestAnimationFrame(pas);
    };
    bts.append(play);
    if (sai) {
      const fit = el('button', 'db-mc-ver', mtState.cheio ? '⤡ Voltar ao detalhe da cabeça (±14°)' : `⤢ Enquadrar trilha inteira (até ${Math.round(ext)}°)`);
      fit.onclick = () => { mtState.cheio = !mtState.cheio; dash.draw('mi-trilha'); };
      bts.append(fit);
      if (!mtState.cheio) dir.append(el('div', 'du-s mt-aviso', 'Parte da trilha passa da borda do gráfico e aparece presa na margem.'));
    }
    const rp = el('button', 'db-mc-ver', '▸ Ver lance'); rp.title = 'Abre o replay pausado 3 s antes'; rp.onclick = () => irReplay(+d.round, Math.max(0, +d.t - 3), d.partida, true);
    bts.append(rp);
    dir.append(lg, bts);
  });

  // abas novas: redesenha ao abrir (largura)
  const REDES = { prioridades: ['pr-custo', 'mt-parado_pct', 'mt-sem_troca_pct', 'mt-primeira_bala_pct'], duelos: ['du-mapa'], treino: ['qz'], mira: ['mi-trilha'] };
  document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', () => (REDES[b.dataset.para] || []).forEach((n) => dash.draw(n))));
  document.querySelectorAll('[data-draw="ab-sel"]').forEach((s) => s.addEventListener('change', () => dash.draw('mi-trilha')));
})();
