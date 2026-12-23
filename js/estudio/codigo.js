/* Modo avançado: ver o código do site e, depois de liberar, mudar o CSS próprio e os dados do projeto.
   Nada entra sem passar pela mesma conferência do servidor, e a versão anterior fica sempre guardada. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, T = LKS.tela, S = LKS.estudio, el = T.el;
  if (!S) return;
  var VIEWS = { css: 'Seu CSS (editável)', dados: 'Dados do site (editável)', html: 'HTML da página', estilos: 'CSS completo', script: 'JavaScript' };
  var HELP = {
    css: 'Regras suas, aplicadas por cima do estilo do site. Exemplo: .site-hero h2{letter-spacing:.02em}. Vale @media com min-width ou max-width. Por segurança, não aceita arquivos de fora, @import nem position:fixed.',
    dados: 'Tudo o que o site tem, em JSON: textos, seções, páginas, cores e contatos. As suas fotos aparecem como foto-1, foto-2; mude a posição delas à vontade.',
    html: 'Só leitura. A LKS desenha esta página a partir dos dados do site.', estilos: 'Só leitura. É o arquivo de estilos que vai para o ar.', script: 'Só leitura. Cuida do menu, das páginas e do formulário.'
  };
  /* As fotos do aparelho são textos enormes: no editor viram apelidos curtos. */
  function hide(project) {
    var photos = [], names = new Map();
    var data = P.mapPhotos(project, function (v) { if (!names.has(v)) { photos.push(v); names.set(v, 'foto-' + photos.length); } return names.get(v); });
    return { text: JSON.stringify(data, null, 2), photos: photos };
  }
  function show(value, photos) {
    if (Array.isArray(value)) return value.map(function (v) { return show(v, photos); });
    if (value && typeof value === 'object') { var out = {}; Object.keys(value).forEach(function (k) { out[k] = show(value[k], photos); }); return out; }
    var m = typeof value === 'string' && /^foto-(\d+)$/.exec(value);
    return m && photos[m[1] - 1] ? photos[m[1] - 1] : value;
  }
  function readData(text, photos) {
    var raw;
    try { raw = JSON.parse(text); } catch (e) {
      var at = /position (\d+)/.exec(e.message), line = at ? text.slice(0, Number(at[1])).split('\n').length : 0;
      throw new Error('O JSON tem um erro' + (line ? ' perto da linha ' + line : '') + '. Confira vírgulas, aspas e chaves. Nada foi mudado.');
    }
    if (raw && raw.css) { var css = P.readCss(raw.css); if (css.error) throw new Error('No campo css, ' + css.error + '. Nada foi mudado.'); }
    var project = P.clean(show(raw, photos));
    if (!project) throw new Error('Faltam partes obrigatórias: title, design com as cores e pelo menos uma seção. Nada foi mudado.');
    return project;
  }

  function open() {
    var box = el('dialog', 'st-dialog st-code'), head = el('div', 'st-dialog-head'), body = el('div', 'st-dialog-body'), pick = el('select'), label = el('label', '', 'O que ver'), help = el('p', 'st-small'), area = el('textarea'), say = el('p', 'pb-say'), row = el('div', 'st-code-tools');
    var free = false, view = 'css', photos = [], source = null, first = '';
    pick.id = label.htmlFor = 'code-view';
    Object.keys(VIEWS).forEach(function (k) { pick.add(new Option(VIEWS[k], k)); });
    area.spellcheck = false; area.setAttribute('autocapitalize', 'none'); area.autocomplete = 'off'; area.rows = 16;
    say.setAttribute('role', 'status');
    head.append(el('h2', '', 'Modo avançado'), T.iconButton('i-close', 'Fechar', function () { leave(function () { box.close(); }); }));
    var unlock = T.button('Liberar edição', async function () {
      if (!(await T.ask('Liberar a edição do código? Um erro aqui pode bagunçar o visual. A LKS confere antes de aplicar, guarda a versão atual e deixa desfazer.', 'Liberar'))) return;
      free = true; say.textContent = 'Edição liberada até você fechar esta janela.'; tools(); area.focus();
    }, 'btn btn-ghost');
    var apply = T.button('Aplicar no site', run, 'btn btn-primary');
    var copy = T.button('Copiar', function () { navigator.clipboard.writeText(area.value).then(function () { say.textContent = 'Copiado.'; }, function () { say.textContent = 'Não foi possível copiar.'; }); }, 'btn btn-ghost');
    row.append(apply, unlock, copy);
    function editable() { return view === 'css' || view === 'dados'; }
    function tools() { area.readOnly = !(free && editable()); unlock.hidden = free || !editable(); apply.hidden = !free || !editable(); }
    function changed() { return free && editable() && area.value !== first; }
    async function leave(next) { if (!changed() || await T.ask('Sair sem aplicar o que você mudou no código?', 'Sair')) next(); }
    async function draw() {
      var project = S.project();
      help.textContent = HELP[view];
      area.setAttribute('aria-label', VIEWS[view]);
      if (view === 'css') area.value = project.css || '';
      else if (view === 'dados') { var d = hide(project); photos = d.photos; area.value = d.text; }
      else {
        area.value = 'Carregando...';
        try { source = source || await LKS.arquivo.source(project); area.value = source[view]; } catch (e) { area.value = ''; say.textContent = 'Não foi possível carregar o código agora. Verifique sua internet.'; }
      }
      first = area.value;
      tools();
    }
    function run() {
      var before = S.project(), next;
      try {
        if (view === 'css') {
          var css = P.readCss(area.value);
          if (css.error) throw new Error('Não apliquei: ' + css.error + '.');
          next = P.clean(Object.assign(P.copy(before), { css: area.value }));
        } else next = readData(area.value, photos);
      } catch (e) { say.textContent = e.message; return; }
      if (JSON.stringify(next) === JSON.stringify(before)) { say.textContent = 'Nada mudou.'; return; }
      if (!LKS.edicoes.spend()) { box.close(); return; } /* sem saldo, a tela já explica o que fazer */
      S.keep('Antes de mudar o código');
      S.change(function () { return next; });
      source = null;
      draw();
      say.textContent = 'Aplicado. Veja o site na prévia. A versão anterior está em Versões do site.';
    }
    pick.addEventListener('change', function () { var to = pick.value; pick.value = view; leave(function () { view = pick.value = to; say.textContent = ''; draw(); }); });
    body.append(label, pick, help, area, say, row);
    box.append(head, body);
    box.addEventListener('cancel', function (e) { if (changed()) { e.preventDefault(); leave(function () { box.close(); }); } });
    box.addEventListener('close', function () { box.remove(); });
    document.body.append(box);
    box.showModal();
    draw();
  }

  /* O CSS do cliente entra na prévia por aqui: a política de segurança da LKS não aceita estilos escritos na página. */
  var sheet = null;
  LKS.site.onCss = function (css) {
    try {
      if (!sheet) { if (!css) return; sheet = new CSSStyleSheet(); document.adoptedStyleSheets = document.adoptedStyleSheets.concat(sheet); }
      sheet.replaceSync(P.compileCss(css, '.site.is-main'));
    } catch (e) { /* navegador antigo: a prévia fica sem o CSS próprio, mas o site publicado tem */ }
  };
  LKS.codigo = { open: open };
})();
