/* Minha conta: abas internas, aparência e preferências. Sem autenticação. */
(function () {
  'use strict';
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.acc-tabs [role="tab"]'));
  if (!tabs.length) return;

  function select(tab) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { select(tab); });
    tab.addEventListener('keydown', function (e) {
      var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      var next = i;
      do next = (next + step + tabs.length) % tabs.length; while (!tabs[next].offsetParent); /* pula a aba escondida */
      next = tabs[next];
      select(next);
      next.focus();
    });
  });
  select(tabs[0]);

  /* Aparência e preferências: guardadas só neste navegador. O boot.js aplica antes da primeira pintura. */
  var root = document.documentElement, LKS = window.LKS, T = LKS.tela;
  function $(id) { return document.getElementById(id); }
  function read(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
  function write(key, value) { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch (e) { /* sem armazenamento */ } }
  function still() { return root.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function choice(name, saved, change) {
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (input) {
      if (input.value === saved) input.checked = true;
      input.addEventListener('change', function () { change(input.value, input); });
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
  choice('texto', read('lks-texto') || 'normal', function (value) {
    write('lks-texto', value === 'normal' ? '' : value);
    root.classList.toggle('texto-grande', value === 'grande');
    root.classList.toggle('texto-maior', value === 'maior');
    window.dispatchEvent(new Event('resize')); /* as marcas que deslizam medem de novo */
  });
  var motion = $('pref-motion'), intro = $('pref-intro');
  motion.checked = read('lks-reduce-motion') === '1';
  motion.addEventListener('change', function () {
    root.classList.toggle('reduce-motion', motion.checked);
    write('lks-reduce-motion', motion.checked ? '1' : '');
  });
  intro.checked = read('lks-abertura') !== 'nunca';
  intro.addEventListener('change', function () { write('lks-abertura', intro.checked ? '' : 'nunca'); });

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
  LKS.conta = { name: function () { return read('lks-nome'); }, forget: function () { named(''); now(); } };
  document.addEventListener('lks:conta', function (e) { logged = Boolean(e.detail.user); $('acc-name-row').hidden = logged; letter(); });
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
    $('acc-now-title').textContent = on ? 'Continue o site de ' + team.name : 'Comece pelo rascunho do seu site';
    $('acc-now-text').textContent = on ? 'O seu rascunho está guardado neste aparelho.' : 'Responda poucas perguntas e veja a primeira versão na hora.';
    $('acc-now-go').textContent = on ? 'Continuar rascunho' : 'Montar meu rascunho';
    $('acc-team-text').textContent = on ? 'Guardado neste aparelho: ' + team.name + '.' : 'Nenhum rascunho guardado.';
    $('acc-team-delete').hidden = !on;
    $('acc-facts').textContent = facts ? facts + (facts === 1 ? ' informação guardada' : ' informações guardadas') + ' neste aparelho.' : 'Nada por enquanto. Ela aprende conforme vocês conversam.';
    $('acc-forget').hidden = !facts;
  }
  document.addEventListener('lks:view', function (e) { if (e.detail.view === 'conta') now(); });
  $('acc-team-delete').addEventListener('click', async function () {
    if (!(await T.ask('Apagar o rascunho montado com a equipe? Não pode ser desfeito.', 'Apagar rascunho'))) return;
    LKS.equipe.forget();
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

  /* a aba escondida na vitrine não pode ficar aberta */
  document.addEventListener('lks:vitrine', function (e) { if (e.detail.on && $('acc-tab-atividade').getAttribute('aria-selected') === 'true') select(tabs[0]); });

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
