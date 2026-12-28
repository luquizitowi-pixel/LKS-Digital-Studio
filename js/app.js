/* LKS Digital Studio — navegação, abertura, e soluções. */
(function () {
  'use strict';
  var LKS = window.LKS;
  var root = document.documentElement;
  var VIEWS = ['inicio', 'estudio', 'servicos', 'solucoes', 'planos', 'builder', 'conta', 'privacidade', 'termos', 'cookies', 'direitos'];
  var MOVED = { contato: 'builder', ias: 'builder', criar: 'builder', precos: 'planos' }; /* endereços antigos continuam levando a algum lugar */
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---------- Rolagem: uma leitura da posição por quadro, a mesma para todos ----------
     Cada parte lia e escrevia por conta própria, e o navegador refazia as contas da tela várias vezes por quadro.
     Quem precisa medir a tela mede antes de escrever nela. */
  var rolling = [], asked = false;
  function rolled() { asked = false; var y = window.scrollY; rolling.forEach(function (f) { f(y); }); }
  LKS.aoRolar = function (f) { rolling.push(f); f(window.scrollY); };
  window.addEventListener('scroll', function () { if (!asked) { asked = true; requestAnimationFrame(rolled); } }, { passive: true });

  /* ---------- Ideias prontas: abrem "Criar meu site" com o pedido começado ---------- */
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[data-ideia]');
    if (!link || !LKS.estudio) return;
    e.preventDefault();
    LKS.estudio.start(link.dataset.ideia);
  });

  /* ---------- Navegação por áreas (hash) ---------- */
  var current = null;
  function routeFromHash() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    h = MOVED[h] || h;
    return VIEWS.indexOf(h) >= 0 ? h : 'inicio';
  }
  function showView(name, opts) {
    opts = opts || {};
    var view = $('#view-' + name);
    if (!view) return;
    $$('.view').forEach(function (v) {
      var on = v === view;
      v.classList.toggle('is-active', on);
      if (on) v.removeAttribute('hidden'); else v.setAttribute('hidden', '');
    });
    $$('[data-nav]').forEach(function (a) {
      if (a.getAttribute('data-nav') === name) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    document.body.className = document.body.className.replace(/\bview-\S+/g, '').trim();
    document.body.classList.add('view-' + name);
    document.title = view.getAttribute('data-title') || 'LKS Digital Studio';
    closeMenu();
    if (current !== name) {
      window.scrollTo(0, 0);
      if (opts.focus !== false && current !== null) {
        var h1 = $('h1', view);
        if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
      }
    }
    current = name;
    document.dispatchEvent(new CustomEvent('lks:view', { detail: { view: name } }));
  }
  function onHash() { showView(routeFromHash()); }

  /* ---------- Menu móvel ---------- */
  var toggle = $('#menu-toggle');
  function openMenu() { root.classList.add('menu-open'); toggle.setAttribute('aria-expanded', 'true'); toggle.setAttribute('aria-label', 'Fechar menu'); }
  function closeMenu() { root.classList.remove('menu-open'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Abrir menu'); }
  toggle.addEventListener('click', function () { root.classList.contains('menu-open') ? closeMenu() : openMenu(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && root.classList.contains('menu-open')) { closeMenu(); toggle.focus(); }
  });
  window.addEventListener('resize', function () { if (window.innerWidth > 820) closeMenu(); });

  /* ---------- Abertura cinematográfica ---------- */
  var intro = $('#intro');
  var introTimer = null;
  var pageParts = ['#site-header', '#conteudo', '.site-footer', '#wa-float'];
  function setInert(on) {
    pageParts.forEach(function (s) { var el = $(s); if (el) { if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert'); } });
  }
  function endIntro() {
    if (!intro || intro.getAttribute('data-done')) return;
    intro.setAttribute('data-done', '1');
    clearTimeout(introTimer);
    try { sessionStorage.setItem('lks-intro-seen', '1'); } catch (e) { /* ignora */ }
    intro.classList.add('is-leaving');
    root.classList.remove('intro-active');
    setInert(false);
    setTimeout(function () { intro.style.display = 'none'; intro.setAttribute('aria-hidden', 'true'); }, 950);
    var main = $('#conteudo'); if (main) main.focus({ preventScroll: true });
  }
  function startIntro() {
    if (!intro) return;
    if (root.classList.contains('skip-intro')) { intro.style.display = 'none'; return; }
    root.classList.add('intro-active');
    setInert(true);
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('#intro-skip').addEventListener('click', endIntro);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !intro.getAttribute('data-done')) endIntro(); });
    introTimer = setTimeout(endIntro, reduce ? 1400 : 6200);
  }

  /* ---------- Soluções (abas) ---------- */
  function setupSolutions() {
    var wrap = $('[data-solutions]'); if (!wrap) return;
    var tabs = $$('[role="tab"]', wrap);
    var cta = $('#solution-go');
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var p = document.getElementById(t.getAttribute('aria-controls'));
        if (on) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
        if (on && cta) {
          cta.dataset.ideia = p.dataset.pedido;
        }
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var n = null;
        if (e.key === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') n = tabs[0];
        else if (e.key === 'End') n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
    select(tabs[0]);
  }

  /* ---------- Início ---------- */
  setupSolutions();
  window.addEventListener('hashchange', onHash);
  showView(routeFromHash(), { focus: false });
  startIntro();
})();
