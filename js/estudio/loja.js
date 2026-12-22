/* Dados da loja, pedidos antes de criar o site: é com eles que os botões do site funcionam. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, el = LKS.tela.el;

  /* Aproveita o telefone e o e-mail que o cliente já escreveu na conversa */
  function guess(text) {
    var out = {}, phone = /(?:^|\D)\(?([1-9][1-9])\)?[\s.-]*(9?\d{4})[\s.-]?(\d{4})(?!\d)/.exec(text), email = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(text);
    if (phone) out.phone = show(phone[1] + phone[2] + phone[3]);
    if (email) out.email = email[0];
    return out;
  }
  function show(n) { return '(' + n.slice(0, 2) + ') ' + n.slice(2, -4) + '-' + n.slice(-4); }
  /* Mensagem do primeiro erro de cada campo; vazio quando está tudo certo */
  function check(store) {
    var bad = {}, phone = P.cleanContact({ phone: store.phone }).phone;
    if (!phone || !/^[1-9]{2}(?:9\d{8}|[2-8]\d{7})$/.test(phone)) bad.phone = 'Escreva o número com DDD, como (14) 99999-0000.';
    if (store.email && !P.cleanContact({ email: store.email }).email) bad.email = 'Confira o e-mail, como nome@exemplo.com.';
    if (store.instagram && !P.cleanContact({ instagram: store.instagram }).instagram) bad.instagram = 'Confira o nome do perfil, como @meunegocio.';
    if (!store.city) bad.city = 'Escreva a cidade da loja.';
    return bad;
  }
  function summary(store) {
    return [store.name, (store.whatsapp === false ? 'Telefone: ' : 'WhatsApp: ') + show(P.cleanContact({ phone: store.phone }).phone), store.email && 'E-mail: ' + store.email, [store.address, store.city].filter(Boolean).join(', '), store.instagram && 'Instagram: ' + store.instagram, store.hours && 'Horário: ' + store.hours].filter(Boolean).join('\n');
  }

  var FIELDS = [
    ['name', 'Nome da loja ou do negócio', 'text', 60, 'organization', 'Vazio? A IA sugere um nome'],
    ['phone', 'Telefone da loja com DDD', 'tel', 20, 'tel-national', '(14) 99999-0000'],
    ['email', 'E-mail da loja', 'email', 120, 'email', 'Se não tiver, deixe vazio'],
    ['city', 'Cidade e estado', 'text', 60, 'address-level2', 'Bauru, SP'],
    ['address', 'Endereço', 'text', 95, 'street-address', 'Rua e número, se o cliente pode ir até lá'],
    ['instagram', 'Instagram', 'text', 60, 'off', '@sualoja'],
    ['hours', 'Horário de atendimento', 'text', 120, 'off', 'Segunda a sábado, das 8h às 18h']
  ];
  var MORE = ['instagram', 'hours'];
  /* store é alterado enquanto a pessoa digita: nada se perde se a tela for redesenhada */
  function form(store, changed, done) {
    var node = el('form', 'st-store'), inputs = {}, errors = {};
    var more = el('details', 'st-store-more');
    more.append(el('summary', '', 'Instagram e horário (opcional)'));
    more.open = MORE.some(function (k) { return store[k]; });
    node.noValidate = true;
    FIELDS.forEach(function (f) {
      var box = el('div', 'sp-field'), label = el('label', '', f[1]), input = el('input'), error = el('p', 'sp-error');
      label.htmlFor = input.id = 'loja-' + f[0];
      Object.assign(input, { type: f[2], maxLength: f[3], autocomplete: f[4], placeholder: f[5], value: store[f[0]] || '' });
      error.id = input.id + '-erro';
      error.hidden = true;
      input.setAttribute('aria-describedby', error.id);
      if (f[0] === 'phone' || f[0] === 'city') input.setAttribute('aria-required', 'true');
      input.addEventListener('input', function () { store[f[0]] = input.value.trim(); });
      input.addEventListener('change', changed);
      box.append(label, input, error);
      (MORE.indexOf(f[0]) < 0 ? node : more).append(box);
      inputs[f[0]] = input;
      errors[f[0]] = error;
      if (f[0] !== 'phone') return;
      var wa = el('label', 'sp-check'), tick = el('input');
      tick.type = 'checkbox';
      tick.id = 'loja-whatsapp';
      tick.checked = store.whatsapp !== false;
      tick.addEventListener('change', function () { store.whatsapp = tick.checked; changed(); });
      wa.append(tick, 'Este número tem WhatsApp');
      box.append(wa);
    });
    var go = el('button', 'is-next', 'Criar meu site');
    go.type = 'submit';
    node.append(more, go);
    node.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = check(store);
      Object.keys(errors).forEach(function (k) {
        errors[k].textContent = bad[k] || '';
        errors[k].hidden = !bad[k];
        inputs[k].setAttribute('aria-invalid', String(Boolean(bad[k])));
      });
      var first = Object.keys(bad)[0];
      if (!first) return done();
      if (MORE.indexOf(first) >= 0) more.open = true;
      inputs[first].focus();
    });
    return node;
  }

  LKS.loja = { guess: guess, check: check, summary: summary, form: form };
})();
