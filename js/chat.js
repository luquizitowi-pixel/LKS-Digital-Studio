/* IAs da LKS — interface de conversa. A IA roda no servidor (/api/chat). */
(function () {
  'use strict';
  var LKS = window.LKS;
  var app = document.getElementById('ias-app');
  if (!app) return;

  var ASSISTANTS = {
    atendimento: {
      name: 'LKS Atendimento', role: 'Dúvidas sobre o estúdio, serviços e início de orçamento', icon: 'i-chat', tone: 'a-atendimento',
      hello: 'Olá! Sou a LKS Atendimento, uma inteligência artificial da LKS Digital Studio.',
      help: 'Posso explicar os serviços e ajudar você a organizar um pedido de orçamento.',
      suggestions: ['Quais serviços a LKS oferece?', 'Quero pedir um orçamento', 'Onde fica o estúdio?']
    },
    web: {
      name: 'LKS Web', role: 'Criação de sites, institucionais e landing pages', icon: 'i-web', tone: 'a-web',
      hello: 'Olá! Sou a LKS Web, inteligência artificial especialista em criação de sites.',
      help: 'Posso explicar as possibilidades e ajudar você a definir o que o seu site precisa ter.',
      suggestions: ['Qual a diferença entre site institucional e landing page?', 'Preciso de um site, por onde começo?', 'O que devo ter pronto antes de criar um site?']
    },
    criativa: {
      name: 'LKS Criativa', role: 'Identidade visual, design e comunicação visual', icon: 'i-pen', tone: 'a-criativa',
      hello: 'Olá! Sou a LKS Criativa, inteligência artificial especialista em identidade visual e design.',
      help: 'Posso conversar sobre estética e branding e ajudar a organizar suas ideias em um briefing.',
      suggestions: ['O que é identidade visual?', 'Quero ajuda para definir a personalidade da minha marca', 'Como escolher cores para minha marca?']
    }
  };
  var MAX_CHARS = 1000, MAX_HISTORY = 20;
  var KEY = function (id) { return 'lks-chat-v2-' + id; };

  var log = document.getElementById('chat-log');
  var input = document.getElementById('chat-input');
  var form = document.getElementById('composer');
  var sendBtn = document.getElementById('chat-send');
  var sugBox = document.getElementById('chat-suggestions');
  var newBtn = document.getElementById('chat-new');
  var cards = Array.prototype.slice.call(app.querySelectorAll('.assistant-card'));

  var state = { id: 'atendimento', history: [], busy: false };
  var histories = {};

  function load(id) {
    if (histories[id]) return histories[id];
    var h = [];
    try {
      var raw = sessionStorage.getItem(KEY(id));
      var p = raw ? JSON.parse(raw) : [];
      if (Array.isArray(p)) h = p.filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'; });
    } catch (e) { h = []; }
    histories[id] = h; return h;
  }
  function save(id) { try { sessionStorage.setItem(KEY(id), JSON.stringify(histories[id] || [])); } catch (e) { /* ignora */ } }

  /* Renderização segura: nunca usa innerHTML com texto da IA. */
  function inline(parent, text) {
    var parts = text.split(/(\*\*[^*]+\*\*)/g);
    parts.forEach(function (p) {
      if (/^\*\*[^*]+\*\*$/.test(p)) { var b = document.createElement('strong'); b.textContent = p.slice(2, -2); parent.appendChild(b); }
      else if (p) parent.appendChild(document.createTextNode(p));
    });
  }
  function richText(container, text) {
    var blocks = text.replace(/\r/g, '').split(/\n{2,}/);
    blocks.forEach(function (block) {
      var lines = block.split('\n').filter(function (l) { return l.trim(); });
      if (!lines.length) return;
      if (lines.every(function (l) { return /^\s*[-•*]\s+/.test(l); })) {
        var ul = document.createElement('ul');
        lines.forEach(function (l) { var li = document.createElement('li'); inline(li, l.replace(/^\s*[-•*]\s+/, '')); ul.appendChild(li); });
        container.appendChild(ul);
      } else {
        var p = document.createElement('p');
        lines.forEach(function (l, i) { if (i) p.appendChild(document.createElement('br')); inline(p, l); });
        container.appendChild(p);
      }
    });
  }
  function bubble(role, text) {
    var label = document.createElement('p');
    label.className = 'msg-label' + (role === 'user' ? ' me' : '');
    label.textContent = role === 'user' ? 'Você' : ASSISTANTS[state.id].name;
    var d = document.createElement('div');
    d.className = 'msg ' + (role === 'user' ? 'msg-user' : 'msg-ai');
    d.setAttribute('data-role', role);
    richText(d, text);
    log.appendChild(label); log.appendChild(d);
    return d;
  }
  /* escondida, não há o que rolar: medir a tela na abertura do site só atrasa */
  function scrollDown() { if (log.closest('.view').hidden) return; log.scrollTop = log.scrollHeight; }
  document.addEventListener('lks:view', function (e) { if (e.detail.view === 'ias') scrollDown(); });

  function noteWithWhatsApp(text) {
    var d = document.createElement('div');
    d.className = 'msg msg-note'; d.setAttribute('data-role', 'note');
    d.appendChild(document.createTextNode(text + ' '));
    var a = document.createElement('a');
    a.href = '#builder';
    a.textContent = 'Ir para Criar meu site';
    d.appendChild(a); d.appendChild(document.createTextNode('.'));
    log.appendChild(d); scrollDown();
  }

  function showTyping() {
    var t = document.createElement('div');
    t.className = 'typing'; t.id = 'typing'; t.setAttribute('role', 'status');
    t.innerHTML = '<i></i><i></i><i></i><span class="sr-only">A IA está respondendo</span><span aria-hidden="true">' + ASSISTANTS[state.id].name + ' está respondendo</span>';
    log.appendChild(t); scrollDown();
  }
  function hideTyping() { var t = document.getElementById('typing'); if (t) t.remove(); }

  function renderSuggestions() {
    sugBox.textContent = '';
    if (state.history.length) return;
    ASSISTANTS[state.id].suggestions.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'suggestion'; b.textContent = s;
      b.addEventListener('click', function () { send(s); });
      sugBox.appendChild(b);
    });
  }
  function renderLog() {
    log.textContent = '';
    var a = ASSISTANTS[state.id];
    if (!state.history.length) {
      var e = document.createElement('div'); e.className = 'chat-empty';
      var s = document.createElement('strong'); s.textContent = a.name;
      var p = document.createElement('p'); p.textContent = a.hello + ' ' + a.help;
      e.appendChild(s); e.appendChild(p); log.appendChild(e);
    } else {
      state.history.forEach(function (m) { bubble(m.role, m.content); });
    }
    renderSuggestions();
    updateComposer();
    scrollDown();
  }
  function updateComposer() {
    var full = state.history.length >= MAX_HISTORY;
    input.disabled = full || state.busy;
    sendBtn.disabled = full || state.busy;
    input.placeholder = full ? 'Conversa longa: inicie uma nova conversa' : 'Escreva sua mensagem';
  }

  function selectAssistant(id) {
    state.id = id; state.history = load(id);
    var a = ASSISTANTS[id];
    cards.forEach(function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-assistant') === id ? 'true' : 'false'); });
    document.getElementById('chat-name').textContent = a.name;
    document.getElementById('chat-role').textContent = a.role;
    var ic = document.getElementById('chat-icon');
    ic.className = 'a-icon chat-icon ' + a.tone;
    ic.firstElementChild.firstElementChild.setAttribute('href', '#' + a.icon);
    renderLog();
  }

  function errorMessage(res, body) {
    if (res && (res.status === 429 || res.status === 409 || res.status === 400) && body && body.error && body.error.message) return body.error.message;
    return 'A IA está indisponível no momento.';
  }

  var lost = null;
  function number() {
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    return Array.prototype.map.call(b, function (n, i) { return ([4, 6, 8, 10].indexOf(i) < 0 ? '' : '-') + (n + 256).toString(16).slice(1); }).join('');
  }
  function send(text) {
    text = (text || '').trim();
    if (!text || state.busy || state.history.length >= MAX_HISTORY) return;
    if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS);
    var id = state.id;
    var hist = state.history;
    hist.push({ role: 'user', content: text });
    save(id);
    state.busy = true; updateComposer();
    var empty = log.querySelector('.chat-empty'); if (empty) empty.remove();
    sugBox.textContent = '';
    bubble('user', text); showTyping(); scrollDown();
    input.value = ''; autosize();

    /* mandar de novo o mesmo texto depois de uma falha repete o número: a resposta que se perdeu volta sem novo gasto */
    if (!lost || lost.text !== text || lost.id !== id) lost = { text: text, id: id, key: number() };
    var payload = JSON.stringify({ assistant: id, messages: hist.slice(), pedido: lost.key });
    var res0 = null;
    fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload })
      .then(function (r) { res0 = r; return r.json().catch(function () { return {}; }); })
      .then(function (body) {
        if (state.id !== id) { /* visitante trocou de assistente: guarda a resposta no histórico certo */ }
        hideTyping();
        if (res0.ok && body.reply) {
          lost = null;
          hist.push({ role: 'assistant', content: body.reply, sig: body.sig }); save(id);
          if (state.id === id) { bubble('assistant', body.reply); }
        } else {
          // Remove a pergunta sem resposta para manter o histórico válido e devolve o texto ao campo.
          hist.pop(); save(id);
          if (state.id === id) {
            var lastUser = log.querySelectorAll('.msg-user'); var lu = lastUser[lastUser.length - 1];
            if (lu) { if (lu.previousElementSibling) lu.previousElementSibling.remove(); lu.remove(); }
            input.value = text; autosize();
            noteWithWhatsApp(errorMessage(res0, body) + ' Sua mensagem foi mantida no campo para você tentar de novo, ou');
          }
        }
      })
      .catch(function () {
        hideTyping(); hist.pop(); save(id);
        if (state.id === id) {
          var lastUser = log.querySelectorAll('.msg-user'); var lu = lastUser[lastUser.length - 1];
          if (lu) { if (lu.previousElementSibling) lu.previousElementSibling.remove(); lu.remove(); }
          input.value = text; autosize();
          noteWithWhatsApp('Sem conexão com a IA. Sua mensagem foi mantida no campo para você tentar de novo, ou');
        }
      })
      .then(function () {
        state.busy = false; updateComposer(); scrollDown();
        if (state.id === id && !state.history.length) renderSuggestions();
        if (!input.disabled && document.activeElement !== input && window.innerWidth > 760) input.focus();
      });
  }

  function autosize() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px'; }

  form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); }
  });
  cards.forEach(function (c) { c.addEventListener('click', function () { if (!state.busy) selectAssistant(c.getAttribute('data-assistant')); }); });
  newBtn.addEventListener('click', function () {
    if (state.busy) return;
    histories[state.id] = []; state.history = histories[state.id]; save(state.id);
    renderLog(); input.value = ''; autosize();
  });

  selectAssistant('atendimento');
})();
