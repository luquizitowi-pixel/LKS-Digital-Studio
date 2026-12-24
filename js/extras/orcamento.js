/* Junta os serviços escolhidos em um pedido e abre "Criar meu site" com ele começado. */
(function () {
  var view = document.getElementById('view-servicos');
  if (!view || !window.LKS) return;
  var box = document.createElement('div');
  box.className = 'container lks-block';
  box.innerHTML = '<h2>Monte o seu pedido</h2><div class="lks-chips"></div><a class="btn btn-primary" href="#builder"></a>';
  var link = box.lastChild;
  var chosen = [];
  function update() {
    link.textContent = chosen.length ? 'Criar meu site com isto (' + chosen.length + ')' : 'Criar meu site';
    if (chosen.length) link.dataset.ideia = 'Quero um site com ' + chosen.join(', ') + '.'; else delete link.dataset.ideia;
  }
  ['apresentação da empresa', 'página de vendas', 'loja virtual', 'galeria de fotos', 'visual elegante', 'perguntas frequentes', 'botão de WhatsApp'].forEach(function (name) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = name[0].toUpperCase() + name.slice(1);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () {
      var i = chosen.indexOf(name);
      if (i < 0) chosen.push(name); else chosen.splice(i, 1);
      b.setAttribute('aria-pressed', String(i < 0));
      update();
    });
    box.querySelector('.lks-chips').appendChild(b);
  });
  update();
  view.appendChild(box);
})();
