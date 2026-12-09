// Utilitárias › O que cada granada causou: ficha da flash (uma linha por adversário cegado) e da molotov/incendiária
// (dano e movimento de quem vinha pela passagem), com filtros, atalhos, "Como foi calculado?", saltos no replay, A/B e treino.
(function () {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const fmt = (v, d = 1) => (v == null || isNaN(+v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const relog = (t) => { const s = Math.max(0, +t); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
  const pl = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;
  const J = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
  const LS = { le: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, grava: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } } };
  const EG = { minhas: true, tipo: '', jog: '', mapa: '', lado: '', reg: '', res: '', aberto: '', lim: 25, treino: null };
  const redes = () => dash.draw('app-efeito-gran');
  const ATALHOS = [
    ['f_sem', 'Flash cegou, sem combate observado', 'flash'], ['f_comb', 'Combate durante a cegueira, sem abate', 'flash'],
    ['f_pos', 'Contato veio depois da cegueira', 'flash'], ['f_trav', 'Aliado atravessou durante a cegueira', 'flash'],
    ['m_int', 'Molotov sem dano com avanço interrompido', 'molotov'], ['m_atr', 'Adversário atravessou durante o fogo', 'molotov'],
  ];
  const LEIT = { sem_combate: 'Cegou, sem combate observado', combate_cego: 'Combate durante a cegueira, sem abate', morto_cego: 'Abate durante a cegueira', indeterminado: 'Combate indeterminado (posição da vítima faltando em boa parte do efeito)' };
  const CLS = { atravessou: 'atravessou durante o fogo', atravessou_depois: 'atravessou depois do fogo', parou: 'parou antes da passagem', recuou: 'recuou', outra_rota: 'seguiu por outra rota', inconclusivo: 'movimento inconclusivo', ja_parado: 'já estava parado antes do fogo', sem_aproximacao: 'não vinha em direção ao fogo', outro_andar: 'outro andar', estava_no_fogo: 'já estava dentro quando o fogo acendeu' };
  const FAT = { cegado: 'recebeu flash', perdeu_colega: 'perdeu um colega', combate: 'entrou em combate' };

  // linhas analisadas: cada granada com o dado novo; as outras ficam "aguardando reanálise"
  function linhas() {
    const G = dash.data('gran_efeito'); if (G.status !== 'ok' || !G.data) return null;
    const P = dash.data('partidas'); const pend = new Set(((P.status === 'ok' && P.data) || []).filter((p) => !p.deb_atual).map((p) => +p.partida));
    const out = [];
    for (const g of G.data) {
      if (g.tipo !== 'flash' && g.tipo !== 'molotov') continue;
      const efs = g.tipo === 'flash' ? J(g.efeitos) : null; const mov = g.tipo === 'molotov' ? J(g.mov) : null;
      const ok = g.tipo === 'flash' ? !!(efs && (!efs.length || efs[0].leitura)) : !!mov;
      out.push({ g, efs: efs || [], mov, ok: ok && !pend.has(+g.partida), k: +g.partida, r: +g.r, t: +g.t, chave: `${g.partida}|${g.gid}` });
    }
    return out;
  }
  const tem = (x, a) => {
    if (a === 'f_sem') return x.efs.some((e) => e.leitura === 'sem_combate');
    if (a === 'f_comb') return x.efs.some((e) => e.leitura === 'combate_cego');
    if (a === 'f_pos') return x.efs.some((e) => e.contato_pos_s != null);
    if (a === 'f_trav') return x.efs.some((e) => (e.travessias || []).length);
    if (a === 'm_int') return x.mov && !(+x.g.dano_ini > 0) && x.mov.grupo.interromperam > 0;
    if (a === 'm_atr') return x.mov && x.mov.grupo.atravessaram > 0;
    return true;
  };
  const filtra = (L) => L.filter((x) => (!EG.minhas || String(x.g.eu) === 'true' || x.g.eu === true) && (!EG.tipo || x.g.tipo === EG.tipo) && (!EG.jog || x.g.quem === EG.jog)
    && (!EG.mapa || x.g.mapa === EG.mapa) && (!EG.lado || x.g.lado === EG.lado) && (!EG.reg || x.g.destino === EG.reg) && (!EG.res || (x.ok && tem(x, EG.res))));
  const nomeLugar = (g, s) => (window.csNomeVis ? window.csNomeVis(g.radar, s || '') : s || '');

  // ---------- replay: foco da granada (lançador, jogadores e passagem destacados) e saltos ----------
  window.csGranFoco = null;
  function abreReplay(x, t, destaque, saltos) {
    const g = x.g;
    window.csGranFoco = { k: x.k, r: x.r, x: +g.x, y: +g.y, raio: g.tipo === 'molotov' ? 150 / (5 * 1) : 60, quem: g.quem, destaque: destaque || [], saltos: saltos || [], rot: `${g.tipo === 'flash' ? 'Flash' : 'Fogo'} de ${g.quem} · ${nomeLugar(g, g.destino)}`, lx: g.lx, ly: g.ly };
    if (window.csEvAbreCaso) window.csEvAbreCaso({ k: x.k, r: x.r, t: Math.max(0, t), gid: g.gid }, 'efeito-' + x.chave);
    else { window.abMostrar('replay'); window.rpIrPara(x.r, Math.max(0, t), x.k, true); }
  }
  const ant = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (ant) ant(st, o, T);
    try {
      const F = window.csGranFoco; const sec = document.getElementById('replay');
      let bar = sec && sec.querySelector('.eg-saltos');
      if (!F || +st.k !== F.k || +st.r !== F.r) { if (bar) bar.remove(); if (st.gEG) st.gEG.selectAll('*').remove(); return; }
      if (!st.gEG) st.gEG = st.svg.append('g').attr('class', 'eg-foco');
      const esc = (st.escala || 4.4); const raio = F.raio === 60 ? 60 : 150 / esc;
      let h = `<circle cx="${F.x}" cy="${F.y}" r="${raio}" fill="rgba(250,204,21,.10)" stroke="#facc15" stroke-width="3" stroke-dasharray="9 6"/>`;
      if (F.lx != null && F.lx !== '') h += `<path d="M${F.lx},${F.ly}L${F.x},${F.y}" stroke="#facc15" stroke-width="2" stroke-dasharray="4 5" opacity=".7"/>`;
      for (const [p, arr] of o.players) {
        const nm = (st.names.get(p) || {}).nome; if (nm !== F.quem && !F.destaque.includes(nm)) continue;
        const s = window.rpAt ? window.rpAt(arr, T) : null; if (!s || s[1] == null || s[4] <= 0) continue;
        h += `<circle cx="${s[1]}" cy="${s[2]}" r="26" fill="none" stroke="${nm === F.quem ? '#facc15' : '#e879f9'}" stroke-width="4"/>`;
      }
      st.gEG.html(h);
      if (!bar && sec) {
        bar = el('div', 'eg-saltos'); const alvo = sec.querySelector('[data-draw="replay"]'); if (alvo) alvo.before(bar); else sec.append(bar);
        bar.append(el('b', null, F.rot + ': '));
        for (const s of F.saltos) { const b = el('button', 'cp-bt', `${s.rot} ${relog(s.t)}`); b.type = 'button'; b.onclick = () => window.rpIrPara(F.r, Math.max(0, s.t - 0.5), F.k, true); bar.append(b); }
        const x = el('button', 'ai-linkb', 'tirar destaque'); x.type = 'button'; x.onclick = () => { window.csGranFoco = null; bar.remove(); st.render(); }; bar.append(x);
      }
    } catch (e) { /* */ }
  };

  // ---------- ficha ----------
  function fichaFlash(x, box) {
    const g = x.g;
    const saltos = [{ rot: 'Explosão', t: +g.t }];
    const destaque = new Set();
    const resumo = [];
    for (const e of x.efs) {
      destaque.add(e.nome); for (const p of e.participantes || []) destaque.add(p); for (const tr of e.travessias || []) destaque.add(tr.nome);
      saltos.push({ rot: `Fim da cegueira de ${e.nome}`, t: e.t_fim });
      if (e.t_combate != null) saltos.push({ rot: `1º dano (${e.nome})`, t: e.t_combate });
      if (e.t_contato_pos != null) saltos.push({ rot: `Contato (${e.nome})`, t: e.t_contato_pos });
      for (const tr of e.travessias || []) saltos.push({ rot: `${tr.nome} entrou`, t: tr.t });
    }
    const tb = el('div', 'eg-vits');
    if (!x.efs.length) tb.append(el('p', 'note', 'Esta flash não cegou nenhum adversário por 1 s ou mais.'));
    for (const e of x.efs) {
      const lin = el('div', 'eg-vit ' + e.leitura);
      lin.append(el('div', 'eg-vit-t', `${e.nome} · cego ${fmt(e.cego_s)} s · ${LEIT[e.leitura] || e.leitura}${e.regiao ? ' · ' + nomeLugar(g, e.regiao) : ''}`));
      const f = [];
      if (e.leitura === 'morto_cego') f.push(`Abatido por ${e.morto_por || (e.participantes || [])[0] || '?'} aos ${relog(e.t_morte)} com ${fmt(e.resta_morte_s)} s de cegueira restante.`);
      if (e.t_combate != null) f.push(`Combate durante a cegueira: ${(e.participantes || []).join(', ')}; ${e.dano_na_vitima} de dano nele${e.dano_da_vitima ? `, ${e.dano_da_vitima} dele no seu time` : ''}; restava ${fmt(e.resta_combate_s)} s de cegueira no 1º dano.`);
      if (e.contato_pos_s != null) f.push(`${e.contato_pos_quem} fez o primeiro contato ${fmt(e.contato_pos_s)} s depois do fim da cegueira (dano entre os dois, até 5 s depois).`);
      else if (e.leitura === 'sem_combate') f.push('Nenhum dano entre ele e o seu time durante a cegueira nem nos 5 s seguintes.');
      if ((e.travessias || []).length) f.push(`Durante o efeito, ${e.travessias.map((t) => t.nome).join(' e ')} ${e.travessias.length > 1 ? 'entraram' : 'entrou'} em ${nomeLugar(g, e.regiao)} (lugar do radar onde ele estava cego).`);
      if (e.disparos_vitima) f.push(`Ele disparou ${e.disparos_vitima}× cego (alvo não identificado: disparo não é combate).`);
      const ass = e.assist_oficial ? 'assistência de flash oficial do jogo para quem lançou' : e.assist_tipo ? `quando ele morreu neste round, o jogo registrou assistência de ${e.assist_tipo === 'flash' ? 'flash' : 'dano'} de ${e.assistente} (não é desta flash)` : '';
      if (ass) f.push(`Registro do jogo: ${ass}.`);
      if ((e.sobreposta || []).length) f.push(`${e.ambiguo ? '⚠ Atribuição ambígua: ' : 'Outra flash também o cegou: '}${pl(e.sobreposta.length, 'outra flash', 'outras flashes')} cegando ao mesmo tempo${e.ambiguo ? '; o combate caiu no trecho em comum, então não é crédito só desta granada.' : '.'}`);
      for (const t of f) lin.append(el('div', 'ai-dica', t));
      const bt = el('div', 'md-ops');
      if (e.t_combate != null) { const b = el('button', 'cp-bt', 'Ver combate'); b.type = 'button'; b.onclick = () => abreReplay(x, e.t_combate - 2, [...destaque], saltos); bt.append(b); }
      if (e.t_contato_pos != null) { const b = el('button', 'cp-bt', 'Ver contato'); b.type = 'button'; b.onclick = () => abreReplay(x, e.t_contato_pos - 2, [...destaque], saltos); bt.append(b); }
      for (const tr of e.travessias || []) { const b = el('button', 'cp-bt', `Ver travessia de ${tr.nome}`); b.type = 'button'; b.onclick = () => abreReplay(x, tr.t - 2, [...destaque], saltos); bt.append(b); }
      lin.append(bt); tb.append(lin);
    }
    if (g.ali_cegados) tb.append(el('div', 'eg-ali', `Colegas cegados pela mesma flash: ${g.ali_cegados}`));
    box.append(tb);
    return { saltos, destaque: [...destaque] };
  }
  function fichaFogo(x, box) {
    const g = x.g, m = x.mov; const f = m.fogo; const gr = m.grupo;
    const saltos = [{ rot: 'Início do fogo', t: f.t_ini }, { rot: f.fim_inferido ? 'Fogo apagado pela smoke' : 'Fim do fogo', t: f.t_fim }];
    const dest = new Set();
    const vindo = m.inimigos.filter((e) => !['ja_parado', 'sem_aproximacao', 'outro_andar', 'estava_no_fogo'].includes(e.classe));
    const frase = [`${nomeLugar(g, g.destino) || 'Região sem nome'} · ${+g.dano_ini || 0} de dano.`, `Fogo por ${fmt(f.dur_s)} s${f.fim_inferido ? ` (acabou cedo: uma smoke estourou ali aos ${relog(f.fim_inferido.t)}; fim inferido, a demo não tem evento de "apagou")` : ''}.`];
    if (!vindo.length) frase.push('Nenhuma aproximação adversária observada.');
    else frase.push(`${gr.vindo} vinha${gr.vindo > 1 ? 'm' : ''}: ${gr.interromperam} de ${gr.vindo} ${gr.interromperam === 1 ? 'interrompeu' : 'interromperam'} o avanço; ${gr.atravessaram ? `${gr.atravessaram} ${gr.atravessaram === 1 ? 'atravessou' : 'atravessaram'}` : 'nenhum atravessou'} durante o fogo${gr.inconclusivos ? `; ${gr.inconclusivos} inconclusivo${gr.inconclusivos > 1 ? 's' : ''}` : ''}.${gr.contencao_grupo ? ' Possível contenção de uma entrada em grupo.' : ''}`);
    box.append(el('p', 'eg-frase', frase.join(' ')));
    const tb = el('div', 'eg-vits');
    for (const e of m.inimigos.filter((e) => e.classe !== 'sem_aproximacao')) {
      dest.add(e.nome);
      const lin = el('div', 'eg-vit ' + e.classe); lin.append(el('div', 'eg-vit-t', `${e.nome} · ${CLS[e.classe] || e.classe}${e.dist_ini_m != null ? ` · a ${fmt(e.dist_ini_m)} m quando acendeu` : ''}${e.dano ? ` · ${e.dano} de dano do fogo` : ''}`));
      const t = [];
      if (e.paradas.length) t.push(`Parado ${e.paradas.map((p) => `${fmt(p.dur_s)} s (${relog(p.ini)}–${relog(p.fim)}${p.ate_fim_observado ? ', até onde deu para ver' : ''})`).join(' e ')}.`);
      if (e.t_travessia != null) t.push(`Primeira travessia aos ${relog(e.t_travessia)} (${e.t_travessia <= f.t_fim ? 'com fogo' : `${fmt(e.t_travessia - f.t_fim)} s depois do fim do fogo`}).`);
      if (e.t_retomada != null && e.t_retomada !== e.t_travessia) t.push(`Retomou o avanço aos ${relog(e.t_retomada)}.`);
      if (e.classe === 'ja_parado') t.push('Já estava parado antes do fogo: o tempo parado não conta como efeito da granada.');
      if (e.classe === 'outro_andar') t.push('Perto no radar, mas em outro andar: não é associado a este fogo.');
      if (e.motivo) t.push(e.motivo + (e.observado_ate ? ` (observado até ${relog(e.observado_ate)})` : '') + '.');
      if (e.fatores.length) t.push(`Ao mesmo tempo: ${[...new Set(e.fatores.map((z) => FAT[z.tipo] || z.tipo))].join(', ')}. A parada pode ter outra causa; veja no replay.`);
      for (const z of t) lin.append(el('div', 'ai-dica', z));
      const bt = el('div', 'md-ops');
      const tv = e.paradas.length ? e.paradas[0].ini : e.t_travessia != null ? e.t_travessia : f.t_ini; if (tv != null) { const b = el('button', 'cp-bt', `Ver por ${e.nome}`); b.type = 'button'; b.onclick = () => abreReplay(x, tv - 2, [e.nome], saltos); bt.append(b); }
      lin.append(bt); tb.append(lin);
      for (const p of e.paradas) saltos.push({ rot: `${e.nome} parou`, t: p.ini });
      if (e.t_retomada != null) saltos.push({ rot: `${e.nome} retomou`, t: e.t_retomada });
      if (e.t_travessia != null) saltos.push({ rot: `${e.nome} atravessou`, t: e.t_travessia });
    }
    box.append(tb);
    box.append(el('div', 'ai-dica', `Área: ${f.area}. Conta como "vindo" quem estava a até 25 m, no mesmo andar, e chegou 2 m mais perto nos 3 s antes do fogo; parada = menos de 40 unidades/s por 1 s ou mais.`));
    return { saltos, destaque: [...dest] };
  }

  function treino(x, box, info) {
    const T = EG.treino;
    const q = x.g.tipo === 'flash' ? 'Sua flash vai estourar. Seu colega já consegue cruzar?' : 'O fogo vai acender. Tem inimigo vindo por essa passagem?';
    const w = el('div', 'eg-treino'); w.append(el('b', null, q));
    if (!T.resp) {
      const ops = el('div', 'md-ops');
      for (const r of ['Sim', 'Não', 'Não dá para saber']) { const b = el('button', 'cp-bt', r); b.type = 'button'; b.onclick = () => { T.resp = r; redes(); }; ops.append(b); }
      const ver = el('button', 'cp-bt', 'Ver o instante (1 s antes da explosão)'); ver.type = 'button'; ver.onclick = () => abreReplay(x, x.t - 1, [x.g.quem], []);
      w.append(ops, ver, el('div', 'ai-dica', 'Abra o instante, olhe só o que se via ali e volte para responder. O resultado só aparece depois da resposta.'));
    } else {
      let real;
      if (x.g.tipo === 'flash') { const tr = x.efs.flatMap((e) => e.travessias || []); real = tr.length ? `Sim: ${[...new Set(tr.map((t) => t.nome))].join(', ')} entrou durante a cegueira.` : 'Ninguém do seu time entrou na região durante a cegueira.'; }
      else { const q = x.mov.grupo; real = q.vindo ? `${pl(q.vindo, 'adversário vinha', 'adversários vinham')}; ${q.interromperam} interromp${q.interromperam === 1 ? 'eu' : 'eram'} o avanço e ${q.atravessaram} atravess${q.atravessaram === 1 ? 'ou' : 'aram'} durante o fogo.` : 'Nenhuma aproximação observada.'; }
      w.append(el('div', null, `Você respondeu: ${T.resp}. O que aconteceu: ${real}`));
      const v2 = el('button', 'cp-bt', 'Ver o que aconteceu'); v2.type = 'button'; v2.onclick = () => abreReplay(x, x.t - 1, info.destaque, info.saltos); w.append(v2);
    }
    box.append(w);
  }

  function ficha(x, box) {
    const g = x.g; const d = el('details', 'eg-ficha'); d.dataset.ev = 'efeito-' + x.chave; d.open = true;
    d.append(el('summary', null, 'Ficha da granada'));
    if (!x.ok) { d.append(el('p', 'note', 'Partida aguardando reanálise: a ficha por vítima e o movimento na passagem ainda não foram calculados. A reanálise é automática quando a demo está na pasta.')); box.append(d); return; }
    const info = g.tipo === 'flash' ? fichaFlash(x, d) : fichaFogo(x, d);
    const ac = el('div', 'md-ops');
    const v = el('button', 'cp-bt', g.tipo === 'flash' ? 'Ver explosão' : 'Ver início do fogo'); v.type = 'button'; v.onclick = () => abreReplay(x, x.t - 3, info.destaque, info.saltos); ac.append(v);
    const ab = el('button', 'cp-bt', '⇄ Comparar A/B'); ab.type = 'button'; ab.onclick = () => { window.csGranFoco = null; window.csAbrirAB && window.csAbrirAB(x.k, x.r, x.t, g.gid); }; ac.append(ab);
    const tr = el('button', 'cp-bt', 'Treinar esta decisão'); tr.type = 'button'; tr.onclick = () => { EG.treino = { chave: x.chave, resp: '' }; redes(); }; ac.append(tr);
    const relev = g.tipo === 'flash' ? x.efs.some((e) => (e.travessias || []).length || e.contato_pos_s != null) : x.mov.grupo.interromperam > 0;
    if (relev && (String(g.eu) === 'true' || g.eu === true) && !(+g.dano_ini > 0 || x.efs.some((e) => e.morto_cego))) {
      const s = el('button', 'cp-bt', '⭐ Acerto para repetir'); s.type = 'button';
      s.onclick = () => {
        const nota = g.tipo === 'flash' ? 'flash sem kill com travessia/contato' : 'molotov sem dano com avanço interrompido';
        const A = LS.le('cs-acertos', []); if (!A.some((a) => a.gid === g.gid && +a.partida === x.k)) A.unshift({ partida: x.k, r: x.r, t: x.t, tipo: 'granada', gid: g.gid, nota, em: Date.now() }); LS.grava('cs-acertos', A.slice(0, 200));
        const P = LS.le('cs-playlists-v1', []); let p = P.find((y) => y.nome === 'Acertos sem kill'); if (!p) { p = { id: 'P' + Date.now(), nome: 'Acertos sem kill', em: new Date().toISOString(), itens: [] }; P.unshift(p); }
        if (!p.itens.some((i) => +i.k === x.k && +i.r === x.r && Math.abs(i.t - (x.t - 3)) < 0.5)) p.itens.push({ k: x.k, r: x.r, t: Math.max(0, x.t - 3), rot: `${g.tipo === 'flash' ? 'Flash' : 'Molotov'} de ${g.quem} · ${nota}`, em: new Date().toISOString() });
        LS.grava('cs-playlists-v1', P); s.textContent = '✓ Salvo em Acertos e na playlist "Acertos sem kill"'; s.disabled = true;
      };
      ac.append(s);
    }
    d.append(ac);
    if (EG.treino && EG.treino.chave === x.chave) treino(x, d, info);
    box.append(d);
  }

  dash.draw('app-efeito-gran', (box) => {
    const L = linhas(); if (!L) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    const y = window.scrollY; box.replaceChildren();
    const top = el('div', 'cp-ctl');
    const mb = el('button', 'cp-bt' + (EG.minhas ? ' on' : ''), 'Minhas granadas'); mb.type = 'button'; mb.setAttribute('aria-pressed', String(EG.minhas)); mb.onclick = () => { EG.minhas = !EG.minhas; EG.lim = 25; redes(); }; top.append(mb);
    for (const [k_, r_] of [['', 'Flash e fogo'], ['flash', 'Flashes'], ['molotov', 'Molotov e incendiária']]) { const b = el('button', 'cp-bt' + (EG.tipo === k_ ? ' on' : ''), r_); b.type = 'button'; b.onclick = () => { EG.tipo = k_; EG.res = ''; redes(); }; top.append(b); }
    box.append(top);
    const sel = (rot, val, opts, on) => { const s = el('select', 'abm-sel'); s.setAttribute('aria-label', rot); s.append(new Option(rot + ': todos', '')); for (const o of opts) s.append(new Option(o, o)); s.value = val; s.onchange = () => { on(s.value); EG.lim = 25; redes(); }; return s; };
    const base = L.filter((x) => !EG.minhas || String(x.g.eu) === 'true' || x.g.eu === true);
    const uniq = (f) => [...new Set(base.map(f).filter(Boolean))].sort();
    const f2 = el('div', 'br-ctl');
    f2.append(sel('Jogador', EG.jog, uniq((x) => x.g.quem), (v) => { EG.jog = v; }), sel('Mapa', EG.mapa, uniq((x) => x.g.mapa), (v) => { EG.mapa = v; }),
      sel('Lado', EG.lado, ['TR', 'CT'], (v) => { EG.lado = v; }), sel('Região', EG.reg, uniq((x) => x.g.destino), (v) => { EG.reg = v; }));
    box.append(f2);
    const at = el('div', 'cp-ctl eg-at');
    for (const [k_, r_, tp] of ATALHOS) { if (EG.tipo && EG.tipo !== tp) continue; const n = filtra(L.filter((x) => x.g.tipo === tp)).filter((x) => x.ok && tem(x, k_)).length; const b = el('button', 'cp-bt' + (EG.res === k_ ? ' on' : ''), `${r_} (${n})`); b.type = 'button'; b.setAttribute('aria-pressed', String(EG.res === k_)); b.onclick = () => { EG.res = EG.res === k_ ? '' : k_; EG.lim = 25; redes(); }; at.append(b); }
    box.append(at);
    const F = filtra(L);
    // estatísticas com unidade explícita
    const ok = F.filter((x) => x.ok), pend = F.filter((x) => !x.ok);
    const fl = ok.filter((x) => x.g.tipo === 'flash'), mo = ok.filter((x) => x.g.tipo === 'molotov');
    const vits = fl.flatMap((x) => x.efs); const indet = vits.filter((e) => e.leitura === 'indeterminado').length;
    const vindo = mo.flatMap((x) => x.mov.inimigos.filter((e) => !['ja_parado', 'sem_aproximacao', 'outro_andar', 'estava_no_fogo'].includes(e.classe)));
    const st = el('div', 'eg-stats');
    st.append(el('div', null, `${pl(F.length, 'granada lançada', 'granadas lançadas')}${pend.length ? ` (${pend.length} aguardando reanálise)` : ''} · ${pl(vits.length, 'adversário cegado', 'adversários cegados')} por ${pl(fl.filter((x) => x.efs.length).length, 'flash', 'flashes')} · ${pl(vindo.length, 'tentativa de passagem', 'tentativas de passagem')} em ${pl(mo.length, 'fogo')}`));
    box.append(st);
    if (window.csEvidencia && (fl.length || mo.length)) {
      const comb = vits.filter((e) => e.leitura === 'combate_cego' || e.leitura === 'morto_cego').length;
      const inter = vindo.filter((e) => ['parou', 'recuou', 'outra_rota'].includes(e.classe)).length; const inc = vindo.filter((e) => e.classe === 'inconclusivo').length;
      const part = (xs) => new Set(xs.map((x) => x.k)).size;
      window.csEvidencia(box, {
        id: 'efeito-gran-stats',
        definicao: 'Flash: cada adversário cegado por 1 s ou mais é uma vítima. Combate durante a cegueira = dano registrado entre ele e o seu time enquanto ainda estava cego (inclui ele acertando um colega). Contato depois = primeiro dano entre os dois até 5 s após o fim da cegueira (a mesma vítima, para não misturar com um duelo em outro lugar). Travessia = colega entrou no lugar do radar onde a vítima estava cega. Fogo: tentativa de passagem = adversário a até 25 m, no mesmo andar, que chegou 2 m mais perto nos 3 s antes do fogo; interrompeu = parou (1 s ou mais), recuou ou foi por outra rota durante o fogo.',
        base: [['Filtro', `${EG.minhas ? 'só suas granadas' : 'os dois times'}${EG.mapa ? ' · ' + EG.mapa : ''}${EG.lado ? ' · ' + EG.lado : ''}${EG.jog ? ' · ' + EG.jog : ''}${EG.reg ? ' · ' + EG.reg : ''}`], ['Origem', 'eventos da demo (cegueira, dano, mortes, disparos, fogo) e posições com altura a cada 0,125 s']],
        referencia: 'contagem nas suas partidas, sem comparação',
        num: comb, den: vits.length - indet, partidas: part(fl), unidade: ['vítima com combate durante a cegueira', 'vítimas avaliáveis'],
        categorias: [{ rot: 'Granadas lançadas (unidade: granada)', n: F.length }, { rot: 'Adversários cegados (unidade: vítima)', n: vits.length, def: 'uma flash que cega 3 conta 1 granada e 3 vítimas' },
          { rot: 'Vítimas com combate durante a cegueira', n: comb }, { rot: 'Vítimas sem combate observado', n: vits.filter((e) => e.leitura === 'sem_combate').length },
          { rot: 'Tentativas de passagem durante o fogo (unidade: jogador)', n: vindo.length, def: `${inter} interrompidas · ${vindo.filter((e) => e.classe === 'atravessou').length} atravessaram · ${inc} inconclusivas · em ${pl(part(mo), 'partida')}` }],
        excluidos: [{ motivo: 'vítimas com combate indeterminado (posição faltando)', n: indet }, { motivo: 'granadas de partidas aguardando reanálise', n: pend.length }, { motivo: 'movimentos inconclusivos no fogo', n: inc }],
        natureza: ['registro', 'calculo', 'regra'], limites: ['A área do fogo é aproximada (a demo só dá o ponto).', 'Região = lugar do radar; não há passagens desenhadas à mão. Em mapas sem nomes de lugar, a travessia aliada fica indisponível.', 'Fogo apagado por smoke é inferido (fogo que acabou cedo com smoke estourando ali).'],
      });
    }
    const lst = el('div', 'eg-lista');
    const ord = [...F].sort((a, b) => b.k - a.k || a.r - b.r || a.t - b.t);
    for (const x of ord.slice(0, EG.lim)) {
      const g = x.g; const it = el('div', 'eg-it' + (EG.aberto === x.chave ? ' on' : ''));
      const res = !x.ok ? 'aguardando reanálise' : g.tipo === 'flash' ? (x.efs.length ? x.efs.map((e) => `${e.nome}: ${(LEIT[e.leitura] || '').split(',')[0].toLowerCase()}`).join(' · ') : 'não cegou adversário') : `${+g.dano_ini || 0} de dano · ${x.mov.grupo.vindo ? `${x.mov.grupo.interromperam} de ${x.mov.grupo.vindo} interromperam, ${x.mov.grupo.atravessaram} atravessaram` : 'ninguém vinha'}`;
      const b = el('button', 'eg-cab'); b.type = 'button'; b.setAttribute('aria-expanded', String(EG.aberto === x.chave));
      const ic = window.rpIcone ? window.rpIcone(g.tipo === 'flash' ? 'flashbang' : 'molotov', '', 18) : null; if (ic) b.append(ic);
      b.append(el('b', null, ` ${g.quem} · ${g.mapa} #${x.k} R${x.r} ${relog(x.t)} · ${nomeLugar(g, g.destino)}`), el('span', 'ai-dica', ` — ${res}`));
      b.onclick = () => { EG.aberto = EG.aberto === x.chave ? '' : x.chave; EG.treino = null; redes(); };
      it.append(b); if (EG.aberto === x.chave) ficha(x, it); lst.append(it);
    }
    if (!F.length) lst.append(el('p', 'note', 'Nenhuma granada com esses filtros.'));
    if (F.length > EG.lim) { const m = el('button', 'cp-bt', `Mostrar mais (${F.length - EG.lim})`); m.type = 'button'; m.onclick = () => { EG.lim += 25; redes(); }; lst.append(m); }
    box.append(lst);
    if (window.scrollY !== y) window.scrollTo(0, y);
  });
  window.csEG = EG;
})();
