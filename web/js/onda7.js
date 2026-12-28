// onda 7: revisão guiada da partida
// "Revisar esta partida" (Resumo e Debrief) escolhe até 3 lances distintos da partida:
//   1) um padrão recorrente seu, 2) a decisão de maior impacto, 3) um acerto que vale repetir.
// Cada lance abre no replay alguns segundos antes, com o desfecho escondido (inimigos, killfeed, curva, comentários),
// faz uma pergunta, e depois mostra: o que foi observado, a interpretação do Coach e o que testar.
// No fim propõe uma meta mensurável com denominador. O progresso fica salvo por partida neste aparelho.
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const bool = (v) => String(v).toLowerCase() === 'true';
  const n1 = (v) => (+v).toFixed(1).replace('.', ',');
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const LS = 'cs-revisoes-v1', LS_META = 'cs-meta-v1';
  const carrega = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } };
  const ARMA = { ak47: 'AK-47', m4a1_silencer: 'M4A1-S', m4a1: 'M4A4', usp_silencer: 'USP-S', awp: 'AWP', glock: 'Glock-18', deagle: 'Desert Eagle', mac10: 'MAC-10', mp9: 'MP9', galilar: 'Galil AR', famas: 'FAMAS', ssg08: 'SSG 08', hkp2000: 'P2000', p250: 'P250', tec9: 'Tec-9', mp5sd: 'MP5-SD', elite: 'Dual Berettas' };

  // ---------- perguntas por tipo de lance ----------
  // rec = índice da opção que segue a regra do Coach; alt = outra opção que também pode ser boa; teste = o que experimentar
  const Q = {
    sozinho: { p: 'Você está perto de um duelo. Olhe no radar onde estão seus colegas vivos. O que você faz nos próximos segundos?',
      op: ['Sigo e pego o duelo agora', 'Espero um colega chegar a até ~15 m para poder trocar', 'Recuo e passo a informação para o time'], rec: 1, alt: 2,
      teste: 'Antes de abrir um ângulo, olhe o radar: se o colega mais perto estiver a mais de 15 m, espere ou jogue junto com ele.' },
    abertura: { p: 'Começo do round, ainda sem contato. Como você abre esse espaço?',
      op: ['Pego o duelo agora, sozinho', 'Peço utilitária ou espero o colega para trocar antes de aparecer', 'Seguro o ângulo e deixo o inimigo vir até mim'], rec: 1, alt: 2,
      teste: 'Nas aberturas, só apareça com flash do colega ou com alguém a poucos metros pronto para trocar.' },
    entrada: { p: 'Você vai entrar no bomb. O que entra antes de você?',
      op: ['Nada: entro rápido para ganhar tempo', 'Uma smoke ou flash na linha que me vê primeiro', 'Espero o time jogar a utilitária e entro junto'], rec: 1, alt: 2,
      teste: 'Escolha uma granada fixa para cada entrada que você usa e jogue antes de expor o corpo.' },
    bolso: { p: 'Você ainda tem granada no bolso e o duelo está perto. O que faz com ela?',
      op: ['Guardo para depois', 'Uso agora para ganhar o duelo ou atrasar o inimigo'], rec: 1,
      teste: 'Se o contato está a segundos, use a granada que tiver: granada guardada não vale nada depois que você morre.' },
    flash_aliado: { p: 'Você vai soltar uma flash. O que confere antes?',
      op: ['Só jogo: o time se vira', 'Aviso no rádio e jogo por cima ou atrás de onde o time olha', 'Seguro a flash para outro momento'], rec: 1,
      teste: 'Avise "flash" antes de soltar e prefira pop-flash por cima da parede.' },
    he: { p: 'Você tem uma granada de dano. Quando ela rende mais?', op: ['Jogo em qualquer lugar para gastar', 'Jogo onde há informação de inimigo ou antes da execução'], rec: 1,
      teste: 'Guarde a HE para quando o time tiver informação de onde o inimigo está.' },
    fogo: { p: 'Você tem molotov/incendiária. Qual o melhor uso aqui?', op: ['Jogo onde o time vai passar', 'Jogo para tirar o defensor do lugar ou cortar o caminho dele'], rec: 1,
      teste: 'Use o fogo para tirar alguém de uma posição fixa, longe do caminho do seu time.' },
    sem_reagir: { p: 'Um inimigo pode aparecer em segundos. Onde deveria estar sua mira?',
      op: ['Onde estou andando, olhando o chão', 'Na altura da cabeça, no canto por onde ele pode surgir', 'Em outro ângulo que também preciso cobrir'], rec: 1, alt: 2,
      teste: 'Ande com a mira na altura da cabeça, já no canto mais provável; se há dois ângulos, peça cobertura de um.' },
    reagiu_depois: { p: 'Você vai trocar tiros. O que aumenta sua chance de acertar primeiro?',
      op: ['Abro o ângulo correndo', 'Pré-miro o ângulo e dou o primeiro tiro parado', 'Espero ele aparecer e reajo'], rec: 1,
      teste: 'Pré-mire o ponto onde a cabeça vai surgir e dê o primeiro tiro parado (counter-strafe).' },
    andando: { p: 'O duelo vai começar. Como você atira?', op: ['Atiro enquanto me movo', 'Paro (counter-strafe) e atiro', 'Recuo e reposiciono'], rec: 1, alt: 2,
      teste: 'Solte a tecla e toque o lado oposto antes do primeiro tiro.' },
    errou: { p: 'Você vai atirar primeiro. Como garantir o abate?', op: ['Spray longo até acertar', 'Rajadas curtas na cabeça; se errar, saio do ângulo'], rec: 1,
      teste: 'Rajadas de 2–3 balas na cabeça; se as primeiras errarem, saia e volte em outro tempo.' },
    troca_justa: { p: 'Duelo equilibrado à frente. Como ganhar vantagem antes de aparecer?',
      op: ['Duelo já, no mesmo ângulo', 'Uso utilitária ou jogo com um colega pronto para trocar', 'Mudo de ângulo para pegar ele de lado'], rec: 1, alt: 2,
      teste: 'Antes de um duelo parelho, crie uma vantagem: flash, colega para trocar ou ângulo diferente.' },
    de_costas: { p: 'Sua posição tem mais de um ângulo aberto. O que você faz?', op: ['Fico olhando um lado só', 'Troco para uma posição que cubra um ângulo por vez ou peço cobertura'], rec: 1,
      teste: 'Evite posições com dois ângulos abertos; se precisar ficar, combine quem cobre o outro lado.' },
    cego: { p: 'Uma flash inimiga vai estourar perto de você. O que fazer?', op: ['Continuo olhando para o ângulo', 'Viro de costas ou me escondo antes de estourar'], rec: 1,
      teste: 'Ao ouvir a flash, vire de costas ou saia da linha antes de ela estourar.' },
    recarregando: { p: 'Você precisa recarregar. Onde?', op: ['Ali mesmo, exposto', 'Atrás de cobertura, longe do ângulo'], rec: 1, teste: 'Recarregue só atrás de cobertura.' },
    // acertos: mais de uma resposta pode ser boa; a pergunta é para você perceber o que funcionou
    troca: { p: 'Seu colega vai cair na entrada. Pela sua posição, você conseguiria tentar a troca a tempo?',
      op: ['Sim: estou perto e com visão do ângulo', 'Não: estou longe demais', 'Melhor esperar a utilitária do time'], rec: 0,
      teste: 'Repita a distância de troca: perto o bastante para ver quem matou seu colega, sem ficar colado na mesma linha de tiro.' },
    kill: { p: 'Você vai ganhar um duelo importante. O que nesta situação te favorece?',
      op: ['Mira já posicionada e ângulo seguro', 'Colega perto para trocar', 'Utilitária do time ativa'], rec: null,
      teste: 'Repare no que deu a vantagem neste duelo e procure recriar essa condição antes dos próximos.' },
    padrao_ok: { p: 'Este lance deu certo. O que você acha que fez a diferença?', op: ['Posição e mira', 'Apoio do time', 'Uso de utilitária'], rec: null,
      teste: 'Repita a mesma preparação na próxima situação parecida.' },
  };
  const qDe = (it) => Q[it.cat] || (it.tipo === 'ok' ? (it.cat === 'troca' ? Q.troca : it.cat === 'kill' ? Q.kill : Q.padrao_ok) : Q.troca_justa);

  // ---------- escolha dos lances ----------
  const NOMES = {
    sozinho: 'Morreu longe do time, sem troca', abertura: 'Perdeu o duelo de abertura', entrada: 'Entrou sem utilitária', bolso: 'Morreu com granada no bolso',
    flash_aliado: 'Flash que cegou o time', he: 'HE sem dano', fogo: 'Molotov mal usado', troca_justa: 'Duelo disputado', reagiu_depois: 'Ele acertou primeiro',
    errou: 'Atirou primeiro e errou', sem_reagir: 'Não chegou a atirar', andando: 'Atirou andando', de_costas: 'Pego de lado ou pelas costas', cego: 'Estava cego', recarregando: 'Recarregando',
  };
  function pool(k) {
    const M = dash.data('all_momentos'), C = dash.data('custo_mortes');
    if (M.status !== 'ok' || C.status !== 'ok') return null;
    const out = [];
    for (const m of M.data) {
      if (String(m.partida) !== String(k) || m.tipo === 'neutro') continue;
      const d = m.delta === '' || m.delta == null || isNaN(+m.delta) ? null : +m.delta;
      out.push({ fonte: 'M', tipo: m.tipo, cat: m.cat, r: +m.r, t: +m.t, custo: d == null ? 0 : (m.tipo === 'erro' ? -d : d), delta: d, titulo: m.titulo, texto: m.texto, corrigir: m.corrigir });
    }
    for (const c of C.data) {
      if (String(c.partida) !== String(k)) continue;
      out.push({ fonte: 'C', tipo: 'erro', cat: c.causa, r: +c.round, t: +c.t, custo: +c.custo, delta: -c.custo, titulo: NOMES[c.causa] || c.causa, texto: c.texto, corrigir: c.dica,
        antes: c.antes === '' ? null : +c.antes, depois: c.depois === '' ? null : +c.depois, quem: c.assassino, arma: c.arma, sozinho: bool(c.sozinho), trocado: bool(c.trocado), troca_estado: c.troca_estado, troca_autoria: c.troca_autoria, lugar: c.lugar });
    }
    // descarta tempos fora do round (dado suspeito)
    return out.filter((x) => x.t >= 0 && x.t <= 160);
  }
  const mesmoLance = (a, b) => a.r === b.r && Math.abs(a.t - b.t) < 3;
  function historico() {
    const M = dash.data('all_momentos'), C = dash.data('custo_mortes');
    const h = new Map();
    for (const m of M.data) if (m.tipo === 'erro') h.set('M|' + m.cat, (h.get('M|' + m.cat) || 0) + 1);
    for (const c of C.data) h.set('C|' + c.causa, (h.get('C|' + c.causa) || 0) + 1);
    return h;
  }
  function seleciona(k) {
    const P = pool(k); if (!P) return null;
    const H = historico();
    const erros = P.filter((x) => x.tipo === 'erro');
    const itens = [];
    // 1) padrão recorrente: a categoria sua que mais se repete no histórico e aparece nesta partida
    const porCat = new Map();
    for (const x of erros) { const key = x.fonte + '|' + x.cat; if (!porCat.has(key)) porCat.set(key, []); porCat.get(key).push(x); }
    const cats = [...porCat.entries()].map(([key, xs]) => ({ key, xs, hist: H.get(key) || 0 })).filter((c) => c.hist >= 3)
      .sort((a, b) => b.hist - a.hist || b.xs.length - a.xs.length);
    if (cats.length) {
      const c = cats[0]; const x = [...c.xs].sort((a, b) => b.custo - a.custo)[0];
      itens.push({ ...x, papel: 'padrao', hist: c.hist, nesta: c.xs.length });
    }
    // 2) decisão de impacto: o erro que mais derrubou a chance, sem repetir o lance anterior
    const imp = erros.filter((x) => !itens.some((y) => mesmoLance(x, y))).sort((a, b) => b.custo - a.custo)[0];
    if (imp && imp.custo > 0) itens.push({ ...imp, papel: 'impacto' });
    // 3) acerto que vale repetir
    const oks = P.filter((x) => x.tipo === 'ok' && !itens.some((y) => mesmoLance(x, y)));
    const ok = [...oks].sort((a, b) => b.custo - a.custo)[0];
    if (ok) itens.push({ ...ok, papel: 'acerto' });
    return itens.map((x) => ({ papel: x.papel, fonte: x.fonte, tipo: x.tipo, cat: x.cat, r: x.r, t: +(+x.t).toFixed(2), custo: x.custo, delta: x.delta, titulo: x.titulo, texto: x.texto,
      corrigir: x.corrigir, antes: x.antes ?? null, depois: x.depois ?? null, quem: x.quem || '', arma: x.arma || '', sozinho: x.sozinho, trocado: x.trocado, troca_estado: x.troca_estado, troca_autoria: x.troca_autoria, lugar: x.lugar || '', hist: x.hist || 0, nesta: x.nesta || 0 }));
  }
  const PAPEL = { padrao: 'Padrão recorrente', impacto: 'Decisão de maior impacto', acerto: 'Acerto que vale repetir' };

  // ---------- meta mensurável, com o dado que o painel realmente tem ----------
  function meta(k, item) {
    const MC = dash.data('mortes_causa'), P = dash.data('partidas'), M = dash.data('all_momentos');
    if (!item || MC.status !== 'ok' || P.status !== 'ok') return null;
    const ate = (x) => +x.partida <= +k;
    const pct = (a, b) => (b ? Math.round(100 * a / b) : null);
    const cat = item.cat;
    if (cat === 'sozinho') {
      const ms = MC.data.filter((m) => ate(m) && (window.csTroca ? window.csTroca.conhecida(m) : true)), n = ms.filter((m) => bool(m.sozinho) && (window.csTroca ? window.csTroca.semTroca(m) : !bool(m.trocado))).length;
      const esta = MC.data.filter((m) => String(m.partida) === String(k) && (window.csTroca ? window.csTroca.conhecida(m) : true)); const ne = esta.filter((m) => bool(m.sozinho) && (window.csTroca ? window.csTroca.semTroca(m) : !bool(m.trocado))).length;
      return { cat: 'sozinho', texto: 'Nas próximas 5 partidas, acompanhar quantas das suas mortes aconteceram com o colega vivo mais perto a mais de 15 m e sem troca.',
        def: 'mortes longe do time e sem troca ÷ suas mortes com a troca conhecida (vingada sem par, desconhecida e não se aplica ficam fora)', base: pct(n, ms.length), num: n, den: ms.length, nesta: `${ne} de ${esta.length} nesta partida`, menor: true };
    }
    if (cat === 'abertura') {
      const ps = P.data.filter(ate); const kk = ps.reduce((s, p) => s + +p.entry_k, 0), dd = ps.reduce((s, p) => s + +p.entry_d, 0);
      const e = P.data.find((p) => String(p.partida) === String(k));
      return { cat: 'abertura', texto: 'Nas próximas 5 partidas, acompanhar quantos duelos de abertura você vence entre os que pega.',
        def: 'aberturas vencidas ÷ aberturas em que você participou', base: pct(kk, kk + dd), num: kk, den: kk + dd, nesta: e ? `${e.entry_k} de ${+e.entry_k + +e.entry_d} nesta partida` : '', menor: false };
    }
    if (item.fonte === 'C') {
      const ms = MC.data.filter(ate), n = ms.filter((m) => m.causa === cat).length;
      const esta = MC.data.filter((m) => String(m.partida) === String(k)); const ne = esta.filter((m) => m.causa === cat).length;
      return { cat, texto: `Nas próximas 5 partidas, acompanhar quantas das suas mortes foram por "${(NOMES[cat] || cat).toLowerCase()}".`,
        def: `mortes com essa causa ÷ suas mortes`, base: pct(n, ms.length), num: n, den: ms.length, nesta: `${ne} de ${esta.length} nesta partida`, menor: true };
    }
    // erros de decisão contados por round jogado
    const ps = P.data.filter(ate); const rounds = ps.reduce((s, p) => s + +p.rounds, 0);
    const n = M.status === 'ok' ? M.data.filter((m) => ate(m) && m.tipo === 'erro' && m.cat === cat).length : 0;
    return { cat, texto: `Nas próximas 5 partidas, acompanhar quantas vezes acontece "${(NOMES[cat] || cat).toLowerCase()}".`,
      def: `lances desse tipo ÷ rounds jogados`, base: rounds ? +(100 * n / rounds).toFixed(1) : null, num: n, den: rounds, nesta: '', menor: true, porRound: true };
  }

  // ---------- estado ----------
  const rv = { k: null, itens: [], i: 0, fase: null, resp: {}, carta: null, barra: null, pend: false };
  window.csRev = rv;
  const banco = () => carrega(LS, {});
  function guarda() {
    const b = banco();
    b[rv.k] = { itens: rv.itens, i: rv.i, resp: rv.resp, fim: rv.fase === 'fim', at: Date.now() };
    salva(LS, b);
  }
  function iniciar(k, recomecar) {
    const b = banco()[k];
    rv.k = String(k);
    if (b && b.itens && b.itens.length && !recomecar) {
      rv.itens = b.itens; rv.resp = b.resp || {};
      const falta = b.itens.findIndex((x, i) => rv.resp[i] == null);  // retoma no primeiro lance ainda sem resposta
      rv.i = falta >= 0 ? falta : b.itens.length;
    }
    else { const s = seleciona(k); if (!s) return false; rv.itens = s; rv.i = 0; rv.resp = {}; }
    if (!rv.itens.length) { rv.k = null; return false; }
    rv.fase = rv.i >= rv.itens.length ? 'meta' : (rv.resp[rv.i] != null ? 'resposta' : 'pergunta');
    guarda();
    window.abMostrar('replay');
    abrir();
    return true;
  }
  function abrir() {
    const it = rv.itens[rv.i];
    removeCarta();
    mostraBarra();
    if (!it) { mostraMeta(); return; }
    rv.pend = true;
    if (window.rpIrPara) window.rpIrPara(it.r, +Math.max(0, it.t - 5).toFixed(2), +rv.k, true);
  }
  function encerrar() { guarda(); rv.k = null; rv.fase = null; removeCarta(); mostraBarra(); desoculta(); redesenha(); }
  const redesenha = () => { try { dash.draw('rv-resumo'); dash.draw('rv-debrief'); } catch (e) { /* */ } };
  function removeCarta() { if (rv.carta) { rv.carta.remove(); rv.carta = null; } }

  // ---------- barra da revisão no topo do replay ----------
  function mostraBarra() {
    const sec = document.getElementById('replay'); if (!sec) return;
    if (!rv.barra) { rv.barra = el('div', 'rp7-barra'); rv.barra.setAttribute('role', 'region'); rv.barra.setAttribute('aria-label', 'Revisão da partida'); const h2 = sec.querySelector('h2'); (h2 || sec).after(rv.barra); }
    const b = rv.barra; b.hidden = !rv.k; if (!rv.k) return;
    b.replaceChildren();
    const P = dash.data('partidas'); const p = P.status === 'ok' ? P.data.find((x) => String(x.partida) === rv.k) : null;
    const tt = el('div', 'rp7-bt'); tt.append(el('span', 'rp5-escopo', 'Revisão guiada'), el('b', null, `Partida #${rv.k}${p ? ' · ' + p.mapa + ' · ' + p.placar : ''}`));
    b.append(tt);
    const passos = el('ol', 'rp7-passos');
    rv.itens.forEach((it, i) => {
      const li = el('li', (i === rv.i ? 'on' : '') + (rv.resp[i] != null ? ' feito' : ''));
      const bt = el('button', null, `${i + 1}. ${PAPEL[it.papel]} · R${it.r}`);
      bt.onclick = () => { rv.i = i; rv.fase = rv.resp[i] != null ? 'resposta' : 'pergunta'; guarda(); abrir(); };
      li.append(bt); passos.append(li);
    });
    const lm = el('li', rv.i >= rv.itens.length ? 'on' : ''); const bm = el('button', null, `${rv.itens.length + 1}. Meta`);
    bm.onclick = () => { rv.i = rv.itens.length; rv.fase = 'meta'; guarda(); abrir(); }; lm.append(bm); passos.append(lm);
    b.append(passos);
    const enc = el('button', 'rp2-btn', 'Encerrar por agora'); enc.title = 'O progresso fica salvo; dá para retomar pelo Resumo ou pelo Debrief'; enc.onclick = encerrar;
    b.append(enc);
  }

  // ---------- contexto do lance, a partir do replay ----------
  function estadoEm(arr, T) { if (!arr || !arr.length) return null; let a = null; for (const f of arr) { if (+f[0] <= T) a = f; else break; } return a || arr[0]; }
  function contexto(st, o, T) {
    const eu = [...st.names].find(([, n]) => n.eu); const euId = eu ? eu[0] : null;
    const me = euId != null ? estadoEm(o.players.get(euId), T) : null;
    const meuTm = me ? me[5] : null;
    let nos = 0, eles = 0, perto = null;
    for (const [p, arr] of o.players) {
      const f = estadoEm(arr, T); if (!f || f[4] <= 0) continue;
      if (f[5] === meuTm) { nos++; if (p !== euId && me) { const d = Math.hypot(f[1] - me[1], f[2] - me[2]) * (st.escala || 5) * 0.0254; if (!perto || d < perto.d) perto = { d, nome: (st.names.get(p) || {}).nome }; } } else eles++;
    }
    let inv = '', din = null;
    const es = (st.D.replay_estado && st.D.replay_estado.data) || [];
    for (const e of es) if (+e.r === +st.r && +e.p === euId && +e.t <= T) { inv = e.inv; din = e.din; }
    const P = dash.data('partidas'); const p = P.status === 'ok' ? P.data.find((x) => String(x.partida) === String(st.k)) : null;
    return { meuTm, nos, eles, vida: me ? me[4] : null, perto, inv: String(inv || '').split('|').filter(Boolean), din, mapa: p ? p.mapa : '', lado: meuTm === 3 ? 'CT' : meuTm === 2 ? 'TR' : '' };
  }

  // ---------- cartão no painel do Coach ----------
  function abreCoach(st) { if (st.root.classList.contains('sem-coach')) { const bt = st.root.querySelector('.rp2-coach-bt'); if (bt) bt.click(); } }
  function poeCarta(st, c) {
    removeCarta(); rv.carta = c;
    abreCoach(st);
    const alvo = st.coachEl || st.mapBox; const lista = alvo.querySelector('.rp2-cl');
    if (lista) lista.before(c); else alvo.prepend(c);
  }
  function cartaPergunta(st, o) {
    const it = rv.itens[rv.i]; const q = qDe(it);
    const cx = contexto(st, o, Math.max(0, it.t - 5));
    const c = el('div', 'rp7-carta'); c.setAttribute('role', 'region'); c.setAttribute('aria-label', 'Pergunta da revisão');
    c.append(el('div', 'rp7-ti', `Lance ${rv.i + 1} de ${rv.itens.length} · ${PAPEL[it.papel]}`));
    const chips = el('div', 'rp7-chips');
    const chip = (t) => chips.append(el('span', 'qz-chip', t));
    chip(`${cx.mapa} · round ${it.r}`); if (cx.lado) chip(`você no ${cx.lado}`);
    chip(`${mmss(115 - it.t)} no relógio`); chip(`vivos: ${cx.nos} × ${cx.eles}`);
    if (cx.vida != null) chip(`sua vida: ${cx.vida}`);
    const GR = { 'Smoke Grenade': 'smoke', Flashbang: 'flash', 'High Explosive Grenade': 'HE', Molotov: 'molotov', 'Incendiary Grenade': 'incendiária', 'Decoy Grenade': 'decoy' };
    const eq = cx.inv.filter((s) => !/knife|faca|bayonet|karambit|daggers|c4/i.test(s)).map((s) => GR[s] || s);
    if (eq.length) chip(eq.join(', '));
    if (cx.din != null && cx.din !== '') chip(`$${cx.din}`);
    c.append(chips);
    if (it.papel === 'padrao') c.append(el('div', 'rp7-s', `Este tipo de lance aparece ${it.hist} vezes no seu histórico (${it.nesta} nesta partida).`));
    c.append(el('div', 'rp7-q', q.p));
    const ops = el('div', 'rp7-ops');
    q.op.forEach((t, i) => { const b = el('button', 'qz-op', t); b.onclick = () => { rv.resp[rv.i] = i; rv.fase = 'resposta'; guarda(); desoculta(); poeCarta(st, cartaResposta(st)); mostraBarra(); }; ops.append(b); });
    c.append(ops);
    const bts = el('div', 'qz-bts');
    const antes = el('button', 'db-mc-ver', '▶ Ver os 5 s antes'); antes.onclick = () => { st.t = Math.max(0, it.t - 5); st.setPlay(true); };
    bts.append(antes); c.append(bts);
    c.append(el('div', 'rp7-lim', 'Até você responder, os inimigos, o killfeed, a curva de chance e os comentários ficam ocultos e o replay para antes do lance. A demo mostra todos os jogadores, mas não dá para saber com segurança quem você estava vendo, então a visão aqui é conservadora.'));
    return c;
  }
  function cartaResposta(st) {
    const it = rv.itens[rv.i]; const q = qDe(it); const r = rv.resp[rv.i];
    const c = el('div', 'rp7-carta resp');
    c.append(el('div', 'rp7-ti', `Lance ${rv.i + 1} de ${rv.itens.length} · ${PAPEL[it.papel]}`));
    const linha = (rot, txt, cls) => { const d = el('div', 'rp7-p ' + (cls || '')); d.append(el('b', null, rot), document.createTextNode(' ' + txt)); c.append(d); };
    if (r != null) {
      const rec = q.rec;
      const sua = q.op[r];
      if (rec == null) linha('Sua leitura:', sua + '. Aqui não há resposta única: compare com o que aconteceu.');
      else if (r === rec) linha('Sua escolha:', sua + ' (é o que a regra do Coach recomenda).', 'ok');
      else if (q.alt === r) linha('Sua escolha:', `${sua}. Também pode ser boa; a regra do Coach recomenda "${q.op[rec]}".`, 'neutro');
      else linha('Sua escolha:', `${sua}. A regra do Coach recomenda "${q.op[rec]}".`, 'erro');
    }
    // 1) o que foi observado
    const fatos = [it.texto];
    if (it.antes != null && it.depois != null) fatos.push(`Chance do seu time: ${n1(it.antes)}% → ${n1(it.depois)}%.`);
    else if (it.delta != null && it.delta !== 0 && !/chance/i.test(it.texto || '')) fatos.push(`Variação estimada da chance: ${it.delta > 0 ? '+' : '−'}${n1(Math.abs(it.delta))} p.p.`);
    if (it.quem) fatos.push(`Quem te matou: ${it.quem}${it.arma ? ' (' + (ARMA[it.arma] || it.arma) + ')' : ''}.`);
    if (it.fonte === 'C') { const tc = window.csTroca && it.troca_estado !== undefined ? window.csTroca.textoCausa(it) : null; fatos.push(tc ? tc.charAt(0).toUpperCase() + tc.slice(1) + '.' : it.trocado ? 'Sua morte foi trocada.' : it.sozinho ? 'Não havia colega perto para trocar.' : 'Havia colega perto, mas não trocou.'); }
    linha('1. O que aconteceu:', fatos.join(' '));
    // 2) interpretação do Coach
    const interp = it.tipo === 'ok'
      ? `O Coach marca isto como acerto${it.delta ? ` porque a chance do time subiu ${n1(Math.abs(it.delta))} p.p.` : ''}. Resultado bom não prova que foi a única boa decisão, mas mostra algo que funcionou.`
      : `${it.corrigir || 'O Coach marca isto como erro de decisão.'} É uma interpretação pela regra do Coach: o resultado pode ter outras causas que a demo não mostra.`;
    linha('2. Interpretação do Coach:', interp);
    // 3) o que testar
    linha('3. O que testar em situação parecida:', q.teste);
    const bts = el('div', 'qz-bts');
    const lento = el('button', 'db-mc-ver', '🐢 Rever em câmera lenta');
    lento.onclick = () => { if (st.selV) { st.selV.value = '0.25'; st.selV.dispatchEvent(new Event('change')); } st.t = Math.max(0, it.t - 4); st.setPlay(true); };
    const ver = el('button', 'db-mc-ver', '▶ Ver o lance');
    ver.onclick = () => { if (st.selV) { st.selV.value = '1'; st.selV.dispatchEvent(new Event('change')); } st.t = Math.max(0, it.t - 3); st.setPlay(true); };
    const seg = el('button', 'qz-next', rv.i + 1 < rv.itens.length ? 'Seguir para o próximo lance →' : 'Seguir para a meta →');
    seg.onclick = () => { if (st.selV) { st.selV.value = '1'; st.selV.dispatchEvent(new Event('change')); } rv.i++; rv.fase = rv.i < rv.itens.length ? (rv.resp[rv.i] != null ? 'resposta' : 'pergunta') : 'meta'; guarda(); abrir(); };
    bts.append(lento, ver, seg); c.append(bts);
    return c;
  }
  function mostraMeta() {
    const st = window.rpSt;
    const base = rv.itens.find((x) => x.papel === 'padrao') || rv.itens.find((x) => x.tipo === 'erro');
    const m = meta(rv.k, base);
    const c = el('div', 'rp7-carta meta');
    c.append(el('div', 'rp7-ti', 'Sua meta para as próximas partidas'));
    if (!m) c.append(el('div', 'rp7-p', 'Nesta partida não há um erro com dados suficientes para montar uma meta. Revise outra partida.'));
    else {
      c.append(el('div', 'rp7-q', m.texto));
      c.append(el('div', 'rp7-p', `Como é medido: ${m.def}.`));
      const baseTxt = m.porRound ? `${m.num} em ${m.den} rounds (${n1(m.base)} por 100 rounds)` : `${m.num} de ${m.den} (${m.base}%)`;
      c.append(el('div', 'rp7-p', `Linha de base, partidas até a #${rv.k}: ${baseTxt}${m.nesta ? ' · ' + m.nesta : ''}. ${m.menor ? 'Quanto menor, melhor.' : 'Quanto maior, melhor.'}`));
      const atual = carrega(LS_META, null);
      const bts = el('div', 'qz-bts');
      const usar = el('button', 'qz-next', atual && atual.cat === m.cat && String(atual.desde) === rv.k ? 'Meta salva ✓' : 'Usar esta meta');
      usar.onclick = () => { salva(LS_META, { ...m, desde: rv.k, at: Date.now() }); usar.textContent = 'Meta salva ✓'; redesenha(); };
      bts.append(usar);
      if (atual && !(atual.cat === m.cat && String(atual.desde) === rv.k)) c.append(el('div', 'rp7-s', `Isso substitui a meta atual ("${atual.texto}").`));
      c.append(bts);
    }
    const fim = el('button', 'rp2-btn', 'Concluir revisão');
    fim.onclick = () => { rv.fase = 'fim'; guarda(); rv.k = null; removeCarta(); mostraBarra(); redesenha(); window.abMostrar('resumo'); };
    c.append(fim);
    if (st) poeCarta(st, c); else { rv.carta = c; const sec = document.getElementById('replay'); if (sec) sec.prepend(c); }
  }

  // ---------- esconder o desfecho enquanto a pergunta está aberta ----------
  let oculto = null;
  function oculta(st, meuTm) {
    st.root.classList.add('rp7-oculto');
    st.root.classList.toggle('rp7-ct', meuTm === 3); st.root.classList.toggle('rp7-tr', meuTm === 2);
    st.gPl.selectAll('g.pl').style('display', (d) => (d && d.tm !== meuTm ? 'none' : null));
    for (const g of [st.gShot, st.gDmg]) if (g) g.style('display', 'none');
    oculto = st;
  }
  function desoculta() {
    const st = oculto || window.rpSt; if (!st || !st.root) return;
    st.root.classList.remove('rp7-oculto', 'rp7-ct', 'rp7-tr');
    if (st.gPl) st.gPl.selectAll('g.pl').style('display', null);
    for (const g of [st.gShot, st.gDmg]) if (g) g.style('display', null);
    oculto = null;
  }

  const anterior = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (anterior) anterior(st, o, T);
    try {
      if (!rv.k || !st || !st.D) { if (oculto) desoculta(); return; }
      const it = rv.itens[rv.i];
      const noLance = it && String(st.k) === rv.k && +st.r === it.r;
      if (!noLance) { if (oculto) desoculta(); if (rv.carta && rv.fase !== 'meta') rv.carta.hidden = true; return; }
      if (rv.carta) rv.carta.hidden = false;
      if (rv.fase === 'pergunta') {
        // a pausa automática antes da morte não entra no meio da pergunta
        if (st.x3 && st.x3.card) { st.x3.card.remove(); st.x3.card = null; }
        const cx = contexto(st, o, T); oculta(st, cx.meuTm);
        if (T > it.t - 0.3) { st.t = Math.max(0, it.t - 0.3); if (st.play) st.setPlay(false); }
        if (rv.pend || !rv.carta) { rv.pend = false; poeCarta(st, cartaPergunta(st, o)); }
      } else if (rv.fase === 'resposta') {
        if (oculto) desoculta();
        if (rv.pend || !rv.carta) { rv.pend = false; poeCarta(st, cartaResposta(st)); }
      }
    } catch (e) { /* o replay segue */ }
  };

  // ---------- botões "Revisar esta partida" no Resumo e no Debrief ----------
  function cartao(box, k, comResumo) {
    box.replaceChildren();
    const P = dash.data('partidas');
    if (P.status !== 'ok' || !k) { box.textContent = P.status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    const p = P.data.find((x) => String(x.partida) === String(k));
    const b = banco()[k];
    const wrap = el('div', 'rp7-res');
    if (comResumo && p) {
      const t = el('div', 'rp7-rt');
      t.append(el('span', 'rp5-escopo', 'Última partida'), el('b', null, `#${p.partida} · ${p.mapa} · ${p.placar} · ${p.resultado}${p.data ? ' · ' + p.data : ''}`));
      t.append(el('div', 'rp7-s', `K/D ${(+p.kd).toFixed(2).replace('.', ',')} · ADR ${(+p.adr).toFixed(1).replace('.', ',')} · ${p.kills} kills em ${p.rounds} rounds`));
      wrap.append(t);
    }
    const bts = el('div', 'qz-bts');
    const feitos = b && b.resp ? Object.keys(b.resp).length : 0;
    const principal = el('button', 'qz-next');
    if (b && b.fim) principal.textContent = '✓ Revisão concluída · rever';
    else if (b && b.itens && (feitos || b.i)) principal.textContent = `Retomar revisão (${Math.min(feitos + 1, b.itens.length)} de ${b.itens.length})`;
    else principal.textContent = 'Revisar esta partida';
    principal.onclick = () => { if (!iniciar(k, !!(b && b.fim))) principal.textContent = 'Sem lances com dados suficientes nesta partida'; };
    bts.append(principal);
    if (b && !b.fim && b.itens) { const rc = el('button', 'rvoltar', 'recomeçar'); rc.onclick = () => iniciar(k, true); bts.append(rc); }
    wrap.append(bts);
    const s = seleciona(k);
    if (s) wrap.append(el('div', 'rp7-s', s.length ? `${s.length} lance${s.length > 1 ? 's' : ''}: ${s.map((x) => PAPEL[x.papel].toLowerCase()).join(', ')}. Leva poucos minutos.` : 'Nenhum lance com dados suficientes nesta partida.'));
    const m = carrega(LS_META, null);
    if (m) wrap.append(el('div', 'rp7-meta', `Meta ativa (desde a #${m.desde}): ${m.texto} Linha de base: ${m.porRound ? n1(m.base) + ' por 100 rounds' : m.base + '%'} (${m.num} de ${m.den}).`));
    box.append(wrap);
  }
  dash.draw('rv-resumo', (box) => {
    const P = dash.data('partidas'); if (P.status !== 'ok') { box.textContent = '—'; return; }
    const ult = P.data.reduce((a, b) => (+b.partida > +a.partida ? b : a), P.data[0]);
    cartao(box, ult ? String(ult.partida) : null, true);
  });
  dash.draw('rv-debrief', (box) => cartao(box, window.csAba ? String(window.csAba.partida) : null, false));
  const sel = document.querySelector('[data-draw="ab-sel"]');
  if (sel) sel.addEventListener('change', () => setTimeout(() => dash.draw('rv-debrief'), 0));
  document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.para === 'resumo') dash.draw('rv-resumo'); if (b.dataset.para === 'debrief') dash.draw('rv-debrief'); }));
})();
