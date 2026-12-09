// onda 14: playlists com nome livre (lances de várias partidas, tocadas em sequência no replay)
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const carrega = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const LS = 'cs-playlists-v1';
  const lista = () => carrega(LS, []);
  const grava = (L) => { salva(LS, L); try { dash.draw('pl14-lista'); } catch (e) { /* */ } };
  const rel = (k, r, t) => (window.csRelogio ? window.csRelogio(k, r, t).txt : `${t.toFixed(1)} s`);
  const PL = { tocando: null, i: 0, aberta: null, apagar: null };

  // ---------- escolher a playlist ao adicionar ----------
  function adiciona(item) {
    const velho = document.querySelector('.pl14-pick'); if (velho) velho.remove();
    const d = el('div', 'pl14-pick'); d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Adicionar à playlist');
    d.append(el('b', null, 'Adicionar à playlist'), el('div', 'pl14-s', item.rot || `#${item.k} R${item.r} · ${rel(item.k, item.r, item.t)}`));
    const L = lista();
    const sel = el('select', 'dash-select'); sel.setAttribute('aria-label', 'Playlist');
    L.forEach((p) => sel.append(new Option(`${p.nome} (${p.itens.length})`, p.id)));
    sel.append(new Option('+ Nova playlist…', '__nova__'));
    const nome = el('input', 'ls-nota'); nome.placeholder = 'Nome da nova playlist (ex.: Entradas sem troca)'; nome.setAttribute('aria-label', 'Nome da nova playlist');
    const mostra = () => { nome.hidden = sel.value !== '__nova__'; if (!nome.hidden) nome.focus(); };
    sel.onchange = mostra; if (!L.length) sel.value = '__nova__';
    const ok = el('button', 'qz-next', 'Adicionar'), no = el('button', 'rp2-btn', 'Cancelar');
    const msg = el('div', 'pl14-s');
    ok.onclick = () => {
      const L2 = lista(); let p;
      if (sel.value === '__nova__') { const n = nome.value.trim(); if (!n) { msg.textContent = 'Dê um nome à playlist.'; nome.focus(); return; } p = { id: 'P' + Date.now(), nome: n, itens: [], em: new Date().toISOString() }; L2.unshift(p); }
      else p = L2.find((x) => x.id === sel.value);
      if (!p) return;
      if (p.itens.some((x) => x.k === item.k && x.r === item.r && Math.abs(x.t - item.t) < 0.5)) { msg.textContent = 'Este lance já está nessa playlist.'; return; }
      p.itens.push(Object.assign({ em: new Date().toISOString() }, item)); grava(L2);
      msg.textContent = `Adicionado a "${p.nome}" (${p.itens.length}).`; setTimeout(() => d.remove(), 900);
    };
    no.onclick = () => d.remove();
    nome.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); if (e.key === 'Escape') d.remove(); });
    const bts = el('div', 'pl14-bts'); bts.append(ok, no);
    d.append(sel, nome, bts, msg); (document.querySelector('.cs') || document.body).append(d); mostra(); sel.focus();
  }
  window.csPlaylist = { adiciona, lista };

  // ---------- botões "+ Playlist" nos cartões de lance e no replay ----------
  function noCartao(c) {
    if (c.querySelector('.pl14-add')) return;
    const UI = window.csLanceUI; const l = UI && UI.lancePorId && UI.lancePorId(c.dataset.id); if (!l) return;
    const alvo = c.querySelector('.lc-bts') || c.querySelector('.lc11-abas'); if (!alvo) return;
    const b = el('button', 'db-mc-ver pl14-add', '+ Playlist');
    b.onclick = () => adiciona({ k: +l.partida, r: +l.r, t: Math.max(0, +l.t0 - 3), mapa: l.mapa || l.radar, rot: `#${l.partida} R${l.r} · ${UI.tituloLance ? UI.tituloLance(l) : (l.coach_tit || 'lance')}`, lance: l.id });
    alvo.append(b);
  }
  new MutationObserver(() => { document.querySelectorAll('.lc-card').forEach(noCartao); }).observe(document.querySelector('.cs') || document.body, { childList: true, subtree: true });
  const antRender = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (antRender) antRender(st, o, T);
    try {
      const w = st.root && st.root.querySelector('.rx13');
      if (w && !w.querySelector('.pl14-agora')) {
        const b = el('button', 'rp2-btn pl14-agora', '+ Playlist'); b.title = 'Adicionar este instante à playlist';
        b.onclick = () => { const s = window.rpSt; adiciona({ k: +s.k, r: +s.r, t: Math.max(0, +s.t - 3), rot: `#${s.k} R${s.r} · ${rel(+s.k, +s.r, +s.t)}` }); };
        w.insertBefore(b, w.querySelector('.rx13-n'));
      }
      barra(st);
    } catch (e) { /* */ }
  };

  // ---------- tocar uma playlist ----------
  function toca(p, i) {
    PL.tocando = p.id; PL.i = Math.max(0, Math.min(i, p.itens.length - 1));
    const it = p.itens[PL.i]; if (!it) return;
    if (typeof it.k === 'string') { const prox = p.itens.findIndex((x, j) => j > PL.i && typeof x.k !== 'string'); if (prox > 0) return toca(p, prox); return; } // lance de backup cuja partida ainda não está neste PC
    window.abMostrar('replay');
    window.rpIrPara(+it.r, +it.t, +it.k, false);
    const sec = document.getElementById('replay'); if (sec) sec.scrollIntoView({ block: 'start' });
    const st = window.rpSt; if (st) barra(st);
  }
  function barra(st) {
    const sec = document.getElementById('replay'); if (!sec) return;
    let b = sec.querySelector('.pl14-barra');
    const p = PL.tocando && lista().find((x) => x.id === PL.tocando);
    if (!p) { if (b) b.remove(); return; }
    if (!b) { b = el('div', 'pl14-barra'); b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Playlist em reprodução'); const alvo = sec.querySelector('[data-draw="replay"]'); if (alvo) alvo.before(b); else sec.append(b); }
    const chave = `${p.id}|${PL.i}|${p.itens.length}`; if (b.dataset.k === chave) return; b.dataset.k = chave;
    b.replaceChildren();
    const it = p.itens[PL.i];
    const tx = el('div', 'pl14-bt'); tx.append(el('b', null, `▶ ${p.nome} · ${PL.i + 1} de ${p.itens.length}`), el('span', 'pl14-s', it ? (it.rot || `#${it.k} R${it.r}`) + (it.nota ? ` — ${it.nota}` : '') : ''));
    const ant = el('button', 'rp2-btn', '◀ Anterior'); ant.disabled = PL.i === 0; ant.onclick = () => toca(p, PL.i - 1);
    const rep = el('button', 'rp2-btn', '↺ Repetir'); rep.onclick = () => toca(p, PL.i);
    const prx = el('button', 'qz-next', PL.i + 1 < p.itens.length ? 'Próximo ▶' : 'Fim da playlist'); prx.disabled = PL.i + 1 >= p.itens.length; prx.onclick = () => toca(p, PL.i + 1);
    const sai = el('button', 'rvoltar', 'parar'); sai.onclick = () => { PL.tocando = null; b.remove(); };
    b.append(tx, ant, rep, prx, sai);
  }

  // ---------- seção: minhas playlists ----------
  dash.draw('pl14-lista', (box) => {
    box.replaceChildren();
    const L = lista();
    const nova = el('div', 'pl14-nova');
    const inp = el('input', 'ls-nota'); inp.placeholder = 'Nova playlist (ex.: Entradas sem troca, Flashes para o B)'; inp.setAttribute('aria-label', 'Nome da nova playlist');
    const cria = el('button', 'db-mc-ver', 'Criar'); cria.onclick = () => { const n = inp.value.trim(); if (!n) { inp.focus(); return; } const L2 = lista(); L2.unshift({ id: 'P' + Date.now(), nome: n, itens: [], em: new Date().toISOString() }); grava(L2); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') cria.click(); });
    nova.append(inp, cria); box.append(nova);
    if (!L.length) { box.append(el('p', 'note', 'Nenhuma playlist ainda. Use "+ Playlist" num cartão de lance, no treino de decisões ou no replay ("+ Playlist (este instante)"); os lances podem ser de partidas diferentes.')); return; }
    for (const p of L) {
      const w = el('div', 'pl14-p' + (PL.aberta === p.id ? ' on' : ''));
      const h = el('div', 'pl14-h');
      const ab = el('button', 'pl14-nome', `${PL.aberta === p.id ? '▾' : '▸'} ${p.nome}`); ab.setAttribute('aria-expanded', String(PL.aberta === p.id)); ab.onclick = () => { PL.aberta = PL.aberta === p.id ? null : p.id; dash.draw('pl14-lista'); };
      const mapas = [...new Set(p.itens.map((x) => x.mapa).filter(Boolean))];
      h.append(ab, el('span', 'pl14-s', `${p.itens.length} lance${p.itens.length === 1 ? '' : 's'}${mapas.length ? ' · ' + mapas.join(', ') : ''}`));
      const tc = el('button', 'qz-next', '▶ Tocar'); tc.disabled = !p.itens.length; tc.onclick = () => toca(p, 0);
      h.append(tc); w.append(h);
      if (PL.aberta === p.id) {
        const ed = el('div', 'pl14-nova');
        const ren = el('input', 'ls-nota'); ren.value = p.nome; ren.setAttribute('aria-label', 'Nome da playlist');
        const okr = el('button', 'db-mc-ver', 'Renomear'); okr.onclick = () => { const L2 = lista(); const q = L2.find((x) => x.id === p.id); if (q && ren.value.trim()) { q.nome = ren.value.trim(); grava(L2); } };
        const del = el('button', 'db-mc-ver', PL.apagar === p.id ? 'Confirmar: apagar a playlist' : 'Apagar playlist');
        del.onclick = () => { if (PL.apagar !== p.id) { PL.apagar = p.id; dash.draw('pl14-lista'); return; } PL.apagar = null; grava(lista().filter((x) => x.id !== p.id)); };
        ed.append(ren, okr, del); w.append(ed);
        const ul = el('div', 'so-lista');
        p.itens.forEach((it, i) => {
          const r = el('div', 'so-it pl14-it');
          const ag = window.csPartidaAguardando && window.csPartidaAguardando(it.k);
          r.append(el('span', 'so-sw', String(i + 1)), el('span', 'so-tx', ag ? `${it.rot || `R${it.r}`} · ⏳ Aguardando demo: ${ag}` : `${it.rot || `#${it.k} R${it.r}`} · ${rel(it.k, it.r, it.t + 3)}`));
          const mv = (d) => { const L2 = lista(); const q = L2.find((x) => x.id === p.id); const j = i + d; if (!q || j < 0 || j >= q.itens.length) return; [q.itens[i], q.itens[j]] = [q.itens[j], q.itens[i]]; grava(L2); };
          const up = el('button', 'db-mc-ver', '↑'); up.setAttribute('aria-label', 'Subir'); up.disabled = i === 0; up.onclick = () => mv(-1);
          const dn = el('button', 'db-mc-ver', '↓'); dn.setAttribute('aria-label', 'Descer'); dn.disabled = i === p.itens.length - 1; dn.onclick = () => mv(1);
          const pl = el('button', 'db-mc-ver', '▸'); pl.setAttribute('aria-label', 'Tocar a partir daqui'); pl.onclick = () => toca(p, i);
          const rm = el('button', 'db-mc-ver', '✕'); rm.setAttribute('aria-label', 'Tirar da playlist'); rm.onclick = () => { const L2 = lista(); const q = L2.find((x) => x.id === p.id); if (q) { q.itens.splice(i, 1); grava(L2); } };
          r.append(up, dn, pl, rm); ul.append(r);
        });
        if (!p.itens.length) ul.append(el('p', 'note', 'Vazia.'));
        w.append(ul);
      }
      box.append(w);
    }
    box.append(el('p', 'note', 'As playlists ficam salvas neste aparelho. Cada lance começa 3 s antes do momento salvo; a barra acima do replay passa para o próximo.'));
  });
})();
