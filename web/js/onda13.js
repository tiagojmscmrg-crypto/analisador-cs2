// onda 13: base confiável e "Treinar decisões"
// - relógio único (round, pós-plant e depois do fim do round) para replay e listas
// - replay: voltar ao evento aberto e repetir um trecho curto em loop
// - Treinar decisões: ~3 momentos por partida escolhidos por regra; o replay toca alguns segundos e para antes
//   da escolha, escondendo o que você não sabia; você responde com suas palavras, recebe o comentário (só com o
//   que havia até a pausa) e depois revela a jogada; pode registrar call do time, nota, discordância e salvar
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const num = (v) => (v === '' || v == null || (typeof v === 'number' && isNaN(v)) ? null : +v);
  const n1 = (v, d = 1) => (v == null || v === '' || isNaN(v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const n0 = (v) => (v == null || v === '' || isNaN(v) ? '—' : String(Math.round(+v)));
  const din = (v) => (v == null || v === '' || isNaN(v) ? '—' : '$ ' + Math.round(+v).toLocaleString('pt-BR'));
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const bool = (v) => String(v).toLowerCase() === 'true';
  const carrega = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const tabela = (n) => { const d = dash.data(n); return d && d.status === 'ok' ? d.data : null; };
  const partida = () => String((window.csAba && window.csAba.partida) || '');

  // ================= relógio =================
  // fase 'round' (1:55 descendo), 'pos-plant' (40 s da C4) e 'pos-fim' (segundos depois do fim oficial do round)
  window.csRelogio = (k, r, t) => {
    const RD = tabela('rounds_deb');
    const x = RD && RD.find((q) => String(q.partida) === String(k) && +q.r === +r);
    const plant = x ? num(x.plant) : null, fim = x ? num(x.t_fim) : null;
    if (fim != null && t > fim + 0.05) return { fase: 'pos-fim', txt: `${n1(t - fim)} s depois do fim do round`, curto: `+${n1(t - fim)}s` };
    if (plant != null && t >= plant) { const s = Math.max(0, 40 - (t - plant)); return { fase: 'pos-plant', txt: `C4 plantada, ${n1(s)} s para explodir`, curto: `C4 ${mmss(s)}` }; }
    return { fase: 'round', txt: `${mmss(115 - t)} no relógio`, curto: mmss(115 - t) };
  };

  // ================= replay: voltar ao evento e trecho em loop =================
  const RX = { ev: null, loop: null };
  const irOrig = window.rpIrPara;
  window.rpIrPara = (r, t, k, pausa) => {
    const kk = +(k || partida() || 0);
    if (t != null && t !== '') RX.ev = { k: kk, r: +r, t: pausa ? +t : +t };
    RX.loop = null;
    return irOrig(r, t, k, pausa);
  };
  function ferramentas(st) {
    const bot = st.root && st.root.querySelector('.rp2-bot'); if (!bot) return;
    let w = st.root.querySelector('.rx13');
    if (!w) {
      w = el('div', 'rx13');
      const volta = el('button', 'rp2-btn rx13-volta', '⤺ Voltar ao evento');
      volta.onclick = () => { const e = RX.ev; if (!e) return; if (+st.k !== e.k || +st.r !== e.r) { irOrig(e.r, e.t, e.k, true); return; } st.t = e.t; if (st.setPlay) st.setPlay(false); st.render(); };
      const loop = el('button', 'rp2-btn rx13-loop', '↻ Repetir trecho'); loop.title = 'Repete de 4 s antes a 2 s depois do evento'; loop.setAttribute('aria-pressed', 'false');
      loop.onclick = () => {
        if (RX.loop) { RX.loop = null; } else { const c = RX.ev && +st.k === RX.ev.k && +st.r === RX.ev.r ? RX.ev.t : st.t; RX.loop = { k: +st.k, r: +st.r, a: Math.max(0, c - 4), b: c + 2 }; st.t = RX.loop.a; if (st.setPlay) st.setPlay(true); }
        atualiza(); st.render();
      };
      const nota = el('span', 'rx13-n');
      w.append(volta, loop, nota);
      bot.after(w);
    }
    atualiza();
    function atualiza() {
      const e = RX.ev; const v = w.querySelector('.rx13-volta'); const l = w.querySelector('.rx13-loop'); const n = w.querySelector('.rx13-n');
      v.disabled = !e; v.title = e ? `Partida #${e.k}, round ${e.r}, ${window.csRelogio(e.k, e.r, e.t).txt}` : 'Abra um evento de outra aba para voltar a ele';
      l.classList.toggle('on', !!RX.loop); l.setAttribute('aria-pressed', String(!!RX.loop));
      l.textContent = RX.loop ? `↻ Repetindo ${n1(RX.loop.a)}–${n1(RX.loop.b)} s` : '↻ Repetir trecho';
      n.textContent = 'Cone = direção da mira, reconstrução aproximada (não é o que o jogador via).';
    }
  }

  // ================= Treinar decisões =================
  const LS = 'cs-decisoes-v1';
  const TR = { m: null, fase: null, oculto: false };
  const CAT = { abertura: 'Abertura', flash: 'Timing de flash', posplant: 'Pós-plant em vantagem', retake: 'Retake (C4 deles)', guardar: 'Guardar o equipamento' };
  const ESCOLHAS = {
    abertura: [['desafiar', 'Desafiar o ângulo agora'], ['esperar', 'Esperar o colega para ter troca'], ['util', 'Usar utilitária antes de aparecer'], ['segurar', 'Segurar parado e deixar ele vir'], ['recuar', 'Recuar ou trocar de posição'], ['confirmar', 'Eu precisava confirmar uma informação']],
    flash: [['flash_agora', 'Lançar a flash agora'], ['flash_depois', 'Esperar o colega se posicionar e lançar depois'], ['flash_outro', 'Lançar para outro ponto'], ['guardar', 'Guardar a flash'], ['desafiar', 'Entrar sem flash'], ['confirmar', 'Eu precisava confirmar uma informação']],
    retake: [['desafiar', 'Entrar já no bomb'], ['esperar', 'Esperar o colega e entrar junto'], ['util', 'Usar utilitária para limpar a entrada'], ['defuse', 'Ir direto desarmar'], ['recuar', 'Desistir do retake e guardar a arma'], ['confirmar', 'Eu precisava confirmar uma informação']],
    guardar: [['guardar', 'Guardar a arma (sair e esconder)'], ['desafiar', 'Lutar e ir buscar a kill'], ['esperar', 'Ficar escondido esperando uma chance'], ['util', 'Usar utilitária para ajudar quem está vivo'], ['confirmar', 'Eu precisava confirmar uma informação']],
    posplant: [['segurar', 'Segurar o fogo cruzado com o colega'], ['desafiar', 'Ir buscar o duelo'], ['esconder', 'Esconder e esperar o defuse'], ['util', 'Usar utilitária para atrasar'], ['recuar', 'Recuar ou rotacionar'], ['confirmar', 'Eu precisava confirmar uma informação']],
  };
  const INFOS = [['colega', 'Posição do colega'], ['som', 'Um som'], ['visto', 'Inimigo visto ou no radar'], ['tempo', 'Tempo ou C4'], ['vivos', 'Número de vivos'], ['util', 'Utilitária no mapa'], ['call', 'Call do time'], ['confirmar', 'Eu precisava confirmar uma informação']];
  function classifica(cat, txt) {
    const t = String(txt || '').toLowerCase();
    if (!t.trim()) return null;
    if (/confirm|n[aã]o sabia|precisava saber|ouvir antes|perguntar/.test(t)) return 'confirmar';
    if (cat === 'flash') {
      if (/guard|n[aã]o (lan|jog|sol)/.test(t)) return 'guardar';
      if (/outro (lugar|ponto|lado)|em outro/.test(t)) return 'flash_outro';
      if (/esper|depois|aguard/.test(t)) return 'flash_depois';
      if (/lan|jog|sol|flash/.test(t)) return 'flash_agora';
      if (/entr|pick|peek|sem flash/.test(t)) return 'desafiar';
    }
    if (cat === 'guardar' && /guard|salv|save|sobreviv|n[aã]o (luta|ir|peg)/.test(t)) return 'guardar';
    if (cat === 'retake' && /desarm|defus|tap/.test(t)) return 'defuse';
    if (/flash|molo|molotov|incendi|smoke|fuma|\bhe\b|granad|util/.test(t)) return 'util';
    if (/escond|defuse|desarm/.test(t) && cat === 'posplant') return 'esconder';
    if (/recu|volt|sair|sai |rotac|girar|desist|fallback/.test(t)) return 'recuar';
    if (/esper|aguard|colega|troca|junto/.test(t) && cat !== 'posplant') return 'esperar';
    if (/segur|parad|hold|travar|ficar|crossfire|fogo cruzado|ancor/.test(t)) return 'segurar';
    if (/pick|peek|desafi|avan|entr|push|apert|duel|subir|abrir|ir pra cima|ca[cç]ar|buscar/.test(t)) return 'desafiar';
    return null;
  }
  // ---------- leitura da resposta: quem age, o que foi negado, em que ordem e sob qual condição ----------
  // devolve { cands: [{ esc, par, papel }], pergunta } — várias leituras quando a frase permite mais de uma;
  // pergunta específica quando a frase sozinha não basta. classifica() fica como reserva para frases simples.
  const semAc = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const esc_re = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const UTIL = '(?:flash\\w*|bang\\w*|cegar|molo\\w*|incendi\\w*|smoke\\w*|fuma\\w*|he|granada\\w*|util\\w*)';
  const ACAO = '(?:abr\\w*|entr\\w*|peek\\w*|pick\\w*|desafi\\w*|dar o peek|duel\\w*|lut\\w*|apert\\w*|push\\w*|avan\\w*|ir pra cima|ir em cima|pegar o duelo)';
  function interpreta(cat, txt, colegas) {
    const t0 = semAc(txt).replace(/[!?;,.:]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t0) return null;
    const nomes = (colegas || []).map((n) => ({ n, k: semAc(n).replace(/[^a-z0-9 ]/g, '').trim() })).filter((x) => x.k.length >= 3);
    let quem = null; // colega citado
    for (const x of nomes) { const k1 = x.k.split(' ')[0]; if (new RegExp(`\\b${esc_re(k1)}\\b`).test(t0)) { quem = x.n; break; } }
    const COL = quem ? `(?:${esc_re(semAc(quem).replace(/[^a-z0-9 ]/g, '').split(' ')[0])}|colega|parceiro|amigo|ele|time)` : '(?:colega|parceiro|amigo|ele|time)';
    const alguem = quem || 'o colega';
    const un = /smoke|fuma/.test(semAc(txt)) ? 'a smoke' : /molo|incendi/.test(semAc(txt)) ? 'o molotov' : /\bhe\b|granada/.test(semAc(txt)) ? 'a granada' : /flash|bang|cegar/.test(semAc(txt)) ? 'a flash' : 'a utilitária';
    const antesDe = cat === 'abertura' ? 'antes de abrir' : cat === 'retake' ? 'antes de entrar' : 'antes de agir';
    const t = t0;
    const has = (re) => new RegExp(re).test(t);
    // utilitária negada ("sem flash", "não vou usar a flash")
    const semUtil = has(`\\bsem (?:a |uma |nenhuma |usar (?:a )?)?${UTIL}`) || has(`\\b(?:nao|nem) (?:vou |iria |ia |quero |preciso )?(?:usar|jogar|lancar|soltar|gastar) (?:a |minha |uma )?${UTIL}`);
    // ação de entrar negada ("não vou abrir agora")
    const negAcao = has(`\\b(?:nao|nem) (?:vou |iria |ia |quero |daria |vou mais )?(?:${ACAO.slice(3, -1)})`);
    // utilitária de um colega (ele lança): "flash do Nick", "se o Nick bangar", "o Nick joga a flash"
    const utilDoColega = has(`${UTIL} d[oa] ${COL}`) || has(`\\b${COL} (?:\\w+ )?(?:bang\\w*|flash\\w*|jog\\w*|lanc\\w*|solt\\w*|usa\\w*|der|da) (?:a |uma )?${UTIL}?`) && !has(`(?:eu |vou )(?:bang|flash|jog|lanc|solt)`);
    // eu lanço para o colega entrar: "vou bangar para o Nick abrir"
    const euUtilParaColega = has(`(?:\\beu |vou |\\bdou |dar |daria |jogo |jogaria |lanco |lancaria |solto |bango |bangaria )(?:\\w+ ){0,3}?(?:${UTIL}|bang\\w*|flash\\w*)?(?:\\w+ ){0,3}?(?:pra|para) (?:o |a )?${COL} (?:${ACAO.slice(3, -1)})`) ||
      has(`(?:bang\\w*|flash\\w*|lanc\\w* a flash|jog\\w* a flash) (?:pra|para) (?:o |a )?${COL} (?:${ACAO.slice(3, -1)})`);
    const esperaCol = has('\\b(?:esper|aguard)\\w*') ;
    const condCol = has(`^(?:se|quando|assim que|depois que) (?:o |a )?${COL}\\b`) || has(`(?:depois|apos) (?:d[oa] |que (?:o |a )?)?${COL}`) || has(`(?:depois|apos) d[ao] ${UTIL}`);
    const euEntro = has(`\\b(?:eu |vou |ai eu |entao eu )?(?:${ACAO.slice(3, -1)})`) && !negAcao;
    const quandoAgora = has('\\bagora\\b|\\bja\\b|na hora');
    const C = (esc, par, papel) => ({ esc, par, papel: papel || '' });
    const R = { cands: [], pergunta: null };
    if (/confirm|nao sabia|precisava saber|ouvir antes|perguntar/.test(t)) { R.cands.push(C('confirmar', 'Entendi que você precisava confirmar uma informação antes de agir.')); return R; }
    const ok = (e) => (ESCOLHAS[cat] || []).some((x) => x[0] === e);
    // "não vou entrar sem flash": a negação cai sobre "entrar sem flash", então a entrada EXIGE a utilitária; falta saber quem lança
    const exige = has(`\\b(?:nao|nem) (?:vou |iria |ia |quero |daria )?(?:${ACAO.slice(3, -1)})(?: \\w+){0,2}? sem (?:a |uma |nenhuma |usar (?:a )?)?${UTIL}`);
    if (exige && has(`${UTIL} d[oa] ${COL}`)) {
      R.cands.push(C(cat === 'flash' ? 'guardar' : ok('esperar') ? 'esperar' : 'segurar', `Entendi que você só entra depois ${un === 'a flash' ? 'da flash' : 'da utilitária'} ${quem ? 'do ' + quem : 'do colega'}: ${quem || 'o colega'} lança e você entra.`, 'o colega lança, você entra'));
      return R;
    }
    if (exige) {
      R.pergunta = `A entrada exige ${un}. Você vai lançá-la ou esperar ${quem ? 'a do ' + quem : 'a de um colega'}?`;
      if (cat === 'flash') {
        R.cands.push(C('flash_agora', `Entendi que você só entra com ${un}: você lança a sua e entra em seguida.`, 'você lança e entra'));
        R.cands.push(C('guardar', `Entendi que você só entra com ${un}: espera ${quem ? 'a do ' + quem : 'a de um colega'} antes de entrar.`, 'o colega lança, você entra'));
      } else {
        if (ok('util')) R.cands.push(C('util', `Entendi que você só entra com ${un}: você lança a sua e entra em seguida.`, 'você lança e entra'));
        R.cands.push(C(ok('esperar') ? 'esperar' : 'segurar', `Entendi que você só entra com ${un}: espera ${quem ? 'a do ' + quem : 'a de um colega'} antes de entrar.`, 'o colega lança, você entra'));
      }
      return R;
    }
    if (cat === 'flash') {
      if (euUtilParaColega) R.cands.push(C(has('\\bdepois|quando (?:ele|o)') ? 'flash_depois' : 'flash_agora', `Entendi que você lança a flash para ${alguem} entrar: você dá a utilitária e ${alguem} abre.`, 'você lança, o colega entra'));
      else if ((esperaCol || condCol) && utilDoColega) { R.cands.push(C('guardar', `Entendi que você não lança a sua agora e espera a flash de ${alguem} antes de agir.`, 'o colega lança, você age depois')); R.cands.push(C('flash_depois', `Ou: você espera ${alguem} lançar e só depois usa a sua flash.`, 'o colega lança primeiro')); }
      else if (semUtil && (euEntro || has(ACAO))) R.cands.push(C('desafiar', 'Entendi que você vai entrar ou disputar o ângulo sem usar flash.', 'você entra sem utilitária'));
      else if (semUtil || has('\\b(?:nao|nem) (?:vou |iria )?(?:lanc|jog|solt)')) { R.pergunta = 'Você guardaria a flash para mais tarde no round ou esperaria o colega se posicionar para lançar?'; R.cands.push(C('guardar', 'Entendi que você guarda a flash para mais tarde.')); R.cands.push(C('flash_depois', 'Entendi que você espera o colega se posicionar e lança depois.')); }
    } else {
      if (euUtilParaColega && ok('util')) R.cands.push(C('util', `Entendi que você vai lançar ${un} para ${alguem} abrir: você apoia e ${alguem} entra.`, 'você lança, o colega entra'));
      else if (utilDoColega && (esperaCol || condCol) && (ok('esperar') || ok('segurar'))) {
        const cond = condCol && euEntro;
        R.cands.push(C(ok('esperar') ? 'esperar' : 'segurar', cond ? `Entendi que você abre só depois que ${alguem} lançar ${un}: entrada condicionada à utilitária dele.` : `Entendi que você vai esperar ${un} ${quem ? 'do ' + quem : 'de um colega'} ${antesDe}.`, cond ? 'o colega lança, você entra' : 'o colega lança, você espera'));
      } else if (semUtil && (euEntro || has(ACAO)) && ok('desafiar')) R.cands.push(C('desafiar', `Entendi que você vai disputar ou entrar sem usar ${un === 'a utilitária' ? 'utilitária' : un.slice(2)}.`, 'você entra sem utilitária'));
      else if (negAcao) {
        const adia = cat === 'abertura' ? 'adia a abertura' : cat === 'retake' ? 'adia a entrada' : 'não vai buscar o duelo agora';
        // "não vou abrir (agora)": adia a abertura, mas não diz se segura, recua ou espera apoio
        if (esperaCol) R.cands.push(C(ok('esperar') ? 'esperar' : 'segurar', `Entendi que você ${adia} e espera ${quem ? alguem : 'apoio'}.`));
        else if (has('\\b(?:recu|volt|sai\\b|sair|rotac|girar)')) R.cands.push(C('recuar', `Entendi que você ${adia} e recua.`));
        else if (has('\\b(?:segur|parad|hold|trav|ancor)')) R.cands.push(C('segurar', `Entendi que você ${adia} e segura o ângulo.`));
        else {
          R.pergunta = cat === 'guardar' ? 'Você pretende guardar a arma (sair e esconder) ou ficar escondido esperando uma chance?' : 'Você pretende segurar o ângulo, recuar ou esperar apoio de um colega?';
          for (const [e, p] of [['segurar', 'segurar o ângulo'], ['esconder', 'esconder e esperar o defuse'], ['guardar', 'guardar a arma'], ['recuar', 'recuar'], ['esperar', 'esperar apoio de um colega']]) if (ok(e)) R.cands.push(C(e, `Entendi que você ${adia} e vai ${p}.`));
        }
      }
    }
    if (!R.cands.length) {
      // frase simples: a regra antiga, mas sem as partes negadas
      const limpo = t.replace(new RegExp(`\\bsem (?:a |uma |nenhuma )?${UTIL}`, 'g'), ' ').replace(new RegExp(`\\b(?:nao|nem) (?:vou |iria |ia |quero )?\\w+`, 'g'), ' ');
      const e = classifica(cat, limpo);
      if (e) { const nm = (ESCOLHAS[cat].find((x) => x[0] === e) || [])[1] || e; R.cands.push(C(e, `Entendi que você vai: ${nm.charAt(0).toLowerCase() + nm.slice(1)}${quandoAgora && /desafiar|flash_agora/.test(e) && !/agora/.test(nm) ? ' (agora)' : ''}.`)); }
    }
    return R;
  }
  // colegas do seu time naquele round e o estado deles até o instante da pausa (nunca uma amostra futura)
  function rpDa(m) { const st = window.rpSt; return st && st.idx && +st.k === +m.partida && st.idx.get(+m.r) ? st : null; }
  function colegas(m) {
    const st = rpDa(m); if (!st) return m.pre_colega ? [{ n: m.pre_colega, p: null }] : [];
    const o = st.idx.get(+m.r); const eu = [...st.names].find(([, v]) => v.eu); if (!eu) return [];
    const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; };
    const meu = tm(eu[0]);
    return [...o.players.keys()].filter((p) => +p !== +eu[0] && tm(p) === meu).map((p) => ({ n: (st.names.get(+p) || {}).nome, p: +p })).filter((x) => x.n);
  }
  function estadoColega(m, nome, T) {
    const st = rpDa(m); if (!st || !nome) return null;
    const c = colegas(m).find((x) => x.n === nome); if (!c) return null;
    const arr = st.est && st.est.get(+m.r) && st.est.get(+m.r).get(c.p);
    if (!arr || !arr.length || +arr[0].t > T) return { p: c.p };
    const e = rpUlt(arr, T);
    return { p: c.p, arma: e.arma, inv: e.inv, cls: rpClasse(e.arma) };
  }
  // distância até um colega citado na resposta, com posições até a pausa
  function distColega(m, nome) {
    const st = rpDa(m); if (!st) return null;
    const o = st.idx.get(+m.r); const eu = [...st.names].find(([, v]) => v.eu); const c = colegas(m).find((x) => x.n === nome);
    if (!eu || !c) return null;
    const ult = (p) => { let q = null; for (const f of o.players.get(+p) || []) { if (f[0] <= +m.tp) q = f; else break; } return q; };
    const a = ult(eu[0]), b = ult(c.p); if (!a || !b || b[4] <= 0) return null;
    if (+m.tp - b[0] > 3 || +m.tp - a[0] > 3) return null;   // amostra velha demais: posição desconhecida, não a última conhecida
    return Math.hypot(a[1] - b[1], a[2] - b[2]) * (st.escala || 4.4) * 0.0254;
  }
  const NOMEC = { rifle: 'o rifle', sniper: 'a sniper', smg: 'a SMG', shotgun: 'a escopeta', pistol: 'a pistola' };
  // o que dá para afirmar sobre o apoio no instante da pausa: só distância, ou elementos de uma possível troca
  function apoioEv(m, nomeC) {
    if (nomeC && nomeC !== m.pre_colega) {
      const d = distColega(m, nomeC); const e = estadoColega(m, nomeC, +m.tp);
      if (d == null) return { nivel: 'nenhum', txt: `${nomeC} não estava vivo ou não tem posição registrada na pausa`, curto: `${nomeC}: sem posição registrada` };
      const mao = e && e.arma ? `, com ${e.arma} em mãos` : '';
      if (d <= 10 && e && NOMEC[e.cls]) return { nivel: 'possivel', d, txt: `possível troca: ${nomeC} estava próximo (${n1(d)} m) e com ${NOMEC[e.cls]} em mãos (${e.arma}); confira o ângulo dele, porque o programa não verifica linha de visão nem cobertura`, curto: `${nomeC} a ${n1(d)} m${mao}` };
      return { nivel: 'distancia', d, txt: `${nomeC} estava a ${n1(d)} m na pausa${mao}`, curto: `${nomeC} a ${n1(d)} m${mao}` };
    }
    if (!m.pre_colega || m.pre_colega_m === '' || m.pre_colega_m == null) {
      // sem colega localizado na pausa: só diz que todos morreram se cada um tem eliminação registrada até ali
      const st = rpDa(m); const cs = colegas(m);
      if (st && cs.length) {
        const o = st.idx.get(+m.r);
        const vivos = cs.filter((c) => !o.ev.some((e) => e.tipo === 'kill' && e.v === c.n && +e.t <= +m.tp));
        if (vivos.length) return { nivel: 'nenhum', txt: `nenhum colega com posição válida na pausa (${vivos.map((c) => c.n).join(', ')} sem eliminação registrada até ali, mas sem posição)`, curto: 'colegas sem posição registrada' };
        return { nivel: 'nenhum', txt: 'todos os colegas já tinham sido eliminados', curto: 'todos os colegas eliminados' };
      }
      return { nivel: 'nenhum', txt: 'nenhum colega localizado na pausa', curto: 'nenhum colega localizado' };
    }
    const d = +m.pre_colega_m; const e = estadoColega(m, m.pre_colega, +m.tp);
    const prontoArma = e && e.cls && NOMEC[e.cls];
    if (d <= 10 && prontoArma) return { nivel: 'possivel', d, arma: e.arma, txt: `possível troca: ${m.pre_colega} estava próximo (${n1(d)} m) e com ${NOMEC[e.cls]} em mãos (${e.arma}); confira o ângulo dele, porque o programa não verifica linha de visão nem cobertura`, curto: `${m.pre_colega} a ${n1(d)} m, com ${e.arma} em mãos` };
    const mao = e && e.arma ? `, com ${e.arma} em mãos` : '';
    return { nivel: 'distancia', d, txt: `${m.pre_colega} estava a ${n1(d)} m quando você abriu${mao}${d <= 10 && e && e.arma && !prontoArma ? ' (sem arma de fogo em mãos, a proximidade sozinha não garante troca)' : ''}`, curto: `${m.pre_colega} a ${n1(d)} m${mao}` };
  }
  const temUtil = (inv, nome) => String(inv || '').split('|').some((x) => x.toLowerCase().includes(nome));
  function fatosPre(m) {
    const f = [];
    const rel = m.pre_bomba && bool(m.pre_bomba) ? `C4 plantada, ${n1(m.pre_c4_resta)} s para explodir` : `${mmss(+m.pre_relogio)} no relógio`;
    f.push(['Tempo', rel]);
    f.push(['Vivos', `${m.pre_vivos_meu} do seu time × ${m.pre_vivos_adv} deles`]);
    f.push(['Você', `${n0(m.pre_hp)} de vida, na mão: ${m.pre_arma || '?'}${m.pre_lugar ? ', em ' + m.pre_lugar : ''}`]);
    const ut = String(m.pre_inv || '').split('|').filter((x) => /grenade|flash|molotov|smoke|decoy|incendi/i.test(x));
    f.push(['Sua utilitária', ut.length ? ut.join(', ').replace(/Flashbang/g, 'flash').replace(/Smoke Grenade/g, 'smoke').replace(/Molotov|Incendiary Grenade/g, 'molotov').replace(/High Explosive Grenade|HE Grenade/g, 'HE') : 'nenhuma']);
    const ap = apoioEv(m);
    f.push(['Colega mais perto', m.pre_colega ? `${ap.curto}${+m.pre_colegas_15 > 1 ? ` (${m.pre_colegas_15} colegas a até 15 m no plano)` : ''}` : 'nenhum vivo']);
    f.push(['Inimigos no radar do time', m.pre_inimigos_vistos ? `${m.pre_inimigos_vistos} (registro de avistamento do jogo)` : 'nenhum nos 15 s antes da pausa (registro de avistamento do jogo)']);
    if (m.pre_som) f.push(['Som', m.pre_som + '; um som próximo não prova que você ouviu']);
    if (m.pre_util_ativa) f.push(['Utilitária no mapa', m.pre_util_ativa]);
    const CP = { pistol: 'pistol', eco: 'eco', force: 'force', force_ruim: 'force ruim', full: 'compra cheia', cheia: 'compra cheia' };
    f.push(['Economia (classificação estimada)', `seu time: ${CP[m.pre_compra_meu] || m.pre_compra_meu || '—'} · deles: ${CP[m.pre_compra_adv] || m.pre_compra_adv || '—'}`]);
    if (m.pre_chance !== '' && m.pre_chance != null) f.push(['Chance do seu time (modelo)', `${m.pre_chance}%`]);
    return f;
  }
  // comentário antes da revelação: só usa fatos até a pausa (prefixo pre_) e a escolha
  function comenta(m, esc, info, call, leitura) {
    const vant = +m.pre_vivos_meu - +m.pre_vivos_adv;
    const AP = apoioEv(m, leitura && leitura.quem);
    const apoio = AP.nivel === 'possivel';
    const perto10 = AP.nivel !== 'nenhum' && AP.d <= 10;
    const perto = +m.pre_colegas_15 >= 1;
    const tinhaInfo = !!m.pre_inimigos_vistos || !!m.pre_som;
    const tr = m.pre_lado === 'TR'; const bomba = bool(m.pre_bomba);
    const col = m.pre_colega ? `${m.pre_colega} a ${n1(m.pre_colega_m)} m` : 'nenhum colega vivo';
    let av = 'defensável se…', sust = '', risco = '', alt = '', muda = '';
    const rot = call && /rota|roda|girar|gira|vem pr|volta|recua/i.test(call);
    if (m.cat === 'abertura') {
      if (esc === 'desafiar') {
        risco = apoio ? `morrer e depender de ${m.pre_colega} conseguir trocar (${AP.curto})` : perto10 ? `morrer sem saber se ${m.pre_colega} conseguiria trocar (${AP.curto})` : `uma morte difícil de trocar: o colega mais perto era ${col}`;
        if (apoio && tinhaInfo) { av = 'bem sustentada'; sust = `${AP.txt}; e havia informação sobre o adversário`; }
        else if (apoio) { av = 'defensável se…'; sust = `${AP.txt}; mas ninguém do time tinha a posição dele confirmada, defensável se o tempo pedia ação`; }
        else if (perto10) { av = 'defensável se…'; sust = `${AP.txt}; só a distância não mostra se ele conseguiria trocar`; }
        else if (vant > 0) { av = 'faltou confirmar…'; sust = `em vantagem (${m.pre_vivos_meu} × ${m.pre_vivos_adv}), o duelo seco sem colega perto arrisca jogar a vantagem fora`; }
        else { av = 'defensável se…'; sust = 'defensável se você precisava ganhar espaço ou informação para o time'; }
        alt = apoio ? 'usar a utilitária antes de aparecer, ou mudar o ângulo do peek' : `esperar ${m.pre_colega || 'o colega'} chegar perto e com o ângulo para trocar`;
        muda = 'saber de onde ele vinha (som ou call) ou ter um colega pronto para trocar';
      } else if (esc === 'esperar' || esc === 'segurar') {
        risco = tr && !bomba && +m.pre_relogio < 35 ? `o tempo: restavam ${mmss(+m.pre_relogio)} sem C4 plantada` : 'ceder a iniciativa: o adversário escolhe quando e por onde aparecer';
        if (tr && !bomba && +m.pre_relogio < 35) { av = 'defensável se…'; sust = 'esperar dá troca, mas o relógio apertava para o TR'; }
        else { av = 'bem sustentada'; sust = esc === 'esperar' ? `esperar ${(leitura && leitura.quem) || m.pre_colega || 'o colega'} aumenta a chance de ter quem troque quem aparecer primeiro (${AP.curto}${(leitura && leitura.quem && leitura.quem !== m.pre_colega && m.pre_colega) ? `; o colega mais perto era ${m.pre_colega}, a ${n1(m.pre_colega_m)} m` : ''})` : 'segurar obriga o adversário a vir até você, e quem anda faz barulho'; }
        alt = 'pegar o duelo com a utilitária na frente, se o time precisava do espaço';
        muda = 'pouco tempo no relógio ou a informação de que ele estava sozinho';
      } else if (esc === 'util') {
        const tem = temUtil(m.pre_inv, 'flash') || temUtil(m.pre_inv, 'molotov') || temUtil(m.pre_inv, 'incendi') || temUtil(m.pre_inv, 'smoke') || temUtil(m.pre_inv, 'he');
        if (tem) { av = 'bem sustentada'; sust = 'você tinha utilitária para tirar o adversário do ângulo antes de aparecer'; } else { av = 'faltou confirmar…'; sust = 'pelo inventário registrado, você não tinha utilitária nesse instante'; }
        risco = 'gastar a utilitária e avisar que você vai entrar ali';
        alt = apoio ? 'pedir a utilitária do colega e entrar em seguida' : 'esperar o colega e entrar em dupla';
        muda = 'não ter utilitária ou o adversário já ter rotacionado';
      } else if (esc === 'recuar') {
        if (vant < 0 || +m.pre_hp < 40) { av = 'bem sustentada'; sust = vant < 0 ? `em desvantagem (${m.pre_vivos_meu} × ${m.pre_vivos_adv}), preservar a vida vale mais` : `com ${m.pre_hp} de vida, um duelo seco é muito desfavorável`; }
        else { av = 'defensável se…'; sust = 'defensável se a posição estava exposta a mais de um ângulo'; }
        risco = 'entregar o espaço e a informação que a posição dava';
        alt = 'segurar com o colega perto, em vez de sair';
        muda = 'uma call de rotação ou a confirmação de que vinham vários';
      } else if (esc === 'confirmar') {
        av = tinhaInfo ? 'defensável se…' : 'bem sustentada';
        sust = tinhaInfo ? 'parte da informação já estava disponível (veja abaixo); confirmar o resto antes de se expor faz sentido' : 'ninguém do time tinha a posição dele no radar: confirmar antes de se expor é razoável';
        risco = 'perder o tempo certo do duelo enquanto espera a informação';
        alt = apoio ? 'pegar o duelo com o colega pronto para trocar' : 'esperar o colega';
        muda = 'um som, uma call ou o colega avistando o adversário';
      }
    } else if (m.cat === 'flash') {
      if (esc === 'flash_agora') {
        if (perto) { av = 'bem sustentada'; sust = `havia colega perto para aproveitar a flash (${col})`; } else { av = 'faltou confirmar…'; sust = `nenhum colega a até 15 m para entrar na flash (o mais perto: ${col})`; }
        risco = 'a flash estourar antes de alguém estar pronto para entrar, ou cegar o próprio time';
        alt = perto ? 'combinar o momento com o colega (ele avisa quando está no ângulo)' : 'esperar o colega chegar e lançar para ele';
        muda = 'o colega ainda andando até o ângulo, ou um aliado na frente da flash';
      } else if (esc === 'flash_depois') {
        if (!perto) { av = 'bem sustentada'; sust = 'esperar o colega chegar dá uso à flash'; } else { av = 'defensável se…'; sust = `o colega já estava perto (${col}); esperar só vale se ele ainda não estava no ângulo`; }
        risco = 'o adversário se reposicionar ou empurrar antes';
        alt = 'lançar já, se o colega estava pronto';
        muda = 'ter o colega pronto para entrar';
      } else if (esc === 'guardar') {
        av = 'defensável se…'; sust = 'guardar faz sentido se o round ia pedir a flash depois (retake ou pós-plant)';
        risco = 'o time entrar sem cobertura agora'; alt = 'usar a flash para o colega que ia entrar'; muda = 'saber que o time ia entrar já';
      } else if (esc === 'flash_outro') {
        av = 'defensável se…'; sust = 'outro ponto pode ser melhor se o adversário estava em outro ângulo; sem confirmação, é aposta';
        risco = 'deixar o ângulo do contato sem flash'; alt = 'lançar onde o colega ia aparecer'; muda = 'saber onde ele estava';
      } else if (esc === 'desafiar') {
        av = tinhaInfo && perto ? 'defensável se…' : 'faltou confirmar…'; sust = tinhaInfo ? 'havia informação, mas entrar sem a flash dá vantagem a quem segura' : 'entrar sem flash e sem informação dá toda a vantagem a quem segura o ângulo';
        risco = 'perder o duelo para quem já estava mirando'; alt = 'lançar a flash e entrar com o colega'; muda = 'o adversário já estar cego ou distraído';
      } else if (esc === 'confirmar') {
        av = 'defensável se…'; sust = 'confirmar a posição antes de gastar a flash evita lançar no vazio'; risco = 'perder o tempo da entrada do time'; alt = 'lançar no ângulo mais provável'; muda = 'som ou call';
      }
    } else if (m.cat === 'retake') {
      const c4 = +m.pre_c4_resta;
      if (esc === 'desafiar') {
        if (c4 < 10) { av = 'bem sustentada'; sust = `com ${n1(c4)} s na C4, ou entra agora ou o round acaba`; }
        else if (apoio) { av = 'bem sustentada'; sust = `${AP.txt}; e ${n1(c4)} s na C4`; }
        else if (vant > 0) { av = 'faltou confirmar…'; sust = `em vantagem (${m.pre_vivos_meu} × ${m.pre_vivos_adv}) e com ${n1(c4)} s, entrar sozinho dá a eles duelos um a um; juntar com o colega custava poucos segundos`; }
        else { av = 'defensável se…'; sust = `sem colega perto (${col}); defensável se ninguém mais ia chegar a tempo`; }
        risco = 'morrer na entrada e deixar o retake em desvantagem'; alt = apoio ? 'utilitária na frente e entrada junto' : 'esperar o colega e entrar junto'; muda = 'o tempo da C4 e de onde eles seguravam';
      } else if (esc === 'esperar') {
        if (c4 > 15) { av = 'bem sustentada'; sust = `${n1(c4)} s na C4 dão tempo para juntar e entrar em dupla`; } else if (c4 < 10) { av = 'faltou confirmar…'; sust = `com ${n1(c4)} s, esperar quase sempre significa não desarmar a tempo`; } else { av = 'defensável se…'; sust = `com ${n1(c4)} s, esperar só vale se o colega já estava chegando`; }
        risco = 'o tempo acabar'; alt = 'entrar já com a utilitária'; muda = 'quanto tempo de C4 restava';
      } else if (esc === 'util') {
        const tem = temUtil(m.pre_inv, 'flash') || temUtil(m.pre_inv, 'molotov') || temUtil(m.pre_inv, 'incendi') || temUtil(m.pre_inv, 'smoke') || temUtil(m.pre_inv, 'he');
        if (tem) { av = 'bem sustentada'; sust = 'utilitária na frente tira quem segura a C4 do ângulo'; } else { av = 'faltou confirmar…'; sust = 'pelo inventário registrado, você não tinha utilitária'; }
        risco = 'gastar tempo de C4'; alt = 'entrar junto com o colega'; muda = 'não ter utilitária';
      } else if (esc === 'defuse') {
        av = c4 < 7 ? 'defensável se…' : 'faltou confirmar…'; sust = c4 < 7 ? 'no fim do tempo, desarmar direto é aposta, mas às vezes a única' : `com ${m.pre_vivos_adv} adversário(s) vivo(s), desarmar sem limpar o bomb expõe você parado`;
        risco = 'morrer no meio do desarme'; alt = 'limpar o ângulo antes, com o colega'; muda = 'saber que ninguém guardava a C4';
      } else if (esc === 'recuar') {
        if (vant < 0 && c4 < 15) { av = 'bem sustentada'; sust = `em desvantagem (${m.pre_vivos_meu} × ${m.pre_vivos_adv}) e com ${n1(c4)} s, guardar a arma é razoável`; } else { av = 'defensável se…'; sust = 'desistir do retake só se a economia do time pedia a arma'; }
        risco = 'entregar o round'; alt = 'retake junto com o time'; muda = 'a economia do próximo round';
      } else if (esc === 'confirmar') {
        av = 'defensável se…'; sust = 'saber onde eles seguram a C4 ajuda, desde que não custe o tempo do desarme'; risco = 'o tempo da C4'; alt = 'entrar com utilitária'; muda = 'som ou call das posições';
      }
    } else if (m.cat === 'guardar') {
      const ch = +m.pre_chance; const eq = +m.sv_eq;
      if (esc === 'guardar') {
        if (ch < 12) { av = 'bem sustentada'; sust = `chance do time ${n0(ch)}% (modelo) e ${m.pre_vivos_meu} × ${m.pre_vivos_adv}: seu equipamento de ${din(eq)} vale mais no próximo round`; } else { av = 'defensável se…'; sust = 'guardar com chance razoável só vale se a economia do time dependia dessa arma'; }
        risco = 'deixar o colega sozinho e entregar o round'; alt = 'ajudar com utilitária de longe sem se expor'; muda = 'um adversário isolado ou a C4 já sendo desarmada';
      } else if (esc === 'desafiar') {
        av = vant >= 0 ? 'defensável se…' : 'faltou confirmar…'; sust = vant >= 0 ? 'com números iguais ainda há round, mas a chance do modelo já era baixa' : `em desvantagem (${m.pre_vivos_meu} × ${m.pre_vivos_adv}) e com ${n0(ch)}% de chance, lutar arrisca ${din(eq)} de equipamento`;
        risco = `perder ${din(eq)} de equipamento`; alt = 'guardar e voltar com compra cheia'; muda = 'um adversário sozinho e sem vida';
      } else if (esc === 'esperar') {
        av = 'defensável se…'; sust = 'esperar escondido funciona se eles não caçam; se caçam, você perde a arma do mesmo jeito'; risco = 'ser encontrado'; alt = 'sair para longe do bomb'; muda = 'onde eles estavam';
      } else if (esc === 'util') {
        av = 'defensável se…'; sust = 'utilitária de longe ajuda quem ainda luta sem expor sua arma'; risco = 'ser visto ao lançar'; alt = 'guardar'; muda = 'colega ainda com chance';
      } else if (esc === 'confirmar') {
        av = 'defensável se…'; sust = 'saber quantos e onde estão é o que define lutar ou guardar'; risco = 'ser pego no meio do caminho'; alt = 'guardar'; muda = 'informação do time';
      }
    } else {
      const meuPlant = tr;
      if (esc === 'segurar' || esc === 'esconder') {
        if (meuPlant) { av = 'bem sustentada'; sust = `em vantagem (${m.pre_vivos_meu} × ${m.pre_vivos_adv}) com a C4 correndo (${n1(m.pre_c4_resta)} s), o tempo joga a favor de quem segura${perto10 ? `; ${AP.curto} para o fogo cruzado` : ''}`; }
        else { av = +m.pre_c4_resta < 12 ? 'faltou confirmar…' : 'defensável se…'; sust = `a C4 é deles: com ${n1(m.pre_c4_resta)} s, esperar só funciona se vocês ainda têm tempo para entrar e desarmar`; }
        risco = meuPlant ? 'eles entrarem juntos e você ficar sem um colega para trocar' : 'o tempo acabar antes do retake';
        alt = meuPlant ? 'reposicionar para ver a C4 de um ângulo seguro' : 'entrar já, juntos, usando a vantagem numérica';
        muda = meuPlant ? 'pouco tempo para eles ou um colega isolado' : 'o tempo da C4 e onde eles estavam';
      } else if (esc === 'desafiar') {
        if (meuPlant) { av = 'faltou confirmar…'; sust = `com a C4 plantada e vantagem (${m.pre_vivos_meu} × ${m.pre_vivos_adv}), buscar o duelo troca a vantagem do tempo por um duelo`; }
        else { av = +m.pre_c4_resta < 15 ? 'bem sustentada' : 'defensável se…'; sust = `como CT, o tempo é deles: ${n1(m.pre_c4_resta)} s para explodir`; }
        risco = 'perder o duelo e dar a eles a chance de igualar'; alt = meuPlant ? 'segurar o fogo cruzado e esperar o defuse' : 'entrar com o colega ao lado'; muda = 'quantos deles estavam vivos e onde';
      } else if (esc === 'util') {
        av = 'bem sustentada'; sust = meuPlant ? 'utilitária na C4 atrasa o defuse sem expor você' : 'utilitária para tirar quem guarda a C4 antes de entrar';
        risco = 'ficar sem utilitária para o final'; alt = 'segurar o fogo cruzado'; muda = 'não ter utilitária';
      } else if (esc === 'recuar') {
        av = meuPlant ? 'defensável se…' : 'faltou confirmar…'; sust = meuPlant ? 'sair da posição só vale se ela estava exposta; o fogo cruzado é o que segura a vantagem' : 'como CT, recuar com a C4 plantada entrega o round';
        risco = 'desfazer o fogo cruzado'; alt = 'segurar com o colega'; muda = 'uma call de rotação';
      } else if (esc === 'confirmar') {
        av = 'defensável se…'; sust = 'confirmar onde eles estão antes de decidir faz sentido, desde que o tempo permita'; risco = 'o tempo'; alt = 'segurar o fogo cruzado'; muda = 'informação da posição deles';
      }
    }
    if (!sust) { av = 'defensável se…'; sust = 'não consegui ligar sua resposta a uma das opções; o comentário abaixo usa só os fatos do instante'; }
    const avisos = [];
    // quem lança e quem entra muda o comentário: "se o Nick bangar, eu abro" ≠ "vou bangar para o Nick abrir"
    const papel = leitura && leitura.papel; const quem = (leitura && leitura.quem) || m.pre_colega;
    if (papel && /o colega lança/.test(papel)) {
      const e = estadoColega(m, quem, +m.tp);
      const temF = e && e.inv != null ? String(e.inv).split('|').some((x) => /flash|smoke|molotov|incendi|he grenade|high explosive/i.test(x)) : null;
      avisos.push(`Papéis: ${quem || 'o colega'} lança a utilitária${/você entra/.test(papel) ? ' e você entra em seguida' : ' e você espera'}. ${temF === true ? `Pelo inventário registrado, ${quem} tinha utilitária na pausa.` : temF === false ? `Pelo inventário registrado, ${quem} não tinha utilitária na pausa: a jogada dependia de algo que ele não tinha.` : `Não há inventário de ${quem || 'o colega'} registrado para conferir se ele tinha a utilitária.`} Sua entrada depende do tempo dele: combinem o momento (ele avisa quando lança).`);
      if (temF === false && av === 'bem sustentada') av = 'defensável se…';
    } else if (papel === 'você lança e entra') {
      const tem = temUtil(m.pre_inv, 'flash');
      avisos.push(`Papéis: você mesmo lança e entra. ${tem ? 'Você tinha flash no inventário na pausa.' : 'Pelo inventário registrado, você não tinha flash nesse instante: a entrada que você descreveu dependeria de uma flash que não estava com você.'}`);
      if (!tem && av === 'bem sustentada') av = 'defensável se…';
    } else if (papel && /você lança/.test(papel)) {
      const tem = temUtil(m.pre_inv, 'flash') || temUtil(m.pre_inv, 'smoke') || temUtil(m.pre_inv, 'molotov') || temUtil(m.pre_inv, 'incendi');
      avisos.push(`Papéis: você lança e ${quem || 'o colega'} entra. ${tem ? 'Você tinha utilitária na pausa.' : 'Pelo inventário registrado, você não tinha utilitária nesse instante.'} ${AP.nivel === 'nenhum' ? '' : `${AP.curto}.`} Quem entra precisa estar no ângulo quando a flash estourar.`);
    } else if (papel === 'você entra sem utilitária') avisos.push('Leitura: você entra sem usar utilitária, então o duelo é decidido só pela mira e pelo tempo de reação.');
    if (info === 'visto' && !m.pre_inimigos_vistos) avisos.push('Pelo registro do jogo, ninguém do seu time tinha um inimigo no radar até a pausa. Se você tinha a informação por som ou call, registre abaixo.');
    if (info === 'som' && !m.pre_som) avisos.push('O registro não traz um som do adversário antes da pausa; isso não quer dizer que você não ouviu, só que não dá para confirmar pela demo.');
    if (info === 'colega' && !m.pre_colega) avisos.push('Não havia colega vivo nesse instante.');
    if (rot) avisos.push('Com a call de rotação que você registrou, sair da posição passa a ser a leitura do time; o comentário sobre recuar ou rotacionar deve ser lido com isso em mente.');
    return { av, sust, risco, alt, muda, avisos };
  }
  // troca só é afirmada pelo fato canônico servido (decisoes.troca_fato / lances.troca_fato, web/js/troca.js)
  function trocaTxt(m) {
    const L = (tabela('lances') || []).find((x) => x.id === m.lance);
    if (window.csTroca && m.troca_estado !== undefined) {
      const f = window.csTroca.fraseLance(L ? Object.assign({}, L, { troca_estado: m.troca_estado, troca_fato: m.troca_fato }) : { resultado: m.res, adv: m.adv, troca_estado: m.troca_estado, troca_fato: m.troca_fato }, window.csTroca.euDe(m.partida));
      return f || 'Sem morte neste lance: não há troca a conferir.';
    }
    const te = L && num(L.t_elim), tt = L && num(L.t_troca);
    if (bool(m.troca) && te != null && tt != null) return `Troca confirmada: ${m.quem_troca || L.quem_troca || 'um colega'} eliminou ${m.adv || 'quem te matou'} ${n1(tt - te)} s depois da sua morte (critério do programa: um colega elimina quem te matou em até 5 s).`;
    if (bool(m.troca)) return `Troca registrada${m.quem_troca ? ' por ' + m.quem_troca : ''} (um colega eliminou quem te matou em até 5 s); o instante exato não está nesta exportação.`;
    return `Sua morte não foi trocada: nenhum colega eliminou ${m.adv || 'quem te matou'} nos 5 s seguintes (critério do programa).`;
  }
  function desfecho(m) {
    const L = [];
    if (m.cat === 'guardar') {
      L.push(m.res === 'guardou' ? `Você sobreviveu ao round e guardou o equipamento (${din(m.sv_eq)}).` : m.res === 'venceu o round' ? 'O seu time venceu o round.' : `Você morreu e perdeu o equipamento (${din(m.sv_eq)}).`);
      if (+m.sv_kills) L.push(`Você fez ${m.sv_kills} kill(s) depois da pausa.`);
      if (+m.sv_perdeu) L.push(`Equipamento perdido depois do fim do round: ${din(m.sv_perdeu)}.`);
      return L;
    }
    if (m.cat === 'flash') {
      L.push(`A flash estourou em ${m.fl_destino || '?'} e ${m.res}.`);
      if (m.fl_nomes) L.push(`Quem ficou cego por 1 s ou mais: ${m.fl_nomes}.`);
      if (+m.fl_eu_cego >= 1) L.push(`Você também ficou cego ${n1(m.fl_eu_cego)} s.`);
    } else {
      const r = m.res === 'venceu' ? `Você eliminou ${m.adv}` : m.res === 'morreu' ? `Você morreu para ${m.adv}` : `Duelo com ${m.adv} sem eliminação`;
      L.push(`${r}${m.lugar_adv ? `, que estava em ${m.lugar_adv}` : ''}${m.dist !== '' ? ` a ${n1(m.dist)} m` : ''}.`);
      if (m.res === 'morreu') L.push(trocaTxt(m));
      if (m.dp !== '' && m.dp != null) L.push(`Chance do time: ${+m.dp > 0 ? '+' : +m.dp < 0 ? '−' : ''}${n1(Math.abs(+m.dp))} p.p. no duelo (modelo).`);
      if (m.coach) L.push(`Leitura automática do lance: ${m.coach}.${m.coach_tx ? ' ' + m.coach_tx : ''}`);
      if (m.depois) L.push(`Kills seguintes no round: ${String(m.depois).split(' | ').map((x) => { const q = x.match(/^([\d.]+)s (.*) → (.*) \((\w+)\)$/); return q ? `${window.csRelogio(m.partida, m.r, +q[1]).txt}: ${q[2]} eliminou ${q[3]} (${q[4]})` : x; }).join('; ')}.`);
    }
    return L;
  }
  const ROT = { 'bem sustentada': 'ok', 'defensável se…': 'mid', 'faltou confirmar…': 'bad' };

  // estado salvo de cada momento
  const reg = (id) => (carrega(LS, {})[id] || {});
  const setReg = (id, o) => { const all = carrega(LS, {}); all[id] = Object.assign(all[id] || {}, o, { em: new Date().toISOString() }); salva(LS, all); };

  function momentos(k) { const D = tabela('decisoes'); if (!D) return null; return D.filter((m) => String(m.partida) === String(k) && bool(m.sel)).sort((a, b) => +a.r - +b.r); }
  function rotulo(m) { return `${CAT[m.cat]} · round ${m.r} · ${m.pre_lado} · ${m.pre_bomba && bool(m.pre_bomba) ? 'C4 plantada' : mmss(+m.pre_relogio) + ' no relógio'}`; }

  // ---------- início de partida: três lances para revisar ----------
  dash.draw('td-partida', (box) => {
    const D = tabela('decisoes'); if (!D) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = partida(); const M = momentos(k) || [];
    if (!M.length) { box.append(el('p', 'note', 'Esta partida não tem momentos de decisão selecionados (dados insuficientes ou nenhuma situação dentro das regras).')); return; }
    const top = el('div', 'td-top');
    const bt = el('button', 'qz-next', `🧠 Treinar decisões (${M.length} momento${M.length > 1 ? 's' : ''})`); bt.onclick = () => inicia(M[0], M);
    const ba = el('button', 'rp2-btn', '▸ Assistir normalmente'); ba.onclick = () => { window.abMostrar('replay'); window.rpIrPara(1, 0, +k, true); };
    top.append(bt, ba, el('span', 'note', 'No treino, o replay para antes da escolha e esconde o que você ainda não sabia. Os títulos não dizem como terminou.'));
    box.append(top);
    const L = el('div', 'td-lista');
    M.forEach((m, i) => {
      const g = reg(m.id);
      const c = el('div', 'td-it');
      c.append(el('span', 'td-n', String(i + 1)));
      const tx = el('div', 'td-tx'); tx.append(el('b', null, rotulo(m)), el('span', 'td-s', g.resp ? `Respondido: "${String(g.resp).slice(0, 80)}"${g.av ? ' · ' + g.av : ''}` : 'Ainda não respondido'));
      const b1 = el('button', 'db-mc-ver', '🧠 Treinar'); b1.onclick = () => inicia(m, M);
      const b2 = el('button', 'db-mc-ver', '▸ Assistir'); b2.onclick = () => { window.abMostrar('replay'); window.rpIrPara(+m.r, Math.max(0, +m.tp - 6), +m.partida, false); };
      c.append(tx, b1, b2); L.append(c);
    });
    box.append(L);
    box.append(el('p', 'note', 'Regras de seleção: abertura = seu duelo foi o primeiro contato do round (pausa 0,75 s antes do primeiro avistamento registrado ou tiro); flash = sua flash com duelo do time nos 5 s seguintes ou alguém cego (pausa 1 s antes de lançar); pós-plant = C4 sua plantada com seu time em vantagem e você vivo; retake = C4 deles plantada e você CT vivo (pausa antes do seu contato); guardar = a chance do seu time caiu abaixo de 12% com você vivo e equipamento de $ 2.900 ou mais (pausa 0,5 s depois). Até 3 por partida, de tipos diferentes, misturando decisões boas que terminaram mal e o contrário.'));
  });

  // ---------- treino: lista de todas as partidas ----------
  const TL = { cat: '', est: '' };
  dash.draw('td-lista', (box) => {
    const D = tabela('decisoes'); if (!D) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const ctl = el('div', 'ctl');
    const sel = (rot, k, ops) => { const s = el('select', 'dash-select'); s.setAttribute('aria-label', rot); ops.forEach(([v, t]) => s.append(new Option(t, v))); s.value = TL[k]; s.onchange = () => { TL[k] = s.value; dash.draw('td-lista'); }; const f = el('div', 'fld'); f.append(el('span', 'fld-l', rot), s); ctl.append(f); };
    sel('Situação', 'cat', [['', 'todas'], ['abertura', 'Aberturas'], ['flash', 'Timing de flash'], ['posplant', 'Pós-plant em vantagem'], ['retake', 'Retake'], ['guardar', 'Guardar o equipamento']]);
    sel('Mostrar', 'est', [['', 'selecionados (3 por partida)'], ['todos', 'todos os candidatos'], ['pend', 'só os não respondidos'], ['salvos', 'só os salvos para rever']]);
    box.append(ctl);
    const R = carrega(LS, {});
    const M = D.filter((m) => (!TL.cat || m.cat === TL.cat) && (TL.est === 'todos' || bool(m.sel)) && (TL.est !== 'pend' || !(R[m.id] && R[m.id].resp)) && (TL.est !== 'salvos' || (R[m.id] && R[m.id].salvo)))
      .sort((a, b) => +b.partida - +a.partida || +a.r - +b.r);
    const feitos = M.filter((m) => R[m.id] && R[m.id].resp).length;
    box.append(el('p', 'note', `${M.length} momento(s) · ${feitos} respondido(s). Suas respostas ficam neste aparelho e continuam valendo depois de reprocessar a demo (a chave é partida, round, tipo e instante).`));
    const L = el('div', 'td-lista');
    for (const m of M.slice(0, 60)) {
      const g = R[m.id] || {};
      const c = el('div', 'td-it');
      c.append(el('span', 'td-n', `#${m.partida}`));
      const tx = el('div', 'td-tx'); tx.append(el('b', null, `${m.mapa} · ${rotulo(m)}`), el('span', 'td-s', g.resp ? `Você: "${String(g.resp).slice(0, 90)}"${g.av ? ' · ' + g.av : ''}${g.salvo ? ' · ☆ salvo' : ''}` : 'Ainda não respondido'));
      const b1 = el('button', 'db-mc-ver', '🧠 Treinar'); b1.onclick = () => inicia(m, M);
      c.append(tx, b1); L.append(c);
    }
    box.append(L);
  });

  // ---------- fluxo do treino ----------
  function inicia(m, fila) {
    TR.m = m; TR.fila = fila || [m]; TR.fase = 'carregando'; TR.resp = ''; TR.info = ''; TR.infoTxt = ''; TR.esc = null; TR.ajuda = false;
    TR.sabe = (reg(m.id).sabe && JSON.parse(JSON.stringify(reg(m.id).sabe))) || { meu: '', adv: '', marcas: [] }; TR.marcando = false;
    const g = reg(m.id); TR.resp = g.resp || ''; TR.info = g.info || ''; TR.infoTxt = g.infoTxt || ''; TR.esc = g.esc || null; TR.leit = g.leit || null; TR.conf = !!(g.leit && g.esc);
    TR.ini = Math.max(0, +m.tp - (m.cat === 'flash' ? 7 : 8));
    if (window.csAba) window.csAba.partida = String(m.partida);
    window.abMostrar('replay');
    if (window.csLance) { window.csLance.ativo = null; window.csLance.exercicio = null; }
    const bp = document.querySelector('.lc-pers'); if (bp) bp.hidden = true;
    irOrig(+m.r, TR.ini, +m.partida, true);
    RX.ev = { k: +m.partida, r: +m.r, t: +m.tp }; RX.loop = null;
    painel();
    const sec = document.getElementById('replay'); if (sec) sec.scrollIntoView({ block: 'start' });
  }
  function encerra() {
    TR.marcando = false; captura(); const st0 = window.rpSt; if (st0 && st0.svg) st0.svg.select('g.td16-marcas').remove();
    TR.m = null; TR.fase = null; const p = document.querySelector('.td-painel'); if (p) p.remove();
    const st = window.rpSt; if (st && st.render) st.render();
  }
  function visivel(m, nome, T) {
    if (!m.visto) return false;
    for (const s of String(m.visto).split('|')) {
      const i = s.lastIndexOf(':'); const n = s.slice(0, s.indexOf(':')); if (n !== nome) continue;
      for (const seg of s.slice(s.indexOf(':') + 1).split(',')) { const [a, b] = seg.split('-').map(Number); if (T >= a - 0.05 && T <= b + 0.25) return true; }
    }
    return false;
  }
  function ultimaVista(m, nome, T) {
    let u = null;
    for (const s of String(m.visto || '').split('|')) {
      const n = s.slice(0, s.indexOf(':')); if (n !== nome) continue;
      for (const seg of s.slice(s.indexOf(':') + 1).split(',')) { const [a, b] = seg.split('-').map(Number); if (a <= T) u = Math.max(u == null ? -1 : u, Math.min(b, T)); }
    }
    return u;
  }
  // ---------- leitura do round: marcas no radar e o que o time sabia até a pausa ----------
  function lugarDe(x, y) {
    const st = window.rpSt; const rad = st && st.D && st.D.meta ? String(st.D.meta.radar) : '';
    const L = (window.CS_CALLOUTS || {})[rad] || []; let b = null, bd = 1e9;
    for (const [cx, cy, n] of L) { const d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; b = n; } }
    return b ? String(b).replace('|', ' ') : 'ponto do mapa';
  }
  const metrosPx = (d) => d * ((window.rpSt && window.rpSt.escala) || 4.4) * 0.0254;
  function captura() {
    const st = window.rpSt; if (!st || !st.svg) return;
    st.svg.select('rect.td16-cap').remove();
    if (!TR.marcando || TR.fase !== 'pergunta') return;
    st.svg.append('rect').attr('class', 'td16-cap').attr('x', -50).attr('y', -50).attr('width', 1124).attr('height', 1124)
      .style('fill', 'transparent').style('cursor', 'crosshair')
      .on('click', (ev) => {
        const [x, y] = d3.pointer(ev, st.svg.node());
        if (TR.sabe.marcas.length >= 3) TR.sabe.marcas.shift();
        TR.sabe.marcas.push({ x: +x.toFixed(1), y: +y.toFixed(1) }); desenhaMarcas(); painel();
      });
  }
  function desenhaMarcas() {
    const st = window.rpSt; if (!st || !st.svg) return;
    let g = st.svg.select('g.td16-marcas'); if (g.empty()) g = st.svg.append('g').attr('class', 'td16-marcas');
    const dados = TR.m && TR.sabe && ['pergunta', 'comentario', 'revelado'].includes(TR.fase) ? TR.sabe.marcas : [];
    const sel = g.selectAll('g').data(dados).join((en) => { const q = en.append('g'); q.append('circle').attr('r', 16); q.append('text').attr('text-anchor', 'middle').attr('dy', '0.35em'); return q; });
    sel.attr('transform', (d) => `translate(${d.x},${d.y})`); sel.select('text').text((d, i) => i + 1);
    const rc = st.svg.select('rect.td16-cap'); if (!rc.empty()) rc.raise();
  }
  // adversários cuja posição o seu time conhecia na pausa: visíveis no radar ou a última posição vista
  function conhecidos(m) {
    const st = rpDa(m); if (!st) return [];
    const o = st.idx.get(+m.r); const T = +m.tp; const eu = [...st.names].find(([, v]) => v.eu); if (!eu) return [];
    const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; }; const meu = tm(eu[0]);
    const out = [];
    for (const [p, arr] of o.players) {
      if (tm(p) === meu) continue; const n = (st.names.get(+p) || {}).nome;
      if (o.ev.some((e) => e.tipo === 'kill' && e.v === n && +e.t <= T)) continue;
      const vis = visivel(m, n, T); const u = vis ? T : ultimaVista(m, n, T); if (u == null) continue;
      let lo = null; for (const f of arr) { if (f[0] <= u) lo = f; else break; }
      if (lo && lo[4] > 0) out.push({ n, x: lo[1], y: lo[2], ha: T - u, vis });
    }
    return out;
  }
  function reaisNaPausa(m) {
    const st = rpDa(m); if (!st) return [];
    const o = st.idx.get(+m.r); const T = +m.tp; const eu = [...st.names].find(([, v]) => v.eu); if (!eu) return [];
    const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; }; const meu = tm(eu[0]);
    const out = [];
    for (const [p, arr] of o.players) {
      if (tm(p) === meu) continue; const n = (st.names.get(+p) || {}).nome;
      if (o.ev.some((e) => e.tipo === 'kill' && e.v === n && +e.t <= T)) continue;
      let lo = null; for (const f of arr) { if (f[0] <= T) lo = f; else break; }
      if (lo && lo[4] > 0 && T - lo[0] <= 3) out.push({ n, x: lo[1], y: lo[2] });
    }
    return out;
  }
  function blocoSabe(m, revelado) {
    const S = TR.sabe || { meu: '', adv: '', marcas: [] };
    const w = el('div', 'td-sabe-r'); w.append(el('b', null, 'O que você sabia × o que você reconstruiu'));
    const ul = el('ul', 'td-ul');
    const li = (t) => { const i = el('li'); i.textContent = t; ul.append(i); };
    if (S.meu !== '' || S.adv !== '') {
      const ok1 = S.meu === '' || +S.meu === +m.pre_vivos_meu, ok2 = S.adv === '' || +S.adv === +m.pre_vivos_adv;
      li(`Vivos: você disse ${S.meu === '' ? '?' : S.meu} × ${S.adv === '' ? '?' : S.adv}; o registro na pausa era ${m.pre_vivos_meu} × ${m.pre_vivos_adv} ${ok1 && ok2 ? '✓' : '✗'}.`);
    } else li(`Vivos na pausa: ${m.pre_vivos_meu} do seu time × ${m.pre_vivos_adv} adversários (você não respondeu).`);
    const K = conhecidos(m);
    if (!S.marcas.length) li(K.length ? `Você não marcou o radar. O time conhecia: ${K.map((k) => `${k.n} em ${lugarDe(k.x, k.y)} (${k.vis ? 'visível' : `visto há ${n1(k.ha)} s`})`).join('; ')}.` : 'Você não marcou o radar, e ninguém do seu time tinha um adversário no radar até a pausa.');
    S.marcas.forEach((q, i) => {
      let t = `Marca ${i + 1} (${lugarDe(q.x, q.y)}): `;
      if (!K.length) t += 'seu time não tinha visto nenhum adversário até a pausa; a marca é uma leitura sua (som, call ou tempo de round).';
      else { const b = K.map((k) => ({ ...k, d: metrosPx(Math.hypot(k.x - q.x, k.y - q.y)) })).sort((a, b) => a.d - b.d)[0];
        t += b.d <= 8 ? `bate com a posição conhecida de ${b.n} (${b.vis ? 'visível na pausa' : `visto há ${n1(b.ha)} s`}, a ${n1(b.d)} m).` : `nenhuma posição conhecida perto; a mais próxima era ${b.n} a ${n1(b.d)} m (${b.vis ? 'visível' : `visto há ${n1(b.ha)} s`}).`; }
      if (revelado) { const R = reaisNaPausa(m).map((k) => ({ ...k, d: metrosPx(Math.hypot(k.x - q.x, k.y - q.y)) })).sort((a, b) => a.d - b.d)[0];
        if (R) t += ` Revelado: na pausa, ${R.n} estava a ${n1(R.d)} m da marca, em ${lugarDe(R.x, R.y)}.`; }
      li(t);
    });
    const g = reg(m.id);
    if (g.call && g.callTxt) li(`Call registrada antes do comentário: "${g.callTxt}" (entrou como informação que você tinha).`);
    w.append(ul);
    return w;
  }
  function aplicaOculto(st, o, T) {
    const m = TR.m;
    const eu = [...st.names].find(([, v]) => v.eu); const euP = eu ? eu[0] : null;
    const tm = (p) => { const a = o.players.get(+p); return a && a.length ? a[0][5] : null; };
    const meu = tm(euP);
    st.root.classList.add('rp7-oculto', 'td13-oculto', meu === 3 ? 'rp7-ct' : 'rp7-tr');
    const nome = (p) => (st.names.get(+p) || {}).nome;
    st.gPl.selectAll('g.pl').style('display', (d) => (d && tm(d.p) !== meu && !visivel(m, nome(d.p), T) ? 'none' : null));
    for (const [p, c] of st.cards || []) c.c.style.visibility = tm(p) === meu ? '' : 'hidden';
    for (const g of [st.gShot, st.gDmg, st.gBlind, st.gTraj]) if (g) g.style('display', 'none');
    if (st.marks) st.marks.style.visibility = 'hidden';
    if (st.coachEl) st.coachEl.style.visibility = 'hidden';
    // seletores de round mostram o resultado ("vitória"/"derrota"): ficam escondidos durante a pergunta
    st.root.querySelectorAll('select').forEach((s) => { const o0 = s.options[0] ? s.options[0].text : ''; if (!/^#/.test(o0) && [...s.options].some((o) => /vit[oó]ria|derrota|venceu|perdeu/i.test(o.text))) { s.style.visibility = 'hidden'; s.dataset.td13 = '1'; } });
    // última posição conhecida de quem saiu do radar do time
    let gg = st.svg.select('g.td13-fant'); if (gg.empty()) gg = st.svg.append('g').attr('class', 'td13-fant');
    const fant = [];
    for (const [p, arr] of o.players) {
      if (tm(p) === meu) continue; const n = nome(p); if (visivel(m, n, T)) continue;
      const u = ultimaVista(m, n, T); if (u == null) continue;
      let lo = arr[0]; for (const f of arr) { if (f[0] <= u) lo = f; else break; }
      if (lo[4] <= 0) continue;
      fant.push({ p, x: lo[1], y: lo[2], s: T - u, n });
    }
    const sel = gg.selectAll('g').data(fant, (d) => d.p).join((en) => { const g = en.append('g'); g.append('circle').attr('r', 15); g.append('text').attr('text-anchor', 'middle').attr('dy', '0.35em').text('?'); g.append('text').attr('class', 'td13-ft').attr('text-anchor', 'middle').attr('y', 32); return g; });
    sel.attr('transform', (d) => `translate(${d.x},${d.y})`).style('opacity', (d) => Math.max(0.35, 1 - d.s / 12));
    sel.select('text.td13-ft').text((d) => `visto há ${n1(d.s)} s`);
    TR.oculto = true;
  }
  function tiraOculto(st) {
    st.root.classList.remove('rp7-oculto', 'td13-oculto', 'rp7-ct', 'rp7-tr');
    st.gPl.selectAll('g.pl').style('display', null);
    for (const [, c] of st.cards || []) c.c.style.visibility = '';
    for (const g of [st.gShot, st.gDmg, st.gBlind, st.gTraj]) if (g) g.style('display', null);
    if (st.marks) st.marks.style.visibility = '';
    if (st.coachEl) st.coachEl.style.visibility = '';
    st.root.querySelectorAll('select[data-td13]').forEach((s) => { s.style.visibility = ''; delete s.dataset.td13; });
    st.svg.select('g.td13-fant').remove();
    TR.oculto = false;
  }
  const antRender = window.rpExtraRender;
  window.rpExtraRender = function (st, o, T) {
    if (antRender) antRender(st, o, T);
    try {
      ferramentas(st);
      // relógio: depois do fim do round mostra +segundos; killfeed com o relógio certo (pós-plant e pós-fim)
      // relógio grande e killfeed: referência comum com a Central (window.csRelogioRef, em replay3.js)
      const ctx = window.csRelogioCtx ? window.csRelogioCtx(st.k, st.r) : null;
      const rel = ctx ? window.csRelogioRef(st.t, ctx) : null;
      if (st.clk && st.clkT && rel) {
        st.clk.classList.toggle('fim', rel.tipo === 'pos_fim');
        if (rel.tipo === 'pos_fim') { st.clkT.textContent = rel.relogio; st.clk.title = rel.txt; st.clk.classList.remove('c4'); }
      }
      if (st.feed && st.feedKey !== RX.feedKey && o && o.ev) {
        RX.feedKey = st.feedKey;
        const rec = o.ev.filter((e) => e.tipo === 'kill' && +e.t <= st.t && st.t - +e.t < 6).slice(-5);
        const rows = st.feed.querySelectorAll('.rp2-k');
        if (rows.length === rec.length && ctx) rows.forEach((row, i) => { const sp = row.querySelector('.rp2-kt'); if (sp) sp.textContent = window.csRelogioRef(+rec[i].t, ctx).relogio; });
      }
      if (RX.loop && +st.k === RX.loop.k && +st.r === RX.loop.r && T >= RX.loop.b) { st.t = RX.loop.a; }
      const m = TR.m;
      const vale = m && +st.k === +m.partida && +st.r === +m.r;
      // a pausa automática antes da sua morte (onda 3) entregaria o desfecho: fica desligada enquanto você decide
      if (st.x3) { if (vale && TR.fase !== 'revelado') { if (st.x3.pausar) { TR.pausar0 = true; st.x3.pausar = false; } if (st.x3.card) { st.x3.card.remove(); st.x3.card = null; } } else if (TR.pausar0) { st.x3.pausar = true; TR.pausar0 = false; } }
      if (vale && TR.fase !== 'revelado') {
        if (TR.fase === 'carregando' && Math.abs(st.t - TR.ini) < 1) { TR.fase = 'assistindo'; st.speed = 1; if (st.selV) st.selV.value = '1'; if (st.setPlay) st.setPlay(true); painel(); audio(m, st.t, true); }
        if (st.t >= +m.tp) { st.t = +m.tp; if (st.play && st.setPlay) st.setPlay(false); if (TR.fase === 'assistindo' || TR.fase === 'carregando') { TR.fase = 'pergunta'; painel(); audio(m, st.t, false); } }
        else if (TR.fase === 'assistindo' && TR.som && !st.play) audio(m, st.t, false);
        aplicaOculto(st, o, st.t);
      } else if (TR.oculto) tiraOculto(st);
    } catch (e) { /* o replay segue */ }
  };

  // áudio da sua gravação alinhada (Sons do lance → Gravação): toca junto com o trecho e para na pausa
  function audio(m, T, tocar) {
    const S = window.csSons; const GRv = S && S.GR;
    const g = carrega('cs-gravacoes-v1', {})[m.partida];
    TR.som = false;
    if (!g || g.offset == null || !GRv || !GRv.video || String(GRv.k) !== String(m.partida) || !S.rows) return;
    if (!tocar) { try { GRv.video.pause(); } catch (e) { /* */ } return; }
    const rr = S.rows.filter((e) => e.r === +m.r); if (!rr.length) return;
    const off = d3.median(rr, (e) => e.abs - e.t);
    GRv.video.currentTime = Math.max(0, T + off + g.offset); GRv.video.play(); TR.som = true;
    clearTimeout(GRv.para); GRv.para = setTimeout(() => { try { GRv.video.pause(); } catch (e) { /* */ } }, Math.max(0, (+m.tp - T) * 1000));
  }
  function painel() {
    const m = TR.m; if (!m) return;
    const sec = document.getElementById('replay'); if (!sec) return;
    let p = sec.querySelector('.td-painel');
    if (!p) { p = el('div', 'td-painel'); p.setAttribute('role', 'region'); p.setAttribute('aria-label', 'Treinar decisões'); const alvo = sec.querySelector('[data-draw="replay"]'); if (alvo) alvo.before(p); else sec.append(p); }
    p.replaceChildren();
    const i = TR.fila.indexOf(m);
    const h = el('div', 'td-h');
    h.append(el('b', null, `🧠 Treinar decisões · momento ${i + 1} de ${TR.fila.length}`), el('span', 'td-hs', `Partida #${m.partida} ${m.mapa} · ${rotulo(m)}`));
    const min = el('button', 'rvoltar td-minbt', p.classList.contains('td-min') ? 'abrir painel ◂' : 'recolher ▸'); min.onclick = () => { p.classList.toggle('td-min'); painel(); };
    const fecha = el('button', 'rvoltar', 'sair do treino'); fecha.onclick = encerra; h.append(min, fecha);
    p.append(h);
    if (TR.fase === 'carregando' || TR.fase === 'assistindo') {
      const gv = carrega('cs-gravacoes-v1', {})[m.partida];
      p.append(el('p', 'td-s', gv && gv.offset != null ? '🔊 Sua gravação alinhada toca junto e para na pausa (se não tocar, abra Sons do lance nesta partida).' : 'O treino é só visual: o replay mostra o que o seu time via até a pausa.'));
      p.append(el('p', 'td-p', 'Assista: o replay mostra os segundos antes da decisão, do seu lado. Inimigos só aparecem quando estavam no radar do seu time (registro de avistamento do jogo); "?" marca a última posição vista. O replay para sozinho no último instante em que ainda havia escolha.'));
      const pula = el('button', 'rp2-btn', 'Ir direto à pausa'); pula.onclick = () => { const st = window.rpSt; if (st) { st.t = +m.tp; st.render(); } }; p.append(pula);
      return;
    }
    if (TR.fase === 'pergunta') {
      p.append(el('p', 'td-p', 'Pausado no instante da escolha. Você pode voltar alguns segundos na linha do tempo, mas não passar daqui.'));
      // ---- 1. O que você sabe agora? (reconstruir a informação antes de decidir) ----
      const sb = el('details', 'td-sabe'); sb.open = true;
      sb.append(el('summary', null, '1 · O que você sabe agora? Reconstrua antes de decidir'));
      const vv = el('div', 'td-chips');
      const selN = (val, on, rot) => { const s = el('select', 'dash-select td16-n'); s.setAttribute('aria-label', rot); s.append(new Option('?', '')); for (let i = 0; i <= 5; i++) s.append(new Option(String(i), String(i))); s.value = val == null ? '' : String(val); s.onchange = () => on(s.value); return s; };
      vv.append(el('span', 'td-s', 'Vivos agora: seu time'), selN(TR.sabe.meu, (v) => { TR.sabe.meu = v; }, 'Vivos do seu time'), el('span', 'td-s', '× adversários'), selN(TR.sabe.adv, (v) => { TR.sabe.adv = v; }, 'Adversários vivos'));
      sb.append(vv);
      const mk = el('div', 'td-chips');
      const bm = el('button', 'qz-op' + (TR.marcando ? ' on' : ''), TR.marcando ? '📍 Toque no radar (até 3 marcas) · concluir' : '📍 Marcar no radar onde está a ameaça ou o último contato');
      bm.setAttribute('aria-pressed', String(!!TR.marcando));
      bm.onclick = () => { TR.marcando = !TR.marcando; captura(); painel(); };
      mk.append(bm);
      if (TR.sabe.marcas.length) { mk.append(el('span', 'td-s', TR.sabe.marcas.map((q, i) => `${i + 1}: ${lugarDe(q.x, q.y)}`).join(' · '))); const lp = el('button', 'rvoltar', 'limpar marcas'); lp.onclick = () => { TR.sabe.marcas = []; desenhaMarcas(); painel(); }; mk.append(lp); }
      sb.append(mk);
      const g0 = reg(m.id);
      const cl = el('label', 'so-chk'); const ck0 = el('input'); ck0.type = 'checkbox'; ck0.checked = !!g0.call; cl.append(ck0, document.createTextNode(' Recebi uma call aqui'));
      const ct0 = el('input', 'td-in1'); ct0.type = 'text'; ct0.placeholder = 'O que avisaram? (ex.: "bomba no B", "um no meio")'; ct0.value = g0.callTxt || ''; ct0.hidden = !ck0.checked;
      ck0.onchange = () => { ct0.hidden = !ck0.checked; setReg(m.id, { call: ck0.checked }); };
      ct0.onchange = () => setReg(m.id, { callTxt: ct0.value.trim() });
      sb.append(cl, ct0, el('p', 'td-s', 'Nada disso é obrigatório. O comentário compara sua reconstrução com o que o time de fato sabia na pausa; a call conta como informação que você tinha.'));
      p.append(sb);
      desenhaMarcas();
      const f1 = el('label', 'td-q'); f1.append(el('b', null, '2 · O que você faria agora?'));
      const t1 = el('textarea', 'td-in'); t1.rows = 2; t1.placeholder = 'Com suas palavras (ex.: esperaria o Nick chegar e daria o peek junto)'; t1.value = TR.resp;
      f1.append(t1);
      const ok = el('button', 'qz-next', 'Ver comentário'); ok.disabled = true;
      // leitura da resposta: paráfrase curta para confirmar ou corrigir antes da avaliação
      const interp = el('div', 'td-interp'); interp.setAttribute('aria-live', 'polite');
      const nomes = colegas(m).map((x) => x.n);
      const escolhe = (c, conf) => { TR.esc = c.esc; TR.leit = { esc: c.esc, par: c.par, papel: c.papel || '', quem: c.quem || null }; TR.conf = !!conf; mostraInterp(); };
      const mostraInterp = () => {
        interp.replaceChildren(); ok.disabled = !(TR.resp.trim() && TR.conf);
        if (!TR.resp.trim()) return;
        if (TR.conf && TR.leit) {
          interp.append(el('span', 'td-ok', `✓ ${TR.leit.par}`));
          const c = el('button', 'rvoltar', 'alterar leitura'); c.onclick = () => { TR.conf = false; TR.ajuda = true; mostraInterp(); }; interp.append(c);
          return;
        }
        const R = TR.ajuda ? null : interpreta(m.cat, TR.resp, nomes);
        const quem = (() => { const t = semAc(TR.resp); return nomes.find((n) => t.includes(semAc(n).replace(/[^a-z0-9 ]/g, '').split(' ')[0])) || null; })();
        if (R && R.cands.length) R.cands.forEach((c) => { c.quem = quem; });
        if (R && R.pergunta) {
          interp.append(el('b', 'td-pq', R.pergunta));
          for (const c of R.cands) { const b = el('button', 'qz-op', c.par.replace(/^Entendi que você /, '').replace(/\.$/, '')); b.onclick = () => escolhe(c, true); interp.append(b); }
        } else if (R && R.cands.length > 1) {
          interp.append(el('span', 'td-s', 'Sua frase permite mais de uma leitura. Qual é a sua?'));
          for (const c of R.cands) { const b = el('button', 'qz-op', c.par); b.onclick = () => escolhe(c, true); interp.append(b); }
        } else if (R && R.cands.length === 1) {
          const c = R.cands[0];
          interp.append(el('span', 'td-par', c.par));
          const s1 = el('button', 'qz-op', 'Sim, é isso'); s1.onclick = () => escolhe(c, true);
          const s2 = el('button', 'rvoltar', 'Não, corrigir'); s2.onclick = () => { TR.ajuda = true; TR.conf = false; mostraInterp(); };
          interp.append(s1, s2);
        } else {
          interp.append(el('span', 'td-s', TR.ajuda ? 'Escolha a leitura mais próxima do que você quis dizer (seu texto fica guardado como escreveu):' : 'Não consegui identificar a ação. Marque a mais próxima (seu texto fica guardado como escreveu):'));
          for (const [v, t] of ESCOLHAS[m.cat]) { const b = el('button', 'qz-op' + (TR.esc === v ? ' on' : ''), t); b.onclick = () => escolhe({ esc: v, par: `Você marcou: ${t.charAt(0).toLowerCase() + t.slice(1)}.`, papel: '', quem }, true); interp.append(b); }
        }
      };
      t1.oninput = () => { TR.resp = t1.value; TR.esc = null; TR.conf = false; TR.leit = null; TR.ajuda = false; mostraInterp(); };
      const aj = el('button', 'rvoltar', 'preciso de ajuda (mostrar alternativas)'); aj.onclick = () => { TR.ajuda = !TR.ajuda; TR.conf = false; mostraInterp(); };
      p.append(f1, aj, interp);
      const f2 = el('div', 'td-q'); f2.append(el('b', null, 'Qual informação mais pesou na sua decisão?'));
      const chips = el('div', 'td-chips');
      for (const [v, t] of INFOS) { const b = el('button', 'qz-op' + (TR.info === v ? ' on' : ''), t); b.setAttribute('aria-pressed', String(TR.info === v)); b.onclick = () => { TR.info = TR.info === v ? '' : v; painel(); }; chips.append(b); }
      const t2 = el('input', 'td-in1'); t2.type = 'text'; t2.placeholder = 'Ou escreva (opcional)'; t2.value = TR.infoTxt; t2.oninput = () => { TR.infoTxt = t2.value; };
      f2.append(chips, t2); p.append(f2);
      ok.title = 'Confirme a leitura da sua resposta para ver o comentário';
      ok.onclick = () => { if (!TR.conf) return; TR.marcando = false; TR.fase = 'comentario'; captura(); setReg(m.id, { resp: TR.resp, esc: TR.esc, leit: TR.leit, info: TR.info, infoTxt: TR.infoTxt, sabe: TR.sabe }); painel(); };
      p.append(ok);
      mostraInterp();
      return;
    }
    const g = reg(m.id);
    const C = comenta(m, TR.esc, TR.info, g.callTxt, TR.leit);
    if (TR.fase === 'comentario' || TR.fase === 'revelado') {
      const cm = el('div', 'td-com ' + (ROT[C.av] || 'mid'));
      cm.append(el('div', 'td-av', `Sua escolha: ${C.av}`));
      cm.append(el('div', 'td-r', `Você: "${TR.resp}"${TR.info ? ` · pesou: ${(INFOS.find((x) => x[0] === TR.info) || [])[1]}` : ''}${TR.infoTxt ? ` (${TR.infoTxt})` : ''}`));
      if (TR.leit && TR.leit.par) cm.append(el('div', 'td-r', `Leitura confirmada: ${TR.leit.par.replace(/^Entendi que /, '')}`));
      const ul = el('ul', 'td-ul');
      const li = (a, b) => { const i = el('li'); i.append(el('b', null, a + ': '), document.createTextNode(b)); ul.append(i); };
      li('O que sustentava', C.sust); li('Risco que você aceitava', C.risco || '—'); li('Alternativa plausível', C.alt || '—'); li('Qual informação mudaria a recomendação', C.muda || '—');
      cm.append(ul);
      for (const a of C.avisos) cm.append(el('p', 'td-aviso', a));
      cm.append(blocoSabe(m, TR.fase === 'revelado'));
      desenhaMarcas();
      cm.append(el('p', 'td-s', 'Mais de uma resposta pode ser boa aqui. O comentário usa só o que existia até a pausa; o desfecho ainda não entrou na conta.'));
      p.append(cm);
      setReg(m.id, { av: C.av });
    }
    if (TR.fase === 'comentario') {
      const fx = el('details', 'td-fatos'); fx.append(el('summary', null, 'Fatos até a pausa (o que dava para saber)'));
      const dl = el('dl', 'td-dl'); for (const [a, b] of fatosPre(m)) { dl.append(el('dt', null, a), el('dd', null, b)); } fx.append(dl); p.append(fx);
      const rv = el('button', 'qz-next', 'Revelar a jogada'); rv.onclick = () => { TR.fase = 'revelado'; setReg(m.id, { revelado: true }); painel(); const st = window.rpSt; if (st && st.render) st.render(); };
      p.append(rv);
      registro(p, m);
      return;
    }
    // revelado
    const rv = el('div', 'td-rev');
    rv.append(el('div', 'td-av', 'A jogada'));
    const ul = el('ul', 'td-ul'); for (const t of desfecho(m)) { const i = el('li'); i.textContent = t; ul.append(i); } rv.append(ul);
    const col = el('div', 'td-cols');
    const a = el('div', 'td-col'); a.append(el('b', null, 'O que você podia saber até a pausa'));
    const dl = el('dl', 'td-dl'); for (const [x, y] of fatosPre(m)) dl.append(el('dt', null, x), el('dd', null, y)); a.append(dl);
    const b = el('div', 'td-col'); b.append(el('b', null, 'O que só ficou evidente depois'));
    const ul2 = el('ul', 'td-ul');
    const depois = [];
    if (m.cat !== 'flash' && m.cat !== 'guardar') {
      if (m.adv) depois.push(`Quem estava no ângulo: ${m.adv}${m.lugar_adv ? ' em ' + m.lugar_adv : ''}.`);
      depois.push(m.res === 'morreu' ? trocaTxt(m) : m.res === 'venceu' ? 'Você venceu o duelo.' : 'O duelo terminou sem eliminação.');
    } else if (m.cat === 'guardar') depois.push(m.res === 'guardou' ? 'Você saiu vivo com a arma.' : m.res === 'venceu o round' ? 'O time virou o round.' : 'Você perdeu a arma.');
    else depois.push(`Efeito: ${m.res}.`);
    depois.push(m.desfecho_bom === null && m.troca_estado !== undefined ? (m.troca_estado === 'vingada_sem_par' || m.troca_estado === 'nao_aplicavel'
      ? 'Desfecho sem classificação: a sua morte não foi trocada pela regra, mas também não ficou sem resposta comprovada.'
      : 'Desfecho desconhecido: depende de a sua morte ter sido trocada, e a troca não pôde ser comprovada.')
      : m.desfecho_bom && bool(m.desfecho_bom) ? 'Desfecho favorável — o que não prova que a decisão era a melhor.' : 'Desfecho desfavorável — o que não prova que a decisão era ruim.');
    for (const t of depois) { const i = el('li'); i.textContent = t; ul2.append(i); }
    b.append(ul2); col.append(a, b); rv.append(col);
    const bts = el('div', 'td-bts');
    const v1 = el('button', 'db-mc-ver', '▸ Ver a jogada (segue do instante da escolha)'); v1.onclick = () => { const st = window.rpSt; if (st) { st.t = +m.tp; st.render(); st.setPlay(true); } };
    const v2 = el('button', 'db-mc-ver', '⤺ Voltar ao instante da escolha'); v2.onclick = () => { const st = window.rpSt; if (st) { st.t = +m.tp; st.setPlay(false); st.render(); } };
    bts.append(v1, v2);
    // ver pelo colega: segue o companheiro no radar 2D, mesma partida, round e instante, sem tirar a pausa
    for (const c of colegas(m).filter((x) => x.p != null).sort((a, b) => (a.n === m.pre_colega ? -1 : b.n === m.pre_colega ? 1 : 0)).slice(0, 4)) {
      const bb = el('button', 'db-mc-ver td-col-bt', `👁 Ver pelo colega: ${c.n}`); bb.title = 'Acompanha o colega no radar 2D no mesmo instante, mantendo a pausa. Não há vídeo em primeira pessoa do colega nesta exportação.';
      bb.onclick = () => { if (window.csSegue) window.csSegue(c.p); setTimeout(painel, 30); };
      bts.append(bb);
    }
    const UI = window.csLanceUI;
    if (m.lance && UI && UI.lancePorId && UI.lancePorId(m.lance)) {
      const l = UI.lancePorId(m.lance);
      for (const [pk, t] of [['eu', 'Lado: você'], ['adv', `Lado: ${m.adv}`], ['tudo', 'Visão completa']]) { const bb = el('button', 'db-mc-ver', t); bb.onclick = () => { const st = window.rpSt; const T = st ? st.t : +m.tp; UI.abreReplay(l, pk, T); setTimeout(painel, 50); }; bts.append(bb); }
    }
    rv.append(bts);
    p.append(rv);
    registro(p, m);
    const prox = TR.fila[i + 1];
    const nx = el('div', 'td-bts');
    if (prox) { const b2 = el('button', 'qz-next', 'Próximo momento →'); b2.onclick = () => inicia(prox, TR.fila); nx.append(b2); }
    const fim = el('button', 'rp2-btn', 'Encerrar treino'); fim.onclick = encerra; nx.append(fim);
    p.append(nx);
  }
  function registro(p, m) {
    const g = reg(m.id);
    const w = el('details', 'td-reg'); if (g.call || g.nota || g.discordo) w.open = true;
    w.append(el('summary', null, 'Registrar: call do time, observação, discordância, salvar'));
    const c1 = el('label', 'so-chk'); const ck = el('input'); ck.type = 'checkbox'; ck.checked = !!g.call; c1.append(ck, document.createTextNode(' Houve uma call do time'));
    const ct = el('input', 'td-in1'); ct.type = 'text'; ct.placeholder = 'Qual foi a call? (ex.: "roda pro B", "ele tá sozinho no meio")'; ct.value = g.callTxt || ''; ct.hidden = !ck.checked;
    ck.onchange = () => { ct.hidden = !ck.checked; setReg(m.id, { call: ck.checked }); };
    ct.onchange = () => { setReg(m.id, { callTxt: ct.value.trim() }); painel(); };
    const nt = el('textarea', 'td-in'); nt.rows = 2; nt.placeholder = 'Observação sua sobre o lance'; nt.value = g.nota || ''; nt.onchange = () => setReg(m.id, { nota: nt.value.trim() });
    const ds = el('textarea', 'td-in'); ds.rows = 2; ds.placeholder = 'Discordo do diagnóstico porque…'; ds.value = g.discordo || ''; ds.onchange = () => setReg(m.id, { discordo: ds.value.trim() });
    const sv = el('button', 'db-mc-ver', g.salvo ? '★ Salvo para rever' : '☆ Salvar para rever');
    sv.onclick = () => {
      const now = !reg(m.id).salvo; setReg(m.id, { salvo: now });
      const LSL = 'cs-lances-v1'; const l = carrega(LSL, []); const id = 'td-' + m.id;
      const i = l.findIndex((x) => x.id === id);
      if (now && i < 0) l.unshift({ id, k: +m.partida, r: +m.r, t: +m.tp, mapa: m.mapa, tema: m.cat === 'posplant' ? 'pós-plant' : m.cat, nota: `Treino: ${reg(m.id).resp || ''}`.slice(0, 140), em: new Date().toISOString() });
      if (!now && i >= 0) l.splice(i, 1);
      salva(LSL, l.slice(0, 300)); try { dash.draw('ls-lista'); } catch (e) { /* */ }
      painel();
    };
    const pb = el('button', 'db-mc-ver', '+ Playlist'); pb.onclick = () => { if (window.csPlaylist) window.csPlaylist.adiciona({ k: +m.partida, r: +m.r, t: Math.max(0, +m.tp - 3), mapa: m.mapa, rot: `#${m.partida} R${m.r} · ${CAT[m.cat]}`, nota: reg(m.id).resp || '' }); };
    const bx = el('div', 'td-bts'); bx.append(sv, pb);
    w.append(c1, ct, el('span', 'td-s', 'Observação'), nt, el('span', 'td-s', 'Discordância'), ds, bx);
    p.append(w);
  }
  // ================= contagem conferível das suas granadas =================
  const GC = { aberto: null };
  const GN = { flash: 'Flash', smoke: 'Smoke', he: 'HE', molotov: 'Molotov/incendiária', decoy: 'Decoy' };
  dash.draw('gr-contagem', (box) => {
    const G = tabela('gran_efeito'); if (!G) { box.replaceChildren(el('p', 'note', 'Carregando…')); return; }
    box.replaceChildren();
    const k = partida(); const P = (tabela('partidas') || []).find((x) => String(x.partida) === k);
    const meus = G.filter((g) => String(g.partida) === k && bool(g.eu));
    if (!meus.length) { box.append(el('p', 'note', 'Dados de granada indisponíveis para esta partida.')); return; }
    box.append(el('p', 'note', `Partida #${k}${P ? ` · ${P.mapa} ${P.placar}` : ''}. Cada número abre a lista exata do que foi contado, com o trecho no replay. Lançadas = granadas que saíram da sua mão. Quando alguma não estoura (o round acabou antes, a molotov apagou numa smoke ou estourou no ar), o motivo aparece na própria linha.`));
    const tb = el('table', 'ab-tab'); const hd = el('tr');
    ['Granada', 'Lançadas', 'Efeito registrado'].forEach((x, i) => hd.append(el('th', i === 0 || i === 2 ? 'l' : null, x)));
    // granadas que saíram da mão e não estouraram (raras): entram na contagem de lançadas, com o motivo
    const SE = (tabela('gran_sem_estouro') || []).filter((g) => String(g.partida) === k).map((g) => ({ ...g, t_lanc: g.t, destino: '—', status: g.motivo }));
    const th = el('thead'); th.append(hd); tb.append(th); const bd = el('tbody');
    const abre = (chave, lst, titulo) => { GC.aberto = GC.aberto && GC.aberto.chave === chave ? null : { chave, lst, titulo }; dash.draw('gr-contagem'); };
    const cel = (tr, n, chave, lst, titulo) => { const td = el('td'); if (n) { const b = el('button', 'td13-n' + (GC.aberto && GC.aberto.chave === chave ? ' on' : ''), String(n)); b.onclick = () => abre(chave, lst, titulo); td.append(b); } else td.textContent = '0'; tr.append(td); };
    for (const tipo of ['flash', 'smoke', 'he', 'molotov', 'decoy']) {
      const est = meus.filter((g) => g.tipo === tipo && (!g.status || g.status === 'estourou'));
      const sem = SE.filter((g) => g.tipo === tipo).concat(meus.filter((g) => g.tipo === tipo && g.status && g.status !== 'estourou'));
      const t = est.concat(sem); if (!t.length) continue;
      const tr = el('tr'); tr.append(el('td', 'l', GN[tipo]));
      cel(tr, t.length, tipo + 'L', t, `${GN[tipo]}: lançamentos`);
      const ef = el('td', 'l wrap12');
      if (tipo === 'flash') {
        const oc = d3.sum(est, (g) => +g.ocorr || 0), oi = d3.sum(est, (g) => +g.ocorr_ini || 0), oa = d3.sum(est, (g) => +g.ocorr_ali || 0);
        const ci = d3.sum(est, (g) => +g.ini_cegos || 0), ca = d3.sum(est, (g) => +g.ali_cegos || 0), eu = est.filter((g) => +g.eu_cego >= 1).length;
        ef.textContent = `${oc} ocorrências de cegueira (${oi} em inimigos, ${oa} em aliados, ${oc - oi - oa} em você). Com limiar de 1 s: ${ci} inimigos e ${ca} aliados cegos; você se cegou em ${eu} flash(es). Uma flash que pega três aliados conta 1 lançamento e 3 ocorrências.`;
      } else if (tipo === 'he' || tipo === 'molotov') {
        const di = d3.sum(est, (g) => +g.dano_ini || 0), da = d3.sum(est, (g) => +g.dano_ali || 0), zero = est.filter((g) => !+g.dano_ini).length;
        ef.textContent = `${di} de dano em inimigos e ${da} em aliados; ${zero} sem dano em inimigo (0 é um fato, não falta de dado)${tipo === 'molotov' ? '; molotov também pode valer por bloquear ou atrasar, revise o trecho' : ''}.`;
      } else if (tipo === 'smoke') ef.textContent = `duração média ${n1(d3.mean(est, (g) => num(g.dur)))} s (cobertura não é medida).`;
      else ef.textContent = '—';
      if (sem.length) { // só aparece quando alguma não estourou, com o motivo de cada uma
        const ns = el('div', 'gr-sem'); ns.textContent = (sem.length === 1 ? '1 não estourou: ' : `${sem.length} não estouraram: `) + sem.map((g) => `R${g.r} ${g.status}`).join('; ') + '.';
        ef.append(ns);
      }
      tr.append(ef); bd.append(tr);
    }
    tb.append(bd); const tw = el('div', 'tw'); tw.append(tb); box.append(tw);
    if (GC.aberto) {
      const w = el('div', 'lc11-ocs'); w.append(el('div', 'mt-h', `${GC.aberto.titulo} (${GC.aberto.lst.length})`));
      const L = el('div', 'so-lista');
      for (const g of GC.aberto.lst.slice().sort((a, b) => +a.r - +b.r || +a.t - +b.t)) {
        const it = el('div', 'so-it'); const tl = num(g.t_lanc) != null ? +g.t_lanc : +g.t;
        const det = g.tipo === 'flash' && (!g.status || g.status === 'estourou') ? ` · ${g.ocorr || 0} ocorrência(s): ${g.cegos_nomes || 'ninguém por 1 s ou mais'}` : (g.tipo === 'he' || g.tipo === 'molotov') && (!g.status || g.status === 'estourou') ? ` · dano ${g.dano_ini || 0} em inimigos${+g.dano_ali ? `, ${g.dano_ali} em aliados` : ''}` : '';
        it.append(el('span', 'so-sw', '•'), el('span', 'so-tx', `R${g.r} · ${window.csRelogio(g.partida, g.r, tl).txt} · de ${g.origem || '?'} para ${g.destino || '?'}${g.status && g.status !== 'estourou' ? ' · ' + g.status : ''}${det}`));
        const b = el('button', 'db-mc-ver', '▸'); b.title = 'Ver no replay (2 s antes do lançamento)'; b.setAttribute('aria-label', 'Ver no replay'); b.onclick = () => { window.abMostrar('replay'); window.rpIrPara(+g.r, Math.max(0, tl - 2), +g.partida, false); };
        it.append(b); L.append(it);
      }
      w.append(L); box.append(w);
    }
  });

  document.addEventListener('change', (ev) => { if (ev.target && ev.target.matches && ev.target.matches('[data-draw="ab-sel"]')) { GC.aberto = null; ['td-partida', 'gr-contagem'].forEach((n) => { try { dash.draw(n); } catch (e) { /* */ } }); } });
  // acompanhar um jogador no radar (mesma seleção do toque na ficha), preservando instante e pausa
  window.csSegue = (p) => { const st = window.rpSt; if (!st || !st.x4) return; const t = st.t, play = st.play; st.x4.sel = p; for (const [q, c] of st.cards || []) c.c.classList.toggle('rp4-sel', q === p); st.t = t; if (st.play !== play && st.setPlay) st.setPlay(play); st.render(); };
  window.csTreino = { inicia, TR, comenta, classifica, interpreta, apoioEv, trocaTxt };
})();
