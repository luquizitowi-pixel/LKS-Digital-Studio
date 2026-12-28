/* Personalizar: muda estilo, cores, detalhes, seções, fotos, contatos e dados do Google sem escrever pedidos. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, T = LKS.tela, S = LKS.estudio;
  var panel = document.getElementById('st-panel'), studio = document.getElementById('view-builder');
  if (!panel || !S) return;
  var el = T.el, button = T.button;
  var TABS = { estilo: 'Estilo', cores: 'Cores', detalhes: 'Detalhes', secoes: 'Seções', fotos: 'Fotos', contato: 'Contato', google: 'Google' };
  var tabs = panel.querySelector('[role="tablist"]'), body = document.getElementById('st-panel-body'), say = document.getElementById('st-panel-say');
  var tab = 'estilo', quiet = false, keepColors = false, openSection = -1, editor = null, opener = null, seen = null;

  function site() { return S.project(); }
  /* still: campo de texto. Não redesenha o painel, para não apagar o botão que a pessoa está tocando. */
  function change(work, still) {
    quiet = Boolean(still);
    S.change(work);
    quiet = false;
  }
  function note(text) { say.textContent = text || ''; }
  function group(title, hint) {
    var box = el('section', 'sp-group');
    if (title) box.append(el('h3', '', title));
    if (hint) box.append(el('p', 'st-small', hint));
    return box;
  }
  function chips(name, options, value, pick) {
    var row = el('div', 'sp-chips');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', name);
    Object.keys(options).forEach(function (k) {
      var b = button(options[k], function () { pick(k); });
      b.dataset.k = name + k;
      b.setAttribute('aria-pressed', String(k === String(value)));
      row.append(b);
    });
    return row;
  }
  var ids = 0;
  /* type: text, area, email, tel, color */
  function field(label, value, save, opts) {
    opts = opts || {};
    var box = el('div', 'sp-field'), id = 'sp-' + (++ids), name = el('label', '', label);
    var input = el(opts.type === 'area' ? 'textarea' : 'input'), error = el('p', 'sp-error');
    name.htmlFor = input.id = id;
    if (opts.type === 'area') input.rows = opts.rows || 3; else input.type = opts.type || 'text';
    input.value = value || '';
    if (opts.max) input.maxLength = opts.max;
    if (opts.hint) input.placeholder = opts.hint;
    error.id = id + 'e';
    error.hidden = true;
    input.setAttribute('aria-describedby', error.id);
    if (save) input.addEventListener('change', function () {
      var problem = save(input.value.trim());
      error.textContent = problem || '';
      error.hidden = !problem;
      input.setAttribute('aria-invalid', String(Boolean(problem)));
    });
    box.append(name, input, error);
    box.input = input;
    return box;
  }
  function picker(label, onFile, opts) {
    var node = el('label', 'sp-pick', label), input = el('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = Boolean(opts && opts.multiple);
    input.setAttribute('aria-label', (opts && opts.name) || label);
    input.addEventListener('change', async function () {
      var files = Array.prototype.slice.call(input.files);
      input.value = '';
      if (!files.length) return;
      note('Preparando a imagem...');
      try { note(await onFile(files)); } catch (e) { note(e.message); }
    });
    node.append(input);
    return node;
  }

  /* ---------- Estilo ---------- */
  function sample(look, project) {
    var p;
    if (project) p = P.copy(project);
    else {
      /* tela inicial: ainda não existe site, então a amostra mostra o nome do estilo */
      p = P.clean({ title: look.name, tagline: '', sections: [{ type: 'hero', heading: 'Seu site com o estilo ' + look.name, body: '' }],
        design: { seed: P.hash(look.key), angle: 135, colors: P.asPalette(look.palette) } });
    }
    P.applyLook(p, look.key, Boolean(project) && keepColors);
    return p;
  }
  function card(look, project, onPick, pressed) {
    var li = el('li', 'sp-look'), frame = T.thumb(function () { return sample(look, project); });
    var b = button(look.name, function () { onPick(look); });
    b.dataset.k = 'look' + look.key;
    b.setAttribute('aria-pressed', String(Boolean(pressed)));
    li.append(frame, b);
    return li;
  }
  function looks(box, project, key, onPick) {
    var match = P.LOOKS.filter(function (l) { return key && l.segments.indexOf(key) >= 0; });
    var rest = P.LOOKS.filter(function (l) { return match.indexOf(l) < 0; });
    [[match, 'Combinam com o seu negócio'], [rest, match.length ? 'Outros estilos' : 'Todos os estilos']].forEach(function (set) {
      if (!set[0].length) return;
      var g = group(set[1]), ul = el('ul', 'sp-looks');
      set[0].forEach(function (l) { ul.append(card(l, project, onPick, project && project.design.label === l.name)); });
      g.append(ul);
      box.append(g);
    });
  }
  /* Modelos prontos, com capa própria. */
  function drawModelo(p) {
    var now = P.modelOf(p), box = group('Modelos prontos', now ? 'Este site usa o modelo ' + now.name + '.' : P.MODELS.length + ' sites no estilo de catálogo impresso.');
    if (now) {
      var keep = el('label', 'sp-check'), on = el('input');
      on.type = 'checkbox'; on.checked = p.design.scene; on.dataset.k = 'scene';
      on.addEventListener('change', function () { change(function (q) { q.design.scene = on.checked; }); note(on.checked ? 'Capa do modelo ligada.' : 'Agora vale a abertura escolhida mais abaixo.'); });
      keep.append(on, 'Capa do modelo na abertura');
      box.append(keep);
    }
    box.append(button('Ver todos os modelos', function () { LKS.catalogo.open(); }, 'sp-wide'));
    body.append(box);
  }
  function drawEstilo(p) {
    if (LKS.catalogo) drawModelo(p);
    var top = group('', 'Um toque muda cores, letras, formas e composição. Seus textos e fotos ficam.');
    var keep = el('label', 'sp-check'), box = el('input');
    box.type = 'checkbox';
    box.checked = keepColors;
    box.dataset.k = 'keep';
    box.addEventListener('change', function () { keepColors = box.checked; draw(); });
    keep.append(box, 'Manter as minhas cores');
    top.append(keep, button('Surpreenda-me', function () {
      var pool = P.LOOKS.filter(function (l) { return l.name !== site().design.label && (!p.suggested.key || l.segments.indexOf(p.suggested.key) >= 0); });
      if (!pool.length) pool = P.LOOKS;
      use(pool[Math.floor(Math.random() * pool.length)]);
    }, 'sp-wide'));
    body.append(top);
    looks(body, p, p.suggested.key, use);
  }
  function use(look) {
    change(function (q) { P.applyLook(q, look.key, keepColors); q.design.seed = Math.floor(Math.random() * 4294967296); });
    note('Estilo ' + look.name + ' aplicado.');
  }

  /* ---------- Cores ---------- */
  var COLOR_NAMES = { primary: 'Principal', secondary: 'Apoio', accent: 'Destaque', background: 'Fundo', surface: 'Áreas suaves' };
  function drawCores(p) {
    var now = P.PALETTE.map(function (k) { return p.design.colors[k]; });
    var own = group('Suas cores', 'O texto se ajusta sozinho para continuar fácil de ler.'), row = el('div', 'sp-colors');
    P.PALETTE.forEach(function (k, i) {
      var f = field(COLOR_NAMES[k], now[i], function (value) {
        change(function (q) {
          var next = {};
          P.PALETTE.forEach(function (c) { next[c] = q.design.colors[c]; });
          next[k] = value.toLowerCase();
          P.applyPalette(q, next);
        }, true);
      }, { type: 'color' });
      row.append(f);
    });
    own.append(row, button('Sortear cores', function () {
      change(function (q) { P.applyPalette(q, P.buildPalette(Math.random() * 360, 0.35 + Math.random() * 0.5, Math.random)); });
      note('Cores novas aplicadas.');
    }, 'sp-wide'));
    body.append(own);
    function set(title, rows) {
      var g = group(title), ul = el('ul', 'sp-palettes');
      rows.forEach(function (r) {
        var li = el('li'), b = button('', function () { change(function (q) { P.applyPalette(q, P.asPalette(r)); }); note('Cores aplicadas: ' + r[0] + '.'); });
        var dots = el('span', 'sp-dots');
        dots.setAttribute('aria-hidden', 'true');
        r.slice(1).forEach(function (c) { dots.append(el('i')); dots.lastChild.style.background = c; });
        b.append(dots, el('span', '', r[0]));
        b.dataset.k = title + r[0];
        b.setAttribute('aria-pressed', String(r.slice(1).join() === now.join()));
        li.append(b);
        ul.append(li);
      });
      g.append(ul);
      body.append(g);
    }
    if (p.suggested.palettes.length) set('Sugeridas para ' + (p.suggested.label || 'o seu negócio').toLowerCase(), p.suggested.palettes);
    set('Todas as combinações', P.PALETTES);
  }

  /* ---------- Detalhes ---------- */
  function drawDetalhes(p) {
    Object.keys(P.GROUPS).forEach(function (k) {
      var g = group(P.GROUPS[k][0]);
      g.append(chips(P.GROUPS[k][0], P.GROUPS[k][1], p.design[k], function (v) { change(function (q) { q.design[k] = v; }); }));
      body.append(g);
    });
  }

  /* ---------- Seções ---------- */
  function sectionName(s) { return P.SECTIONS[s.type][0]; }
  function drawSecoes(p) {
    if (editor !== null && p.sections[editor]) return drawEditor(p, editor);
    editor = null;
    var g = group('', 'Toque em uma seção para mudar o conteúdo, a cor e o formato.'), ol = el('ol', 'sp-sections');
    p.sections.forEach(function (s, i) {
      var li = el('li', s.off ? 'is-off' : ''), row = el('div', 'sp-row'), open = button('', function () { openSection = openSection === i ? -1 : i; draw(); }, 'sp-name');
      open.append(el('strong', '', sectionName(s)), el('span', '', s.off ? 'Oculta' : s.heading));
      open.setAttribute('aria-expanded', String(openSection === i));
      open.dataset.k = 'open' + i;
      row.append(open);
      if (s.type !== 'hero') {
        var up = T.iconButton('i-up', 'Subir ' + sectionName(s), function () { moveSection(i, -1); });
        var down = T.iconButton('i-up', 'Descer ' + sectionName(s), function () { moveSection(i, 1); });
        down.classList.add('is-down');
        up.disabled = i === 0 || p.sections[i - 1].type === 'hero';
        down.disabled = i === p.sections.length - 1;
        up.dataset.k = 'up' + i;
        down.dataset.k = 'down' + i;
        row.append(up, down);
      }
      li.append(row);
      if (openSection === i) li.append(sectionTools(p, s, i));
      ol.append(li);
    });
    g.append(ol);
    body.append(g);

    var add = group('Incluir seção', p.sections.length >= P.MAX.sections ? 'O site já tem o máximo de ' + P.MAX.sections + ' seções.' : ''), list = {};
    Object.keys(P.SECTIONS).forEach(function (k) { if (k !== 'hero') list[k] = P.SECTIONS[k][0]; });
    if (p.sections.length < P.MAX.sections) add.append(chips('Incluir seção', list, '', function (type) {
      var at = p.sections.length;
      while (at > 1 && ['cta', 'contact'].indexOf(p.sections[at - 1].type) >= 0) at -= 1; /* antes do fechamento */
      openSection = -1;
      editor = at;
      change(function (q) { q.sections.splice(at, 0, P.newSection(type)); });
      note('Seção incluída. Preencha o conteúdo e salve.');
    }));
    add.querySelectorAll('[aria-pressed]').forEach(function (b) { b.removeAttribute('aria-pressed'); });
    body.append(add, pagesBox(p));
  }
  function moveSection(i, step) {
    var j = i + step;
    openSection = openSection === i ? j : openSection === j ? i : openSection;
    change(function (q) { q.sections.splice(j, 0, q.sections.splice(i, 1)[0]); });
    var b = body.querySelector('[data-k="' + (step < 0 ? 'up' : 'down') + j + '"]');
    if (b && !b.disabled) b.focus(); else if (b) body.querySelector('[data-k="open' + j + '"]').focus();
    note('Seção movida para a posição ' + (j + 1) + '.');
  }
  function sectionTools(p, s, i) {
    var box = el('div', 'sp-tools'), row = el('div', 'sp-chips');
    row.append(button('Editar conteúdo', function () { editor = i; draw(); body.scrollTop = 0; }));
    if (s.type !== 'hero') {
      row.append(button(s.off ? 'Mostrar' : 'Ocultar', function () { change(function (q) { if (s.off) delete q.sections[i].off; else q.sections[i].off = true; }); note(s.off ? 'Seção visível de novo.' : 'Seção oculta. O conteúdo continua guardado.'); }));
      if (p.sections.length < P.MAX.sections) row.append(button('Duplicar', function () { change(function (q) { q.sections.splice(i + 1, 0, P.copy(q.sections[i])); }); note('Seção duplicada.'); }));
      row.append(button('Excluir', function () {
        openSection = -1;
        change(function (q) { q.sections.splice(i, 1); });
        note('');
        T.toast('Seção excluída.', ['Desfazer', S.undo]);
      }));
    }
    box.append(row);
    if (s.type === 'hero') return box;
    var layouts = {};
    P.LAYOUTS[s.type].forEach(function (k) { layouts[k] = P.LAYOUT_NAMES[k]; });
    box.append(el('h3', '', 'Formato'), chips('Formato', layouts, s.layout, function (v) { change(function (q) { q.sections[i].layout = v; }); }),
      el('h3', '', 'Cor de fundo'), chips('Cor de fundo', P.TONE_NAMES, s.tone, function (v) { change(function (q) { q.sections[i].tone = v; }); }));
    if (p.pages.length) {
      var pages = {};
      p.pages.forEach(function (name, n) { pages[n] = name; });
      box.append(el('h3', '', 'Página'), chips('Página', pages, s.page, function (v) { change(function (q) { q.sections[i].page = Number(v); }); }));
    }
    return box;
  }
  function pagesBox(p) {
    var g = group('Páginas', p.pages.length ? 'Abra uma seção acima para escolher em qual página ela fica.' : 'Seu site tem uma página só. Você pode dividir as seções em até ' + P.MAX.pages + ' páginas.');
    p.pages.forEach(function (name, n) {
      var row = el('div', 'sp-row'), f = field('Página ' + (n + 1), name, function (v) {
        if (!v) return 'Escreva um nome para a página.';
        change(function (q) { q.pages[n] = v.slice(0, 40); }, true);
      }, { max: 40 });
      row.append(f);
      if (n) row.append(T.iconButton('i-trash', 'Excluir a página ' + name, function () { change(function (q) { P.removePage(q, n); }); note('Página excluída. As seções dela voltaram para a primeira.'); }));
      g.append(row);
    });
    if (p.pages.length < P.MAX.pages) g.append(button(p.pages.length ? 'Incluir página' : 'Dividir em páginas', function () {
      change(function (q) {
        if (!q.pages.length) {
          /* primeira divisão: contato e formulário vão para a página nova */
          q.pages = ['Início', 'Contato'];
          q.sections.forEach(function (s) { s.page = s.type === 'contact' || s.type === 'form' ? 1 : 0; });
          if (!q.sections.some(function (s) { return s.page === 1; })) q.sections.push(Object.assign(P.newSection('contact'), { page: 1 }));
        } else q.pages.push('Página ' + (q.pages.length + 1));
      });
      note('Página incluída.');
    }, 'sp-wide'));
    return g;
  }

  /* Conteúdo de uma seção. Só vale ao salvar, então dá para cancelar. */
  var LISTS = {
    faq: ['Perguntas', 'Incluir pergunta', [['q', 'Pergunta', 200], ['a', 'Resposta', 600, 'area']]],
    points: ['Números', 'Incluir número', [['label', 'O que é, ou o período', 60], ['value', 'Valor, como 35%, 120 ou R$ 1,2 mil', 40], ['before', 'Valor anterior (só para Antes e depois)', 40]]],
    offers: ['Preços', 'Incluir preço', [['name', 'O que é', 100], ['price', 'Preço', 40], ['note', 'Detalhe (opcional)', 200]]],
    quotes: ['Depoimentos', 'Incluir depoimento', [['text', 'O que a pessoa disse', 500, 'area'], ['name', 'Nome de quem disse', 80]]]
  };
  function drawEditor(p, i) {
    var s = p.sections[i], form = el('form', 'sp-editor'), g = group(sectionName(s));
    var heading = field('Título', s.heading, null, { max: 160 }), text = field('Texto', s.body, null, { type: 'area', rows: 4, max: 1500 });
    g.append(heading, text);
    form.append(g);
    var readers = [];
    /* lista de linhas que o cliente inclui, tira e reordena */
    function rows(title, addLabel, max, start, build) {
      var box = group(title), list = el('ol', 'sp-lines'), more;
      function add(data, focus) {
        var li = el('li'), read = build(li, data), bar = el('div', 'sp-line-bar');
        li.read = function () { return read(); };
        bar.append(T.iconButton('i-up', 'Subir', function () { if (li.previousElementSibling) list.insertBefore(li, li.previousElementSibling); }),
          T.iconButton('i-trash', 'Tirar', function () { li.remove(); more.hidden = false; }));
        li.append(bar);
        list.append(li);
        more.hidden = list.childElementCount >= max;
        if (focus) li.querySelector('input,textarea').focus();
      }
      more = button(addLabel, function () { add(null, true); }, 'sp-wide');
      start.forEach(function (d) { add(d); });
      if (!start.length) add(null);
      box.append(list, more);
      form.append(box);
      return function () { return Array.prototype.map.call(list.children, function (li) { return li.read(); }); };
    }
    if (['about', 'features', 'steps', 'catalog', 'gallery', 'team', 'hero'].indexOf(s.type) >= 0) {
      if (s.type === 'team') g.append(el('p', 'st-small', 'Coloque só quem concordou em aparecer. As fotos ficam na aba Fotos; sem foto, aparecem as iniciais.'));
      var read = rows({ gallery: 'Fotos e legendas', catalog: 'Itens', steps: 'Etapas', team: 'Pessoas' }[s.type] || 'Itens', { gallery: 'Incluir espaço de foto', team: 'Incluir pessoa' }[s.type] || 'Incluir item', P.MAX.items,
        s.items.map(function (_, n) { return n; }), function (li, n) {
          var old = n === null ? -1 : n;
          var name = field(s.type === 'gallery' ? 'Legenda' : 'Nome', old < 0 ? '' : s.items[old], null, { max: 160 });
          var detail = field(s.type === 'team' ? 'Função (opcional)' : 'Descrição (opcional)', old < 0 ? '' : s.details[old], null, { type: 'area', rows: 2, max: 300 });
          li.append(name);
          if (s.type !== 'hero' && s.type !== 'gallery') li.append(detail);
          return function () { return { old: old, name: name.input.value.trim(), detail: detail.input.value.trim() }; };
        });
      readers.push(function (t) {
        var list = read().filter(function (r) { return r.name || (s.type === 'gallery' && r.old >= 0); });
        P.reorderItems(t, list.map(function (r) { return r.old; }));
        t.items = list.map(function (r) { return r.name; });
        t.details = list.map(function (r) { return r.detail; });
      });
    }
    Object.keys(LISTS).forEach(function (k) {
      if (!s[k] || s.type === 'store') return;
      var info = LISTS[k];
      if (k === 'quotes') g.append(el('p', 'st-small', 'Publique só depoimentos reais, com a autorização de quem escreveu.'));
      if (k === 'points') g.append(el('p', 'st-small', 'Use só números verdadeiros do seu negócio. O formato (barras, linha, circular) fica nos botões da seção; se ele não servir para os números, o site usa o mais próximo que serve.'));
      var readList = rows(info[0], info[1], k === 'offers' ? 20 : P.MAX.items, s[k], function (li, data) {
        var inputs = info[2].map(function (f) { var node = field(f[1], data ? data[f[0]] : '', null, { max: f[2], type: f[3], rows: 3 }); li.append(node); return node.input; });
        return function () { var out = {}; info[2].forEach(function (f, n) { out[f[0]] = inputs[n].value.trim(); }); return out; };
      });
      readers.push(function (t) { t[k] = readList().filter(function (r) { return Object.keys(r).some(function (x) { return r[x]; }); }); });
    });
    if (s.type === 'form') {
      form.append(el('p', 'st-small', 'A mensagem abre pronta no WhatsApp do seu negócio, ou no e-mail se não houver WhatsApp.'));
      var readFields = rows('Campos do formulário', 'Incluir campo', 8, s.fields, function (li, name) {
        var f = field('Nome do campo', name || '', null, { max: 60, hint: P.FIELDS.join(', ') });
        li.append(f);
        return function () { return f.input.value.trim(); };
      });
      readers.push(function (t) { t.fields = readFields().filter(Boolean); });
    }
    var source = null;
    if (s.type === 'chart') {
      source = field('De onde vêm os números (opcional)', s.source, null, { max: 160, hint: 'Atendimentos de 2025' });
      var names = s.series.map(function (v, n) { return field(n ? 'Nome do valor atual' : 'Nome do valor anterior', v, null, { max: 40 }); });
      form.append(source);
      names.forEach(function (f) { form.append(f); });
      readers.push(function (t) { t.source = source.input.value.trim(); t.series = names.map(function (f) { return f.input.value.trim(); }); });
    }
    var video = null;
    if (s.type === 'video') {
      video = field('Link do vídeo no YouTube', s.video, null, { max: 300, hint: 'https://www.youtube.com/watch?v=...' });
      g.append(video, el('p', 'st-small', 'O vídeo toca dentro do seu site. A capa é a foto desta seção, na aba Fotos.'));
      readers.push(function (t) { t.video = video.input.value.trim(); });
    }
    if (s.type === 'store') form.append(el('p', 'st-small', 'Produtos, fotos, estoque, Pix e pedidos ficam em Minha conta, Projetos, Loja. Lá você muda preço e estoque sem publicar o site de novo.'));
    if (s.type === 'place') form.append(el('p', 'st-small', 'O endereço e o horário ficam na aba Contato. Os botões abrem o caminho no Google Maps e no Waze.'));
    if (s.type === 'contact') form.append(el('p', 'st-small', 'Telefone, endereço e horário ficam na aba Contato.'));
    var bar = el('div', 'sp-save'), save = el('button', 'btn btn-primary', 'Salvar');
    save.type = 'submit';
    bar.append(button('Cancelar', function () { editor = null; draw(); }, 'btn btn-ghost'), save);
    form.append(bar);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (video && video.input.value.trim() && !P.cleanVideo(video.input.value)) { video.input.focus(); return note('Este link não é de um vídeo do YouTube. Abra o vídeo, toque em Compartilhar e copie o link.'); }
      var next = P.copy(s);
      if (heading.input.value.trim()) next.heading = heading.input.value.trim();
      next.body = text.input.value.trim();
      readers.forEach(function (r) { r(next); });
      var wrong = s.type === 'chart' && next.points.find(function (r) { return (r.label || r.value) && !P.measure(r.value); });
      if (wrong) return note('Escreva um número em “' + (wrong.label || 'Valor') + '”, como 35%, 120 ou R$ 1,2 mil.');
      next = P.cleanSection(next, Math.max(1, p.pages.length));
      editor = null;
      if (JSON.stringify(next) === JSON.stringify(s)) { draw(); return note('Nada mudou.'); }
      /* seções que o próprio cliente incluiu são livres; texto criado pela IA conta como edição */
      if (!s.fresh && !LKS.edicoes.spend()) return;
      change(function (q) { q.sections[i] = next; });
      note(s.fresh ? 'Conteúdo salvo.' : 'Conteúdo salvo. ' + LKS.edicoes.text());
    });
    body.append(form);
  }

  /* ---------- Fotos ---------- */
  function small() { var side = LKS.arquivo.photo.side; return side && side < 1000 ? ' Ela tem só ' + side + ' pixels: pode ficar sem nitidez em telas grandes. Se tiver, use a original.' : ''; }
  function drawFotos(p) {
    var g = group('', 'Use as suas fotos no lugar das ilustrativas. Elas vão para o site publicado do jeito que você vê aqui.'), ul = el('ul', 'sp-photos');
    var sent = LKS.fotosDaConversa().slice(-4);
    LKS.site.slots().forEach(function (slot) {
      var at = p.sections.indexOf(slot.section), n = slot.item;
      if (at < 0) return;
      function put(src) {
        change(function (q) { if (n === null) q.sections[at].img = src; else q.sections[at].imgs[n] = src; });
        note(src ? 'Foto trocada: ' + slot.label + '.' : 'Foto tirada: ' + slot.label + '.');
      }
      var li = el('li'), own = n === null ? slot.section.img : slot.section.imgs[n], tools = el('div', 'sp-chips');
      li.append(el('strong', '', slot.label));
      if (slot.photo) { var img = el('img'); img.src = slot.photo.src; img.alt = ''; li.prepend(img); }
      tools.append(picker('Escolher foto', async function (files) { put(await LKS.arquivo.photo(files[0], 2560)); return 'Foto trocada: ' + slot.label + '.' + small(); }, { name: 'Escolher foto para ' + slot.label }));
      if (own) tools.append(button('Tirar', function () { put(null); }));
      sent.forEach(function (photo) {
        var b = button('', function () { put(photo.src); }, 'sp-sent'), pic = el('img');
        b.setAttribute('aria-label', 'Usar ' + photo.name + ' em ' + slot.label);
        pic.src = photo.src;
        pic.alt = '';
        b.append(pic);
        tools.append(b);
      });
      li.append(tools);
      ul.append(li);
    });
    g.append(ul);
    body.append(g);
    var gallery = p.sections.findIndex(function (s) { return s.type === 'gallery'; });
    var more = group('Galeria', 'Escolha várias fotos de uma vez.');
    more.append(picker('Incluir fotos na galeria', async function (files) {
      var room = P.MAX.items - (gallery < 0 ? 0 : p.sections[gallery].items.length), list = [];
      if (room < 1) return 'A galeria já tem o máximo de ' + P.MAX.items + ' fotos.';
      if (gallery < 0 && p.sections.length >= P.MAX.sections) return 'O site já tem o máximo de seções. Exclua uma para criar a galeria.';
      for (var i = 0; i < Math.min(files.length, room); i++) list.push(await LKS.arquivo.photo(files[i], 2560));
      change(function (q) {
        var s = q.sections[gallery];
        if (!s) { s = P.newSection('gallery'); q.sections.splice(Math.max(1, q.sections.length - 1), 0, s); }
        var size = s.items.length;
        P.reorderItems(s, s.items.map(function (_, i) { return i; }).concat(list.map(function () { return -1; })));
        list.forEach(function (src, i) { s.imgs[size + i] = src; });
      });
      return list.length + (list.length === 1 ? ' foto incluída na galeria.' : ' fotos incluídas na galeria.') + (files.length > room ? ' As outras não couberam.' : '');
    }, { multiple: true }));
    body.append(more);
  }

  /* ---------- Contato ---------- */
  function drawContato(p) {
    var g = group('Contatos', 'Aparecem na seção Contato, no rodapé e no botão principal.'), social = group('Redes sociais', 'Escreva o nome do perfil ou cole o link.');
    [['whatsapp', 'WhatsApp com DDD', 'tel', 'Confira o número: DDD e telefone, só com números.'], ['phone', 'Telefone com DDD', 'tel', 'Confira o número: DDD e telefone.'], ['email', 'E-mail', 'email', 'Confira o e-mail, como nome@exemplo.com.'],
      ['address', 'Endereço', 'text', ''], ['hours', 'Horário de atendimento', 'text', ''],
      ['instagram', 'Instagram', 'text', 'Confira o nome do perfil, como @meunegocio.'], ['facebook', 'Facebook', 'text', 'Confira o link do perfil, como facebook.com/meunegocio.'], ['tiktok', 'TikTok', 'text', 'Confira o nome do perfil, como @meunegocio.'], ['youtube', 'YouTube', 'text', 'Confira o nome do canal, como @meunegocio.']].forEach(function (f) {
      (['instagram', 'facebook', 'tiktok', 'youtube'].indexOf(f[0]) < 0 ? g : social).append(field(f[1], p.contact[f[0]], function (v) {
        var one = {};
        one[f[0]] = v;
        var ok = P.cleanContact(one)[f[0]];
        if (v && !ok) return f[3];
        change(function (q) { if (ok) q.contact[f[0]] = ok; else delete q.contact[f[0]]; }, true);
      }, { type: f[2], max: 160 }));
    });
    var float = el('label', 'sp-check'), box = el('input');
    box.type = 'checkbox';
    box.checked = p.float;
    box.addEventListener('change', function () {
      change(function (q) { q.float = box.checked; }, true);
      note(box.checked && !site().contact.whatsapp ? 'O botão aparece quando houver um WhatsApp cadastrado.' : '');
    });
    float.append(box, 'Botão de WhatsApp sempre visível');
    g.append(float);

    var title = group('Nome do site', 'Aparece no topo, no rodapé e na aba do navegador. ' + LKS.edicoes.text());
    title.append(field('Nome', p.title, function (v) {
      if (!v) return 'Escreva o nome do site.';
      if (v === site().title || !LKS.edicoes.spend()) return;
      change(function (q) { q.title = v; }, true);
      note('Nome alterado. ' + LKS.edicoes.text());
    }, { max: 100 }));

    var brand = group('Logotipo', 'Aparece no lugar do nome. PNG com fundo transparente fica melhor.'), row = el('div', 'sp-chips');
    if (p.logo) { var img = el('img', 'sp-logo'); img.src = p.logo; img.alt = 'Seu logotipo'; brand.append(img); }
    row.append(picker(p.logo ? 'Trocar logotipo' : 'Escolher logotipo', async function (files) {
      var src = await LKS.arquivo.photo(files[0], 480, true);
      change(function (q) { q.logo = src; });
      return 'Logotipo aplicado.';
    }));
    if (p.logo) row.append(button('Tirar', function () { change(function (q) { q.logo = null; }); note('O nome voltou ao topo do site.'); }));
    brand.append(row);

    var cta = group('Botão principal', 'Sem link, ele abre o WhatsApp ou leva até a seção de contato.');
    cta.append(field('Texto do botão', p.cta.label, function (v) { change(function (q) { q.cta.label = v; }, true); }, { max: 40, hint: 'Chamar no WhatsApp' }),
      field('Link (opcional)', p.cta.link, function (v) {
        if (v && !/^https?:\/\//i.test(v)) v = 'https://' + v;
        v = v.replace(/^http:/i, 'https:');
        if (v && !/^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/.test(v)) return 'Confira o link, como https://meulink.com.br.';
        change(function (q) { q.cta.link = v; }, true);
      }, { max: 300 }),
      field('Frase do rodapé (opcional)', p.note, function (v) { change(function (q) { q.note = v; }, true); }, { max: 200, hint: 'CNPJ, aviso ou assinatura' }));
    var top = group('Aviso no topo', 'Uma faixa acima do menu, para promoção, feriado ou entrega. Vazio, ela não aparece.');
    top.append(field('Aviso (até 120 letras)', p.notice, function (v) { change(function (q) { q.notice = v; }, true); }, { max: 120, hint: 'Aberto no feriado, das 8h às 13h' }),
      field('Link do aviso (opcional)', p.noticeLink, function (v) {
        if (v && !/^https?:\/\//i.test(v)) v = 'https://' + v;
        v = v.replace(/^http:/i, 'https:');
        if (v && !/^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/.test(v)) return 'Confira o link, como https://meulink.com.br.';
        change(function (q) { q.noticeLink = v; }, true);
      }, { max: 300 }));
    body.append(g, social, title, top, brand, cta);
  }

  /* ---------- Google ---------- */
  function drawGoogle(p) {
    var g = group('Como aparece na busca', 'O Google decide o texto final, mas costuma usar estes.'), card = el('div', 'sp-google'), icon = el('img');
    var name = el('strong'), text = el('p');
    icon.alt = '';
    function paint() { var q = site(); icon.src = LKS.arquivo.icon(q); name.textContent = P.seoTitle(q); text.textContent = P.seoDescription(q); }
    card.append(icon, name, text);
    paint();
    g.append(card,
      field('Título (até 70 letras)', p.seo.title, function (v) { change(function (q) { q.seo.title = v; }, true); paint(); }, { max: 70, hint: P.seoTitle(p) }),
      field('Descrição (até 170 letras)', p.seo.description, function (v) { change(function (q) { q.seo.description = v; }, true); paint(); }, { type: 'area', max: 170, hint: P.seoDescription(p) }));
    var fav = group('Ícone da aba', 'A figura pequena que aparece no navegador. Sem imagem, usamos a inicial do nome com as suas cores.'), row = el('div', 'sp-chips');
    row.append(picker('Escolher ícone', async function (files) {
      var src = await LKS.arquivo.photo(files[0], 192, true);
      change(function (q) { q.icon = src; });
      return 'Ícone aplicado.';
    }));
    if (p.icon) row.append(button('Tirar', function () { change(function (q) { q.icon = null; }); }));
    fav.append(row);
    body.append(g, fav);
  }

  /* ---------- Painel ---------- */
  var DRAW = { estilo: drawEstilo, cores: drawCores, detalhes: drawDetalhes, secoes: drawSecoes, fotos: drawFotos, contato: drawContato, google: drawGoogle };
  function draw() {
    var p = site(), top = body.scrollTop, had = document.activeElement, key = body.contains(had) && had.dataset.k;
    if (!p) return close();
    tabs.querySelectorAll('button').forEach(function (b) {
      var on = b.dataset.tab === tab;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    body.setAttribute('aria-labelledby', 'sp-tab-' + tab);
    body.replaceChildren();
    DRAW[tab](p);
    body.scrollTop = top;
    var again = key && Array.prototype.find.call(body.querySelectorAll('[data-k]'), function (n) { return n.dataset.k === key; });
    if (again) again.focus({ preventScroll: true });
  }
  function open(name) {
    if (!site()) return;
    if (panel.hidden) opener = document.activeElement;
    tab = name || tab;
    editor = null;
    note('');
    panel.hidden = false;
    studio.classList.add('panel-open');
    seen = site();
    draw();
    body.scrollTop = 0;
    var on = tabs.querySelector('[aria-selected="true"]');
    on.focus({ preventScroll: true });
    on.scrollIntoView({ block: 'nearest', inline: 'center' });
    document.dispatchEvent(new CustomEvent('lks:painel'));
  }
  function close() {
    if (panel.hidden) return;
    var had = panel.contains(document.activeElement);
    panel.hidden = true;
    body.replaceChildren();
    studio.classList.remove('panel-open');
    if (had && opener && opener.isConnected) opener.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('lks:painel'));
  }
  Object.keys(TABS).forEach(function (k) {
    var b = button(TABS[k], function () { tab = k; editor = null; note(''); draw(); body.scrollTop = 0; });
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', 'st-panel-body');
    b.id = 'sp-tab-' + k;
    b.dataset.tab = k;
    tabs.append(b);
  });
  tabs.addEventListener('keydown', function (e) {
    var step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], all = Array.prototype.slice.call(tabs.children);
    if (!step) return;
    e.preventDefault();
    var next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
    next.click();
    next.focus();
  });
  document.getElementById('st-panel-close').addEventListener('click', close);
  document.addEventListener('lks:projeto', function () {
    if (panel.hidden) return;
    var p = site();
    if (!p) return close();
    if (quiet || p === seen) { seen = p; return; }
    seen = p;
    draw();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open]')) close();
  });

  /* ---------- Estilo escolhido antes de criar ---------- */
  function choose() {
    var box = el('dialog', 'st-dialog'), head = el('div', 'st-dialog-head'), content = el('div', 'st-dialog-body');
    head.append(el('h2', '', 'Escolha um estilo'), T.iconButton('i-close', 'Fechar', function () { box.close(); }));
    content.append(el('p', 'st-small', 'A IA escreve o site e aplica o estilo escolhido. Depois você pode trocar.'));
    looks(content, null, '', function (l) { S.look(l.key); box.close(); document.getElementById('builder-prompt').focus(); });
    box.append(head, content);
    box.addEventListener('close', function () { box.remove(); });
    document.body.append(box);
    box.showModal();
  }
  LKS.painel = { open: open, close: close, choose: choose, isOpen: function () { return !panel.hidden; } };
})();
