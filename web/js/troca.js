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
  const RE_NUM = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/;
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
    return String(v).normalize('NFC').trim();
  };
  const TOL = 0.006;   // s: o mesmo TOL_T do servidor (lances com 3 casas, kills_all com 2)
  const quando = (dt) => (dt == null || !isFinite(+dt) ? '' : +dt === 0 ? ' no mesmo instante' : ` ${n1(dt)} s depois`);
  const incerto = (m) => ({ status: 'ok', fato: { estado: 'incerto', motivos: [m] } });

  /** Fato da morte (r, t, vítima, matador) da partida k no kills_all servido, com a MESMA regra de localização do
   *  servidor (fato_troca._Indice.acha): instante válido até TOL, mesma vítima e, se dado, mesmo matador; mais de uma
   *  linha compatível só se resolve quando as demais são repetição registrada ('duplicada').
   *  {status: 'loading' | 'ok', fato, linha?}; fora do registro: estado incerto com o motivo. */
  function fatoMorte(k, r, t, vitima, matador) {
    const d = window.dash && dash.data('kills_all');
    if (!d || d.status === 'loading') return { status: 'loading', fato: null };
    if (d.status !== 'ok' || !Array.isArray(d.data)) return incerto('registro de eliminações indisponível');
    const kk = rodada(k), rr = rodada(r), tt = numero(t), vv = nome(vitima);
    if (kk == null || rr == null) return incerto('partida ou round inválido');
    if (tt == null) return incerto('instante do evento inválido ou ausente');
    if (!vv) return incerto('vítima ausente no evento');
    // demo profissional, exemplo ou partida sem Debrief: o servidor não tem o registro de eliminações dela
    if (!d.data.some((x) => x && rodada(x.partida) === kk)) return incerto('esta partida não tem o registro de eliminações analisado (demo profissional, exemplo ou partida sem Debrief)');
    let c = d.data.filter((x) => x && rodada(x.partida) === kk && rodada(x.r) === rr && nome(x.v) === vv &&
      (matador === undefined || nome(x.a) === nome(matador)) && numero(x.t) != null && Math.abs(numero(x.t) - tt) <= TOL);
    if (c.length > 1) { const u = c.filter((x) => x.troca_verificavel !== 'duplicada'); if (u.length === 1) c = u; }
    if (c.length !== 1 || !c[0].troca_fato) return incerto(c.length > 1 ? 'mais de uma eliminação compatível no registro' : 'eliminação não localizada no registro de eliminações');
    return { status: 'ok', fato: c[0].troca_fato, linha: c[0] };
  }

  /** Frase do fato da morte de `vitima` por `matador` (fato servido; `eu` = nome do dono, para "você"). */
  function frase(f, ctx) {
    ctx = ctx || {};
    const ehEu = (n) => !!ctx.eu && nome(n) === nome(ctx.eu);
    const quem = (n, alt) => (!nome(n) ? alt : ehEu(n) ? 'você' : n);
    const V = quem(ctx.vitima, 'a vítima'), M = quem(ctx.matador, 'o matador');
    const vEu = ehEu(ctx.vitima);
    if (!f) return 'Troca: conferindo o registro de eliminações…';
    const est = f.estatistica === 'trocada' ? ' No placar, a regra estatística conta esta morte como trocada.' : '';
    const tr = f.troca || {};
    const por = quem(tr.por, 'alguém');
    switch (f.estado) {
      case 'houve':
        if (tr.autoria === 'colega_vivo') return `Troca confirmada: ${por} eliminou ${M}${quando(tr.dt)} (${vEu ? 'seu colega' : 'colega de ' + V}, vivo, até 5 s).`;
        if (tr.autoria === 'auto_vinganca_postuma') return `Troca póstuma: ${vEu ? 'você mesmo' : 'o próprio ' + V} eliminou ${M}${quando(tr.dt)}, já depois de morrer (granada ou fogo). Conta como troca no placar, mas não foi apoio de um colega.`;
        if (tr.autoria === 'colega_ja_morto') return `Troca póstuma de colega: ${por}, já eliminado antes, eliminou ${M}${quando(tr.dt)} (granada ou fogo). Conta como troca no placar, mas não foi apoio de um colega vivo.`;
        return `Troca com autoria incerta: ${por} eliminou ${M}${quando(tr.dt)}, mas não dá para afirmar se ainda estava vivo${(tr.motivos || []).length ? ` (${tr.motivos.join('; ')})` : ''}. Conta como troca no placar.`;
      case 'vingada_sem_par': {
        const sp = f.sem_par || {};
        return `Vingada sem par: ${quem(sp.por, 'um colega')} eliminou ${M} dentro dos 5 s, mas essa troca foi contada para outra morte. Não indica falta de apoio.`;
      }
      case 'nao_houve': return `Sem troca: ninguém do ${vEu ? 'seu time' : 'time de ' + V} eliminou ${M} nos 5 s seguintes.`;
      case 'nao_aplicavel': return `Troca não se aplica: ${(f.motivos || []).join('; ') || 'eliminação fora da regra de troca'}.`;
      default: {
        const rp = f.resposta ? ` ${quem(f.resposta.por, 'Alguém do time')} eliminou ${M}${quando(f.resposta.dt)}, mas não dá para afirmar a qual morte a troca foi contada.` : '';
        return `Troca desconhecida: ${(f.motivos || []).join('; ') || 'a fonte não registra o bastante para afirmar'}.${rp}${est}`;
      }
    }
  }

  /** Rótulo curto do estado (chips e listas). */
  function rotulo(f) {
    if (!f) return 'troca: conferindo';
    if (f.estado === 'houve') return { colega_vivo: 'trocada', auto_vinganca_postuma: 'troca póstuma (da própria vítima)', colega_ja_morto: 'troca póstuma de colega', incerta: 'troca, autoria incerta' }[(f.troca || {}).autoria] || 'trocada';
    return { vingada_sem_par: 'vingada sem par', nao_houve: 'sem troca', nao_aplicavel: 'troca não se aplica', incerto: 'troca desconhecida' }[f.estado] || 'troca desconhecida';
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

  /** Nome do dono dos dados na partida k (placar servido, eu verdadeiro), ou null. */
  function euDe(k) {
    const d = window.dash && dash.data('placar');
    if (!d || d.status !== 'ok' || !Array.isArray(d.data)) return null;
    const p = d.data.filter((x) => x && rodada(x.partida) === rodada(k) && (x.eu === true || String(x.eu).toLowerCase() === 'true'));
    return p.length === 1 ? p[0].nome : null;
  }
  /** Frase do fato de um lance/decisão do Debrief (a morte de quem perdeu o duelo). */
  function fraseLance(l, eu) {
    if (!l || l.troca_estado == null) return null;
    const morreu = l.resultado === 'morreu';
    return frase(l.troca_fato, { vitima: morreu ? eu : l.adv, matador: morreu ? l.adv : eu, eu });
  }

  /** Complemento curto do desfecho de um lance: " · trocado por X", " · troca póstuma …", " · vingada sem par"… */
  function resumoLance(l) {
    if (!l || l.troca_estado == null) return '';
    if (l.troca_estado === 'houve') {
      const r = rotulo(l.troca_fato);
      return l.troca_autoria === 'colega_vivo' ? ` · ${l.resultado === 'morreu' ? 'trocado' : 'troca'} por ${l.quem_troca}` : ` · ${r} (${l.quem_troca})`;
    }
    return l.troca_estado === 'nao_houve' ? '' : ` · ${rotulo(l.troca_fato)}`;
  }

  /** Fato curto de uma causa de morte sua (mortes_causa: troca_estado, troca_autoria, sozinho). */
  function textoCausa(x) {
    const e = estado(x);
    if (e === 'houve') return { colega_vivo: 'sua morte foi trocada', auto_vinganca_postuma: 'troca póstuma: você mesmo eliminou quem te matou depois de morrer (não foi apoio de colega)',
      colega_ja_morto: 'troca póstuma de um colega já eliminado (não foi apoio de colega vivo)' }[x.troca_autoria] || 'troca com autoria incerta';
    if (e === 'nao_houve') return String(x.sozinho).toLowerCase() === 'true' ? 'sem colega perto para trocar' : 'colega perto, mas não trocou';
    if (e === 'vingada_sem_par') return 'quem te matou caiu nos 5 s seguintes, mas a troca foi contada para outra morte';
    if (e === 'nao_aplicavel') return 'troca não se aplica';
    return 'troca desconhecida';
  }

  window.csTroca = { gramatica: { numero, rodada, nome }, fatoMorte, frase, fraseLance, resumoLance, textoCausa, rotulo, estado, houve, semTroca, apoio, euDe };
})();
