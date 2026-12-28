/* Minha conta: preenche as seções com o que o servidor guarda e cuida de cada ação. Nada aqui é inventado:
   sem conta aberta, ou sem resposta do servidor, a seção diz isso. */
(function () {
  'use strict';
  var LKS = window.LKS, N = LKS.nuvem, T = LKS.tela, auth = window.LKSAuth, el = T.el;
  if (!N || !auth) return;
  function $(id) { return document.getElementById(id); }
  var view = $('view-conta'), user = null, A = null, at = 0, external = {}, dirty = false, saving = 0;

  /* ---------- Textos ---------- */
  var NOTICES = {
    no_ar: ['Site no ar', 'a-certo'], voltou: ['Site de volta ao ar', 'a-certo'], falha: ['A publicação precisa de atenção', 'a-alerta'], suspenso_pagamento: ['Site fora do ar por falta de pagamento', 'a-alerta'], suspenso: ['Site suspenso pela LKS', 'a-alerta'],
    dominio_ativo: ['Domínio ligado', 'a-conexoes'], vence: ['O plano está para vencer', 'a-planos'], venceu: ['O plano venceu', 'a-alerta'], renova: ['Renovação automática chegando', 'a-planos'], encerra: ['Últimos dias do plano', 'a-planos'],
    renovacao_ativa: ['Renovação automática ligada', 'a-planos'], renovacao_parou: ['Renovação automática desligada', 'a-alerta'], renovacao_recusada: ['O cartão não passou', 'a-alerta'], plano_cancelado: ['Plano cancelado', 'a-planos'],
    devolvido: ['Pagamento devolvido', 'a-planos'], devolucao_recusada: ['Resposta sobre a devolução', 'a-planos'], pagamento_aprovado: ['Pagamento confirmado', 'a-certo'], pagamento_recusado: ['Pagamento recusado', 'a-alerta'], pagamento_contestado: ['Pagamento contestado', 'a-alerta'],
    pedido: ['Pedido novo na sua loja', 'a-certo'], acesso: ['Novo acesso à sua conta', 'a-seguranca'], conexao: ['Conta conectada', 'a-conexoes']
  };
  var ACTIONS = {
    acesso_encerrado: 'Aparelho desconectado', dados_exportados: 'Cópia dos dados baixada', duas_etapas_ligadas: 'Código no celular ligado', duas_etapas_desligadas: 'Código no celular desligado', email_contato_ligado: 'E-mail de avisos confirmado', email_contato_desligado: 'E-mail de avisos retirado',
    devolucao_pedida: 'Devolução pedida', dominio_pedido: 'Domínio pedido', endereco: 'Endereço do site escolhido', pedido_criado: 'Pagamento iniciado', plano_cancelado: 'Plano cancelado', plano_retomado: 'Plano retomado', projeto_excluido: 'Projeto excluído', projeto_recuperado: 'Projeto recuperado',
    publicacao: 'Publicação pedida', renovacao_pedida: 'Renovação automática pedida', despublicar: 'Site tirado do ar', dominio_removido: 'Domínio retirado'
  };
  var PAY = { aprovado: 'Aprovado', pendente: 'Aguardando pagamento', recusado: 'Recusado', estornado: 'Devolvido', contestado: 'Contestado' };
  var HOW = { pix: 'Pix', credit_card: 'Cartão de crédito', debit_card: 'Cartão de débito', account_money: 'Saldo do Mercado Pago', ticket: 'Boleto' };
  var ASKED = { aberto: 'Em análise', devolvido: 'Devolvida', recusado: 'Recusada' };
  var DOMAIN = { aguardando_dns: 'Falta apontar o domínio', emitindo_certificado: 'Preparando o certificado de segurança', ativo: 'Ligado' };
  /* Serviços de fora. Para incluir outro, basta uma linha: o botão só aparece quando o provedor está ligado no servidor de login. */
  var SERVICES = {
    google: { name: 'Google', does: 'Entrar com um toque, sem senha. Serve para Gmail e Google Workspace.', manage: 'https://myaccount.google.com/connections', fill: true, path: 'M20.5 12.2c0-.6-.1-1.1-.2-1.7H12v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.6-3.9 2.6-6.5zM12 21c2.4 0 4.5-.8 6-2.2l-2.9-2.2a5.4 5.4 0 0 1-8.1-2.9H4v2.3A9 9 0 0 0 12 21zM7 13.7a5.4 5.4 0 0 1 0-3.4V8H4a9 9 0 0 0 0 8zM12 6.6c1.3 0 2.5.5 3.4 1.3L18 5.3A9 9 0 0 0 4 8l3 2.3a5.4 5.4 0 0 1 5-3.7z' },
    azure: { name: 'Microsoft', does: 'Entrar com um toque. Serve para Outlook e contas de empresa.', manage: 'https://account.live.com/consent/Manage', fill: true, path: 'M4 4h7.5v7.5H4zM12.5 4H20v7.5h-7.5zM4 12.5h7.5V20H4zM12.5 12.5H20V20h-7.5z' },
    github: { name: 'GitHub', does: 'Para quem programa: entrar com um toque. A LKS não vê os seus repositórios.', manage: 'https://github.com/settings/applications', path: 'M8.5 8l-4 4 4 4M15.5 8l4 4-4 4M13.5 6l-3 12' }
  };
  var coin; /* montar o formato é caro no celular: um só, e na primeira vez que precisar */
  function money(cents) { coin = coin || new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }); return coin.format(cents / 100); }
  function size(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' bytes'; }
  function zone() { return (A && A.perfil.timezone) || undefined; }
  function day(v) { return new Date(v).toLocaleDateString('pt-BR', { timeZone: zone() }); }
  function when(v) { return new Date(v).toLocaleString('pt-BR', { timeZone: zone(), day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function many(n, one, more) { return n + ' ' + (n === 1 ? one : more); }
  function planName(p) { return p === 'dominio' ? 'Anual com domínio próprio' : p === 'mensal' ? 'Mensal' : 'Sem plano'; }

  /* ---------- Peças ---------- */
  function fill(id, nodes, empty) { var box = $(id); box.replaceChildren.apply(box, nodes.length || !empty ? nodes : [el('li', 'acc-none', empty)]); }
  function item(icon, title, text, tail) {
    var li = el('li'), info = el('div');
    if (icon) li.append(T.icon(icon));
    info.append(el('strong', '', title));
    [].concat(text || []).filter(Boolean).forEach(function (t) { info.append(el('span', '', t)); });
    li.append(info);
    [].concat(tail || []).filter(Boolean).forEach(function (n) { li.append(n); });
    return li;
  }
  function tag(text, kind) { return el('em', 'acc-tag' + (kind ? ' is-' + kind : ''), text); }
  function soft(label, work) { return T.button(label, work, 'lks-link'); }
  /* Janela pequena. build recebe o corpo e a função que fecha. */
  function dialog(title, build) {
    var box = el('dialog', 'st-dialog is-small acc-dialog'), head = el('div', 'st-dialog-head'), body = el('div', 'st-dialog-body');
    head.append(el('h2', '', title), T.iconButton('i-close', 'Fechar', function () { box.close(); }));
    box.append(head, body);
    box.addEventListener('close', function () { box.remove(); });
    build(body, function () { box.close(); });
    document.body.append(box);
    box.showModal();
    return box;
  }
  /* Formulário dentro da janela: um aviso, um botão travado enquanto espera. */
  function ask(body, fields, label, work) {
    var form = el('form', 'acc-ask'), bad = el('p', 'sp-error'), ok = el('button', 'btn btn-primary', label), inputs = {};
    form.noValidate = true;
    bad.setAttribute('role', 'alert');
    fields.forEach(function (f, i) {
      var input = el('input'), name = el('label', '', f.label);
      input.id = name.htmlFor = 'acc-ask-' + i;
      Object.assign(input, f.set);
      if (f.numeric) input.inputMode = 'numeric';
      inputs[f.key] = input;
      form.append(name, input);
    });
    form.append(bad, ok);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      ok.disabled = true;
      bad.textContent = 'Aguarde...';
      var values = {};
      Object.keys(inputs).forEach(function (k) { values[k] = inputs[k].value; });
      try { await work(values, inputs); bad.textContent = ''; } catch (error) { bad.textContent = error.message; }
      ok.disabled = false;
    });
    body.append(form);
    return inputs;
  }
  async function busy(button, work) {
    if (button.disabled) return;
    button.disabled = true;
    button.classList.add('is-busy');
    try { await work(); } catch (e) { T.toast(e.message); }
    button.disabled = false;
    button.classList.remove('is-busy');
  }
  function on(id, work) { $(id).addEventListener('click', function (e) { busy(e.currentTarget, work); }); }

  /* ---------- Estado da conexão ---------- */
  function sync() {
    var box = $('c-estado'), off = !navigator.onLine;
    box.hidden = !user;
    box.dataset.estado = off ? 'fora' : saving ? 'salvando' : A ? 'certo' : 'salvando';
    box.textContent = off ? 'Sem internet' : saving ? 'Salvando...' : A ? 'Tudo salvo' : 'Buscando...';
  }
  function trouble(text) { var box = $('c-problema-rede'); box.hidden = !text; box.firstElementChild.textContent = text || ''; if (text) $('c-estado').hidden = true; }
  async function post(data) {
    saving += 1; sync();
    try {
      var fresh = await N.api('POST', 'conta', data);
      if (fresh.perfil && user) { A = fresh; at = Date.now(); draw(); }
      return fresh;
    } finally { saving -= 1; sync(); }
  }
  var loading = null;
  function load() {
    if (!user) return Promise.resolve();
    if (loading) return loading;
    var who = user;
    if (!A) view.setAttribute('aria-busy', 'true');
    trouble('');
    loading = N.api('GET', 'conta', { acao: 'ver' }).then(function (fresh) {
      if (user !== who) return;
      var first = !A;
      A = fresh; at = Date.now();
      if (first) meet();
      draw();
    }).catch(function (e) { if (user === who && e.code !== 'code_required') trouble(e.message); }).finally(function () { loading = null; view.removeAttribute('aria-busy'); sync(); });
    sync();
    return loading;
  }
  /* Primeira vez neste acesso: vale a aparência guardada na conta; se ainda não há, a deste aparelho sobe. */
  function meet() {
    if (Object.keys(A.preferencias).length) LKS.conta.usePrefs(A.preferencias);
    else N.api('POST', 'conta', { acao: 'preferencias', prefs: LKS.conta.prefs() }).catch(function () { /* sobe na próxima mudança */ });
  }
  document.addEventListener('lks:pref', function (e) { if (user) post({ acao: 'preferencias', prefs: e.detail }).then(function () { if (A) Object.assign(A.preferencias, e.detail); }).catch(function (error) { T.toast('Mudou neste aparelho, mas não foi salvo na conta. ' + error.message); }); });

  /* ---------- Desenho ---------- */
  function draw() {
    links(); options();
    if (!A) return;
    var p = A.projetos, live = p.filter(function (x) { return x.no_ar; }), paid = p.filter(function (x) { return x.plan && x.paid_until && Date.parse(x.paid_until) > Date.now(); }), name = A.perfil.display_name || A.email;
    /* topo */
    $('lks-account-name').textContent = name;
    LKS.conta.letter();
    photo($('c-foto-topo'));
    $('c-foto-ver').replaceChildren(A.foto ? photo(el('img')) : el('b', '', (name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase()));
    $('c-foto-tirar').hidden = !A.foto;
    $('lks-account-status').textContent = A.email_confirmado ? 'Confirmado' : 'Aguardando confirmação';
    $('c-tipo').textContent = A.equipe ? 'Equipe LKS' : paid.length ? many(paid.length, 'site com plano', 'sites com plano') : 'Gratuito';
    $('c-desde').textContent = day(A.criada);
    var safe = [[A.email_confirmado, 'E-mail confirmado', 'Falta confirmar o e-mail'], [A.duas_etapas, 'Código no celular ligado', 'Código no celular desligado']], good = safe.filter(function (s) { return s[0]; }).length;
    $('c-selo').textContent = good === 2 ? 'Forte' : good ? 'Boa' : 'Fraca';
    $('c-selo').dataset.nivel = good;

    /* resumo */
    var next = A.assinaturas.filter(function (s) { return s.status === 'ativa' && !s.parando && s.next_at; }).sort(function (a, b) { return Date.parse(a.next_at) - Date.parse(b.next_at); })[0], due = paid.slice().sort(function (a, b) { return Date.parse(a.paid_until) - Date.parse(b.paid_until); })[0];
    var bytes = p.reduce(function (n, x) { return n + Number(x.bytes); }, 0), files = p.reduce(function (n, x) { return n + Number(x.fotos); }, 0), visits = p.reduce(function (n, x) { return n + Number(x.acessos); }, 0);
    fill('c-resumo', [
      ['a-projetos', 'Projetos', p.length, 'projetos'], ['a-certo', 'No ar', live.length, 'projetos'], ['i-edit', 'Em desenvolvimento', p.length - live.length, 'projetos'],
      ['a-planos', next ? 'Próxima cobrança' : 'Próximo vencimento', next ? day(next.next_at) : due ? day(due.paid_until) : 'Nenhum', 'planos'], ['a-geral', 'Acessos em 30 dias', visits.toLocaleString('pt-BR'), 'projetos'], ['a-armazenamento', 'Espaço usado', size(bytes), 'armazenamento']
    ].map(function (s) { var li = el('li', 'acc-stat'), b = el('button'); b.type = 'button'; b.dataset.aba = s[3]; b.append(T.icon(s[0]), el('span', '', s[1]), el('strong', '', String(s[2]))); li.append(b); return li; }));
    var list = el('ul', 'acc-list');
    safe.forEach(function (s) { list.append(item(s[0] ? 'a-certo' : 'a-alerta', s[0] ? s[1] : s[2])); });
    var go = el('button', 'btn btn-ghost', good === 2 ? 'Ver segurança' : 'Melhorar a proteção');
    go.type = 'button'; go.dataset.aba = 'seguranca';
    $('c-protecao').replaceChildren(list, go);

    /* avisos */
    var fresh = A.avisos.filter(function (n) { return !n.lido; }).length, badge = $('c-novos');
    badge.hidden = !fresh;
    badge.textContent = fresh ? String(fresh) : '';
    if (fresh) badge.setAttribute('aria-label', many(fresh, 'aviso novo', 'avisos novos'));
    fill('c-ultimos', A.avisos.slice(0, 3).map(notice), 'Nenhum aviso ainda.');
    fill('c-avisos', A.avisos.map(notice), 'Nenhum aviso por enquanto.');
    $('c-avisos-acoes').hidden = !A.avisos.length;
    $('c-lidos').hidden = !fresh;
    ['sites', 'loja', 'dominios'].forEach(function (k) { $('c-m-' + k).checked = A.email_desligado.indexOf(k) < 0; });
    $('c-m-novidades').checked = Boolean(A.novidades);
    $('c-emails-aviso').hidden = A.email_ligado;
    $('c-emails-aviso').textContent = 'O envio de e-mails da LKS ainda não foi ligado. Por enquanto, tudo aparece só aqui. As suas escolhas já ficam guardadas.';
    $('c-consentimento').textContent = A.novidades ? 'Você autorizou receber novidades da LKS por e-mail em ' + day(A.novidades) + '.' : 'Você não autorizou receber novidades por e-mail. A LKS só avisa sobre os seus sites, pagamentos e conta.';

    /* perfil: não mexe no que a pessoa está escrevendo */
    if (!dirty) paint();
    $('c-email-texto').textContent = A.email + (A.novo_email ? '. Falta abrir os links enviados para mudar para ' + A.novo_email + '.' : A.email_confirmado ? '. Confirmado.' : '. Aguardando confirmação.');

    /* segurança */
    $('c-etapas-texto').textContent = A.duas_etapas ? 'Ligado. Para entrar, a senha sozinha não basta: é preciso o código do aplicativo no seu celular.' : 'Desligado. Com ele, mesmo quem descobrir a sua senha não entra. Precisa de um aplicativo de códigos, como o Google Authenticator, que é gratuito.';
    $('c-etapas').textContent = A.duas_etapas ? 'Desligar' : 'Ligar código no celular';
    $('lks-auth-others').hidden = A.acessos.length < 2;
    fill('c-acessos', A.acessos.map(function (s) {
      return item('i-celular', s.aparelho, ['Entrou em ' + when(s.created_at), 'Último uso em ' + when(s.ultimo)], s.este ? tag('Este aparelho', 'ok') : soft('Encerrar', async function (e) {
        var b = e.currentTarget;
        if (await T.ask('Encerrar o acesso de "' + s.aparelho + '"? Quem estiver usando precisa entrar de novo.', 'Encerrar')) busy(b, async function () { await post({ acao: 'acesso_encerrar', id: s.id }); T.toast('Acesso encerrado.'); });
      }));
    }), 'Nenhum acesso encontrado.');
    fill('c-historico', A.historico.filter(function (h) { return ACTIONS[h.action]; }).map(function (h) { return item('', ACTIONS[h.action] + (h.result === 'ok' ? '' : ' (não concluído)'), [h.title, when(h.at)]); }), 'Nada por enquanto.');

    /* planos */
    var plans = p.filter(function (x) { return x.plan; });
    $('c-planos').replaceChildren.apply($('c-planos'), plans.map(function (x) {
      var card = el('div', 'acc-card acc-plan'), auto = A.assinaturas.filter(function (s) { return s.project_id === x.id; })[0], over = !x.paid_until || Date.parse(x.paid_until) < Date.now();
      card.append(el('h3', '', x.title), tag(over ? 'Vencido' : 'Em dia', over ? 'bad' : 'ok'), el('p', '', planName(x.plan) + (x.paid_until ? '. ' + (over ? 'Venceu' : 'Vale') + (over ? ' em ' : ' até ') + day(x.paid_until) + '.' : '.') + (x.desde ? ' Contratado em ' + day(x.desde) + '.' : '')),
        el('p', '', auto && !auto.parando ? (auto.status === 'pausada' ? 'Renovação automática pausada pelo Mercado Pago.' : 'Próxima cobrança: ' + money(auto.amount_cents) + (auto.next_at ? ' em ' + day(auto.next_at) : '') + '.') : 'Sem renovação automática: nada é cobrado sozinho.'),
        T.button('Gerenciar plano', function () { LKS.publicar.open(x.id); }, 'btn btn-ghost'));
      return card;
    }));
    if (!plans.length) $('c-planos').append(el('p', 'acc-none', 'Você ainda não tem nenhum plano. Criar e salvar sites não custa nada: só se paga para publicar.'));
    fill('c-pagamentos', A.pedidos.map(function (o) {
      return item('', money(o.amount_cents) + ' · ' + (o.project_title || 'Projeto apagado'), [o.description, when(o.paid_at || o.created_at) + (HOW[o.payment_method] ? ' · ' + HOW[o.payment_method] : '')], [tag(o.refunded_cents > 0 && o.status === 'aprovado' ? 'Devolvido em parte' : PAY[o.status] || o.status, o.status === 'aprovado' ? 'ok' : o.status === 'pendente' ? '' : 'bad'), o.paid_at && o.payment_id ? soft('Comprovante', function () { receipt(o); }) : null]);
    }), 'Nenhum pagamento feito.');
    var asked = A.solicitacoes.map(function (r) { return item('', r.project_title || 'Projeto apagado', ['Pedido em ' + day(r.created_at) + ': ' + (r.reason || 'sem motivo escrito'), r.answer && 'Resposta: ' + r.answer], tag(ASKED[r.status] || r.status)); });
    $('c-devolucoes-caixa').hidden = !asked.length;
    fill('c-devolucoes', asked);
    fill('c-solicitacoes', asked.map(function (n) { return n.cloneNode(true); }), 'Nenhuma. Pedidos de devolução aparecem aqui; mensagens do formulário são respondidas por e-mail.');

    /* domínios e espaço */
    $('c-dominios-caixa').hidden = !A.dominios.length;
    fill('c-dominios', A.dominios.map(function (d) { return item('a-conexoes', d.host, DOMAIN[d.status] || d.status, soft('Abrir', function () { LKS.publicar.open(d.project_id); })); }));
    $('c-qr').hidden = !live.length;
    var box = $('c-espaco'), bar = el('progress'), L = A.limites, by = el('ul', 'acc-list');
    bar.max = L.bytes; bar.value = bytes; bar.setAttribute('aria-label', 'Espaço usado');
    p.filter(function (x) { return x.fotos; }).sort(function (a, b) { return b.bytes - a.bytes; }).forEach(function (x) { by.append(item('i-image', x.title, many(x.fotos, 'foto', 'fotos') + ' de ' + L.fotos_por_projeto + ' · ' + size(Number(x.bytes)) + ' de ' + size(L.bytes_por_projeto), soft('Gerenciar', function (e) { busy(e.currentTarget, function () { return N.open(x.id); }); }))); });
    box.replaceChildren(el('h3', '', 'Na sua conta'), el('p', 'acc-big', size(bytes) + ' de ' + size(L.bytes)), bar, el('p', '', many(files, 'foto guardada', 'fotos guardadas') + '. ' + p.length + ' de ' + L.projetos + ' projetos. Fotos trocadas ficam enquanto uma versão antiga do site ainda as usa.'), by);
    sync();
  }
  function photo(img) { img.alt = ''; img.hidden = !A.foto; if (A.foto) img.src = A.foto; else img.removeAttribute('src'); return img; }
  function notice(n) {
    var k = NOTICES[n.kind] || ['Aviso', 'a-avisos'], d = n.detail || {}, name = n.kind === 'acesso' ? d.aparelho : n.kind === 'conexao' ? (SERVICES[d.servico] || { name: d.servico }).name : d.dominio || n.title, open = n.project_id && A.projetos.some(function (p) { return p.id === n.project_id; });
    var li = item(k[1], k[0], [name, d.centavos ? money(d.centavos) : '', when(n.created_at)], open ? soft('Abrir', function () { LKS.publicar.open(n.project_id); }) : null);
    if (n.kind === 'acesso') { var b = soft('Não fui eu', function () { /* data-aba leva até lá */ }); b.dataset.aba = 'seguranca'; li.append(b); }
    if (!n.lido) li.classList.add('is-new');
    return li;
  }

  /* Preços de verdade: os mesmos que o pagamento cobra */
  function options() {
    var P = LKS.precos;
    $('c-opcoes').replaceChildren.apply($('c-opcoes'), [
      ['Criar e salvar', 'Grátis', ['Até 20 projetos na conta', '200 MB para fotos', 'Versões guardadas'], null],
      ['Publicar com plano mensal', money(P.publicacao) + ' uma vez + ' + money(P.hospedagemMes) + ' por mês', ['Endereço da LKS', 'Hospedagem e certificado de segurança', 'Cancele quando quiser'], 1],
      ['Publicar com domínio próprio', money(P.publicacao) + ' uma vez + ' + money(P.dominioAno) + ' por ano', ['O seu endereço, como loja.com.br', 'Sem mensalidade', 'Hospedagem e certificado de segurança'], 1]
    ].map(function (o) {
      var card = el('div', 'acc-card'), ul = el('ul');
      o[2].forEach(function (t) { var li = el('li'); li.append(T.icon('a-certo'), t); ul.append(li); });
      card.append(el('h3', '', o[0]), el('p', 'acc-price', o[1]), ul);
      return card;
    }));
    $('c-faq-preco').textContent = 'Publicar custa ' + money(P.publicacao) + ', uma vez por site, mais ' + money(P.hospedagemMes) + ' por mês ou ' + money(P.dominioAno) + ' por ano com domínio próprio.';
  }
  document.addEventListener('lks:precos', options);

  /* ---------- Contas conectadas ---------- */
  function picture(s) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', s.path);
    if (!s.fill) svg.setAttribute('class', 'is-line');
    svg.append(path);
    var box = el('span', 'acc-way'); box.append(svg);
    return box;
  }
  function links() {
    var cards = Object.keys(SERVICES).map(function (key) {
      var s = SERVICES[key], mine = A && A.conexoes.filter(function (c) { return c.servico === key; })[0], ready = external[key] === true, li = el('li', 'acc-link'), info = el('div'), row = el('div', 'acc-row');
      li.dataset.servico = key;
      info.append(el('strong', '', s.name), el('span', '', s.does));
      if (mine) {
        info.append(el('span', 'acc-since', (mine.nome ? mine.nome + ' · ' : '') + 'conectada em ' + day(mine.desde)));
        var manage = el('a', 'lks-link', 'Gerenciar permissões');
        manage.href = s.manage; manage.target = '_blank'; manage.rel = 'noopener noreferrer';
        row.append(manage, soft('Desconectar', function (e) { cut(key, e.currentTarget); }));
      } else if (ready && user) row.append(T.button('Conectar', function (e) { join(key, e.currentTarget); }, 'btn btn-ghost'));
      li.append(picture(s), info, tag(mine ? 'Conectada' : ready ? (user ? 'Não conectada' : 'Entre na conta para conectar') : 'Disponível após configuração', mine ? 'ok' : ''));
      if (row.childNodes.length) li.append(row);
      return li;
    });
    /* e-mail que recebe os avisos: separado do e-mail de entrada, confirmado por código, sem senha */
    var li = el('li', 'acc-link'), info = el('div'), row = el('div', 'acc-row'), c = A && A.contato, ready = A && A.email_ligado;
    li.dataset.servico = 'email';
    info.append(el('strong', '', 'E-mail para avisos'), el('span', '', 'Receba os avisos da LKS em outro e-mail. Não muda o e-mail com que você entra.'));
    if (c && c.email) { info.append(el('span', 'acc-since', c.email + ' · confirmado em ' + day(c.desde))); row.append(soft('Trocar', contact), soft('Desconectar', async function (e) { var b = e.currentTarget; if (await T.ask('Parar de usar ' + c.email + '? Os avisos voltam para ' + A.email + '.', 'Desconectar')) busy(b, async function () { await post({ acao: 'contato_tirar' }); T.toast('E-mail de avisos desconectado.'); }); })); }
    else if (ready) row.append(T.button(c.esperando ? 'Digitar o código' : 'Conectar', contact, 'btn btn-ghost'));
    li.append(picture({ path: 'M3 6h18v12H3zM3 7l9 6.5L21 7' }), info, tag(c && c.email ? 'Conectado' : ready ? (c.esperando ? 'Falta o código' : 'Não conectado') : A ? 'Disponível após configuração' : auth.isConfigured() ? 'Entre na conta para conectar' : 'Disponível após configuração', c && c.email ? 'ok' : ''));
    if (row.childNodes.length) li.append(row);
    cards.splice(1, 0, li);
    fill('c-conexoes', cards);
  }
  async function join(key, button) {
    var s = SERVICES[key];
    if (!(await T.ask('Conectar a sua conta ' + s.name + '? Você confirma na página da própria ' + s.name + '. A LKS recebe só o seu nome, e-mail e foto. Não lê mensagens nem arquivos, e você desconecta quando quiser.', 'Continuar'))) return;
    busy(button, function () { return auth.link(key, location.origin + '/?conta=conectada'); });
  }
  async function cut(key, button) {
    if (!(await T.ask('Desconectar ' + SERVICES[key].name + '? Você deixa de entrar por ela e passa a usar o e-mail e a senha. Seus projetos não mudam.', 'Desconectar'))) return;
    busy(button, async function () { await auth.unlink(key); await load(); T.toast(SERVICES[key].name + ' desconectada.'); });
  }
  function contact() {
    dialog('E-mail para avisos', function (body, close) {
      function code() {
        body.replaceChildren(el('p', 'st-small', 'Enviamos um código de 6 números para ' + A.contato.esperando + '. Ele vale por 15 minutos.'));
        ask(body, [{ key: 'codigo', label: 'Código', numeric: true, set: { maxLength: 7, autocomplete: 'one-time-code' } }], 'Confirmar', async function (v) { await post({ acao: 'contato_confirmar', codigo: v.codigo }); close(); T.toast('Pronto: os avisos chegam em ' + A.contato.email + '.'); }).codigo.focus();
        body.append(soft('Usar outro e-mail', email));
      }
      function email() {
        body.replaceChildren(el('p', 'st-small', 'A LKS envia um código para confirmar que o e-mail é seu. Nunca pedimos a senha dele.'));
        ask(body, [{ key: 'email', label: 'E-mail que vai receber os avisos', set: { type: 'email', maxLength: 254, autocomplete: 'email' } }], 'Enviar código', async function (v) { await post({ acao: 'contato_pedir', email: v.email }); code(); });
      }
      if (A.contato.esperando) code(); else email();
    });
  }

  /* ---------- Perfil ---------- */
  var form = $('c-perfil'), FIELDS = { nome: 'display_name', nome_completo: 'full_name', telefone: 'phone', empresa: 'company', nome_comercial: 'trade_name', pais: 'country', estado: 'state', cidade: 'city', fuso: 'timezone' };
  (function zones() {
    var select = $('p-fuso'), all = [], brazil = ['America/Sao_Paulo', 'America/Bahia', 'America/Fortaleza', 'America/Recife', 'America/Belem', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Rio_Branco', 'America/Noronha'];
    try { all = Intl.supportedValuesOf('timeZone'); } catch (e) { /* navegador antigo: só os do Brasil */ }
    select.add(new Option('O deste aparelho', ''));
    brazil.concat(all.filter(function (z) { return brazil.indexOf(z) < 0; })).forEach(function (z) { select.add(new Option(z.replace(/_/g, ' '), z)); });
  })();
  function values() { var v = {}; Object.keys(FIELDS).forEach(function (k) { v[k] = form.elements[k].value.trim(); }); return v; }
  function mark() {
    var v = values();
    dirty = Boolean(A) && Object.keys(FIELDS).some(function (k) { return (k === 'telefone' ? v[k].replace(/\D/g, '') : v[k]) !== A.perfil[FIELDS[k]]; });
    $('c-perfil-salvar').disabled = $('c-perfil-cancelar').disabled = !dirty;
    $('c-perfil-barra').classList.toggle('is-dirty', dirty);
    $('c-perfil-aviso').textContent = dirty ? 'Alterações não salvas' : 'Tudo salvo';
  }
  function paint() {
    Object.keys(FIELDS).forEach(function (k) { form.elements[k].value = A.perfil[FIELDS[k]]; });
    form.elements.nome.removeAttribute('aria-invalid');
    $('c-perfil-erro').textContent = '';
    mark();
  }
  form.addEventListener('input', mark);
  $('c-perfil-cancelar').addEventListener('click', paint);
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    var v = values(), bad = $('c-perfil-erro'), save = $('c-perfil-salvar');
    form.elements.nome.toggleAttribute('aria-invalid', !v.nome);
    if (!v.nome) { bad.textContent = 'Escreva um nome de exibição.'; form.elements.nome.focus(); return; }
    save.disabled = true;
    save.classList.add('is-busy');
    bad.textContent = '';
    try {
      dirty = false;
      await post(Object.assign({ acao: 'perfil' }, v));
      auth.rename(A.perfil.display_name).catch(function () { /* o nome certo já está na conta */ });
      T.toast('Perfil salvo.');
    } catch (error) { bad.textContent = error.message; }
    save.classList.remove('is-busy');
    mark();
  });
  LKS.conta.guard = async function () {
    if (!dirty) return true;
    if (!(await T.ask('Você mudou o perfil e não salvou. Sair sem salvar?', 'Sair sem salvar'))) return false;
    paint();
    return true;
  };
  addEventListener('beforeunload', function (e) { if (dirty) e.preventDefault(); });

  /* a foto é cortada em quadrado e diminuída aqui mesmo: o servidor recebe um arquivo pequeno, sem os dados escondidos da câmera */
  on('c-foto', async function () { $('c-foto-arquivo').click(); });
  $('c-foto-arquivo').addEventListener('change', function (e) {
    var file = e.target.files[0];
    e.target.value = '';
    if (file) busy($('c-foto'), async function () {
      var img;
      try { img = await createImageBitmap(file); } catch (error) { throw new Error('Não foi possível abrir esta imagem. Use JPG, PNG ou WebP.'); }
      var side = Math.min(img.width, img.height), canvas = el('canvas'), x;
      canvas.width = canvas.height = 256;
      x = canvas.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, 256, 256);
      x.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
      await post({ acao: 'foto', data: canvas.toDataURL('image/jpeg', 0.85) });
      T.toast('Foto alterada.');
    });
  });
  on('c-foto-tirar', async function () { if (await T.ask('Tirar a sua foto?', 'Tirar foto')) { await post({ acao: 'foto', data: null }); T.toast('Foto retirada.'); } });
  on('c-email-trocar', async function () {
    dialog('Trocar o e-mail de entrada', function (body, close) {
      body.append(el('p', 'st-small', 'Enviamos um link de confirmação. A troca só vale depois que ele for aberto; até lá, você continua entrando com ' + A.email + '.'));
      var fields = [{ key: 'email', label: 'E-mail novo', set: { type: 'email', maxLength: 254, autocomplete: 'email' } }];
      if (A.tem_senha) fields.push({ key: 'senha', label: 'Sua senha, para confirmar que é você', set: { type: 'password', maxLength: 128, autocomplete: 'current-password' } });
      ask(body, fields, 'Enviar confirmação', async function (v) {
        var after = await auth.changeEmail(A.email, v.email, A.tem_senha ? v.senha : null, location.origin + '/?conta=email');
        close();
        if (after.email !== A.email) $('lks-account-detail').textContent = after.email;
        T.toast(after.email !== A.email ? 'E-mail trocado.' : 'Enviamos o link de confirmação. Olhe também o e-mail antigo.');
        await load();
      });
    });
  });

  /* ---------- Segurança ---------- */
  on('c-etapas', async function () {
    var turnOn = !A.duas_etapas, step = await auth.enrollStep();
    dialog(turnOn ? 'Ligar código no celular' : 'Desligar código no celular', function (body, close) {
      if (step.image) {
        var img = el('img', 'acc-qr'), key = el('details'), copy = soft('Copiar a chave', function () { navigator.clipboard.writeText(step.secret).then(function () { T.toast('Chave copiada.'); }, function () { T.toast('Não foi possível copiar. Digite a chave no aplicativo.'); }); });
        img.src = step.image; img.alt = 'QR Code para o aplicativo de códigos';
        key.append(el('summary', '', 'Está no mesmo celular? Use a chave'), el('code', '', step.secret), copy);
        body.append(el('p', 'st-small', '1. Abra o aplicativo de códigos, toque em adicionar e aponte para o desenho. 2. Digite abaixo o código que ele mostrar. Os outros aparelhos saem da conta e pedem o código para voltar.'), img, key);
      } else body.append(el('p', 'st-small', turnOn ? 'O seu celular já está cadastrado. Digite o código que o aplicativo mostra.' : 'Digite o código do aplicativo para confirmar que é você. Depois disso, a senha volta a bastar para entrar.'));
      if (turnOn) body.append(el('p', 'st-small', step.secret ? 'Importante: guarde a chave em um lugar seguro. Se trocar ou perder o celular, é com ela que você cadastra o novo.' : 'Se trocar ou perder o celular, é com a chave guardada no cadastro que você cadastra o novo.'));
      if (turnOn && !step.secret) body.append(soft('Perguntar à IA da LKS', function () { close(); LKS.estudio.ask('E se eu perder o celular com o código?'); }));
      ask(body, [{ key: 'codigo', label: 'Código de 6 números', numeric: true, set: { maxLength: 7, autocomplete: 'one-time-code' } }], turnOn ? 'Ligar' : 'Desligar', async function (v) {
        await auth.verifyStep(v.codigo, step.id);
        await post({ acao: 'duas_etapas', ligar: turnOn });
        await auth.refresh();
        await load();
        close();
        T.toast(turnOn ? 'Código no celular ligado.' : 'Código no celular desligado.');
      }).codigo.focus();
    });
  });

  /* ---------- Notificações ---------- */
  on('c-lidos', function () { return post({ acao: 'avisos_lidos' }); });
  on('c-limpar', async function () { if (await T.ask('Limpar todos os avisos? O histórico em Segurança continua.', 'Limpar')) await post({ acao: 'avisos_limpar' }); });
  ['sites', 'loja', 'dominios', 'novidades'].forEach(function (k) {
    $('c-m-' + k).addEventListener('change', async function (e) {
      var input = e.target;
      try { await post({ acao: 'avisar', sites: $('c-m-sites').checked, loja: $('c-m-loja').checked, dominios: $('c-m-dominios').checked, novidades: $('c-m-novidades').checked }); T.toast('Escolha salva.'); }
      catch (error) { input.checked = !input.checked; T.toast('Não foi salvo. ' + error.message); }
    });
  });

  /* ---------- Pagamentos, QR Code, dados e ajuda ---------- */
  function safe(v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function receipt(o) {
    var rows = [['Valor', money(o.amount_cents)], ['Situação', PAY[o.status] || o.status], ['Site', o.project_title], ['Referente a', o.description], ['Pago em', when(o.paid_at)], ['Forma', HOW[o.payment_method] || o.payment_method || 'Não informada'], ['Período', o.period_from && o.period_to ? day(o.period_from) + ' a ' + day(o.period_to) : ''], ['Devolvido', o.refunded_cents > 0 ? money(o.refunded_cents) : ''], ['Número no Mercado Pago', o.payment_id], ['Número do pedido', o.id]].filter(function (r) { return r[1]; });
    dialog('Comprovante', function (body) {
      var dl = el('dl', 'acc-receipt');
      rows.forEach(function (r) { var line = el('div'); line.append(el('dt', '', r[0]), el('dd', '', r[1])); dl.append(line); });
      body.append(dl, el('p', 'st-small', 'Este comprovante não é nota fiscal.'), T.button('Baixar comprovante', function () {
        T.download('comprovante-lks-' + o.payment_id + '.html', '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Comprovante LKS</title><body style="font:16px/1.6 Arial,sans-serif;max-width:560px;margin:40px auto;padding:0 20px"><h1 style="font-size:22px">LKS Digital Studio: comprovante de pagamento</h1><table>' + rows.map(function (r) { return '<tr><td style="padding:4px 20px 4px 0;color:#555">' + safe(r[0]) + '</td><td>' + safe(r[1]) + '</td></tr>'; }).join('') + '</table><p>Este comprovante não é nota fiscal.</p></body></html>', 'text/html');
      }, 'btn btn-primary'));
    });
  }
  on('c-qr', async function () {
    await LKS.tela.script('js/vendor/qrcode.js?v=1');
    var live = A.projetos.filter(function (p) { return p.url; });
    dialog('QR Code do site', function (body) {
      var select = el('select'), label = el('label', '', 'Site'), canvas = el('canvas', 'acc-qr'), url = el('p', 'st-small');
      select.id = label.htmlFor = 'acc-qr-site';
      live.forEach(function (p, i) { select.add(new Option(p.title, i)); });
      function paintQr() {
        var p = live[select.value], q = new window.LKSQR.Code(-1, window.LKSQR.level.M), n, c, r, x = canvas.getContext('2d');
        q.addData(p.url); q.make(); n = q.getModuleCount();
        canvas.width = canvas.height = (n + 8) * 16;
        x.fillStyle = '#fff'; x.fillRect(0, 0, canvas.width, canvas.height); x.fillStyle = '#000';
        for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 4) * 16, (r + 4) * 16, 16, 16);
        canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'QR Code que abre ' + p.url);
        url.textContent = 'Abre ' + p.url + '. Imprima no balcão, no cartão ou na embalagem.';
      }
      select.addEventListener('change', paintQr);
      paintQr();
      body.append(label, select, canvas, url, T.button('Baixar imagem', function () {
        canvas.toBlob(function (blob) { T.download('qrcode-' + T.fileName(live[select.value].title) + '.png', blob, 'image/png'); });
      }, 'btn btn-primary'));
    });
  });
  $('c-modelos').addEventListener('click', function () { LKS.catalogo.open(); });
  on('c-exportar', async function () {
    var data = await N.api('GET', 'conta', { acao: 'exportar' });
    T.download('meus-dados-lks-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(data, null, 2), 'application/json');
    T.toast('Arquivo baixado. Guarde em um lugar seguro.');
  });
  $('c-duvida').addEventListener('click', function () { LKS.estudio.start(''); });
  async function device() {
    var text = 'Este navegador não informa quanto espaço está em uso.';
    try { var e = await navigator.storage.estimate(); if (e.usage != null) text = 'O site usa cerca de ' + size(e.usage) + ' neste navegador, contando fotos, conversas e rascunhos.'; } catch (error) { /* navegador antigo */ }
    $('c-aparelho').textContent = text;
  }

  /* ---------- Quando atualizar ---------- */
  document.addEventListener('lks:conta', function (e) {
    var now = e.detail.user;
    if (now && user && now.id === user.id) { user = now; load(); return; }
    user = now; A = null; at = 0; dirty = false;
    trouble('');
    $('c-novos').hidden = true;
    $('c-foto-topo').hidden = true;
    links(); options(); sync();
    load();
  });
  document.addEventListener('lks:conta-mudou', load);
  function stale() { if (user && Date.now() - at > 20000) load(); }
  document.addEventListener('lks:aba', function (e) { if (e.detail.aba === 'armazenamento') device(); stale(); });
  document.addEventListener('lks:view', function (e) {
    if (e.detail.view !== 'conta') return;
    stale();
    auth.providers().then(function (found) { external = found; links(); });
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && view.classList.contains('is-active')) stale(); });
  addEventListener('online', function () { sync(); load(); });
  addEventListener('offline', sync);
  $('c-problema-rede').querySelector('button').addEventListener('click', function (e) { busy(e.currentTarget, load); });
  if (view.classList.contains('is-active')) auth.providers().then(function (found) { external = found; links(); });
  links(); options();
})();
