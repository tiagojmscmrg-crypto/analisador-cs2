/* Animação de carregamento (o neurônio do ícone) em todo lugar que o programa espera algo:
   - abertura: tela com o ícone animado até as partidas carregarem;
   - textos de espera ("Carregando…", "Analisando 2 de 5", "Procurando demos…", "Aguardando demo", "Baixando…"):
     ganham o neurônio animado ao lado, sem mudar o texto nem a lógica de quem os escreve. */
(function () {
  'use strict';
  // ---------- abertura ----------
  const boot = document.getElementById('cs-boot');
  const t0 = Date.now();
  function tiraBoot() {
    if (!boot || boot.dataset.saindo) return;
    boot.dataset.saindo = '1';
    const espera = Math.max(0, 500 - (Date.now() - t0)); // evita piscar quando carrega rápido
    setTimeout(() => { boot.classList.add('sai'); setTimeout(() => boot.remove(), 350); }, espera);
  }
  if (boot) {
    const it = setInterval(() => {
      let P = null; try { P = window.dash && window.dash.data('partidas'); } catch (e) { P = null; }
      if ((P && (P.status === 'ok' || P.status === 'erro' || P.status === 'error')) || Date.now() - t0 > 20000) { clearInterval(it); tiraBoot(); }
    }, 150);
  }

  // ---------- textos de espera ----------
  const ESPERA = /^(⏳\s*)?(carregando|analisando|procurando|aguardando|baixando|atualizando|preparando|lendo)\b/i;
  const RETICENCIAS = /(…|\.\.\.)\s*$/;
  function eEspera(t) {
    t = (t || '').trim();
    if (!t || t.length > 90) return false;
    if (/^⏳\s*(Analisando|Procurando)/.test(t)) return true; // selo da análise: "Analisando 2 de 5"
    if (/:\s*carregando\b/i.test(t) && RETICENCIAS.test(t)) return true; // "FACEIT: carregando as suas partidas…"
    return ESPERA.test(t) && RETICENCIAS.test(t);
  }
  function marca(e) {
    if (!(e instanceof Element) || e.closest('svg') || e.closest('#cs-boot')) return;
    if (e.childElementCount !== 0) { e.classList.remove('cs-carr', 'cs-carr-g'); return; } // o conteúdo chegou
    const t = e.textContent;
    const sim = eEspera(t);
    if (sim && !e.classList.contains('cs-carr')) {
      if (/^⏳\s*/.test(t)) e.textContent = t.replace(/^⏳\s*/, ''); // o neurônio substitui a ampulheta
      e.classList.add('cs-carr');
      // texto sozinho ocupando um painel inteiro: animação maior e centralizada
      const pai = e.parentElement;
      if (pai && pai.childElementCount === 1 && pai.getBoundingClientRect().height > 120) e.classList.add('cs-carr-g');
    } else if (!sim && e.classList.contains('cs-carr')) {
      e.classList.remove('cs-carr', 'cs-carr-g');
    }
  }
  function varre(raiz) {
    if (!(raiz instanceof Element)) return;
    marca(raiz);
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) if (n.childElementCount === 0) marca(n);
  }
  let fila = new Set(), agendado = false;
  function processa() { agendado = false; const f = fila; fila = new Set(); f.forEach(varre); }
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'characterData') { if (m.target.parentElement) fila.add(m.target.parentElement); }
      else {
        m.addedNodes.forEach((n) => { if (n.nodeType === 1) fila.add(n); else if (n.parentElement) fila.add(n.parentElement); });
        if (m.target.nodeType === 1 && (m.target.childElementCount === 0 || m.target.classList.contains('cs-carr'))) fila.add(m.target);
      }
    }
    if (!agendado && fila.size) { agendado = true; requestAnimationFrame(processa); }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  varre(document.body);
})();
