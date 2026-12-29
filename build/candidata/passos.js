// Passos da validação da candidata (os mesmos no WebView2 do Windows e no Chromium da validação local).
// Cada passo é uma expressão síncrona: devolve {ok, det}. O executor espera alguns segundos entre os passos.
window.__candidata = window.__candidata || { erros: [] };
if (!window.__candidataErros) { window.__candidataErros = true; window.addEventListener('error', (e) => window.__candidata.erros.push(String(e.message || e))); }
window.__passos = {
  carregou: () => ({ ok: typeof window.abMostrar === 'function' && !!window.csTroca, det: document.title }),
  central: () => { const t = document.body.innerText; return { ok: /Central pessoal/i.test(t), det: t.slice(0, 80).replace(/\s+/g, ' ') }; },
  placar_abre: () => { window.abMostrar('placar'); return { ok: true, det: 'placar' }; },
  placar: () => { const t = document.body.innerText; return { ok: /Seu time/i.test(t) && /Time advers[aá]rio/i.test(t), det: /Equipe desconhecida/i.test(t) ? 'com equipe desconhecida' : 'sem equipe desconhecida' }; },
  igl_abre: () => { window.abMostrar('igl'); return { ok: true, det: 'igl' }; },
  igl_trades_abre: () => { const b = [...document.querySelectorAll('.igl-ni')].find((x) => x.textContent.trim() === 'Trades e jogo coletivo'); if (b) b.click(); return { ok: !!b, det: b ? 'menu' : 'sem o menu Trades' }; },
  igl_trades: () => { const t = document.body.innerText.toLowerCase(); const c = ['leitura tática', 'indicadores históricos', 'estudo de sensibilidade', 'mortes do seu time por categoria'].filter((x) => !t.includes(x)); return { ok: !c.length, det: c.length ? 'faltam: ' + c.join(', ') : 'blocos tático e histórico' }; },
  replay_abre: () => { window.abMostrar('replay'); return { ok: true, det: 'replay' }; },
  // o Replay 2D tem de estar na tela: a seção #replay visível, o radar (SVG <image> de /radar/) carregado e o round
  replay: () => { const sec = document.getElementById('replay'); const vis = !!sec && sec.offsetParent !== null;
    const im = sec ? [...sec.querySelectorAll('image, img')].find((x) => /\/radar\//.test(x.getAttribute('href') || x.getAttribute('src') || '')) : null;
    const url = im ? new URL(im.getAttribute('href') || im.getAttribute('src'), location.href).href : '';
    const carregou = !!url && performance.getEntriesByType('resource').some((e) => e.name === url && e.responseEnd > 0);
    const rd = sec ? /ROUND \d+ \/ \d+/i.test(sec.innerText) : false;
    return { ok: vis && carregou && rd, det: !sec ? 'sem a seção do Replay' : !vis ? 'Replay não visível' : !im ? 'Replay sem o radar' : !carregou ? 'radar não carregou' : !rd ? 'Replay sem o round' : 'radar e round na tela' }; },
  troca_textos: () => { const T = window.csTroca; const f = { estado: 'houve', estatistica: 'vingada_sem_par', motivos: [], troca: { autoria: 'colega_vivo', por: 'A', dt: 2 } };
    const L = T.textos(f, { vitima: 'V', matador: 'M' }).longo; return { ok: L.includes('Foi apoio de colega.') && L.includes('vingada sem par, não como trocada'), det: L.slice(0, 60) }; },
  sem_erros: () => ({ ok: !window.__candidata.erros.length, det: window.__candidata.erros.slice(0, 3).join(' | ') || 'nenhum erro de página' }),
};
window.__ordem = ['carregou', 'central', 'placar_abre', 'placar', 'igl_abre', 'igl_trades_abre', 'igl_trades', 'replay_abre', 'replay', 'troca_textos', 'sem_erros'];
true;
