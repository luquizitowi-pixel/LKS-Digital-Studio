/* Peças de tela usadas por todo o estúdio. Nunca usam HTML vindo de texto. */
(function () {
  'use strict';
  function el(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }
  function icon(name) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ico');
    svg.setAttribute('aria-hidden', 'true');
    svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'use')).setAttribute('href', '#' + name);
    return svg;
  }
  function button(label, onClick, className, name) {
    var b = el('button', className || '');
    b.type = 'button';
    if (name) b.append(icon(name));
    b.append(label);
    b.addEventListener('click', onClick);
    return b;
  }
  function iconButton(name, label, onClick) {
    var b = button('', onClick, 'st-icon', name);
    b.setAttribute('aria-label', label);
    b.title = label;
    return b;
  }
  /* Pergunta antes de algo que não dá para desfazer. Devolve uma promessa com true ou false. */
  function ask(message, yes) {
    return new Promise(function (resolve) {
      var box = el('dialog', 'st-ask'), row = el('div');
      row.append(button('Cancelar', function () { box.close(); }, 'btn btn-ghost'), button(yes, function () { box.close('sim'); }, 'btn btn-primary'));
      box.append(el('p', '', message), row);
      box.addEventListener('close', function () { box.remove(); resolve(box.returnValue === 'sim'); });
      document.body.append(box);
      box.showModal();
    });
  }
  /* Aviso curto que some sozinho; action: [texto, função] */
  var timer = null;
  function toast(message, action) {
    var old = document.querySelector('.st-toast');
    if (old) old.remove();
    clearTimeout(timer);
    var box = el('div', 'st-toast');
    box.setAttribute('role', 'status');
    box.append(el('span', '', message));
    if (action) box.append(button(action[0], function () { box.remove(); action[1](); }));
    var studio = document.getElementById('view-builder');
    (studio && studio.classList.contains('is-active') ? studio : document.body).append(box);
    timer = setTimeout(function () { box.remove(); }, 6000);
  }
  /* Peça grande que quase ninguém usa na visita: só é baixada quando precisa. */
  var loaded = {};
  function script(src) {
    return loaded[src] = loaded[src] || new Promise(function (resolve, reject) {
      var s = el('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { delete loaded[src]; s.remove(); reject(new Error('Sem internet para carregar esta parte. Tente de novo.')); };
      document.head.append(s);
    });
  }
  function download(name, text, type) {
    var a = el('a'), url = URL.createObjectURL(new Blob([text], { type: type }));
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }
  function fileName(title) {
    return title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'meu-site';
  }
  /* Miniatura real de um site. build devolve o projeto; só é desenhada quando aparece na tela. */
  function thumb(build) {
    var frame = el('div', 'sp-thumb'), page = el('div'), done = false;
    frame.inert = true;
    frame.setAttribute('aria-hidden', 'true');
    frame.append(page);
    function paint() {
      if (done || !frame.clientWidth) return;
      done = true;
      window.LKS.site.render(page, build(), { thumb: true, calm: true });
      page.style.transform = 'scale(' + frame.clientWidth / 760 + ')';
    }
    if (!('IntersectionObserver' in window)) { requestAnimationFrame(paint); return frame; }
    new IntersectionObserver(function (list, observer) {
      if (list.some(function (e) { return e.isIntersecting; })) { observer.disconnect(); paint(); }
    }, { rootMargin: '200px' }).observe(frame);
    return frame;
  }
  window.LKS.tela = { script: script, el: el, icon: icon, button: button, iconButton: iconButton, ask: ask, toast: toast, download: download, fileName: fileName, thumb: thumb };
})();
