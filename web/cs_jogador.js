/* Componentes visuais compartilhados de jogador (Replay 2D, Academy, Playbook e próximas áreas).
   Usam os ícones vetoriais do Replay (rpIcone/rpClasse, SVG oficiais do jogo; silhuetas quando ainda não carregaram).
   Recebem SÓ os campos que a tela pode mostrar: nada de dados do espectador. No Academy, o servidor já manda os
   rótulos anônimos e, do adversário, apenas o que o time sabia. */
(function () {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const temIcones = () => typeof rpIcone === 'function' && typeof rpClasse === 'function';   // eslint-disable-line no-undef
  const ic = (nome, classe, h, cls) => { try { return temIcones() ? rpIcone(nome, classe, h, cls) : null; } catch (e) { return null; } };   // eslint-disable-line no-undef
  const classe = (n) => { try { return temIcones() ? rpClasse(n) : null; } catch (e) { return null; } };   // eslint-disable-line no-undef
  const PRIM = ['rifle', 'sniper', 'smg', 'shotgun', 'mg'];
  const GRAN = ['smoke', 'flash', 'he', 'molotov', 'incendiary', 'decoy'];
  const nomeArma = (a) => String(a || '').replace(/^weapon_/, '');
  const igual = (a, b) => String(a).toLowerCase().replace(/[^a-z0-9]/g, '') === String(b).toLowerCase().replace(/[^a-z0-9]/g, '');

  /** Cartão de jogador do próprio time.
   * j: {rotulo, voce, vivo, vida, arma, inventario[], colete, capacete, kit, c4}
   * o: {lado:'CT'|'TR', compacto:bool, onClick:fn}
   */
  function aliado(j, o) {
    o = o || {};
    const c = el('div', 'csj ' + (o.lado === 'TR' ? 't' : 'ct') + (j.voce ? ' eu' : '') + (j.vivo ? '' : ' morto'));
    c.setAttribute('role', 'listitem');
    const l1 = el('div', 'csj-l1');
    const nm = el('span', 'csj-nm'); nm.append(el('span', 'csj-nmt', j.rotulo)); if (j.voce) nm.append(el('span', 'csj-voce', 'você'));
    const hp = el('span', 'csj-hp', j.vivo ? String(j.vida == null ? '—' : j.vida) : '✕');
    if (j.vivo && j.vida != null && j.vida <= 30) hp.classList.add('baixo');
    l1.append(nm, hp);
    const hb = el('div', 'csj-hb'); const hi = el('i'); hi.style.width = (j.vivo ? Math.max(0, Math.min(100, +j.vida || 0)) : 0) + '%'; hb.append(hi);
    const l2 = el('div', 'csj-l2');
    if (!j.vivo) { l2.append(el('span', 'csj-morto', 'Eliminado')); c.setAttribute('aria-label', `${j.rotulo}: eliminado`); }
    else {
      const itens = (j.inventario || []).slice();
      if (j.arma && !itens.some((n) => igual(n, j.arma))) itens.unshift(j.arma);
      const ordem = (n) => { const k = classe(n); return PRIM.includes(k) ? 0 : k === 'pistol' ? 1 : k === 'zeus' ? 2 : 9; };
      const armas = [...new Set(itens.filter((n) => ordem(n) < 9))].sort((a, b) => ordem(a) - ordem(b));
      const at = el('span', 'csj-at');
      for (const n of armas) {
        const on = j.arma && igual(n, j.arma);
        const s = ic(n, classe(n) || 'rifle', 15, 'csj-ic' + (on ? ' on' : ''));
        const w = el('span', 'csj-it' + (on ? ' on' : '')); w.title = nomeArma(n) + (on ? ' (em mãos)' : '');
        if (s) w.append(s); else w.append(el('span', 'csj-tx', nomeArma(n)));
        at.append(w);
      }
      if (!armas.length) at.append(el('span', 'csj-tx', j.arma ? nomeArma(j.arma) : 'faca'));
      const eq = el('span', 'csj-eq');
      if (j.colete) { const s = ic(j.capacete ? 'assaultsuit' : 'kevlar', j.capacete ? 'capacete' : 'colete', 14, 'csj-ic'); const w = el('span', 'csj-it'); w.title = j.capacete ? 'Colete e capacete' : 'Colete'; w.append(s || el('span', 'csj-tx', j.capacete ? 'C+C' : 'C')); eq.append(w); }
      const gr = new Map();
      for (const n of itens) { const k = classe(n); if (GRAN.includes(k)) gr.set(k, { n, q: ((gr.get(k) || {}).q || 0) + 1 }); }
      for (const k of GRAN) if (gr.has(k)) { const g = gr.get(k); const s = ic(g.n, k, 14, 'csj-ic'); const w = el('span', 'csj-it'); w.title = nomeArma(g.n) + (g.q > 1 ? ` ×${g.q}` : ''); w.append(s || el('span', 'csj-tx', k)); if (g.q > 1) w.append(el('span', 'csj-x', '×' + g.q)); eq.append(w); }
      if (j.c4) { const s = ic('c4_vermelho', 'c4', 14, 'csj-ic'); const w = el('span', 'csj-it'); w.title = 'Está com a C4'; w.append(s || el('span', 'csj-tx', 'C4')); eq.append(w); }
      if (j.kit) { const s = ic('defuser_azul', 'kit', 14, 'csj-ic'); const w = el('span', 'csj-it'); w.title = 'Kit de desarme'; w.append(s || el('span', 'csj-tx', 'kit')); eq.append(w); }
      l2.append(at); if (eq.childElementCount) l2.append(eq);
      c.setAttribute('aria-label', `${j.rotulo}${j.voce ? ' (você)' : ''}: ${j.vida} de vida, ${j.arma ? nomeArma(j.arma) : 'sem arma'}${j.c4 ? ', com a C4' : ''}${j.kit ? ', com kit' : ''}`);
    }
    c.append(l1, hb, l2);
    if (o.onClick) { c.tabIndex = 0; c.onclick = () => o.onClick(j); }
    return c;
  }

  /** Cartão do adversário: só o que o time sabia (visto agora, última posição vista com a idade, sem informação, eliminado).
   * a: {rotulo, vivo, conhecimento, visto_relogio, idade_s} */
  function adversario(a, o) {
    o = o || {};
    const c = el('div', 'csj adv ' + (o.lado === 'TR' ? 't' : 'ct') + (a.vivo ? '' : ' morto') + (a.conhecimento === 'visto agora' ? ' visto' : a.conhecimento === 'última posição vista' ? ' ultima' : ' desc'));
    c.setAttribute('role', 'listitem');
    const l1 = el('div', 'csj-l1');
    l1.append(el('span', 'csj-nm', a.rotulo));
    const st = !a.vivo ? 'eliminado' : a.conhecimento === 'visto agora' ? 'visto agora' : a.conhecimento === 'última posição vista' ? `visto ${a.visto_relogio} · há ${String(a.idade_s).replace('.', ',')} s` : 'sem informação';
    l1.append(el('span', 'csj-st', st));
    c.append(l1);
    c.setAttribute('aria-label', `${a.rotulo}: ${st}`);
    return c;
  }

  function lista(titulo, itens, fn, o) {
    const w = el('section', 'csj-lista'); w.setAttribute('aria-label', titulo);
    if (titulo) w.append(el('h3', 'csj-tit', titulo));
    const l = el('div', 'csj-itens'); l.setAttribute('role', 'list');
    itens.forEach((x) => l.append(fn(x, o)));
    w.append(l); return w;
  }

  window.CSJogador = { aliado, adversario, lista, nomeArma };
})();
