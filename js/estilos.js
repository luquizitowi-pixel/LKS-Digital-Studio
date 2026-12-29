/* Liga as folhas de estilo que não seguram a primeira pintura (marcadas com data-tardio), sem mudar a ordem delas. */
(function () {
  'use strict';
  document.querySelectorAll('link[data-tardio]').forEach(function (l) { l.media = 'all'; });
})();
