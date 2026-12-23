/* Perguntas prontas: um toque abre as IAs e envia. */
(function () {
  var questions = ['Quais serviços a LKS oferece?', 'Qual a diferença entre site e landing page?', 'Como começo um orçamento?', 'Como funciona o atendimento com IA?'];
  ['inicio', 'estudio', 'servicos', 'solucoes'].forEach(function (name) {
    var view = document.getElementById('view-' + name);
    if (!view) return;
    var box = document.createElement('div');
    box.className = 'container lks-block so-ia';
    box.innerHTML = '<h2>Pergunte para a IA</h2><div class="lks-chips"></div>';
    questions.forEach(function (q) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = q;
      b.addEventListener('click', function () {
        location.hash = 'ias';
        setTimeout(function () {
          var input = document.getElementById('chat-input');
          var form = document.getElementById('composer');
          if (!input || !form || input.disabled) return;
          input.value = q;
          form.requestSubmit();
        }, 150);
      });
      box.lastChild.appendChild(b);
    });
    view.appendChild(box);
  });
})();
