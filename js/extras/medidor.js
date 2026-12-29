/* Medidor de fluidez, só para teste: aparece quando o endereço tem ?medir. Não vai para o site oficial. */
(function () {
  'use strict';
  if (location.search.indexOf('medir') < 0) return;
  var root = document.documentElement;
  function css(el, s) { el.style.cssText = s; return el; }
  var panel = css(document.createElement('div'), 'position:fixed;left:8px;right:8px;top:8px;z-index:999;background:#fff;color:#000;border-radius:12px;padding:12px;font:13px/1.4 monospace;max-height:80vh;overflow:auto');
  var out = css(document.createElement('pre'), 'margin:0 0 8px;white-space:pre-wrap');
  var go = css(document.createElement('button'), 'width:100%;padding:14px;font:bold 16px sans-serif;background:#000;color:#fff;border:0;border-radius:8px');
  go.type = 'button';
  go.textContent = 'Medir agora (cerca de 1 minuto)';
  out.textContent = 'Toque no botão e não mexa na tela até aparecer o resultado.';
  panel.append(out, go);
  document.body.appendChild(panel);

  function all(q) { return Array.prototype.slice.call(document.querySelectorAll(q)); }
  function hide(q) {
    var nodes = all(q);
    nodes.forEach(function (n) { n.style.visibility = 'hidden'; });
    var paused = document.getAnimations().filter(function (a) { var t = a.effect && a.effect.target; return t && nodes.some(function (n) { return n.contains(t); }); });
    paused.forEach(function (a) { a.pause(); });
    return function () { nodes.forEach(function (n) { n.style.visibility = ''; }); paused.forEach(function (a) { a.play(); }); };
  }
  var TESTS = [
    ['parado, tudo ligado', false, function () {}],
    ['rolando, tudo ligado', true, function () {}],
    ['rolando, sem fundo', true, function () { return hide('.lks-bg'); }],
    ['rolando, sem desenhos', true, function () { return hide('.cn-art,.ring3d,.mv-stage'); }],
    ['rolando, sem animacao', true, function () { root.classList.add('reduce-motion'); return function () { root.classList.remove('reduce-motion'); }; }]
  ];
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function run(scroll) {
    return new Promise(function (ok) {
      var frames = [], start = performance.now(), last = start, dir = 1;
      (function step(now) {
        if (now > last) frames.push(now - last);
        last = now;
        if (scroll) {
          if (scrollY + innerHeight >= root.scrollHeight - 2) dir = -1;
          if (scrollY <= 0) dir = 1;
          scrollBy({ top: dir * 9, behavior: 'instant' });
        }
        if (now - start < 5000) return requestAnimationFrame(step);
        var total = frames.reduce(function (a, b) { return a + b; }, 0);
        ok(Math.round(frames.length / total * 1000) + ' fps, lentos ' + Math.round(frames.filter(function (f) { return f > 34; }).length / frames.length * 100) + '%, pior ' + Math.round(Math.max.apply(null, frames)) + ' ms');
      })(start);
    });
  }
  async function measure() {
    var before = location.hash, lines = ['tela ' + innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio, 'nucleos ' + navigator.hardwareConcurrency + ', memoria ' + (navigator.deviceMemory || '?') + ' GB', navigator.userAgent.replace(/^Mozilla\/5\.0 /, '')];
    panel.style.display = 'none';
    for (var view of ['inicio', 'servicos']) {
      location.hash = view;
      await wait(2000);
      lines.push('', '== ' + view);
      for (var test of TESTS) {
        scrollTo({ top: 0, behavior: 'instant' });
        var undo = test[2]();
        await wait(700);
        lines.push(test[0] + ': ' + await run(test[1]));
        if (undo) undo();
      }
    }
    location.hash = before;
    out.textContent = lines.join('\n');
    go.textContent = 'Copiar resultado';
    go.onclick = function () {
      navigator.clipboard.writeText(out.textContent).then(function () { go.textContent = 'Copiado! Cole na conversa'; }, function () { go.textContent = 'Nao deu para copiar: tire um print'; });
    };
    panel.style.display = '';
  }
  go.onclick = function () { go.onclick = null; measure(); };
})();
