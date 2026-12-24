/* Cenas das abas: cada área do site tem o seu desenho em movimento. São ilustrações; o texto ao lado já diz o mesmo. */
(function () {
  'use strict';
  var root = document.documentElement, media = matchMedia('(prefers-reduced-motion: reduce)');
  function still() { return media.matches || root.classList.contains('reduce-motion'); }
  function all(q, inside) { return Array.prototype.slice.call((inside || document).querySelectorAll(q)); }
  function el(tag, name) { var n = document.createElement(tag); if (name) n.className = name; return n; }
  /* Desenhos fixos, escritos aqui: nada vem de fora. */
  function scene(name, body) {
    var box = el('div', 'cn-art cn-' + name);
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<svg viewBox="0 0 240 150" focusable="false">' + body + '</svg>';
    return box;
  }
  function rect(x, y, w, h, c, r) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r === undefined ? 3 : r) + '" class="' + c + '"/>'; }
  var frame = rect(38, 16, 164, 118, 'l', 7) + '<path d="M38 32H202" class="l"/><circle cx="47" cy="24" r="2" class="s"/><circle cx="54" cy="24" r="2" class="s"/><circle cx="61" cy="24" r="2" class="s"/>';

  var SERVICES = [
    ['site', '<clipPath id="cn-win"><rect x="39" y="33" width="162" height="100"/></clipPath>' + frame + '<g clip-path="url(#cn-win)"><g class="roll">' +
      rect(50, 42, 140, 46, 'f') + rect(60, 53, 58, 6, 'k') + rect(60, 64, 38, 4, 'k') + rect(60, 74, 24, 8, 'k', 4) + '<circle cx="164" cy="65" r="14" class="k"/>' +
      rect(50, 98, 42, 30, 's') + rect(99, 98, 42, 30, 's') + rect(148, 98, 42, 30, 's') +
      rect(50, 140, 66, 46, 's') + rect(126, 144, 64, 6, 'f') + rect(126, 156, 50, 4, 's') + rect(126, 166, 56, 4, 's') + rect(50, 196, 140, 26, 'f') + '</g></g><path d="M0 0l0 13 3.6-3.2 2.4 5.4 2.6-1.2-2.4-5.2 4.8-.4Z" class="w cursor"/>'],
    ['page', rect(82, 10, 76, 130, 'l', 9) + rect(94, 24, 52, 7, 'f') + rect(94, 36, 40, 7, 'f') + rect(94, 52, 52, 3, 's') + rect(94, 59, 44, 3, 's') + '<g class="press">' + rect(94, 74, 52, 17, 'w', 8) + rect(107, 81, 26, 3, 'k') + '</g>' +
      rect(94, 102, 52, 10, 'l') + rect(94, 117, 52, 10, 'l') + '<path d="M18 40C50 40 56 82 92 82M12 82H92M18 124C50 124 56 82 92 82M222 40C190 40 184 82 148 82M228 82H148M222 124C190 124 184 82 148 82" class="flow"/>'],
    ['mark', '<g class="guide"><circle cx="92" cy="75" r="50" class="g"/><circle cx="92" cy="75" r="31" class="g"/><path d="M34 75H150M92 17V133M51 34L133 116M133 34L51 116" class="g"/></g><path d="M61 75V44H92L123 75V106H92Z" class="draw"/><path d="M61 75V44H92L123 75V106H92Z" class="f fill"/>' +
      '<g class="swatch">' + rect(170, 26, 26, 26, 'c1', 13) + rect(170, 62, 26, 26, 'c2', 13) + rect(170, 98, 26, 26, 'c3', 13) + '</g>'],
    ['grid', '<path d="M70 12V138M120 12V138M170 12V138M30 50H210M30 100H210" class="g"/><g class="snap">' + rect(34, 16, 82, 30, 'f') + rect(124, 16, 82, 80, 's') + rect(34, 54, 32, 80, 'l') + rect(74, 54, 42, 42, 'w', 21) + rect(74, 104, 132, 30, 'f') + '</g>'],
    ['chat', '<g class="talk"><g>' + rect(30, 16, 104, 30, 's', 12) + rect(42, 26, 74, 3, 'f') + rect(42, 34, 50, 3, 'f') + '</g><g>' + rect(118, 56, 92, 24, 'f', 12) + rect(130, 66, 66, 3, 'k') + '</g><g>' + rect(30, 90, 122, 38, 's', 12) + rect(42, 101, 96, 3, 'f') + rect(42, 109, 84, 3, 'f') + rect(42, 117, 52, 3, 'f') + '</g></g><g class="wait"><circle cx="44" cy="109" r="4" class="w"/><circle cx="58" cy="109" r="4" class="w"/><circle cx="72" cy="109" r="4" class="w"/></g>']
  ];
  var PRINCIPLES = [
    ['clear', '<g class="noise">' + [40, 58, 76, 94, 112].map(function (y, i) { return '<path d="M30 ' + y + 'Q60 ' + (y - 14 + i * 6) + ' 90 ' + y + 'T150 ' + y + 'T210 ' + y + '" class="g"/>'; }).join('') + '</g><path d="M30 76H210" class="draw"/><circle cx="120" cy="76" r="26" class="lens"/>'],
    ['same', '<g class="trio">' + rect(26, 44, 86, 62, 'l', 5) + rect(126, 34, 40, 80, 'l', 7) + rect(180, 52, 36, 46, 'l', 4) + '</g>' + [[69, 75], [146, 74], [198, 75]].map(function (p) { return '<path d="M' + (p[0] - 10) + ' ' + p[1] + 'v-10h10l10 10v10h-10Z" class="f beat"/>'; }).join('')],
    ['grow', rect(102, 34, 38, 82, 'l phone', 7) + rect(40, 28, 160, 94, 'l wide', 7) + '<g class="fit">' + rect(108, 44, 26, 20, 'f') + rect(108, 70, 26, 5, 's') + rect(108, 80, 18, 5, 's') + rect(108, 94, 26, 12, 'w', 6) + '</g>'],
    ['open', '<g class="sheets"><path d="M120 22L196 58L120 94L44 58Z" class="l"/><path d="M120 40L196 76L120 112L44 76Z" class="l"/><path d="M120 58L196 94L120 130L44 94Z" class="f"/></g><path d="M120 6V58" class="flow"/>']
  ];
  function dress(selector, list) {
    all(selector).forEach(function (node, i) { if (list[i]) { node.classList.add('cn-card'); node.prepend(scene(list[i][0], list[i][1])); } });
  }
  dress('#view-servicos .service', SERVICES);
  dress('#view-estudio .principles>div', PRINCIPLES);

  /* Animações contínuas só rodam enquanto estão na tela: poupam a bateria. */
  if ('IntersectionObserver' in window) {
    var watch = new IntersectionObserver(function (list) { list.forEach(function (x) { x.target.classList.toggle('cn-on', x.isIntersecting); }); }, { threshold: 0.25 });
    all('.cn-art,.sp-art,.st-hello,.acc-id').forEach(function (n) { watch.observe(n); });
  }
  /* Enquanto a pessoa rola a página, os desenhos esperam: a rolagem tem prioridade. */
  var resting = null, wakeUp = null;
  function resume() { resting.forEach(function (n) { n.classList.remove('cn-rest'); }); resting = null; }
  addEventListener('scroll', function () {
    if (!resting) { resting = all('.view.is-active :is(.cn-on,.eq-stage,.mv-stage)'); resting.forEach(function (n) { n.classList.add('cn-rest'); }); }
    clearTimeout(wakeUp); wakeUp = setTimeout(resume, 160);
  }, { passive: true });

  /* Luz que acompanha o dedo ou o mouse nos cartões. */
  document.addEventListener('pointermove', function (e) {
    var card = e.target.closest && e.target.closest('.cn-card,.assistant-card,.acc-stat,.acc-id,.contact-form');
    if (!card || still()) return;
    var b = card.getBoundingClientRect();
    card.style.setProperty('--x', e.clientX - b.left + 'px');
    card.style.setProperty('--y', e.clientY - b.top + 'px');
  }, { passive: true });

  /* A marca prateada desliza até a aba escolhida. */
  function glide(list) {
    if (!list) return;
    var mark = el('i', 'cn-glide');
    mark.setAttribute('aria-hidden', 'true');
    list.append(mark);
    list.classList.add('has-glide');
    function move() {
      var on = list.querySelector('[aria-selected="true"]');
      mark.hidden = !on || !on.offsetWidth;
      if (mark.hidden) return;
      mark.style.width = on.offsetWidth + 'px';
      mark.style.height = on.offsetHeight + 'px';
      mark.style.transform = 'translate(' + on.offsetLeft + 'px,' + on.offsetTop + 'px)';
    }
    new MutationObserver(move).observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected'] });
    if ('ResizeObserver' in window) new ResizeObserver(move).observe(list);
    move();
  }
  glide(document.querySelector('.solution-tabs'));
  glide(document.querySelector('.acc-tabs'));

  /* A troca de aba entra pelo lado de quem vem: para frente ou para trás no menu. */
  var ORDER = ['inicio', 'estudio', 'servicos', 'solucoes', 'ias', 'builder', 'contato', 'conta'], last = 0;
  document.addEventListener('lks:view', function (e) {
    var now = ORDER.indexOf(e.detail.view);
    root.dataset.way = now < last ? 'back' : 'next';
    if (now >= 0) last = now;
  });

  /* Contato: a linha enche conforme os campos ficam prontos. */
  var form = document.getElementById('support-form');
  if (form) {
    var bar = el('div', 'cn-fill'), needed = all('[required]', form);
    bar.setAttribute('aria-hidden', 'true');
    bar.append(el('i'));
    form.prepend(bar);
    var count = function () {
      var done = needed.filter(function (f) { var ok = f.value.trim() !== '' && f.validity.valid; f.closest('.field').classList.toggle('is-ready', ok); return ok; }).length;
      bar.style.setProperty('--full', done / needed.length);
    };
    form.addEventListener('input', count);
    form.addEventListener('change', count);
    form.addEventListener('reset', function () { setTimeout(count); });
    document.addEventListener('lks:view', count);
    count();
  }

  /* Conta: os números sobem até o valor. O texto final é sempre o que a conta escreveu. */
  function rise(node) {
    var end = node.textContent.trim();
    if (!/^\d{1,4}$/.test(end) || end === '0' || still() || node.dataset.rising) return;
    var start = performance.now(), total = Number(end);
    node.dataset.rising = '1';
    (function step(t) {
      var k = Math.min(1, Math.max(0, (t - start) / 900));
      if (node.dataset.shown !== undefined && node.textContent !== node.dataset.shown) { delete node.dataset.rising; delete node.dataset.shown; return; } /* a conta atualizou no meio */
      node.textContent = node.dataset.shown = k === 1 ? end : String(Math.round(total * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step); else { delete node.dataset.rising; delete node.dataset.shown; }
    })(start);
  }
  document.addEventListener('lks:view', function (e) { if (e.detail.view === 'conta') setTimeout(function () { all('.acc-stat strong').forEach(rise); }, 60); });

  /* Estúdio: exemplos de pedido se escrevem no campo vazio, até a pessoa tocar nele. */
  var field = document.getElementById('builder-prompt'), hello = document.getElementById('st-hello');
  if (field && hello) {
    var rest = field.placeholder, halo = el('span', 'cn-halo'), logo = hello.querySelector('img'), typing = null, n = 0, at = 0;
    halo.setAttribute('aria-hidden', 'true');
    logo.replaceWith(halo);
    halo.append(el('i'), el('i'), logo);
    var ASKS = ['Quero um site para minha confeitaria, com fotos dos bolos', 'Preciso de um site para meu escritório, sério e elegante', 'Faça um site para minha oficina, com serviços e endereço', 'Um site para meu estúdio de tatuagem, escuro e marcante'];
    var idle = function () { return document.body.classList.contains('view-builder') && !document.hidden && hello.offsetParent && !field.value && document.activeElement !== field && !still(); };
    var write = function () {
      typing = null;
      if (!idle()) { field.placeholder = rest; n = 0; return; }
      var text = ASKS[at % ASKS.length];
      if (n >= text.length) { n = 0; at += 1; } else n += 1;
      field.placeholder = n ? text.slice(0, n) : rest;
      typing = setTimeout(write, n >= text.length ? 2300 : 55); /* frase pronta: descansa, em vez de reescrever a mesma coisa */
    };
    var wake = function () { if (!typing) typing = setTimeout(write, 1600); };
    ['focus', 'input'].forEach(function (k) { field.addEventListener(k, function () { clearTimeout(typing); typing = null; n = 0; field.placeholder = rest; }); });
    field.addEventListener('blur', wake);
    document.addEventListener('lks:view', wake);
    document.addEventListener('visibilitychange', wake);
    wake();
  }
})();
