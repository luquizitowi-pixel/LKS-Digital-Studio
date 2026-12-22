/* Botões que preenchem o construtor com um ponto de partida. */
(function () {
  var field = document.getElementById('builder-prompt');
  var place = document.getElementById('st-ideas');
  if (!field || !place) return;
  var box = document.createElement('div');
  box.className = 'lks-ideas';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Ideias para começar');
  var ideas = {
    'Academia': 'Quero um site para minha academia, com apresentação, planos, fotos e formulário de contato.',
    'Restaurante': 'Quero um site para meu restaurante, com cardápio, fotos, endereço e formulário de contato.',
    'Loja': 'Quero um site para minha loja, com apresentação, produtos em destaque e formulário de contato.',
    'Profissional autônomo': 'Quero um site para divulgar meu trabalho, com serviços, sobre mim e formulário de contato.'
  };
  Object.keys(ideas).forEach(function (name) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.addEventListener('click', function () {
      var old = field.value.trim();
      var replace = !old || Object.values(ideas).indexOf(old) >= 0;
      field.value = (replace ? ideas[name] : old + '\n' + ideas[name]).slice(0, 3000);
      field.dispatchEvent(new Event('input'));
      field.focus();
    });
    box.appendChild(b);
  });
  place.appendChild(box);
})();
