// Abas no estilo Leetify: placar dos 10, utilitárias e nota de impacto por round.
window.csAba = { partida: '15', jogador: '' };
const AB_TABS = ['ab-placar', 'ab-util', 'ab-nota'];
const abNum = (v, d) => (v === '' || v == null || isNaN(+v) ? '–' : (+v).toFixed(d || 0).replace('.', ','));
const abBool = (v) => String(v).toLowerCase() === 'true';
function abEl(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

// troca de aba
function abMostrar(aba) {
  document.querySelectorAll('.cs [data-aba]').forEach((s) => { s.hidden = s.dataset.aba !== aba; });
  document.querySelectorAll('.abas button').forEach((b) => b.classList.toggle('on', b.dataset.para === aba));
  const ctl = document.getElementById('ab-ctl');
  if (ctl) ctl.hidden = !['debrief', 'placar', 'util', 'nota', 'mira', 'economia'].includes(aba);
  // gráficos que dependem da largura são redesenhados ao aparecer
  const redesenhar = { resumo: ['ch-rating', 'ch-adr', 'ch-entry', 'ch-flash', 'ch-mortes', 'ch-armas'], placar: ['ab-placar'], util: ['ab-util'], nota: ['ab-nota'],
    debrief: ['db-fluxo'], economia: ['ec-grade'], lineups: ['ln-mapa', 'ln-lista'], mira: ['mi-evol'] };
  (redesenhar[aba] || []).forEach((n) => dash.draw(n));
  try { localStorage.setItem('cs-aba', aba); } catch (e) { /* sem armazenamento */ }
}
window.abMostrar = abMostrar;
document.querySelectorAll('.abas button').forEach((b) => { b.onclick = () => abMostrar(b.dataset.para); });
let abInicial = 'resumo';
try { abInicial = localStorage.getItem('cs-aba') || 'resumo'; } catch (e) { /* sem armazenamento */ }
abMostrar(abInicial);

dash.draw('ab-sel', (sel) => {
  const d = dash.data('partidas');
  if (d.status !== 'ok') return;
  const ps = [...d.data].sort((a, b) => +b.partida - +a.partida);
  const COR = { 'Vitória': '#8fdca8', 'Derrota': '#f2a0a0' };
  sel.replaceChildren(...ps.map((r) => {
    const aprox = String(r.data_aprox).toLowerCase() === 'true';
    const o = new Option(`${aprox ? '~' : ''}${r.data || '?'} · ${r.mapa} · ${r.placar}`, String(r.partida));
    if (COR[r.resultado]) o.style.color = COR[r.resultado];
    return o;
  }));
  sel.value = csAba.partida;
  const pintar = () => { const o = sel.selectedOptions[0]; sel.style.color = (o && o.style.color) || ''; };
  pintar();
  sel.onchange = () => { csAba.partida = sel.value; csAba.jogador = ''; pintar(); AB_TABS.forEach((n) => dash.draw(n)); };
});

const abJog = () => { const d = dash.data('placar'); return d.status === 'ok' ? d.data.filter((r) => String(r.partida) === csAba.partida) : []; };

// tabela ordenável com estrela no melhor valor de cada coluna
function abTabela(el, titulo, rows, cols, ordem) {
  const box = abEl('div', 'ab-bloco');
  const h = abEl('div', 'ab-h', titulo); box.append(h);
  const wrap = abEl('div', 'tw'); const tb = abEl('table', 'ab-tab');
  const thead = abEl('thead'); const trh = abEl('tr');
  let ord = ordem || { k: cols[1].k, desc: true };
  const corpo = abEl('tbody');
  const melhor = {};
  for (const c of cols) {
    if (!c.melhor) continue;
    const vs = rows.map((r) => +c.v(r)).filter((v) => !isNaN(v));
    if (vs.length) melhor[c.k] = c.melhor === 'menor' ? Math.min(...vs) : Math.max(...vs);
  }
  const pintar = () => {
    const rs = [...rows].sort((a, b) => { const x = +cols.find((c) => c.k === ord.k).v(a), y = +cols.find((c) => c.k === ord.k).v(b); return ord.desc ? y - x : x - y; });
    corpo.replaceChildren(...rs.map((r) => {
      const tr = abEl('tr'); if (abBool(r.eu)) tr.className = 'eu';
      for (const c of cols) {
        const td = abEl('td', c.l ? 'l' : '');
        const v = c.v(r);
        td.textContent = c.f ? c.f(v, r) : v;
        if (c.melhor && +v === melhor[c.k] && rows.length > 1 && +v !== 0) { td.append(abEl('span', 'ab-star', ' ★')); td.classList.add('ab-best'); }
        if (c.cor) { const k = c.cor(v, r); if (k) td.classList.add(k); }
        tr.append(td);
      }
      return tr;
    }));
    trh.querySelectorAll('th').forEach((th) => th.classList.toggle('on', th.dataset.k === ord.k));
  };
  for (const c of cols) {
    const th = abEl('th', c.l ? 'l' : '', c.t); th.dataset.k = c.k; if (c.dica) th.title = c.dica;
    if (!c.l) th.onclick = () => { ord = { k: c.k, desc: ord.k === c.k ? !ord.desc : true }; pintar(); };
    trh.append(th);
  }
  thead.append(trh); tb.append(thead, corpo); wrap.append(tb); box.append(wrap); el.append(box);
  pintar();
}

// KAST v2 (estat.kast, web/js/kast.js): estimado e indeterminado aparecem como tais, nunca como valor verificado
const abKast = (v, r) => window.csKast.txt(v, r);
const abNome = { k: 'nome', t: 'Jogador', l: true, v: (r) => r.nome, f: (v, r) => (abBool(r.eu) ? `${v} (você)` : v) };

// adversário só com o time registrado (a mesma regra de estat.ids.equipe): equipe desconhecida nunca vira adversário
const abTime = (r) => String(r.time == null ? '' : r.time).normalize('NFC').trim().toLowerCase();
const abAdv = (r) => ['inimigo', 'adv', 'adversario', 'adversário'].includes(abTime(r));
const abMeu = (r) => abTime(r) === 'meu';
dash.draw('ab-placar', (el) => {
  const d = dash.data('placar');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'Não foi possível carregar o placar.' : 'Carregando…'; return; }
  el.replaceChildren();
  const rows = abJog();
  const cols = [abNome,
    { k: 'kills', t: 'K', v: (r) => r.kills, melhor: 'maior' }, { k: 'assists', t: 'A', v: (r) => r.assists, melhor: 'maior' },
    { k: 'deaths', t: 'D', v: (r) => r.deaths, melhor: 'menor' },
    { k: 'kd', t: 'K/D', v: (r) => r.kd, f: (v) => abNum(v, 2), melhor: 'maior', cor: (v) => (+v >= 1 ? 'good' : 'bad') },
    { k: 'adr', t: 'ADR', v: (r) => r.adr, f: (v) => abNum(v, 0), melhor: 'maior', dica: 'Dano médio por round' },
    { k: 'kast_pct', t: 'KAST', v: (r) => r.kast_pct, f: abKast, melhor: 'maior', dica: 'Rounds com kill, assistência, sobrevivência ou morte trocada (eventos pós-round fora; "est." = assistência estimada; faixa = rounds indeterminados)' },
    { k: 'hs_pct', t: 'HS%', v: (r) => r.hs_pct, f: (v) => v + '%', melhor: 'maior', dica: 'Kills com headshot' },
    { k: 'k2', t: '2K', v: (r) => r.k2, melhor: 'maior' }, { k: 'k3', t: '3K', v: (r) => r.k3, melhor: 'maior' },
    { k: 'k4', t: '4K', v: (r) => r.k4, melhor: 'maior' }, { k: 'k5', t: '5K', v: (r) => r.k5, melhor: 'maior' },
    { k: 'abert', t: 'Aberturas', v: (r) => +r.abert_k - +r.abert_d, f: (v, r) => `${r.abert_k}–${r.abert_d}`, melhor: 'maior', dica: 'Primeira kill do round vencida–perdida' },
    { k: 'trade_k', t: 'Trocou', v: (r) => r.trade_k, melhor: 'maior', dica: 'Trocas estatísticas: abates do assassino de um colega em até 5 s (regra do placar; inclui as póstumas)' },
    { k: 'trocado', t: 'Foi trocado', v: (r) => r.trocado, melhor: 'maior', dica: 'Mortes suas trocadas pela regra do placar (o assassino caiu em até 5 s; inclui as trocas póstumas, que não são apoio de colega vivo)' },
    { k: 'clutch', t: 'Clutches', v: (r) => +r.clutch_v, f: (v, r) => `${r.clutch_v}/${r.clutch_t}`, melhor: 'maior', dica: 'Vencidos / vezes que ficou sozinho' },
    { k: 'nota', t: 'Impacto', v: (r) => r.nota, f: (v) => (+v > 0 ? '+' : '') + abNum(v, 1), melhor: 'maior', cor: (v) => (+v >= 0 ? 'good' : 'bad'), dica: 'Pontos de impacto por round, comparados com a média dos 10 jogadores (aba Nota por round)' },
  ];
  const ord = { k: 'nota', desc: true };
  abTabela(el, 'Seu time', rows.filter((r) => abMeu(r)), cols, ord);
  abTabela(el, 'Time adversário', rows.filter((r) => abAdv(r)), cols, ord);
  if (rows.some((r) => !abMeu(r) && !abAdv(r))) abTabela(el, 'Equipe desconhecida (a demo não registra o time)', rows.filter((r) => !abMeu(r) && !abAdv(r)), cols, ord);
  el.append(abEl('p', 'note', 'Clique no nome de uma coluna para ordenar. ★ = melhor valor do time. Impacto: média de pontos por round menos a média dos 10 jogadores (0 = na média da partida).'));
});

dash.draw('ab-util', (el) => {
  const d = dash.data('placar');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
  el.replaceChildren();
  const rows = abJog();
  const eu = rows.find((r) => abBool(r.eu));
  if (eu) {
    const meu = rows.filter((r) => abMeu(r));
    const med = (k) => meu.reduce((a, r) => a + +r[k], 0) / (meu.length || 1);
    const box = abEl('div', 'ab-resumo');
    const kpi = (rot, v, ref, sufixo, menorMelhor, prefixo, casas) => {
      const c = abEl('div', 'ab-kpi');
      c.append(abEl('div', 'ab-kpi-l', rot));
      const big = abEl('div', 'ab-kpi-v', (prefixo || '') + v + (sufixo || ''));
      const melhor = menorMelhor ? +v.replace(',', '.') < ref : +v.replace(',', '.') > ref;
      big.classList.add(melhor ? 'good' : 'bad');
      c.append(big, abEl('div', 'ab-kpi-s', `média do seu time: ${prefixo || ''}${abNum(ref, casas == null ? 1 : casas)}${sufixo || ''}`));
      box.append(c);
    };
    kpi('Inimigos cegados', abNum(eu.ini_cegados), med('ini_cegados'));
    kpi('Cegueira média no inimigo', abNum(eu.cegueira_media, 1), med('cegueira_media'), ' s');
    kpi('Aliados cegados', abNum(eu.ali_cegados), med('ali_cegados'), '', true);
    kpi('Dano com granadas', abNum(+eu.he_dano + +eu.molotov_dano), med('he_dano') + med('molotov_dano'));
    kpi('Granadas perdidas ao morrer', abNum(eu.util_perdida), med('util_perdida'), '', true, '$', 0);
    el.append(box);
  }
  const cols = [abNome,
    { k: 'flashes', t: 'Flashes', v: (r) => r.flashes, melhor: 'maior' },
    { k: 'ini_cegados', t: 'Inimigos cegados', v: (r) => r.ini_cegados, melhor: 'maior', dica: 'Mais de 1 segundo' },
    { k: 'cegueira_media', t: 'Cegueira média', v: (r) => r.cegueira_media, f: (v) => abNum(v, 1) + ' s', melhor: 'maior' },
    { k: 'ali_cegados', t: 'Aliados cegados', v: (r) => r.ali_cegados, melhor: 'menor', cor: (v) => (+v > 3 ? 'bad' : '') },
    { k: 'flash_assist', t: 'Flash assists', v: (r) => r.flash_assist, melhor: 'maior' },
    { k: 'hes', t: 'HEs', v: (r) => r.hes, melhor: 'maior' },
    { k: 'he_dano', t: 'Dano HE', v: (r) => r.he_dano, melhor: 'maior' },
    { k: 'molotovs', t: 'Molotovs', v: (r) => r.molotovs, melhor: 'maior' },
    { k: 'molotov_dano', t: 'Dano molotov', v: (r) => r.molotov_dano, melhor: 'maior' },
    { k: 'smokes', t: 'Smokes', v: (r) => r.smokes, melhor: 'maior' },
    { k: 'util_perdida', t: 'Perdidas ao morrer', v: (r) => r.util_perdida, f: (v) => '$' + v, melhor: 'menor', dica: 'Valor das granadas que estavam no bolso quando o jogador morreu' },
  ];
  abTabela(el, 'Seu time', rows.filter((r) => abMeu(r)), cols, { k: 'ini_cegados', desc: true });
  abTabela(el, 'Time adversário', rows.filter((r) => abAdv(r)), cols, { k: 'ini_cegados', desc: true });
  if (rows.some((r) => !abMeu(r) && !abAdv(r))) abTabela(el, 'Equipe desconhecida (a demo não registra o time)', rows.filter((r) => !abMeu(r) && !abAdv(r)), cols, { k: 'ini_cegados', desc: true });
  el.append(abEl('p', 'note', 'Para ver cada granada no mapa (onde caiu, quem pegou, se foi eficaz), use a aba Mapa e escolha "Suas flashes", "Suas HEs" etc.'));
});

dash.draw('ab-nota', (el) => {
  const d = dash.data('nota_rounds'), dp = dash.data('placar');
  if (d.status !== 'ok' || dp.status !== 'ok') { el.textContent = d.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
  el.replaceChildren();
  const jogs = abJog();
  const eu = jogs.find((r) => abBool(r.eu));
  if (!csAba.jogador && eu) csAba.jogador = String(eu.steamid);
  const bar = abEl('div', 'ab-jogs');
  for (const j of [...jogs].sort((a, b) => (a.time === b.time ? 0 : a.time === 'meu' ? -1 : 1))) {
    const b = abEl('button', 'ab-jog ' + (j.time === 'meu' ? 'meu' : 'ini'), abBool(j.eu) ? 'Você' : j.nome);
    if (String(j.steamid) === csAba.jogador) b.classList.add('on');
    b.onclick = () => { csAba.jogador = String(j.steamid); dash.draw('ab-nota'); };
    bar.append(b);
  }
  el.append(bar);
  const j = jogs.find((r) => String(r.steamid) === csAba.jogador) || eu;
  if (!j) return;
  const rs = d.data.filter((r) => String(r.partida) === csAba.partida && String(r.steamid) === String(j.steamid)).sort((a, b) => +a.round - +b.round);
  const res = abEl('div', 'ab-nota-res');
  const nt = +j.nota;
  res.append(abEl('span', 'ab-nota-big ' + (nt >= 0 ? 'good' : 'bad'), (nt > 0 ? '+' : '') + abNum(nt, 1)),
    abEl('span', 'ab-nota-txt', `impacto de ${abBool(j.eu) ? 'você' : j.nome} nesta partida (média de ${abNum(j.nota_round, 1)} pontos por round, comparada com a média dos 10 jogadores)`));
  const tr = rs.filter((r) => r.lado === 'TR'), ct = rs.filter((r) => r.lado === 'CT');
  const m = (a) => (a.length ? a.reduce((s, r) => s + +r.nota, 0) / a.length : null);
  res.append(abEl('span', 'ab-nota-lado', `TR: ${abNum(m(tr), 1)} por round · CT: ${abNum(m(ct), 1)} por round`));
  el.append(res);

  const W = el.clientWidth || 640, H = 300, M = { t: 14, r: 10, b: 30, l: 40 };
  const x = d3.scaleBand().domain(rs.map((r) => +r.round)).range([M.l, W - M.r]).padding(0.25);
  const ext = d3.extent(rs, (r) => +r.nota);
  const y = d3.scaleLinear().domain([Math.min(-10, ext[0] || 0), Math.max(10, ext[1] || 0)]).nice().range([H - M.b, M.t]);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('class', 'ab-chart')
    .attr('role', 'img').attr('aria-label', 'Pontos de impacto em cada round');
  svg.append('g').attr('transform', `translate(${M.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(W - M.l - M.r)))
    .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'); });
  svg.append('g').attr('transform', `translate(0,${H - M.b})`).call(d3.axisBottom(x).tickSize(0))
    .call((g) => { g.select('.domain').remove(); g.selectAll('text').attr('dy', '1em'); });
  svg.append('line').attr('x1', M.l).attr('x2', W - M.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)');
  const det = abEl('div', 'ab-det');
  det.textContent = 'Clique numa barra para ver o que somou e o que tirou pontos naquele round.';
  let selR = null;
  const bars = svg.selectAll('rect.b').data(rs).join('rect').attr('class', 'b')
    .attr('x', (r) => x(+r.round)).attr('width', x.bandwidth())
    .attr('y', (r) => y(Math.max(0, +r.nota))).attr('height', (r) => Math.max(1, Math.abs(y(+r.nota) - y(0))))
    .attr('rx', 2).style('fill', (r) => (abBool(r.ganhou) ? '#6fbf8a' : '#d9777a')).style('cursor', 'pointer');
  const mostrar = (r) => {
    selR = r;
    bars.style('opacity', (b) => (b === r ? 1 : 0.45)).style('stroke', (b) => (b === r ? 'var(--color-fg)' : null)).style('stroke-width', 2);
    det.replaceChildren();
    const t = abEl('div', 'ab-det-h', `Round ${r.round} · ${r.lado} · ${abBool(r.ganhou) ? 'vitória' : 'derrota'} · ${(+r.nota > 0 ? '+' : '')}${abNum(r.nota, 1)} pontos`);
    det.append(t);
    const ul = abEl('ul', 'ab-det-l');
    String(r.detalhe || '').split(';').filter((s) => s.trim()).forEach((s) => {
      const li = abEl('li', s.trim().startsWith('-') ? 'bad' : 'good', s.trim()); ul.append(li);
    });
    if (!ul.children.length) ul.append(abEl('li', '', 'Nada que somasse ou tirasse pontos (não matou, não morreu, quase sem dano).'));
    det.append(ul);
    {
      const b = abEl('button', 'ab-replay', `▶ Ver o round ${r.round} no replay 2D`);
      b.onclick = () => { abMostrar('replay'); window.rpIrPara ? window.rpIrPara(+r.round, 0, csAba.partida, true) : (window.rpPendente = +r.round); };
      det.append(b);
    }
  };
  bars.on('click', (ev, r) => mostrar(r));
  el.append(det);
  el.append(abEl('p', 'note', 'Verde = round que o time venceu, vermelho = perdido. Pontos: kill +10 · cada 100 de dano +6 · assistência +3 · flash assist +3 · abertura vencida +6 / perdida −6 · trocar a morte de um colega +3 · morte sem troca −8 (trocada −4) · sobreviver na vitória +4 · clutch vencido +8 por inimigo. A fórmula é nossa, não a da Leetify.'));
  if (rs.length) mostrar(rs.reduce((a, b) => (+b.nota > +a.nota ? b : a)));
});
