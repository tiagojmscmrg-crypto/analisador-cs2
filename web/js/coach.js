// Coach do replay: comenta seus acertos e erros na hora em que acontecem (ao vivo) ou a partida inteira,
// com a mudança na chance de vitória do time, "como corrigir", "ver o momento" e o veredito de cada round.
// Também desenha as etiquetas dos momentos no mapa e a faixa de fim de round.
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const bool = (v) => String(v).toLowerCase() === 'true';
  const MOTIVO = { t_killed: 'TRs eliminados', ct_killed: 'CTs eliminados', bomb_exploded: 'Bomba explodiu', bomb_defused: 'Bomba desarmada', time_ran_out: 'Tempo esgotado' };

  window.rpCoachInit = (st, D) => {
    st.mom = new Map(); st.res = new Map();
    for (const m of D.replay_momentos.data) { const r = +m.r; if (!st.mom.has(r)) st.mom.set(r, []); st.mom.get(r).push(m); }
    for (const a of st.mom.values()) a.sort((x, y) => +x.t - +y.t);
    for (const r of D.replay_resumo.data) st.res.set(+r.r, r);
    st.coachModo = st.coachModo || 'vivo'; st.coachKey = ''; st.prob = null; st.bannerKey = '';
    if (st.gTag) st.gTag.selectAll('*').remove();
    // a interface do coach é montada uma vez; ao trocar de partida só os dados mudam
    if (!st.coachUI) {
    let aberto = true;
    try { aberto = localStorage.getItem('cs-coach') !== '0'; } catch (e) { /* sem armazenamento */ }
    // botão no topo
    const bt = el('button', 'rp2-btn rp2-coach-bt', '✦ Coach');
    const aplicar = () => { st.root.classList.toggle('sem-coach', !aberto); bt.classList.toggle('on', aberto); };
    bt.onclick = () => { aberto = !aberto; aplicar(); try { localStorage.setItem('cs-coach', aberto ? '1' : '0'); } catch (e) { /* */ } };
    const w = el('div', 'rp2-optw'); st.optsEl.replaceWith(w); w.append(st.optsEl, bt);
    aplicar();
    // painel
    const cin = el('div', 'rp2-cin');
    const h = el('div', 'rp2-ch');
    h.append(el('span', 'rp2-ct', '✦ Coach'));
    const seg = el('div', 'rp2-seg');
    const bV = el('button', 'on', 'Ao vivo'), bP = el('button', '', 'Partida inteira');
    bV.onclick = () => { st.coachModo = 'vivo'; bV.classList.add('on'); bP.classList.remove('on'); st.coachKey = ''; st.render(); };
    bP.onclick = () => { st.coachModo = 'tudo'; bP.classList.add('on'); bV.classList.remove('on'); st.coachKey = ''; st.render(); };
    seg.append(bV, bP); h.append(seg);
    const lista = el('div', 'rp2-cl');
    const pe = el('div', 'rp2-cf', 'Revisão baseada em regras · foco: você. A % é quanto a jogada mudou a chance do seu time ganhar o round.');
    cin.append(h, lista, pe);
    st.coachEl.append(cin);
    st.coachLista = lista;
    }
    // chance de vitória: quadro no mapa e curva acima da linha do tempo
    if (!st.wp) {
    st.wp = el('div', 'rp2-wp');
    st.wpV = el('div', 'rp2-wp-v', '–'); const wb = el('div', 'rp2-wp-b'); st.wpB = el('i'); wb.append(st.wpB);
    st.wp.append(el('div', 'rp2-wp-l', 'CHANCE DE VITÓRIA · SEU TIME'), st.wpV, wb);
    st.mapBox.append(st.wp);
    st.curva = d3.create('svg').attr('class', 'rp2-curva').attr('viewBox', '0 0 1000 34').attr('preserveAspectRatio', 'none').attr('aria-hidden', 'true');
    st.marks.parentNode.insertBefore(st.curva.node(), st.marks.parentNode.firstChild);
    }
    st.probDe = (r) => {
      if (!st.prob) {
        const d = st.D && st.D.replay_prob; if (!d) return null;
        st.prob = new Map();
        for (const x of d.data) { const k = +x.r; if (!st.prob.has(k)) st.prob.set(k, []); st.prob.get(k).push([+x.t, +x.p]); }
        for (const a of st.prob.values()) a.sort((p, q) => p[0] - q[0]);
      }
      return st.prob.get(r) || null;
    };
    st.desenhaCurva = () => {
      const c = st.curva; c.selectAll('*').remove();
      const pts = st.probDe(st.r); if (!pts || !pts.length) return;
      const xs = d3.scaleLinear().domain([0, st.dur || 1]).range([0, 1000]).clamp(true), ys = d3.scaleLinear().domain([0, 1]).range([33, 1]);
      c.append('line').attr('x1', 0).attr('x2', 1000).attr('y1', 17).attr('y2', 17).style('stroke', '#2a333e').style('stroke-dasharray', '4 4');
      c.append('path').attr('d', d3.area().x((q) => xs(q[0])).y0(33).y1((q) => ys(q[1]))(pts)).style('fill', '#c8f560').style('opacity', 0.15);
      c.append('path').attr('d', d3.line().x((q) => xs(q[0])).y((q) => ys(q[1]))(pts)).style('fill', 'none').style('stroke', '#c8f560').style('stroke-width', 1.6).attr('vector-effect', 'non-scaling-stroke');
      // depois do último cálculo (round já decidido) a curva segue tracejada até o fim da linha do tempo, sem parecer cortada
      const ult = pts[pts.length - 1], xu = xs(ult[0]);
      if (xu < 998) {
        c.append('line').attr('x1', xu).attr('x2', 1000).attr('y1', ys(ult[1])).attr('y2', ys(ult[1])).style('stroke', '#c8f560').style('opacity', 0.55).style('stroke-width', 1.2).style('stroke-dasharray', '3 4').attr('vector-effect', 'non-scaling-stroke');
        c.append('line').attr('x1', xu).attr('x2', xu).attr('y1', 1).attr('y2', 33).style('stroke', '#8C949E').style('opacity', 0.6).style('stroke-width', 1).attr('vector-effect', 'non-scaling-stroke');
      }
    };
    // pontos cruciais na linha do tempo do round (verde = acerto, vermelho = erro)
    if (!st.mmarks) { st.mmarks = el('div', 'rp2-mmarks'); st.marks.parentNode.append(st.mmarks); }
    const base = st.drawMarks;
    st.drawMarks = () => {
      base();
      st.desenhaCurva();
      marcasCoach(st);
    };
    // etiquetas no mapa e faixa de fim de round
    if (!st.gTag) {
      st.gTag = st.svg.append('g').attr('class', 'rp2-tags');
      st.banner = el('div', 'rp2-banner'); st.banner.hidden = true;
      st.mapBox.append(st.banner);
    }
    st.coachUI = true;
  };

  function relogio(st, r, t) {
    const o = st.idx.get(r);
    const pl = o && o.ev.find((e) => e.tipo === 'plant');
    if (pl && t >= +pl.t) return 'C4 ' + mmss(40 - (t - +pl.t));
    return mmss(115 - t);
  }

  function cartao(st, m) {
    const erro = m.tipo === 'erro', neutro = m.tipo === 'neutro';
    const row = el('div', 'rp2-cm ' + (erro ? 'erro' : neutro ? 'neutro' : 'ok'));
    row.append(el('span', 'rp2-cm-ic', erro ? '✕' : neutro ? '⇄' : '✓'));
    const c = el('div', 'rp2-cm-c');
    const hd = el('div', 'rp2-cm-h');
    hd.append(el('span', 'rp2-cm-q', 'VOCÊ'), el('span', 'rp2-cm-t', relogio(st, +m.r, +m.t)));
    if (m.delta !== '' && m.delta != null && !isNaN(+m.delta) && +m.delta !== 0) {
      const d = +m.delta; hd.append(el('span', 'rp2-cm-d ' + (d > 0 ? 'pos' : 'neg'), `${d > 0 ? '+' : ''}${d}%`));
    }
    c.append(hd, el('div', 'rp2-cm-ti', m.titulo), el('div', 'rp2-cm-tx', m.texto));
    if (m.corrigir) {
      const cc = el('div', 'rp2-cm-fix'); cc.append(el('b', null, 'Como corrigir: '), document.createTextNode(m.corrigir)); c.append(cc);
    }
    const ver = el('button', 'rp2-cm-ver', '▸ Ver o momento');
    ver.onclick = () => {
      if (st.r !== +m.r) st.goto(+m.r);
      st.t = Math.max(0, +m.t - 4); st.render(); st.setPlay(true);
    };
    c.append(ver); row.append(c);
    return row;
  }

  function veredito(st, r) {
    const x = st.res.get(r); if (!x) return null;
    const ganhou = bool(x.ganhou);
    const b = el('div', 'rp2-cv');
    b.append(el('span', 'rp2-cv-ic', '✦'));
    const c = el('div', 'rp2-cv-c');
    c.append(el('span', 'rp2-cv-chip ' + (ganhou ? 'v' : 'd'), `${ganhou ? 'Vencido' : 'Perdido'} · ${x.meu}-${x.adv}`), el('div', 'rp2-cv-tx', x.resumo));
    b.append(c);
    return b;
  }

  // momentos de troca ("Trade do colega"): o texto vem do servidor (all_momentos, corrigido pelo contrato de trocas em
  // app/fato_troca.corrige_momentos); o Coach só localiza o momento servido. Enquanto ele não chega, o momento de troca
  // aparece sem afirmar a troca
  const chaveM = (r, t, tit) => `${+r}|${(+t).toFixed(2)}|${tit}`;
  function servidos(st) {
    const d = window.dash && dash.data('all_momentos');
    if (!d || d.status !== 'ok' || !Array.isArray(d.data)) return d && d.status === 'loading' ? null : false;
    if (st.momServ && st.momServ.k === st.k && st.momServ.src === d.data) return st.momServ.m;
    const m = new Map();
    for (const x of d.data) if (x && String(x.partida) === String(st.k) && x.titulo_gravado !== undefined && CORRIGIDOS.has(x.cat_gravado || x.cat)) m.set(chaveM(x.r, x.t, x.titulo_gravado), x);
    VER_SERV += 1;   // nova versão dos dados servidos (recarga depois de uma análise): a lista e as marcas são refeitas
    st.momServ = { k: st.k, src: d.data, m, ver: VER_SERV };
    return m;
  }
  const CORRIGIDOS = new Set(['troca', 'sozinho']);
  let VER_SERV = 0;
  function canonico(st, m, S) {
    if (!CORRIGIDOS.has(m.cat)) return m;
    const x = S && S.get(chaveM(m.r, m.t, m.titulo));
    if (x) return Object.assign({}, m, { tipo: x.tipo, cat: x.cat, titulo: x.titulo, texto: x.texto, rotulo: x.rotulo, troca_estado: x.troca_estado, troca_autoria: x.troca_autoria });
    if (m.cat === 'sozinho') {   // "ninguém trocou" só com a falta de troca comprovada pelo servidor
      const tit = String(m.titulo).startsWith('Sozinho') ? 'Longe do time' + String(m.titulo).slice(7) : m.titulo;
      return Object.assign({}, m, { tipo: 'neutro', titulo: tit, rotulo: tit, troca_estado: S === null ? 'conferindo' : 'incerto',
        texto: String(m.texto).replace(' e ninguém trocou: ', S === null ? ' (conferindo a troca no registro de eliminações): ' : ' (a troca não pôde ser conferida no registro de eliminações): ') });
    }
    const col = String(m.titulo).startsWith('Trade do ') ? String(m.titulo).slice(9) : 'colega';
    const tit = `Kill depois da morte do ${col}`;
    return Object.assign({}, m, { cat: 'kill', titulo: tit, rotulo: tit, troca_estado: S === null ? 'conferindo' : 'incerto',
      texto: `${m.texto} ${S === null ? 'Conferindo a troca no registro de eliminações…' : 'A troca não pôde ser conferida no registro de eliminações.'}` });
  }

  // marcas do Coach na linha do tempo (verde = acerto, vermelho = erro): desenhadas aqui e refeitas só quando mudam a
  // partida, o round ou os momentos servidos (o app troca st.drawMarks pelas marcas dele e não chama esta função)
  function marcasCoach(st) {
    if (!st.mmarks) return;
    const S = servidos(st);
    st.momMarcas = `${st.k}|${st.r}|${estadoServ(S)}|${st.momServ ? st.momServ.ver : 0}`;
    st.mmarks.replaceChildren();
    for (const m of (st.mom.get(st.r) || []).map((x) => canonico(st, x, S))) {
      const b = el('button', 'rp2-mm ' + (m.tipo === 'erro' ? 'erro' : m.tipo === 'neutro' ? 'neutro' : 'ok'));
      b.style.left = (100 * +m.t / (st.dur || 1)) + '%';
      const d = m.delta !== '' && +m.delta ? ` (${+m.delta > 0 ? '+' : ''}${+m.delta}%)` : '';
      b.title = `${relogio(st, +m.r, +m.t)} · ${m.titulo}${d}`; b.setAttribute('aria-label', b.title);
      b.onclick = () => { st.t = Math.max(0, +m.t - 4); st.render(); st.setPlay(true); };
      st.mmarks.append(b);
    }
  }
  const estadoServ = (S) => (S ? 's' : S === null ? 'c' : 'x');

  window.rpCoachRender = (st, o, T) => {
    if (!st.coachLista) return;
    const S = servidos(st);
    if (st.momMarcas !== `${st.k}|${st.r}|${estadoServ(S)}|${st.momServ ? st.momServ.ver : 0}`) marcasCoach(st);
    const momDe = (r) => (st.mom.get(r) || []).map((m) => canonico(st, m, S));
    const vivo = st.coachModo === 'vivo';
    const rounds = [...st.idx.keys()].sort((a, b) => a - b);
    const fimDe = (r) => { const x = st.res.get(r); return x ? +x.t_fim : Infinity; };
    // o que já pode aparecer
    const vis = [];
    for (const r of rounds) {
      if (vivo && r > st.r) break;
      const ms = momDe(r).filter((m) => !vivo || r < st.r || +m.t <= T);
      const fim = !vivo || r < st.r || T >= fimDe(r);
      vis.push([r, ms, fim]);
    }
    const key = st.coachModo + '|' + estadoServ(S) + (st.momServ ? st.momServ.ver : 0) + '|' + st.r + '|' + vis.map(([r, ms, f]) => `${r}:${ms.length}:${f ? 1 : 0}`).join(',');
    if (key !== st.coachKey) {
      const mudouRound = st.coachRound !== st.r || st.coachKey.split('|')[0] !== st.coachModo;
      st.coachKey = key; st.coachRound = st.r;
      const L = st.coachLista;
      const noFim = L.scrollHeight - L.scrollTop - L.clientHeight < 60, rolagem = L.scrollTop;
      L.replaceChildren();
      if (vivo && !vis.some(([, ms, f]) => ms.length || f)) {
        L.append(el('div', 'rp2-cv-tx rp2-intro', 'Dê play no replay: eu comento cada jogada sua na hora em que acontece e dou o veredito no fim de cada round.'));
      }
      let alvo = null;
      for (const [r, ms, fim] of vis) {
        const sep = el('div', 'rp2-cr' + (r === st.r ? ' on' : ''), `ROUND ${r}`);
        sep.onclick = () => st.goto(r);
        L.append(sep);
        if (r === st.r) alvo = sep;
        for (const m of ms) L.append(cartao(st, m));
        if (!ms.length && fim && !vivo) L.append(el('div', 'rp2-cn', 'Nada de destaque seu neste round.'));
        if (fim) { const v = veredito(st, r); if (v) L.append(v); }
      }
      if (vivo) {
        const dots = el('div', 'rp2-dots'); dots.append(el('i'), el('i'), el('i'), document.createTextNode(' Assistindo…')); L.append(dots);
        L.scrollTop = (noFim || mudouRound) ? L.scrollHeight : rolagem;
      } else if (mudouRound && alvo) L.scrollTop = alvo.offsetTop - 6;
      else L.scrollTop = rolagem;
    }

    // etiquetas no mapa: aparecem por 3 s a partir do momento
    const tags = momDe(st.r).filter((m) => m.x !== '' && m.x != null && +m.t <= T && T < +m.t + 3);
    const g = st.gTag.selectAll('g.tg').data(tags, (m) => m.t + m.titulo).join((en) => {
      const g = en.append('g').attr('class', 'tg');
      g.append('rect').attr('rx', 8).attr('height', 40);
      g.append('text').attr('x', 12).attr('y', 28);
      return g;
    });
    g.attr('transform', (m) => `translate(${+m.x - 14},${+m.y + 22})`)
      .style('opacity', (m) => Math.min(1, (+m.t + 3 - T) / 0.5));
    g.select('text').text((m) => `${m.rotulo || m.titulo}${m.delta !== '' && +m.delta ? ` · ${+m.delta > 0 ? '+' : ''}${+m.delta}%` : ''}`)
      .style('font-size', '26px').style('font-weight', '700').style('fill', (m) => (m.tipo === 'erro' ? '#fff' : '#17200a'));
    g.each(function (m) {
      const s = d3.select(this); const w = s.select('text').node().getComputedTextLength() + 24;
      s.select('rect').attr('width', w).style('fill', m.tipo === 'erro' ? '#d9475a' : m.tipo === 'neutro' ? '#facc15' : '#c8f560').style('stroke', '#0b0f14').style('stroke-width', 1.5);
      const x0 = Math.max(4, Math.min(+m.x - 14, 1020 - w));
      s.attr('transform', `translate(${x0},${Math.min(+m.y + 22, 980)})`);
    });

    // chance de vitória agora
    const pts = st.probDe(st.r);
    if (pts && pts.length) {
      if (!st.curva.select('path').size()) st.desenhaCurva();
      let v = pts[0][1];
      for (const q of pts) { if (q[0] <= T) v = q[1]; else break; }
      st.wpV.textContent = Math.round(100 * v) + '%';
      st.wpB.style.width = (100 * v) + '%';
      st.wpB.style.background = v >= 0.5 ? '#c8f560' : '#ff6b7a';
      st.wp.hidden = false;
    } else st.wp.hidden = true;

    // faixa de fim de round
    const x = st.res.get(st.r);
    const fimR = x ? +x.t_fim : Infinity;
    if (x && T >= fimR) {
      const ganhou = bool(x.ganhou);
      const ladoMeu = (st.rounds.get(st.r) || {}).side === 'T' ? 'TR' : 'CT';
      const lado = ganhou ? ladoMeu : (ladoMeu === 'TR' ? 'CT' : 'TR');
      const k = `${st.r}`;
      if (st.bannerKey !== k) {
        st.bannerKey = k;
        st.banner.className = 'rp2-banner ' + (lado === 'TR' ? 't' : 'ct');
        st.banner.replaceChildren(el('span', 'rp2-bn-w', `${lado} VENCE`), el('span', 'rp2-bn-m', MOTIVO[x.motivo] || ''),
          el('span', 'rp2-bn-s', `Seu time ${x.meu} : ${x.adv}`));
      }
      st.banner.hidden = false;
    } else st.banner.hidden = true;
  };
})();
