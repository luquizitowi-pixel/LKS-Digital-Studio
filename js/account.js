/* Minha conta: abas internas e preferência de animação. Sem autenticação. */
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
      var next = tabs[(i + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
  select(tabs[0]);

  var motion = document.getElementById('pref-motion');
  try { motion.checked = localStorage.getItem('lks-reduce-motion') === '1'; } catch (e) { /* sem armazenamento */ }
  document.documentElement.classList.toggle('reduce-motion', motion.checked);
  motion.addEventListener('change', function () {
    document.documentElement.classList.toggle('reduce-motion', motion.checked);
    try {
      if (motion.checked) localStorage.setItem('lks-reduce-motion', '1');
      else localStorage.removeItem('lks-reduce-motion');
    } catch (e) { /* sem armazenamento */ }
  });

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
