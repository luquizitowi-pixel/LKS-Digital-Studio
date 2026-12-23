/* Loja no site publicado: vitrine, sacola, fechamento e acompanhamento do pedido.
   Preço, frete e estoque valem os do servidor (api/_lib/loja.js). Tudo entra como texto, nunca como HTML. */
(function () {
  'use strict';
  var places = [].slice.call(document.querySelectorAll('.site-shop[data-shop]'));
  if (!places.length) return;
  var KEY = 'lks-sacola', shop = null, by = {}, bag = {}, group = '', dialog, body, opener, bar, again = null, timer = null;
  var STEPS = { aguardando_pagamento: 'Aguardando pagamento', pago: 'Pagamento confirmado', preparando: 'Em preparo', enviado: 'Enviado', entregue: 'Entregue', cancelado: 'Cancelado' };

  function el(tag, className, text) { var n = document.createElement(tag); if (className) n.className = className; if (text !== undefined) n.textContent = text; return n; }
  function button(text, className, work) { var b = el('button', className, text); b.type = 'button'; b.addEventListener('click', work); return b; }
  function money(cents) { return 'R$ ' + (cents / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.'); }
  function keep(name, value) { try { if (value === null) localStorage.removeItem(name); else localStorage.setItem(name, JSON.stringify(value)); } catch (e) { /* navegação privada: vale só nesta visita */ } }
  function kept(name) { try { return JSON.parse(localStorage.getItem(name)); } catch (e) { return null; } }
  async function ask(path, data) {
    var r, j;
    try { r = await fetch(path, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}); } catch (e) { throw new Error('Sem conexão. Verifique sua internet e tente de novo.'); }
    try { j = await r.json(); } catch (e) { j = {}; }
    if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || 'Não deu certo agora. Tente de novo em instantes.'), { code: j.error && j.error.code });
    return j;
  }

  /* ---------- Vitrine ---------- */
  function left(p) { return p.left === null ? 99 : p.left; }
  function draw() {
    var groups = shop.products.map(function (p) { return p.category; }).filter(function (c, i, all) { return c && all.indexOf(c) === i; });
    places.forEach(function (place) {
      place.replaceChildren();
      if (!shop.open) place.append(el('p', 'site-note', 'A loja está fechada no momento. Você pode ver os produtos, e as compras voltam em breve.'));
      if (shop.note) place.append(el('p', 'site-shop-info', shop.note));
      if (groups.length > 1) {
        var nav = el('div', 'site-shop-groups');
        nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', 'Categorias');
        [''].concat(groups).forEach(function (g) { var b = button(g || 'Todos', '', function () { group = g; draw(); }); b.setAttribute('aria-pressed', String(g === group)); nav.append(b); });
        place.append(nav);
      }
      var tiles = el('div', 'site-tiles');
      tiles.setAttribute('role', 'list');
      shop.products.filter(function (p) { return !group || p.category === group; }).forEach(function (p) {
        var tile = el('div', 'site-tile'), text = el('div', 'site-tile-text');
        tile.setAttribute('role', 'listitem');
        if (p.photo) { var img = el('img', 'site-art site-photo'); img.src = '/a/' + p.photo; img.alt = p.name; img.loading = 'lazy'; tile.append(img); }
        text.append(el('strong', 'site-item', p.name));
        if (p.description) text.append(el('p', 'site-detail', p.description));
        text.append(el('b', 'site-price', money(p.price_cents)));
        if (left(p) === 0) text.append(el('p', 'site-stock', 'Esgotado'));
        else {
          if (left(p) <= 5) text.append(el('p', 'site-stock', left(p) === 1 ? 'Última unidade' : 'Últimas ' + left(p) + ' unidades'));
          if (shop.open) { var add = button('Colocar na sacola', 'site-ask', function () { if ((bag[p.id] || 0) >= left(p)) { say('Não há mais unidades de ' + p.name + '.'); return; } put(p.id, (bag[p.id] || 0) + 1); say(p.name + ' está na sacola.'); }); add.setAttribute('aria-label', 'Colocar na sacola: ' + p.name); text.append(add); }
        }
        tile.append(text); tiles.append(tile);
      });
      place.append(tiles);
      var last = kept(KEY + '-pedido');
      if (last) place.append(button('Ver o meu último pedido', 'site-ask', function () { showOrder(last.codigo, last.chave); }));
    });
  }
  /* aviso curto, também para leitores de tela */
  var live = el('p', 'site-shop-say'); live.setAttribute('role', 'status');
  function say(text) { live.textContent = text; live.classList.add('is-on'); clearTimeout(timer); timer = setTimeout(function () { live.classList.remove('is-on'); }, 3000); }

  /* ---------- Sacola ---------- */
  function lines() { return Object.keys(bag).filter(function (id) { return by[id] && bag[id] > 0; }).map(function (id) { return { p: by[id], q: bag[id] }; }); }
  function sum() { return lines().reduce(function (n, l) { return n + l.p.price_cents * l.q; }, 0); }
  function put(id, q) { if (q > 0) bag[id] = Math.min(q, left(by[id])); else delete bag[id]; again = null; keep(KEY, bag); count(); }
  function count() {
    var n = lines().reduce(function (t, l) { return t + l.q; }, 0);
    bar.hidden = !n || !shop.open;
    bar.textContent = 'Ver sacola (' + n + ') · ' + money(sum());
  }
  function show(title) { if (timer) live.classList.remove('is-on'); body.replaceChildren(el('h3', '', title)); if (!dialog.open) { opener = document.activeElement; dialog.showModal(); } dialog.scrollTop = 0; }
  function showBag(focus) {
    show('Sua sacola');
    if (!lines().length) { body.append(el('p', '', 'A sacola está vazia.'), button('Voltar aos produtos', 'site-button', function () { dialog.close(); })); return; }
    var ul = el('ul', 'site-bag');
    lines().forEach(function (l) {
      var li = el('li'), what = el('div'), how = el('div', 'site-bag-count');
      function step(sign, text, q) { var b = button(sign, '', function () { put(l.p.id, q); showBag(l.p.id + sign); }); b.setAttribute('aria-label', text + ' ' + l.p.name); b.dataset.k = l.p.id + sign; b.disabled = q > left(l.p); return b; }
      what.append(el('strong', '', l.p.name), el('span', '', money(l.p.price_cents * l.q)));
      how.append(step('−', 'Tirar uma unidade de', l.q - 1), el('span', '', String(l.q)), step('+', 'Mais uma unidade de', l.q + 1), button('Remover', 'site-ask', function () { put(l.p.id, 0); showBag(); }));
      li.append(what, how); ul.append(li);
    });
    body.append(ul, el('p', 'site-total', 'Produtos: ' + money(sum())), button('Continuar', 'site-button', checkout), button('Escolher mais produtos', 'site-ask', function () { dialog.close(); }));
    var same = focus && [].find.call(body.querySelectorAll('[data-k]'), function (b) { return b.dataset.k === focus && !b.disabled; });
    if (same) same.focus();
  }

  /* ---------- Fechamento ---------- */
  function checkout() {
    show('Fechar o pedido');
    var form = el('form', 'site-form'), saved = kept(KEY + '-dados') || {}, error = el('p', 'site-shop-error'), total = el('p', 'site-total'), send = el('button', 'site-button', 'Enviar pedido');
    error.setAttribute('role', 'alert'); send.type = 'submit';
    function field(name, label, options) { var l = el('label', '', label), i = el(options.long ? 'textarea' : 'input'); if (options.long) i.rows = 2; else i.type = options.type || 'text'; i.name = name; i.maxLength = options.max; i.required = Boolean(options.need); if (options.auto) i.autocomplete = options.auto; if (saved[name]) i.value = saved[name]; l.append(i); form.append(l); return i; }
    var ways = [shop.pickup && ['retirada', 'Vou retirar com a loja'], shop.delivery && ['entrega', 'Quero receber em casa' + (shop.shipping_cents ? ' (frete ' + money(shop.shipping_cents) + ')' : ' (frete grátis)')]].filter(Boolean), way = ways[0][0], box = el('fieldset', 'site-ways');
    box.append(el('legend', '', 'Como você quer receber?'));
    ways.forEach(function (w, i) { var l = el('label'), r = el('input'); r.type = 'radio'; r.name = 'entrega'; r.value = w[0]; r.checked = !i; r.addEventListener('change', function () { way = w[0]; paint(); }); l.append(r, w[1]); box.append(l); });
    form.append(box);
    var name = field('nome', 'Seu nome', { max: 80, need: true, auto: 'name' }), phone = field('celular', 'Celular com DDD', { max: 20, need: true, type: 'tel', auto: 'tel-national' }), address = field('endereco', 'Endereço para entrega: rua, número, bairro, cidade e CEP', { max: 300, long: true, auto: 'street-address' }), note = field('recado', 'Recado para a loja (opcional)', { max: 300, long: true });
    function paint() { var home = way === 'entrega'; address.parentNode.hidden = !home; address.required = home; if (home) address.minLength = 8; else address.removeAttribute('minlength'); total.textContent = 'Total: ' + money(sum() + (home ? shop.shipping_cents : 0)); }
    form.append(total, el('p', 'site-shop-info', shop.pix ? 'Depois de enviar, aparece o Pix para pagar direto para a loja.' : 'Depois de enviar, a loja combina o pagamento com você.'), el('p', 'site-shop-info', 'Seu nome, celular e endereço são usados pela loja só para atender este pedido.'), error, send);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (send.disabled) return;
      if (name.value.trim().length < 2) { error.textContent = 'Escreva o seu nome.'; name.focus(); return; }
      send.disabled = true; send.textContent = 'Enviando...'; error.textContent = '';
      var data = { nome: name.value.trim(), celular: phone.value.trim(), endereco: way === 'entrega' ? address.value.trim() : '', recado: note.value.trim(), entrega: way, itens: lines().map(function (l) { return { id: l.p.id, q: l.q }; }) }, sum0 = JSON.stringify(data);
      /* a mesma chave enquanto o pedido for o mesmo: tocar de novo depois de uma falha não faz dois pedidos */
      if (!again || again.of !== sum0) again = { of: sum0, key: crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (c) { return (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16); }) };
      try {
        var made = await ask('/loja/pedido', Object.assign({ chave: again.key }, data));
        bag = {}; again = null; keep(KEY, null); keep(KEY + '-pedido', made); keep(KEY + '-dados', { nome: data.nome, celular: data.celular, endereco: data.endereco });
        count();
        showOrder(made.codigo, made.chave);
        load().catch(function () { /* o estoque da vitrine se acerta na próxima visita */ });
      } catch (x) {
        error.textContent = x.message; send.disabled = false; send.textContent = 'Enviar pedido';
        if (['out_of_stock', 'product_gone', 'store_closed'].indexOf(x.code) >= 0) { await load().catch(function () {}); error.append(' ', button('Voltar para a sacola', 'site-ask', function () { showBag(); })); }
      }
    });
    paint(); body.append(form, button('Voltar para a sacola', 'site-ask', function () { showBag(); }));
  }

  /* ---------- Pedido ---------- */
  function qr(text) {
    try {
      var q = new window.LKSQR.Code(-1, window.LKSQR.level.M), n, c = el('canvas', 'site-pix-qr'), x = c.getContext('2d');
      q.addData(text); q.make(); n = q.getModuleCount(); c.width = c.height = (n + 8) * 6;
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * 6, (i + 4) * 6, 6, 6);
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'QR Code do Pix'); return c;
    } catch (e) { return ''; }
  }
  async function showOrder(code, secret) {
    show('Pedido ' + code);
    body.append(el('p', '', 'Buscando o pedido...'));
    var o;
    try { o = (await ask('/loja/pedido?codigo=' + encodeURIComponent(code) + '&chave=' + encodeURIComponent(secret))).pedido; } catch (e) { show('Pedido ' + code); body.append(el('p', 'site-shop-error', e.message), button('Tentar de novo', 'site-button', function () { showOrder(code, secret); })); return; }
    show('Pedido ' + code);
    var status = el('p', 'site-order-status', STEPS[o.status] + (o.status === 'pago' || o.status === 'aguardando_pagamento' || o.status === 'cancelado' ? '' : '.')), ul = el('ul', 'site-bag');
    body.append(status);
    if (o.pix) {
      var say2 = el('p', 'site-shop-info'), area = el('textarea', 'site-pix');
      say2.setAttribute('role', 'status'); area.readOnly = true; area.rows = 4; area.value = o.pix; area.setAttribute('aria-label', 'Pix copia e cola');
      body.append(el('p', '', 'Pague ' + money(o.total_cents) + ' por Pix. O dinheiro vai direto para a loja. Confira o nome de quem recebe antes de confirmar.'), area, button('Copiar o código Pix', 'site-button', function () {
        navigator.clipboard.writeText(o.pix).then(function () { say2.textContent = 'Copiado. No aplicativo do seu banco, escolha Pix copia e cola.'; }, function () { area.focus(); area.select(); say2.textContent = 'Toque e segure no código para copiar.'; });
      }), say2, qr(o.pix), el('p', 'site-shop-info', 'A loja confere o recebimento e muda a situação aqui. Pedido sem pagamento por 3 dias é cancelado.'));
    } else if (o.status === 'aguardando_pagamento') body.append(el('p', '', 'A loja recebeu o seu pedido e vai combinar o pagamento pelo celular que você informou.'));
    o.items.forEach(function (i) { var li = el('li'), what = el('div'); what.append(el('strong', '', i.quantity + ' x ' + i.name), el('span', '', money(i.price_cents * i.quantity))); li.append(what); ul.append(li); });
    body.append(ul);
    if (o.shipping_cents) body.append(el('p', '', 'Frete: ' + money(o.shipping_cents)));
    body.append(el('p', 'site-total', 'Total: ' + money(o.total_cents) + ' · ' + (o.delivery === 'entrega' ? 'Entrega' : 'Retirada')), el('p', 'site-shop-info', 'Guarde o link deste pedido para acompanhar em outro aparelho.'));
    var link = location.origin + '/#pedido=' + code + '.' + secret;
    body.append(button('Copiar o link do pedido', 'site-ask', function (e) { var b = e.currentTarget; navigator.clipboard.writeText(link).then(function () { b.textContent = 'Link copiado'; }, function () { b.replaceWith(el('p', 'site-shop-info', link)); }); }), button('Atualizar a situação', 'site-ask', function () { showOrder(code, secret); }));
  }

  /* ---------- Início ---------- */
  async function load() {
    shop = (await ask('/loja/vitrine')).loja;
    if (!shop || !shop.products.length) { shop = null; return; }
    by = {}; shop.products.forEach(function (p) { by[p.id] = p; });
    Object.keys(bag).forEach(function (id) { if (!by[id] || !left(by[id])) delete bag[id]; else bag[id] = Math.min(bag[id], left(by[id])); });
    draw(); count();
  }
  function fromLink() { var m = /^#pedido=([A-Z0-9]{6})\.([0-9a-f]{32})$/.exec(location.hash); if (m) showOrder(m[1], m[2]); }
  async function begin() {
    var old = kept(KEY), site = document.querySelector('.site');
    Object.keys(old && typeof old === 'object' ? old : {}).forEach(function (id) { if (Number.isInteger(old[id]) && old[id] > 0) bag[id] = old[id]; });
    dialog = el('dialog', 'site-shop-box'); body = el('div'); bar = button('', 'site-button site-shop-bar', function () { showBag(); }); bar.hidden = true;
    dialog.setAttribute('aria-label', 'Compra');
    var close = button('×', 'site-shop-close', function () { dialog.close(); }); close.setAttribute('aria-label', 'Fechar');
    dialog.append(close, body); dialog.addEventListener('close', function () { if (opener && opener.isConnected) opener.focus(); });
    site.append(bar, live, dialog);
    fromLink(); window.addEventListener('hashchange', fromLink);
    try { await load(); } catch (e) { places.forEach(function (p) { p.replaceChildren(el('p', 'site-note', 'Não foi possível abrir os produtos agora.'), button('Tentar de novo', 'site-ask', function () { load().catch(function () {}); })); }); return; }
    /* loja sem produtos não ocupa espaço no site */
    if (!shop) places.forEach(function (p) { var s = p.closest('[data-section]'), go = document.querySelectorAll('[data-go="store"]'); if (s) s.remove(); [].forEach.call(go, function (g) { g.remove(); }); });
  }
  begin();
})();
