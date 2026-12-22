'use strict';
/** Catálogo de cobranças. É daqui que sai o valor cobrado; a tela só mostra. O teste confere com js/config.js. */
module.exports = Object.freeze({
  publicacao: { centavos: 4190, nome: 'Publicação do site + 1º mês de hospedagem' },
  mensalidade: { centavos: 1200, nome: 'Hospedagem do site por 1 mês' },
  publicacao_dominio: { centavos: 10980, nome: 'Publicação do site + 1 ano com domínio próprio' },
  dominio: { centavos: 7990, nome: 'Site com domínio próprio por 1 ano' },
});
