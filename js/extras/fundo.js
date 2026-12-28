/* Fundo animado: fumaça, poeira de prata e o logo LKS com um reflexo que passa.
   Cada camada é desenhada uma única vez; quem move é o CSS (transform), sem ocupar o processador. */
(function () {
  var root = document.documentElement, logo = new Image(), scenes = [];
  function light() { return root.classList.contains('claro'); }

  /* posição x, posição y, raio, opacidade */
  function grains(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push([Math.random(), Math.random(), Math.random() * 1.4 + 0.5, Math.random() * 0.4 + 0.2]);
    return a;
  }
  function add(parent, tag, name) {
    var el = document.createElement(tag);
    el.className = name;
    parent.appendChild(el);
    return el;
  }

  function scene(parent, name) {
    if (!parent) return null;
    var box = add(parent, 'div', 'lks-bg lks-bg-' + name), f;
    box.setAttribute('aria-hidden', 'true');
    var sc = { box: box, w: 0, h: 0, theme: null, puffs: [], layers: [], logos: [] };
    for (f = 0; f < 3; f++) sc.puffs.push(add(box, 'canvas', 'lks-smoke lks-smoke-' + f));
    /* logo apagado, e por cima duas faixas que correm mostrando o mesmo logo aceso */
    sc.mark = add(box, 'div', 'lks-logo');
    sc.logos.push(add(sc.mark, 'canvas', 'is-dim'));
    for (f = 0; f < 2; f++) sc.logos.push(add(add(sc.mark, 'div', 'lks-shine lks-shine-' + f), 'canvas', ''));
    /* duas profundidades de poeira, cada uma com sua velocidade (pixels por segundo) */
    [[grains(26), 9], [grains(16), 16]].forEach(function (d) { sc.layers.push({ el: add(box, 'canvas', 'lks-dust'), dots: d[0], speed: d[1] }); });
    scenes.push(sc);
    new ResizeObserver(function () { build(sc); }).observe(box);
    return sc;
  }

  function build(sc) {
    var w = sc.box.clientWidth, h = sc.box.clientHeight, theme = light();
    if (!w || !h) return;
    var sized = w !== sc.w || h !== sc.h, themed = theme !== sc.theme;
    if (!sized && !themed) return;
    sc.w = w; sc.h = h; sc.theme = theme;
    if (themed) sc.puffs.forEach(function (c) {
      c.width = c.height = 128;
      var x = c.getContext('2d'), rgb = theme ? '65,59,51' : '190,196,204', g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(' + rgb + ',.15)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    });
    /* a poeira se repete a cada meia tela; assim a camada tem 1,5 tela em vez de 2 */
    var step = Math.ceil(h / 2), dpr = Math.min(devicePixelRatio || 1, 1.5);
    sc.layers.forEach(function (layer) {
      var c = layer.el, x = c.getContext('2d');
      c.width = w * dpr; c.height = step * 3 * dpr;
      c.style.height = step * 3 + 'px';
      c.style.animationDuration = step / layer.speed + 's';
      x.scale(dpr, dpr);
      layer.dots.forEach(function (p) {
        x.fillStyle = 'rgba(' + (theme ? '29,24,19' : '226,231,236') + ',' + p[3] + ')';
        for (var n = 0; n < 3; n++) { x.beginPath(); x.arc(p[0] * w, (p[1] + n) * step, p[2], 0, 6.3); x.fill(); }
      });
    });
    drawLogo(sc);
  }

  function drawLogo(sc) {
    if (!logo.naturalWidth || !sc.w) return;
    var lw = Math.round(Math.min(sc.w * 0.72, 460)), lh = Math.round(lw * logo.naturalHeight / logo.naturalWidth);
    sc.mark.style.width = lw + 'px'; sc.mark.style.height = lh + 'px';
    sc.logos.forEach(function (c, i) {
      c.width = lw; c.height = lh;
      var x = c.getContext('2d');
      x.drawImage(logo, 0, 0, lw, lh);
      x.globalCompositeOperation = 'source-atop';
      if (i < 2) { x.fillStyle = i ? 'rgba(0,0,0,.36)' : 'rgba(0,0,0,.72)'; x.fillRect(0, 0, lw, lh); }
      if (!sc.theme) return;
      /* tema claro: a mesma imagem, invertida, já pronta no desenho (sem filtro sobre a tela inteira) */
      var data = x.getImageData(0, 0, lw, lh), d = data.data;
      for (var k = 0; k < d.length; k += 4) { d[k] = 255 - d[k]; d[k + 1] = 255 - d[k + 1]; d[k + 2] = 255 - d[k + 2]; }
      x.putImageData(data, 0, 0);
    });
  }

  scene(document.body, 'site');
  /* o fundo do menu do celular só existe depois que o menu é aberto pela primeira vez */
  var menu = null;
  new MutationObserver(function () {
    if (!menu && root.classList.contains('menu-open')) menu = scene(document.getElementById('main-nav'), 'menu');
    if (scenes[0].theme !== null && scenes[0].theme !== light()) scenes.forEach(build);
  }).observe(root, { attributes: true, attributeFilter: ['class'] });

  /* cabeçalho transparente no topo; escurece quando a página desce */
  var down = null;
  function head() { var on = scrollY > 8; if (on !== down) { down = on; root.classList.toggle('lks-scrolled', on); } }
  addEventListener('scroll', head, { passive: true });
  head();

  logo.onload = function () { scenes.forEach(drawLogo); };
  logo.src = 'assets/logo-lks.webp';
})();
