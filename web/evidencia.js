// "Como foi calculado?": cartão recolhível que mostra a regra, a base, as oportunidades, o que ficou de fora,
// a natureza da evidência e os rounds que entraram na conta (abrem pausados no instante certo).
(function () {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const fmt = (v, d = 0) => (v == null || isNaN(+v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  // texto do fato "troca oficial realizada por você": tempo oficial do pareamento; sem ele, o abate bruto registrado
  window.csTrocaSuaTxt = (o) => (!o || o.trocou !== true ? '' : o.t_troca != null ? `troca oficial realizada por você em ${fmt(o.t_troca, 1)} s`
    : o.t_resposta_sua != null ? `troca oficial realizada por você (seu abate a +${fmt(o.t_resposta_sua, 1)} s)` : 'troca oficial realizada por você');
  // fatos oficiais de uma linha fora da meta, num texto só (caso e lista final): a troca oficial sua e o abate fora do
  // recorte (depois do fim do round), cada um dito como fato à parte; nada disso pontua nem vira resposta comprovada
  window.csTrocaFatosTxt = (o) => {
    const sua = o && o.status !== 'ok' ? window.csTrocaSuaTxt(o) : '';
    return [sua && `${sua} (fora da meta)`, o && o.t_abate_seu_fora_recorte != null ? `seu abate do assassino a +${fmt(o.t_abate_seu_fora_recorte, 1)} s, depois do fim do round (fato à parte, não é resposta)` : '']
      .filter(Boolean).join(' · ');
  };
  // caso de troca como a tela o usa (casosOp em app.js): mesmos campos que o funil de csEvMeta('troca') lê
  window.csCasoTroca = (o) => {
    const alt = o.dz != null ? ` · ${Math.abs(o.dz) < 0.05 ? 'mesmo nível' : `${fmt(Math.abs(o.dz), 1)} m de altura`}` : '';
    const parc = o.cobertura === 'parcial' ? ` (cobertura parcial: sem dado a +${fmt(o.t_lacuna, 3)} s; ${o.n_desconhecidas} amostra(s) sem dado)` : '';
    const viu = o.t_viu != null ? ` · marca do assassino a ${fmt(o.t_viu, 3)} s${parc}` : '';
    // troca oficial sua fora da meta (condição ausente, tardia ou indeterminada): fato mostrado, sem pontuar
    const fatos = window.csTrocaFatosTxt(o);
    return { partida: o.partida, r: o.r, t: o.t - 3, status: o.status, motivo: o.status === 'inconc' ? o.motivo : '', condicao: o.condicao, estado: o.estado, trocou: o.trocou,
      trocada: o.trocada, trocada_por: o.trocada_por, vingada_sem_par: o.vingada_sem_par, pareamento: o.pareamento, resposta_sua: o.resposta_sua, t_resposta_sua: o.t_resposta_sua,
      t_real: o.t, tick: o.tick, t_troca: o.t_troca, dt_troca: o.dt_troca, motivo_pareamento: o.motivo_pareamento, causa: o.causa, parada: o.parada,
      interrompida: o.interrompida, t_abate_seu_fora_recorte: o.t_abate_seu_fora_recorte, dz: o.dz, proveniencia: o.proveniencia,   // t = instante real − 3 s (recuo do Replay); t_real = instante real
      cobertura: o.cobertura, t_lacuna: o.t_lacuna, n_desconhecidas: o.n_desconhecidas, n_amostras: o.n_amostras,
      txt: `${o.colega} morreu a ${o.dist == null ? '?' : fmt(o.dist, 0)} m de você${alt}${viu} · ${o.motivo}${fatos ? ` · ${fatos}` : ''}` };
  };
  const pl = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;
  const ABERTOS = new Set(); const FILTRO = {};
  const NAT = {
    registro: ['Registrado na demo', 'O próprio jogo gravou esse evento na demo (por exemplo, uma morte ou uma assistência de flash).'],
    calculo: ['Cálculo sobre eventos', 'O programa combina eventos gravados na demo (posições a cada segundo, mortes, tiros, cegueira) com regras de distância e de tempo.'],
    regra: ['Interpretação por regra', 'Classificação do programa a partir de padrões dos eventos. É uma leitura, não um registro: pode errar e você pode corrigir.'],
  };

  // ---------- voltar do replay para o cartão, com os filtros como estavam ----------
  function abreCaso(c, evId) {
    let aba = ''; try { aba = localStorage.getItem('cs-aba') || ''; } catch (e) { /* */ }
    window.csVolta = { evId, aba, y: window.scrollY, caso: c };
    window.abMostrar('replay');
    if (window.rpIrPara) window.rpIrPara(+c.r, Math.max(0, +c.t), +c.k, true);
    botaoVolta();
  }
  // faixa no topo do replay (não flutua): só aparece no Replay e enquanto ele mostra o lance que veio do cálculo
  function botaoVolta() {
    document.querySelectorAll('.ev-volta-faixa,.ev-volta-w').forEach((b) => b.remove());
    const v = window.csVolta; if (!v || !v.aba) return;
    const sec = document.getElementById('replay'); if (!sec) return;
    const st = window.rpSt;
    if (v.caso && st && st.k != null && +st.k !== +v.caso.k) return; // outra partida no replay: o retorno não vale mais aqui
    const w = el('div', 'ev-volta-faixa'); w.setAttribute('role', 'region'); w.setAttribute('aria-label', 'Origem deste lance');
    const orig = el('span', 'ev-orig', `Aberto a partir de "Como foi calculado?"${v.caso ? ` · partida ${v.caso.k} · round ${v.caso.r}` : ''}`);
    const b = el('button', 'ev-volta', '← Voltar para o cálculo'); b.type = 'button';
    b.onclick = () => {
      window.csVolta = null; w.remove(); window.abMostrar(v.aba); ABERTOS.add(v.evId);
      setTimeout(() => { const d = document.querySelector(`[data-ev="${CSS.escape(v.evId)}"]`); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); const s = d.querySelector('summary'); if (s) s.focus({ preventScroll: true }); } else window.scrollTo(0, v.y); }, 60);
    };
    w.append(orig, b);
    if (window.csAbrirAB && v.caso) {
      const ab = el('button', 'ev-volta ev-ab', '⇄ Comparar este momento (A/B)'); ab.type = 'button';
      ab.onclick = () => { const s2 = window.rpSt; const t = s2 && +s2.k === +v.caso.k && +s2.r === +v.caso.r ? s2.t : v.caso.t; window.csAbrirAB(v.caso.k, v.caso.r, t, v.caso.gid); };
      w.append(ab);
    }
    const alvo = sec.querySelector('h2'); if (alvo) alvo.after(w); else sec.prepend(w);
  }
  window.csEvFaixaVolta = botaoVolta;

  // ---------- o cartão ----------
  // spec: { id, definicao, base: [[rótulo, valor]], referencia, num, den, partidas, unidade, estado, periodos: [{rot, num, den, partidas}],
  //         categorias: [{rot, n, def}], excluidos: [{motivo, n}], natureza, limites: [txt], casos: [{rot, k, r, t, st}], extra: (box) => {} }
  window.csEvidencia = (box, s) => {
    const d = el('details', 'ev-calc'); d.dataset.ev = s.id; d.open = ABERTOS.has(s.id);
    d.ontoggle = () => { if (d.open) ABERTOS.add(s.id); else ABERTOS.delete(s.id); };
    d.append(el('summary', null, 'Como foi calculado?'));
    const sec = (tit) => { const w = el('div', 'ev-sec'); w.append(el('div', 'ev-t', tit)); d.append(w); return w; };
    sec('Definição').append(el('p', null, s.definicao));
    const b = sec('Base');
    const dl = el('dl', 'ev-dl'); for (const [k, v] of s.base || []) { dl.append(el('dt', null, k), el('dd', null, v)); }
    if (s.referencia) dl.append(el('dt', null, 'Referência'), el('dd', null, s.referencia));
    b.append(dl);
    const o = sec('Oportunidades e cobertura');
    const est = s.estado || (s.den == null ? 'indisponivel' : s.den === 0 ? 'zero_oport' : s.num === 0 ? 'zero_ocorr' : 'ok');
    const un = s.unidade || ['oportunidade', 'oportunidades'];
    const linha = (x) => `${x.num} de ${pl(x.den, un[0], un[1])}${x.partidas != null ? `, em ${pl(x.partidas, 'partida')}` : ''}`;
    if (est === 'indisponivel') o.append(el('p', 'ev-est', 'Dado indisponível: as partidas ainda não têm a informação necessária (ou a análise não terminou). Isso não é o mesmo que zero.'));
    else if (est === 'zero_oport') o.append(el('p', 'ev-est', `Zero oportunidades: nenhuma situação desse tipo aconteceu${s.partidas ? ` nas ${pl(s.partidas, 'partida')} consideradas` : ''}. Sem oportunidade não há o que medir.`));
    else {
      o.append(el('p', 'ev-num', linha(s)));
      if (est === 'zero_ocorr') o.append(el('p', 'ev-est', 'Zero ocorrências: houve oportunidades, mas o acerto não aconteceu em nenhuma.'));
    }
    if (s.periodos && s.periodos.length) { const ul = el('ul', 'ev-ul'); for (const p of s.periodos) ul.append(el('li', null, `${p.rot}: ${p.den ? linha(p) + ` (${fmt(100 * p.num / p.den)}%)` : 'sem oportunidades'}`)); o.append(ul); }
    if (s.den != null && s.den > 0 && s.den < 5) o.append(el('p', 'ev-aviso', `Amostra pequena (${pl(s.den, un[0], un[1])}): serve para olhar os casos, não para dizer que melhorou ou piorou.`));
    if (s.periodos && s.periodos.some((p) => p.den > 0 && p.den < 3)) o.append(el('p', 'ev-aviso', 'Um dos períodos tem menos de 3 oportunidades: a comparação entre eles ainda não indica evolução.'));
    if (s.categorias && s.categorias.length) {
      const ul = el('ul', 'ev-ul'); for (const c of s.categorias) { const li = el('li'); li.append(el('b', null, `${c.rot}: ${c.n}`)); if (c.def) li.append(el('span', 'ev-def', ` — ${c.def}`)); ul.append(li); } o.append(ul);
    }
    const exc = (s.excluidos || []).filter((x) => x.n);
    if (exc.length) { o.append(el('div', 'ev-sub', 'Ficaram de fora da conta')); const ul = el('ul', 'ev-ul'); for (const x of exc.sort((a, b) => b.n - a.n)) ul.append(el('li', null, `${x.motivo}: ${x.n}`)); o.append(ul); }
    if (s.incompletos && s.incompletos.length) {
      o.append(el('div', 'ev-sub', `Casos fora da conta que vale conferir (${s.incompletos.length}): abra para ver o que faltou ou por que não contou`));
      const g = el('div', 'ev-casos'); for (const c of s.incompletos.slice(0, 20)) { const bt = el('button', 'ev-caso inc', c.rot); bt.type = 'button'; bt.onclick = () => abreCaso(c, s.id); g.append(bt); } o.append(g);
    }
    const nt = sec('Natureza da evidência');
    for (const n of [].concat(s.natureza || [])) { const [t, txt] = NAT[n]; const p = el('p'); p.append(el('b', null, t + '. '), document.createTextNode(txt)); nt.append(p); }
    if (s.limites && s.limites.length) { const ul = el('ul', 'ev-ul ev-lim'); for (const t of s.limites) ul.append(el('li', null, t)); nt.append(ul); }
    if (s.extra) s.extra(d);
    if (s.casos && s.casos.length) {
      const a = sec(`Rounds que entraram na conta (${s.casos.length})`);
      a.append(el('div', 'ai-dica', 'Abre no replay pausado no instante do caso. O botão "Voltar para o cálculo" traz você de volta com tudo como estava.'));
      const F = (FILTRO[s.id] = FILTRO[s.id] || { st: s.casos.some((c) => c.st === 'ok') ? 'ok' : '', n: 12 });
      const fz = el('div', 'ev-casos');
      const conta = (st) => s.casos.filter((c) => !st || c.st === st).length;
      for (const [st, rot] of [['ok', 'Acertos'], ['erro', 'Não acertou'], ['', 'Todos']]) { if (st && !conta(st)) continue; const bt = el('button', 'cp-bt' + (F.st === st ? ' on' : ''), `${rot} (${conta(st)})`); bt.type = 'button'; bt.setAttribute('aria-pressed', String(F.st === st)); bt.onclick = () => { F.st = st; F.n = 12; desenhaCasos(); fz.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === bt); x.setAttribute('aria-pressed', String(x === bt)); }); }; fz.append(bt); }
      a.append(fz);
      const g = el('div', 'ev-casos');
      const desenhaCasos = () => {
        g.replaceChildren(); const xs = s.casos.filter((c) => !F.st || c.st === F.st);
        for (const c of xs.slice(0, F.n)) { const bt = el('button', 'ev-caso ' + (c.st || ''), c.rot); bt.type = 'button'; bt.onclick = () => abreCaso(c, s.id); g.append(bt); }
        if (xs.length > F.n) { const m = el('button', 'cp-bt', `Mostrar mais ${Math.min(24, xs.length - F.n)} de ${xs.length - F.n}`); m.type = 'button'; m.onclick = () => { F.n += 24; desenhaCasos(); }; g.append(m); }
      };
      desenhaCasos();
      a.append(g);
    }
    box.append(d);
    return d;
  };

  // ---------- metas de comportamento (troca, flash, perto, granada) ----------
  const DEF = {
    troca: 'Conta cada morte de colega em que havia condição de troca: você vivo a até 15 m dele no plano, no mesmo nível (diferença de altura até 2,5 m) e o jogo marcou o assassino como visto por você em alguma amostra até 2 s depois da morte (limite experimental, em validação). Acerto: a morte foi trocada por você em até 5 s, pela regra oficial de troca. Marca só depois de 2 s, troca feita por outro aliado, morte vingada sem par e troca não verificável ficam fora da conta, com o motivo; leitura insuficiente também. Com lacuna na leitura, a marca observada até o limite vale e o caso aparece como cobertura parcial. Proximidade no plano sozinha não conta: aparece com a distância observada e o que falta conferir.',
    flash: 'Conta cada duelo seu no lado TR. Acerto: uma flash do seu time (sua ou de um colega) estourou entre 3 s antes e 0,3 s depois do início do duelo.',
    perto: 'Conta cada duelo seu em que havia pelo menos um colega vivo. Acerto: o colega mais perto estava a até 10 m de você no plano no início do duelo. É proximidade observada: não confere andar nem se ele via o inimigo, então não diz que a troca era possível.',
    gran: 'Conta cada duelo em que você tinha granada no inventário. Acerto: você usou uma granada antes do duelo.',
  };
  const NATS = { troca: ['registro', 'calculo'], flash: ['registro', 'calculo'], perto: ['calculo'], gran: ['registro', 'calculo'] };
  const LIM = {
    troca: ['A marca "visto por você" é o registro de radar do próprio jogo (m_bSpottedByMask): não prova que você percebeu o assassino, que dava para atirar (arma, distância, cegueira) nem culpa.', 'Altura e marca são lidas na demo no instante da morte e de 0,125 s em 0,125 s depois, até o fim do round, a sua morte ou a do assassino; leitura incompleta fica de fora como incerta, não como falha.', 'O limite de 2 s é experimental: os casos com marca só depois ficam listados para revisão.', 'Marca no mesmo tick de uma eliminação (inclusive o seu abate) não tem ordem comprovada e fica fora da conta; a troca continua no placar.', 'Ausência de troca não é erro: mesmo com marca cedo, a demo não prova que havia chance real.', 'Partidas analisadas antes desta regra só têm a distância no plano e ficam fora da conta até a reanálise.'],
    flash: ['A flash conta pelo horário em que estourou, não por onde caiu.', 'Cegueira restante no contato é estimada: início da cegueira + duração gravada pelo jogo, até o primeiro tiro ou dano entre os dois.'],
    perto: ['Posição lida 1 vez por segundo; distância no radar, sem altura: na Nuke, colega "perto" pode estar em outro andar.', 'Falta para avaliar a troca: a altura dos dois e se o colega via o inimigo (veja a meta "Trocar o colega").'],
    gran: ['O inventário é o do início do duelo; granada comprada no meio do round pode faltar.'],
  };
  window.csEvMeta = (k, m, ctx) => {
    const { usa, dep, ant, fora } = ctx;
    const av = usa.filter((c) => c.status !== 'inconc'), ok = av.filter((c) => c.status === 'ok'), inc = usa.filter((c) => c.status === 'inconc');
    const part = (xs) => new Set(xs.map((c) => c.partida)).size;
    const per = (xs) => { const a = xs.filter((c) => c.status !== 'inconc'); return { num: a.filter((c) => c.status === 'ok').length, den: a.length, partidas: part(a) }; };
    const andar = usa.some((c) => c.andar_incerto);
    const lim = [...(LIM[k] || [])]; if (andar) lim.push('Inclui Nuke (ou outro mapa de vários andares): dois jogadores podem estar "perto" no radar e em andares diferentes. Revise esses casos.');
    const EST = { longe: 'colega a mais de 15 m no plano', outro_nivel: 'perto no plano, mas em outro andar', sem_visao: 'perto e no mesmo nível, sem marca do assassino para você', tardia: 'perto e no mesmo nível, mas sem marca até 2 s, só depois (revisão)', indeterminado: 'leitura da marca incompleta (incerto)', so_plano: 'só a proximidade no plano é conhecida (partida aguardando reanálise)', sem_posicao: 'sem posição' };
    const motivos = {}; const conta = (m) => { motivos[m] = (motivos[m] || 0) + 1; };
    // troca: motivos agregados por rótulo fixo (o texto de cada caso traz distância e tempos e fica na lista de casos)
    // causa estruturada (campo `causa`; em dado gravado antes, derivada de status, estado, cobertura e parada, nunca do texto)
    const causaT = (c) => c.causa || (c.status === 'pendente' ? 'versao_antiga'
      : c.estado === 'condicao' ? (c.pareamento === 'incerto' ? 'pareamento_incerto' : c.vingada_sem_par ? 'vingada_sem_par' : c.trocada_por === 'aliado' ? 'trocada_aliado' : 'condicao')
      : c.estado === 'indeterminado' ? (c.parada === 'ordem_incerta' ? 'ordem_incerta' : (c.cobertura === 'completa' || c.cobertura === 'parcial') ? 'vida_desconhecida' : 'leitura_marca_incompleta')
      : c.estado === 'so_plano' ? (c.dz !== undefined ? 'dado_atual_incompleto' : 'versao_antiga') : c.estado === 'sem_posicao' ? 'posicao_ausente' : c.estado === 'sem_visao' ? 'sem_marca' : c.estado);
    const CAUSA = { versao_antiga: 'partida analisada por uma versão anterior (aguardando reanálise): só a proximidade no plano é conhecida',
      dado_atual_incompleto: 'dado atual incompleto nesta leitura (altura ou marca do jogo ausente)', altura_ausente: 'altura ausente nesta leitura (dado atual incompleto)',
      marca_nao_lida: 'marca do jogo não lida nesta leitura (dado atual incompleto)', posicao_ausente: 'posição ausente nesta leitura',
      vida_desconhecida: 'sua vida no instante da morte é desconhecida', leitura_marca_incompleta: 'leitura da marca incompleta (incerto)',
      ordem_incerta: 'marca no mesmo tick de uma eliminação (ordem não comprovada)', pareamento_incerto: 'troca não verificável (falta o time ou a identidade de um envolvido)',
      vingada_sem_par: 'o assassino foi eliminado, mas a troca ficou com uma morte mais recente (vingada sem par)', trocada_aliado: 'trocada por outro aliado',
      assassino_eliminado_sem_troca: 'o assassino foi eliminado sem troca (mundo, ele mesmo ou colega dele): oportunidade interrompida',
      tardia: EST.tardia, sem_marca: EST.sem_visao, longe: EST.longe, outro_nivel: EST.outro_nivel, voce_morto: 'você já tinha morrido' };
    const rotT = (c) => (causaT(c) === 'condicao' ? null : CAUSA[causaT(c)] || EST[c.estado]);
    for (const c of inc) conta((k === 'troca' && rotT(c)) || c.motivo || c.txt || 'sem dado');
    for (const c of fora || []) conta(k === 'troca' && rotT(c) && (c.causa || c.motivo !== 'você já tinha morrido') ? rotT(c) : c.motivo);
    const cats = [];
    if (k === 'troca') {
      const F = fora || []; const est = (e) => F.filter((c) => c.estado === e).length;
      const incPar = inc.filter((c) => c.estado === 'condicao' && c.pareamento === 'incerto');
      const comMarca = av.length + F.filter((c) => c.estado === 'condicao').length + incPar.length;
      const novos = comMarca + est('outro_nivel') + est('sem_visao') + est('tardia') + inc.filter((c) => c.estado === 'indeterminado').length;
      const pend = F.filter((c) => c.estado === 'so_plano' && c.status === 'pendente');
      const vidaDesc = inc.filter((c) => causaT(c) === 'vida_desconhecida').length;
      cats.push({ rot: 'Perto no plano (até 15 m), com altura e marca do jogo conferidas', n: novos, def: `partidas já reanalisadas; você vivo no instante da morte${vidaDesc ? ` (${vidaDesc} com a sua vida desconhecida: incertos, fora da conta)` : ''}` });
      cats.push({ rot: '…no mesmo nível', n: novos - est('outro_nivel'), def: `${est('outro_nivel')} em outro andar` });
      const parciais = [...av, ...F, ...incPar].filter((c) => c.estado === 'condicao' && c.cobertura === 'parcial').length;
      cats.push({ rot: '…com leitura suficiente da marca', n: novos - est('outro_nivel') - inc.filter((c) => c.estado === 'indeterminado').length, def: `${inc.filter((c) => c.estado === 'indeterminado').length} com leitura insuficiente (incertos, fora da conta)` });
      cats.push({ rot: '…e marca do assassino observada até 2 s', n: comMarca, def: `${parciais} com cobertura parcial (marca observada até o limite, com lacuna na leitura); ${est('tardia')} sem marca até 2 s, só depois (revisão, fora da conta); ${est('sem_visao')} sem marca` });
      const aliado = F.filter((c) => c.estado === 'condicao' && c.trocada_por === 'aliado' && !c.vingada_sem_par).length, semPar = F.filter((c) => c.estado === 'condicao' && c.vingada_sem_par).length;
      if (incPar.length) cats.push({ rot: '…troca não verificável', n: incPar.length, def: `falta o time ou a identidade de um envolvido para aplicar a regra oficial: incertas, fora da conta (${incPar.filter((c) => c.resposta_sua).length} com eliminação sua do assassino registrada)` });
      const interr = F.filter((c) => c.estado === 'condicao' && causaT(c) === 'assassino_eliminado_sem_troca').length;
      if (aliado || semPar || interr) cats.push({ rot: interr ? '…trocada por outro aliado, vingada sem par ou interrompida' : '…trocada por outro aliado ou vingada sem par', n: aliado + semPar + interr, def: `${aliado} trocada(s) por outro aliado · ${semPar} vingada(s) sem par${interr ? ` · ${interr} interrompida(s): o assassino foi eliminado sem troca` : ''}: fora da conta` });
      cats.push({ rot: 'Condição de troca', n: av.length, def: 'é o denominador' });
      cats.push({ rot: 'Trocada por você', n: ok.length, def: 'a regra oficial atribui a troca a você, em até 5 s' });
      const longeTrocou = F.filter((c) => c.trocou && !['condicao', 'so_plano'].includes(c.estado)).length;
      // trocas oficiais suas fora da meta, em grupos exclusivos pela proveniência e pela causa estruturada:
      // versão antiga (aguardando reanálise) · condição indeterminada na leitura atual · condição comprovadamente ausente
      const legado = (c) => (c.proveniencia ? c.proveniencia === 'legado' : c.status === 'pendente' || (c.estado === 'so_plano' && c.dz === undefined));
      const INDET = new Set(['altura_ausente', 'marca_nao_lida', 'posicao_ausente', 'dado_atual_incompleto']);
      const grupo = (c) => (legado(c) ? 'legado' : c.status === 'inconc' || INDET.has(causaT(c)) ? 'indet' : 'fora');
      const fatoT = [...inc, ...F].filter((c) => c.trocou === true);
      const incTrocou = fatoT.filter((c) => grupo(c) === 'indet').length;
      if (incTrocou) cats.push({ rot: 'Troca oficial sua com condição indeterminada', n: incTrocou, def: 'a regra oficial atribui a troca a você, mas a condição não pôde ser comprovada (ordem, leitura ou dado ausente): vale no placar, fica fora desta conta' });
      const foraTrocou = fatoT.filter((c) => grupo(c) === 'fora').length;
      const pendTrocou = fatoT.filter((c) => grupo(c) === 'legado').length;
      cats.push({ rot: 'Trocas oficiais suas nesta amostra', n: ok.length + foraTrocou + incTrocou + pendTrocou, def: `${ok.length} na meta · ${foraTrocou} fora da condição · ${incTrocou} com condição indeterminada${pendTrocou ? ` · ${pendTrocou} em partida aguardando reanálise` : ''} (todas valem no placar)` });
      if (longeTrocou) cats.push({ rot: 'Trocou fora da condição', n: longeTrocou, def: 'trocou mesmo longe, em outro andar, com marca tardia ou sem marca: a troca vale no placar, não entra nesta conta e está nos casos abaixo' });
      if (pend.length) cats.push({ rot: 'Só proximidade no plano', n: pend.length, def: `${pl(new Set(pend.map((c) => c.partida)).size, 'partida')} aguardando reanálise: falta a altura e a marca do assassino pelo jogo, por isso ficam fora da conta` });
    }
    if (k === 'flash') {
      const fl = ok.map((c) => c.fl).filter(Boolean);
      const soma = (f) => fl.reduce((a, x) => a + (+x[f] > 0 ? 1 : 0), 0);
      const temEf = fl.some((x) => x.mortos_cegos != null); const semEf = fl.filter((x) => x.mortos_cegos == null).length;
      cats.push({ rot: 'Duelos com flash do time', n: ok.length });
      cats.push({ rot: '…a flash cegou inimigo (1 s ou mais)', n: soma('ini_cegos') });
      cats.push({ rot: '…inimigo ainda cego no contato', n: soma('contato_cego') });
      const comDado = fl.filter((x) => x.mortos_cegos != null);
      const pendP = new Set(ok.filter((c) => c.fl && c.fl.mortos_cegos == null).map((c) => c.partida)).size;
      const somaD = (f) => comDado.reduce((a, x) => a + (+x[f] > 0 ? 1 : 0), 0);
      const nota = semEf ? ` · ${pl(semEf, 'flash', 'flashes')} de ${pl(pendP, 'partida')} aguardando reanálise ficam fora desta conta (não contam como zero)` : '';
      cats.push({ rot: '…inimigo morto ainda cego', n: comDado.length ? `${somaD('mortos_cegos')} de ${comDado.length}` : 'dado indisponível', def: `contado só nas flashes que já têm o dado${nota}` });
      cats.push({ rot: '…assistência de flash oficial do jogo', n: comDado.length ? `${somaD('assist_oficial')} de ${comDado.length}` : 'dado indisponível', def: `marcada pelo próprio jogo na morte; não é a mesma coisa que cegar${nota}` });
    }
    const PA = dash.data('partidas'); const mapas = PA.status === 'ok' && PA.data ? [...new Set(PA.data.filter((p) => usa.some((c) => +c.partida === +p.partida)).map((p) => p.mapa))] : [];
    return {
      id: 'meta-' + k, definicao: DEF[k] || '',
      base: [['Partidas', `${pl(part(usa), 'partida')} (${usa === dep ? 'desde que a meta foi criada' : 'todas: ainda não há partida depois da meta'})`], ['Mapas', mapas.join(', ') || '—'],
        ['Lado', k === 'flash' ? 'só TR' : 'TR e CT'], ['Compra', 'todas'], ['Origem dos dados', 'suas demos analisadas neste PC']],
      referencia: `seu próprio histórico; meta de ${m.alvo}%`,
      num: ok.length, den: av.length, partidas: part(av),
      estado: !usa.length && !(fora || []).length ? 'indisponivel' : undefined,
      periodos: usa === dep && ant.length ? [{ rot: 'Antes da meta', ...per(ant) }, { rot: 'Desde a meta', ...per(dep) }] : [],
      categorias: cats, excluidos: Object.entries(motivos).map(([motivo, n]) => ({ motivo, n })),
      natureza: NATS[k] || ['calculo'], limites: lim,
      incompletos: [...inc.map((c) => ({ k: c.partida, r: c.r, t: +c.t + 3, rot: `${k === 'troca' && c.trocou ? '↺' : '?'} ${c.mapa} · partida ${c.partida} · R${c.r} · ${c.motivo || c.txt}${k === 'troca' && c.motivo && window.csTrocaFatosTxt(c) ? ` · ${window.csTrocaFatosTxt(c)}` : ''}` })),
        ...(k === 'troca' ? (fora || []).filter((c) => ['outro_nivel', 'sem_visao', 'tardia', 'condicao'].includes(c.estado) || c.status === 'pendente' || c.trocou || c.t_abate_seu_fora_recorte != null).map((c) => ({ k: c.partida, r: c.r, t: +c.t, rot: `${c.trocou ? '↺' : '·'} partida ${c.partida} · R${c.r} · ${c.colega}: ${c.motivo}${window.csTrocaFatosTxt(c) ? ` · ${window.csTrocaFatosTxt(c)}` : ''}` })) : [])],
      casos: usa.filter((c) => c.status !== 'inconc').map((c) => ({ k: c.partida, r: c.r, t: +c.t + 3, st: c.status, gid: c.fl ? c.fl.gid : null, rot: `${c.status === 'ok' ? '✓' : '✕'} ${c.mapa} · partida ${c.partida} · R${c.r} · ${c.txt}` })),
    };
  };

  // ---------- nota 0–100 ----------
  window.csEvNota = (x) => {
    const itens = x.pilares.flatMap((p) => p.itens.map((i) => ({ ...i, pilar: p.nome, peso: p.peso, np: p.itens.filter((j) => j.nota != null).length })));
    const ok = x.pilares.filter((p) => p.nota != null); const somaPeso = ok.reduce((a, p) => a + p.peso, 0) || 1;
    const efeito = itens.filter((i) => i.nota != null).map((i) => ({ ...i, ef: (i.nota - 50) * (i.peso / somaPeso) / i.np })).sort((a, b) => Math.abs(b.ef) - Math.abs(a.ef));
    const faltam = itens.filter((i) => i.nota == null), semPil = x.pilares.filter((p) => p.nota == null);
    return {
      id: 'nota-' + x.partida,
      definicao: 'Cada item compara você com uma referência: a média dos outros 9 jogadores da partida quando o número existe para todos, ou uma régua fixa quando só existe para você. Nota do item = 50 + 50 × (diferença ÷ folga), entre 0 e 100. Pilar = média dos itens com dado. Nota = média dos pilares com dado, com pesos Mira 30%, Posicionamento 25%, Decisões 25%, Utilitária 20%.',
      base: [['Partida', `${x.mapa || ''} · ${x.data || ''}`], ['Lado', 'TR e CT'], ['Compra', 'todas'], ['Origem dos dados', 'placar e eventos da demo; Coach do programa']],
      referencia: 'média dos outros 9 da mesma partida (lobby) ou régua fixa, conforme o item',
      num: itens.length - faltam.length, den: itens.length, partidas: 1, unidade: ['item com dado', 'itens com dado'],
      categorias: [], excluidos: [{ motivo: 'itens sem dado nesta partida (ficam fora da média, não contam como zero)', n: faltam.length }, { motivo: 'pilares sem nenhum item com dado (o peso deles é redistribuído)', n: semPil.length }],
      natureza: ['registro', 'calculo', 'regra'], limites: ['É uma estimativa do programa, não um número oficial.', 'Itens do Coach (chance perdida em erros) são interpretação por regra.'],
      extra: (d) => {
        const w = el('div', 'ev-sec'); w.append(el('div', 'ev-t', 'O que mais moveu a nota'));
        const ul = el('ul', 'ev-ul');
        for (const i of efeito.slice(0, 5)) ul.append(el('li', null, `${i.ef >= 0 ? '▲' : '▼'} ${i.nome} (${i.pilar}): ${fmt(i.v, 1)}${i.suf || ''} contra ${fmt(i.ref, 1)}${i.suf || ''} (${i.refn}) → item ${i.nota}, ${i.ef >= 0 ? '+' : ''}${fmt(i.ef, 1)} na nota`));
        w.append(ul);
        if (faltam.length) w.append(el('div', 'ai-dica', 'Sem dado: ' + faltam.map((i) => `${i.nome} (${i.pilar})`).join(', ') + '.'));
        if (semPil.length) w.append(el('div', 'ai-dica', 'Pilar sem oportunidade nesta partida: ' + semPil.map((p) => p.nome).join(', ') + '.'));
        d.append(w);
      },
    };
  };

  // ---------- reação e 1º dano ----------
  window.csEvReacao = (tipo, pp, ds) => {
    const f = (pp && pp.fora) || {};
    const dano = tipo === 'dano';
    const med = ds.filter((d) => (dano ? d.ttd != null && d.ttd >= 0 : d.reacao != null && d.reacao >= 0));
    return {
      id: 'reacao-' + tipo + '-' + (pp ? pp.partida : ''),
      definicao: dano ? 'Do instante estimado em que o inimigo ficou visível para você até o primeiro dano seu nele, no mesmo duelo. Valores acima de 4 s não contam. É separado do tempo até o primeiro tiro: errar o tiro aumenta este número.'
        : 'Tempo estimado do contato ao primeiro tiro: começa no instante estimado em que o inimigo ficou visível para você (linha de visão e campo de visão calculados a partir das posições e do olhar) e termina no seu primeiro tiro. Tiro antes de ver conta como "já atirando". Mais de 3 s depois de ver não é reação e fica fora.',
      base: [['Partida', pp ? `${pp.mapa} · ${pp.data}` : '—'], ['Lado', 'TR e CT'], ['Compra', 'todas'], ['Origem dos dados', 'posições, olhar e tiros gravados na demo']],
      referencia: 'seu próprio histórico (média das suas partidas)',
      num: med.length, den: ds.length, partidas: 1, unidade: ['duelo medido', 'duelos medidos'],
      estado: !ds.length ? 'indisponivel' : med.length ? 'ok' : 'zero_ocorr',
      categorias: [{ rot: dano ? 'Duelos com dano seu' : 'Duelos com tiro seu', n: med.length }, { rot: dano ? 'Sem dano' : 'Sem tiro', n: ds.length - med.length }],
      excluidos: [{ motivo: 'duelos sem o registro de quem via quem', n: f.sem_visao || 0 }, ...(dano ? [] : [{ motivo: 'primeiro tiro mais de 3 s depois de ver (outra troca)', n: f.depois_3s || 0 }])],
      natureza: ['calculo'], limites: ['A visibilidade é estimada (não existe na demo um evento "eu vi o inimigo").', 'Fumaça e flash entram na estimativa só quando o programa tem o dado da granada.'],
      casos: med.map((d) => ({ k: d.partida, r: d.r, t: d.t, st: 'ok', rot: `R${d.r} · ${d.adv} · ${dano ? fmt(d.ttd, 2) : fmt(d.reacao, 2)} s` })),
    };
  };
  window.csEvAbreCaso = abreCaso;
})();
