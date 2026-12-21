/* Compartilha o endereço do site ou copia o link. */
(function () {
  var footer = document.querySelector('.footer-inner');
  if (!footer) return;
  var box = document.createElement('div');
  box.className = 'lks-share';
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-ghost';
  b.textContent = 'Compartilhar o site';
  var msg = document.createElement('span');
  msg.setAttribute('role', 'status');
  box.append(b, msg);
  footer.appendChild(box);
  b.addEventListener('click', async function () {
    var url = location.origin + location.pathname;
    msg.textContent = '';
    try {
      if (navigator.share) await navigator.share({ title: 'LKS Digital Studio', url: url });
      else { await navigator.clipboard.writeText(url); msg.textContent = 'Link copiado.'; }
    } catch (e) {
      if (e.name !== 'AbortError') msg.textContent = 'Copie o link: ' + url;
    }
  });
})();
