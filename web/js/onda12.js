// onda 12: economia por round, efeito das granadas, escuta no "O que você faria?", mapa agregado
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at || {}) e.setAttribute(k, at[k]); return e; };
  const n0 = (v) => (v == null || v === '' || isNaN(v) ? '—' : (+v).toLocaleString('pt-BR', { maximumFractionDigits: 0 }));
  const n1 = (v, d = 1) => (v == null || v === '' || isNaN(v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const din = (v) => (v == null || v === '' || isNaN(v) ? '—' : '$ ' + n0(v));
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const relogio = (t, k, r) => (k != null && window.csRelogio ? window.csRelogio(k, r, t).txt : `${mmss(115 - t)} no relógio`);
  const bool = (v) => String(v).toLowerCase() === 'true';
  const carrega = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const tabela = (n) => { const d = dash.data(n); return d && d.status === 'ok' ? d.data : null; };
  const partida = () => String((window.csAba && window.csAba.partida) || '');
  const copiar = (txt, bt) => { const ok = () => { const o = bt.textContent; bt.textContent = 'Copiado ✓'; setTimeout(() => { bt.textContent = o; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(ok, () => {}); else { const ta = el('textarea'); ta.value = txt; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); ok(); } };
  const verReplay = (k, r, t) => { window.abMostrar('replay'); window.rpIrPara(+r, Math.max(0, +t), +k, true); };
  const MAPA_NOME = { de_dust2: 'Dust2', de_mirage: 'Mirage', de_inferno: 'Inferno', de_nuke: 'Nuke', de_ancient: 'Ancient', de_anubis: 'Anubis', de_cache: 'Cache' };
  const GNOME = { flash: 'Flash', smoke: 'Smoke', he: 'HE', molotov: 'Molotov/incendiária', decoy: 'Decoy' };
  const GCOR = { flash: '#f5f5f5', smoke: '#aab6c2', he: '#ff8a5a', molotov: '#ffb43c', decoy: '#8ab4f8' };
  const selPartida = (onchange) => {
    const P = tabela('partidas'); const s = el('select', 'dash-select'); s.setAttribute('aria-label', 'Partida');
    if (P) [...P].sort((a, b) => +b.partida - +a.partida).forEach((x) => s.append(new Option(`#${x.partida} · ${x.data || '?'} · ${x.mapa} · ${x.placar}`, String(x.partida))));
    s.value = partida();
    s.onchange = () => { window.csAba.partida = s.value; const g = document.querySelector('[data-draw="ab-sel"]'); if (g) { g.value = s.value; g.dispatchEvent(new Event('change', { bubbles: true })); } onchange(); };
    return s;
  };

  // ================= Economia: round em detalhe =================
  const EC = { r: null };
  const TIPO = { pistol: 'pistol', full: 'compra cheia', cheia: 'compra cheia', force: 'force', force_ruim: 'force ruim', eco: 'eco' };
  dash.draw('ec-round', (box) => {
    const E = tabela('eco_jog'), T = tabela('economia'), C = tabela('compras_conselho');
    if (!E || !T) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = partida();
    const es = E.filter((x) => String(x.partida) === k);
    const ts = T.filter((x) => String(x.partida) === k);
    const top = el('div', 'lc11-pl-top'); top.append(selPartida(() => { EC.r = null; ['ec-grade', 'ec-round', 'cp-resumo'].forEach((n) => { try { dash.draw(n); } catch (e) { /* */ } }); })); box.append(top);
    if (!es.length) { box.append(el('p', 'note', 'Esta partida não tem a economia por jogador processada.')); return; }
    const rounds = [...new Set(es.map((x) => +x.r))].sort((a, b) => a - b);
    if (EC.r == null || !rounds.includes(EC.r)) EC.r = rounds[0];
    const faixa = el('div', 'lc-faixa'); faixa.setAttribute('role', 'listbox'); faixa.setAttribute('aria-label', 'Round');
    for (const r of rounds) {
      const t = ts.find((x) => +x.r === r && x.time === 'meu');
      const b = el('button', `lc-rd ${t && t.lado === 'CT' ? 'ct' : 'tr'} ${t && bool(t.venceu) ? 'v' : 'd'}${r === EC.r ? ' on' : ''}`);
      b.append(el('span', 'lc-rd-n', String(r)), el('span', 'lc-rd-s', t ? (bool(t.venceu) ? 'V' : 'D') : ''));
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(r === EC.r)); b.onclick = () => { EC.r = r; dash.draw('ec-round'); };
      faixa.append(b);
    }
    box.append(faixa);
    const r = EC.r; const rs = es.filter((x) => +x.r === r);
    const meuTime = +((rs.find((x) => bool(x.eu)) || {}).time);
    const tm = ts.find((x) => +x.r === r && x.time === 'meu'), ta = ts.find((x) => +x.r === r && x.time === 'adv');
    box.append(el('h3', 'lc-h3', `Round ${r} · você de ${tm ? tm.lado : '?'} · ${tm && bool(tm.venceu) ? 'seu time venceu' : 'seu time perdeu'}`));
    const cards = el('div', 'ec12-times');
    for (const [rot, lado, tt] of [['Seu time', meuTime, tm], ['Adversário', null, ta]]) {
      const g = rs.filter((x) => (lado ? +x.time === lado : +x.time !== meuTime));
      const s = (c) => g.reduce((a, x) => a + (+x[c] || 0), 0);
      const c = el('div', 'ec12-card');
      c.append(el('div', 'ec12-h', `${rot} · ${tt ? TIPO[tt.tipo] || tt.tipo : '—'}`));
      const lin = (a, b) => { const d = el('div', 'ec12-l'); d.append(el('span', null, a), el('b', null, b)); c.append(d); };
      lin('Dinheiro no início do round', din(s('din_ini')));
      lin('Equipamento que veio do round anterior', din(s('eq_ini')));
      lin('Dinheiro gasto na compra', din(s('gasto')));
      lin('Valor do equipamento depois da compra', `${din(s('eq_fim'))} (média ${din(s('eq_fim') / Math.max(1, g.length))})`);
      lin('Saldo depois da compra', din(s('saldo')));
      const perd = s('perdeu_pos'); if (perd) lin('Equipamento perdido depois do fim do round', din(perd));
      cards.append(c);
    }
    box.append(cards);
    box.append(el('p', 'note', 'Dinheiro gasto e valor do equipamento são coisas diferentes: o equipamento soma o que sobreviveu do round anterior, o que foi comprado e os drops recebidos. Valores lidos da demo no início do congelamento e no fim do tempo de compra.'));
    // tabela por jogador
    const tb = el('table', 'ab-tab'); const hd = el('tr');
    ['Jogador', 'Início', 'Carregado', 'Gasto', 'Equipamento', 'Saldo', 'Principal', 'Drop', 'Atenção'].forEach((x, i) => hd.append(el('th', i === 0 || i >= 6 ? 'l' : null, x)));
    const th = el('thead'); th.append(hd); tb.append(th);
    const bd = el('tbody');
    for (const x of rs.slice().sort((a, b) => (+a.time === meuTime ? 0 : 1) - (+b.time === meuTime ? 0 : 1) || +b.eq_fim - +a.eq_fim)) {
      const tr = el('tr', bool(x.eu) ? 'eu' : ''); if (+x.time !== meuTime) tr.classList.add('ec12-adv');
      const drop = +x.recebido >= 300 ? `recebeu ${din(x.recebido)}${x.drop_de ? ' de ' + x.drop_de : ''}${x.drop_item ? ` (${x.drop_item})` : ''} · ${x.drop_conf}` : x.drop_para ? `deu para ${x.drop_para}` : '';
      const at = [x.fora, x.perdeu_pos_txt].filter(Boolean).join('; ');
      [x.nome, din(x.din_ini), din(x.eq_ini), din(x.gasto), din(x.eq_fim), din(x.saldo), x.principal || '—', drop, at].forEach((v, i) => tr.append(el('td', i === 0 || i >= 6 ? 'l wrap12' : null, v)));
      bd.append(tr);
    }
    tb.append(bd); const tw = el('div', 'tw'); tw.append(tb); box.append(tw);
    box.append(el('p', 'note', 'Drop: o equipamento do jogador subiu mais do que ele pagou (recebeu) e um colega pagou mais do que o próprio equipamento subiu (deu). Quando também há o registro de pegar a arma no tempo de compra, aparece "pego no tempo de compra"; sem ele, a ligação é pela conta. Fora de sincronia: time com equipamento médio de $ 3.500 ou mais e o jogador abaixo de $ 2.000, ou time abaixo de $ 2.000 e o jogador com $ 3.500 ou mais (pistols de fora).'));
    // conversão do round seguinte
    const prox = ts.find((x) => +x.r === r + 1 && x.time === 'meu');
    const conv = el('div', 'ec12-bloco');
    conv.append(el('b', null, 'Round seguinte: '), document.createTextNode(prox ? `seu time fez ${TIPO[prox.tipo] || prox.tipo} (equipamento médio ${din(prox.eq)}) e ${bool(prox.venceu) ? 'venceu' : 'perdeu'}.` : 'não há (fim da partida ou do tempo).'));
    const perdas = rs.filter((x) => +x.perdeu_pos > 0);
    if (perdas.length) conv.append(el('div', null, `Armas perdidas depois do fim do round: ${perdas.map((x) => `${x.nome} (${din(x.perdeu_pos)})`).join(', ')}. Morrer depois que o round já estava decidido custa o equipamento que iria para o round seguinte.`));
    box.append(conv);
    // recomendação com regra e dados
    const c = C && C.find((x) => String(x.partida) === k && +x.r === r);
    if (c) {
      const w = el('div', 'ec12-bloco ec12-rec');
      w.append(el('b', null, `Recomendação: ${TIPO[c.recomendado] || c.recomendado}. `), document.createTextNode(`Regra aplicada: ${c.motivo} Dado usado: riqueza média do seu time de ${din(c.riqueza)} por jogador (dinheiro + equipamento). Compra cheia a partir de cerca de $ 3.900 no TR e $ 4.300 no CT; abaixo disso, eco quando economizar garante compra cheia no round seguinte, senão force; último round do tempo e match point: forçar.`));
      w.append(el('div', null, `Sua compra: ${c.minha_desc || '—'} (${TIPO[c.minha] || c.minha}).${bool(c.compra_ruim) ? ' Fora da recomendação.' : ''}${c.alerta ? ' ' + c.alerta : ''}${c.aviso ? ' ' + c.aviso : ''}`));
      box.append(w);
    }
  });
  // clicar num quadrado da matriz abre o round aqui embaixo
  document.addEventListener('click', (ev) => {
    const q = ev.target && ev.target.closest && ev.target.closest('.ec-q'); if (!q) return;
    const m = String(q.title || '').match(/Round (\d+)/); if (!m) return;
    EC.r = +m[1]; dash.draw('ec-round');
    const s = document.getElementById('ec-round-s'); if (s) s.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });

  // ================= Granadas: efeito, exemplos e treino =================
  const GF = { mapa: '', tipo: '', lado: '', quem: 'eu', aberto: null, n: 25 };
  const LS_GS = 'cs-granadas-salvas-v1';
  function efeito(g) {
    const p = [];
    if (g.status && g.status !== 'estourou') return `lançada, mas ${g.status === 'apagou numa smoke' ? 'caiu numa smoke e apagou (sem fogo)' : g.status === 'não acendeu' ? 'não acendeu (sem fogo registrado: costuma ser água ou estouro no ar)' : g.status}`;
    if (g.tipo === 'flash') { p.push(`${n0(+g.ini_cegos || 0)} inimigo(s) cego(s) ≥1 s (${n1(g.ini_cego_s)} s somados)`); if (+g.ali_cegos) p.push(`${n0(g.ali_cegos)} aliado(s) cego(s) (${n1(g.ali_cego_s)} s)`); if (+g.eu_cego >= 1) p.push(`você mesmo cego ${n1(g.eu_cego)} s`); }
    if (g.tipo === 'he' || g.tipo === 'molotov') { p.push(`${n0(g.dano_ini || 0)} de dano em inimigos${g.atingidos ? ' (' + g.atingidos + ')' : ''}`); if (+g.dano_ali) p.push(`${n0(g.dano_ali)} em aliados`); }
    if ((g.tipo === 'smoke' || g.tipo === 'molotov') && g.dur !== '' && g.dur != null) p.push(`durou ${n1(g.dur)} s`);
    p.push(`time: ${n0(+g.kills_5s || 0)} kill(s) e ${n0(+g.mortes_5s || 0)} morte(s) nos 5 s seguintes`);
    return p.join(' · ');
  }
  function treinoGranada(box, g) {
    if (!g.setpos) { box.append(el('p', 'note', 'Sem o registro do arremesso para esta granada (posição de onde saiu não encontrada).')); return; }
    const cmd = `setpos ${g.setpos}; setang ${g.setang}`;
    const w = el('div', 'lc11-cmd'); w.append(el('b', null, `Posição e mira do arremesso (${g.movimento || 'movimento desconhecido'}):`)); const code = el('code', null, cmd); const b = el('button', 'ln-copy', 'Copiar'); b.onclick = () => copiar(cmd, b); w.append(code, b); box.append(w);
    const ul = el('ul', 'lc11-lst');
    for (const t of [`Reproduz: posição (X, Y, Z), ângulo da mira (pitch e yaw), tipo (${GNOME[g.tipo]}), origem (${g.origem || '—'}) e destino (${g.destino || '—'}).`,
      `Movimento no instante do arremesso: ${g.movimento || 'sem registro'} (lido da velocidade e de estar no ar). Para repetir, faça o mesmo movimento ao soltar.`,
      'Campos ausentes na demo: instante exato da soltura, tipo de clique (normal, curto ou duplo), força e quicadas. Teste no treino até cair no destino.',
      'Use com o treino.cfg da aba Lineups (sv_cheats 1).']) { const i = el('li'); i.textContent = t; ul.append(i); }
    box.append(ul);
  }
  function granadaPrancheta(g) {
    const P = { id: 'P' + Date.now(), lance: null, k: +g.partida, r: +g.r, t: +g.t, mapa: g.radar === 'de_nuke' && +g.z < -495 ? 'de_nuke_lower' : g.radar, meuTm: 0,
      jog: [{ n: g.quem, eu: bool(g.eu), tm: 0, x: +g.lx || +g.x, y: +g.ly || +g.y, yaw: 0 }], util: g.tipo === 'smoke' || g.tipo === 'molotov' ? [{ t: g.tipo, x: +g.x, y: +g.y }] : [],
      real: g.lx ? [{ t: 'seta', c: '#F2C35B', p: [[Math.round(+g.lx), Math.round(+g.ly)], [Math.round(+g.x), Math.round(+g.y)]] }] : [], alt: [], fonte: 'granada', em: new Date().toISOString(),
      nome: `#${g.partida} R${g.r} · ${GNOME[g.tipo]} de ${g.quem}: ${g.origem || '?'} → ${g.destino || '?'}` };
    const L = carrega('cs-prancheta-lance-v1', []); L.unshift(P); salva('cs-prancheta-lance-v1', L.slice(0, 80));
    if (window.csPL) { window.csPL.atual = P.id; window.csPL.modo = 'real'; }
    window.abMostrar('prancheta'); dash.draw('pl-lance');
    setTimeout(() => { const s = document.getElementById('prancheta-lance'); if (s) s.scrollIntoView({ block: 'start' }); }, 50);
  }
  // as quatro perguntas de uma flash: onde e quando estourou, quem ficou cego, quando disputaram o ângulo e quanta cegueira restava
  function perguntasFlash(g) {
    const w = el('div', 'gr12-q');
    const li = (rot, txt) => { const d = el('div', 'gr12-ef'); d.append(el('b', null, rot + ' '), document.createTextNode(txt)); w.append(d); };
    li('Onde e quando estourou?', `${g.destino || 'destino sem nome'}, ${relogio(+g.t, g.partida, g.r)}${g.t_lanc !== '' ? ` (lançada de ${g.origem || '?'} ${n1(+g.t - +g.t_lanc)} s antes)` : ''}.`);
    const cegos = String(g.cegos_nomes || '').replace(/(\d)\.(\d)s/g, '$1,$2 s');
    li('Quem ficou cego e por quanto tempo?', `${cegos || 'ninguém por 1 s ou mais'}${+g.eu_cego >= 1 && bool(g.eu) ? ` · autocegueira: você ${n1(g.eu_cego)} s` : ''}. Limiar: 1 s de cegueira registrada pela demo.`);
    const itens = String(g.cego_contato || '').split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(.+?): contato com ([\d,]+) s/); return m ? { n: m[1], resta: m[2] } : { n: x.split(':')[0], resta: null }; });
    if (!(+g.ini_cegos > 0)) { li('Quando disputaram o ângulo?', 'não se aplica: nenhum inimigo ficou cego.'); return w; }
    if (!itens.length) { li('Quando disputaram o ângulo?', 'dados insuficientes (contato não registrado para esta flash).'); return w; }
    const com = itens.filter((x) => x.resta != null);
    li('Quando disputaram o ângulo?', com.length ? `houve tiro ou dano entre o seu time e ${com.map((x) => x.n).join(', ')} nos 6 s depois do estouro.` : 'ninguém do seu time trocou tiro ou dano com quem ficou cego nos 6 s seguintes: a cegueira não foi usada.');
    li('Quanta cegueira restava nessa disputa?', com.length ? `${com.map((x) => `${x.n}: ${x.resta} s`).join(' · ')}${com.length > 1 ? ' (associação incerta: mais de um adversário cego no mesmo lance)' : ''}.` : 'não se aplica (sem disputa).');
    return w;
  }
  function compararFlash(g) {
    verReplay(g.partida, g.r, (+g.t_lanc || +g.t) - 2);
    let n = 0;
    const tenta = () => {
      const st = window.rpSt;
      if (st && +st.k === +g.partida && st.idx && window.csCmp && window.csCmp.flashes) {
        const F = window.csCmp.flashes();
        const f = (g.gid && F.find((x) => x.gid === g.gid)) || F.find((x) => +x.r === +g.r && Math.abs(+x.t - +g.t) < 0.06);
        if (f) { window.csCmp.abre(f); return; }
      }
      if (++n < 40) setTimeout(tenta, 250);
    };
    setTimeout(tenta, 300);
  }
  dash.draw('gr-efeito', (box) => {
    const G = tabela('gran_efeito'); if (!G) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    if (!GF.mapa) { GF.mapa = (G.find((g) => String(g.partida) === partida()) || G[0]).radar; }
    const ctl = el('div', 'ctl');
    const sel = (rot, k, ops) => { const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); ops.forEach(([v, t]) => s.append(new Option(t, v))); s.value = GF[k]; s.onchange = () => { GF[k] = s.value; GF.aberto = null; GF.n = 25; dash.draw('gr-efeito'); }; const f = el('div', 'fld'); f.append(el('span', 'fld-l', rot), s); ctl.append(f); };
    sel('Mapa', 'mapa', [...new Set(G.map((g) => g.radar))].sort().map((r) => [r, MAPA_NOME[r] || r]));
    sel('Granada', 'tipo', [['', 'todas'], ['flash', 'Flash'], ['smoke', 'Smoke'], ['he', 'HE'], ['molotov', 'Molotov/incendiária']]);
    sel('Lado', 'lado', [['', 'CT e TR'], ['CT', 'CT'], ['TR', 'TR']]);
    const nomes = [...new Set(G.filter((g) => g.radar === GF.mapa).map((g) => g.quem))].sort();
    sel('Jogador', 'quem', [['eu', 'Só você'], ['time', 'Seu time (todas as partidas)'], ['', 'Todos'], ...nomes.map((n) => [n, n])]);
    box.append(ctl);
    const meuLado = new Map((tabela('rounds_deb') || []).map((x) => [`${x.partida}|${x.r}`, x.lado]));
    const gs = G.filter((g) => g.radar === GF.mapa && (!GF.tipo || g.tipo === GF.tipo) && (!GF.lado || g.lado === GF.lado) && g.tipo !== 'decoy'
      && (GF.quem === 'eu' ? bool(g.eu) : GF.quem === 'time' ? meuLado.get(`${g.partida}|${g.r}`) === g.lado : !GF.quem || g.quem === GF.quem));
    // agrupa por tipo, lado, origem e destino
    const GOV = carrega('cs-gran-grupo-v1', {});
    const grupos = d3.groups(gs, (g) => GOV[`${g.partida}|${g.r}|${g.t}|${g.quem}`] || `${g.tipo}|${g.lado}|${g.origem || '?'}|${g.destino || '?'}`).map(([key, v]) => ({ key, v })).sort((a, b) => b.v.length - a.v.length);
    box.append(el('p', 'note', `${gs.length} granadas em ${grupos.length} grupos (mesmo tipo, lado, origem e destino). Afetados = cegos por 1 s ou mais (registro de cegueira da demo); dano = dano registrado da granada; duração = do estouro ao fim registrado da smoke ou do fogo; "time nos 5 s seguintes" conta kills e mortes do time de quem lançou depois do estouro, sem provar causa. Cobertura de smoke não é medida: exigiria a geometria do mapa, então o painel mostra só a duração.`));
    const L = el('div', 'gr12-lista'); const salvos = carrega(LS_GS, []);
    for (const gr of grupos.slice(0, GF.n)) {
      const [tipo, lado, ori, des] = gr.key.split('|'); const v = gr.v;
      const m = (c) => d3.mean(v, (g) => (g[c] === '' ? null : +g[c]));
      const st = tipo === 'flash' ? `média ${n1(m('ini_cegos'))} inimigo(s) cego(s) e ${n1(m('ali_cegos'))} aliado(s) por flash${d3.sum(v, (g) => +g.ini_cegos || 0) ? `; ${n0(100 * d3.sum(v, (g) => +g.contato_cego || 0) / d3.sum(v, (g) => +g.ini_cegos || 0))}% dos inimigos cegos ainda estavam cegos no 1º contato` : ''}`
        : tipo === 'smoke' ? `duração média ${n1(m('dur'))} s` : `dano médio ${n0(m('dano_ini'))} em inimigos${m('dano_ali') ? `, ${n0(m('dano_ali'))} em aliados` : ''}${tipo === 'molotov' ? `, fogo durou ${n1(m('dur'))} s` : ''}`;
      const k5 = d3.sum(v, (g) => +g.kills_5s), m5 = d3.sum(v, (g) => +g.mortes_5s);
      const it = el('div', 'gr12-g' + (GF.aberto === gr.key ? ' on' : ''));
      const h = el('button', 'gr12-gh'); h.setAttribute('aria-expanded', String(GF.aberto === gr.key));
      const sw = el('span', 'gr12-sw'); sw.style.background = GCOR[tipo];
      h.append(sw, el('span', 'gr12-t', carrega('cs-gran-nomes-v1', {})[gr.key] || `${GNOME[tipo]} · ${lado} · de ${ori} para ${des}`), el('span', 'gr12-s', `${v.length} vez${v.length > 1 ? 'es' : ''} · ${st} · time: ${k5} kill(s), ${m5} morte(s) em 5 s`));
      h.onclick = () => { GF.aberto = GF.aberto === gr.key ? null : gr.key; dash.draw('gr-efeito'); };
      it.append(h);
      if (GF.aberto === gr.key) {
        const ex = el('div', 'gr12-ex');
        const nm = el('div', 'gr12-bts'); const inp = el('input', 'ls-nota'); inp.placeholder = 'Dar um nome a este grupo (ex.: flash de cima para o B)'; inp.setAttribute('aria-label', 'Nome do grupo'); inp.value = carrega('cs-gran-nomes-v1', {})[gr.key] || '';
        const okb = el('button', 'db-mc-ver', 'Salvar nome'); okb.onclick = () => { const N = carrega('cs-gran-nomes-v1', {}); if (inp.value.trim()) N[gr.key] = inp.value.trim(); else delete N[gr.key]; salva('cs-gran-nomes-v1', N); dash.draw('gr-efeito'); };
        nm.append(inp, okb); ex.append(nm);
        for (const g of v.slice().sort((a, b) => +b.partida - +a.partida || +a.r - +b.r)) {
          const chave = `${g.partida}|${g.r}|${g.t}|${g.quem}`; const salvo = salvos.includes(chave);
          const e = el('div', 'gr12-e');
          e.append(el('div', 'gr12-et', `#${g.partida} R${g.r} · ${relogio(+g.t_lanc || +g.t, g.partida, g.r)} · ${g.quem}${g.movimento ? ' · ' + g.movimento : ''}`), el('div', 'gr12-ef', efeito(g)));
          if (g.cegos_nomes && g.tipo !== 'flash') e.append(el('div', 'gr12-ef', 'Cegos: ' + String(g.cegos_nomes).replace(/(\d)\.(\d)s/g, '$1,$2 s')));
          if (g.tipo === 'flash') e.append(perguntasFlash(g)); else if (g.cego_contato) e.append(el('div', 'gr12-ef', 'No 1º contato com o seu time: ' + g.cego_contato));
          const bts = el('div', 'gr12-bts');
          const b1 = el('button', 'db-mc-ver', '▸ Rever tentativa'); b1.onclick = () => verReplay(g.partida, g.r, (+g.t_lanc || +g.t) - 2);
          const b2 = el('button', 'db-mc-ver', 'Treinar esta posição'); const tp = el('div', 'gr12-tr'); tp.hidden = true; b2.onclick = () => { tp.hidden = !tp.hidden; if (!tp.childElementCount) treinoGranada(tp, g); };
          const b3 = el('button', 'db-mc-ver', salvo ? '★ Salva para treinar' : '☆ Salvar para treinar'); b3.onclick = () => { const s = carrega(LS_GS, []); const i = s.indexOf(chave); if (i >= 0) s.splice(i, 1); else s.unshift(chave); salva(LS_GS, s.slice(0, 300)); dash.draw('gr-efeito'); };
          const b4 = el('button', 'db-mc-ver', '✎ Abrir na prancheta'); b4.onclick = () => granadaPrancheta(g);
          const mv = el('select', 'dash-select'); mv.setAttribute('aria-label', 'Corrigir o grupo deste exemplo'); mv.append(new Option('Corrigir grupo…', '')); mv.append(new Option('Tirar deste grupo (fica sozinho)', '__so__'));
          for (const o of grupos) if (o.key !== gr.key) mv.append(new Option(`Mover para: ${carrega('cs-gran-nomes-v1', {})[o.key] || o.key.split('|').slice(2).join(' → ')} (${o.v.length})`, o.key));
          if (GOV[chave]) mv.append(new Option('Voltar ao grupo automático', '__auto__'));
          mv.onchange = () => { const O = carrega('cs-gran-grupo-v1', {}); if (mv.value === '__auto__') delete O[chave]; else if (mv.value === '__so__') O[chave] = `${g.tipo}|${g.lado}|${g.origem || '?'}|${g.destino || '?'} · #${g.partida} R${g.r}`; else if (mv.value) O[chave] = mv.value; salva('cs-gran-grupo-v1', O); dash.draw('gr-efeito'); };
          bts.append(b1, b2, b3, b4);
          if (g.tipo === 'flash') { const b5 = el('button', 'db-mc-ver', '⇄ Comparar tentativas'); b5.title = 'Abre esta flash no replay e a compara com outra tentativa parecida, sincronizadas pelo estouro'; b5.onclick = () => compararFlash(g); bts.append(b5); }
          bts.append(mv); e.append(bts, tp); ex.append(e);
        }
        it.append(ex);
      }
      L.append(it);
    }
    box.append(L);
    if (grupos.length > GF.n) { const b = el('button', 'rp2-btn', `Mostrar mais grupos (${grupos.length - GF.n})`); b.onclick = () => { GF.n += 25; dash.draw('gr-efeito'); }; box.append(b); }
    const sv_ = G.filter((g) => salvos.includes(`${g.partida}|${g.r}|${g.t}|${g.quem}`));
    if (sv_.length) { box.append(el('div', 'gu-sub', `Granadas salvas (${sv_.length})`)); const l2 = el('div', 'gr12-ex'); for (const g of sv_) { const e = el('div', 'gr12-e'); e.append(el('div', 'gr12-et', `${MAPA_NOME[g.radar] || g.radar} · #${g.partida} R${g.r} · ${GNOME[g.tipo]} de ${g.quem}: ${g.origem || '?'} → ${g.destino || '?'}`), el('div', 'gr12-ef', efeito(g))); const b = el('button', 'db-mc-ver', '▸ Assistir'); b.onclick = () => verReplay(g.partida, g.r, (+g.t_lanc || +g.t) - 2); e.append(b); l2.append(e); } box.append(l2); }
  });

  // ================= "O que você faria?" com escuta =================
  function estendeQuiz(card) {
    if (card.querySelector('.q12')) return;
    const m = String(card.dataset.where || '').match(/id=(.+)/); if (!m) return;
    const Q = tabela('quiz'); if (!Q) return;
    const q = Q.find((x) => String(x.id) === decodeURIComponent(m[1])); if (!q) return;
    const w = el('div', 'q12');
    const b = el('button', 'db-mc-ver', '🔊 Escutar antes de responder');
    b.onclick = () => escutaQuiz(q);
    w.append(b, el('span', 'q12-s', 'Abre o replay 3 s antes desta situação, com os sons do round. Com uma gravação sua alinhada (aba Replay 2D, Sons do lance → Gravação), toca o áudio só até o instante da pergunta, sem revelar o que veio depois.'));
    const ctx = card.querySelector('.qz-ctx'); if (ctx) ctx.after(w); else card.append(w);
  }
  function escutaQuiz(q) {
    verReplay(q.partida, q.r, +q.t - 3);
    const SO = window.csSons;
    if (SO) { SO.aba = 'round'; }
    let n = 0;
    const tenta = () => {
      const S = window.csSons; n++;
      if (!S || String(S.k) !== String(q.partida) || !S.rows || !S.rows.length) { if (n < 40) setTimeout(tenta, 250); return; }
      try { dash.draw('sons-painel'); } catch (e) { /* */ }
      const sec = document.getElementById('sons'); if (sec) sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
      const g = carrega('cs-gravacoes-v1', {})[q.partida];
      const GRv = S.GR;
      if (!g || g.offset == null || !GRv || !GRv.video || String(GRv.k) !== String(q.partida)) return;
      const rr = S.rows.filter((e) => e.r === +q.r); if (!rr.length) return;
      const off = d3.median(rr, (e) => e.abs - e.t);
      GRv.video.currentTime = Math.max(0, +q.t - 3 + off + g.offset); GRv.video.play();
      clearTimeout(GRv.para); GRv.para = setTimeout(() => GRv.video.pause(), 3000);
    };
    setTimeout(tenta, 300);
  }
  // ================= Mapa agregado: agrupamento, trajetórias e detalhe da flash =================
  const MA = { radar: '', escopo: 'todas', lado: '', camada: 'morte', traj: false, andar: 'cima', sel: null, item: null };
  const CAMADAS = [['morte', 'Suas mortes'], ['kill', 'Suas kills'], ['flash', 'Suas flashes'], ['smoke', 'Suas smokes'], ['molotov', 'Suas molotovs'], ['he', 'Suas HEs']];
  function pontos(L, G, RD) {
    const k = partida();
    const lado = (p, r) => { const x = RD && RD.find((q) => +q.partida === +p && +q.r === +r); return x ? x.lado : ''; };
    if (MA.camada === 'morte' || MA.camada === 'kill') {
      return (L || []).filter((l) => l.tipo === 'duelo' && l.radar === MA.radar && l.resultado === (MA.camada === 'morte' ? 'morreu' : 'venceu') && (MA.escopo === 'todas' || String(l.partida) === k))
        .map((l) => ({ x: +l.eu_x, y: +l.eu_y, ox: +l.adv_x, oy: +l.adv_y, lw: +l.eu_lw, lado: lado(l.partida, l.r), l, ok: MA.camada === 'kill' }))
        .filter((p) => !MA.lado || p.lado === MA.lado);
    }
    return (G || []).filter((g) => bool(g.eu) && g.tipo === MA.camada && g.radar === MA.radar && (MA.escopo === 'todas' || String(g.partida) === k) && (!MA.lado || g.lado === MA.lado))
      .map((g) => ({ x: +g.x, y: +g.y, ox: g.lx === '' ? null : +g.lx, oy: g.ly === '' ? null : +g.ly, lw: +g.z < -495 ? 1 : 0, lado: g.lado, g,
        ok: g.tipo === 'flash' ? (+g.ini_cegos > 0 && !+g.ali_cegos) : g.tipo === 'he' || g.tipo === 'molotov' ? +g.dano_ini > 0 : null, ruim: g.tipo === 'flash' && +g.ali_cegos > 0 }));
  }
  function agrupa(ps, R) {
    const cs = [];
    for (const p of ps) { let c = cs.find((c) => Math.hypot(c.x - p.x, c.y - p.y) <= R); if (!c) { c = { x: p.x, y: p.y, ps: [] }; cs.push(c); } c.ps.push(p); c.x = d3.mean(c.ps, (q) => q.x); c.y = d3.mean(c.ps, (q) => q.y); }
    return cs.sort((a, b) => b.ps.length - a.ps.length);
  }
  dash.draw('mp-agregado', (box) => {
    const L = tabela('lances'), G = tabela('gran_efeito'), RD = tabela('rounds_deb');
    if (!L || !G) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    if (!MA.radar) MA.radar = ((L.find((l) => String(l.partida) === partida()) || L[0]).radar);
    const ctl = el('div', 'ctl');
    const sel = (rot, k, ops) => { const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); ops.forEach(([v, t]) => s.append(new Option(t, v))); s.value = MA[k]; s.onchange = () => { MA[k] = s.value; MA.sel = null; MA.item = null; dash.draw('mp-agregado'); }; const f = el('div', 'fld'); f.append(el('span', 'fld-l', rot), s); ctl.append(f); };
    sel('Mapa', 'radar', [...new Set(L.map((l) => l.radar))].sort().map((r) => [r, MAPA_NOME[r] || r]));
    sel('Partidas', 'escopo', [['todas', 'Todas deste mapa'], ['uma', 'Só a partida selecionada']]);
    sel('O que mostrar', 'camada', CAMADAS);
    sel('Lado', 'lado', [['', 'CT e TR'], ['CT', 'CT'], ['TR', 'TR']]);
    if (MA.radar === 'de_nuke') sel('Andar', 'andar', [['cima', 'Andar de cima'], ['baixo', 'Andar de baixo']]);
    const lb = el('label', 'so-chk'); const ck = el('input'); ck.type = 'checkbox'; ck.checked = MA.traj; ck.onchange = () => { MA.traj = ck.checked; dash.draw('mp-agregado'); }; lb.append(ck, document.createTextNode(' Mostrar todas as trajetórias')); const fl = el('div', 'fld'); fl.append(el('span', 'fld-l', 'Linhas'), lb); ctl.append(fl);
    box.append(ctl);
    let ps = pontos(L, G, RD);
    if (MA.radar === 'de_nuke') ps = ps.filter((p) => (MA.andar === 'baixo') === (p.lw === 1));
    const cs = agrupa(ps, 34);
    const wrap = el('div', 'mp12-wrap');
    const VB = { de_dust2: [30, 0, 966, 1024], de_inferno: [46, 43, 949, 928], de_mirage: [84, 133, 883, 762], de_cache: [7, 152, 982, 747], de_nuke: [39, 256, 985, 537], de_ancient: [104, 53, 792, 906], de_anubis: [132, 4, 776, 1004] };
    let vb = VB[MA.radar] || [0, 0, 1024, 1024];
    const c0 = MA.sel != null ? cs[MA.sel] : null;
    if (c0) { const xs = c0.ps.flatMap((p) => [p.x, p.ox ?? p.x]), ys = c0.ps.flatMap((p) => [p.y, p.oy ?? p.y]); const cx = (d3.min(xs) + d3.max(xs)) / 2, cy = (d3.min(ys) + d3.max(ys)) / 2; const sp = Math.max(220, 1.3 * Math.max(d3.max(xs) - d3.min(xs), d3.max(ys) - d3.min(ys))); vb = [cx - sp / 2, cy - sp / 2, sp, sp]; }
    const k = vb[2] / 900;
    const s = sv('svg', { viewBox: vb.join(' '), class: 'mp12-svg', role: 'img', 'aria-label': 'Mapa agregado' });
    s.append(sv('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: '#0b0f14' }));
    const R = window.CS_RADAR_FB || {}; const img = R[MA.radar === 'de_nuke' && MA.andar === 'baixo' ? 'de_nuke_lower' : MA.radar]; if (img) s.append(sv('image', { href: img, x: 0, y: 0, width: 1024, height: 1024, class: 'lc-rimg' }));
    const CO = (window.CS_CALLOUTS || {})[MA.radar]; if (CO) for (const [x, y, n] of CO) { const t = sv('text', { x, y, class: 'lc-co', 'font-size': 11 * Math.max(0.5, k), 'text-anchor': 'middle' }); t.textContent = String(n).replace('|', ' '); s.append(t); }
    const cor = (p) => (MA.camada === 'morte' ? '#ff6b7a' : MA.camada === 'kill' ? '#6fdc7f' : p.ruim ? '#ff6b7a' : p.ok ? '#6fdc7f' : p.ok === false ? '#facc15' : GCOR[MA.camada]);
    const linhas = (p) => { if (p.ox == null || isNaN(p.ox)) return; s.append(sv('line', { x1: p.ox, y1: p.oy, x2: p.x, y2: p.y, stroke: cor(p), 'stroke-width': 1.6 * k, opacity: 0.55, 'stroke-dasharray': MA.camada === 'morte' || MA.camada === 'kill' ? '' : `${5 * k} ${4 * k}` })); s.append(sv('circle', { cx: p.ox, cy: p.oy, r: 3.5 * k, fill: MA.camada === 'morte' || MA.camada === 'kill' ? '#ff9aa6' : '#F2C35B' })); };
    if (MA.traj) ps.forEach(linhas);
    if (c0) {
      if (!MA.traj) c0.ps.forEach(linhas);
      c0.ps.forEach((p, i) => { const c = sv('circle', { cx: p.x, cy: p.y, r: (MA.item === i ? 9 : 6.5) * k, fill: cor(p), stroke: MA.item === i ? '#fff' : '#0b0f14', 'stroke-width': 1.5 * k, class: 'mp12-p' }); c.addEventListener('click', (ev) => { ev.stopPropagation(); MA.item = i; dash.draw('mp-agregado'); }); s.append(c); });
    } else {
      cs.forEach((c, i) => {
        const g = sv('g', { class: 'mp12-c', tabindex: 0, role: 'button', 'aria-label': `${c.ps.length} lances aqui` });
        const okN = c.ps.filter((p) => p.ok).length, ruimN = c.ps.filter((p) => p.ruim).length;
        const r = (8 + 4 * Math.sqrt(c.ps.length)) * k;
        g.append(sv('circle', { cx: c.x, cy: c.y, r, fill: c.ps.length === 1 ? cor(c.ps[0]) : MA.camada === 'morte' ? '#ff6b7a' : MA.camada === 'kill' ? '#6fdc7f' : ruimN > okN ? '#ff6b7a' : okN >= c.ps.length / 2 ? '#6fdc7f' : '#facc15', 'fill-opacity': 0.75, stroke: '#0b0f14', 'stroke-width': 1.5 * k }));
        if (c.ps.length > 1) { const t = sv('text', { x: c.x, y: c.y, 'text-anchor': 'middle', dy: '0.35em', 'font-size': 12 * k, 'font-weight': 800, fill: '#0b0f14' }); t.textContent = c.ps.length; g.append(t); }
        const abre = () => { MA.sel = i; MA.item = null; dash.draw('mp-agregado'); };
        g.addEventListener('click', abre); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abre(); } });
        s.append(g);
      });
    }
    wrap.append(s);
    const lado = el('div', 'mp12-lado');
    if (!c0) {
      lado.append(el('p', 'note', `${ps.length} ${CAMADAS.find((c) => c[0] === MA.camada)[1].toLowerCase()} em ${cs.length} grupo${cs.length === 1 ? '' : 's'} (pontos a menos de 34 pixels do radar uns dos outros, cerca de 4 a 6 m, viram um círculo com o número). Clique num grupo para ver cada lance. ${MA.camada === 'morte' || MA.camada === 'kill' ? 'Linhas: do adversário até você.' : 'Linhas tracejadas: de onde você lançou até onde estourou. Verde = cegou ou acertou inimigo sem atingir aliado; vermelho = cegou aliado; amarelo = sem efeito em inimigo.'}`));
      const top = el('ol', 'mp12-top'); cs.slice(0, 6).forEach((c, i) => { const li = el('li'); const b = el('button', 'lc11-oc', `${c.ps.length} × ${nomeLugar(c)}`); b.onclick = () => { MA.sel = i; dash.draw('mp-agregado'); }; li.append(b); top.append(li); }); lado.append(top);
    } else {
      const v = el('button', 'rvoltar', '← todos os grupos'); v.onclick = () => { MA.sel = null; MA.item = null; dash.draw('mp-agregado'); }; lado.append(v);
      lado.append(el('div', 'mt-h', `${c0.ps.length} lance${c0.ps.length > 1 ? 's' : ''} em ${nomeLugar(c0)}`));
      const L2 = el('div', 'so-lista');
      c0.ps.forEach((p, i) => { const it = el('button', 'lc-it' + (MA.item === i ? ' on' : '')); const o = p.l || p.g; it.append(el('span', 'lc-it-t', `#${o.partida} R${o.r}`), el('span', 'lc-it-x', p.l ? `${p.l.resultado === 'morreu' ? 'morreu para' : 'eliminou'} ${p.l.adv}` : `${GNOME[p.g.tipo]}: ${efeito(p.g).split(' · ')[0]}`), el('span', 'lc-it-d', p.lado)); it.onclick = () => { MA.item = i; dash.draw('mp-agregado'); }; L2.append(it); });
      lado.append(L2);
      const p = MA.item != null ? c0.ps[MA.item] : null;
      if (p) lado.append(detalhe(p));
    }
    wrap.append(lado); box.append(wrap);
  });
  function nomeLugar(c) { const l = c.ps.map((p) => (p.l ? p.l.lugar : p.g.destino)).filter(Boolean); const m = d3.rollups(l, (v) => v.length, (x) => x).sort((a, b) => b[1] - a[1]); return m.length ? m[0][0] : 'mesma área'; }
  function detalhe(p) {
    const w = el('div', 'mp12-det');
    if (p.g) {
      const g = p.g;
      w.append(el('div', 'mt-h', `${GNOME[g.tipo]} · partida #${g.partida}, round ${g.r}, ${relogio(+g.t_lanc || +g.t, g.partida, g.r)}`));
      const ul = el('ul', 'lc11-lst');
      const li = (t) => { const i = el('li'); i.textContent = t; ul.append(i); };
      li(`Lançada de ${g.origem || 'posição sem registro'}${g.movimento ? ` (${g.movimento})` : ''}; estourou em ${g.destino || '—'} aos ${n1(+g.t, 1)} s.`);
      if (g.tipo === 'flash') { li(`Inimigos cegos por 1 s ou mais: ${n0(+g.ini_cegos || 0)} (${n1(g.ini_cego_s)} s somados). Aliados: ${n0(+g.ali_cegos || 0)}${+g.ali_cegos ? ` (${n1(g.ali_cego_s)} s)` : ''}.${+g.eu_cego >= 1 ? ` Você ficou cego ${n1(g.eu_cego)} s.` : ''}`); if (g.cegos_nomes) li('Quem ficou cego: ' + g.cegos_nomes + '.'); }
      else li(efeito(g));
      li(`Nos 5 s seguintes seu time fez ${n0(+g.kills_5s || 0)} kill(s) e teve ${n0(+g.mortes_5s || 0)} morte(s) (sem provar que foi por causa da granada).`);
      w.append(ul);
      const bts = el('div', 'gr12-bts');
      const b1 = el('button', 'db-mc-ver', '▸ Rever tentativa'); b1.onclick = () => verReplay(g.partida, g.r, (+g.t_lanc || +g.t) - 2);
      const b2 = el('button', 'db-mc-ver', '✎ Abrir na prancheta'); b2.onclick = () => granadaPrancheta(g);
      bts.append(b1, b2); w.append(bts);
      const tp = el('div'); treinoGranada(tp, g); w.append(tp);
    } else {
      const l = p.l;
      w.append(el('div', 'mt-h', `${l.resultado === 'morreu' ? 'Morreu para' : 'Eliminou'} ${l.adv} · #${l.partida} R${l.r} · ${relogio(+l.t0, l.partida, l.r)}`));
      w.append(el('div', 'note', `${l.lugar || ''}${l.lugar_adv ? ` × ${l.adv} em ${l.lugar_adv}` : ''} · ${n1(+l.dist_m, 1)} m · ${l.coach_tit || ''}`));
      const bts = el('div', 'gr12-bts');
      const b1 = el('button', 'db-mc-ver', 'Abrir cartão do lance'); b1.onclick = () => { window.csAba.partida = String(l.partida); const s = document.querySelector('[data-draw="ab-sel"]'); if (s) s.value = String(l.partida); const lc = window.csLance; if (lc) { lc.k = String(l.partida); lc.round = +l.r; lc.aberto = l.id; lc.filtro = ''; } window.abMostrar('debrief'); dash.draw('lc-debrief'); setTimeout(() => { const c = document.querySelector(`.lc-card[data-id="${CSS.escape(l.id)}"]`); if (c) c.scrollIntoView({ block: 'start' }); }, 80); };
      const b2 = el('button', 'db-mc-ver', '▸ Ver no replay'); b2.onclick = () => verReplay(l.partida, l.r, +l.t0 - 3);
      bts.append(b1, b2); w.append(bts);
    }
    return w;
  }

  new MutationObserver(() => { document.querySelectorAll('.qz-card').forEach(estendeQuiz); }).observe(document.querySelector('.cs') || document.body, { childList: true, subtree: true });
  document.addEventListener('change', (ev) => { if (ev.target && ev.target.matches && ev.target.matches('[data-draw="ab-sel"]')) { EC.r = null; ['ec-round', 'mp-agregado'].forEach((n) => { try { dash.draw(n); } catch (e) { /* */ } }); } });
})();
