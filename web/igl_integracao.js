/* Integração Playbook (IGL) × Execs e táticas × Replay × Academy.
   Uma biblioteca só: as estratégias do time ficam no Playbook da Central estratégica; a aba Execs e táticas mostra essa
   mesma lista (seção "Playbook do time"), e o Replay ganha um bloco para associar o round a uma estratégia, comparar
   plano × execução, criar variação, anotar e salvar o instante como exercício do Academy. */
(function () {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const get = (rota, q) => fetch('/api/igl/' + rota + (q ? '?' + new URLSearchParams(q).toString() : '')).then((r) => r.json());
  const post = (rota, c) => fetch('/api/igl/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c || {}) }).then((r) => r.json());
  const bt = (txt, cls, fn) => { const b = el('button', cls || 'rp15-act2', txt); b.type = 'button'; b.onclick = fn; return b; };
  const pct = (x) => (x == null ? '—' : String(x).replace('.', ',') + '%');
  let cache = null; let cacheEm = 0;
  const playbook = (forca) => { if (!forca && cache && Date.now() - cacheEm < 15000) return Promise.resolve(cache); return get('playbook').then((j) => { cache = j; cacheEm = Date.now(); return j; }); };

  function abrirNoPlaybook(id, k, r) {
    if (window.abMostrar) window.abMostrar('igl');
    setTimeout(() => {
      if (window.IGLCentral) window.IGLCentral.irPara('playbook');
      setTimeout(() => window.IGLPlaybook && window.IGLPlaybook.abrir(id, k, r), 120);
    }, 120);
  }

  // ---------------------------------------------------------------- seção na aba Execs e táticas
  const F = { mapa: '', lado: '' };
  function secao(box) {
    const w = el('div', 'igx'); box.append(w);
    const desenha = (L) => {
      w.replaceChildren();
      w.append(el('p', 'note', 'As estratégias do time são as mesmas do Playbook da Central estratégica (IGL): editar lá muda aqui. Os estudos prontos e o Livro desta aba continuam como estão.'));
      const ctl = el('div', 'ctl');
      const sel = (rot, k, ops) => { const d = el('div', 'fld'); d.append(el('span', 'fld-l', rot)); const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); ops.forEach(([v, t]) => s.append(new Option(t, v))); s.value = F[k]; s.onchange = () => { F[k] = s.value; desenha(L); }; d.append(s); ctl.append(d); };
      sel('Mapa', 'mapa', [['', 'Todos']].concat([...new Set(L.estrategias.map((e) => e.mapa))].sort().map((m) => [m, m])));
      sel('Lado', 'lado', [['', 'TR e CT'], ['TR', 'TR'], ['CT', 'CT']]);
      ctl.append(bt('+ Nova estratégia no Playbook', 'rp15-act', () => abrirNoPlaybook('')));
      w.append(ctl);
      const xs = L.estrategias.filter((e) => (!F.mapa || e.mapa === F.mapa) && (!F.lado || e.lado === F.lado));
      if (!xs.length) { w.append(el('p', 'note', 'Nenhuma estratégia no Playbook com esses filtros. Crie na Central estratégica › Playbook › Biblioteca.')); return; }
      const g = el('div', 'ex-cards');
      xs.forEach((e) => {
        const st = (L.estatisticas || {})[e.id] || {};
        const c = el('div', 'ex-card igx-card');
        c.append(el('span', 'ex-tag', `${e.mapa} · ${e.lado}${e.categoria ? ' · ' + e.categoria : ''}${e.variacao_de ? ' · variação' : ''}`), el('b', null, `${e.codigo ? e.codigo + ' — ' : ''}${e.nome}`));
        if (e.objetivo) c.append(el('span', null, e.objetivo));
        c.append(el('span', 'rp15-nota', st.usos ? `${st.usos} round(s) associado(s) · ${st.vitorias} V · ${st.derrotas} D · ${pct(st.taxa)}${st.ic ? ` (IC ${st.ic.map((v) => String(v).replace('.', ',')).join('–')}%)` : ''}` : 'Nenhum round associado ainda.'));
        const b = el('div', 'rp15-bts');
        b.append(bt('Abrir no Playbook', 'rp15-act', () => abrirNoPlaybook(e.id)), bt('Criar variação', 'rp15-act2', () => post('playbook/duplicar', { id: e.id, variacao: true }).then((j) => { if (j.estrategia) { cache = null; abrirNoPlaybook(j.estrategia.id); } })));
        if (st.rounds && st.rounds.length) { const r0 = st.rounds[st.rounds.length - 1]; b.append(bt(`Replay: #${r0.partida} R${r0.r}`, 'rp15-act2', () => { window.abMostrar('replay'); window.rpIrPara(r0.r, 0, r0.partida, true); })); }
        c.append(b); g.append(c);
      });
      w.append(g);
    };
    w.append(el('p', 'note', 'Carregando o Playbook…'));
    playbook(true).then(desenha).catch(() => { w.replaceChildren(el('p', 'note', 'Não foi possível ler o Playbook.')); });
  }

  // ---------------------------------------------------------------- bloco no Replay
  function blocoReplay(st, s, box) {
    if (!st || st.k == null || s == null || s.r == null) return;
    const w = el('details', 'rp16-bl igx-rp'); w.append(el('summary', null, '🧭 Playbook e Academy (IGL)'));
    const corpo = el('div', 'igx-rpc'); w.append(corpo);
    w.addEventListener('toggle', () => { if (w.open && !corpo.childNodes.length) conteudo(corpo, +st.k, +s.r, +(s.t || 0)); });
    box.append(w);
  }
  // aba "IGL" no painel do Replay: sempre o round e o instante atuais
  function abaReplay(pane, st) {
    pane.classList.add('igx-aba');
    const topo = el('div', 'rp15-bts'); const corpo = el('div', 'igx-rpc');
    const atual = () => window.rpSt || st;
    const desenha = () => { const S = atual(); if (!S || S.k == null || S.r == null) { corpo.replaceChildren(el('p', 'rp15-nota', 'Abra uma partida no Replay.')); return; } conteudo(corpo, +S.k, +S.r, +(S.t || 0)); };
    topo.append(bt('↻ Usar o round e o instante atuais', 'rp15-act2', desenha));
    pane.append(el('p', 'rp15-nota', 'Estudo da demo com o Playbook da Central estratégica: associe o round a uma estratégia, compare plano × execução, crie variação, anote e salve o instante como exercício do Academy.'), topo, corpo);
    new MutationObserver(() => { if (!pane.hidden) desenha(); }).observe(pane, { attributes: true, attributeFilter: ['hidden'] });
    if (!pane.hidden) desenha();
  }
  function conteudo(corpo, k, r, t) {
    monta();
    function monta() {
      corpo.replaceChildren(el('p', 'rp15-nota', 'Carregando…'));
      playbook().then((L) => {
        corpo.replaceChildren();
        const a = (L.associacoes || {})[`${k}:${r}`] || {};
        const P = (window.dash && dash.data('partidas').status === 'ok' ? dash.data('partidas').data : []).find((p) => +p.partida === k) || {};
        const opts = L.estrategias.filter((e) => !P.mapa || e.mapa === P.mapa);
        const s1 = el('select', 'dash-select'); s1.setAttribute('aria-label', 'Estratégia deste round'); s1.append(new Option('Sem estratégia associada', ''));
        opts.forEach((e) => s1.append(new Option(`${e.codigo ? e.codigo + ' · ' : ''}${e.nome} (${e.lado})`, e.id))); s1.value = a.estrategia || '';
        const nota = el('input', 'td-in1'); nota.placeholder = 'Nota sobre a execução deste round'; nota.value = a.nota || '';
        const ok = el('span', 'rp15-nota');
        const salvar = () => post('playbook/associar', { partida: k, r, estrategia: s1.value, nota: nota.value }).then(() => { cache = null; ok.textContent = s1.value ? 'Round associado à estratégia.' : 'Associação removida.'; monta(); });
        const lin1 = el('div', 'rp15-bts'); lin1.append(s1, bt('Salvar', 'rp15-act', salvar));
        corpo.append(el('b', null, `Round ${r} da partida #${k}`), lin1, nota, ok);
        const e = L.estrategias.find((x) => x.id === (a.estrategia || ''));
        if (e) {
          const stt = (L.estatisticas || {})[e.id] || {};
          corpo.append(el('p', 'rp15-nota', `Histórico de ${e.nome}: ${stt.usos || 0} round(s) · ${stt.vitorias || 0} V · ${stt.derrotas || 0} D · ${pct(stt.taxa)}${stt.usos && stt.usos < 8 ? ' · amostra pequena' : ''}`));
          const b = el('div', 'rp15-bts');
          b.append(bt('Abrir a estratégia', 'rp15-act2', () => abrirNoPlaybook(e.id)), bt('Plano × execução deste round', 'rp15-act', () => abrirNoPlaybook(e.id, k, r)),
            bt('Criar variação', 'rp15-act2', () => post('playbook/duplicar', { id: e.id, variacao: true }).then((j) => { if (j.estrategia) { cache = null; abrirNoPlaybook(j.estrategia.id); } })));
          corpo.append(b);
        }
        const ex = el('div', 'rp15-bts'); const okx = el('span', 'rp15-nota');
        ex.append(bt(`Salvar este instante (relógio ${Math.floor(Math.max(0, Math.round(115 - t)) / 60)}:${String(Math.max(0, Math.round(115 - t)) % 60).padStart(2, '0')}) como exercício do Academy`, 'rp15-act2', () => post('academy2/de_replay', { partida: k, r, t, estrategia: s1.value }).then((j) => { okx.textContent = j.erro ? j.erro : j.aviso; })));
        corpo.append(ex, okx);
      });
    }
  }
  window.rp15Extras = (window.rp15Extras || []).concat([blocoReplay]);
  window.rp15Abas = (window.rp15Abas || []).filter((a) => a.k !== 'igl').concat([{ k: 'igl', t: 'IGL', monta: abaReplay }]);
  window.IGLExecs = { secao, abrirNoPlaybook };
})();
