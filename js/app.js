/* LKS Digital Studio — navegação, abertura, soluções e formulário. */
(function () {
  'use strict';
  var LKS = window.LKS;
  var root = document.documentElement;
  var VIEWS = ['inicio', 'estudio', 'servicos', 'solucoes', 'ias', 'builder', 'contato', 'conta', 'privacidade', 'termos', 'cookies', 'direitos'];
  var TAB_VIEWS = ['inicio', 'estudio', 'servicos', 'solucoes', 'ias', 'builder', 'contato'];
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---------- WhatsApp ---------- */
  function wa(message) { return '#contato'; }
  function setupWhatsApp() {
    $$('[data-wa="default"]').forEach(function (a) { a.href = wa(); });
    $$('[data-wa-service]').forEach(function (a) {
      var s = a.getAttribute('data-wa-service');
      a.href = wa('Olá! Vim pelo site da LKS Digital Studio e gostaria de pedir um orçamento de ' + s + '. Podemos conversar?');
    });
  }

  /* ---------- Navegação por áreas (hash) ---------- */
  var current = null;
  function routeFromHash() {
    var h = (location.hash || '').replace(/^#\/?/, '');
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
  /* na vitrine, criar o site e a conta ainda não abrem: quem chega por esses links vai para a equipe */
  function onHash() {
    var name = routeFromHash();
    if (root.classList.contains('vitrine') && (name === 'builder' || name === 'conta')) { location.replace('#ias'); return; }
    showView(name);
  }
  LKS.rota = function () { if (root.classList.contains('vitrine') && (current === 'builder' || current === 'conta')) onHash(); };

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
    var cta = $('[data-wa-solution]');
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var p = document.getElementById(t.getAttribute('aria-controls'));
        if (on) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
        if (on && cta) {
          cta.href = wa('Olá! Vim pelo site da LKS Digital Studio e tenho interesse na solução "' + p.getAttribute('data-solution') + '". Podemos conversar sobre o meu caso?');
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

  /* ---------- Formulário ---------- */
  function setupForm() {
    var form = $('#contact-form'); if (!form) return;
    var status = $('#form-status');
    var submit = $('#form-submit');
    var waBtn = $('#form-wa');
    var fields = {
      name: $('#f-name'), email: $('#f-email'), service: $('#f-service'), message: $('#f-message')
    };
    var EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

    function values() {
      return {
        name: fields.name.value.trim(), email: fields.email.value.trim(),
        service: fields.service.value, message: fields.message.value.trim(),
        website: $('#f-website').value, project: project
      };
    }
    /* Projeto do estúdio que vai junto, para a equipe abrir o mesmo site. O cliente vê e pode tirar. */
    var project, attached = $('#form-project');
    function attach(p) {
      project = (p && window.LKS.arquivo && window.LKS.arquivo.code(p)) || undefined;
      attached.hidden = !project;
      if (project) attached.querySelector('span').textContent = 'O projeto "' + p.title + '" vai junto com a mensagem, sem as suas fotos.';
    }
    document.addEventListener('lks:pedido', function (e) { attach(e.detail.project); });
    attached.querySelector('button').addEventListener('click', function () { attach(null); fields.message.focus(); });
    function waText(v) {
      var t = 'Olá! Vim pelo site da LKS Digital Studio e gostaria de falar sobre um projeto.';
      if (v.name) t += '\nNome: ' + v.name;
      if (v.service) t += '\nServiço: ' + v.service;
      if (v.message) t += '\nProjeto: ' + v.message;
      return t;
    }
    function updateWa() { waBtn.href = wa(waText(values())); }
    function setError(key, msg) {
      var el = $('#e-' + key), input = fields[key];
      if (msg) { el.textContent = msg; el.hidden = false; input.setAttribute('aria-invalid', 'true'); }
      else { el.textContent = ''; el.hidden = true; input.removeAttribute('aria-invalid'); }
    }
    function validate(v) {
      var e = {};
      if (v.name.length < 2) e.name = 'Informe seu nome.';
      if (!EMAIL.test(v.email)) e.email = 'Informe um e-mail válido, como nome@exemplo.com.';
      if (!v.service) e.service = 'Escolha um serviço.';
      if (v.message.length < 10) e.message = 'Descreva o projeto com pelo menos 10 caracteres.';
      return e;
    }
    function showStatus(kind, html) {
      status.hidden = false;
      status.className = 'form-status is-' + kind;
      status.textContent = '';
      if (typeof html === 'string') status.textContent = html; else status.appendChild(html);
    }
    function errorWithWhatsApp(text) {
      return text.replace(/ ou$/, '.') + ' Sua mensagem continua no formulário.';
    }

    Object.keys(fields).forEach(function (k) {
      fields[k].addEventListener('input', function () { setError(k, ''); updateWa(); });
      fields[k].addEventListener('change', updateWa);
    });
    updateWa();

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = values();
      var errs = validate(v);
      Object.keys(fields).forEach(function (k) { setError(k, errs[k] || ''); });
      var first = Object.keys(errs)[0];
      if (first) { fields[first].focus(); return; }

      submit.disabled = true; submit.textContent = 'Enviando…';
      showStatus('sending', 'Enviando sua mensagem…');
      fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); })
        .then(function (res) {
          if (res.ok) {
            form.reset(); attach(null); updateWa();
            showStatus('ok', 'Mensagem enviada. Recebemos seu contato e responderemos pelo e-mail informado.');
          } else if (res.status === 400 && res.body.error && res.body.error.fields) {
            Object.keys(res.body.error.fields).forEach(function (k) { if (fields[k]) setError(k, res.body.error.fields[k]); });
            showStatus('error', 'Revise os campos destacados e envie de novo.');
          } else if (res.status === 429) {
            showStatus('error', errorWithWhatsApp('Muitos envios seguidos. Tente de novo mais tarde ou', v));
          } else {
            showStatus('error', errorWithWhatsApp('Não foi possível enviar agora.', v));
          }
        })
        .catch(function () { showStatus('error', errorWithWhatsApp('Sem conexão com o servidor.', v)); })
        .then(function () {
          submit.disabled = false; submit.textContent = 'Enviar mensagem';
          status.focus();
        });
    });
  }

  /* ---------- Início ---------- */
  setupWhatsApp();
  setupSolutions();
  setupForm();
  window.addEventListener('hashchange', onHash);
  showView(routeFromHash(), { focus: false });
  startIntro();
})();
