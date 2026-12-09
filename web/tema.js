// Tema 0.1.31: cabeçalho numa faixa fixa, seletor de partida só nas telas que ele controla,
// faixa de retorno do replay que some ao sair da tela, e altura do topo medida para o replay caber.
(function () {
  const cs = document.querySelector('.cs'); if (!cs) return;
  const hdr = cs.querySelector('header.app-topo'), nav = cs.querySelector('nav.abas'), ctl = document.getElementById('ab-ctl');
  if (hdr && nav) {
    const faixa = document.createElement('div'); faixa.className = 'topo-faixa';
    cs.insertBefore(faixa, hdr);
    const h1 = hdr.querySelector('h1'); if (h1) h1.textContent = 'Analisador CS2';
    faixa.append(hdr, nav);
    if (ctl) faixa.append(ctl);
  }
  // Início: suas partidas na coluna principal, a jogada recomendada ao lado; foco da semana e metas logo abaixo
  const hero = document.getElementById('hero');
  const ini = document.querySelector('.cs section [data-draw="app-inicio"]') && document.querySelector('.cs section [data-draw="app-inicio"]').closest('section');
  let grade = null;
  if (hero && ini) {
    grade = document.createElement('div'); grade.className = 'ini-grade';
    hero.before(grade); grade.append(ini, hero);
    const h2 = ini.querySelector('h2'); if (h2 && h2.textContent.trim() === 'Início') h2.textContent = 'Suas partidas';
  }
  // telas que dependem da partida escolhida
  const DA_PARTIDA = new Set(['debrief', 'placar', 'economia', 'util', 'nota', 'replay', 'mira', 'duelos']);
  const abaAtual = () => { try { return localStorage.getItem('cs-aba') || ''; } catch (e) { return ''; } };
  const mede = () => { const f = cs.querySelector('.topo-faixa'); if (f) document.documentElement.style.setProperty('--topo', Math.round(f.getBoundingClientRect().height) + 'px'); };
  function ajusta() {
    const a = abaAtual();
    if (ctl) ctl.hidden = !DA_PARTIDA.has(a);
    if (grade) grade.hidden = a !== 'inicio';
    // retorno ao cálculo: só no Replay; os dados para voltar ficam guardados
    document.querySelectorAll('.ev-volta-faixa,.ev-volta-w').forEach((b) => b.remove());
    if (a === 'replay' && window.csVolta && window.csEvFaixaVolta) window.csEvFaixaVolta();
    mede();
  }
  const orig = window.abMostrar;
  if (orig) {
    window.abMostrar = function (a) {
      const r = orig.apply(this, arguments);
      try { localStorage.setItem('cs-aba', a); } catch (e) { /* */ }
      ajusta();
      if (a === 'replay') setTimeout(() => { const rp = document.querySelector('#replay .rp2'); if (rp) { const y = rp.getBoundingClientRect().top + window.scrollY - parseInt(getComputedStyle(document.documentElement).getPropertyValue('--topo') || 60, 10) - 8; if (window.scrollY < y - 4 || window.scrollY > y + 4) window.scrollTo({ top: Math.max(0, y) }); } }, 80);
      return r;
    };
  }
  // cliques diretos nas abas e sub-abas também passam por aqui
  document.addEventListener('click', (ev) => { if (ev.target.closest('nav.abas button, .cs-subb')) setTimeout(ajusta, 30); }, true);
  window.addEventListener('resize', mede);
  setTimeout(ajusta, 300);
  // o replay redesenha a seção ao trocar de partida: recoloca a faixa de retorno quando ainda vale
  const ant = window.rpExtraRender;
  let ultK = null;
  window.rpExtraRender = function (st, o, T) {
    if (ant) ant(st, o, T);
    if (st && st.k !== ultK) { ultK = st.k; if (abaAtual() === 'replay') { document.querySelectorAll('.ev-volta-faixa').forEach((b) => b.remove()); if (window.csVolta && window.csEvFaixaVolta) window.csEvFaixaVolta(); } }
  };
})();
