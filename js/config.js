/* Configurações públicas do site (nada secreto aqui). */
window.LKS = (function () {
  /* Preços iniciais, em centavos. Com a plataforma ligada, valem os do painel (tela Preços), que chegam do servidor. */
  var PRECOS = {
    publicacao: 5990,      /* R$ 59,90, uma única vez por site */
    hospedagemMes: 1490,   /* R$ 14,90 por mês, com ou sem domínio próprio */
    dominioAno: 14990      /* R$ 149,90 por ano de domínio próprio, somado à hospedagem */
  };
  /* o painel mudou os preços: a tela acompanha */
  function mudar(p) {
    if (![p.publicacao, p.mes, p.ano].every(Number.isInteger)) return; /* resposta incompleta não apaga o preço da tela */
    PRECOS.publicacao = p.publicacao; PRECOS.hospedagemMes = p.mes; PRECOS.dominioAno = p.ano; document.dispatchEvent(new CustomEvent('lks:precos'));
  }
  return { mudarPrecos: mudar, precos: PRECOS };
})();
