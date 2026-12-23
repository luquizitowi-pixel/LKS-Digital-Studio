/* Executa antes da pintura: marca JS ativo e decide se a abertura será exibida. */
(function () {
  var d = document.documentElement;
  d.classList.add('has-js');
  try { if (localStorage.getItem('lks-vitrine') === '1') d.classList.add('vitrine'); } catch (e) { /* sem armazenamento */ }
  try {
    var forced = /[?&]intro=1/.test(location.search);
    var seen = sessionStorage.getItem('lks-intro-seen') === '1';
    if (seen && !forced) d.classList.add('skip-intro');
  } catch (e) { /* armazenamento indisponível: mostra a abertura */ }
})();
