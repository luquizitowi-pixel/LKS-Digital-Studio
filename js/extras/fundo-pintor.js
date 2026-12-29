/* Desenha o fundo (fumaça, logo com reflexo e poeira de prata) em UMA só tela.
   Roda em um processo separado (Worker), para não disputar com a rolagem e o toque.
   Em navegador sem esse recurso, o mesmo código roda na própria página. */
(function (global) {
  'use strict';
  var TAN = Math.tan(16 * Math.PI / 180), FPS = 30;

  function grains(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push([Math.random(), Math.random(), Math.random() * 1.4 + 0.5, Math.random() * 0.4 + 0.2]);
    return a;
  }
  /* vai e volta suave, como o "ease-in-out alternate" */
  function wave(t, d) { var k = (t / d) % 2; if (k > 1) k = 2 - k; return k * k * (3 - 2 * k); }

  function pintor(canvas, make) {
    var x = canvas.getContext('2d'), s = null, logo = null, art = null, puff = null, made = null;
    var group = make(1, 1), g = group.getContext('2d');
    var dust = [[grains(26), 9], [grains(16), 16]];
    var time = 0, last = 0, frame = 0;

    function prepare() {
      var key = [s.w, s.h, s.dpr, s.light, !!logo].join();
      if (key === made) return;
      made = key;
      canvas.width = Math.round(s.w * s.dpr); canvas.height = Math.round(s.h * s.dpr);
      puff = make(128, 128);
      var p = puff.getContext('2d'), rgb = s.light ? '65,59,51' : '190,196,204', r = p.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, 'rgba(' + rgb + ',.15)'); r.addColorStop(1, 'rgba(' + rgb + ',0)');
      p.fillStyle = r; p.fillRect(0, 0, 128, 128);
      art = null;
      if (!logo) return;
      var lw = Math.round(Math.min(s.w * 0.72, 460)), lh = Math.round(lw * logo.height / logo.width);
      var W = Math.round(lw * s.dpr), H = Math.round(lh * s.dpr);
      group.width = W; group.height = H;
      /* apagado, meio aceso e aceso, cada um desenhado uma única vez */
      art = { w: lw, h: lh, tones: [0.72, 0.36, 0].map(function (dark) {
        var c = make(W, H), y = c.getContext('2d');
        y.drawImage(logo, 0, 0, W, H);
        y.globalCompositeOperation = 'source-atop';
        if (dark) { y.fillStyle = 'rgba(0,0,0,' + dark + ')'; y.fillRect(0, 0, W, H); }
        if (s.light) {
          var data = y.getImageData(0, 0, W, H), d = data.data;
          for (var k = 0; k < d.length; k += 4) { d[k] = 255 - d[k]; d[k + 1] = 255 - d[k + 1]; d[k + 2] = 255 - d[k + 2]; }
          y.putImageData(data, 0, 0);
        }
        return c;
      }) };
    }

    /* faixa inclinada por onde o logo aparece mais claro */
    function band(left, width, tone) {
      var h = art.h, lean = TAN * h / 2;
      g.save();
      g.beginPath();
      g.moveTo(left + lean, 0); g.lineTo(left + width + lean, 0); g.lineTo(left + width - lean, h); g.lineTo(left - lean, h);
      g.clip();
      g.drawImage(tone, 0, 0, art.w, h);
      g.restore();
    }

    function draw() {
      if (!s || !s.w || !s.h) return;
      prepare();
      var w = s.w, h = s.h, t = s.still ? 0 : time, size = s.vmax * 0.6, edge = s.vmax * 0.2;
      x.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
      x.clearRect(0, 0, w, h);
      [[-edge, h * 0.05, 30], [w + edge - size, h * 0.35, 38], [w * 0.05, h + edge - size, 46]].forEach(function (q) {
        var k = wave(t, q[2]);
        x.drawImage(puff, q[0] + s.vw * 0.14 * k, q[1] - s.vh * 0.1 * k, size, size);
      });
      if (art) {
        var lw = art.w, travel = 2.25 * lw * ((t % 7) / 7);
        g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
        g.clearRect(0, 0, lw + 1, art.h + 1);
        g.drawImage(art.tones[0], 0, 0, lw, art.h);
        band(s.still ? 0.45 * lw : -0.675 * lw + travel, 0.45 * lw, art.tones[1]);
        band(s.still ? 0.572 * lw : -0.56 * lw + travel, 0.22 * lw, art.tones[2]);
        x.globalAlpha = s.faint;
        x.drawImage(group, (w - lw) / 2, h * 0.55 - art.h / 2, lw, art.h);
        x.globalAlpha = 1;
      }
      var step = Math.ceil(h / 2);
      dust.forEach(function (layer) {
        var rise = (t * layer[1]) % step;
        layer[0].forEach(function (p) {
          x.fillStyle = 'rgba(' + (s.light ? '29,24,19' : '226,231,236') + ',' + p[3] + ')';
          for (var n = 0; n < 3; n++) {
            var y = (p[1] + n) * step - rise;
            if (y < -2 || y > h + 2) continue;
            x.beginPath(); x.arc(p[0] * w, y, p[2], 0, 6.3); x.fill();
          }
        });
      });
    }

    /* 30 desenhos por segundo bastam para um fundo lento, e sobra folga para a rolagem */
    function loop(now) {
      frame = 0;
      if (!s || !s.run || s.still) return;
      frame = requestAnimationFrame(loop);
      if (last && now - last < 1000 / FPS - 4) return;
      if (last) time += Math.min(now - last, 100) / 1000;
      last = now;
      draw();
    }

    return {
      set: function (state) {
        s = state;
        if (s.run) draw();
        if (s.run && !s.still) { if (!frame) { last = 0; frame = requestAnimationFrame(loop); } }
        else if (frame) { cancelAnimationFrame(frame); frame = 0; }
      },
      logo: function (image) { logo = image; if (s && s.run) draw(); }
    };
  }

  if (typeof document !== 'undefined') { global.lksPintor = pintor; return; }

  var worker = null;
  onmessage = function (e) {
    var m = e.data;
    if (m.canvas) {
      worker = pintor(m.canvas, function (w, h) { return new OffscreenCanvas(w, h); });
      fetch(m.logo).then(function (r) { return r.blob(); }).then(createImageBitmap).then(worker.logo).catch(function () { /* sem logo, o resto continua */ });
    }
    if (m.state && worker) worker.set(m.state);
  };
})(this);
