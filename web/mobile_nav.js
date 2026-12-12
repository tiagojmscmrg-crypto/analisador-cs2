/* Navegação em telas estreitas: menu "hambúrguer" que abre a barra lateral como gaveta (as demos recentes ficam dentro
   dela, fora do caminho). Em telas largas nada muda. */
(function () {
  'use strict';
  function monta() {
    const lat = document.querySelector('.hud-lat'); const faixa = document.querySelector('.topo-faixa');
    if (!lat || !faixa || faixa.querySelector('.mn-bt')) return !!(lat && faixa);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mn-bt'; b.textContent = '☰'; b.setAttribute('aria-label', 'Abrir o menu'); b.setAttribute('aria-expanded', 'false');
    const fundo = document.createElement('div'); fundo.className = 'mn-fundo'; document.body.append(fundo);
    const abre = (v) => { document.body.classList.toggle('mn-aberto', v); b.setAttribute('aria-expanded', String(v)); b.setAttribute('aria-label', v ? 'Fechar o menu' : 'Abrir o menu'); };
    b.onclick = () => abre(!document.body.classList.contains('mn-aberto'));
    fundo.onclick = () => abre(false);
    lat.addEventListener('click', (ev) => { if (ev.target.closest('.hud-it, .hud-demo')) abre(false); });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && document.body.classList.contains('mn-aberto')) abre(false); });
    faixa.prepend(b);
    return true;
  }
  if (!monta()) { const t = setInterval(() => { if (monta()) clearInterval(t); }, 300); setTimeout(() => clearInterval(t), 15000); }
})();
