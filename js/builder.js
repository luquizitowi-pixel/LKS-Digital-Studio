/* Estúdio de criação: conversa com a IA, perguntas, site em tela, versões e histórico de conversas. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, T = LKS.tela;
  var $ = function (id) { return document.getElementById(id); };
  var studio = $('view-builder'), input = $('builder-prompt'), sendBtn = $('builder-start'), status = $('builder-status');
  if (!studio || !input || !LKS.memoria) return;
  var preview = $('builder-preview'), scroller = $('bchat-scroll'), log = $('bchat-log'), after = $('bchat-log-after');
  var options = $('bchat-options'), form = $('bchat-form'), tray = $('st-tray'), side = $('st-side'), shade = $('st-shade');
  var list = $('st-list'), emptyNote = $('st-empty'), note = $('st-note');
  var plus = $('st-plus'), plusMenu = $('st-plus-menu'), mic = $('st-mic'), menuBtn = $('st-menu');

  var OFFLINE = 'Sem conexão com a IA. Verifique sua internet.';
  var chats = [], chat = null, files = [], chosen = [], running = {}, shown = null;
  var MAX_VERSIONS = 20, MAX_UNDO = 40;
  var MAX_LINES = 20000, MAX_CHARS = 1000000, LONG = 12000, ANSWER = 4000; /* os limites do servidor */
  var past = new WeakMap(); /* desfazer e refazer de cada conversa, enquanto a página está aberta */

  var el = T.el, icon = T.icon, iconButton = T.iconButton;

  /* ---------- Conversas ---------- */
  function blank() {
    return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), title: '', at: 0, msgs: [], questions: null, index: 0,
      answers: [], next: null, ask: null, offer: false, team: null, chips: null, project: null, cloud: null, siteAt: 0, version: 0, versions: [], look: null, request: '' };
  }
  function save(c) {
    if (chats.indexOf(c) < 0) chats.push(c);
    c.at = Date.now();
    LKS.memoria.put(c).catch(function () { note.textContent = 'Este navegador não deixou guardar a conversa. Ela some ao fechar a página.'; });
    drawList();
  }
  /* Conversas guardadas antes das versões e do painel de edição existirem */
  function upgrade(c) {
    if (c.versions) { c.project = c.project && P.clean(c.project); return c; }
    function old(site) {
      var project = site && P.clean(site.project);
      if (!project) return null;
      var box = el('div'), slots = LKS.site.render(box, project, { still: true }).slots;
      box.querySelectorAll('h2,h3,h4,p,li .site-item').forEach(function (n, i) {
        if (site.edits && typeof site.edits[i] === 'string' && n.lksPath) P.set(project, n.lksPath, site.edits[i]);
      });
      Object.keys(site.photos || {}).forEach(function (i) {
        var slot = slots[i];
        if (!slot) return;
        if (slot.item === null) slot.section.img = site.photos[i]; else slot.section.imgs[slot.item] = site.photos[i];
      });
      return P.clean(project);
    }
    var before = old(c.previous);
    c.project = old(c);
    c.versions = before ? [{ at: c.at, label: 'Versão anterior', project: before }] : [];
    c.look = null; c.request = '';
    delete c.edits; delete c.photos; delete c.previous;
    return c;
  }
  function day(at) {
    var d = new Date(at), now = new Date();
    var days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return days < 1 ? 'Hoje' : days === 1 ? 'Ontem' : d.toLocaleDateString('pt-BR');
  }
  function drawList() {
    chats.sort(function (a, b) { return b.at - a.at; });
    list.replaceChildren.apply(list, chats.map(function (c) {
      var row = el('li'), open = el('button', 'st-chat');
      open.type = 'button';
      open.append(el('strong', '', c.title), el('span', '', day(c.at) + (c.project ? ' · site criado' : '')));
      if (c === chat) open.setAttribute('aria-current', 'true');
      open.addEventListener('click', function () { show(c); closeSide(); });
      row.append(open, chatMenu(c, open));
      return row;
    }));
    emptyNote.hidden = chats.length > 0;
    /* Minha conta > Projetos usa a mesma lista */
    var projects = chats.filter(function (c) { return c.project; }), box = $('acc-sites');
    if (!box) return;
    box.replaceChildren.apply(box, projects.map(function (c) {
      var row = el('li'), a = el('a', 'btn btn-ghost', c.title);
      a.href = '#builder';
      a.addEventListener('click', function () { show(c); });
      row.append(a);
      return row;
    }));
    $('acc-sites-empty').hidden = projects.length > 0;
    $('acc-total').textContent = projects.length;
    $('acc-chats').textContent = chats.length;
    if (LKS.edicoes) $('acc-edits').textContent = LKS.edicoes.left();
    $('acc-last').textContent = chats.length ? day(chats[0].at) : 'Nenhuma ainda';
    $('acc-log').replaceChildren.apply($('acc-log'), chats.slice(0, 15).map(function (c) {
      var row = el('li'), text = el('div');
      text.append(el('h3', '', c.title), el('p', '', (c.project ? 'Site criado, ' + (c.versions.length ? c.versions.length + 1 + ' versões' : '1 versão') : 'Conversa') + '. Última mudança: ' + new Date(c.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })));
      row.append(text);
      return row;
    }));
    $('acc-log-empty').hidden = chats.length > 0;
  }

  /* Menu de cada conversa: renomear, duplicar, baixar e apagar */
  function chatMenu(c, open) {
    var menu = el('details', 'st-row-menu'), summary = el('summary', 'st-icon'), items = el('div');
    summary.setAttribute('aria-label', 'Opções de ' + c.title);
    summary.append(icon('i-dots'));
    function item(label, work) { items.append(T.button(label, function () { menu.open = false; work(); })); }
    item('Renomear', function () {
      var field = el('input', 'st-rename');
      field.value = c.title;
      field.maxLength = 60;
      field.setAttribute('aria-label', 'Novo nome da conversa');
      open.replaceWith(field);
      field.focus();
      field.select();
      var closed = false;
      function finish(keep) {
        if (closed) return;
        closed = true;
        if (keep && field.value.trim()) { c.title = field.value.trim(); c.named = true; save(c); } else drawList();
      }
      field.addEventListener('blur', function () { finish(true); });
      field.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
      });
    });
    if (c.project) {
      item('Duplicar', function () {
        var twin = Object.assign(P.copy(c), { id: blank().id, title: (c.title + ' (cópia)').slice(0, 60), named: true, cloud: null, ask: null });
        save(twin);
        show(twin);
        closeSide();
        T.toast('Projeto duplicado. O original não muda.');
      });
      item('Baixar cópia', function () { LKS.arquivo.saveProject(c.project); });
    }
    item('Apagar', async function () {
      if (!(await T.ask('Apagar "' + c.title + '"?' + (c.project ? ' O site criado nela também será apagado deste aparelho.' + (c.cloud ? ' A cópia salva na sua conta continua lá.' : '') : '') + ' Isso não pode ser desfeito.', 'Apagar'))) return;
      chats.splice(chats.indexOf(c), 1);
      stop(c);
      LKS.memoria.remove(c.id).catch(function () { /* não estava guardada */ });
      if (c === chat) show(blank()); else drawList();
      side.querySelector('.st-new').focus(); /* o botão tocado deixou de existir */
    });
    menu.append(summary, items);
    return menu;
  }
  function drawFacts() {
    var facts = LKS.memoria.facts();
    $('st-facts').replaceChildren.apply($('st-facts'), facts.map(function (fact) {
      var row = el('li', '', fact);
      row.append(iconButton('i-close', 'Esquecer: ' + fact, function () { LKS.memoria.forget(fact); drawFacts(); }));
      return row;
    }));
    $('st-facts-count').textContent = facts.length;
    $('st-facts-empty').hidden = facts.length > 0;
    $('st-forget').hidden = !facts.length;
  }

  /* ---------- Mensagens ---------- */
  /* nunca usa innerHTML com texto da IA ou do cliente */
  function rich(node, text) {
    text.split(/\n{2,}/).forEach(function (block) {
      var p = el('p');
      block.split('\n').forEach(function (line, i) {
        if (i) p.append(el('br'));
        line.replace(/^\s*[-*•]\s+/, '• ').split(/\*\*([^*]+)\*\*/).forEach(function (part, j) { if (part) p.append(j % 2 ? el('strong', '', part) : part); });
      });
      node.append(p);
    });
  }
  /* Pedido longo: aparece o começo, e o resto abre em uma caixa com rolagem */
  function folded(node, text) {
    var more = el('details', 'st-long'), full = el('pre');
    full.tabIndex = 0;
    more.append(el('summary', '', 'Ver tudo (' + lines(text).toLocaleString('pt-BR') + ' linhas)'), full);
    more.addEventListener('toggle', function () { full.textContent = more.open ? text : ''; });
    node.append(el('p', '', text.slice(0, 400).trim() + '...'), more);
  }
  /* páginas que a Web consultou de verdade, com o endereço de cada uma */
  function sources(found) {
    var box = el('details', 'st-sources'), ul = el('ul');
    box.append(el('summary', '', 'Fontes consultadas (' + found.length + ')'), ul);
    found.forEach(function (f) { if (!/^https:\/\//.test(f.url)) return; var li = el('li'), a = el('a', '', f.title || f.url); a.href = f.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.append(a); ul.append(li); });
    return box;
  }
  function lines(text) { return text.split('\n').length; }
  function draw(c, m, i) {
    var box = c.project && i >= c.siteAt ? after : log;
    var row = el('div', 'st-msg ' + (m.mine ? 'is-mine' : 'is-ai'));
    row.append(el('span', 'sr-only', m.mine ? 'Você:' : 'LKS:'));
    if (m.files) {
      var media = el('div', 'st-files');
      m.files.forEach(function (f) {
        if (f.src) { var img = el('img'); img.src = f.src; img.alt = f.name; media.append(img); }
        else { var tag = el('span', 'st-file', f.name); tag.prepend(icon('i-file')); media.append(tag); }
      });
      row.append(media);
    }
    if (m.text) { var body = el('div', 'st-text'); if (m.mine && m.text.length > 3000) folded(body, m.text); else rich(body, m.text); row.append(body); }
    if (m.sources) row.append(sources(m.sources));
    box.append(row);
    return row;
  }
  function say(c, mine, text, extra) {
    var m = Object.assign({ mine: mine, text: text }, extra);
    c.msgs.push(m);
    if (mine && !c.title) c.title = (text || m.files[0].name).slice(0, 300).replace(/\s+/g, ' ').slice(0, 60);
    save(c);
    if (c !== chat) return null;
    $('st-hello').hidden = true;
    var node = draw(c, m, c.msgs.length - 1);
    drawBusy(); /* o aviso de espera fica sempre por último */
    if (mine) bottom(); else follow();
    return node;
  }
  /* A conversa acompanha o fim sozinha, menos quando a pessoa subiu para ler: aí aparece o botão "Ir para o fim". */
  var near = true, down = iconButton('i-back', 'Ir para o fim da conversa', function () { bottom(); });
  down.classList.add('st-down'); down.hidden = true;
  $('bchat-foot').prepend(down);
  scroller.addEventListener('scroll', function () {
    near = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
    down.hidden = near;
  }, { passive: true });
  function bottom() { near = true; down.hidden = true; scroller.scrollTop = scroller.scrollHeight; }
  function seeSite() { scroller.scrollTo({ top: scroller.scrollTop + $('builder-preview').getBoundingClientRect().top - scroller.getBoundingClientRect().top - 74, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  function follow() { if (near) bottom(); else down.hidden = false; }
  /* who: quem da equipe está com o trabalho nesta etapa */
  function busy(c, label, who) {
    if (label) running[c.id] = { label: label, who: who || (running[c.id] || {}).who || [], at: Date.now(), control: (running[c.id] || {}).control || new AbortController() }; else delete running[c.id];
    if (c === chat) drawFoot();
  }
  function stop(c) { if (running[c.id]) running[c.id].control.abort(); }
  var ticking = 0, TEAM = [['web', 'Web'], ['criativa', 'Criativa'], ['construtora', 'Construtora']];
  function drawBusy() {
    var old = studio.querySelector('.st-busy'), job = running[chat.id];
    if (old) old.remove();
    clearInterval(ticking);
    if (!job) return;
    ticking = setInterval(tick, 1000); /* o relógio só anda enquanto há trabalho */
    var node = el('div', 'st-busy'), clock = el('time');
    clock.setAttribute('aria-hidden', 'true');
    var label = el('span', '', job.label);
    label.setAttribute('role', 'status');
    node.append(el('i'), el('i'), el('i'), label, clock);
    if (job.who.length) {
      var crew = el('ul', 'st-crew');
      crew.setAttribute('aria-label', 'Quem da equipe está trabalhando');
      TEAM.forEach(function (t) { var li = el('li', '', t[1]); if (job.who.indexOf(t[0]) >= 0) li.setAttribute('aria-current', 'step'); crew.append(li); });
      node.append(crew);
    }
    (chat.project ? after : log).append(node);
    tick();
    follow();
  }
  function tick() {
    var clock = studio.querySelector('.st-busy time'), job = running[chat && chat.id];
    if (!clock || !job) return;
    var s = Math.floor((Date.now() - job.at) / 1000);
    clock.textContent = s > 2 ? s + ' s' : '';
  }

  /* ---------- Site ---------- */
  /* calm: redesenha sem repetir as animações de entrada */
  function drawSite(c, calm) {
    if (!c.project) {
      shown = null;
      preview.hidden = true;
      preview.replaceChildren();
      return changed();
    }
    if (shown !== c.project) {
      var page = calm ? LKS.site.page() : 0;
      shown = c.project;
      LKS.site.render(preview, c.project, { page: page, calm: calm });
      LKS.identidade = function () { return LKS.site.summary(c.project); };
      preview.hidden = false;
      /* a foto escolhida fica no projeto: o site publicado sai igual à prévia */
      LKS.site.loadPhotos().then(function (n) { if (n && shown === c.project) save(c); });
    }
    changed();
  }
  function changed() { document.dispatchEvent(new CustomEvent('lks:projeto')); }

  /* ---------- Mudanças, desfazer e versões ---------- */
  function trail(c) {
    if (!past.has(c)) past.set(c, { undo: [], redo: [] });
    return past.get(c);
  }
  function move(c, from, to) {
    var project = from.pop();
    if (!project) return;
    to.push(c.project);
    c.project = project;
    save(c);
    if (c === chat) { drawSite(c, true); drawFoot(true); }
  }
  /* Toda mudança passa por aqui: work altera uma cópia, e a anterior vai para "desfazer". */
  function change(work, c) {
    c = c || chat;
    if (!c.project) return;
    var next = P.copy(c.project), t = trail(c);
    next = work(next) || next;
    t.undo.push(c.project);
    if (t.undo.length > MAX_UNDO) t.undo.shift();
    t.redo = [];
    c.project = next;
    if (!c.named) c.title = next.title;
    save(c);
    if (c === chat) drawSite(c, true);
  }
  function keepVersion(c, label) {
    if (!c.project) return;
    c.versions.push({ at: Date.now(), label: label, project: c.project });
    if (c.versions.length > MAX_VERSIONS) c.versions.shift();
  }
  function restore(i) {
    var c = chat, version = c.versions[i];
    if (!version) return;
    c.versions.splice(i, 1);
    keepVersion(c, 'Antes de voltar para outra versão');
    change(function () { return P.copy(version.project); }, c);
    drawFoot(true);
  }
  LKS.estudio = {
    project: function () { return chat && chat.project; },
    versions: function () { return chat.versions; },
    change: change,
    undo: function () { var t = trail(chat); move(chat, t.undo, t.redo); },
    redo: function () { var t = trail(chat); move(chat, t.redo, t.undo); },
    can: function () { var t = trail(chat); return { undo: t.undo.length > 0, redo: t.redo.length > 0 }; },
    keep: function (label) { keepVersion(chat, label); save(chat); changed(); },
    restore: restore,
    chats: function () { return chats; },
    current: function () { return chat; },
    /* Guarda a conversa sem mudar a data nem redesenhar a lista */
    store: function (c) { if (chats.indexOf(c) >= 0) LKS.memoria.put(c).catch(function () { /* já avisado ao salvar */ }); },
    /* Projeto que veio da conta. Se já existe neste aparelho, a versão daqui fica guardada em "Versões". */
    fromCloud: function (cloud, project, label) {
      var c = chats.find(function (x) { return x.cloud && x.cloud.id === cloud.id; });
      if (c && c.project && JSON.stringify(c.project) !== JSON.stringify(project)) { keepVersion(c, label); change(function () { return project; }, c); }
      if (!c) {
        c = Object.assign(blank(), { title: project.title, project: project, siteAt: 1, version: 1, msgs: [{ mine: false, text: 'Abri "' + project.title + '" da sua conta. Pode personalizar ou pedir mudanças aqui.' }] });
        save(c);
      }
      c.cloud = cloud;
      save(c);
      show(c);
      closeSide();
    },
    /* Abre projetos e conversas de um arquivo */
    /* Importar só acrescenta: nunca troca o que já existe, e o que já está igual neste aparelho não entra de novo. */
    open: function (list) {
      /* cópia de um projeto só: basta o site ser igual. Conversa de backup: site e mensagens iguais. */
      var mark = function (c, whole) { return JSON.stringify([c.project ? P.clean(c.project) : null, whole && c.msgs.map(function (m) { return [m.mine === true, m.text]; })]); };
      var last = null, added = 0;
      list.forEach(function (c) {
        var twin = chats.find(function (x) { return mark(x, !c.opened) === mark(c, !c.opened); });
        if (twin) { last = last || twin; return; }
        var made = Object.assign(blank(), c, { id: blank().id });
        delete made.opened;
        save(made); last = made; added += 1;
      });
      show(last);
      closeSide();
      return added;
    },
    /* Chega de Serviços, Soluções e orçamento com o pedido começado: conversa nova, pronta para enviar */
    start: function (text) {
      if (chat.msgs.length) show(blank());
      setText(text);
      location.hash = 'builder';
      setTimeout(function () { input.focus(); }, 80);
      return false;
    },
    /* Dúvida pronta: abre a conversa e envia */
    ask: function (text) {
      LKS.estudio.start(text);
      $('bchat-form').requestSubmit();
    },
    /* Estilo escolhido antes de criar */
    look: function (key) {
      if (key === undefined) return chat.look;
      chat.look = key;
      if (chat.msgs.length) save(chat);
      drawFoot(true);
    }
  };
  LKS.fotosDaConversa = function () {
    return chat.msgs.reduce(function (all, m) { return all.concat((m.files || []).filter(function (f) { return f.src; })); }, []);
  };

  function show(c) {
    LKS.voz.stop();
    chat = c;
    files = [];
    chosen = [];
    if (!c.project) shown = null;
    log.replaceChildren();
    after.replaceChildren();
    c.msgs.forEach(function (m, i) { draw(c, m, i); });
    $('st-hello').hidden = c.msgs.length > 0;
    drawSite(c);
    drawTray();
    drawList();
    near = true;
    drawFoot();
    drawTeam();
    bottom();
  }

  /* ---------- Rodapé: opções e campo de mensagem ---------- */
  function question(c) { return c.questions && c.index < c.questions.length ? c.questions[c.index] : null; }
  function chip(label, onClick, className) {
    var b = el('button', className || '', label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    options.append(b);
    return b;
  }
  /* still: não rola a conversa, para quem está olhando o site */
  function drawFoot(still) {
    var c = chat, q = question(c), top = scroller.scrollTop;
    options.replaceChildren();
    chosen = [];
    drawBusy();
    options.classList.toggle('is-row', Boolean(c.project));
    if (!running[c.id]) {
      if (c.next) chip('Tentar de novo', function () { STEPS[c.next](c); }, 'is-next');
      else if (q) drawQuestion(c, q);
      else {
        if (c.offer || (c.questions && !c.project)) chip(c.project ? 'Criar nova versão' : 'Criar meu site', function () { create(c); }, 'is-next');
        if (c.project && !c.offer && LKS.publicar) chip('Publicar no ar', function () { var go = studio.querySelector('[data-a="publicar"]'); if (go) go.click(); }, 'is-next');
        if (c.project && !c.offer && after.childElementCount) chip('Ver o site', seeSite);
        if (guided() && !c.offer) (c.chips || []).forEach(function (x) { chip(x.label, function () { setText(x.text); send(); }); });
        if (c.canUndo && trail(c).undo.length) chip('Desfazer a mudança', function () { c.canUndo = false; LKS.estudio.undo(); });
        if (c.offerBack && c.versions.length) chip('Voltar para a versão anterior', function () { restore(c.versions.length - 1); });
      }
    }
    input.placeholder = q && q.form ? 'Dúvidas? Escreva aqui' : q && !c.next ? 'Ou escreva sua resposta' : c.msgs.length ? (c.project ? 'Peça uma mudança ou tire uma dúvida' : 'Escreva sua mensagem') : 'Conte sobre o site que você quer';
    var look = P.findLook(c.look);
    if (look && !c.project && !running[c.id]) {
      var tag = chip('Estilo: ' + look.name, function () { LKS.estudio.look(null); }, 'is-look');
      tag.append(icon('i-close'));
      tag.setAttribute('aria-label', 'Tirar o estilo ' + look.name);
      if (!q) options.prepend(tag);
    }
    updateSend();
    if (still === true) scroller.scrollTop = top; else follow();
  }
  function drawStore(c) {
    var known = LKS.loja.guess(said(c, false).join('\n')), mine = c.store || {};
    c.store = mine;
    Object.keys(known).forEach(function (k) { if (mine[k] === undefined) mine[k] = known[k]; });
    options.append(LKS.loja.form(mine, function () { save(c); }, function () { answer(c, LKS.loja.summary(mine)); }));
  }
  function drawQuestion(c, q) {
    var next;
    if (q.form) return drawStore(c);
    q.options.forEach(function (label) {
      var b = chip(label, function () {
        if (!q.multiple) return answer(c, label);
        var i = chosen.indexOf(label);
        if (i < 0) chosen.push(label); else chosen.splice(i, 1);
        b.setAttribute('aria-pressed', String(i < 0));
        next.hidden = !chosen.length;
        updateSend();
      });
      if (q.multiple) b.setAttribute('aria-pressed', 'false');
    });
    if (q.multiple) {
      next = chip('Continuar', function () { answer(c, chosen.join(', ')); }, 'is-next');
      next.hidden = true;
    }
    chip('Pular', function () { answer(c, ''); });
  }
  function updateSend() {
    /* durante o trabalho da IA, o mesmo botão interrompe */
    var working = Boolean(running[chat.id]);
    if (sendBtn.classList.contains('is-stop') !== working) {
      sendBtn.classList.toggle('is-stop', working);
      sendBtn.setAttribute('aria-label', working ? 'Interromper' : 'Enviar mensagem');
      sendBtn.replaceChildren(icon(working ? 'i-stop' : 'i-up'));
    }
    sendBtn.disabled = !working && !(input.value.trim() || files.length || chosen.length);
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 160) + 'px';
  }
  function setText(value) { input.value = value; input.dispatchEvent(new Event('input')); }

  /* ---------- Falar com o servidor ---------- */
  function uuid() {
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    return Array.prototype.map.call(b, function (n, i) { return ([4, 6, 8, 10].indexOf(i) < 0 ? '' : '-') + (n + 256).toString(16).slice(1); }).join('');
  }
  function pause(ms, signal) {
    return new Promise(function (resolve, reject) {
      if (signal.aborted) throw new DOMException('', 'AbortError');
      var timer = setTimeout(resolve, ms);
      signal.addEventListener('abort', function () { clearTimeout(timer); reject(new DOMException('', 'AbortError')); });
    });
  }
  /* Quem está na conta usa os limites da conta. O número do pedido é o mesmo ao tentar de novo: se a IA já respondeu, a resposta volta sem novo gasto. */
  async function request(c, path, payload) {
    var response, signal = running[c.id].control.signal, headers = { 'Content-Type': 'application/json' };
    var user = LKS.nuvem ? await LKS.nuvem.me().catch(function () { return null; }) : null;
    if (user) headers.Authorization = 'Bearer ' + user.token;
    var body = JSON.stringify(Object.assign({}, payload, { pedido: c.ask }, user && c.cloud && c.cloud.owner === user.id ? { projeto: c.cloud.id } : {}));
    try {
      for (var tries = 0; tries < 20; tries++) {
        response = await fetch(path, { method: 'POST', headers: headers, body: body, signal: signal });
        if (response.status !== 409) break;
        await pause(4000, signal); /* o mesmo pedido ainda está sendo feito, por exemplo depois de a internet cair */
      }
    } catch (e) { throw new Error(e.name === 'AbortError' ? 'Cancelado. Nada mudou.' : OFFLINE); }
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw Object.assign(new Error((data.error && data.error.message) || 'Não foi possível falar com a IA agora. Tente de novo.'), { code: data.error && data.error.code });
    return data;
  }
  /* Uma etapa por vez. Se falhar, ou se a página fechar no meio, "Tentar de novo" continua dali. */
  async function step(c, name, label, who, work) {
    if (c.next !== name || !c.ask) c.ask = uuid();
    c.next = name;
    c.offer = false;
    save(c);
    busy(c, label, who);
    try {
      await work();
    } catch (error) {
      say(c, false, error.message, { notice: true });
    }
    busy(c, '');
  }
  function done(c) { c.next = c.ask = null; }
  function notes(c) {
    return c.msgs.reduce(function (all, m) {
      return all.concat((m.files || []).filter(function (f) { return f.note; }).map(function (f) { return (f.name + ': ' + f.note).slice(0, 500); }));
    }, []).slice(-8);
  }
  /* O que o cliente escreveu livremente antes (0) ou depois (1) do primeiro site */
  function said(c, later) {
    return c.msgs.filter(function (m) { return m.mine && !m.answer && m.text && Boolean(m.version) === later; }).map(words);
  }
  /* De um pedido longo, o que segue para a IA é o resumo que ela mesma fez ao ler tudo */
  function words(m) { return m.brief || m.text; }
  function brief(c) {
    var all = said(c, false);
    while (all.length > 2 && all.join('\n').length > 40000) all.splice(1, 1); /* ficam a primeira e as mais novas */
    var text = all.join('\n');
    return (text.length < 10 ? 'Quero um site para o meu negócio. ' + text : text).slice(0, 40000);
  }

  /* ---------- Modo guiado: enquanto a IA não está ligada ---------- */
  function guided() { return Boolean(LKS.guiado && LKS.vitrine && LKS.vitrine()); }
  function assist(c) {
    var last = c.msgs.filter(function (m) { return m.mine; }).pop(), out = LKS.guiado.answer(c, last.text, last.files);
    done(c);
    c.offer = false; c.questions = null;
    (last.files || []).forEach(function (f) { delete f.data; });
    c.chips = out.chips;
    if (out.team) learnTeam(c, out.team);
    if (out.undo) { if (trail(c).undo.length) move(c, trail(c).undo, trail(c).redo); else if (c.versions.length) restore(c.versions.length - 1); else out.say = 'Não há mudança para desfazer.'; learnTeam(c, { criativa: 'modelo ' + ((P.MODELS.find(function (m) { return m.key === c.project.design.model; }) || {}).name || 'atual'), construtora: 'voltei para a versão anterior' }); }
    if (out.project) return present(c, out.project, out.say);
    if (out.change) {
      keepVersion(c, before(out.label));
      change(function () { return out.change; }, c);
      c.canUndo = true;
    }
    say(c, false, out.say);
    if (c === chat) drawFoot();
  }
  function before(text) { return 'Antes de: ' + text.replace(/\s+/g, ' ').trim().slice(0, 50); }

  /* ---------- A equipe ---------- */
  /* O que a Web entendeu, o que a Criativa decidiu e o que a Construtora fez: uma ficha só, que segue em todas as etapas. */
  function learnTeam(c, sheet) {
    if (!sheet) return;
    c.team = c.team || {};
    TEAM.forEach(function (t) { if (sheet[t[0]]) c.team[t[0]] = sheet[t[0]]; });
    drawTeam();
  }
  function drawTeam() {
    var sheet = (chat && chat.team) || {}, any = TEAM.some(function (t) { return sheet[t[0]]; });
    $('st-team').hidden = !any;
    $('st-team-list').replaceChildren.apply($('st-team-list'), TEAM.filter(function (t) { return sheet[t[0]]; }).map(function (t) { var li = el('li'); li.append(el('strong', '', t[1]), el('p', '', sheet[t[0]])); return li; }));
  }

  async function talk(c) {
    if (guided()) return assist(c);
    var go = null, off = false;
    await step(c, 'talk', 'Pensando', ['web'], async function () {
      var history = c.msgs.filter(function (m) { return !m.notice; });
      var last = history.pop();
      while (last && !last.mine) last = history.pop();
      var p = c.project;
      if (last.text.length > LONG && !last.brief) {
        busy(c, 'Lendo o seu pedido inteiro. Pode levar um minuto');
        last.brief = (await request(c, '/api/conversa', { step: 'resumo', message: last.text })).brief;
        save(c);
        busy(c, 'Pensando');
      }
      var data;
      try { data = await request(c, '/api/conversa', {
        message: words(last),
        attachments: (last.files || []).filter(function (f) { return f.src || f.data; }).map(LKS.anexos.payload),
        history: history.slice(-150).map(function (m) {
          return { who: m.mine ? 'cliente' : 'ia', text: words(m) + (m.files || []).map(function (f) { return '\n[anexo ' + f.name + ': ' + (f.note || 'sem nota') + ']'; }).join('') };
        }),
        memory: LKS.memoria.facts(),
        stage: p ? 'criado' : question(c) ? 'perguntas' : c.questions ? 'pronto' : 'inicio',
        team: c.team || undefined,
        site: p ? ('Nome: ' + p.title + '\nSeções: ' + p.sections.map(function (s) { return s.heading; }).join('; ')).slice(0, 1200) : ''
      }); } catch (e) {
        if (e.code !== 'not_configured' || !LKS.guiado) throw e;
        off = true; /* a chave da IA saiu do servidor: segue no modo guiado */
        return done(c);
      }
      learnTeam(c, data.team);
      (last.files || []).forEach(function (f, i) { f.note = data.notes[i] || ''; delete f.data; });
      done(c);
      c.offer = data.action === 'criar';
      go = data.action === 'perguntas' ? ask : data.action === 'editar' && data.request ? edit : null;
      c.request = data.request || '';
      c.canUndo = false;
      if (data.memory.length) { LKS.memoria.learn(data.memory); drawFacts(); }
      say(c, false, data.reply, data.sources && data.sources.length ? { sources: data.sources } : undefined);
    });
    if (off) return assist(c);
    if (go) go(c);
  }

  function places(p) { return p.sections.map(function (s) { return s.type + '|' + s.heading; }).join('\n'); }
  /* A IA muda o site pronto. As fotos não são enviadas: só a ficha com textos e estilo. */
  function edit(c) {
    return step(c, 'edit', 'Fazendo a mudança no site', ['criativa', 'construtora'], async function () {
      var light = P.copy(c.project);
      light.logo = light.icon = null;
      light.sections.forEach(function (s) { s.img = s.stock = null; s.imgs = []; s.stocks = []; });
      var mine = c.msgs.filter(function (m) { return m.mine && !m.answer; }).pop();
      var data = await request(c, '/api/builder', { step: 'edit', request: c.request, said: (mine ? words(mine) : '') + '\n' + notes(c).slice(-2).join('\n'), team: c.team || undefined, project: light });
      /* as mudanças apontam para a posição de cada seção: se ela mudou nesse meio tempo, não aplica */
      if (data.changes && places(c.project) !== places(light)) throw new Error('Você reorganizou as seções enquanto a IA trabalhava, então a mudança dela não foi aplicada. Peça de novo.');
      done(c);
      if (data.changes) {
        var old = c.project;
        keepVersion(c, before(c.request));
        change(function (p) { return P.applyChanges(p, data.changes) || old; }, c);
        c.canUndo = true;
      }
      say(c, false, data.reply);
    });
  }

  function ask(c) {
    return step(c, 'ask', 'Preparando as perguntas', ['web', 'criativa'], async function () {
      var data = await request(c, '/api/builder', { step: 'questions', prompt: brief(c), notes: notes(c), team: c.team || undefined });
      c.questions = data.questions;
      c.index = 0;
      c.answers = [];
      done(c);
      say(c, false, c.questions[0].text);
    });
  }

  var UNSURE = /^(?:(?:eu |ainda )*n[aã]o (?:sei|fa[cç]o ideia|tenho (?:ideia|certeza|prefer[eê]ncia)|decidi)|sei l[aá]|tanto faz|qualquer (?:um|uma|coisa|cor)|pode (?:escolher|decidir|ser qualquer)|escolh[ae] (?:voc[eê]|por mim|a[ií])|voc[eê] (?:que )?(?:sabe|escolhe|decide)|me ajud[ae]|sem prefer[eê]ncia)(?![\p{L}]).{0,60}$/iu;
  function answer(c, value) {
    var q = question(c);
    if (!q || running[c.id]) return;
    say(c, true, value || 'Pular', { answer: true });
    /* quem não sabe recebe uma recomendação, e ela vale como resposta */
    var tip = !q.form && UNSURE.test(value.trim()) && q.tip ? q.tip : '';
    if (value) c.answers.push({ question: q.text, answer: (tip ? value + ' (o cliente não decidiu; recomendação feita a ele: ' + tip + ')' : value).slice(0, ANSWER) });
    c.index += 1;
    if (!question(c)) return create(c);
    say(c, false, (tip ? tip + '\n\n' : '') + question(c).text);
    drawFoot();
  }

  function create(c) {
    return step(c, 'create', 'Criando seu site: textos, cores e seções. Leva até um minuto', ['criativa', 'construtora'], async function () {
      var changes = said(c, true).reverse().join('\n').slice(0, ANSWER);
      var data = await request(c, '/api/builder', {
        prompt: brief(c), notes: notes(c), team: c.team || undefined, store: c.store,
        answers: (changes ? [{ question: 'Mudanças de cores, estilo ou conteúdo, que valem mais que as respostas anteriores:', answer: changes }] : []).concat(c.answers.slice(0, 5))
      });
      var project = P.clean(data.project);
      if (!project) { c.ask = null; throw new Error('A resposta da IA veio em um formato inesperado. Tente de novo.'); }
      done(c);
      if (c.look) {
        /* cor pedida na conversa vale mais que a do estilo escolhido */
        var own = c.answers.some(function (a) { return /\bcor(es)?\b/i.test(a.question) && !/escolher por mim|manter as cores|estilo|não decidiu; recomendação/i.test(a.answer); });
        P.applyLook(project, c.look, own);
        c.look = null;
      }
      var old = c.project;
      if (old) {
        keepVersion(c, 'Versão ' + c.version);
        /* o que o cliente cadastrou no painel continua na versão nova */
        Object.assign(project.contact, old.contact);
        ['logo', 'icon', 'float', 'note'].forEach(function (k) { project[k] = old[k]; });
      }
      c.offerBack = Boolean(old);
      c.project = null; /* as falas abaixo ficam antes do site */
      if (project.design.concept) say(c, false, project.design.concept);
      var tip = c.msgs.some(function (m) { return m.files && m.files.some(function (f) { return f.src; }); })
        ? ' As fotos que você enviou estão em "Personalizar > Fotos".' : '';
      if (!old && !(c.store && c.store.name) && said(c, false).join(' ').toLowerCase().indexOf(project.title.toLowerCase()) < 0) {
        tip = ' O nome "' + project.title + '" é uma sugestão minha: se quiser, peça outras ideias de nome.' + tip;
      }
      var last = say(c, false, 'Seu site está pronto! Toque em "Personalizar" para mudar estilo, cores, seções e fotos, ou peça uma mudança aqui na conversa. Quando gostar, toque em "Publicar no ar".' + tip);
      reveal(c, project, last);
    });
  }
  function reveal(c, project, last) {
    past.delete(c);
    put(c, project);
    if (last) {
      if (after.childElementCount) { show(c); last = log.lastElementChild; } else drawSite(c);
      requestAnimationFrame(function () { last.scrollIntoView({ block: 'start' }); });
    }
  }
  /* Site novo do modo guiado: a fala fica antes do site, como no caminho com a IA */
  function present(c, project, text) {
    c.project = null; c.look = null;
    var last = say(c, false, text);
    reveal(c, project, last);
    if (c === chat) drawFoot(true);
  }
  function put(c, project) {
    Object.assign(c, { project: project, siteAt: c.msgs.length, version: c.version + 1 });
    if (!c.named) c.title = project.title;
    save(c);
  }
  var STEPS = { talk: talk, ask: ask, create: create, edit: edit };

  function send() {
    var c = chat, text = input.value.trim();
    LKS.voz.stop();
    if (running[c.id] || !(text || files.length || chosen.length)) return;
    if (lines(text) > MAX_LINES || text.length > MAX_CHARS) {
      status.textContent = 'Seu texto tem ' + lines(text).toLocaleString('pt-BR') + ' linhas. O máximo é 20.000 linhas, ou 1 milhão de letras.';
      return;
    }
    var picked = files, choices = chosen.slice();
    setText('');
    files = [];
    drawTray();
    /* pergunta em andamento: texto é resposta, a não ser que venha com anexo ou seja uma dúvida */
    if (question(c) && !question(c).form && !c.next && !picked.length && text.length <= ANSWER && !/\?\s*$/.test(text)) return answer(c, choices.concat(text || []).join(', '));
    say(c, true, text, { files: picked.length ? picked : undefined, version: c.version });
    talk(c);
  }

  /* ---------- Anexos ---------- */
  function drawTray() {
    tray.hidden = !files.length;
    tray.replaceChildren.apply(tray, files.map(function (f, i) {
      var item = el('li');
      if (f.src) { var img = el('img'); img.src = f.src; img.alt = f.name; item.append(img); }
      else { item.append(icon('i-file'), el('span', '', f.name)); }
      item.append(iconButton('i-close', 'Tirar ' + f.name, function () { files.splice(i, 1); drawTray(); }));
      return item;
    }));
    updateSend();
  }
  async function attach(picked) {
    var c = chat;
    for (var i = 0; i < picked.length; i++) {
      if (files.length >= LKS.anexos.MAX) { status.textContent = 'Envie até ' + LKS.anexos.MAX + ' anexos por mensagem.'; break; }
      status.textContent = 'Preparando o anexo...';
      try {
        var ready = await LKS.anexos.read(picked[i]);
        if (c !== chat) return;
        files.push(ready);
        status.textContent = '';
      } catch (e) { status.textContent = e.message; }
    }
    drawTray();
  }
  function closePlus() { plusMenu.hidden = true; plus.setAttribute('aria-expanded', 'false'); }
  plus.addEventListener('click', function () {
    plusMenu.hidden = !plusMenu.hidden;
    plus.setAttribute('aria-expanded', String(!plusMenu.hidden));
  });
  plusMenu.addEventListener('change', function (e) {
    var picked = Array.prototype.slice.call(e.target.files);
    e.target.value = '';
    closePlus();
    attach(picked);
  });
  $('st-camera').addEventListener('click', async function (e) {
    if (!LKS.anexos.live()) return; /* celular: segue para a câmera do aparelho */
    e.preventDefault();
    closePlus();
    try { var photo = await LKS.anexos.shoot(); if (photo) attach([photo]); } catch (error) { status.textContent = error.message; }
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.st-plus')) closePlus();
    side.querySelectorAll('.st-row-menu[open]').forEach(function (m) { if (!m.contains(e.target)) m.open = false; });
  });
  input.addEventListener('paste', function (e) {
    var pasted = Array.prototype.filter.call(e.clipboardData.files, function (f) { return /^image\//.test(f.type); });
    if (pasted.length) { e.preventDefault(); attach(pasted); return; }
    /* o navegador leva minutos para colar milhares de linhas; assim é na hora */
    var text = e.clipboardData.getData('text/plain');
    if (text.length < 3000) return;
    e.preventDefault();
    input.setRangeText(text.replace(/\r\n?/g, '\n'), input.selectionStart, input.selectionEnd, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  /* ---------- Voz ---------- */
  mic.addEventListener('click', function () {
    if (LKS.voz.active()) return LKS.voz.stop();
    if (!LKS.voz.supported) {
      status.textContent = 'Este navegador não grava voz. Use o Chrome ou o microfone do teclado do celular.';
      return;
    }
    var before = input.value.trim();
    mic.setAttribute('aria-pressed', 'true');
    mic.setAttribute('aria-label', 'Parar de gravar');
    form.classList.add('is-listening');
    status.textContent = 'Ouvindo. Fale agora.';
    LKS.voz.start({
      text: function (said) { setText((before ? before + ' ' : '') + said); },
      time: function (s) { status.textContent = 'Ouvindo... ' + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) + '. Toque em enviar quando terminar.'; },
      end: function (message) {
        mic.setAttribute('aria-pressed', 'false');
        mic.setAttribute('aria-label', 'Gravar mensagem de voz');
        form.classList.remove('is-listening');
        status.textContent = message;
      }
    });
  });

  /* ---------- Menu lateral ---------- */
  var wide = matchMedia('(min-width:960px)');
  function closeSide() {
    var had = side.contains(document.activeElement);
    studio.classList.remove('side-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    side.inert = !wide.matches;
    shade.hidden = true;
    if (had && !wide.matches) menuBtn.focus();
  }
  menuBtn.addEventListener('click', function () {
    studio.classList.add('side-open');
    menuBtn.setAttribute('aria-expanded', 'true');
    side.inert = false;
    shade.hidden = false;
    $('st-side-close').focus();
  });
  $('st-side-close').addEventListener('click', closeSide);
  shade.addEventListener('click', closeSide);
  wide.addEventListener('change', closeSide);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    closePlus();
    side.querySelectorAll('.st-row-menu[open]').forEach(function (m) { m.open = false; });
    if (studio.classList.contains('side-open')) closeSide();
  });
  studio.querySelectorAll('[data-new-chat]').forEach(function (b) {
    b.addEventListener('click', function () { show(blank()); closeSide(); if (wide.matches) input.focus(); });
  });
  $('st-forget').addEventListener('click', function () { LKS.memoria.forget(); drawFacts(); });

  /* ---------- Abrir, colar e guardar projetos ---------- */
  function openText(text) {
    var found = LKS.arquivo.read(text);
    drawFacts();
    var added = LKS.estudio.open(found), again = found.length - added;
    T.toast(!added ? (found.length === 1 ? 'Este projeto já estava neste aparelho.' : 'Tudo o que está no arquivo já estava neste aparelho.') : found.length === 1 ? 'Projeto aberto.' : added + (added === 1 ? ' conversa recuperada.' : ' conversas recuperadas.') + (again ? ' ' + again + ' já estava' + (again === 1 ? '' : 'm') + ' aqui.' : ''));
  }
  $('st-open').addEventListener('change', async function (e) {
    var file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try { openText(await file.text()); } catch (error) { note.textContent = error.message; }
  });
  $('st-paste').addEventListener('click', function () {
    var box = el('dialog', 'st-dialog is-small'), head = el('div', 'st-dialog-head'), body = el('div', 'st-dialog-body'), area = el('textarea'), error = el('p', 'sp-error'), label = el('label', '', 'Código do projeto, que começa com LKS1:');
    head.append(el('h2', '', 'Colar código do projeto'), T.iconButton('i-close', 'Fechar', function () { box.close(); }));
    area.id = 'st-code'; label.htmlFor = 'st-code'; area.rows = 6;
    error.setAttribute('role', 'alert');
    body.append(label, area, error, T.button('Abrir projeto', function () {
      try { openText(area.value); box.close(); } catch (e) { error.textContent = e.message; }
    }, 'btn btn-primary'));
    box.append(head, body);
    box.addEventListener('close', function () { box.remove(); });
    document.body.append(box);
    box.showModal();
  });
  $('st-backup').addEventListener('click', function () {
    if (!chats.length) { note.textContent = 'Ainda não há conversas para guardar.'; return; }
    LKS.arquivo.saveAll(chats);
    note.textContent = 'Backup baixado. Guarde o arquivo em um lugar seguro.';
  });
  $('acc-erase').addEventListener('click', async function () {
    if (!(await T.ask('Apagar todas as conversas, sites e a memória da IA deste aparelho? Isso não pode ser desfeito.', 'Apagar tudo'))) return;
    chats.forEach(stop);
    try { await LKS.memoria.clear(); } catch (e) { /* nada guardado */ }
    chats = [];
    LKS.memoria.forget();
    try { localStorage.removeItem('lks-equipe'); } catch (e) { /* sem armazenamento */ }
    LKS.conta.forget();
    setText('');
    drawFacts();
    show(blank());
    T.toast('Tudo foi apagado deste aparelho.');
  });

  form.addEventListener('submit', function (e) { e.preventDefault(); if (running[chat.id] && document.activeElement === sendBtn) stop(chat); else send(); });
  input.addEventListener('input', updateSend);
  var counting = false;
  input.addEventListener('input', function () {
    var n = input.value.length > 3000 ? lines(input.value) : 0;
    if (n || counting) status.textContent = n ? n.toLocaleString('pt-BR') + ' de 20.000 linhas' : '';
    counting = n > 0;
  });
  input.addEventListener('keydown', function (e) {
    /* no celular, Enter pula linha; quem envia é o botão */
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); send(); }
  });
  document.addEventListener('lks:vitrine', function () { if (chat) drawFoot(true); });
  document.addEventListener('lks:view', function (e) { if (e.detail.view !== 'builder') { LKS.voz.stop(); closeSide(); } else if (question(chat)) requestAnimationFrame(bottom); }); /* quem chega com uma pergunta aberta vê a pergunta */

  /* o teclado do celular não pode cobrir o campo de mensagem */
  if (window.visualViewport) {
    var fit = function () {
      var v = window.visualViewport, open = v.scale === 1 && window.innerHeight - v.height > 120;
      studio.style.height = open ? v.height + 'px' : '';
      studio.style.top = open ? v.offsetTop + 'px' : '';
    };
    window.visualViewport.addEventListener('resize', fit);
    window.visualViewport.addEventListener('scroll', fit);
  }

  show(blank());
  drawFacts();
  closeSide();
  LKS.memoria.all().then(function (saved) {
    chats = saved.map(upgrade).filter(function (c) { return !chats.some(function (n) { return n.id === c.id; }); }).concat(chats);
    drawList();
  }).catch(function () { note.textContent = 'Este navegador não permite guardar conversas. Elas somem ao fechar a página.'; });
})();
