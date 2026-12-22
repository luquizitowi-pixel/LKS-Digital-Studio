/* Configurações públicas do site (nada secreto aqui). */
window.LKS = (function () {
  /* Cole aqui sua CHAVE ALEATÓRIA do Pix (não use o telefone nem o CPF). */
  var PIX_CHAVE = '7a4d71f7-e607-4eee-b4dc-bd57758e9c89';
  function contato(message) {
    var campo = document.getElementById('f-message');
    if (campo && message) { campo.value = message.slice(0, 3000); campo.dispatchEvent(new Event('input', { bubbles: true })); }
    location.hash = 'contato';
    return false;
  }
  return { pixChave: PIX_CHAVE, contato: contato };
})();
