/* "Minha conta" como item do menu do celular. */
(function () {
  var list = document.querySelector('#main-nav ul');
  if (!list) return;
  var li = document.createElement('li');
  li.className = 'nav-account';
  var a = document.createElement('a');
  a.href = '#conta';
  a.textContent = 'Minha conta';
  a.setAttribute('data-nav', 'conta');
  if (location.hash === '#conta') a.setAttribute('aria-current', 'page');
  a.addEventListener('click', function () {
    var t = document.getElementById('menu-toggle');
    if (document.documentElement.classList.contains('menu-open')) t.click();
  });
  li.appendChild(a);
  list.appendChild(li);
})();
