/* Arquivos do estúdio: cópia do projeto, backup, fotos do cliente e site pronto para publicar. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, T = LKS.tela;
  var MARK = 'LKS1:';
  var PHOTO = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

  /* ---------- Fotos escolhidas no aparelho ---------- */
  /* max: maior lado em pixels. png mantém o fundo transparente do logotipo. */
  async function photo(file, max, png) {
    var bitmap;
    try { bitmap = await createImageBitmap(file); }
    catch (e) { throw new Error('Não foi possível abrir essa imagem. Use JPG, PNG ou WebP.'); }
    var scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    var ctx = canvas.getContext('2d');
    if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(png ? 'image/png' : 'image/jpeg', 0.84);
  }

  /* ---------- Cópia do projeto ---------- */
  function compact(v) {
    if (Array.isArray(v)) return v.map(compact);
    if (!v || typeof v !== 'object') return v;
    var out = {};
    Object.keys(v).forEach(function (k) {
      var x = v[k];
      if (x === null || x === '' || x === false || (k !== 'items' && Array.isArray(x) && !x.some(function (i) { return i; }))) return; /* itens sem nome ainda marcam espaço de foto */
      out[k] = compact(x);
    });
    return out;
  }
  /* Código do projeto, sem as fotos do cliente, que segue com o pedido para a LKS abrir o mesmo site. */
  function code(project) {
    var light = P.copy(project);
    light.logo = light.icon = null;
    light.sections.forEach(function (s) { s.img = null; s.imgs = []; });
    function pack() {
      var bytes = new TextEncoder().encode(JSON.stringify(compact(light))), text = '';
      bytes.forEach(function (b) { text += String.fromCharCode(b); });
      return MARK + btoa(text);
    }
    var out = pack();
    if (out.length > 40000) { light.sections.forEach(function (s) { s.stock = null; s.stocks = []; }); out = pack(); }
    return out.length > 40000 ? '' : out;
  }
  function saveProject(project) {
    T.download(T.fileName(project.title) + '.lks.json', JSON.stringify({ app: 'lks-estudio', project: project }), 'application/json');
  }
  function saveAll(chats) {
    T.download('backup-lks-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ app: 'lks-estudio', chats: chats, facts: LKS.memoria.facts() }), 'application/json');
  }

  /* Tudo o que vem de arquivo passa por conferência antes de virar conversa. */
  function readChat(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.msgs)) return null;
    function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
    var project = P.clean(raw.project);
    var chat = {
      title: str(raw.title, 60) || (project ? project.title : 'Conversa'), named: raw.named === true, project: project,
      msgs: raw.msgs.slice(0, 1000).filter(function (m) { return m && typeof m === 'object'; }).map(function (m) {
        var out = { mine: m.mine === true, text: str(m.text, 6000) };
        if (m.answer === true) out.answer = true;
        if (m.version > 0) out.version = 1;
        if (Array.isArray(m.files)) out.files = m.files.slice(0, 3).filter(Boolean).map(function (f) {
          return { name: str(f.name, 120) || 'anexo', kind: str(f.kind, 10), note: str(f.note, 1000), src: PHOTO.test(f.src || '') ? f.src : undefined };
        });
        return out;
      }),
      answers: (Array.isArray(raw.answers) ? raw.answers : []).slice(0, 6).filter(Boolean).map(function (a) { return { question: str(a.question, 300), answer: str(a.answer, 500) }; }),
      versions: (Array.isArray(raw.versions) ? raw.versions : []).slice(-8).map(function (v) {
        var p = v && P.clean(v.project);
        return p && { at: Number(v.at) || Date.now(), label: str(v.label, 80) || 'Versão', project: p };
      }).filter(Boolean)
    };
    chat.siteAt = project ? Math.min(Math.max(0, raw.siteAt | 0), chat.msgs.length) : 0;
    chat.version = project ? Math.max(1, raw.version | 0) : 0;
    return chat;
  }
  /* Aceita arquivo do projeto, backup ou o código que chega no pedido. Devolve as conversas. */
  function read(text) {
    var data = null, at = text.indexOf(MARK);
    try {
      if (at >= 0) {
        var raw = atob(text.slice(at + MARK.length).replace(/\s+/g, '').match(/^[A-Za-z0-9+/=]*/)[0]);
        data = { project: JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, function (c) { return c.charCodeAt(0); }))) };
      } else data = JSON.parse(text);
    } catch (e) { data = null; }
    var list = [];
    if (data && Array.isArray(data.chats)) {
      list = data.chats.map(readChat).filter(Boolean);
      if (Array.isArray(data.facts)) LKS.memoria.learn(data.facts.filter(function (f) { return typeof f === 'string'; }).map(function (f) { return f.slice(0, 200); }));
    } else {
      var project = data && P.clean(data.project || data);
      if (project) list = [{ title: project.title, project: project, siteAt: 1, version: 1, versions: [], msgs: [{ mine: false, text: 'Abri o projeto "' + project.title + '". Pode personalizar ou pedir mudanças aqui.' }] }];
    }
    if (!list.length) throw new Error('Esse conteúdo não é um projeto do LKS Estúdio.');
    return list;
  }

  /* ---------- Ícone do site ---------- */
  function icon(project) {
    if (project.icon) return project.icon;
    var c = project.design.colors, letter = (project.title.match(/[\p{L}\p{N}]/u) || ['L'])[0].toUpperCase();
    return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="' + c.primary +
      '"/><text x="32" y="45" font-family="Arial,sans-serif" font-size="38" font-weight="700" text-anchor="middle" fill="' + c.onPrimary + '">' + letter + '</text></svg>');
  }

  /* ---------- Site pronto em um arquivo ---------- */
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  async function load(path, binary) {
    var response = await fetch(path);
    if (!response.ok) throw new Error('Não foi possível ler ' + path);
    if (!binary) return response.text();
    var bytes = new Uint8Array(await response.arrayBuffer()), text = '';
    for (var i = 0; i < bytes.length; i += 8192) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(text);
  }
  /* Só as letras usadas entram, dentro do próprio arquivo. */
  async function styles(design) {
    var both = (await load('css/styles.css')).match(/@font-face\{[^}]*\}/g).join('\n') + '\n' + (await load('css/site.css')).replace(/\/\*[\s\S]*?\*\//g, '');
    var own = (both.match(new RegExp('\\.type-' + design.type + '\\{([^}]*)\\}')) || ['', ''])[1];
    var names = (own.match(/"([^"]+)"/g) || []).map(function (n) { return n.slice(1, -1); });
    if (own.indexOf('--display') < 0) names.push('Inter Display');
    if (own.indexOf('--body') < 0) names.push('Inter');
    var fonts = [], css = both.replace(/@font-face\{[^}]*\}\s*/g, function (rule) {
      if (names.indexOf(rule.match(/font-family:"([^"]+)"/)[1]) >= 0) fonts.push(rule.trim());
      return '';
    });
    var ready = await Promise.all(fonts.map(async function (rule) {
      var path = rule.match(/url\("\.\.\/([^"]+)"\)/)[1], kind = path.split('.').pop();
      return rule.replace(/url\("[^"]+"\)/, 'url("data:font/' + kind + ';base64,' + await load(path, true) + '")');
    }));
    return ready.join('\n') + '\n*,*::before,*::after{box-sizing:border-box}\nhtml{-webkit-text-size-adjust:100%}\nbody{margin:0;-webkit-font-smoothing:antialiased}\nimg{max-width:100%;height:auto;display:block}\nbutton,input,textarea{font:inherit;color:inherit}\nh2,h3,h4{line-height:1.1}\n:focus-visible{outline:2px solid currentColor;outline-offset:3px}\n' +
      css.trim() + '\n.site{border-radius:0;min-height:100vh;max-width:none}\n';
  }
  /* Comportamento do site publicado: menu, páginas, formulário e entrada das seções. */
  var SCRIPT = "(function(){var s=document.querySelector('.site'),q=function(x){return [].slice.call(s.querySelectorAll(x))},t=q('[data-page-link]'),n=q('[data-section]');" +
    "function page(i){if(t.length<2)return;n.forEach(function(e){e.hidden=Number(e.dataset.page)!==i});t.forEach(function(b,k){if(k===i)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})}" +
    "function hash(){var m=/^#pagina-(\\d+)$/.exec(location.hash);page(m&&t[m[1]-1]?m[1]-1:0)}" +
    "t.forEach(function(b,i){b.onclick=function(){location.hash='pagina-'+(i+1);scrollTo(0,0)}});window.addEventListener('hashchange',hash);hash();" +
    "q('[data-go]').forEach(function(b){b.onclick=function(){var e=s.querySelector('[data-type=\"'+b.dataset.go+'\"]');if(!e)return;if(t.length>1){page(Number(e.dataset.page))}" +
    "e.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}});" +
    "q('.site-menu nav').forEach(function(m){m.addEventListener('click',function(){m.parentNode.open=false})});" +
    "q('.site-form').forEach(function(f){f.onsubmit=function(e){e.preventDefault();var l=['Olá! Vim pelo site.'];[].forEach.call(f.querySelectorAll('[name]'),function(i){var v=i.type==='date'?i.value.split('-').reverse().join('/'):i.value.trim();if(v)l.push(i.name+': '+v)});" +
    "window.open(f.dataset.to+encodeURIComponent(l.join('\\n')),'_blank','noopener')}});" +
    "if('IntersectionObserver' in window&&!s.classList.contains('motion-still')&&!matchMedia('(prefers-reduced-motion:reduce)').matches){var o=new IntersectionObserver(function(l){l.forEach(function(x){if(x.isIntersecting){x.target.classList.remove('is-waiting');o.unobserve(x.target)}})},{rootMargin:'0px 0px -8% 0px'});" +
    "q('.preview-section:not(.site-hero)').forEach(function(e){e.classList.add('is-waiting');o.observe(e)})}})();";

  async function html(project) {
    var root = document.createElement('main');
    LKS.site.render(root, project, { detached: true });
    root.classList.remove('builder-preview');
    var title = P.seoTitle(project), text = P.seoDescription(project), c = project.contact;
    var data = { '@context': 'https://schema.org', '@type': 'LocalBusiness', name: project.title, description: text };
    if (c.phone || c.whatsapp) data.telephone = '+55' + (c.phone || c.whatsapp);
    if (c.email) data.email = c.email;
    if (c.address) data.address = c.address;
    if (c.instagram) data.sameAs = ['https://www.instagram.com/' + c.instagram];
    return '<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>' + esc(title) +
      '</title>\n<meta name="description" content="' + esc(text) + '">\n<meta property="og:type" content="website">\n<meta property="og:locale" content="pt_BR">\n<meta property="og:title" content="' + esc(title) +
      '">\n<meta property="og:description" content="' + esc(text) + '">\n<meta name="theme-color" content="' + project.design.colors.primary + '">\n<link rel="icon" href="' + esc(icon(project)) +
      '">\n<script type="application/ld+json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</' + 'script>\n<style>\n' + (await styles(project.design)) + '</style>\n</head>\n<body>\n' +
      root.outerHTML + '\n<script>' + SCRIPT + '</' + 'script>\n</body>\n</html>\n';
  }
  /* O arquivo pronto é a ferramenta da equipe da LKS para publicar; só aparece no computador que roda o projeto. */
  var team = ['localhost', '127.0.0.1'].indexOf(location.hostname) >= 0;
  async function exportSite(project) { T.download('index.html', await html(project), 'text/html'); }

  LKS.arquivo = { photo: photo, code: code, saveProject: saveProject, saveAll: saveAll, read: read, icon: icon, html: html, exportSite: exportSite, team: team };
})();
