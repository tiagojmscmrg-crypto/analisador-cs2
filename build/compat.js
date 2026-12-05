// Peças que o painel online define na própria página (e não nos scripts): ícones táticos, nomes no radar e ícone num grupo SVG.
window.CS_ICONS = window.CS_ICONS || {"eu": {"d": "M12 3 21 20 12 16 3 20Z", "fill": "#F2C35B"}, "aliado": {"d": "M12 5a7 7 0 1 1-.01 0Z", "fill": "#63B7D9"}, "adversario": {"d": "M12 3 21 12 12 21 3 12Z", "fill": "#EC7876"}, "smoke": {"d": "M6 19a5 5 0 0 1-1-10 6 6 0 0 1 11-2 4 4 0 0 1 5 5 3.6 3.6 0 0 1-2 7Z", "fill": "#D6DEDB"}, "flash": {"d": "M14 2 5 14h6l-1 8 9-13h-6Z", "fill": "#D6DEDB"}, "he": {"d": "M9 4h6v3l3 1 2 4-2-2C22 19 15 23 9 21 2 19 2 10 9 8Z", "fill": "#D6DEDB"}, "incendiaria": {"d": "M13 2c1 5 6 7 4 11 2-1 2-3 2-4 5 8 0 13-7 13-6 0-10-5-7-11l2-3c0 3 1 4 2 4 0-4 4-6 4-10Z", "fill": "#D6DEDB"}, "decoy": {"d": "M3 10h4l6-5v14l-6-5H3Z M16 8q4 4 0 8l2 1q5-5 0-10Z", "fill": "#D6DEDB"}, "c4": {"d": "M5 4h14q1 0 1 1v15H4V5q0-1 1-1Z M7 7v4h10V7Z", "fill": "#D6DEDB"}};
window.csRotulos = window.csRotulos || ((sel, radar, tam) => {
  const L = window.CS_CALLOUTS[String(radar || '')] || window.CS_CALLOUTS[String(radar || '').replace('_lower', '')];
  if (!L) return null;
  const g = sel.append('g').attr('class', 'cs-rotulos').style('pointer-events', 'none');
  const tx = g.selectAll('text').data(L).join('text').attr('x', (d) => d[0]).attr('y', (d) => d[1]).attr('text-anchor', 'middle');
  tx.each(function (d) {
    const p = String(d[2]).split('|');
    p.forEach((s, i) => d3.select(this).append('tspan').attr('x', d[0]).attr('dy', i ? '1.05em' : (0.35 - (p.length - 1) * 0.525) + 'em').text(s));
  });
  tx.style('font-size', (tam || 15) + 'px').style('font-weight', '700').style('fill', 'rgba(255,255,255,.62)')
    .style('paint-order', 'stroke').style('stroke', 'rgba(0,0,0,.75)').style('stroke-width', 3);
  return g;
});
window.csIcone = window.csIcone || ((sel, nome, escala) => sel.append('path').attr('class', 'ic')
  .attr('d', (r) => window.CS_ICONS[typeof nome === 'function' ? nome(r) : nome].d)
  .attr('fill-rule', 'evenodd').attr('transform', `scale(${escala || 1}) translate(-12,-12)`)
  .style('fill', (r) => window.CS_ICONS[typeof nome === 'function' ? nome(r) : nome].fill)
  .style('stroke', '#28383C').style('stroke-width', 1.2).style('stroke-linejoin', 'round'));
