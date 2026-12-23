/* Minha conta > Projetos: os projetos salvos na conta, com busca, filtro, versões, cópia, exclusão e recuperação. */
(function () {
  'use strict';
  var LKS = window.LKS, N = LKS.nuvem, box = document.getElementById('pl-projetos');
  if (!N || !box) return;
  var T = LKS.tela, el = T.el, S = LKS.estudio, all = [], busy = false, fetching = null;

  var search = el('input'), filter = el('select'), list = el('ul', 'pl-list'), say = el('p', 'pl-say'), tools = el('div', 'pl-tools'), here = el('div');
  var FILTERS = {
    todos: ['Todos', function (p) { return !p.deleted_at; }],
    ar: ['No ar', function (p) { return !p.deleted_at && p.site.live_version !== null && p.site.status !== 'suspenso'; }],
    fora: ['Não publicados', function (p) { return !p.deleted_at && p.site.live_version === null; }],
    andamento: ['Em andamento', function (p) { return !p.deleted_at && ['aguardando_processamento', 'preparando', 'publicando', 'verificando'].indexOf(p.site.status) >= 0; }],
    pagar: ['Aguardando pagamento', function (p) { return !p.deleted_at && p.site.status === 'aguardando_pagamento'; }],
    falha: ['Com falha', function (p) { return !p.deleted_at && p.site.status === 'falha'; }],
    suspenso: ['Suspensos', function (p) { return !p.deleted_at && p.site.status === 'suspenso'; }],
    excluidos: ['Excluídos', function (p) { return Boolean(p.deleted_at); }]
  };
  function field(id, label, input) { var row = el('div'), name = el('label', '', label); name.htmlFor = input.id = id; row.append(name, input); return row; }
  search.type = 'search';
  search.maxLength = 100;
  Object.keys(FILTERS).forEach(function (k) { var o = el('option', '', FILTERS[k][0]); o.value = k; filter.append(o); });
  tools.append(field('pl-busca', 'Pesquisar', search), field('pl-filtro', 'Situação', filter));
  say.setAttribute('role', 'status');
  box.append(tools, say, list, here);

  var plain = function (t) { return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  var when = function (t) { return new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };

  /* Uma ação por vez, com aviso do que está acontecendo */
  async function run(waiting, work, done) {
    if (busy) return;
    busy = true;
    say.textContent = waiting;
    box.setAttribute('aria-busy', 'true');
    try { await fetching; await work(); say.textContent = done || ''; } catch (e) { say.textContent = e.message; }
    box.removeAttribute('aria-busy');
    busy = false;
  }
  async function load() { all = (await N.api('GET', 'projetos', { acao: 'listar' })).projects; draw(); }
  function act(waiting, data, done) { return run(waiting, async function () { await N.api('POST', 'projetos', data); await load(); }, done); }

  function rename(p, title) {
    var input = el('input', 'pl-name'), closed = false;
    input.value = p.title;
    input.maxLength = 100;
    input.setAttribute('aria-label', 'Novo nome do projeto');
    title.replaceWith(input);
    input.focus();
    input.select();
    function finish(keep) {
      if (closed) return;
      closed = true;
      var name = input.value.trim();
      input.replaceWith(title);
      if (keep && name && name !== p.title) act('Renomeando...', { acao: 'renomear', id: p.id, name: name }, 'Projeto renomeado.');
    }
    input.addEventListener('blur', function () { finish(true); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
  }
  async function versions(p) {
    var data;
    await run('Buscando as versões...', async function () { data = await N.api('GET', 'projetos', { acao: 'versoes', id: p.id }); });
    if (!data) return;
    var dialog = el('dialog', 'st-dialog'), head = el('div', 'st-dialog-head'), body = el('div', 'st-dialog-body'), ul = el('ul', 'pl-versions'), note = el('p', 'sp-error');
    head.append(el('h2', '', 'Versões de ' + p.title), T.iconButton('i-close', 'Fechar', function () { dialog.close(); }));
    data.versions.forEach(function (v) {
      var li = el('li'), info = el('div'), marks = [];
      if (v.version_number === p.current_version) marks.push('atual');
      if (v.version_number === p.site.live_version) marks.push('no ar');
      info.append(el('strong', '', 'Versão ' + v.version_number + (marks.length ? ' (' + marks.join(', ') + ')' : '')), el('span', '', when(v.created_at) + (v.label ? ' · ' + v.label : '')));
      var see = T.button('Ver', async function () {
        see.disabled = true;
        try {
          var got = await N.api('GET', 'projetos', { acao: 'versao', id: p.id, numero: v.version_number });
          see.replaceWith(T.thumb(function () { return LKS.projeto.mapPhotos(got.project, function () { return null; }); }));
        } catch (e) { note.textContent = e.message; see.disabled = false; }
      }, 'btn btn-ghost');
      li.append(info, see);
      if (v.version_number !== p.current_version) li.append(T.button('Comparar com a atual', async function (e) {
        var b = e.currentTarget;
        b.disabled = true;
        try { b.replaceWith(await N.changes(p.id, v.version_number, p.current_version)); note.textContent = ''; } catch (error) { note.textContent = error.message; b.disabled = false; }
      }, 'btn btn-ghost'));
      if (v.version_number !== p.current_version) li.append(T.button('Voltar para esta', function () {
        dialog.close();
        run('Recuperando a versão...', async function () {
          await N.api('POST', 'projetos', { acao: 'voltar', id: p.id, numero: v.version_number });
          if (S.chats().some(function (c) { return c.cloud && c.cloud.id === p.id; })) await N.open(p.id);
          await load();
        }, 'Versão ' + v.version_number + ' recuperada. A anterior continua guardada.');
      }, 'btn btn-ghost'));
      ul.append(li);
    });
    note.setAttribute('role', 'alert');
    body.append(el('p', 'st-small', 'A conta guarda as 50 últimas versões. Voltar não muda o site que está no ar até você publicar.'), note, ul);
    dialog.append(head, body);
    dialog.addEventListener('close', function () { dialog.remove(); });
    document.body.append(dialog);
    dialog.showModal();
  }

  function card(p) {
    var li = el('li', 'pl-card'), head = el('div', 'pl-head'), title = el('h3', '', p.title), row = el('div', 'pl-actions'), live = p.site.live_version !== null;
    head.append(title, el('span', 'pl-badge is-' + (p.deleted_at ? 'excluido' : p.site.status), p.deleted_at ? 'Excluído' : N.STATUS[p.site.status]));
    li.append(head);
    if (p.business_name && p.business_name !== p.title) li.append(el('p', '', 'Nome comercial: ' + p.business_name));
    li.append(el('p', '', 'Versão ' + p.current_version + '. Atualizado em ' + when(p.updated_at) + '. Criado em ' + new Date(p.created_at).toLocaleDateString('pt-BR') + '.'));
    function add(label, work) { row.append(T.button(label, work, 'lks-link')); }
    if (p.deleted_at) {
      var days = Math.max(0, Math.ceil(30 - (Date.now() - Date.parse(p.deleted_at)) / 864e5));
      li.append(el('p', '', 'Será apagado de vez em ' + days + (days === 1 ? ' dia.' : ' dias.')));
      add('Recuperar', function () { act('Recuperando...', { acao: 'recuperar', id: p.id }, 'Projeto recuperado. Se ele estava no ar, publique de novo.'); });
    } else {
      add('Abrir', function () { run('Abrindo o projeto...', function () { return N.open(p.id); }); });
      add('Renomear', function () { rename(p, title); });
      add('Duplicar', function () { act('Duplicando o projeto e as fotos...', { acao: 'duplicar', id: p.id }, 'Projeto duplicado. O original não muda.'); });
      add('Versões', function () { versions(p); });
      add('Excluir', async function () {
        if (!(await T.ask('Excluir "' + p.title + '"?' + (live ? ' O site sai do ar na hora e a renovação automática, se estiver ligada, é cancelada.' : '') + ' Você pode recuperar o projeto em até 30 dias.', 'Excluir'))) return;
        act('Excluindo...', { acao: 'excluir', id: p.id }, 'Projeto excluído. Para recuperar, escolha "Excluídos" em Situação.');
      });
    }
    li.append(row);
    if (LKS.lojista && !p.deleted_at) row.prepend(T.button('Loja', function () { LKS.lojista.open(p.id); }, 'lks-link'));
    if (LKS.publicar && !p.deleted_at) row.prepend(T.button('Publicação', function () { LKS.publicar.open(p.id); }, 'lks-link'));
    return li;
  }
  function draw() {
    var words = plain(search.value).split(/\s+/).filter(Boolean), kept = all.filter(FILTERS[filter.value][1]).filter(function (p) {
      var text = plain(p.title + ' ' + p.business_name + ' ' + (p.site.slug || ''));
      return words.every(function (w) { return text.indexOf(w) >= 0; });
    });
    list.replaceChildren.apply(list, kept.map(card));
    if (!kept.length) list.append(el('li', 'pl-none', all.length ? 'Nenhum projeto com essa busca.' : 'Nenhum projeto salvo na conta ainda.'));
    var local = S.chats().filter(function (c) { return c.project && !c.cloud; });
    here.replaceChildren();
    if (!local.length) return;
    var ul = el('ul', 'pl-list');
    local.forEach(function (c) {
      var li = el('li', 'pl-card'), row = el('div', 'pl-actions');
      row.append(T.button('Salvar na conta', function () { run('Salvando na conta...', async function () { await N.save(c); await load(); }, 'Projeto salvo na conta.'); }, 'lks-link'));
      li.append(el('h3', '', c.title), row);
      ul.append(li);
    });
    here.append(el('h3', 'pl-sub', 'Só neste aparelho'), ul);
  }
  search.addEventListener('input', draw);
  filter.addEventListener('change', draw);

  async function refresh() {
    var user = (await N.setup()).enabled && await N.me().catch(function () { return null; });
    box.hidden = !user;
    document.getElementById('acc-local').hidden = Boolean(user);
    if (!user || busy) return;
    /* a busca não bloqueia os botões: quem tocar em um deles espera por ela e segue */
    say.textContent = 'Buscando seus projetos...';
    var now = fetching = load().then(function () { return ''; }, function (e) { return e.message; });
    var text = await now;
    if (fetching === now) fetching = null;
    if (!busy) say.textContent = text;
  }
  document.addEventListener('lks:conta', refresh);
  document.addEventListener('lks:view', function (e) { if (e.detail.view === 'conta' && !box.hidden) refresh(); });
  LKS.projetosDaConta = refresh;
})();
