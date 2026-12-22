/* Painel da equipe. Tudo passa pela API, que confere se a pessoa está na equipe: esta tela sozinha não dá acesso a nada. */
(function () {
  'use strict';
  var T = window.LKS.tela, el = T.el, auth = window.LKSAuth, $ = function (id) { return document.getElementById(id); };
  var body = $('ad-body'), say = $('ad-say'), nav = $('ad-nav'), login = $('ad-login'), out = $('ad-out'), turn = 0, me = null;
  var STATUS = { nao_publicado: 'Não publicado', aguardando_pagamento: 'Aguardando pagamento', pago: 'Pago', aguardando_processamento: 'Aguardando processamento', preparando: 'Preparando', publicando: 'Publicando', verificando: 'Verificando', publicado: 'Publicado', falha: 'Falha', suspenso: 'Suspenso', despublicado: 'Despublicado',
    na_fila: 'Na fila', publicada: 'Publicada', falhou: 'Falhou', cancelada: 'Cancelada', aprovado: 'Aprovado', pendente: 'Pendente', recusado: 'Recusado', cancelado: 'Cancelado', expirado: 'Expirado', estornado: 'Estornado', contestado: 'Contestado',
    publicacao: 'Publicação', atualizacao: 'Atualização', recuperacao: 'Recuperação', dominio: 'Domínio', endereco: 'Endereço', versao: 'Versão', credit_card: 'Cartão', debit_card: 'Cartão de débito', account_money: 'Saldo Mercado Pago', reembolso_parcial: 'Reembolso parcial', sem_projeto: 'Projeto apagado', duplicado: 'Pago em duplicidade',
    publicacao_pedida: 'Publicação pedida', publicacao_automatica: 'Publicação automática', projeto_excluido: 'Projeto excluído', dominio_pedido: 'Domínio pedido', dominio_verificado: 'Domínio verificado', dominio_ativo: 'Domínio ativo', dominio_removido: 'Domínio removido', mensalidade: 'Mensalidade vencida', aguardando_dns: 'Aguardando DNS', emitindo_certificado: 'Emitindo certificado', ativo: 'Ativo',
    proprietario: 'Proprietário', equipe: 'Equipe', suporte: 'Suporte', retirada: 'Retirada', equipe_mudou: 'Equipe alterada', cobranca_segurada: 'Cobrança segurada', funcao: 'Função', sistema: 'Sistema' };
  var ROLES = { proprietario: 'Proprietário: faz tudo, inclusive mudar a equipe', equipe: 'Equipe: cuida dos sites e vê os pagamentos', suporte: 'Suporte: atende clientes, sem ver valores totais nem tirar sites do ar' };
  var SECTIONS = { pronto: 'Pronto para vender', resumo: 'Resumo', projetos: 'Projetos', clientes: 'Clientes', pagamentos: 'Pagamentos', publicacoes: 'Publicações', dominios: 'Domínios', eventos: 'Eventos', equipe: 'Equipe' };
  var FILTERS = { projetos: { '': 'Todos', no_ar: 'No ar', fora: 'Fora do ar', pagamento: 'Aguardando pagamento', vencidos: 'Vencidos', falha: 'Com falha', suspensos: 'Suspensos', registrar: 'Domínio para registrar', excluidos: 'Excluídos' },
    pagamentos: { '': 'Todos', aprovado: 'Aprovados', pendente: 'Pendentes', recusado: 'Recusados', estornado: 'Estornados', contestado: 'Contestados' }, publicacoes: { '': 'Todas', falhou: 'Falharam', na_fila: 'Na fila', publicada: 'Publicadas' } };

  var can = function (what) { return Boolean(me && me.pode.indexOf(what) >= 0); };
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
    if (response.status === 403 && !me) show(false);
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
  var STATE = { ok: 'Funcionando', aviso: 'Atenção', falta: 'Falta ligar', erro: 'Com problema' };
  function ready(d) {
    var list = el('ul', 'ad-checks'), pick = function (states) { return d.items.filter(function (i) { return i.needed && states.indexOf(i.state) >= 0; }).map(function (i) { return i.name; }).join(', '); }, care = pick(['aviso']);
    d.items.forEach(function (i) {
      var li = el('li', 'is-' + i.state), head = el('div', 'pl-head');
      head.append(el('strong', '', i.name), el('span', 'pl-badge is-' + ({ ok: 'publicado', erro: 'falha', falta: i.needed ? 'falha' : '' }[i.state] || 'verificando'), STATE[i.state]));
      li.append(head, el('p', '', i.text));
      if (i.fix) li.append(el('p', 'ad-note', 'O que fazer: ' + i.fix));
      if (!i.needed) li.append(el('p', 'ad-note', 'Opcional: dá para vender sem isto.'));
      if (i.key === 'email' && i.state !== 'falta') li.append(T.button('Enviar e-mail de teste', async function (e) {
        var b = e.currentTarget;
        b.disabled = true; tell('Enviando...');
        try { await api('POST', { acao: 'email_teste' }); tell('Enviado para o seu e-mail. Confira também a caixa de spam.'); } catch (error) { tell(error.message, true); }
        b.disabled = false;
      }, 'btn btn-ghost'));
      list.append(li);
    });
    return [el('h2', '', 'Pronto para vender'), el('p', d.ready ? 'ad-good' : 'ad-warn', d.ready ? 'Tudo o que é obrigatório responde. O cliente paga e o site vai ao ar sozinho.' + (care ? ' Antes de vender, veja os itens com atenção: ' + care + '.' : '') : 'Ainda não dá para vender. Falta resolver: ' + pick(['falta', 'erro']) + '.'),
      list, T.button('Testar tudo de novo', function () { go(); }, 'btn btn-primary'), el('p', 'ad-note', 'Teste feito em ' + when(d.at) + '. Cada item é testado de verdade na hora. A LKS também refaz o teste da publicação antes de cada cobrança.')];
  }
  function team(d) {
    var form = el('form', 'ad-tools'), a = el('div'), b = el('div'), email = el('input'), la = el('label', '', 'E-mail de quem já tem conta na LKS'), role = el('select'), lb = el('label', '', 'Função'), help = el('ul', 'ad-roles');
    async function change(data, done) {
      tell('Aguarde...');
      try { render(team(await api('POST', Object.assign({ acao: 'equipe_mudar' }, data)))); tell(done); } catch (e) { tell(e.message, true); }
    }
    email.type = 'email'; email.required = true; email.maxLength = 200; email.id = la.htmlFor = 'ad-member';
    role.id = lb.htmlFor = 'ad-role';
    ['suporte', 'equipe', 'proprietario'].forEach(function (r) { role.add(new Option(STATUS[r], r)); help.append(el('li', '', ROLES[r] + '.')); });
    a.append(la, email); b.append(lb, role);
    form.append(a, b, el('button', 'btn btn-primary', 'Incluir na equipe'));
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var who = email.value.trim(), what = role.value;
      if (what !== 'proprietario' || await T.ask('Dar a ' + who + ' o mesmo poder que você tem, inclusive o de retirar você da equipe?', 'Tornar proprietário')) change({ email: who, papel: what }, 'Equipe atualizada.');
    });
    return [el('h2', '', 'Equipe'), help, form, table(d.equipe, [['E-mail', function (p) { return p.email; }], ['Função', function (p) { return STATUS[p.papel]; }], ['Desde', function (p) { return day(p.desde); }], ['Último acesso', function (p) { return when(p.ultimo_acesso); }],
      ['Mudar', function (p) {
        var pick = el('select');
        pick.setAttribute('aria-label', 'Função de ' + p.email);
        Object.keys(ROLES).forEach(function (r) { pick.add(new Option(STATUS[r], r)); });
        pick.add(new Option('Retirar da equipe', ''));
        pick.value = p.papel;
        pick.addEventListener('change', async function () {
          var to = pick.value;
          if (await T.ask(to ? 'Mudar a função de ' + p.email + ' para ' + STATUS[to] + '?' : 'Retirar ' + p.email + ' da equipe? A conta dessa pessoa continua existindo, mas ela não abre mais o painel.', to ? 'Mudar' : 'Retirar')) change({ email: p.email, papel: to || null }, 'Equipe atualizada.');
          else pick.value = p.papel;
        });
        return pick;
      }]], 'Ninguém na equipe.')];
  }
  var LISTS = {
    projetos: ['projetos', [['Projeto', function (p) { return open(p.id, p.title); }], ['Cliente', function (p) { return p.email; }], ['Situação', function (p) { return badge(p.status); }], ['Endereço', function (p) { return [p.slug, p.domains].filter(Boolean).join(', '); }], ['Plano', function (p) { return p.plan ? name(p.plan) + (p.paid_until ? ' até ' + day(p.paid_until) : '') : ''; }], ['Alterado', function (p) { return when(p.updated_at); }]]],
    clientes: ['clientes', [['E-mail', function (c) { return c.email; }], ['Projetos', function (c) { var a = el('a', 'lks-link', String(c.projetos)); a.href = '#projetos?busca=' + encodeURIComponent(c.email); return a; }], ['No ar', function (c) { return String(c.no_ar); }], ['Pago', function (c) { return c.pago_centavos === undefined ? '' : money(c.pago_centavos); }], ['Cadastro', function (c) { return day(c.created_at); }], ['Último acesso', function (c) { return when(c.last_sign_in_at); }]]],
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
      if (s.status === 'suspenso') { if (can('reativar')) actions.append(T.button('Reativar', function () { act('reativar', {}, 'Site reativado.'); }, 'btn btn-primary')); }
      else {
        actions.append(T.button('Tentar publicar de novo', async function () { if (await T.ask('Publicar a versão atual de "' + p.title + '"?', 'Publicar')) act('tentar_de_novo', {}, 'Publicação na fila.'); }, 'btn btn-ghost'));
        if (can('suspender')) actions.append(T.button('Suspender', async function () { var why = await reason('O site mostra um aviso de indisponível e o cliente não consegue publicar até você reativar. Nada é apagado.', 'Suspender'); if (why) act('suspender', { motivo: why }, 'Site suspenso.'); }, 'btn btn-ghost'));
        if (s.live_version && can('despublicar')) actions.append(T.button('Tirar do ar', async function () { var why = await reason('O endereço deixa de abrir. O cliente pode publicar de novo quando quiser.', 'Tirar do ar'); if (why) act('despublicar', { motivo: why }, 'Site fora do ar.'); }, 'btn btn-ghost'));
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
  function show(inside) { login.hidden = inside; nav.hidden = out.hidden = !inside; if (!inside) { me = null; render([]); nav.replaceChildren(); } }
  /* O menu só mostra o que a função da pessoa permite. */
  async function enter() {
    me = await api('GET', { acao: 'eu' });
    show(true);
    nav.replaceChildren();
    Object.keys(SECTIONS).filter(can).forEach(function (k) { var a = el('a', '', SECTIONS[k]); a.href = '#' + k; nav.append(a); });
    await go();
  }
  async function go() {
    var mine = ++turn, raw = location.hash.slice(1) || 'resumo', kind = raw.split(/[/?]/)[0], query = new URLSearchParams(raw.split('?')[1] || '');
    if (!can(kind)) kind = can('resumo') ? 'resumo' : 'projetos';
    nav.querySelectorAll('a').forEach(function (a) { if (a.hash === '#' + (kind === 'projeto' ? 'projetos' : kind)) { a.setAttribute('aria-current', 'page'); nav.scrollLeft = a.offsetLeft - nav.offsetLeft - 20; } else a.removeAttribute('aria-current'); });
    tell(kind === 'pronto' ? 'Testando cada serviço de verdade. Leva alguns segundos...' : 'Carregando...');
    try {
      var data = await api('GET', kind === 'projeto' ? { acao: 'projeto', id: raw.split('/')[1] || '' } : Object.assign({ acao: kind }, Object.fromEntries(query)));
      if (mine !== turn) return;
      render(kind === 'resumo' ? summary(data) : kind === 'pronto' ? ready(data) : kind === 'equipe' ? team(data) : kind === 'projeto' ? project(data) : list(kind, data, query));
      tell('');
    } catch (e) { if (mine === turn) { render([]); tell(e.message, true); } }
  }

  if (!auth || !auth.isConfigured()) { tell('O login ainda não foi ligado. Preencha js/auth-config.js com os dados do Supabase.', true); return; }
  login.addEventListener('submit', async function (e) {
    e.preventDefault();
    var b = login.querySelector('button');
    b.disabled = true; tell('Entrando...');
    try { await auth.signIn($('ad-email').value, $('ad-password').value); $('ad-password').value = ''; tell('Abrindo o painel...'); await enter(); } catch (error) { tell(error.message, true); }
    b.disabled = false;
  });
  out.addEventListener('click', async function () { turn += 1; try { await auth.signOut(); show(false); tell('Você saiu.'); } catch (e) { tell(e.message, true); } });
  window.addEventListener('hashchange', function () { if (!nav.hidden) go(); });
  (async function () {
    try { if (await auth.getSession()) await enter(); else show(false); } catch (e) { show(false); tell(e.message, true); }
  })();
})();
