// onda 15: nova disposição do Replay 2D (prévia visual 2)
// - celular em retrato: partida e round no topo, radar, logo abaixo linha do tempo e controles (−5 s, play, +5 s, velocidade),
//   painel com abas Lances, Times e Coach; filtros de partida no seletor; opções de visualização em Camadas
// - celular em paisagem: seu time à esquerda, radar no centro, adversários à direita, controles abaixo do radar
// - desktop: navegação compacta à esquerda, radar grande, painel recolhível à direita; Foco amplia o replay
// - ficha de cada jogador: nickname e vida; embaixo, ícones do jogo da arma em mãos, colete/capacete, utilitárias, C4 e kit
// - selecionar uma flash destaca a ocorrência no radar e na linha do tempo e mostra quem ficou cego e por quanto tempo
// Nada é remontado ao trocar de disposição: partida, round, instante, jogador acompanhado e pausa continuam os mesmos.
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const carrega = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };
  const tabela = (n) => { const d = dash.data(n); return d && d.status === 'ok' ? d.data : null; };
  const bool = (v) => String(v).toLowerCase() === 'true';
  const n1 = (v) => (+v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // tela do Replay: mesma referência de tempo do relógio grande, do killfeed e da Central (csRelogioRef, em replay3.js)
  const rel = (st, r, t) => (window.csRelogioRef ? window.csRelogioRef(+t, window.csRelogioCtx(st.k, r)).relogio : rpMmss(115 - t));
  const LS = 'cs-rp15-v1';
  const S = Object.assign({ aba: 'lances', adv: false, painel: true }, carrega(LS, {}), { sel: null, foco: false, dd: false, cam: false });
  if (S.aba === 'times') S.aba = 'lances'; // os times agora ficam sempre ao lado do radar
  const grava = () => salva(LS, { aba: S.aba, adv: S.adv, painel: S.painel });
  const NOME_ARMA = { knife: 'Faca', knife_t: 'Faca', flashbang: 'Flash', 'smoke grenade': 'Smoke', 'high explosive grenade': 'HE', 'incendiary grenade': 'Incendiária', 'decoy grenade': 'Decoy', 'c4 explosive': 'C4', 'zeus x27': 'Zeus' };
  const nomeArma = (a) => { const s = String(a || ''); const k = s.toLowerCase(); if (NOME_ARMA[k]) return NOME_ARMA[k]; if (/knife|bayonet|karambit|dagger/.test(k)) return 'Faca'; return s; };

  function modoDe() {
    const w = window.innerWidth, h = window.innerHeight;
    if (w >= 1100 && h >= 600) return 'desktop';
    return w > h ? 'paisagem' : 'retrato';
  }

  // ---------- montagem (uma vez por replay) ----------
  function monta(st) {
    const root = st.root; if (!root || root.querySelector('.rp15-head')) return !!root;
    if (!st.mapBox || !st.optsEl) return false;
    const q = (s) => root.querySelector(s);
    root.classList.add('rp15');
    const X = st.x15 = {};
    // topo
    const head = X.head = el('div', 'rp15-head');
    const bSel = X.bSel = el('button', 'rp15-selbt', '‹ Partidas'); bSel.setAttribute('aria-expanded', 'false');
    bSel.onclick = () => { S.dd = !S.dd; S.cam = false; abre(st); };
    const tit = el('div', 'rp15-tit'); X.mapa = el('b', 'rp15-mapa', '—'); X.pl = el('span', 'rp15-pl'); tit.append(X.mapa, X.pl);
    const rnd = el('div', 'rp15-rnd');
    const ant = el('button', 'rp15-rb', '‹'); ant.setAttribute('aria-label', 'Round anterior'); ant.onclick = () => st.goto && st.goto(Math.max(Math.min(...st.idx.keys()), st.r - 1));
    const prx = el('button', 'rp15-rb', '›'); prx.setAttribute('aria-label', 'Próximo round'); prx.onclick = () => st.goto && st.goto(Math.min(st.maxR || 1, st.r + 1));
    X.rl = el('span', 'rp15-rl', 'ROUND —'); rnd.append(ant, X.rl, prx);
    const fer = el('div', 'rp15-fer');
    const bCam = X.bCam = el('button', 'rp15-pill', 'Camadas'); bCam.setAttribute('aria-expanded', 'false'); bCam.onclick = () => { S.cam = !S.cam; S.dd = false; abre(st); };
    const bFoco = X.bFoco = el('button', 'rp15-pill rp15-focobt', 'Foco'); bFoco.setAttribute('aria-pressed', 'false'); bFoco.onclick = () => foco(st, !S.foco);
    fer.append(bCam, bFoco);
    if (st.clk) head.append(bSel, tit, rnd, st.clk, fer); else head.append(bSel, tit, rnd, fer);
    // seletor de partida (filtros de ano, mapa e partida) e de round
    const dd = X.dd = el('div', 'rp15-dd'); dd.hidden = true; dd.setAttribute('role', 'dialog'); dd.setAttribute('aria-label', 'Escolher partida e round');
    const sels = q('.rp3-sels'); const nav = q('.rp2-nav');
    if (sels) dd.append(sels); else if (nav) dd.append(nav);
    const rows = q('.rp3-rounds'); if (rows) dd.append(rows);
    X.stripDd = el('div', 'rp15-rs'); dd.append(el('div', 'rp15-lb', 'Rounds'), X.stripDd);
    // camadas: opções de visualização e legenda
    const cam = X.cam = el('div', 'rp15-cam'); cam.hidden = true; cam.setAttribute('role', 'dialog'); cam.setAttribute('aria-label', 'Camadas');
    cam.append(el('div', 'rp15-lb', 'Camadas'), st.optsEl);
    const leg = el('div', 'rp15-leg');
    for (const [c, t] of [['#f0a640', 'TR'], ['#5aa9f5', 'CT'], ['#F2C35B', 'Você (anel amarelo)'], ['#ff6b9a', 'Lance selecionado']]) { const i = el('span', 'rp15-li'); const b = el('i'); b.style.background = c; i.append(b, document.createTextNode(t)); leg.append(i); }
    leg.append(el('span', 'rp15-ln', 'Cone = direção da mira, reconstrução aproximada. Linha tracejada = trajetória real da granada.'));
    cam.append(leg);
    // palco: time da esquerda | radar + controles | time da direita
    const stage = X.stage = el('div', 'rp15-stage');
    X.cA = el('div', 'rp15-col rp15-cA'); X.cB = el('div', 'rp15-col rp15-cB');
    X.hA = el('div', 'rp15-ch'); X.hB = el('div', 'rp15-ch'); X.cA.append(X.hA); X.cB.append(X.hB);
    const ctr = X.ctr = el('div', 'rp15-ctr');
    const bot = q('.rp2-bot');
    ctr.append(st.mapBox);
    if (bot) {
      ctr.append(bot);
      const m5 = el('button', 'rp2-btn rp15-salto', '−5 s'); m5.setAttribute('aria-label', 'Voltar 5 segundos'); m5.onclick = () => salto(st, -5);
      const p5 = el('button', 'rp2-btn rp15-salto', '+5 s'); p5.setAttribute('aria-label', 'Avançar 5 segundos'); p5.onclick = () => salto(st, 5);
      const play = bot.querySelector('.rp2-play'); if (play) { play.before(m5); play.after(p5); }
    }
    for (const s of ['.rx13', '.rp3-compra']) { const n = q(s); if (n) ctr.append(n); }
    X.strip = el('div', 'rp15-rs rp15-rs-d'); ctr.append(X.strip);
    stage.append(X.cA, ctr, X.cB);
    // painel com abas
    const pan = X.pan = el('div', 'rp15-pan');
    const tabs = el('div', 'rp15-tabs'); tabs.setAttribute('role', 'tablist');
    const recolhe = X.recolhe = el('button', 'rp15-rec', '⟩'); recolhe.setAttribute('aria-label', 'Recolher o painel'); recolhe.onclick = () => { S.painel = !S.painel; grava(); aplica(st, true); };
    X.tab = {}; X.pane = {};
    X.pane.times = el('div', 'rp15-pane'); X.pane.times.hidden = true;
    for (const [k, t] of [['lances', 'Lances'], ['coach', 'Coach']].concat((window.rp15Abas || []).map((a) => [a.k, a.t]))) {
      const b = el('button', 'rp15-tab', t); b.setAttribute('role', 'tab'); b.onclick = () => { S.aba = k; grava(); abas(st); if (k === 'lances') lances(st, true); };
      tabs.append(b); X.tab[k] = b;
      const p = el('div', 'rp15-pane'); p.setAttribute('role', 'tabpanel'); X.pane[k] = p;
    }
    tabs.append(recolhe);
    X.tA = el('div', 'rp15-tl'); X.tB = el('div', 'rp15-tl');
    X.tTit = el('div', 'rp15-th');
    const alt = X.alt = el('button', 'rp15-alt'); alt.onclick = () => { S.adv = !S.adv; grava(); poeTimes(st); };
    X.pane.times.append(X.tTit, X.tA, X.tB, alt, el('p', 'rp15-nota', 'A faixa abaixo do nome mostra a arma em mãos, colete ou colete com capacete, utilitárias, C4 e kit naquele instante. No treino de decisão, o inventário adversário fica oculto até a revelação.'));
    X.pane.coach.append(st.coachEl);
    for (const a of window.rp15Abas || []) { try { a.monta(X.pane[a.k], st); } catch (e) { if (window.console) console.warn('aba', a.k, e); } }
    X.lst = el('div', 'rp15-lst'); X.det = el('div', 'rp15-det'); X.tres = el('div', 'rp15-tres');
    X.pane.lances.append(X.det, X.tres, X.lst);
    pan.append(tabs, X.pane.lances, X.pane.times, X.pane.coach, ...(window.rp15Abas || []).map((a) => X.pane[a.k]));
    // navegação compacta (desktop)
    const nv = X.nav = el('nav', 'rp15-nav'); nv.setAttribute('aria-label', 'Navegação');
    nv.append(el('div', 'rp15-marca', 'ANALISADOR CS2'));
    for (const [a, t] of [['resumo', 'Visão geral'], ['debrief', 'Partidas'], ['replay', 'Replay'], ['treino', 'Treino']]) {
      const b = el('button', 'rp15-nb' + (a === 'replay' ? ' on' : ''), t); if (a === 'replay') b.setAttribute('aria-current', 'page');
      b.onclick = () => { if (a !== 'replay' && window.abMostrar) { foco(st, false); window.abMostrar(a); window.scrollTo({ top: 0 }); } };
      nv.append(b);
    }
    root.prepend(nv, head, dd, cam, stage, pan);
    // a disposição compacta antiga (onda 6) não se aplica mais
    const limpa = () => { if (root.classList.contains('rp6-compacto')) root.classList.remove('rp6-compacto'); };
    new MutationObserver(limpa).observe(root, { attributes: true, attributeFilter: ['class'] }); limpa();
    // camada de destaque do lance selecionado
    X.gSel = st.svg.append('g').attr('class', 'rp15-selg');
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { if (S.dd || S.cam) { S.dd = S.cam = false; abre(st); } else if (S.foco) foco(st, false); } });
    document.addEventListener('pointerdown', (ev) => { if ((S.dd || S.cam) && !ev.target.closest('.rp15-dd,.rp15-cam,.rp15-selbt,.rp15-pill')) { S.dd = S.cam = false; abre(st); } });
    window.addEventListener('resize', () => aplica(st));
    // a largura também muda sem 'resize': tela cheia na camada da janela, troca de aba, barra lateral
    if (window.ResizeObserver) { let rq = 0; new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(() => aplica(st)); }).observe(st.root); }
    window.addEventListener('orientationchange', () => setTimeout(() => aplica(st), 120));
    abas(st); abre(st);
    return true;
  }
  function abre(st) {
    const X = st.x15; X.dd.hidden = !S.dd; X.cam.hidden = !S.cam;
    X.bSel.setAttribute('aria-expanded', String(S.dd)); X.bCam.setAttribute('aria-expanded', String(S.cam));
    X.bCam.classList.toggle('on', S.cam);
  }
  function abas(st) {
    const X = st.x15;
    for (const k of Object.keys(X.tab)) { const on = S.aba === k; X.tab[k].classList.toggle('on', on); X.tab[k].setAttribute('aria-selected', String(on)); X.pane[k].hidden = !on; }
  }
  function salto(st, d) { if (!st.idx) return; st.t = Math.max(0, Math.min(st.dur || 0, st.t + d)); st.render(); }
  function foco(st, v) {
    S.foco = !!v; const X = st.x15;
    st.root.classList.toggle('rp15-foco', S.foco); document.documentElement.classList.toggle('rp15-foco-on', S.foco);
    X.bFoco.setAttribute('aria-pressed', String(S.foco)); X.bFoco.textContent = S.foco ? 'Sair do foco' : 'Foco';
    aplica(st, true);
  }

  // ---------- disposição conforme a tela ----------
  function aplica(st, forca) {
    const X = st.x15; if (!X) return;
    const m = modoDe(); const fixo = m === 'paisagem' && window.innerHeight <= 600;
    // área estreita (janela pequena, escala do Windows em 125–150% ou barra lateral aberta): o painel desce para baixo do mapa
    const larg = st.root.getBoundingClientRect().width;
    const est = m === 'desktop' && larg > 0 && larg < 1240;
    if (larg > 0 && est !== X.est) { X.est = est; st.root.classList.toggle('rp15-estreito', est); forca = true; }
    if (!forca && X.modo === m && X.fixo === fixo) return;
    const antes = X.modo; X.modo = m; X.fixo = fixo;
    st.root.dataset.rp15 = m;
    st.root.classList.toggle('rp15-fixo', fixo || S.foco);
    st.root.classList.toggle('rp15-semp', m === 'desktop' && !S.painel);
    X.recolhe.textContent = S.painel ? '⟩' : '⟨'; X.recolhe.setAttribute('aria-label', S.painel ? 'Recolher o painel' : 'Abrir o painel');
    document.documentElement.classList.toggle('rp15-fixo-on', fixo || S.foco);
    poeTimes(st);
    if (antes && antes !== m && !fixo) { const sec = document.getElementById('replay'); if (sec && m !== 'desktop') sec.scrollIntoView({ block: 'start' }); }
  }
  // colunas dos times: ao lado do radar (paisagem) ou na aba Times (retrato e desktop)
  function poeTimes(st) {
    const X = st.x15; if (!X || !st.placar) return;
    if (st.erro || !st.idx) { for (const h of [X.hA, X.hB]) { h.textContent = ''; h.className = 'rp15-ch'; h.hidden = true; } return; }   // Replay indisponível ou ainda carregando
    const pc = st.placar.get(st.r) || { lado: 3 };
    const meu = pc.lado === 3 ? st.colL : st.colR, adv = pc.lado === 3 ? st.colR : st.colL;
    const lm = pc.lado === 3 ? 'CT' : 'TR', la = pc.lado === 3 ? 'TR' : 'CT';
    const TMn = st.D && st.D.meta && st.D.meta.times; const nM = TMn ? TMn.foco : 'Seu time', nA = TMn ? TMn.adv : 'Adversários';
    X.hA.hidden = false; X.hB.hidden = false;   // ocultos no Replay indisponível (rpErroTopo)
    X.hA.textContent = `${nM.toUpperCase()} · ${lm}`; X.hB.textContent = `${nA.toUpperCase()} · ${la}`;
    X.hA.className = 'rp15-ch ' + (lm === 'CT' ? 'ct' : 't'); X.hB.className = 'rp15-ch ' + (la === 'CT' ? 'ct' : 't');
    // seu time sempre à esquerda e o adversário à direita do radar, em qualquer tela
    if (true) {
      if (meu.parentNode !== X.cA) X.cA.append(meu);
      if (adv.parentNode !== X.cB) X.cB.append(adv);
    } else {
      if (meu.parentNode !== X.tA) X.tA.append(meu);
      if (adv.parentNode !== X.tB) X.tB.append(adv);
      X.tA.hidden = S.adv; X.tB.hidden = !S.adv;
      X.tTit.textContent = S.adv ? `${nA} · ${la}` : `${nM} · ${lm}`; X.tTit.className = 'rp15-th ' + ((S.adv ? la : lm) === 'CT' ? 'ct' : 't');
      X.alt.textContent = S.adv ? `Alternar para ${TMn ? nM : 'o seu time'}` : `Alternar para ${TMn ? nA : 'adversários'}`;
    }
  }

  // ---------- ficha do jogador: nome e vida; embaixo, arma em mãos, proteção e utilitárias ----------
  function fichas(st, o, T) {
    if (!st.cards) return;
    const oculto = st.root.classList.contains('td13-oculto');
    const eu = [...st.names].find(([, v]) => v.eu); const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; };
    const meu = eu ? tm(eu[0]) : null;
    for (const [p, card] of st.cards) {
      if (!card.f15) {
        const f = el('div', 'rp15-f'); const a = el('div', 'rp15-f1'); const nm = el('span', 'rp15-nm'); const hp = el('span', 'rp15-hp'); a.append(nm, hp);
        const bar = el('div', 'rp15-hb'); const bi = el('i'); bar.append(bi);
        const b = el('div', 'rp15-f2');
        f.append(a, b, bar); card.c.prepend(f);
        const info = st.names.get(+p) || { nome: '?', eu: false };
        nm.replaceChildren(el('span', 'rp15-nmt', info.nome)); if (info.eu) { nm.append(el('span', 'rp15-voce', 'você')); } // nome corta com reticências; a etiqueta "você" fica inteira
        nm.append(el('span', 'rp15-seg', 'seguindo'));
        card.f15 = { nm, hp, bi, b, key: '' };
      }
      const F = card.f15;
      // informação escondida pela regra do treino (adversários enquanto você decide)
      const esc = oculto && tm(p) !== meu;
      card.c.classList.toggle('rp15-oc', esc);
      if (esc) { card.c.style.visibility = ''; }
      const V = esc ? { st: 'oculto' } : vidaEm(st, o, p, T);
      const e = esc || V.st !== 'ok' ? null : invEm(st, p, T);
      const key = [V.st, V.hp, e ? 1 : 0, e && e.arma, e && e.inv, e && +e.ar > 0, e && +e.hl, e && +e.c4, e && +e.kit, window.RP_ICV].join('#');
      if (key === F.key) continue;
      F.key = key;
      card.c.dataset.vida = V.st;
      F.hp.classList.remove('baixo'); F.hp.title = ''; F.b.replaceChildren(); F.b.title = '';
      if (V.st === 'oculto') { F.hp.textContent = ''; F.bi.style.width = '0'; F.b.append(el('span', 'rp15-morto', 'Oculto durante a decisão')); continue; }
      if (V.st === 'morto') { F.hp.textContent = '✕'; F.hp.title = 'Eliminado'; F.bi.style.width = '0'; F.b.append(el('span', 'rp15-morto', 'Eliminado')); continue; }
      if (V.st === 'desc') { F.hp.textContent = '—'; F.hp.title = 'Vida indisponível neste instante'; F.bi.style.width = '0'; F.b.append(el('span', 'rp15-morto', `Vida indisponível neste instante (${V.motivo})`)); continue; }
      F.hp.textContent = V.hp; F.hp.classList.toggle('baixo', V.hp <= 30); F.bi.style.width = V.hp + '%';
      if (!e) { F.b.append(el('span', 'rp15-morto rp15-ind', 'Inventário indisponível')); continue; }
      try {
      // bloco compartilhado com o Academy e as próximas áreas (web/cs_jogador.js, perfil "replay")
      const E = window.CSJogador.equipamento({ arma: e.arma, itens: String(e.inv || '').split('|').filter(Boolean), colete: +e.ar > 0, capacete: !!+e.hl, c4: +e.c4 === 1, kit: +e.kit === 1 },
        { prefixo: 'rp15', nome: nomeArma, apagadas: true, facaPadrao: true, incluiArma: false, h: 15 });
      F.b.append(E.armas);
      if (E.semGranadas) F.b.title = 'Sem granadas';
      if (E.equip) F.b.append(E.equip);
      } catch (err) { F.key = ''; F.b.replaceChildren(el('span', 'rp15-an', nomeArma(e.arma))); if (window.console) console.warn('ficha', err); }
    }
  }

  // ---------- topo, faixa de rounds ----------
  // Replay recusado (replay3.js): o topo mostra a partida PEDIDA e "Replay indisponível", sem rounds de outra partida
  window.rpErroTopo = (st, rotulo) => {
    const X = st.x15; if (!X) return;
    const P = (tabela('partidas') || []).find((x) => +x.partida === +st.k);
    X.kTopo = null;
    X.mapa.textContent = P ? P.mapa : `Partida #${st.k}`;
    X.pl.textContent = P ? `${P.placar}` : ''; X.pl.className = 'rp15-pl';
    X.rl.textContent = rotulo || 'REPLAY INDISPONÍVEL';
    limpaLances(st);
    for (const strip of [X.strip, X.stripDd]) if (strip) strip.replaceChildren();
    // títulos das equipes (nome · lado) são da partida anterior: ficam vazios e ocultos até abrir uma partida válida,
    // quando poeTimes os refaz (X.cards = null força o refazer no primeiro desenho)
    for (const h of [X.hA, X.hB]) if (h) { h.textContent = ''; h.className = 'rp15-ch'; h.hidden = true; }
    X.cards = null; X.modo = null;
  };
  function topo(st) {
    const X = st.x15;
    const P = (tabela('partidas') || []).find((x) => +x.partida === +st.k);
    const pc = st.placar.get(st.r) || { v: 0, d: 0, lado: 3 };
    const k = `${st.k}|${st.r}|${P ? 1 : 0}|${st.maxR}`;
    if (X.kTopo === k) return; X.kTopo = k;
    const TMp = st.D && st.D.meta && st.D.meta.times;
    X.mapa.textContent = P ? P.mapa : TMp ? `PRO · ${st.D.meta.mapa} · ${TMp.foco} x ${TMp.adv}` : `Partida #${st.k}`;
    X.pl.textContent = P ? `${P.placar}` : ''; X.pl.className = 'rp15-pl ' + (P && P.resultado === 'Vitória' ? 'v' : P && P.resultado === 'Derrota' ? 'd' : '');
    X.rl.textContent = `ROUND ${String(st.r).padStart(2, '0')} / ${String(st.maxR || 0).padStart(2, '0')} · ${pc.lado === 3 ? 'CT' : 'TR'} · ${pc.v}–${pc.d}`;
    for (const strip of [X.strip, X.stripDd]) {
      strip.replaceChildren();
      for (const r of [...st.idx.keys()].sort((a, b) => a - b)) {
        const info = st.rounds.get(r); const b = el('button', 'rp15-r' + (r === st.r ? ' on' : '') + (info ? (bool(info.won) ? ' v' : ' d') + (info.side === 'T' ? ' t' : ' ct') : ''), String(r).padStart(2, '0'));
        b.setAttribute('aria-label', `Round ${r}`); if (r === st.r) b.setAttribute('aria-current', 'true');
        b.onclick = () => { st.goto(r); S.dd = false; abre(st); };
        strip.append(b);
      }
    }
  }

  // ---------- aba Lances: momentos para revisar, lance selecionado e todos os eventos por round ----------
  function eventos(st, r) {
    const o = st.idx.get(r); if (!o) return [];
    const nome = (p) => (st.names.get(+p) || { nome: '?' }).nome;
    const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : 0; };
    const L = [];
    for (const e of o.ev) {
      if (e.tipo === 'kill') L.push({ r, t: +e.t, tipo: 'kill', x: +e.x, y: +e.y, ox: +e.ox, oy: +e.oy, a: e.a, v: e.v, tx: `${e.a || 'mundo'} eliminou ${e.v}`, sub: `${e.arma || ''}${bool(e.hs) ? ' · headshot' : ''}`, eu: bool(e.eu) });
      else if (['plant', 'defuse', 'explode'].includes(e.tipo)) L.push({ r, t: +e.t, tipo: e.tipo, x: +e.x, y: +e.y, tx: e.tipo === 'plant' ? 'C4 plantada' : e.tipo === 'defuse' ? 'C4 desarmada' : 'C4 explodiu', sub: '' });
    }
    const CG = (st.cg && st.cg.get(r)) || [];
    for (const u of (st.ut && st.ut.get(r)) || []) {
      if (!['flash', 'smoke', 'he', 'molotov'].includes(u.tipo)) continue;
      const ev = { r, t: +u.t, tipo: u.tipo, x: +u.x, y: +u.y, p: +u.p, tl: +u.tl, lx: +u.lx, ly: +u.ly, gid: u.gid || '', eu: (st.names.get(+u.p) || {}).eu };
      const NG = { flash: 'Flash', smoke: 'Smoke', he: 'HE', molotov: 'Molotov' };
      ev.tx = `${NG[u.tipo]} de ${nome(u.p)}`;
      if (u.tipo === 'flash') {
        const hits = CG.filter((c) => (u.gid && c.gid ? c.gid === u.gid : Math.abs(+c.t - +u.t) < 0.15 && +c.a === +u.p)).map((c) => ({ p: +c.p, n: nome(c.p), dur: +c.dur, ali: tm(c.p) === tm(u.p) }));
        ev.hits = hits;
        const ini = hits.filter((h) => !h.ali && h.dur >= 1).length, ali = hits.filter((h) => h.ali && h.p !== +u.p && h.dur >= 1).length;
        ev.sub = hits.length ? `${ini} inimigo${ini === 1 ? '' : 's'} · ${ali} aliado${ali === 1 ? '' : 's'} (1 s ou mais)` : 'ninguém cego';
      } else ev.sub = '';
      L.push(ev);
    }
    return L.sort((a, b) => a.t - b.t);
  }
  function seleciona(st, ev) {
    S.sel = ev ? Object.assign({ k: st.k }, ev) : null;
    if (ev) { if (st.r !== ev.r) st.goto(ev.r); st.t = Math.max(0, ev.t); if (st.setPlay) st.setPlay(false); st.render(); }
    S.aba = 'lances'; abas(st); lances(st, true); if (st.render) st.render();
  }
  // sem Replay carregado (erro ou carregando) a aba Lances fica vazia, com um aviso: nada da partida anterior,
  // nem os rounds que seriam preenchidos depois ao abrir cada grupo
  function limpaLances(st) {
    const X = st.x15; if (!X || !X.lst) return;
    X.kLan = ''; X.det.replaceChildren(); X.tres.replaceChildren(); X.lst.replaceChildren();
    if (S.sel && +S.sel.k !== +st.k) S.sel = null;
    X.lst.append(el('p', 'rp15-nota', st.erro ? 'Lances indisponíveis: o Replay desta partida não pôde ser aberto.' : 'Carregando os lances desta partida…'));
  }
  (window.rpLimpaExtras = window.rpLimpaExtras || []).push((st) => { limpaLances(st); if (st.x15 && st.x15.gSel) st.x15.gSel.selectAll('*').remove(); const mk = st.marks && st.marks.querySelector('.rp15-selmark'); if (mk) mk.remove(); });
  function lances(st, forca) {
    const X = st.x15; if (!X) return;
    if (!st.idx) { if (X.kLan !== 'vazio:' + st.k + ':' + !!st.erro) { limpaLances(st); X.kLan = 'vazio:' + st.k + ':' + !!st.erro; } return; }
    const oculto = st.root.classList.contains('td13-oculto');
    const k = `${st.k}|${st.r}|${S.sel ? S.sel.r + ':' + S.sel.t : ''}|${oculto}|${window.RP_ICV}|${tabela('decisoes') ? 1 : 0}|${tabela('kills_all') ? 1 : 0}`;
    if (!forca && X.kLan === k) return; X.kLan = k;
    X.det.replaceChildren(); X.tres.replaceChildren(); X.lst.replaceChildren();
    if (oculto) { X.lst.append(el('p', 'rp15-nota', 'Eventos e comentários ficam ocultos enquanto você decide. Eles voltam quando você revelar a jogada.')); return; }
    // lance selecionado
    const s = S.sel && +S.sel.k === +st.k ? S.sel : null;
    if (s) {
      // título do lance com um ✕ para limpar a seleção (antes era mais um botão na pilha)
      const lb = el('div', 'rp15-lb rp15-lbx'); lb.append(el('span', null, 'LANCE SELECIONADO'));
      const bx = el('button', 'rp15-limpa', '✕'); bx.title = 'Limpar seleção'; bx.setAttribute('aria-label', 'Limpar seleção'); bx.onclick = () => seleciona(st, null); lb.append(bx);
      X.det.append(lb, el('div', 'rp15-dt', s.tx), el('div', 'rp15-ds', `Round ${s.r} · ${rel(st, s.r, s.t)}`));
      if (s.tipo === 'flash') {
        X.det.append(el('div', 'rp15-dh', 'Tempo de cegueira'));
        if (!s.hits || !s.hits.length) X.det.append(el('p', 'rp15-nota', 'Ninguém ficou cego por esta flash.'));
        for (const h of (s.hits || []).sort((a, b) => b.dur - a.dur)) {
          const w = el('div', 'rp15-bl'); const nm = el('span', null, `${h.n}${h.p === s.p ? ' (quem lançou)' : h.ali ? ' · aliado' : ' · adversário'}`); const v = el('b', null, `${n1(h.dur)} s`);
          const bw = el('div', 'rp15-blb'); const bi = el('i', h.ali ? 'ali' : 'ini'); bi.style.width = Math.min(100, 100 * h.dur / 5) + '%'; bw.append(bi);
          w.append(nm, v, bw); X.det.append(w);
        }
      }
      if (s.tipo === 'kill') blocoDuelo(st, s, X.det);
      const bts = el('div', 'rp15-bts');
      const b1 = el('button', 'rp15-act', 'Rever desde −5 s'); b1.onclick = () => { st.t = Math.max(0, s.t - 5); st.render(); st.setPlay(true); };
      // "+ Playlist" já fica sob a linha do tempo e "Salvar lance" no menu Ferramentas: aqui só o que é deste lance
      bts.append(b1);
      if (s.tipo === 'flash') { const b3 = el('button', 'rp15-act2', 'Comparar lances'); b3.title = 'Abre esta flash como tentativa A e sugere uma tentativa B parecida'; b3.onclick = () => abreCmp(st, s); bts.append(b3); }
      X.det.append(bts);
      // ferramentas de estudo de outras ondas (dupla, lupa do duelo, o que aconteceu depois da granada)
      for (const f of window.rp15Extras || []) { try { f(st, s, X.det); } catch (e) { if (window.console) console.warn('extra', e); } }
    }
    // até três momentos para revisar
    const D = tabela('decisoes');
    const M = D ? D.filter((m) => +m.partida === +st.k && bool(m.sel)).sort((a, b) => +a.r - +b.r).slice(0, 3) : [];
    if (M.length) {
      X.tres.append(el('div', 'rp15-lb', `${M.length} momento${M.length > 1 ? 's' : ''} para rever`));
      const CAT = { abertura: 'Abertura', flash: 'Timing de flash', posplant: 'Pós-plant em vantagem', retake: 'Retake', guardar: 'Guardar o equipamento' };
      for (const m of M) {
        const it = el('div', 'rp15-mo');
        it.append(el('span', 'rp15-mt', `R${m.r} · ${window.csRelogio ? window.csRelogio(m.partida, m.r, +m.tp).curto : ''}`), el('span', 'rp15-mx', CAT[m.cat] || m.cat));
        const bt = el('button', 'rp15-act', 'Treinar decisão'); bt.onclick = () => { if (window.csTreino) window.csTreino.inicia(m, M); };
        const bv = el('button', 'rp15-act2', 'Ver'); bv.onclick = () => { st.goto(+m.r); st.t = Math.max(0, +m.tp - 5); st.render(); };
        it.append(bt, bv); X.tres.append(it);
      }
    }
    // todos os eventos, agrupados por round (o round atual aberto)
    X.lst.append(el('div', 'rp15-lb', 'Todos os eventos · por round'));
    for (const r of [...st.idx.keys()].sort((a, b) => a - b)) {
      const det = el('details', 'rp15-rg'); det.open = r === st.r;
      const info = st.rounds.get(r);
      const sm = el('summary', null, `Round ${r}${info ? ` · ${info.side === 'T' ? 'TR' : 'CT'}` : ''}`); det.append(sm);
      const kDet = st.k;
      const fill = () => {
        if (det.dataset.ok || !st.idx || st.k !== kDet || !det.isConnected) return; det.dataset.ok = '1';
        for (const ev of eventos(st, r)) {
          const b = el('button', 'rp15-ev ' + ev.tipo + (ev.eu ? ' eu' : '') + (s && s.r === ev.r && Math.abs(s.t - ev.t) < 0.01 ? ' on' : ''));
          b.append(el('span', 'rp15-et', rel(st, r, ev.t)), el('span', 'rp15-ex', ev.tx), el('span', 'rp15-es', ev.sub || ''));
          b.onclick = () => seleciona(st, ev);
          det.append(b);
        }
      };
      if (det.open) fill(); det.addEventListener('toggle', () => { if (det.open) fill(); });
      X.lst.append(det);
    }
  }
  // destaque no radar e na linha do tempo
  function destaque(st, o, T) {
    const X = st.x15; const s = S.sel && +S.sel.k === +st.k && S.sel.r === st.r && !st.root.classList.contains('td13-oculto') ? S.sel : null;
    let mk = st.marks.querySelector('.rp15-selmark');
    if (!s) { X.gSel.selectAll('*').remove(); if (mk) mk.remove(); return; }
    if (!mk) { mk = el('span', 'rp15-selmark'); st.marks.append(mk); }
    mk.style.left = (100 * s.t / (st.dur || 1)) + '%'; mk.title = s.tx;
    const perto = T >= s.t - 4 && T <= s.t + 6;
    const linhas = [];
    if (s.tipo === 'flash' && s.hits && T >= s.t) for (const h of s.hits) { const a = rpAt(o.players.get(h.p) || [], s.t); if (a && a[1] != null) linhas.push({ x: a[1], y: a[2], ali: h.ali, k: h.p }); }
    if (s.tipo === 'kill' && !isNaN(s.ox)) linhas.push({ x: s.ox, y: s.oy, ali: false, k: 'kill' });
    X.gSel.selectAll('line').data(perto ? linhas : [], (d) => d.k).join('line')
      .attr('x1', s.x).attr('y1', s.y).attr('x2', (d) => d.x).attr('y2', (d) => d.y)
      .style('stroke', (d) => (d.ali ? '#F2C35B' : '#ff6b9a')).style('stroke-width', 2.5).style('stroke-dasharray', '6 5').style('opacity', 0.9);
    const pul = 1 + 0.12 * Math.abs(Math.sin(T * 3));
    X.gSel.selectAll('circle').data(perto ? [s] : []).join('circle').attr('cx', s.x).attr('cy', s.y).attr('r', 30 * pul)
      .style('fill', 'none').style('stroke', '#ff6b9a').style('stroke-width', 4);
  }

  // ================= estados da ficha: vida e inventário só com amostras até o instante =================
  // amostra de posição/vida válida em T: a última com t ≤ T; nunca usa a próxima (não antecipa morte, compra ou troca)
  const LACUNA = 3; // s sem amostra: a vida passa a ser "indisponível"
  function vidaEm(st, o, p, T) {
    const nm = (st.names.get(+p) || {}).nome;
    const morte = o.ev.find((e) => e.tipo === 'kill' && e.v === nm && +e.t <= T + 1e-6);
    if (morte) return { st: 'morto', t: +morte.t };
    const arr = o.players.get(+p) || [];
    if (!arr.length || arr[0][0] > T + 1e-6) return { st: 'desc', motivo: 'antes da primeira amostra do round' };
    let lo = 0, hi = arr.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m][0] <= T + 1e-6) lo = m; else hi = m - 1; }
    const a = arr[lo]; const nx = arr[lo + 1];
    if (a[4] <= 0) return { st: 'morto', t: a[0] };
    if (T - a[0] > LACUNA && (!nx || nx[0] - a[0] > LACUNA)) return { st: 'desc', motivo: 'trecho sem amostra' };
    return { st: 'ok', hp: Math.round(a[4]) };
  }
  function invEm(st, p, T) {
    const arr = st.est && st.est.get(st.r) && st.est.get(st.r).get(+p);
    if (!arr || !arr.length || +arr[0].t > T + 1e-6) return null;
    let lo = 0, hi = arr.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (+arr[m].t <= T + 1e-6) lo = m; else hi = m - 1; }
    return arr[lo];
  }

  // ================= análise do duelo (aba Lances): apoio, troca e "Ver pelo colega" =================
  const metros = (st, dx, dy) => Math.hypot(dx, dy) * (st.escala || 4.4) * 0.0254;
  function duelo(st, s) {
    const o = st.idx.get(s.r); if (!o) return null;
    const pid = (n) => { for (const [p, v] of st.names) if (v.nome === n) return p; return null; };
    const vp = pid(s.v), ap = pid(s.a); if (vp == null) return null;
    const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; };
    const col = [], mortos = [], semPos = [];
    for (const p of o.players.keys()) {
      if (+p === +vp || tm(p) !== tm(vp)) continue;
      const nm = (st.names.get(+p) || {}).nome || '?';
      const v = vidaEm(st, o, p, s.t - 0.01);
      if (v.st === 'morto') { mortos.push(nm); continue; }
      if (v.st !== 'ok') { semPos.push(`${nm} (${v.motivo})`); continue; }
      const a = o.players.get(+p); let q = null; for (const f of a) { if (f[0] <= s.t) q = f; else break; }
      if (!q) { semPos.push(`${nm} (sem amostra)`); continue; }
      const e = rpUlt((st.est.get(s.r) || new Map()).get(+p), s.t);
      const ok = e && +e.t <= s.t + 1e-6;
      col.push({ p, n: st.names.get(+p).nome, d: metros(st, q[1] - s.x, q[2] - s.y), arma: ok ? e.arma : null, cls: ok ? rpClasse(e.arma) : null });
    }
    col.sort((a, b) => a.d - b.d);
    // a troca não é calculada aqui: é o fato canônico servido (kills_all.troca_fato, web/js/troca.js)
    const tr = window.csTroca ? window.csTroca.fatoMorte(st.k, s.r, s.t, s.v, s.a) : { status: 'ok', fato: null };
    return { vp, ap, col, mortos, semPos, troca: tr };
  }
  const euNome = (st) => { for (const v of st.names.values()) if (v.eu) return v.nome; return null; };
  function blocoDuelo(st, s, box) {
    const D = duelo(st, s); if (!D) return;
    box.append(el('div', 'rp15-dh', 'Apoio e troca'));
    const c = D.col[0];
    const FOGO = ['rifle', 'sniper', 'smg', 'shotgun', 'pistol'];
    if (!c && D.semPos.length) box.append(el('p', 'rp15-nota', `Nenhum colega de ${s.v} com posição válida nesse instante. Sem eliminação registrada até aqui, mas sem posição: ${D.semPos.join(', ')}.`));
    else if (!c) box.append(el('p', 'rp15-nota', D.mortos.length ? `Todos os colegas de ${s.v} já tinham sido eliminados (${D.mortos.join(', ')}).` : `Nenhum colega de ${s.v} na partida.`));
    else if (c.d <= 10 && FOGO.includes(c.cls)) box.append(el('p', 'rp15-nota', `Possível troca: ${c.n} estava próximo (${n1(c.d)} m) e com ${c.arma} em mãos. Confira o ângulo dele: o programa não verifica linha de visão nem cobertura.`));
    else box.append(el('p', 'rp15-nota', `${c.n} estava a ${n1(c.d)} m quando ${s.v} morreu${c.arma ? `, com ${c.arma} em mãos` : ''}. Só a distância não mostra se ele conseguiria trocar.`));
    if (c && D.semPos.length) box.append(el('p', 'rp15-nota', `Mais perto entre os colegas localizados. Sem posição válida neste instante: ${D.semPos.join(', ')}.`));
    // classe própria (não rp15-nota): o fato da troca fica visível, nunca recolhido no ⓘ das legendas longas (onda18)
    const pf = el('p', 'rp15-troca', D.troca.status === 'loading' ? 'Troca: conferindo o registro de eliminações…'
      : window.csTroca && D.troca.fato ? window.csTroca.frase(D.troca.fato, { vitima: s.v, matador: s.a, eu: euNome(st) }) : 'Troca desconhecida: o registro de trocas não está disponível.');
    pf.dataset.troca = D.troca.fato ? D.troca.fato.estado + (D.troca.fato.troca ? ':' + D.troca.fato.troca.autoria : '') : 'carregando';
    box.append(pf);
    const bts = el('div', 'rp15-bts');
    for (const x of D.col.slice(0, 3)) { const b = el('button', 'rp15-act2', `Ver pelo colega: ${x.n} (${n1(x.d)} m)`); b.title = 'Acompanha o colega no radar 2D no mesmo instante, sem tirar a pausa. Não há vídeo em primeira pessoa do colega nesta exportação.'; b.onclick = () => window.csSegue && window.csSegue(+x.p); bts.append(b); }
    if (D.ap != null) { const b = el('button', 'rp15-act2', `Ver pelo adversário: ${s.a}`); b.onclick = () => window.csSegue && window.csSegue(+D.ap); bts.append(b); }
    box.append(bts);
  }

  // ================= Comparar tentativas: flash A (selecionada) × flash B (parecida) =================
  const CMP = { aberto: false, A: null, B: null, rel: -2, play: false, lado: 'A', cands: [], raf: null };
  const idFlash = (k, u) => `${k}|${u.r}|${u.p}|${(+u.tl).toFixed(3)}|${(+u.t).toFixed(3)}`;
  function flashes(st) {
    const L = [];
    for (const [r, rows] of st.ut || []) {
      const o = st.idx.get(r); if (!o) continue;
      const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; };
      for (const u of rows) if (u.tipo === 'flash') L.push({ r: +r, t: +u.t, tl: +u.tl, x: +u.x, y: +u.y, lx: +u.lx, ly: +u.ly, p: +u.p, gid: u.gid || '', lado: tm(u.p) === 3 ? 'CT' : 'TR', id: u.gid ? `${st.k}|${u.gid}` : idFlash(st.k, u) });
    }
    return L;
  }
  // registro de efeito da MESMA granada: pela chave compartilhada (tick da detonação : entityid) com escopo de partida;
  // sem chave (dados antigos), por round + lançador + instante (t gravado com 2 casas) e só se houver exatamente um candidato
  const GE = (st, f) => {
    const G = (tabela('gran_efeito') || []).filter((g) => +g.partida === +st.k && g.tipo === 'flash');
    if (f.gid) { const m = G.filter((g) => g.gid === f.gid); if (m.length === 1) return m[0]; if (m.length > 1) return null; }
    const nome = (st.names.get(+f.p) || {}).nome;
    const m = G.filter((g) => +g.r === f.r && g.quem === nome && Math.abs(+g.t - f.t) <= 0.006);
    return m.length === 1 ? m[0] : null;   // ambíguo ou ausente: nenhum registro (melhor faltar do que mostrar o de outra granada)
  };
  function candidatos(st, A) {
    const gA = GE(st, A) || {};
    return flashes(st).filter((f) => f.id !== A.id && f.lado === A.lado).map((f) => {
      const g = GE(st, f) || {};
      const dO = metros(st, f.lx - A.lx, f.ly - A.ly), dD = metros(st, f.x - A.x, f.y - A.y);
      const mesmaO = gA.origem && g.origem === gA.origem, mesmoD = gA.destino && g.destino === gA.destino;
      const pts = dD + 0.6 * dO - (mesmoD ? 6 : 0) - (mesmaO ? 3 : 0);
      const por = [`lado ${f.lado}`, mesmaO ? `mesma origem (${g.origem}, a ${n1(dO)} m)` : `origem ${g.origem || '?'} a ${n1(dO)} m`, mesmoD ? `explodiu em ${g.destino} (a ${n1(dD)} m)` : `explodiu em ${g.destino || '?'} a ${n1(dD)} m`];
      return Object.assign(f, { g, dO, dD, pts, comp: (dD <= 12 && dO <= 20) || (dO <= 8 && dD <= 20), por: por.join(' · ') });
    }).sort((a, b) => a.pts - b.pts);
  }
  // o que aconteceu com cada tentativa: cegos (aliados e adversários), contato com o cego e eliminações seguintes
  function efeito(st, f) {
    const o = st.idx.get(f.r); const nome = (p) => (st.names.get(+p) || {}).nome || '?';
    const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; };
    const hits = ((st.cg && st.cg.get(f.r)) || []).filter((c) => (f.gid && c.gid ? c.gid === f.gid : Math.abs(+c.t - f.t) < 0.15 && +c.a === f.p))
      .map((c) => ({ p: +c.p, n: nome(c.p), dur: +c.dur, ali: tm(c.p) === tm(f.p), fim: f.t + +c.dur })).sort((a, b) => b.dur - a.dur);
    const g0 = GE(st, f); const g = g0 || {};
    const cont = new Map();
    for (const it of String(g.cego_contato || '').split(';').map((x) => x.trim()).filter(Boolean)) { const i = it.indexOf(':'); cont.set(it.slice(0, i).trim(), it.slice(i + 1).trim()); }
    const kills = o.ev.filter((e) => e.tipo === 'kill' && +e.t >= f.t && +e.t <= f.t + 5).map((e) => {
      const h = hits.find((x) => x.n === e.v && !x.ali);
      const cego = h && +e.t < h.fim;
      return { t: +e.t, dt: +e.t - f.t, a: e.a, v: e.v, doTime: tm([...st.names].find(([, v]) => v.nome === e.a)?.[0]) === tm(f.p), cego, resta: cego ? h.fim - +e.t : null };
    });
    return { hits, cont, kills, g, semReg: !g0, aprox: !(f.tl > 0) };
  }
  function abreCmp(st, s) {
    const A = flashes(st).find((f) => (s.gid ? f.gid === s.gid : f.r === s.r && f.p === s.p && Math.abs(f.t - s.t) < 0.01));
    if (!A) return;
    CMP.A = A; CMP.cands = candidatos(st, A); CMP.B = CMP.cands.find((c) => c.comp) || null; CMP.rel = -2; CMP.play = false; CMP.lado = 'A'; CMP.aberto = true;
    CMP.orig = { k: st.k, r: st.r, t: st.t };
    desenhaCmp(st);
  }
  function abrePar(st, gidA, gidB) {
    const F = flashes(st); const A = F.find((f) => f.gid === gidA); if (!A) return false;
    CMP.A = A; CMP.cands = candidatos(st, A); const B = F.find((f) => f.gid === gidB);
    if (B && !CMP.cands.some((c) => c.gid === gidB)) CMP.cands.unshift(Object.assign(B, { por: `escolhida para comparar (melhor × pior), lado ${B.lado}`, comp: false }));
    CMP.B = CMP.cands.find((c) => c.gid === gidB) || null; CMP.rel = -2; CMP.play = false; CMP.lado = 'A'; CMP.aberto = true;
    CMP.orig = { k: st.k, r: st.r, t: st.t };
    desenhaCmp(st); return true;
  }
  function fechaCmp(st, volta) {
    CMP.aberto = false; CMP.play = false; cancelAnimationFrame(CMP.raf);
    const w = document.querySelector('.rp15-cmp'); if (w) w.remove();
    document.documentElement.classList.remove('rp15-cmp-on');
    if (volta && CMP.orig) { if (st.r !== CMP.orig.r) st.goto(CMP.orig.r); st.t = CMP.orig.t; if (st.setPlay) st.setPlay(false); st.render(); }
  }
  function radarMini(st, f, quem) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', st.svg.attr('viewBox')); svg.setAttribute('class', 'rp15-cmp-svg'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Tentativa ${quem}: round ${f.r}`);
    const im = document.createElementNS(NS, 'image'); im.setAttribute('href', st.img.attr('href')); im.setAttribute('width', 1024); im.setAttribute('height', 1024); svg.append(im);
    const g = document.createElementNS(NS, 'g'); svg.append(g);
    return { svg, g, f };
  }
  function pintaMini(st, M, rel) {
    const f = M.f; const o = st.idx.get(f.r); const T = f.t + rel; const E = M.ef;
    const NS = 'http://www.w3.org/2000/svg'; const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
    const g = M.g; g.replaceChildren();
    // trajetória real da flash
    const tj = ((st.traj && st.traj.get(f.r)) || []).find((q) => q.tipo === 'flash' && q.p === f.p && Math.abs(q.pts[q.pts.length - 1][0] - f.t) < 0.6);
    const pts = tj ? tj.pts.filter((q) => q[0] <= T).map((q) => `${q[1]},${q[2]}`) : [];
    if (T >= f.tl) g.append(mk('polyline', { points: pts.length ? `${f.lx},${f.ly} ${pts.join(' ')}` : `${f.lx},${f.ly}`, fill: 'none', stroke: '#fff', 'stroke-width': 2.2, 'stroke-dasharray': '5 5', opacity: 0.85 }));
    g.append(mk('circle', { cx: f.lx, cy: f.ly, r: 6, fill: 'none', stroke: '#fff', 'stroke-width': 2 }));
    if (rel >= 0 && rel < 1.2) g.append(mk('circle', { cx: f.x, cy: f.y, r: 26 + 40 * rel, fill: '#fff', opacity: Math.max(0, 0.75 - rel * 0.6) }));
    g.append(mk('circle', { cx: f.x, cy: f.y, r: 9, fill: rel >= 0 ? '#fff' : 'none', stroke: '#ff6b9a', 'stroke-width': 3 }));
    for (const [p, arr] of o.players) {
      const v = vidaEm(st, o, p, T);
      let q = null; for (const x of arr) { if (x[0] <= T) q = x; else break; }
      if (!q) continue;
      const nm = (st.names.get(+p) || {}).nome || '?'; const cor = q[5] === 3 ? '#5aa9f5' : '#f0a640';
      const h = E.hits.find((x) => x.p === +p); const cego = h && T >= f.t && T < h.fim;
      if (v.st === 'morto') { const x = mk('text', { x: q[1], y: q[2], 'text-anchor': 'middle', dy: '0.35em', fill: cor, 'font-size': 22, 'font-weight': 800 }); x.textContent = '✕'; g.append(x); continue; }
      if (cego) g.append(mk('circle', { cx: q[1], cy: q[2], r: 17, fill: 'none', stroke: '#fff', 'stroke-width': 3, 'stroke-dasharray': '4 3' }));
      g.append(mk('circle', { cx: q[1], cy: q[2], r: 10, fill: cor, stroke: +p === f.p ? '#ff6b9a' : '#0b0f14', 'stroke-width': +p === f.p ? 4 : 2 }));
      const lb = mk('text', { x: q[1], y: q[2] - 16, 'text-anchor': 'middle', fill: '#fff', 'font-size': 15, 'font-weight': 700, stroke: '#0b0f14', 'stroke-width': 3, 'paint-order': 'stroke' });
      lb.textContent = cego ? `${nm} · cego ${n1(h.fim - T)} s` : nm; g.append(lb);
    }
  }
  function cartaoTent(st, f, quem) {
    const E = efeito(st, f); const nome = (p) => (st.names.get(+p) || {}).nome || '?';
    const c = el('div', 'rp15-ct');
    c.append(el('div', 'rp15-ctt', `Tentativa ${quem} · round ${f.r} · ${nome(f.p)} (${f.lado})`), el('div', 'rp15-ds', `${E.g.origem || '?'} → ${E.g.destino || '?'} · lançada ${n1(f.t - f.tl)} s antes de explodir${E.aprox ? ' · instante de lançamento aproximado' : ''}`));
    const ini = E.hits.filter((h) => !h.ali), ali = E.hits.filter((h) => h.ali && h.p !== f.p), eu = E.hits.find((h) => h.p === f.p);
    const lista = (tit, L) => { const w = el('div', 'rp15-cl'); w.append(el('b', null, tit)); if (!L.length) w.append(el('span', 'rp15-nota', 'ninguém')); for (const h of L) { const r = el('div', 'rp15-bl'); r.append(el('span', null, h.n), el('b', null, `${n1(h.dur)} s`)); const bw = el('div', 'rp15-blb'); const bi = el('i', h.ali ? 'ali' : 'ini'); bi.style.width = Math.min(100, 20 * h.dur) + '%'; bw.append(bi); r.append(bw); w.append(r); } return w; };
    c.append(lista(`Adversários cegos (${ini.filter((h) => h.dur >= 1).length} por 1 s ou mais)`, ini), lista(`Aliados cegos (${ali.filter((h) => h.dur >= 1).length} por 1 s ou mais)`, ali));
    if (eu) c.append(el('p', 'rp15-nota', `Quem lançou também ficou cego ${n1(eu.dur)} s.`));
    if (E.semReg) c.append(el('p', 'rp15-aviso', 'Sem registro de efeito único para esta granada (ausente ou ambíguo): origem, destino e contato não são mostrados para não trocar pelos de outra granada. Cegos e eliminações acima vêm direto do replay.'));
    // contato com o defensor cego: só quando o programa associou o adversário cego ao duelo (dano ou tiro dele)
    if (E.cont.size) { const w = el('div', 'rp15-cl'); w.append(el('b', null, 'Contato com o adversário cego')); for (const [n, t] of E.cont) w.append(el('div', 'rp15-nota', `${n}: ${t}`)); w.append(el('span', 'rp15-nota', 'Contato = primeiro dano trocado com o time de quem lançou ou primeiro tiro do cego, até 6 s depois.')); c.append(w); }
    const k = el('div', 'rp15-cl'); k.append(el('b', null, `Acontecimentos nos 5 s seguintes (${E.kills.filter((x) => x.doTime).length} eliminação(ões) do time de quem lançou)`));
    if (!E.kills.length) k.append(el('span', 'rp15-nota', 'nenhuma eliminação'));
    for (const x of E.kills) {
      const r = el('div', 'rp15-ck'); r.append(el('span', 'rp15-et', `+${n1(x.dt)} s`), el('span', null, `${x.a} eliminou ${x.v}${x.cego ? ` — ${x.v} estava cego por esta flash (restavam ${n1(x.resta)} s)` : x.doTime ? ' — a vítima não estava cega por esta flash: sem associação' : ''}`));
      const b = el('button', 'rp15-act2', '▸ trecho'); b.title = 'Abre o replay 3 s antes desta eliminação'; b.onclick = () => { fechaCmp(st, false); if (st.r !== f.r) st.goto(f.r); st.t = Math.max(0, x.t - 3); st.setPlay(false); st.render(); };
      r.append(b); k.append(r);
    }
    c.append(k);
    return { c, E };
  }
  function desenhaCmp(st) {
    let w = document.querySelector('.rp15-cmp');
    if (!w) { w = el('div', 'rp15-cmp'); w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Comparar tentativas de flash'); st.root.closest('.cs').append(w); }
    document.documentElement.classList.add('rp15-cmp-on');
    w.replaceChildren();
    const A = CMP.A, B = CMP.B;
    const h = el('div', 'rp15-cmp-h');
    h.append(el('b', null, 'Comparar tentativas · flash'), el('span', 'rp15-ds', `Partida #${st.k} · id da tentativa A: ${A.id}`));
    const volta = el('button', 'rp15-act', '⤺ Voltar ao replay'); volta.onclick = () => fechaCmp(st, true); h.append(volta);
    w.append(h);
    // escolha da tentativa B
    const sel = el('div', 'rp15-cmp-sel');
    const cs = CMP.cands.filter((c) => c.comp);
    if (!cs.length) sel.append(el('p', 'rp15-aviso', `Nesta partida não há outra flash compatível com a tentativa A (mesmo lado e explosão a até 12 m, ou mesma origem a até 8 m e explosão a até 20 m). A tentativa A fica aberta; você pode escolher manualmente uma flash parecida abaixo ou voltar ao replay no ponto de origem.`));
    const s = el('select', 'dash-select'); s.setAttribute('aria-label', 'Escolher a tentativa B');
    s.append(new Option('— escolha a tentativa B —', ''));
    for (const c of CMP.cands.slice(0, 25)) s.append(new Option(`${c.comp ? '★ ' : ''}R${c.r} · ${(st.names.get(c.p) || {}).nome} · ${c.por}`, c.id));
    s.value = B ? B.id : ''; s.onchange = () => { CMP.B = CMP.cands.find((c) => c.id === s.value) || null; desenhaCmp(st); };
    sel.append(el('span', 'rp15-lb', 'Tentativa B'), s);
    if (B) sel.append(el('span', 'rp15-nota', `Sugerida porque: ${B.por}${B.comp ? '' : ' (escolha manual, fora dos critérios de compatibilidade)'}.`));
    sel.append(el('span', 'rp15-nota', 'Candidatas: flashes do mesmo lado nesta partida, ordenadas pela distância da explosão e da origem; ★ = compatível. A própria tentativa A não aparece.'));
    w.append(sel);
    // radares sincronizados pelo instante da explosão
    const M = [radarMini(st, A, 'A')]; if (B) M.push(radarMini(st, B, 'B'));
    const pane = el('div', 'rp15-cmp-p' + (B ? ' dois' : ''));
    if (B) { const tg = el('div', 'rp15-cmp-tg'); for (const q of ['A', 'B']) { const b = el('button', 'rp15-pill' + (CMP.lado === q ? ' on' : ''), `Tentativa ${q}`); b.onclick = () => { CMP.lado = q; pane.dataset.lado = q; tg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); }; tg.append(b); } w.append(tg); }
    pane.dataset.lado = CMP.lado;
    const blocos = [];
    M.forEach((m, i) => {
      const q = i ? 'B' : 'A'; const col = el('div', 'rp15-cmp-c'); col.dataset.q = q;
      const box = el('div', 'rp15-cmp-m'); box.append(m.svg); col.append(box);
      const C = cartaoTent(st, m.f, q); m.ef = C.E; col.append(C.c); pane.append(col); blocos.push(m);
    });
    // controles compartilhados
    const ctl = el('div', 'rp15-cmp-ctl');
    const rot = el('span', 'rp15-cmp-rel');
    const rg = el('input'); rg.type = 'range'; rg.min = -4; rg.max = 6; rg.step = 0.05; rg.className = 'rp2-range'; rg.setAttribute('aria-label', 'Instante relativo à explosão');
    const pinta = () => { for (const m of blocos) pintaMini(st, m, CMP.rel); rg.value = CMP.rel; rot.textContent = `${CMP.rel >= 0 ? '+' : '−'}${n1(Math.abs(CMP.rel))} s da explosão`; };
    const bp = el('button', 'rp2-btn rp2-play', CMP.play ? '❚❚' : '▶'); bp.setAttribute('aria-label', 'Reproduzir ou pausar as duas tentativas');
    const loop = () => { if (!CMP.play || !CMP.aberto) return; const now = performance.now(); CMP.rel += (now - (CMP.last || now)) / 1000; CMP.last = now; if (CMP.rel >= 6) { CMP.rel = 6; CMP.play = false; bp.textContent = '▶'; } pinta(); CMP.raf = requestAnimationFrame(loop); };
    bp.onclick = () => { CMP.play = !CMP.play; bp.textContent = CMP.play ? '❚❚' : '▶'; CMP.last = performance.now(); if (CMP.play) { if (CMP.rel >= 6) CMP.rel = -2; loop(); } };
    const b1 = el('button', 'rp2-btn', '−1 s'); b1.onclick = () => { CMP.rel = Math.max(-4, CMP.rel - 1); pinta(); };
    const b2 = el('button', 'rp2-btn', '🔁 Repetir (−2 s)'); b2.onclick = () => { CMP.rel = -2; CMP.play = true; bp.textContent = '❚❚'; CMP.last = performance.now(); loop(); };
    for (const [v, t] of [[-2, '−2,0 s'], [0, '0,0 s'], [1.5, '+1,5 s']]) { const b = el('button', 'rp15-act2', t); b.onclick = () => { CMP.rel = v; CMP.play = false; bp.textContent = '▶'; pinta(); }; ctl.append(b); }
    rg.oninput = () => { CMP.rel = +rg.value; pinta(); };
    ctl.prepend(b1, bp, b2); ctl.append(rg, rot);
    w.append(ctl, pane);
    w.append(el('p', 'rp15-nota', 'Os dois trechos estão alinhados pelo instante da explosão registrado na demo (0,0 s). Eliminações são acontecimentos posteriores: só são ligadas à flash quando a vítima estava cega por ela no momento da morte.'));
    const vb = el('button', 'rp15-act2', `Voltar ao replay no ponto de origem (round ${CMP.orig.r})`); vb.onclick = () => fechaCmp(st, true); w.append(vb);
    pinta();
  }
  window.cs15 = { seleciona: (ev) => window.rpSt && seleciona(window.rpSt, ev), eventos: (r) => window.rpSt && eventos(window.rpSt, r), redesenha: () => { const st = window.rpSt; if (st && st.x15) { st.x15.kLan = null; lances(st, true); } } };
  window.csCmp = { abrePar: (a, b) => window.rpSt && abrePar(window.rpSt, a, b), duelo: (s) => duelo(window.rpSt, s), abre: (s) => window.rpSt && abreCmp(window.rpSt, s), CMP, flashes: () => flashes(window.rpSt), efeito: (f) => efeito(window.rpSt, f), vidaEm: (p, T) => { const st = window.rpSt; return vidaEm(st, st.idx.get(st.r), p, T); } };
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && CMP.aberto && window.rpSt) fechaCmp(window.rpSt, true); });

  // ---------- gancho no desenho do replay ----------
  const antRender = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (antRender) antRender(st, o, T);
    try {
      if (!monta(st)) return;
      const X = st.x15;
      if (X.cards !== st.cards) { X.cards = st.cards; X.modo = null; }
      aplica(st);
      topo(st); fichas(st, o, T); lances(st); destaque(st, o, T);
      const rp4 = st.root.querySelector('.rp3-placar'); if (rp4 && rp4.contains(st.clk)) X.head.insertBefore(st.clk, X.head.querySelector('.rp15-fer'));
    } catch (e) { if (window.console) console.warn('onda15', e); }
  };
})();
