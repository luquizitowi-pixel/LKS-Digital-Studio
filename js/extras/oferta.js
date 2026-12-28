/* Preços e comparação de endereços, iguais em todas as telas. Os valores vêm de LKS.precos, que o servidor atualiza.
   Uso: <div data-oferta></div> ou LKS.oferta(elemento). Os endereços são só demonstração: não há link. */
(function () {
  'use strict';
  var LKS = window.LKS;
  var money = function (c) { return 'R$ ' + (c / 100).toFixed(2).replace('.', ','); };
  /* O mesmo site nos dois cartões: só o endereço muda */
  function browser(kind, title, address, note) {
    return '<figure class="of-site ' + kind + '"><figcaption><strong>' + title + '</strong><span>' + note + '</span></figcaption>' +
      '<div class="of-win" aria-hidden="true"><div class="of-bar"><i></i><i></i><i></i><b>' + address + '</b></div>' +
      '<div class="of-page"><small>Academia Prime</small><em>Treine no seu ritmo</em><span></span><span></span><u>Aula experimental</u></div></div>' +
      '<p class="of-address"><span class="sr-only">Endereço de exemplo: </span>' + address + '</p></figure>';
  }
  function html() {
    var P = LKS.precos, first = P.publicacao + P.hospedagemMes;
    return '<div class="of-cards">' +
      '<article class="of-card"><h3>Publicação</h3><p class="of-price"><b>' + money(P.publicacao) + '</b> uma única vez</p><p>Coloca o seu site no ar. Paga uma vez por site.</p></article>' +
      '<article class="of-card"><h3>Hospedagem</h3><p class="of-price"><b>' + money(P.hospedagemMes) + '</b> por mês</p><p>Mantém o site no ar, com certificado de segurança e endereço da LKS incluído.</p></article>' +
      '<article class="of-card of-best"><span class="of-tag">Opcional</span><h3>Domínio próprio</h3><p class="of-price"><b>' + money(P.dominioAno) + '</b> por ano</p>' +
      '<p><strong>' + money(P.dominioAno) + ' por ano. Um único pagamento pelo período anual completo do domínio próprio.</strong></p>' +
      '<ul><li>12 meses do seu endereço, como suaempresa.com.br</li><li>Registro, configuração e ligação ao site</li><li>Avisos antes de vencer</li></ul>' +
      '<p class="of-small">Somado à hospedagem mensal. Vale para .com.br, .com, .net e .org; outras terminações podem custar mais.</p></article></div>' +
      '<p class="of-total">Primeiro pagamento: <b>' + money(first) + '</b> com o endereço da LKS, ou <b>' + money(first + P.dominioAno) + '</b> com domínio próprio. Depois, só ' + money(P.hospedagemMes) + ' por mês, e o domínio uma vez por ano se você quiser continuar com ele.</p>' +
      '<div class="of-compare"><h3>O mesmo site, dois endereços</h3><p>O design não muda. O domínio próprio não é obrigatório.</p><div class="of-pair">' +
      browser('', 'Sem domínio próprio', 'academia.lksdigital.com.br', 'Incluído na hospedagem') + browser('is-own', 'Com domínio próprio', 'www.academiaprime.com.br', 'Só o nome do seu negócio') +
      '</div><p class="of-small">Endereços e site de demonstração, criados só para comparar.</p></div>';
  }
  function draw(box) { box.classList.add('of'); box.innerHTML = html(); return box; }
  LKS.oferta = draw;
  function all() { document.querySelectorAll('[data-oferta]').forEach(draw); }
  document.addEventListener('lks:precos', all);
  all();
})();
