/* Arquivos do estúdio: cópia do projeto, backup, fotos do cliente e site pronto para publicar. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, T = LKS.tela;
  var MARK = 'LKS1:';
  var PHOTO = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

  /* ---------- Fotos escolhidas no aparelho ---------- */
  /* max: maior lado em pixels. png mantém o fundo transparente do logotipo. */
  async function photo(file, max, png) {
    photo.side = 0;
    var bitmap;
    try { bitmap = await createImageBitmap(file); }
    catch (e) { throw new Error('Não foi possível abrir essa imagem. Use JPG, PNG ou WebP.'); }
    photo.side = Math.max(bitmap.width, bitmap.height); /* tamanho de verdade da foto: a tela avisa quando é pequena */
    var canvas = document.createElement('canvas'), scale = Math.min(1, max / photo.side); /* nunca aumenta */
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    var ctx = canvas.getContext('2d');
    if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (png) return canvas.toDataURL('image/png');
    /* WebP pesa menos com a mesma nitidez; o aparelho que não grava WebP devolve outro tipo, e aí vai em JPEG */
    for (var q = 0.84, out = ''; q > 0.5; q -= 0.1) {
      out = canvas.toDataURL('image/webp', q);
      if (out.indexOf('data:image/webp') !== 0) out = canvas.toDataURL('image/jpeg', q);
      if (out.length < 1300000) return out;
    }
    return out;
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
      versions: (Array.isArray(raw.versions) ? raw.versions : []).slice(-20).map(function (v) {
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
      if (project) list = [{ opened: true, title: project.title, project: project, siteAt: 1, version: 1, versions: [], msgs: [{ mine: false, text: 'Abri o projeto "' + project.title + '". Pode personalizar ou pedir mudanças aqui.' }] }];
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
  /* photo: onde fica cada foto ilustrativa do modelo no arquivo pronto */
  async function parts(project, photo) {
    var root = document.createElement('main');
    LKS.site.render(root, project, { detached: true, single: true, photo: photo });
    root.classList.remove('builder-preview');
    var look = LKS.pagina.styles(project.design, await load('css/styles.css'), await load('css/site.css'));
    look.css += P.compileCss(project.css, '.site.site');
    return { root: root, look: look };
  }
  /* Para ler no modo avançado: os três arquivos separados, com as fotos pelo apelido. */
  async function source(project) {
    var n = 0, made = await parts(P.mapPhotos(project, function () { n += 1; return 'fotos/foto-' + n + '.jpg'; }), function (name) { return 'fotos/' + name + '.webp'; });
    return { html: LKS.pagina.html(project, made.root.outerHTML.replace(/></g, '>\n<'), { icon: 'icone.svg', head: '<link rel="stylesheet" href="estilos.css">', end: '<script src="site.js"></' + 'script>' }),
      estilos: made.look.fonts.map(function (f) { return LKS.pagina.fontRule(f, 'letras/' + f.path.split('/').pop()); }).join('\n') + made.look.css.replace(/\}(?=\S)/g, '}\n'), script: LKS.pagina.SCRIPT.replace(/;(?=\S)/g, ';\n') };
  }
  /* Arquivo .zip sem compressão, para o download do site. files: [{ name, data: Uint8Array }] */
  var CRC = null;
  function crc(data) {
    if (!CRC) CRC = Array.from({ length: 256 }, function (_, i) { for (var k = 0; k < 8; k++) i = i & 1 ? (i >>> 1) ^ 0xedb88320 : i >>> 1; return i >>> 0; });
    var c = ~0;
    for (var i = 0; i < data.length; i++) c = CRC[(c ^ data[i]) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  }
  function zip(files) {
    var out = [], index = [], at = 0, now = new Date();
    var time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
    function record(size, fields) { var v = new DataView(new ArrayBuffer(size)); fields.forEach(function (f) { v['setUint' + f[1]](f[0], f[2], true); }); return new Uint8Array(v.buffer); }
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name), sum = crc(f.data), n = f.data.length;
      out.push(record(30, [[0, 32, 0x04034b50], [4, 16, 20], [6, 16, 0x800], [10, 16, time], [12, 16, date], [14, 32, sum], [18, 32, n], [22, 32, n], [26, 16, name.length]]), name, f.data);
      index.push(record(46, [[0, 32, 0x02014b50], [4, 16, 20], [6, 16, 20], [8, 16, 0x800], [12, 16, time], [14, 16, date], [16, 32, sum], [20, 32, n], [24, 32, n], [28, 16, name.length], [42, 32, at]]), name);
      at += 30 + name.length + n;
    });
    var size = index.reduce(function (t, p) { return t + p.length; }, 0);
    return new Blob(out.concat(index, record(22, [[0, 32, 0x06054b50], [8, 16, files.length], [10, 16, files.length], [12, 32, size], [16, 32, at]])), { type: 'application/zip' });
  }
  async function html(project) {
    var used = {}, made = await parts(project, function (name) { used[name] = ''; return 'data:,foto:' + name + '@'; }), root = made.root, look = made.look;
    await Promise.all(Object.keys(used).map(async function (name) { used[name] = 'data:image/webp;base64,' + await load('assets/modelos/' + name + '.webp', true); }));
    var page = root.outerHTML.replace(/data:,foto:([a-z]+-\d)@/g, function (_, name) { return used[name]; });
    /* as letras vão dentro do próprio arquivo */
    var fonts = await Promise.all(look.fonts.map(async function (f) {
      return LKS.pagina.fontRule(f, 'data:font/' + f.path.split('.').pop() + ';base64,' + await load(f.path, true));
    }));
    return LKS.pagina.html(project, page, { icon: icon(project), head: '<style>\n' + fonts.join('\n') + look.css + '</style>', end: '<script>' + LKS.pagina.SCRIPT + '</' + 'script>' });
  }
  /* O arquivo pronto é a ferramenta da equipe da LKS para publicar; só aparece no computador que roda o projeto. */
  var team = ['localhost', '127.0.0.1'].indexOf(location.hostname) >= 0;
  async function exportSite(project) { T.download('index.html', await html(project), 'text/html'); }

  LKS.arquivo = { photo: photo, code: code, saveProject: saveProject, saveAll: saveAll, read: read, icon: icon, html: html, source: source, zip: zip, exportSite: exportSite, team: team };
})();
