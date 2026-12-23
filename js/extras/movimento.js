/* Movimento do site da LKS: entrada dos blocos, argola que acompanha a tela e a demonstração "do pedido ao site". */
(function () {
  'use strict';
  var root = document.documentElement;
  var media = matchMedia('(prefers-reduced-motion: reduce)');
  function still() { return media.matches || root.classList.contains('reduce-motion'); }
  function el(tag, name, text) { var n = document.createElement(tag); if (name) n.className = name; if (text) n.textContent = text; return n; }

  /* ---------- Entrada dos blocos, uma vez só ---------- */
  var BLOCKS = '.index-list li,.prose p,.facts>div,.section-title,.principles>div,.service,.solution-tabs,.solutions-cta,.assistant-picker,.lks-block,.mv-demo';
  var watcher = 'IntersectionObserver' in window && new IntersectionObserver(function (list) {
    var n = 0;
    list.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.style.setProperty('--mv-d', Math.min(n++, 6) * 70 + 'ms');
      entry.target.classList.add('mv-in');
      watcher.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  function prepare(name) {
    var view = document.getElementById('view-' + name);
    if (!watcher || !view || still()) return;
    view.querySelectorAll(BLOCKS).forEach(function (node) {
      if (node.classList.contains('mv')) return;
      node.classList.add('mv');
      watcher.observe(node);
    });
  }
  /* terminada a entrada, o bloco volta a ser um bloco comum, com as transições próprias dele */
  document.addEventListener('transitionend', function (e) {
    if (e.propertyName !== 'opacity' || !e.target.classList.contains('mv-in')) return;
    e.target.style.removeProperty('--mv-d');
    e.target.classList.add('mv-done');
  });

  /* ---------- Argola: segue o mouse e sobe mais devagar que a página ---------- */
  var ring = document.querySelector('.ring3d'), queued = false, px = 0, py = 0;
  function turn() {
    queued = false;
    if (still()) { ring.style.transform = ''; return; }
    var y = Math.min(scrollY, 900);
    ring.style.transform = 'translate3d(0,' + (y * 0.22).toFixed(1) + 'px,0) rotate(' + (y * 0.018 + px * 3).toFixed(2) + 'deg) translate(' + (px * 16).toFixed(1) + 'px,' + (py * 12).toFixed(1) + 'px)';
  }
  function ask() { if (!queued && document.body.classList.contains('view-inicio')) { queued = true; requestAnimationFrame(turn); } }
  if (ring) {
    addEventListener('scroll', ask, { passive: true });
    new MutationObserver(ask).observe(root, { attributes: true, attributeFilter: ['class'] }); /* ligar "reduzir movimento" endireita a argola na hora */
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', function (e) { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; ask(); }, { passive: true });
  }

  /* ---------- Demonstração ---------- */
  var EXAMPLES = [
    { ask: 'Quero um site para minha barbearia, com serviços e preços.', name: 'Sua barbearia', title: 'Corte e barba no seu estilo', button: 'Ver preços', cards: ['Corte', 'Barba', 'Combo'], look: 'a' },
    { ask: 'Preciso de um site para meu café, com cardápio e endereço.', name: 'Seu café', title: 'Café fresco e bolo do dia', button: 'Ver cardápio', cards: ['Cafés', 'Bolos', 'Salgados'], look: 'b' },
    { ask: 'Quero um site para minha clínica, com especialidades e contato.', name: 'Sua clínica', title: 'Cuidado perto de você', button: 'Marcar consulta', cards: ['Consultas', 'Exames', 'Retornos'], look: 'c' }
  ];
  var STEPS = ['Lendo o pedido', 'Escolhendo as cores', 'Escrevendo os textos', 'Montando as seções', 'Site pronto para revisar'];
  var list = document.querySelector('#view-inicio .index-list');
  if (list) demo(list.parentNode);

  function demo(before) {
    var box = el('section', 'container mv-demo'), copy = el('div', 'mv-copy'), stage = el('div', 'mv-stage');
    box.setAttribute('aria-labelledby', 'mv-title');
    var title = el('h2', '', 'Você descreve. O site aparece.'); title.id = 'mv-title';
    var go = el('a', 'btn btn-primary', 'Criar meu site'); go.href = '#builder';
    var pause = el('button', 'mv-pause', 'Pausar demonstração'); pause.type = 'button';
    var actions = el('div', 'actions'); actions.append(go, pause);
    copy.append(title, el('p', '', 'Conte o que você precisa, do seu jeito. A LKS monta o site, e você muda o que quiser conversando.'), actions);
    stage.setAttribute('aria-hidden', 'true'); /* ilustração: o texto ao lado já diz o mesmo */
    var ask = el('p', 'mv-ask'), typed = el('span'), state = el('p', 'mv-state'), site = el('div', 'mv-site');
    ask.append(typed);
    var bar = el('div', 'mv-bar'), name = el('b'), hero = el('div', 'mv-hero'), h = el('strong'), btn = el('span', 'mv-btn'), art = el('i', 'mv-art'), cards = el('div', 'mv-cards');
    bar.append(name, el('i'), el('i'), el('i'));
    hero.append(h, btn, art);
    for (var i = 0; i < 3; i++) { var card = el('div'); card.append(el('i'), el('span')); cards.append(card); }
    site.append(bar, hero, cards);
    stage.append(el('span', 'mv-tag', 'Demonstração'), ask, state, site);
    box.append(copy, stage);
    before.parentNode.insertBefore(box, before);

    var at = 0, step = -1, letters = 0, timer = null, seen = false, paused = false;
    function draw() {
      var x = EXAMPLES[at];
      stage.dataset.look = x.look;
      stage.dataset.step = step;
      typed.textContent = x.ask.slice(0, letters);
      state.textContent = step < 0 ? '' : STEPS[step];
      name.textContent = x.name; h.textContent = x.title; btn.textContent = x.button;
      cards.querySelectorAll('span').forEach(function (s, i) { s.textContent = x.cards[i]; });
    }
    function tick() {
      timer = null;
      if (!running()) return;
      var x = EXAMPLES[at], wait;
      if (letters < x.ask.length) { letters++; wait = 34; if (letters === x.ask.length) wait = 420; }
      else if (step < STEPS.length - 1) { step++; wait = step === STEPS.length - 1 ? 3600 : 850; }
      else { at = (at + 1) % EXAMPLES.length; step = -1; letters = 0; wait = 500; }
      draw();
      timer = setTimeout(tick, wait);
    }
    function running() { return seen && !paused && !document.hidden && !still() && !root.classList.contains('intro-active'); }
    function sync() {
      pause.hidden = still();
      if (still()) { clearTimeout(timer); timer = null; letters = EXAMPLES[at].ask.length; step = STEPS.length - 1; draw(); return; }
      if (running() && !timer) timer = setTimeout(tick, 250);
    }
    pause.addEventListener('click', function () { paused = !paused; pause.textContent = paused ? 'Continuar demonstração' : 'Pausar demonstração'; sync(); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (l) { seen = l[l.length - 1].isIntersecting; sync(); }, { threshold: 0.25 }).observe(stage); else seen = true;
    document.addEventListener('visibilitychange', sync);
    media.addEventListener('change', sync);
    new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
    draw(); sync();
  }

  /* A entrada espera a abertura terminar; antes disso ninguém veria. */
  function begin(name) {
    if (!root.classList.contains('intro-active')) return prepare(name);
    var wait = new MutationObserver(function () { if (!root.classList.contains('intro-active')) { wait.disconnect(); prepare(name); } });
    wait.observe(root, { attributes: true, attributeFilter: ['class'] });
  }
  document.addEventListener('lks:view', function (e) { begin(e.detail.view); });
  var now = document.querySelector('.view.is-active');
  if (now) begin(now.dataset.view);
})();
