/* Minha conta: abas, aparência e o que fica só neste aparelho. O que depende da conta está em js/plataforma/conta.js. */
(function () {
  'use strict';
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.acc-tabs [role="tab"]'));
  if (!tabs.length) return;

  var strip = tabs[0].parentNode, open = null;
  function select(tab) {
    if (open !== tab) document.dispatchEvent(new CustomEvent('lks:aba', { detail: { aba: tab.id.slice(8) } }));
    open = tab;
    var top = strip.getBoundingClientRect().top;
    strip.closest('.account-page').dataset.secao = tab.id.slice(8);
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (strip.offsetParent) scrollBy({ top: strip.getBoundingClientRect().top - top, behavior: 'instant' }); /* o topo encolheu: as abas ficam onde o dedo tocou */
    /* no celular as abas correm de lado: a escolhida fica no meio */
    if (strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2, behavior: still() ? 'auto' : 'smooth' });
  }
  /* com a página rolada, a seção nova começa do título, e não do meio */
  function showTop(tab) {
    if (!strip.offsetParent) return;
    var bar = strip.getBoundingClientRect(), side = getComputedStyle(strip).flexDirection === 'column' || strip.clientHeight > 200;
    var limit = (side ? parseFloat(getComputedStyle(strip).top) || 0 : bar.bottom) + 14;
    var at = document.getElementById(tab.getAttribute('aria-controls')).getBoundingClientRect().top;
    if (at < limit) scrollBy({ top: at - limit, behavior: 'instant' });
  }
  /* sair de uma aba com algo por salvar pergunta antes */
  async function go(tab, top) {
    if (tab !== open && LKS.conta.guard && !(await LKS.conta.guard())) return false;
    var same = tab === open;
    select(tab);
    if (!same) showTop(tab);
    if (top) strip.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
    return true;
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { go(tab); });
    tab.addEventListener('keydown', function (e) {
      var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      var next = i;
      do next = (next + step + tabs.length) % tabs.length; while (!tabs[next].offsetParent); /* pula a aba escondida */
      next = tabs[next];
      go(next).then(function (went) { if (went) next.focus(); });
    });
  });
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('[data-aba]');
    if (link) go($('acc-tab-' + link.dataset.aba), true);
  });

  /* Aparência: guardada neste navegador e, para quem entrou, também na conta. O boot.js aplica antes da primeira pintura. */
  var root = document.documentElement, LKS = window.LKS, T = LKS.tela;
  function $(id) { return document.getElementById(id); }
  function read(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
  function write(key, value) { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch (e) { /* sem armazenamento */ } }
  function still() { return root.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function changed(key, value) { var p = {}; p[key] = value; document.dispatchEvent(new CustomEvent('lks:pref', { detail: p })); }
  function choice(name, saved, change) {
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (input) {
      if (input.value === saved) input.checked = true;
      input.addEventListener('change', function () { change(input.value, input); changed(name, input.value); });
    });
  }

  /* o tema novo abre em círculo a partir do cartão tocado */
  choice('tema', read('lks-tema') || 'escuro', function (value, input) {
    write('lks-tema', value === 'escuro' ? '' : value);
    if (!document.startViewTransition || still()) return window.lksTema();
    var b = input.closest('label').getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    var far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('troca-tema');
    var change = document.startViewTransition(window.lksTema);
    change.ready.then(function () {
      root.animate({ clipPath: ['circle(0 at ' + x + 'px ' + y + 'px)', 'circle(' + far + 'px at ' + x + 'px ' + y + 'px)'] }, { duration: 600, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(function () { /* outra troca começou: o tema já mudou */ });
    change.finished.finally(function () { root.classList.remove('troca-tema'); });
  });
  function size(value) {
    write('lks-texto', value === 'normal' ? '' : value);
    root.classList.toggle('texto-grande', value === 'grande');
    root.classList.toggle('texto-maior', value === 'maior');
    window.dispatchEvent(new Event('resize')); /* as marcas que deslizam medem de novo */
  }
  choice('texto', read('lks-texto') || 'normal', size);
  var motion = $('pref-motion'), intro = $('pref-intro');
  motion.checked = read('lks-reduce-motion') === '1';
  motion.addEventListener('change', function () {
    root.classList.toggle('reduce-motion', motion.checked);
    write('lks-reduce-motion', motion.checked ? '1' : '');
    changed('animacao', motion.checked ? 'reduzida' : 'normal');
  });
  intro.checked = read('lks-abertura') !== 'nunca';
  intro.addEventListener('change', function () { write('lks-abertura', intro.checked ? '' : 'nunca'); changed('abertura', intro.checked ? 'sempre' : 'nunca'); });
  function prefs() { return { tema: read('lks-tema') || 'escuro', texto: read('lks-texto') || 'normal', animacao: motion.checked ? 'reduzida' : 'normal', abertura: intro.checked ? 'sempre' : 'nunca' }; }
  /* o que a conta guardou vale neste aparelho */
  function usePrefs(p) {
    p = Object.assign(prefs(), p);
    write('lks-tema', p.tema === 'escuro' ? '' : p.tema);
    write('lks-reduce-motion', p.animacao === 'reduzida' ? '1' : '');
    write('lks-abertura', p.abertura === 'nunca' ? 'nunca' : '');
    motion.checked = p.animacao === 'reduzida';
    intro.checked = p.abertura !== 'nunca';
    root.classList.toggle('reduce-motion', motion.checked);
    size(p.texto);
    ['tema', 'texto'].forEach(function (name) { document.querySelector('input[name="' + name + '"][value="' + p[name] + '"]').checked = true; });
    window.lksTema();
  }

  /* Nome e inicial no topo */
  var field = $('acc-name-field'), who = $('lks-account-name'), logged = false;
  function letter() {
    var name = who.textContent, first = name !== 'Visitante' && (name.match(/[\p{L}\p{N}]/u) || [''])[0];
    $('acc-letter').textContent = first ? first.toUpperCase() : '';
    $('acc-letter').hidden = !first;
  }
  function named(name) {
    write('lks-nome', name);
    field.value = name;
    if (!logged) who.textContent = name || 'Visitante';
    letter();
  }
  LKS.conta = { open: function (name) { return go($('acc-tab-' + name)); }, tab: function () { return open.id.slice(8); }, prefs: prefs, usePrefs: usePrefs, letter: letter, name: function () { return read('lks-nome'); }, forget: function () { named(''); now(); } };
  document.addEventListener('lks:conta', function (e) { logged = Boolean(e.detail.user); letter(); });
  $('acc-name-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = field.value.trim().replace(/\s+/g, ' ');
    named(name);
    field.blur();
    T.toast(name ? 'Pronto, ' + name + '.' : 'Nome apagado.');
  });

  /* O que já existe neste aparelho: rascunho com a equipe e memória da IA */
  function now() {
    var team = {}, facts = LKS.memoria.facts().length;
    try { team = JSON.parse(read('lks-equipe')) || {}; } catch (e) { /* nada guardado */ }
    var on = Boolean(team.name);
    $('acc-now-title').textContent = on ? 'Continue o site de ' + team.name : 'Comece o seu site';
    $('acc-now-text').textContent = on ? 'O seu rascunho está guardado neste aparelho.' : 'Conte o que você quer e veja a primeira versão na hora.';
    $('acc-now-go').textContent = on ? 'Continuar rascunho' : 'Criar meu site';
    $('acc-team-text').textContent = on ? 'Guardado neste aparelho: ' + team.name + '.' : 'Nenhum rascunho guardado.';
    $('acc-team-delete').hidden = !on;
    $('acc-facts').textContent = facts ? facts + (facts === 1 ? ' informação guardada' : ' informações guardadas') + ' neste aparelho.' : 'Nada por enquanto. Ela aprende conforme vocês conversam.';
    $('acc-forget').hidden = !facts;
  }
  document.addEventListener('lks:view', function (e) { if (e.detail.view === 'conta') now(); });
  /* rascunho feito nas antigas "IAs da LKS": segue na conversa, uma vez só */
  $('acc-now-go').addEventListener('click', function (e) {
    var s = null;
    try { s = JSON.parse(read('lks-equipe')); } catch (error) { /* nada guardado */ }
    if (!s || !s.name || !LKS.regras.TYPES[s.type] || !Array.isArray(s.parts)) return;
    e.preventDefault();
    var known = LKS.projeto.MODELS.some(function (m) { return m.key === s.model; });
    LKS.guiado.fromDraft(s, known ? s.model : LKS.regras.ranking(s)[0].key);
    write('lks-equipe', '');
    location.hash = 'builder';
  });
  $('acc-team-delete').addEventListener('click', async function () {
    if (!(await T.ask('Apagar o rascunho montado com a equipe? Não pode ser desfeito.', 'Apagar rascunho'))) return;
    write('lks-equipe', '');
    now();
    T.toast('Rascunho apagado.');
  });
  $('acc-forget').addEventListener('click', async function () {
    if (!(await T.ask('Apagar tudo o que a IA lembra sobre você?', 'Esquecer tudo'))) return;
    $('st-forget').click();
    now();
    T.toast('A IA esqueceu tudo.');
  });
  $('acc-backup').addEventListener('click', function () {
    var chats = LKS.estudio.chats();
    if (!chats.length) return T.toast('Ainda não há conversas para guardar.');
    LKS.arquivo.saveAll(chats);
    T.toast('Backup baixado. Guarde o arquivo em um lugar seguro.');
  });
  named(read('lks-nome'));
  now();
  select(tabs[0]);

  /* Rascunho da ideia do construtor, guardado só neste navegador. */
  var idea = document.getElementById('builder-prompt');
  var box = document.getElementById('acc-draft');
  if (!idea || !box) return;
  var KEY = 'lks-builder-draft';

  function show(text) {
    box.hidden = !text.trim();
    document.getElementById('acc-draft-text').textContent = text;
  }
  function save(text) {
    try {
      if (text.trim()) localStorage.setItem(KEY, text);
      else localStorage.removeItem(KEY);
    } catch (e) { /* sem armazenamento */ }
    show(text);
  }
  idea.addEventListener('input', function () { save(idea.value); });
  document.getElementById('acc-draft-delete').addEventListener('click', function () {
    idea.value = '';
    idea.dispatchEvent(new Event('input'));
  });

  var saved = '';
  try { saved = localStorage.getItem(KEY) || ''; } catch (e) { /* sem armazenamento */ }
  if (saved) {
    idea.value = saved;
    idea.dispatchEvent(new Event('input'));
  }
})();
