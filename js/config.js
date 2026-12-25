/* Configurações públicas do site (nada secreto aqui). */
window.LKS = (function () {
  /* Preços iniciais, em centavos. Com a plataforma ligada, valem os do painel (tela Preços), que chegam do servidor. */
  var PRECOS = {
    publicacao: 2990,      /* R$ 29,90, uma única vez por site, nos dois planos */
    hospedagemMes: 1200,   /* R$ 12,00 por mês */
    dominioAno: 7990       /* R$ 79,90 por ano com domínio próprio, no lugar da mensalidade */
  };
  /* o painel mudou os preços: a tela acompanha */
  function mudar(p) { PRECOS.publicacao = p.publicacao; PRECOS.hospedagemMes = p.mes; PRECOS.dominioAno = p.ano; document.dispatchEvent(new CustomEvent('lks:precos')); }
  return { mudarPrecos: mudar, precos: PRECOS };
})();
