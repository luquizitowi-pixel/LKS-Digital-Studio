/* Painel da equipe. Tudo passa pela API, que confere se a pessoa está na equipe: esta tela sozinha não dá acesso a nada. */
(function () {
  'use strict';
  var T = window.LKS.tela, el = T.el, auth = window.LKSAuth, $ = function (id) { return document.getElementById(id); };
  var body = $('ad-body'), say = $('ad-say'), nav = $('ad-nav'), login = $('ad-login'), code = $('ad-code'), out = $('ad-out'), turn = 0, me = null, made = null;
  var STATUS = { nao_publicado: 'Não publicado', aguardando_pagamento: 'Aguardando pagamento', pago: 'Pago', aguardando_processamento: 'Aguardando processamento', preparando: 'Preparando', publicando: 'Publicando', verificando: 'Verificando', publicado: 'Publicado', falha: 'Falha', suspenso: 'Suspenso', despublicado: 'Despublicado',
    na_fila: 'Na fila', publicada: 'Publicada', falhou: 'Falhou', cancelada: 'Cancelada', aprovado: 'Aprovado', pendente: 'Pendente', recusado: 'Recusado', cancelado: 'Cancelado', expirado: 'Expirado', estornado: 'Estornado', contestado: 'Contestado',
    publicacao: 'Publicação', atualizacao: 'Atualização', recuperacao: 'Recuperação', dominio: 'Domínio', endereco: 'Endereço', versao: 'Versão', credit_card: 'Cartão', debit_card: 'Cartão de débito', account_money: 'Saldo Mercado Pago', reembolso_parcial: 'Reembolso parcial', sem_projeto: 'Projeto apagado', duplicado: 'Pago em duplicidade',
    publicacao_pedida: 'Publicação pedida', site_fora: 'Site fora do ar', site_religado: 'Site religado sozinho', publicacao_automatica: 'Publicação automática', projeto_excluido: 'Projeto excluído', dominio_pedido: 'Domínio pedido', titular_visto: 'Dados do titular vistos', dominio_verificado: 'Domínio verificado', dominio_ativo: 'Domínio ativo', dominio_vencido: 'Domínio próprio vencido e desligado', dominio_removido: 'Domínio removido', mensalidade: 'Mensalidade vencida', aguardando_dns: 'Aguardando DNS', emitindo_certificado: 'Emitindo certificado', ativo: 'Ativo',
    proprietario: 'Proprietário', equipe: 'Equipe', suporte: 'Suporte', retirada: 'Retirada', equipe_mudou: 'Equipe alterada', celular_cadastrado: 'Celular cadastrado', celular_zerado: 'Celular zerado', painel_aberto: 'Painel aberto', painel_codigo: 'Código do painel', acesso_encerrado: 'Acesso encerrado', bloqueado: 'Bloqueado', ia_orcamento: 'Orçamento da IA', ia_desbloqueio: 'IA liberada',
    concluida: 'Concluída', recusada: 'Recusada', reservada: 'Em andamento', aberto: 'Esperando', aceito: 'Aceito', encerrado: 'Encerrado', revisao_pedida: 'Revisão pedida', revisao_vista: 'Revisão aberta', revisao_aceita: 'Revisão aceita', revisao_recusada: 'Revisão recusada', sem_resposta: 'Sem resposta', cobranca_segurada: 'Cobrança segurada', funcao: 'Função', sistema: 'Sistema' };
  var ROLES = { proprietario: 'Proprietário: faz tudo, inclusive mudar a equipe', equipe: 'Equipe: cuida dos sites e vê os pagamentos', suporte: 'Suporte: atende clientes, sem ver valores totais nem tirar sites do ar' };
  var SECTIONS = { pronto: 'Pronto para vender', resumo: 'Resumo', projetos: 'Projetos', clientes: 'Clientes', pagamentos: 'Pagamentos', assinaturas: 'Assinaturas', devolucoes: 'Devoluções', revisoes: 'Revisões', precos: 'Preços', publicacoes: 'Publicações', dominios: 'Domínios', ia: 'IA', eventos: 'Eventos', equipe: 'Equipe', acessos: 'Acessos' };
  var FILTERS = { projetos: { '': 'Todos', no_ar: 'No ar', fora: 'Fora do ar', pagamento: 'Aguardando pagamento', vencendo: 'Vencem em 3 dias', vencidos: 'Inadimplentes', dominio_vencendo: 'Domínio vencendo ou vencido', cancelados: 'Cancelados pelo cliente', falha: 'Com falha', suspensos: 'Suspensos', registrar: 'Domínio para registrar', excluidos: 'Excluídos' },
    pagamentos: { '': 'Todos', aprovado: 'Aprovados', pendente: 'Pendentes', recusado: 'Recusados', estornado: 'Estornados', contestado: 'Contestados' }, publicacoes: { '': 'Todas', falhou: 'Falharam', na_fila: 'Na fila', publicada: 'Publicadas' },
    assinaturas: { '': 'Ligadas', recusadas: 'Com cartão recusado', pausadas: 'Pausadas', pendentes: 'Não concluídas pelo cliente', canceladas: 'Canceladas' }, devolucoes: { '': 'Esperando resposta', devolvido: 'Devolvidas', recusado: 'Recusadas' }, revisoes: { '': 'Esperando conferência', aceito: 'Aceitas', recusado: 'Recusadas', encerrado: 'Encerradas por outro caminho' } };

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
    if (!session) { show('entrar'); throw new Error('Entre com a sua conta da equipe.'); }
    try {
      response = await fetch('api/admin' + (get ? '?' + new URLSearchParams(data) : ''), { method: method, headers: Object.assign({ Authorization: 'Bearer ' + session.access_token }, get ? {} : { 'Content-Type': 'application/json' }), body: get ? undefined : JSON.stringify(data) });
    } catch (e) { throw new Error('Sem conexão. Verifique sua internet.'); }
    var answer = await response.json().catch(function () { return {}; });
    if (response.ok) return answer;
    var problem = answer.error || {};
    /* ação que mexe em site, dinheiro ou acesso: pede o código e continua de onde parou */
    if (problem.code === 'confirm_required' && await again()) return api(method, data);
    if (problem.code === 'panel_locked') { await door('codigo'); tell('O seu acesso venceu. Digite o código do celular para continuar.', true); throw new Error('O seu acesso venceu.'); }
    if (response.status === 401 || (response.status === 403 && !me && (code.hidden || problem.code === 'forbidden'))) show('entrar');
    throw new Error(problem.message || 'Não foi possível concluir agora.');
  }
  async function verify(digits) {
    var answer = await api('POST', { acao: 'codigo', codigo: digits.replace(/\D/g, ''), fator: made ? made.fator : undefined });
    await auth.setSession(answer.sessao);
    made = null;
    return answer;
  }
  function again() {
    return new Promise(function (resolve) {
      var box = el('dialog', 'st-ask'), form = el('form'), label = el('label', '', 'Os 6 números que aparecem no aplicativo'), input = el('input'), row = el('div'), bad = el('p', 'ad-say is-bad'), ok = el('button', 'btn btn-primary', 'Confirmar'), done = false;
      input.id = label.htmlFor = 'ad-again'; input.inputMode = 'numeric'; input.maxLength = 7; input.autocomplete = 'one-time-code'; bad.setAttribute('role', 'alert');
      row.append(T.button('Cancelar', function () { box.close(); }, 'btn btn-ghost'), ok);
      form.append(el('p', '', 'Por segurança, digite o código do seu celular para fazer isto.'), label, input, bad, row);
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        ok.disabled = true; bad.textContent = '';
        try { await verify(input.value); done = true; box.close(); } catch (error) { bad.textContent = error.message; input.value = ''; input.focus(); }
        ok.disabled = false;
      });
      box.append(form);
      box.addEventListener('close', function () { box.remove(); resolve(done); });
      document.body.append(box);
      box.showModal();
      input.focus();
    });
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
      ['Acessos', number(m.acessos)], ['Transferência', size(m.bytes_transferidos)], ['Lojas', number(d.lojas.abertas)], ['Pedidos nas lojas em 30 dias', number(d.lojas.pedidos_mes)], ['Arquivos guardados', size(m.bytes_guardados)], ['Banco de dados', size(m.banco_bytes)], ['Publicações', number(m.publicacoes)], ['Falhas', number(m.falhas)], ['Chamadas de IA', number(m.ia_chamadas)], ['Tokens de IA', number(m.ia_tokens)]]));
    var near = d.gratis.filter(function (g) { return g.parte >= 80; }), show = function (g, v) { return v === null ? 'Sem resposta' : g.tipo === 'bytes' ? size(v) : number(v); };
    box.push(el('h3', '', 'Limites dos planos grátis'));
    if (near.length) box.push(el('p', 'ad-warn', 'Perto do limite: ' + near.map(function (g) { return g.nome.toLowerCase() + ' (' + String(g.parte).replace('.', ',') + '%)'; }).join(', ') + '.'));
    box.push(table(d.gratis, [['O que', function (g) { return g.nome; }], ['Usado', function (g) { return show(g, g.usado); }], ['Limite', function (g) { return show(g, g.teto); }], ['Parte usada', function (g) { return g.parte === null ? '' : String(g.parte).replace('.', ',') + '%'; }]], ''));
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
      ['Celular', function (p) {
        if (!p.celular_em) return 'Ainda não cadastrou';
        var cell = el('div');
        cell.append('Cadastrado em ' + day(p.celular_em) + ' ', T.button('Zerar celular', async function () {
          if (await T.ask('Apagar o celular cadastrado de ' + p.email + '? Os acessos abertos dessa pessoa são encerrados, e ela cadastra outro celular na próxima vez que entrar. Faça isto só se a própria pessoa pediu.', 'Zerar')) change({ acao: 'equipe_celular', email: p.email }, 'Celular zerado.');
        }, 'lks-link'));
        return cell;
      }],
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
  function access(d) {
    return [el('h2', '', 'Acessos ao painel'), el('p', '', 'Cada acesso vence sozinho depois de 12 horas, ou de 30 minutos sem uso. Se você não reconhece algum, encerre e troque a sua senha.'),
      table(d.acessos, [['Pessoa', function (a) { return a.email; }], ['Aparelho', function (a) { return a.aparelho; }], ['Aberto em', function (a) { return when(a.aberto_em); }], ['Último uso', function (a) { return when(a.visto_em); }], ['Situação', function (a) { return a.este ? 'Este aparelho' : a.ativo ? 'Aberto' : 'Encerrado'; }],
        ['Encerrar', function (a) {
          if (a.este || !a.ativo) return '';
          return T.button('Encerrar', async function () {
            tell('Aguarde...');
            try { render(access(await api('POST', { acao: 'acesso_encerrar', id: a.id }))); tell('Acesso encerrado.'); } catch (e) { tell(e.message, true); }
          }, 'lks-link');
        }]], 'Nenhum acesso registrado.')];
  }
  /* ---------- IA: gasto e limites ---------- */
  var REFUSED = { limite: 'Limite de uso por tempo', simultaneas: 'Muitos pedidos ao mesmo tempo', lotada: 'IA ocupada', bloqueado: 'Bloqueio por insistência', pausada: 'IA pausada', orcamento_mes: 'Orçamento do mês', orcamento_dia: 'Orçamento do dia', orcamento_visitantes: 'Parte dos visitantes', gasto_origem: 'Gasto por visitante', gasto_conta: 'Gasto por conta', gasto_projeto: 'Gasto por projeto' };
  var RULES = [['month_usd', 'Máximo por mês (US$)'], ['day_usd', 'Máximo por dia (US$)'], ['visitor_percent', 'Parte para quem não tem conta (%)'], ['user_month_usd', 'Máximo por conta no mês (US$)'], ['project_month_usd', 'Máximo por projeto no mês (US$)'], ['visitor_day_usd', 'Máximo por visitante no dia (US$)']];
  function meter(label, used, max) {
    var box = el('div'), bar = el('div', 'ad-bar' + (used >= max * 0.9 ? ' is-full' : '')), fill = el('span'), share = max > 0 ? Math.min(100, used / max * 100) : 100;
    fill.style.width = share + '%';
    bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', label + ': ' + Math.round(share) + '% usado');
    bar.append(fill);
    box.append(el('p', '', label + ': ' + dollars(used) + ' de ' + dollars(max)), bar);
    return box;
  }
  function ai(d) {
    var c = d.config, box = [el('h2', '', 'Inteligência artificial')];
    async function change(data, done) { tell('Aguarde...'); try { render(ai(await api('POST', data))); tell(done); } catch (e) { tell(e.message, true); } }
    if (!c.enabled) box.push(el('p', 'ad-warn', 'A IA está pausada: ninguém consegue criar nem mudar sites por conversa.'));
    box.push(meter('Gasto do mês', d.mes_usd, c.month_usd), meter('Gasto de hoje', d.hoje_usd, c.day_usd),
      el('p', 'ad-note', 'Conta feita com os tokens que a Anthropic informou em cada resposta e o preço de tabela. ' + (d.estimado_usd > 0 ? dollars(d.estimado_usd) + ' são estimativa, de respostas que se perderam ou vieram sem a contagem. ' : '') + (d.reservado_usd > 0 ? dollars(d.reservado_usd) + ' estão reservados para pedidos em andamento. ' : '') + 'A fatura da Anthropic é a palavra final. Coloque lá também um limite mensal.'));
    if (can('ia_mudar')) {
      var form = el('form', 'ad-rules'), inputs = {};
      RULES.forEach(function (r) { var cell = el('div'), label = el('label', '', r[1]), input = el('input'); input.id = label.htmlFor = 'ia-' + r[0]; input.type = 'number'; input.min = '0'; input.step = r[0] === 'visitor_percent' ? '1' : '0.01'; input.max = r[0] === 'visitor_percent' ? '100' : '1000'; input.required = true; input.value = c[r[0]]; inputs[r[0]] = input; cell.append(label, input); form.append(cell); });
      form.append(el('button', 'btn btn-primary', 'Salvar limites'), T.button(c.enabled ? 'Pausar a IA' : 'Religar a IA', async function () {
        if (!c.enabled || await T.ask('Pausar a IA para todos? Os sites publicados continuam no ar, mas ninguém cria nem muda sites por conversa até você religar.', 'Pausar')) change({ acao: 'ia_mudar', regras: { enabled: !c.enabled } }, c.enabled ? 'IA pausada.' : 'IA religada.');
      }, 'btn btn-ghost'));
      form.addEventListener('submit', function (e) { e.preventDefault(); var rules = {}; RULES.forEach(function (r) { rules[r[0]] = Number(inputs[r[0]].value); }); change({ acao: 'ia_mudar', regras: rules }, 'Limites salvos. Já estão valendo.'); });
      box.push(el('h3', '', 'Limites'), form);
    }
    var spent = [['Chamadas', function (x) { return number(x.chamadas); }], ['Gasto', function (x) { return dollars(x.usd); }]];
    box.push(el('h3', '', 'Por tipo, no mês'), table(d.por_tipo, [['Tipo', function (x) { return name(x.tipo); }], spent[0], ['Tokens de entrada', function (x) { return number(x.entrada); }], ['Tokens de saída', function (x) { return number(x.saida); }], spent[1]], 'Nenhum uso neste mês.'),
      el('h3', '', 'Contas que mais usaram'), table(d.contas, [['Conta', function (x) { return x.email; }]].concat(spent), 'Nenhuma conta usou a IA neste mês.'), el('h3', '', 'Projetos que mais usaram'), table(d.projetos, [['Projeto', function (x) { return open(x.id, x.titulo); }]].concat(spent), 'Nenhum projeto salvo usou a IA neste mês.'),
      el('h3', '', 'Pedidos recusados no mês'), table(d.recusas, [['Motivo', function (x) { return REFUSED[x.motivo] || name(x.motivo); }], ['Vezes', function (x) { return number(x.vezes); }]], 'Nenhum pedido recusado.'),
      el('h3', '', 'Bloqueados agora'), table(d.bloqueados, [['Quem', function (x) { return x.conta || 'Visitante ' + x.quem.slice(-8); }], ['Recusas', function (x) { return number(x.recusas); }], ['Até', function (x) { return when(x.ate); }], ['Liberar', function (x) { return T.button('Liberar', function () { change({ acao: 'ia_liberar', quem: x.quem }, 'Liberado.'); }, 'lks-link'); }]], 'Ninguém bloqueado.'),
      el('h3', '', 'Últimas chamadas'), table(d.ultimas, [['Quando', function (x) { return when(x.quando); }], ['Tipo', function (x) { return name(x.tipo); }], ['Conta', function (x) { return x.conta || 'Visitante'; }], ['Projeto', function (x) { return open(x.projeto); }], ['Modelo', function (x) { return x.modelo; }], ['Situação', function (x) { return name(x.situacao); }],
        ['Tokens', function (x) { return x.entrada === null ? '' : number(x.entrada) + ' + ' + number(x.saida); }], ['Estimado', function (x) { return dollars(x.estimado_usd); }], ['Informado', function (x) { return x.usd === null ? '' : dollars(x.usd) + (x.medido ? '' : ' (estimativa)'); }]], 'Nenhuma chamada.'));
    return box;
  }
  /* ---------- Preços, devoluções e renovação ---------- */
  var PRICES = [['publicacao', 'Publicação, cobrada uma vez por site (R$)'], ['mes', 'Hospedagem por mês (R$)'], ['ano', 'Domínio próprio por ano (R$)']];
  function prices(d) {
    var form = el('form', 'ad-rules'), inputs = {};
    PRICES.forEach(function (r) { var cell = el('div'), label = el('label', '', r[1]), input = el('input'); input.id = label.htmlFor = 'preco-' + r[0]; input.type = 'number'; input.min = '1'; input.max = '1000'; input.step = '0.01'; input.required = true; input.value = (d[r[0]] / 100).toFixed(2); inputs[r[0]] = input; cell.append(label, input); form.append(cell); });
    form.append(el('button', 'btn btn-primary', 'Salvar preços'));
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var data = { acao: 'precos_mudar' };
      PRICES.forEach(function (r) { data[r[0]] = Math.round(Number(inputs[r[0]].value) * 100); });
      if (!(await T.ask('Cobrar a partir de agora ' + money(data.publicacao) + ' para publicar, ' + money(data.mes) + ' por mês e ' + money(data.ano) + ' por ano de domínio próprio, somado à hospedagem?', 'Mudar preços'))) return;
      tell('Aguarde...');
      try { render(prices(await api('POST', data))); tell('Preços salvos. Já valem para as próximas cobranças.'); } catch (error) { tell(error.message, true); }
    });
    return [el('h2', '', 'Preços'), figures([['1º pagamento', money(d.publicacao + d.mes)], ['1º pagamento, com domínio', money(d.publicacao + d.mes + d.ano)], ['Hospedagem, por mês', money(d.mes)], ['Domínio próprio, por ano', money(d.ano)]]), form,
      el('p', 'ad-note', 'O valor novo aparece no site e na conversa da IA em até 1 minuto. Quem já ligou a renovação automática continua pagando o valor que aceitou.' + (d.mudou_em ? ' Última mudança em ' + when(d.mudou_em) + '.' : ''))];
  }
  function giveBack(p, done) {
    return T.button('Devolver ' + money(p.amount_cents), async function () {
      var why = await reason('Devolver ' + money(p.amount_cents) + ' ao cliente pelo Mercado Pago? Não dá para desfazer. O período pago por este valor sai do site, e a renovação automática é desligada.', 'Devolver');
      if (!why) return;
      tell('Aguarde...');
      try { done(await api('POST', { acao: 'devolver', id: p.project_id, pagamento: p.payment_id, motivo: why })); tell('Dinheiro devolvido.'); } catch (e) { tell(e.message, true); }
    }, 'lks-link');
  }
  function answer(r) {
    if (r.status !== 'aberto' || !can('devolver')) return r.answer || '';
    var cell = el('div');
    cell.append(giveBack(r, function () { go(); }), ' ', T.button('Recusar', async function () {
      var text = await reason('Escreva a resposta. O cliente recebe este texto por e-mail e o vê na conta.', 'Recusar e responder');
      if (!text) return;
      tell('Aguarde...');
      try { await api('POST', { acao: 'devolucao_recusar', pedido: r.id, resposta: text }); await go(); tell('Resposta enviada.'); } catch (e) { tell(e.message, true); }
    }, 'lks-link'));
    return cell;
  }
  /* Dados do dono, para registrar no nome dele. Só aparecem depois do toque, que fica na auditoria. */
  function holder(d) {
    if (!can('titular')) return 'Pedido';
    var cell = el('div'), b = el('button', 'lks-link', 'Ver titular'); b.type = 'button';
    b.addEventListener('click', async function () {
      b.disabled = true;
      try {
        var t = (await api('GET', { acao: 'titular', dominio: d.id })).titular, dl = el('dl', 'pb-record');
        [['Domínio', t.dominio], ['Nome', t.nome], ['CPF ou CNPJ', t.documento], ['Responsável', t.responsavel], ['Telefone', t.telefone], ['E-mail', t.email], ['Endereço', t.endereco], ['CEP', t.cep]].forEach(function (x) { if (x[1]) { var row = el('div'); row.append(el('dt', '', x[0]), el('dd', '', x[1])); dl.append(row); } });
        cell.replaceChildren(dl);
      } catch (e) { b.disabled = false; tell(e.message, true); }
    });
    cell.append('Pedido ', b); return cell;
  }
  var RENEWAL = [['Renova', function (r) { return r.plan === 'dominio' ? 'Domínio, por ano' : 'Hospedagem, por mês'; }], ['Valor', function (r) { return money(r.amount_cents); }], ['Situação', function (r) { return badge(r.status === 'ativa' ? 'ativo' : r.status); }],
    ['Próxima cobrança', function (r) { return r.status === 'ativa' && !(r.parando || r.stop_asked_at) ? day(r.next_at || r.starts_at) : ''; }], ['Aviso', function (r) { return r.status === 'cancelada' ? 'Motivo: ' + name(r.stop_reason || 'Mercado Pago') : r.parando || r.stop_asked_at ? 'Desligando no Mercado Pago' : r.recusada || r.last_error ? 'Cartão recusado' : ''; }], ['Criada em', function (r) { return day(r.created_at); }]];
  var LISTS = {
    assinaturas: ['assinaturas', [['Projeto', projectOf], ['Cliente', function (r) { return r.email || 'Conta apagada'; }]].concat(RENEWAL)],
    devolucoes: ['devolucoes', [['Projeto', projectOf], ['Cliente', function (r) { return r.email || 'Conta apagada'; }], ['Valor', function (r) { return money(r.amount_cents); }], ['Pago em', function (r) { return day(r.paid_at); }], ['Pedido em', function (r) { return day(r.created_at) + (r.em_7_dias ? ' (até 7 dias depois de pagar)' : ''); }], ['Motivo', function (r) { return r.reason; }], ['Resposta', answer]]],
    revisoes: ['revisoes', [['Projeto', projectOf], ['Cliente', function (r) { return r.email || 'Conta apagada'; }], ['Motivo da suspensão', function (r) { return r.suspended_reason; }], ['O cliente disse', function (r) { return r.message; }], ['Pedido em', function (r) { return when(r.created_at); }],
      ['Conferir', function (r) { if (r.status !== 'aberto') return r.answer || badge(r.status); var a = el('a', 'lks-link', 'Conferir a correção'); a.href = '#revisao/' + r.id; return a; }]]],
    projetos: ['projetos', [['Projeto', function (p) { return open(p.id, p.title); }], ['Cliente', function (p) { return p.email; }], ['Situação', function (p) { return badge(p.status); }], ['Endereço', function (p) { return [p.slug, p.domains].filter(Boolean).join(', '); }], ['Hospedagem até', function (p) { return day(p.paid_until); }], ['Domínio até', function (p) { return day(p.domain_until); }], ['Alterado', function (p) { return when(p.updated_at); }]]],
    clientes: ['clientes', [['E-mail', function (c) { return c.email; }], ['Projetos', function (c) { var a = el('a', 'lks-link', String(c.projetos)); a.href = '#projetos?busca=' + encodeURIComponent(c.email); return a; }], ['No ar', function (c) { return String(c.no_ar); }], ['Pago', function (c) { return c.pago_centavos === undefined ? '' : money(c.pago_centavos); }], ['Cadastro', function (c) { return day(c.created_at); }], ['Último acesso', function (c) { return when(c.last_sign_in_at); }]]],
    pagamentos: ['pedidos', [['Projeto', projectOf]].concat(ORDER)],
    publicacoes: ['publicacoes', [['Projeto', projectOf]].concat(DEPLOY)],
    dominios: ['dominios', [['Domínio', function (d) { return d.host; }], ['Projeto', projectOf], ['Situação', function (d) { return badge(d.status); }], ['Registro pela LKS', function (d) { return d.needs_registration ? holder(d) : ''; }], ['Aviso', function (d) { return name(d.error_code); }], ['Pedido em', function (d) { return when(d.created_at); }]]],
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
    if (kind === 'assinaturas') box.push(el('p', '', 'Previsto por mês com a renovação automática: ' + money(d.por_mes_centavos) + '. Planos anuais entram divididos por 12.'));
    if (kind === 'devolucoes') box.push(el('p', 'ad-note', 'Em compras pela internet, o Código de Defesa do Consumidor dá 7 dias para desistir e receber tudo de volta. A tela marca os pedidos feitos nesse prazo.'));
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
  /* Conferência da correção: tudo o que o site diz e mostra, sem ele voltar ao ar. */
  function review(d) {
    var box = [el('h2', '', 'Revisão: ' + d.titulo), open(d.project_id, 'Abrir projeto'), figures([['Motivo da suspensão', d.motivo || 'Não informado'], ['Pedido em', when(d.criado_em)], ['Versão corrigida', String(d.versao)], ['Versão que estava no ar', d.versao_antiga ? String(d.versao_antiga) : 'Nenhuma']]), el('h3', '', 'O cliente disse'), el('p', 'ad-quote', d.mensagem)];
    var items = function (title, list, empty, make) { var ul = el('ul', 'ad-read'); list.forEach(function (x) { ul.append(make ? make(x) : el('li', '', x)); }); box.push(el('h3', '', title), list.length ? ul : el('p', 'pl-none', empty)); };
    if (d.versao === d.versao_antiga) box.push(el('p', 'ad-warn', 'O cliente não salvou nenhuma versão nova depois da que estava no ar.'));
    if (d.problema) box.push(el('p', 'ad-warn', 'A versão atual não pode ser publicada: ' + name(d.problema) + '. Recuse e explique o que falta.'));
    items('Textos do site', d.textos, 'Nenhum texto.');
    items('Links', d.links, 'Nenhum link para fora.');
    if (d.produtos.length) items('Produtos da loja', d.produtos.map(function (p) { return p.name + ' (' + money(p.price_cents) + ')' + (p.description ? ': ' + p.description : ''); }), '');
    items('Fotos enviadas pelo cliente', d.fotos, 'Nenhuma foto enviada.', function (photo) {
      var li = el('li'), b = T.button('Ver foto', async function () {
        b.disabled = true;
        try { var img = el('img'); img.alt = 'Foto enviada pelo cliente'; img.src = (await api('GET', { acao: 'revisao_foto', pedido: d.id, nome: photo })).foto; li.replaceChildren(img); } catch (e) { b.disabled = false; tell(e.message, true); }
      }, 'lks-link');
      li.append(b); return li;
    });
    if (d.status !== 'aberto') { box.push(el('p', 'ad-note', 'Este pedido já foi respondido.')); return box; }
    var actions = el('div', 'ad-actions');
    async function send(data, done) {
      actions.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      tell('Aguarde...');
      try { await api('POST', Object.assign({ pedido: d.id }, data)); history.replaceState(null, '', '#revisoes'); await go(); tell(done); } catch (e) { tell(e.message, true); actions.querySelectorAll('button').forEach(function (b) { b.disabled = false; }); }
    }
    if (!d.problema) actions.append(T.button('Aceitar e publicar esta versão', async function () { if (await T.ask('Retirar a suspensão e publicar a versão ' + d.versao + '? Só ela vai ao ar. Sem hospedagem em dia, o site fica liberado e espera o pagamento.', 'Aceitar')) send({ acao: 'revisao_aceitar', versao: d.versao }, 'Correção aceita.'); }, 'btn btn-primary'));
    actions.append(T.button('Ainda falta corrigir', async function () { var why = await reason('O site continua suspenso. O cliente lê este texto: diga o que ainda falta.', 'Enviar resposta'); if (why) send({ acao: 'revisao_recusar', resposta: why }, 'Resposta enviada.'); }, 'btn btn-ghost'));
    box.push(actions);
    return box;
  }
  function project(d) {
    var p = d.projeto, s = d.site, id = p.id, box = [], head = el('div', 'pl-head'), actions = el('div', 'ad-actions');
    head.append(el('h2', '', p.title), badge(s.status));
    box.push(head);
    if (p.deleted_at) box.push(el('p', 'ad-warn', 'O cliente excluiu este projeto em ' + when(p.deleted_at) + '.'));
    if (s.cancel_asked_at) box.push(el('p', 'ad-warn', 'O cliente cancelou o plano em ' + when(s.cancel_asked_at) + '. O site sai do ar no fim do período pago.'));
    if (s.suspended_reason) box.push(el('p', 'ad-warn', 'Motivo da suspensão: ' + name(s.suspended_reason) + '.' + (s.status === 'suspenso' && s.suspended_reason !== 'pagamento' && s.live_version ? ' Atenção: Reativar devolve a versão ' + s.live_version + ', a que estava no ar. Se o cliente corrigiu o site, aceite o pedido dele em Revisões.' : '')));
    box.push(figures([['Cliente', d.email || 'Conta apagada'], ['Hospedagem paga até', day(s.paid_until) || 'Sem pagamento'], ['Domínio pago até', day(s.domain_until) || 'Não contratado'], ['Versão atual', String(p.current_version)], ['Versão no ar', s.live_version ? String(s.live_version) : 'Nenhuma'],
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
        if (can('suspender')) actions.append(T.button('Suspender', async function () { var why = await reason('O site mostra um aviso de indisponível e o cliente não consegue publicar até você reativar. Nada é apagado. O cliente lê este motivo: diga o que ele precisa corrigir e não escreva dados de outras pessoas.', 'Suspender'); if (why) act('suspender', { motivo: why }, 'Site suspenso.'); }, 'btn btn-ghost'));
        if (s.live_version && can('despublicar')) actions.append(T.button('Tirar do ar', async function () { var why = await reason('O endereço deixa de abrir. O cliente pode publicar de novo quando quiser.', 'Tirar do ar'); if (why) act('despublicar', { motivo: why }, 'Site fora do ar.'); }, 'btn btn-ghost'));
      }
      if (can('parar_renovacao') && d.renovacoes.some(function (r) { return r.status !== 'cancelada' && r.status !== 'pendente' && !r.stop_asked_at; })) actions.append(T.button('Desligar renovação', async function () { var why = await reason('O Mercado Pago deixa de cobrar este cliente. O período já pago continua valendo.', 'Desligar'); if (why) act('parar_renovacao', { motivo: why }, 'Renovação automática desligada.'); }, 'btn btn-ghost'));
      actions.append(T.button('Conferir pagamento', function () { act('conferir_pagamento', {}, 'Pagamento conferido no Mercado Pago.'); }, 'btn btn-ghost'));
      box.push(actions);
    }
    box.push(el('h3', '', 'Publicações'), table(d.publicacoes, DEPLOY, 'Nenhuma publicação.'), el('h3', '', 'Pagamentos'), table(d.pedidos, ORDER, 'Nenhum pagamento.'),
      el('h3', '', 'Renovação automática'), table(d.renovacoes, RENEWAL, 'Nunca foi ligada.'));
    if (can('devolver')) box.push(el('h3', '', 'Dinheiro que pode ser devolvido'), table(d.devolviveis, [['Entrou em', function (x) { return when(x.created_at); }], ['Nº no Mercado Pago', function (x) { return x.payment_id; }], ['Observação', function (x) { return x.outcome === 'liberado' ? '' : name(x.outcome); }], ['Devolver', function (x) { return giveBack(Object.assign({ project_id: id }, x), function (now) { render(project(now)); }); }]], 'Nada para devolver.'));
    box.push(
      el('h3', '', 'Domínios'), table(d.dominios, LISTS.dominios[1].filter(function (c) { return c[0] !== 'Projeto'; }), 'Nenhum domínio próprio.'), el('h3', '', 'Eventos'), table(d.eventos, EVENT, 'Nenhum evento.'));
    return box;
  }

  /* ---------- Navegação ---------- */
  function render(parts) { body.replaceChildren.apply(body, parts); }
  /* where: 'entrar' (e-mail e senha), 'codigo' (celular) ou 'dentro' */
  function show(where) {
    login.hidden = where !== 'entrar'; code.hidden = where !== 'codigo'; nav.hidden = where !== 'dentro'; out.hidden = where === 'entrar';
    if (where === 'dentro') return;
    me = null; turn += 1; render([]); nav.replaceChildren();
    document.querySelectorAll('dialog[open]').forEach(function (d) { if (!d.querySelector('#ad-again')) d.close(); });
  }
  /* Segundo passo: o código do celular e, na primeira vez, o cadastro dele. */
  async function door(step) {
    show('codigo');
    $('ad-new').hidden = step !== 'cadastrar';
    $('ad-digits').value = '';
    if (step === 'cadastrar') {
      made = await api('POST', { acao: 'codigo_novo' });
      $('ad-qr').src = 'data:image/svg+xml,' + encodeURIComponent(made.desenho);
      $('ad-key').textContent = made.chave;
    } else $('ad-digits').focus();
  }
  /* O menu só mostra o que a função da pessoa permite. */
  async function enter(known) {
    var state = known || await api('GET', { acao: 'eu' });
    if (state.passo !== 'aberto') { await door(state.passo); return tell(''); }
    me = state;
    show('dentro');
    nav.replaceChildren();
    Object.keys(SECTIONS).filter(can).forEach(function (k) { var a = el('a', '', SECTIONS[k]); a.href = '#' + k; nav.append(a); });
    await go();
  }
  async function go() {
    var mine = ++turn, raw = location.hash.slice(1) || 'resumo', kind = raw.split(/[/?]/)[0], query = new URLSearchParams(raw.split('?')[1] || '');
    if (!can(kind)) kind = can('resumo') ? 'resumo' : 'projetos';
    nav.querySelectorAll('a').forEach(function (a) { if (a.hash === '#' + (kind === 'projeto' ? 'projetos' : kind === 'revisao' ? 'revisoes' : kind)) { a.setAttribute('aria-current', 'page'); nav.scrollLeft = a.offsetLeft - nav.offsetLeft - 20; } else a.removeAttribute('aria-current'); });
    tell(kind === 'pronto' ? 'Testando cada serviço de verdade. Leva alguns segundos...' : 'Carregando...');
    try {
      var data = await api('GET', kind === 'projeto' ? { acao: 'projeto', id: raw.split('/')[1] || '' } : kind === 'revisao' ? { acao: kind, pedido: raw.split('/')[1] || '' } : Object.assign({ acao: kind }, Object.fromEntries(query)));
      if (mine !== turn) return;
      render(kind === 'resumo' ? summary(data) : kind === 'pronto' ? ready(data) : kind === 'equipe' ? team(data) : kind === 'ia' ? ai(data) : kind === 'precos' ? prices(data) : kind === 'acessos' ? access(data) : kind === 'projeto' ? project(data) : kind === 'revisao' ? review(data) : list(kind, data, query));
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
  code.addEventListener('submit', async function (e) {
    e.preventDefault();
    var b = code.querySelector('button:not([type])');
    b.disabled = true; tell('Conferindo...');
    try { var state = await verify($('ad-digits').value); $('ad-key').textContent = ''; $('ad-qr').removeAttribute('src'); await enter(state); } catch (error) { $('ad-digits').value = ''; tell(error.message, true); }
    b.disabled = false;
  });
  $('ad-copy').addEventListener('click', async function () {
    try { await navigator.clipboard.writeText($('ad-key').textContent); tell('Chave copiada.'); } catch (e) { getSelection().selectAllChildren($('ad-key')); tell('Chave selecionada. Copie pelo menu do aparelho.'); }
  });
  /* 30 minutos sem tocar na tela: o servidor já não aceita, e os dados dos clientes não ficam à vista */
  var idle;
  function awake() { clearTimeout(idle); idle = setTimeout(function () { if (me) { door('codigo'); tell('O painel fechou porque ficou 30 minutos parado.'); } }, 30 * 60000); }
  ['pointerdown', 'keydown'].forEach(function (k) { document.addEventListener(k, awake, { passive: true }); });
  out.addEventListener('click', async function () { turn += 1; try { await auth.signOut(); made = null; show('entrar'); tell('Você saiu.'); } catch (e) { tell(e.message, true); } });
  window.addEventListener('hashchange', function () { if (!nav.hidden) go(); });
  (async function () {
    try { if (await auth.getSession()) await enter(); else show('entrar'); } catch (e) { if (code.hidden) show('entrar'); tell(e.message, true); }
  })();
})();
