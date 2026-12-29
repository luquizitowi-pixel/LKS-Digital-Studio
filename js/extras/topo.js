/* Barra de progresso da leitura e botão "Voltar ao topo". */
(function () {
  var bar = document.createElement('div');
  bar.className = 'lks-progress';
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'lks-top';
  btn.hidden = true;
  btn.setAttribute('aria-label', 'Voltar ao topo');
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 14l7-7 7 7"/></svg>';
  document.body.append(bar, btn);
  /* a altura da página é lida quando muda, não a cada quadro da rolagem */
  var max = 0;
  function measure() { max = document.documentElement.scrollHeight - innerHeight; update(); }
  /* some enquanto passa por cima dos valores dos planos; volta logo depois */
  function onPrices() {
    var prices = document.querySelectorAll('.view.is-active :is(.of-card, .of-resumo, .of-table)');
    if (!prices.length) return false; /* fora dos planos não há o que medir a cada quadro */
    var style = getComputedStyle(btn), size = 48, right = innerWidth - parseFloat(style.right), bottom = innerHeight - parseFloat(style.bottom);
    return [].some.call(prices, function (el) {
      var r = el.getBoundingClientRect();
      return r.width && r.right > right - size && r.left < right && r.bottom > bottom - size && r.top < bottom;
    });
  }
  function update() {
    bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(scrollY / max, 1) : 0) + ')';
    btn.hidden = scrollY < 400 || onPrices();
  }
  btn.addEventListener('click', function () {
    var calm = document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top: 0, behavior: calm ? 'instant' : 'smooth' });
  });
  var queued = false;
  addEventListener('scroll', function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; update(); });
  }, { passive: true });
  addEventListener('resize', measure);
  document.addEventListener('lks:view', function () { requestAnimationFrame(measure); });
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body); else measure();
})();
