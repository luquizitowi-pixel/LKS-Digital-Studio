/* Monta o pedido de orçamento e leva ao formulário. */
(function () {
  var view = document.getElementById('view-servicos');
  if (!view || !window.LKS) return;
  var box = document.createElement('div');
  box.className = 'container lks-block';
  box.innerHTML = '<h2>Monte seu orçamento</h2><div class="lks-chips"></div><a class="btn btn-primary"></a>';
  var link = box.lastChild;
  var chosen = [];
  function update() {
    link.textContent = chosen.length ? 'Pedir orçamento (' + chosen.length + ')' : 'Pedir orçamento';
    var what = chosen.length ? ' de: ' + chosen.join(', ') : '';
    link.href = '#contato';
    link.onclick = window.LKS.contato.bind(null, 'Olá! Vim pelo site da LKS Digital Studio e gostaria de um orçamento' + what + '.');
  }
  ['Site institucional', 'Landing page', 'Identidade visual', 'Design e comunicação visual', 'Atendimento com IA'].forEach(function (name) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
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
