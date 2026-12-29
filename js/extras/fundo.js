/* Fundo animado: fumaça, poeira de prata e o logo LKS com um reflexo que passa.
   É UMA só camada na tela (desenhada por fundo-pintor.js), para o celular não empilhar várias telas cheias. */
(function () {
  var root = document.documentElement, scenes = [];
  var PINTOR = 'js/extras/fundo-pintor.js?v=1', LOGO = new URL('assets/logo-lks.webp', document.baseURI).href;

  function state(sc) {
    var site = sc.name === 'site', el = sc.el;
    return {
      w: el.clientWidth, h: el.clientHeight,
      vw: innerWidth, vh: el.clientHeight, vmax: Math.max(innerWidth, el.clientHeight),
      dpr: Math.min(devicePixelRatio || 1, 1.25),
      light: root.classList.contains('claro'),
      still: root.classList.contains('reduce-motion'),
      faint: site && document.body.classList.contains('view-inicio') ? 0.11 : 0.24,
      /* não gasta nada com o fundo que ficou escondido atrás do menu ou do estúdio */
      run: !document.hidden && el.clientWidth > 0 && !(site && root.classList.contains('menu-open'))
    };
  }
  function update(sc) {
    var now = state(sc), key = JSON.stringify(now);
    if (key === sc.key) return;
    sc.key = key;
    sc.send(now);
  }
  function refresh() { scenes.forEach(update); }

  /* na própria página: para navegadores que não desenham em um processo separado */
  function here(sc) {
    var script = document.createElement('script');
    script.src = PINTOR;
    script.onload = function () {
      var p = window.lksPintor(sc.el, function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
      var logo = new Image();
      logo.onload = function () { p.logo(logo); };
      logo.src = LOGO;
      sc.send = p.set;
      sc.key = null; update(sc);
    };
    document.head.appendChild(script);
  }

  function scene(parent, name) {
    if (!parent) return null;
    var el = document.createElement('canvas');
    el.className = 'lks-bg lks-bg-' + name;
    el.setAttribute('aria-hidden', 'true');
    parent.appendChild(el);
    var sc = { el: el, name: name, key: null, send: function () {} };
    if (window.Worker && el.transferControlToOffscreen) {
      var worker = new Worker(PINTOR), off = el.transferControlToOffscreen();
      worker.postMessage({ canvas: off, logo: LOGO }, [off]);
      sc.send = function (s) { worker.postMessage({ state: s }); };
    } else here(sc);
    scenes.push(sc);
    if ('ResizeObserver' in window) new ResizeObserver(function () { update(sc); }).observe(el);
    update(sc);
    return sc;
  }

  scene(document.body, 'site');
  /* o fundo do menu do celular só existe depois que o menu é aberto pela primeira vez */
  var menu = null;
  new MutationObserver(function () {
    if (!menu && root.classList.contains('menu-open')) menu = scene(document.getElementById('main-nav'), 'menu');
    refresh();
  }).observe(root, { attributes: true, attributeFilter: ['class'] });

  new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', refresh);

  /* cabeçalho transparente no topo; escurece quando a página desce */
  var down = null;
  function head() { var on = scrollY > 8; if (on !== down) { down = on; root.classList.toggle('lks-scrolled', on); } }
  addEventListener('scroll', head, { passive: true });
  head();
})();
