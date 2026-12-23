/* Loja do cliente: produtos, pedidos e configurações. Muda na hora no site publicado, sem publicar de novo. */
(function () {
  'use strict';
  var LKS = window.LKS, N = LKS.nuvem, T = LKS.tela;
  if (!N) return;
  var el = T.el, id = null, data = null, dialog = null, body, say, tabs, tab = 'pedidos', editing = null, busy = false, photo = null;
  var STATUS = { aguardando_pagamento: 'Aguardando pagamento', pago: 'Pago', preparando: 'Em preparo', enviado: 'Enviado', entregue: 'Entregue', cancelado: 'Cancelado' };
  var NEXT = { aguardando_pagamento: ['pago', 'Já recebi o pagamento'], pago: ['preparando', 'Começar a preparar'], preparando: ['enviado', 'Saiu para entrega'], enviado: ['entregue', 'Foi entregue'] };
  var money = function (c) { return 'R$ ' + (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.'); };
  var plain = function (c) { return (c / 100).toFixed(2).replace('.', ','); };
  /* "1.234,56", "1234.56" e "1234" viram centavos; o que não é valor vira null */
  function cents(v) { var t = v.replace(/[R$\s]/g, ''); if (/,\d{1,2}$/.test(t) || /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null; }
  var when = function (t) { return new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };

  async function run(waiting, work, done) {
    if (busy) return false;
    busy = true; say.textContent = waiting; body.setAttribute('aria-busy', 'true');
    var fine = true;
    try { var next = await work(); if (next) data = next; if (dialog) say.textContent = done || ''; } catch (e) { fine = false; if (dialog) say.textContent = e.message; }
    busy = false;
    if (dialog) body.removeAttribute('aria-busy');
    return fine && Boolean(dialog);
  }
  var post = function (acao, more) { return N.api('POST', 'projetos', Object.assign({ acao: acao, id: id }, more)); };
  function field(name, label, value, options) {
    var o = options || {}, box = el('div', 'sj-field'), i = el(o.type === 'area' ? 'textarea' : o.type === 'select' ? 'select' : 'input'), l = el('label', '', label);
    i.id = l.htmlFor = 'sj-' + name; i.name = name;
    if (o.type === 'area') i.rows = 3; else if (o.type === 'select') o.list.forEach(function (x) { var n = el('option', '', x[1]); n.value = x[0]; i.append(n); }); else i.type = 'text';
    if (o.max) i.maxLength = o.max;
    if (o.mode) i.inputMode = o.mode;
    i.value = value;
    box.append(l, i);
    if (o.hint) { var h = el('p', 'st-small', o.hint); h.id = i.id + '-d'; i.setAttribute('aria-describedby', h.id); box.append(h); }
    box.input = i;
    return box;
  }
  function check(label, on) { var l = el('label', 'sj-check'), i = el('input'); i.type = 'checkbox'; i.checked = on; l.append(i, el('span', '', label)); l.input = i; return l; }

  /* ---------- Produtos ---------- */
  function products() {
    if (editing) return editor(editing === true ? null : editing);
    var list = el('ul', 'pl-list');
    body.append(T.button('Cadastrar produto', function () { editing = true; photo = undefined; draw(); }, 'btn btn-primary'));
    if (data.sugestoes) body.append(T.button(data.sugestoes === 1 ? 'Trazer o produto do projeto' : 'Trazer os ' + data.sugestoes + ' produtos do projeto', async function () { if (await run('Trazendo os produtos...', function () { return post('produtos_trazer'); }, 'Produtos trazidos. Confira os preços e coloque as fotos.')) draw(); }, 'btn btn-ghost'));
    data.produtos.forEach(function (p) {
      var li = el('li', 'pl-card'), head = el('div', 'pl-head'), row = el('div', 'pl-actions');
      head.append(el('h3', '', p.name), el('span', 'pl-badge' + (p.active ? ' is-publicado' : ''), p.active ? 'À venda' : 'Escondido'));
      li.append(head, el('p', '', money(p.price_cents) + ' · ' + (p.stock === null ? 'Estoque sem controle' : p.stock === 0 ? 'Esgotado' : p.stock + ' em estoque') + (p.category ? ' · ' + p.category : '') + (p.photo ? '' : ' · Sem foto')));
      row.append(T.button('Editar', function () { editing = p; photo = undefined; draw(); }, 'lks-link'), T.button('Excluir', async function () {
        if (!(await T.ask('Excluir "' + p.name + '" da loja? Os pedidos já feitos continuam guardados.', 'Excluir'))) return;
        if (await run('Excluindo...', function () { return post('produto_excluir', { produto: p.id }); }, 'Produto excluído.')) draw();
      }, 'lks-link'));
      li.append(row); list.append(li);
    });
    if (!data.produtos.length) list.append(el('li', 'pl-none', 'Nenhum produto ainda. A loja aparece no site quando houver pelo menos um.'));
    body.append(list);
  }
  function editor(p) {
    var form = el('form', 'sj-form'), name = field('nome', 'Nome do produto', p ? p.name : '', { max: 100 }), price = field('preco', 'Preço', p ? plain(p.price_cents) : '', { max: 14, mode: 'decimal', hint: 'Em reais, como 49,90.' }), stock = field('estoque', 'Unidades em estoque', p && p.stock !== null ? String(p.stock) : '', { max: 6, mode: 'numeric', hint: 'Deixe vazio se você não controla estoque.' }),
      group = field('categoria', 'Categoria (opcional)', p ? p.category : '', { max: 40, hint: 'Com duas ou mais categorias, a loja mostra botões para filtrar.' }), text = field('descricao', 'Descrição (opcional)', p ? p.description : '', { max: 600, type: 'area' }), on = check('À venda no site', p ? p.active : true), pick = field('foto', 'Foto', ''), view = el('p', 'st-small'), save = el('button', 'btn btn-primary', 'Salvar produto');
    pick.input.type = 'file'; pick.input.accept = 'image/jpeg,image/png,image/webp'; save.type = 'submit'; view.setAttribute('role', 'status');
    var drop = T.button('Tirar a foto', function () { photo = null; pick.input.value = ''; shown(); }, 'lks-link');
    function shown() { var has = photo === undefined ? Boolean(p && p.photo) : Boolean(photo); view.textContent = photo ? 'Foto nova escolhida. Toque em Salvar produto.' : has ? 'Este produto já tem foto.' : 'Sem foto.'; drop.hidden = !has; }
    pick.input.addEventListener('change', async function () { if (!pick.input.files[0]) return; try { photo = await LKS.arquivo.photo(pick.input.files[0], 1000); shown(); } catch (e) { pick.input.value = ''; view.textContent = e.message; } });
    pick.append(view, drop); shown();
    form.append(el('h3', '', p ? 'Editar produto' : 'Novo produto'), name, price, stock, group, text, pick, on, save, T.button('Cancelar', function () { editing = null; draw(); }, 'btn btn-ghost'));
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var value = cents(price.input.value), units = stock.input.value.trim();
      if (!name.input.value.trim()) { say.textContent = 'Escreva o nome do produto.'; name.input.focus(); return; }
      if (!value) { say.textContent = 'Escreva o preço, como 49,90.'; price.input.focus(); return; }
      if (units && !/^\d+$/.test(units)) { say.textContent = 'O estoque é um número inteiro, ou vazio.'; stock.input.focus(); return; }
      if (await run(photo ? 'Enviando a foto e salvando...' : 'Salvando...', async function () {
        var ref = photo ? (await post('foto', { data: photo })).ref : photo === undefined && p && p.photo ? 'lks:' + p.photo : null;
        return post('produto_salvar', { produto: p ? p.id : null, dados: { nome: name.input.value, descricao: text.input.value, categoria: group.input.value, preco_centavos: value, estoque: units ? Number(units) : null, estoque_visto: p ? p.stock : null, foto: ref, ativo: on.input.checked } });
      }, 'Produto salvo. Ele aparece no site em até meio minuto.')) { editing = null; draw(); }
    });
    body.append(form);
  }

  /* ---------- Pedidos ---------- */
  function orders() {
    var list = el('ul', 'pl-list');
    body.append(el('p', 'st-small', 'O Pix cai direto na sua conta, sem passar pela LKS. Confira no aplicativo do banco se o dinheiro entrou antes de marcar como pago. Nunca confie só no comprovante.'));
    data.pedidos.forEach(function (o) {
      var li = el('li', 'pl-card'), head = el('div', 'pl-head'), row = el('div', 'pl-actions'), ul = el('ul', 'sj-items'), next = NEXT[o.status];
      if (o.delivery === 'retirada' && o.status === 'preparando') next = ['entregue', 'Foi retirado'];
      head.append(el('h3', '', 'Pedido ' + o.code), el('span', 'pl-badge is-' + (o.status === 'aguardando_pagamento' ? 'aguardando_pagamento' : o.status === 'cancelado' ? 'falha' : 'publicado'), STATUS[o.status]));
      o.items.forEach(function (i) { ul.append(el('li', '', i.quantity + ' x ' + i.name + ' · ' + money(i.price_cents * i.quantity))); });
      li.append(head, el('p', '', when(o.created_at) + ' · ' + o.customer_name), ul, el('p', '', 'Total: ' + money(o.total_cents) + (o.shipping_cents ? ' (frete ' + money(o.shipping_cents) + ')' : '')), el('p', '', o.delivery === 'entrega' ? 'Entregar em: ' + o.address : 'O cliente vai retirar.'));
      if (o.note) li.append(el('p', '', 'Recado: ' + o.note));
      var go = function (status, done) { return async function () { if (status === 'cancelado' && !(await T.ask('Cancelar o pedido ' + o.code + '? Os produtos voltam para o estoque. Se o cliente já pagou, devolva o Pix pelo seu banco.', 'Cancelar pedido'))) return; if (await run('Salvando...', function () { return post('pedido_situacao', { pedido: o.id, situacao: status }); }, done)) draw(); }; };
      if (next) row.append(T.button(next[1], go(next[0], 'Situação do pedido atualizada. O cliente já vê no link dele.'), 'btn btn-primary'));
      var chat = el('a', 'lks-link', 'Falar no WhatsApp'); chat.href = 'https://wa.me/55' + o.customer_phone + '?text=' + encodeURIComponent('Olá, ' + o.customer_name.split(' ')[0] + '! É sobre o seu pedido ' + o.code + ' na ' + data.titulo + '.'); chat.target = '_blank'; chat.rel = 'noopener noreferrer';
      row.append(chat);
      if (o.status !== 'cancelado' && o.status !== 'entregue') row.append(T.button('Cancelar pedido', go('cancelado', 'Pedido cancelado e estoque devolvido.'), 'lks-link'));
      li.append(row); list.append(li);
    });
    if (!data.pedidos.length) list.append(el('li', 'pl-none', 'Nenhum pedido ainda.'));
    body.append(list);
    if (data.pedidos.length === 100) body.append(el('p', 'st-small', 'Aqui ficam os 100 pedidos mais novos.'));
  }

  /* ---------- Configurações ---------- */
  function settings() {
    var l = data.loja || { open: true, pix_key: '', pix_tipo: '', pix_name: '', pix_city: '', delivery: false, pickup: true, shipping_cents: 0, note: '' }, form = el('form', 'sj-form'), save = el('button', 'btn btn-primary', 'Salvar configurações');
    var on = check('Loja aberta para receber pedidos', l.open), kind = field('tipo', 'Tipo da chave Pix', l.pix_tipo || 'documento', { type: 'select', list: [['documento', 'CPF ou CNPJ'], ['celular', 'Celular'], ['email', 'E-mail'], ['aleatoria', 'Chave aleatória']] }), key = field('chave', 'Sua chave Pix', l.pix_key, { max: 100, hint: 'O comprador vê esta chave ao pagar. Sem ela, você combina o pagamento com cada cliente.' }), owner = field('dono', 'Nome de quem recebe', l.pix_name, { max: 25, hint: 'Como está no banco, sem acentos.' }), city = field('cidade', 'Cidade de quem recebe', l.pix_city, { max: 15 }),
      pickup = check('O cliente pode retirar', l.pickup), delivery = check('Faço entrega', l.delivery), ship = field('frete', 'Frete da entrega', plain(l.shipping_cents), { max: 12, mode: 'decimal', hint: 'Um valor só para todas as entregas. Use 0 para frete grátis.' }), note = field('aviso', 'Aviso da loja (opcional)', l.note, { type: 'area', max: 400, hint: 'Aparece no alto da loja, como o prazo de entrega e os bairros atendidos.' });
    save.type = 'submit';
    form.append(on, el('h3', '', 'Pagamento'), kind, key, owner, city, el('h3', '', 'Entrega'), pickup, delivery, ship, note, save);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var cost = cents(ship.input.value || '0');
      if (cost === null) { say.textContent = 'Escreva o frete em reais, como 12,00.'; ship.input.focus(); return; }
      if (await run('Salvando...', function () { return post('loja_salvar', { loja: { aberta: on.input.checked, pix_tipo: kind.input.value, pix_chave: key.input.value, pix_nome: owner.input.value, pix_cidade: city.input.value, retirada: pickup.input.checked, entrega: delivery.input.checked, frete_centavos: cost, recado: note.input.value } }); }, 'Configurações salvas.')) draw();
    });
    body.append(form);
  }

  function draw() {
    var parts = { pedidos: orders, produtos: products, configuracoes: settings };
    body.replaceChildren(); tabs.replaceChildren();
    [['pedidos', 'Pedidos'], ['produtos', 'Produtos'], ['configuracoes', 'Configurações']].forEach(function (x) { var b = T.button(x[1], function () { if (busy) return; tab = x[0]; editing = null; say.textContent = ''; draw(); }, 'sj-tab'); b.setAttribute('aria-pressed', String(tab === x[0])); tabs.append(b); });
    var need = [];
    if (!data.loja) need.push('salve as configurações');
    if (!data.produtos.length) need.push('cadastre um produto');
    if (!data.secao) need.push('inclua a seção Loja com sacola no editor, em Personalizar, Seções');
    if (!data.no_ar) need.push('publique o site');
    if (need.length) body.append(el('p', 'pb-warn', 'Para começar a vender: ' + need.join('; ') + '.'));
    parts[tab]();
  }
  async function open(project) {
    if (dialog) return;
    id = project; data = null; editing = null;
    dialog = el('dialog', 'st-dialog sj'); var head = el('div', 'st-dialog-head');
    head.append(el('h2', '', 'Loja'), T.iconButton('i-close', 'Fechar', function () { dialog.close(); }));
    say = el('p', 'pb-say', ''); say.setAttribute('role', 'status'); tabs = el('div', 'sj-tabs'); body = el('div', 'st-dialog-body');
    dialog.append(head, tabs, say, body);
    dialog.addEventListener('close', function () { dialog.remove(); dialog = null; });
    document.body.append(dialog); dialog.showModal();
    if (await run('Abrindo a loja...', function () { return N.api('GET', 'projetos', { acao: 'loja', id: id }); })) { tab = data.loja && data.produtos.length ? 'pedidos' : data.loja ? 'produtos' : 'configuracoes'; draw(); }
  }
  LKS.lojista = { open: open };
})();
