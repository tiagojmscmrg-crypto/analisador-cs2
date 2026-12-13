/* Componentes visuais compartilhados de jogador (Replay 2D, Academy, Playbook e próximas áreas).
   Usam os ícones vetoriais do Replay (rpIcone/rpClasse, SVG oficiais do jogo; silhuetas quando ainda não carregaram).
   REGRA: o componente só desenha o que recebe. Ele não busca dados (sem fetch, sem tabelas globais, sem estado do
   Replay). Quem chama decide o que pode ser mostrado; os perfis abaixo deixam isso explícito e são conferidos por teste. */
(function () {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const temIcones = () => typeof rpIcone === 'function' && typeof rpClasse === 'function';   // eslint-disable-line no-undef
  const ic = (nome, classe, h, cls) => { try { return temIcones() ? rpIcone(nome, classe, h, cls) : null; } catch (e) { return null; } };   // eslint-disable-line no-undef
  const classe = (n) => { try { return temIcones() ? rpClasse(n) : null; } catch (e) { return null; } };   // eslint-disable-line no-undef
  // mesmas classes e ordem do Replay 2D (replay3.js) quando carregado; cópia local só como reserva
  const PRIM = typeof RP_PRIM !== 'undefined' ? RP_PRIM : ['rifle', 'sniper', 'smg', 'shotgun'];   // eslint-disable-line no-undef
  const GRAN = typeof RP_GRAN !== 'undefined' ? RP_GRAN : ['he', 'flash', 'smoke', 'molotov', 'incgrenade', 'decoy'];   // eslint-disable-line no-undef
  const nomeArmaPadrao = (a) => String(a || '').replace(/^weapon_/, '');
  const nomeArma = nomeArmaPadrao;
  const igual = (a, b) => String(a).toLowerCase().replace(/[^a-z0-9]/g, '') === String(b).toLowerCase().replace(/[^a-z0-9]/g, '');

  /* Perfis de uso: o que cada tela pode mostrar. `equip` = arma/proteção/utilitárias; `vidaAdv` = vida do adversário;
     `posAdv` = posição real do adversário; `compacto` = cartão de uma linha. */
  const PERFIS = {
    replay: { equip: true, vidaAdv: true, posAdv: true, compacto: false, desc: 'Replay completo: tudo o que a demo registrou.' },
    academy_antes: { equip: true, vidaAdv: false, posAdv: false, compacto: false, desc: 'Academy antes da resposta: seu time completo; do adversário só o que o time sabia.' },
    academy_depois: { equip: true, vidaAdv: false, posAdv: false, compacto: false, desc: 'Academy após a resposta (visão do time): igual ao antes; a visão do espectador usa o perfil replay.' },
    playbook: { equip: false, vidaAdv: false, posAdv: false, compacto: true, desc: 'Playbook: posição planejada e função, sem dados de partida.' },
    compacta: { equip: false, vidaAdv: false, posAdv: false, compacto: true, desc: 'Compacta: nome e vida.' },
    mobile: { equip: true, vidaAdv: false, posAdv: false, compacto: true, desc: 'Mobile: uma linha, ícones menores.' },
  };
  const perfil = (o) => PERFIS[(o && o.perfil) || 'academy_antes'] || PERFIS.academy_antes;

  /** Bloco de equipamento (armas com a em mãos acesa, proteção, utilitárias com quantidade, C4, kit).
   * e: {arma, itens[], colete, capacete, c4, kit}
   * o: {prefixo:'csj'|'rp15', nome:fn(arma)→texto, apagadas:bool (armas fora das mãos com opacidade), facaPadrao:bool, h:15}
   * Devolve {armas: span, equip: span|null}. */
  function equipamento(e, o) {
    o = o || {}; const P = o.prefixo || 'csj'; const h = o.h || 15; const nomeArma = o.nome || nomeArmaPadrao;
    const itens = (e.itens || []).slice();
    if (e.arma && o.incluiArma !== false && !itens.some((n) => igual(n, e.arma))) itens.unshift(e.arma);
    const cls = classe(e.arma);
    const ordem = (n) => { const k = classe(n); return PRIM.includes(k) ? 0 : k === 'pistol' ? 1 : k === 'zeus' ? 2 : 9; };
    const armas = [...new Set(itens.filter((n) => ordem(n) < 9))].sort((a, b) => ordem(a) - ordem(b));
    if (!armas.length && o.facaPadrao) armas.push(itens.find((n) => classe(n) === 'knife') || 'knife');
    const at = el('span', P + '-at'); at.title = `Em mãos: ${nomeArma(e.arma)}`;
    for (const n of armas) {
      const on = (e.arma && igual(n, e.arma)) || (classe(n) === 'knife' && cls === 'knife');
      const s = ic(n, classe(n) || 'rifle', h, P + '-ic' + (on ? ' on' : ''));
      if (!s && P !== 'csj') continue;
      const w = el('span', P + '-it' + (on && P === 'csj' ? ' on' : '')); w.title = nomeArma(n) + (on ? ' (em mãos)' : '');
      if (o.apagadas) w.style.opacity = on ? '1' : '.45';
      w.append(s || el('span', P + '-tx', nomeArma(n))); at.append(w);
    }
    if (!at.childElementCount) at.append(el('span', P === 'csj' ? 'csj-tx' : P + '-an', e.arma ? nomeArma(e.arma) : 'faca'));
    const eq = el('span', P + '-eq'); const hh = h - 1;
    const add = (s, titulo, tx) => { if (!s && P !== 'csj') return null; const w = el('span', P + '-it'); w.title = titulo; w.append(s || el('span', P + '-tx', tx)); eq.append(w); return w; };
    if (e.colete) add(ic(e.capacete ? 'assaultsuit' : 'kevlar', e.capacete ? 'capacete' : 'colete', hh, P + '-ic'), e.capacete ? 'Colete e capacete' : 'Colete', e.capacete ? 'C+C' : 'C');
    const gr = new Map();
    for (const n of itens) { const k = classe(n); if (GRAN.includes(k)) gr.set(k, { n, q: ((gr.get(k) || {}).q || 0) + 1 }); }
    for (const k of GRAN) if (gr.has(k)) { const g = gr.get(k); const w = add(ic(g.n, k, hh, P + '-ic' + (k === cls && P !== 'csj' ? ' on' : '')), (P === 'csj' ? nomeArma(g.n) : g.n) + (g.q > 1 ? ` ×${g.q}` : ''), k); if (w && g.q > 1) w.append(el('span', P + '-x', '×' + g.q)); }
    if (e.c4) add(ic('c4_vermelho', 'c4', hh, P + '-ic'), 'Está com a C4', 'C4');
    if (e.kit) add(ic('defuser_azul', 'kit', hh, P + '-ic'), 'Kit de desarme', 'kit');
    if (!gr.size) eq.setAttribute('aria-label', 'Sem granadas');
    return { armas: at, equip: eq.childElementCount ? eq : null, semGranadas: !gr.size };
  }

  /** Cartão de jogador do próprio time.
   * j: {rotulo, voce, vivo, vida, arma, inventario[], colete, capacete, kit, c4}
   * o: {lado:'CT'|'TR', perfil, compacto:bool, semEquip:bool, onClick:fn}
   */
  function aliado(j, o) {
    o = o || {}; const pf = perfil(o);
    const comp = o.compacto != null ? o.compacto : pf.compacto;
    const c = el('div', 'csj ' + (o.lado === 'TR' ? 't' : 'ct') + (j.voce ? ' eu' : '') + (j.vivo ? '' : ' morto') + (comp ? ' compacto' : ''));
    c.setAttribute('role', 'listitem'); c.dataset.perfil = (o && o.perfil) || 'academy_antes';
    const l1 = el('div', 'csj-l1');
    const nm = el('span', 'csj-nm'); nm.append(el('span', 'csj-nmt', j.rotulo)); if (j.voce) nm.append(el('span', 'csj-voce', 'você'));
    const hp = el('span', 'csj-hp', j.vivo ? String(j.vida == null ? '—' : j.vida) : '✕');
    if (j.vivo && j.vida != null && j.vida <= 30) hp.classList.add('baixo');
    l1.append(nm, hp);
    const hb = el('div', 'csj-hb'); const hi = el('i'); hi.style.width = (j.vivo ? Math.max(0, Math.min(100, +j.vida || 0)) : 0) + '%'; hb.append(hi);
    c.append(l1, hb);
    if (!j.vivo) { const l2 = el('div', 'csj-l2'); l2.append(el('span', 'csj-morto', 'Eliminado')); c.append(l2); c.setAttribute('aria-label', `${j.rotulo}: eliminado`); }
    else {
      if (pf.equip && !o.semEquip) {
        const l2 = el('div', 'csj-l2');
        const E = equipamento({ arma: j.arma, itens: j.inventario, colete: j.colete, capacete: j.capacete, c4: j.c4, kit: j.kit }, { prefixo: 'csj', h: comp ? 13 : 15 });
        l2.append(E.armas); if (E.equip) l2.append(E.equip); c.append(l2);
      }
      c.setAttribute('aria-label', `${j.rotulo}${j.voce ? ' (você)' : ''}: ${j.vida} de vida${pf.equip && !o.semEquip ? `, ${j.arma ? nomeArma(j.arma) : 'sem arma'}${j.c4 ? ', com a C4' : ''}${j.kit ? ', com kit' : ''}` : ''}`);
    }
    if (o.onClick) { c.tabIndex = 0; c.onclick = () => o.onClick(j); }
    return c;
  }

  /** Cartão do adversário: só o que o time sabia (visto agora, última posição vista com a idade, sem informação, eliminado).
   * a: {rotulo, vivo, conhecimento, visto_relogio, idade_s} */
  function adversario(a, o) {
    o = o || {};
    const c = el('div', 'csj adv ' + (o.lado === 'TR' ? 't' : 'ct') + (a.vivo ? '' : ' morto') + (a.conhecimento === 'visto agora' ? ' visto' : a.conhecimento === 'última posição vista' ? ' ultima' : ' desc'));
    c.setAttribute('role', 'listitem'); c.dataset.perfil = o.perfil || 'academy_antes';
    const l1 = el('div', 'csj-l1');
    l1.append(el('span', 'csj-nm', a.rotulo));
    const st = !a.vivo ? 'eliminado' : a.conhecimento === 'visto agora' ? 'visto agora' : a.conhecimento === 'última posição vista' ? `visto ${a.visto_relogio || ''} · há ${String(a.idade_s).replace('.', ',')} s`.replace('visto  ·', 'visto ·') : 'sem informação';
    l1.append(el('span', 'csj-st', st));
    c.append(l1);
    c.setAttribute('aria-label', `${a.rotulo}: ${st}`);
    return c;
  }

  /** Adversário com vida (perfil replay / visão do espectador depois da resposta). Recusa outros perfis. */
  function adversarioCompleto(a, o) {
    o = o || {};
    if (!perfil(o).vidaAdv) return adversario(a, o);
    const c = el('div', 'csj adv esp ' + (o.lado === 'TR' ? 't' : 'ct') + (a.vivo ? '' : ' morto'));
    c.setAttribute('role', 'listitem'); c.dataset.perfil = o.perfil;
    const l1 = el('div', 'csj-l1'); l1.append(el('span', 'csj-nm', a.rotulo));
    const hp = el('span', 'csj-hp', a.vivo ? String(a.vida == null ? '—' : a.vida) : '✕'); if (a.vivo && a.vida != null && a.vida <= 30) hp.classList.add('baixo'); l1.append(hp);
    const hb = el('div', 'csj-hb'); const hi = el('i'); hi.style.width = (a.vivo ? Math.max(0, Math.min(100, +a.vida || 0)) : 0) + '%'; hb.append(hi);
    c.append(l1, hb);
    c.setAttribute('aria-label', `${a.rotulo}: ${a.vivo ? a.vida + ' de vida' : 'eliminado'}`);
    return c;
  }

  /** Cartão de função do Playbook (posição planejada, sem dados de partida). f: {slot, funcao, responsabilidade, lugar} */
  function funcao(f, o) {
    o = o || {};
    const c = el('div', 'csj pb compacto ' + (o.lado === 'TR' ? 't' : 'ct')); c.setAttribute('role', 'listitem'); c.dataset.perfil = 'playbook';
    const l1 = el('div', 'csj-l1'); l1.append(el('span', 'csj-nm', `Jogador ${f.slot}${f.funcao ? ' · ' + f.funcao : ''}`)); if (f.lugar) l1.append(el('span', 'csj-st', f.lugar));
    c.append(l1); if (f.responsabilidade) c.append(el('div', 'csj-l2 csj-tx', f.responsabilidade));
    c.setAttribute('aria-label', `Jogador ${f.slot}${f.funcao ? ', ' + f.funcao : ''}${f.lugar ? ', ' + f.lugar : ''}`);
    return c;
  }

  function lista(titulo, itens, fn, o) {
    const w = el('section', 'csj-lista'); w.setAttribute('aria-label', titulo);
    if (titulo) w.append(el('h3', 'csj-tit', titulo));
    const l = el('div', 'csj-itens'); l.setAttribute('role', 'list');
    itens.forEach((x) => l.append(fn(x, o)));
    w.append(l); return w;
  }

  window.CSJogador = { aliado, adversario, adversarioCompleto, funcao, lista, equipamento, nomeArma, PERFIS };
})();
