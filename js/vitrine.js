/* Vitrine: enquanto a chave da IA não está no servidor, "Criar meu site" funciona no modo guiado (js/estudio/guiado.js) e as conversas livres ficam escondidas.
   Quando a chave entra, tudo volta sozinho. O boot.js repete a última resposta antes da primeira pintura. */
(function () {
  'use strict';
  var root = document.documentElement, KEY = 'lks-vitrine';
  var swaps = [];
  function apply(on, first) {
    if (on === root.classList.contains('vitrine') && !first) return;
    root.classList.toggle('vitrine', on);
    /* data-vitrine: o texto que vale enquanto a IA está desligada */
    document.querySelectorAll('[data-vitrine]').forEach(function (n) { swaps.push([n, n.textContent, n.dataset.vitrine]); n.removeAttribute('data-vitrine'); });
    swaps.forEach(function (x) { x[0].textContent = x[on ? 2 : 1]; });
    document.dispatchEvent(new CustomEvent('lks:vitrine', { detail: { on: on } }));
  }
  window.LKS.vitrine = function () { return root.classList.contains('vitrine'); };
  apply(window.LKS.vitrine(), true);
  fetch('api/publicacao?acao=config').then(function (r) { return r.ok ? r.json() : {}; }).then(function (c) {
    /* os preços do painel valem para quem só está visitando também */
    var P = window.LKS.precos, n = c.prices;
    if (n && (n.publicacao !== P.publicacao || n.mes !== P.hospedagemMes || n.ano !== P.dominioAno)) window.LKS.mudarPrecos(n);
    if (typeof c.ia !== 'boolean') return;
    try { if (c.ia) localStorage.removeItem(KEY); else localStorage.setItem(KEY, '1'); } catch (e) { /* sem armazenamento */ }
    apply(!c.ia);
  }).catch(function () { /* sem conexão: vale a última resposta */ });
})();
