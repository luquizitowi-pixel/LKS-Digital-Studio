/* Planos, comparação e resumo da contratação, iguais em todas as telas. Os valores vêm de LKS.precos, que o servidor atualiza.
   <div data-oferta></div> mostra as opções; data-oferta="escolher" também deixa escolher e abre o resumo.
   Os endereços são só demonstração: não há link. */
(function () {
  'use strict';
  var LKS = window.LKS, KEY = 'lks-plano';
  var money = function (c) { return 'R$\u00a0' + (c / 100).toFixed(2).replace('.', ','); };
  var price = function (c) { return '<b class="price">' + money(c) + '</b>'; };

  /* ---------- Opção escolhida: vale nesta aba e já vem marcada na hora de publicar ---------- */
  var chosen = '';
  try { chosen = sessionStorage.getItem(KEY) || ''; } catch (e) { /* sem armazenamento */ }
  if (chosen !== 'mensal' && chosen !== 'dominio') chosen = '';
  LKS.plano = function (next) {
    if (next === undefined) return chosen;
    chosen = next;
    try { sessionStorage.setItem(KEY, next); } catch (e) { /* sem armazenamento */ }
    return chosen;
  };

  /* Uma conta só para todas as telas. meses: hospedagem somada no primeiro ano. */
  function sums() {
    var P = LKS.precos, first = P.publicacao + P.hospedagemMes, year = P.publicacao + 12 * P.hospedagemMes;
    return { mensal: { agora: first, ano: year }, dominio: { agora: first + P.dominioAno, ano: year + P.dominioAno }, meses: 12 * P.hospedagemMes, P: P };
  }
  LKS.contas = sums;

  function rows(list) { return '<dl class="of-rows">' + list.map(function (r) { return '<div' + (r[2] ? ' class="' + r[2] + '"' : '') + '><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>'; }
  function card(kind, s, pick) {
    var P = s.P, own = kind === 'dominio', on = pick && chosen === kind;
    return '<article class="of-card' + (own ? '' : ' of-best') + (on ? ' is-on' : '') + '">' +
      (own ? '<p class="of-tag is-plain">Opcional</p>' : '<p class="of-tag">Recomendado: mais econômico</p>') +
      '<h3>' + (own ? 'Domínio próprio' : 'Endereço da LKS') + '</h3>' +
      '<p class="of-for">' + (own ? 'Para quem quer usar o próprio nome ou marca no endereço.' : 'Ideal para começar: seu site publicado gastando menos.') + '</p>' +
      '<p class="of-price">Primeiro pagamento <b>' + money(s[kind].agora) + '</b></p>' +
      rows([['Publicação, uma única vez', price(P.publicacao)], ['Hospedagem, 1º mês', price(P.hospedagemMes)], own ? ['Domínio próprio, 12 meses', price(P.dominioAno)] : ['Domínio próprio', 'Não precisa']]) +
      '<p class="of-next"><strong>Depois:</strong> ' + money(P.hospedagemMes) + ' por mês de hospedagem' + (own ? ', mais ' + money(P.dominioAno) + ' por ano, só se você quiser continuar com o domínio próprio.' : '. Nenhuma cobrança de domínio.') + '</p>' +
      (own ? '' : '<p class="of-save">Você economiza ' + money(P.dominioAno) + ' no primeiro ano.</p>') +
      (pick ? '<button type="button" class="btn ' + (own ? 'btn-ghost' : 'btn-primary') + '" data-plano="' + kind + '" aria-pressed="' + on + '">' + (on ? 'Opção escolhida' : 'Escolher esta opção') + '<span class="sr-only">: ' + (own ? 'domínio próprio' : 'endereço da LKS') + '</span></button>' : '') +
      '</article>';
  }
  /* O mesmo site nos dois quadros: só o endereço muda */
  function browser(kind, title, address, note) {
    return '<figure class="of-site ' + kind + '"><figcaption><strong>' + title + '</strong><span>' + note + '</span></figcaption>' +
      '<div class="of-win" aria-hidden="true"><div class="of-bar"><i></i><i></i><i></i><b>' + address + '</b></div>' +
      '<div class="of-page"><small>Academia Prime</small><em>Treine no seu ritmo</em><span></span><span></span><u>Aula experimental</u></div></div>' +
      '<p class="of-address"><span class="sr-only">Endereço de exemplo: </span>' + address + '</p></figure>';
  }
  function table(s) {
    var P = s.P, line = function (name, a, b, cls) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><th scope="row">' + name + '</th><td>' + money(a) + '</td><td>' + money(b) + '</td></tr>'; };
    return '<div class="of-year"><h3 class="of-h">Quanto custa no primeiro ano</h3><p>Contando 12 meses de hospedagem, com o primeiro mês incluído.</p>' +
      '<table class="of-table"><caption class="sr-only">Custo do primeiro ano em cada opção</caption><thead><tr><td></td><th scope="col">Endereço LKS</th><th scope="col">Domínio próprio</th></tr></thead><tbody>' +
      line('Publicação', P.publicacao, P.publicacao) + line('Hospedagem por 12 meses', s.meses, s.meses) + line('Domínio anual', 0, P.dominioAno) + line('Total no primeiro ano', s.mensal.ano, s.dominio.ano, 'is-total') + '</tbody></table>' +
      '<p class="of-save">Com o endereço da LKS, você economiza ' + money(s.dominio.ano - s.mensal.ano) + ' no primeiro ano.</p>' +
      '<ul class="of-facts"><li>A hospedagem custa ' + money(P.hospedagemMes) + ' por mês nas duas opções.</li><li>O domínio próprio é opcional: ' + money(P.dominioAno) + ' por ano. Um único pagamento pelo período anual completo do domínio próprio. Nunca é cobrado por mês.</li><li>O valor do domínio vale para .com.br, .com, .net e .org. Outras terminações podem custar mais.</li></ul></div>';
  }
  function same() {
    return '<div class="of-compare"><h3 class="of-h">O mesmo site. Dois endereços.</h3><p>O design, as funcionalidades e a experiência do seu site permanecem exatamente iguais. Você escolhe apenas qual endereço deseja utilizar. Ninguém é obrigado a contratar domínio próprio.</p><div class="of-pair">' +
      browser('is-lks', 'Endereço da LKS', 'academia.lksdigital.com.br', 'Mais econômico, ideal para começar') + browser('', 'Domínio próprio', 'www.academiaprime.com.br', 'Endereço exclusivo, com o seu nome ou marca') +
      '</div><p class="of-small">Endereços e site de demonstração, criados só para comparar.</p></div>';
  }
  /* Tudo o que se paga agora e tudo o que continua, antes de qualquer pagamento */
  function summary(kind, s) {
    var P = s.P, own = kind === 'dominio';
    return '<h3 tabindex="-1">Resumo da sua escolha: ' + (own ? 'domínio próprio' : 'endereço da LKS') + '</h3><div class="of-when"><div><h4>Primeiro pagamento</h4>' +
      rows([['Publicação <small>pagamento único</small>', price(P.publicacao)], ['Hospedagem <small>primeira mensalidade</small>', price(P.hospedagemMes)]].concat(own ? [['Domínio próprio <small>cobrança anual, 12 meses</small>', price(P.dominioAno)]] : [], [['Total', price(s[kind].agora), 'is-total']])) +
      '</div><div class="of-later"><h4>Próximas cobranças</h4>' + rows([['Hospedagem <small>a partir do 2º mês</small>', price(P.hospedagemMes) + ' por mês']].concat(own ? [['Domínio próprio <small>daqui a 12 meses, se quiser continuar com ele</small>', price(P.dominioAno) + ' por ano']] : [])) +
      '<p>' + (own ? '' : 'Nenhuma cobrança de domínio. ') + 'O pagamento é só por Pix. Nada é cobrado sozinho: perto de cada vencimento você recebe um aviso.</p></div></div>' +
      '<p class="of-open" role="status">Escolher aqui não cobra nada.</p>' +
      '<div class="actions"><a class="btn btn-primary" href="#builder">Criar meu site</a><button type="button" class="btn btn-ghost" data-plano="' + (own ? 'mensal' : 'dominio') + '">Trocar para ' + (own ? 'endereço da LKS' : 'domínio próprio') + '</button></div>';
  }
  /* Diz a verdade sobre a contratação: aberta, fechada ou sem resposta */
  function opening(box) {
    var line = box.querySelector('.of-open');
    if (!line) return;
    line.textContent = 'Escolher aqui não cobra nada. Conferindo se a contratação está aberta...';
    fetch('api/publicacao?acao=config').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (c) {
      line.textContent = c.enabled && c.payments ? 'Escolher aqui não cobra nada. Crie o site de graça e pague só quando for publicar: esta opção já vem marcada.' + (chosen === 'dominio' && !c.domains ? ' O domínio próprio ainda não está à venda.' : '')
        : 'A contratação ainda não está aberta, e nada é cobrado. Você já pode criar o site e ver a prévia de graça.';
    }).catch(function () { line.textContent = 'Escolher aqui não cobra nada. Não conseguimos conferir agora se a contratação está aberta. Você já pode criar o site de graça.'; });
  }
  function draw(box) {
    var pick = box.dataset.oferta === 'escolher', s = sums();
    box.classList.add('of');
    box.innerHTML = '<div class="of-cards">' + card('mensal', s, pick) + card('dominio', s, pick) + '</div>' + (pick ? '<section class="of-resumo" aria-label="Resumo da contratação"' + (chosen ? '' : ' hidden') + '>' + (chosen ? summary(chosen, s) : '') + '</section>' : '') + table(s) + same();
    return box;
  }
  LKS.oferta = draw;
  function all() { document.querySelectorAll('[data-oferta]').forEach(draw); }
  /* o servidor quase sempre confirma os mesmos preços: só redesenha se algum mudou, para não cortar a entrada */
  var shown = JSON.stringify(LKS.precos);
  document.addEventListener('lks:precos', function () { var now = JSON.stringify(LKS.precos); if (now !== shown) { shown = now; all(); } });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-plano]'), box = b && b.closest('[data-oferta]');
    if (!box) return;
    LKS.plano(b.dataset.plano);
    draw(box);
    opening(box);
    var title = box.querySelector('.of-resumo h3');
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'center' });
  });
  document.addEventListener('lks:view', function (e) { if (e.detail.view === 'planos' && chosen) document.querySelectorAll('[data-oferta="escolher"]').forEach(opening); });
  all();
  if (chosen && location.hash === '#planos') document.querySelectorAll('[data-oferta="escolher"]').forEach(opening);
})();
