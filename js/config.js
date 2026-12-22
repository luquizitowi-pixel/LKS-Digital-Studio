/* Configurações públicas do site (nada secreto aqui). */
window.LKS = (function () {
  /* Cole aqui sua CHAVE ALEATÓRIA do Pix (não use o telefone nem o CPF). */
  var PIX_CHAVE = '7a4d71f7-e607-4eee-b4dc-bd57758e9c89';
  /* Preços oficiais, em centavos. Altere somente aqui: textos e Pix usam estes valores. */
  var PRECOS = Object.freeze({
    publicacao: 2990,      /* R$ 29,90, uma vez por site, na opção com hospedagem mensal */
    hospedagemMes: 1200,   /* R$ 12,00 por mês */
    dominioAno: 7990       /* R$ 79,90 por ano: inclui a publicação e dispensa a mensalidade */
  });
  /* project: projeto do estúdio que segue junto com a mensagem */
  function contato(message, project) {
    var campo = document.getElementById('f-message');
    if (campo && message) { campo.value = message.slice(0, 3000); campo.dispatchEvent(new Event('input', { bubbles: true })); }
    document.dispatchEvent(new CustomEvent('lks:pedido', { detail: { project: project || null } }));
    location.hash = 'contato';
    return false;
  }
  return { pixChave: PIX_CHAVE, precos: PRECOS, contato: contato };
})();
