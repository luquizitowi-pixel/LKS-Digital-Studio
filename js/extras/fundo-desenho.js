/* Pinta o fundo animado: fumaça, poeira de prata e o logo LKS com um reflexo que passa.
   Roda separado da página (Worker), para o desenho nunca disputar com o toque e a rolagem. Em navegador antigo, js/extras/fundo.js carrega este mesmo arquivo na própria página. */
(function (scope) {
  'use strict';
  var TAU = 6.2832, worker = typeof document === 'undefined';

  /* posição x, posição y, raio, opacidade */
  function grains(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push([Math.random(), Math.random(), Math.random() * 1.4 + 0.5, Math.random() * 0.4 + 0.2]);
    return a;
  }
  function sheet(w, h) {
    if (worker) return new OffscreenCanvas(w, h);
    var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }

  function painter(canvas) {
    var x = canvas.getContext('2d'), s = {}, logo = null, marks = null, mark = null, haze = null, puff = null, hazeAt = -1;
    var t = 0, last = 0, frame = 0, timer = 0, sharp = 1.5, slower = 0, late = 0;
    /* duas profundidades de poeira, cada uma com sua velocidade (pixels por segundo) */
    var dust = [[grains(26), 9], [grains(16), 16]];

    function build() {
      var dpr = Math.min(s.dpr, sharp);
      canvas.width = s.w * dpr; canvas.height = s.h * dpr;
      s.scale = dpr;
      /* a fumaça é só um degradê largo: cabe em um desenho oito vezes menor */
      haze = sheet(Math.ceil(s.w / 8), Math.ceil(s.h / 8));
      puff = sheet(128, 128);
      var p = puff.getContext('2d'), rgb = s.light ? '65,59,51' : '190,196,204', g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(' + rgb + ',.15)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
      p.fillStyle = g; p.fillRect(0, 0, 128, 128);
      hazeAt = -1;
      dress();
    }

    /* três versões do logo: apagado, meio aceso e aceso */
    function dress() {
      if (!logo || !s.w) return;
      var lw = Math.round(Math.min(s.w * 0.72, 460)), lh = Math.round(lw * logo.height / logo.width);
      mark = sheet(lw, lh);
      marks = [0.72, 0.36, 0].map(function (shade) {
        var c = sheet(lw, lh), m = c.getContext('2d');
        m.drawImage(logo, 0, 0, lw, lh);
        m.globalCompositeOperation = 'source-atop';
        if (shade) { m.fillStyle = 'rgba(0,0,0,' + shade + ')'; m.fillRect(0, 0, lw, lh); }
        if (!s.light) return c;
        /* tema claro: a mesma imagem, invertida, já pronta no desenho (sem filtro sobre a tela inteira) */
        var data = m.getImageData(0, 0, lw, lh), d = data.data;
        for (var k = 0; k < d.length; k += 4) { d[k] = 255 - d[k]; d[k + 1] = 255 - d[k + 1]; d[k + 2] = 255 - d[k + 2]; }
        m.putImageData(data, 0, 0);
        return c;
      });
    }

    function smoke() {
      var size = Math.max(s.vw, s.h) * 0.6, m = haze.getContext('2d');
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.clearRect(0, 0, haze.width, haze.height);
      m.scale(haze.width / s.w, haze.height / s.h);
      [[-size / 3, s.h * 0.05, 30], [s.w - size * 2 / 3, s.h * 0.35, 38], [s.w * 0.05, s.h - size * 2 / 3, 46]].forEach(function (p) {
        var k = (1 - Math.cos(Math.PI * t / p[2])) / 2; /* vai e volta, devagar nas pontas */
        m.drawImage(puff, p[0] + k * s.vw * 0.14, p[1] - k * s.vh * 0.1, size, size);
      });
      hazeAt = t;
    }

    function paint() {
      if (!s.w) return;
      /* a fumaça anda menos de dois pixels por segundo: cinco desenhos por segundo bastam */
      if (hazeAt < 0 || t - hazeAt > 0.2) smoke();
      x.setTransform(s.scale, 0, 0, s.scale, 0, 0);
      x.clearRect(0, 0, s.w, s.h);
      x.drawImage(haze, 0, 0, s.w, s.h);
      if (marks) {
        var m = mark.getContext('2d'), lw = mark.width, lh = mark.height, at = lw * ((s.still ? 0.5 : t / 7 % 1) * 2.25 - 0.45), slope = 0.2867 * lh / 2;
        m.globalCompositeOperation = 'copy';
        m.drawImage(marks[0], 0, 0);
        m.globalCompositeOperation = 'source-over';
        /* o reflexo: uma faixa inclinada larga e, dentro dela, uma estreita mais acesa */
        [0.225, 0.11].forEach(function (half, i) {
          half *= lw;
          if (at + half + slope < 0 || at - half - slope > lw) return;
          m.save(); m.beginPath();
          m.moveTo(at - half + slope, 0); m.lineTo(at + half + slope, 0); m.lineTo(at + half - slope, lh); m.lineTo(at - half - slope, lh);
          m.clip(); m.drawImage(marks[i + 1], 0, 0); m.restore();
        });
        x.globalAlpha = s.mark;
        x.drawImage(mark, (s.w - lw) / 2, s.h * 0.55 - lh / 2);
      }
      /* a poeira se repete a cada meia tela */
      var step = Math.ceil(s.h / 2);
      x.fillStyle = s.light ? 'rgb(29,24,19)' : 'rgb(226,231,236)';
      dust.forEach(function (d) {
        var gone = t * d[1] % step;
        d[0].forEach(function (p) {
          x.globalAlpha = p[3];
          for (var y = p[1] * step - gone; y < s.h + 2; y += step) if (y > -2) { x.beginPath(); x.arc(p[0] * s.w, y, p[2], 0, TAU); x.fill(); }
        });
      });
      x.globalAlpha = 1;
    }

    function pause() { return Math.max(s.pause, slower); }
    function next() { timer = 0; if (!frame) frame = requestAnimationFrame(turn); }
    function turn(now) {
      frame = 0;
      if (!s.run) { last = 0; return; }
      if (last) {
        t += Math.min(now - last, 100) / 1000;
        /* aparelho que não acompanha: menos desenhos por segundo e menos pontos, com a mesma aparência */
        late = now - last > pause() + 45 ? late + 1 : Math.max(0, late - 0.25);
        if (late > 4 && !slower) { sharp = 1; slower = 80; build(); }
      }
      last = now;
      paint();
      if (pause()) timer = setTimeout(next, pause()); else next();
    }

    /* recebe só o que mudou */
    return function (change) {
      var size = change.w && (change.w !== s.w || change.h !== s.h || change.light !== s.light), look = size || change.logo || (change.mark && change.mark !== s.mark) || ('still' in change && change.still !== s.still);
      if (change.logo) { logo = change.logo; dress(); }
      for (var k in change) if (k !== 'logo') s[k] = change[k];
      if (size) build();
      if (look) paint();
      if (s.run && !timer && !frame) next();
    };
  }

  if (worker) {
    var send = null;
    scope.onmessage = function (e) { if (e.data.canvas) send = painter(e.data.canvas); else send(e.data); };
  } else window.LKS.pintarFundo = painter;
})(this);
