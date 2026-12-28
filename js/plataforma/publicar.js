/* Publicação dentro do construtor: endereço, plano, pagamento, publicar, acompanhar, atualizar e histórico.
   Quem decide se pode publicar é o servidor; aqui o botão só acompanha a situação. */
(function () {
  'use strict';
  var LKS = window.LKS, N = LKS.nuvem;
  if (!N) return;
  var T = LKS.tela, el = T.el, S = LKS.estudio, PRICE = LKS.precos;
  var price = function (c) { return el('b', 'price', money(c)); };
  var STEPS = [['aguardando_processamento', 'Na fila'], ['preparando', 'Preparando os arquivos'], ['publicando', 'Enviando para a hospedagem e ligando o endereço'], ['verificando', 'Conferindo se o site abriu na internet, com HTTPS']];
  var ORDER = { pendente: 'Aguardando pagamento', aprovado: 'Pago', recusado: 'Pagamento recusado', cancelado: 'Cancelado', expirado: 'Expirado', estornado: 'Devolvido', contestado: 'Contestado' };
  var DEPLOY = { na_fila: 'Na fila', preparando: 'Preparando', publicando: 'Enviando', verificando: 'Conferindo', publicada: 'Publicada', falhou: 'Falhou', cancelada: 'Cancelada' };
  var KIND = { publicacao: 'Primeira publicação', atualizacao: 'Atualização', recuperacao: 'Volta de versão' };
  var WHY = {
    hosting_down: 'A hospedagem não respondeu.', hosting_refused: 'A hospedagem recusou os arquivos.', not_reachable: 'O endereço não abriu com a versão nova a tempo.', asset_missing: 'Uma foto do site não foi encontrada. Troque a foto e publique de novo.',
    empty_site: 'O site está sem nenhuma seção visível.', sensitive_form: 'Por segurança, o formulário não pode pedir senha nem dados de cartão. Tire esse campo e publique de novo.', photos_not_sent: 'As fotos ainda não foram enviadas. Salve o projeto e publique de novo.', invalid_project: 'O projeto não pôde ser lido.', interrompida: 'A publicação foi interrompida várias vezes.'
  };
  var money = function (c) { return 'R$ ' + (c / 100).toFixed(2).replace('.', ','); };
  var date = function (t) { return new Date(t).toLocaleDateString('pt-BR'); };
  var when = function (t) { return new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };
  var why = function (code) { return WHY[String(code || '').split(':')[0]] || 'Algo deu errado do nosso lado.'; };

  var dialog = null, id = '', data = null, orders = [], renewal = null, domainRenewal = null, asked = [], config = {}, busy = false, timer = null, watch = 0, slugOpen = false, plan = 'mensal', body, say;
  var pix = null, other = false; /* código Pix aberto; other: a pessoa quer ver as opções de novo */
  var renewing = false; /* voltou do Mercado Pago depois de ligar a renovação */
  var running = function () { return STEPS.some(function (s) { return s[0] === data.site.status; }); };

  /* Uma ação por vez. work devolve a situação nova, quando houver. */
  async function run(waiting, work, done) {
    if (busy) return;
    busy = true;
    say.textContent = waiting;
    lock(true);
    try {
      var next = await work();
      if (next) data = next;
      if (dialog) { draw(); say.textContent = done || ''; }
    } catch (e) { if (dialog) { draw(); say.textContent = e.message; } }
    busy = false;
    lock(false);
    follow();
  }
  function lock(on) { if (body) body.querySelectorAll('button,input').forEach(function (b) { if (on) { b.dataset.was = b.disabled ? '1' : ''; b.disabled = true; } else if ('was' in b.dataset) { b.disabled = b.dataset.was === '1'; delete b.dataset.was; } }); }
  var post = function (acao, more) { return N.api('POST', 'publicacao', Object.assign({ acao: acao, id: id }, more)); };
  function take(r) { orders = r.orders; renewal = r.renewal; domainRenewal = r.domain_renewal; asked = r.requests; }
  async function reload() {
    var both = await Promise.all([N.api('GET', 'publicacao', { acao: 'situacao', id: id }), N.api('GET', 'pagamentos', { acao: 'pedidos', id: id })]);
    take(both[1]);
    pix = null;
    if (config.payments && unpaid()) pix = await N.api('GET', 'pagamentos', { acao: 'pix', id: id }).then(function (r) { return r.pix; }, function () { return null; /* a tela oferece gerar o código de novo */ });
    return both[0];
  }
  function unpaid() { return orders.find(function (o) { return o.status === 'pendente' || o.status === 'recusado'; }); }
  var valid = function () { return pix && Date.parse(pix.until) > Date.now(); };
  /* Com o código na tela, confere sozinha. Só redesenha se algo mudou, para não atrapalhar quem está copiando. */
  async function look() {
    if (busy || !dialog || !pix) return follow();
    var target = id, was = JSON.stringify(orders);
    busy = true; watch -= 1;
    try {
      var r = await N.api('POST', 'pagamentos', { acao: 'conferir', id: id });
      if (!dialog || id !== target) { busy = false; return; }
      if (JSON.stringify(r.orders) !== was) {
        take(r);
        if (!unpaid()) { pix = null; other = false; }
        data = await N.api('GET', 'publicacao', { acao: 'situacao', id: id });
        draw();
        if (!pix) say.textContent = arrived();
      }
    } catch (e) { /* sem resposta agora: tenta na próxima volta */ }
    busy = false;
    follow();
  }
  function arrived() { return 'Pagamento confirmado.' + (running() ? ' A publicação começou sozinha.' : ''); }
  /* Enquanto publica, a tela acompanha. Se ela fechar, o servidor continua sozinho. */
  function follow() {
    clearTimeout(timer);
    if (!dialog || !data) return;
    if (!running() && valid() && !other) {
      if (watch > 0 && !document.hidden) timer = setTimeout(look, 6000);
      return;
    }
    if (!running()) {
      /* voltou do pagamento e ele ainda não foi confirmado: confere de novo por 2 minutos */
      if (watch > 0 && !data.site.paid) timer = setTimeout(function () { watch -= 1; check(true); }, 6000);
      return;
    }
    timer = setTimeout(async function () {
      if (busy) return follow();
      var target = id;
      try {
        var next = await post('andamento');
        if (!dialog || id !== target || busy) return;
        data = next;
        draw();
        if (data.site.status === 'publicado') say.textContent = 'Seu site está no ar.';
        if (data.site.status === 'falha') say.textContent = 'A publicação não foi concluída.';
      } catch (e) { if (dialog) say.textContent = e.message; }
      follow();
    }, 1500);
  }

  /* ---------- Partes da tela ---------- */
  function block(title) { var s = el('section', 'pb-block'); s.append(el('h3', '', title)); body.append(s); return s; }
  /* Não há atendimento humano: a dúvida vai para a conversa de "Criar meu site", em uma conversa nova. */
  function doubt(question) {
    return T.button('Perguntar à IA da LKS', function () { dialog.close(); S.ask(question); }, 'lks-link');
  }
  /* Pedido de revisão: avisa a equipe, mas não reativa o site */
  function reviewBox() {
    var r = data.review, box = el('div', 'pb-review');
    if (r && r.status === 'aberto') { box.append(el('p', 'pb-ok', 'Pedido de revisão enviado em ' + date(r.created_at) + '. O site continua fora do ar até a conferência. A resposta aparece aqui e em Notificações.')); return box; }
    if (r && r.status === 'recusado') box.append(el('p', 'pb-warn', 'Resposta ao seu último pedido: ' + r.answer));
    var form = el('form'), label = el('label', '', 'O que você corrigiu?'), area = el('textarea');
    area.id = label.htmlFor = 'pb-corrigi'; area.required = true; area.minLength = 3; area.maxLength = 500; area.rows = 3;
    form.append(label, area, el('button', 'btn btn-primary', 'Já corrigi, pedir revisão'));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      run('Enviando o pedido...', function () { return post('pedir_revisao', { mensagem: area.value }); }, 'Pedido enviado.');
    });
    box.append(form);
    return box;
  }
  function drawTop() {
    var top = el('div', 'pb-top'), info = el('div'), s = data.site, local = S.chats().find(function (c) { return c.cloud && c.cloud.id === id; });
    if (local && local.project) top.append(T.thumb(function () { return local.project; }));
    info.append(el('strong', '', data.project.title), el('span', 'pl-badge is-' + s.status, N.STATUS[s.status]));
    if (s.paid_until) info.append(el('p', '', 'Hospedagem ' + (s.paid ? 'paga até ' : 'vencida em ') + date(s.paid_until) + '.' + (s.domain_until ? ' Domínio próprio ' + (s.domain_paid ? 'pago até ' : 'vencido em ') + date(s.domain_until) + '.' : '')));
    if (s.live && s.status !== 'suspenso') {
      var a = el('a', 'btn btn-primary', 'Abrir o site no ar');
      a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      info.append(a, T.button('Copiar endereço', function () { navigator.clipboard.writeText(s.url).then(function () { say.textContent = 'Endereço copiado.'; }, function () { say.textContent = 'Não foi possível copiar.'; }); }, 'btn btn-ghost'));
    }
    top.append(info);
    body.append(top);
    if (s.status === 'suspenso') body.append(el('p', 'pb-warn', s.suspended_reason === 'pagamento' ? 'O site está fora do ar porque a hospedagem venceu ou o pagamento foi devolvido. Nada foi apagado: pague abaixo e ele volta sozinho.' : 'O site foi suspenso pela equipe da LKS e está fora do ar. Nada foi apagado, e o projeto continua na sua conta.'));
    if (s.status === 'suspenso' && s.suspended_reason !== 'pagamento') body.append(
      el('p', 'pb-warn', s.suspended_reason && s.suspended_reason !== 'equipe' ? 'Motivo informado pela equipe: ' + s.suspended_reason : 'O motivo não foi informado.'),
      el('p', '', 'Como regularizar: abra o projeto, corrija o que o motivo aponta e salve. A IA da LKS ajuda a entender e a corrigir. Depois avise abaixo: a equipe confere e só então o site volta.'),
      doubt('Meu site foi suspenso. O que isso significa?'), reviewBox());
  }
  function drawSlug() {
    var s = data.site, box = block('1. Endereço do site');
    if (s.slug && !slugOpen) {
      box.append(el('p', 'pb-url', s.url.replace(/^https?:\/\//, '')));
      if (!running() && s.status !== 'suspenso') box.append(T.button('Trocar endereço', function () { slugOpen = true; draw(); document.getElementById('pb-slug').focus(); }, 'lks-link'));
      return;
    }
    var form = el('form', 'pb-slug'), input = el('input'), label = el('label', '', 'Escolha o nome'), row = el('div'), note = el('p', 'st-small');
    input.id = label.htmlFor = 'pb-slug';
    input.maxLength = 60; input.autocomplete = 'off'; input.spellcheck = false;
    input.setAttribute('autocapitalize', 'none');
    input.value = s.slug || T.fileName(data.project.business_name || data.project.title).slice(0, 40).replace(/-+$/, '');
    note.setAttribute('role', 'status');
    row.append(input, el('span', '', '.' + config.domain));
    var ask = 0;
    async function look() {
      var mine = ++ask;
      if (!input.value.trim()) { note.textContent = ''; return; }
      try {
        var r = await N.api('GET', 'publicacao', { acao: 'endereco', id: id, nome: input.value });
        if (mine !== ask) return;
        note.textContent = { free: 'Livre: ' + r.slug + '.' + config.domain, taken: 'Esse nome já está em uso.', reserved: 'Esse nome é reservado.', invalid: 'Use de 3 a 40 letras, números ou hífen.' }[r.state];
      } catch (e) { if (mine === ask) note.textContent = e.message; }
    }
    var wait;
    input.addEventListener('input', function () { clearTimeout(wait); wait = setTimeout(look, 400); });
    form.append(label, row, note, T.button(s.slug ? 'Trocar' : 'Usar este endereço', function () { form.requestSubmit(); }, 'btn btn-ghost'));
    if (s.slug) form.append(el('p', 'st-small', 'O site sai do endereço antigo na hora, e ele fica guardado para você por 90 dias.'));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      run('Guardando o endereço...', async function () { var next = await post('endereco', { nome: input.value }); slugOpen = false; return next; }, 'Endereço guardado.');
    });
    box.append(form);
    look();
  }
  /* centavos: o valor que está na tela. Se o servidor registrou outro, ninguém é levado ao pagamento. */
  function pay(plano, centavos) {
    run(data.site.live ? 'Gerando o Pix...' : 'Testando se o seu site está pronto para ir ao ar. Só depois disso geramos o Pix...', async function () {
      var r = await N.api('POST', 'pagamentos', { acao: 'criar', id: id, plano: plano });
      if (r.paid) { /* um código anterior já tinha sido pago: nada novo é cobrado */
        take(await N.api('GET', 'pagamentos', { acao: 'pedidos', id: id }));
        pix = null; other = false;
        return N.api('GET', 'publicacao', { acao: 'situacao', id: id });
      }
      if (r.order.amount_cents !== centavos) {
        var now = await fetch('api/publicacao?acao=config').then(function (x) { return x.json(); });
        if (now.prices) LKS.mudarPrecos(now.prices);
        take(await N.api('GET', 'pagamentos', { acao: 'pedidos', id: id }));
        throw new Error('O preço mudou enquanto esta tela estava aberta. Nada foi cobrado. Confira o valor novo abaixo antes de pagar.');
      }
      take(await N.api('GET', 'pagamentos', { acao: 'pedidos', id: id }));
      pix = r.pix; other = false; watch = 200;
      return N.api('GET', 'publicacao', { acao: 'situacao', id: id });
    }).then(function () {
      if (!dialog || !data) return;
      if (pix && !other) { say.textContent = 'Pix pronto. Pague e espere: a confirmação aparece aqui sozinha.'; var card = body.querySelector('.pb-pix'); if (card) { card.scrollIntoView({ block: 'start' }); card.querySelector('h4').focus({ preventScroll: true }); } }
      else if (!unpaid() && !say.textContent) say.textContent = arrived();
    });
  }
  function drawPix(box, open) {
    var card = el('div', 'pb-pix'), title = el('h4', '', 'Pague ' + money(pix.amount_cents) + ' com Pix'), label = el('label', '', 'Pix copia e cola'), code = el('textarea');
    title.tabIndex = -1;
    code.id = label.htmlFor = 'pb-pix-code'; code.readOnly = true; code.rows = 3; code.value = pix.code; code.spellcheck = false;
    code.addEventListener('focus', function () { code.select(); });
    var tap = T.button('Copiar código Pix', function () {
      var done = function () { tap.textContent = 'Código copiado'; say.textContent = 'Código copiado. Abra o aplicativo do seu banco, escolha Pix, copia e cola, e confirme.'; setTimeout(function () { tap.textContent = 'Copiar código Pix'; }, 4000); };
      var fail = function () { code.focus(); code.select(); say.textContent = 'Não foi possível copiar sozinho. O código está selecionado: toque em Copiar.'; };
      if (navigator.clipboard) navigator.clipboard.writeText(pix.code).then(done, fail); else fail();
    }, 'btn btn-primary');
    card.append(title, el('p', '', open.description + '.'));
    if (pix.image) { var img = el('img'); img.src = pix.image; img.alt = 'QR Code do Pix de ' + money(pix.amount_cents); img.width = img.height = 220; card.append(img); }
    card.append(tap, label, code, el('p', 'pb-wait', 'Esperando o pagamento. Assim que ele cair, esta tela muda sozinha' + (data.site.live ? '.' : ' e o seu site começa a ser publicado.')),
      el('p', 'st-small', 'No celular, copie o código e cole no aplicativo do banco. No computador, aponte a câmera do banco para o QR Code. Vale até ' + when(pix.until) + '. O Mercado Pago recebe por nós: confira o valor antes de confirmar.'));
    var row = el('div', 'pl-actions');
    row.append(T.button('Já paguei, conferir', function () { check(); }, 'btn btn-ghost'), T.button('Escolher outra opção', function () { other = true; draw(); }, 'lks-link'));
    card.append(row);
    box.append(card);
  }
  function drawPay() {
    var s = data.site, box = block('2. Plano e pagamento'), open = unpaid();
    if (s.paid) box.append(el('p', '', 'Hospedagem paga até ' + date(s.paid_until) + '.'));
    if (s.domain_until) box.append(el('p', s.domain_paid ? '' : 'pb-warn', s.domain_paid ? 'Domínio próprio pago até ' + date(s.domain_until) + '.' : 'O período anual do domínio próprio venceu em ' + date(s.domain_until) + '. ' + (s.domain_off ? 'O site não abre mais nesse endereço, só no da LKS.' : 'Renove para o seu endereço não ser desligado.')));
    if (s.cancel_asked_at) {
      box.append(el('p', 'pb-warn', 'Você cancelou este plano. ' + (s.paid ? 'O site fica no ar até ' + date(s.paid_until) + ' e depois sai sozinho, sem nova cobrança.' : 'Não haverá nova cobrança.')));
      if (s.paid) box.append(T.button('Voltar atrás no cancelamento', function () { settle('Desfazendo...', { acao: 'cancelar_plano', desfazer: true }, 'Cancelamento desfeito. A renovação automática não volta sozinha: ligue de novo se quiser.'); }, 'btn btn-ghost'));
    }
    drawRenewal(box, 'mensal');
    if (s.domain_until) drawRenewal(box, 'dominio');
    if (!config.payments) { box.append(el('p', 'pb-warn', 'O pagamento pela conta ainda não está ligado. A publicação fica bloqueada até lá.')); return; }
    if (s.status === 'suspenso' && s.suspended_reason !== 'pagamento') return;
    if (open && valid() && !other) { drawPix(box, open); drawCancel(box); return; }
    if (open) {
      box.append(el('p', '', open.description + ': ' + money(open.amount_cents) + '. ' + ORDER[open.status] + '.'));
      box.append(T.button('Já paguei, conferir', function () { check(); }, 'btn btn-ghost'));
    }
    if (!s.slug) { box.append(el('p', 'st-small', 'Escolha o endereço primeiro.')); return; }
    var first = !s.setup_paid_at, base = PRICE.publicacao + PRICE.hospedagemMes, year = PRICE.dominioAno;
    var values = { mensal: first ? base : PRICE.hospedagemMes, dominio: first ? base + year : year };
    var choices = { mensal: first ? ['Com o endereço da LKS', 'Ideal para começar. Economiza ' + money(year) + ' no primeiro ano.'] : ['Hospedagem por mais 1 mês', 'Mantém o site no ar.'],
      dominio: [first ? 'Com domínio próprio' : s.domain_until ? 'Domínio próprio por mais 1 ano' : 'Adicionar domínio próprio', money(year) + ' por ano. Um único pagamento pelo período anual completo do domínio próprio.' + (first ? ' Somado à publicação e à hospedagem.' : ' A hospedagem mensal continua à parte.')] };
    if (!config.domains || (!first && !s.paid)) { plan = 'mensal'; delete choices.dominio; }
    var set = el('fieldset', 'pb-plans'), sum = el('dl', 'pb-sum'), after = el('div', 'pb-after'), go = T.button('', function () { other = false; pay(plan, values[plan]); }, 'btn ' + (s.paid ? 'btn-ghost' : 'btn-primary'));
    set.append(el('legend', 'sr-only', 'Plano'));
    function label() { go.textContent = (first || !s.paid ? 'Pagar ' : plan === 'mensal' || s.domain_until ? 'Renovar por ' : 'Contratar domínio por ') + money(values[plan]);
      var rows = [first && ['Publicação, uma única vez', PRICE.publicacao], (first || plan === 'mensal') && [first ? 'Hospedagem, 1º mês' : 'Hospedagem, 1 mês', PRICE.hospedagemMes], plan === 'dominio' && ['Domínio próprio, 12 meses', year], ['Total agora', values[plan]]];
      sum.replaceChildren.apply(sum, rows.filter(Boolean).map(function (r) { var line = el('div'), dd = el('dd'); dd.append(price(r[1])); line.append(el('dt', '', r[0]), dd); return line; }));
      var next = el('dl', 'pb-sum');
      [['Hospedagem, para o site continuar no ar', PRICE.hospedagemMes, ' por mês'], (plan === 'dominio' || s.domain_until) && ['Domínio próprio, daqui a 12 meses, se você quiser continuar com ele', year, ' por ano']].filter(Boolean).forEach(function (r) { var line = el('div'), dd = el('dd'); dd.append(price(r[1]), r[2]); line.append(el('dt', '', r[0]), dd); next.append(line); });
      after.replaceChildren(el('h4', '', 'Próximas cobranças'), next);
      if (first) after.append(el('p', 'st-small', 'O site vai ao ar em até 48 horas depois do pagamento confirmado, e costuma levar minutos.'));
    }
    Object.keys(choices).forEach(function (k) {
      var row = el('label', 'pb-plan' + (first && k === 'mensal' ? ' is-best' : '')), radio = el('input'), text = el('span');
      radio.type = 'radio'; radio.name = 'pb-plan'; radio.value = k; radio.checked = plan === k;
      radio.addEventListener('change', function () { plan = k; if (first) LKS.plano(k); label(); });
      text.append(el('strong', '', choices[k][0]), choices[k][1]);
      if (first && k === 'mensal') text.prepend(el('em', 'pb-tag', 'Recomendado: mais econômico'));
      row.append(radio, text);
      set.append(row);
    });
    label();
    if (!config.domains) set.append(el('p', 'st-small', 'O domínio próprio ainda não está à venda aqui.'), doubt('Por que o domínio próprio não está ligado?'));
    box.append(set, el('h4', '', 'Você paga agora'), sum, after, go, el('p', 'st-small', 'O pagamento é só por Pix, e o código aparece aqui mesmo. ' + (renewal ? 'Pagar agora soma um período, mesmo com a renovação automática ligada.' : 'Nada é cobrado sozinho: perto de cada vencimento você recebe um aviso e paga por aqui.')));
    drawCancel(box);
  }
  /* Uma ação de dinheiro que muda pedidos, renovação ou cancelamento e depois relê a situação do site */
  function settle(waiting, data, done) { return run(waiting, async function () { take(await N.api('POST', 'pagamentos', Object.assign({ id: id }, data))); return N.api('GET', 'publicacao', { acao: 'situacao', id: id }); }, done); }
  function drawRenewal(box, kind) {
    var s = data.site, yearly = kind === 'dominio', auto = yearly ? domainRenewal : renewal, until = yearly ? s.domain_until : s.paid_until, title = yearly ? 'Renovação automática do domínio' : 'Renovação automática da hospedagem';
    if (auto) {
      var each = money(auto.amount_cents) + (yearly ? ' por ano' : ' por mês'), card = el('div', 'pb-domain'), head = el('div', 'pl-head');
      head.append(el('strong', '', title), el('span', 'pl-badge is-' + (auto.status === 'ativa' && !auto.stopping ? 'publicado' : 'verificando'), auto.stopping ? 'Desligando' : auto.status === 'ativa' ? 'Ligada' : 'Pausada'));
      card.append(head, el('p', '', auto.stopping ? 'Pedimos ao Mercado Pago para desligar. Assim que ele confirmar, isto some daqui.' : auto.status === 'ativa' ? each + ' no cartão. Próxima cobrança em ' + date(auto.next_at) + '.' : 'O Mercado Pago pausou a cobrança de ' + each + '. Resolva por lá ou pague abaixo ' + (yearly ? 'para não perder o endereço' : 'para o site não sair do ar') + '.'));
      if (auto.refused && !auto.stopping) card.append(el('p', 'pb-warn', 'A última cobrança foi recusada pelo cartão. Confira o cartão no Mercado Pago ou pague este período abaixo.'));
      if (!auto.stopping) card.append(T.button('Desligar renovação automática', async function () {
        if (await T.ask((yearly ? 'Desligar a renovação do domínio? O seu endereço continua valendo até ' : 'Desligar a renovação automática? O site continua no ar até ') + date(until) + '. Depois disso, você renova quando quiser.', 'Desligar')) settle('Desligando...', { acao: 'parar_renovacao', plano: kind }, 'Pronto. Não haverá cobrança automática.');
      }, 'lks-link'));
      box.append(card);
      return;
    }
    if (!config.renovacao || !config.payments || !s.paid || s.status === 'suspenso' || s.cancel_asked_at || Date.parse(until) < Date.now() + 36e5) return;
    var more = el('details', 'pb-help'), form = el('form', 'pb-slug'), label = el('label', '', 'E-mail da sua conta no Mercado Pago'), input = el('input'), row = el('div'), each2 = yearly ? PRICE.dominioAno : PRICE.hospedagemMes;
    input.type = 'email'; input.required = true; input.maxLength = 120; input.autocomplete = 'email'; input.id = label.htmlFor = 'pb-payer-' + kind;
    N.me().then(function (user) { if (user && !input.value) input.value = user.email; }, function () { /* a pessoa digita */ });
    row.append(input);
    form.append(el('p', '', 'Para não precisar lembrar: a partir de ' + date(until) + ', o Mercado Pago cobra ' + money(each2) + (yearly ? ' por ano' : ' por mês') + ' no seu cartão. Hoje você não paga nada. Desligue quando quiser.'), label, row, T.button('Ligar no Mercado Pago', function () { form.requestSubmit(); }, 'btn btn-ghost'), el('p', 'st-small', 'Vale para cartão de crédito. No Pix, continue renovando por aqui.'));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      run('Abrindo o Mercado Pago...', async function () { var r = await N.api('POST', 'pagamentos', { acao: 'renovar', id: id, plano: kind, email: input.value }); location.assign(r.url); return new Promise(function () { /* a página está saindo */ }); });
    });
    more.append(el('summary', '', yearly ? 'Ligar renovação automática do domínio no cartão' : 'Ligar renovação automática no cartão'), form);
    box.append(more);
  }
  function drawCancel(box) {
    var s = data.site;
    if (!s.paid || s.cancel_asked_at || s.status === 'suspenso') return;
    box.append(T.button('Cancelar plano', async function () {
      if (await T.ask('Cancelar o plano? O site continua no ar até ' + date(s.paid_until) + ', o que você já pagou, e depois sai sozinho. Não haverá nova cobrança. O projeto continua na sua conta. Se quiser o dinheiro de volta, use "Pedir devolução" em Pagamentos.', 'Cancelar plano')) settle('Cancelando...', { acao: 'cancelar_plano' }, 'Plano cancelado. O site fica no ar até ' + date(s.paid_until) + '.');
    }, 'lks-link'));
  }
  function askBack(o) {
    var box = el('dialog', 'st-ask'), form = el('form'), label = el('label', '', 'Conte o motivo'), why = el('textarea'), row = el('div'), ok = el('button', 'btn btn-primary', 'Enviar pedido');
    why.id = label.htmlFor = 'pb-why'; why.required = true; why.minLength = 3; why.maxLength = 500; why.rows = 3;
    row.append(T.button('Cancelar', function () { box.close(); }, 'btn btn-ghost'), ok);
    form.append(el('p', '', 'Pedir a devolução de ' + money(o.amount_cents) + '? A LKS analisa o pedido, e a resposta aparece em Pagamentos. Se o valor for devolvido, o período pago por ele deixa de valer.'), label, why, row);
    form.addEventListener('submit', function (e) { e.preventDefault(); box.close(); settle('Enviando o pedido...', { acao: 'pedir_devolucao', pedido: o.id, motivo: why.value }, 'Pedido enviado. A resposta aparece em Pagamentos.'); });
    box.append(form);
    box.addEventListener('close', function () { box.remove(); });
    document.body.append(box);
    box.showModal();
    why.focus();
  }
  function check(quiet) {
    return run(quiet ? say.textContent : 'Conferindo o pagamento...', async function () {
      take(await N.api('POST', 'pagamentos', { acao: 'conferir', id: id }));
      if (!unpaid()) { pix = null; other = false; } else if (watch < 100) watch = 100;
      return N.api('GET', 'publicacao', { acao: 'situacao', id: id });
    }).then(function () {
      if (!dialog || !data) return;
      if (renewing && data.site.domain_until) say.textContent = 'Veja abaixo quais renovações automáticas estão ligadas. Uma nova pode levar alguns minutos para aparecer.';
      else if (renewing) say.textContent = renewal && renewal.status === 'ativa' ? 'Renovação automática ligada.' : 'O Mercado Pago ainda não confirmou a renovação automática. Se você concluiu por lá, ela aparece aqui em alguns minutos.';
      else if (data.site.paid && !unpaid()) say.textContent = arrived();
      else if (!quiet) say.textContent = 'O Pix ainda não apareceu para nós. Costuma levar alguns segundos. Se você já pagou, pode esperar: a confirmação chega sozinha, mesmo com a tela fechada.';
    });
  }
  function publish(version) { run('Pedindo a publicação...', function () { return post('publicar', version ? { numero: version } : {}); }); }
  function drawPublish() {
    var s = data.site, box = block('3. Publicar'), last = data.deployments[0];
    if (running()) {
      var paidAt = !s.live && orders.filter(function (o) { return o.status === 'aprovado' && /^publicacao/.test(o.kind) && o.paid_at; })[0];
      var ol = el('ol', 'pb-steps'), at = STEPS.findIndex(function (x) { return x[0] === s.status; });
      if (paidAt) ol.append(el('li', 'is-done', 'Pagamento confirmado'));
      STEPS.forEach(function (x, i) { var li = el('li', i < at ? 'is-done' : i === at ? 'is-now' : '', x[1]); if (i === at) li.setAttribute('aria-current', 'step'); ol.append(li); });
      box.append(ol);
      if (last && last.error_code) box.append(el('p', 'st-small', why(last.error_code) + ' Tentando de novo sozinho (tentativa ' + (last.attempts + 1) + ' de 5).'));
      if (paidAt) box.append(el('p', 'st-small', 'Costuma levar poucos minutos. O prazo máximo combinado é ' + when(Date.parse(paidAt.paid_at) + 48 * 36e5) + '.'));
      box.append(el('p', 'st-small', 'Você pode fechar esta janela: a publicação continua.' + (s.live ? ' O site atual segue no ar até a versão nova abrir.' : '')));
      if (last && (last.status === 'na_fila' || last.status === 'preparando')) box.append(T.button('Cancelar publicação', function () { run('Cancelando...', function () { return post('cancelar'); }, 'Publicação cancelada.'); }, 'btn btn-ghost'));
      return;
    }
    if (s.status === 'falha' && last) box.append(el('p', 'pb-warn', why(last.error_code) + (s.retrying ? ' Vamos tentar de novo sozinhos até dar certo; você não precisa fazer nada.' : '') + (s.live ? ' A versão anterior continua no ar.' : '')));
    var missing = [];
    if (!s.slug) missing.push('escolher o endereço');
    if (!s.paid) missing.push(s.paid_until ? 'renovar a hospedagem' : 'pagar a publicação');
    if (s.status === 'suspenso') missing.push('resolver a suspensão');
    var same = s.live && !data.changed && s.status === 'publicado';
    box.append(el('p', '', missing.length ? 'Para publicar falta: ' + missing.join(' e ') + '.' : same ? 'O site no ar já está com a versão mais nova.' : s.live ? 'Há mudanças que ainda não foram para o site no ar (versão ' + s.live_version + ' no ar, versão ' + data.project.current_version + ' salva). Atualizar já está incluído no plano.' : 'Tudo certo para publicar.'));
    if (s.live && !same && s.live_version !== data.project.current_version) box.append(T.button('Ver o que mudou', async function (e) {
      var b = e.currentTarget;
      b.disabled = true;
      try { b.replaceWith(await N.changes(id, s.live_version, data.project.current_version)); } catch (error) { say.textContent = error.message; b.disabled = false; }
    }, 'lks-link'));
    var go = T.button(s.status === 'falha' ? 'Tentar de novo' : s.live ? 'Atualizar o site no ar' : 'Publicar agora', function () { publish(); }, 'btn btn-primary');
    go.disabled = Boolean(missing.length) || same;
    box.append(go);
    if (s.paid) box.append(T.button('Baixar os arquivos do site', function () { run('Preparando os arquivos...', async function () { await N.files(id, data.project.title); }, 'Arquivos baixados em um .zip. São a versão salva mais nova do seu site.'); }, 'lks-link'));
    if (s.live && s.status !== 'suspenso') box.append(T.button('Tirar do ar', async function () {
      if (await T.ask('Tirar o site do ar? O endereço, o plano pago e o projeto continuam seus, e você pode publicar de novo quando quiser.' + (renewal && !renewal.stopping ? ' A renovação automática continua ligada: para não pagar mais, cancele o plano.' : ''), 'Tirar do ar')) run('Tirando do ar...', function () { return post('despublicar'); }, 'O site saiu do ar.');
    }, 'btn btn-ghost'));
  }
  var DNS = {
    ns_missing: 'Ainda não vimos a troca dos servidores DNS. Ela pode levar de minutos a algumas horas depois de salva.', ns_waiting: 'A troca apareceu. Falta a confirmação da rede, que costuma levar até algumas horas. Não precisa fazer mais nada.',
    ns_old: 'Este domínio já aponta para a LKS por um pedido antigo. Para provar que ele é seu, volte para os servidores DNS do serviço de registro, espere esta tela confirmar e troque de novo.',
    domain_taken: 'Outra conta da LKS pediu este domínio antes. Se ele é seu, prove com o registro abaixo, criado onde o domínio está hoje.', domain_reserved: 'Este domínio não pode ser ligado por aqui. Confira se o nome está certo ou use outro domínio.',
    not_registered: 'Este domínio ainda não aparece como registrado. Se a compra foi agora, espere alguns minutos e toque em Verificar agora.', certificate_pending: 'Domínio confirmado. O certificado de segurança está sendo emitido.',
    certificate_down: 'O serviço de domínios não respondeu. Vamos tentar de novo sozinhos.', dns_down: 'Não foi possível consultar o DNS. Vamos tentar de novo sozinhos.', not_answering: 'Certificado pronto. Falta o endereço abrir com o seu site.'
  };
  function steps(lines) { var ol = el('ol', 'pb-guide'); lines.forEach(function (t) { ol.append(typeof t === 'string' ? el('li', '', t) : t); }); return ol; }
  /* Registro no nome do cliente: o domínio é dele, com ou sem a LKS. */
  function howToRegister(root) {
    var br = /\.br$/.test(root), box = el('details', 'pb-help'), link = el('a', 'btn btn-ghost', br ? 'Abrir o Registro.br' : 'Ver serviços de registro autorizados');
    link.href = br ? 'https://registro.br/' : 'https://www.icann.org/en/contracted-parties/accredited-registrars/list-of-accredited-registrars'; link.target = '_blank'; link.rel = 'noopener noreferrer';
    box.open = true;
    box.append(el('summary', '', 'Como registrar ' + root + ' no seu nome'), steps([
      (br ? 'Abra o Registro.br, o serviço oficial dos endereços .br' : 'Escolha um serviço de registro') + ' e crie a sua conta. O domínio fica no seu nome: ele é seu, não da LKS.',
      'Pesquise ' + root + ', confirme e pague por lá. O registro feito por você é pago lá, à parte.',
      'Volte aqui e toque em Já registrei, ligar ao site. Mostramos os dois servidores DNS para você colar lá, prontos para copiar.'
    ]), link);
    return box;
  }
  /* Quem vai ser o dono. São os dados que o serviço de registro exige; somem da LKS quando o registro termina. */
  function holderForm(r) {
    var form = el('form', 'pb-slug pb-holder'), inputs = {}, box = {}, note = el('p', 'pb-warn');
    [['nome', 'Nome completo ou razão social', 120, 'name'], ['documento', 'CPF ou CNPJ', 18, 'off'], ['responsavel', 'Nome completo da pessoa responsável pela empresa', 120, 'off'], ['telefone', 'Telefone com DDD', 20, 'tel'], ['endereco', 'Endereço: rua, número, bairro, cidade e estado', 200, 'street-address'], ['cep', 'CEP', 9, 'postal-code']].forEach(function (f) {
      var wrap = box[f[0]] = el('div'), label = el('label', '', f[1]), input = inputs[f[0]] = el('input');
      input.id = label.htmlFor = 'pb-h-' + f[0]; input.maxLength = f[2]; input.autocomplete = f[3]; input.required = f[0] !== 'responsavel';
      if (f[0] === 'telefone') input.type = 'tel'; if (f[0] === 'cep') input.inputMode = 'numeric';
      wrap.append(label, input); form.append(wrap);
    });
    var company = function () { var yes = inputs.documento.value.replace(/[^0-9a-z]/gi, '').length > 11; box.responsavel.hidden = !yes; inputs.responsavel.required = yes; };
    inputs.documento.addEventListener('input', company); company();
    note.setAttribute('role', 'alert'); note.hidden = true;
    form.prepend(el('h4', '', 'Quem vai ser o dono de ' + r.root + '?'), el('p', 'st-small', 'O domínio é registrado no nome desta pessoa ou empresa, não no da LKS. O serviço de registro exige estes dados. Só o proprietário da LKS vê, para fazer o registro, e eles são apagados daqui quando o registro termina ou o pedido é cancelado.'));
    form.append(note, T.button('Enviar pedido de registro', function () { form.requestSubmit(); }, 'btn btn-primary'));
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var holder = {}; Object.keys(inputs).forEach(function (k) { holder[k] = inputs[k].value; });
      /* fora do run: um erro redesenharia a tela e apagaria o que a pessoa digitou */
      if (busy) return;
      busy = true; note.hidden = true; say.textContent = 'Enviando o pedido...'; lock(true);
      var next = null;
      try { next = await post('dominio', { nome: r.host, registrar: true, titular: holder }); } catch (error) { note.textContent = error.message; note.hidden = false; say.textContent = ''; }
      busy = false; lock(false);
      if (next) run('', function () { return next; }, 'Pedido enviado.');
    });
    return form;
  }
  function howToDns(d) {
    var br = /\.br$/.test(d.root), box = el('details', 'pb-help');
    box.append(el('summary', '', 'Passo a passo para trocar os servidores'), steps([
      br ? 'Entre no Registro.br e abra ' + d.root + '.' : 'Entre no serviço onde ' + d.root + ' foi registrado e abra o domínio.',
      br ? 'Na parte de DNS, toque em Alterar servidores DNS.' : 'Procure a opção de trocar os servidores DNS, também chamados de nameservers.',
      'Apague os servidores que estiverem lá e cole os dois acima, um em cada campo.',
      'Salve. Pode fechar esta tela: conferimos sozinhos, e o domínio passa para Ativo quando tudo estiver certo.'
    ]), el('p', 'st-small', 'Os nomes dos botões podem mudar de um serviço para outro.'), doubt('Como troco os servidores DNS do meu domínio?'));
    return box;
  }
  function copy(label, value) { return T.button('Copiar ' + label, function () { navigator.clipboard.writeText(value).then(function () { say.textContent = 'Copiado: ' + label + '.'; }, function () { say.textContent = 'Não foi possível copiar. Toque e segure no texto para selecionar.'; }); }, 'lks-link'); }
  function drawDomain() {
    var s = data.site;
    if (!data.domains.length && !(s.domain_paid && s.paid && config.domains)) return;
    var box = block('4. Domínio próprio');
    data.domains.forEach(function (d) {
      var card = el('div', 'pb-domain'), head = el('div', 'pl-head');
      head.append(el('strong', '', d.host), el('span', 'pl-badge is-' + (d.status === 'ativo' ? 'publicado' : 'verificando'), { aguardando_dns: 'Falta trocar o DNS', emitindo_certificado: 'Emitindo certificado', ativo: 'Ativo com SSL' }[d.status]));
      card.append(head);
      if (d.status === 'ativo') { var a = el('a', 'lks-link', 'Abrir ' + d.host); a.href = d.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; card.append(a); }
      if (d.needs_registration) card.append(el('p', '', 'Pedido de registro enviado para a LKS, no nome do titular que você informou. O pedido não gera cobrança, e a situação aparece aqui. O pedido vale até ' + date(d.expires_at) + '.'));
      if (d.status === 'aguardando_dns') {
        var show = function (pairs) {
          var record = el('dl', 'pb-record'), tools = el('div', 'pl-actions');
          pairs.forEach(function (x) { var pair = el('div'); pair.append(el('dt', '', x[0]), el('dd', '', x[1])); record.append(pair); if (x[2]) tools.append(copy(x[2], x[1])); });
          card.append(record, tools);
        };
        if (d.proof) show([['Tipo', 'TXT'], ['Nome', d.proof.short, 'nome do TXT'], ['Valor', d.proof.value, 'valor do TXT']]);
        else if (d.servers.length) {
          card.append(el('p', '', 'Falta trocar os servidores DNS de ' + d.root + ' por estes dois:'));
          show(d.servers.map(function (v, i) { return ['Servidor ' + (i + 1), v, 'servidor ' + (i + 1)]; }));
          card.append(el('p', 'st-small', 'O domínio continua no seu nome. Se você usa e-mail com ' + d.root + ', combine a troca antes com quem cuida do e-mail: copiamos os registros que encontramos, mas pode faltar algum.'), howToDns(d));
        }
      }
      if (d.error_code) card.append(el('p', 'st-small', DNS[d.error_code] || 'Vamos conferir de novo sozinhos.'));
      var row = el('div', 'pl-actions');
      if (d.status !== 'ativo') row.append(T.button('Verificar agora', function () { run('Consultando o DNS...', function () { return post('verificar_dominio', { dominio: d.id }); }); }, 'lks-link'));
      row.append(T.button('Remover domínio', async function () {
        if (await T.ask('Remover ' + d.host + '? O site deixa de abrir nesse domínio, mas continua em ' + s.url.replace(/^https?:\/\//, '') + '. Se ' + d.root + ' tem e-mail, volte antes para os servidores DNS do serviço de registro.', 'Remover')) run('Removendo...', function () { return post('remover_dominio', { dominio: d.id }); }, 'Domínio removido. No serviço de registro, volte para os servidores DNS de lá.');
      }, 'lks-link'));
      card.append(row);
      box.append(card);
    });
    if (data.domains.length >= 3 || !s.domain_paid || !s.paid || s.status === 'suspenso' || !config.domains) return;
    var form = el('form', 'pb-slug'), input = el('input'), label = el('label', '', data.domains.length ? 'Adicionar outro domínio' : 'Qual é o domínio?'), row = el('div'), result = el('div', 'pb-slug');
    input.id = label.htmlFor = 'pb-domain';
    input.placeholder = 'seusite.com.br'; input.maxLength = 253; input.autocomplete = 'off'; input.spellcheck = false; input.inputMode = 'url';
    input.setAttribute('autocapitalize', 'none');
    result.setAttribute('role', 'status');
    row.append(input);
    form.append(label, row, T.button('Consultar', function () { form.requestSubmit(); }, 'btn btn-ghost'), result);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      result.replaceChildren(el('p', '', 'Consultando...'));
      try {
        var r = await N.api('GET', 'publicacao', { acao: 'dominio', nome: input.value });
        var add = function (register) { return function () { run('Adicionando o domínio...', function () { return post('dominio', { nome: r.host, registrar: register }); }); }; };
        result.replaceChildren(el('p', '', r.registered ? r.root + ' já está registrado. Se ele é seu, ligue ao site.' : r.root + ' parece livre: não encontramos nenhum registro. Quem confirma é o serviço de registro.'));
        if (r.www) result.append(el('p', 'st-small', 'O site vai abrir em ' + r.host + '. Quem digitar só ' + r.root + ' cai no mesmo lugar.'));
        if (r.mail) result.append(el('p', '', 'Este domínio já tem e-mail. Ligar ao site troca os servidores DNS dele. Copiamos os registros que encontramos, mas combine com quem cuida do e-mail antes de trocar.'));
        result.append(T.button(r.registered ? 'Este domínio é meu, ligar ao site' : 'Já registrei, ligar ao site', add(false), 'btn btn-ghost'));
        if (!r.registered && r.included) result.append(el('p', '', 'O registro por 12 meses já está incluído no que você pagou. O pedido não gera cobrança. O domínio só é seu depois que o registro for concluído, e a situação aparece aqui.'), T.button('Pedir para a LKS registrar', function () { form.after(holderForm(r)); form.remove(); document.getElementById('pb-h-nome').focus(); }, 'btn btn-primary'));
        if (!r.registered && !r.included) result.append(el('p', 'pb-warn', 'Esta terminação custa mais para registrar e ainda não está à venda pela LKS. Escolha .com.br, .com, .net ou .org, ou registre você mesmo e ligue ao site.'));
        if (!r.registered) result.append(howToRegister(r.root));
      } catch (error) { result.replaceChildren(el('p', '', error.message)); }
    });
    box.append(form);
  }
  function drawHistory() {
    var past = el('details', 'pb-history'), ul = el('ul', 'pl-versions');
    past.append(el('summary', '', 'Publicações (' + data.deployments.length + ')'), ul);
    data.deployments.forEach(function (d) {
      var li = el('li'), info = el('div');
      info.append(el('strong', '', KIND[d.kind] + ', versão ' + d.version_number + ': ' + DEPLOY[d.status]), el('span', '', when(d.created_at) + (d.status === 'falhou' ? ' · ' + why(d.error_code) : '') + ' · código ' + d.id.slice(0, 8)));
      li.append(info);
      var kept = data.versions.some(function (v) { return v.version_number === d.version_number; });
      if (d.status === 'publicada' && kept && d.version_number !== data.site.live_version && data.site.paid && !running() && data.site.status !== 'suspenso') li.append(T.button('Voltar a esta', function () { publish(d.version_number); }, 'btn btn-ghost'));
      ul.append(li);
    });
    if (data.deployments.length) body.append(past);
    if (!orders.length) return;
    var paid = el('details', 'pb-history'), list = el('ul', 'pl-versions');
    paid.append(el('summary', '', 'Pagamentos (' + orders.length + ')'), list);
    orders.forEach(function (o) {
      var li = el('li'), info = el('div');
      info.append(el('strong', '', o.description + ': ' + money(o.amount_cents)), el('span', '', when(o.created_at) + ' · ' + ORDER[o.status] + (o.refunded_cents && o.status === 'aprovado' ? ' · ' + money(o.refunded_cents) + ' devolvidos' : '') + (o.period_to ? ' · hospedagem até ' + date(o.period_to) : '') + (o.domain_to ? ' · domínio até ' + date(o.domain_to) : '') + ' · pedido ' + o.id.slice(0, 8)));
      var ask = asked.find(function (r) { return r.order_id === o.id; });
      if (ask) info.append(el('span', '', ask.status === 'aberto' ? 'Devolução pedida em ' + date(ask.created_at) + ', em análise.' : ask.status === 'devolvido' ? 'Devolução aprovada.' : 'Devolução não aprovada: ' + ask.answer));
      li.append(info);
      if (o.status === 'aprovado' && !(ask && ask.status === 'aberto')) li.append(T.button('Pedir devolução', function () { askBack(o); }, 'lks-link'));
      list.append(li);
    });
    body.append(paid);
  }
  function draw() {
    var name = function (d) { return d.firstChild.textContent.replace(/ \(\d+\)$/, ''); }, opened = {}, top = body.scrollTop;
    body.querySelectorAll('details').forEach(function (d) { opened[name(d)] = d.open; });
    var typing = document.activeElement && document.activeElement.id === 'pb-slug' ? document.activeElement.value : null;
    body.replaceChildren();
    drawTop(); drawSlug(); drawPay(); drawPublish();
    drawDomain();
    drawHistory();
    body.querySelectorAll('details').forEach(function (d) { d.open = Boolean(opened[name(d)]); });
    body.scrollTop = top;
    var field = document.getElementById('pb-slug');
    if (typing !== null && field) { field.value = typing; field.focus(); }
    /* plano pago libera as edições de texto do projeto aberto */
    S.chats().forEach(function (c) { if (c.cloud && c.cloud.id === id && c.cloud.paid !== data.site.paid_until) { c.cloud.paid = data.site.paid_until; S.store(c); } });
    document.dispatchEvent(new CustomEvent('lks:nuvem', { detail: {} }));
  }

  async function open(project, after) {
    config = await N.setup();
    if (dialog) dialog.close();
    id = project; data = null; orders = []; renewal = null; domainRenewal = null; asked = []; renewing = false; pix = null; other = false; slugOpen = false; plan = LKS.plano() || 'mensal'; watch = 200;
    var box = el('dialog', 'st-dialog pb'), head = el('div', 'st-dialog-head');
    dialog = box;
    body = el('div', 'st-dialog-body');
    say = el('p', 'pb-say');
    say.setAttribute('role', 'status');
    head.append(el('h2', '', 'Publicação'), T.iconButton('i-close', 'Fechar', function () { box.close(); }));
    box.append(head, say, body);
    box.addEventListener('close', function () {
      box.remove();
      if (dialog !== box) return;
      dialog = null;
      clearTimeout(timer);
      if (LKS.projetosDaConta && document.getElementById('view-conta').classList.contains('is-active')) LKS.projetosDaConta();
    });
    document.body.append(box);
    box.showModal();
    await run('Buscando a situação do site...', reload);
    if (data && data.site.plan) draw();
    if (data && after) await after();
  }
  /* Do construtor: salva o que está na tela e abre a publicação. */
  var waiting = null;
  async function start() {
    var chat = S.current();
    if (!(await N.me().catch(function () { return null; }))) {
      waiting = chat;
      location.hash = 'conta';
      document.getElementById('lks-auth-status').textContent = 'Entre ou crie sua conta para publicar. Seu site continua guardado neste aparelho.';
      return;
    }
    await N.save(chat, 'Antes de publicar');
    await open(chat.cloud.id);
  }
  document.addEventListener('lks:conta', function (e) {
    if (!e.detail.user || !waiting) return;
    var chat = waiting;
    waiting = null;
    if (S.current() !== chat) return;
    location.hash = 'builder';
    start().catch(function (error) { T.toast(error.message); });
  });

  /* Voltou do aplicativo do banco: confere na hora */
  document.addEventListener('visibilitychange', function () { if (!document.hidden && dialog && data && valid() && !other) { clearTimeout(timer); watch = Math.max(watch, 100); look(); } });

  LKS.publicar = { open: open, start: start };

  /* Volta de um link antigo do Mercado Pago. O endereço não prova nada: quem confirma é o servidor. */
  var back = new URLSearchParams(location.search), from = back.get('projeto');
  if (back.get('pagamento') && /^[0-9a-f-]{36}$/.test(from || '')) {
    history.replaceState(null, '', location.pathname + '#conta');
    LKS.conta.open('projetos');
    N.me().then(function (user) { if (user) return open(from, function () { renewing = back.get('pagamento') === 'renovacao'; watch = Math.max(watch, 20); return check(); }); }).catch(function () { /* a pessoa entra de novo e abre pela lista */ });
  }
})();
