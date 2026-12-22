/* Estúdio de criação: conversa com a IA, perguntas, prévia do site e histórico de conversas. */
(function () {
  'use strict';
  var LKS = window.LKS;
  var $ = function (id) { return document.getElementById(id); };
  var studio = $('view-builder'), input = $('builder-prompt'), sendBtn = $('builder-start'), status = $('builder-status');
  if (!studio || !input || !LKS.memoria) return;
  var preview = $('builder-preview'), scroller = $('bchat-scroll'), log = $('bchat-log'), after = $('bchat-log-after');
  var options = $('bchat-options'), form = $('bchat-form'), tray = $('st-tray'), side = $('st-side'), shade = $('st-shade');
  var list = $('st-list'), emptyNote = $('st-empty'), note = $('st-note');
  var plus = $('st-plus'), plusMenu = $('st-plus-menu'), mic = $('st-mic'), menuBtn = $('st-menu');

  var SECTIONS = ['hero', 'about', 'features', 'catalog', 'gallery', 'contact', 'cta', 'faq'];
  var OFFLINE = 'Sem conexão com a IA. Verifique sua internet.';
  var chats = [], chat = null, files = [], chosen = [], running = {}, shown = null, baseline = [];

  function el(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }
  function icon(name) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ico');
    svg.setAttribute('aria-hidden', 'true');
    svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'use')).setAttribute('href', '#' + name);
    return svg;
  }
  function iconButton(name, label, onClick) {
    var b = el('button', 'st-icon');
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.appendChild(icon(name));
    b.addEventListener('click', onClick);
    return b;
  }

  /* ---------- Conversas ---------- */
  function blank() {
    return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), title: '', at: 0, msgs: [], questions: null, index: 0,
      answers: [], next: null, offer: false, project: null, siteAt: 0, version: 0, edits: {}, photos: {}, previous: null };
  }
  function save(c) {
    if (chats.indexOf(c) < 0) chats.push(c);
    c.at = Date.now();
    LKS.memoria.put(c).catch(function () { note.textContent = 'Este navegador não deixou guardar a conversa. Ela some ao fechar a página.'; });
    drawList();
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
      row.append(open, iconButton('i-trash', 'Apagar a conversa ' + c.title, function () {
        if (!confirm('Apagar a conversa "' + c.title + '"? O site criado nela também será apagado.')) return;
        chats.splice(chats.indexOf(c), 1);
        LKS.memoria.remove(c.id).catch(function () { /* não estava guardada */ });
        if (c === chat) show(blank()); else drawList();
        side.querySelector('.st-new').focus(); /* o botão tocado deixou de existir */
      }));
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
    if (m.text) { var body = el('div', 'st-text'); rich(body, m.text); row.append(body); }
    box.append(row);
    return row;
  }
  function say(c, mine, text, extra) {
    var m = Object.assign({ mine: mine, text: text }, extra);
    c.msgs.push(m);
    if (mine && !c.title) c.title = (text || m.files[0].name).replace(/\s+/g, ' ').slice(0, 60);
    save(c);
    if (c !== chat) return null;
    $('st-hello').hidden = true;
    var node = draw(c, m, c.msgs.length - 1);
    drawBusy(); /* o aviso de espera fica sempre por último */
    bottom();
    return node;
  }
  function bottom() { scroller.scrollTop = scroller.scrollHeight; }
  function busy(c, label) {
    if (label) running[c.id] = label; else delete running[c.id];
    if (c === chat) drawFoot();
  }
  function drawBusy() {
    var old = studio.querySelector('.st-busy'), label = running[chat.id];
    if (old) old.remove();
    if (!label) return;
    var node = el('div', 'st-busy');
    node.setAttribute('role', 'status');
    node.append(el('i'), el('i'), el('i'), el('span', '', label));
    (chat.project ? after : log).append(node);
    bottom();
  }

  /* ---------- Site ---------- */
  function editable() { return preview.querySelectorAll('h2,h3,h4,p:not(.preview-brand),li'); }
  function valid(p) {
    return Boolean(p) && typeof p.title === 'string' && typeof p.tagline === 'string' && LKS.site.valid(p.design) &&
      Array.isArray(p.sections) && p.sections.length > 0 && p.sections.length <= 8 && p.sections.every(function (s) {
        return s && SECTIONS.indexOf(s.type) >= 0 && typeof s.heading === 'string' && typeof s.body === 'string' &&
          (s.items === undefined || (Array.isArray(s.items) && s.items.every(function (i) { return typeof i === 'string'; })));
      });
  }
  async function drawSite(c) {
    if (!c.project) {
      shown = null;
      preview.hidden = true;
      return preview.replaceChildren();
    }
    if (shown === c.project) return;
    shown = c.project;
    LKS.site.render(preview, c.project);
    LKS.identidade = function () { return LKS.site.summary(c.project); };
    baseline = Array.prototype.map.call(editable(), function (n) { return n.textContent; });
    editable().forEach(function (n, i) { if (typeof c.edits[i] === 'string') n.textContent = c.edits[i]; });
    preview.hidden = false;
    var slots = LKS.site.slots();
    await Promise.all(Object.keys(c.photos).map(function (i) { return slots[i] && LKS.site.place(slots[i], { src: c.photos[i], alt: slots[i].label }); }));
    if (shown === c.project) LKS.site.loadPhotos();
  }
  /* edições e fotos do cliente voltam junto com a conversa */
  document.addEventListener('lks:site-editado', function () {
    chat.edits = {};
    editable().forEach(function (n, i) { if (n.textContent !== baseline[i]) chat.edits[i] = n.textContent; });
    save(chat);
  });
  document.addEventListener('lks:site-foto', function (e) { chat.photos[e.detail.index] = e.detail.src; save(chat); });
  LKS.fotosDaConversa = function () {
    return chat.msgs.reduce(function (all, m) { return all.concat((m.files || []).filter(function (f) { return f.src; })); }, []);
  };

  function show(c) {
    LKS.voz.stop();
    chat = c;
    files = [];
    chosen = [];
    log.replaceChildren();
    after.replaceChildren();
    c.msgs.forEach(function (m, i) { draw(c, m, i); });
    $('st-hello').hidden = c.msgs.length > 0;
    drawSite(c);
    drawTray();
    drawList();
    drawFoot();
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
  function drawFoot() {
    var c = chat, q = question(c);
    options.replaceChildren();
    chosen = [];
    drawBusy();
    if (!running[c.id]) {
      if (c.next) chip('Tentar de novo', function () { STEPS[c.next](c); }, 'is-next');
      else if (q) drawQuestion(c, q);
      else {
        if (c.offer || (c.questions && !c.project)) chip(c.project ? 'Criar nova versão' : 'Criar meu site', function () { create(c); }, 'is-next');
        if (c.previous) chip('Voltar para a versão anterior', function () { swap(c); });
      }
    }
    input.placeholder = q && !c.next ? 'Ou escreva sua resposta' : c.msgs.length ? 'Escreva sua mensagem' : 'Conte sobre o site que você quer';
    updateSend();
    bottom();
  }
  function drawQuestion(c, q) {
    var next;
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
    sendBtn.disabled = Boolean(running[chat.id]) || !(input.value.trim() || files.length || chosen.length);
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 160) + 'px';
  }
  function setText(value) { input.value = value; input.dispatchEvent(new Event('input')); }

  /* ---------- Falar com o servidor ---------- */
  async function request(path, payload) {
    var response;
    try {
      response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    } catch (e) { throw new Error(OFFLINE); }
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error((data.error && data.error.message) || 'Não foi possível falar com a IA agora. Tente de novo.');
    return data;
  }
  /* Uma etapa por vez. Se falhar, ou se a página fechar no meio, "Tentar de novo" continua dali. */
  async function step(c, name, label, work) {
    c.next = name;
    c.offer = false;
    save(c);
    busy(c, label);
    try {
      await work();
    } catch (error) {
      say(c, false, error.message, { notice: true });
    }
    busy(c, '');
  }
  function done(c) { c.next = null; }
  function notes(c) {
    return c.msgs.reduce(function (all, m) {
      return all.concat((m.files || []).filter(function (f) { return f.note; }).map(function (f) { return (f.name + ': ' + f.note).slice(0, 500); }));
    }, []).slice(-8);
  }
  /* O que o cliente escreveu livremente antes (0) ou depois (1) do primeiro site */
  function said(c, later) {
    return c.msgs.filter(function (m) { return m.mine && !m.answer && m.text && Boolean(m.version) === later; }).map(function (m) { return m.text; });
  }
  function brief(c) {
    var text = said(c, false).join('\n');
    return (text.length < 10 ? 'Quero um site para o meu negócio. ' + text : text).slice(0, 3000);
  }

  async function talk(c) {
    var go = null;
    await step(c, 'talk', 'Pensando', async function () {
      var history = c.msgs.filter(function (m) { return !m.notice; });
      var last = history.pop();
      while (last && !last.mine) last = history.pop();
      var p = c.project;
      var data = await request('/api/conversa', {
        message: last.text,
        attachments: (last.files || []).filter(function (f) { return f.src || f.data; }).map(LKS.anexos.payload),
        history: history.slice(-150).map(function (m) {
          return { who: m.mine ? 'cliente' : 'ia', text: m.text + (m.files || []).map(function (f) { return '\n[anexo ' + f.name + ': ' + (f.note || 'sem nota') + ']'; }).join('') };
        }),
        memory: LKS.memoria.facts(),
        stage: p ? 'criado' : question(c) ? 'perguntas' : c.questions ? 'pronto' : 'inicio',
        site: p ? ('Nome: ' + p.title + '\nSeções: ' + p.sections.map(function (s) { return s.heading; }).join('; ')).slice(0, 1200) : ''
      });
      (last.files || []).forEach(function (f, i) { f.note = data.notes[i] || ''; delete f.data; });
      done(c);
      c.offer = data.action === 'criar';
      go = data.action === 'perguntas' ? ask : null;
      if (data.memory.length) { LKS.memoria.learn(data.memory); drawFacts(); }
      say(c, false, data.reply);
    });
    if (go) go(c);
  }

  function ask(c) {
    return step(c, 'ask', 'Preparando as perguntas', async function () {
      var data = await request('/api/builder', { step: 'questions', prompt: brief(c), notes: notes(c) });
      c.questions = data.questions;
      c.index = 0;
      c.answers = [];
      done(c);
      say(c, false, c.questions[0].text);
    });
  }

  function answer(c, value) {
    var q = question(c);
    if (!q || running[c.id]) return;
    say(c, true, value || 'Pular', { answer: true });
    if (value) c.answers.push({ question: q.text, answer: value.slice(0, 500) });
    c.index += 1;
    if (!question(c)) return create(c);
    say(c, false, question(c).text);
    drawFoot();
  }

  function create(c) {
    return step(c, 'create', 'Criando seu site. Leva até um minuto', async function () {
      var changes = said(c, true).reverse().join('\n').slice(0, 480);
      var data = await request('/api/builder', {
        prompt: brief(c), notes: notes(c),
        answers: (changes ? [{ question: 'Mudanças de cores, estilo ou conteúdo, que valem mais que as respostas anteriores:', answer: changes }] : []).concat(c.answers.slice(0, 5))
      });
      if (!valid(data.project)) throw new Error('A resposta da IA veio em um formato inesperado. Tente de novo.');
      done(c);
      if (c.project) c.previous = { project: c.project, edits: c.edits, photos: c.photos };
      c.project = null; /* as falas abaixo ficam antes do site */
      if (data.project.design.concept) say(c, false, data.project.design.concept);
      var tip = c.msgs.some(function (m) { return m.files && m.files.some(function (f) { return f.src; }); })
        ? ' As fotos que você enviou estão em "Trocar fotos".' : '';
      var last = say(c, false, 'Seu site está pronto! Você pode editar os textos, trocar as fotos e, quando gostar, tocar em "Publicar no ar".' + tip);
      put(c, { project: data.project, edits: {}, photos: {} });
      if (last) {
        if (after.childElementCount) { show(c); last = log.lastElementChild; } else drawSite(c);
        requestAnimationFrame(function () { last.scrollIntoView({ block: 'start' }); });
      }
    });
  }
  function put(c, site) {
    Object.assign(c, site, { siteAt: c.msgs.length, version: c.version + 1 });
    c.title = c.project.title;
    save(c);
  }
  function swap(c) {
    var old = c.previous;
    c.previous = { project: c.project, edits: c.edits, photos: c.photos };
    c.project = null;
    say(c, false, 'Pronto, voltei para a outra versão do site. Você pode alternar entre as duas quando quiser.');
    put(c, old);
    show(c);
  }
  var STEPS = { talk: talk, ask: ask, create: create };

  function send() {
    var c = chat, text = input.value.trim();
    LKS.voz.stop();
    if (running[c.id] || !(text || files.length || chosen.length)) return;
    var picked = files, choices = chosen.slice();
    setText('');
    files = [];
    drawTray();
    /* pergunta em andamento: texto é resposta, a não ser que venha com anexo ou seja uma dúvida */
    if (question(c) && !c.next && !picked.length && !/\?\s*$/.test(text)) return answer(c, choices.concat(text || []).join(', '));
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
  document.addEventListener('click', function (e) { if (!e.target.closest('.st-plus')) closePlus(); });
  input.addEventListener('paste', function (e) {
    var pasted = Array.prototype.filter.call(e.clipboardData.files, function (f) { return /^image\//.test(f.type); });
    if (pasted.length) { e.preventDefault(); attach(pasted); }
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
    if (e.key !== 'Escape') return;
    closePlus();
    if (studio.classList.contains('side-open')) closeSide();
  });
  studio.querySelectorAll('[data-new-chat]').forEach(function (b) {
    b.addEventListener('click', function () { show(blank()); closeSide(); if (wide.matches) input.focus(); });
  });
  $('st-forget').addEventListener('click', function () { LKS.memoria.forget(); drawFacts(); });

  form.addEventListener('submit', function (e) { e.preventDefault(); send(); });
  input.addEventListener('input', updateSend);
  input.addEventListener('keydown', function (e) {
    /* no celular, Enter pula linha; quem envia é o botão */
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); send(); }
  });
  document.addEventListener('lks:view', function (e) { if (e.detail.view !== 'builder') { LKS.voz.stop(); closeSide(); } });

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
    chats = saved.filter(function (c) { return !chats.some(function (n) { return n.id === c.id; }); }).concat(chats);
    drawList();
  }).catch(function () { note.textContent = 'Este navegador não permite guardar conversas. Elas somem ao fechar a página.'; });
})();
