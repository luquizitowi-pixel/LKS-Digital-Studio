/* Publicação dentro do construtor: endereço, plano, pagamento, publicar, acompanhar, atualizar e histórico.
   Quem decide se pode publicar é o servidor; aqui o botão só acompanha a situação. */
(function () {
  'use strict';
  var LKS = window.LKS, N = LKS.nuvem;
  if (!N) return;
  var T = LKS.tela, el = T.el, S = LKS.estudio, PRICE = LKS.precos;
  var STEPS = [['aguardando_processamento', 'Na fila'], ['preparando', 'Preparando os arquivos'], ['publicando', 'Enviando para a hospedagem'], ['verificando', 'Conferindo se o site abriu']];
  var ORDER = { pendente: 'Aguardando pagamento', aprovado: 'Pago', recusado: 'Pagamento recusado', cancelado: 'Cancelado', expirado: 'Expirado', estornado: 'Devolvido', contestado: 'Contestado no cartão' };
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

  var dialog = null, id = '', data = null, orders = [], config = {}, busy = false, timer = null, watch = 0, slugOpen = false, plan = 'mensal', body, say;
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
  async function reload() {
    var both = await Promise.all([N.api('GET', 'publicacao', { acao: 'situacao', id: id }), N.api('GET', 'pagamentos', { acao: 'pedidos', id: id })]);
    orders = both[1].orders;
    return both[0];
  }
  /* Enquanto publica, a tela acompanha. Se ela fechar, o servidor continua sozinho. */
  function follow() {
    clearTimeout(timer);
    if (!dialog || !data) return;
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
  function drawTop() {
    var top = el('div', 'pb-top'), info = el('div'), s = data.site, local = S.chats().find(function (c) { return c.cloud && c.cloud.id === id; });
    if (local && local.project) top.append(T.thumb(function () { return local.project; }));
    info.append(el('strong', '', data.project.title), el('span', 'pl-badge is-' + s.status, N.STATUS[s.status]));
    if (s.paid_until) info.append(el('p', '', (s.plan === 'dominio' ? 'Plano com domínio próprio' : 'Plano mensal') + (s.paid ? ', pago até ' : ', venceu em ') + date(s.paid_until) + '.'));
    if (s.live && s.status !== 'suspenso') {
      var a = el('a', 'btn btn-primary', 'Abrir o site no ar');
      a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      info.append(a, T.button('Copiar endereço', function () { navigator.clipboard.writeText(s.url).then(function () { say.textContent = 'Endereço copiado.'; }, function () { say.textContent = 'Não foi possível copiar.'; }); }, 'btn btn-ghost'));
    }
    top.append(info);
    body.append(top);
    if (s.status === 'suspenso') body.append(el('p', 'pb-warn', s.suspended_reason === 'pagamento' ? 'O site está fora do ar porque o plano venceu ou o pagamento foi devolvido. Nada foi apagado: pague abaixo e ele volta sozinho.' : 'O site foi suspenso pela equipe da LKS. Nada foi apagado. Fale com a LKS para resolver.'));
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
  function pay(plano) {
    run(data.site.live ? 'Abrindo o pagamento...' : 'Testando se o seu site está pronto para ir ao ar. Só depois disso abrimos o pagamento...', async function () {
      var r = await N.api('POST', 'pagamentos', { acao: 'criar', id: id, plano: plano });
      location.assign(r.url);
      return new Promise(function () { /* a página está saindo para o Mercado Pago */ });
    });
  }
  function drawPay() {
    var s = data.site, box = block('2. Plano e pagamento'), open = orders.find(function (o) { return o.status === 'pendente' || o.status === 'recusado'; });
    if (s.paid) box.append(el('p', '', 'Pago até ' + date(s.paid_until) + '.'));
    if (!config.payments) { box.append(el('p', 'pb-warn', 'O pagamento pela conta ainda não está ligado. A publicação fica bloqueada até lá.')); return; }
    if (s.status === 'suspenso' && s.suspended_reason !== 'pagamento') return;
    if (open) {
      box.append(el('p', '', open.description + ': ' + money(open.amount_cents) + '. ' + ORDER[open.status] + '.'));
      box.append(T.button('Já paguei, conferir', function () { check(); }, 'btn btn-ghost'));
    }
    if (!s.slug) { box.append(el('p', 'st-small', 'Escolha o endereço primeiro.')); return; }
    var first = !s.setup_paid_at, values = { mensal: first ? PRICE.publicacao + PRICE.hospedagemMes : PRICE.hospedagemMes, dominio: (first ? PRICE.publicacao : 0) + PRICE.dominioAno };
    var choices = { mensal: ['Hospedagem mensal', first ? money(PRICE.publicacao) + ' para publicar, uma única vez, e ' + money(PRICE.hospedagemMes) + ' por mês.' : money(PRICE.hospedagemMes) + ' por mês.'],
      dominio: ['Domínio próprio, sem mensalidade', (first ? money(PRICE.publicacao) + ' para publicar, uma única vez, e ' : '') + money(PRICE.dominioAno) + ' por ano.'] };
    if (!config.domains) { plan = 'mensal'; delete choices.dominio; }
    if (s.plan === 'dominio' && s.paid) { plan = 'dominio'; delete choices.mensal; }
    var set = el('fieldset', 'pb-plans'), go = T.button('', function () { pay(plan); }, 'btn ' + (s.paid ? 'btn-ghost' : 'btn-primary'));
    set.append(el('legend', 'sr-only', 'Plano'));
    function label() { go.textContent = (s.paid ? (plan === s.plan ? 'Renovar por ' : 'Trocar de plano por ') : 'Pagar ') + money(values[plan]); }
    Object.keys(choices).forEach(function (k) {
      var row = el('label', 'pb-plan'), radio = el('input'), text = el('span');
      radio.type = 'radio'; radio.name = 'pb-plan'; radio.value = k; radio.checked = plan === k;
      radio.addEventListener('change', function () { plan = k; label(); });
      text.append(el('strong', '', choices[k][0]), choices[k][1]);
      row.append(radio, text);
      set.append(row);
    });
    label();
    if (!config.domains) set.append(el('p', 'st-small', 'O plano com domínio próprio ainda não está ligado aqui. Fale com a LKS.'));
    box.append(set, go, el('p', 'st-small', 'Você paga por Pix ou cartão na página do Mercado Pago. A LKS não recebe os dados do seu cartão. A cobrança não se repete sozinha: você paga cada período quando quiser renovar.'));
  }
  function check(quiet) {
    return run(quiet ? say.textContent : 'Conferindo o pagamento...', async function () {
      orders = (await N.api('POST', 'pagamentos', { acao: 'conferir', id: id })).orders;
      return N.api('GET', 'publicacao', { acao: 'situacao', id: id });
    }).then(function () {
      if (!dialog || !data) return;
      if (data.site.paid) say.textContent = 'Pagamento confirmado.';
      else if (!say.textContent) say.textContent = 'O Mercado Pago ainda não confirmou o pagamento. O Pix costuma levar alguns segundos; o cartão pode ficar em análise.';
    });
  }
  function publish(version) { run('Pedindo a publicação...', function () { return post('publicar', version ? { numero: version } : {}); }); }
  function drawPublish() {
    var s = data.site, box = block('3. Publicar'), last = data.deployments[0];
    if (running()) {
      var ol = el('ol', 'pb-steps'), at = STEPS.findIndex(function (x) { return x[0] === s.status; });
      STEPS.forEach(function (x, i) { var li = el('li', i < at ? 'is-done' : i === at ? 'is-now' : '', x[1]); if (i === at) li.setAttribute('aria-current', 'step'); ol.append(li); });
      box.append(ol);
      if (last && last.error_code) box.append(el('p', 'st-small', why(last.error_code) + ' Tentando de novo sozinho (tentativa ' + (last.attempts + 1) + ' de 5).'));
      box.append(el('p', 'st-small', 'Você pode fechar esta janela: a publicação continua.' + (s.live ? ' O site atual segue no ar até a versão nova abrir.' : '')));
      if (last && (last.status === 'na_fila' || last.status === 'preparando')) box.append(T.button('Cancelar publicação', function () { run('Cancelando...', function () { return post('cancelar'); }, 'Publicação cancelada.'); }, 'btn btn-ghost'));
      return;
    }
    if (s.status === 'falha' && last) box.append(el('p', 'pb-warn', why(last.error_code) + (s.retrying ? ' Vamos tentar de novo sozinhos até dar certo; você não precisa fazer nada.' : '') + (s.live ? ' A versão anterior continua no ar.' : '')));
    var missing = [];
    if (!s.slug) missing.push('escolher o endereço');
    if (!s.paid) missing.push(s.paid_until ? 'renovar o plano' : 'pagar o plano');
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
    if (s.live && s.status !== 'suspenso') box.append(T.button('Tirar do ar', async function () {
      if (await T.ask('Tirar o site do ar? O endereço, o plano pago e o projeto continuam seus, e você pode publicar de novo quando quiser.', 'Tirar do ar')) run('Tirando do ar...', function () { return post('despublicar'); }, 'O site saiu do ar.');
    }, 'btn btn-ghost'));
  }
  var DNS = {
    txt_missing: 'Ainda não encontramos o registro TXT. O DNS pode levar de minutos a algumas horas.', cname_missing: 'O CNAME ainda não aponta para a LKS. Se o seu provedor é a Cloudflare, deixe o registro como "somente DNS".',
    domain_taken: 'Este domínio já está ligado a outro site da LKS e o registro dele continua no DNS.', certificate_pending: 'DNS certo. O certificado de segurança está sendo emitido.', certificate_failed: 'O certificado não pôde ser emitido. Confira se não há outros registros para este endereço.',
    certificate_down: 'O serviço de certificados não respondeu. Vamos tentar de novo sozinhos.', dns_down: 'Não foi possível consultar o DNS. Vamos tentar de novo sozinhos.', not_answering: 'Certificado pronto. Falta o endereço abrir com o seu site.'
  };
  function steps(lines) { var ol = el('ol', 'pb-guide'); lines.forEach(function (t) { ol.append(typeof t === 'string' ? el('li', '', t) : t); }); return ol; }
  /* Registro no nome do cliente: o domínio é dele, com ou sem a LKS. */
  function howToRegister(root) {
    var br = /\.br$/.test(root), box = el('details', 'pb-help'), link = el('a', 'btn btn-ghost', br ? 'Abrir o Registro.br' : 'Ver serviços de registro autorizados');
    link.href = br ? 'https://registro.br/' : 'https://www.icann.org/en/contracted-parties/accredited-registrars/list-of-accredited-registrars'; link.target = '_blank'; link.rel = 'noopener noreferrer';
    box.open = true;
    box.append(el('summary', '', 'Como registrar ' + root + ' no seu nome'), steps([
      (br ? 'Abra o Registro.br, o serviço oficial dos endereços .br' : 'Escolha um serviço de registro') + ' e crie a sua conta. O domínio fica no seu nome: ele é seu, não da LKS.',
      'Pesquise ' + root + ', confirme e pague por lá. O valor do registro é cobrado pelo serviço, à parte do plano da LKS.',
      'Volte aqui e toque em Já registrei, ligar ao site. Mostramos os dois registros que faltam, prontos para copiar.'
    ]), link);
    return box;
  }
  function howToDns(d) {
    var br = /\.br$/.test(d.root), box = el('details', 'pb-help');
    box.append(el('summary', '', 'Passo a passo para criar os registros'), steps([
      br ? 'Entre no Registro.br, abra ' + d.root + ' e procure a parte de DNS. Se o seu domínio usa os servidores de outra empresa, faça estes passos no painel dela.' : 'Entre no serviço onde ' + d.root + ' foi registrado e procure a parte de DNS.',
      br ? 'Ative o modo avançado, se ele aparecer, e abra a edição da zona DNS.' : 'Abra a lista de registros DNS.',
      'Crie uma entrada do tipo TXT. Cole o nome e o valor do primeiro quadro.',
      'Crie uma entrada do tipo CNAME. Cole o nome e o valor do segundo quadro. Se já existir outro registro com esse mesmo nome, apague o antigo.',
      'Salve. Pode fechar esta tela: conferimos sozinhos, e o domínio passa para Ativo quando tudo estiver certo.'
    ]), el('p', 'st-small', 'Os nomes dos botões podem mudar de um serviço para outro. Se travar em algum passo, fale com a LKS.'));
    return box;
  }
  function copy(label, value) { return T.button('Copiar ' + label, function () { navigator.clipboard.writeText(value).then(function () { say.textContent = 'Copiado: ' + label + '.'; }, function () { say.textContent = 'Não foi possível copiar. Toque e segure no texto para selecionar.'; }); }, 'lks-link'); }
  function drawDomain() {
    var s = data.site;
    if (!data.domains.length && !(s.plan === 'dominio' && s.paid && config.domains)) return;
    var box = block('4. Domínio próprio');
    data.domains.forEach(function (d) {
      var card = el('div', 'pb-domain'), head = el('div', 'pl-head');
      head.append(el('strong', '', d.host), el('span', 'pl-badge is-' + (d.status === 'ativo' ? 'publicado' : 'verificando'), { aguardando_dns: 'Aguardando DNS', emitindo_certificado: 'Emitindo certificado', ativo: 'Ativo com SSL' }[d.status]));
      card.append(head);
      if (d.status === 'ativo') { var a = el('a', 'lks-link', 'Abrir ' + d.host); a.href = d.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; card.append(a); }
      if (d.needs_registration) card.append(el('p', '', 'Pedido de registro enviado para a equipe da LKS. Ela combina o registro com você antes de qualquer custo novo. O pedido vale até ' + date(d.expires_at) + '.'));
      if (d.status === 'aguardando_dns') {
        card.append(el('p', '', 'Falta criar dois registros no serviço onde o domínio foi registrado:'));
        d.records.forEach(function (r) {
          var row = el('dl', 'pb-record');
          [['Tipo', r.type], ['Nome', r.short], ['Valor', r.value]].forEach(function (x) { var pair = el('div'); pair.append(el('dt', '', x[0]), el('dd', '', x[1])); row.append(pair); });
          var tools = el('div', 'pl-actions');
          tools.append(copy('nome do ' + r.type, r.short), copy('valor do ' + r.type, r.value));
          card.append(row, tools);
        });
        card.append(el('p', 'st-small', 'Se o painel pedir o nome completo, use ' + d.records[0].name + ' e ' + d.records[1].name + '.'), howToDns(d));
      }
      if (d.error_code) card.append(el('p', 'st-small', DNS[d.error_code] || 'Vamos conferir de novo sozinhos.'));
      var row = el('div', 'pl-actions');
      if (d.status !== 'ativo') row.append(T.button('Verificar agora', function () { run('Consultando o DNS...', function () { return post('verificar_dominio', { dominio: d.id }); }); }, 'lks-link'));
      row.append(T.button('Remover domínio', async function () {
        if (await T.ask('Remover ' + d.host + '? O site deixa de abrir nesse domínio, mas continua em ' + s.url.replace(/^https?:\/\//, '') + '.', 'Remover')) run('Removendo...', function () { return post('remover_dominio', { dominio: d.id }); }, 'Domínio removido. Apague também os registros no seu provedor.');
      }, 'lks-link'));
      card.append(row);
      box.append(card);
    });
    if (data.domains.length >= 3 || s.plan !== 'dominio' || !s.paid || s.status === 'suspenso' || !config.domains) return;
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
        if (r.www) result.append(el('p', 'st-small', 'O site vai abrir em ' + r.host + '. No seu provedor, crie um redirecionamento de ' + r.root + ' para ' + r.host + '.'));
        result.append(T.button(r.registered ? 'Este domínio é meu, ligar ao site' : 'Já registrei, ligar ao site', add(false), 'btn btn-ghost'));
        if (!r.registered) result.append(howToRegister(r.root), el('p', 'st-small', 'Não quer fazer sozinho? A equipe pode registrar no seu nome. Ela fala com você antes de qualquer custo.'), T.button('Pedir para a LKS registrar', add(true), 'btn btn-ghost'));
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
      info.append(el('strong', '', o.description + ': ' + money(o.amount_cents)), el('span', '', when(o.created_at) + ' · ' + ORDER[o.status] + (o.refunded_cents && o.status === 'aprovado' ? ' · ' + money(o.refunded_cents) + ' devolvidos' : '') + (o.period_to ? ' · vale até ' + date(o.period_to) : '') + ' · pedido ' + o.id.slice(0, 8)));
      li.append(info);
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
    id = project; data = null; orders = []; slugOpen = false; plan = 'mensal'; watch = 0;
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
    if (data && data.site.plan) { plan = data.site.plan; draw(); }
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

  LKS.publicar = { open: open, start: start };

  /* Volta do Mercado Pago. O endereço não prova nada: quem confirma é o servidor. */
  var back = new URLSearchParams(location.search), from = back.get('projeto');
  if (back.get('pagamento') && /^[0-9a-f-]{36}$/.test(from || '')) {
    history.replaceState(null, '', location.pathname + '#conta');
    document.getElementById('acc-tab-projetos').click();
    N.me().then(function (user) { if (user) return open(from, function () { watch = 20; return check(); }); }).catch(function () { /* a pessoa entra de novo e abre pela lista */ });
  }
})();
