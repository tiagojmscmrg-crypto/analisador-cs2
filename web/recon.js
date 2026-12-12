// Visual "HUD tático" (0.1.32): barra lateral numerada com as telas e as demos recentes, barra superior com a demo aberta
// e cabeçalho da partida (times, placar nas cores CT/TR, mapa e 1º tempo). As abas antigas continuam funcionando por baixo.
(function () {
  const cs = document.querySelector('.cs'); if (!cs) return;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const ITENS = [
    ['Início', [['inicio', 'Visão geral']]],
    ['Partida', [['debrief', 'Debrief'], ['replay', 'Replay 2D'], ['placar', 'Placar'], ['economia', 'Economia'], ['util', 'Utilitárias'], ['nota', 'Nota por round']]],
    ['Estudar', [['comparar', 'Comparar rounds'], ['treino', 'Treinar decisões'], ['mira', 'Mira'], ['duelos', 'Duelos'], ['mapa', 'Mapa de erros'], ['evolucao', 'Evolução']]],
    ['Táticas', [['execs', 'Execs e táticas'], ['lineups', 'Lineups'], ['prancheta', 'Prancheta']]],
    ['IGL', [['igl', 'Central estratégica']]],
  ];
  const DA_PARTIDA = new Set(['debrief', 'replay', 'placar', 'economia', 'util', 'nota', 'mira', 'duelos']);
  const aba = () => { try { return localStorage.getItem('cs-aba') || 'inicio'; } catch (e) { return 'inicio'; } };
  const partidaAtual = () => (aba() === 'replay' && window.rpSt && window.rpSt.k) ? String(window.rpSt.k) : String((window.csAba && window.csAba.partida) || (document.querySelector('#ab-ctl select') || {}).value || '');

  // ---------- barra lateral ----------
  const lat = el('aside', 'hud-lat'); lat.setAttribute('aria-label', 'Navegação');
  lat.append(el('div', 'hud-marca', 'Analisador CS2'));
  const lista = el('nav', 'hud-lista'); lista.setAttribute('aria-label', 'Telas');
  let n = 0;
  for (const [g, its] of ITENS) {
    lista.append(el('div', 'hud-grupo', g));
    for (const [id, nome] of its) {
      n++;
      const b = el('button', 'hud-it'); b.type = 'button'; b.dataset.aba = id;
      b.append(el('span', 'hud-n', String(n).padStart(2, '0')), el('span', null, nome));
      b.onclick = () => { window.abMostrar(id); window.scrollTo(0, 0); };
      lista.append(b);
    }
  }
  lat.append(lista);
  const dg = el('div', 'hud-grupo'); dg.append(el('span', null, 'Demos recentes'));
  const demos = el('div', 'hud-demos');
  lat.append(dg, demos);
  const pe = el('div', 'hud-pe'); lat.append(pe);
  document.body.prepend(lat);

  // ---------- barra superior: demo aberta ----------
  const faixa = cs.querySelector('.topo-faixa');
  const arq = el('span', 'hud-arq'), ok = el('span', 'hud-ok', 'Demo analisada');
  if (faixa) {
    const hdr = faixa.querySelector('header.app-topo');
    if (hdr) hdr.after(arq); else faixa.prepend(arq);
    faixa.append(ok);
    if (hdr) hdr.style.display = 'none';
  }

  // ---------- cabeçalho da partida ----------
  const cab = el('div', 'hud-cab'); cab.hidden = true;
  if (faixa) faixa.after(cab); else cs.prepend(cab);

  function escolhePartida(k) {
    const s = document.querySelector('#ab-ctl select'); if (!s) return;
    s.value = String(k); s.dispatchEvent(new Event('change', { bubbles: true }));
    if (window.csAba) window.csAba.partida = String(k);
    setTimeout(atualiza, 50);
  }

  function atualiza() {
    if (faixa && !faixa.querySelector('.hud-busca')) { const bb = document.querySelector('nav.abas .bk-bt'); if (bb) { const nb = el('button', 'hud-busca', 'Buscar'); nb.type = 'button'; nb.title = 'Buscar (Ctrl+K)'; nb.append(el('kbd', null, 'Ctrl K')); nb.onclick = () => bb.click(); faixa.append(nb); } }
    const a = aba();
    for (const b of lista.querySelectorAll('.hud-it')) { const on = b.dataset.aba === a; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    const P = dash.data('partidas'); if (P.status !== 'ok' || !P.data) return;
    const k = partidaAtual();
    const ps = [...P.data].sort((x, y) => (+y.ts || 0) - (+x.ts || 0) || +y.partida - +x.partida);
    // demos recentes
    demos.replaceChildren();
    for (const p of ps.slice(0, 6)) {
      const [a1, b1] = String(p.placar || '').split('-').map(Number);
      const res = a1 > b1 ? 'v' : a1 < b1 ? 'd' : 'e';
      const b = el('button', 'hud-demo' + (String(p.partida) === k ? ' on' : '')); b.type = 'button';
      b.setAttribute('aria-label', `${p.mapa} ${p.placar} ${p.resultado || ''}, ${p.data || ''}`);
      b.append(el('b', null, p.mapa), el('span', 'hud-pl ' + res, p.placar), el('small', null, `${p.data || ''} · ${p.modo || 'partida'}`));
      b.onclick = () => { escolhePartida(p.partida); if (!DA_PARTIDA.has(aba())) window.abMostrar('debrief'); };
      demos.append(b);
    }
    if (ps.length > 6) { const t = el('button', 'hud-todas', `todas as ${ps.length} partidas ›`); t.type = 'button'; t.onclick = () => { const s = document.querySelector('#ab-ctl select'); const f = document.querySelector('.topo-faixa #ab-ctl'); if (f) { f.style.setProperty('display', 'flex', 'important'); f.hidden = false; } if (s) s.focus(); }; demos.append(t); }
    // rodapé: jogador
    const Pl = dash.data('placar'); const eu = Pl.status === 'ok' && Pl.data ? Pl.data.find((x) => x.eu === true || String(x.eu) === 'true') : null;
    pe.replaceChildren();
    if (eu) { const nm = String(eu.nome || '?'); pe.append(el('span', 'hud-av', nm.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?')); const t = el('div'); t.append(el('b', null, nm), el('small', null, `${P.data.length} partidas analisadas`)); pe.append(t); }
    const cfg = el('button', 'hud-cfg' + (a === 'config' ? ' on' : ''), '⚙'); cfg.type = 'button'; cfg.title = 'Configurações'; cfg.setAttribute('aria-label', 'Configurações'); cfg.onclick = () => window.abMostrar('config'); pe.append(cfg);
    // partida aberta
    const p = P.data.find((x) => String(x.partida) === k);
    arq.textContent = ''; // o nome do arquivo .dem não ajuda a ler nada; mapa e placar já estão no cabeçalho
    ok.hidden = !p;
    cab.hidden = !p || !DA_PARTIDA.has(a) || a === 'replay'; // o replay já mostra mapa, placar e round na própria barra
    if (!p) return;
    const R = dash.data('rounds_busca');
    const rs = R.status === 'ok' && R.data ? R.data.filter((x) => String(x.partida) === k) : [];
    const r1 = rs.find((x) => +x.r === 1); const ladoIni = r1 ? r1.lado : '';
    const h1 = rs.filter((x) => +x.r <= 12); const g1 = h1.filter((x) => x.ganhou === true || String(x.ganhou) === 'true').length;
    const [s1, s2] = String(p.placar || '').split('-').map(Number);
    const res = s1 > s2 ? ['VITÓRIA', ''] : s1 < s2 ? ['DERROTA', 'd'] : ['EMPATE', 'e'];
    const meuCT = ladoIni === 'CT';
    const sig = (nm) => String(nm || '').replace(/[^A-Za-zÀ-ú0-9 ]/g, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase() || '—';
    cab.replaceChildren();
    const t1 = el('div', 'hud-time');
    const n1 = el('div', 'hud-nome'); n1.append(el('b', null, p.foco || 'Seu time'), el('small', null, `${ladoIni ? 'começou ' + ladoIni + ' · ' : ''}seu time`));
    t1.append(el('span', 'hud-tag ' + (meuCT ? 'ct' : 'tr'), sig(p.foco || 'Seu time')), n1, el('span', 'hud-res ' + res[1], res[0]));
    const mid = el('div', 'hud-placar'); const sc = el('div', 'hud-sc');
    sc.append(el('span', meuCT ? 'c-ct' : 'c-tr', String(s1)), el('i'), el('span', meuCT ? 'c-tr' : 'c-ct', String(s2)));
    mid.append(sc, el('small', null, `${p.mapa} · 1º tempo ${h1.length ? `${g1}-${h1.length - g1}` : '—'} · ${p.data || ''}`));
    const t2 = el('div', 'hud-time dir');
    const n2 = el('div', 'hud-nome'); n2.append(el('b', null, p.adv || 'Adversários'), el('small', null, ladoIni ? `começou ${meuCT ? 'TR' : 'CT'}` : 'adversários'));
    t2.append(n2, el('span', 'hud-tag ' + (meuCT ? 'tr' : 'ct'), sig(p.adv || 'Adversários')));
    cab.append(t1, mid, t2);
  }
  // acompanha troca de tela e de partida
  const orig = window.abMostrar;
  window.abMostrar = function () { const r = orig.apply(this, arguments); setTimeout(atualiza, 20); return r; };
  document.addEventListener('change', (ev) => { if (ev.target.closest('#ab-ctl')) setTimeout(atualiza, 50); });
  // os dados chegam aos poucos: atualiza até as partidas e os rounds estarem carregados
  let tent = 0; const it = setInterval(() => { atualiza(); tent++; const P = dash.data('partidas'), R = dash.data('rounds_busca'); if ((P.status === 'ok' && R.status === 'ok') || tent > 40) clearInterval(it); }, 500);
  // no replay a partida pode mudar pela lista do próprio replay
  let ultK = ''; setInterval(() => { const k = aba() + ':' + partidaAtual(); if (k !== ultK) { ultK = k; atualiza(); } }, 800);
  // a barra superior tem altura fixa (--topo em recon.css); o replay e os elementos fixos usam essa variável

  // ---------- Replay: ferramentas organizadas em dois menus ao lado de Camadas/Foco ----------
  // "Estudar" (O que você faria?, Ver a dupla, Comparar lances) e "Ferramentas" (neblina, gravar vídeo,
  // salvar acerto, atalhos). A barra sobre o mapa e a linha de atalhos somem; o mapa ganha a altura delas.
  function menu(rot, cls) {
    const d = el('details', 'hud-menu ' + cls); const sm = el('summary', 'rp15-pill', rot); const pn = el('div', 'hud-menu-p');
    d.append(sm, pn);
    d.addEventListener('click', (ev) => { if (ev.target.closest('.hud-menu-p button')) setTimeout(() => { d.open = false; }, 0); });
    return d;
  }
  document.addEventListener('click', (ev) => { document.querySelectorAll('.hud-menu[open]').forEach((d) => { if (!d.contains(ev.target)) d.open = false; }); });
  function itemFer(txt, dica, fn) { const b = el('button', 'hud-mi', txt); b.type = 'button'; b.title = dica; b.onclick = fn; return b; }
  function arrumaReplay() {
    document.querySelectorAll('.rp2.rp15').forEach((rp) => {
      const fer = rp.querySelector('.rp15-fer'); if (!fer) return;
      let est = fer.querySelector('.hud-menu.est'), fe = fer.querySelector('.hud-menu.fer');
      if (!est) { est = menu('Estudar', 'est'); fer.prepend(est); }
      if (!fe) {
        fe = menu('Ferramentas', 'fer'); fer.append(fe);
        const pn = fe.querySelector('.hud-menu-p');
        pn.append(
          itemFer('Neblina de guerra', 'Mostra só os inimigos que o seu time via (tecla N)', () => window.csNeblina && window.csNeblina()),
          itemFer('Gravar vídeo deste trecho', 'Grava um vídeo curto do trecho atual do replay', () => window.csGravarLance && window.csGravarLance()),
          itemFer('Salvar acerto sem kill', 'Guarda este momento como uma boa jogada que não terminou em eliminação', () => window.csAcertoSemKill && window.csAcertoSemKill()),
          itemFer('Salvar lance', 'Guarda este instante na lista de lances salvos', () => { const x = rp.querySelector('.rp3-opts .ls-bt'); if (x) x.click(); }),
          itemFer('Atalhos do teclado', 'Espaço toca/pausa · ← → 5 s · ↑ ↓ round · 1 a 6 velocidade · F tela cheia', () => window.csAjudaAtalhos && window.csAjudaAtalhos()));
      }
      // ordem: ações (Estudar, Ferramentas) | visão (Camadas, Foco, Tela cheia)
      const cam = [...fer.children].find((b) => b.matches('button.rp15-pill') && !b.classList.contains('rp15-focobt'));
      const foco = fer.querySelector('.rp15-focobt');
      let tc = fer.querySelector('.hud-tela');
      if (!tc) { tc = el('button', 'rp15-pill hud-tela', '⛶'); tc.type = 'button'; tc.title = 'Tela cheia (F)'; tc.setAttribute('aria-label', 'Tela cheia'); tc.onclick = () => { const x = rp.querySelector('.rp2-full-bt'); if (x) x.click(); }; }
      let sep = fer.querySelector('.hud-sep'); if (!sep) sep = el('span', 'hud-sep');
      const ordem = [est, fe, sep, cam, foco, tc].filter(Boolean);
      if (ordem.some((n, i) => fer.children[i] !== n)) fer.append(...ordem);
      const cheia = rp.classList.contains('rp2-full'); tc.title = cheia ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'; tc.setAttribute('aria-pressed', String(cheia));
      // "pausar antes de morrer" muda a reprodução: vai para perto do play, como um interruptor
      const orig = [...rp.querySelectorAll('.rp3-opts label')].find((l) => /pausar antes de morrer/i.test(l.textContent));
      const bot = rp.querySelector('.rx13') || rp.querySelector('.rp2-bot');
      if (orig && bot) {
        const oi = orig.querySelector('input');
        let pz = bot.querySelector('.hud-pausa');
        if (!pz) {
          pz = el('label', 'hud-pausa'); const ci = el('input'); ci.type = 'checkbox'; pz.append(ci, el('span', null, 'Pausar antes de morrer'));
          pz.title = 'O replay para um pouco antes de você morrer, para você pensar no que faria';
          ci.onchange = () => { const o2 = [...rp.querySelectorAll('.rp3-opts label')].find((l) => /pausar antes de morrer/i.test(l.textContent)); const i2 = o2 && o2.querySelector('input'); if (i2 && i2.checked !== ci.checked) i2.click(); };
          bot.append(pz);
        }
        const ci = pz.querySelector('input'); if (oi && document.activeElement !== ci) ci.checked = oi.checked;
        orig.style.display = 'none'; // fica só perto do play
      }
      // "Voltar para …" (replay aberto a partir de outra tela): botão pequeno no começo do cabeçalho
      const head = rp.querySelector('.rp15-head');
      const vb = document.querySelector('#replay .rp5-volta:not([hidden]) .rp5-btv');
      let hv = head && head.querySelector('.hud-volta');
      if (head && !hv) { hv = el('button', 'hud-volta'); hv.type = 'button'; hv.onclick = () => { const x = document.querySelector('#replay .rp5-volta .rp5-btv'); if (x) x.click(); }; head.prepend(hv); }
      if (hv) { hv.hidden = !vb; if (vb) { hv.textContent = vb.textContent; hv.title = vb.title || ''; } }
      // neblina: marca no menu quando está ligada
      const nb = fe.querySelector('.hud-mi'); if (nb) nb.classList.toggle('on', !!rp.querySelector('.neb-av'));
      // botões do "Estudar este lance" vão para o menu (continuam os mesmos, com as mesmas ações)
      const barra = rp.querySelector('.rp16-acoes'); const pe = est.querySelector('.hud-menu-p');
      if (barra) {
        barra.querySelectorAll('button.rp16-ab').forEach((b) => {
          if (b.firstChild && b.firstChild.nodeType === 3) b.firstChild.remove(); // tira o emoji
          const t = b.querySelector('.rp16-abt'); if (t && /O que você faria/.test(t.textContent)) { t.textContent = 'Treinar decisão (o que você faria?)'; }
          b.classList.add('hud-mi'); pe.append(b);
        });
        // o aviso da neblina, que morava nessa barra, fica no canto do mapa
        const av = barra.querySelector('.neb-av'); if (av) rp.querySelector('.rp2-map')?.append(av);
      }
      est.hidden = !pe.children.length;
    });
  }
  setInterval(arrumaReplay, 600);
})();
