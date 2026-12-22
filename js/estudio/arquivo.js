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
        var out = { mine: m.mine === true, text: str(m.text, 1000000) };
        if (typeof m.brief === 'string') out.brief = str(m.brief, 12000);
        if (m.answer === true) out.answer = true;
        if (m.version > 0) out.version = 1;
        if (Array.isArray(m.files)) out.files = m.files.slice(0, 3).filter(Boolean).map(function (f) {
          return { name: str(f.name, 120) || 'anexo', kind: str(f.kind, 10), note: str(f.note, 1000), src: PHOTO.test(f.src || '') ? f.src : undefined };
        });
        return out;
      }),
      answers: (Array.isArray(raw.answers) ? raw.answers : []).slice(0, 6).filter(Boolean).map(function (a) { return { question: str(a.question, 300), answer: str(a.answer, 4000) }; }),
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

  /* ---------- Site pronto em um arquivo ---------- */
  function icon(project) { return project.icon || 'data:image/svg+xml,' + encodeURIComponent(LKS.pagina.iconSvg(project)); }
  async function load(path, binary) {
    var response = await fetch(path);
    if (!response.ok) throw new Error('Não foi possível ler ' + path);
    if (!binary) return response.text();
    var bytes = new Uint8Array(await response.arrayBuffer()), text = '';
    for (var i = 0; i < bytes.length; i += 8192) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(text);
  }
  async function html(project) {
    var root = document.createElement('main');
    LKS.site.render(root, project, { detached: true });
    root.classList.remove('builder-preview');
    var look = LKS.pagina.styles(project.design, await load('css/styles.css'), await load('css/site.css'));
    /* as letras vão dentro do próprio arquivo */
    var fonts = await Promise.all(look.fonts.map(async function (f) {
      return LKS.pagina.fontRule(f, 'data:font/' + f.path.split('.').pop() + ';base64,' + await load(f.path, true));
    }));
    return LKS.pagina.html(project, root.outerHTML, { icon: icon(project), head: '<style>\n' + fonts.join('\n') + look.css + '</style>', end: '<script>' + LKS.pagina.SCRIPT + '</' + 'script>' });
  }
  /* O arquivo pronto é a ferramenta da equipe da LKS para publicar; só aparece no computador que roda o projeto. */
  var team = ['localhost', '127.0.0.1'].indexOf(location.hostname) >= 0;
  async function exportSite(project) { T.download('index.html', await html(project), 'text/html'); }

  LKS.arquivo = { photo: photo, code: code, saveProject: saveProject, saveAll: saveAll, read: read, icon: icon, html: html, exportSite: exportSite, team: team };
})();
