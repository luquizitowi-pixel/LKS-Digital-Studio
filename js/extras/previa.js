/* Prévia do site: barra de ferramentas, edição de textos, sugestões, versões, publicação e Pix. */
(function () {
  'use strict';
  var preview = document.getElementById('builder-preview');
  var LKS = window.LKS, S = LKS && LKS.estudio;
  if (!preview || !S) return;
  var LIMITE = 5;               /* edições no plano grátis */
  var CODIGO_GRATIS = false;    /* true libera o download do site pronto sem pagar */
  var T = LKS.tela, el = T.el, P = LKS.precos, studio = document.getElementById('view-builder');

  /* só recebe HTML escrito neste arquivo */
  function make(tag, cls, html) {
    var n = document.createElement(tag);
    n.className = cls;
    if (html) n.innerHTML = html;
    return n;
  }
  function reais(centavos) { return 'R$ ' + (centavos / 100).toFixed(2).replace('.', ','); }

  /* ---------- Edições grátis ---------- */
  var used = 0;
  try { used = Number(localStorage.getItem('lksEdicoes')) || 0; } catch (e) { /* sem armazenamento */ }
  /* Projeto com plano pago edita à vontade */
  function paid() { var c = S.current(); return Boolean(c && c.cloud && c.cloud.paid && Date.parse(c.cloud.paid) > Date.now()); }
  LKS.edicoes = {
    left: function () { return Math.max(LIMITE - used, 0); },
    text: function () { if (paid()) return 'Edições de texto liberadas pelo seu plano.'; var n = LKS.edicoes.left(); return n === 1 ? 'Resta 1 edição de texto grátis.' : 'Restam ' + n + ' edições de texto grátis.'; },
    /* Gasta uma edição. Sem saldo, leva ao pedido de hospedagem e devolve false. */
    spend: function () {
      if (paid()) return true;
      if (used >= LIMITE) {
        LKS.painel.close();
        platform().then(function (now) {
          if (!now.enabled && !now.failed) return ask();
          msg.textContent = 'Suas 5 edições de texto grátis acabaram. Publique o site para editar à vontade, ou peça a mudança à IA aqui na conversa.';
        });
        return false;
      }
      used += 1;
      try { localStorage.setItem('lksEdicoes', used); } catch (e) { /* sem armazenamento */ }
      label();
      return true;
    }
  };
  function ask() {
    msg.textContent = 'Suas 5 edições de texto grátis acabaram. Publique o site para editar à vontade, ou peça a mudança na conversa.';
    plans.hidden = false;
  }
  /* Publicação pela conta: ligada, desligada ou sem resposta agora */
  async function platform() { return LKS.publicar ? LKS.nuvem.setup() : { enabled: false }; }

  /* ---------- Barra acima do site ---------- */
  var bar = el('div', 'st-bar'), frame = el('div', 'st-frame'), sizes = el('div', 'st-sizes');
  var undo = T.iconButton('i-undo', 'Desfazer', function () { if (ready()) S.undo(); });
  var redo = T.iconButton('i-redo', 'Refazer', function () { if (ready()) S.redo(); });
  var full = T.iconButton('i-full', 'Ver em tela cheia', function () { fullScreen(!studio.classList.contains('site-full')); });
  var custom = T.button('Personalizar', function () { if (ready()) LKS.painel.open(); }, 'st-custom', 'i-tune');
  var WIDTHS = { celular: [390, 'Celular'], tablet: [820, 'Tablet'], computador: [1280, 'Computador'] }, size = '';
  sizes.setAttribute('role', 'group');
  sizes.setAttribute('aria-label', 'Ver o site como em');
  Object.keys(WIDTHS).forEach(function (k) {
    var b = T.iconButton('i-' + k, WIDTHS[k][1], function () { size = size === k ? '' : k; fit(); });
    b.dataset.size = k;
    sizes.append(b);
  });
  bar.append(undo, redo, sizes, full, custom);
  preview.before(bar, frame);
  frame.append(preview);
  /* Sem tamanho escolhido, o site ocupa o espaço que houver. Tamanho maior que a tela aparece reduzido. */
  function fit() {
    var room = frame.clientWidth, width = size ? WIDTHS[size][0] : 0;
    sizes.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.size === size)); });
    frame.classList.toggle('is-sized', Boolean(size));
    preview.style.width = width ? width + 'px' : '';
    preview.style.zoom = width && room && width > room ? room / width : '';
  }
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(frame);
  function fullScreen(on) {
    studio.classList.toggle('site-full', on);
    full.setAttribute('aria-label', on ? 'Sair da tela cheia' : 'Ver em tela cheia');
    full.title = full.getAttribute('aria-label');
    full.querySelector('use').setAttribute('href', on ? '#i-close' : '#i-full');
    if (on) { LKS.painel.close(); bar.scrollIntoView({ block: 'start' }); }
    fit();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && studio.classList.contains('site-full') && !document.querySelector('dialog[open]')) fullScreen(false);
  });

  /* ---------- Botões abaixo do site ---------- */
  var box = make('div', 'lks-preview-actions',
    '<button type="button" class="btn btn-primary" data-a="publicar">Publicar no ar</button>' +
    '<button type="button" class="btn btn-ghost" data-a="editar"></button>' +
    '<button type="button" class="btn btn-ghost" data-a="fotos">Trocar fotos</button>' +
    '<button type="button" class="btn btn-ghost lks-dots" data-a="mais" aria-label="Mais opções" aria-expanded="false">⋮</button>' +
    '<div class="lks-menu" hidden><button type="button" data-a="versoes">Versões do site</button>' +
    '<button type="button" data-a="baixar">Baixar cópia do projeto</button>' +
    '<button type="button" data-a="copiar">Copiar texto</button>' +
    '<button type="button" data-a="codigo">Baixar os arquivos do site</button>' +
    '<button type="button" data-a="avancado">Modo avançado (código)</button></div>' +
    '<p role="status"></p>');
  if (LKS.arquivo.team) box.querySelector('[data-a="codigo"]').textContent = 'Exportar site pronto (equipe LKS)';
  var tips = el('details', 'st-tips');
  var OPCOES = {};
  function prices() { OPCOES = {
    publicar: { nome: 'Publicação + 1º mês', total: P.publicacao + P.hospedagemMes },
    dominio: { nome: 'Publicação + domínio próprio por 1 ano', total: P.publicacao + P.dominioAno },
    ano: { nome: 'Domínio próprio por 1 ano', total: P.dominioAno },
    mes: { nome: 'Mensalidade', total: P.hospedagemMes }
  }; }
  prices();
  function offer() { return '<h3>Como você quer publicar?</h3><div class="lks-buy">' +
    '<article class="lks-plan"><h4>Com hospedagem mensal</h4><p><strong>' + reais(P.publicacao) + '</strong> para publicar, uma única vez, e <strong>' + reais(P.hospedagemMes) + ' por mês</strong>. Seu site fica no endereço da LKS.</p>' +
    '<button type="button" class="btn btn-ghost" data-opcao="publicar">Pagar ' + reais(OPCOES.publicar.total) + ' (publicação + 1º mês)</button></article>' +
    '<article class="lks-plan"><h4>Com domínio próprio, sem mensalidade</h4><p><strong>' + reais(P.publicacao) + '</strong> para publicar, uma única vez, e <strong>' + reais(P.dominioAno) + ' por ano</strong>. Você não paga os ' + reais(P.hospedagemMes) + ' todo mês.</p>' +
    '<button type="button" class="btn btn-primary" data-opcao="dominio">Pagar ' + reais(OPCOES.dominio.total) + ' (publicação + 1º ano)</button></article></div>' +
    '<p>O pagamento é por Pix. A equipe da LKS confere e publica o site: não é na hora.</p>' +
    '<p>Já publicou? <button type="button" class="lks-link" data-opcao="mes">Pagar o mês (' + reais(OPCOES.mes.total) + ')</button> ou <button type="button" class="lks-link" data-opcao="ano">pagar o ano com domínio próprio (' + reais(OPCOES.ano.total) + ')</button></p>'; }
  var plans = make('section', 'lks-plans', offer());
  document.addEventListener('lks:precos', function () { prices(); plans.innerHTML = offer(); });
  plans.hidden = true;
  frame.after(box, tips, plans);
  plans.addEventListener('click', function (e) {
    var b = e.target.closest('[data-opcao]');
    if (b) pagar(OPCOES[b.dataset.opcao]);
  });

  var edit = box.querySelector('[data-a="editar"]');
  var menu = box.querySelector('.lks-menu');
  var more = box.querySelector('[data-a="mais"]');
  var msg = box.querySelector('[role="status"]');
  var editing = false, shown = null;

  /* cada texto do site aponta para o campo do projeto de onde veio */
  function nodes() { return Array.prototype.filter.call(preview.querySelectorAll('*'), function (n) { return n.lksPath; }); }
  function text() {
    return Array.prototype.map.call(preview.querySelectorAll('.preview-title,.preview-section :is(h3,h4,p,li,b,dd,figcaption)'), function (n) { return n.textContent; }).join('\n');
  }
  /* a equipe recebe cores, fontes e composição para publicar o site igual à prévia */
  function identidade() { return LKS.identidade ? '\n' + LKS.identidade() : ''; }
  function label() { edit.textContent = editing ? 'Salvar edição' : paid() ? 'Editar textos' : 'Editar textos (' + LKS.edicoes.left() + ' restantes)'; document.getElementById('acc-edits').textContent = LKS.edicoes.left(); }
  function lock(on) {
    nodes().forEach(function (n) {
      if (on) { n.setAttribute('contenteditable', 'plaintext-only'); if (!n.isContentEditable) n.setAttribute('contenteditable', 'true'); }
      else n.removeAttribute('contenteditable');
    });
    editing = on;
    preview.classList.toggle('lks-editing', on);
    label();
  }
  function ready() {
    if (editing) msg.textContent = 'Salve a edição dos textos antes.';
    return !editing;
  }

  /* ---------- Pix ---------- */
  var pix = make('div', 'lks-pix', '<h3></h3><canvas></canvas><textarea readonly rows="4" aria-label="Pix copia e cola"></textarea><button type="button" class="btn btn-primary">Copiar código Pix</button><button type="button" class="btn btn-ghost">Já paguei</button><p role="status">A liberação é feita depois de conferirmos o pagamento.</p>');
  pix.hidden = true;
  box.after(pix);
  var pedido = '', QR = 'js/vendor/qrcode.js?v=1';
  function campo(id, v) { return id + ('0' + v.length).slice(-2) + v; }
  function codigoPix(valor) {
    var p = campo('00', '01') + campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', window.LKS.pixChave)) +
      campo('52', '0000') + campo('53', '986') + campo('54', valor) + campo('58', 'BR') +
      campo('59', 'LKS DIGITAL STUDIO') + campo('60', 'BAURU') + campo('62', campo('05', '***')) + '6304';
    var c = 0xFFFF;
    for (var i = 0; i < p.length; i++) {
      c ^= p.charCodeAt(i) << 8;
      for (var b = 0; b < 8; b++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xFFFF;
    }
    return p + ('000' + c.toString(16).toUpperCase()).slice(-4);
  }
  async function pagar(opcao) {
    /* trava: telefone ou CPF nunca aparecem no site */
    var k = LKS.pixChave;
    if (!k || /^\+?\d{10,14}$/.test(k)) {
      Array.prototype.forEach.call(pix.children, function (el, i) { el.hidden = i !== 0; });
      pix.firstChild.textContent = 'O pagamento por Pix ainda não está configurado.';
      pix.hidden = false;
      return;
    }
    Array.prototype.forEach.call(pix.children, function (el) { el.hidden = false; });
    var code = codigoPix((opcao.total / 100).toFixed(2)), cv = pix.querySelector('canvas');
    pedido = opcao.nome + ' (' + reais(opcao.total) + ')';
    pix.querySelector('h3').textContent = 'Pix: ' + pedido;
    pix.querySelector('textarea').value = code;
    pix.hidden = false;
    cv.hidden = true;
    pix.scrollIntoView({ block: 'start' });
    /* o desenho do QR chega depois; sem ele, o código para copiar já serve */
    try { await T.script(QR); } catch (e) { return; }
    if (pix.querySelector('textarea').value !== code) return; /* escolheu outra opção enquanto baixava */
    var q = new LKSQR.Code(-1, LKSQR.level.M);
    q.addData(code); q.make();
    var n = q.getModuleCount(), x = cv.getContext('2d');
    cv.width = cv.height = (n + 8) * 6;
    x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var col = 0; col < n; col++) if (q.isDark(r, col)) x.fillRect((col + 4) * 6, (r + 4) * 6, 6, 6);
    cv.hidden = false;
  }
  pix.children[3].onclick = function () {
    navigator.clipboard.writeText(pix.children[2].value).then(function () { pix.lastChild.textContent = 'Código copiado. Cole no app do seu banco.'; });
  };
  pix.children[4].onclick = function () { LKS.suporte('Pagamento e publicação', 'Fiz o Pix: ' + pedido + '.\nNome de quem pagou: \nSite: ' + text().slice(0, 1000) + identidade(), S.project()); };

  /* ---------- Sugestões ---------- */
  function drawTips(project) {
    var list = LKS.projeto.review(project), must = list.filter(function (t) { return t.must; }).length;
    tips.hidden = !list.length;
    var ul = el('ul');
    list.forEach(function (t) {
      var li = el('li', t.must ? 'is-must' : '');
      if (t.must) li.append(el('strong', '', 'Importante: '));
      li.append(el('span', '', t.text), T.button('Resolver', function () { if (ready()) LKS.painel.open(t.tab); }, 'st-link'));
      ul.append(li);
    });
    tips.replaceChildren(el('summary', '', must ? 'Antes de publicar, veja ' + must + (must === 1 ? ' ponto importante' : ' pontos importantes') : 'Sugestões para melhorar o site (' + list.length + ')'), ul);
  }

  /* ---------- Versões ---------- */
  function versions() {
    var dialog = el('dialog', 'st-dialog'), head = el('div', 'st-dialog-head'), body = el('div', 'st-dialog-body'), ul = el('ul', 'st-versions');
    head.append(el('h2', '', 'Versões do site'), T.iconButton('i-close', 'Fechar', function () { dialog.close(); }));
    var all = S.versions();
    all.slice().reverse().forEach(function (v, i) {
      var li = el('li'), info = el('div');
      info.append(el('strong', '', v.label), el('span', '', new Date(v.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })),
        T.button('Voltar para esta', function () { dialog.close(); S.restore(all.length - 1 - i); T.toast('Versão recuperada. A anterior também ficou guardada.', ['Desfazer', S.undo]); }, 'btn btn-ghost'));
      li.append(T.thumb(function () { return v.project; }), info);
      ul.append(li);
    });
    body.append(el('p', 'st-small', all.length ? 'As 20 últimas versões ficam guardadas neste aparelho.' + (S.current().cloud ? ' As salvas na conta estão em Minha conta, Projetos.' : '') : 'Ainda não há versões guardadas. Guarde a atual antes de fazer uma mudança grande.'), ul,
      T.button('Guardar a versão atual', function () {
        S.keep('Guardada por você');
        dialog.close();
        T.toast('Versão guardada.');
      }, 'btn btn-primary'));
    dialog.append(head, body);
    dialog.addEventListener('close', function () { dialog.remove(); });
    document.body.append(dialog);
    dialog.showModal();
  }

  var actions = {
    publicar: async function () {
      if (!ready()) return;
      /* com a conta e a hospedagem ligadas, publica por aqui; sem elas, segue o pedido para a equipe */
      var now = await platform();
      /* sem resposta do servidor não se oferece outro jeito de pagar: o cliente pagaria sem o site ir ao ar */
      if (now.failed) { msg.textContent = 'Não conseguimos falar com a LKS agora. Nada foi cobrado. Confira sua internet e toque de novo em "Publicar no ar".'; return; }
      if (now.enabled) {
        msg.textContent = 'Preparando a publicação...';
        try { await LKS.publicar.start(); msg.textContent = ''; } catch (e) { msg.textContent = e.message; }
        return;
      }
      var must = LKS.projeto.review(S.project()).some(function (t) { return t.must; });
      if (must) tips.open = true;
      plans.hidden = false;
      T.script(QR).catch(function () { /* tenta de novo na hora do Pix */ });
      (must ? tips : plans).scrollIntoView({ block: 'start' });
    },
    editar: function () {
      if (!editing) {
        if (!paid() && !LKS.edicoes.left()) return LKS.edicoes.spend();
        LKS.painel.close();
        lock(true);
        msg.textContent = 'Toque em um texto do site para mudar e depois salve.';
        return;
      }
      var project = S.project(), list = nodes().map(function (n) { return [n.lksPath, n.textContent.replace(/\s+/g, ' ').trim()]; })
        .filter(function (c) { return c[1] && c[1] !== String(LKS.projeto.get(project, c[0])).replace(/\s+/g, ' ').trim(); });
      lock(false);
      if (!list.length) { LKS.site.render(preview, project, { calm: true, page: LKS.site.page() }); msg.textContent = 'Nada mudou, nenhuma edição foi gasta.'; return; }
      if (!LKS.edicoes.spend()) return;
      S.change(function (q) { list.forEach(function (c) { LKS.projeto.set(q, c[0], c[1]); }); return LKS.projeto.clean(q); });
      msg.textContent = 'Edição salva.';
    },
    fotos: function () { if (ready()) LKS.painel.open('fotos'); },
    mais: function () {
      menu.hidden = !menu.hidden;
      more.setAttribute('aria-expanded', String(!menu.hidden));
    },
    versoes: function () { if (ready()) versions(); },
    baixar: function () { LKS.arquivo.saveProject(S.project()); msg.textContent = 'Cópia baixada. Para abrir de novo, use "Abrir projeto" no menu de conversas.'; },
    codigo: async function () {
      if (!CODIGO_GRATIS && !LKS.arquivo.team) {
        var now = await platform(), chat = S.current();
        if (!now.enabled && !now.failed) {
          msg.textContent = 'Os arquivos do site são entregues depois da publicação. Para ver e mudar o código agora, use “Modo avançado (código)”.';
          return;
        }
        if (!paid()) { msg.textContent = 'Os arquivos do site são liberados junto com o plano. Publique e baixe quando quiser.'; return; }
        msg.textContent = 'Preparando os arquivos...';
        try { await LKS.nuvem.save(chat); await LKS.nuvem.files(chat.cloud.id, chat.project.title); msg.textContent = 'Arquivos baixados em um .zip. Para usar em outra hospedagem, envie tudo o que está dentro dele.'; } catch (e) { msg.textContent = e.message; }
        return;
      }
      msg.textContent = 'Preparando o site...';
      try { await LKS.arquivo.exportSite(S.project()); msg.textContent = 'Arquivo index.html baixado, pronto para publicar.'; }
      catch (e) { msg.textContent = 'Não foi possível exportar o site agora. Verifique sua internet.'; }
    },
    avancado: function () { if (ready()) LKS.codigo.open(); },
    copiar: function () {
      navigator.clipboard.writeText(text()).then(function () { msg.textContent = 'Texto copiado.'; },
        function () { msg.textContent = 'Não foi possível copiar.'; });
    }
  };
  box.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]');
    if (!b) return;
    if (b !== more) { menu.hidden = true; more.setAttribute('aria-expanded', 'false'); }
    actions[b.dataset.a]();
  });

  function sync() {
    var project = S.project(), can = S.can();
    bar.hidden = box.hidden = !project;
    undo.disabled = !can.undo;
    redo.disabled = !can.redo;
    if (!project) { tips.hidden = plans.hidden = pix.hidden = true; shown = null; fullScreen(false); return; }
    if (project !== shown) {
      if (editing) { lock(false); msg.textContent = 'O site mudou e a edição aberta foi fechada.'; } else msg.textContent = '';
      menu.hidden = true;
      more.setAttribute('aria-expanded', 'false');
      plans.hidden = pix.hidden = true;
      shown = project;
      drawTips(project);
    }
    label();
    fit();
  }
  document.addEventListener('lks:projeto', sync);
  document.addEventListener('lks:painel', fit);
  document.addEventListener('lks:nuvem', function () { if (S.project()) label(); });
  sync();
})();
