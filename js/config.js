/* Configurações públicas do site (nada secreto aqui). */
window.LKS = (function () {
  var NUMBER = '5514991047184';
  var DISPLAY = '+55 14 99104-7184';
  var DEFAULT_MESSAGE = 'Olá! Conheci a LKS Digital Studio pelo site e gostaria de conhecer melhor os serviços e possibilidades de criação.';
  function waLink(message) {
    var text = encodeURIComponent(message || DEFAULT_MESSAGE).replace(/[!'()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); });
    return 'https://wa.me/' + NUMBER + '?text=' + text;
  }
  return { number: NUMBER, display: DISPLAY, defaultMessage: DEFAULT_MESSAGE, waLink: waLink };
})();
