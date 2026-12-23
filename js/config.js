/* Configurações públicas do site (nada secreto aqui). */
window.LKS = (function () {
  /* Cole aqui sua CHAVE ALEATÓRIA do Pix (não use o telefone nem o CPF). */
  var PIX_CHAVE = '7a4d71f7-e607-4eee-b4dc-bd57758e9c89';
  /* Preços iniciais, em centavos. Com a plataforma ligada, valem os do painel (tela Preços), que chegam do servidor. */
  var PRECOS = {
    publicacao: 2990,      /* R$ 29,90, uma única vez por site, nos dois planos */
    hospedagemMes: 1200,   /* R$ 12,00 por mês */
    modelos: { especial: 300, premium: 500 }, /* modelos de site pagos: R$ 3,00 e R$ 5,00, uma única vez por conta */
    dominioAno: 7990       /* R$ 79,90 por ano com domínio próprio, no lugar da mensalidade */
  };
  /* project: projeto do estúdio que segue junto com a mensagem */
  function contato(message, project) {
    var campo = document.getElementById('f-message');
    if (campo && message) { campo.value = message.slice(0, 3000); campo.dispatchEvent(new Event('input', { bubbles: true })); }
    document.dispatchEvent(new CustomEvent('lks:pedido', { detail: { project: project || null } }));
    location.hash = 'contato';
    return false;
  }
  /* o painel mudou os preços: a tela acompanha */
  function mudar(p, modelos) { PRECOS.publicacao = p.publicacao; PRECOS.hospedagemMes = p.mes; PRECOS.dominioAno = p.ano; if (modelos) PRECOS.modelos = modelos; document.dispatchEvent(new CustomEvent('lks:precos')); }
  return { mudarPrecos: mudar, pixChave: PIX_CHAVE, precos: PRECOS, contato: contato };
})();
