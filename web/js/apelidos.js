// ===== Nomes das posições: base oficial escondida + apelido visível =====
// Os dados guardam sempre o nome oficial do jogo (inglês, o mesmo do radar do CS2).
// O jogador pode dar um apelido a cada posição; o painel mostra o apelido, mas os arquivos continuam com o nome oficial.
(function () {
  const CHAVE = 'cs_apelidos_v1';
  const ler = () => { try { const o = JSON.parse(localStorage.getItem(CHAVE) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  window.CS_APELIDOS = ler();
  window.CS_CALLOUTS_BASE = window.CS_CALLOUTS_BASE || window.CS_CALLOUTS;
  let VER = 1;
  const base = (rad) => String(rad || '').replace('_lower', '');
  const limpa = (n) => String(n).replace('|', ' ');
  const temAlgum = () => Object.values(window.CS_APELIDOS).some((m) => m && Object.keys(m).length);
  // apelido visível de um nome oficial
  window.csNomeVis = (rad, oficial) => { const m = window.CS_APELIDOS[base(rad)]; const a = m && m[limpa(oficial)]; return a || limpa(oficial); };
  // troca, num texto, os nomes oficiais pelos apelidos (só nomes inteiros)
  const RX = {};
  const rx = (rad) => {
    const b = base(rad); if (RX[b] && RX[b].v === VER) return RX[b].r;
    const m = window.CS_APELIDOS[b] || {};
    const ks = Object.keys(m).filter((k) => m[k] && m[k] !== k).sort((a, c) => c.length - a.length);
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const r = ks.length ? new RegExp('(?<![\\wÀ-ÿ])(' + ks.map(esc).join('|') + ')(?![\\wÀ-ÿ])', 'g') : null;
    RX[b] = { v: VER, r }; return r;
  };
  window.csTextoVis = (rad, s) => { if (typeof s !== 'string' || !rad) return s; const r = rx(rad); if (!r) return s; const m = window.CS_APELIDOS[base(rad)]; return s.replace(r, (x) => m[x] || x); };
  // nomes escritos no radar: copia da base com os apelidos
  const montaCallouts = () => {
    const B = window.CS_CALLOUTS_BASE, out = {};
    for (const k of Object.keys(B)) out[k] = B[k].map(([x, y, n]) => {
      const a = (window.CS_APELIDOS[base(k)] || {})[limpa(n)];
      return [x, y, a ? (a.length > 10 && a.includes(' ') ? a.replace(' ', '|') : a) : n];
    });
    window.CS_CALLOUTS = out;
  };
  montaCallouts();
  // dados: o mapa de cada linha vem do campo radar, do campo mapa ou da partida
  const MK = { Dust2: 'de_dust2', Mirage: 'de_mirage', Inferno: 'de_inferno', Nuke: 'de_nuke', Ancient: 'de_ancient', Anubis: 'de_anubis', Cache: 'de_cache', Vertigo: 'de_vertigo', Overpass: 'de_overpass', Train: 'de_train' };
  const PULA = new Set(['nome', 'jogador', 'nick', 'autor', 'vitima', 'atacante', 'steamid', 'steam_id', 'url', 'id', 'slug', 'foco', 'adv', 'time', 'time_a', 'time_b', 'radar', 'mapa', 'arma', 'camada', 'href', 'src']);
  let orig = null, partRad = null;
  const radDe = (o, herd) => {
    if (o.radar && /^de_/.test(o.radar)) return o.radar;
    if (o.mapa) { if (/^de_/.test(o.mapa)) return o.mapa; if (MK[o.mapa]) return MK[o.mapa]; }
    if (o.partida != null && partRad) { const r = partRad[String(o.partida)]; if (r) return r; }
    return herd;
  };
  const aplica = (v, rad) => {
    if (typeof v === 'string') return rad ? window.csTextoVis(rad, v) : v;
    if (Array.isArray(v)) { if (!v.length || v.every((x) => typeof x === 'number')) return v; return v.map((x) => aplica(x, rad)); }
    if (v && typeof v === 'object') {
      const r = radDe(v, rad), o = {};
      for (const k in v) o[k] = PULA.has(k) ? v[k] : aplica(v[k], r);
      return o;
    }
    return v;
  };
  const cache = new Map();
  const dados = (id) => {
    const r = orig(id);
    if (!r || r.status !== 'ok' || !r.data || !temAlgum()) return r;
    const c = cache.get(id);
    if (c && c.src === r.data && c.v === VER) return c.out;
    if (!partRad && id !== 'partidas') { const p = orig('partidas'); if (p && p.status === 'ok') { partRad = {}; for (const x of p.data) partRad[String(x.partida)] = MK[x.mapa]; } }
    let data; try { data = aplica(r.data, null); } catch (e) { return r; }
    const out = Object.assign({}, r, { data }); cache.set(id, { src: r.data, v: VER, out }); return out;
  };
  try {
    if (window.dash && typeof dash.data === 'function' && !dash.data.__apelidos) {
      orig = dash.data.bind(dash); dados.__apelidos = true;
      try { dash.data = dados; } catch (e) { /* objeto travado */ }
      if (dash.data !== dados) { try { Object.defineProperty(dash, 'data', { value: dados, configurable: true, writable: true }); } catch (e) { /* sem troca */ } }
    }
  } catch (e) { /* sem troca */ }
  window.csApelidosOk = !!(window.dash && dash.data === dados);
  // salvar
  window.csApelidoSet = (rad, oficial, apelido) => {
    const b = base(rad), o = limpa(oficial), a = String(apelido || '').trim();
    const m = window.CS_APELIDOS[b] = window.CS_APELIDOS[b] || {};
    if (!a || a === o) delete m[o]; else m[o] = a;
    if (!Object.keys(m).length) delete window.CS_APELIDOS[b];
    try { localStorage.setItem(CHAVE, JSON.stringify(window.CS_APELIDOS)); } catch (e) { /* sem armazenamento */ }
    VER++; cache.clear(); montaCallouts();
  };
  window.csApelidosTroca = (obj) => {
    window.CS_APELIDOS = obj && typeof obj === 'object' ? obj : {};
    try { localStorage.setItem(CHAVE, JSON.stringify(window.CS_APELIDOS)); } catch (e) { /* sem armazenamento */ }
    VER++; cache.clear(); montaCallouts();
  };
  // sugestões com nomes usados no Brasil (só os de equivalência clara)
  const G = { 'CT Spawn': 'Base CT', 'T Spawn': 'Base TR', 'Bombsite A': 'Bomb A', 'Bombsite B': 'Bomb B', 'Middle': 'Meio', 'Mid': 'Meio' };
  window.CS_SUGESTAO_BR = {
    de_dust2: { ...G, 'Long Doors': 'Casinha', 'Pit': 'Bunker', 'Outside Long': 'Fundo TR', 'Long A': 'Fundo', 'Upper Tunnel': 'Escuro Alto', 'Lower Tunnel': 'Escuro Baixo', 'Tunnel Stairs': 'Escada Escuro', 'Catwalk': 'Varanda', 'A Ramp': 'Rampa', 'Under A': 'Rampa CT', 'Hole': 'Buraco', 'Mid Doors': 'Porta Meio', 'B Doors': 'Porta B', 'T Ramp': 'Rampa TR', 'Short Stairs': 'Escada Varanda', 'Side': 'Altar' },
    de_mirage: { ...G, 'Palace Interior': 'Palácio', 'Shop': 'Mercado', 'Snipers Nest': 'Janela', 'Connector': 'Ligação', 'Truck': 'Van', 'Apartments': 'Tapete', 'Underpass': 'Rato', 'House': 'TV', 'Stairs': 'Escada' },
    de_nuke: { ...G, 'Hut': 'Casinha', 'Lobby': 'Miolo', 'Outside': 'Fora', 'Garage': 'Garagem', 'Locker Room': 'Vestiário', 'Ramp': 'Rampa', 'Vents': 'Duto', 'Trophy': 'Troféu', 'Control': 'Controle', 'Heaven': 'Céu', 'Roof': 'Telhado', 'Observation': 'Vidro', 'Tunnels': 'Túnel' },
    de_inferno: { ...G, 'Apartments': 'Apartamento', 'Arch': 'Arco', 'Library': 'Biblioteca', 'Kitchen': 'Cozinha', 'Bridge': 'Ponte', 'Underpass': 'Rato', 'Second Mid': 'Meio Falso' },
    de_cache: { ...G, 'Checkers': 'Xadrez', 'Vents': 'Duto', 'Fork Lift': 'Empilhadeira', 'Truck': 'Toyota', 'Highway': 'Rua', 'Connector': 'Ligação' },
    de_ancient: { ...G, 'Tunnel': 'Túnel', 'Ramp': 'Rampa B' },
    de_anubis: { ...G, 'Heaven': 'Céu', 'Bridge': 'Ponte' },
  };
  // editor (aparece no radar do Mapa de erros e acertos)
  const STY = {
    'cn-ed': 'margin:10px 0;padding:12px;border:1px solid rgba(255,255,255,.14);border-radius:10px;background:rgba(255,255,255,.03)',
    'cn-h': 'margin-bottom:8px', 'cn-s': 'color:var(--color-fg-muted,#9aa);font-size:12px;margin-top:6px',
    'cn-g': 'display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px 14px',
    'cn-l': 'display:flex;align-items:center;gap:8px;font-size:13px',
    'cn-o': 'flex:0 0 110px;color:var(--color-fg-muted,#9aa);overflow:hidden;text-overflow:ellipsis;white-space:nowrap',
    'cn-i': 'flex:1;min-width:0;padding:4px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.25);color:var(--color-fg,#e8e8e8);font:inherit',
    'cn-ac': 'display:flex;flex-wrap:wrap;gap:6px;margin-top:10px',
    'cn-b': 'padding:5px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:var(--color-fg,#e8e8e8);font:inherit;font-size:12px;cursor:pointer',
    'cn-tx': 'display:flex;flex-direction:column;gap:6px;margin-top:8px;width:100%;font:12px monospace;background:rgba(0,0,0,.3);color:inherit;border-radius:6px',
  };
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) { e.className = cls; if (STY[cls]) e.style.cssText = STY[cls]; } if (txt != null) e.textContent = txt; return e; };
  window.csNomesEditor = (box, rad, redesenha) => {
    const b = base(rad);
    const L = [...(window.CS_CALLOUTS_BASE[b] || []), ...(window.CS_CALLOUTS_BASE[b + '_lower'] || [])].map((x) => limpa(x[2]));
    const nomes = [...new Set(L)].sort((a, c) => a.localeCompare(c));
    const w = mk('div', 'cn-ed');
    const h = mk('div', 'cn-h');
    h.append(mk('b', null, 'Nomes das posições'), mk('span', 'cn-s', ' · nome oficial do jogo à esquerda, o seu nome à direita. Os arquivos continuam com o nome oficial.'));
    w.append(h);
    if (!nomes.length) { w.append(mk('div', 'cn-s', 'Escolha um mapa para editar os nomes.')); box.append(w); return; }
    const grade = mk('div', 'cn-g');
    for (const n of nomes) {
      const l = mk('label', 'cn-l');
      const o = mk('span', 'cn-o', n);
      const i = mk('input', 'cn-i'); i.type = 'text'; i.placeholder = n; i.maxLength = 24;
      i.value = (window.CS_APELIDOS[b] || {})[n] || '';
      i.setAttribute('aria-label', 'Seu nome para ' + n);
      i.onchange = () => { window.csApelidoSet(b, n, i.value); if (redesenha) redesenha(); };
      l.append(o, i); grade.append(l);
    }
    w.append(grade);
    const ac = mk('div', 'cn-ac');
    const bt = (t, f, tit) => { const x = mk('button', 'cn-b', t); x.type = 'button'; if (tit) x.title = tit; x.onclick = f; ac.append(x); return x; };
    if (window.CS_SUGESTAO_BR[b]) bt('Usar sugestões em português', () => {
      const s = window.CS_SUGESTAO_BR[b], atual = window.CS_APELIDOS[b] || {};
      const novo = { ...window.CS_APELIDOS, [b]: { ...atual } };
      for (const k of Object.keys(s)) if (nomes.includes(k) && !atual[k]) novo[b][k] = s[k];
      window.csApelidosTroca(novo); if (redesenha) redesenha();
    }, 'Preenche só os campos vazios com nomes comuns no Brasil (Base CT, Bomb A, Casinha…)');
    bt('Voltar aos nomes oficiais', () => { const novo = { ...window.CS_APELIDOS }; delete novo[b]; window.csApelidosTroca(novo); if (redesenha) redesenha(); }, 'Apaga os seus nomes deste mapa');
    bt('Copiar ou colar meus nomes', () => {
      const ex = w.querySelector('.cn-tx'); if (ex) { ex.remove(); return; }
      const t = mk('textarea', 'cn-tx'); t.value = JSON.stringify(window.CS_APELIDOS); t.rows = 3;
      t.setAttribute('aria-label', 'Seus nomes em formato de texto');
      const ok = mk('button', 'cn-b', 'Usar o texto colado'); ok.type = 'button';
      ok.onclick = () => { try { window.csApelidosTroca(JSON.parse(t.value || '{}')); if (redesenha) redesenha(); } catch (e) { ok.textContent = 'Texto inválido'; } };
      const wr = mk('div', 'cn-tx'); wr.append(t, ok); w.append(wr);
    }, 'Para levar os seus nomes para outro aparelho ou para o arquivo offline');
    bt('Aplicar em todo o painel', () => { try { location.reload(); } catch (e) { /* sem recarga */ } }, 'Recarrega o painel para todas as abas usarem os novos nomes');
    w.append(ac);
    w.append(mk('div', 'cn-s', 'Os nomes ficam guardados neste navegador. O radar muda na hora; as outras abas, depois de "Aplicar em todo o painel".'));
    box.append(w);
  };
})();
