/* Painel da equipe. Tudo passa pela API, que confere se a pessoa está na equipe: esta tela sozinha não dá acesso a nada. */
(function () {
  'use strict';
  var T = window.LKS.tela, el = T.el, auth = window.LKSAuth, $ = function (id) { return document.getElementById(id); };
  var body = $('ad-body'), say = $('ad-say'), nav = $('ad-nav'), login = $('ad-login'), out = $('ad-out'), turn = 0;
  var STATUS = { nao_publicado: 'Não publicado', aguardando_pagamento: 'Aguardando pagamento', pago: 'Pago', aguardando_processamento: 'Aguardando processamento', preparando: 'Preparando', publicando: 'Publicando', verificando: 'Verificando', publicado: 'Publicado', falha: 'Falha', suspenso: 'Suspenso', despublicado: 'Despublicado',
    na_fila: 'Na fila', publicada: 'Publicada', falhou: 'Falhou', cancelada: 'Cancelada', aprovado: 'Aprovado', pendente: 'Pendente', recusado: 'Recusado', cancelado: 'Cancelado', expirado: 'Expirado', estornado: 'Estornado', contestado: 'Contestado',
    publicacao: 'Publicação', atualizacao: 'Atualização', recuperacao: 'Recuperação', dominio: 'Domínio', endereco: 'Endereço', versao: 'Versão', credit_card: 'Cartão', debit_card: 'Cartão de débito', account_money: 'Saldo Mercado Pago', reembolso_parcial: 'Reembolso parcial', sem_projeto: 'Projeto apagado', duplicado: 'Pago em duplicidade',
    publicacao_pedida: 'Publicação pedida', publicacao_automatica: 'Publicação automática', projeto_excluido: 'Projeto excluído', dominio_pedido: 'Domínio pedido', dominio_verificado: 'Domínio verificado', dominio_ativo: 'Domínio ativo', dominio_removido: 'Domínio removido', mensalidade: 'Mensalidade vencida', aguardando_dns: 'Aguardando DNS', emitindo_certificado: 'Emitindo certificado', ativo: 'Ativo' };
  var SECTIONS = { resumo: 'Resumo', projetos: 'Projetos', clientes: 'Clientes', pagamentos: 'Pagamentos', publicacoes: 'Publicações', dominios: 'Domínios', eventos: 'Eventos' };
  var FILTERS = { projetos: { '': 'Todos', no_ar: 'No ar', fora: 'Fora do ar', pagamento: 'Aguardando pagamento', vencidos: 'Vencidos', falha: 'Com falha', suspensos: 'Suspensos', registrar: 'Domínio para registrar', excluidos: 'Excluídos' },
    pagamentos: { '': 'Todos', aprovado: 'Aprovados', pendente: 'Pendentes', recusado: 'Recusados', estornado: 'Estornados', contestado: 'Contestados' }, publicacoes: { '': 'Todas', falhou: 'Falharam', na_fila: 'Na fila', publicada: 'Publicadas' } };

  var name = function (v) { return STATUS[v] || String(v || '').replace(/_/g, ' ').replace(/^[a-z]/, function (c) { return c.toUpperCase(); }); };
  var money = function (cents) { return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); };
  var dollars = function (v) { return 'US$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }); };
  var number = function (v) { return Number(v).toLocaleString('pt-BR'); };
  var size = function (b) { return b < 1e6 ? number(Math.round(b / 1e3)) + ' KB' : b < 1e9 ? (b / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB' : (b / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' GB'; };
  var when = function (v) { return v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''; };
  var day = function (v) { return v ? new Date(v).toLocaleDateString('pt-BR') : ''; };
  var badge = function (v) { return el('span', 'pl-badge is-' + ({ publicada: 'publicado', ativo: 'publicado', aprovado: 'publicado', falhou: 'falha', contestado: 'falha' }[v] || v), name(v)); };
  function tell(text, bad) { say.textContent = text || ''; say.classList.toggle('is-bad', Boolean(bad)); }

  async function api(method, data) {
    var session = await auth.getSession(), get = method === 'GET', response;
    if (!session) { show(false); throw new Error('Entre com a sua conta da equipe.'); }
    try {
      response = await fetch('api/admin' + (get ? '?' + new URLSearchParams(data) : ''), { method: method, headers: Object.assign({ Authorization: 'Bearer ' + session.access_token }, get ? {} : { 'Content-Type': 'application/json' }), body: get ? undefined : JSON.stringify(data) });
    } catch (e) { throw new Error('Sem conexão. Verifique sua internet.'); }
    var answer = await response.json().catch(function () { return {}; });
    if (response.ok) return answer;
    if (response.status === 401) show(false);
    throw new Error((answer.error && answer.error.message) || 'Não foi possível concluir agora.');
  }

  /* ---------- Peças ---------- */
  function figures(pairs) {
    var list = el('dl', 'ad-figures');
    pairs.forEach(function (p) { var box = el('div'); box.append(el('dt', '', p[0]), el('dd', '', p[1])); list.append(box); });
    return list;
  }
  /* columns: [título, função que devolve texto ou elemento] */
  function table(rows, columns, empty) {
    if (!rows.length) return el('p', 'pl-none', empty);
    var t = el('table', 'ad-list'), head = el('tr'), thead = el('thead'), tbody = el('tbody');
    columns.forEach(function (c) { var th = el('th', '', c[0]); th.scope = 'col'; head.append(th); });
    rows.forEach(function (row) {
      var tr = el('tr');
      columns.forEach(function (c) { var td = el('td'), v = c[1](row); td.dataset.label = c[0]; if (v !== null && v !== undefined && v !== '') td.append(v); tr.append(td); });
      tbody.append(tr);
    });
    thead.append(head);
    t.append(thead, tbody);
    return t;
  }
  function open(id, label) { if (!id) return ''; var a = el('a', 'lks-link', label || 'Abrir projeto'); a.href = '#projeto/' + id; return a; }
  var projectOf = function (r) { return open(r.project_id, (r.lks_projects && r.lks_projects.title) || r.project_title || r.project_id && r.project_id.slice(0, 8)); };
  function link(url) { if (!url) return ''; var a = el('a', 'lks-link', url.replace(/^https?:\/\/|\/$/g, '')); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
  function reason(message, yes) {
    return new Promise(function (resolve) {
      var box = el('dialog', 'st-ask'), form = el('form'), label = el('label', '', 'Motivo (fica na auditoria)'), input = el('input'), row = el('div');
      input.id = label.htmlFor = 'ad-reason'; input.required = true; input.minLength = 3; input.maxLength = 200;
      var ok = el('button', 'btn btn-primary', yes);
      row.append(T.button('Cancelar', function () { box.close(); }, 'btn btn-ghost'), ok);
      form.append(el('p', '', message), label, input, row);
      form.addEventListener('submit', function (e) { e.preventDefault(); box.close(input.value.trim()); });
      box.append(form);
      box.addEventListener('close', function () { box.remove(); resolve(box.returnValue); });
      document.body.append(box);
      box.showModal();
      input.focus();
    });
  }
  var ORDER = [['Data', function (o) { return when(o.created_at); }], ['Valor', function (o) { return money(o.amount_cents) + (o.refunded_cents ? ' (devolvido ' + money(o.refunded_cents) + ')' : ''); }], ['Tipo', function (o) { return name(o.kind); }],
    ['Situação', function (o) { return badge(o.status); }], ['Meio', function (o) { return o.payment_method === 'bank_transfer' ? 'Pix' : name(o.payment_method); }], ['Nº no Mercado Pago', function (o) { return o.payment_id || ''; }], ['Pago até', function (o) { return day(o.period_to); }]];
  var DEPLOY = [['Data', function (d) { return when(d.created_at); }], ['Versão', function (d) { return String(d.version_number); }], ['Tipo', function (d) { return name(d.kind); }], ['Situação', function (d) { return badge(d.status); }],
    ['Tentativas', function (d) { return String(d.attempts); }], ['Erro', function (d) { return name(d.error_code); }], ['Tamanho', function (d) { return d.bytes ? size(d.bytes) : ''; }], ['Código', function (d) { return d.id.slice(0, 8); }]];
  var EVENT = [['Quando', function (e) { return when(e.at); }], ['Quem', function (e) { return name(e.actor_kind) + (e.actor_id ? ' ' + e.actor_id.slice(0, 8) : ''); }], ['Ação', function (e) { return name(e.action); }], ['Resultado', function (e) { return name(e.result); }],
    ['Detalhe', function (e) { return Object.keys(e.detail || {}).map(function (k) { return name(k) + ': ' + (typeof e.detail[k] === 'object' ? JSON.stringify(e.detail[k]) : e.detail[k]); }).join('; '); }]];

  /* ---------- Telas ---------- */
  function summary(d) {
    var m = d.medidos, e = d.estimados, off = [['pagamentos', 'Mercado Pago'], ['dominios', 'domínios próprios'], ['fila', 'fila automática']].filter(function (x) { return !d.configurado[x[0]]; }).map(function (x) { return x[1]; });
    var box = [el('h2', '', 'Resumo do mês')];
    if (off.length) box.push(el('p', 'ad-warn', 'Ainda não configurado: ' + off.join(', ') + '.'));
    box.push(el('h3', '', 'Medido pela LKS'), figures([['Recebido', money(m.recebido_centavos)], ['Sites no ar', number(m.no_ar)], ['Projetos', number(m.projetos)], ['Clientes com projeto', number(m.clientes)], ['Suspensos', number(m.suspensos)], ['Domínios próprios', number(m.dominios)],
      ['Acessos', number(m.acessos)], ['Transferência', size(m.bytes_transferidos)], ['Arquivos guardados', size(m.bytes_guardados)], ['Banco de dados', size(m.banco_bytes)], ['Publicações', number(m.publicacoes)], ['Falhas', number(m.falhas)], ['Chamadas de IA', number(m.ia_chamadas)], ['Tokens de IA', number(m.ia_tokens)]]));
    box.push(el('h3', '', 'Custo estimado'), table(e.servicos.concat([{ servico: 'Total estimado', usd: e.total_usd, nota: '' }]), [['Serviço', function (s) { return s.servico; }], ['Valor', function (s) { return dollars(s.usd); }], ['Como foi calculado', function (s) { return s.nota; }]], ''),
      el('p', 'ad-note', 'Taxa de pagamento estimada: ' + money(e.taxa_pagamento_centavos) + '. ' + e.nota_taxa), el('p', 'ad-note', 'Fora desta conta: ' + d.fora_da_medicao.join(' ') + ' A fatura de cada provedor é a palavra final.'));
    box.push(el('h3', '', 'Pagamentos para conferir à mão'), table(d.pagamentos_para_conferir, [['Data', function (p) { return when(p.created_at); }], ['Motivo', function (p) { return name(p.outcome); }], ['Valor', function (p) { return money(p.amount_cents || 0); }], ['Nº no Mercado Pago', function (p) { return p.payment_id; }]], 'Nada para conferir.'));
    box.push(el('h3', '', 'Falhas recentes de publicação'), table(d.falhas_recentes, [['Data', function (f) { return when(f.created_at); }], ['Erro', function (f) { return name(f.error_code); }], ['Projeto', function (f) { return open(f.project_id); }]], 'Nenhuma falha.'));
    box.push(el('h3', '', 'Sites com consumo alto no mês'), table(d.acima_do_limite, [['Projeto', function (s) { return open(s.id, s.title); }], ['Acessos', function (s) { return number(s.acessos); }], ['Transferência', function (s) { return size(s.bytes); }]], 'Nenhum site acima de ' + number(d.limites.acessos) + ' acessos ou ' + size(d.limites.bytes) + '.'));
    return box;
  }
  var LISTS = {
    projetos: ['projetos', [['Projeto', function (p) { return open(p.id, p.title); }], ['Cliente', function (p) { return p.email; }], ['Situação', function (p) { return badge(p.status); }], ['Endereço', function (p) { return [p.slug, p.domains].filter(Boolean).join(', '); }], ['Plano', function (p) { return p.plan ? name(p.plan) + (p.paid_until ? ' até ' + day(p.paid_until) : '') : ''; }], ['Alterado', function (p) { return when(p.updated_at); }]]],
    clientes: ['clientes', [['E-mail', function (c) { return c.email; }], ['Projetos', function (c) { var a = el('a', 'lks-link', String(c.projetos)); a.href = '#projetos?busca=' + encodeURIComponent(c.email); return a; }], ['No ar', function (c) { return String(c.no_ar); }], ['Pago', function (c) { return money(c.pago_centavos); }], ['Cadastro', function (c) { return day(c.created_at); }], ['Último acesso', function (c) { return when(c.last_sign_in_at); }]]],
    pagamentos: ['pedidos', [['Projeto', projectOf]].concat(ORDER)],
    publicacoes: ['publicacoes', [['Projeto', projectOf]].concat(DEPLOY)],
    dominios: ['dominios', [['Domínio', function (d) { return d.host; }], ['Projeto', projectOf], ['Situação', function (d) { return badge(d.status); }], ['Registro pela LKS', function (d) { return d.needs_registration ? 'Pedido' : ''; }], ['Aviso', function (d) { return name(d.error_code); }], ['Pedido em', function (d) { return when(d.created_at); }]]],
    eventos: ['eventos', [['Projeto', function (e) { return open(e.project_id, e.project_id && e.project_id.slice(0, 8)); }]].concat(EVENT)]
  };
  function list(kind, d, query) {
    var spec = LISTS[kind], rows = d[spec[0]], page = Number(query.get('pagina')) || 0, box = [el('h2', '', SECTIONS[kind] + (d.total === undefined ? '' : ' (' + number(d.total) + ')'))];
    var go = function (change) { var q = new URLSearchParams(query); Object.keys(change).forEach(function (k) { if (change[k]) q.set(k, change[k]); else q.delete(k); }); location.hash = kind + (q.size ? '?' + q : ''); };
    var searchable = kind === 'projetos' || kind === 'clientes', options = FILTERS[kind], key = kind === 'projetos' ? 'filtro' : 'situacao';
    if (searchable || options) {
      var form = el('form', 'ad-tools'), search = el('input'), pick = el('select');
      if (searchable) { var a = el('div'), la = el('label', '', kind === 'projetos' ? 'Buscar por nome, e-mail, endereço ou código' : 'Buscar por e-mail'); search.type = 'search'; search.id = la.htmlFor = 'ad-search'; search.maxLength = 100; search.value = query.get('busca') || ''; a.append(la, search); form.append(a); }
      if (options) { var b = el('div'), lb = el('label', '', 'Mostrar'); pick.id = lb.htmlFor = 'ad-filter'; Object.keys(options).forEach(function (k) { pick.add(new Option(options[k], k)); }); pick.value = query.get(key) || ''; b.append(lb, pick); form.append(b); }
      var apply = function () { var c = { pagina: '' }; if (searchable) c.busca = search.value.trim(); if (options) c[key] = pick.value; go(c); };
      pick.addEventListener('change', apply);
      if (searchable) form.append(el('button', 'btn btn-ghost', 'Buscar'));
      form.addEventListener('submit', function (e) { e.preventDefault(); apply(); });
      box.push(form);
    }
    box.push(table(rows, spec[1], 'Nada encontrado.'));
    var more = d.total === undefined ? rows.length === d.por_pagina : (page + 1) * d.por_pagina < d.total;
    if (page || more) {
      var pages = el('div', 'ad-pages');
      if (page) pages.append(T.button('Anterior', function () { go({ pagina: page - 1 ? String(page - 1) : '' }); }, 'btn btn-ghost'));
      pages.append(el('span', '', 'Página ' + (page + 1)));
      if (more) pages.append(T.button('Próxima', function () { go({ pagina: String(page + 1) }); }, 'btn btn-ghost'));
      box.push(pages);
    }
    return box;
  }
  function project(d) {
    var p = d.projeto, s = d.site, id = p.id, box = [], head = el('div', 'pl-head'), actions = el('div', 'ad-actions');
    head.append(el('h2', '', p.title), badge(s.status));
    box.push(head);
    if (p.deleted_at) box.push(el('p', 'ad-warn', 'O cliente excluiu este projeto em ' + when(p.deleted_at) + '.'));
    if (s.suspended_reason) box.push(el('p', 'ad-warn', 'Motivo da suspensão: ' + name(s.suspended_reason) + '.'));
    box.push(figures([['Cliente', d.email || 'Conta apagada'], ['Plano', s.plan ? name(s.plan) : 'Nenhum'], ['Pago até', day(s.paid_until) || 'Sem pagamento'], ['Versão atual', String(p.current_version)], ['Versão no ar', s.live_version ? String(s.live_version) : 'Nenhuma'],
      ['Acessos em 30 dias', number(d.consumo.acessos)], ['Transferência em 30 dias', size(d.consumo.bytes)], ['Fotos guardadas', size(d.fotos_bytes)]]));
    if (d.url) { var where = el('p'); where.append('Endereço: ', link(d.url)); box.push(where); }
    box.push(el('p', 'ad-note', 'Código do projeto: ' + id));
    async function act(acao, extra, done) {
      actions.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      tell('Aguarde...');
      try { render(project(await api('POST', Object.assign({ acao: acao, id: id }, extra)))); tell(done); } catch (e) { tell(e.message, true); actions.querySelectorAll('button').forEach(function (b) { b.disabled = false; }); }
    }
    if (!p.deleted_at) {
      if (s.status === 'suspenso') actions.append(T.button('Reativar', function () { act('reativar', {}, 'Site reativado.'); }, 'btn btn-primary'));
      else {
        actions.append(T.button('Tentar publicar de novo', async function () { if (await T.ask('Publicar a versão atual de "' + p.title + '"?', 'Publicar')) act('tentar_de_novo', {}, 'Publicação na fila.'); }, 'btn btn-ghost'));
        actions.append(T.button('Suspender', async function () { var why = await reason('O site mostra um aviso de indisponível e o cliente não consegue publicar até você reativar. Nada é apagado.', 'Suspender'); if (why) act('suspender', { motivo: why }, 'Site suspenso.'); }, 'btn btn-ghost'));
        if (s.live_version) actions.append(T.button('Tirar do ar', async function () { var why = await reason('O endereço deixa de abrir. O cliente pode publicar de novo quando quiser.', 'Tirar do ar'); if (why) act('despublicar', { motivo: why }, 'Site fora do ar.'); }, 'btn btn-ghost'));
      }
      actions.append(T.button('Conferir pagamento', function () { act('conferir_pagamento', {}, 'Pagamento conferido no Mercado Pago.'); }, 'btn btn-ghost'));
      box.push(actions);
    }
    box.push(el('h3', '', 'Publicações'), table(d.publicacoes, DEPLOY, 'Nenhuma publicação.'), el('h3', '', 'Pagamentos'), table(d.pedidos, ORDER, 'Nenhum pagamento.'),
      el('h3', '', 'Domínios'), table(d.dominios, LISTS.dominios[1].filter(function (c) { return c[0] !== 'Projeto'; }), 'Nenhum domínio próprio.'), el('h3', '', 'Eventos'), table(d.eventos, EVENT, 'Nenhum evento.'));
    return box;
  }

  /* ---------- Navegação ---------- */
  function render(parts) { body.replaceChildren.apply(body, parts); }
  function show(inside) { login.hidden = inside; nav.hidden = out.hidden = !inside; if (!inside) render([]); }
  async function go() {
    var mine = ++turn, raw = location.hash.slice(1) || 'resumo', kind = raw.split(/[/?]/)[0], query = new URLSearchParams(raw.split('?')[1] || '');
    if (!SECTIONS[kind] && kind !== 'projeto') kind = 'resumo';
    nav.querySelectorAll('a').forEach(function (a) { if (a.hash === '#' + (kind === 'projeto' ? 'projetos' : kind)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    tell('Carregando...');
    try {
      var data = await api('GET', kind === 'projeto' ? { acao: 'projeto', id: raw.split('/')[1] || '' } : Object.assign({ acao: kind }, Object.fromEntries(query)));
      if (mine !== turn) return;
      show(true);
      render(kind === 'resumo' ? summary(data) : kind === 'projeto' ? project(data) : list(kind, data, query));
      tell('');
    } catch (e) { if (mine === turn) { render([]); tell(e.message, true); } }
  }

  Object.keys(SECTIONS).forEach(function (k) { var a = el('a', '', SECTIONS[k]); a.href = '#' + k; nav.append(a); });
  if (!auth || !auth.isConfigured()) { tell('O login ainda não foi ligado. Preencha js/auth-config.js com os dados do Supabase.', true); return; }
  login.addEventListener('submit', async function (e) {
    e.preventDefault();
    var b = login.querySelector('button');
    b.disabled = true; tell('Entrando...');
    try { await auth.signIn($('ad-email').value, $('ad-password').value); $('ad-password').value = ''; show(true); await go(); } catch (error) { tell(error.message, true); }
    b.disabled = false;
  });
  out.addEventListener('click', async function () { turn += 1; try { await auth.signOut(); show(false); tell('Você saiu.'); } catch (e) { tell(e.message, true); } });
  window.addEventListener('hashchange', function () { if (!nav.hidden) go(); });
  (async function () {
    try { if (await auth.getSession()) { show(true); await go(); } else show(false); } catch (e) { show(false); tell(e.message, true); }
  })();
})();
