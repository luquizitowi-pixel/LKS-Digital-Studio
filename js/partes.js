/* Liga o restante do site em partes: a primeira tela aparece antes, e nada muda de ordem.
   Na página inicial, espera a imagem principal; em qualquer outra área, ou ao primeiro toque, carrega na hora. */
(function () {
  'use strict';
  var parts = Array.prototype.slice.call(document.querySelectorAll('script[data-parte]'));
  var started = false, ready = false, wanted = null;
  var inicio = function () { return /^(#\/?(inicio)?)?$/.test(location.hash); };
  function done() {
    ready = true;
    var view = document.querySelector('.view.is-active');
    if (view) document.dispatchEvent(new CustomEvent('lks:view', { detail: { view: view.getAttribute('data-view') } }));
    document.documentElement.classList.add('lks-pronto');
    if (wanted) { var link = wanted; wanted = null; link.click(); }
  }
  function start() {
    if (started) return;
    started = true;
    parts.forEach(function (p, i) {
      var s = document.createElement('script');
      s.src = p.getAttribute('data-src');
      s.async = false; /* executa na ordem da lista */
      if (i === parts.length - 1) s.onload = s.onerror = done;
      document.body.appendChild(s);
    });
  }
  /* "Começar agora" tocado antes da hora: o pedido é guardado e repetido assim que tudo estiver ligado */
  document.addEventListener('click', function (e) {
    var link = !ready && e.target.closest && e.target.closest('a[data-ideia]');
    if (!link) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    wanted = link;
    start();
  }, true);
  ['pointerdown', 'keydown', 'hashchange'].forEach(function (type) { addEventListener(type, start, { once: true, capture: true, passive: true }); });
  if (!inicio()) return start();
  var hero = document.querySelector('.ring3d img');
  var go = function () { requestAnimationFrame(function () { setTimeout(start, 0); }); };
  if (!hero || hero.complete) go(); else { hero.addEventListener('load', go); hero.addEventListener('error', go); }
  setTimeout(start, 2500); /* aba em segundo plano ou imagem lenta não atrasam o site */
})();
