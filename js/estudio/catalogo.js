/* Catálogo de modelos prontos: gratuitos e pagos, com prévia em movimento.
   Qualquer pessoa experimenta e edita qualquer modelo; o pago só precisa ser comprado para publicar. Quem confere isso é o servidor. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, T = LKS.tela, S = LKS.estudio;
  if (!P || !S || !P.MODELS) return;
  var el = T.el, button = T.button;
  /* Exemplo de cada modelo: nome, título, frase e três itens. Só aparece na prévia; o site da pessoa tem os textos dela. */
  var SAMPLES = {
    rubro: ['Garagem Norte', 'Seu carro pronto para a estrada', 'Revisão completa e orçamento explicado item por item.', 'Troca de óleo|Lavagem|Revisão'],
    folio: ['Luz de Agosto', 'Fotografias que contam a sua história', 'Ensaios, casamentos e marcas, com entrega em álbum.', 'Produtos e marcas|Ambientes|Álbum impresso'],
    colecao: ['Casa Linho', 'Móveis para viver bem todos os dias', 'Sofás, poltronas e mesas feitos sob medida.', 'Sala de estar|Sofás|Poltronas'],
    colmeia: ['Traço Obras', 'Do primeiro traço à entrega da chave', 'Projeto e obra acompanhados pela mesma equipe.', 'Construção|Casas|Prédios'],
    arcada: ['Estúdio Flor de Sal', 'Beleza com calma e cuidado', 'Tratamentos de pele, massagens e maquiagem.', 'Massagem|Limpeza de pele|Maquiagem'],
    compasso: ['Pulso Treino', 'Seu ritmo. Sua força.', 'Treino acompanhado de perto, para qualquer nível.', 'Sala completa|Treino livre|Musculação'],
    orbe: ['Clínica Bem Cuidar', 'Saúde que começa por escutar você', 'Consultas com calma, em um lugar tranquilo.', 'Exames|Repouso|Consultas'],
    lombada: ['Nó Sistemas', 'Tecnologia que trabalha por você', 'Sistemas simples para o dia a dia da empresa.', 'Consultoria|Sistemas|Manutenção'],
    mostruario: ['Loja Varal', 'Roupa boa, sem complicação', 'Peças novas toda semana, para usar muito.', 'Camisetas|Camisas|Casacos'],
    balcao: ['Café da Esquina', 'Um café para ficar mais um pouco', 'Grãos torrados na semana, coados na hora.', 'Café em grãos|Café com leite|Café para viagem'],
    cardapio: ['Brasa 21', 'Hambúrguer no ponto, do seu jeito', 'Pão da casa, carne fresca e batata crocante.', 'Batata frita|Minis da casa|Hambúrguer clássico'],
    bolhas: ['Oba Festas', 'Festa boa é festa cheia de cor', 'Decoração completa, da mesa aos balões.', 'Jantares|Shows|Balões'],
    quintal: ['Quintal dos Bichos', 'Eles merecem um dia feliz', 'Banho, tosa e creche para cachorro e gato.', 'Filhotes|Gatos|Cachorros'],
    parecer: ['Moraes & Lima', 'Clareza para decidir com segurança', 'Advocacia próxima, em linguagem simples.', 'Contratos|Empresas|Família'],
    fermento: ['Pão da Vila', 'Pão quentinho, do forno para a mesa', 'Fermentação natural e receita de família.', 'Doces da vitrine|Pão de campanha|Croissant'],
    mostarda: ['Oficina Jatobá', 'Móveis com história e madeira boa', 'Peças de marcenaria para sala, quarto e varanda.', 'Sala de estar|Sofás|Poltronas'],
    litoral: ['Pousada Maré Mansa', 'Acorde de frente para o mar', 'Quartos a poucos passos da praia.', 'Trilha da serra|Passeio de barco|Piscina'],
    atelie: ['Ateliê Dona Rosa', 'Bolos que viram lembrança', 'Doces e bolos feitos à mão, um de cada vez.', 'Taças de morango|Bolo de festa|Bolo de chocolate'],
    laminas: ['Prumo Arquitetura', 'Casas que abrem espaço para a luz', 'Arquitetura e obra do início ao fim.', 'Obras|Casas|Prédios'],
    relojoaria: ['Aurum', 'O tempo, bem guardado', 'Joias e relógios escolhidos um a um.', 'Colares|Cronógrafos|Relógios clássicos'],
    casanobre: ['Restaurante Jardim', 'Mesa posta, noite sem pressa', 'Cozinha autoral para poucas mesas por noite.', 'Prato da noite|Mesas no deque|Para dividir'],
    revista: ['Maison Clara', 'A coleção que você vai querer guardar', 'Moda feita em pequenas quantidades.', 'Camisetas|Camisas|Casacos'],
    cobre: ['Vértice Engenharia', 'Construção com precisão e palavra', 'Prédios, casas e galpões entregues no prazo.', 'Obras|Casas|Prédios']
  };
  var FILTERS = [['', 'Todos'], ['gratis', 'Gratuitos'], ['especial', 'Coleção especial'], ['premium', 'Coleção premium']];
  var TITLES = { gratis: ['Gratuitos', 'Pode usar e publicar sem pagar nada pelo modelo.'], especial: ['Coleção especial', 'Paletas de materiais reais: mostarda queimada, areia, sálvia e cobre.'], premium: ['Coleção premium', 'O acabamento mais trabalhado: fio de ouro, revista aberta em profundidade e luz de estúdio.'] };
  var money = function (c) { return 'R$ ' + (c / 100).toFixed(2).replace('.', ','); };
  function price(model) { return (LKS.precos.modelos || {})[model.tier] || 0; }

  /* ---------- O que já é da pessoa ---------- */
  var shop = { enabled: false, open: false, owned: [], pending: [] };
  function keep(r) { shop = { enabled: true, open: r.open, owned: r.owned, pending: r.pending }; return shop; }
  async function ask(check) {
    var N = LKS.nuvem;
    if (!N) return shop;
    var config = await N.setup();
    shop.enabled = Boolean(config.enabled && config.payments);
    if (!config.enabled || !(await N.me().catch(function () { return null; }))) return shop;
    return keep(await (check ? N.api('POST', 'pagamentos', { acao: 'conferir_modelos' }) : N.api('GET', 'pagamentos', { acao: 'modelos' })));
  }
  function has(model) { return shop.owned.indexOf(model.key) >= 0; }

  /* ---------- Amostras ---------- */
  function sample(model) {
    var s = SAMPLES[model.key], items = s[3].split('|');
    var p = P.clean({ title: s[0], tagline: '', design: { seed: P.hash(model.key), angle: 135, colors: P.asPalette(model.palette) }, sections: [
      { type: 'hero', heading: s[1], body: s[2] }, { type: 'catalog', heading: 'Nosso catálogo', body: '', items: items },
      { type: 'features', heading: 'Por que escolher a gente', body: '', items: ['Atendimento próximo', 'Feito com capricho', 'Prazo combinado'] },
      { type: 'about', heading: 'Conte aqui a sua história', body: 'Este espaço é para o seu texto: como tudo começou, quem faz e o que você quer que as pessoas sintam.' }, { type: 'cta', heading: 'Vamos conversar?', body: 'Aqui entram os seus contatos.' }] });
    P.applyLook(p, model.key, false);
    return p;
  }
  function badge(model) {
    var free = !price(model), mine = !free && has(model);
    return el('span', 'ct-badge' + (free ? ' is-free' : mine ? ' is-mine' : ' is-' + model.tier), free ? 'Grátis' : mine ? 'Já é seu' : money(price(model)));
  }
  function card(model) {
    var li = el('li', 'sp-look ct-card ct-' + model.tier), b = button(model.name, function () { show(model); }), now = S.project() && P.modelOf(S.project());
    b.setAttribute('aria-pressed', String(Boolean(now && now.key === model.key)));
    b.setAttribute('aria-describedby', 'ct-' + model.key);
    var about = el('p', 'st-small', model.about);
    about.id = 'ct-' + model.key;
    li.append(T.thumb(function () { return sample(model); }), badge(model), b, about);
    return li;
  }

  /* ---------- Catálogo ---------- */
  var box = null, list = null, filter = '';
  function drawList() {
    if (!box) return;
    list.replaceChildren();
    P.TIERS.forEach(function (tier) {
      if (filter && filter !== tier) return;
      var models = P.MODELS.filter(function (m) { return m.tier === tier; }), g = el('section', 'sp-group ct-group'), cost = price(models[0]), ul = el('ul', 'sp-looks');
      g.append(el('h3', '', TITLES[tier][0] + (cost ? ': ' + money(cost) + ' cada' : ' (' + models.length + ')')), el('p', 'st-small', TITLES[tier][1]));
      models.forEach(function (m) { ul.append(card(m)); });
      g.append(ul);
      list.append(g);
    });
  }
  function open(only) {
    if (box) box.close();
    filter = only || '';
    var mine = el('dialog', 'st-dialog ct'), head = el('div', 'st-dialog-head'), body = el('div', 'st-dialog-body'), row = el('div', 'sp-chips');
    box = mine;
    list = el('div', 'ct-list');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Mostrar');
    FILTERS.forEach(function (f) {
      var b = button(f[1], function () {
        filter = f[0];
        row.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        drawList();
        body.scrollTop = 0;
      });
      b.setAttribute('aria-pressed', String(f[0] === filter));
      row.append(b);
    });
    head.append(el('h2', '', 'Modelos de site'), T.iconButton('i-close', 'Fechar', function () { mine.close(); }));
    body.append(el('p', 'st-small', 'Toque em um modelo para ver em movimento. Os pagos são comprados uma única vez e valem para todos os sites da sua conta. Você pode montar e editar antes de comprar.'), row, list);
    mine.append(head, body);
    mine.addEventListener('close', function () { mine.remove(); if (box === mine) box = null; });
    document.body.append(mine);
    mine.showModal();
    drawList();
    ask().then(function () { if (box === mine && shop.owned.length) drawList(); }, function () { /* sem resposta, os preços continuam certos e o servidor confere na compra */ });
  }

  /* ---------- Um modelo ---------- */
  function use(model, fresh) {
    var project = S.project();
    if (project && !fresh) {
      S.change(function (q) { P.applyLook(q, model.key, false); });
      location.hash = 'builder';
      T.toast('Modelo ' + model.name + ' aplicado.', ['Desfazer', function () { S.undo(); }]);
      return;
    }
    if (project) document.querySelector('[data-new-chat]').click();
    S.look(model.key);
    location.hash = 'builder';
    document.getElementById('builder-prompt').focus(); /* o nome do modelo fica logo acima, com o X para tirar */
  }
  /* Leva para o Mercado Pago. site: projeto na conta que está esperando este modelo para publicar. */
  async function buy(key, site) {
    var r = await LKS.nuvem.api('POST', 'pagamentos', Object.assign({ acao: 'comprar_modelo', modelo: key }, site ? { site: site } : {}));
    try { sessionStorage.setItem('lks-modelo-volta', S.current().id); } catch (e) { /* sem isto, a pessoa reabre o site pela lista de conversas */ }
    location.assign(r.url);
  }
  /* back: { site } quando a pessoa acabou de voltar do pagamento */
  function show(model, back) {
    var win = el('dialog', 'st-dialog ct-show ct-' + model.tier), head = el('div', 'st-dialog-head'), title = el('div', 'ct-title'), stage = el('div', 'ct-stage'), page = el('div'), foot = el('div', 'ct-foot'), say = el('p', 'pb-say'), acts = el('div', 'ct-acts');
    say.setAttribute('role', 'status');
    stage.tabIndex = 0;
    stage.setAttribute('role', 'region');
    stage.setAttribute('aria-label', 'Prévia do modelo ' + model.name);
    page.inert = true;
    stage.append(page);
    function close() { win.close(); if (box) box.close(); }
    function actions() {
      title.replaceChildren(el('h2', '', model.name), badge(model));
      acts.replaceChildren();
      var project = S.project(), cost = price(model), mine = has(model);
      if (back && mine && back.site && LKS.publicar) acts.append(button('Continuar a publicação', function () { close(); LKS.publicar.open(back.site); }, 'btn btn-primary'));
      acts.append(button(project ? 'Usar neste site' : cost && !mine ? 'Experimentar' : 'Usar este modelo', function () { close(); use(model); }, 'btn ' + (acts.children.length ? 'btn-ghost' : 'btn-primary')));
      if (project) acts.append(button('Começar outro site', function () { close(); use(model, true); }, 'btn btn-ghost'));
      if (cost && !mine) {
        if (shop.enabled && (shop.open || !LKS.nuvem.known())) acts.append(button('Comprar por ' + money(cost), async function (e) {
          var b = e.currentTarget;
          if (!LKS.nuvem.known()) { close(); location.hash = 'conta'; document.getElementById('lks-auth-status').textContent = 'Entre ou crie sua conta para comprar o modelo ' + model.name + '. Ele fica guardado nela.'; return; }
          b.disabled = true;
          say.textContent = 'Abrindo o Mercado Pago...';
          try { await buy(model.key); } catch (error) { say.textContent = error.message; b.disabled = false; if (error.code === 'model_owned') ask().then(actions, function () { /* a mensagem já explica */ }); }
        }, 'btn btn-ghost'));
        if (!say.textContent) say.textContent = shop.enabled && (shop.open || !LKS.nuvem.known()) ? 'Experimente e edite à vontade. Você só precisa comprar para publicar. Compra única por Pix ou cartão no Mercado Pago, com 7 dias para desistir falando com a LKS.' : 'Experimente e edite à vontade. A compra deste modelo ainda não abriu, e ele só pode ser publicado depois dela.';
      }
    }
    head.append(title, T.iconButton('i-close', 'Fechar', function () { win.close(); }));
    foot.append(say, acts);
    win.append(head, stage, el('p', 'ct-note', 'Exemplo com nome e textos inventados. No seu site entram os seus.'), foot);
    win.addEventListener('close', function () { page.replaceChildren(); win.remove(); });
    document.body.append(win);
    actions();
    win.showModal();
    LKS.site.render(page, sample(model), { demo: true });
    if (!back) { if (price(model)) ask().then(function () { if (win.open) { say.textContent = ''; actions(); } }, function () { /* fica como está */ }); return; }
    /* O endereço de volta não prova nada: quem confirma é o servidor, que consulta o Mercado Pago */
    var tries = 0;
    (async function look() {
      if (!win.open) return;
      say.textContent = tries ? 'O Mercado Pago ainda não confirmou. O Pix costuma levar alguns segundos; o cartão pode ficar em análise.' : 'Conferindo o pagamento...';
      try { await ask(true); } catch (e) { say.textContent = e.message; }
      if (!win.open) return;
      if (has(model)) { say.textContent = 'Pagamento confirmado. O modelo ' + model.name + ' é seu e vale para todos os seus sites.'; actions(); return; }
      tries += 1;
      if (tries < 20) setTimeout(look, 6000);
    })();
  }

  LKS.catalogo = { open: open, buy: buy, show: function (key) { var m = P.MODELS.find(function (x) { return x.key === key; }); if (m) show(m); } };

  /* ---------- Vitrine na página inicial ---------- */
  var home = document.getElementById('view-inicio');
  if (home) {
    var shelf = el('section', 'ct-home container'), row = el('ul', 'ct-row'), chosen = ['rubro', 'colecao', 'folio', 'relojoaria', 'compasso', 'revista', 'litoral', 'colmeia'];
    shelf.setAttribute('aria-labelledby', 'ct-home-title');
    var h = el('h2', 'section-title', 'Modelos que já nascem bonitos'), all = button('Ver todos os modelos', function () { open(); }, 'btn btn-ghost');
    h.id = 'ct-home-title';
    chosen.forEach(function (key) { var c = card(P.MODELS.find(function (m) { return m.key === key; })); c.querySelector('button').removeAttribute('aria-pressed'); row.append(c); });
    shelf.append(h, el('p', 'ct-lead', 'Quinze modelos gratuitos e duas coleções a partir de ' + money(LKS.precos.modelos.especial) + ', pagos uma única vez. Escolha um e conte sobre o seu negócio: a IA escreve o resto.'), row, all);
    home.append(shelf);
  }

  /* Volta do Mercado Pago */
  var query = new URLSearchParams(location.search), key = query.get('modelo'), site = query.get('site');
  if (query.get('pagamento') && key) {
    history.replaceState(null, '', location.pathname + '#builder');
    var bought = P.MODELS.find(function (m) { return m.key === key; });
    var chat = '';
    try { chat = sessionStorage.getItem('lks-modelo-volta') || ''; sessionStorage.removeItem('lks-modelo-volta'); } catch (e) { /* nada guardado */ }
    if (bought) window.addEventListener('load', async function () { if (chat) await S.reopen(chat); show(bought, { site: /^[0-9a-f-]{36}$/.test(site || '') ? site : '' }); });
  }
})();
