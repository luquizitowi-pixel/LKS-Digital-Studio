/* Medidor de fluidez com o dedo, só para teste: aparece quando o endereço tem ?medir. Não vai para o site oficial. */
(function () {
  'use strict';
  if (location.search.indexOf('medir') < 0) return;
  var SECONDS = 25;
  function css(el, s) { el.style.cssText = s; return el; }
  var panel = css(document.createElement('div'), 'position:fixed;left:8px;right:8px;top:8px;z-index:999;background:#fff;color:#000;border-radius:12px;padding:12px;font:13px/1.4 monospace;max-height:75vh;overflow:auto');
  var out = css(document.createElement('pre'), 'margin:0 0 8px;white-space:pre-wrap');
  var go = css(document.createElement('button'), 'width:100%;padding:14px;font:bold 16px sans-serif;background:#000;color:#fff;border:0;border-radius:8px');
  var count = css(document.createElement('div'), 'position:fixed;top:4px;left:50%;transform:translateX(-50%);z-index:999;background:#fff;color:#000;border-radius:8px;padding:4px 10px;font:bold 14px monospace;pointer-events:none');
  go.type = 'button';
  go.textContent = 'Medir com o dedo (25 s)';
  out.textContent = 'Depois de tocar no botao, use o site como sempre: role rapido, toque nos cartoes, abra o menu. Faca o que costuma travar.';
  panel.append(out, go);
  document.body.appendChild(panel);

  function measure() {
    var frames = [], slow = [], tasks = [], resizes = 0, cancels = 0, down = false, moved = 0;
    var start = performance.now(), last = start, lastTouch = 0, observers = [];
    function touch(e) { down = e.type !== 'touchend' && e.type !== 'touchcancel'; lastTouch = performance.now(); if (e.type === 'touchcancel') cancels++; if (e.type === 'touchmove') moved++; }
    var KINDS = ['touchstart', 'touchmove', 'touchend', 'touchcancel'];
    KINDS.forEach(function (k) { addEventListener(k, touch, { passive: true, capture: true }); });
    function resized() { resizes++; }
    addEventListener('resize', resized);
    function observe(type, each) {
      try { var o = new PerformanceObserver(function (l) { l.getEntries().forEach(each); }); o.observe({ type: type }); observers.push(o); } catch (e) { /* sem esse recurso */ }
    }
    /* quadros longos, com o programa que os causou (navegadores recentes) */
    observe('long-animation-frame', function (e) {
      var who = (e.scripts || []).slice().sort(function (a, b) { return b.duration - a.duration; })[0];
      tasks.push({ d: e.duration, t: Math.round(e.duration) + 'ms ' + location.hash + ' estilo ' + Math.round(e.startTime + e.duration - (e.styleAndLayoutStart || e.startTime + e.duration)) + 'ms' + (who ? ' ' + String(who.sourceURL || '').split('/').pop() + ' ' + (who.invoker || '').slice(0, 40) + ' ' + Math.round(who.duration) + 'ms' : ' sem script') });
    });
    panel.style.display = 'none';
    document.body.appendChild(count);
    (function step(now) {
      var f = now - last;
      if (f > 0) {
        var touching = down || now - lastTouch < 1500; /* conta o embalo depois que o dedo sai */
        frames.push({ f: f, touch: touching });
        if (f > 34) slow.push(Math.round(f) + (touching ? 'd' : ''));
      }
      last = now;
      count.textContent = Math.ceil(SECONDS - (now - start) / 1000) + ' s';
      if (now - start < SECONDS * 1000) return requestAnimationFrame(step);
      KINDS.forEach(function (k) { removeEventListener(k, touch, { capture: true }); });
      removeEventListener('resize', resized);
      observers.forEach(function (o) { o.disconnect(); });
      count.remove();
      report();
    })(start);

    function sum(list) {
      if (!list.length) return 'sem dados';
      var total = list.reduce(function (a, b) { return a + b.f; }, 0);
      return Math.round(list.length / total * 1000) + ' fps, lentos ' + list.filter(function (x) { return x.f > 34; }).length + ' de ' + list.length + ', pior ' + Math.round(Math.max.apply(null, list.map(function (x) { return x.f; }))) + ' ms';
    }
    function report() {
      tasks.sort(function (a, b) { return b.d - a.d; });
      out.textContent = ['COM O DEDO: ' + sum(frames.filter(function (x) { return x.touch; })), 'SEM O DEDO: ' + sum(frames.filter(function (x) { return !x.touch; })),
        'movimentos do dedo ' + moved + ', interrompidos ' + cancels + ', mudancas de tamanho ' + resizes,
        'quadros lentos (d = com dedo): ' + (slow.slice(0, 40).join(' ') || 'nenhum'), '', 'causas:'].concat(tasks.slice(0, 8).map(function (x) { return x.t; })).join('\n');
      go.textContent = 'Copiar resultado';
      go.onclick = function () {
        navigator.clipboard.writeText(out.textContent).then(function () { go.textContent = 'Copiado! Cole na conversa'; }, function () { go.textContent = 'Nao deu para copiar: tire um print'; });
      };
      panel.style.display = '';
    }
  }
  go.onclick = function () { go.onclick = null; measure(); };
})();
