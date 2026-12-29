/* Movimento do site da LKS: entrada dos blocos, argola que acompanha a tela e a demonstração "do pedido ao site". */
(function () {
  'use strict';
  var root = document.documentElement;
  var media = matchMedia('(prefers-reduced-motion: reduce)');
  /* still: a pessoa desligou as animações na LKS, nada se mexe. calm: o aparelho pede menos movimento ("Reduzir Movimento" do iPhone),
     então some só o que desloca a tela; a demonstração e a decoração continuam. */
  function still() { return root.classList.contains('reduce-motion'); }
  function calm() { return media.matches || still(); }
  function el(tag, name, text) { var n = document.createElement(tag); if (name) n.className = name; if (text) n.textContent = text; return n; }

  /* ---------- Entrada dos blocos, uma vez só ---------- */
  var BLOCKS = '.index-list li,.prose p,.facts>div,.section-title,.principles>div,.service,.solution-tabs,.solutions-cta,.assistant-picker,.lks-block,.mv-demo,.of-gains li,.of-card,.of-year,.of-compare>:not(.of-pair),.of-site,.of-block>:is(.of-lead,.btn),.of-home,.ct-home>:not(.section-title),.prose-page>h2,.acc-faq';
  var watcher = 'IntersectionObserver' in window && new IntersectionObserver(function (list) {
    var n = 0;
    list.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.style.setProperty('--mv-d', Math.min(n++, 6) * 70 + 'ms');
      entry.target.classList.add('mv-in');
      watcher.unobserve(entry.target);
      setTimeout(done, 1400, entry.target); /* na abertura da página o navegador pode pular a transição e nunca avisar que terminou */
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  function prepare(name) {
    var view = document.getElementById('view-' + name);
    if (!watcher || !view || calm()) return;
    view.querySelectorAll(BLOCKS).forEach(enter);
    document.querySelectorAll('.site-footer .footer-inner>*,.lks-share').forEach(enter);
  }
  function enter(node) {
    if (node.classList.contains('mv')) return;
    node.classList.add('mv');
    watcher.observe(node);
  }
  /* Os preços chegam do servidor e redesenham os planos: a entrada vale para o desenho novo, a menos que a pessoa já tenha visto o anterior. */
  document.addEventListener('lks:precos', function () {
    var view = document.getElementById('view-planos');
    if (!view || !view.classList.contains('is-active') || view.querySelector('[data-oferta] .mv-in') || !view.querySelector('[data-oferta] .mv')) return;
    queueMicrotask(function () { prepare('planos'); });
  });
  /* terminada a entrada, o bloco volta a ser um bloco comum, com as transições próprias dele */
  document.addEventListener('transitionend', function (e) {
    if (e.propertyName !== 'opacity' || !e.target.classList.contains('mv-in')) return;
    done(e.target);
  });
  function done(node) {
    node.style.removeProperty('--mv-d');
    node.classList.add('mv-done');
  }

  /* ---------- Argola: segue o mouse e sobe mais devagar que a página ---------- */
  var ring = document.querySelector('.ring3d'), queued = false, px = 0, py = 0;
  function turn() {
    queued = false;
    if (calm()) { ring.style.transform = ''; return; }
    var y = Math.min(scrollY, 900);
    ring.style.transform = 'translate3d(0,' + (y * 0.22).toFixed(1) + 'px,0) rotate(' + (y * 0.018 + px * 3).toFixed(2) + 'deg) translate(' + (px * 16).toFixed(1) + 'px,' + (py * 12).toFixed(1) + 'px)';
  }
  function ask() { if (!queued && document.body.classList.contains('view-inicio')) { queued = true; requestAnimationFrame(turn); } }
  if (ring) {
    if ('IntersectionObserver' in window) new IntersectionObserver(function (l) { ring.classList.toggle('is-off', !l[l.length - 1].isIntersecting); }).observe(ring);
    addEventListener('scroll', ask, { passive: true });
    new MutationObserver(ask).observe(root, { attributes: true, attributeFilter: ['class'] }); /* ligar "reduzir movimento" endireita a argola na hora */
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', function (e) { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; ask(); }, { passive: true });
  }

  /* ---------- Demonstração: do pedido ao site, e uma mudança pedida na conversa ---------- */
  var EXAMPLES = [
    { tab: 'Barbearia', ask: 'Quero um site para minha barbearia, com serviços e preços.', change: 'Agora troque para tons de vinho.', name: 'Sua barbearia', title: 'Corte e barba no seu estilo', button: 'Ver preços', cards: ['Corte', 'Barba', 'Combo'], end: 'Agende seu horário', art: ['M14 14 44 46M50 14 20 46', 'M22 50a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM56 50a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z'] },
    { tab: 'Café', ask: 'Preciso de um site para meu café, com cardápio e endereço.', change: 'Prefiro verde no lugar do marrom.', name: 'Seu café', title: 'Café fresco e bolo do dia', button: 'Ver cardápio', cards: ['Cafés', 'Bolos', 'Salgados'], end: 'Venha tomar um café', art: ['M12 28h34v12a14 14 0 0 1-14 14h-6a14 14 0 0 1-14-14ZM46 32h4a6 6 0 0 1 0 12h-5', 'M22 20c-4-5 4-7 0-12M34 20c-4-5 4-7 0-12'] },
    { tab: 'Clínica', ask: 'Quero um site para minha clínica, com especialidades e contato.', change: 'Deixe mais suave, com lilás.', name: 'Sua clínica', title: 'Cuidado perto de você', button: 'Marcar consulta', cards: ['Consultas', 'Exames', 'Retornos'], end: 'Fale com a recepção', art: ['M32 54C14 42 8 33 8 24a12 12 0 0 1 24-4 12 12 0 0 1 24 4c0 9-6 18-24 30Z', 'M14 31h10l4-8 7 15 4-7h11'] },
    { tab: 'Pet shop', ask: 'Quero um site para meu pet shop, com banho, tosa e produtos.', change: 'Quero algo mais alegre, em laranja.', name: 'Seu pet shop', title: 'Carinho do banho à tosa', button: 'Agendar banho', cards: ['Banho', 'Tosa', 'Produtos'], end: 'Traga seu melhor amigo', art: ['M32 32c9 0 17 9 17 16 0 9-11 6-17 6s-17 3-17-6c0-7 8-16 17-16Z', 'M27 16a5 7 0 1 1-10 0 5 7 0 0 1 10 0ZM47 16a5 7 0 1 1-10 0 5 7 0 0 1 10 0ZM16 29a4 6 0 1 1-8 0 4 6 0 0 1 8 0ZM56 29a4 6 0 1 1-8 0 4 6 0 0 1 8 0Z'] }
  ];
  /* [o que aparece escrito, quanto tempo fica] */
  var STEPS = [['Lendo o pedido', 1300], ['Escolhendo as cores', 1500], ['Escrevendo os textos', 1500], ['Montando as seções', 2300], ['Ajustando para o celular', 1700], ['Site pronto para revisar', 2300], ['Mudando as cores', 1500], ['Pronto, do seu jeito', 3600]];
  var READY = 5, LAST = STEPS.length - 1;
  var list = document.querySelector('#view-inicio .index-list');
  if (list) { demo(list.parentNode); path(list.parentNode); }
  root.classList.add('mv-pronto');

  function drawing(paths) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    paths.forEach(function (d) { var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('pathLength', '1'); svg.append(p); });
    return svg;
  }
  /** O mesmo site em dois tamanhos: a janela e o celular. */
  function miniSite() {
    var site = el('div', 'mv-site'), bar = el('div', 'mv-bar'), hero = el('div', 'mv-hero'), cards = el('div', 'mv-cards'), end = el('div', 'mv-end');
    var name = el('b'), h = el('strong'), btn = el('span', 'mv-btn'), art = el('div', 'mv-art'), last = el('span'), pill = el('i');
    bar.append(name, el('i'), el('i'), el('i'));
    hero.append(h, btn, art);
    for (var i = 0; i < 3; i++) { var card = el('div'); card.append(el('i'), el('span'), el('u'), el('u')); cards.append(card); }
    end.append(last, pill);
    site.append(bar, hero, cards, end);
    return { node: site, fill: function (x) {
      name.textContent = x.name; btn.textContent = x.button; last.textContent = x.end;
      h.replaceChildren.apply(h, x.title.split(' ').map(function (w, i) { var s = el('span', '', w + ' '); s.style.setProperty('--i', i); return s; }));
      art.replaceChildren(drawing(x.art));
      cards.querySelectorAll('span').forEach(function (s, i) { s.textContent = x.cards[i]; });
    } };
  }

  function demo(before) {
    var box = el('section', 'container mv-demo'), copy = el('div', 'mv-copy'), stage = el('div', 'mv-stage');
    box.setAttribute('aria-labelledby', 'mv-title');
    var title = el('h2', '', 'Você descreve. O site aparece.'); title.id = 'mv-title';
    var go = el('a', 'btn btn-primary', 'Criar meu site'); go.href = '#builder';
    var pause = el('button', 'mv-pause', 'Pausar demonstração'); pause.type = 'button';
    var actions = el('div', 'actions'), tabs = el('div', 'mv-tabs'); actions.append(go, pause);
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Escolher o exemplo da demonstração');
    EXAMPLES.forEach(function (x, i) { var b = el('button', '', x.tab); b.type = 'button'; b.addEventListener('click', function () { show(i); }); tabs.append(b); });
    var lead = el('p', '', 'Conte o que você precisa, do seu jeito. A LKS monta o site, e você muda o que quiser conversando.');
    copy.append(title, lead, tabs, actions);
    stage.setAttribute('aria-hidden', 'true'); /* ilustração: o texto ao lado já diz o mesmo */
    var ask = el('p', 'mv-ask'), typed = el('span'), state = el('p', 'mv-state'), label = el('span');
    var win = el('div', 'mv-win'), top = el('div', 'mv-top'), view = el('div', 'mv-view'), pal = el('div', 'mv-pal'), phone = el('div', 'mv-phone'), prog = el('div', 'mv-prog');
    var big = miniSite(), small = miniSite();
    ask.append(typed); state.append(label); prog.append(el('i'));
    top.append(el('i'), el('i'), el('i'));
    for (var i = 0; i < 4; i++) pal.append(el('i'));
    view.append(big.node, el('div', 'mv-scan'), pal); win.append(top, view); phone.append(small.node);
    stage.append(el('span', 'mv-tag', 'Demonstração'), ask, state, prog, win, phone);
    box.append(copy, stage);
    before.parentNode.insertBefore(box, before);

    var at = 0, step = -1, letters = 0, timer = null, seen = false, paused = false, drawn = -1;
    function text() { return step >= READY ? EXAMPLES[at].change : EXAMPLES[at].ask; }
    function draw() {
      if (drawn !== at) {
        drawn = at; big.fill(EXAMPLES[at]); small.fill(EXAMPLES[at]);
        tabs.querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-pressed', i === at); });
      }
      stage.dataset.look = at;
      stage.dataset.step = step;
      stage.style.setProperty('--p', (step + 1) / STEPS.length);
      typed.textContent = step === READY && !letters ? EXAMPLES[at].ask : text().slice(0, letters);
      label.textContent = step < 0 ? 'Recebendo o pedido' : STEPS[step][0];
    }
    function tick() {
      timer = null;
      if (!running()) return;
      var wait;
      if ((step < 0 || step === READY) && letters < text().length) { letters++; wait = letters === text().length ? 500 : 32; }
      else if (step < LAST) { step++; if (step === READY) letters = 0; wait = STEPS[step][1]; }
      else { at = (at + 1) % EXAMPLES.length; step = -1; letters = 0; wait = 700; }
      draw();
      timer = setTimeout(tick, wait);
    }
    function finish() { step = LAST; letters = text().length; }
    /* Quem toca em um exemplo quer vê-lo: começa do zero, ou aparece pronto se o movimento estiver desligado. */
    function show(i) {
      clearTimeout(timer); timer = null; at = i; step = -1; letters = 0;
      if (still()) finish(); else setPaused(false);
      draw(); sync();
    }
    function setPaused(on) { paused = on; pause.textContent = paused ? 'Continuar demonstração' : 'Pausar demonstração'; }
    function running() { return seen && !paused && !document.hidden && !still() && !root.classList.contains('intro-active'); }
    function sync() {
      pause.hidden = still();
      if (still()) { clearTimeout(timer); timer = null; finish(); draw(); return; }
      if (running() && !timer) timer = setTimeout(tick, 250);
    }
    pause.addEventListener('click', function () { setPaused(!paused); sync(); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (l) { seen = l[l.length - 1].isIntersecting; sync(); }, { threshold: 0.2 }).observe(stage); else seen = true;
    document.addEventListener('visibilitychange', sync);
    new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
    draw(); sync();
  }

  /* ---------- Do pedido ao ar: a linha acende conforme a pessoa desce (só CSS; sem suporte, tudo aparece aceso) ---------- */
  function path(before) {
    var box = el('section', 'container mv-path'), ol = el('ol'), title = el('h2', '', 'Do pedido ao ar'); title.id = 'mv-path-title';
    box.setAttribute('aria-labelledby', 'mv-path-title');
    [['Descreva', 'Escreva com as suas palavras o que o site precisa ter. Pode mandar fotos, textos e o nome do negócio.'],
      ['Converse', 'A LKS monta uma primeira versão. Peça mudanças na conversa ou mude você mesmo o que quiser.'],
      ['Publique', 'Escolha o endereço e o plano. O site só vai ao ar quando você aprovar.']].forEach(function (x) { var li = el('li'); li.append(el('h3', '', x[0]), el('p', '', x[1])); ol.append(li); });
    box.append(title, ol);
    before.parentNode.insertBefore(box, before);
  }

  /* ---------- Menu do celular: a pastilha prateada desliza até o item escolhido ---------- */
  var menu = document.querySelector('.lks-bar'), pill;
  var sliding = 0;
  function slide() { if (!sliding) sliding = requestAnimationFrame(place); } /* uma medição por quadro, não uma por aviso */
  function place() {
    sliding = 0;
    var to = menu.querySelector('a[aria-current]');
    pill.hidden = !to || !to.offsetWidth;
    if (pill.hidden) return;
    pill.style.width = to.offsetWidth + 'px';
    pill.style.transform = 'translateX(' + to.offsetLeft + 'px)';
  }
  if (menu) {
    pill = el('i', 'mv-pill'); menu.prepend(pill); menu.classList.add('has-pill');
    new MutationObserver(slide).observe(menu, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
    /* cada item também: o texto do item aberto muda a largura dos outros */
    if ('ResizeObserver' in window) { var sizes = new ResizeObserver(slide); sizes.observe(menu); menu.querySelectorAll('a').forEach(function (a) { sizes.observe(a); }); }
    slide();
  }

  /* A entrada espera a abertura terminar; antes disso ninguém veria. */
  function begin(name) {
    if (!root.classList.contains('intro-active')) return prepare(name);
    var wait = new MutationObserver(function () { if (!root.classList.contains('intro-active')) { wait.disconnect(); prepare(name); } });
    wait.observe(root, { attributes: true, attributeFilter: ['class'] });
  }
  document.addEventListener('lks:view', function (e) { begin(e.detail.view); });
  /* espera os outros programas desenharem a página (os planos, por exemplo) antes de preparar a primeira entrada */
  document.addEventListener('DOMContentLoaded', function () {
    var now = document.querySelector('.view.is-active');
    if (now) begin(now.dataset.view);
  });
})();
