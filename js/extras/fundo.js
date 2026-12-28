/* Fundo animado: diz ao desenho (js/extras/fundo-desenho.js) o tamanho da tela, o tema e quando andar.
   É um desenho só. Antes eram nove camadas grandes, uma sobre a outra, e o celular somava todas de novo a cada quadro da rolagem.
   Enquanto a página rola, o fundo espera parado; depois continua de onde estava. */
(function () {
  var root = document.documentElement, scenes = [], logo = new Image(), FILE = 'js/extras/fundo-desenho.js?v=1';
  var fine = matchMedia('(pointer: fine)').matches, rolling = false, wake = 0, menu = null;
  function light() { return root.classList.contains('claro'); }
  function still() { return root.classList.contains('reduce-motion'); }

  /* quem pinta: um Worker; sem ele, a própria página */
  function hire(canvas) {
    var queue = [], brush = null;
    if (window.Worker && canvas.transferControlToOffscreen) {
      try {
        var w = new Worker(FILE), off = canvas.transferControlToOffscreen();
        w.postMessage({ canvas: off }, [off]);
        return function (m) { w.postMessage(m); };
      } catch (e) { /* navegador que não deixa: segue na página */ }
    }
    window.LKS.tela.script(FILE).then(function () { brush = window.LKS.pintarFundo(canvas); queue.forEach(brush); }, function () { /* sem o arquivo, fica o fundo liso */ });
    return function (m) { if (brush) brush(m); else queue.push(m); };
  }

  function scene(parent, name) {
    if (!parent) return null;
    var box = document.createElement('div'), c = document.createElement('canvas'), sc = { box: box, name: name, state: '', send: null };
    box.className = 'lks-bg lks-bg-' + name;
    box.setAttribute('aria-hidden', 'true');
    box.append(c);
    parent.append(box);
    sc.send = hire(c);
    scenes.push(sc);
    giveLogo(sc);
    new ResizeObserver(function () { size(sc); }).observe(box);
    return sc;
  }
  function size(sc) {
    var w = sc.box.clientWidth, h = sc.box.clientHeight;
    if (!w || !h) return;
    sc.w = w; sc.h = h;
    sc.send({ w: w, h: h, vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio || 1, light: light(), pause: fine ? 0 : 30 }); /* no celular, cerca de 30 desenhos por segundo; no computador, todos */
    tell();
  }
  function giveLogo(sc) {
    if (!logo.naturalWidth) return;
    if (window.createImageBitmap) createImageBitmap(logo).then(function (b) { sc.send({ logo: b }); }, function () { /* o fundo segue sem o logo */ });
    else sc.send({ logo: logo });
  }

  /* anda só o fundo que está à vista, e nunca durante a rolagem */
  function shown() {
    if (document.hidden || rolling || still()) return null;
    if (root.classList.contains('menu-open')) return menu;
    return document.body.classList.contains('view-builder') ? null : scenes[0]; /* o estúdio cobre a tela inteira */
  }
  function tell() {
    var on = shown();
    scenes.forEach(function (sc) {
      if (!sc.w) return;
      var s = { run: sc === on, still: still(), mark: sc.name === 'site' && document.body.classList.contains('view-inicio') ? 0.11 : 0.24 }, key = s.run + '|' + s.still + '|' + s.mark;
      if (key !== sc.state) { sc.state = key; sc.box.dataset.anda = s.run; sc.send(s); }
    });
  }
  /* capture: vale também para as listas que rolam por dentro, como a fila de modelos */
  addEventListener('scroll', function () {
    if (!rolling) { rolling = true; tell(); }
    clearTimeout(wake);
    wake = setTimeout(function () { rolling = false; tell(); }, 300);
  }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', tell);
  document.addEventListener('lks:view', tell);

  scene(document.body, 'site');
  /* o fundo do menu do celular só existe depois que o menu é aberto pela primeira vez */
  var theme = light();
  new MutationObserver(function () {
    if (!menu && root.classList.contains('menu-open')) menu = scene(document.getElementById('main-nav'), 'menu');
    if (theme !== light()) { theme = light(); scenes.forEach(size); }
    tell();
  }).observe(root, { attributes: true, attributeFilter: ['class'] });

  /* cabeçalho transparente no topo; escurece quando a página desce */
  var down = null;
  window.LKS.aoRolar(function (y) { var on = y > 8; if (on !== down) { down = on; root.classList.toggle('lks-scrolled', on); } });

  logo.onload = function () { scenes.forEach(giveLogo); };
  logo.src = 'assets/logo-lks.png';
})();
