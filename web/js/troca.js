// Fato de troca por eliminação nas telas (Debrief, causas de morte, Coach e Replay). Nenhuma regra de troca aqui: o
// servidor grava o fato canônico (app/fato_troca.py, lendo correcoes.corrige_troca → estat.trocas, janela de 5 s) em
// kills_all.troca_fato / vinga_fato, lances.troca_fato, decisoes.troca_fato e mortes_causa.troca_fato. Este arquivo
// só LOCALIZA o fato servido e o põe em palavras. Estados: houve, vingada_sem_par, nao_houve, nao_aplicavel, incerto;
// autoria da troca: colega_vivo, auto_vinganca_postuma, colega_ja_morto, incerta.
(function () {
  const n1 = (v) => (+v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // gramática e identidade iguais às do Python (correcoes.numero / tempo / rodada / identidade, estat.ids.norm): nada
  // de coerção silenciosa — booleano, texto vazio, null, hexadecimal ou 'nan' não são número; None/''/booleano/NaN
  // são identidade AUSENTE e um número finito é identidade legítima (0 → '0')
  const RE_NUM = /^[ \t\n\r\f\v]*[-+]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][-+]?[0-9]+)?[ \t\n\r\f\v]*$/;   // ASCII estrito, como correcoes._RE_NUM
  // espaços que o str.strip() do Python remove (str.isspace), nem mais nem menos (o trim do JS remove o BOM e deixa \x1c–\x1f e \x85)
  const PY_WS = '\\t\\n\\x0b\\x0c\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
  const PY_WS_INI = new RegExp(`^[${PY_WS}]+`), PY_WS_FIM = new RegExp(`[${PY_WS}]+$`);
  // inteiro EXATO da partida (estat.ids.inteiro: decimal exato, '2.0' → 2, '1.0000000000000001' → nenhum)
  const RE_DEC = /^[ \t\n\r\f\v]*([-+]?)([0-9]*)(?:\.([0-9]*))?(?:[eE]([-+]?[0-9]+))?[ \t\n\r\f\v]*$/;
  const inteiro = (v) => {
    if (v == null || typeof v === 'boolean') return null;
    if (typeof v === 'number') return Number.isInteger(v) ? v : null;
    if (typeof v !== 'string') return null;
    const m = RE_DEC.exec(v); if (!m || (!m[2] && !m[3])) return null;
    let dig = (m[2] || '') + (m[3] || ''), pt = (m[2] || '').length + (m[4] ? +m[4] : 0);
    dig = dig.replace(/^0+/, ''); if (!dig) return 0;
    const lead = ((m[2] || '') + (m[3] || '')).length - ((m[2] || '') + (m[3] || '')).replace(/^0+/, '').length;
    pt -= lead; if (pt > 30) return null;
    if (dig.slice(Math.max(pt, 0)).replace(/0/g, '')) return null;   // sobra fração: não é inteiro
    const n = Number((m[1] === '-' ? '-' : '') + (pt > 0 ? dig.slice(0, pt).padEnd(pt, '0') : '0'));
    return Number.isSafeInteger(n) ? (n === 0 ? 0 : n) : null;
  };
  const numero = (v) => {
    if (v == null || typeof v === 'boolean') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'string' && RE_NUM.test(v)) { const n = Number(v); return isFinite(n) ? n : null; }
    return null;
  };
  const rodada = (v) => { const n = numero(v); return n != null && Number.isInteger(n) ? n : null; };
  const reprPy = (v) => {   // repr(float) do Python para identidades numéricas não inteiras
    const e = Math.floor(Math.log10(Math.abs(v)));
    if (e < -4 || e >= 16) { const [m, x] = v.toExponential().split('e'); const sx = x.startsWith('-') ? '-' : '+'; return `${m}e${sx}${x.replace(/^[-+]/, '').padStart(2, '0')}`; }
    return String(v);
  };
  const nome = (v) => {
    if (v == null || typeof v === 'boolean') return '';
    if (typeof v === 'number') return !isFinite(v) ? '' : Number.isInteger(v) ? BigInt(v).toString() : reprPy(v);
    return String(v).normalize('NFC').replace(PY_WS_INI, '').replace(PY_WS_FIM, '');   // str.strip() do Python
  };
  const TOL = 0.006;   // s: o mesmo TOL_T do servidor (lances com 3 casas, kills_all com 2)
  const quando = (dt) => (dt == null || !isFinite(+dt) ? '' : +dt === 0 ? ' no mesmo instante' : ` ${n1(dt)} s depois`);
  const incerto = (m) => ({ status: 'ok', fato: { estado: 'incerto', motivos: [m] } });

  /** Fato da morte (r, t, vítima, matador) da partida k no kills_all servido, com a MESMA regra de localização do
   *  servidor (fato_troca._Indice.acha): instante válido até TOL, mesma vítima e, se dado, mesmo matador; mais de uma
   *  linha compatível só se resolve quando as demais são repetição registrada ('duplicada').
   *  {status: 'loading' | 'ok', fato, linha?}; fora do registro: estado incerto com o motivo. */
  function fatoMorte(k, r, t, vitima, matador) {   // matador null/undefined = sem filtro (None no Python)
    const d = window.dash && dash.data('kills_all');
    if (!d || d.status === 'loading') return { status: 'loading', fato: null };
    if (d.status !== 'ok' || !Array.isArray(d.data)) return incerto('registro de eliminações indisponível');
    const kk = inteiro(k), rr = rodada(r), tt = numero(t), vv = nome(vitima);
    if (kk == null || rr == null) return incerto('partida ou round inválido');
    if (tt == null) return incerto('instante do evento inválido ou ausente');
    if (!vv) return incerto('vítima ausente no evento');
    // demo profissional, exemplo ou partida sem Debrief: o servidor não tem o registro de eliminações dela
    if (!d.data.some((x) => x && inteiro(x.partida) === kk)) return incerto('esta partida não tem o registro de eliminações analisado (demo profissional, exemplo ou partida sem Debrief)');
    let c = d.data.filter((x) => x && inteiro(x.partida) === kk && rodada(x.r) === rr && nome(x.v) === vv &&
      (matador == null || nome(x.a) === nome(matador)) && numero(x.t) != null && Math.abs(numero(x.t) - tt) <= TOL);
    if (c.length > 1) { const u = c.filter((x) => x.troca_verificavel !== 'duplicada'); if (u.length === 1) c = u; }
    if (c.length !== 1 || !c[0].troca_fato) return incerto(c.length > 1 ? 'mais de uma eliminação compatível no registro' : 'eliminação não localizada no registro de eliminações');
    return { status: 'ok', fato: c[0].troca_fato, linha: c[0] };
  }

  // ===== vocabulário único (docs/P2_TROCAS_TERMOS.md): Central, KAST, Debrief, Replay e Coach usam estes textos =====
  // troca (estatística, conta no placar) ≠ apoio de colega vivo; troca póstuma da própria vítima ≠ troca póstuma de
  // colega; vingada sem par não é falta de apoio; troca desconhecida é falta de informação, nunca erro do jogador
  const CURTO = { colega_vivo: 'trocada por colega vivo', auto_vinganca_postuma: 'troca póstuma da própria vítima',
    colega_ja_morto: 'troca póstuma de colega', incerta: 'trocada; autoria incerta' };
  const PLACAR = { trocada: 'conta esta morte como trocada', vingada_sem_par: 'conta esta morte como vingada sem par, não como trocada',
    nao_trocada: 'conta esta morte como não trocada' };
  /** Frase do placar: lê SÓ f.estatistica (a regra estatística histórica, pela ordem da lista de eliminações). Quando a
   *  camada verificável concorda, a frase é curta; quando diverge, diz o que o placar conta sem desmentir a fonte; com a
   *  troca desconhecida, a fonte não comprova o que o placar conta. Sem a marca (dados antigos) ou troca que não se
   *  aplica: nada. */
  function placar(f) {
    const e = f && f.estatistica;
    if (!PLACAR[e] || f.estado === 'nao_aplicavel') return '';
    if (f.estado === 'houve' && e === 'trocada') return ' Conta como troca no placar.';
    if (f.estado === 'vingada_sem_par' && e === 'vingada_sem_par') return ' No placar, esta morte não conta como trocada.';
    if (f.estado === 'nao_houve' && e === 'nao_trocada') return '';
    if (f.estado === 'houve' || f.estado === 'vingada_sem_par' || f.estado === 'nao_houve')
      return ` No placar, a regra estatística, que segue a ordem da lista de eliminações, ${PLACAR[e]}.`;
    return ` No placar, a regra estatística ${PLACAR[e]}; a fonte não comprova isso.`;
  }
  /** {curto, longo} do fato da morte de `vitima` por `matador` (ctx.eu = nome de quem lê, para "você"). curto é null
   *  quando o estado não pede selo na lista (sem troca, não se aplica). */
  function textos(f, ctx) {
    ctx = ctx || {};
    const ehEu = (n) => !!ctx.eu && nome(n) === nome(ctx.eu);
    const quem = (n, alt) => (!nome(n) ? alt : ehEu(n) ? 'você' : n);
    const M = quem(ctx.matador, 'o matador');
    const vEu = ehEu(ctx.vitima), temV = !!nome(ctx.vitima), V = quem(ctx.vitima, 'a vítima');
    const time = vEu ? 'seu time' : temV ? `time de ${V}` : 'time da vítima', morte = vEu ? 'da sua morte' : temV ? `da morte de ${V}` : 'da morte';
    const depois = (dt) => (dt == null || !isFinite(+dt) ? ' depois' : quando(dt));   // nunca sem o 'depois'
    const J = ctx.janela || 5;
    if (!f) return { curto: 'troca: conferindo', longo: 'Troca: conferindo o registro de eliminações…' };
    const mot = (f.motivos || []).join('; ');
    const pl = placar(f);   // o que o placar conta vem SÓ de f.estatistica (camada histórica), nunca do estado verificável
    const tr = f.troca || {};
    const por = quem(tr.por, 'alguém');
    switch (f.estado) {
      case 'houve': {
        if (!f.troca) return { curto: 'trocada; resposta não identificada',
          longo: `Trocada: alguém do ${time} eliminou ${M} a tempo, mas a fonte não permite dizer qual abate foi a resposta${mot ? ` (${mot})` : ''}.${pl}` };
        const curto = tr.autoria === 'auto_vinganca_postuma' && vEu ? 'troca póstuma sua' : (CURTO[tr.autoria] || CURTO.incerta);
        if (tr.autoria === 'colega_vivo') return { curto, longo: `Trocada por colega vivo: ${por} eliminou ${M}${depois(tr.dt)} ${morte}. Foi apoio de colega.${pl}` };
        if (tr.autoria === 'auto_vinganca_postuma') return { curto, longo: `Troca póstuma da própria vítima: ${vEu ? 'você mesmo' : temV ? V + ', a própria vítima,' : 'a própria vítima'} eliminou ${M}${tr.dt == null || !isFinite(+tr.dt) ? ' depois de morrer' : +tr.dt === 0 ? ' no mesmo instante da própria morte' : ' ' + n1(tr.dt) + ' s ' + (vEu ? 'após a sua morte' : 'após a própria morte')} (granada ou fogo). Não foi apoio de colega.${pl}` };
        if (tr.autoria === 'colega_ja_morto') return { curto, longo: `Troca póstuma de colega: ${nome(tr.por) ? por : 'um colega'}, que já tinha morrido, eliminou ${M}${depois(tr.dt)} (granada ou fogo). Não foi apoio de colega vivo.${pl}` };
        return { curto, longo: `Trocada, com autoria incerta: ${por} eliminou ${M}${depois(tr.dt)}, mas não dá para afirmar se ${nome(tr.por) ? por : 'quem eliminou'} já tinha morrido${(tr.motivos || []).length ? ` (${tr.motivos.join('; ')})` : ''}.${pl}` };
      }
      case 'vingada_sem_par': {
        const sp = f.sem_par || {};
        const smot = (sp.motivos || []).join('; ');
        const par = sp.pareada_com ? 'mas cada abate troca uma só morte, e este trocou outra morte, mais recente'
          : `mas cada abate troca uma só morte, e este ficou com outra morte; a fonte não permite dizer qual${smot ? ` (${smot})` : ''}`;
        return { curto: 'vingada sem par', longo: `Vingada sem par: ${quem(sp.por, 'alguém do ' + time)} eliminou ${M} dentro dos ${J} s, ${par}. Houve resposta: não é falta de apoio.${pl}` };
      }
      case 'nao_houve': return { curto: null, longo: `Sem troca: ninguém do ${time} eliminou ${M} nos ${J} s seguintes.${pl}` };
      case 'nao_aplicavel': return { curto: null, longo: `Troca não se aplica: ${mot || 'eliminação por aliado, suicídio ou pelo mundo'}.` };
      default: {
        const Q = f.resposta ? quem(f.resposta.por, 'alguém do ' + time) : '';
        const rp = f.resposta ? ` ${Q.charAt(0).toUpperCase() + Q.slice(1)} eliminou ${M}${depois(f.resposta.dt)}, mas não dá para afirmar se esse abate trocou esta morte ou outra.` : '';
        return { curto: 'troca desconhecida' + (mot ? `: ${mot}` : ''),
          longo: `Troca desconhecida${mot ? ` (${mot})` : ''}: a fonte não registra o suficiente para afirmar se houve troca. ${vEu ? 'Não é um erro seu' : 'Não é um erro do jogador'}: esta morte fica fora da base das taxas de troca da fonte.${rp}${pl}` };
      }
    }
  }
  /** Explicação completa do fato da morte (painéis, Debrief). */
  const frase = (f, ctx) => textos(f, ctx).longo;
  /** Rótulo curto do estado (selos e listas), sempre presente. */
  function rotulo(f, ctx) {
    if (!f) return 'troca: conferindo';
    const c = textos(f, ctx).curto;
    return c || ({ nao_houve: 'sem troca', nao_aplicavel: 'troca não se aplica' })[f.estado] || 'troca desconhecida';
  }

  // linhas das tabelas servidas (lances, mortes_causa, decisoes): estado do fato, com o valor antigo só quando a linha
  // não traz o estado (dados de exemplo antigos)
  const estado = (x) => (x && x.troca_estado !== undefined ? x.troca_estado : null);
  /** true só com troca comprovada (houve). */
  const houve = (x) => estado(x) === 'houve';
  /** true só quando a falta de troca é comprovada: "sem troca" nunca inclui vingada sem par, incerto ou não se aplica. */
  const semTroca = (x) => estado(x) === 'nao_houve';
  /** apoio tático de colega vivo (exclui as póstumas e a autoria incerta). */
  const apoio = (x) => houve(x) && x.troca_autoria === 'colega_vivo';
  /** a morte entra na base das contas de troca? só com a troca conhecida (houve ou não houve); linha antiga sem o
   *  estado conta como antes. Vingada sem par, desconhecida e não se aplica ficam fora do numerador E do denominador. */
  const conhecida = (x) => (estado(x) === null ? true : estado(x) === 'houve' || estado(x) === 'nao_houve');

  /** Nome do dono dos dados na partida k (placar servido, eu verdadeiro), ou null. */
  function euDe(k) {
    const d = window.dash && dash.data('placar');
    if (!d || d.status !== 'ok' || !Array.isArray(d.data)) return null;
    const p = d.data.filter((x) => x && inteiro(x.partida) === inteiro(k) && (x.eu === true || String(x.eu).toLowerCase() === 'true'));
    return p.length === 1 ? p[0].nome : null;
  }
  /** Frase do fato de um lance/decisão do Debrief (a morte de quem perdeu o duelo). */
  function fraseLance(l, eu) {
    if (!l || l.troca_estado == null) return null;
    const morreu = l.resultado === 'morreu';
    return frase(l.troca_fato, { vitima: morreu ? eu : l.adv, matador: morreu ? l.adv : eu, eu });
  }

  /** Complemento curto do desfecho de um lance: " · trocada por colega vivo (X)", " · vingada sem par"… */
  function resumoLance(l, eu) {
    if (!l || l.troca_estado == null || l.troca_estado === 'nao_houve') return '';
    const morreu = l.resultado === 'morreu';
    const r = rotulo(l.troca_fato, { vitima: morreu ? eu : l.adv, eu });
    return l.troca_estado === 'houve' && l.quem_troca ? ` · ${r} (${nome(l.quem_troca) === nome(eu) ? 'você' : l.quem_troca})` : ` · ${r}`;
  }

  /** Fato curto de uma causa de morte sua (mortes_causa: troca_estado, troca_autoria, sozinho). */
  function textoCausa(x) {
    const e = estado(x);
    if (e === 'houve') return { colega_vivo: 'sua morte foi trocada por colega vivo', auto_vinganca_postuma: 'troca póstuma sua: você mesmo eliminou quem te matou depois de morrer (não foi apoio de colega)',
      colega_ja_morto: 'troca póstuma de colega que já tinha morrido (não foi apoio de colega vivo)', incerta: 'sua morte foi trocada; autoria incerta' }[x.troca_autoria] || 'sua morte foi trocada; resposta não identificada';
    if (e === 'nao_houve') return String(x.sozinho).toLowerCase() === 'true' ? 'sem colega perto para trocar' : 'colega perto, mas não trocou';
    if (e === 'vingada_sem_par') return 'vingada sem par: quem te matou caiu nos 5 s seguintes, mas a troca foi contada para outra morte (não é falta de apoio)';
    if (e === 'nao_aplicavel') return 'troca não se aplica';
    return 'troca desconhecida (a fonte não registra o suficiente; não é um erro seu)';
  }

  window.csTroca = { gramatica: { numero, rodada, nome, inteiro }, fatoMorte, textos, frase, fraseLance, resumoLance, textoCausa, rotulo, estado, houve, semTroca, apoio, conhecida, euDe };
})();
