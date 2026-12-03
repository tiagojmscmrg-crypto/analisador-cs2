// Aba Início do programa: configuração, análise das demos, partidas analisadas e atualização
(function () {
  const api = (u, corpo) => fetch(u, corpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).then((r) => r.json());
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const ST = { e: null, editando: false, timer: null, rodava: false, rascunho: {} };
  // o que o jogador digitou e ainda não salvou não pode sumir quando a tela se atualiza
  const mexendo = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('.ai-form')); };
  const steamId = (v) => { const m = String(v || '').match(/7656\d{13}/); return m ? m[0] : String(v || '').trim(); };
  const abrir = (k) => { if (window.abMostrar) window.abMostrar('replay'); if (window.rpIrPara) window.rpIrPara(1, 0, k, true); };
  const recarrega = () => api('/api/estado').then((e) => {
    const terminou = ST.rodava && !e.analise.rodando;
    ST.e = e; ST.rodava = e.analise.rodando;
    if (terminou && window.csRecarregarDados) window.csRecarregarDados(['partidas', 'replays_pro', 'jogadas']);
    if (!mexendo()) dash.draw('app-inicio');
    clearTimeout(ST.timer);
    ST.timer = setTimeout(recarrega, e.analise.rodando || e.atualizacao.baixando ? 1200 : 15000);
  }).catch(() => { clearTimeout(ST.timer); ST.timer = setTimeout(recarrega, 3000); });
  window.addEventListener('load', recarrega);

  function campoPasta(rot, chave, c, dica, sugestao) {
    const w = el('label', 'ai-campo'); w.append(el('span', 'ai-rot', rot));
    const lin = el('div', 'ai-lin');
    const i = el('input', 'ai-in'); i.type = 'text'; i.value = chave in ST.rascunho ? ST.rascunho[chave] : (c[chave] || ''); i.placeholder = dica; i.dataset.k = chave;
    i.oninput = () => { ST.rascunho[chave] = i.value; };
    const b = el('button', 'ai-b', 'Procurar…'); b.type = 'button';
    b.onclick = () => api('/api/escolher_pasta', {}).then((r) => { if (r.pasta) { i.value = r.pasta; ST.rascunho[chave] = r.pasta; } });
    lin.append(i, b); w.append(lin);
    // sugestão: um clique preenche (ou cria a pasta, no caso das demos profissionais)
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

  dash.draw('app-inicio', (box) => {
    const e = ST.e;
    box.replaceChildren();
    if (!e) { box.append(el('p', 'note', 'Carregando…')); return; }
    const c = e.config;
    const pronto = c.steam_id && (c.pasta_demos || c.pasta_pro);
    // atualização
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
    // configuração
    const cf = el('details', 'ai-cfg'); cf.open = !pronto || ST.editando;
    cf.ontoggle = () => { ST.editando = cf.open; };
    cf.append(el('summary', null, pronto ? 'Configuração' : 'Comece aqui: configure o programa'));
    const f = el('div', 'ai-form');
    const sid = el('label', 'ai-campo'); sid.append(el('span', 'ai-rot', 'Seu Steam ID (64 bits, começa com 7656…)'));
    const si = el('input', 'ai-in'); si.type = 'text'; si.inputMode = 'numeric'; si.value = 'steam_id' in ST.rascunho ? ST.rascunho.steam_id : (c.steam_id || ''); si.placeholder = '76561198… (ou cole o link do seu perfil)'; si.dataset.k = 'steam_id';
    si.oninput = () => { ST.rascunho.steam_id = si.value; };
    si.onchange = () => { const v = steamId(si.value); if (v !== si.value) { si.value = v; ST.rascunho.steam_id = v; } };
    sid.append(si, el('span', 'ai-dica', 'Pode colar o link do seu perfil da Steam (steamcommunity.com/profiles/7656…). Se o link tiver um nome no lugar do número (/id/…), pegue o número em steamid.io. É o que separa você dos outros 9 jogadores.'));
    const STEAM = e.sugestoes[0];
    const EX_DEMOS = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo\\replays';
    f.append(sid,
      campoPasta('Pasta com as SUAS demos', 'pasta_demos', c, STEAM || EX_DEMOS,
        STEAM ? { pasta: STEAM, rotulo: 'Usar a pasta de demos da Steam: ' + STEAM } : null),
      campoPasta('Pasta com demos PROFISSIONAIS (opcional)', 'pasta_pro', c, e.pasta_pro_sugerida,
        { pasta: e.pasta_pro_sugerida, rotulo: 'Criar e usar ' + e.pasta_pro_sugerida, criar: true }));
    if (!STEAM) f.append(el('div', 'ai-dica', 'Não achei a pasta de demos da Steam neste PC. Ela costuma ficar em …\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo\\replays: use Procurar… para escolher.'));
    const sv = el('button', 'ai-b ai-pri', 'Salvar e analisar'); sv.type = 'button';
    sv.onclick = () => {
      const novo = {}; f.querySelectorAll('[data-k]').forEach((x) => { novo[x.dataset.k] = x.value.trim(); });
      novo.steam_id = steamId(novo.steam_id);
      if (!/^7656\d{13}$/.test(novo.steam_id)) { aviso.textContent = 'Steam ID inválido: são 17 números começando com 7656. Cole o link do perfil ou o número.'; si.focus(); return; }
      if (!novo.pasta_demos && !novo.pasta_pro) { aviso.textContent = 'Escolha a pasta das suas demos (ou a das profissionais).'; return; }
      ST.editando = false; ST.rascunho = {};
      api('/api/config', novo).then(() => api('/api/analisar', {})).then(recarrega);
    };
    const aviso = el('div', 'ai-erro');
    f.append(sv, aviso); cf.append(f); box.append(cf);
    // análise
    const an = e.analise;
    const sa = el('div', 'ai-sec');
    if (an.rodando) {
      sa.append(el('b', null, `Analisando ${an.feitas + 1} de ${an.total}`), el('div', 'ai-dica', an.atual || ''));
      const bar = el('div', 'ai-barra'); const i = el('i'); i.style.width = (100 * an.feitas / Math.max(1, an.total)) + '%'; bar.append(i); sa.append(bar);
      sa.append(el('div', 'ai-dica', 'Cada demo leva de 1 a 3 minutos. Pode usar o painel enquanto isso.'));
    } else if (pronto) {
      const b = el('button', 'ai-b', e.pendentes ? `Analisar ${e.pendentes} demo(s) nova(s)` : 'Procurar demos novas'); b.type = 'button';
      b.onclick = () => api('/api/analisar', {}).then(recarrega);
      sa.append(b);
      if (an.msg) sa.append(el('span', 'ai-dica', ' ' + an.msg));
    }
    if (e.erros.length) {
      const d = el('details', 'ai-erros'); d.append(el('summary', null, `${e.erros.length} demo(s) não puderam ser analisadas`));
      e.erros.forEach((x) => d.append(el('div', 'ai-dica', `${x.arquivo}: ${x.erro}`))); sa.append(d);
    }
    box.append(sa);
    // partidas
    const P = dash.data('partidas');
    const lp = el('div', 'ai-sec');
    lp.append(el('h3', null, 'Suas partidas'));
    const ps = P.status === 'ok' ? [...P.data].reverse() : [];
    if (!ps.length) lp.append(el('div', 'ai-dica', pronto ? 'Nenhuma partida analisada ainda.' : 'Configure acima para começar.'));
    else {
      const t = el('div', 'ai-tab');
      for (const r of ps) {
        const l = el('div', 'ai-pl ' + (r.resultado === 'Vitória' ? 'v' : r.resultado === 'Derrota' ? 'd' : ''));
        l.append(el('span', 'ai-d', r.data || ''), el('b', null, r.mapa), el('span', 'ai-pc', r.placar),
          el('span', 'ai-k', r.kills != null ? `${r.kills}/${r.deaths}/${r.assists} · ADR ${r.adr} · HS ${r.hs_pct}%` : 'você não está nesta demo'));
        const b = el('button', 'ai-b', '▶ Replay 2D'); b.type = 'button';
        b.onclick = () => abrir(r.partida);
        l.append(b); t.append(l);
      }
      lp.append(t);
    }
    box.append(lp);
    const R = dash.data('replays_pro');
    if (R.status === 'ok' && R.data.length) {
      const pr = el('div', 'ai-sec'); pr.append(el('h3', null, 'Demos profissionais'));
      for (const r of R.data) {
        const l = el('div', 'ai-pl'); l.append(el('b', null, r.mapa), el('span', 'ai-k', r.rotulo));
        const b = el('button', 'ai-b', '▶ Replay 2D'); b.type = 'button';
        b.onclick = () => abrir(r.k);
        const j = el('button', 'ai-b', 'Jogadas'); j.type = 'button'; j.onclick = () => window.abMostrar && window.abMostrar('execs');
        l.append(b, j); pr.append(l);
      }
      box.append(pr);
    }
    const rod = el('div', 'ai-rod');
    rod.append(el('span', null, `Analisador CS2 ${e.versao} · dados em ${e.dados} `));
    const ab = el('button', 'ai-b', 'Abrir pasta de dados'); ab.type = 'button'; ab.onclick = () => api('/api/abrir_pasta', {});
    const ck = el('button', 'ai-b', 'Procurar atualização'); ck.type = 'button'; ck.onclick = () => fetch('/api/atualizacao').then(recarrega);
    rod.append(ab, ck); box.append(rod);
  });
})();
