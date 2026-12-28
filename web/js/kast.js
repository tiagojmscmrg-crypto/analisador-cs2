// KAST v2 nas telas (estat.kast): leitura única da qualidade e do denominador.
// - base única: kast_base (rounds presentes do jogador), a mesma do placar, do histórico, da Evolução e das notas;
// - estimado sempre identificado; indeterminado fora das médias (faixa quando há); ausente nunca vira zero;
// - agregação diz se inclui estimativa e qual a cobertura (partidas ou jogadores com valor / total).
(function () {
  const num = (v) => (v == null || v === '' || typeof v === 'boolean' || isNaN(+v) ? null : +v);
  // linha com KAST v2 que entra em média: valor e base legíveis, sem rounds indeterminados
  const usavel = (r, campo) => !!r && num(r[campo]) != null && (num(r.kast_base) || 0) > 0 && +r.kast_v === 2 && r.kast_estado !== 'indeterminado';
  // texto de um valor pontual (placar): '—', faixa 'a–b%', 'v% (est.)' ou 'v%'
  const txt = (v, r) => {
    if (num(v) == null) return '—';
    if (r && r.kast_estado === 'indeterminado' && num(r.kast_pct_max) != null && +r.kast_pct_max !== +v) return `${Math.round(+v)}–${Math.round(+r.kast_pct_max)}%`;
    return `${Math.round(+v)}%` + (r && r.kast_estado === 'estimado' ? ' (est.)' : '');
  };
  // média ponderada pela base: { pct (null sem valor), n (linhas usadas), total, est (estimadas usadas), ind, sem }
  const agrega = (rows, campo) => {
    let k = 0, b = 0, n = 0, est = 0, ind = 0;
    for (const r of rows || []) {
      if (r && r.kast_estado === 'indeterminado') ind++;
      if (!usavel(r, campo)) continue;
      k += +r[campo]; b += +r.kast_base; n++; if (r.kast_estado === 'estimado') est++;
    }
    const total = (rows || []).length;
    return { pct: b > 0 ? (100 * k) / b : null, n, total, est, ind, sem: total - n - ind };
  };
  // nota curta da agregação: '' quando tudo é verificado e coberto
  const nota = (a, unidade) => {
    const p = [];
    if (a.est) p.push(`inclui estimativa em ${a.est} de ${a.n}`);
    if (a.n < a.total) p.push(`${a.n} de ${a.total} ${unidade || 'com KAST'}`);
    return p.join('; ');
  };
  const fmtAg = (a, d = 0) => (a.pct == null ? '—' : `${(+a.pct).toFixed(d).replace('.', ',')}%` + (a.est ? ' (est.)' : '') + (a.n < a.total ? ` · ${a.n}/${a.total}` : ''));
  window.csKast = { num, usavel, txt, agrega, nota, fmtAg };
})();
