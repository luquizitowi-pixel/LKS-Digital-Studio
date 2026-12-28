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
  /* a altura da página, o lugar do botão e as caixas de preço são lidos quando mudam, não a cada quadro da rolagem */
  var max = 0, right = 0, bottom = 0, size = 48, prices = [];
  function measure() {
    var style = getComputedStyle(btn);
    max = document.documentElement.scrollHeight - innerHeight;
    right = innerWidth - parseFloat(style.right); bottom = innerHeight - parseFloat(style.bottom);
    list();
    update(scrollY);
  }
  function list() { prices = [].filter.call(document.querySelectorAll('.of-card, .of-resumo, .of-table'), function (el) { return el.getClientRects().length; }); }
  /* some enquanto passa por cima dos valores dos planos; volta logo depois */
  function onPrices() {
    if (prices.some(function (el) { return !el.isConnected; })) list(); /* trocar de plano refaz os quadros */
    return prices.some(function (el) {
      var r = el.getBoundingClientRect();
      return r.width && r.right > right - size && r.left < right && r.bottom > bottom - size && r.top < bottom;
    });
  }
  function update(y) {
    var hide = y < 400 || onPrices();
    bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(y / max, 1) : 0) + ')';
    if (btn.hidden !== hide) btn.hidden = hide;
  }
  btn.addEventListener('click', function () {
    var calm = document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top: 0, behavior: calm ? 'instant' : 'smooth' });
  });
  window.LKS.aoRolar(update);
  addEventListener('resize', measure);
  document.addEventListener('lks:view', function () { requestAnimationFrame(measure); });
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body); else measure();
})();
