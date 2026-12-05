// Telas próprias do programa: Início (andamento da análise e partidas), Configurações e o selo de análise no topo
(function () {
  const api = (u, corpo) => fetch(u, corpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).then((r) => r.json());
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const ST = { e: null, timer: null, rodava: false, rascunho: {} };
  // o que o jogador digitou e ainda não salvou não pode sumir quando a tela se atualiza
  const mexendo = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('.ai-form')); };
  const steamId = (v) => { const m = String(v || '').match(/7656\d{13}/); return m ? m[0] : String(v || '').trim(); };
  const configurado = (c) => !!(c && c.steam_id && (c.pasta_demos || c.pasta_pro));
  const mmss = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} h ${m} min` : m ? `${m} min` : `${s % 60} s`; };
  // partida em foco no Debrief e no treino (o painel usa window.csAba.partida)
  const abrirDebrief = (k) => {
    if (window.csAba) window.csAba.partida = String(k);
    if (window.abMostrar) window.abMostrar('debrief');
    for (const n of ['td-partida', 'lc-debrief']) dash.draw(n);
    window.scrollTo(0, 0);
  };
  window.csAbrirDebrief = abrirDebrief;
  const abrir = (k) => { if (window.abMostrar) window.abMostrar('replay'); if (window.rpIrPara) window.rpIrPara(1, 0, k, true); };

  const desenha = () => { for (const n of ['app-status', 'app-inicio']) dash.draw(n); if (!mexendo()) dash.draw('app-config'); };
  const recarrega = () => api('/api/estado').then((e) => {
    const terminou = ST.rodava && !e.analise.rodando;
    ST.e = e; ST.rodava = e.analise.rodando;
    if ((terminou || (e.analise.rodando && e.analise.feitas !== ST.feitas)) && window.csRecarregarDados) window.csRecarregarDados(['partidas', 'replays_pro', 'jogadas', 'treino', 'lances', 'rounds_deb', 'decisoes', 'gran_efeito', 'placar', 'kills_all']);
    ST.feitas = e.analise.feitas;
    desenha();
    clearTimeout(ST.timer);
    ST.timer = setTimeout(recarrega, e.analise.rodando || e.atualizacao.baixando || Date.now() < (ST.rapido || 0) ? 1500 : 15000);
  }).catch(() => { clearTimeout(ST.timer); ST.timer = setTimeout(recarrega, 3000); });
  window.addEventListener('load', recarrega);

  // ---------- formulário de configuração (aba Configurações; no primeiro uso, também na Início) ----------
  function campoPasta(rot, chave, c, dica, sugestao) {
    const w = el('label', 'ai-campo'); w.append(el('span', 'ai-rot', rot));
    const lin = el('div', 'ai-lin');
    const i = el('input', 'ai-in'); i.type = 'text'; i.value = chave in ST.rascunho ? ST.rascunho[chave] : (c[chave] || ''); i.placeholder = dica; i.dataset.k = chave;
    i.oninput = () => { ST.rascunho[chave] = i.value; };
    const b = el('button', 'ai-b', 'Procurar…'); b.type = 'button';
    b.onclick = () => api('/api/escolher_pasta', {}).then((r) => { if (r.pasta) { i.value = r.pasta; ST.rascunho[chave] = r.pasta; } });
    lin.append(i, b); w.append(lin);
    if (sugestao && i.value !== sugestao.pasta) {
      const s = el('button', 'ai-sug', sugestao.rotulo); s.type = 'button'; s.title = sugestao.pasta;
      s.onclick = () => {
        const usa = (p) => { if (!p) return; i.value = p; ST.rascunho[chave] = p; s.remove(); };
        if (sugestao.criar) api('/api/criar_pasta_pro', {}).then((r) => (r.pasta ? usa(r.pasta) : (s.textContent = 'Não foi possível criar a pasta: ' + (r.erro || ''))));
        else usa(sugestao.pasta);
      };
      w.append(s);
    }
    return w;
  }
  function formulario(box, primeiraVez) {
    const e = ST.e; const c = e.config;
    const f = el('div', 'ai-form');
    const sid = el('label', 'ai-campo'); sid.append(el('span', 'ai-rot', 'Seu Steam ID (64 bits, começa com 7656…)'));
    const si = el('input', 'ai-in'); si.type = 'text'; si.inputMode = 'numeric'; si.value = 'steam_id' in ST.rascunho ? ST.rascunho.steam_id : (c.steam_id || ''); si.placeholder = '76561198… (ou cole o link do seu perfil)'; si.dataset.k = 'steam_id';
    si.oninput = () => { ST.rascunho.steam_id = si.value; };
    si.onchange = () => { const v = steamId(si.value); if (v !== si.value) { si.value = v; ST.rascunho.steam_id = v; } };
    sid.append(si, el('span', 'ai-dica', 'Pode colar o link do seu perfil da Steam (steamcommunity.com/profiles/7656…). Se o link tiver um nome no lugar do número (/id/…), pegue o número em steamid.io. É o que separa você dos outros 9 jogadores.'));
    const STEAM = e.sugestoes[0];
    const EX_DEMOS = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo\\replays';
    f.append(sid,
      campoPasta('Pasta com as SUAS demos', 'pasta_demos', c, STEAM || EX_DEMOS, STEAM ? { pasta: STEAM, rotulo: 'Usar a pasta de demos da Steam: ' + STEAM } : null),
      campoPasta('Pasta com demos PROFISSIONAIS (opcional)', 'pasta_pro', c, e.pasta_pro_sugerida, { pasta: e.pasta_pro_sugerida, rotulo: 'Criar e usar ' + e.pasta_pro_sugerida, criar: true }));
    if (!STEAM) f.append(el('div', 'ai-dica', 'Não achei a pasta de demos da Steam neste PC. Ela costuma ficar em …\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo\\replays: use Procurar… para escolher.'));
    const sv = el('button', 'ai-b ai-pri', primeiraVez ? 'Salvar e analisar' : 'Salvar'); sv.type = 'button';
    const aviso = el('div', 'ai-erro');
    sv.onclick = () => {
      const novo = {}; f.querySelectorAll('[data-k]').forEach((x) => { novo[x.dataset.k] = x.value.trim(); });
      novo.steam_id = steamId(novo.steam_id);
      if (!/^7656\d{13}$/.test(novo.steam_id)) { aviso.textContent = 'Steam ID inválido: são 17 números começando com 7656. Cole o link do perfil ou o número.'; si.focus(); return; }
      if (!novo.pasta_demos && !novo.pasta_pro) { aviso.textContent = 'Escolha a pasta das suas demos (ou a das profissionais).'; return; }
      ST.rascunho = {};
      document.activeElement && document.activeElement.blur && document.activeElement.blur();
      ST.rapido = Date.now() + 20000;
      api('/api/config', novo).then(() => api('/api/analisar', {})).then(() => { if (window.abMostrar) window.abMostrar('inicio'); recarrega(); });
    };
    f.append(sv, aviso);
    box.append(f);
  }

  dash.draw('app-config', (box) => {
    box.replaceChildren();
    if (!ST.e) { box.append(el('p', 'note', 'Carregando…')); return; }
    formulario(box, !configurado(ST.e.config));
    const e = ST.e;
    if (window.csNomesEditor) {
      const nm = el('div', 'ai-nomes');
      nm.append(el('h3', null, 'Nomes das posições'), el('div', 'ai-dica', 'O programa guarda os nomes oficiais do jogo; aqui você dá o seu nome para cada lugar. Ele aparece no radar, no Coach e nos estudos.'));
      const sel = el('select', 'ai-in ai-sel');
      for (const [v, t] of [['de_dust2', 'Dust2'], ['de_mirage', 'Mirage'], ['de_inferno', 'Inferno'], ['de_nuke', 'Nuke'], ['de_ancient', 'Ancient'], ['de_anubis', 'Anubis'], ['de_cache', 'Cache']]) sel.append(new Option(t, v));
      sel.value = ST.mapaNomes || 'de_dust2';
      const ed = el('div');
      const monta = () => { ed.replaceChildren(); window.csNomesEditor(ed, sel.value, monta); };
      sel.onchange = () => { ST.mapaNomes = sel.value; monta(); };
      nm.append(sel, ed); monta();
      box.append(nm);
    }
    const rod = el('div', 'ai-rod');
    rod.append(el('span', null, `Analisador CS2 ${e.versao} · dados em ${e.dados} `));
    const ab = el('button', 'ai-b', 'Abrir pasta de dados'); ab.type = 'button'; ab.onclick = () => api('/api/abrir_pasta', {});
    const ck = el('button', 'ai-b', 'Procurar atualização'); ck.type = 'button'; ck.onclick = () => fetch('/api/atualizacao').then(recarrega);
    rod.append(ab, ck); box.append(rod);
  });

  // ---------- selo no topo: aparece em todas as abas enquanto analisa ----------
  dash.draw('app-status', (box) => {
    box.replaceChildren();
    const e = ST.e; if (!e) return;
    const an = e.analise;
    if (an.rodando) {
      const b = el('button', 'ai-selo', an.total ? `⏳ Analisando ${Math.min(an.feitas + 1, an.total)} de ${an.total}` : '⏳ Procurando demos…'); b.type = 'button';
      b.title = an.atual || ''; b.onclick = () => window.abMostrar && window.abMostrar('inicio');
      box.append(b);
    } else if (e.atualizacao && e.atualizacao.nova) {
      const b = el('button', 'ai-selo nova', `Versão ${e.atualizacao.nova} disponível`); b.type = 'button'; b.onclick = () => window.abMostrar && window.abMostrar('inicio');
      box.append(b);
    }
  });

  // ---------- Início ----------
  const RADAR_DE = { Dust2: 'de_dust2', Mirage: 'de_mirage', Inferno: 'de_inferno', Nuke: 'de_nuke', Ancient: 'de_ancient', Anubis: 'de_anubis', Cache: 'de_cache', Overpass: 'de_overpass', Train: 'de_train', Vertigo: 'de_vertigo' };
  const resDe = (r) => (r.resultado === 'Vitória' ? 'v' : r.resultado === 'Derrota' ? 'd' : 'e');
  const fmt = (v, d = 1) => (v == null || isNaN(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const fundo = (mapa, cima, baixo) => `linear-gradient(${cima}),url(/radar/${RADAR_DE[mapa] || 'de_dust2'}.png)`;
  ST.mostrar = 12; ST.fMapa = ''; ST.fRes = '';
  const medidas = (L) => {
    const k = L.reduce((a, r) => a + (r.kills || 0), 0), d = L.reduce((a, r) => a + (r.deaths || 0), 0);
    const hs = L.reduce((a, r) => a + (r.hs || 0), 0), dano = L.reduce((a, r) => a + (r.dano || 0), 0), rd = L.reduce((a, r) => a + (r.rounds || 0), 0);
    return { v: L.filter((r) => r.resultado === 'Vitória').length, kd: d ? k / d : null, adr: rd ? dano / rd : null, hs: k ? (100 * hs) / k : null };
  };
  const seta = (a, b, d, sufixo = '') => {
    if (a == null || b == null) return null;
    const x = a - b; if (Math.abs(x) < Math.pow(10, -d) / 2) return el('em', 'ai-eq', '=');
    return el('em', x > 0 ? 'ai-up' : 'ai-dn', `${x > 0 ? '▲' : '▼'} ${fmt(Math.abs(x), d)}${sufixo}`);
  };
  function resumo(box, P) {
    const ult = P.slice(0, 10), ant = P.slice(10, 20);
    const a = medidas(ult), b = ant.length ? medidas(ant) : null;
    const wrap = el('div', 'ai-res');
    const r1 = el('div', 'ai-box'); r1.append(el('h3', null, `Últimas ${ult.length} partidas`));
    const fo = el('div', 'ai-forma');
    for (const r of [...ult]) { const i = el('i', resDe(r)); i.title = `${r.data} · ${r.mapa} ${r.placar}`; i.onclick = () => abrir(r.partida); fo.append(i); }
    r1.append(fo);
    const kp = el('div', 'ai-kpis');
    const k = (rot, val, cmp) => { const c = el('div', 'ai-kp'); c.append(el('small', null, rot)); const v = el('b', null, val); c.append(v); if (cmp) c.append(cmp); kp.append(c); };
    k('Vitórias', `${a.v}`, el('em', a.v / Math.max(1, ult.length) >= 0.5 ? 'ai-up' : 'ai-dn', `${Math.round((100 * a.v) / Math.max(1, ult.length))}%`));
    k('K/D', fmt(a.kd, 2), b && seta(a.kd, b.kd, 2));
    k('ADR', fmt(a.adr, 1), b && seta(a.adr, b.adr, 1));
    k('HS', a.hs == null ? '—' : `${Math.round(a.hs)}%`, b && seta(a.hs, b.hs, 0, '%'));
    r1.append(kp, el('div', 'ai-dica', b ? `Setas: comparado com as ${ant.length} partidas anteriores.` : 'Com mais partidas analisadas, aparece a comparação com as anteriores.'));
    const r2 = el('div', 'ai-box'); r2.append(el('h3', null, 'Por mapa'));
    const mq = el('div', 'ai-mqs'); const M = new Map();
    for (const r of P) { const x = M.get(r.mapa) || { n: 0, v: 0 }; x.n++; if (r.resultado === 'Vitória') x.v++; M.set(r.mapa, x); }
    for (const [m, x] of [...M].sort((p, q) => q[1].n - p[1].n)) {
      const q = el('button', 'ai-mq' + (ST.fMapa === m ? ' on' : '')); q.type = 'button';
      q.style.backgroundImage = fundo(m, '90deg,rgba(20,22,26,.92),rgba(20,22,26,.55)');
      const pc = Math.round((100 * x.v) / x.n);
      q.append(el('b', null, m), el('span', null, `${x.n} ${x.n === 1 ? 'partida' : 'partidas'}`), el('em', pc >= 50 ? 'ai-up' : 'ai-dn', `${pc}% vitórias`));
      q.title = 'Mostrar só as partidas deste mapa';
      q.onclick = () => { ST.fMapa = ST.fMapa === m ? '' : m; ST.mostrar = 12; dash.draw('app-inicio'); };
      mq.append(q);
    }
    r2.append(mq);
    wrap.append(r1, r2); box.append(wrap);
  }
  function paraTreinar(box) {
    const T = dash.data('treino');
    if (T.status !== 'ok' || !T.data.erros.length) return;
    const w = el('div', 'ai-box ai-tre');
    const h = el('h3', null, `Para treinar · o que mais se repete nas últimas ${T.data.n_partidas} partidas`);
    w.append(h);
    const g = el('div', 'ai-tre-g');
    for (const e of T.data.erros.slice(0, 3)) {
      const c = el('div', 'ai-tre-c');
      c.append(el('b', null, e.nome), el('div', 'ai-tre-n', `${e.n} ${e.n === 1 ? 'vez' : 'vezes'} em ${e.partidas} ${e.partidas === 1 ? 'partida' : 'partidas'}`));
      if (e.onde.length > 1 || (e.onde[0] && e.onde[0].titulo !== e.nome)) {
        const o = el('div', 'ai-tre-o');
        for (const x of e.onde) o.append(el('span', null, `${x.titulo} (${x.n})`));
        c.append(o);
      }
      if (e.dica) c.append(el('div', 'ai-tre-d', e.dica));
      const d = el('details', 'ai-tre-l'); d.append(el('summary', null, `Ver os ${e.lances.length} lances no replay`));
      for (const l of e.lances) {
        const b = el('button', 'ai-tre-b', `${l.data} · ${l.mapa} · round ${l.r} · ${l.titulo}${l.delta !== '' && l.delta != null ? ` (${l.delta > 0 ? '+' : ''}${l.delta}%)` : ''}`); b.type = 'button';
        b.onclick = () => { if (window.abMostrar) window.abMostrar('replay'); if (window.rpIrPara) window.rpIrPara(+l.r, Math.max(0, +l.t - 4), l.k, true); };
        d.append(b);
      }
      c.append(d); g.append(c);
    }
    w.append(g);
    if (T.data.com_coach < T.data.n_partidas) w.append(el('div', 'ai-dica', `${T.data.com_coach} das ${T.data.n_partidas} partidas já têm o Coach; as outras entram quando a análise terminar.`));
    box.append(w);
  }
  function cartao(r) {
    const rs = resDe(r);
    const c = el('div', 'ai-cd ' + rs); c.tabIndex = 0; c.setAttribute('role', 'button'); c.title = 'Abrir no Replay 2D';
    c.style.backgroundImage = fundo(r.mapa, '180deg,rgba(18,20,24,.35),rgba(18,20,24,.95) 70%');
    c.onclick = () => abrir(r.partida);
    c.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(r.partida); } };
    const t = el('div', 'ai-cd-top'); t.append(el('span', 'ai-cd-dt', (r.data_aprox ? '~' : '') + (r.data || '')), el('span', 'ai-tag ' + rs, r.resultado || ''));
    const m = el('div', 'ai-cd-mid'); m.append(el('b', 'ai-cd-mp', r.mapa), el('span', 'ai-cd-pl ' + rs, r.placar));
    const s = el('div', 'ai-cd-st');
    const st = (rot, v) => { const x = el('span'); x.append(el('small', null, rot), document.createTextNode(v)); s.append(x); };
    if (r.kills != null) { st('K/D/A', `${r.kills}/${r.deaths}/${r.assists}`); st('ADR', fmt(r.adr, 1)); st('HS', `${Math.round(r.hs_pct)}%`); } else s.append(el('span', 'ai-dica', 'você não está nesta demo'));
    if (r.kills != null) {
      const db = el('button', 'ai-cd-b', '📋 Debrief'); db.type = 'button'; db.title = 'Resumo da partida: rounds, lances e o que treinar';
      db.onclick = (ev) => { ev.stopPropagation(); abrirDebrief(r.partida); };
      const dir = el('span', 'ai-cd-dir'); dir.append(db, t.lastChild); t.append(dir);
    }
    c.append(t, m, s, el('span', 'ai-cd-play', '▶ Replay 2D'));
    return c;
  }

  dash.draw('app-inicio', (box) => {
    const e = ST.e;
    box.replaceChildren();
    if (!e) { box.append(el('p', 'note', 'Carregando…')); return; }
    const pronto = configurado(e.config);
    const at = e.atualizacao || {};
    if (at.nova) {
      const a = el('div', 'ai-aviso');
      a.append(el('b', null, `Versão ${at.nova} disponível`), el('span', null, ` · você tem a ${e.versao}. `));
      const b = el('button', 'ai-b ai-pri', at.baixando ? `Baixando… ${at.progresso || 0}%` : 'Atualizar agora'); b.type = 'button'; b.disabled = !!at.baixando;
      b.onclick = () => api('/api/atualizar', {}).then(recarrega);
      a.append(b);
      if (at.notas) { const d = el('details'); d.append(el('summary', null, 'O que mudou'), el('pre', 'ai-notas', at.notas)); a.append(d); }
      if (at.erro) a.append(el('div', 'ai-erro', at.erro));
      box.append(a);
    }
    if (!pronto) {
      const w = el('div', 'ai-boas');
      w.append(el('h3', null, 'Bem-vindo! Configure uma vez e pronto'), el('div', 'ai-dica', 'Depois disso, estes campos ficam guardados em ⚙ Configurações, no topo.'));
      box.append(w); formulario(box, true); return;
    }
    // andamento (discreto: o selo no topo já avisa)
    const an = e.analise;
    if (an.rodando) {
      const sa = el('div', 'ai-anal');
      const media = an.tempos && an.tempos.length ? an.tempos.reduce((a, b) => a + b, 0) / an.tempos.length : 90;
      const h = el('div', 'ai-anal-h');
      h.append(el('span', 'ai-spin'), el('b', null, an.total ? `Analisando ${Math.min(an.feitas + 1, an.total)} de ${an.total}` : 'Procurando demos novas…'),
        el('span', 'ai-dica', an.total ? `${an.atual || ''}${an.feitas ? ` · cerca de ${mmss((an.total - an.feitas) * media)} para terminar` : ''}` : ''));
      const bar = el('div', 'ai-barra'); const i = el('i'); i.style.width = (100 * an.feitas / Math.max(1, an.total)) + '%'; bar.append(i);
      sa.append(h, bar);
      if (an.fila.length) {
        const ok = an.fila.filter((x) => x.estado === 'ok').length, er = an.fila.filter((x) => x.estado === 'erro').length;
        const lst = el('details', 'ai-fila'); lst.append(el('summary', null, `Ver a fila (${ok} prontas · ${er} com erro · ${an.total - ok - er} na fila)`));
        for (const x of an.fila) lst.append(el('div', 'ai-fi ' + x.estado, `${{ ok: '✓', erro: '✕', analisando: '⏳', fila: '·' }[x.estado]} ${x.arquivo}${x.estado === 'ok' ? ` · ${x.mapa} ${x.placar}` : x.estado === 'erro' ? ` · ${x.erro}` : ''}`));
        sa.append(lst);
      }
      box.append(sa);
    }
    const P = dash.data('partidas');
    const todas = P.status === 'ok' ? [...P.data].sort((a, b) => (b.ordem || b.partida) - (a.ordem || a.partida)) : [];
    // Debrief e treino abrem na partida mais recente enquanto nenhuma outra foi escolhida
    if (window.csAba && todas.length && !todas.some((r) => String(r.partida) === String(window.csAba.partida))) {
      window.csAba.partida = String(todas[0].partida); for (const n of ['td-partida', 'lc-debrief']) dash.draw(n);
    }
    if (todas.length) resumo(box, todas);
    if (todas.length) paraTreinar(box);
    // filtros
    const fl = el('div', 'ai-fil');
    const chip = (t, on, f) => { const c = el('button', 'ai-ch' + (on ? ' on' : ''), t); c.type = 'button'; c.onclick = f; fl.append(c); };
    const mapas = [...new Set(todas.map((r) => r.mapa))];
    chip('Todos', !ST.fMapa, () => { ST.fMapa = ''; ST.mostrar = 12; dash.draw('app-inicio'); });
    for (const m of mapas) chip(m, ST.fMapa === m, () => { ST.fMapa = ST.fMapa === m ? '' : m; ST.mostrar = 12; dash.draw('app-inicio'); });
    fl.append(el('span', 'ai-sepv'));
    chip('Vitórias', ST.fRes === 'Vitória', () => { ST.fRes = ST.fRes === 'Vitória' ? '' : 'Vitória'; ST.mostrar = 12; dash.draw('app-inicio'); });
    chip('Derrotas', ST.fRes === 'Derrota', () => { ST.fRes = ST.fRes === 'Derrota' ? '' : 'Derrota'; ST.mostrar = 12; dash.draw('app-inicio'); });
    const L = todas.filter((r) => (!ST.fMapa || r.mapa === ST.fMapa) && (!ST.fRes || r.resultado === ST.fRes));
    const ld = el('span', 'ai-fil-n', `${L.length} ${L.length === 1 ? 'partida' : 'partidas'} · mais recentes primeiro`);
    // demos que não deram para analisar: um link discreto
    if (e.erros.length && !an.rodando) {
      const d = el('details', 'ai-erros'); d.append(el('summary', null, `${e.erros.length} não analisada(s)`));
      e.erros.forEach((x) => d.append(el('div', 'ai-dica', `${x.arquivo}: ${x.erro}`))); ld.append(' · ', d);
    }
    if (!an.rodando) {
      const b = el('button', 'ai-b ai-mini', e.pendentes ? `Analisar ${e.pendentes} nova(s)` : '↻ Procurar demos novas'); b.type = 'button';
      b.title = 'Conta só os arquivos .dem (e .zip com demos). Os .dem.info que o CS2 cria ao lado são ignorados.';
      b.onclick = () => { b.disabled = true; b.textContent = 'Começando…'; ST.rapido = Date.now() + 20000; api('/api/analisar', {}).then(recarrega); };
      ld.append(' ', b);
    }
    fl.append(ld);
    box.append(fl);
    if (!todas.length) box.append(el('div', 'ai-dica', an.rodando ? 'As partidas aparecem aqui assim que cada demo termina.' : 'Nenhuma partida analisada ainda.'));
    const g = el('div', 'ai-grid');
    L.slice(0, ST.mostrar).forEach((r) => g.append(cartao(r)));
    box.append(g);
    if (L.length > ST.mostrar) {
      const n = Math.min(12, L.length - ST.mostrar);
      const b = el('button', 'ai-b ai-mais', `Mostrar mais ${n} ${n === 1 ? 'partida' : 'partidas'}`); b.type = 'button';
      b.onclick = () => { ST.mostrar += 12; dash.draw('app-inicio'); };
      box.append(b);
    }
    const R = dash.data('replays_pro');
    if (R.status === 'ok' && R.data.length) {
      const pr = el('div', 'ai-sec'); pr.append(el('h3', null, 'Demos profissionais'));
      for (const r of R.data) {
        const l = el('div', 'ai-pl'); l.append(el('b', null, r.mapa), el('span', 'ai-k', r.rotulo));
        const b = el('button', 'ai-b', '▶ Replay 2D'); b.type = 'button'; b.onclick = () => abrir(r.k);
        const j = el('button', 'ai-b', 'Jogadas'); j.type = 'button'; j.onclick = () => window.abMostrar && window.abMostrar('execs');
        l.append(b, j); pr.append(l);
      }
      box.append(pr);
    }
  });
})();
