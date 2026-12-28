/* A página pronta de um site: estilos, comportamento e cabeçalho. Usada pela exportação no navegador e pela publicação no servidor. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./site-projeto'));
  else root.LKS.pagina = make(root.LKS.projeto);
})(typeof window === 'undefined' ? this : window, function (P) {
  'use strict';

  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* Letra inicial do nome nas cores do site, quando não há ícone próprio */
  function iconSvg(project) {
    var c = project.design.colors, letter = (project.title.match(/[\p{L}\p{N}]/u) || ['L'])[0].toUpperCase();
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="' + c.primary +
      '"/><text x="32" y="45" font-family="Arial,sans-serif" font-size="38" font-weight="700" text-anchor="middle" fill="' + c.onPrimary + '">' + letter + '</text></svg>';
  }

  /* Só as letras usadas entram. fonts: regras @font-face, cada uma com o caminho do arquivo. */
  function styles(design, base, site) {
    var both = base.match(/@font-face\{[^}]*\}/g).join('\n') + '\n' + site.replace(/\/\*[\s\S]*?\*\//g, '');
    var own = (both.match(new RegExp('\\.type-' + design.type + '\\{([^}]*)\\}')) || ['', ''])[1];
    var names = (own.match(/"([^"]+)"/g) || []).map(function (n) { return n.slice(1, -1); });
    if (own.indexOf('--display') < 0) names.push('Inter Display');
    if (own.indexOf('--body') < 0) names.push('Inter');
    var fonts = [], css = both.replace(/@font-face\{[^}]*\}\s*/g, function (rule) {
      if (names.indexOf(rule.match(/font-family:"([^"]+)"/)[1]) >= 0) fonts.push({ rule: rule.trim(), path: rule.match(/url\("\.\.\/([^"]+)"\)/)[1] });
      return '';
    });
    return {
      fonts: fonts,
      css: '\n*,*::before,*::after{box-sizing:border-box}\nhtml{-webkit-text-size-adjust:100%}\n@media (min-width:1800px){html{font-size:max(100%,.9vw)}}\nbody{margin:0;-webkit-font-smoothing:antialiased}\nimg{max-width:100%;height:auto;display:block}\nbutton,input,textarea{font:inherit;color:inherit}\nh2,h3,h4{line-height:1.1}\n:focus-visible{outline:2px solid currentColor;outline-offset:3px}\n' +
        css.trim() + '\n.site{border-radius:0;min-height:100vh;max-width:none}\n'
    };
  }
  function fontRule(font, url) { return font.rule.replace(/url\("[^"]+"\)/, 'url("' + url + '")'); }

  /* Conta de zero até o número escrito, uma vez só. O texto final é sempre o que a pessoa escreveu. */
  function countUp(node) {
    var text = node.textContent, m = /\d[\d.]*(?:,\d+)?/.exec(text), start = 0;
    if (!m || node.isContentEditable || (m[0].indexOf('.') > 0 && !/^\d{1,3}(\.\d{3})+(,|$)/.test(m[0]))) return;
    var parts = m[0].split(','), end = Number(parts[0].replace(/\./g, '') + '.' + (parts[1] || 0)), size = (parts[1] || '').length, dots = parts[0].indexOf('.') > 0;
    if (!(end > 0) || (!dots && end > 1899 && end < 2101)) return; /* ano não conta */
    function step(now) {
      if (!start) start = now;
      var t = Math.min(1, (now - start) / 1100), v = (end * (1 - Math.pow(1 - t, 3))).toFixed(size).split('.');
      if (t === 1 || node.isContentEditable) { node.textContent = text; return; }
      if (dots) v[0] = v[0].replace(/\B(?=(\d{3})+$)/g, '.');
      node.textContent = text.slice(0, m.index) + v.join(',') + text.slice(m.index + m[0].length);
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* Comportamento do site publicado: menu, páginas, formulário e entrada das seções. */
  var SCRIPT = '(function(){' + countUp.toString().replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, ' ') + "var s=document.querySelector('.site'),q=function(x){return [].slice.call(s.querySelectorAll(x))},t=q('[data-page-link]'),n=q('[data-section]');" +
    "function page(i){if(t.length<2)return;n.forEach(function(e){e.hidden=Number(e.dataset.page)!==i});t.forEach(function(b,k){if(k===i)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})}" +
    "function hash(){var m=/^#pagina-(\\d+)$/.exec(location.hash);page(m&&t[m[1]-1]?m[1]-1:0)}" +
    "t.forEach(function(b,i){b.onclick=function(){location.hash='pagina-'+(i+1);scrollTo(0,0)}});window.addEventListener('hashchange',hash);hash();" +
    "q('[data-go]').forEach(function(b){b.onclick=function(){var e=s.querySelector('[data-type=\"'+b.dataset.go+'\"]');if(!e)return;if(t.length>1){page(Number(e.dataset.page))}" +
    "e.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}});" +
    "q('.site-menu nav').forEach(function(m){m.addEventListener('click',function(){m.parentNode.open=false})});" +
    "q('.site-form').forEach(function(f){f.onsubmit=function(e){e.preventDefault();var l=['Olá! Vim pelo site.'];[].forEach.call(f.querySelectorAll('[name]'),function(i){var v=i.type==='date'?i.value.split('-').reverse().join('/'):i.value.trim();if(v)l.push(i.name+': '+v)});" +
    "window.open(f.dataset.to+encodeURIComponent(l.join('\\n')),'_blank','noopener')}});" +
    /* o YouTube só é chamado depois do toque; aberto do aparelho (file:), o link normal abre o site dele */
    "q('.site-play').forEach(function(a){a.onclick=function(e){var m=/v=([\\w-]{11})$/.exec(a.href);if(!m||!/^http/.test(location.protocol))return;e.preventDefault();var f=document.createElement('iframe');f.title=a.getAttribute('aria-label');f.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';f.referrerPolicy='strict-origin-when-cross-origin';f.src='https://www.youtube-nocookie.com/embed/'+m[1]+'?autoplay=1&rel=0';a.replaceWith(f);f.focus()}});" +
    "if('IntersectionObserver' in window&&!s.classList.contains('motion-still')&&!matchMedia('(prefers-reduced-motion:reduce)').matches){var o=new IntersectionObserver(function(l){l.forEach(function(x){if(x.isIntersecting){x.target.classList.remove('is-waiting');[].forEach.call(x.target.querySelectorAll('.is-count'),countUp);o.unobserve(x.target)}})},{rootMargin:'0px 0px -8% 0px'});" +
    "q('.preview-section:not(.site-hero)').forEach(function(e){e.classList.add('is-waiting');o.observe(e)})}" +
    /* modelos: a abertura fora da tela para de se mexer */
    "if('IntersectionObserver' in window&&s.classList.contains('has-model')){var h=new IntersectionObserver(function(l){l.forEach(function(x){x.target.classList.toggle('is-away',!x.isIntersecting)})});q('.site-hero').forEach(function(e){h.observe(e)})}})();";

  /* parts.head: estilos e ícone. parts.end: comportamento. */
  function html(project, body, parts) {
    var title = P.seoTitle(project), text = P.seoDescription(project), c = project.contact;
    var data = { '@context': 'https://schema.org', '@type': 'LocalBusiness', name: project.title, description: text };
    if (c.phone || c.whatsapp) data.telephone = '+55' + (c.phone || c.whatsapp);
    if (c.email) data.email = c.email;
    if (c.address) data.address = c.address;
    var profiles = [['instagram', 'https://www.instagram.com/'], ['facebook', 'https://www.facebook.com/'], ['tiktok', 'https://www.tiktok.com/@'], ['youtube', 'https://www.youtube.com/@']].filter(function (n) { return c[n[0]]; }).map(function (n) { return n[1] + c[n[0]]; });
    if (profiles.length) data.sameAs = profiles;
    return '<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>' + esc(title) +
      '</title>\n<meta name="description" content="' + esc(text) + '">\n<meta property="og:type" content="website">\n<meta property="og:locale" content="pt_BR">\n<meta property="og:title" content="' + esc(title) +
      '">\n<meta property="og:description" content="' + esc(text) + '">\n<meta name="theme-color" content="' + project.design.colors.primary + '">\n<link rel="icon" href="' + esc(parts.icon) +
      '">\n<script type="application/ld+json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</' + 'script>\n' + parts.head + '\n</head>\n<body>\n' + body + '\n' + parts.end + '\n</body>\n</html>\n';
  }
  return { esc: esc, countUp: countUp, iconSvg: iconSvg, styles: styles, fontRule: fontRule, SCRIPT: SCRIPT, html: html };
});
