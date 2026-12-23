/* Cenas dos modelos de site: ilustrações completas, desenhadas aqui, que seguem as cores de cada projeto e se mexem.
   Usado no navegador e no servidor. Os textos SVG são fixos; nada vem do cliente nem da IA. As cores e os movimentos estão em css/site.css. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./site-projeto'));
  else root.LKS.modelos = make(root.LKS.projeto);
})(typeof window === 'undefined' ? this : window, function (P) {
  'use strict';
  var W = 800, H = 600;

  /* ---------- Peças ---------- "~" vira o prefixo do modelo. Cor: p s a b u (as cinco do site) + L LL D DD; w branco, k preto. */
  function n(v) { return String(Math.round(v * 10) / 10); }
  function many(count, f) { var out = ''; for (var i = 0; i < count; i++) out += f(i); return out; }
  function paint(c) { return c.charAt(0) === '#' ? 'fill="url(#~' + c.slice(1) + ')"' : 'class="c-' + c + '"'; }
  function op(o) { return o === undefined ? '' : ' opacity="' + n(o * 10) / 10 + '"'; }
  function circ(x, y, r, c, o) { return '<circle cx="' + n(x) + '" cy="' + n(y) + '" r="' + n(r) + '" ' + paint(c) + op(o) + '/>'; }
  function oval(x, y, rx, ry, c, o) { return '<ellipse cx="' + n(x) + '" cy="' + n(y) + '" rx="' + n(rx) + '" ry="' + n(ry) + '" ' + paint(c) + op(o) + '/>'; }
  function rect(x, y, w, h, c, r, o) { return '<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" rx="' + n(r || 0) + '" ' + paint(c) + op(o) + '/>'; }
  function path(d, c, o) { return '<path d="' + d + '" ' + paint(c) + op(o) + '/>'; }
  /* traço: cor, largura, opacidade, movimento */
  function line(d, c, w, o, move) { return '<path d="' + d + '" class="k-' + c + (move ? ' ' + move : '') + '" stroke-width="' + n(w || 2) + '"' + op(o) + '/>'; }
  function group(move, body, at, o) { var g = '<g' + (move ? ' class="' + move + '"' : '') + op(o) + '>' + body + '</g>'; return at ? '<g transform="' + at + '">' + g + '</g>' : g; }
  function stops(list) { var s = list.split(' '); return s.map(function (c, i) { var x = c.split('/'); return '<stop offset="' + n(x[2] === undefined ? i / (s.length - 1) * 100 : Number(x[2])) + '%" class="c-' + x[0] + '"' + (x[1] === undefined || x[1] === '' ? '' : ' stop-opacity="' + x[1] + '"') + '/>'; }).join(''); }
  /* degradê: de cima para baixo; dir "h" na horizontal, "d" na diagonal */
  function grad(id, list, dir) { return '<linearGradient id="~' + id + '" x1="0" y1="0" x2="' + (dir ? 1 : 0) + '" y2="' + (dir === 'h' ? 0 : 1) + '">' + stops(list) + '</linearGradient>'; }
  function glow(id, list, x, y, r) { return '<radialGradient id="~' + id + '" cx="' + (x === undefined ? 0.5 : x) + '" cy="' + (y === undefined ? 0.5 : y) + '" r="' + (r || 0.5) + '">' + stops(list) + '</radialGradient>'; }
  function blur(id, d) { return '<filter id="~' + id + '" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + d + '"/></filter>'; }
  function soft(id, body, o) { return '<g filter="url(#~' + id + ')"' + op(o) + '>' + body + '</g>'; }
  var sky = function (c) { return rect(0, 0, W, H, c); };
  function ridge(r, y, amp, count, round) {
    var d = 'M-40 ' + H + 'V' + n(y), step = (W + 80) / count, px = -40, py = y;
    for (var i = 1; i <= count; i++) {
      var x = -40 + i * step, ny = y + (r() - 0.5) * amp * 2 * (round ? 1 : i % 2 ? -0.3 : 1);
      d += round ? 'C' + n(px + step / 2) + ' ' + n(py) + ' ' + n(x - step / 2) + ' ' + n(ny) + ' ' + n(x) + ' ' + n(ny) : 'L' + n(x - step * 0.35) + ' ' + n((py + ny) / 2 - amp * 0.18 * r()) + 'L' + n(x) + ' ' + n(ny);
      px = x; py = ny;
    }
    return d + 'V' + H + 'Z';
  }
  function wave(y, a, len, phase, bottom) {
    var d = 'M-120 ' + n(y);
    for (var x = -120; x < W + 120; x += len) d += 'q' + n(len / 4) + ' ' + n(-a * phase) + ' ' + n(len / 2) + ' 0t' + n(len / 2) + ' 0';
    return d + 'V' + (bottom || H) + 'H-120Z';
  }
  function pine(x, y, s, c) { return path(many(4, function (i) { var w = (18 + i * 9) * s, t = y - (100 - i * 24) * s; return 'M' + n(x) + ' ' + n(t - 22 * s) + 'L' + n(x + w) + ' ' + n(t + 26 * s) + 'H' + n(x - w) + 'Z'; }) + 'M' + n(x - 3 * s) + ' ' + n(y - 6 * s) + 'h' + n(6 * s) + 'v' + n(14 * s) + 'h' + n(-6 * s) + 'Z', c); }
  function birds(list, c) { return list.map(function (b, i) { return group('mo-drift v' + (i % 4 + 1), line('M' + b[0] + ' ' + b[1] + 'q' + b[2] * 0.6 + ' ' + -b[2] * 0.7 + ' ' + b[2] + ' 0q' + b[2] * 0.4 + ' ' + -b[2] * 0.7 + ' ' + b[2] + ' 0', c, 2.4)); }).join(''); }
  function leaf(x, y, len, w, turn, c, vein, move) { return group(move || '', path('M0 0C' + n(w) + ' ' + n(-len * 0.3) + ' ' + n(w * 0.8) + ' ' + n(-len * 0.8) + ' 0 ' + n(-len) + 'C' + n(-w * 0.8) + ' ' + n(-len * 0.8) + ' ' + n(-w) + ' ' + n(-len * 0.3) + ' 0 0Z', c) + (vein ? line('M0 0V' + n(-len * 0.94) + many(5, function (i) { var t = -len * (0.16 + i * 0.15), k = w * (0.62 - i * 0.07); return 'M0 ' + n(t) + 'L' + n(k) + ' ' + n(t - len * 0.12) + 'M0 ' + n(t) + 'L' + n(-k) + ' ' + n(t - len * 0.12); }), vein, 1.4, 0.6) : ''), 'translate(' + n(x) + ' ' + n(y) + ') rotate(' + n(turn) + ')'); }
  function steam(x, y, h, c, o) { return many(3, function (i) { var a = x + (i - 1) * 26; return line('M' + a + ' ' + y + 'c-22 ' + n(-h * 0.25) + ' 22 ' + n(-h * 0.45) + ' 0 ' + n(-h * 0.7) + 's16 ' + n(-h * 0.2) + ' 6 ' + n(-h * 0.36), c, 5, o || 0.45, 'mo-steam v' + (i + 1)); }); }
  function dots(r, count, x, y, w, h, size, c, o, move) { return many(count, function (i) { return group((move || 'mo-twinkle') + ' v' + (i % 4 + 1), circ(x + r() * w, y + r() * h, size * (0.4 + r() * 0.8), c, o)); }); }
  function cloud(x, y, s, c, o) { return group('mo-drift v' + (Math.round(x) % 4 + 1), oval(0, 0, 70 * s, 20 * s, c) + circ(-26 * s, -12 * s, 24 * s, c) + circ(8 * s, -20 * s, 32 * s, c) + circ(38 * s, -8 * s, 20 * s, c), 'translate(' + x + ' ' + y + ')', o); }
  function isoBox(x, y, w, d, h, top, left, right) { var a = w * 0.866, b = w / 2, c = d * 0.866, e = d / 2; return path('M' + n(x) + ' ' + n(y - h) + 'l' + n(a) + ' ' + n(b) + 'l' + n(-c) + ' ' + n(e) + 'l' + n(-a) + ' ' + n(-b) + 'Z', top) + path('M' + n(x - c) + ' ' + n(y - h + e) + 'l' + n(a) + ' ' + n(b) + 'v' + n(h) + 'l' + n(-a) + ' ' + n(-b) + 'Z', left) + path('M' + n(x + a) + ' ' + n(y - h + b) + 'l' + n(-c) + ' ' + n(e) + 'v' + n(h) + 'l' + n(c) + ' ' + n(-e) + 'Z', right); }

  /* ---------- Cenas ---------- cada uma devolve [definições, desenho] */
  var SCENES = {
    alvorada: function (r) {
      var tones = ['#m1', '#m2', '#m3', '#m4'];
      return [grad('sky', 'sDD s aL aLL') + glow('sun', 'w/1 aLL/.9 aL/.35 a/0') + grad('m1', 's/.75 aLL/.6') + grad('m2', 'pL/.95 sL/.8') + grad('m3', 'p pL') + grad('m4', 'pD pDD') + grad('mist', 'w/0 w/.55 w/0'),
        sky('#sky') + circ(400, 290, 250, '#sun') + group('mo-glow', circ(400, 290, 62, 'w', 0.95)) +
        group('mo-spin', many(18, function (i) { return line('M400 ' + (200 - i % 2 * 14) + 'V150', 'aLL', 2, 0.6).replace('/>', ' transform="rotate(' + i * 20 + ' 400 290)"/>'); }), '', 0.7) +
        cloud(170, 130, 0.9, 'w', 0.5) + cloud(640, 95, 0.7, 'w', 0.45) + birds([[250, 190, 16], [292, 170, 12], [520, 150, 14], [556, 178, 10]], 'pDD') +
        [330, 390, 450, 520].map(function (y, i) { return path(ridge(r, y, 74 - i * 8, 7 + i, i > 2), tones[i]) + (i < 3 ? group('mo-drift v' + (i + 1), rect(-120, y + 4, 1040, 70, '#mist', 0, 0.8)) : ''); }).join('') +
        many(15, function (i) { return pine(i * 58 + r() * 26 - 10, 600 - Math.abs(7 - i) * 1.5, 0.7 + r() * 0.75, 'pDD'); })];
    },
    fornada: function (r) {
      var wheat = function (x, y, turn, s, m) { return group('mo-sway ' + m, line('M0 0Q8 -90 0 -190', 'aD', 4) + many(8, function (i) { var t = -78 - i * 15; return leaf(0, t, 30, 9, 38, '#gold') + leaf(0, t, 30, 9, -38, '#gold'); }) + leaf(0, -188, 34, 9, 0, '#gold'), 'translate(' + x + ' ' + y + ') rotate(' + turn + ') scale(' + s + ')'); };
      var loaf = function (x, y, s, turn) { return group('', oval(0, 62, 178, 24, 'pDD', 0.35) + path('M-170 34C-182 -40 -96 -96 0 -96S182 -40 170 34C166 66 -166 66 -170 34Z', '#crust') + path('M-150 -8C-128 -62 -70 -86 0 -88S128 -62 150 -8C96 -44 -96 -44 -150 -8Z', 'aLL', 0.35) + many(4, function (i) { var a = -98 + i * 62; return path('M' + a + ' 6C' + (a - 8) + ' -34 ' + (a + 14) + ' -62 ' + (a + 40) + ' -78C' + (a + 36) + ' -46 ' + (a + 26) + ' -16 ' + a + ' 6Z', '#cut') + line('M' + a + ' 6C' + (a - 8) + ' -34 ' + (a + 14) + ' -62 ' + (a + 40) + ' -78', 'pD', 2, 0.5); }), 'translate(' + x + ' ' + y + ') rotate(' + turn + ') scale(' + s + ')'); };
      return [grad('wall', 'sD s aL') + glow('oven', 'aLL/1 a/.7 s/0') + grad('crust', 'aL a s sD') + grad('cut', 'aLL bLL') + grad('gold', 'aL a aD') + grad('wood', 'sL s pL') + grad('beam', 'w/.5 w/0', 'd'),
        sky('#wall') + many(5, function (i) { return many(9, function (j) { return rect(j * 98 - (i % 2) * 49 - 10, i * 56 + 8, 90, 48, j % 3 === i % 3 ? 'sL' : 'sD', 5, 0.24); }); }) +
        path('M240 400V210a160 160 0 0 1 320 0V400Z', 'pDD') + path('M262 400V214a138 138 0 0 1 276 0V400Z', '#oven') + group('mo-glow', circ(400, 330, 120, 'aL', 0.5)) +
        many(6, function (i) { return group('mo-flame v' + (i % 4 + 1), path('M0 0C-24 -30 -4 -54 2 -92C22 -54 30 -28 0 0Z', i % 2 ? 'aLL' : 'a', 0.9), 'translate(' + (312 + i * 36) + ' 400) scale(' + (0.8 + r() * 0.5) + ')'); }) +
        rect(-10, 396, 820, 210, '#wood') + many(9, function (i) { return line('M-10 ' + (414 + i * 21) + 'C200 ' + n(408 + i * 21 + r() * 14) + ' 560 ' + n(420 + i * 21 - r() * 14) + ' 810 ' + (412 + i * 21), 'pD', 1.6, 0.25); }) +
        path('M-10 -10H300L60 610H-10Z', '#beam', 0.5) + wheat(140, 560, -26, 1.25, 'v1') + wheat(180, 580, -8, 1.05, 'v2') + wheat(664, 566, 24, 1.25, 'v3') + wheat(622, 584, 8, 1, 'v4') +
        loaf(400, 452, 1, -4) + loaf(282, 520, 0.62, 8) + loaf(526, 526, 0.6, -10) + steam(400, 340, 130, 'w', 0.5) + dots(r, 34, 80, 60, 640, 420, 3, 'w', 0.7)];
    },
    mare: function (r) {
      var sea = ['#w1', '#w2', '#w3', '#w4'];
      return [grad('sky', 'pL sL aLL') + glow('sun', 'w aLL/.8 aL/0') + grad('w1', 's pL') + grad('w2', 'pL p') + grad('w3', 'p pD') + grad('w4', 'pD pDD') + grad('sail', 'w bD', 'h') + grad('hull', 'aL aD'),
        sky('#sky') + circ(400, 236, 210, '#sun') + circ(400, 236, 58, 'w') + cloud(150, 120, 1, 'w', 0.8) + cloud(628, 84, 0.8, 'w', 0.7) + cloud(720, 190, 0.6, 'w', 0.55) + birds([[232, 200, 15], [270, 180, 11], [566, 220, 13]], 'pD') +
        path('M-20 330C70 268 140 282 200 330Z', 'pL', 0.8) + path('M590 332C660 254 760 270 830 332Z', 'pL', 0.65) + rect(-10, 322, 820, 290, '#w1') +
        many(13, function (i) { var w = 130 - i * 4 + r() * 60; return group('mo-twinkle v' + (i % 4 + 1), rect(400 - w / 2, 330 + i * 14, w, 4, 'w', 2, 0.55 - i * 0.03)); }) +
        many(4, function (i) { return group(i % 2 ? 'mo-tide v2' : 'mo-tide-back v3', path(wave(376 + i * 52, 16 + i * 5, 190 + i * 40, 1), sea[i], 0.94) + line(wave(376 + i * 52, 16 + i * 5, 190 + i * 40, 1).split('V')[0], 'w', 2.5, 0.5)) + (i === 0 ? group('mo-bob', path('M-74 0C-60 40 60 40 82 0Z', '#hull') + line('M0 0V-190', 'pDD', 5) + path('M8 -186C76 -120 90 -60 78 -14H8Z', '#sail') + path('M-8 -160C-52 -110 -66 -60 -60 -14H-8Z', 'w', 0.85) + path('M0 -190l30 10l-30 10Z', 'a') + line('M-66 12C-30 22 40 22 72 12', 'w', 3, 0.7), 'translate(400 408) scale(1.12)') : ''); }) +
        many(16, function (i) { return group('mo-twinkle v' + (i % 4 + 1), oval(r() * 800, 430 + r() * 160, 14 + r() * 26, 2.4, 'w', 0.5)); })];
    },
    folhagem: function (r) {
      var monstera = function (x, y, s, turn, c, m) {
        var half = function (k) { return many(5, function (i) { var t = -34 - i * 40, w = [96, 118, 112, 84, 46][i]; return 'C' + n(k * w * 0.7) + ' ' + n(t + 26) + ' ' + n(k * w) + ' ' + n(t + 10) + ' ' + n(k * w) + ' ' + n(t - 14) + 'Q' + n(k * w * 0.72) + ' ' + n(t - 12) + ' ' + n(k * 30) + ' ' + n(t - 22); }); };
        var side = function (k) { return 'M0 0' + half(k) + 'Q' + n(k * 14) + ' -226 0 -246Z'; };
        return group('mo-sway ' + m, path(side(1), c) + path(side(-1), c) + path(side(1), 'pDD', 0.16) + line('M0 26V-232' + many(5, function (i) { var t = -34 - i * 40, w = [80, 100, 94, 68, 34][i]; return 'M0 ' + n(t + 14) + 'L' + w + ' ' + n(t - 6) + 'M0 ' + n(t + 14) + 'L' + -w + ' ' + n(t - 6); }), 'aLL', 2.2, 0.5), 'translate(' + x + ' ' + y + ') rotate(' + turn + ') scale(' + s + ')');
      };
      return [grad('wall', 'bL uD', 'd') + grad('arch', 'aLL sL s') + grad('l1', 'sL s pL') + grad('l2', 's p pD') + grad('l3', 'p pD pDD') + grad('ray', 'w/.75 w/0', 'd') + glow('sun', 'w aLL/.8 aL/0') + grad('pot', 'aD aL a aD', 'h'),
        sky('#wall') + path('M210 610V270a190 190 0 0 1 380 0V610Z', '#arch') + line('M196 610V270a204 204 0 0 1 408 0V610', 'a', 3, 0.7) + circ(452, 210, 120, '#sun') + group('mo-glow', circ(452, 210, 42, 'w', 0.9)) +
        many(7, function (i) { return leaf(230 + i * 56, 610, 200 + r() * 130, 26 + r() * 10, (i - 3) * 11, i % 2 ? '#l1' : '#l2', 'aLL', 'mo-sway v' + (i % 4 + 1)); }) +
        monstera(150, 560, 1.15, -30, '#l2', 'v1') + monstera(668, 574, 1.2, 28, '#l2', 'v2') + monstera(80, 330, 0.8, 64, '#l3', 'v3') + monstera(748, 316, 0.84, -70, '#l3', 'v4') + monstera(262, 640, 0.95, 12, '#l3', 'v2') + monstera(560, 646, 0.98, -8, '#l3', 'v1') +
        path('M-10 -10H420L120 610H-10Z', '#ray', 0.35) + group('mo-float', path('M340 520H460L446 610H354Z', '#pot') + rect(332, 506, 136, 22, '#pot', 6)) + many(5, function (i) { return leaf(400, 508, 130 + i * 8, 24, (i - 2) * 28, i % 2 ? '#l1' : '#l3', 'aLL', 'mo-sway v' + (i % 4 + 1)); }) +
        dots(r, 26, 60, 40, 680, 480, 3.4, 'aLL', 0.85, 'mo-rise')];
    },
    pulso: function (r) {
      return [glow('bg', 's p pDD', 0.5, 0.5, 0.75) + glow('hot', 'aLL/.95 a/.45 p/0') + grad('bar', 'w sL sDD bD') + grad('disc', 'sL sD bDD bD', 'h') + grad('edge', 'aLL a aD') + grad('ray', 'a/0 aL/.6 a/0', 'h'),
        sky('#bg') + many(26, function (i) { return path('M400 300L' + n(400 + Math.cos(i * 0.2417) * 700) + ' ' + n(300 + Math.sin(i * 0.2417) * 700) + 'L' + n(400 + Math.cos(i * 0.2417 + 0.07) * 700) + ' ' + n(300 + Math.sin(i * 0.2417 + 0.07) * 700) + 'Z', i % 3 ? 'sL' : 'a', i % 3 ? 0.1 : 0.2); }) +
        circ(400, 300, 300, '#hot', 0.6) + group('mo-spin', many(3, function (i) { return line('M400 ' + (300 - 190 - i * 34) + 'a' + (190 + i * 34) + ' ' + (190 + i * 34) + ' 0 1 1 -.1 0', i % 2 ? 'w' : 'aL', i === 1 ? 10 : 3, i === 1 ? 0.18 : 0.6).replace('/>', ' stroke-dasharray="' + [6, 90, 220][i] + ' ' + [14, 40, 60][i] + '"/>'); })) +
        group('mo-beat', circ(400, 300, 150, 'pDD', 0.6)) + line('M-20 300H190l26 -14l22 14h32l24 -96l40 196l38 -154l26 54h34l22 -20l24 20H820', 'aL', 5, 0.95, 'mo-flow-long') +
        group('mo-float', oval(0, 178, 250, 18, 'k', 0.4) + rect(-150, -15, 300, 30, '#bar', 8) + many(12, function (i) { return line('M' + (-62 + i * 11) + ' -13l6 26', 'k', 2, 0.35); }) +
          [-1, 1].map(function (d) { return rect(d * 132 - 22, -92, 44, 184, '#disc', 16) + rect(d * 180 - 18, -70, 36, 140, '#disc', 14) + rect(d * 219 - 14, -44, 28, 88, '#disc', 10) + rect(d * 132 - 22, -92, 44, 12, '#edge', 6) + rect(d * 180 - 18, -70, 36, 9, '#edge', 4) + rect(d * 132 - 12, -70, 6, 130, 'w', 3, 0.3) + rect(d * 180 - 10, -50, 5, 96, 'w', 2, 0.25); }).join(''), 'translate(400 300) rotate(-14) scale(1.05)') +
        many(12, function (i) { return group('mo-dash v' + (i % 4 + 1), rect(-180, 60 + i * 42 + r() * 16, 120 + r() * 160, 2.5, '#ray', 1)); }) + dots(r, 40, 0, 0, 800, 600, 3.4, 'aLL', 0.85, 'mo-rise')];
    },
    corte: function (r) {
      return [glow('bg', 'pL p pDD', 0.5, 0.42, 0.8) + grad('glass', 'w/.7 w/0 k/.25', 'h') + grad('metal', 'aLL a aD aL aD', 'h') + grad('steel', 'w bD sL w sD', 'd') + grad('wood', 'aD pDD', 'd') + glow('lamp', 'aLL/.9 aL/.25 a/0') + '<clipPath id="~pole"><rect x="350" y="118" width="100" height="330" rx="14"/></clipPath>',
        sky('#bg') + many(12, function (i) { return line('M' + (i * 72 - 10) + ' 0V600', 'a', 1, 0.16) + line('M' + (i * 72 + 26) + ' 0V600', 'a', 1, 0.09); }) + many(9, function (i) { return group('mo-glow v' + (i % 4 + 1), circ(60 + r() * 680, 40 + r() * 340, 30 + r() * 50, '#lamp', 0.55)); }) +
        rect(130, 60, 540, 480, 'k', 8, 0.18) + line('M150 78H650V522H150Z', 'a', 2.4, 0.75) + line('M162 90H638V510H162Z', 'aL', 1, 0.6) + [[150, 78, 1, 1], [650, 78, -1, 1], [150, 522, 1, -1], [650, 522, -1, -1]].map(function (c) { return group('', line('M0 60C10 20 20 10 60 0M12 44C26 44 44 26 44 12M20 20m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0', 'aL', 2.4), 'translate(' + c[0] + ' ' + c[1] + ') scale(' + c[2] + ' ' + c[3] + ')'); }).join('') +
        '<g clip-path="url(#~pole)">' + rect(350, 118, 100, 330, 'bLL') + group('mo-pole', many(12, function (i) { var y = i * 60 - 100; return path('M340 ' + (y + 60) + 'L460 ' + y + 'v22L340 ' + (y + 82) + 'Z', i % 2 ? 's' : 'a'); })) + rect(350, 118, 100, 330, '#glass') + '</g>' +
        rect(334, 92, 132, 30, '#metal', 8) + rect(344, 74, 112, 22, '#metal', 8) + circ(400, 56, 24, '#metal') + rect(334, 444, 132, 30, '#metal', 8) + rect(350, 472, 100, 22, '#metal', 10) +
        group('mo-snip', line('M-34 40L30 -110', 'bL', 10) + path('M-40 34L26 -122l14 4L-26 42Z', '#steel') + line('M-40 66m-26 0a26 26 0 1 0 52 0a26 26 0 1 0 -52 0', 'a', 9), 'translate(228 330)') + group('mo-snip-back', path('M40 34L-26 -122l-14 4L26 42Z', '#steel') + line('M40 66m-26 0a26 26 0 1 0 52 0a26 26 0 1 0 -52 0', 'a', 9) + circ(0, -24, 6, 'aD'), 'translate(228 330)') +
        group('mo-float v2', path('M-20 -130C24 -136 34 -120 34 -96V40H-20Z', '#steel') + path('M-20 -130V40h10V-126Z', 'w', 0.5) + path('M-24 44H38C44 110 22 160 -6 178C-24 160 -30 110 -24 44Z', '#wood') + circ(8, 62, 7, 'aL') + circ(2, 140, 5, 'aL'), 'translate(572 290) rotate(16)') +
        group('mo-float v3', rect(-110, -12, 220, 20, '#wood', 6) + many(26, function (i) { return rect(-104 + i * 8.1, 6, 4, 38, '#wood', 2); }), 'translate(400 540) rotate(-3)') + dots(r, 24, 120, 60, 560, 460, 2.6, 'aLL', 0.9)];
    },
    aconchego: function (r) {
      return [grad('night', 'pD p sD') + glow('bok', 'aLL/.8 aL/.3 a/0') + grad('cup', 'bD bLL bLL uD bDD', 'h') + glow('milk', 'aLL a aD pD', 0.5, 0.4, 0.62) + grad('table', 's sD pDD') + grad('sauc', 'w uD bDD') + glow('bean', 'sL sD pDD', 0.35, 0.3, 0.8),
        sky('#night') + many(22, function (i) { return group('mo-glow v' + (i % 4 + 1), circ(r() * 800, r() * 330, 18 + r() * 46, '#bok', 0.35 + r() * 0.5)); }) +
        many(3, function (i) { return rect(i * 272 - 8, -10, 14, 390, 'pDD') + rect(-10, i * 170 - 6, 820, 8, 'pDD', 0, 0.85); }) + many(36, function (i) { return group('mo-rain v' + (i % 4 + 1), line('M' + n(r() * 800) + ' ' + n(r() * 340) + 'l-5 24', 'w', 1.6, 0.35)); }) +
        rect(-10, 376, 820, 240, '#table') + many(10, function (i) { return line('M-10 ' + (392 + i * 21) + 'Q400 ' + n(380 + i * 22 + r() * 16) + ' 810 ' + (394 + i * 21), 'aL', 1.4, 0.16); }) + oval(400, 470, 330, 88, 'aLL', 0.13) +
        oval(400, 506, 246, 46, 'k', 0.35) + oval(400, 490, 232, 46, '#sauc') + oval(400, 484, 188, 32, 'uD', 0.5) + line('M566 356C640 330 664 430 548 444', 'bLL', 22) + line('M566 356C640 330 664 430 548 444', 'uD', 5, 0.4) +
        path('M234 318C238 440 290 492 400 492S562 440 566 318Z', '#cup') + oval(400, 318, 166, 44, 'bLL') + oval(400, 322, 150, 36, '#milk') +
        group('mo-latte', path('M400 350C352 330 326 312 352 300C374 292 392 302 400 314C408 302 426 292 448 300C474 312 448 330 400 350Z', 'bLL') + path('M400 338C372 326 358 316 372 309C386 304 396 310 400 318C404 310 414 304 428 309C442 316 428 326 400 338Z', 'a') + path('M400 330C388 324 380 318 388 314C394 312 398 315 400 320C402 315 406 312 412 314C420 318 412 324 400 330Z', 'bLL')) +
        steam(400, 292, 210, 'w', 0.55) + many(11, function (i) { var x = i < 6 ? 60 + r() * 150 : 610 + r() * 150; return group('', oval(0, 0, 20, 13, '#bean') + line('M-17 0C-6 -7 6 7 17 0', 'pDD', 3), 'translate(' + n(x) + ' ' + n(450 + r() * 120) + ') rotate(' + n(r() * 180) + ')'); }) +
        path('M270 350C278 410 300 452 340 472C312 444 296 400 292 352Z', 'w', 0.55)];
    },
    patas: function (r) {
      var paw = function (x, y, s, c, o) { return group('mo-twinkle v' + (x % 4 + 1), oval(0, 10, 17, 14, c) + circ(-18, -8, 7, c) + circ(-7, -18, 8, c) + circ(7, -18, 8, c) + circ(18, -8, 7, c), 'translate(' + x + ' ' + y + ') scale(' + s + ')', o); };
      return [grad('sky', 'sL bL') + glow('sun', 'w aL/.8 aL/0') + grad('h1', 'sL s') + grad('h2', 'pL p') + grad('h3', 'p pD') + grad('fur', 'aLL aL a') + grad('cat', 'pD pDD') + glow('ball', 'w aL a aD', 0.35, 0.3, 0.8),
        sky('#sky') + circ(600, 150, 180, '#sun') + circ(600, 150, 50, 'w') + cloud(180, 110, 1.1, 'w', 0.9) + cloud(430, 80, 0.7, 'w', 0.8) + paw(120, 240, 1, 'p', 0.2) + paw(300, 170, 0.8, 'p', 0.2) + paw(690, 270, 0.9, 'p', 0.2) +
        path(ridge(r, 372, 46, 4, true), '#h1') + many(5, function (i) { return group('mo-sway v' + (i % 4 + 1), rect(-7, -70, 14, 74, 'aD', 4) + circ(0, -104, 46, 'p') + circ(-28, -82, 32, 'pL') + circ(26, -86, 34, 'p') + circ(-10, -118, 16, 'pLL', 0.5), 'translate(' + (40 + i * 180) + ' ' + n(396 + r() * 14) + ') scale(' + n(0.7 + r() * 0.4) + ')'); }) + path(ridge(r, 432, 26, 5, true), '#h2') +
        many(15, function (i) { return rect(i * 58 - 18, 404, 24, 76, 'bLL', 8, 0.95); }) + rect(-10, 424, 820, 12, 'bLL') + path(ridge(r, 490, 16, 6, true), '#h3') +
        group('mo-float', group('mo-wag', line('M66 40C116 30 122 -14 108 -40', 'a', 20)) + path('M-62 78C-74 0 -44 -40 0 -44S74 0 66 78Z', '#fur') + oval(0, 40, 32, 42, 'bLL') + rect(-46, 60, 34, 26, 'aL', 13) + rect(14, 60, 34, 26, 'aL', 13) + circ(0, -84, 56, '#fur') + path('M-50 -116C-86 -112 -84 -46 -62 -42C-44 -46 -40 -80 -36 -110Z', 'aD') + path('M50 -116C86 -112 84 -46 62 -42C44 -46 40 -80 36 -110Z', 'aD') + oval(0, -62, 28, 22, 'bLL') + oval(0, -72, 11, 8, 'k') + line('M0 -64V-56C-4 -46 -16 -48 -18 -54M0 -56C4 -46 16 -48 18 -54', 'k', 3) + path('M-7 -48C-8 -28 8 -28 7 -48Z', 'aD') + group('mo-blink', circ(-20, -92, 7, 'k') + circ(20, -92, 7, 'k') + circ(-18, -95, 2.4, 'w') + circ(22, -95, 2.4, 'w')) + rect(-38, -42, 76, 12, 's', 6) + circ(0, -28, 9, 'aLL'), 'translate(336 474) scale(1.12)') +
        group('mo-float v2', group('mo-wag v2', line('M-50 60C-104 66 -104 6 -82 -16', 'pD', 15)) + path('M-50 80C-58 10 -34 -26 0 -30S58 10 52 80Z', '#cat') + oval(0, 46, 22, 32, 'pL', 0.6) + circ(0, -62, 42, '#cat') + path('M-40 -76L-36 -122L-8 -98ZM40 -76L36 -122L8 -98Z', 'pDD') + path('M-33 -84L-32 -108L-16 -96ZM33 -84L32 -108L16 -96Z', 'aL') + group('mo-blink v2', oval(-15, -66, 8, 9, 'aLL') + oval(15, -66, 8, 9, 'aLL') + oval(-15, -66, 3, 8, 'k') + oval(15, -66, 3, 8, 'k')) + path('M-5 -52H5L0 -46Z', 'aL') + line('M0 -46V-42M-14 -48L-46 -54M-14 -44L-46 -42M14 -48L46 -54M14 -44L46 -42', 'bLL', 2, 0.9) + rect(-28, -30, 56, 9, 'a', 5), 'translate(500 492)') +
        group('mo-hop', circ(0, 0, 25, '#ball') + line('M-22 -8C-8 4 8 4 22 -8M-20 12C-6 4 6 4 20 12', 'w', 3, 0.7), 'translate(616 524)') + many(46, function (i) { return line('M' + n(i * 18 + r() * 8 - 6) + ' 604q' + n(r() * 8 - 4) + ' ' + n(-20 - r() * 20) + ' ' + n(r() * 18 - 9) + ' ' + n(-34 - r() * 26), i % 3 ? 'pL' : 'pDD', 4, 0.9); }) +
        many(3, function (i) { return group('mo-flutter v' + (i + 1), path('M0 0C-22 -24 -30 6 0 6C30 6 22 -24 0 0Z', 'aL') + line('M0 -6V9', 'pDD', 2), 'translate(' + (150 + i * 250) + ' ' + (310 - i * 36) + ')'); })];
    },
    cuidar: function (r) {
      var pill = function (x, y, turn, s, m) { return group('mo-float ' + m, oval(6, 34, 58, 8, 'pD', 0.15) + path('M0 -22H-34a22 22 0 0 0 0 44H0Z', '#pa') + path('M0 -22H34a22 22 0 0 1 0 44H0Z', '#pb') + rect(-40, -14, 78, 7, 'w', 4, 0.6), 'translate(' + x + ' ' + y + ') rotate(' + turn + ') scale(' + s + ')'); };
      return [grad('bg', 'bLL uL sLL', 'd') + glow('halo', 'w w/.7 sL/0') + grad('cross', 'pLL pL p', 'd') + grad('side', 'p pD') + grad('pa', 'aLL a aD') + grad('pb', 'w uD') + glow('orb', 'w/.95 sLL/.7 sL/.35', 0.35, 0.3, 0.8) + grad('l', 'sL s p'),
        sky('#bg') + many(4, function (i) { return group('mo-ring v' + (i + 1), line('M400 ' + (300 - 130 - i * 52) + 'a' + (130 + i * 52) + ' ' + (130 + i * 52) + ' 0 1 1 -.1 0', 's', 2.4, 0.5 - i * 0.1)); }) + circ(400, 300, 300, '#halo') +
        many(9, function (i) { return leaf(i < 5 ? 96 : 704, 640, 230 + r() * 120, 30, (i < 5 ? i - 1 : i - 8) * 17, '#l', 'w', 'mo-sway v' + (i % 4 + 1)); }) + many(13, function (i) { return group('mo-float v' + (i % 4 + 1), circ(70 + r() * 660, 50 + r() * 480, 10 + r() * 26, '#orb')); }) +
        oval(400, 498, 170, 24, 'pD', 0.18) + group('mo-float', path('M352 160h96a18 18 0 0 1 18 18v74h74a18 18 0 0 1 18 18v96a18 18 0 0 1 -18 18h-74v74a18 18 0 0 1 -18 18h-96a18 18 0 0 1 -18 -18v-74h-74a18 18 0 0 1 -18 -18v-96a18 18 0 0 1 18 -18h74v-74a18 18 0 0 1 18 -18Z', '#side').replace('/>', ' transform="translate(8 12)"/>') + path('M352 160h96a18 18 0 0 1 18 18v74h74a18 18 0 0 1 18 18v96a18 18 0 0 1 -18 18h-74v74a18 18 0 0 1 -18 18h-96a18 18 0 0 1 -18 -18v-74h-74a18 18 0 0 1 -18 -18v-96a18 18 0 0 1 18 -18h74v-74a18 18 0 0 1 18 -18Z', '#cross') + line('M352 172h96a8 8 0 0 1 8 8v82', 'w', 4, 0.65) + line('M262 262h82M254 270v92', 'w', 4, 0.5) + line('M262 318h62l16 -44l30 92l28 -122l28 98l16 -24h96', 'w', 8, 0.98, 'mo-flow-long')) +
        pill(176, 190, -28, 1.15, 'v2') + pill(640, 170, 24, 1, 'v3') + pill(628, 452, -18, 1.2, 'v4') + pill(196, 446, 34, 0.9, 'v1') + many(12, function (i) { return group('mo-twinkle v' + (i % 4 + 1), path('M-3 -10h6v7h7v6h-7v7h-6v-7h-7v-6h7Z', 'p', 0.4), 'translate(' + n(60 + r() * 680) + ' ' + n(40 + r() * 520) + ')'); })];
    },
    medida: function (r) {
      var column = function (x, s, o) { return group('', rect(-52, -330, 104, 22, '#stone', 3) + rect(-44, -308, 88, 14, 'uD', 6) + rect(-36, -294, 72, 262, '#col') + many(6, function (i) { return rect(-30 + i * 11, -290, 3.5, 254, 'pD', 2, 0.24); }) + rect(-46, -32, 92, 16, 'uD', 6) + rect(-56, -16, 112, 24, '#stone', 3), 'translate(' + x + ' 470) scale(' + s + ')', o); };
      var pan = function (d) { return group('mo-pan' + (d < 0 ? '' : '-back'), line('M0 0L-44 112M0 0L44 112M0 0V112', 'aL', 2) + path('M-54 112H54C46 146 -46 146 -54 112Z', '#brass') + line('M-54 112H54', 'aLL', 3), 'translate(' + d * 148 + ' -186)'); };
      return [grad('bg', 'pDD p pL') + grad('stone', 'bLL u uD') + grad('col', 'bDD bLL b uD pL', 'h') + grad('shaft', 'aLL/.55 aLL/0', 'd') + grad('brass', 'aD aLL a aD aL', 'h') + grad('floor', 'uD pL pDD') + glow('halo', 'aLL/.7 aL/.25 aL/0'),
        sky('#bg') + circ(400, 250, 330, '#halo') + column(236, 0.72, 0.55) + column(564, 0.72, 0.55) + column(96, 1.06, 0.95) + column(704, 1.06, 0.95) + path('M-20 122H820V84L400 -46L-20 84Z', '#stone') + path('M90 84L400 -12L710 84Z', 'uD', 0.6) + rect(-20, 118, 840, 20, 'uD') + many(20, function (i) { return rect(i * 42 - 8, 138, 20, 12, 'bLL', 2, 0.7); }) +
        many(4, function (i) { return group('mo-glow v' + (i + 1), path('M' + (120 + i * 170) + ' 130h70l-190 480h-150Z', '#shaft', 0.7)); }) + rect(-20, 476, 840, 140, '#floor') + many(9, function (i) { return line('M400 380L' + (i * 220 - 480) + ' 640', 'pDD', 1.6, 0.25); }) + many(4, function (i) { return line('M-20 ' + (490 + i * i * 9 + i * 8) + 'H820', 'pDD', 1.4, 0.22); }) +
        group('', oval(0, 150, 116, 16, 'k', 0.35) + path('M-86 150C-80 122 80 122 86 150Z', '#brass') + rect(-34, 112, 68, 16, '#brass', 5) + rect(-9, -206, 18, 324, '#brass', 6) + circ(0, -60, 15, '#brass') + circ(0, 40, 13, '#brass') + group('mo-balance', rect(-156, -194, 312, 12, '#brass', 6) + pan(-1) + pan(1)) + circ(0, -196, 20, '#brass') + circ(-5, -202, 6, 'w', 0.8), 'translate(400 396) scale(1.06)') + dots(r, 30, 80, 120, 640, 380, 2.4, 'aLL', 0.85, 'mo-rise')];
    },
    planta: function (r) {
      return [grad('bg', 'pDD p pL') + grad('t', 'sLL sL') + grad('lf', 'sL s') + grad('rt', 's pD') + glow('sun', 'aLL/.9 a/.3 a/0') + grad('gl', 'aLL a') + grad('steel', 'aLL a aD', 'h'),
        sky('#bg') + many(33, function (i) { return line('M' + i * 25 + ' 0V600', 'w', 1, i % 4 ? 0.06 : 0.15); }) + many(25, function (i) { return line('M0 ' + i * 25 + 'H800', 'w', 1, i % 4 ? 0.06 : 0.15); }) + circ(620, 130, 190, '#sun', 0.8) +
        line('M90 90H330M90 80V100M330 80V100M60 130V330M50 130H70M50 330H70', 'w', 2, 0.5) + line('M650 420m-70 0a70 70 0 1 0 140 0a70 70 0 1 0 -140 0M580 420H720M650 350V490', 'w', 1.4, 0.35) +
        oval(400, 520, 330, 66, 'k', 0.28) + isoBox(330, 436, 210, 190, 16, 'uD', 'pL', 'pD') +
        many(7, function (i) { var y = 420 - i * 38, w = i > 4 ? 120 : 160, x = 340 - (i > 4 ? 6 : 0); return group('mo-build v' + (i % 4 + 1), isoBox(x, y, w, w * 0.9, 34, '#t', '#lf', '#rt') + many(i > 4 ? 4 : 6, function (j) { var a = x - w * 0.78 + 10 + j * 23; return path('M' + n(a) + ' ' + n(y - 34 + w * 0.45 + (j * 23 + 10) * 0.577 + 8) + 'l15 8.7v15l-15 -8.7Z', r() < 0.6 ? '#gl' : 'pD', 0.95) + path('M' + n(x + w * 0.866 - 8 - j * 21) + ' ' + n(y - 34 + w * 0.5 + (j * 21 + 8) * 0.577 + 9) + 'l-13 7.5v15l13 -7.5Z', r() < 0.45 ? '#gl' : 'pDD', 0.9); })); }) +
        isoBox(520, 470, 100, 90, 60, '#t', '#lf', '#rt') + isoBox(236, 476, 74, 70, 42, '#t', '#lf', '#rt') + many(6, function (i) { return group('', circ(0, -22, 15, 'aL') + circ(-6, -28, 7, 'aLL') + rect(-2, -10, 4, 14, 'pDD'), 'translate(' + (150 + i * 24 + (i > 2 ? 340 : 0)) + ' ' + (478 + i % 3 * 16 + (i > 2 ? 28 : 0)) + ')'); }) +
        rect(597, 70, 16, 400, '#steel') + many(15, function (i) { return line('M597 ' + (84 + i * 26) + 'l16 26m0 -26l-16 26', 'pDD', 2, 0.6); }) + group('mo-crane', rect(-330, -6, 440, 12, '#steel') + many(16, function (i) { return line('M' + (-326 + i * 27) + ' 6l13 -12l14 12', 'pDD', 2, 0.55); }) + path('M-8 -6L0 -52L8 -6Z', '#steel') + line('M0 -50L-250 -6M0 -50L100 -6', 'aLL', 2) + rect(74, 6, 30, 30, 'pDD', 3) + group('mo-hook', line('M-252 6V96', 'w', 2) + rect(-282, 96, 60, 14, 'a', 2) + line('M-252 82L-280 96M-252 82L-224 96', 'w', 2)), 'translate(605 74)') + rect(588, 82, 34, 30, 'aLL', 4) + dots(r, 18, 60, 60, 680, 420, 2.6, 'aLL', 0.9)];
    },
    conexao: function (r) {
      var P3 = [[400, 214, 120], [226, 314, 84], [574, 314, 84], [400, 420, 96], [96, 420, 60], [704, 420, 60]];
      return [glow('bg', 'pL p pDD', 0.5, 0.45, 0.8) + grad('t', 'sLL sL', 'd') + grad('lf', 's pD') + grad('rt', 'pL pDD') + glow('lit', 'aLL/.95 a/.35 a/0') + grad('beam', 'a/0 aLL/.7'),
        sky('#bg') + many(17, function (i) { return line('M' + (i * 100 - 500) + ' 620l700 -404M' + (i * 100 - 300) + ' 0l1040 600', 'sL', 1, 0.14); }) +
        [[0, 1], [0, 2], [1, 3], [2, 3], [1, 4], [2, 5], [3, 4], [3, 5]].map(function (e, i) { var a = P3[e[0]], b = P3[e[1]], d = 'M' + a[0] + ' ' + (a[1] + a[2] / 2) + 'L' + b[0] + ' ' + (b[1] + b[2] / 2); return line(d, 'sL', 7, 0.25) + line(d, i % 2 ? 'aL' : 'w', 3, 0.95, 'mo-flow v' + (i % 4 + 1)); }).join('') +
        P3.map(function (p, i) { var x = p[0], y = p[1], w = p[2]; return group('', circ(x, y + w / 2, w * 1.25, '#lit', 0.35) + group('mo-float v' + (i % 4 + 1), isoBox(x, y + 22, w, w, 16, '#t', '#lf', '#rt') + isoBox(x, y + 8 + w * 0.2, w * 0.6, w * 0.6, 14, 'pD', '#lf', '#rt') + isoBox(x, y - 4 + w * 0.32, w * 0.36, w * 0.36, 12, 'aL', 'a', 'aD') +
          many(5, function (k) { return line('M' + n(x - w * 0.8 + k * w * 0.16) + ' ' + n(y + 30 + w * 0.46 + k * w * 0.09) + 'v12M' + n(x + w * 0.8 - k * w * 0.16) + ' ' + n(y + 30 + w * 0.46 + k * w * 0.09) + 'v12', 'aLL', 3, 0.85); }) + group('mo-glow v' + (i % 4 + 1), path('M' + n(x - w * 0.24) + ' ' + n(y - 16 + w * 0.45) + 'h' + n(w * 0.48) + 'l' + n(w * 0.16) + ' ' + n(-w * 0.9) + 'h' + n(-w * 0.8) + 'Z', '#beam', 0.42)))); }).join('') +
        many(8, function (i) { var x = 70 + i * 94; return group('mo-rise v' + (i % 4 + 1), rect(x, 120 + r() * 300, 34, 22, 'sLL', 4, 0.35) + line('M' + (x + 6) + ' ' + 0, 'w', 1)); }) + dots(r, 44, 0, 0, 800, 600, 2.8, 'aLL', 0.95)];
    },
    confete: function (r) {
      var tint = ['a', 's', 'p', 'aL', 'sL'];
      var balloon = function (x, y, s, c, m) { return group('mo-balloon ' + m, line('M0 84C-14 150 16 200 -4 270', 'w', 2, 0.7) + path('M0 80C-64 40 -66 -72 0 -76S64 40 0 80Z', '#' + c) + path('M-8 80L0 72L8 80L0 92Z', c) + oval(-22, -34, 11, 22, 'w', 0.55), 'translate(' + x + ' ' + y + ') scale(' + s + ')'); };
      return [glow('bg', 'bLL uL sLL', 0.5, 0.35, 0.85) + ['a', 's', 'p'].map(function (c) { return glow(c, c + 'LL ' + c + 'L ' + c + ' ' + c + 'D', 0.34, 0.28, 0.85); }).join('') + grad('cake', 'uD bLL bLL uD', 'h') + glow('fire', 'w aLL a/0'),
        sky('#bg') + many(20, function (i) { return path('M400 640L' + n(400 + Math.cos(i * 0.314) * 900) + ' ' + n(640 + Math.sin(i * 0.314) * 900) + 'L' + n(400 + Math.cos(i * 0.314 + 0.157) * 900) + ' ' + n(640 + Math.sin(i * 0.314 + 0.157) * 900) + 'Z', 'aL', 0.13); }) +
        [[-20, 30, 400, 150, 420, 34], [380, 34, 640, 158, 830, 20]].map(function (g, k) { return line('M' + g[0] + ' ' + g[1] + 'Q' + g[2] + ' ' + g[3] + ' ' + g[4] + ' ' + g[5], 'pD', 3) + many(9, function (i) { var t = (i + 0.5) / 9, u = 1 - t, x = u * u * g[0] + 2 * u * t * g[2] + t * t * g[4], y = u * u * g[1] + 2 * u * t * g[3] + t * t * g[5]; return group('mo-sway v' + (i % 4 + 1), path('M-18 0H18L0 42Z', tint[(i + k) % 5]) + path('M-18 0H18L15 7H-15Z', 'w', 0.4), 'translate(' + n(x) + ' ' + n(y) + ')'); }); }).join('') +
        balloon(178, 250, 1.1, 'a', 'v1') + balloon(262, 190, 0.92, 's', 'v2') + balloon(108, 336, 0.8, 'p', 'v3') + balloon(620, 240, 1.12, 'p', 'v4') + balloon(538, 184, 0.86, 'a', 'v2') + balloon(702, 330, 0.84, 's', 'v1') +
        oval(400, 566, 236, 26, 'pD', 0.2) + path('M352 560L372 520H428L448 560Z', 'uD') + oval(400, 516, 176, 22, 'w') + [[150, 92, 508], [112, 76, 420], [74, 62, 348]].map(function (t, i) { return rect(400 - t[0], t[2] - t[1], t[0] * 2, t[1], '#cake', 10) + path('M' + (400 - t[0]) + ' ' + (t[2] - t[1] + 8) + 'q0 -10 10 -10H' + (390 + t[0]) + 'q10 0 10 10' + many(Math.round(t[0] / 12.5), function (k) { return 'v' + (k % 2 ? 0 : 4) + 'q-6 ' + (k % 2 ? 20 : 30) + ' ' + n(-2 * t[0] / Math.round(t[0] / 12.5)) + ' ' + (k % 2 ? 0 : -4); }) + 'Z', ['p', 'a', 's'][i]) + many(6, function (k) { return circ(400 - t[0] + 18 + k * (t[0] * 2 - 36) / 5, t[2] - 14, 5, ['a', 's', 'p'][i]); }); }).join('') +
        [370, 400, 430].map(function (x, i) { return rect(x - 4, 250, 8, 38, ['a', 'p', 's'][i], 3) + group('mo-glow v' + (i + 1), circ(x, 236, 24, '#fire', 0.8)) + group('mo-flame v' + (i + 1), path('M' + x + ' 250C' + (x - 11) + ' 238 ' + (x - 3) + ' 228 ' + x + ' 214C' + (x + 5) + ' 228 ' + (x + 11) + ' 238 ' + x + ' 250Z', 'aL')); }).join('') +
        many(70, function (i) { var x = r() * 800, y = r() * 560; return group('mo-confetti v' + (i % 4 + 1), i % 3 ? rect(-5, -3, 11, 6, tint[i % 5], 1.5) : i % 2 ? circ(0, 0, 4, tint[i % 5]) : line('M-8 0q4 -8 8 0t8 0', tint[i % 5], 3), 'translate(' + n(x) + ' ' + n(y) + ') rotate(' + n(r() * 360) + ')'); })];
    },
    cabide: function (r) {
      var hang = function (x, body, m) { return group('mo-hang ' + m, line('M0 0c0 -18 16 -14 14 -2c-2 10 -14 10 -14 24L-56 54H56L0 22', 'a', 5) + body, 'translate(' + x + ' 168)'); };
      var dress = function (c) { return path('M-34 48C-30 66 -10 74 0 74S30 66 34 48L46 60C40 96 34 118 34 140C54 200 74 250 84 304C40 322 -40 322 -84 304C-74 250 -54 200 -34 140C-34 118 -40 96 -46 60Z', '#' + c) + many(6, function (i) { return line('M' + (-24 + i * 10) + ' 146Q' + (-40 + i * 16) + ' 230 ' + (-62 + i * 25) + ' 308', c + 'D', 2, 0.45); }) + rect(-35, 132, 70, 12, c + 'D', 4); };
      var coat = function (c) { return path('M-20 38L-58 58C-76 120 -80 200 -78 262H-56L-50 130V318H50V130L56 262H78C80 200 76 120 58 58L20 38L0 92Z', '#' + c) + path('M-20 38L0 92L-22 124L-40 50ZM20 38L0 92L22 124L40 50Z', c + 'D', 0.7) + line('M0 92V318', c + 'D', 3) + many(3, function (i) { return circ(9, 156 + i * 42, 4.5, 'aLL'); }) + rect(-42, 218, 28, 6, c + 'D', 3) + rect(16, 218, 28, 6, c + 'D', 3); };
      return [grad('wall', 'uL u uD') + glow('spot', 'w/.95 aLL/.4 aLL/0') + ['p', 's', 'a'].map(function (c) { return grad(c, c + 'L ' + c + ' ' + c + 'D', 'd'); }).join('') + grad('floor', 'uD sD') + grad('bar', 'aLL a aD'),
        sky('#wall') + many(9, function (i) { return rect(i * 96 - 20, 40, 74, 400, 'bLL', 3, 0.35) + line('M' + (i * 96 - 20) + ' 40h74v400h-74Z', 'sL', 1.4, 0.5); }) + many(3, function (i) { return group('mo-glow v' + (i + 1), path('M' + (196 + i * 204) + ' -10L' + (60 + i * 204) + ' 480H' + (332 + i * 204) + 'Z', '#spot', 0.55)) + rect(182 + i * 204, -4, 28, 24, 'pDD', 5); }) +
        rect(-10, 476, 820, 140, '#floor') + oval(400, 520, 330, 30, 'pDD', 0.28) + rect(118, 160, 564, 10, '#bar', 5) + rect(130, 160, 10, 356, '#bar', 4) + rect(660, 160, 10, 356, '#bar', 4) + line('M100 520H172M628 520H700', 'a', 9) + circ(135, 160, 11, 'a') + circ(665, 160, 11, 'a') +
        hang(218, coat('p'), 'v1') + hang(345, dress('a'), 'v2') + hang(472, coat('s'), 'v3') + hang(590, dress('p'), 'v4') +
        group('mo-float v2', path('M-46 0H46L54 78H-54Z', '#a') + line('M-22 0C-22 -44 22 -44 22 0', 'aD', 6) + rect(-14, 22, 28, 20, 'aLL', 4), 'translate(250 494)') + group('', path('M0 34C-4 0 26 6 38 20C56 38 86 30 92 46V54H14V34L4 54H0Z', '#p') + path('M0 34C-4 0 26 6 38 20C56 38 86 30 92 46V54H14V34L4 54H0Z', 'pD').replace('/>', ' transform="translate(30 14)"/>'), 'translate(478 500)') +
        many(5, function (i) { return leaf(712, 520, 150 + r() * 60, 22, (i - 2) * 24, i % 2 ? '#s' : '#p', 'aLL', 'mo-sway v' + (i % 4 + 1)); }) + path('M684 512H742L732 566H694Z', 'bLL') + dots(r, 22, 80, 40, 640, 420, 3, 'w', 0.95)];
    },
    motor: function (r) {
      var wheel = function (x) { return group('', circ(0, 0, 50, 'k') + circ(0, 0, 45, 'bDD') + group('mo-spin-fast', circ(0, 0, 33, '#rim') + many(5, function (i) { return rect(-4.5, -31, 9, 31, 'bDD', 4).replace('/>', ' transform="rotate(' + i * 72 + ')"/>'); }) + circ(0, 0, 9, 'aL')) + line('M-24 -26A35 35 0 0 1 20 -29', 'w', 3, 0.6), 'translate(' + x + ' 442)'); };
      return [grad('sky', 'bDD pDD p sL') + glow('moon', 'aLL/.9 aL/.3 a/0') + grad('road', 'pD bDD k') + grad('body', 'sLL s p pDD') + grad('glass', 'sLL/.95 pD/.95', 'd') + glow('rim', 'w sL sD bDD', 0.4, 0.35, 0.7) + grad('head', 'aLL/.95 aLL/0', 'h') + grad('trail', 'a/0 a/.9 aLL', 'h') + grad('red', 'aL/.9 a/0', 'h'),
        sky('#sky') + circ(400, 300, 280, '#moon', 0.8) + many(28, function (i) { var h = 60 + r() * 190, x = i * 30 - 20; return rect(x, 380 - h, 26 + r() * 14, h + 10, 'pDD', 2, 0.92) + many(Math.floor(h / 26), function (k) { return r() < 0.55 ? group('mo-twinkle v' + (k % 4 + 1), rect(x + 6 + (k % 2) * 10, 390 - h + k * 24, 6, 9, 'aLL', 1, 0.8)) : ''; }); }) +
        rect(-10, 376, 820, 240, '#road') + many(8, function (i) { return group('mo-dash v' + (i % 4 + 1), rect(-240, 388 + i * 8 + r() * 130, 180 + r() * 200, 3 + r() * 3, '#trail', 2, 0.85)); }) + many(6, function (i) { return group('mo-lane', rect(i * 190 - 40, 540, 110, 9, 'aLL', 3, 0.85)); }) + rect(-10, 376, 820, 4, 'aL', 0, 0.6) +
        oval(400, 492, 300, 18, 'k', 0.6) + path('M646 416L820 372V500L648 436Z', '#head', 0.7) + path('M150 420L-20 400V452L150 436Z', '#red', 0.7) +
        group('mo-engine', path('M132 440C122 400 140 386 180 378C222 330 270 300 330 296H424C480 296 520 332 556 372C620 378 660 392 668 420V444C668 452 660 456 650 456H146C138 456 134 450 132 440Z', '#body') + path('M226 372C254 336 290 316 334 314H372V374Z', '#glass') + path('M386 314H424C462 316 494 344 518 374H386Z', '#glass') + path('M244 366C266 338 292 324 320 320L290 368Z', 'w', 0.35) + line('M176 390C300 380 540 380 640 402', 'w', 3, 0.65) + line('M378 312V452M250 384C246 410 250 436 262 452M524 384C530 404 530 430 520 452', 'pDD', 2.4, 0.6) + rect(394, 396, 34, 6, 'w', 3, 0.7) + rect(268, 396, 34, 6, 'w', 3, 0.7) + path('M640 400C660 402 668 412 668 424H644Z', 'aLL') + path('M136 404C132 412 131 422 132 430H156V400Z', 'a') + rect(200, 446, 390, 12, 'bDD', 6) + wheel(222) + wheel(566)) +
        many(6, function (i) { return group('mo-dash v' + (i % 4 + 1), rect(-260, 500 + i * 17, 160 + r() * 220, 2.6, 'w', 1, 0.4)); })];
    },
    /* ---------- Coleção especial: luz, sombra e profundidade ---------- */
    dourada: function (r) {
      return [grad('sky', 'sD s aL aLL aLL') + glow('sun', 'w aLL/.95 aL/.5 a/0') + ['1', '2', '3', '4'].map(function (k, i) { return grad('h' + k, ['sL/.9 aLL/.85', 's/.95 aL/.9', 'pL sL', 'p pL'][i]); }).join('') + grad('lake', 'aLL aL s pD') + grad('fog', 'aLL/0 aLL/.85 aLL/0') + grad('near', 'pD pDD k') + glow('flare', 'aL/.5 aL/.12 aL/0') + blur('b', 9) + blur('c', 3),
        sky('#sky') + soft('b', many(9, function (i) { return oval(r() * 800, 40 + i * 22 + r() * 12, 120 + r() * 160, 7 + r() * 10, i % 2 ? 'aLL' : 'sL', 0.5); })) + circ(430, 268, 300, '#sun') + group('mo-glow', circ(430, 268, 44, 'w')) + birds([[214, 176, 13], [246, 160, 10], [270, 182, 9], [588, 140, 12], [622, 156, 9]], 'pD') +
        ['h1', 'h2', 'h3', 'h4'].map(function (h, i) { return path(ridge(r, 268 + i * 22, 42 - i * 5, 5 + i, true).replace(/V600Z$/, 'V352Z').replace('M-40 600', 'M-40 352'), '#' + h) + group('mo-drift v' + (i + 1), rect(-160, 276 + i * 22, 1120, 40, '#fog', 0, 0.7)); }).join('') +
        many(24, function (i) { return pine(i * 36 + r() * 18 - 14, 356, 0.22 + r() * 0.26, 'pD'); }) + rect(-10, 350, 820, 260, '#lake') + '<g transform="matrix(1 0 0 -.55 0 543)" opacity=".34">' + many(24, function (i) { return pine(i * 36 + r() * 18 - 14, 350, 0.3 + r() * 0.3, 'pDD'); }) + '</g>' +
        soft('c', many(24, function (i) { var w = 30 + i * 6 + r() * 60; return group('mo-twinkle v' + (i % 4 + 1), rect(430 - w / 2 + (r() - 0.5) * 24, 354 + i * 9, w, 3 + i * 0.16, i % 3 ? 'aLL' : 'w', 2, 0.85 - i * 0.02)); })) + many(20, function (i) { return line('M' + n(r() * 700) + ' ' + n(370 + r() * 170) + 'h' + n(40 + r() * 90), i % 2 ? 'aLL' : 'pD', 1.6, 0.35, 'mo-drift v' + (i % 4 + 1)); }) +
        group('mo-bob', oval(0, 16, 70, 5, 'pDD', 0.45) + path('M-62 0C-44 16 44 16 64 -2C40 4 -36 6 -62 0Z', 'pDD') + path('M-6 0C-8 -18 -2 -30 4 -30S16 -18 14 0Z', 'pDD') + circ(5, -37, 7, 'pDD') + line('M10 -20L48 14', 'pDD', 3), 'translate(300 432)') +
        path('M-10 610V520C90 492 160 540 250 556S520 590 610 552S760 500 810 516V610Z', '#near') + many(46, function (i) { var x = i < 26 ? r() * 240 : 580 + r() * 230, h = 90 + r() * 150, lean = (r() - 0.5) * 50; return group('mo-sway v' + (i % 4 + 1), line('M0 0Q' + n(lean * 0.2) + ' ' + n(-h * 0.6) + ' ' + n(lean) + ' ' + n(-h), 'pDD', 2.4) + (i % 2 ? oval(lean, -h - 10, 4.6, 16, i % 4 === 1 ? 'aD' : 'pDD') : leaf(lean * 0.3, -h * 0.4, 60, 5, 22, 'pDD')), 'translate(' + n(x) + ' 606)'); }) +
        [[300, 380, 60], [250, 436, 26], [560, 160, 40], [620, 104, 80]].map(function (f, i) { return group('mo-glow v' + (i + 1), circ(f[0], f[1], f[2], '#flare', 0.55)); }).join('') + dots(r, 34, 60, 330, 680, 240, 2.6, 'aLL', 0.9, 'mo-rise')];
    },
    ceramica: function (r) {
      var vase = function (x, y, s, d, c, extra) { return group('', soft('b', oval(46, 4, 120, 15, 'pDD', 0.5)) + path(d, '#' + c) + path(d, '#side', 0.55) + path(d, '#rimlight', 0.5) + (extra || ''), 'translate(' + x + ' ' + y + ') scale(' + s + ')'); };
      var tall = 'M-30 -238C-34 -214 -22 -206 -22 -190C-22 -162 -70 -130 -70 -66C-70 -20 -44 0 0 0S70 -20 70 -66C70 -130 22 -162 22 -190C22 -206 34 -214 30 -238Z';
      var bowl = 'M-92 -104C-104 -40 -60 0 0 0S104 -40 92 -104Z', jug = 'M-34 -168C-32 -140 -62 -110 -62 -60C-62 -18 -38 0 0 0S62 -18 62 -60C62 -110 32 -140 34 -168Z';
      return [grad('wall', 'uL u sL', 'd') + grad('niche', 'sD s sL') + grad('deep', 'pDD/.65 pDD/.1 aLL/.25', 'h') + grad('table', 'bLL u uD') + grad('c1', 'aL a aD', 'd') + grad('c2', 'bLL uL uD', 'd') + grad('c3', 'pL p pD', 'd') + grad('side', 'k/0 k/0/45 k/.62', 'h') + grad('rimlight', 'w/0 w/.75/16 w/0/36 w/0', 'h') + blur('b', 10) + blur('c', 7),
        sky('#wall') + path('M232 470V236a168 168 0 0 1 336 0V470Z', '#niche') + path('M232 470V236a168 168 0 0 1 336 0V470Z', '#deep') + line('M232 470V236a168 168 0 0 1 168 -168', 'pDD', 3, 0.3) + line('M400 68a168 168 0 0 1 168 168V470', 'w', 4, 0.5) +
        soft('c', group('mo-sun', many(3, function (i) { return many(2, function (j) { return path('M' + (30 + i * 96) + ' ' + (60 + j * 150 + i * 22) + 'l80 18v132l-80 -18Z', 'aLL', 0.7); }); }) + many(9, function (i) { return leaf(600 + i * 9, 330 - i * 10, 150 + r() * 60, 18, -100 + i * 24, 'pD').replace('<g>', '<g opacity=".28">'); }))) +
        rect(-10, 466, 820, 150, '#table') + rect(-10, 466, 820, 5, 'w', 0, 0.8) + many(110, function (i) { return circ(r() * 800, 474 + r() * 124, 0.7 + r() * 1.6, i % 3 ? 'sD' : 'aD', 0.35); }) +
        many(13, function (i) { var t = (i - 6) * 7, h = 210 + r() * 90; return group('mo-sway v' + (i % 4 + 1), line('M0 0Q' + n(t * 0.6) + ' ' + n(-h * 0.5) + ' ' + n(t * 2.1) + ' ' + n(-h), 'aD', 2) + many(9, function (k) { return leaf(t * 2.1 - t * 0.12 * k, -h + k * 9, 36 - k, 5, t * 2 + (k % 2 ? 30 : -30), k % 2 ? 'aLL' : 'bLL').replace('<g>', '<g opacity=".8">'); }), 'translate(394 256)'); }) +
        vase(394, 500, 1.06, tall, 'c1', many(4, function (i) { return line('M-' + [66, 70, 68, 60][i] + ' ' + (-92 + i * 20) + 'Q0 ' + (-78 + i * 20) + ' ' + [66, 70, 68, 60][i] + ' ' + (-92 + i * 20), 'aLL', 1.6, 0.35); }) + oval(0, -238, 30, 6, 'aD') + oval(0, -237, 24, 4, 'pDD')) +
        vase(226, 528, 1, bowl, 'c2', oval(0, -104, 92, 17, 'uD') + oval(0, -101, 82, 12, 'sD') + many(26, function (i) { return circ(-70 + r() * 140, -84 + r() * 66, 1 + r() * 1.6, 'aD', 0.6); })) + many(3, function (i) { return circ(190 + i * 36, 416 - i % 2 * 12, 25, '#c1') + path('M' + (190 + i * 36) + ' ' + (394 - i % 2 * 12) + 'c4 -12 12 -12 16 -12', 'pD') + circ(182 + i * 36, 408 - i % 2 * 12, 6, 'w', 0.5); }) +
        vase(566, 526, 1, jug, 'c3', line('M50 -128C104 -140 108 -52 56 -52', 'p', 12) + oval(0, -168, 34, 7, 'pD') + line('M-54 -84C-20 -72 20 -72 54 -84M-60 -68C-20 -56 20 -56 60 -68', 'aL', 2, 0.6)) + many(5, function (i) { return leaf(566, 366, 100 + r() * 60, 15, (i - 2) * 24, i % 2 ? 'pL' : 'p', 'aLL', 'mo-sway v' + (i % 4 + 1)); }) + dots(r, 26, 60, 80, 420, 400, 2.2, 'aLL', 0.9, 'mo-rise')];
    },
    recife: function (r) {
      var fish = function (s, c) { return path('M46 0C26 -26 -14 -26 -36 -4L-62 -24C-56 -8 -56 8 -62 24L-36 4C-14 26 26 26 46 0Z', '#' + c) + path('M-6 -20C2 -40 18 -34 20 -18ZM-4 18C2 32 14 28 14 17Z', '#' + c) + line('M14 -17C8 -6 8 6 14 17M-4 -19C-10 -6 -10 6 -4 19', 'w', 5, 0.8) + circ(31, -5, 4, 'w') + circ(32, -5, 2.2, 'k'); };
      var coral = function (x, y, s, c, m) { return group('mo-sway ' + m, many(7, function (i) { var t = (i - 3) * 15; return line('M0 0C' + n(t * 0.4) + ' -40 ' + n(t * 1.4) + ' -60 ' + n(t * 2.2) + ' ' + (-120 + Math.abs(i - 3) * 14) + 'M' + n(t * 1.1) + ' -58q' + (i % 2 ? 26 : -26) + ' -16 ' + (i % 2 ? 24 : -24) + ' -46', c, 13 - Math.abs(i - 3)) + circ(t * 2.2, -120 + Math.abs(i - 3) * 14, 8, c.charAt(0) + 'LL'); }), 'translate(' + x + ' ' + y + ') scale(' + s + ')'); };
      return [grad('sea', 'aLL/1/0 sL/1/12 s/1/38 p/1/70 pDD') + grad('ray', 'w/.6 sLL/.2 s/0') + grad('f1', 'aLL aL a', 'd') + grad('f2', 'sLL sL s', 'd') + glow('jelly', 'w/.9 aLL/.6 aL/.25', 0.5, 0.25, 0.8) + grad('sand', 'aLL uD sD') + glow('bub', 'w/.1 w/.15/70 w/.9', 0.5, 0.5, 0.5) + grad('rock', 'pL pD pDD') + blur('b', 14) + blur('c', 4),
        sky('#sea') + soft('b', many(7, function (i) { return group('mo-ray v' + (i % 4 + 1), path('M' + (120 + i * 90) + ' -40h' + n(36 + r() * 40) + 'L' + n(-60 + i * 150 + 130) + ' 560H' + n(-60 + i * 150) + 'Z', '#ray', 0.75)); })) + soft('c', many(10, function (i) { return line('M' + n(r() * 700) + ' ' + n(8 + r() * 46) + 'q30 -12 60 0t60 0', 'w', 4, 0.6, 'mo-drift v' + (i % 4 + 1)); })) +
        path(ridge(r, 420, 60, 6, true), 'p', 0.55) + path(ridge(r, 474, 50, 7, true), '#rock', 0.8) + many(26, function (i) { var x = 460 + (i % 9) * 30 + r() * 16, y = 150 + Math.floor(i / 9) * 26 + r() * 20; return group('mo-swim v' + (i % 4 + 1), path('M10 0C5 -5 -4 -5 -8 0L-15 -5V5L-8 0C-4 5 5 5 10 0Z', 'sLL', 0.75), 'translate(' + n(x) + ' ' + n(y) + ')'); }) +
        group('mo-float', path('M-60 0C-60 -84 60 -84 60 0C44 12 30 0 20 10C8 0 -8 0 -20 10C-30 0 -44 12 -60 0Z', '#jelly') + many(9, function (i) { return line('M' + (-44 + i * 11) + ' 4c' + (i % 2 ? 18 : -18) + ' 34 ' + (i % 2 ? -18 : 18) + ' 62 0 ' + n(90 + r() * 60), i % 2 ? 'aLL' : 'w', 3, 0.6, 'mo-wiggle v' + (i % 4 + 1)); }), 'translate(236 178) scale(1.05)') +
        path('M-10 610V520C120 486 260 540 400 522S680 496 810 530V610Z', '#sand') + many(70, function () { return circ(r() * 800, 536 + r() * 60, 1 + r() * 2, 'sD', 0.4); }) + path('M-20 610C-10 470 90 450 150 520S230 580 250 610ZM560 610C590 520 660 470 720 500S830 540 830 610Z', '#rock') +
        coral(110, 520, 1.15, 'a', 'v1') + coral(206, 566, 0.85, 'aL', 'v2') + coral(668, 520, 1.2, 'aD', 'v3') + coral(748, 548, 0.9, 'a', 'v4') + coral(580, 580, 0.7, 'sL', 'v1') +
        many(12, function (i) { var x = i < 6 ? 20 + i * 22 : 620 + (i - 6) * 30; return line('M' + x + ' 600c-24 -50 24 -80 0 -130s20 -70 4 -' + n(80 + r() * 60), i % 2 ? 'pL' : 'sD', 9, 0.95, 'mo-wiggle v' + (i % 4 + 1)); }) +
        many(5, function (i) { return circ(290 + i * 60, 560 + i % 2 * 12, 16 - i % 3 * 3, ['a', 'sL', 'aL'][i % 3]) + circ(286 + i * 60, 554 + i % 2 * 12, 4, 'w', 0.6); }) + group('mo-swim', fish(1, 'f1'), 'translate(430 330) scale(1.5)') + group('mo-swim v3', fish(1, 'f1'), 'translate(322 416) scale(.92)') + group('mo-swim v2', fish(1, 'f2'), 'translate(560 402) scale(1.1)') +
        many(26, function (i) { return group('mo-rise v' + (i % 4 + 1), circ(r() * 800, 140 + r() * 420, 4 + r() * 11, '#bub')); })];
    },
    metropole: function (r) {
      var tower = function (x, w, h, c, base, lit) {
        var out = rect(x, base - h, w, h, c) + rect(x, base - h, 3, h, 'aLL', 0, 0.25) + rect(x + w - 6, base - h, 6, h, 'k', 0, 0.35), warm = '', cold = '';
        for (var y = base - h + 12; y < base - 12; y += 15) for (var a = x + 8; a < x + w - 10; a += 12) {
          if (r() >= lit) continue;
          var d = 'M' + n(a) + ' ' + n(y) + 'h6v8h-6Z', k = r();
          if (k < 0.08) out += group('mo-twinkle v' + (1 + Math.floor(r() * 4)), path(d, 'aLL')); else if (k < 0.75) warm += d; else cold += d;
        }
        return out + path(warm || 'M0 0', 'aL', 0.8) + path(cold || 'M0 0', 'sLL', 0.7);
      };
      var far = many(20, function (i) { return tower(i * 42 - 16, 38, 90 + r() * 130, '#far', 402, 0.2); }), near = [[20, 78, 210], [112, 62, 292], [186, 84, 184], [286, 70, 336], [372, 92, 236], [480, 66, 302], [556, 86, 206], [654, 64, 268], [728, 90, 186]].map(function (t) { return tower(t[0], t[1], t[2], '#near', 420, 0.5) + (t[2] > 280 ? line('M' + (t[0] + t[1] / 2) + ' ' + (420 - t[2]) + 'v-44', 'sL', 3) + group('mo-twinkle v2', circ(t[0] + t[1] / 2, 376 - t[2], 4, 'a')) + path('M' + t[0] + ' ' + (420 - t[2]) + 'l' + t[1] / 2 + ' -24l' + t[1] / 2 + ' 24Z', '#near') : ''); }).join('');
      return [grad('sky', 'bDD pDD p s aL') + glow('moon', 'w aLL/.9 sL/.3 s/0') + grad('far', 's p') + grad('near', 'pD bDD') + grad('water', 'aD/1/0 sD/1/12 pDD/1/50 k') + grad('fade', 'bDD/0 bDD/.9') + grad('haze', 'aL/0 aL/.6 aL/0') + blur('b', 12) + blur('c', 2.6),
        sky('#sky') + many(70, function (i) { return i % 5 ? circ(r() * 800, r() * 230, 0.6 + r() * 1.4, 'w', 0.3 + r() * 0.6) : group('mo-twinkle v' + (i % 4 + 1), circ(r() * 800, r() * 200, 2, 'w')); }) + circ(596, 116, 170, '#moon', 0.85) + circ(596, 116, 42, 'bLL') + circ(584, 106, 8, 'sL', 0.35) + circ(608, 126, 11, 'sL', 0.28) + circ(604, 98, 5, 'sL', 0.3) +
        soft('b', many(6, function (i) { return group('mo-drift v' + (i % 4 + 1), oval(r() * 800, 150 + i * 32, 150, 11, 'sL', 0.4)); })) + '<g id="~town">' + far + rect(-10, 310, 820, 100, '#haze', 0, 0.8) + near + '</g>' + rect(-10, 418, 820, 200, '#water') + '<g transform="matrix(1 0 0 -.62 0 678)" opacity=".42" filter="url(#~c)">' + near + '</g>' + rect(-10, 440, 820, 170, '#fade') +
        many(40, function (i) { return group('mo-twinkle v' + (i % 4 + 1), rect(r() * 780, 428 + r() * 150, 14 + r() * 50, 2, i % 3 ? 'aL' : 'sLL', 1, 0.6)); }) + rect(-10, 414, 820, 10, 'bDD') + many(21, function (i) { return line('M' + (i * 40) + ' 414v-20', 'bDD', 2.6) + group('mo-glow v' + (i % 4 + 1), circ(i * 40, 392, 5, 'aLL')); }) + soft('c', many(5, function (i) { return group('mo-dash v' + (i % 4 + 1), rect(-240, 406 + i % 2 * 4, 150, 3.4, i % 2 ? 'a' : 'w', 2, 0.95)); })) +
        path('M-10 610V560H250C300 560 320 610 330 610ZM810 610V548H620C560 548 540 610 520 610Z', 'k', 0.75) + many(9, function (i) { return line('M' + (i < 5 ? i * 44 + 8 : 620 + (i - 5) * 48) + ' ' + (i < 5 ? 560 : 548) + 'v-34', 'k', 3) + circ(i < 5 ? i * 44 + 8 : 620 + (i - 5) * 48, i < 5 ? 524 : 512, 4.4, 'aLL'); })];
    },
    seda: function (r) {
      var bands = many(22, function (i) {
        var y = -150 + i * 42, a = Math.sin(i * 0.55) * 46, b = Math.cos(i * 0.4) * 56;
        var top = 'C' + n(180 + a) + ' ' + n(y - 130 + b) + ' ' + n(330 - a) + ' ' + n(y + 210 + a) + ' ' + n(520 + b) + ' ' + n(y + 70) + 'S' + n(760 + a) + ' ' + n(y - 90 - b * 0.4) + ' 900 ' + n(y + 60);
        return path('M-60 ' + n(y) + top + 'V' + n(y + 190) + 'H-60Z', '#fold' + i % 4) + line('M-60 ' + n(y) + top, i % 4 === 1 ? 'aLL' : 'w', i % 4 === 1 ? 2.2 : 1.4, i % 4 === 1 ? 0.75 : 0.32);
      });
      return [grad('fold0', 'pLL/1/0 p/1/22 pD/1/60 pDD', 'd') + grad('fold1', 'sLL/1/0 s/1/18 pD/1/58 pDD', 'd') + grad('fold2', 'pL/1/0 pD/1/30 pDD/1/70 k', 'd') + grad('fold3', 'sL/1/0 p/1/24 pDD/1/66 pD', 'd') + grad('gold', 'aD a aLL w aL a aD', 'h') + glow('light', 'w/.5 aLL/.2 a/0') + grad('sheen', 'w/0 w/.38 w/0', 'h') + glow('pearl', 'w bLL u sL', 0.35, 0.3, 0.8) + blur('b', 16) + blur('c', 5),
        sky('pDD') + group('mo-silk', bands) + soft('b', group('mo-sheen', path('M200 -60C340 160 180 380 420 660H560C340 400 480 180 330 -60Z', '#sheen', 0.9))) + circ(560, 150, 340, '#light') +
        [0, 1, 2].map(function (k) { var y = 206 + k * 13; return line('M-40 ' + y + 'C160 ' + (y - 120) + ' 300 ' + (y + 240) + ' 500 ' + (y + 110) + 'S740 ' + (y - 60) + ' 860 ' + (y + 40), 'aL', 3 - k * 0.8, 0.95 - k * 0.2, 'mo-thread v' + (k + 1)); }).join('') +
        soft('c', oval(412, 398, 78, 20, 'k', 0.55)) + group('mo-float', '<circle cx="400" cy="318" r="76" fill="none" stroke="url(#~gold)" stroke-width="13"/>' + line('M334 292A70 70 0 0 1 398 249', 'w', 3, 0.85) + many(9, function (i) { var t = -2.35 + i * 0.196, x = 400 + Math.cos(t) * 76, y = 318 + Math.sin(t) * 76; return circ(x, y, i === 4 ? 13 : 7.5, '#pearl') + circ(x - 2.4, y - 2.8, i === 4 ? 4 : 2, 'w'); })) +
        dots(r, 46, 40, 40, 720, 520, 2.4, 'aLL', 0.95) + many(5, function (i) { var x = [474, 338, 610, 208, 430][i], y = [254, 254, 170, 150, 402][i]; return group('mo-twinkle v' + (i % 4 + 1), path('M' + x + ' ' + (y - 17) + 'l3 14l14 3l-14 3l-3 14l-3 -14l-14 -3l14 -3Z', 'w')); })];
    },
    marmore: function (r) {
      var vein = function (x, y, len, w, c, o) { var d = 'M' + n(x) + ' ' + n(y), side = ''; for (var i = 0; i < len; i++) { x += 26 + r() * 34; y += (r() - 0.36) * 60; d += 'Q' + n(x - 22 + r() * 16) + ' ' + n(y - 12 + r() * 24) + ' ' + n(x) + ' ' + n(y); if (r() < 0.45) side += 'M' + n(x) + ' ' + n(y) + 'q' + n(18 + r() * 20) + ' ' + n(-20 - r() * 40) + ' ' + n(50 + r() * 50) + ' ' + n(-22 - r() * 60); } return line(d, c, w * 5, o * 0.18) + line(d, c, w, o) + (side ? line(side, c, w * 0.5, o * 0.75) : ''); };
      var ring = function (x, y, a, w, m) { return soft('b', '<circle cx="' + (x + 16) + '" cy="' + (y + 24) + '" r="' + a + '" fill="none" class="k-pDD" stroke-width="' + w + '" opacity=".4"/>') + group(m, '<circle cx="' + x + '" cy="' + y + '" r="' + a + '" fill="none" stroke="url(#~brass)" stroke-width="' + w + '"/><circle cx="' + x + '" cy="' + y + '" r="' + n(a + w / 2 - 1) + '" class="k-aLL" stroke-width="1.6" opacity=".9"/><circle cx="' + x + '" cy="' + y + '" r="' + n(a - w / 2 + 1) + '" class="k-aD" stroke-width="1.6" opacity=".7"/>'); };
      return [grad('stone', 'bLL bLL uL u', 'd') + grad('dark', 'pL p pDD', 'd') + grad('brass', 'aD/1/0 aL/1/14 w/1/24 a/1/38 aD/1/54 aLL/1/70 a/1/84 aD', 'd') + glow('shine', 'w/.95 w/.3 w/0') + grad('window', 'w/.75 w/0', 'd') + glow('ball', 'w aLL a aD pDD', 0.34, 0.28, 0.85) + blur('b', 11) + blur('c', 8) + '<clipPath id="~slab"><path d="M470 -10H810V610H290Z"/></clipPath>',
        sky('#stone') + many(9, function (i) { return vein(-60 + r() * 120, -40 + i * 74, 17, 1 + r() * 2.2, i % 3 ? 's' : 'a', 0.55); }) + '<g clip-path="url(#~slab)">' + path('M470 -10H810V610H290Z', '#dark') + many(8, function (i) { return vein(250 + r() * 120, -20 + i * 80, 12, 1 + r() * 1.8, i % 2 ? 'aL' : 'sLL', 0.6); }) + '</g>' + line('M470 -10L290 610', 'a', 8) + line('M467 -10L287 610', 'aLL', 2, 0.95) +
        soft('c', group('mo-sun', path('M40 -20L260 -20L60 620H-160ZM300 -20L380 -20L180 620H100Z', '#window', 0.75) + many(9, function (i) { return leaf(120 + i * 12, 60 + i * 8, 170 + r() * 70, 18, 92 + i * 17, 'sD').replace('<g>', '<g opacity=".22">'); }))) +
        ring(400, 300, 168, 22, 'mo-float') + ring(400, 300, 126, 5, 'mo-float v2') + soft('b', oval(420, 452, 92, 18, 'pDD', 0.5)) + group('mo-float v3', circ(400, 372, 62, '#ball') + oval(378, 346, 17, 10, 'w', 0.8)) + soft('b', oval(532, 424, 46, 12, 'k', 0.5)) + group('mo-float v4', circ(520, 388, 32, '#dark') + oval(508, 375, 8, 5, 'w', 0.75)) +
        many(6, function (i) { return leaf(400, 214, 118 + r() * 46, 15, (i - 2.5) * 27, i % 2 ? '#brass' : 'aL', 'aD', 'mo-sway v' + (i % 4 + 1)); }) + group('mo-glow', circ(292, 206, 60, '#shine', 0.8)) + group('mo-glow v3', circ(536, 404, 34, '#shine', 0.5)) + dots(r, 30, 80, 60, 640, 480, 2.4, 'aL', 0.9)];
    },
    boreal: function (r) {
      var veil = function (x, y, c, m, s) { var d = 'M' + x + ' ' + (y + 150), up = [], i; for (i = 0; i <= 8; i++) up.push([x + i * 74 * s, y + Math.sin(i * 0.95 + x) * 46]); d += up.map(function (p, k) { return (k ? 'S' + n(p[0] - 30) + ' ' + n(p[1] - 20) : 'C' + n(p[0]) + ' ' + n(p[1] + 90) + ' ' + n(p[0]) + ' ' + n(p[1])) + ' ' + n(p[0]) + ' ' + n(p[1]); }).join(''); d += up.reverse().map(function (p, k) { return (k ? 'S' + n(p[0] + 30) : 'L' + n(p[0])) + ' ' + n(p[1] + (k ? 214 : 200)) + (k ? ' ' + n(p[0]) + ' ' + n(p[1] + 200) : ''); }).join('') + 'Z'; return group('mo-veil ' + m, path(d, '#' + c)); };
      var hills = path(ridge(r, 330, 78, 9), '#m1') + path(ridge(r, 372, 58, 11), '#m2');
      var snow = many(6, function (i) { var x = 40 + i * 142 + r() * 40, y = 262 + r() * 44; return path('M' + n(x) + ' ' + n(y) + 'l54 74l-24 -10l-14 18l-18 -20l-22 14l-20 -6Z', 'w', 0.62) + path('M' + n(x) + ' ' + n(y) + 'l54 74l-24 -10l-10 -14Z', 'sL', 0.5) + path('M' + n(x) + ' ' + n(y) + 'l-160 210h330Z', '#m1', 0.95).replace('/>', ' />'); });
      return [grad('sky', 'k bDD pDD pD p') + grad('v1', 'a/0 aL/.85/30 a/.75/60 s/.3/84 s/0') + grad('v2', 's/0 sL/.8/34 a/.6/66 a/0') + grad('v3', 'aL/0 aLL/.8/40 aL/.4/70 a/0') + grad('m1', 'sL/1/0 pL/1/30 pDD') + grad('m2', 'pD bDD') + grad('lake', 'aD/1/0 sD/1/18 pDD/1/60 k') + glow('warm', 'aLL/.95 #0/.3 a/0'.replace('#0', 'aL')) + grad('snowy', 'w sLL sL') + blur('b', 13) + blur('c', 4),
        sky('#sky') + many(130, function (i) { return i % 6 ? circ(r() * 800, r() * 340, 0.5 + r() * 1.3, 'w', 0.3 + r() * 0.7) : group('mo-twinkle v' + (i % 4 + 1), circ(r() * 800, r() * 300, 1.6 + r(), 'w')); }) + soft('b', veil(-80, 60, 'v1', 'v1', 1.4) + veil(-120, 0, 'v2', 'v2', 1.5) + veil(-90, 130, 'v3', 'v3', 1.45)) + soft('c', many(24, function (i) { var x = i * 36; return group('mo-veil v' + (i % 4 + 1), rect(x, 40 + r() * 60, 5 + r() * 10, 160 + r() * 90, i % 3 ? '#v1' : '#v3', 5, 0.55)); })) +
        line('M620 40l-90 46', 'w', 2.4, 0.9, 'mo-shoot') + many(6, function (i) { var x = 40 + i * 142 + r() * 40, y = 250 + r() * 50; return path('M' + n(x) + ' ' + n(y) + 'l' + n(130 + r() * 40) + ' 170h-' + n(300) + 'Z', '#m1') + path('M' + n(x) + ' ' + n(y) + 'l44 57l-20 -7l-13 17l-15 -20l-19 15l-14 -8Z', 'w', 0.9) + path('M' + n(x) + ' ' + n(y) + 'l130 170h-90l-24 -90Z', 'pDD', 0.45); }) + path(ridge(r, 394, 30, 13).replace(/V600Z$/, 'V432Z').replace('M-40 600', 'M-40 432'), '#m2') +
        rect(-10, 424, 820, 190, '#lake') + '<g transform="matrix(1 0 0 -.9 0 806)" opacity=".5" filter="url(#~b)">' + veil(-80, 130, 'v1', 'v1', 1.4) + veil(-120, 100, 'v3', 'v2', 1.5) + '</g>' + many(26, function (i) { return line('M' + n(r() * 740) + ' ' + n(434 + r() * 110) + 'h' + n(30 + r() * 80), i % 2 ? 'aL' : 'sLL', 1.5, 0.4, 'mo-drift v' + (i % 4 + 1)); }) +
        many(34, function (i) { return pine(i * 25 + r() * 12 - 10, 434, 0.3 + r() * 0.42, 'bDD'); }) + path('M-10 610V556C120 520 260 540 400 566S680 530 810 552V610Z', '#snowy') + path('M-10 610V580C160 556 300 590 460 590S720 566 810 584V610Z', 'w', 0.8) +
        circ(478, 528, 120, '#warm', 0.8) + group('', path('M-58 0V-42L0 -84L58 -42V0Z', 'pDD') + path('M-70 -38L0 -92L70 -38L62 -30L0 -76L-62 -30Z', 'w') + rect(-38, -34, 26, 24, 'aLL', 2) + rect(12, -34, 24, 34, 'aL', 2) + line('M-25 -34v24M-38 -22h26', 'pDD', 2) + rect(26, -92, 14, 26, 'pDD') + line('M33 -96c-12 -14 12 -22 0 -38s8 -18 2 -28', 'w', 6, 0.45, 'mo-steam v2') + path('M12 0L-10 30H48L36 0Z', 'aLL', 0.45), 'translate(478 552)') +
        [[60, 588, 1.5], [122, 600, 1.1], [18, 606, 1.8], [716, 592, 1.5], [768, 604, 1.9], [660, 602, 1.05]].map(function (p) { return pine(p[0], p[1], p[2], 'bDD') + path('M' + p[0] + ' ' + (p[1] - 122 * p[2]) + 'l' + 13 * p[2] + ' ' + 26 * p[2] + 'l' + -13 * p[2] + ' ' + -6 * p[2] + 'l' + -13 * p[2] + ' ' + 6 * p[2] + 'Z', 'w', 0.85); }).join('') + many(34, function (i) { return group('mo-snow v' + (i % 4 + 1), circ(r() * 800, r() * 560, 1.2 + r() * 2.2, 'w', 0.85)); })];
    },
    estufa: function (r) {
      var lamp = function (x, y, s, m) { return group('mo-hang ' + m, line('M0 -400V-34', 'aD', 2.4) + circ(0, 0, 110, '#lit', 0.75) + path('M-10 -34H10L20 -18H-20Z', '#brass') + path('M-22 -18H22L27 24H-27Z', '#pane') + line('M-22 -18L-27 24M22 -18L27 24M0 -18V24', 'aD', 2.4) + rect(-30, 24, 60, 8, '#brass', 3) + group('mo-flame ' + m, path('M0 22C-10 10 -3 2 0 -10C5 2 10 10 0 22Z', 'w')), 'translate(' + x + ' ' + y + ') scale(' + s + ')'); };
      var fern = function (x, y, turn, len, c, m) { return group('mo-sway ' + m, line('M0 0Q' + n(len * 0.16) + ' ' + n(-len * 0.6) + ' ' + n(len * 0.42) + ' ' + n(-len), c + 'L', 3) + many(13, function (i) { var t = (i + 1) / 14, a = len * 0.32 * t * t + len * 0.1 * t, b = -len * t, k = 46 * (1 - t * 0.72); return leaf(a, b, k, 8, 70 + t * 14, '#' + c) + leaf(a, b, k, 8, -46 + t * 22, '#' + c); }), 'translate(' + x + ' ' + y + ') rotate(' + turn + ')'); };
      return [grad('sky', 'bDD pDD pD sD') + glow('moon', 'w sLL/.7 sL/.2 s/0') + ['p', 's'].map(function (c) { return grad(c, c + 'LL ' + c + ' ' + c + 'DD'); }).join('') + grad('dk', 'pD bDD k') + glow('lit', 'aLL/.9 aL/.35 a/0') + grad('brass', 'aD aLL a aD', 'h') + glow('pane', 'w aLL aL/.7') + grad('path', 'aLL/.75 aD/.5 bDD') + grad('mist', 'sLL/0 sLL/.42 sLL/0') + glow('pet', 'w aLL aL a', 0.5, 0.8, 0.9) + blur('b', 13) + blur('c', 5),
        sky('#sky') + many(44, function (i) { return circ(r() * 800, r() * 260, 0.6 + r() * 1.4, 'w', 0.35 + r() * 0.6); }) + circ(250, 122, 180, '#moon', 0.8) + circ(250, 122, 36, 'bLL') + soft('c', many(12, function (i) { return leaf(i * 72 - 10, 470, 210 + r() * 110, 40, (r() - 0.5) * 50, 'pD', ''); }), 0.75) +
        line('M70 610V250C70 60 260 -30 400 -60C540 -30 730 60 730 250V610M400 -60V400M235 -10V430M565 -10V430M70 250H730M96 130H704M70 390H730', 'aD', 5, 0.75) + line('M73 610V250C73 60 262 -26 400 -56M403 -60V400M238 -10V430M568 -10V430', 'aLL', 1.4, 0.6) + path('M70 250C70 60 260 -30 400 -60V250Z', 'sLL', 0.07) + path('M250 -10L480 -60L330 600H100Z', 'sLL', 0.07) +
        path('M330 420H470L640 610H160Z', '#path') + many(6, function (i) { return line('M' + (320 - i * i * 5 - i * 4) + ' ' + (432 + i * i * 5) + 'H' + (480 + i * i * 5 + i * 4), 'pDD', 2.4, 0.5); }) + group('mo-glow', circ(400, 398, 130, '#lit', 0.7)) + path('M356 424V344a44 44 0 0 1 88 0V424Z', '#pane') + line('M356 424V344a44 44 0 0 1 88 0V424M400 300V424M356 356H444M356 392H444', 'pDD', 4) +
        fern(230, 500, -34, 200, 's', 'v1') + fern(262, 520, -8, 170, 'p', 'v2') + fern(560, 500, 6, 210, 's', 'v3') + fern(528, 520, -22, 160, 'p', 'v4') + group('mo-drift v2', rect(-160, 400, 1120, 110, '#mist')) + many(9, function (i) { return leaf(i < 5 ? 40 + i * 44 : 590 + (i - 5) * 56, 560, 190 + r() * 80, 40, (i < 5 ? -20 : 12) + (r() - 0.5) * 40, i % 2 ? '#p' : '#s', 'sLL', 'mo-sway v' + (i % 4 + 1)); }) +
        lamp(300, 218, 0.9, 'v1') + lamp(498, 176, 0.72, 'v2') + lamp(156, 300, 0.7, 'v3') + lamp(646, 292, 0.94, 'v4') + [[132, 470, 1], [214, 530, 0.8], [668, 476, 1.05], [596, 540, 0.8], [724, 536, 0.75], [70, 546, 0.8]].map(function (f, i) { return group('mo-sway v' + (i % 4 + 1), many(7, function (k) { return leaf(0, 0, 44, 15, k * 51, '#pet'); }) + circ(0, 0, 9, 'aD') + circ(-2, -2, 4, 'aLL'), 'translate(' + f[0] + ' ' + f[1] + ') scale(' + f[2] + ')'); }).join('') +
        soft('c', many(7, function (i) { return leaf(i < 4 ? i * 52 - 30 : 670 + (i - 4) * 62, 660, 260 + r() * 70, 54, (i < 4 ? 14 : -18) + (r() - 0.5) * 34, '#dk'); })) + dots(r, 40, 40, 160, 720, 400, 3.2, 'aLL', 0.95, 'mo-fly')];
    }
  };

  /* ---------- Texto fixo → elementos (vale também no servidor, que não lê HTML) ---------- */
  var SVG = 'http://www.w3.org/2000/svg';
  function grow(document, parent, text) {
    var open = [parent];
    text.replace(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g, function (_, close, tag, attributes, single) {
      if (close) { open.pop(); return ''; }
      var node = document.createElementNS(SVG, tag);
      attributes.replace(/([\w-]+)="([^"]*)"/g, function (all, k, v) { node.setAttribute(k, v); return ''; });
      open[open.length - 1].appendChild(node);
      if (!single) open.push(node);
      return '';
    });
  }
  var kept = {};
  function made(key) {
    if (!kept[key]) kept[key] = SCENES[key](P.seeded(P.hash(key)));
    return kept[key];
  }
  /* Uma cena é a mesma em qualquer lugar; as cores entram pelo CSS. number: separa as cópias na mesma tela, para uma não usar os degradês da outra. */
  function prefix(key, number) { return 'm-' + key + '-' + (number ? number + '-' : ''); }
  function frame(document, box) {
    var svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', box);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    return svg;
  }
  /* A abertura: cena inteira, com movimento. */
  function hero(document, key, number) {
    var svg = frame(document, '0 0 800 600'), id = prefix(key, number), s = made(key);
    svg.setAttribute('class', 'site-art site-scene');
    grow(document, svg, ('<defs>' + s[0] + '</defs>' + s[1]).replace(/~/g, id));
    return svg;
  }
  /* Os quadros menores mostram detalhes parados da mesma cena, sem repetir o desenho no arquivo. */
  var CROPS = ['250 170 300 230', '40 300 280 215', '480 290 280 215', '90 40 320 245', '400 40 340 260', '220 340 330 250'];
  function base(document, key, number) {
    var svg = frame(document, '0 0 800 600'), id = prefix(key, number) + 'q', s = made(key);
    svg.setAttribute('class', 'site-defs');
    grow(document, svg, ('<defs>' + s[0] + '<g id="~all">' + s[1].replace(/ class="mo-[^"]*"/g, '').replace(/ mo-[^"]*"/g, '"') + '</g></defs>').replace(/~/g, id));
    return svg;
  }
  function detail(document, key, number, at) {
    var svg = frame(document, CROPS[at % CROPS.length]), use = document.createElementNS(SVG, 'use');
    svg.setAttribute('class', 'site-art site-detail-art');
    use.setAttribute('href', '#' + prefix(key, number) + 'qall');
    svg.appendChild(use);
    return svg;
  }
  return { hero: hero, base: base, detail: detail, keys: Object.keys(SCENES) };
});
