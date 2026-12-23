/* Pontos de partida da tela inicial do estúdio: ramo do negócio e estilo visual. */
(function () {
  var field = document.getElementById('builder-prompt');
  var place = document.getElementById('st-ideas');
  if (!field || !place) return;
  var box = document.createElement('div');
  box.className = 'lks-ideas';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Ideias para começar');
  var ideas = {
    'Restaurante': 'Quero um site para meu restaurante, com cardápio, fotos, endereço e horário.',
    'Loja': 'Quero um site para minha loja, com produtos em destaque, sobre a loja e WhatsApp.',
    'Beleza': 'Quero um site para meu salão de beleza, com serviços, fotos dos trabalhos e agendamento pelo WhatsApp.',
    'Academia': 'Quero um site para minha academia, com modalidades, planos, fotos e contato.',
    'Saúde': 'Quero um site para meu consultório, com especialidades, como funciona a consulta e contato.',
    'Advocacia': 'Quero um site para meu escritório de advocacia, com áreas de atuação, perguntas frequentes e contato.',
    'Festas': 'Quero um site para meu negócio de festas, com galeria, como funciona e formulário de orçamento.',
    'Autônomo': 'Quero um site para divulgar meu trabalho, com serviços, sobre mim e formulário de contato.'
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
  if (!window.LKS.painel) return;
  var style = window.LKS.tela.button('Escolher um estilo visual', window.LKS.painel.choose, 'st-choose', 'i-tune');
  if (window.LKS.catalogo) place.appendChild(window.LKS.tela.button('Ver modelos prontos com animação', function () { window.LKS.catalogo.open(); }, 'st-models', 'i-image'));
  place.appendChild(style);
})();
