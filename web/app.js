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
    for (const n of ['td-partida', 'lc-debrief', 'app-nota']) dash.draw(n);
    window.scrollTo(0, 0);
  };
  window.csAbrirDebrief = abrirDebrief;
  const abrir = (k) => { if (window.abMostrar) window.abMostrar('replay'); if (window.rpIrPara) window.rpIrPara(1, 0, k, true); };

  const desenha = () => { for (const n of ['app-status', 'app-inicio']) dash.draw(n); if (!mexendo()) dash.draw('app-config'); };
  const recarrega = () => api('/api/estado').then((e) => {
    const terminou = ST.rodava && !e.analise.rodando;
    ST.e = e; ST.rodava = e.analise.rodando;
    if ((terminou || (e.analise.rodando && e.analise.feitas !== ST.feitas)) && window.csRecarregarDados) window.csRecarregarDados(['partidas', 'replays_pro', 'jogadas', 'treino', 'lances', 'rounds_deb', 'decisoes', 'gran_efeito', 'placar', 'kills_all', 'notas', 'neblina', 'corpo', 'spray', 'rounds_busca', 'trilhas', 'gran_efeito', 'oportunidades', 'trilhas_pro', 'mira_jogadores', 'mortes_causa', 'economia', 'eco_jog', 'compras_conselho', 'nota_rounds', 'lineups', 'duelos', 'mira_trilha', 'lances_vis', 'lances_traj', 'posicao_tempo', 'all_momentos', 'all_resumo', 'all_prob', 'reacao', 'situacoes', 'quando', 'mortes_treino', 'faceit', 'leitura', 'quiz_eco', 'relogio', 'jogadas_rank']);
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
    // FACEIT e pasta Downloads
    const fc = el('div', 'ai-fc'); fc.append(el('h3', null, 'FACEIT, Gamers Club e outras plataformas'));
    const imp = el('label', 'ai-chk'); const ci = el('input'); ci.type = 'checkbox'; ci.dataset.k = 'importar_downloads'; ci.checked = 'importar_downloads' in ST.rascunho ? ST.rascunho.importar_downloads : c.importar_downloads !== false; ci.onchange = () => { ST.rascunho.importar_downloads = ci.checked; };
    imp.append(ci, document.createTextNode(' Trazer sozinho as demos que eu baixar no navegador (pasta Downloads: .dem, .dem.gz, .dem.zst, .zip, dos últimos 30 dias)'));
    fc.append(imp);
    const campo = (rot, k, ph, dica) => { const w = el('label', 'ai-campo'); w.append(el('span', 'ai-rot', rot)); const i = el('input', 'ai-in'); i.dataset.k = k; i.placeholder = ph; i.value = k in ST.rascunho ? ST.rascunho[k] : (c[k] || ''); i.oninput = () => { ST.rascunho[k] = i.value; }; w.append(i); if (dica) w.append(el('span', 'ai-dica', dica)); return w; };
    fc.append(campo('Seu nick na FACEIT (opcional)', 'faceit_nick', 'ex.: seu_nick'),
      campo('Chave da API da FACEIT (opcional)', 'faceit_chave', 'cole a chave aqui', 'Grátis: entre em developers.faceit.com com a sua conta, crie um App e, em API Keys, crie uma chave do tipo "Client side" ou "Server side". O programa só usa a chave para listar as suas partidas; a FACEIT não libera o download automático das demos, então ele abre a sala da partida para você baixar e traz a demo da pasta Downloads sozinho.'));
    f.append(fc);
    if (!STEAM) f.append(el('div', 'ai-dica', 'Não achei a pasta de demos da Steam neste PC. Ela costuma ficar em …\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo\\replays: use Procurar… para escolher.'));
    const sv = el('button', 'ai-b ai-pri', primeiraVez ? 'Salvar e analisar' : 'Salvar'); sv.type = 'button';
    const aviso = el('div', 'ai-erro');
    sv.onclick = () => {
      const novo = {}; f.querySelectorAll('[data-k]').forEach((x) => { novo[x.dataset.k] = x.type === 'checkbox' ? x.checked : x.value.trim(); });
      novo.steam_id = steamId(novo.steam_id);
      if (!/^7656\d{13}$/.test(novo.steam_id)) { aviso.textContent = 'Steam ID inválido: são 17 números começando com 7656. Cole o link do perfil ou o número.'; si.focus(); return; }
      if (!novo.pasta_demos && !novo.pasta_pro) { aviso.textContent = 'Escolha a pasta das suas demos (ou a das profissionais).'; return; }
      ST.rascunho = {};
      document.activeElement && document.activeElement.blur && document.activeElement.blur();
      ST.rapido = Date.now() + 20000;
      api('/api/config', novo).then(() => api('/api/analisar', {})).then(() => { if (window.csRecarregarDados) window.csRecarregarDados(['faceit']); if (window.abMostrar) window.abMostrar('inicio'); recarrega(); });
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
    const r1 = el('div', 'ai-box'); r1.append(el('h3', null, ult.length === 1 ? 'Última partida' : `Últimas ${ult.length} partidas`));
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
  // ---------- nota da partida (0 a 100 e letra), pilares e "Faça isto primeiro" ----------
  const notasDe = () => { const N_ = dash.data('notas'); return N_.status === 'ok' && N_.data ? N_.data : null; };
  const corNota = (n) => (n == null ? '#8b97a3' : n >= 80 ? '#5fcf8a' : n >= 65 ? '#a3d977' : n >= 50 ? '#facc15' : n >= 35 ? '#f0a640' : '#e66a6a');
  const barraNota = (n) => { const b = el('div', 'nt-bar'); const i = el('i'); i.style.width = (n == null ? 0 : n) + '%'; i.style.background = corNota(n); b.append(i); return b; };
  const selo = (letra, n, cls) => { const s_ = el('span', 'nt-selo ' + (cls || ''), letra || '–'); s_.style.background = corNota(n); s_.title = n == null ? 'sem nota' : `nota ${n} de 100`; return s_; };
  // plano em 3 passos para o ponto mais fraco: rever, treinar, testar (as caixinhas ficam salvas neste computador)
  const MAPA_TREINO = {
    bala: ['Aim Botz - Training (oficina da Steam)', 'tiro único na cabeça a 15–20 m, parado, 10 min'],
    cabeca: ['Prefire Practice do seu mapa (oficina da Steam)', 'percorra os ângulos com a mira na altura da cabeça'],
    parado: ['Aim Botz - Training (oficina da Steam)', 'A→D e D→A antes de cada tiro (counter-strafe), 10 min'],
    abertura: ['Prefire Practice do seu mapa (oficina da Steam)', 'as entradas do bomb que você mais usa'],
    adr: ['Recoil Master (oficina da Steam)', 'sprays curtos de 5–8 balas, 10 min'],
    sozinho: ['as suas mortes no servidor local (Mira › Treine suas mortes)', 'refaça a situação e procure de onde o colega trocaria'],
    mortes: ['as suas mortes no servidor local (Mira › Treine suas mortes)', 'refaça as 3 mais recentes'],
    costas: ['as suas mortes no servidor local (Mira › Treine suas mortes)', 'chegue no lugar conferindo as costas antes'],
    kast: ['Treinar decisões (aba do programa)', 'os 3 momentos da última partida'],
    erros: ['Treinar decisões (aba do programa)', 'os 3 momentos da última partida'],
    trocas: ['Treinar decisões (aba do programa)', 'nos momentos de abertura, onde você ficaria para trocar'],
    vantagem: ['Treinar decisões (aba do programa)', 'os momentos de pós-plant e retake'],
    compras: ['Economia (aba do programa)', 'os rounds com alerta no Conselheiro de compra'],
    cegou: ['Yprac do seu mapa (oficina da Steam) ou Lineups do programa', '3 flashes eficazes, 5 vezes cada'],
    aliados: ['Lineups do programa', 'as flashes que cegaram aliados, refeitas por cima do colega'],
    dano_util: ['Yprac do seu mapa (oficina da Steam)', '2 molotovs e 1 HE para o bomb que você mais defende'],
    bolso: ['Lineups do programa', '1 granada útil para cada lugar onde você costuma morrer'],
  };
  const CAT_LANCE = { sozinho: ['sozinho'], aliados: ['flash_aliado'], abertura: ['abertura', 'entrada'], bolso: ['bolso'], dano_util: ['he', 'fogo'] };
  function planoTres(f) {
    const chave = 'cs-plano-' + f.k + '-' + (f.partidas || []).join('.');
    let feito = {}; try { feito = JSON.parse(localStorage.getItem(chave) || '{}'); } catch (e) { feito = {}; }
    const salva = () => { try { localStorage.setItem(chave, JSON.stringify(feito)); } catch (e) { /* */ } };
    const ol = el('ol', 'pl3');
    const passo = (n, tit, corpo, acao) => {
      const li = el('li', 'pl3-p' + (feito[n] ? ' ok' : ''));
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!feito[n]; cb.setAttribute('aria-label', 'Feito: ' + tit);
      cb.onchange = () => { feito[n] = cb.checked; salva(); li.classList.toggle('ok', cb.checked); };
      const tx = el('div', 'pl3-t'); tx.append(el('b', null, tit), el('div', null, corpo));
      if (acao) tx.append(acao);
      li.append(cb, tx); ol.append(li);
    };
    // 1. rever: lances seus desse tipo
    let acao1 = null, corpo1 = 'Abra o Debrief da sua última partida e veja a seção "Nota da partida".';
    const T = dash.data('treino');
    const cats = CAT_LANCE[f.k];
    const er = cats && T.status === 'ok' ? T.data.erros.find((e) => cats.includes(e.cat)) : null;
    if (er && er.lances.length) {
      corpo1 = `${er.lances.length} lances seus parecidos (${er.nome.toLowerCase()}). Assista a cada um e diga o que faria diferente.`;
      acao1 = el('div', 'pl3-bs');
      for (const l of er.lances.slice(0, 3)) {
        const b = el('button', 'ai-tre-b', `${l.data} · ${l.mapa} · round ${l.r}`); b.type = 'button';
        b.onclick = () => { window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(+l.r, Math.max(0, +l.t - 4), l.k, true); };
        acao1.append(b);
      }
    } else {
      const P = dash.data('partidas');
      const ult = P.status === 'ok' ? [...P.data].sort((a, b) => (b.ordem || 0) - (a.ordem || 0))[0] : null;
      if (ult) { acao1 = el('button', 'ai-tre-b', '📋 Abrir o Debrief da última partida'); acao1.type = 'button'; acao1.onclick = () => abrirDebrief(ult.partida); }
    }
    passo(1, 'Reveja', corpo1, acao1);
    // 2. treinar
    const mt = MAPA_TREINO[f.k] || ['Aim Botz - Training (oficina da Steam)', '10 min'];
    passo(2, 'Treine', `${mt[0]}: ${mt[1]}.`, null);
    // 3. testar com meta
    let meta = 'na próxima partida, pense só nisto e depois veja o resultado aqui.';
    if (f.v != null && f.ref != null) {
      const alvo = f.menor ? Math.min(f.v, f.ref) : Math.max(f.v, f.ref);
      const fx = (v) => `${fmt(v, f.suf === '%' || Number.isInteger(+v) ? 0 : Math.abs(v) < 2 ? 2 : 1)}${f.suf === '%' ? '%' : f.suf || ''}`;
      meta = `meta para as próximas 3 partidas: ${f.item.toLowerCase()} ${f.menor ? 'abaixo de' : 'acima de'} ${fx(alvo)} (hoje: ${fx(f.v)}).`;
    }
    passo(3, 'Teste numa partida', meta.charAt(0).toUpperCase() + meta.slice(1), null);
    return ol;
  }

  function facaPrimeiro(box) {
    const N_ = notasDe(); if (!N_ || !N_.foco) return;
    const f = N_.foco;
    const w = el('div', 'ai-box nt-foco');
    const esq = el('div', 'nt-f-esq');
    esq.append(el('div', 'nt-f-r', `Faça isto primeiro · nas suas últimas ${f.n} ${f.n === 1 ? 'partida' : 'partidas'}`), el('h3', 'nt-f-t', f.titulo));
    esq.append(el('p', 'nt-f-c', f.como));
    const lin = el('div', 'nt-f-l');
    lin.append(el('span', null, `${f.item}: nota ${f.nota} de 100`));
    if (f.onde) lin.append(el('span', null, `onde mais acontece: ${f.onde.replace(/^no /, '')}${f.onde_n ? ` (${f.onde_n}×)` : ''}`));
    esq.append(lin);
    esq.append(planoTres(f));
    esq.append(el('div', 'nt-f-p', `Nas próximas 3 partidas: foque só nisto. ${f.segundo ? `Depois, o próximo ponto é "${f.segundo}".` : ''}`));
    const dir = el('div', 'nt-f-dir');
    const tp = el('div', 'nt-f-geral'); tp.append(selo(window.csLetra ? window.csLetra(f.nota_media) : '', f.nota_media, 'grande'), el('div', null, `nota média ${f.nota_media} de 100`));
    dir.append(tp);
    for (const p of f.pilares) { const l = el('div', 'nt-pl'); l.append(el('span', null, p.nome), barraNota(p.nota), el('b', null, p.nota == null ? '–' : String(p.nota))); dir.append(l); }
    w.append(esq, dir);
    w.append(el('div', 'ai-dica nt-f-nota', 'Nota estimada pelo programa, de 0 a 100: cada item compara você com a média dos outros 9 jogadores da partida (ou com uma régua fixa quando só existe para você). 50 = na média. Abra o Debrief de uma partida para ver o que pesou.'));
    box.append(w);
  }
  window.csLetra = (n) => (n == null ? '' : n >= 80 ? 'A' : n >= 65 ? 'B' : n >= 50 ? 'C' : n >= 35 ? 'D' : 'E');

  dash.draw('app-nota', (box) => {
    const N_ = notasDe();
    const k = String((window.csAba && window.csAba.partida) || '');
    if (!N_) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    const x = N_.partidas.find((p) => String(p.partida) === k);
    box.replaceChildren();
    if (!x) { box.append(el('p', 'note', 'Esta partida ainda não tem nota (precisa do placar completo; ele chega quando a análise da partida termina).')); return; }
    const topo = el('div', 'nt-topo');
    topo.append(selo(x.letra, x.nota, 'grande'));
    const tt = el('div', 'nt-tt'); tt.append(el('b', null, `Nota ${x.nota} de 100`), el('span', 'ai-dica', 'Média ponderada dos 4 pilares (mira 30%, posicionamento 25%, decisões 25%, utilitária 20%). 50 = na média dos outros 9.'));
    topo.append(tt);
    if (x.foco) {
      const f = el('div', 'nt-pf'); f.append(el('div', 'nt-f-r', 'Foco desta partida'), el('b', null, x.foco.titulo), el('div', null, x.foco.como));
      if (x.foco.onde) f.append(el('div', 'ai-dica', `Onde mais aconteceu: ${x.foco.onde.replace(/^no /, '')}`));
      f.append(el('div', 'nt-f-tr', '🎯 ' + x.foco.treino));
      topo.append(f);
    }
    box.append(topo);
    if (window.csEvidencia) window.csEvidencia(box, window.csEvNota(x));
    const g = el('div', 'nt-pils');
    const fmtV = (i) => (i.v == null ? '–' : `${fmt(i.v, Number.isInteger(+i.v) || i.suf === '%' ? 0 : Math.abs(i.v) < 2 ? 2 : 1)}${i.suf === '%' ? '%' : i.suf || ''}`);
    for (const p of x.pilares) {
      const c = el('details', 'nt-pil'); c.open = true;
      const sm = el('summary'); sm.append(el('span', 'nt-pn', p.nome), barraNota(p.nota), selo(window.csLetra(p.nota), p.nota));
      c.append(sm);
      for (const i of p.itens) {
        const l = el('div', 'nt-it' + (i.nota == null ? ' sem' : ''));
        const t = el('div', 'nt-it-t'); t.append(el('span', null, i.nome), el('b', null, fmtV(i)));
        const r = el('div', 'ai-dica', i.v == null ? (i.obs || 'sem dados suficientes nesta partida') : `${i.refn.startsWith('régua') ? 'referência: ' + fmtV({ ...i, v: i.ref }) : i.refn + ': ' + fmtV({ ...i, v: i.ref })}${i.menor ? ' · menos é melhor' : ''}`);
        l.append(t, barraNota(i.nota), r); c.append(l);
      }
      g.append(c);
    }
    box.append(g);
  });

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
    const nt = (notasDe() || { partidas: [] }).partidas.find((x) => x.partida === r.partida);
    if (nt && nt.nota != null) { const sl = selo(nt.letra, nt.nota, 'cd'); sl.textContent = `${nt.letra} ${nt.nota}`; t.firstChild.after(sl); }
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

  // ---------- FACEIT: partidas recentes, quais já foram analisadas e link para baixar a demo ----------
  function faceitCard(box) {
    const F = dash.data('faceit');
    const w = el('div', 'fc-card');
    if (F.status !== 'ok' || !F.data) { w.append(el('span', 'ai-dica', 'FACEIT: carregando as suas partidas…')); box.append(w); return; }
    const d = F.data;
    if (d.erro) { w.append(el('b', null, 'FACEIT'), el('span', 'ai-erro', ' ' + d.erro)); box.append(w); return; }
    const falta = (d.partidas || []).filter((p) => !p.analisada);
    const h = el('div', 'fc-h'); h.append(el('b', null, `FACEIT · ${d.nick}`), el('span', 'ai-dica', `${d.nivel ? `nível ${d.nivel} · ` : ''}${d.elo ? `${d.elo} de ELO · ` : ''}${falta.length ? `${falta.length} partida${falta.length === 1 ? '' : 's'} recente${falta.length === 1 ? '' : 's'} sem demo analisada` : 'todas as partidas recentes já estão analisadas'}`));
    w.append(h);
    const lst = el('div', 'fc-lst');
    for (const p of (d.partidas || []).slice(0, 8)) {
      const it = el('div', 'fc-it ' + (p.venceu === true ? 'v' : p.venceu === false ? 'd' : ''));
      const dt = p.quando ? new Date(p.quando * 1000) : null;
      it.append(el('span', 'fc-mp', String(p.mapa || '?').replace('de_', '')), el('span', null, `${p.placar || ''}`), el('span', 'ai-dica', dt ? dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''));
      if (p.analisada) it.append(el('span', 'fc-ok', '✓ analisada'));
      else { const b = el('button', 'ai-tre-b', '⬇ Baixar a demo na FACEIT'); b.type = 'button'; b.onclick = () => { api('/api/abrir_faceit', { url: p.url }); b.textContent = 'Aberto no navegador · baixe a demo'; }; it.append(b); }
      lst.append(it);
    }
    w.append(lst, el('div', 'ai-dica', 'Depois de baixar, a demo é trazida da pasta Downloads e analisada sozinha em até 2 minutos (com o programa aberto).'));
    box.append(w);
  }

  // ---------- assistente de boas-vindas (primeiro uso) ----------
  const qtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  function assistente(box) {
    const e = ST.e; const W = ST.wz || (ST.wz = { passo: 1, n: {}, sid: '', pasta: '' });
    if (!W.n) W.n = {};
    const c = el('div', 'wz');
    c.append(el('h2', 'wz-h', 'Bem-vindo ao Analisador CS2'), el('div', 'wz-sub', 'Três passos e o programa passa a analisar as suas partidas sozinho, toda vez que você abrir.'));
    const dots = el('div', 'wz-dots');
    ['Suas demos', 'Quem é você', 'Analisar'].forEach((t, i) => { const d = el('span', 'wz-dot' + (W.passo === i + 1 ? ' on' : W.passo > i + 1 ? ' ok' : ''), `${W.passo > i + 1 ? '✓' : i + 1} ${t}`); dots.append(d); });
    c.append(dots);
    const corpo = el('div', 'wz-corpo'); c.append(corpo);
    const rodape = el('div', 'wz-rod'); c.append(rodape);
    const vai = (p) => { W.passo = p; dash.draw('app-inicio'); };
    const exemplo = el('button', 'ai-linkb', 'Ainda não tenho demos: ver uma partida de exemplo'); exemplo.type = 'button';
    exemplo.onclick = () => { exemplo.textContent = 'Abrindo o exemplo…'; api('/api/exemplo', { acao: 'instalar' }).then(() => { try { localStorage.setItem('cs-wz-fora', '1'); } catch (x) { /* */ } location.reload(); }); };
    if (W.passo === 1) {
      corpo.append(el('h3', null, '1. Onde ficam as suas demos?'));
      const ops = el('div', 'wz-ops');
      const pastas = [...new Set([...(e.sugestoes || []), ...(W.pasta && !(e.sugestoes || []).includes(W.pasta) ? [W.pasta] : [])])];
      if (!W.pasta && pastas.length) W.pasta = pastas[0];
      for (const p of pastas) {
        if (W.n[p] == null) { W.n[p] = '…'; api('/api/contar_demos?pasta=' + encodeURIComponent(p)).then((r) => { W.n[p] = r.n; dash.draw('app-inicio'); }); }
        const b = el('button', 'wz-op' + (W.pasta === p ? ' on' : '')); b.type = 'button';
        b.append(el('b', null, W.n[p] === '…' ? 'contando…' : qtd(W.n[p], 'demo', 'demos')), el('span', null, p));
        b.onclick = () => { W.pasta = p; dash.draw('app-inicio'); }; ops.append(b);
      }
      const outra = el('button', 'wz-op wz-outra'); outra.type = 'button'; outra.append(el('b', null, '📁 Outra pasta…'), el('span', null, 'escolher no computador'));
      outra.onclick = () => api('/api/escolher_pasta', {}).then((r) => { if (r.pasta) { W.pasta = r.pasta; W.n[r.pasta] = null; dash.draw('app-inicio'); } });
      ops.append(outra); corpo.append(ops);
      if (!pastas.length) corpo.append(el('div', 'ai-dica', 'Não achei a pasta de demos da Steam neste PC. Ela costuma ficar em …\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo\\replays.'));
      corpo.append(el('div', 'wz-dica', '💡 Para ter demos: no CS2, abra Assistir › Suas partidas e clique no botão de baixar de cada partida. Elas vão para a pasta csgo\\replays.'));
      const seg = el('button', 'hr-b1', 'Continuar ›'); seg.type = 'button'; seg.disabled = !W.pasta; seg.onclick = () => vai(2);
      rodape.append(exemplo, seg);
    } else if (W.passo === 2) {
      corpo.append(el('h3', null, '2. Quem é você nas partidas?'), el('div', 'ai-dica', 'É o que separa você dos outros 9 jogadores de cada demo.'));
      const ops = el('div', 'wz-ops');
      const contas = e.contas || [];
      if (!W.sid && contas.length) W.sid = contas[0].steam_id;
      for (const ct of contas) {
        const b = el('button', 'wz-op' + (W.sid === ct.steam_id ? ' on' : '')); b.type = 'button';
        b.append(el('b', null, ct.nome || ct.conta || 'Conta Steam'), el('span', null, `${ct.steam_id}${ct.recente ? ' · a última que entrou neste PC' : ''}`));
        b.onclick = () => { W.sid = ct.steam_id; dash.draw('app-inicio'); }; ops.append(b);
      }
      corpo.append(ops);
      const lab = el('label', 'ai-campo'); lab.append(el('span', 'ai-rot', contas.length ? 'Outra conta? Cole o link do seu perfil da Steam ou o Steam ID' : 'Cole o link do seu perfil da Steam ou o Steam ID (17 números, começa com 7656)'));
      const inp = el('input', 'ai-in'); inp.placeholder = 'steamcommunity.com/profiles/7656… ou 7656…'; inp.value = contas.some((x) => x.steam_id === W.sid) ? '' : W.sid;
      inp.oninput = () => { const v = steamId(inp.value); if (/^7656\d{13}$/.test(v)) { W.sid = v; ops.querySelectorAll('.wz-op').forEach((x) => x.classList.remove('on')); } };
      lab.append(inp, el('span', 'ai-dica', 'Se o link do perfil tiver um nome no lugar do número (/id/…), pegue o número em steamid.io.')); corpo.append(lab);
      const av = el('div', 'ai-erro');
      const vol = el('button', 'ai-b', '‹ Voltar'); vol.type = 'button'; vol.onclick = () => vai(1);
      const seg = el('button', 'hr-b1', 'Continuar ›'); seg.type = 'button';
      seg.onclick = () => { if (!/^7656\d{13}$/.test(W.sid || '')) { av.textContent = 'Escolha uma conta ou cole um Steam ID válido.'; return; } vai(3); };
      corpo.append(av); rodape.append(vol, seg);
    } else {
      const n = W.n[W.pasta];
      corpo.append(el('h3', null, '3. Tudo pronto para analisar'));
      const res = el('div', 'wz-res');
      res.append(el('div', null, `📁 ${W.pasta}`), el('div', null, `👤 ${((e.contas || []).find((x) => x.steam_id === W.sid) || {}).nome || W.sid}`));
      corpo.append(res, el('div', 'ai-dica', `${typeof n === 'number' ? qtd(n, 'demo encontrada', 'demos encontradas') + ' · ' : ''}cerca de 1 a 2 minutos por partida, a mais nova primeiro. Você pode usar o programa enquanto isso; as partidas aparecem conforme ficam prontas.`));
      const vol = el('button', 'ai-b', '‹ Voltar'); vol.type = 'button'; vol.onclick = () => vai(2);
      const ir = el('button', 'hr-b1', '▶ Analisar minhas partidas'); ir.type = 'button';
      ir.onclick = () => { ir.disabled = true; ir.textContent = 'Começando…'; ST.rapido = Date.now() + 20000;
        api('/api/config', { steam_id: W.sid, pasta_demos: W.pasta, pasta_pro: (e.config && e.config.pasta_pro) || '' }).then(() => api('/api/analisar', {})).then(() => { ST.wz = null; recarrega(); }); };
      rodape.append(vol, ir);
    }
    box.append(c);
  }
  // telas sem partidas: um aviso no lugar do conteúdo vazio de cada aba
  function vazios() {
    if (ST.vaz) return; ST.vaz = true;
    const abas = [...document.querySelectorAll('.abas button[data-para]')].map((b) => b.dataset.para).filter((a) => !['inicio', 'config'].includes(a));
    const ult = [...document.querySelectorAll('.cs section[data-aba]')].pop();
    for (const a of abas) {
      const sec = el('section', 'card cs-vazio-card'); sec.dataset.aba = a; sec.hidden = !!document.querySelector(`.cs section[data-aba="${a}"][hidden]`);
      sec.append(el('h2', null, 'Ainda não há partidas analisadas'), el('p', null, 'Assim que a primeira partida for analisada, esta tela se enche. Configure as suas demos no Início ou abra a partida de exemplo.'));
      const b = el('button', 'hr-b1', 'Ir para o Início'); b.type = 'button'; b.onclick = () => window.abMostrar('inicio'); sec.append(b);
      if (ult) ult.after(sec);
    }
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
    const wzFora = (() => { try { return localStorage.getItem('cs-wz-fora') === '1'; } catch (x) { return false; } })();
    if (!pronto && !(wzFora && e.exemplo)) { document.body.classList.add('cs-sem-partidas'); vazios(); assistente(box); return; }
    if (e.exemplo && (!pronto || (dash.data('partidas').data || []).every((p) => p.exemplo))) {
      const a = el('div', 'wz-ex');
      a.append(el('b', null, '👀 Você está vendo uma partida de exemplo'), el('span', null, pronto ? ' (nomes trocados). Ela some sozinha quando a primeira partida sua terminar de ser analisada.' : ' (nomes trocados). Quando quiser, configure as suas demos: o programa analisa sozinho.'));
      if (!pronto) { const b = el('button', 'hr-b1', 'Configurar minhas demos'); b.type = 'button'; b.onclick = () => { try { localStorage.removeItem('cs-wz-fora'); } catch (x) { /* */ } ST.wz = { passo: 1 }; dash.draw('app-inicio'); }; a.append(b); }
      box.append(a);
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
    // mapas novos (radar desenhado pelo programa): imagem e nomes dos lugares
    for (const r of todas) {
      if (!r.radar) continue;
      try { if (typeof RADAR !== 'undefined' && !RADAR[r.radar]) RADAR[r.radar] = '/radar/' + r.radar + '.png'; } catch (e) { /* */ }
      try { if (typeof RP_RADARES !== 'undefined' && !RP_RADARES[r.radar]) RP_RADARES[r.radar] = '/radar/' + r.radar + '.png'; } catch (e) { /* */ }
      if (window.CS_RADAR_FB && !window.CS_RADAR_FB[r.radar]) window.CS_RADAR_FB[r.radar] = '/radar/' + r.radar + '.png';
    }
    if (!ST.callouts && todas.some((r) => window.CS_CALLOUTS_BASE && r.radar && !window.CS_CALLOUTS_BASE[r.radar])) {
      ST.callouts = true;
      api('/api/dados/callouts_extra').then((c) => {
        if (!c || !window.CS_CALLOUTS_BASE) return;
        let mudou = false;
        for (const k of Object.keys(c)) if (!window.CS_CALLOUTS_BASE[k] && c[k].length) { window.CS_CALLOUTS_BASE[k] = c[k]; mudou = true; }
        if (mudou && window.csApelidosTroca) window.csApelidosTroca(window.CS_APELIDOS || {});
      }).catch(() => {});
    }
    // Debrief e treino abrem na partida mais recente enquanto nenhuma outra foi escolhida
    if (window.csAba && todas.length && !todas.some((r) => String(r.partida) === String(window.csAba.partida))) {
      window.csAba.partida = String(todas[0].partida); for (const n of ['td-partida', 'lc-debrief', 'app-nota']) dash.draw(n);
    }
    document.body.classList.toggle('cs-sem-partidas', !todas.length);
    vazios();
    if (e.config && e.config.faceit_nick && e.config.faceit_chave) faceitCard(box);
    if (todas.length) resumo(box, todas);
    if (todas.length) facaPrimeiro(box);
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

  // ---------- Evolução: suas partidas em ordem, com média móvel, e o resumo por mapa ----------
  const EVO = { mapa: '' };
  dash.draw('app-evolucao', (box) => {
    const P = dash.data('partidas');
    if (P.status !== 'ok') { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    const todas = [...P.data].filter((r) => r.kills != null).sort((a, b) => (a.ordem || a.partida) - (b.ordem || b.partida));
    box.replaceChildren();
    if (todas.length < 2) { box.append(el('p', 'note', 'Com pelo menos 2 partidas analisadas, aparecem aqui os gráficos da sua evolução.')); return; }
    const fl = el('div', 'ai-fil');
    const chip = (t, on, f) => { const c = el('button', 'ai-ch' + (on ? ' on' : ''), t); c.type = 'button'; c.onclick = f; fl.append(c); };
    chip('Todos os mapas', !EVO.mapa, () => { EVO.mapa = ''; dash.draw('app-evolucao'); });
    for (const m of [...new Set(todas.map((r) => r.mapa))]) chip(m, EVO.mapa === m, () => { EVO.mapa = m; dash.draw('app-evolucao'); });
    box.append(fl);
    const L = todas.filter((r) => !EVO.mapa || r.mapa === EVO.mapa);
    const num = (v) => (v == null || v === '' || isNaN(+v) ? null : +v);
    const MET = [
      { t: 'ADR (dano por round)', v: (r) => num(r.adr), d: 1 },
      { t: 'K/D', v: (r) => num(r.kd), d: 2, ref: 1 },
      { t: 'Headshot % das kills', v: (r) => num(r.hs_pct), d: 0, suf: '%' },
      // KAST (web/js/kast.js): base única; estimado aparece marcado; indeterminado e ausente ficam fora
      { t: 'KAST %', v: (r) => (window.csKast.usavel(r, 'kast_rounds') ? (100 * r.kast_rounds) / r.kast_base : null), d: 0, suf: '%',
        marca: (r) => (r.kast_estado === 'estimado' ? ' (estimado)' : ''), info: (rows) => window.csKast.nota(window.csKast.agrega(rows, 'kast_rounds'), 'partidas com KAST'),
        agrega: (rows) => window.csKast.agrega(rows, 'kast_rounds').pct },
      { t: 'Aberturas vencidas %', v: (r) => (num(r.entry_k) != null && +r.entry_k + +r.entry_d ? (100 * r.entry_k) / (+r.entry_k + +r.entry_d) : null), d: 0, suf: '%' },
      { t: 'Aliados cegados', v: (r) => num(r.flash_aliados), d: 0, menor: true },
    ];
    const grade = el('div', 'ev-grade');
    for (const m of MET) {
      const pts = L.map((r, i) => ({ i, r, v: m.v(r) })).filter((p) => p.v != null);
      const c = el('div', 'ev-card');
      const ult = pts.length ? pts[pts.length - 1].v : null;
      // média: a da métrica (KAST: ponderada pela base única, a mesma da tabela por mapa) ou a simples dos pontos
      const mediaDe = (ps) => (!ps.length ? null : m.agrega ? m.agrega(ps.map((p) => p.r)) : ps.reduce((a, p) => a + p.v, 0) / ps.length);
      const med = mediaDe(pts);
      const h = el('div', 'ev-h'); h.append(el('b', null, m.t));
      if (ult != null) h.append(el('span', 'ev-v', fmt(ult, m.d) + (m.suf || '') + (m.marca ? m.marca(pts[pts.length - 1].r) : '')), el('span', 'ev-s', `média ${fmt(med, m.d)}${m.suf || ''}`));
      c.append(h);
      if (m.info && m.info(L)) c.append(el('div', 'ev-s', m.info(L)));
      if (pts.length >= 2) {
        const W = 340, H = 120, M = { l: 30, r: 8, t: 8, b: 16 };
        const x = d3.scaleLinear().domain([0, L.length - 1]).range([M.l, W - M.r]);
        const ext = d3.extent(pts, (p) => p.v); if (m.ref != null) { ext[0] = Math.min(ext[0], m.ref); ext[1] = Math.max(ext[1], m.ref); }
        const y = d3.scaleLinear().domain(ext[0] === ext[1] ? [ext[0] - 1, ext[1] + 1] : ext).nice().range([H - M.b, M.t]);
        const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ev-svg').attr('role', 'img')
          .attr('aria-label', `${m.t} em cada partida`);
        svg.append('g').attr('transform', `translate(${M.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - M.l - M.r)))
          .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'rgba(255,255,255,.08)'); g.selectAll('text').style('fill', '#8b97a3').style('font-size', '10px'); });
        if (m.ref != null) svg.append('line').attr('x1', M.l).attr('x2', W - M.r).attr('y1', y(m.ref)).attr('y2', y(m.ref)).style('stroke', 'rgba(255,255,255,.35)').style('stroke-dasharray', '4 4');
        // média móvel de 5 partidas
        const mm = pts.map((p, j) => { const w = pts.slice(Math.max(0, j - 4), j + 1); return { i: p.i, v: w.reduce((a, q) => a + q.v, 0) / w.length }; });
        svg.append('path').attr('d', d3.line().x((p) => x(p.i)).y((p) => y(p.v))(pts)).style('fill', 'none').style('stroke', 'rgba(124,196,255,.35)').style('stroke-width', 1.2);
        svg.append('path').attr('d', d3.line().curve(d3.curveMonotoneX).x((p) => x(p.i)).y((p) => y(p.v))(mm)).style('fill', 'none').style('stroke', '#7cc4ff').style('stroke-width', 2.4);
        svg.selectAll('circle').data(pts).join('circle').attr('cx', (p) => x(p.i)).attr('cy', (p) => y(p.v)).attr('r', 3.2)
          .style('fill', (p) => (p.r.resultado === 'Vitória' ? '#5fcf8a' : p.r.resultado === 'Derrota' ? '#e66a6a' : '#999')).style('cursor', 'pointer')
          .on('click', (ev, p) => abrirDebrief(p.r.partida))
          .append('title').text((p) => `${p.r.data || ''} · ${p.r.mapa} ${p.r.placar}: ${fmt(p.v, m.d)}${m.suf || ''}${m.marca ? m.marca(p.r) : ''} (clique para o Debrief)`);
        c.append(svg.node());
        if (pts.length >= 6) {
          const a = pts.slice(0, Math.floor(pts.length / 2)), b = pts.slice(Math.floor(pts.length / 2));
          const ma = mediaDe(a), mb = mediaDe(b);
          const melhor = m.menor ? mb < ma : mb > ma;
          c.append(el('div', 'ev-s ' + (Math.abs(mb - ma) < 1e-9 ? '' : melhor ? 'good' : 'bad'), `metade mais recente: ${fmt(mb, m.d)}${m.suf || ''} × ${fmt(ma, m.d)}${m.suf || ''} na mais antiga`));
        }
      } else c.append(el('div', 'ev-s', 'Sem dados suficientes.'));
      grade.append(c);
    }
    box.append(grade);
    box.append(el('p', 'note', 'Cada ponto é uma partida, da mais antiga (esquerda) para a mais nova; verde = vitória, vermelho = derrota. A linha forte é a média das últimas 5 partidas. Clique num ponto para abrir o Debrief daquela partida.'));
    // por mapa
    const pm = new Map();
    for (const r of todas) {
      const o = pm.get(r.mapa) || { mapa: r.mapa, n: 0, v: 0, k: 0, d: 0, dano: 0, rounds: 0, hs: 0, rows: [] };
      o.n++; o.v += r.resultado === 'Vitória' ? 1 : 0; o.k += +r.kills || 0; o.d += +r.deaths || 0; o.dano += +r.dano || 0; o.rounds += +r.rounds || 0;
      o.hs += +r.hs || 0; o.rows.push(r); pm.set(r.mapa, o);
    }
    const tb = el('table', 'ev-tab'); const th = el('tr');
    ['Mapa', 'Partidas', 'Vitórias', 'K/D', 'ADR', 'HS %', 'KAST %'].forEach((t, i) => th.append(el('th', i ? null : 'l', t)));
    const thead = el('thead'); thead.append(th); tb.append(thead);
    const body = el('tbody');
    for (const o of [...pm.values()].sort((a, b) => b.n - a.n)) {
      const tr = el('tr');
      [o.mapa, o.n, `${o.v} (${Math.round((100 * o.v) / o.n)}%)`, fmt(o.k / Math.max(1, o.d), 2), fmt(o.dano / Math.max(1, o.rounds), 1),
        `${Math.round((100 * o.hs) / Math.max(1, o.k))}%`, window.csKast.fmtAg(window.csKast.agrega(o.rows, 'kast_rounds'))]
        .forEach((v, i) => tr.append(el('td', i ? null : 'l', String(v))));
      body.append(tr);
    }
    tb.append(body);
    const tw = el('div', 'tw'); tw.append(tb);
    box.append(el('h3', 'ev-h3', 'Por mapa'), tw);
  });

  // a partida escolhida no seletor do topo vale para todas as abas de partida
  document.addEventListener('change', (ev) => {
    if (ev.target && ev.target.matches && ev.target.matches('[data-draw="ab-sel"]')) setTimeout(() => window.csRedesenhaVisiveis && window.csRedesenhaVisiveis(), 0);
  });

  // ---------- atalhos de teclado no Replay 2D ----------
  const ATALHOS = [['Espaço ou K', 'tocar / pausar'], ['← →', 'voltar / avançar 5 s'], ['Shift + ← →', 'voltar / avançar 1 s'],
    ['J  L', 'voltar / avançar 10 s'], ['↑ ↓ ou [ ]', 'round anterior / próximo'], ['Home', 'começo do round'],
    ['1 a 6', 'velocidade (0,25x a 8x)'], ['F', 'tela cheia'], ['N', 'neblina de guerra (só o que o seu time via)'], ['?', 'mostrar esta lista']];
  const replayVisivel = () => { const s = document.getElementById('replay'); return s && !s.hidden; };
  function ajudaAtalhos() {
    let d = document.getElementById('ai-atalhos');
    if (d) { d.remove(); return; }
    d = el('div', 'ai-atalhos'); d.id = 'ai-atalhos'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Atalhos do Replay 2D');
    d.append(el('b', null, 'Atalhos do Replay 2D'));
    const t = el('table');
    for (const [k, v] of ATALHOS) { const tr = el('tr'); tr.append(el('td', 'ai-k', k), el('td', null, v)); t.append(tr); }
    const x = el('button', 'ai-b', 'Fechar'); x.type = 'button'; x.onclick = () => d.remove();
    d.append(t, x); document.body.append(d);
  }
  window.csAjudaAtalhos = ajudaAtalhos;
  document.addEventListener('keydown', (ev) => {
    if (!replayVisivel() || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const a = ev.target;
    if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    const st = window.rpSt;
    if (!st || !st.idx || !st.render) return;
    const pula = (d) => { st.t = Math.max(0, Math.min(st.dur || 0, st.t + d)); st.render(); };
    const k = ev.key;
    let feito = true;
    if (k === ' ' || k === 'k' || k === 'K') { if (st.t >= st.dur) st.t = 0; st.setPlay(!st.play); }
    else if (k === 'ArrowLeft') pula(ev.shiftKey ? -1 : -5);
    else if (k === 'ArrowRight') pula(ev.shiftKey ? 1 : 5);
    else if (k === 'j' || k === 'J') pula(-10);
    else if (k === 'l' || k === 'L') pula(10);
    else if (k === 'ArrowUp' || k === '[') st.goto(Math.max(1, st.r - 1));
    else if (k === 'ArrowDown' || k === ']') st.goto(Math.min(st.maxR || st.r, st.r + 1));
    else if (k === 'Home') { st.t = 0; st.render(); }
    else if (/^[1-6]$/.test(k) && st.selV) { const v = [0.25, 0.5, 1, 2, 4, 8][+k - 1]; st.selV.value = String(v); st.speed = v; }
    else if (k === 'f' || k === 'F') { const b = document.querySelector('#replay .rp2-full-bt'); if (b) b.click(); }
    else if (k === 'n' || k === 'N') window.csNeblina();
    else if (k === '?') ajudaAtalhos();
    else feito = false;
    if (feito) ev.preventDefault();
  });

  // ---------- gravar um trecho do Replay 2D como vídeo (MP4 quando o navegador do Windows permite; senão WebM) ----------
  const PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-opacity', 'fill-opacity', 'opacity', 'font-size', 'font-weight', 'font-family',
    'filter', 'display', 'visibility', 'stroke-dasharray', 'paint-order', 'stroke-linejoin', 'stroke-linecap', 'text-anchor', 'dominant-baseline'];
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const paraDataURL = async (u) => {
    if (!u || u.startsWith('data:')) return u;
    const b = await (await fetch(u)).blob();
    return await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); });
  };
  async function quadroSVG(svg0, imgs) {
    const clone = svg0.cloneNode(true);
    const a = [svg0, ...svg0.querySelectorAll('*')], b = [clone, ...clone.querySelectorAll('*')];
    for (let i = 0; i < a.length; i++) {
      const cs = getComputedStyle(a[i]);
      if (cs.display === 'none') { b[i].setAttribute('display', 'none'); continue; }
      let txt = '';
      for (const p of PROPS) { const v = cs.getPropertyValue(p); if (v) txt += `${p}:${v};`; }
      b[i].setAttribute('style', txt);
    }
    for (const im of clone.querySelectorAll('image')) {
      const h = im.getAttribute('href') || im.getAttribute('xlink:href');
      if (h && imgs[h]) { im.setAttribute('href', imgs[h]); im.removeAttribute('xlink:href'); }
    }
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '1024'); clone.setAttribute('height', '1024');
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
    await img.decode();
    return img;
  }
  async function gravar(antes, depois, vel, info) {
    const st = window.rpSt;
    if (!st || !st.svg || !st.idx) { info.textContent = 'Abra uma partida no Replay 2D primeiro.'; return; }
    if (!window.MediaRecorder) { info.textContent = 'Este computador não permite gravar vídeo aqui.'; return; }
    const svg0 = st.svg.node();
    const t0 = Math.max(0, st.t - antes), t1 = Math.min(st.dur || st.t, st.t + depois);
    st.setPlay(false);
    info.textContent = 'Preparando…';
    const imgs = {};
    for (const im of svg0.querySelectorAll('image')) {
      const h = im.getAttribute('href') || im.getAttribute('xlink:href');
      if (h && !(h in imgs)) { try { imgs[h] = await paraDataURL(h); } catch (e) { imgs[h] = null; } }
    }
    const W = 1024, TOPO = 64;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = W + TOPO;
    const ctx = cv.getContext('2d');
    const tipos = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    const mime = tipos.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const stream = cv.captureStream(0), track = stream.getVideoTracks()[0];
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8e6 } : { videoBitsPerSecond: 8e6 });
    const partes = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
    const fim = new Promise((ok) => { rec.onstop = ok; });
    const FPS = 20, passo = vel / FPS, total = Math.max(1, Math.ceil((t1 - t0) / passo));
    const tOrig = st.t;
    rec.start();
    const ini = performance.now();
    for (let i = 0; i <= total; i++) {
      st.t = Math.min(t1, t0 + i * passo); st.render();
      const img = await quadroSVG(svg0, imgs);
      ctx.fillStyle = '#0b0f14'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, TOPO, W, W);
      ctx.fillStyle = '#E6EDF3'; ctx.font = '700 26px system-ui, sans-serif';
      const rel = (st.clkT && st.clkT.textContent) || '';
      const part = (dash.data('partidas').data || []).find((x) => String(x.partida) === String(st.k));
      ctx.fillText(`${part ? part.mapa + ' ' + part.placar : ''}  ·  Round ${st.r}  ·  ${rel}`, 18, 42);
      ctx.fillStyle = '#8b97a3'; ctx.font = '16px system-ui, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText('Analisador CS2', W - 18, 40); ctx.textAlign = 'left';
      track.requestFrame();
      info.textContent = `Gravando… ${Math.round((100 * i) / total)}%`;
      const alvo = ini + ((i + 1) * 1000) / FPS, falta = alvo - performance.now();
      if (falta > 0) await espera(falta);
    }
    rec.stop(); await fim;
    st.t = tOrig; st.render();
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(partes, { type: mime || 'video/webm' });
    info.textContent = 'Salvando…';
    const nome = `partida${st.k}_round${st.r}_${String(Math.floor(t0)).padStart(3, '0')}s.${ext}`;
    const r = await fetch('/api/salvar_video?nome=' + encodeURIComponent(nome), { method: 'POST', body: blob }).then((x) => x.json()).catch(() => ({}));
    info.textContent = r.arquivo ? `Vídeo salvo em ${r.arquivo}` : `Não foi possível salvar o vídeo${r.erro ? ': ' + r.erro : ''}.`;
  }
  window.csGravarLance = (pre) => {
    let d = document.getElementById('ai-grava');
    if (d) { d.remove(); return; }
    const st = window.rpSt;
    d = el('div', 'ai-atalhos'); d.id = 'ai-grava'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Gravar vídeo do lance');
    d.append(el('b', null, '🎬 Gravar vídeo deste trecho'));
    d.append(el('div', 'ai-dica', st && st.idx ? `A partir do instante atual do replay (round ${st.r}).` : 'Abra uma partida no Replay 2D e pare no lance.'));
    const campo = (rot, v, min, max, passo) => { const l = el('label', 'ai-gr-l'); const i = el('input'); i.type = 'number'; i.min = min; i.max = max; i.step = passo; i.value = v; l.append(el('span', null, rot), i); d.append(l); return i; };
    const a = campo('Segundos antes', pre && pre.antes != null ? pre.antes : 5, 0, 60, 1), b = campo('Segundos depois', pre && pre.depois != null ? pre.depois : 5, 1, 60, 1);
    const vl = el('label', 'ai-gr-l'); const sv = el('select'); for (const v of [0.5, 1, 2]) sv.append(new Option(`${String(v).replace('.', ',')}x`, v)); sv.value = '1'; vl.append(el('span', null, 'Velocidade'), sv); d.append(vl);
    const info = el('div', 'ai-dica', 'O vídeo vai para a pasta Vídeos › Analisador CS2.');
    const bts = el('div', 'ai-gr-b');
    const ok = el('button', 'ai-b ai-pri', 'Gravar'); ok.type = 'button';
    const x = el('button', 'ai-b', 'Fechar'); x.type = 'button'; x.onclick = () => d.remove();
    ok.onclick = async () => { ok.disabled = true; try { await gravar(+a.value || 0, +b.value || 5, +sv.value || 1, info); } catch (e) { info.textContent = 'Falhou: ' + e; } ok.disabled = false; };
    bts.append(ok, x); d.append(info, bts); document.body.append(d);
  };

  // ---------- tempo de reação (aba Mira) ----------
  const partidaAtual = () => String((window.csAba && window.csAba.partida) || '');
  const irLance = (k, r, t) => { window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(+r, Math.max(0, +t - 3), k, true); };
  const CLS_R = { prefire: ['já atirando', '#7cc4ff'], rapida: ['até 0,25 s', '#5fcf8a'], media: ['0,25–0,5 s', '#facc15'], lenta: ['mais de 0,5 s', '#f0a640'], sem: ['não atirou', '#e66a6a'] };
  dash.draw('app-reacao', (box) => {
    const R = dash.data('reacao');
    if (R.status !== 'ok' || !R.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = partidaAtual();
    const ds = R.data.duelos.filter((d) => String(d.partida) === k);
    const pp = R.data.partidas.find((p) => String(p.partida) === k);
    if (!ds.length) { box.append(el('p', 'note', 'Esta partida ainda não tem o registro de quem via quem (chega quando a análise da partida termina).')); return; }
    const hist = R.data.partidas.filter((p) => p.mediana != null);
    const medH = hist.length ? hist.reduce((a, p) => a + p.mediana, 0) / hist.length : null;
    const tl = el('div', 'rc-top');
    const kpi = (rot, v, sub) => { const c = el('div', 'ai-kpi'); c.append(el('div', 'ai-kpi-l', rot), el('div', 'ai-kpi-v', v)); if (sub) c.append(el('div', 'ai-dica', sub)); tl.append(c); };
    kpi('Tempo estimado do contato ao 1º tiro', pp && pp.mediana != null ? `${fmt(pp.mediana, 2)} s` : '—', medH != null ? `sua média: ${fmt(medH, 2)} s` : '');
    const histD = R.data.partidas.filter((p) => p.mediana_dano != null);
    const medD = histD.length ? histD.reduce((a, p) => a + p.mediana_dano, 0) / histD.length : null;
    kpi('Tempo até o 1º dano', pp && pp.mediana_dano != null ? `${fmt(pp.mediana_dano, 2)} s` : '—', medD != null ? `sua média: ${fmt(medD, 2)} s · do inimigo aparecer até você acertar` : 'do inimigo aparecer até você acertar');
    kpi('Duelos medidos', String(ds.length), `${pp ? pp.prefire : 0} já atirando · ${pp ? pp.lentas : 0} lentos ou sem tiro`);
    kpi('Vitória reagindo rápido', pp && pp.venceu_rapida != null ? `${pp.venceu_rapida}%` : '—', pp && pp.venceu_lenta != null ? `reagindo devagar: ${pp.venceu_lenta}%` : '');
    box.append(tl);
    if (window.csEvidencia) { const ev = el('div', 'ev-par'); window.csEvidencia(ev, window.csEvReacao('tiro', pp, ds)); const e2 = window.csEvidencia(ev, window.csEvReacao('dano', pp, ds)); e2.querySelector('summary').textContent = 'Como foi calculado? (1º dano)'; ev.firstChild.querySelector('summary').textContent = 'Como foi calculado? (1º tiro)'; box.append(ev); }
    const barra = el('div', 'rc-barra');
    for (const [c, [rot, cor]] of Object.entries(CLS_R)) {
      const n = ds.filter((d) => d.cls === c).length; if (!n) continue;
      const seg = el('div', 'rc-seg'); seg.style.flex = n; seg.style.background = cor; seg.title = `${rot}: ${n}`; seg.textContent = n;
      barra.append(seg);
    }
    box.append(barra);
    const lg = el('div', 'rc-lg'); for (const [rot, cor] of Object.values(CLS_R)) { const i = el('span'); const q = el('i'); q.style.background = cor; i.append(q, document.createTextNode(rot)); lg.append(i); } box.append(lg);
    box.append(el('h3', 'ev-h3', 'Os duelos mais lentos desta partida'));
    const lst = el('div', 'rc-lst');
    const ordem = [...ds].sort((a, b) => (b.reacao == null ? 9 : b.reacao) - (a.reacao == null ? 9 : a.reacao)).slice(0, 8);
    for (const d of ordem) {
      const b = el('button', 'rc-it'); b.type = 'button';
      const tag = el('span', 'rc-tag', d.reacao == null ? 'sem tiro' : `${fmt(d.reacao, 2)} s`); tag.style.background = CLS_R[d.cls][1];
      b.append(tag, el('span', null, `Round ${d.r} · ${d.adv} · ${d.lugar.replace(/^no /, '')} · ${d.arma}`),
        el('span', 'ai-dica', `${d.resultado}${d.ttd != null ? ` · 1º dano em ${fmt(d.ttd, 2)} s` : ' · sem dano'}${d.mira != null ? ` · mira a ${fmt(d.mira, 0)}° dele` : ''}${d.viu_antes != null && d.viu_antes <= 0 ? ' · ele te viu junto ou antes' : ''}`));
      b.onclick = () => irLance(d.partida, d.r, d.t); lst.append(b);
    }
    box.append(lst);
    // mira na hora de ver o inimigo, por lugar (todas as partidas do mapa desta partida)
    const mapaK = (ds[0] || {}).mapa;
    const lgs = (R.data.lugares || []).filter((x) => x.mapa === mapaK && x.n >= 2);
    if (lgs.length) {
      box.append(el('h3', 'ev-h3', `Onde a sua mira fica mais longe de quem aparece · ${mapaK}`));
      const mx = Math.max(...lgs.map((x) => x.mira), 1);
      const tb = el('div', 'rc-lug');
      for (const x of [...lgs].sort((a, b) => b.mira - a.mira).slice(0, 8)) {
        const b = el('button', 'rc-lugi'); b.type = 'button'; b.title = 'Abrir o primeiro destes duelos no replay';
        const bar = el('span', 'rc-lugb'); const i = el('i'); i.style.width = (100 * x.mira / mx) + '%'; i.style.background = x.mira > 10 ? '#e66a6a' : x.mira > 5 ? '#f0a640' : '#5fcf8a'; bar.append(i);
        b.append(el('span', null, x.lugar), bar, el('b', null, `${fmt(x.mira, 1)}°`), el('span', 'ai-dica', `${x.n} duelos${x.venceu != null ? ` · venceu ${x.venceu}%` : ''}`));
        const d0 = R.data.duelos.find((d) => d.id === x.ids[0]); if (d0) b.onclick = () => irLance(d0.partida, d0.r, d0.t);
        tb.append(b);
      }
      box.append(tb, el('div', 'ai-dica', 'Distância da sua mira até o inimigo no instante em que ele apareceu (mediana de todas as suas partidas neste mapa). Acima de 10°, você precisa mexer muito a mira antes do primeiro tiro: treine pré-mirar esse ângulo.'));
    }
    box.append(el('p', 'note', 'Reação = do instante em que o inimigo apareceu para você (registro de avistamento do jogo) até o seu primeiro tiro. "Já atirando" = você atirou antes ou no mesmo instante (prefire). Abaixo de 0,25 s é rápido; acima de 0,5 s, quase sempre a mira estava fora do lugar. Clique num duelo para vê-lo no replay.'));
  });

  // ---------- onde os tiros acertam (aba Mira) ----------
  const PARTES_C = [['cabeca', 'Cabeça', 1], ['peito', 'Peito', 2], ['barriga', 'Barriga', 3], ['bracos', 'Braços', 4], ['pernas', 'Pernas', 5]];
  const IMG_C = {};
  const imgC = (n) => IMG_C[n] || (IMG_C[n] = new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = `/recursos/${n}.png`; }));
  const COR_C = (f) => { const a = [52, 60, 72], b = [255, 92, 52]; return a.map((v, i) => Math.round(v + (b[i] - v) * f)); };
  const CORPO = { todas: false };
  async function pintaCorpo(cv, lado, pct) {
    const [rot, lin] = await Promise.all([imgC(`corpo_${lado}_rot`), imgC(`corpo_${lado}_linha`)]);
    cv.width = rot.width; cv.height = rot.height;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height); g.drawImage(rot, 0, 0);
    const im = g.getImageData(0, 0, cv.width, cv.height); const d = im.data;
    const mx = Math.max(1, ...Object.values(pct));
    const cor = {}; for (const [k, , id] of PARTES_C) cor[id] = COR_C(Math.sqrt((pct[k] || 0) / mx));
    cor[6] = [46, 54, 66];
    const W = cv.width, ids = new Uint8Array(d.length / 4);
    for (let i = 0; i < ids.length; i++) ids[i] = Math.round(d[i * 4] / 40);
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i], o = i * 4;
      if (!id || !cor[id]) { d[o + 3] = 0; continue; }
      const borda = (ids[i + 1] && ids[i + 1] !== id) || (ids[i + W] && ids[i + W] !== id);
      const c = cor[id]; const f = borda ? 0.45 : 1;
      d[o] = c[0] * f; d[o + 1] = c[1] * f; d[o + 2] = c[2] * f; d[o + 3] = 240;
    }
    g.putImageData(im, 0, 0); g.drawImage(lin, 0, 0);
  }
  const somaC = (rows) => { const o = { cabeca: 0, peito: 0, barriga: 0, bracos: 0, pernas: 0, n: 0, dano: 0, CT: 0, TR: 0 };
    for (const r of rows) { let n = 0; for (const [k] of PARTES_C) { o[k] += +r[k] || 0; n += +r[k] || 0; } o.n += n; o.dano += +r.dano || 0; o[r.lado] += n; } return o; };
  const pctC = (o) => { const p = {}; for (const [k] of PARTES_C) p[k] = o.n ? 100 * o[k] / o.n : 0; return p; };
  dash.draw('app-corpo', (box) => {
    const C = dash.data('corpo');
    if (C.status !== 'ok' || !C.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = partidaAtual();
    const ctl = el('div', 'cp-ctl');
    for (const [v, rot] of [[false, 'Esta partida'], [true, 'Todas as partidas']]) {
      const b = el('button', 'cp-bt' + (CORPO.todas === v ? ' on' : ''), rot); b.type = 'button';
      b.onclick = () => { CORPO.todas = v; dash.draw('app-corpo'); }; ctl.append(b);
    }
    box.append(ctl);
    const daqui = C.data.filter((r) => CORPO.todas || String(r.partida) === k);
    if (!daqui.length) { box.append(el('p', 'note', 'Esta partida ainda não tem a contagem por parte do corpo (chega quando o programa termina de completar a partida).')); return; }
    const grade = el('div', 'cp-grade');
    for (const [tipo, tit, sub] of [['dado', 'Onde seus tiros acertam', 'acertos seus nos inimigos'], ['recebido', 'Onde você leva tiro', 'acertos que você levou']]) {
      const o = somaC(daqui.filter((r) => r.tipo === tipo));
      const geral = pctC(somaC(C.data.filter((r) => r.tipo === tipo)));
      const lado = o.CT >= o.TR ? 'CT' : 'TR';
      const card = el('div', 'cp-card');
      card.append(el('h3', 'ev-h3', tit));
      card.append(el('div', 'ai-dica', o.n ? `${o.n} ${sub} · ${o.dano} de dano · silhueta ${lado === 'CT' ? 'CT' : 'TR'} (${lado === 'CT' ? o.CT : o.TR} de ${o.n})` : `nenhum acerto`));
      const fig = el('div', 'cp-fig');
      const cv = document.createElement('canvas'); cv.className = 'cp-cv';
      const p = pctC(o);
      const lst = el('div', 'cp-lst');
      for (const [kk, rot] of PARTES_C) {
        const it = el('div', 'cp-it');
        const q = el('i'); const c = COR_C(Math.sqrt(p[kk] / Math.max(1, ...Object.values(p)))); q.style.background = `rgb(${c})`;
        it.append(q, el('span', null, rot), el('b', null, `${fmt(p[kk], 0)}%`), el('span', 'ai-dica', `${o[kk]}`));
        if (!CORPO.todas) it.append(el('span', 'ai-dica cp-ger', `geral ${fmt(geral[kk], 0)}%`));
        lst.append(it);
      }
      fig.append(cv, lst); card.append(fig); grade.append(card);
      if (o.n) pintaCorpo(cv, lado, p).catch(() => {});
    }
    box.append(grade);
    box.append(el('p', 'note', 'Conta cada acerto de arma de fogo (granadas e fogo ficam de fora) pela parte do corpo que o jogo registrou; pescoço entra como cabeça. Quanto mais forte a cor, mais acertos naquela parte. "Geral" é a média de todas as suas partidas. Muitos acertos no peito e na barriga costumam indicar mira baixa; muita cabeça em "onde você leva tiro" costuma indicar que você ficou parado na altura da mira do adversário.'));
  });

  // ---------- análise de spray (aba Mira) ----------
  const SPR = { arma: '', todas: true };
  dash.draw('app-spray', (box) => {
    const S = dash.data('spray');
    if (S.status !== 'ok' || !S.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = partidaAtual();
    const base = S.data.filter((x) => SPR.todas || String(x.partida) === k);
    const rajEu = {}; for (const x of base) if (x.quem === 'eu' && x.bala === 1) rajEu[x.arma] = (rajEu[x.arma] || 0) + x.rajadas;
    const armas = Object.keys(rajEu).sort((a, b) => rajEu[b] - rajEu[a]);
    const ctl = el('div', 'cp-ctl');
    for (const [v, rot] of [[false, 'Esta partida'], [true, 'Todas as partidas']]) {
      const b = el('button', 'cp-bt' + (SPR.todas === v ? ' on' : ''), rot); b.type = 'button';
      b.onclick = () => { SPR.todas = v; dash.draw('app-spray'); }; ctl.append(b);
    }
    box.append(ctl);
    if (!armas.length) { box.append(el('p', 'note', 'Ainda não há rajadas suas em duelo com fuzil ou SMG aqui (a contagem chega quando o programa termina de completar a partida).')); return; }
    if (!armas.includes(SPR.arma)) SPR.arma = armas[0];
    const ar = el('div', 'cp-ctl');
    for (const a of armas) { const b = el('button', 'cp-bt' + (SPR.arma === a ? ' on' : ''), `${a} · ${rajEu[a]}`); b.type = 'button'; b.onclick = () => { SPR.arma = a; dash.draw('app-spray'); }; ar.append(b); }
    box.append(ar);
    const soma = (quem) => { const o = {}; for (const x of base) if (x.quem === quem && x.arma === SPR.arma) { const q = o[x.bala] || (o[x.bala] = { n: 0, a: 0, p: 0, np: 0 }); q.n += x.n; q.a += x.acertos; if (x.puxada != null) { q.p += x.puxada * x.n; q.np += x.n; } } return o; };
    const E = soma('eu'), L = soma('lobby');
    const tx = (q) => (q && q.n >= 3 ? 100 * q.a / q.n : null);
    const px = (q) => (q && q.np >= 3 ? q.p / q.np : null);
    const balas = []; for (let b = 1; b <= 15; b++) if ((E[b] && E[b].n) || (L[b] && L[b].n >= 3)) balas.push(b);
    // até qual bala você segura o spray: última bala (com amostra) em que seu acerto fica em pelo menos 2/3 do da 1ª bala ou do lobby
    let ate = 0;
    for (const b of balas) { const e = tx(E[b]), l = tx(L[b]); if (e == null) break; if (e >= Math.min(25, 0.66 * (l == null ? e : l))) ate = b; else if (b > 1) break; }
    const pe = px(E[6] || E[5] || E[4]), pl = px(L[6] || L[5] || L[4]);
    const tl = el('div', 'rc-top');
    const kpi = (rot, v, sub) => { const c = el('div', 'ai-kpi'); c.append(el('div', 'ai-kpi-l', rot), el('div', 'ai-kpi-v', v)); if (sub) c.append(el('div', 'ai-dica', sub)); tl.append(c); };
    kpi('Você segura o spray até', ate ? `a ${ate}ª bala` : '—', 'acerto parecido com o do lobby até ali');
    kpi('Acerto da 1ª bala', tx(E[1]) == null ? '—' : `${fmt(tx(E[1]), 0)}%`, tx(L[1]) == null ? '' : `lobby: ${fmt(tx(L[1]), 0)}%`);
    kpi('Quanto você puxa a mira para baixo', pe == null ? '—' : `${fmt(pe, 1)}°`, pl == null ? 'até a 5ª–6ª bala' : `lobby: ${fmt(pl, 1)}° · até a 5ª–6ª bala`);
    box.append(tl);
    // gráfico: barras de acerto por bala (você x lobby) e linha da puxada
    const W = 760, H = 230, m = { l: 40, r: 44, t: 14, b: 34 };
    const bw = (W - m.l - m.r) / Math.max(balas.length, 1);
    const pmax = Math.max(4, ...balas.map((b) => Math.max(px(E[b]) || 0, px(L[b]) || 0)));
    const y = (v) => m.t + (H - m.t - m.b) * (1 - v / 100), yp = (v) => m.t + (H - m.t - m.b) * (1 - v / pmax);
    let g = '';
    for (const v of [0, 25, 50, 75, 100]) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,.08)"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#9aa">${v}%</text>`;
    let le = '', ll = '';
    balas.forEach((b, i) => {
      const x0 = m.l + i * bw; const e = tx(E[b]), l = tx(L[b]);
      if (l != null) g += `<rect x="${x0 + bw * 0.12}" y="${y(l)}" width="${bw * 0.36}" height="${y(0) - y(l)}" fill="#5c6675"><title>Lobby, ${b}ª bala: ${fmt(l, 0)}% de acerto (${L[b].n} tiros)</title></rect>`;
      if (e != null) g += `<rect x="${x0 + bw * 0.5}" y="${y(e)}" width="${bw * 0.36}" height="${y(0) - y(e)}" fill="${b <= ate ? '#5fcf8a' : '#f0a640'}"><title>Você, ${b}ª bala: ${fmt(e, 0)}% de acerto (${E[b].n} tiros)</title></rect>`;
      else if (E[b] && E[b].n) g += `<text x="${x0 + bw * 0.68}" y="${y(0) - 4}" text-anchor="middle" font-size="10" fill="#9aa">${E[b].n}</text>`;
      g += `<text x="${x0 + bw / 2}" y="${H - m.b + 15}" text-anchor="middle" font-size="11" fill="#9aa">${b === 15 ? '15+' : b}</text>`;
      const pe_ = px(E[b]), pl_ = px(L[b]);
      if (pe_ != null) le += `${le ? 'L' : 'M'}${x0 + bw / 2},${yp(pe_)}`;
      if (pl_ != null) ll += `${ll ? 'L' : 'M'}${x0 + bw / 2},${yp(pl_)}`;
    });
    g += `<path d="${ll}" fill="none" stroke="#9aa" stroke-width="2" stroke-dasharray="4 4"/><path d="${le}" fill="none" stroke="#7cc4ff" stroke-width="2.5"/>`;
    for (let v = 0; v <= pmax; v += pmax > 8 ? 4 : 2) g += `<text x="${W - m.r + 6}" y="${yp(v) + 4}" font-size="11" fill="#7cc4ff">${v}°</text>`;
    g += `<text x="${(m.l + W - m.r) / 2}" y="${H - 4}" text-anchor="middle" font-size="11" fill="#9aa">bala da rajada</text>`;
    const fig = el('div', 'sp-fig'); fig.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}</svg>`; box.append(fig);
    const lg = el('div', 'rc-lg');
    for (const [rot, cor] of [['seu acerto (verde enquanto segura o spray)', '#5fcf8a'], ['acerto do lobby', '#5c6675'], ['sua puxada para baixo (eixo da direita)', '#7cc4ff'], ['puxada do lobby (tracejada)', '#9aa']]) { const i = el('span'); const q = el('i'); q.style.background = cor; i.append(q, document.createTextNode(rot)); lg.append(i); }
    box.append(lg);
    let dica = '';
    if (ate && ate <= 3) dica = `Seu spray com ${SPR.arma} se perde cedo. Em duelos de média e longa distância, prefira rajadas de 2–3 balas e pare de atirar para a mira voltar.`;
    else if (ate >= 6) dica = `Você segura bem o spray com ${SPR.arma}. Dá para confiar em sprays mais longos quando o inimigo está perto.`;
    if (pe != null && pl != null && pe < pl * 0.6) dica += ' Você puxa a mira para baixo bem menos que o lobby: as balas sobem e passam por cima da cabeça. Treine o padrão de recuo num mapa de treino.';
    else if (pe != null && pl != null && pe > pl * 1.6) dica += ' Você puxa a mira para baixo bem mais que o lobby: cuidado para não descer demais e acertar o corpo ou o chão.';
    if (dica) box.append(el('div', 'mt-causa', '💡 ' + dica.trim()));
    box.append(el('p', 'note', 'Conta só rajadas em duelo (em que pelo menos uma bala acertou um inimigo). Uma bala "acertou" se causou dano até 3 ticks depois do tiro. "Puxada" é quanto a sua mira desceu desde a 1ª bala (graus). As barras só aparecem com pelo menos 3 tiros naquela bala; os números pequenos são balas com amostra menor.'));
  });

  // ---------- busca de rounds (aba Replay) ----------
  const BR = { f: new Set(), mapa: '', lado: '' };
  const FILTROS_R = [
    ['ganhou', 'Vencidos', (x) => x.ganhou], ['perdeu', 'Perdidos', (x) => !x.ganhou],
    ['morri1', 'Morri primeiro', (x) => x.primeiro === 'morri'], ['matei1', 'Matei primeiro', (x) => x.primeiro === 'matei'],
    ['multi', '3+ kills', (x) => x.eu_k >= 3], ['zero', 'Sem kill', (x) => x.eu_k === 0], ['vivo', 'Sobrevivi', (x) => !x.eu_morreu],
    ['clutch', 'Clutch', (x) => !!x.clutch], ['pistol', 'Pistol', (x) => x.compra_meu === 'pistol'], ['eco', 'Eco / force nosso', (x) => ['eco', 'force', 'semi'].includes(x.compra_meu)],
    ['eco_ganho', 'Eco que ganhamos', (x) => x.ganhou && x.eq_inferior], ['vant', 'Vantagem desperdiçada', (x) => x.vant_desperdicada],
    ['A', 'Bomba no A', (x) => x.site === 'A'], ['B', 'Bomba no B', (x) => x.site === 'B'], ['semplant', 'Sem bomba plantada', (x) => !x.plant],
  ];
  const COMPRA = { pistol: 'pistol', eco: 'eco', force: 'force', semi: 'semi', full: 'cheio' };
  dash.draw('app-busca', (box) => {
    const B = dash.data('rounds_busca');
    if (B.status !== 'ok' || !B.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const mapas = [...new Set(B.data.map((x) => x.mapa))].sort();
    const ctl = el('div', 'br-ctl');
    const sm = el('select'); sm.append(new Option('Todos os mapas', '')); for (const m of mapas) sm.append(new Option(m, m)); sm.value = BR.mapa; sm.onchange = () => { BR.mapa = sm.value; dash.draw('app-busca'); };
    const sl = el('select'); for (const [v, r] of [['', 'CT e TR'], ['CT', 'só CT'], ['TR', 'só TR']]) sl.append(new Option(r, v)); sl.value = BR.lado; sl.onchange = () => { BR.lado = sl.value; dash.draw('app-busca'); };
    ctl.append(sm, sl);
    if (BR.f.size) { const lp = el('button', 'ai-linkb', 'limpar filtros'); lp.type = 'button'; lp.onclick = () => { BR.f.clear(); dash.draw('app-busca'); }; ctl.append(lp); }
    box.append(ctl);
    const chips = el('div', 'br-chips');
    for (const [id, rot] of FILTROS_R) { const b = el('button', 'cp-bt' + (BR.f.has(id) ? ' on' : ''), rot); b.type = 'button'; b.onclick = () => { BR.f.has(id) ? BR.f.delete(id) : BR.f.add(id); dash.draw('app-busca'); }; chips.append(b); }
    box.append(chips);
    const fs = FILTROS_R.filter(([id]) => BR.f.has(id)).map((f) => f[2]);
    const res = B.data.filter((x) => (!BR.mapa || x.mapa === BR.mapa) && (!BR.lado || x.lado === BR.lado) && fs.every((f) => f(x)));
    const vit = res.filter((x) => x.ganhou).length;
    box.append(el('div', 'ai-dica br-n', `${res.length} round${res.length === 1 ? '' : 's'}${res.length ? ` · o time venceu ${vit} (${fmt(100 * vit / res.length, 0)}%)` : ''} · todos os filtros marcados valem ao mesmo tempo`));
    const lst = el('div', 'br-lst');
    for (const x of res.slice().reverse().slice(0, 200)) {
      const b = el('button', 'br-it' + (x.ganhou ? ' v' : ' d')); b.type = 'button';
      const tags = [];
      if (x.primeiro === 'morri') tags.push('morri primeiro'); if (x.primeiro === 'matei') tags.push('matei primeiro');
      if (x.clutch) tags.push(`clutch ${x.clutch.replace('x', 'v')}`); if (x.site) tags.push(`bomba no ${x.site}`);
      b.append(el('span', 'br-res', x.ganhou ? 'V' : 'D'),
        el('span', null, `${x.mapa} ${x.data ? '· ' + x.data + ' ' : ''}· round ${x.r} · ${x.lado} · ${x.placar}`),
        el('span', 'br-k', `${x.eu_k} kill${x.eu_k === 1 ? '' : 's'} · ${x.eu_dano} dano${x.eu_morreu ? '' : ' · vivo'}`),
        el('span', 'ai-dica', `compra ${COMPRA[x.compra_meu] || x.compra_meu || '?'} contra ${COMPRA[x.compra_adv] || x.compra_adv || '?'}${tags.length ? ' · ' + tags.join(' · ') : ''}`));
      b.onclick = () => { window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(+x.r, 0, x.partida, true); const rp = document.getElementById('replay'); if (rp) rp.scrollIntoView({ behavior: 'smooth' }); };
      lst.append(b);
    }
    if (res.length > 200) lst.append(el('p', 'note', `Mostrando os 200 mais recentes de ${res.length}.`));
    box.append(lst);
  });

  // ---------- rounds sobrepostos (aba Duelos e mapa) ----------
  const SB = { mapa: '', lado: 'TR', cor: 'res' };
  dash.draw('app-sobrepostos', (box) => {
    const T = dash.data('trilhas');
    if (T.status !== 'ok' || !T.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    if (!T.data.length) { box.append(el('p', 'note', 'Nenhum round com o seu caminho registrado.')); return; }
    const cont = {}; for (const x of T.data) cont[x.mapa] = (cont[x.mapa] || 0) + 1;
    const mapas = Object.keys(cont).sort((a, b) => cont[b] - cont[a]);
    if (!mapas.includes(SB.mapa)) { const atual = (window.csAba && window.csAba.partida) ? (T.data.find((x) => String(x.partida) === partidaAtual()) || {}).mapa : ''; SB.mapa = atual && mapas.includes(atual) ? atual : mapas[0]; }
    const ctl = el('div', 'br-ctl');
    const sm = el('select'); for (const m of mapas) sm.append(new Option(`${m} (${cont[m]} rounds)`, m)); sm.value = SB.mapa; sm.onchange = () => { SB.mapa = sm.value; dash.draw('app-sobrepostos'); };
    const sl = el('select'); for (const [v, r] of [['TR', 'lado TR'], ['CT', 'lado CT']]) sl.append(new Option(r, v)); sl.value = SB.lado; sl.onchange = () => { SB.lado = sl.value; dash.draw('app-sobrepostos'); };
    const sc = el('select'); for (const [v, r] of [['res', 'cor: venceu / perdeu'], ['site', 'cor: bomba no A / B'], ['part', 'cor: uma por partida']]) sc.append(new Option(r, v)); sc.value = SB.cor; sc.onchange = () => { SB.cor = sc.value; dash.draw('app-sobrepostos'); };
    ctl.append(sm, sl, sc); box.append(ctl);
    const rs = T.data.filter((x) => x.mapa === SB.mapa && x.lado === SB.lado);
    if (!rs.length) { box.append(el('p', 'note', 'Nenhum round neste lado.')); return; }
    const radar = rs[0].radar;
    const ks = [...new Set(rs.map((x) => x.partida))];
    const PAL = ['#7cc4ff', '#f0a640', '#5fcf8a', '#e66a6a', '#c58cff', '#facc15', '#4dd0c8', '#ff8fb1'];
    const cor = (x) => SB.cor === 'res' ? (x.ganhou ? '#5fcf8a' : '#e66a6a') : SB.cor === 'site' ? (x.site === 'A' ? '#f0a640' : x.site === 'B' ? '#c58cff' : '#8a94a3') : PAL[ks.indexOf(x.partida) % PAL.length];
    let g = `<image href="/radar/${radar}.png" x="0" y="0" width="1024" height="1024" opacity=".85"/>`;
    for (const x of rs) {
      const pts = x.pts.split(';').filter(Boolean).map((p) => p.split(',').map(Number));
      if (pts.length < 2) continue;
      const d = 'M' + pts.map((p) => p.join(',')).join('L');
      const c = cor(x); const fim = pts[pts.length - 1];
      g += `<path class="sb-p" d="${d}" fill="none" stroke="${c}" stroke-width="3" stroke-opacity=".55" stroke-linejoin="round" data-k="${x.partida}" data-r="${x.r}"><title>Partida ${x.partida} · round ${x.r} · ${x.ganhou ? 'venceu' : 'perdeu'}${x.site ? ' · bomba no ' + x.site : ''} — clique para abrir no replay</title></path>`;
      g += x.morreu ? `<path d="M${fim[0] - 7},${fim[1] - 7}L${fim[0] + 7},${fim[1] + 7}M${fim[0] + 7},${fim[1] - 7}L${fim[0] - 7},${fim[1] + 7}" stroke="${c}" stroke-width="3"/>` : `<circle cx="${fim[0]}" cy="${fim[1]}" r="5" fill="${c}"/>`;
    }
    const fig = el('div', 'sb-fig'); fig.innerHTML = `<svg viewBox="0 0 1024 1024" width="100%">${g}</svg>`;
    fig.querySelectorAll('.sb-p').forEach((p) => { p.onclick = () => { window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(+p.dataset.r, 0, +p.dataset.k, true); }; });
    const lado = el('div', 'sb-lado');
    const v = rs.filter((x) => x.ganhou).length, mo = rs.filter((x) => x.morreu).length;
    lado.append(el('div', 'ai-kpi-v', `${rs.length} rounds`), el('div', 'ai-dica', `${ks.length} partida${ks.length === 1 ? '' : 's'} · time venceu ${v} · você morreu em ${mo}`));
    const lg = el('div', 'rc-lg');
    const itens = SB.cor === 'res' ? [['venceu', '#5fcf8a'], ['perdeu', '#e66a6a']] : SB.cor === 'site' ? [['bomba no A', '#f0a640'], ['bomba no B', '#c58cff'], ['sem bomba', '#8a94a3']] : ks.map((k, i) => [`partida ${k}`, PAL[i % PAL.length]]);
    for (const [rot, c] of itens) { const i = el('span'); const q = el('i'); q.style.background = c; i.append(q, document.createTextNode(rot)); lg.append(i); }
    lado.append(lg, el('p', 'note', 'Cada linha é o seu caminho em um round, do início até morrer (✕) ou o round acabar (●). Linhas que se repetem mostram rotas previsíveis; os ✕ agrupados mostram onde você costuma morrer. Clique numa linha para abrir o round no replay.'));
    const wrap = el('div', 'sb-wrap'); wrap.append(fig, lado); box.append(wrap);
  });

  // ---------- suas metas (aba Início) ----------
  const LS = { le: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, grava: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } } };
  // catálogo: os itens da nota da partida + nota geral + tempo de reação
  function seriesMetas() {
    const N = dash.data('notas'), R = dash.data('reacao');
    if (N.status !== 'ok' || !N.data) return null;
    const cat = {};
    const add = (k, nome, suf, menor, partida, ordem, v) => {
      if (v == null || isNaN(v)) return;
      const c = cat[k] || (cat[k] = { k, nome, suf, menor, pts: [] });
      c.pts.push({ partida, ordem, v: +v });
    };
    for (const p of N.data.partidas || []) {
      add('nota', 'Nota da partida', '', false, p.partida, p.ordem, p.nota);
      for (const pl of p.pilares || []) for (const it of pl.itens || []) add(it.k, it.nome, it.suf || '', !!it.menor, p.partida, p.ordem, it.v);
    }
    if (R.status === 'ok' && R.data) for (const p of R.data.partidas || []) add('reacao', 'Tempo de reação (mediana)', ' s', true, p.partida, p.ordem, p.mediana);
    for (const c of Object.values(cat)) c.pts.sort((a, b) => a.ordem - b.ordem);
    return cat;
  }
  const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const casas = (c) => (c.suf === ' s' ? 2 : 0);
  const bateu = (m, v) => (v == null ? false : m.menor ? v <= m.alvo : v >= m.alvo);
  dash.draw('app-metas', (box) => {
    const cat = seriesMetas();
    if (!cat) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    let metas = LS.le('cs-metas', []);
    const salva = () => { LS.grava('cs-metas', metas); dash.draw('app-metas'); };
    const ativas = metas.filter((m) => cat[m.k]);
    const opm = metas.filter((m) => String(m.k).startsWith('op:'));
    if (!ativas.length && !opm.length) box.append(el('p', 'note', 'Escolha 1 a 3 números para melhorar. O programa acompanha cada um partida a partida e avisa quando você chega lá (média das 3 últimas partidas).'));
    const grade = el('div', 'mt2-grade');
    for (const m of ativas) {
      const c = cat[m.k]; m.menor = c.menor;
      const ult = c.pts.slice(-3).map((x) => x.v), atual = media(ult);
      const desde = c.pts.filter((x) => x.ordem >= (m.desde || 0));
      const inicio = m.inicio != null ? m.inicio : (c.pts.length ? c.pts[0].v : null);
      const ok = bateu(m, atual);
      const card = el('div', 'mt2-card' + (ok ? ' ok' : ''));
      const top = el('div', 'mt2-top');
      top.append(el('b', null, c.nome));
      const x = el('button', 'mt2-x', '✕'); x.type = 'button'; x.title = 'Tirar esta meta'; x.onclick = () => { metas = metas.filter((y) => y !== m); salva(); };
      top.append(x); card.append(top);
      const vv = el('div', 'mt2-v'); vv.append(el('span', ok ? 'good' : '', atual == null ? '—' : fmt(atual, casas(c)) + c.suf), el('span', 'ai-dica', ` meta ${c.menor ? '≤' : '≥'} ${fmt(m.alvo, casas(c))}${c.suf}`));
      card.append(vv);
      const nb = desde.filter((p) => bateu(m, p.v)).length;
      const lp = c.pts[c.pts.length - 1];
      let msg;
      if (ok) msg = '🎯 Meta batida na média das 3 últimas partidas. Mantenha por mais algumas e troque por uma mais difícil.';
      else if (lp && bateu(m, lp.v)) msg = `✓ Bateu na última partida (${fmt(lp.v, casas(c))}${c.suf}). Falta repetir para a média chegar lá.`;
      else if (atual != null && inicio != null) { const andou = c.menor ? inicio - atual : atual - inicio; msg = `Faltam ${fmt(Math.abs(m.alvo - atual), casas(c))}${c.suf}. Quando criou a meta: ${fmt(inicio, casas(c))}${c.suf}; ${andou > 0 ? 'melhorando' : andou < 0 ? 'piorou desde então' : 'sem mudança ainda'}.`; }
      else msg = 'Aparece depois da próxima partida.';
      card.append(el('div', 'mt2-s', msg));
      // linha partida a partida com a meta tracejada
      const pts = c.pts.slice(-15);
      if (pts.length >= 2) {
        const W = 300, H = 70, M = 6;
        const vs = [...pts.map((p) => p.v), m.alvo]; const lo = Math.min(...vs), hi = Math.max(...vs), sp = (hi - lo) || 1;
        const X = (i) => M + i * (W - 2 * M) / (pts.length - 1), Y = (v) => H - M - (v - lo) / sp * (H - 2 * M);
        let g = `<line x1="${M}" x2="${W - M}" y1="${Y(m.alvo)}" y2="${Y(m.alvo)}" stroke="#facc15" stroke-dasharray="4 3"/>`;
        g += `<path d="M${pts.map((p, i) => `${X(i)},${Y(p.v)}`).join('L')}" fill="none" stroke="#7cc4ff" stroke-width="2"/>`;
        pts.forEach((p, i) => { g += `<circle cx="${X(i)}" cy="${Y(p.v)}" r="3.5" fill="${bateu(m, p.v) ? '#5fcf8a' : '#e66a6a'}"><title>Partida ${p.partida}: ${fmt(p.v, casas(c))}${c.suf}</title></circle>`; });
        const sv = el('div', 'mt2-g'); sv.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}</svg>`; card.append(sv);
      }
      card.append(el('div', 'ai-dica', `${nb} de ${desde.length} partida${desde.length === 1 ? '' : 's'} desde a criação dentro da meta`));
      grade.append(card);
    }
    for (const m of opm) window.csMetaOp(m, grade, () => { metas = metas.filter((y) => y !== m); salva(); });
    if (ativas.length || opm.length) box.append(grade);
    // adicionar
    if (ativas.length + opm.length < 5) {
      const add = el('div', 'mt2-add');
      const sel = el('select');
      const disp = Object.values(cat).filter((c) => !ativas.some((m) => m.k === c.k) && c.pts.length);
      for (const c of disp) { const a = media(c.pts.slice(-3).map((x) => x.v)); sel.append(new Option(`${c.nome} (hoje ${fmt(a, casas(c))}${c.suf})`, c.k)); }
      const og = document.createElement('optgroup'); og.label = 'Comportamentos (acertos por oportunidade)'; for (const [k, o] of Object.entries(OPS)) if (!opm.some((m) => m.k === 'op:' + k)) og.append(new Option(o.tit, 'op:' + k)); sel.append(og);
      const inp = el('input'); inp.type = 'number'; inp.step = 'any'; inp.className = 'mt2-in'; inp.setAttribute('aria-label', 'Alvo');
      const rot = el('span', 'ai-dica');
      const sugere = () => { if (sel.value.startsWith('op:')) { inp.value = 70; rot.textContent = '% de acerto nas oportunidades'; return; } const c = cat[sel.value]; if (!c) return; const a = media(c.pts.slice(-3).map((x) => x.v)); let alvo;
        if (c.suf === '%') alvo = c.menor ? Math.max(0, Math.round(a - 5)) : Math.min(100, Math.round(a + 5));
        else if (c.suf === ' s') alvo = Math.max(0.1, +(a - 0.03).toFixed(2));
        else alvo = Math.round(c.menor ? a * 0.9 : a * 1.1);
        inp.value = alvo; rot.textContent = c.menor ? 'quanto menor, melhor' : 'quanto maior, melhor'; };
      sel.onchange = sugere; sugere();
      const b = el('button', 'ai-tre-b', '+ Criar meta'); b.type = 'button';
      b.onclick = () => { if (sel.value.startsWith('op:')) { const v = parseFloat(String(inp.value).replace(',', '.')); metas.push({ k: sel.value, alvo: isNaN(v) ? 70 : v, criada: Date.now() }); salva(); return; } const c = cat[sel.value]; const v = parseFloat(String(inp.value).replace(',', '.')); if (!c || isNaN(v)) return;
        metas.push({ k: c.k, alvo: v, menor: c.menor, inicio: media(c.pts.slice(-3).map((x) => x.v)), desde: (c.pts[c.pts.length - 1] || {}).ordem + 1 || 0, criada: Date.now() }); salva(); };
      add.append(el('b', null, 'Nova meta:'), sel, inp, rot, b);
      if (!ativas.length && disp.length) {
        const sug = el('button', 'ai-linkb', 'ou sugerir 3 metas pelos seus pontos mais fracos'); sug.type = 'button';
        sug.onclick = () => {
          const N = dash.data('notas').data.partidas || []; const nota = {};
          for (const p of N.slice(-5)) for (const pl of p.pilares || []) for (const it of pl.itens || []) if (it.nota != null) (nota[it.k] = nota[it.k] || []).push(it.nota);
          const fracos = Object.entries(nota).map(([k, v]) => [k, media(v)]).filter(([k]) => cat[k]).sort((a, b) => a[1] - b[1]).slice(0, 3);
          for (const [k] of fracos) { sel.value = k; sugere(); b.onclick(); }
        };
        add.append(sug);
      }
      box.append(add);
    }
  });

  // ---------- melhores momentos (aba Replay) ----------
  const MM = { tipo: '' };
  function momentos() {
    const K = dash.data('kills_all'), P = dash.data('placar'), RD = dash.data('rounds_deb'), PA = dash.data('partidas');
    if ([K, P, RD].some((d) => d.status !== 'ok' || !d.data)) return null;
    const eu = {}; for (const x of P.data) if (x.eu === true || x.eu === 'True' || x.eu === 'true') eu[+x.partida] = x.nome;
    const info = {}; if (PA.status === 'ok' && PA.data) for (const p of PA.data) info[+p.partida] = p;
    const meus = {};
    for (const k of K.data) { if (eu[+k.partida] !== k.a || k.valida === false || k.valida === 'False' || k.pos_round === true || k.pos_round === 'True') continue; (meus[`${k.partida}|${k.r}`] = meus[`${k.partida}|${k.r}`] || []).push(k); }
    const rd = {}; for (const r of RD.data) rd[`${r.partida}|${r.r}`] = r;
    const out = [];
    for (const [ch, ks] of Object.entries(meus)) {
      ks.sort((a, b) => a.t - b.t);
      const [k, r] = ch.split('|').map(Number); const R = rd[ch] || {}; const p = info[k] || {};
      const base = { partida: k, r, mapa: p.mapa || '', data: p.data || '', ganhou: R.ganhou === true || R.ganhou === 'True', lado: R.lado || '' };
      const hs = ks.filter((x) => x.hs === true || x.hs === 'True').length;
      const ARMA_N = { m4a1_silencer: 'M4A1-S', m4a1: 'M4A4', ak47: 'AK-47', galilar: 'Galil', famas: 'FAMAS', awp: 'AWP', ssg08: 'Scout', deagle: 'Deagle', usp_silencer: 'USP-S', hkp2000: 'P2000', glock: 'Glock', p250: 'P250', mac10: 'MAC-10', mp9: 'MP9', sg556: 'SG 553', aug: 'AUG', tec9: 'Tec-9', fiveseven: 'Five-SeveN', cz75a: 'CZ75', elite: 'Dual Berettas', revolver: 'R8', ump45: 'UMP-45', p90: 'P90', mp7: 'MP7', inferno: 'fogo', hegrenade: 'HE', knife: 'faca' };
      const an = (a) => ARMA_N[a] || a;
      const armas = [...new Set(ks.map((x) => an(x.arma)))].join(', ');
      const t0 = Math.max(0, ks[0].t - 4), t1 = ks[ks.length - 1].t + 2;
      const cl = String(R.clutch || '');
      if (cl && base.ganhou) { const n = +cl.split('x')[1] || 1; out.push({ ...base, tipo: 'clutch', tit: `Clutch 1v${n} vencido`, pts: 60 + 10 * n + ks.length, t0, t1, sub: `${ks.length} kill${ks.length === 1 ? '' : 's'} · ${armas}` }); }
      if (ks.length >= 3) out.push({ ...base, tipo: 'multi', tit: ks.length >= 5 ? 'ACE' : `${ks.length} kills no round`, pts: [0, 0, 0, 50, 80, 100][Math.min(5, ks.length)] + hs, t0, t1, sub: `${hs} na cabeça · ${armas} · em ${fmt(ks[ks.length - 1].t - ks[0].t, 0)} s` });
      const ab = ks.find((x) => x.abertura === true || x.abertura === 'True');
      if (ab && ks.length < 3 && !(cl && base.ganhou)) out.push({ ...base, tipo: 'abertura', tit: 'Kill de abertura', pts: 20 + (ab.hs === true || ab.hs === 'True' ? 3 : 0) + (base.ganhou ? 5 : 0), t0: Math.max(0, ab.t - 4), t1: ab.t + 2, sub: `em ${ab.v} · ${an(ab.arma)}${ab.hs === true || ab.hs === 'True' ? ' · cabeça' : ''}` });
    }
    return out.sort((a, b) => b.pts - a.pts || b.partida - a.partida);
  }
  window.csAbreMomento = (x, gravar) => {
    window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(+x.r, x.t0, x.partida, true);
    const rp = document.getElementById('replay'); if (rp) rp.scrollIntoView({ behavior: 'smooth' });
    if (gravar) setTimeout(() => { if (document.getElementById('ai-grava')) document.getElementById('ai-grava').remove(); window.csGravarLance({ antes: 0, depois: Math.min(60, Math.max(3, Math.ceil(x.t1 - x.t0))) }); }, 1800);
  };
  dash.draw('app-momentos', (box) => {
    const L = momentos();
    if (!L) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    if (!L.length) { box.append(el('p', 'note', 'Nenhum multi-kill, clutch ou kill de abertura encontrado ainda.')); return; }
    const ctl = el('div', 'cp-ctl');
    const n = (t) => L.filter((x) => !t || x.tipo === t).length;
    for (const [v, rot] of [['', 'Todos'], ['multi', '3+ kills'], ['clutch', 'Clutches'], ['abertura', 'Aberturas']]) { if (v && !n(v)) continue; const b = el('button', 'cp-bt' + (MM.tipo === v ? ' on' : ''), `${rot} · ${n(v)}`); b.type = 'button'; b.onclick = () => { MM.tipo = v; dash.draw('app-momentos'); }; ctl.append(b); }
    box.append(ctl);
    const lst = el('div', 'br-lst');
    const ICO = { multi: '🔥', clutch: '🧊', abertura: '⚡' };
    for (const x of L.filter((y) => !MM.tipo || y.tipo === MM.tipo).slice(0, 40)) {
      const it = el('div', 'mm-it');
      it.append(el('span', 'mm-ico', ICO[x.tipo]), el('div', 'mm-t', null));
      const tx = it.lastChild; tx.append(el('b', null, x.tit), el('div', 'ai-dica', `${x.mapa} ${x.data ? '· ' + x.data + ' ' : ''}· round ${x.r} · ${x.lado}${x.ganhou ? ' · venceu' : ' · perdeu'} · ${x.sub}`));
      const bs = el('div', 'pl3-bs');
      const v = el('button', 'ai-tre-b', '▶ Ver'); v.type = 'button'; v.onclick = () => window.csAbreMomento(x, false);
      const g = el('button', 'ai-tre-b', '🎬 Gravar MP4'); g.type = 'button'; g.onclick = () => window.csAbreMomento(x, true);
      bs.append(v, g); it.append(bs); lst.append(it);
    }
    box.append(lst);
    box.append(el('p', 'note', 'Ordenados do mais impressionante para o menos: ACE, 4 kills, clutches vencidos (quanto mais inimigos, mais alto), 3 kills e kills de abertura. "Gravar MP4" abre o round no replay e já prepara o gravador do início ao fim do lance; o vídeo vai para Vídeos › Analisador CS2.'));
  });

  // ---------- Comparar rounds: uma seleção (filtros + região do radar + janela de tempo) estudada de vários jeitos ----------
  const CR = { fonte: 'meu', time: '', jog: '', advs: false, mapa: '', lado: '', f: new Set(), nos: '', eles: '', colega: '', quem: 'eu', jan: [0, 115], ret: null, modo: 'caminhos', calor: 'rounds', gq: 'time', cols: false, ab: [], tf: null, alin: 'inicio', t: 0 };
  const CR_PAL = ['#7cc4ff', '#f0a640', '#5fcf8a', '#e66a6a', '#c58cff', '#facc15', '#4dd0c8', '#ff8fb1', '#a3e635', '#fb923c'];
  const crCh = (x) => (x.nome_pro ? `${x.partida}|${x.r}|${x.nome_pro}` : `${x.partida}|${x.r}`);
  const crChR = (x) => `${x.partida}|${x.r}`;
  const crSep = (v) => (Array.isArray(v) ? v.map(([nome, pts]) => ({ nome, pts: crPts(pts) })) : String(v || '').split('#').filter(Boolean).map((c) => { const i = c.lastIndexOf('|'); return { nome: c.slice(0, i), pts: crPts(c.slice(i + 1)) }; }));
  const crPts = (s) => String(s || '').split(';').map((p) => (p ? p.split(',').map(Number) : null));
  const dentroRet = (p, R) => p && p[0] >= R.x0 && p[0] <= R.x1 && p[1] >= R.y0 && p[1] <= R.y1;
  const COMPRA_N = { pistol: 'pistol', eco: 'eco', force: 'force', semi: 'semi', full: 'cheia' };
  function crChegada(eu, cols, advs, euNome) {
    if (!CR.ret) return { chegada: null, quemCh: '' };
    const [a, b] = CR.jan;
    const cand = CR.quem === 'eu' ? [{ nome: euNome, pts: eu }] : CR.quem === 'col' && CR.colega ? cols.filter((c) => c.nome === CR.colega) : CR.quem === 'adv' ? advs : [{ nome: euNome, pts: eu }, ...cols];
    let chegada = null, quemCh = '';
    for (const c of cand) for (let i = Math.max(0, Math.floor(a)); i <= Math.min(c.pts.length - 1, b); i++) if (dentroRet(c.pts[i], CR.ret)) { if (chegada == null || i < chegada) { chegada = i; quemCh = c.nome; } break; }
    return { chegada, quemCh };
  }
  // demos profissionais: cada item é um jogador num round
  function crSelecaoPro() {
    const T = dash.data('trilhas_pro');
    if (T.status !== 'ok' || !T.data) return null;
    const rows = T.data.rows || [];
    const mapas = {}; for (const x of rows) mapas[x.mapa] = (mapas[x.mapa] || 0) + 1;
    for (const m in mapas) mapas[m] = Math.round(mapas[m] / 10);
    const lista = Object.keys(mapas).sort((a, b) => mapas[b] - mapas[a]);
    if (!lista.includes(CR.mapa)) CR.mapa = lista[0] || '';
    const doMapa = rows.filter((x) => x.mapa === CR.mapa);
    const porRound = {}; for (const x of doMapa) (porRound[`${x.k}|${x.r}`] = porRound[`${x.k}|${x.r}`] || []).push(x);
    const base = doMapa.filter((x) => (!CR.lado || x.lado === CR.lado) && (!CR.time || x.time === CR.time) && (!CR.jog || x.nome === CR.jog));
    const sel = [];
    for (const x of base) {
      const outros = porRound[`${x.k}|${x.r}`].filter((y) => y !== x);
      const eu = crPts(x.pts);
      const cols = outros.filter((y) => y.time === x.time).map((y) => ({ nome: y.nome, pts: crPts(y.pts) }));
      const advs = outros.filter((y) => y.time !== x.time).map((y) => ({ nome: y.nome, pts: crPts(y.pts) }));
      const ch = crChegada(eu, cols, advs, x.nome);
      if (CR.ret && ch.chegada == null) continue;
      sel.push({ partida: x.k, r: x.r, nome_pro: x.nome, time: x.time, lado: x.lado, ganhou: x.ganhou, mapa: x.mapa, data: x.time, placar: '', eu, cols, advs,
        morreuT: x.morreu ? eu.length - 1 : null, chegada: ch.chegada, quemCh: ch.quemCh, radar: x.radar, eu_k: 0, compra_meu: '', compra_adv: '' });
    }
    return { sel, base, semDados: [], mapas, lista, radar: (doMapa[0] || {}).radar, pro: true, doMapa };
  }
  function crSelecao() {
    if (CR.fonte === 'pro') return crSelecaoPro();
    const B = dash.data('rounds_busca'), T = dash.data('trilhas');
    if (B.status !== 'ok' || !B.data || T.status !== 'ok' || !T.data) return null;
    const tri = {}; for (const x of T.data) tri[crCh(x)] = x;
    const mapas = {}; for (const x of B.data) mapas[x.mapa] = (mapas[x.mapa] || 0) + 1;
    const lista = Object.keys(mapas).sort((a, b) => mapas[b] - mapas[a]);
    if (!lista.includes(CR.mapa)) CR.mapa = lista[0] || '';
    const fs = FILTROS_R.filter(([id]) => CR.f.has(id)).map((f) => f[2]);
    const base = B.data.filter((x) => x.mapa === CR.mapa && (!CR.lado || x.lado === CR.lado) && (!CR.nos || x.compra_meu === CR.nos) && (!CR.eles || x.compra_adv === CR.eles)
      && (!CR.colega || (x.colegas || []).includes(CR.colega)) && fs.every((f) => f(x)));
    const [a, b] = CR.jan;
    const sel = [], semDados = [];
    for (const x of base) {
      const t = tri[crCh(x)];
      if (!t) { semDados.push(x); continue; }
      const eu = crPts(t.pts);
      const cols = crSep(t.col), advs = crSep(t.adv);
      const ch = crChegada(eu, cols, advs, 'você');
      if (CR.ret && ch.chegada == null) continue;
      sel.push({ ...x, eu, cols, advs, morreuT: t.morreu ? eu.length - 1 : null, chegada: ch.chegada, quemCh: ch.quemCh, radar: t.radar || x.radar });
    }
    return { sel, base, semDados, mapas, lista, radar: (sel[0] || base[0] || B.data.find((x) => x.mapa === CR.mapa) || {}).radar };
  }
  function crTimings(S) {
    const K = dash.data('kills_all'), RD = dash.data('rounds_deb');
    const ks = {}; if (K.status === 'ok' && K.data) for (const k of K.data) { if (k.valida === false || k.valida === 'False') continue; const c = crCh(k); if (ks[c] == null || k.t < ks[c]) ks[c] = +k.t; }
    const pl = {}; if (RD.status === 'ok' && RD.data) for (const r of RD.data) if (r.plant !== '' && r.plant != null) pl[crCh(r)] = +r.plant;
    const ev = CR.fonte === 'pro' ? [['morte', 'Morte do jogador', (x) => x.morreuT]] : [['contato', 'Primeira kill do round', (x) => ks[crChR(x)]], ['plant', 'Plant da bomba', (x) => pl[crChR(x)]], ['morte', 'Sua morte', (x) => x.morreuT]];
    if (CR.ret) ev.unshift(['chegada', 'Chegada à região marcada', (x) => x.chegada]);
    return ev.map(([k, rot, f]) => ({ k, rot, v: S.sel.map((x) => ({ x, t: f(x) })).filter((o) => o.t != null && !isNaN(o.t)) }));
  }
  function crSvgPonto(svg, ev) { const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); return [Math.max(0, Math.min(1024, q.x)), Math.max(0, Math.min(1024, q.y))]; }
  dash.draw('app-comparar', (box) => {
    const S0 = crSelecao();
    if (!S0) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    if (!S0.lista.length) { box.append(el('p', 'note', 'Nenhuma partida analisada ainda.')); return; }
    const redesenha = () => dash.draw('app-comparar');
    let S = S0;
    // filtro de tempo vindo do gráfico de timings
    if (CR.tf) { const TM = crTimings(S).find((e) => e.k === CR.tf.k); const ok = new Set((TM ? TM.v : []).filter((o) => o.t >= CR.tf.lo && o.t < CR.tf.hi).map((o) => crCh(o.x))); S = { ...S, sel: S.sel.filter((x) => ok.has(crCh(x))) }; }
    // ---- fonte: suas partidas ou demos profissionais
    const fz = el('div', 'cp-ctl');
    for (const [v, r] of [['meu', 'Minhas partidas'], ['pro', 'Demos profissionais']]) { const b = el('button', 'cp-bt' + (CR.fonte === v ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { if (CR.fonte === v) return; CR.fonte = v; CR.mapa = ''; CR.ret = null; CR.ab = []; CR.tf = null; CR.time = ''; CR.jog = ''; CR.colega = ''; CR.quem = 'eu'; CR.f.clear(); redesenha(); }; fz.append(b); }
    box.prepend(fz);
    // ---- barra de filtros
    const f1 = el('div', 'br-ctl');
    const mk = (opts, val, on) => { const s_ = el('select'); for (const [v, r] of opts) s_.append(new Option(r, v)); s_.value = val; s_.onchange = () => { on(s_.value); CR.ab = []; CR.tf = null; redesenha(); }; return s_; };
    f1.append(mk(S0.lista.map((m) => [m, `${m} (${S0.mapas[m]} rounds)`]), CR.mapa, (v) => { CR.mapa = v; CR.ret = null; CR.colega = ''; CR.time = ''; CR.jog = ''; }));
    f1.append(mk([['', 'CT e TR'], ['CT', 'só CT'], ['TR', 'só TR']], CR.lado, (v) => { CR.lado = v; }));
    if (S0.pro) {
      const times = [...new Set(S0.doMapa.map((x) => x.time))].sort();
      const jogs = [...new Set(S0.doMapa.filter((x) => !CR.time || x.time === CR.time).map((x) => x.nome))].sort((a, b) => a.localeCompare(b));
      f1.append(mk([['', 'os dois times'], ...times.map((t) => [t, t])], CR.time, (v) => { CR.time = v; CR.jog = ''; }), mk([['', 'qualquer jogador'], ...jogs.map((j) => [j, j])], CR.jog, (v) => { CR.jog = v; }));
      box.append(f1);
      box.append(el('div', 'ai-dica', 'Cada item é um jogador em um round. Ex.: escolha a Mirage, lado CT, um jogador e marque o B no radar para ver os rounds em que ele jogou de âncora ali.'));
    }
    if (!S0.pro) {
    const cp = [['', 'qualquer'], ['pistol', 'pistol'], ['eco', 'eco'], ['force', 'force'], ['semi', 'semi'], ['full', 'cheia']];
    f1.append(el('span', 'ai-dica', 'nossa compra'), mk(cp, CR.nos, (v) => { CR.nos = v; }), el('span', 'ai-dica', 'deles'), mk(cp, CR.eles, (v) => { CR.eles = v; }));
    const colegas = {}; for (const x of S0.base.length ? S0.base : []) for (const c of x.colegas || []) colegas[c] = (colegas[c] || 0) + 1;
    for (const x of (dash.data('rounds_busca').data || []).filter((y) => y.mapa === CR.mapa)) for (const c of x.colegas || []) colegas[c] = colegas[c] || 0;
    f1.append(el('span', 'ai-dica', 'com'), mk([['', 'qualquer colega'], ...Object.keys(colegas).sort((a, b) => colegas[b] - colegas[a]).map((c) => [c, c])], CR.colega, (v) => { CR.colega = v; if (!v && CR.quem === 'col') CR.quem = 'eu'; }));
    box.append(f1);
    const chips = el('div', 'br-chips');
    for (const [id, rot] of FILTROS_R) { const b = el('button', 'cp-bt' + (CR.f.has(id) ? ' on' : ''), rot); b.type = 'button'; b.onclick = () => { CR.f.has(id) ? CR.f.delete(id) : CR.f.add(id); CR.ab = []; CR.tf = null; redesenha(); }; chips.append(b); }
    box.append(chips);
    }
    // janela de tempo e região
    const f2 = el('div', 'br-ctl');
    const ja = el('input'), jb = el('input'); for (const [i, v] of [[ja, CR.jan[0]], [jb, CR.jan[1]]]) { i.type = 'number'; i.min = 0; i.max = 115; i.step = 5; i.value = v; i.className = 'mt2-in'; i.onchange = () => { CR.jan = [Math.max(0, +ja.value || 0), Math.max(+ja.value || 0, +jb.value || 115)]; CR.tf = null; redesenha(); }; }
    f2.append(el('span', 'ai-dica', 'janela do round: de'), ja, el('span', 'ai-dica', 'a'), jb, el('span', 'ai-dica', 's após o congelamento'));
    for (const [a, b, r] of [[0, 25, 'primeiros 25 s'], [0, 115, 'round todo']]) { const q = el('button', 'ai-linkb', r); q.type = 'button'; q.onclick = () => { CR.jan = [a, b]; CR.tf = null; redesenha(); }; f2.append(q); }
    if (CR.ret) {
      const qOps = S0.pro ? [['eu', CR.jog ? `passou ${CR.jog}` : 'passou o jogador'], ['todos', 'passou ele ou alguém do time'], ['adv', 'passou um adversário']] : [['eu', 'passei eu'], ['todos', 'passou eu ou um colega'], ...(CR.colega ? [['col', `passou ${CR.colega}`]] : []), ['adv', 'passou um adversário']];
      f2.append(el('span', 'cr-reg', '▭ região marcada'), mk(qOps, CR.quem, (v) => { CR.quem = v; }));
      const lp = el('button', 'ai-linkb', 'tirar região'); lp.type = 'button'; lp.onclick = () => { CR.ret = null; CR.tf = null; redesenha(); }; f2.append(lp);
    } else f2.append(el('span', 'ai-dica', '· arraste no radar para marcar uma região'));
    box.append(f2);
    // recortes salvos
    const rec = LS.le('cs-recortes', []);
    if (rec.length) {
      const rr = el('div', 'br-chips'); rr.append(el('span', 'ai-dica', 'Recortes salvos:'));
      for (const r of rec) { const b = el('button', 'cp-bt', `★ ${r.nome}`); b.type = 'button'; b.title = 'Aplicar de novo (inclui as partidas novas)';
        b.onclick = () => { Object.assign(CR, r.cr, { f: new Set(r.cr.f || []), ab: [], tf: null }); redesenha(); };
        const x = el('button', 'mt2-x', '✕'); x.type = 'button'; x.title = 'Apagar recorte'; x.onclick = () => { LS.grava('cs-recortes', rec.filter((y) => y !== r)); redesenha(); };
        rr.append(b, x); }
      box.append(rr);
    }
    // contadores
    const np = new Set(S.sel.map((x) => x.partida)).size, vit = S.sel.filter((x) => x.ganhou).length;
    const cont = el('div', 'cr-cont');
    cont.append(el('b', null, S0.pro ? `${S.sel.length} jogada${S.sel.length === 1 ? '' : 's'} (jogador em um round) de ${np} demo${np === 1 ? '' : 's'}` : `${S.sel.length} round${S.sel.length === 1 ? '' : 's'} de ${np} partida${np === 1 ? '' : 's'}`),
      el('span', null, S.sel.length ? ` · time venceu ${vit} (${fmt(100 * vit / S.sel.length, 0)}%)` : ''),
      el('span', 'ai-dica', `${S0.base.length} passaram nos filtros${CR.ret ? `, ${S0.sel.length} passaram pela região` : ''}${S0.semDados.length ? ` · ${S0.semDados.length} sem caminho registrado (fora da conta)` : ''}${CR.tf ? ` · só os de ${CR.tf.rot}` : ''}`));
    if (CR.tf) { const q = el('button', 'ai-linkb', 'tirar filtro de tempo'); q.type = 'button'; q.onclick = () => { CR.tf = null; redesenha(); }; cont.append(q); }
    box.append(cont);
    // modos
    const md = el('div', 'cp-ctl');
    for (const [v, r] of [['caminhos', 'Caminhos'], ['calor', 'Mapa de calor'], ['timings', 'Timings'], ['granadas', 'Granadas']]) { const b = el('button', 'cp-bt' + (CR.modo === v ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { CR.modo = v; redesenha(); }; md.append(b); }
    box.append(md);
    const wrap = el('div', 'cr-wrap');
    const esq = el('div', 'cr-esq'), dir = el('div', 'cr-dir');
    wrap.append(esq, dir); box.append(wrap);
    const [ja_, jb_] = CR.jan;
    const corR = (x, i) => (S.sel.length <= 10 ? CR_PAL[i % CR_PAL.length] : x.ganhou ? '#5fcf8a' : '#e66a6a');
    // ---- radar
    const radarSvg = (conteudo) => {
      const fig = el('div', 'sb-fig cr-fig');
      fig.innerHTML = `<svg viewBox="0 0 1024 1024" width="100%"><image href="/radar/${S.radar}.png" x="0" y="0" width="1024" height="1024" opacity=".85"/>${conteudo}${CR.ret ? `<rect x="${CR.ret.x0}" y="${CR.ret.y0}" width="${CR.ret.x1 - CR.ret.x0}" height="${CR.ret.y1 - CR.ret.y0}" fill="rgba(250,204,21,.08)" stroke="#facc15" stroke-width="3" stroke-dasharray="10 6" pointer-events="none"/>` : ''}<rect class="cr-drag" x="0" y="0" width="0" height="0" fill="rgba(250,204,21,.15)" stroke="#facc15" stroke-width="3" pointer-events="none"/></svg>`;
      const svg = fig.querySelector('svg'), dr = svg.querySelector('.cr-drag');
      let ini = null;
      svg.addEventListener('pointerdown', (ev) => { if (ev.target.closest('[data-k]') && CR.modo !== 'calor') return; ini = crSvgPonto(svg, ev); svg.setPointerCapture(ev.pointerId); });
      svg.addEventListener('pointermove', (ev) => { if (!ini) return; const p = crSvgPonto(svg, ev); dr.setAttribute('x', Math.min(ini[0], p[0])); dr.setAttribute('y', Math.min(ini[1], p[1])); dr.setAttribute('width', Math.abs(p[0] - ini[0])); dr.setAttribute('height', Math.abs(p[1] - ini[1])); });
      svg.addEventListener('pointerup', (ev) => { if (!ini) return; const p = crSvgPonto(svg, ev); const a = ini; ini = null;
        if (Math.abs(p[0] - a[0]) > 12 && Math.abs(p[1] - a[1]) > 12) { CR.ret = { x0: Math.min(a[0], p[0]), y0: Math.min(a[1], p[1]), x1: Math.max(a[0], p[0]), y1: Math.max(a[1], p[1]) }; CR.ab = []; CR.tf = null; redesenha(); }
        else { const t = ev.target.closest('[data-k]'); if (t) t.dispatchEvent(new CustomEvent('escolhe')); } });
      return fig;
    };
    const abToggle = (ch) => { CR.ab = CR.ab.includes(ch) ? CR.ab.filter((y) => y !== ch) : [...CR.ab, ch].slice(-2); redesenha(); };
    if (CR.modo === 'caminhos') {
      let g = '';
      S.sel.forEach((x, i) => {
        const c = corR(x, i), on = !CR.ab.length || CR.ab.includes(crCh(x));
        const trecho = (pts) => { const q = pts.slice(Math.floor(ja_), Math.ceil(jb_) + 1).filter(Boolean); return q.length > 1 ? 'M' + q.map((p) => p.join(',')).join('L') : ''; };
        if (CR.cols) for (const col of x.cols) { const d = trecho(col.pts); if (d) g += `<path d="${d}" fill="none" stroke="${c}" stroke-width="2" stroke-opacity="${on ? 0.3 : 0.08}" stroke-dasharray="6 5" pointer-events="none"/>`; }
        if (CR.advs) for (const ad of x.advs || []) { const d = trecho(ad.pts); if (d) g += `<path d="${d}" fill="none" stroke="#e66a6a" stroke-width="2" stroke-opacity="${on ? 0.35 : 0.06}" stroke-dasharray="3 5" pointer-events="none"><title>${ad.nome}</title></path>`; }
        const d = trecho(x.eu); if (!d) return;
        g += `<path class="sb-p" data-k="${crCh(x)}" d="${d}" fill="none" stroke="${c}" stroke-width="${CR.ab.includes(crCh(x)) ? 6 : 3}" stroke-opacity="${on ? 0.75 : 0.12}" stroke-linejoin="round"><title>${x.nome_pro ? `${x.nome_pro} (${x.time}) · ` : `Partida ${x.partida} · `}round ${x.r} · ${x.ganhou ? 'venceu' : 'perdeu'} — clique para marcar na comparação A/B</title></path>`;
        if (x.morreuT != null && x.morreuT >= ja_ && x.morreuT <= jb_) { const p = x.eu[x.morreuT] || x.eu.filter(Boolean).slice(-1)[0]; if (p) g += `<path d="M${p[0] - 8},${p[1] - 8}L${p[0] + 8},${p[1] + 8}M${p[0] + 8},${p[1] - 8}L${p[0] - 8},${p[1] + 8}" stroke="${c}" stroke-width="3" opacity="${on ? 1 : 0.2}" pointer-events="none"/>`; }
        if (x.chegada != null) { const p = (x.quemCh === 'você' || x.quemCh === x.nome_pro ? x.eu : ([...x.cols, ...(x.advs || [])].find((y) => y.nome === x.quemCh) || {}).pts || [])[x.chegada]; if (p) g += `<circle cx="${p[0]}" cy="${p[1]}" r="7" fill="none" stroke="${c}" stroke-width="3" opacity="${on ? 1 : 0.2}" pointer-events="none"/>`; }
      });
      const fig = radarSvg(g); esq.append(fig);
      fig.querySelectorAll('.sb-p').forEach((p) => p.addEventListener('escolhe', () => abToggle(p.dataset.k)));
      const op = el('label', 'cr-op'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = CR.cols; cb.onchange = () => { CR.cols = cb.checked; redesenha(); }; op.append(cb, document.createTextNode(' mostrar os colegas (tracejado)')); esq.append(op);
      const op2 = el('label', 'cr-op'); const cb2 = el('input'); cb2.type = 'checkbox'; cb2.checked = CR.advs; cb2.onchange = () => { CR.advs = cb2.checked; redesenha(); }; op2.append(cb2, document.createTextNode(' mostrar os adversários (vermelho pontilhado)')); esq.append(op2);
      esq.append(el('div', 'ai-dica', `${S.sel.length <= 10 ? 'Uma cor por item (lista ao lado).' : 'Verde = round vencido, vermelho = perdido.'} ✕ = onde ${S0.pro ? 'o jogador' : 'você'} morreu; ○ = chegada à região.`));
    } else if (CR.modo === 'calor') {
      const C = 32, N = S.sel.length; const vis = {}, seg = {};
      for (const x of S.sel) { const vi = new Set(); const fontes = CR.quem === 'adv' ? (x.advs || []).map((c) => c.pts) : CR.quem === 'todos' ? [x.eu, ...x.cols.map((c) => c.pts)] : CR.quem === 'col' && CR.colega ? [(x.cols.find((c) => c.nome === CR.colega) || {}).pts || []] : [x.eu];
        for (const pts of fontes) for (let i = Math.floor(ja_); i <= Math.min(pts.length - 1, jb_); i++) { const p = pts[i]; if (!p) continue; const k = `${Math.floor(p[0] / C)},${Math.floor(p[1] / C)}`; vi.add(k); seg[k] = (seg[k] || 0) + 1; }
        for (const k of vi) vis[k] = (vis[k] || 0) + 1; }
      const val = CR.calor === 'rounds' ? vis : seg; const mx = Math.max(1, ...Object.values(val));
      let g = '';
      for (const [k, v] of Object.entries(val)) { const [cx, cy] = k.split(',').map(Number); const f = v / mx;
        g += `<rect class="cr-cel" data-cel="${k}" x="${cx * C}" y="${cy * C}" width="${C}" height="${C}" fill="rgb(${Math.round(255 * Math.min(1, 0.4 + f))},${Math.round(200 * (1 - f))},40)" fill-opacity="${0.15 + 0.6 * f}"><title>Visitado em ${vis[k] || 0} de ${N} rounds · ${seg[k] || 0} s no total — clique para marcar como região</title></rect>`; }
      const fig = radarSvg(g); esq.append(fig);
      fig.querySelectorAll('.cr-cel').forEach((r) => r.addEventListener('click', () => { const [cx, cy] = r.dataset.cel.split(',').map(Number); CR.ret = { x0: cx * C - C, y0: cy * C - C, x1: cx * C + 2 * C, y1: cy * C + 2 * C }; CR.tf = null; redesenha(); }));
      const qq = el('div', 'cp-ctl'); for (const [v, r] of [['eu', S0.pro ? 'jogador' : 'você'], ['todos', S0.pro ? 'time dele' : 'você e o time'], ['adv', 'adversários']]) { const b = el('button', 'cp-bt' + (CR.quem === v ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { CR.quem = v; redesenha(); }; qq.append(b); }
      esq.append(qq);
      const cc = el('div', 'cp-ctl'); for (const [v, r] of [['rounds', 'em quantos rounds passou'], ['tempo', 'tempo parado ali']]) { const b = el('button', 'cp-bt' + (CR.calor === v ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { CR.calor = v; redesenha(); }; cc.append(b); }
      esq.append(cc, el('div', 'ai-dica', `${CR.quem === 'adv' ? 'Os adversários' : CR.quem === 'todos' ? (S0.pro ? 'O jogador e o time dele' : 'Você e os colegas') : CR.quem === 'col' ? CR.colega : S0.pro ? (CR.jog || 'Os jogadores escolhidos') : 'Você'}. "Em quantos rounds" conta cada round uma vez; "tempo parado" soma os segundos e pode esquentar um lugar onde você ficou muito tempo em um único round. Passe o mouse num quadrado para ver os dois números; clique para marcar a região.`));
    } else if (CR.modo === 'timings') {
      const TM = crTimings(S0.sel.length && CR.tf ? { sel: S0.sel } : S);
      const tab = el('div', 'cr-tim');
      for (const e of TM) {
        const row = el('div', 'cr-tr'); row.append(el('b', null, `${e.rot}`), el('span', 'ai-dica', e.v.length ? ` ${e.v.length} rounds · mediana ${fmt(e.v.map((o) => o.t).sort((a, b) => a - b)[Math.floor(e.v.length / 2)], 0)} s` : ' sem casos'));
        const bins = {}; for (const o of e.v) { const b = Math.min(22, Math.floor(o.t / 5)); (bins[b] = bins[b] || []).push(o); }
        const mx = Math.max(1, ...Object.values(bins).map((v) => v.length));
        const bar = el('div', 'cr-hist');
        for (let b = 0; b <= 22; b++) { const v = bins[b] || []; const c = el('button', 'cr-bin' + (CR.tf && CR.tf.k === e.k && CR.tf.lo === b * 5 ? ' on' : '')); c.type = 'button'; c.title = `${b * 5}–${b * 5 + 5} s: ${v.length} round${v.length === 1 ? '' : 's'} — clique para estudar só estes`;
          const i = el('i'); i.style.height = (100 * v.length / mx) + '%'; i.style.background = v.length ? `rgba(124,196,255,${0.35 + 0.65 * v.length / mx})` : 'transparent'; c.append(i);
          if (v.length) c.onclick = () => { CR.tf = { k: e.k, lo: b * 5, hi: b * 5 + 5, rot: `${e.rot.toLowerCase()} entre ${b * 5} e ${b * 5 + 5} s` }; redesenha(); };
          bar.append(c); }
        const ax = el('div', 'cr-ax'); for (const t of [0, 25, 50, 75, 100]) { const q = el('span', null, `${t}s`); q.style.left = (100 * t / 115) + '%'; ax.append(q); }
        row.append(bar, ax); tab.append(row);
      }
      esq.append(tab, el('div', 'ai-dica', 'Cada barra = 5 segundos do relógio do round (após o congelamento). Clique numa barra para ver só aqueles rounds na lista e nos outros modos.'));
    } else {
      let gs;
      if (S0.pro) {
        const TP = dash.data('trilhas_pro'); const chs = new Set(S.sel.map(crChR)); const quem = {}; for (const x of S.sel) { const c = crChR(x); (quem[c] = quem[c] || { nomes: new Set(), times: new Set() }); quem[c].nomes.add(x.nome_pro); quem[c].times.add(x.time); }
        gs = ((TP.data && TP.data.gran) || []).filter((g) => chs.has(`${g.k}|${g.r}`) && +g.t >= ja_ && +g.t <= jb_ && (CR.gq === 'todas' || (CR.gq === 'eu' ? quem[`${g.k}|${g.r}`].nomes.has(g.quem) : quem[`${g.k}|${g.r}`].times.has(g.time)))).map((g) => ({ ...g, partida: g.k }));
      } else {
        const G = dash.data('gran_efeito');
        const chs = new Set(S.sel.map(crCh)); const lado = {}; for (const x of S.sel) lado[crCh(x)] = x.lado;
        gs = G.status === 'ok' && G.data ? G.data.filter((g) => chs.has(crCh(g)) && +g.t >= ja_ && +g.t <= jb_ && (CR.gq === 'todas' || (CR.gq === 'eu' ? (g.eu === true || g.eu === 'True') : g.lado === lado[crCh(g)]))) : [];
      }
      const COR = { smoke: '#d6dde6', flash: '#facc15', he: '#e66a6a', molotov: '#f0a640', incendiary: '#f0a640', decoy: '#9aa' };
      let g = '';
      for (const x of gs) { const c = COR[x.tipo] || '#fff'; const temO = x.lx != null && x.lx !== '';
        if (temO) g += `<line x1="${x.lx}" y1="${x.ly}" x2="${x.x}" y2="${x.y}" stroke="${c}" stroke-width="2" stroke-opacity=".45" pointer-events="none"/>`;
        g += `<circle class="cr-g" data-k="${crCh(x)}" data-t="${x.t}" cx="${x.x}" cy="${x.y}" r="${x.tipo === 'smoke' ? 14 : 9}" fill="${c}" fill-opacity=".7" stroke="#111" stroke-width="2"><title>${x.tipo} de ${x.quem} · partida ${x.partida} round ${x.r} · ${fmt(+x.t, 0)} s${x.origem ? ` · de ${x.origem}` : ''}${x.destino ? ` para ${x.destino}` : ''} — clique para ver no replay</title></circle>`; }
      const fig = radarSvg(g); esq.append(fig);
      fig.querySelectorAll('.cr-g').forEach((c) => c.addEventListener('escolhe', () => { const [k, r] = c.dataset.k.split('|').map(Number); window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(r, Math.max(0, +c.dataset.t - 3), k, true); }));
      const gc = el('div', 'cp-ctl'); for (const [v, r] of (S0.pro ? [['eu', 'só do jogador'], ['time', 'do time dele'], ['todas', 'todas']] : [['eu', 'só as minhas'], ['time', 'do meu time'], ['todas', 'todas']])) { const b = el('button', 'cp-bt' + (CR.gq === v ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { CR.gq = v; redesenha(); }; gc.append(b); }
      const cnt = {}; for (const x of gs) cnt[x.tipo] = (cnt[x.tipo] || 0) + 1;
      esq.append(gc, el('div', 'ai-dica', `${gs.length} granadas nesses rounds e nessa janela: ${Object.entries(cnt).map(([k, v]) => `${v} ${k}`).join(', ') || 'nenhuma'}. Linha = de onde foi lançada até onde caiu.`));
    }
    // ---- lista dos rounds
    const acoes = el('div', 'pl3-bs');
    const bAB = el('button', 'ai-tre-b', CR.ab.length === 2 ? '⇆ Comparar A/B' : `Marque 2 rounds para A/B (${CR.ab.length}/2)`); bAB.type = 'button'; bAB.disabled = CR.ab.length !== 2;
    bAB.onclick = () => { CR.t = 0; dash.draw('app-comparar-ab'); const s_ = document.getElementById('comparar-ab'); if (s_) s_.scrollIntoView({ behavior: 'smooth' }); };
    const bPL = el('button', 'ai-tre-b', '+ Salvar como playlist'); bPL.type = 'button';
    bPL.onclick = () => { if (!S.sel.length) return; const nome = prompt('Nome da playlist', `${CR.mapa}${CR.lado ? ' ' + CR.lado : ''}${CR.ret ? ' · região' : ''}`); if (!nome) return;
      const L = LS.le('cs-playlists-v1', []); L.unshift({ id: 'P' + Date.now(), nome, em: new Date().toISOString(), itens: S.sel.slice(0, 60).map((x) => ({ k: x.partida, r: x.r, t: Math.max(0, (x.chegada != null ? x.chegada : CR.jan[0]) - 3), rot: `${x.mapa} · round ${x.r} · ${x.ganhou ? 'venceu' : 'perdeu'}`, em: new Date().toISOString() })) });
      LS.grava('cs-playlists-v1', L); try { dash.draw('pl14-lista'); } catch (e) { /* */ } bPL.textContent = `✓ Playlist "${nome}" criada (aba Replay)`; };
    const bRC = el('button', 'ai-tre-b', '★ Salvar este recorte'); bRC.type = 'button';
    bRC.onclick = () => { const nome = prompt('Nome do recorte (ex.: Entrada pelo Fundo)'); if (!nome) return; const r = LS.le('cs-recortes', []); r.unshift({ nome, cr: { ...CR, f: [...CR.f], ab: [], tf: null } }); LS.grava('cs-recortes', r.slice(0, 20)); redesenha(); };
    acoes.append(bAB, bPL, bRC); dir.append(acoes);
    const lst = el('div', 'br-lst cr-lst');
    S.sel.slice().reverse().forEach((x) => {
      const i = S.sel.indexOf(x);
      const it = el('div', 'cr-it' + (CR.ab.includes(crCh(x)) ? ' on' : ''));
      const sw = el('i', 'cr-sw'); sw.style.background = corR(x, i);
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = CR.ab.includes(crCh(x)); cb.title = 'Marcar para comparar A/B'; cb.onchange = () => abToggle(crCh(x));
      const tx = el('div'); tx.append(el('b', null, x.nome_pro ? `${x.nome_pro} · ${x.time} · round ${x.r} · ${x.lado} · ${x.ganhou ? 'V' : 'D'}` : `${x.data || ''} · round ${x.r} · ${x.lado} · ${x.ganhou ? 'V' : 'D'} ${x.placar}`),
        x.nome_pro ? el('div', 'ai-dica', `${x.morreuT != null ? `morreu aos ${x.morreuT} s` : 'sobreviveu'}${x.chegada != null ? ` · ${x.quemCh === x.nome_pro ? 'chegou' : x.quemCh + ' chegou'} à região aos ${x.chegada} s` : ''}`) : el('div', 'ai-dica', `${x.eu_k} kill${x.eu_k === 1 ? '' : 's'} · compra ${COMPRA_N[x.compra_meu] || x.compra_meu} x ${COMPRA_N[x.compra_adv] || x.compra_adv}${x.chegada != null ? ` · ${x.quemCh === 'você' ? 'chegou' : x.quemCh + ' chegou'} à região aos ${x.chegada} s` : ''}${x.site ? ` · bomba ${x.site}` : ''}`));
      const v = el('button', 'ai-tre-b', '▶'); v.type = 'button'; v.title = 'Abrir no replay'; v.onclick = () => { window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(+x.r, Math.max(0, (x.chegada != null ? x.chegada : CR.jan[0]) - 3), x.partida, true); };
      it.append(cb, sw, tx, v); lst.append(it);
    });
    if (!S.sel.length) lst.append(el('p', 'note', 'Nenhum round com essa seleção. Tire algum filtro ou aumente a região.'));
    dir.append(lst);
    if (CR.ab.length === 2) dash.draw('app-comparar-ab');
    setTimeout(() => dash.draw('app-granadas'), 0);
  });
  // ---- comparação A/B: dois rounds lado a lado, sincronizados
  let crTimer = null;
  dash.draw('app-comparar-ab', (box) => {
    if (CR.ab.length !== 2) { box.replaceChildren(el('p', 'note', 'Marque dois rounds na lista acima (ou clique em dois caminhos no radar) para vê-los lado a lado, no mesmo relógio.')); return; }
    const ds = CR.ab.map((ch) => { const [k, r] = ch.split('|'); return dash.data(`rt_${k}_${r}`); });
    if (ds.some((d) => d.status !== 'ok' || !d.data)) { box.replaceChildren(el('p', 'note', ds.some((d) => d.status === 'missing') ? 'Não foi possível carregar um dos rounds.' : 'Carregando os dois rounds…')); return; }
    const R = ds.map((d) => d.data);
    // alinhamento: início do round ou primeira flash do meu time
    const off = R.map((d) => { if (CR.alin !== 'flash') return 0; const meus = new Set(d.jog.filter((j) => j.meu).map((j) => j.nome)); const f = d.eventos.filter((e) => e.tipo === 'flash' && meus.has(e.a)).map((e) => +e.t).sort((a, b) => a - b)[0]; return f == null ? 0 : f; });
    const dur = Math.max(...R.map((d, i) => Math.max(...d.jog.map((j) => j.pts.split(';').length * j.dt)) - off[i]));
    const tmin = -Math.max(...off);
    if (CR.t < tmin || CR.t > dur) CR.t = Math.max(tmin, 0);
    box.replaceChildren();
    const ctl = el('div', 'br-ctl');
    const play = el('button', 'ai-tre-b', crTimer ? '❚❚ Pausar' : '▶ Tocar'); play.type = 'button';
    const sl = el('input'); sl.type = 'range'; sl.min = tmin; sl.max = dur; sl.step = 0.5; sl.value = CR.t; sl.className = 'cr-sl';
    const lbl = el('span', 'cr-tlbl');
    const al = el('select'); for (const [v, r] of [['inicio', 'alinhar pelo início do round'], ['flash', 'alinhar pela 1ª flash do meu time']]) al.append(new Option(r, v)); al.value = CR.alin; al.onchange = () => { CR.alin = al.value; CR.t = 0; dash.draw('app-comparar-ab'); };
    ctl.append(play, sl, lbl, al); box.append(ctl);
    const grade = el('div', 'cr-ab');
    const paineis = R.map((d, i) => {
      const c = el('div', 'cr-abp'); const B = (dash.data('rounds_busca').data || []).find((x) => x.partida === d.partida && x.r === d.r) || {};
      const quem = CR.ab[i].split('|')[2];
      c.append(el('b', null, quem ? `${'AB'[i]} · ${quem} · round ${d.r}` : `${'AB'[i]} · ${B.data || ''} round ${d.r} · ${B.lado || ''} · ${B.ganhou ? 'venceu' : 'perdeu'}`));
      const f = el('div', 'sb-fig'); f.innerHTML = `<svg viewBox="0 0 1024 1024" width="100%"><image href="/radar/${d.radar}.png" width="1024" height="1024" opacity=".85"/><g class="cr-cam"></g></svg>`; c.append(f);
      const vb = el('button', 'ai-linkb', 'abrir no replay'); vb.type = 'button'; vb.onclick = () => { window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(d.r, Math.max(0, CR.t + off[i]), d.partida, true); }; c.append(vb);
      grade.append(c);
      return { d, g: f.querySelector('.cr-cam'), jog: d.jog.map((j) => ({ ...j, P: j.pts.split(';').map((p) => (p ? p.split(',').map(Number) : null)) })) };
    });
    box.append(grade);
    const desenha = () => {
      lbl.textContent = `${CR.t < 0 ? '−' : ''}${fmt(Math.abs(CR.t), 1)} s${CR.alin === 'flash' ? ' da 1ª flash' : ''}`;
      paineis.forEach((P, i) => {
        const t = CR.t + off[i]; let g = '';
        for (const j of P.jog) {
          const idx = Math.floor((t - (j.t0 || 0)) / j.dt); if (idx < 0) continue;
          const tr = P.jog && j.P.slice(Math.max(0, idx - 10), idx + 1).filter(Boolean);
          const cor = j.eu ? '#7cc4ff' : j.meu ? '#5fcf8a' : '#e66a6a';
          if (tr.length > 1) g += `<path d="M${tr.map((p) => p[0] + ',' + p[1]).join('L')}" fill="none" stroke="${cor}" stroke-width="3" stroke-opacity=".5"/>`;
          const p = j.P[Math.min(idx, j.P.length - 1)]; if (!p) continue;
          const vivo = p[2] > 0 && idx < j.P.length;
          g += vivo ? `<circle cx="${p[0]}" cy="${p[1]}" r="${j.eu ? 13 : 10}" fill="${cor}" stroke="#111" stroke-width="2"><title>${j.nome} · ${p[2]} HP</title></circle>` : `<path d="M${p[0] - 8},${p[1] - 8}L${p[0] + 8},${p[1] + 8}M${p[0] + 8},${p[1] - 8}L${p[0] - 8},${p[1] + 8}" stroke="${cor}" stroke-width="3" opacity=".6"/>`;
        }
        for (const e of P.d.eventos) { const te = +e.t; if (['smoke', 'flash', 'he', 'molotov'].includes(e.tipo) && te <= t && t - te < (e.tipo === 'smoke' ? 18 : e.tipo === 'molotov' ? 7 : 1.5)) g += `<circle cx="${e.x}" cy="${e.y}" r="${e.tipo === 'smoke' ? 28 : 16}" fill="${e.tipo === 'smoke' ? '#d6dde6' : e.tipo === 'flash' ? '#facc15' : '#f0a640'}" fill-opacity="${e.tipo === 'smoke' ? 0.55 : 0.7}"/>`; }
        P.g.innerHTML = g;
      });
    };
    sl.oninput = () => { CR.t = +sl.value; desenha(); };
    play.onclick = () => { if (crTimer) { clearInterval(crTimer); crTimer = null; play.textContent = '▶ Tocar'; return; } play.textContent = '❚❚ Pausar'; crTimer = setInterval(() => { CR.t += 0.25; if (CR.t > dur) { CR.t = tmin; } sl.value = CR.t; desenha(); if (!document.body.contains(sl)) { clearInterval(crTimer); crTimer = null; } }, 125); };
    desenha();
    box.append(el('div', 'ai-dica', 'Azul = você · verde = seu time · vermelho = adversários · rastro = últimos 5 s. Os dois rounds andam no mesmo relógio (2x a velocidade real). Alinhar pela 1ª flash do seu time coloca o estouro dela no 0 s nos dois lados.'));
  });

  // ---------- Modo Granada (aba Comparar rounds) ----------
  const MG = { aba: 'lineups', grupo: null, colega: '', tipo: '' };
  const U_M = 52.5; // unidades do jogo por metro
  const verReplay = (k, r, t) => { window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(+r, Math.max(0, +t), +k, true); };
  const ehV = (v) => v === true || v === 'True' || v === 'true';
  dash.draw('app-granadas', (box) => {
    const G = dash.data('gran_efeito'), L = dash.data('lances'), B = dash.data('rounds_busca');
    if ([G, L, B].some((d) => d.status !== 'ok' || !d.data)) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const mapa = CR.mapa || (B.data[0] || {}).mapa;
    const info = {}; for (const x of B.data) info[crCh(x)] = x;
    const ctl = el('div', 'cp-ctl');
    for (const [v, r] of [['lineups', 'Minhas tentativas de cada lineup'], ['entrada', 'Flashes do time antes dos seus duelos']]) { const b = el('button', 'cp-bt' + (MG.aba === v ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { MG.aba = v; dash.draw('app-granadas'); }; ctl.append(b); }
    box.append(ctl, el('div', 'ai-dica', `Mapa: ${mapa}${CR.lado ? ' · lado ' + CR.lado : ''} (mude no topo da aba)`));
    const gs = G.data.filter((g) => g.mapa === mapa && (!CR.lado || g.lado === CR.lado));
    if (MG.aba === 'lineups') {
      const minhas = gs.filter((g) => ehV(g.eu) && g.lwx != null && g.wx != null);
      // agrupa: mesmo tipo, lançamento a menos de 1,5 m
      const grupos = [];
      for (const g of minhas) { let q = grupos.find((x) => x.tipo === g.tipo && Math.hypot(x.lwx - g.lwx, x.lwy - g.lwy) < 80); if (!q) { q = { tipo: g.tipo, lwx: +g.lwx, lwy: +g.lwy, itens: [] }; grupos.push(q); } q.itens.push(g); }
      for (const q of grupos) {
        const cx = q.itens.reduce((s, g) => s + +g.wx, 0) / q.itens.length, cy = q.itens.reduce((s, g) => s + +g.wy, 0) / q.itens.length;
        for (const g of q.itens) g._desv = Math.hypot(g.wx - cx, g.wy - cy) / U_M;
        const ds = q.itens.map((g) => g._desv).sort((a, b) => a - b); q.desv = ds[Math.floor(ds.length / 2)]; q.max = ds[ds.length - 1];
        const cnt = (k) => { const c = {}; for (const g of q.itens) c[g[k] || '?'] = (c[g[k] || '?'] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).map((e) => e[0]); };
        q.de = cnt('origem')[0]; q.para = cnt('destino'); q.id = `${q.tipo}|${Math.round(q.lwx)}|${Math.round(q.lwy)}`;
        q.efeito = q.tipo === 'flash' ? `${fmt(q.itens.reduce((s, g) => s + (+g.ini_cegos || 0), 0) / q.itens.length, 1)} inimigos cegos em média` : ['he', 'molotov'].includes(q.tipo) ? `${fmt(q.itens.reduce((s, g) => s + (+g.dano_ini || 0), 0) / q.itens.length, 0)} de dano médio` : '';
      }
      const rep = grupos.filter((q) => q.itens.length >= 2).sort((a, b) => b.itens.length - a.itens.length);
      if (!rep.length) { box.append(el('p', 'note', 'Ainda não há uma granada sua lançada 2 vezes do mesmo lugar neste mapa.')); return; }
      if (!rep.some((q) => q.id === MG.grupo)) MG.grupo = rep[0].id;
      const wrap = el('div', 'cr-wrap'); const esq = el('div'), dir = el('div', 'br-lst');
      const q = rep.find((x) => x.id === MG.grupo);
      const COR = { smoke: '#d6dde6', flash: '#facc15', he: '#e66a6a', molotov: '#f0a640' };
      let g = '';
      for (const x of q.itens) { const c = x._desv > 3 ? '#e66a6a' : '#5fcf8a';
        g += `<line x1="${x.lx}" y1="${x.ly}" x2="${x.x}" y2="${x.y}" stroke="${COR[x.tipo] || '#fff'}" stroke-opacity=".5" stroke-width="2"/><circle cx="${x.lx}" cy="${x.ly}" r="6" fill="#7cc4ff"/><circle class="cr-g" data-k="${x.partida}|${x.r}" data-t="${x.t_lanc}" cx="${x.x}" cy="${x.y}" r="10" fill="${c}" stroke="#111" stroke-width="2"><title>Partida ${x.partida} round ${x.r} · caiu a ${fmt(x._desv, 1)} m do ponto médio · ${x.movimento || ''} — clique para ver o lançamento</title></circle>`; }
      const fig = el('div', 'sb-fig'); fig.innerHTML = `<svg viewBox="0 0 1024 1024" width="100%"><image href="/radar/${q.itens[0].radar}.png" width="1024" height="1024" opacity=".85"/>${g}</svg>`;
      fig.querySelectorAll('.cr-g').forEach((c) => { c.style.cursor = 'pointer'; c.onclick = () => { const [k, r] = c.dataset.k.split('|'); verReplay(k, r, +c.dataset.t - 2); }; });
      esq.append(fig, el('div', 'ai-dica', 'Azul = de onde você lançou · verde = caiu perto do ponto de sempre · vermelho = caiu a mais de 3 m. Clique num ponto para ver o lançamento no replay.'));
      for (const x of rep) {
        const b = el('button', 'br-it' + (x.id === MG.grupo ? ' v' : '')); b.type = 'button';
        const ok = x.desv <= 2;
        b.append(el('span', 'br-res', String(x.itens.length)), el('span', null, `${x.tipo} · ${x.de} → ${x.para.slice(0, 2).join(' / ')}`),
          el('span', 'br-k', ok ? 'consistente' : `espalha ${fmt(x.desv, 1)} m`),
          el('span', 'ai-dica', `${x.itens.length} tentativas · caiu a ${fmt(x.desv, 1)} m do ponto médio (pior: ${fmt(x.max, 1)} m)${x.para.length > 1 ? ` · caiu em ${x.para.length} lugares diferentes` : ''}${x.efeito ? ' · ' + x.efeito : ''}`));
        b.querySelector('.br-res').style.background = ok ? '#5fcf8a' : '#f0a640';
        b.onclick = () => { MG.grupo = x.id; dash.draw('app-granadas'); };
        dir.append(b);
      }
      wrap.append(esq, dir); box.append(wrap);
      box.append(el('p', 'note', 'Junta as suas granadas do mesmo tipo lançadas a menos de 1,5 m uma da outra. Se a mesma lineup cai em lugares diferentes, o lançamento ou o movimento (correndo, pulando, parado) está variando.'));
    } else {
      const meus = L.data.filter((l) => l.tipo === 'duelo' && info[crCh(l)] && info[crCh(l)].mapa === mapa && (!CR.lado || info[crCh(l)].lado === CR.lado));
      const fl = gs.filter((g) => g.tipo === 'flash' && !ehV(g.eu));
      const casos = []; const comFlash = new Set();
      for (const l of meus) {
        const lado = info[crCh(l)].lado;
        const f = fl.filter((g) => +g.partida === +l.partida && +g.r === +l.r && g.lado === lado && +g.t >= +l.t0 - 3 && +g.t <= +l.t0 + 0.3).sort((a, b) => b.t - a.t)[0];
        if (!f) continue;
        comFlash.add(l.id);
        casos.push({ l, f, gap: +l.t0 - +f.t, cegouAdv: !!l.adv && String(f.cegos_nomes || '').split(',').map((s) => s.trim().replace(/\s+[\d.]+s$/, '')).includes(l.adv) });
      }
      const ganho = (xs) => { const d = xs.filter((l) => ['venceu', 'morreu'].includes(l.resultado)); return d.length ? 100 * d.filter((l) => l.resultado === 'venceu').length / d.length : null; };
      const sem = meus.filter((l) => !comFlash.has(l.id));
      const colegas = {}; for (const c of casos) colegas[c.f.quem] = (colegas[c.f.quem] || 0) + 1;
      const tl = el('div', 'rc-top');
      const kpi = (rot, v, sub) => { const c = el('div', 'ai-kpi'); c.append(el('div', 'ai-kpi-l', rot), el('div', 'ai-kpi-v', v)); if (sub) c.append(el('div', 'ai-dica', sub)); tl.append(c); };
      const g1 = ganho(casos.map((c) => c.l)), g0 = ganho(sem);
      kpi('Duelos logo depois de uma flash do time', String(casos.length), `de ${meus.length} duelos seus neste mapa`);
      kpi('Você vence com flash', g1 == null ? '—' : `${fmt(g1, 0)}%`, g0 == null ? '' : `sem flash: ${fmt(g0, 0)}%`);
      kpi('Flash cegou quem você enfrentou', casos.length ? `${casos.filter((c) => c.cegouAdv).length} de ${casos.length}` : '—', 'o resto estourou mas não cegou o seu adversário');
      box.append(tl);
      const cs = el('div', 'cp-ctl'); for (const [n, v] of [['', casos.length], ...Object.entries(colegas).sort((a, b) => b[1] - a[1])]) { const b = el('button', 'cp-bt' + (MG.colega === n ? ' on' : ''), `${n || 'Todos'} · ${v}`); b.type = 'button'; b.onclick = () => { MG.colega = n; dash.draw('app-granadas'); }; cs.append(b); }
      box.append(cs);
      const lst = el('div', 'br-lst');
      for (const c of casos.filter((x) => !MG.colega || x.f.quem === MG.colega).sort((a, b) => b.l.partida - a.l.partida || a.l.r - b.l.r)) {
        const it = el('div', 'mm-it');
        const res = c.l.resultado === 'venceu' ? '✓' : c.l.resultado === 'morreu' ? '✕' : '–';
        const t = el('div', 'mm-t'); t.append(el('b', null, `${c.f.quem} → flash em ${c.f.destino || '?'} · você duelou ${fmt(c.gap, 1)} s depois`),
          el('div', 'ai-dica', `Partida ${c.l.partida} · round ${c.l.r} · contra ${c.l.adv} em ${String(c.l.lugar_adv || '').replace(/^no /, '')} · ${c.cegouAdv ? 'a flash cegou ele' : `a flash cegou ${+c.f.ini_cegos || 0} inimigo(s), não ele`} · ${c.l.resultado}`));
        const bs = el('div', 'pl3-bs');
        const b1 = el('button', 'ai-tre-b', 'Ver por quem lançou'); b1.type = 'button'; b1.onclick = () => verReplay(c.l.partida, c.l.r, +c.f.t_lanc - 1.5);
        const b2 = el('button', 'ai-tre-b', 'Ver por quem entrou'); b2.type = 'button'; b2.onclick = () => verReplay(c.l.partida, c.l.r, +c.l.t0 - 3);
        bs.append(b1, b2);
        const r = el('span', 'mm-ico', res); r.style.color = res === '✓' ? '#5fcf8a' : res === '✕' ? '#e66a6a' : '#9aa';
        it.append(r, t, bs); lst.append(it);
      }
      if (!casos.length) lst.append(el('p', 'note', 'Nenhum duelo seu logo depois de uma flash do time neste mapa.'));
      box.append(lst, el('p', 'note', 'Conta uma flash de um colega que estourou até 3 s antes do seu duelo começar. "Ver por quem lançou" abre o replay no lançamento; "Ver por quem entrou" abre 3 s antes do seu duelo. Uma flash pode estourar no lugar certo e ainda assim não ajudar se você entrou tarde ou se ela não cegou quem você enfrentou.'));
    }
  });

  const classeArma = (a) => { a = String(a || '').toLowerCase(); return /awp|ssg|scout/.test(a) ? 'sniper' : /ak|m4|galil|famas|aug|sg/.test(a) ? 'fuzil' : /mac|mp|ump|p90|bizon/.test(a) ? 'smg' : 'pistola'; };
  // ======================================================================
  // Rever decisão · acerto sem kill · metas por oportunidade · cartão da semana
  // ======================================================================
  const AJUSTES = {
    esperar2: { tit: 'Esperar o segundo jogador antes de abrir', fase: 'prep', op: 'perto', antes: 'No servidor de treino, alternem quem entra primeiro e quem acompanha; o segundo sai logo atrás, a no máximo 1 s.', durante: 'Antes de abrir um ângulo, olhe o radar: se não houver um colega a até 10 m, espere ou chame alguém.' },
    flash: { tit: 'Entrar só com flash (pedir e confirmar)', fase: 'prep', op: 'flash', antes: 'Combinem uma palavra para "pronto" e outra para "lançou" e treinem 10 entradas com flash no mesmo bomb.', durante: 'Só abra depois de ouvir "lançou" ou de ver o estouro.' },
    granada: { tit: 'Usar a minha granada antes de abrir', fase: 'prep', op: 'gran', antes: 'Escolha 2 granadas por lado neste mapa e treine os lineups no servidor local até caírem sempre no mesmo lugar.', durante: 'Se você tem granada e vai abrir, lance primeiro.' },
    troca: { tit: 'Acompanhar o primeiro contato para trocar', fase: 'prep', op: 'troca', antes: 'Em dupla: um abre, o outro conta 1 s e sai para trocar. Repitam até o segundo chegar sempre com a mira no ângulo.', durante: 'Quando um colega à sua frente entrar em contato, vá junto com a arma pronta.' },
    info: { tit: 'Esperar informação antes de rotacionar ou avançar', fase: 'prep', op: null, antes: 'Reveja 3 rounds seus em que você saiu cedo e marque qual informação teria feito você esperar.', durante: 'Antes de sair, pergunte: o que eu sei agora que não sabia há 5 s?' },
    mira: { tit: 'Deixar a mira pronta na quina', fase: 'exec', op: null, antes: '10 min de prefire num mapa de treino, mirando na altura da cabeça em cada quina.', durante: 'Ao andar, mantenha a mira onde o inimigo vai aparecer, não no chão.' },
    parado: { tit: 'Parar antes de atirar', fase: 'exec', op: null, antes: 'Deathmatch só com counter-strafe: solte a tecla e aperte a oposta antes de cada tiro.', durante: 'No contato, pare primeiro e atire depois.' },
    distancia: { tit: 'Não duelar na distância errada para a minha arma', fase: 'comp', op: null, antes: 'Reveja as mortes com pistola/SMG de longe e marque onde daria para encurtar a distância.', durante: 'Com pistola ou SMG, procure ângulos curtos; de longe, espere o time.' },
  };
  const OPS = {
    perto: { tit: 'Duelar com um colega a até 10 m no plano', ok: 'colega a até 10 m no plano no contato', erro: 'colega a mais de 10 m' },
    gran: { tit: 'Usar a granada antes de abrir, quando tenho uma', ok: 'usou granada antes do duelo', erro: 'tinha granada e não usou' },
    flash: { tit: 'Entrar com flash no lado TR (sua ou do time)', ok: 'flash estourou até 3 s antes', erro: 'entrou sem flash' },
    troca: { tit: 'Trocar o colega quando há condição de troca', ok: 'trocou em até 5 s', erro: 'havia condição e não houve troca sua' },
  };
  const ord = () => { const N = dash.data('notas'); const o = {}; if (N.status === 'ok' && N.data) for (const p of N.data.partidas || []) o[+p.partida] = +p.ordem; return o; };
  // casos de cada comportamento, a partir das demos
  function casosOp(k) {
    const L = dash.data('lances'), B = dash.data('rounds_busca'), G = dash.data('gran_efeito'), O = dash.data('oportunidades');
    if ([L, B, G, O].some((d) => d.status !== 'ok' || !d.data)) return null;
    const info = {}; for (const x of B.data) info[crCh(x)] = x;
    const ORD = ord();
    const vazio = (v) => v == null || v === '' || v === 'None';
    const out = []; const fora = [];
    const add = (o) => out.push({ ...o, ordem: ORD[+o.partida] != null ? ORD[+o.partida] : +o.partida, mapa: (info[crCh(o)] || {}).mapa || '' });
    if (k === 'troca') for (const o of O.data) {
      if (o.status === 'fora' || o.status === 'pendente') { fora.push(o); continue; }
      add(window.csCasoTroca(o));   // web/evidencia.js: repassa pareamento, sua resposta e cobertura ao funil
    }
    else for (const l of L.data) {
      if (l.tipo !== 'duelo' || !info[crCh(l)]) continue;
      const base = { partida: l.partida, r: l.r, t: +l.t0 - 3, lid: l.id };
      if (k === 'perto') { if (+l.vivos_meu < 2) { fora.push({ motivo: 'duelos sem colega vivo' }); continue; } if (vazio(l.colega_m)) add({ ...base, status: 'inconc', txt: 'sem a posição do colega' }); else add({ ...base, status: +l.colega_m <= 10 ? 'ok' : 'erro', txt: `colega mais perto a ${fmt(+l.colega_m, 0)} m · ${l.resultado}` }); }
      if (k === 'gran') { if (l.eu_gran === 'None') { add({ ...base, status: 'inconc', txt: 'inventário desconhecido' }); continue; } if (vazio(l.eu_gran)) continue; add({ ...base, status: !vazio(l.util_minha) ? 'ok' : 'erro', txt: `tinha ${l.eu_gran}${!vazio(l.util_minha) ? ' · ' + String(l.util_minha).split('|')[0] : ''} · ${l.resultado}` }); }
      if (k === 'flash') { const i = info[crCh(l)]; if (i.lado !== 'TR') { fora.push({ motivo: 'duelos no lado CT (a meta é do lado TR)' }); continue; } const fl = G.data.find((g) => g.tipo === 'flash' && +g.partida === +l.partida && +g.r === +l.r && g.lado === 'TR' && +g.t >= +l.t0 - 3 && +g.t <= +l.t0 + 0.3); add({ ...base, status: fl ? 'ok' : 'erro', fl, txt: fl ? `flash de ${fl.quem} estourou ${fmt(+l.t0 - +fl.t, 1)} s antes · ${l.resultado}` : `sem flash · ${l.resultado}` }); }
    }
    const r = out.sort((a, b) => a.ordem - b.ordem || a.r - b.r); r.fora = fora; return r;
  }
  const LST = { estudados: () => new Set(LS.le('cs-estudados', [])), marca: (id) => { const s_ = LS.le('cs-estudados', []); if (!s_.includes(id)) { s_.push(id); LS.grava('cs-estudados', s_); } } };

  // ---------- Rever decisão ----------
  const RV = { modo: 'inedito', id: '', fase: 'ler', resp: {}, conf: '', aval: {}, ajuste: '', outro: '' };
  const SUGERE = (l, mc) => {
    const s_ = [];
    if (mc && mc.causa === 'andando') s_.push('parado');
    if (mc && ['errou', 'reagiu_depois'].includes(mc.causa)) s_.push('mira');
    if (l.vivos_meu >= 2 && (l.colega_m === '' || +l.colega_m > 15)) s_.push('esperar2');
    if (String(l.eu_gran || '').trim() && String(l.eu_gran) !== 'None' && !String(l.util_minha || '').trim()) s_.push('granada');
    if (!String(l.util_col || '').trim() && !String(l.util_minha || '').trim() && +l.vivos_meu >= 2) s_.push('flash');
    if (/glock|usp|p2000|p250|deagle|desert|tec|five|cz|mac|mp9|mp7|ump|bizon/i.test(l.eu_arma || '') && +l.dist_m > 25) s_.push('distancia');
    return [...new Set(s_)].slice(0, 3);
  };
  dash.draw('app-parecidos', (box) => {
    const L = dash.data('lances'), B = dash.data('rounds_busca'), RD = dash.data('rounds_deb'), MC = dash.data('mortes_causa');
    if ([L, B, RD].some((d) => d.status !== 'ok' || !d.data)) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const info = {}; for (const x of B.data) info[crCh(x)] = x;
    const plant = {}; for (const r of RD.data) if (r.plant !== '' && r.plant != null) plant[crCh(r)] = +r.plant;
    const ls = L.data.filter((l) => l.tipo === 'duelo' && info[crCh(l)]).map((l) => ({ ...l, mapa: info[crCh(l)].mapa, lado: info[crCh(l)].lado, data: info[crCh(l)].data, plantada: plant[crCh(l)] != null && plant[crCh(l)] < +l.t0, arma: classeArma(l.eu_arma), gran: !!String(l.eu_gran || '').trim() && l.eu_gran !== 'None' }));
    if (!ls.length) { box.append(el('p', 'note', 'Nenhum duelo registrado ainda.')); return; }
    const est = LST.estudados();
    const redes = () => dash.draw('app-parecidos');
    const novo = (id) => { RV.id = id; RV.fase = 'ler'; RV.resp = {}; RV.conf = ''; RV.aval = {}; RV.ajuste = ''; RV.outro = ''; };
    // escolha do lance
    const md = el('div', 'cp-ctl');
    for (const [v, r] of [['inedito', 'Lance inédito (sem pistas)'], ['escolher', 'Escolher um lance meu']]) { const b = el('button', 'cp-bt' + (RV.modo === v ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { RV.modo = v; novo(''); redes(); }; md.append(b); }
    box.append(md);
    const ineditos = ls.filter((l) => !est.has(l.id));
    if (!ls.some((l) => l.id === RV.id)) {
      if (RV.modo === 'inedito') { const pool = ineditos.length ? ineditos : ls; novo(pool[Math.floor(Math.random() * pool.length)].id); }
      else novo(ls[ls.length - 1].id);
    }
    if (RV.modo === 'escolher') {
      const sel = el('select', 'rp-sel');
      for (const l of ls.slice().reverse()) sel.append(new Option(`${est.has(l.id) ? '✓ ' : ''}${l.mapa} ${l.data} · round ${l.r} · ${l.lado} · ${l.vivos_meu}v${l.vivos_adv} aos ${fmt(+l.t0, 0)} s · ${String(l.lugar || '').replace(/^no /, '')}`, l.id));
      sel.value = RV.id; sel.onchange = () => { novo(sel.value); redes(); };
      box.append(sel);
    } else {
      const lin = el('div', 'br-ctl'); lin.append(el('span', 'ai-dica', `${ineditos.length} de ${ls.length} duelos seus ainda não estudados`));
      const o = el('button', 'ai-linkb', 'sortear outro'); o.type = 'button'; o.onclick = () => { novo(''); redes(); }; lin.append(o); box.append(lin);
    }
    const a = ls.find((l) => l.id === RV.id);
    const mc = (MC.status === 'ok' && MC.data || []).find((m) => +m.partida === +a.partida && +m.round === +a.r && Math.abs(+m.t - (+a.t_fim || +a.t_elim || 0)) < 1.5);
    // 1) o que se sabia
    const ctx = el('div', 'cr-cont');
    ctx.append(el('b', null, `${a.mapa} · ${a.lado} · ${a.vivos_meu}v${a.vivos_adv} · ${fmt(+a.t0, 0)} s de round`),
      el('span', 'ai-dica', ` · você em ${String(a.lugar).replace(/^no /, '')} com ${a.eu_arma}${a.gran ? ` e ${a.eu_gran}` : ', sem granada'} · ${a.eu_hp} HP · colega mais perto ${a.colega_m === '' ? '?' : fmt(+a.colega_m, 0) + ' m'} · ${a.plantada ? 'bomba plantada' : 'bomba não plantada'}`));
    box.append(ctx);
    const ver = (t, neb) => { if (neb && window.csNeblina) window.csNeblina(true); verReplay(a.partida, a.r, Math.max(0, t)); };
    if (RV.fase === 'ler') {
      const v = el('button', 'ai-tre-b', '▶ Ver os 8 s antes do contato (com neblina de guerra)'); v.type = 'button'; v.style.width = 'auto';
      v.onclick = () => ver(+a.t0 - 8, true); box.append(v, el('div', 'ai-dica', `Pare o replay quando chegar a ${fmt(+a.t0, 0)} s, antes do contato. A neblina esconde os inimigos que o seu time não via.`));
      const f = el('div', 'rv-form');
      for (const [k, q, ph] of [['sei', 'O que você sabe neste momento?', 'ex.: 2 no B, smoke no meio, o Nick está atrás de mim'], ['faco', 'O que você pretende fazer?', 'ex.: segurar a quina e esperar a flash'], ['muda', 'Qual informação faria você mudar de ideia?', 'ex.: ouvir passos no Fundo']]) {
        const l_ = el('label', 'rv-q'); l_.append(el('b', null, q)); const t = el('textarea'); t.rows = 2; t.placeholder = ph; t.value = RV.resp[k] || ''; t.oninput = () => { RV.resp[k] = t.value; }; l_.append(t); f.append(l_);
      }
      const cf = el('div', 'cp-ctl'); cf.append(el('b', null, 'Confiança na sua leitura:'));
      for (const [v_, r] of [['baixa', 'baixa'], ['media', 'média'], ['alta', 'alta']]) { const b = el('button', 'cp-bt' + (RV.conf === v_ ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { RV.conf = v_; redes(); }; cf.append(b); }
      f.append(cf);
      const rv = el('button', 'ai-tre-b rv-revela', 'Revelar o que aconteceu'); rv.type = 'button'; rv.onclick = () => { RV.fase = 'rev'; LST.marca(a.id); redes(); };
      f.append(rv); box.append(f);
    } else {
      const res = el('div', 'rv-res ' + (a.resultado === 'venceu' ? 'v' : a.resultado === 'morreu' ? 'd' : ''));
      res.append(el('b', null, `Desfecho: ${a.resultado}`), el('span', null, ` contra ${a.adv || '?'} (${a.adv_arma}) em ${String(a.lugar_adv || '').replace(/^no /, '')} · ${fmt(+a.dist_m, 0)} m · você deu ${a.dano_eu} e levou ${a.dano_adv} de dano${window.csTroca ? window.csTroca.resumoLance(a, window.csTroca.euDe(a.partida)) : ''}`));
      box.append(res);
      if (RV.resp.sei || RV.resp.faco) box.append(el('div', 'ai-dica', `Sua leitura (${RV.conf || 'sem confiança marcada'}): ${[RV.resp.sei, RV.resp.faco && 'plano: ' + RV.resp.faco, RV.resp.muda && 'mudaria se: ' + RV.resp.muda].filter(Boolean).join(' · ')}`));
      // por que ficou difícil
      box.append(el('h3', 'ev-h3', 'Por que esse lance ficou difícil?'));
      const fases = el('div', 'rv-fases');
      const vz = (v) => !v || v === 'None';
      const fase = (tit, t, linhas) => { const c = el('button', 'rv-fase'); c.type = 'button'; c.append(el('b', null, tit), ...linhas.filter(Boolean).map((x) => el('div', null, '· ' + x)), el('span', 'ai-dica', `▶ ver a partir de ${fmt(Math.max(0, t), 0)} s`)); c.onclick = () => ver(t, false); fases.append(c); };
      fase('1. Preparação', +a.t0 - 8, [`${a.vivos_meu} vivos contra ${a.vivos_adv}; chance do time antes: ${a.prob_antes === '' ? '?' : fmt(100 * a.prob_antes, 0) + '%'}`,
        a.colega_m === '' ? 'posição do colega desconhecida' : `colega mais perto: ${a.colega} a ${fmt(+a.colega_m, 0)} m no plano${+a.colega_m > 15 ? ' (longe demais para trocar)' : ' (proximidade observada; altura e visão não conferidas)'}`,
        vz(a.util_minha) && vz(a.util_col) ? 'nenhuma granada sua ou do time estourou perto antes do contato' : [a.util_minha, a.util_col].filter((x) => !vz(x)).join(' | '),
        a.gran ? `você ainda tinha ${a.eu_gran}` : 'você não tinha granada']);
      fase('2. Compromisso', +a.t0 - 2, [`contato aos ${fmt(+a.t0, 1)} s em ${String(a.lugar).replace(/^no /, '')}, a ${fmt(+a.dist_m, 0)} m`,
        a.quem_tiro1 === 'eu' ? 'você atirou primeiro' : a.quem_tiro1 === 'adv' ? 'ele atirou primeiro' : '',
        `${a.eu_arma} contra ${a.adv_arma}; ${a.eu_hp} HP contra ${a.adv_hp}`,
        'O momento exato em que você saiu da cobertura não fica na demo: marque-o no replay.']);
      fase('3. Execução', +a.t0 - 1, [mc ? mc.texto : `${a.tiros_eu} tiros seus, ${a.dano_eu} de dano`, mc ? `💡 ${mc.dica}` : '', a.coach_tit ? `${a.coach_tit}` : '']);
      box.append(fases);
      // ajuste treinável
      const sug = SUGERE(a, mc);
      const aj = el('div', 'rv-aj'); aj.append(el('b', null, 'Escolha o primeiro ajuste treinável:'));
      if (sug.length) aj.append(el('div', 'ai-dica', sug.length > 1 ? 'O programa vê mais de uma explicação possível; escolha a que você acha que veio primeiro:' : 'Sugestão do programa:'));
      const chips = el('div', 'br-chips');
      for (const k of [...sug, ...Object.keys(AJUSTES).filter((x) => !sug.includes(x)), 'outro']) { const b = el('button', 'cp-bt' + (RV.ajuste === k ? ' on' : '') + (sug.includes(k) ? ' rv-sug' : ''), k === 'outro' ? 'outro…' : AJUSTES[k].tit); b.type = 'button'; b.onclick = () => { RV.ajuste = k; redes(); }; chips.append(b); }
      aj.append(chips);
      if (RV.ajuste === 'outro') { const t = el('input', 'mt2-in rv-txt'); t.placeholder = 'qual ajuste?'; t.value = RV.outro; t.oninput = () => { RV.outro = t.value; }; aj.append(t); }
      box.append(aj);
      // avaliação separada
      const av = el('div', 'rv-av');
      for (const [k, r, ops] of [['decisao', 'A decisão foi', [['boa', 'boa'], ['discutivel', 'discutível'], ['ruim', 'ruim']]], ['execucao', 'A execução foi', [['boa', 'boa'], ['ok', 'ok'], ['ruim', 'ruim']]], ['repetiria', 'Você', [['sim', 'repetiria a decisão'], ['nao', 'mudaria a decisão']]]]) {
        const lin = el('div', 'cp-ctl'); lin.append(el('b', null, r));
        for (const [v_, rr] of ops) { const b = el('button', 'cp-bt' + (RV.aval[k] === v_ ? ' on' : ''), rr); b.type = 'button'; b.onclick = () => { RV.aval[k] = v_; redes(); }; lin.append(b); }
        av.append(lin);
      }
      for (const [k, ph] of [['porque', RV.aval.repetiria === 'nao' ? 'Eu mudaria porque…' : 'Por quê? (opcional)'], ['call', 'Call do Discord que influenciou (relato seu, opcional)']]) { const t = el('input', 'mt2-in rv-txt'); t.placeholder = ph; t.value = RV.aval[k] || ''; t.oninput = () => { RV.aval[k] = t.value; }; av.append(t); }
      box.append(av);
      const sv = el('button', 'ai-tre-b rv-revela', 'Salvar esta revisão'); sv.type = 'button';
      sv.onclick = () => {
        const L_ = LS.le('cs-revisoes', []);
        L_.unshift({ id: a.id, partida: a.partida, r: a.r, t0: a.t0, mapa: a.mapa, quando: Date.now(), resp: RV.resp, conf: RV.conf, aval: RV.aval, ajuste: RV.ajuste, outro: RV.outro, resultado: a.resultado });
        LS.grava('cs-revisoes', L_.slice(0, 300));
        if (RV.ajuste && AJUSTES[RV.ajuste]) LS.grava('cs-foco', { ajuste: RV.ajuste, desde: Date.now() });
        sv.textContent = '✓ Revisão salva'; sv.disabled = true;
        try { dash.draw('app-semana'); } catch (e) { /* */ }
      };
      box.append(sv);
      // situações parecidas
      const motivos = (b) => { const m = [], d = []; let s = 0;
        if (b.lugar === a.lugar) { s += 3; m.push(`mesmo lugar (${String(a.lugar).replace(/^no /, '')})`); } else if (b.lugar_adv === a.lugar_adv) { s += 2; m.push(`inimigo no mesmo lugar (${String(a.lugar_adv).replace(/^no /, '')})`); }
        const dv = Math.abs(b.vivos_meu - a.vivos_meu) + Math.abs(b.vivos_adv - a.vivos_adv); s -= dv; if (!dv) m.push(`mesma contagem ${a.vivos_meu}v${a.vivos_adv}`); else d.push(`${b.vivos_meu}v${b.vivos_adv} em vez de ${a.vivos_meu}v${a.vivos_adv}`);
        const dt = Math.abs(b.t0 - a.t0); s -= dt / 15; if (dt <= 10) m.push(`mesmo momento do round (±${fmt(dt, 0)} s)`); else d.push(`${fmt(b.t0, 0)} s de round em vez de ${fmt(a.t0, 0)} s`);
        if (b.plantada === a.plantada) { s += 1; m.push(a.plantada ? 'bomba já plantada' : 'bomba ainda não plantada'); } else d.push(b.plantada ? 'aqui a bomba já estava plantada' : 'aqui a bomba ainda não estava plantada');
        if (b.arma === a.arma) s += 0.5; else d.push(`${b.arma} em vez de ${a.arma}`);
        if (b.gran !== a.gran) d.push(b.gran ? 'aqui você ainda tinha granada' : 'aqui você já não tinha granada');
        const cm = (x) => (x.colega_m === '' || x.colega_m == null ? null : +x.colega_m);
        if (cm(a) != null && cm(b) != null && Math.abs(cm(a) - cm(b)) > 10) d.push(`colega mais perto a ${fmt(cm(b), 0)} m em vez de ${fmt(cm(a), 0)} m`);
        return { s, m, d }; };
      const parecidos = ls.filter((b) => b.id !== a.id && b.mapa === a.mapa && b.lado === a.lado).map((b) => ({ b, ...motivos(b) })).filter((x) => x.m.length >= 2).sort((x, y) => y.s - x.s).slice(0, 5);
      box.append(el('h3', 'ev-h3', 'Outras vezes parecidas'));
      if (!parecidos.length) box.append(el('p', 'note', 'Nenhuma situação parecida nas suas outras partidas ainda (mesmo mapa e lado, com pelo menos 2 pontos em comum).'));
      const lst = el('div', 'br-lst');
      for (const { b, m, d } of parecidos) {
        const it = el('div', 'rp-it');
        it.append(el('b', null, `${b.data} · round ${b.r} · ${b.vivos_meu}v${b.vivos_adv} aos ${fmt(b.t0, 0)} s${est.has(b.id) ? ' · ✓ já estudado' : ''}`));
        const ch = el('div', 'rp-ch'); for (const x of m) ch.append(el('span', 'rp-ok', '= ' + x)); for (const x of d) ch.append(el('span', 'rp-dif', '≠ ' + x)); it.append(ch);
        const bs = el('div', 'pl3-bs');
        const tr = el('button', 'ai-tre-b', 'Treinar este (sem ver o desfecho)'); tr.type = 'button'; tr.onclick = () => { RV.modo = 'escolher'; novo(b.id); redes(); box.scrollIntoView({ behavior: 'smooth' }); };
        bs.append(tr, el('span', 'rp-res ' + (b.resultado === 'venceu' ? 'v' : b.resultado === 'morreu' ? 'd' : ''), `desfecho: ${b.resultado}`)); it.append(bs); lst.append(it);
      }
      box.append(lst);
    }
    // calibragem da leitura
    const RVs = LS.le('cs-revisoes', []);
    if (RVs.length >= 3) {
      box.append(el('h3', 'ev-h3', `Sua leitura em ${RVs.length} revisões`));
      const tb = el('div', 'rv-cal');
      for (const [c, r] of [['alta', 'Confiança alta'], ['media', 'média'], ['baixa', 'baixa']]) {
        const xs = RVs.filter((x) => x.conf === c && x.aval && x.aval.decisao); if (!xs.length) continue;
        const boa = xs.filter((x) => x.aval.decisao === 'boa').length, ruim = xs.filter((x) => x.aval.decisao === 'ruim').length;
        tb.append(el('div', null, `${r}: ${xs.length} lance${xs.length === 1 ? '' : 's'} · decisão boa em ${boa}, ruim em ${ruim}`));
      }
      const ajs = {}; for (const x of RVs) if (x.ajuste) ajs[x.ajuste] = (ajs[x.ajuste] || 0) + 1;
      const top = Object.entries(ajs).sort((a_, b) => b[1] - a_[1])[0];
      if (top) tb.append(el('div', null, `Ajuste que mais aparece: ${(AJUSTES[top[0]] || { tit: 'outro' }).tit} (${top[1]}x)`));
      const alt = RVs.filter((x) => x.conf === 'alta' && x.aval && x.aval.decisao === 'ruim');
      if (alt.length >= 2) tb.append(el('div', 'mt-causa', `⚠ Em ${alt.length} lances você teve confiança alta e depois achou a decisão ruim. Reveja o que você "sabia" neles: ${alt.slice(0, 3).map((x) => `"${(x.resp && x.resp.sei) || '—'}"`).join(', ')}.`));
      box.append(tb);
    }
    // acertos sem kill
    const AC = LS.le('cs-acertos', []);
    if (AC.length) {
      box.append(el('h3', 'ev-h3', 'Acertos para repetir (sem kill)'));
      const l2 = el('div', 'br-lst');
      for (const x of AC.slice(0, 12)) { const it = el('div', 'mm-it'); it.append(el('span', 'mm-ico', '⭐'), el('div', null, null)); it.lastChild.append(el('b', null, x.tipo), el('div', 'ai-dica', `partida ${x.partida} · round ${x.r} · ${fmt(x.t, 0)} s${x.nota ? ' · ' + x.nota : ''}`));
        const b = el('button', 'ai-tre-b', '▶'); b.type = 'button'; b.style.width = 'auto'; b.onclick = () => verReplay(x.partida, x.r, x.t - 3); it.append(b); l2.append(it); }
      box.append(l2);
    }
  });

  // ---------- Salvar acerto sem kill (botão do replay) ----------
  window.csAcertoSemKill = () => {
    const st = window.rpSt; if (!st || !st.r) return;
    const k = +partidaAtual(), r = st.r, t = +st.t || 0;
    const d = el('div', 'ai-grava'); d.id = 'ai-acerto';
    const c = el('div', 'ai-grava-c');
    c.append(el('b', null, `⭐ Salvar acerto sem kill · round ${r} · ${fmt(t, 0)} s`));
    let tipo = '';
    const ops = el('div', 'br-chips');
    for (const x of ['Preservei a vantagem', 'Protegi um colega', 'Abandonei um duelo ruim', 'Esperei informação']) { const b = el('button', 'cp-bt', x); b.type = 'button'; b.onclick = () => { tipo = x; ops.querySelectorAll('.cp-bt').forEach((y) => y.classList.toggle('on', y === b)); }; ops.append(b); }
    const nt = el('input', 'mt2-in rv-txt'); nt.placeholder = 'nota (opcional): o que você fez e por quê';
    const bs = el('div', 'pl3-bs');
    const ok = el('button', 'ai-tre-b', 'Salvar'); ok.type = 'button';
    const no = el('button', 'ai-tre-b', 'Cancelar'); no.type = 'button'; no.onclick = () => d.remove();
    ok.onclick = () => { if (!tipo) { ops.classList.add('rv-falta'); return; }
      const A = LS.le('cs-acertos', []); A.unshift({ partida: k, r, t, tipo, nota: nt.value, em: Date.now() }); LS.grava('cs-acertos', A.slice(0, 200));
      const P = LS.le('cs-playlists-v1', []); let pl = P.find((x) => x.nome === 'Acertos sem kill'); if (!pl) { pl = { id: 'P' + Date.now(), nome: 'Acertos sem kill', em: new Date().toISOString(), itens: [] }; P.unshift(pl); }
      pl.itens.push({ k, r, t: Math.max(0, t - 3), rot: `${tipo}${nt.value ? ' · ' + nt.value : ''}`, em: new Date().toISOString() }); LS.grava('cs-playlists-v1', P);
      try { dash.draw('pl14-lista'); dash.draw('app-parecidos'); } catch (e) { /* */ }
      d.remove(); };
    bs.append(ok, no);
    c.append(el('div', 'ai-dica', 'Jogadas sem eliminação também valem: marque o que você fez de certo neste momento do replay.'), ops, nt, bs);
    d.append(c); d.onclick = (e) => { if (e.target === d) d.remove(); }; document.body.append(d);
  };

  // ---------- Cartão da semana (Início) ----------
  dash.draw('app-semana', (box) => {
    const N = dash.data('notas');
    if (N.status !== 'ok' || !N.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const RVs = LS.le('cs-revisoes', []); const semana = Date.now() - 7 * 864e5;
    let foco = LS.le('cs-foco', null);
    // recorrência: ajuste escolhido em mais partidas diferentes nas revisões da semana
    const rec = {}; for (const x of RVs.filter((y) => y.quando >= semana && AJUSTES[y.ajuste])) (rec[x.ajuste] = rec[x.ajuste] || new Set()).add(x.partida);
    const topo = Object.entries(rec).sort((a, b) => b[1].size - a[1].size)[0];
    if (!foco && topo) foco = { ajuste: topo[0], desde: Date.now() };
    const sel = el('select', 'rp-sel'); sel.append(new Option('— escolher o foco da semana —', ''));
    for (const [k, a] of Object.entries(AJUSTES)) sel.append(new Option(a.tit + (rec[k] ? ` (em ${rec[k].size} partida${rec[k].size === 1 ? '' : 's'} nas revisões da semana)` : ''), k));
    sel.value = foco ? foco.ajuste : ''; sel.onchange = () => { LS.grava('cs-foco', sel.value ? { ajuste: sel.value, desde: Date.now() } : null); dash.draw('app-semana'); };
    if (!foco || !AJUSTES[foco.ajuste]) {
      const f = N.data.foco;
      box.append(el('p', 'note', f ? `Ainda sem foco escolhido. Pelos números, o ponto mais fraco é "${f.titulo}". Revise um lance em Comparar rounds › Rever decisão e escolha o primeiro ajuste treinável, ou escolha aqui:` : 'Revise um lance em Comparar rounds › Rever decisão e escolha o primeiro ajuste treinável, ou escolha aqui:'), sel);
      return;
    }
    const A = AJUSTES[foco.ajuste];
    const card = el('div', 'sm-card');
    card.append(el('div', 'sm-k', 'Meu foco'), el('div', 'sm-v', A.tit));
    card.append(el('div', 'sm-k', 'Antes da partida'), el('div', null, A.antes));
    card.append(el('div', 'sm-k', 'Durante a partida'), el('div', null, A.durante));
    card.append(el('div', 'sm-k', 'Na próxima demo'));
    const prox = el('div');
    const cs = A.op ? casosOp(A.op) : null;
    if (cs) {
      const ORD = ord(); const desde = foco.desde;
      const PA = dash.data('partidas'); const novas = new Set(((PA.status === 'ok' && PA.data) || []).filter((p) => p.ts && p.ts * 1000 >= desde).map((p) => +p.partida));
      const depois = cs.filter((x) => novas.has(+x.partida) && x.status !== 'inconc');
      const antes = cs.filter((x) => !novas.has(+x.partida) && x.status !== 'inconc');
      const pct = (xs) => (xs.length ? `${xs.filter((x) => x.status === 'ok').length} de ${xs.length}` : '—');
      prox.append(el('div', null, `${OPS[A.op].tit}: antes do foco ${pct(antes)}${depois.length ? `; depois ${pct(depois)}` : '; depois: ainda sem partida nova'}`));
      const um = (x, rot) => { if (!x) return; const b = el('button', 'ai-linkb', `${rot}: partida ${x.partida} round ${x.r} (${x.txt})`); b.type = 'button'; b.onclick = () => verReplay(x.partida, x.r, x.t); prox.append(el('div', null, null)); prox.lastChild.append(b); };
      const fonte = depois.length ? depois : antes;
      um(fonte.find((x) => x.status === 'ok'), 'Rever um caso em que funcionou'); um(fonte.find((x) => x.status === 'erro'), 'Rever um caso em que não funcionou');
      void ORD;
    } else prox.append(el('div', null, 'Abra a primeira partida nova em Comparar rounds › Rever decisão e procure uma situação parecida com a que motivou o foco.'));
    card.append(prox);
    if (topo && topo[0] === foco.ajuste) card.append(el('div', 'ai-dica sm-por', topo[1].size === 1 ? 'Escolhido pela sua revisão mais recente desta semana.' : `Escolhido porque apareceu em ${topo[1].size} partidas diferentes nas suas revisões desta semana.`));
    box.append(card);
    const ln = el('div', 'br-ctl'); ln.append(el('span', 'ai-dica', 'Trocar o foco:'), sel);
    if (A.op && !LS.le('cs-metas', []).some((m) => m.k === 'op:' + A.op)) { const b = el('button', 'ai-linkb', '+ acompanhar como meta'); b.type = 'button'; b.onclick = () => { const M = LS.le('cs-metas', []); M.push({ k: 'op:' + A.op, alvo: 70, criada: Date.now() }); LS.grava('cs-metas', M); dash.draw('app-metas'); b.remove(); }; ln.append(b); }
    box.append(ln);
  });

  // ---------- metas por oportunidade (cartão dentro de Suas metas) ----------
  window.csMetaOp = (m, box, remover) => {
    const k = m.k.slice(3), O = OPS[k]; const cs = casosOp(k);
    const card = el('div', 'mt2-card');
    const top = el('div', 'mt2-top'); top.append(el('b', null, O ? O.tit : k)); const x = el('button', 'mt2-x', '✕'); x.type = 'button'; x.title = 'Tirar esta meta'; x.onclick = remover; top.append(x); card.append(top);
    if (!cs) { card.append(el('p', 'note', 'Carregando…')); box.append(card); return; }
    const PA = dash.data('partidas'); const ts = {}; for (const p of (PA.status === 'ok' && PA.data) || []) ts[+p.partida] = p.ts ? p.ts * 1000 : 0;
    const dep = cs.filter((c) => (ts[+c.partida] || 0) >= (m.criada || 0)), ant = cs.filter((c) => (ts[+c.partida] || 0) < (m.criada || 0));
    const usa = dep.filter((c) => c.status !== 'inconc').length ? dep : cs;
    const av = usa.filter((c) => c.status !== 'inconc'), ok = av.filter((c) => c.status === 'ok'), inc = usa.filter((c) => c.status === 'inconc');
    const pct = av.length ? 100 * ok.length / av.length : null;
    const v = el('div', 'mt2-v'); v.append(el('span', pct != null && pct >= m.alvo ? 'good' : '', pct == null ? '—' : `${ok.length} de ${av.length}`), el('span', 'ai-dica', ` oportunidades avaliáveis${pct == null ? '' : ` (${fmt(pct, 0)}%)`} · meta ${m.alvo}%`)); card.append(v);
    const npart = new Set(av.map((c) => c.partida)).size;
    const antTxt = ant.filter((c) => c.status !== 'inconc'); const antPct = antTxt.length ? 100 * antTxt.filter((c) => c.status === 'ok').length / antTxt.length : null;
    card.append(el('div', 'mt2-s', `${usa === dep ? 'Desde a criação' : 'Todas as partidas (ainda sem partida nova)'}: ${npart} partida${npart === 1 ? '' : 's'} contribuíram · ${inc.length} caso${inc.length === 1 ? '' : 's'} inconclusivo${inc.length === 1 ? '' : 's'}${usa === dep && antPct != null ? ` · antes da meta: ${fmt(antPct, 0)}%` : ''}.${av.length < 5 ? ' Poucas oportunidades ainda: o número muda bastante a cada partida.' : ''}`));
    const det = el('details', 'mt2-det'); det.append(el('summary', null, 'ver os casos'));
    for (const [st, rot] of [['ok', `✓ ${O.ok}`], ['erro', `✕ ${O.erro}`], ['inconc', '? inconclusivo']]) {
      const xs = usa.filter((c) => c.status === st); if (!xs.length) continue;
      det.append(el('b', null, `${rot} (${xs.length})`));
      for (const c of xs.slice(-8).reverse()) { const b = el('button', 'ai-linkb mt2-caso', `${c.mapa} · partida ${c.partida} round ${c.r} · ${c.txt}`); b.type = 'button'; b.onclick = () => verReplay(c.partida, c.r, c.t); det.append(b); }
    }
    card.append(det);
    if (window.csEvidencia && window.csEvMeta) window.csEvidencia(card, window.csEvMeta(k, m, { usa, dep, ant, fora: cs.fora || [] }));
    box.append(card);
  };

  // ======================================================================
  // Visual e interação: lance de abertura no Início, linha do tempo agrupada com prévia,
  // clique ligado (radar + cartões + ficha) e coach dentro do replay
  // ======================================================================
  const SEL = '#e05a8a';
  // pergunta para um lance, a partir do que a demo registrou
  const perguntaLance = (l) => {
    const vz = (v) => !v || v === 'None';
    if (l.resultado === 'venceu') return l.quem_tiro1 === 'eu' ? 'Você atirou primeiro e venceu. O que deixou você pronto para esse tiro?' : 'Ele atirou primeiro e mesmo assim você venceu. O que você fez de certo que vale repetir?';
    if (+l.vivos_meu >= 2 && l.colega_m !== '' && +l.colega_m > 15) return `Quando você entrou no duelo, o colega mais perto estava a ${fmt(+l.colega_m, 0)} m. Dava para esperar alguém acompanhar?`;
    if (!vz(l.eu_gran) && vz(l.util_minha)) return `Você tinha ${l.eu_gran} e não usou antes do contato. Uma granada teria mudado esse duelo?`;
    if (l.quem_tiro1 === 'adv') return 'Ele atirou primeiro. Você sabia que ele podia estar ali?';
    return 'O que você sabia antes desse contato, e o que faria diferente?';
  };
  const miniRadar = (l, W) => {
    const pts = String(l.outros || '').split(';').map((s) => s.split(':')).filter((p) => p.length >= 4);
    let g = `<image href="/radar/${l.radar}.png" width="1024" height="1024" opacity=".9"/>`;
    for (const p of pts) g += `<circle cx="${p[2]}" cy="${p[3]}" r="13" fill="${p[1] === 'c' ? '#5fcf8a' : '#e66a6a'}" opacity=".85"><title>${p[0]}</title></circle>`;
    if (l.adv_x !== '') g += `<circle cx="${l.adv_x}" cy="${l.adv_y}" r="18" fill="#e66a6a" stroke="#fff" stroke-width="4"><title>${l.adv}</title></circle><line x1="${l.eu_x}" y1="${l.eu_y}" x2="${l.adv_x}" y2="${l.adv_y}" stroke="#fff" stroke-width="4" stroke-dasharray="14 10" opacity=".7"/>`;
    g += `<circle cx="${l.eu_x}" cy="${l.eu_y}" r="30" fill="none" stroke="#7cc4ff" stroke-width="5"/><circle cx="${l.eu_x}" cy="${l.eu_y}" r="18" fill="#7cc4ff" stroke="#111" stroke-width="4"/>`;
    // recorta em volta do lance
    const xs = [+l.eu_x, +l.adv_x || +l.eu_x, ...pts.map((p) => +p[2])], ys = [+l.eu_y, +l.adv_y || +l.eu_y, ...pts.map((p) => +p[3])];
    const cx = (+l.eu_x + (+l.adv_x || +l.eu_x)) / 2, cy = (+l.eu_y + (+l.adv_y || +l.eu_y)) / 2;
    const span = Math.max(260, Math.abs(+l.eu_x - (+l.adv_x || +l.eu_x)) + 220, Math.abs(+l.eu_y - (+l.adv_y || +l.eu_y)) + 220);
    void xs; void ys;
    const x0 = Math.max(0, Math.min(1024 - span, cx - span / 2)), y0 = Math.max(0, Math.min(1024 - span, cy - span / 2));
    return `<svg viewBox="${x0} ${y0} ${span} ${span}" width="${W}" height="${W}" class="hr-svg">${g}</svg>`;
  };
  dash.draw('app-hero', (box) => {
    const L = dash.data('lances'), PA = dash.data('partidas');
    if ([L, PA].some((d) => d.status !== 'ok' || !d.data)) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const ult = [...PA.data].sort((a, b) => (+b.ts || 0) - (+a.ts || 0))[0]; if (!ult) return;
    const ls = L.data.filter((l) => +l.partida === +ult.partida && l.tipo === 'duelo' && l.eu_x !== '');
    if (!ls.length) { box.append(el('p', 'note', 'Nenhum duelo registrado na última partida.')); return; }
    const rever = ls.filter((l) => l.resultado === 'morreu').sort((a, b) => (+b.prob_antes || 0) - (+a.prob_antes || 0));
    const repetir = ls.filter((l) => l.resultado === 'venceu' && (l.coach_tipo === 'ok' || +l.vivos_meu <= +l.vivos_adv));
    const i = LS.le('cs-hero-i', 0);
    const lista = [];
    for (let j = 0; j < Math.max(rever.length, repetir.length); j++) { if (rever[j]) lista.push(['rever', rever[j]]); if (repetir[j]) lista.push(['repetir', repetir[j]]); }
    const [tipo, l] = lista[i % lista.length];
    const card = el('div', 'hr-card ' + tipo);
    const fig = el('div', 'hr-fig'); fig.innerHTML = miniRadar(l, 220);
    const tx = el('div', 'hr-tx');
    tx.append(el('div', 'hr-k', `${tipo === 'rever' ? 'Uma decisão para rever' : 'Um acerto para repetir'} · última partida`),
      el('div', 'hr-t', `${ult.mapa} · round ${l.r} · ${String(l.lugar || '').replace(/^no /, '')}`),
      el('div', 'hr-q', perguntaLance(l)),
      el('div', 'ai-dica', `${l.vivos_meu}v${l.vivos_adv} aos ${fmt(+l.t0, 0)} s · você com ${l.eu_arma} · azul = você, verde = seu time, vermelho = adversários`));
    const bs = el('div', 'hr-bs');
    const b1 = el('button', 'hr-b1', '▶ Rever a jogada'); b1.type = 'button'; b1.onclick = () => { verReplay(l.partida, l.r, +l.t0 - 6); setTimeout(() => { const st = window.rpSt; if (st && st.setPlay) st.setPlay(false); }, 900); };
    const b2 = el('button', 'ai-tre-b', 'Treinar sem ver o desfecho'); b2.type = 'button'; b2.onclick = () => { RV.modo = 'escolher'; RV.id = l.id; RV.fase = 'ler'; RV.resp = {}; RV.conf = ''; RV.aval = {}; RV.ajuste = ''; window.abMostrar('comparar'); setTimeout(() => { const s_ = document.getElementById('parecidos'); if (s_) s_.scrollIntoView({ behavior: 'smooth' }); }, 300); };
    const b3 = el('button', 'ai-linkb', 'outra jogada ›'); b3.type = 'button'; b3.onclick = () => { LS.grava('cs-hero-i', i + 1); dash.draw('app-hero'); };
    bs.append(b1, b2, b3); tx.append(bs);
    card.append(fig, tx); box.append(card);
  });

  // ---- linha do tempo agrupada + prévia ao passar/arrastar
  const ICO_T = { kill: '✕', plant: 'C4', defuse: 'D', explode: '💥', flash: '✦', smoke: '●', he: '◆', molotov: '▲' };
  // tela do Replay: tempos pela referência comum (csRelogioRef, em replay3.js), como o relógio grande e o killfeed
  const relRp = (st, t) => (window.csRelogioRef ? window.csRelogioRef(+t, window.csRelogioCtx(st.k, st.r)).relogio : rpMmss(115 - t));
  function marcasApp(st) {
    if (!st.marks || !window.cs15) return;
    st.marks.replaceChildren();
    if (st.root && st.root.classList.contains('td13-oculto')) return; // treino: nada do futuro
    const evs = (window.cs15.eventos(st.r) || []).filter((e) => e.t != null);
    const dur = st.dur || 1, larg = st.marks.clientWidth || 400, gap = Math.max(1.2, dur * 22 / larg);
    const grupos = [];
    for (const e of evs.sort((a, b) => a.t - b.t)) { const g = grupos[grupos.length - 1]; if (g && e.t - g[g.length - 1].t <= gap) g.push(e); else grupos.push([e]); }
    const cls = (e) => (e.tipo === 'kill' ? (e.eu ? 'eu' : 'k') : ['plant', 'defuse', 'explode'].includes(e.tipo) ? 'b' : 'g ' + e.tipo);
    for (const g of grupos) {
      const m = el('button', 'tl-mk ' + (g.length > 1 ? 'grp' : cls(g[0])), g.length > 1 ? String(g.length) : ICO_T[g[0].tipo] || '•');
      m.type = 'button'; m.style.left = (100 * g[0].t / dur) + '%';
      m.title = g.map((e) => `${relRp(st, e.t)} ${e.tx}`).join('\n');
      m.onclick = (ev) => {
        ev.stopPropagation();
        document.querySelectorAll('.tl-pop').forEach((x) => x.remove());
        if (g.length === 1) { window.cs15.seleciona(g[0]); return; }
        const pop = el('div', 'tl-pop');
        for (const e of g) { const b = el('button', 'tl-pi'); b.type = 'button'; b.append(el('span', 'tl-pic ' + cls(e), ICO_T[e.tipo] || '•'), el('span', null, `${relRp(st, e.t)} · ${e.tx}`)); b.onclick = (x) => { x.stopPropagation(); pop.remove(); window.cs15.seleciona(e); }; pop.append(b); }
        m.append(pop);
      };
      st.marks.append(m);
    }
  }
  document.addEventListener('click', () => document.querySelectorAll('.tl-pop').forEach((x) => x.remove()));
  function previa(st) {
    if (st.app_prev || !st.range) return; st.app_prev = true;
    const tip = el('div', 'tl-prev'); tip.hidden = true;
    const cv = document.createElement('canvas'); cv.width = 150; cv.height = 150; const lb = el('div', 'tl-prev-t');
    tip.append(cv, lb); st.range.parentElement.append(tip);
    let img = null, imgSrc = '';
    const mostra = (ev) => {
      const o = st.idx && st.idx.get(st.r); if (!o) return;
      if (st.root && st.root.classList.contains('td13-oculto')) { tip.hidden = true; return; }
      const r = st.range.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); const T = f * (st.dur || 0);
      const im = st.svg && st.svg.select('image').attr('href'); if (im && im !== imgSrc) { imgSrc = im; img = new Image(); img.src = im; }
      const g = cv.getContext('2d'); g.clearRect(0, 0, 150, 150); g.fillStyle = '#111'; g.fillRect(0, 0, 150, 150);
      if (img && img.complete) g.drawImage(img, 0, 0, 150, 150);
      for (const [p, arr] of o.players) { const s_ = rpAt(arr, T); if (!s_ || s_[4] <= 0) continue; const info = st.names.get(p) || {};
        g.beginPath(); g.arc(s_[1] * 150 / 1024, s_[2] * 150 / 1024, info.eu ? 5 : 3.5, 0, 7); g.fillStyle = s_[5] === 3 ? '#5c9cec' : '#e8963c'; g.fill(); if (info.eu) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); } }
      lb.textContent = relRp(st, T);
      tip.style.left = (f * 100) + '%'; tip.hidden = false;
    };
    st.range.addEventListener('pointermove', mostra);
    st.range.addEventListener('pointerdown', mostra);
    st.range.addEventListener('pointerleave', () => { tip.hidden = true; });
    st.range.addEventListener('pointerup', () => { tip.hidden = true; if (st.setPlay) st.setPlay(false); });
  }

  // ---- clique ligado: destaque no radar e nos cartões do lance selecionado
  let selApp = null;
  const ligaSelecao = () => {
    if (!window.cs15 || window.cs15.app) return;
    const orig = window.cs15.seleciona;
    window.cs15.seleciona = (ev) => { selApp = ev || null; const r = orig(ev); const st = window.rpSt; if (st && st.render) st.render(); return r; };
    window.cs15.app = true;
  };
  function desenhaSelecao(st, T) {
    if (!st.svg) return;
    let g = st.svg.select('g.app-sel'); if (g.empty()) g = st.svg.append('g').attr('class', 'app-sel').attr('pointer-events', 'none');
    g.selectAll('*').remove();
    if (st.cards) for (const c of st.cards.values()) { c.c.classList.remove('sel-app', 'alvo-app'); }
    const s_ = selApp; if (!s_ || +s_.r !== +st.r || (st.k != null && s_.k != null && +s_.k !== +st.k)) return;
    const perto = Math.abs(T - s_.t) < 6;
    const cardDe = (nomeOuP) => { if (!st.cards) return null; for (const [p, c] of st.cards) { const n = (st.names.get(p) || {}).nome; if (+p === +nomeOuP || n === nomeOuP) return c; } return null; };
    if (['flash', 'smoke', 'he', 'molotov'].includes(s_.tipo)) {
      const c = cardDe(s_.p); if (c) c.c.classList.add('sel-app');
      for (const h of s_.hits || []) if (h.dur >= 1) { const ch = cardDe(h.p); if (ch) ch.c.classList.add('alvo-app'); }
      if (!isNaN(s_.lx) && s_.lx) g.append('line').attr('x1', s_.lx).attr('y1', s_.ly).attr('x2', s_.x).attr('y2', s_.y).attr('stroke', SEL).attr('stroke-width', 4).attr('stroke-dasharray', '12 8').attr('opacity', perto ? 0.9 : 0.4);
      g.append('circle').attr('cx', s_.x).attr('cy', s_.y).attr('r', 26).attr('fill', 'none').attr('stroke', SEL).attr('stroke-width', 5).attr('class', 'app-pulso');
    } else if (s_.tipo === 'kill') {
      const ca = cardDe(s_.a), cv = cardDe(s_.v); if (ca) ca.c.classList.add('sel-app'); if (cv) cv.c.classList.add('alvo-app');
      if (!isNaN(s_.ox) && s_.ox) g.append('line').attr('x1', s_.ox).attr('y1', s_.oy).attr('x2', s_.x).attr('y2', s_.y).attr('stroke', SEL).attr('stroke-width', 4).attr('opacity', perto ? 0.9 : 0.4);
      g.append('circle').attr('cx', s_.x).attr('cy', s_.y).attr('r', 24).attr('fill', 'none').attr('stroke', SEL).attr('stroke-width', 5).attr('class', 'app-pulso');
    } else if (!isNaN(s_.x)) g.append('circle').attr('cx', s_.x).attr('cy', s_.y).attr('r', 24).attr('fill', 'none').attr('stroke', SEL).attr('stroke-width', 5).attr('class', 'app-pulso');
  }

  // ---- coach dentro do replay: ficha pequena na borda do radar durante os seus duelos
  function fichaCoach(st, T) {
    if (!st.mapBox) return;
    let f = st.mapBox.querySelector('.ch-ficha');
    const L = dash.data('lances');
    const oculto = st.root && st.root.classList.contains('td13-oculto');
    const l = !oculto && L.status === 'ok' && L.data ? L.data.find((x) => +x.partida === +st.k && +x.r === +st.r && x.tipo === 'duelo' && T >= +x.t0 - 6 && T <= (+x.t_fim || +x.t0) + 4) : null;
    if (!l || st.app_fichaOff === `${l && l.id}`) { if (f) f.remove(); return; }
    const fase = T < +l.t0 ? 'antes' : 'depois';
    const chave = `${l.id}|${fase}`;
    if (f && f.dataset.k === chave) return;
    if (!f) { f = el('div', 'ch-ficha'); st.mapBox.append(f); }
    f.dataset.k = chave; f.replaceChildren();
    const x = el('button', 'ch-x', '✕'); x.type = 'button'; x.title = 'Fechar'; x.onclick = (e) => { e.stopPropagation(); st.app_fichaOff = l.id; f.remove(); };
    if (fase === 'antes') {
      f.append(x, el('b', null, '🧠 Antes do contato'), el('div', null, perguntaLance(l)));
      const p = el('button', 'ch-a', '❚❚ Pausar aqui e pensar'); p.type = 'button'; p.onclick = () => st.setPlay && st.setPlay(false);
      f.append(p);
    } else {
      const vz = (v) => !v || v === 'None';
      f.append(x, el('b', null, `O que a demo registrou · ${l.resultado}`));
      const ir = (rot, t) => { if (t === '' || t == null || isNaN(+t)) return; const b = el('button', 'ch-a', `${rot} (${relRp(st, +t)})`); b.type = 'button'; b.onclick = () => { st.t = Math.max(0, +t - 0.5); st.setPlay && st.setPlay(false); st.render(); }; f.append(b); };
      ir('contato', l.t0);
      ir(l.quem_tiro1 === 'eu' ? 'seu 1º tiro' : '1º tiro dele', l.t_tiro1);
      ir('1º dano', l.t_dano1);
      if (!vz(l.util_col) || !vz(l.util_minha)) { const m = String(l.util_minha || l.util_col).match(/estourou ([\d,]+) s (antes|depois)/); if (m) ir('granada estourou', +l.t0 + (m[2] === 'antes' ? -1 : 1) * parseFloat(m[1].replace(',', '.'))); }
      ir(l.resultado === 'morreu' ? 'sua morte' : 'eliminação', l.t_elim);
      if (l.t_troca !== '' && l.t_troca != null) ir(`${window.csTroca ? window.csTroca.rotulo(l.troca_fato, { vitima: l.resultado === 'morreu' ? window.csTroca.euDe(l.partida) : l.adv, eu: window.csTroca.euDe(l.partida) }) : 'troca'} (${window.csTroca && l.quem_troca === window.csTroca.euDe(l.partida) ? 'você' : l.quem_troca})`, l.t_troca);
      const rv = el('button', 'ch-a ch-rv', 'Rever esta decisão ›'); rv.type = 'button'; rv.onclick = () => { RV.modo = 'escolher'; RV.id = l.id; RV.fase = 'ler'; RV.resp = {}; RV.conf = ''; RV.aval = {}; RV.ajuste = ''; window.abMostrar('comparar'); setTimeout(() => { const s_ = document.getElementById('parecidos'); if (s_) s_.scrollIntoView({ behavior: 'smooth' }); }, 300); };
      f.append(rv);
    }
  }

  // liga tudo no replay quando ele existir
  const ligaReplay = () => {
    const st = window.rpSt; if (!st || !st.idx) return;
    ligaSelecao();
    if (!st.app_marks && st.drawMarks) { st.app_marks = true; st.drawMarks = () => marcasApp(st); try { marcasApp(st); } catch (e) { /* */ } }
    previa(st);
  };
  setInterval(ligaReplay, 700);
  const extraAntes = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    const r = extraAntes ? extraAntes.apply(this, arguments) : undefined;
    try { desenhaSelecao(st, T); fichaCoach(st, T); } catch (e) { /* */ }
    return r;
  };

  // ---------- Leitura dos adversários (Debrief) ----------
  const LADO_N = { CT: 'CT', TR: 'TR' };
  dash.draw('app-leitura-adv', (box) => {
    const L = dash.data('leitura');
    if (L.status !== 'ok' || !L.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = +partidaAtual();
    const as = L.data.adversarios.filter((a) => +a.partida === k);
    if (!as.length) { box.append(el('p', 'note', 'Sem dados dos adversários nesta partida.')); return; }
    const prev = (a) => Object.values(a.zonas).reduce((s, z) => s + z.n / Math.max(1, z.total), 0) / Math.max(1, Object.keys(a.zonas).length);
    const mais = [...as].sort((a, b) => prev(b) - prev(a))[0];
    box.append(el('div', 'cr-cont', null));
    box.lastChild.append(el('b', null, `Mais previsível: ${mais.nome}`), el('span', 'ai-dica', ` · ${Object.entries(mais.zonas).map(([l, z]) => `${l}: ${z.lugar} em ${z.n} de ${z.total} rounds`).join(' · ')}`));
    const grade = el('div', 'la-grade');
    for (const a of as) {
      const c = el('div', 'la-card');
      const h = el('div', 'la-h'); h.append(el('b', null, a.nome), el('span', 'la-est ' + (a.estilo === 'agressivo' ? 'ag' : 'pa'), a.estilo === 'agressivo' ? 'agressivo' : 'passivo'));
      c.append(h);
      c.append(el('div', 'la-l', `1º contato em média aos ${a.contato == null ? '—' : fmt(a.contato, 0) + ' s'} · esteve na 1ª kill do round em ${a.abertura} de ${a.rounds}`));
      for (const [lado, z] of Object.entries(a.zonas)) {
        const lin = el('div', 'la-l');
        lin.append(el('span', 'la-lado ' + lado.toLowerCase(), LADO_N[lado] || lado), document.createTextNode(` aos 25 s: ${z.lugar} em ${z.n} de ${z.total}`));
        if (z.resto) lin.append(el('span', 'ai-dica', ` · nos 4 primeiros rounds ficou mais em ${z.ini}; repetiu depois em ${z.repetiu} de ${z.resto}`));
        const rs = el('span', 'la-rs'); for (const r of z.rounds) { const b = el('button', 'la-r', `R${r}`); b.type = 'button'; b.title = 'Ver este round aos 20 s'; b.onclick = () => verReplay(a.partida, r, 20); rs.append(b); } lin.append(rs);
        c.append(lin);
      }
      if (a.rot_n) c.append(el('div', 'la-l', `Como CT, saiu do lugar (mais de 15 m em 10 s) em ${a.rot_sim} de ${a.rot_n} vezes em que o time dele fez o primeiro contato longe dele${a.rot_sim / a.rot_n >= 0.6 ? ' · rotaciona rápido: um fake pode puxá-lo' : a.rot_sim / a.rot_n <= 0.3 ? ' · fica ancorado' : ''}`));
      if (a.gran) c.append(el('div', 'la-l', `Granada que repete: ${a.gran.tipo} em ${a.gran.destino} (${a.gran.n}x)`));
      if (a.apos_2v != null && a.normal != null) { const dif = a.normal - a.apos_2v; c.append(el('div', 'la-l' + (dif > 8 ? ' la-alerta' : ''), `Depois de 2 vitórias seguidas do time dele: contato aos ${fmt(a.apos_2v, 0)} s (nos outros rounds, ${fmt(a.normal, 0)} s)${dif > 8 ? ' · vem mais cedo quando está confiante: dá para esperar ele no ângulo' : ''}`)); }
      grade.append(c);
    }
    box.append(grade, el('p', 'note', 'Posição aos 25 s de cada round, primeiro contato (primeira kill ou morte dele) e granadas que ele lançou mais de uma vez para o mesmo lugar. "Repetiu depois" compara os 4 primeiros rounds de cada lado com o resto. São padrões desta partida: com poucos rounds, trate como pista, não como certeza.'));
  });

  // ---------- Como seria jogar contra vocês (Evolução) ----------
  dash.draw('app-contra-nos', (box) => {
    const L = dash.data('leitura');
    if (L.status !== 'ok' || !L.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = +partidaAtual();
    const T = L.data.time.find((x) => +x.partida === k);
    if (!T) { box.append(el('p', 'note', 'Sem dados desta partida.')); return; }
    const tot = L.data.time.reduce((o, x) => ({ qn: o.qn + x.quebra.n, qg: o.qg + x.quebra.ganhos, fn: o.fn + x.fakes.n, fg: o.fg + x.fakes.ganhos }), { qn: 0, qg: 0, fn: 0, fg: 0 });
    const tl = el('div', 'rc-top');
    const kpi = (rot, v, sub) => { const c = el('div', 'ai-kpi'); c.append(el('div', 'ai-kpi-l', rot), el('div', 'ai-kpi-v', v)); if (sub) c.append(el('div', 'ai-dica', sub)); tl.append(c); };
    for (const [lado, z] of Object.entries(T.previsivel)) kpi(`Você como ${lado} aos 25 s`, `${z.lugar}`, `em ${z.n} de ${z.total} rounds${z.n / z.total >= 0.6 ? ' · bem previsível' : ''}`);
    kpi('Round rápido depois de 2 lentos (TR)', tot.qn ? `${tot.qg} de ${tot.qn}` : '—', 'vitórias, em todas as partidas');
    kpi('Fakes (TR)', tot.fn ? `${tot.fg} de ${tot.fn}` : '—', 'granadas num bomb e plant no outro · vitórias, em todas as partidas');
    box.append(tl);
    const tr = T.rounds.filter((x) => x.lado === 'TR');
    if (tr.length) {
      box.append(el('h3', 'ev-h3', 'Ritmo dos rounds de TR nesta partida'));
      const fx = el('div', 'cn-fx');
      for (const x of tr) {
        const b = el('button', 'cn-r ' + (x.ritmo === 'rápido' ? 'ra' : x.ritmo === 'lento' ? 'le' : 'me') + (x.ganhou ? ' v' : ' d')); b.type = 'button';
        b.append(el('b', null, `R${x.r}`), el('span', null, x.ritmo || '—'), el('span', 'ai-dica', `${x.t1 != null ? `1º contato ${fmt(x.t1, 0)} s` : 'sem contato'}${x.plant != null ? ` · plant ${fmt(x.plant, 0)} s ${x.site}` : ''}`), el('span', 'cn-res', `${x.ganhou ? 'V' : 'D'}${x.fake ? ' · fake' : ''}`));
        b.title = x.fake ? `Granadas do time em: ${Object.entries(x.gran_sites).map(([s_, n]) => `${s_} (${n})`).join(', ')} · plant no ${x.site}` : '';
        b.onclick = () => verReplay(k, x.r, 0); fx.append(b);
      }
      box.append(fx);
      const seq = tr.map((x) => x.ritmo).filter(Boolean);
      let maior = 0, cur = 0; for (let i = 0; i < seq.length; i++) { cur = i && seq[i] === seq[i - 1] ? cur + 1 : 1; maior = Math.max(maior, cur); }
      if (maior >= 4) box.append(el('div', 'mt-causa', `💡 ${maior} rounds seguidos no mesmo ritmo. Alternar (um rápido depois de vários lentos) pega os CTs ainda arrumando as granadas.`));
    }
    box.append(el('p', 'note', 'Rápido = plant antes de 50 s (sem plant: contato antes de 20 s); lento = plant depois de 70 s (sem plant: contato depois de 45 s). Fake = 2 ou mais granadas do seu time num bomb antes do plant e plant no outro. Posição aos 25 s mostra quanto você repete o mesmo lugar: o adversário que presta atenção percebe.'));
  });

  // ---------- Quiz de economia (Treinar decisões) ----------
  const QZ = { i: null, resp: '' };
  dash.draw('app-quiz-eco', (box) => {
    const Q = dash.data('quiz_eco');
    if (Q.status !== 'ok' || !Q.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    if (!Q.data.length) { box.append(el('p', 'note', 'Nenhum round disponível ainda.')); return; }
    const pl = LS.le('cs-quiz-eco', { a: 0, n: 0 });
    if (QZ.i == null || QZ.i >= Q.data.length) QZ.i = Math.floor(Math.random() * Q.data.length);
    const x = Q.data[QZ.i];
    const top = el('div', 'br-ctl'); top.append(el('b', null, `${x.mapa} · round ${x.r} · adversário de ${x.lado_adv}`), el('span', 'ai-dica', `placar do quiz: ${pl.a} de ${pl.n}`));
    box.append(top);
    const ctx = el('div', 'cr-cont');
    ctx.append(el('span', null, `Round anterior deles: ${x.ant_tipo === 'full' ? 'compra cheia' : x.ant_tipo || '?'}, ${x.ant_venceu ? 'venceram' : 'perderam'}${x.ant_eq != null ? `, ${'$'}${(+x.ant_eq).toLocaleString('pt-BR')} em equipamento` : ''}. ${x.perdas ? `Perderam ${x.perdas} seguida${x.perdas === 1 ? '' : 's'} (bônus de derrota maior).` : 'Vêm de vitória.'}`));
    box.append(ctx);
    const ops = el('div', 'cp-ctl');
    for (const [v, r] of [['eco', 'Eco'], ['force', 'Force'], ['cheia', 'Compra cheia']]) {
      const b = el('button', 'cp-bt' + (QZ.resp === v ? ' on' : '') + (QZ.resp && v === x.resposta ? ' qz-certo' : ''), r); b.type = 'button'; b.disabled = !!QZ.resp;
      b.onclick = () => { QZ.resp = v; const p = LS.le('cs-quiz-eco', { a: 0, n: 0 }); p.n += 1; if (v === x.resposta) p.a += 1; LS.grava('cs-quiz-eco', p); dash.draw('app-quiz-eco'); };
      ops.append(b);
    }
    box.append(el('b', null, 'O que eles compram neste round?'), ops);
    if (QZ.resp) {
      const ok = QZ.resp === x.resposta;
      box.append(el('div', 'rv-res ' + (ok ? 'v' : 'd'), `${ok ? '✓ Acertou' : '✕ Era ' + x.resposta}: ${'$'}${(+x.eq).toLocaleString('pt-BR')} em equipamento no time deles.`));
      if (x.pos && x.pos.length) {
        let g = `<image href="/radar/${x.radar}.png" width="1024" height="1024" opacity=".85"/>`;
        for (const p of x.pos) g += `<circle cx="${p[0]}" cy="${p[1]}" r="16" fill="#e66a6a" stroke="#111" stroke-width="4"><title>${p[2]}</title></circle>`;
        const f = el('div', 'qz-fig'); f.innerHTML = `<svg viewBox="0 0 1024 1024" width="260" height="260">${g}</svg>`;
        box.append(el('div', 'ai-dica', 'Onde eles estavam aos 20 s:'), f);
      }
      const bs = el('div', 'pl3-bs');
      const nx = el('button', 'hr-b1', 'Próximo round ›'); nx.type = 'button'; nx.onclick = () => { QZ.i = null; QZ.resp = ''; dash.draw('app-quiz-eco'); };
      const vr = el('button', 'ai-tre-b', '▶ Ver o round'); vr.type = 'button'; vr.onclick = () => verReplay(x.partida, x.r, 0);
      bs.append(nx, vr); box.append(bs);
    }
    box.append(el('p', 'note', 'Pistol (rounds 1 e 13) fica de fora. Eco = quase nada comprado; force = compra parcial (pistola boa, SMG, colete); cheia = fuzil e granadas para todos. Times sem dinheiro costumam juntar todos num bomb ou jogar ângulos curtos: confira onde eles estavam.'));
  });

  // ---------- Controle do relógio (Duelos e mapa) ----------
  const RL = { mapa: '' };
  dash.draw('app-relogio', (box) => {
    const R = dash.data('relogio');
    if (R.status !== 'ok' || !R.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const mapas = [...new Set(R.data.map((x) => x.mapa))];
    const ch = el('div', 'cp-ctl');
    for (const m of ['', ...mapas]) { const b = el('button', 'cp-bt' + (RL.mapa === m ? ' on' : ''), m || 'Todos os mapas'); b.type = 'button'; b.onclick = () => { RL.mapa = m; dash.draw('app-relogio'); }; ch.append(b); }
    box.append(ch);
    const D = R.data.filter((x) => !RL.mapa || x.mapa === RL.mapa);
    const de = (t) => D.filter((x) => x.tipo === t);
    const vit = (xs) => (xs.length ? `${xs.filter((x) => x.ganhou).length} de ${xs.length}` : '—');
    const pct = (xs) => (xs.length ? Math.round(100 * xs.filter((x) => x.ganhou).length / xs.length) : null);
    const media = (xs, f) => { const v = xs.map(f).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const roundsCT = [...new Set(D.filter((x) => x.lado === 'CT').map((x) => `${x.partida}|${x.r}`))].length;
    const lista = (xs, rot, t) => { const w = el('div', 'rl-rs'); for (const x of xs.slice(0, 12)) { const b = el('button', 'la-r' + (x.ganhou ? ' v' : ' d'), `${x.mapa.slice(0, 3)} R${x.r}`); b.type = 'button'; b.title = rot(x); b.onclick = () => verReplay(x.partida, x.r, Math.max(0, t(x))); w.append(b); } return w; };
    const bloco = (tit, linhas, dica) => { const c = el('div', 'rl-b'); c.append(el('h3', 'ev-h3', tit)); for (const l of linhas) if (l) c.append(l); if (dica) c.append(el('div', 'ai-dica', dica)); return c; };
    const item = (rot, val, sub, lst, alerta) => { const d = el('div', 'rl-it' + (alerta ? ' al' : '')); const h = el('div', 'rl-ih'); h.append(el('span', null, rot), el('b', null, val)); d.append(h); if (sub) d.append(el('div', 'ai-dica', sub)); if (lst) d.append(lst); return d; };
    // CT
    const cedo = de('ct_cedo'), at = de('ct_atraso'), sat = de('ct_sem_atraso');
    const ctTodos = [...at, ...sat];
    const pCedo = pct(cedo), pOut = pct(ctTodos.filter((x) => !cedo.some((c) => c.partida === x.partida && c.r === x.r)));
    const ct = bloco('Como CT: atrasar o TR', [
      item('Você morreu antes dos 20 s', `${cedo.length} de ${roundsCT} rounds`, cedo.length ? `o time venceu ${vit(cedo)} desses (${pCedo}%)${pOut != null ? `; nos outros rounds de CT, ${pOut}%` : ''} · em média a ${fmt(media(cedo, (x) => x.dist), 0)} m de onde começou` : 'você não entregou o tempo cedo', lista(cedo, (x) => `morreu aos ${fmt(x.t, 0)} s em ${x.lugar}`, (x) => x.t - 6), cedo.length >= 2 && pCedo != null && pOut != null && pCedo < pOut),
      item('Granadas no 1º contato (2 ou mais)', `${vit(at)} vitórias`, at.length || sat.length ? `plant/fim em média aos ${fmt(media(at, (x) => x.entrada), 0)} s · sem granadas para atrasar: ${vit(sat)} vitórias, plant/fim aos ${fmt(media(sat, (x) => x.entrada), 0)} s` : '', lista(sat, (x) => `${x.n} granada(s) do seu time no 1º contato`, (x) => x.t - 3)),
    ], 'Morrer cedo como CT, longe de onde começou, entrega o mapa e o relógio para o TR. Granadas do seu time de 5 s antes a 15 s depois do primeiro contato contam como "atrasar". Os rounds listados no segundo item são os SEM granadas para atrasar.');
    // TR
    const gastou = de('tr_ct_gastou'), outros = de('tr_outros'), lurk = de('tr_lurk'), pp = de('tr_posplant');
    const ppCedo = pp.filter((x) => x.cedo), desarm = pp.filter((x) => x.sobrou != null);
    const tr = bloco('Como TR: gastar o tempo e as granadas do CT', [
      item('CT gastou 2+ granadas antes dos 40 s e vocês entraram depois dos 70 s', `${vit(gastou)} vitórias`, `nos outros rounds de TR: ${vit(outros)}`, lista(gastou, (x) => `${x.n} granadas do CT antes dos 40 s · plant aos ${fmt(x.plant, 0)} s`, (x) => 30)),
      item('Lurk (20 s ou mais a mais de 30 m de todo colega)', `${lurk.length} round${lurk.length === 1 ? '' : 's'}`, lurk.length ? `o time venceu ${vit(lurk)} · você fez ${lurk.reduce((a, x) => a + x.k, 0)} kills nesses rounds · ${fmt(media(lurk, (x) => x.seg), 0)} s longe do time em média` : 'você não ficou sozinho no meio do round', lista(lurk, (x) => `${x.seg} s longe do time · ${x.k} kills`, (x) => 15)),
      item('Pós-plant com você vivo', `${vit(pp)} vitórias`, pp.length ? `você ficou vivo ${fmt(media(pp, (x) => x.vivo), 0)} s depois do plant em média · morreu nos 10 s seguintes em ${ppCedo.length}${desarm.length ? ` · quando o CT desarmou, sobraram ${fmt(media(desarm, (x) => x.sobrou), 1)} s no relógio` : ''}` : '', lista(pp, (x) => `vivo ${fmt(x.vivo, 0)} s depois do plant${x.cedo ? ' · morreu cedo' : ''}`, (x) => x.t), ppCedo.length >= 2),
    ], 'No pós-plant, cada segundo que você continua vivo é um segundo a menos para o desarme. Morrer nos primeiros 10 s depois do plant devolve o tempo ao CT.');
    const g = el('div', 'rl-g'); g.append(ct, tr); box.append(g);
    box.append(el('p', 'note', 'Os botões são os rounds que formam cada conta (verde = vencido, vermelho = perdido); clique para ver no replay. Com poucas partidas os números mudam bastante: trate como pista.'));
  });

  // ---------- Mais jogadas por mapa (Execs e táticas) ----------
  const JR = { fonte: 'meu', mapa: '', lado: 'TR', persp: 'todos', time: '', compra: '', compraOutro: '', fase: '', aberto: '', resp: false, edita: '' };
  const FASE_N = { abertura: 'Abertura', meio: 'Meio do round', entrada: 'Entrada / contenção', posplant: 'Pós-plant' };
  const CAT_TIPO = { exec: 'Execute', split: 'Split', pressao: 'Fake', rush: 'Rush' };
  const jrFix = () => LS.le('cs-jog-fix', {});
  const jrChave = (x, lado) => `${x.fonte}|${x.k}|${x.r}|${lado}`;
  const jrTags = (x, lado) => {
    const f = jrFix()[jrChave(x, lado)] || {};
    const base = (x.tags[lado] || []).filter((t) => !(f.rem || []).includes(t.id));
    for (const rot of f.add || []) base.push({ id: 'manual_' + norm(rot), rot, fase: 'meio', t: null, det: 'marcada por você' });
    return base;
  };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\W+/g, '_');
  const outroLado = (l) => (l === 'TR' ? 'CT' : 'TR');
  const COMPRA_OP = [['', 'qualquer'], ['pistol', 'pistol'], ['eco', 'eco'], ['force', 'force'], ['cheia', 'cheia']];
  dash.draw('app-jogadas', (box) => {
    const J = dash.data('jogadas_rank'), C = dash.data('catalogo');
    if (J.status !== 'ok' || !J.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const redes = () => dash.draw('app-jogadas');
    const fz = el('div', 'cp-ctl');
    for (const [v, r] of [['meu', 'Minhas partidas'], ['pro', 'Demos profissionais'], ['cat', 'Catálogo profissional']]) { const b = el('button', 'cp-bt' + (JR.fonte === v ? ' on' : ''), r); b.type = 'button'; b.onclick = () => { JR.fonte = v; JR.aberto = ''; JR.time = ''; redes(); }; fz.append(b); }
    box.append(fz);
    const mk = (opts, val, on) => { const s_ = el('select'); for (const [v, r] of opts) s_.append(new Option(r, v)); s_.value = val; s_.onchange = () => { on(s_.value); JR.aberto = ''; redes(); }; return s_; };
    const fichas = (C.status === 'ok' && C.data && C.data.fichas) || [];
    // mapas da fonte
    const rs0 = J.data.filter((x) => x.fonte === JR.fonte);
    const cont = {}; if (JR.fonte === 'cat') for (const f of fichas) cont[f.mapa] = (cont[f.mapa] || 0) + 1; else for (const x of rs0) cont[x.mapa] = (cont[x.mapa] || 0) + 1;
    const mapas = Object.keys(cont).sort((a, b) => cont[b] - cont[a]);
    if (!mapas.length) { box.append(el('p', 'note', JR.fonte === 'pro' ? 'Nenhuma demo profissional na pasta ainda (além da de exemplo, que deveria aparecer aqui).' : 'Nenhuma partida analisada ainda.')); return; }
    if (!mapas.includes(JR.mapa)) JR.mapa = mapas[0];
    const f1 = el('div', 'br-ctl');
    f1.append(mk(mapas.map((m) => [m, `${m} (${cont[m]} ${JR.fonte === 'cat' ? 'fichas' : 'rounds'})`]), JR.mapa, (v) => { JR.mapa = v; JR.time = ''; }));
    f1.append(mk([['TR', 'lado TR'], ['CT', 'lado CT']], JR.lado, (v) => { JR.lado = v; }));
    if (JR.fonte === 'cat') {
      box.append(f1);
      const F = fichas.filter((f) => f.mapa === JR.mapa && f.lado === JR.lado);
      const tp = {}; for (const f of F) tp[f.tipo] = (tp[f.tipo] || 0) + 1;
      const tab = el('div', 'jr-tab');
      for (const [t, n] of Object.entries(tp).sort((a, b) => b[1] - a[1])) {
        const it = el('div', 'jr-row'); it.append(el('b', null, t), el('span', 'jr-n', `${n} exemplo${n === 1 ? '' : 's'}`));
        const b = el('button', 'ai-tre-b', 'Abrir no catálogo'); b.type = 'button'; b.onclick = () => abreCatalogo(JR.mapa, JR.lado, t); it.append(b); tab.append(it);
      }
      if (!F.length) tab.append(el('p', 'note', `Nenhuma ficha de ${JR.lado} na ${JR.mapa} no catálogo.`));
      box.append(tab, el('p', 'note', `${F.length} fichas de ${JR.lado} na ${JR.mapa}. O catálogo diz quantos exemplos de cada jogada existem para estudar, não com que frequência ela é usada: para frequência, use Minhas partidas ou Demos profissionais.`));
      return;
    }
    const outro = outroLado(JR.lado);
    if (JR.fonte === 'meu') f1.append(mk([['todos', 'feitas por vocês e contra vocês'], ['nos', 'feitas pelo seu time'], ['eles', 'feitas contra vocês']], JR.persp, (v) => { JR.persp = v; }));
    else { const times = [...new Set(rs0.filter((x) => x.mapa === JR.mapa).map((x) => x.times[JR.lado]))].filter(Boolean).sort(); f1.append(mk([['', 'os dois times'], ...times.map((t) => [t, t])], JR.time, (v) => { JR.time = v; })); }
    f1.append(el('span', 'ai-dica', `compra do ${JR.lado}`), mk(COMPRA_OP, JR.compra, (v) => { JR.compra = v; }), el('span', 'ai-dica', `do ${outro}`), mk(COMPRA_OP, JR.compraOutro, (v) => { JR.compraOutro = v; }));
    f1.append(mk([['', 'todas as fases'], ...Object.entries(FASE_N)], JR.fase, (v) => { JR.fase = v; }));
    box.append(f1);
    const ok = (x) => x.mapa === JR.mapa && (JR.fonte !== 'meu' || JR.persp === 'todos' || x.times[JR.lado] === (JR.persp === 'nos' ? 'Seu time' : 'Adversário')) && (JR.fonte !== 'pro' || !JR.time || x.times[JR.lado] === JR.time)
      && (!JR.compra || x.compra[JR.lado] === JR.compra) && (!JR.compraOutro || x.compra[outro] === JR.compraOutro);
    const RS = rs0.filter(ok);
    const N = RS.length; const nP = new Set(RS.map((x) => x.k)).size;
    const grupos = {};
    for (const x of RS) {
      const vistos = new Set();
      for (const t of jrTags(x, JR.lado)) {
        if (JR.fase && t.fase !== JR.fase) continue;
        if (vistos.has(t.id)) continue; vistos.add(t.id);
        const g = grupos[t.id] || (grupos[t.id] = { id: t.id, rot: t.rot, fase: t.fase, itens: [] });
        g.itens.push({ x, t });
      }
    }
    const L = Object.values(grupos).sort((a, b) => b.itens.length - a.itens.length);
    const top = el('div', 'cr-cont'); top.append(el('b', null, `${N} rounds de ${JR.lado} elegíveis`), el('span', 'ai-dica', ` · ${nP} ${JR.fonte === 'pro' ? 'demo' : 'partida'}${nP === 1 ? '' : 's'} · ${JR.fonte === 'meu' ? (JR.persp === 'nos' ? 'seu time' : JR.persp === 'eles' ? 'adversários' : 'os dois') : (JR.time || 'os dois times')} no ${JR.lado} · ordenado por quantas vezes apareceu`));
    box.append(top);
    if (window.csEvidencia) {
      const fs = (f) => J.data.filter((x) => x.fonte === f && x.mapa === JR.mapa).length;
      const comTag = RS.filter((x) => jrTags(x, JR.lado).some((t) => !JR.fase || t.fase === JR.fase)).length;
      const nCat = fichas.filter((f) => f.mapa === JR.mapa && f.lado === JR.lado).length;
      const fix = Object.keys(LS.le('cs-jog-fix', {})).filter((c) => c.endsWith('|' + JR.lado)).length;
      const ga = JR.aberto && grupos[JR.aberto];
      window.csEvidencia(box, {
        id: 'ranking-' + JR.fonte,
        definicao: `Frequência = rounds de ${JR.lado} em que a jogada foi reconhecida ÷ rounds de ${JR.lado} elegíveis com os filtros. Um round pode ter mais de uma tag (por exemplo, "execução no B" e "com flash de entrada"), por isso as porcentagens somadas podem passar de 100%.`,
        base: [['Fonte', JR.fonte === 'meu' ? 'suas partidas' : 'demos profissionais'], ['Mapa e lado', `${JR.mapa} · ${JR.lado}`], ['Compra', `${JR.compra || 'todas'} (do ${outro}: ${JR.compraOutro || 'todas'})`], ['Fase', JR.fase ? FASE_N[JR.fase] : 'todas'], ['Perspectiva', JR.fonte === 'meu' ? JR.persp : (JR.time || 'os dois times')]],
        referencia: 'contagem simples, sem comparação',
        num: comTag, den: N, partidas: nP, unidade: ['round classificado', 'rounds classificados'], estado: N ? undefined : 'zero_oport',
        categorias: [{ rot: 'Rounds neste mapa nas suas partidas', n: fs('meu') }, { rot: 'Rounds neste mapa nas demos profissionais', n: fs('pro') },
          { rot: 'Fichas do catálogo profissional neste mapa e lado', n: nCat, def: `o catálogo (${fichas.length} fichas ao todo) mede quanto conteúdo existe para estudar, não com que frequência a jogada é usada` },
          { rot: 'Correções manuais de tags suas neste lado', n: fix, def: 'tags que você tirou ou pôs à mão entram na contagem' }],
        excluidos: [{ motivo: 'rounds elegíveis sem nenhuma jogada reconhecida (cobertura da classificação)', n: N - comTag }],
        natureza: ['registro', 'regra'], limites: ['As tags vêm de regras sobre posições, granadas, plant e mortes: são interpretação, não o que o time combinou.', ...(JR.mapa === 'Nuke' ? ['Na Nuke o programa não usa a distância até o centro do bomb (os bombs ficam um sobre o outro); usa o ponto do plant.'] : [])],
        casos: ga ? ga.itens.map((o) => ({ k: o.x.k, r: o.x.r, t: +(o.t.t || 0), st: o.x.vencedor === JR.lado ? 'ok' : 'erro', rot: `${ga.rot} · ${o.x.k >= 900 ? 'pro' : 'partida'} ${o.x.k} · R${o.x.r}` })) : [],
      });
    }
    if (!L.length) { box.append(el('p', 'note', 'Nenhuma jogada com esses filtros.')); return; }
    const catN = (id) => { const tp = CAT_TIPO[id.split('_')[0]]; if (!tp) return null; return { tp, n: fichas.filter((f) => f.mapa === JR.mapa && f.lado === JR.lado && f.tipo === tp).length }; };
    const tab = el('div', 'jr-tab');
    L.forEach((g, i) => {
      const n = g.itens.length, v = g.itens.filter((o) => o.x.vencedor === JR.lado).length, np = new Set(g.itens.map((o) => o.x.k)).size;
      const row = el('button', 'jr-row' + (JR.aberto === g.id ? ' on' : '')); row.type = 'button';
      const bar = el('span', 'jr-bar'); const bi = el('i'); bi.style.width = (100 * n / Math.max(1, N)) + '%'; bar.append(bi);
      row.append(el('span', 'jr-pos', String(i + 1)), el('span', 'jr-rot', null), el('span', 'jr-n', `${n} de ${N}`), bar, el('span', 'jr-v', `${v} de ${n} vencidos (${Math.round(100 * v / n)}%)`), el('span', 'ai-dica', `${np} ${JR.fonte === 'pro' ? 'demo' : 'partida'}${np === 1 ? '' : 's'} · ${FASE_N[g.fase]}`));
      row.querySelector('.jr-rot').append(el('b', null, g.rot));
      const cn = catN(g.id); if (cn && cn.n) row.querySelector('.jr-rot').append(el('span', 'jr-cat', ` · ${cn.n} no catálogo`));
      row.onclick = () => { JR.aberto = JR.aberto === g.id ? '' : g.id; JR.resp = false; JR.edita = ''; redes(); };
      tab.append(row);
      if (JR.aberto === g.id) tab.append(detalhe(g, N, cn));
    });
    box.append(tab);
    box.append(el('p', 'note', 'Reconhecido por regras, só com o que a demo registra: rush (plant antes de 35 s ou 3 TR juntos no primeiro contato antes de 20 s), exec (3 ou mais granadas do TR no bomb nos 20 s antes do plant), split (TR chegando ao bomb por 2 ou mais caminhos separados), pressão no outro bomb (2 ou mais granadas lá antes do plant; a intenção de enganar só você confirma), lurk (20 s a mais de 30 m de todo colega), formação do CT aos 20 s, avanço por informação, granadas para atrasar, rotação, retake (CTs indo para o bomb nos 12 s depois do plant) ou guardar. Um round pode ter várias etiquetas. Na Nuke, sem o andar, o programa não separa o A do B. Errou? Abra a jogada e use ✎ no round para corrigir.'));
  });
  function abreCatalogo(mapa, lado, tipo) {
    const X = window.csExecs && window.csExecs.EX; if (!X) return;
    X.secao = 'cat'; X.tat = null; X.cat = Object.assign({}, X.cat || {}, { mapa, lado, tipo, eco: '', cob: '', q: '', pag: 0, aberta: null });
    window.abMostrar('execs'); dash.draw('ex-taticas');
    setTimeout(() => { const s_ = document.getElementById('execs'); if (s_) s_.scrollIntoView({ behavior: 'smooth' }); }, 150);
  }
  function detalhe(g, N, cn) {
    const w = el('div', 'jr-det');
    const outro = outroLado(JR.lado);
    const bs = el('div', 'pl3-bs');
    const b1 = el('button', 'hr-b1', JR.resp ? 'Ver os rounds' : `Como o ${outro} respondeu?`); b1.type = 'button'; b1.onclick = () => { JR.resp = !JR.resp; dash.draw('app-jogadas'); };
    const b2 = el('button', 'ai-tre-b', 'Treinar contra isso'); b2.type = 'button'; b2.onclick = () => treinar(g);
    const b3 = el('button', 'ai-tre-b', '+ Playlist'); b3.type = 'button';
    b3.onclick = () => { const P = LS.le('cs-playlists-v1', []); P.unshift({ id: 'P' + Date.now(), nome: `${JR.mapa} · ${g.rot}`, em: new Date().toISOString(), itens: g.itens.slice(0, 60).map((o) => ({ k: o.x.k, r: o.x.r, t: Math.max(0, (o.t.t || 0) - 5), rot: `${o.x.data || ''} R${o.x.r} · ${g.rot}`, em: new Date().toISOString() })) }); LS.grava('cs-playlists-v1', P); try { dash.draw('pl14-lista'); } catch (e) { /* */ } b3.textContent = '✓ Playlist criada (aba Replay)'; };
    bs.append(b1, b2, b3);
    if (g.itens.length >= 2) { const b4 = el('button', 'ai-tre-b', 'Comparar 2 lado a lado'); b4.type = 'button'; b4.onclick = () => { const [a, b] = g.itens; CR.fonte = JR.fonte === 'pro' ? 'pro' : 'meu'; CR.mapa = JR.mapa; CR.ret = null; CR.ab = [`${a.x.k}|${a.x.r}`, `${b.x.k}|${b.x.r}`]; CR.t = 0; window.abMostrar('comparar'); setTimeout(() => { dash.draw('app-comparar-ab'); const s_ = document.getElementById('comparar-ab'); if (s_) s_.scrollIntoView({ behavior: 'smooth' }); }, 300); }; bs.append(b4); }
    if (cn && cn.n) { const b5 = el('button', 'ai-tre-b', `Ver os ${cn.n} exemplos no catálogo`); b5.type = 'button'; b5.onclick = () => abreCatalogo(JR.mapa, JR.lado, cn.tp); bs.append(b5); }
    w.append(bs);
    if (JR.resp) {
      const rsp = {};
      for (const o of g.itens) for (const t of jrTags(o.x, outro)) { const q = rsp[t.id] || (rsp[t.id] = { rot: t.rot, n: 0, v: 0 }); q.n += 1; if (o.x.vencedor === outro) q.v += 1; }
      const L = Object.values(rsp).sort((a, b) => b.n - a.n).slice(0, 8);
      w.append(el('div', 'ai-dica', `O que o ${outro} fez nesses mesmos ${g.itens.length} rounds (e quanto ganhou com cada resposta):`));
      const t = el('div', 'jr-resp');
      for (const q of L) { const r = el('div', 'jr-ri'); r.append(el('span', null, q.rot), el('b', null, `${q.n}x`), el('span', 'ai-dica', `${q.v} vencidos pelo ${outro}`)); t.append(r); }
      w.append(t);
      return w;
    }
    const lst = el('div', 'jr-rs');
    for (const o of g.itens) {
      const it = el('div', 'jr-ri2 ' + (o.x.vencedor === JR.lado ? 'v' : 'd'));
      const b = el('button', 'la-r', `${o.x.data ? o.x.data + ' · ' : ''}R${o.x.r}${o.x.vencedor === JR.lado ? ' · V' : ' · D'}`); b.type = 'button'; b.title = 'Abrir no replay 5 s antes';
      b.onclick = () => verReplay(o.x.k, o.x.r, Math.max(0, (o.t.t || 0) - 5));
      it.append(b, el('span', 'ai-dica', [o.t.det, `${o.x.times[JR.lado]}`, `compra ${o.x.compra[JR.lado] || '?'} x ${o.x.compra[outroLado(JR.lado)] || '?'}`].filter(Boolean).join(' · ')));
      const ed = el('button', 'la-r', '✎'); ed.type = 'button'; ed.title = 'Corrigir as etiquetas deste round'; ed.onclick = () => { JR.edita = JR.edita === jrChave(o.x, JR.lado) ? '' : jrChave(o.x, JR.lado); dash.draw('app-jogadas'); };
      it.append(ed); lst.append(it);
      if (JR.edita === jrChave(o.x, JR.lado)) lst.append(editor(o.x));
    }
    w.append(lst);
    return w;
  }
  function editor(x) {
    const ch = jrChave(x, JR.lado); const F = jrFix(); const f = F[ch] || { rem: [], add: [] };
    const w = el('div', 'jr-ed');
    w.append(el('div', 'ai-dica', `Etiquetas do ${JR.lado} neste round (clique para tirar ou devolver):`));
    const c = el('div', 'br-chips');
    for (const t of x.tags[JR.lado] || []) { const fora = (f.rem || []).includes(t.id); const b = el('button', 'cp-bt' + (fora ? '' : ' on'), (fora ? '✕ ' : '') + t.rot); b.type = 'button'; b.onclick = () => { f.rem = fora ? f.rem.filter((y) => y !== t.id) : [...(f.rem || []), t.id]; F[ch] = f; LS.grava('cs-jog-fix', F); dash.draw('app-jogadas'); }; c.append(b); }
    for (const rot of f.add || []) { const b = el('button', 'cp-bt on', rot + ' ✕'); b.type = 'button'; b.onclick = () => { f.add = f.add.filter((y) => y !== rot); F[ch] = f; LS.grava('cs-jog-fix', F); dash.draw('app-jogadas'); }; c.append(b); }
    const inp = el('input', 'mt2-in rv-txt'); inp.placeholder = 'acrescentar uma etiqueta (ex.: Fake A, confirmado na call)';
    inp.onkeydown = (ev) => { if (ev.key === 'Enter' && inp.value.trim()) { f.add = [...(f.add || []), inp.value.trim()]; F[ch] = f; LS.grava('cs-jog-fix', F); dash.draw('app-jogadas'); } };
    w.append(c, inp);
    return w;
  }
  function treinar(g) {
    const o = g.itens[Math.floor(Math.random() * g.itens.length)];
    const L = dash.data('lances');
    if (o.x.fonte === 'meu' && L.status === 'ok' && L.data) {
      const l = L.data.filter((y) => +y.partida === +o.x.k && +y.r === +o.x.r && y.tipo === 'duelo').sort((a, b) => Math.abs(+a.t0 - (o.t.t || 0)) - Math.abs(+b.t0 - (o.t.t || 0)))[0];
      if (l) { RV.modo = 'escolher'; RV.id = l.id; RV.fase = 'ler'; RV.resp = {}; RV.conf = ''; RV.aval = {}; RV.ajuste = ''; window.abMostrar('comparar'); setTimeout(() => { dash.draw('app-parecidos'); const s_ = document.getElementById('parecidos'); if (s_) s_.scrollIntoView({ behavior: 'smooth' }); }, 300); return; }
    }
    if (window.csNeblina) window.csNeblina(true);
    verReplay(o.x.k, o.x.r, Math.max(0, (o.t.t || 0) - 8));
    setTimeout(() => { const st = window.rpSt; if (st && st.setPlay) st.setPlay(false); }, 900);
  }

  // ---------- treinar uma morte no servidor local (aba Mira) ----------
  dash.draw('app-mortes-treino', (box) => {
    const M = dash.data('mortes_treino');
    if (M.status !== 'ok' || !M.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const ms = M.data.filter((m) => String(m.partida) === partidaAtual());
    if (!ms.length) { box.append(el('p', 'note', 'Nenhuma morte em duelo com posição registrada nesta partida.')); return; }
    box.append(el('p', 'note', 'Para cada morte em duelo: 4 linhas para colar no console do CS2. A 1ª abre o mapa num servidor local; a 2ª prepara o servidor e cria um bot do outro time; a 3ª põe o bot onde estava quem te matou; a 4ª te coloca onde você estava, olhando para onde você olhava. O bot fica parado e não atira: treine o pico, a mira e a alternativa.'));
    for (const m of ms) {
      const c = el('details', 'mt-it');
      const sm = el('summary'); sm.append(el('b', null, `Round ${m.r} · ${m.lugar.replace(/^no /, '')}`), el('span', 'ai-dica', ` morto por ${m.adv} (${m.arma_adv}) em ${m.lugar_adv.replace(/^no /, '')}`));
      c.append(sm);
      if (m.causa) c.append(el('div', 'mt-causa', m.causa));
      if (m.dica) c.append(el('div', 'ai-dica', '💡 ' + m.dica));
      const pre = el('pre', 'mt-cmd', m.comandos.join('\n'));
      const bts = el('div', 'pl3-bs');
      const cp = el('button', 'ai-tre-b', '📋 Copiar os comandos'); cp.type = 'button';
      cp.onclick = async () => { try { await navigator.clipboard.writeText(m.comandos.join('\n')); cp.textContent = '✓ Copiado'; } catch (e) { const r = document.createRange(); r.selectNodeContents(pre); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); cp.textContent = 'Selecionado: Ctrl+C'; } };
      const vr = el('button', 'ai-tre-b', '▶ Ver no replay'); vr.type = 'button'; vr.onclick = () => irLance(m.partida, m.r, m.t);
      bts.append(cp, vr); c.append(pre, bts); box.append(c);
    }
  });

  // ---------- situações numéricas (aba Duelos e mapa) ----------
  const SIT = { mapa: '' };
  dash.draw('app-situacoes', (box) => {
    const S = dash.data('situacoes');
    if (S.status !== 'ok' || !S.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const mapas = [...new Set(S.data.estados.map((x) => x.mapa).filter(Boolean))];
    const fl = el('div', 'ai-fil');
    const chip = (t, v) => { const c = el('button', 'ai-ch' + (SIT.mapa === v ? ' on' : ''), t); c.type = 'button'; c.onclick = () => { SIT.mapa = v; dash.draw('app-situacoes'); }; fl.append(c); };
    chip('Todos os mapas', ''); mapas.forEach((m) => chip(m, m)); box.append(fl);
    const est = Object.fromEntries(S.data.estados.filter((x) => x.mapa === SIT.mapa).map((x) => [x.estado, x]));
    box.append(el('h3', 'ev-h3', 'Rounds ganhos pelo seu time em cada situação'));
    const g = el('div', 'st-grade');
    g.append(el('div', 'st-c st-h', 'seu time ↓ / inimigos →'));
    for (let a = 5; a >= 1; a--) g.append(el('div', 'st-c st-h', String(a)));
    for (let m = 5; m >= 1; m--) {
      g.append(el('div', 'st-c st-h', String(m)));
      for (let a = 5; a >= 1; a--) {
        const x = est[`${m}v${a}`];
        const c = el('div', 'st-c');
        if (x) { c.textContent = `${x.pct}%`; c.title = `${m} contra ${a}: venceu ${x.vitorias} de ${x.rounds} rounds`; c.style.background = corNota(x.pct); c.style.color = '#111'; c.append(el('small', null, `${x.vitorias}/${x.rounds}`)); }
        else c.classList.add('vz');
        g.append(c);
      }
    }
    box.append(g);
    box.append(el('p', 'note', 'Cada quadrado: quando o seu time chegou a essa contagem de vivos no round, quantas vezes ganhou. Compare 5v4 (abriram o round bem) com 4v5 (perderam a abertura): a diferença mostra quanto pesa a primeira morte.'));
    const cl = S.data.clutch.filter((x) => x.mapa === SIT.mapa).sort((a, b) => a.contra - b.contra);
    if (cl.length) {
      box.append(el('h3', 'ev-h3', 'Você sozinho vivo no time (clutch)'));
      const lst = el('div', 'st-cl');
      for (const x of cl) lst.append(el('span', 'qz-chip', `1v${x.contra}: ${x.vitorias} de ${x.rounds}`));
      box.append(lst);
    }
    const du = S.data.duelos.filter((d) => !SIT.mapa || d.mapa === SIT.mapa);
    if (du.length) {
      box.append(el('h3', 'ev-h3', 'Seus duelos conforme a situação'));
      const linha = (rot, xs, dica) => {
        const tr = el('tr'); const v = xs.filter((d) => d.venceu).length;
        tr.append(el('td', 'l', rot), el('td', null, String(xs.length)), el('td', null, xs.length ? `${Math.round((100 * v) / xs.length)}%` : '—'), el('td', 'l ai-dica', dica || ''));
        return tr;
      };
      const tb = el('table', 'ev-tab'); const th = el('tr'); ['Situação', 'Duelos', 'Venceu', ''].forEach((t, i) => th.append(el('th', i === 0 || i === 3 ? 'l' : null, t)));
      const hd = el('thead'); hd.append(th); tb.append(hd); const bd = el('tbody');
      bd.append(linha('Seu time com mais vivos', du.filter((d) => d.contagem === 'vantagem')), linha('Números iguais', du.filter((d) => d.contagem === 'igual')),
        linha('Seu time com menos vivos', du.filter((d) => d.contagem === 'desvantagem')),
        linha('Inimigo sozinho no local', du.filter((d) => d.perto === 1)),
        linha('2 ou mais inimigos no local', du.filter((d) => d.perto >= 2), 'pico contra vários: só com flash ou colega para trocar'));
      for (const l of ['TR', 'CT']) { const xs = du.filter((d) => d.lado === l && d.perto >= 2); if (xs.length) bd.append(linha(`… no lado ${l}`, xs)); }
      tb.append(bd); const tw = el('div', 'tw'); tw.append(tb); box.append(tw);
      const pct = Math.round((100 * du.filter((d) => d.perto >= 2).length) / du.length);
      box.append(el('p', 'note', `${pct}% dos seus duelos foram contra um lugar com 2 ou mais inimigos a até 15 m do adversário. "Local" = inimigos vivos perto de quem você enfrentou no começo do duelo.`));
    }
  });

  // ---------- quando você joga melhor (aba Evolução) ----------
  dash.draw('app-quando', (box) => {
    const Q = dash.data('quando');
    if (Q.status !== 'ok' || !Q.data) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    if (Q.data.n < 2) { box.append(el('p', 'note', 'Com mais partidas analisadas aparece aqui em que horário e em que momento da sessão você joga melhor.')); return; }
    const bloco = (tit, rows) => {
      if (!rows.length) return;
      const c = el('div', 'ev-card'); c.append(el('b', null, tit));
      const best = Math.max(...rows.filter((r) => r.n >= 2 && r.nota != null).map((r) => r.nota), -1);
      for (const r of rows) {
        const l = el('div', 'nt-pl qd-l'); l.append(el('span', null, r.grupo), barraNota(r.nota), el('b', null, r.nota == null ? '–' : String(r.nota)));
        const sub = el('div', 'ai-dica qd-s', `${r.n} ${r.n === 1 ? 'partida' : 'partidas'} · ${r.vit}% de vitórias${r.adr != null ? ` · ADR ${fmt(r.adr, 0)}` : ''}${r.nota === best && r.n >= 2 ? ' · melhor' : ''}`);
        c.append(l, sub);
      }
      return c;
    };
    const g = el('div', 'ev-grade');
    for (const [t, k] of [['Por horário', 'horario'], ['Na sessão (partidas seguidas, com menos de 3 h entre elas)', 'sessao'], ['Depois do resultado anterior (na mesma sessão)', 'depois']]) {
      const b = bloco(t, Q.data[k]); if (b) g.append(b);
    }
    box.append(g);
    box.append(el('p', 'note', 'Barra e número = nota média da partida (0 a 100). Com poucas partidas num grupo, a diferença pode ser acaso; vale olhar de novo quando cada grupo tiver 5 ou mais. Se a nota cai na 3ª partida seguida ou depois de derrota, uma pausa costuma render mais que mais uma fila.'));
  });

  // ---------- neblina de guerra no Replay 2D: só os inimigos que o seu time via; quem sumiu fica onde foi visto pela última vez ----------
  const NEB = { on: false, src: null, idx: null };
  const nebIdx = () => {
    const N_ = dash.data('neblina');
    if (N_.status !== 'ok' || !N_.data) return null;
    if (NEB.src !== N_.data) {
      NEB.src = N_.data; NEB.idx = new Map();
      for (const x of N_.data) {
        const k = x.partida + '|' + x.r;
        if (!NEB.idx.has(k)) NEB.idx.set(k, new Map());
        NEB.idx.get(k).set(x.nome, String(x.iv).split(';').map((s_) => s_.split('-').map(Number)));
      }
    }
    return NEB.idx;
  };
  function tiraNeblina(st) {
    if (!st._neb) return;
    st.gPl.selectAll('g.pl').style('display', null);
    for (const [, c] of st.cards || []) { c.c.style.visibility = ''; c.c.classList.remove('neb-oc'); }
    st.svg.select('g.neb-fant').remove();
    if (st._nebAviso) st._nebAviso.remove();
    st._neb = false; st._nebAviso = null;
  }
  function aplicaNeblina(st, o, T) {
    if (!NEB.on || st.root.classList.contains('td13-oculto')) { tiraNeblina(st); return; }
    const idx = nebIdx();
    const eu = [...(st.names || [])].find(([, v]) => v.eu);
    if (!idx || !eu) return;
    const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; };
    const meu = tm(eu[0]);
    const nome = (p) => (st.names.get(+p) || {}).nome;
    const R = idx.get(st.k + '|' + st.r) || new Map();
    const visivel = (n) => (R.get(n) || []).some(([a, b]) => a <= T && T <= b);
    st.gPl.selectAll('g.pl').style('display', (d) => (d && tm(d.p) !== meu && !visivel(nome(d.p)) ? 'none' : null));
    // adversário fora da visão do time: o cartão fica (nome), mas vida e armas somem, como no jogo
    for (const [p, c] of st.cards || []) c.c.classList.toggle('neb-oc', tm(p) !== meu && !visivel(nome(p)));
    let gg = st.svg.select('g.neb-fant'); if (gg.empty()) gg = st.svg.append('g').attr('class', 'neb-fant td13-fant');
    const fant = [];
    for (const [p, arr] of o.players) {
      if (tm(p) === meu) continue;
      const n = nome(p); if (visivel(n)) continue;
      let agora = arr[0]; for (const f of arr) { if (f[0] <= T) agora = f; else break; }
      if (agora[4] <= 0) continue;  // já morreu
      const ivs = (R.get(n) || []).filter(([a]) => a <= T);
      if (!ivs.length) continue;
      const u = Math.min(T, Math.max(...ivs.map(([, b]) => b)));
      let lo = arr[0]; for (const f of arr) { if (f[0] <= u) lo = f; else break; }
      fant.push({ p, x: lo[1], y: lo[2], s: T - u });
    }
    const sel = gg.selectAll('g').data(fant, (d) => d.p).join((en) => { const g = en.append('g'); g.append('circle').attr('r', 15); g.append('text').attr('text-anchor', 'middle').attr('dy', '0.35em').text('?'); g.append('text').attr('class', 'td13-ft').attr('text-anchor', 'middle').attr('y', 32); return g; });
    sel.attr('transform', (d) => `translate(${d.x},${d.y})`).style('opacity', (d) => Math.max(0.3, 1 - d.s / 15));
    sel.select('text.td13-ft').text((d) => `visto há ${fmt(d.s, 1)} s`);
    if (!st._nebAviso && st.mapBox) { st._nebAviso = el('div', 'neb-av', 'Neblina: só os inimigos que o seu time via · N desliga'); (st.mapBox.querySelector('.rp16-acoes') || st.mapBox).append(st._nebAviso); }
    st._neb = true;
  }
  const antExtra = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (antExtra) antExtra.apply(this, arguments);
    try { aplicaNeblina(st, o, T); } catch (e) { console.error('neblina', e); }
  };
  window.csNeblina = (lig) => {
    NEB.on = lig == null ? !NEB.on : !!lig;
    document.querySelectorAll('.neb-bt').forEach((b) => { b.textContent = NEB.on ? '🌫 Neblina de guerra: ligada' : '🌫 Neblina de guerra'; b.classList.toggle('on', NEB.on); });
    const st = window.rpSt; if (st && st.render) st.render();
  };
})();

// ---------- busca global (Ctrl+K), aviso de versão nova, "o que há de novo" e relatório de erro ----------
(function () {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const api = (u, corpo) => fetch(u, corpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).then((r) => r.json());
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const LSle = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const ROT_ABA = () => { const o = {}; document.querySelectorAll('.abas button[data-para]').forEach((b) => { o[b.dataset.para] = b.textContent.trim(); }); return o; };
  const partidaAtual = () => (window.csAba && window.csAba.partida) || '';

  // ---- busca
  function itens(q) {
    const out = []; const R = ROT_ABA();
    const m = q.match(/round\s*(\d{1,2})/i) || q.match(/^r\s*(\d{1,2})$/i);
    if (m) out.push({ ico: '▶', rot: `Round ${m[1]} da partida atual no replay`, sub: 'Replay 2D', go: () => { window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(+m[1], 0, +partidaAtual() || undefined, true); } });
    const P = (dash.data('partidas').data || []);
    for (const p of [...P].reverse()) {
      out.push({ ico: '🎮', rot: `${p.mapa} · ${p.data || ''} · ${p.placar} ${p.resultado || ''}`, sub: 'Partida › abrir no replay', txt: `partida ${p.mapa} ${p.data} ${p.placar} ${p.resultado} replay`, go: () => { if (window.csAba) window.csAba.partida = String(p.partida); window.abMostrar('replay'); window.rpIrPara && window.rpIrPara(1, 0, p.partida, true); } });
      out.push({ ico: '📋', rot: `Debrief: ${p.mapa} · ${p.data || ''} · ${p.placar}`, sub: 'Partida › Debrief', txt: `debrief ${p.mapa} ${p.data} ${p.placar}`, go: () => window.csAbrirDebrief && window.csAbrirDebrief(p.partida) });
    }
    for (const sec of document.querySelectorAll('.cs section.card[data-aba]:not(.cs-vazio-card)')) {
      const h = sec.querySelector('h2'); if (!h) continue; const a = sec.dataset.aba;
      out.push({ ico: '📄', rot: h.textContent.trim(), sub: R[a] || a, go: () => { window.abMostrar(a); setTimeout(() => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); } });
    }
    for (const [a, r] of Object.entries(R)) out.push({ ico: '🗂', rot: r, sub: 'Aba', go: () => window.abMostrar(a) });
    for (const pl of LSle('cs-playlists-v1', [])) out.push({ ico: '🎞', rot: `Playlist: ${pl.nome}`, sub: `${(pl.itens || []).length} lances · Replay`, go: () => { window.abMostrar('replay'); setTimeout(() => { const s = document.querySelector('[data-draw="pl14-lista"]'); if (s) s.scrollIntoView({ behavior: 'smooth' }); }, 120); } });
    for (const r of LSle('cs-recortes', [])) out.push({ ico: '★', rot: `Recorte: ${r.nome}`, sub: 'Comparar rounds', go: () => { window.abMostrar('comparar'); setTimeout(() => { const b = [...document.querySelectorAll('#comparar .cp-bt')].find((x) => x.textContent.includes(r.nome)); if (b) b.click(); }, 300); } });
    const ts = norm(q).split(/\s+/).filter(Boolean);
    if (!ts.length) return out.filter((x) => x.sub === 'Aba' || x.ico === '🎮').slice(0, 14);
    return out.filter((x) => { const t = norm(`${x.rot} ${x.sub} ${x.txt || ''}`); return ts.every((w) => t.includes(w)); }).slice(0, 14);
  }
  let pal = null;
  function abreBusca() {
    if (pal) { pal.querySelector('input').focus(); return; }
    pal = el('div', 'bk-fundo'); const c = el('div', 'bk'); c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', 'Buscar');
    const inp = el('input', 'bk-in'); inp.placeholder = 'Buscar telas, partidas, rounds, playlists… (ex.: "dust2", "round 14", "spray")';
    const lst = el('div', 'bk-lst'); lst.setAttribute('role', 'listbox');
    let sel = 0, L = [];
    const fecha = () => { if (pal) pal.remove(); pal = null; };
    const pinta = () => {
      L = itens(inp.value); sel = Math.min(sel, Math.max(0, L.length - 1)); lst.replaceChildren();
      L.forEach((x, i) => { const b = el('button', 'bk-it' + (i === sel ? ' on' : '')); b.type = 'button'; b.append(el('span', 'bk-ico', x.ico), el('span', 'bk-rot', x.rot), el('span', 'bk-sub', x.sub)); b.onclick = () => { fecha(); x.go(); }; b.onmouseenter = () => { sel = i; lst.querySelectorAll('.bk-it').forEach((y, j) => y.classList.toggle('on', j === i)); }; lst.append(b); });
      if (!L.length) lst.append(el('div', 'bk-nada', 'Nada encontrado.'));
    };
    inp.oninput = () => { sel = 0; pinta(); };
    inp.onkeydown = (ev) => {
      if (ev.key === 'ArrowDown') { sel = Math.min(L.length - 1, sel + 1); pinta(); ev.preventDefault(); }
      else if (ev.key === 'ArrowUp') { sel = Math.max(0, sel - 1); pinta(); ev.preventDefault(); }
      else if (ev.key === 'Enter' && L[sel]) { const x = L[sel]; fecha(); x.go(); }
      else if (ev.key === 'Escape') fecha();
    };
    c.append(inp, lst, el('div', 'bk-dica', '↑ ↓ escolher · Enter abrir · Esc fechar'));
    pal.append(c); pal.onclick = (ev) => { if (ev.target === pal) fecha(); };
    (document.querySelector('.cs') || document.body).append(pal); pinta(); inp.focus();
  }
  window.csBusca = abreBusca;
  document.addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'k' || ev.key === 'K')) { ev.preventDefault(); abreBusca(); } });
  const poeBotao = () => {
    const nav = document.querySelector('.abas'); if (!nav || nav.querySelector('.bk-bt')) return;
    const b = el('button', 'bk-bt', '🔍 Buscar'); b.type = 'button'; b.title = 'Buscar (Ctrl+K)'; b.onclick = abreBusca;
    const k = el('kbd', null, 'Ctrl K'); b.append(k); nav.append(b);
  };

  // ---- aviso de versão nova (em qualquer aba) e "o que há de novo" depois de atualizar
  let avisada = '';
  const confere = () => api('/api/estado').then((e) => {
    const at = e.atualizacao || {};
    if (at.nova && avisada !== at.nova && !document.querySelector('.up-toast')) {
      avisada = at.nova;
      const t = el('div', 'up-toast'); t.setAttribute('role', 'status');
      t.append(el('b', null, `Versão ${at.nova} disponível`), el('span', null, ` · você tem a ${e.versao}`));
      const b = el('button', 'hr-b1', 'Atualizar agora'); b.type = 'button';
      b.onclick = () => { b.disabled = true; b.textContent = 'Baixando…'; api('/api/atualizar', {}).then(() => { const tk = setInterval(() => api('/api/estado').then((x) => { const a = x.atualizacao || {}; b.textContent = a.erro ? 'Falhou' : `Baixando… ${a.progresso || 0}%`; if (a.erro) { clearInterval(tk); t.append(el('div', 'ai-erro', a.erro)); } }).catch(() => clearInterval(tk)), 1000); }); };
      const x = el('button', 'mt2-x', '✕'); x.type = 'button'; x.title = 'Depois'; x.onclick = () => t.remove();
      t.append(b, x); document.body.append(t);
    }
    const vista = LSle('cs-versao-vista', '');
    if (e.versao && vista !== e.versao) {
      try { localStorage.setItem('cs-versao-vista', JSON.stringify(e.versao)); } catch (x) { /* */ }
      if (vista && window.CS_NOVIDADES) {
        const m = el('div', 'bk-fundo'); const c = el('div', 'bk nv');
        c.append(el('h2', null, `O que há de novo na ${e.versao}`));
        const ul = el('div', 'nv-tx'); for (const lin of String(window.CS_NOVIDADES).split('\n')) { if (!lin.trim()) continue; ul.append(el(lin.startsWith('-') || lin.startsWith('  -') ? 'li' : 'p', null, lin.replace(/^\s*-\s*/, ''))); }
        const ok = el('button', 'hr-b1', 'Entendi'); ok.type = 'button'; ok.onclick = () => m.remove();
        c.append(ul, ok); m.append(c); m.onclick = (ev) => { if (ev.target === m) m.remove(); }; document.body.append(m);
      }
    }
  }).catch(() => {});

  // ---- relatório de erro na tela
  let ultimoErro = 0;
  const erro = (msg, pilha) => {
    const det = `Analisador CS2 · ${navigator.userAgent}\n${new Date().toISOString()}\n${msg}\n${pilha || ''}`;
    api('/api/erro_js', { msg: det }).catch(() => {});
    if (Date.now() - ultimoErro < 15000) return; ultimoErro = Date.now();
    const t = el('div', 'up-toast er'); t.setAttribute('role', 'alert');
    t.append(el('b', null, 'Algo deu errado nesta tela.'), el('span', null, ' O resto do programa continua funcionando. O detalhe foi salvo no registro.'));
    const cp = el('button', 'ai-b', 'Copiar detalhes'); cp.type = 'button'; cp.onclick = () => { try { navigator.clipboard.writeText(det); cp.textContent = '✓ Copiado'; } catch (x) { /* */ } };
    const x = el('button', 'mt2-x', '✕'); x.type = 'button'; x.onclick = () => t.remove();
    t.append(cp, x); document.body.append(t); setTimeout(() => t.remove(), 20000);
  };
  window.addEventListener('error', (ev) => { if (ev && ev.message && !/ResizeObserver/.test(ev.message)) erro(ev.message + ` (${ev.filename || ''}:${ev.lineno || ''})`, ev.error && ev.error.stack); });
  window.addEventListener('unhandledrejection', (ev) => { const r = ev && ev.reason; if (r && /fetch|NetworkError|Failed to fetch/i.test(String(r))) return; erro('Promessa rejeitada: ' + String(r && r.message || r), r && r.stack); });

  window.addEventListener('load', () => { poeBotao(); setTimeout(poeBotao, 1500); confere(); setInterval(confere, 6 * 3600 * 1000); });
})();
