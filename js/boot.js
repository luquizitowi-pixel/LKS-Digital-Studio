/* Executa antes da pintura: marca JS ativo e decide se a abertura será exibida. */
(function () {
  var d = document.documentElement;
  d.classList.add('has-js');
  try { if (localStorage.getItem('lks-vitrine') === '1') d.classList.add('vitrine'); } catch (e) { /* sem armazenamento */ }
  /* tema: preto e cinza (padrão), branco e cinza ou o do aparelho. Antes da primeira pintura, para não piscar. */
  var system = matchMedia('(prefers-color-scheme: light)');
  window.lksTema = function () {
    var want = 'escuro';
    try { want = localStorage.getItem('lks-tema') || want; } catch (e) { /* sem armazenamento */ }
    var light = want === 'claro' || (want === 'sistema' && system.matches);
    d.classList.toggle('claro', light);
    document.querySelector('meta[name="theme-color"]').content = light ? '#ffffff' : '#000000';
    document.querySelector('meta[name="color-scheme"]').content = light ? 'light' : 'dark';
  };
  window.lksTema();
  try {
    var size = localStorage.getItem('lks-texto');
    if (size === 'grande' || size === 'maior') d.classList.add('texto-' + size);
    if (localStorage.getItem('lks-reduce-motion') === '1') d.classList.add('reduce-motion');
  } catch (e) { /* sem armazenamento */ }
  system.addEventListener('change', window.lksTema);
  try {
    var forced = /[?&]intro=1/.test(location.search);
    var seen = sessionStorage.getItem('lks-intro-seen') === '1' || localStorage.getItem('lks-abertura') === 'nunca';
    if (seen && !forced) d.classList.add('skip-intro');
  } catch (e) { /* armazenamento indisponível: mostra a abertura */ }
})();
