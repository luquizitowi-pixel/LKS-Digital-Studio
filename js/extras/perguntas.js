/* Perguntas prontas: um toque abre "Criar meu site" e envia. */
(function () {
  var questions = ['Quais serviços a LKS oferece?', 'Qual a diferença entre site e landing page?', 'Como começo o meu site?', 'Quanto custa colocar no ar?'];
  ['inicio', 'estudio', 'servicos', 'solucoes', 'planos'].forEach(function (name) {
    var view = document.getElementById('view-' + name);
    if (!view) return;
    var box = document.createElement('div');
    box.className = 'container lks-block';
    box.innerHTML = '<h2>Tire uma dúvida</h2><div class="lks-chips"></div>';
    questions.forEach(function (q) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = q;
      b.addEventListener('click', function () {
        LKS.estudio.start(q);
        document.getElementById('bchat-form').requestSubmit();
      });
      box.lastChild.appendChild(b);
    });
    view.appendChild(box);
  });
})();
