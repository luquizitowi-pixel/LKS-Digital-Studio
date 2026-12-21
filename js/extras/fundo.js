/* Fundo animado: fumaça, poeira de prata e o logo LKS com um reflexo que passa. */
(function () {
  var root = document.documentElement;
  var media = matchMedia('(prefers-reduced-motion: reduce)');
  var logo = new Image();
  var smoke = document.createElement('canvas');
  smoke.width = smoke.height = 256;
  var s = smoke.getContext('2d');
  var g = s.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(190,196,204,.15)');
  g.addColorStop(1, 'rgba(190,196,204,0)');
  s.fillStyle = g;
  s.fillRect(0, 0, 256, 256);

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

  var scenes = [];

  /* Cada camada é desenhada uma vez; quem move é o CSS, que não trava na rolagem. */
  function scene(parent, name, isMenu) {
    if (!parent) return;
    var box = add(parent, 'div', 'lks-bg lks-bg-' + name);
    box.setAttribute('aria-hidden', 'true');
    var sc = { box: box, menu: isMenu, w: 0, h: 0, smoke: [], layers: [] };
    for (var f = 0; f < 3; f++) {
      var puff = add(box, 'canvas', 'lks-smoke lks-smoke-' + f);
      puff.width = puff.height = 256;
      puff.getContext('2d').drawImage(smoke, 0, 0);
    }
    sc.logo = add(box, 'canvas', 'lks-logo');
    /* duas profundidades de poeira, cada uma com sua velocidade (pixels por segundo) */
    [[grains(50), 9], [grains(30), 16]].forEach(function (d) {
      sc.layers.push({ el: add(box, 'canvas', 'lks-dust'), dots: d[0], speed: d[1] });
    });
    scenes.push(sc);
    new ResizeObserver(function () { build(sc); }).observe(box);
  }

  function build(sc) {
    var w = sc.box.clientWidth, h = sc.box.clientHeight;
    if (!w || !h || (w === sc.w && h === sc.h)) return;
    sc.w = w; sc.h = h;
    sc.layers.forEach(function (layer) {
      var c = layer.el;
      /* mais nítido em telas de celular: pontos pequenos não "piscam" ao se mover */
      var dpr = Math.min(devicePixelRatio || 1, 2);
      c.width = w * dpr;
      c.height = h * 2 * dpr;
      c.style.height = h * 2 + 'px';
      c.style.animationDuration = h / layer.speed + 's';
      var ctx = c.getContext('2d');
      ctx.scale(dpr, dpr);
      layer.dots.forEach(function (p) {
        ctx.fillStyle = 'rgba(226,231,236,' + p[3] + ')';
        /* repete a mesma poeira na metade de baixo para o ciclo não ter emenda */
        [0, h].forEach(function (off) {
          ctx.beginPath();
          ctx.arc(p[0] * w, p[1] * h + off, p[2], 0, 6.3);
          ctx.fill();
        });
      });
    });
    drawLogo(sc, clock());
  }

  function drawLogo(sc, t) {
    if (!logo.naturalWidth || !sc.w) return;
    var lw = Math.round(Math.min(sc.w * 0.72, 460));
    var lh = Math.round(lw * logo.naturalHeight / logo.naturalWidth);
    var c = sc.logo;
    if (c.width !== lw || c.height !== lh) { c.width = lw; c.height = lh; }
    var x = c.getContext('2d');
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, lw, lh);
    x.drawImage(logo, 0, 0, lw, lh);
    var pos = (t % 7) / 7 * lw * 3 - lw;
    var band = x.createLinearGradient(pos, 0, pos + lw * 0.45, lh * 0.3);
    band.addColorStop(0, 'rgba(0,0,0,.72)');
    band.addColorStop(0.5, 'rgba(0,0,0,0)');
    band.addColorStop(1, 'rgba(0,0,0,.72)');
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = band;
    x.fillRect(0, 0, lw, lh);
  }

  function still() { return media.matches || root.classList.contains('reduce-motion'); }
  function clock() { return still() ? 3.5 : performance.now() / 1000; }

  scene(document.body, 'site', false);
  scene(document.getElementById('main-nav'), 'menu', true);

  /* só o pequeno logo é redesenhado, para o reflexo passar */
  var last = 0;
  function loop(ms) {
    requestAnimationFrame(loop);
    if (ms - last < 50 || still()) return;
    last = ms;
    var open = root.classList.contains('menu-open');
    scenes.forEach(function (sc) { if (sc.menu === open) drawLogo(sc, ms / 1000); });
  }

  /* cabeçalho transparente no topo; escurece quando a página desce */
  function head() { root.classList.toggle('lks-scrolled', scrollY > 8); }
  addEventListener('scroll', head, { passive: true });
  head();

  logo.onload = function () { scenes.forEach(function (sc) { drawLogo(sc, clock()); }); };
  logo.src = 'assets/logo-lks.png';
  requestAnimationFrame(loop);
})();
