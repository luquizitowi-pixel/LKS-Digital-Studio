/* Barra de navegação inferior no celular. */
(function () {
  var nav = document.createElement('nav');
  nav.className = 'lks-bar';
  nav.setAttribute('aria-label', 'Atalhos');
  [
    ['inicio', 'Início', 'M4 11l8-7 8 7M6 10v10h4v-6h4v6h4V10'],
    ['servicos', 'Serviços', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'],
    ['builder', 'Criar site', 'M3 5h18v14H3zM3 9h18M12 11v6M9 14h6'],
    ['ias', 'IAs', 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5'],
    ['contato', 'Contato', 'M4 6h16v12H4zM4 7l8 6 8-6'],
    ['conta', 'Conta', 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c0-4 3.5-6 8-6s8 2 8 6']
  ].forEach(function (item) {
    var a = document.createElement('a');
    a.href = '#' + item[0];
    a.setAttribute('aria-label', item[1]);
    a.setAttribute('data-nav', item[0]);
    if (item[0] === 'contato') a.className = 'so-vitrine'; /* no celular a barra tem cinco lugares: o contato entra quando "Criar site" sai */
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + item[2] + '"/></svg><span>' + item[1] + '</span>';
    if (location.hash === a.hash || (!location.hash && item[0] === 'inicio')) a.setAttribute('aria-current', 'page');
    nav.appendChild(a);
  });
  document.body.appendChild(nav);
})();
