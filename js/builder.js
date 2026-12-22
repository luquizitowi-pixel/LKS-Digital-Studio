(function () {
  'use strict';

  var prompt = document.getElementById('builder-prompt');
  var button = document.getElementById('builder-start');
  var status = document.getElementById('builder-status');
  var preview = document.getElementById('builder-preview');

  var dialog = document.getElementById('builder-chat');
  var resume = document.getElementById('builder-resume');
  var scroller = document.getElementById('bchat-scroll');
  var log = document.getElementById('bchat-log');
  var foot = document.getElementById('bchat-foot');
  var options = document.getElementById('bchat-options');
  var form = document.getElementById('bchat-form');
  var input = document.getElementById('bchat-input');

  if (!prompt || !button || !status || !preview || !dialog || !dialog.showModal) return;

  var allowedThemes = ['dark', 'light', 'minimal'];
  var allowedSections = ['hero', 'about', 'features', 'catalog', 'gallery', 'contact', 'cta'];

  function element(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function validProject(project) {
    if (!project || typeof project !== 'object') return false;
    if (typeof project.title !== 'string' || !project.title.trim()) return false;
    if (typeof project.tagline !== 'string') return false;
    if (!allowedThemes.includes(project.theme)) return false;
    if (!Array.isArray(project.sections) || project.sections.length < 1 || project.sections.length > 6) return false;

    return project.sections.every(function (section) {
      return section &&
        typeof section === 'object' &&
        allowedSections.includes(section.type) &&
        typeof section.heading === 'string' &&
        typeof section.body === 'string' &&
        (section.items === undefined ||
          (Array.isArray(section.items) &&
           section.items.length <= 6 &&
           section.items.every(function (item) {
             return typeof item === 'string';
           })));
    });
  }

  function renderProject(project) {
    preview.replaceChildren();
    preview.className = 'builder-preview builder-theme-' + project.theme;
    if (/^#[0-9a-f]{6}$/i.test(project.accent || '')) {
      preview.style.setProperty('--accent', project.accent);
      preview.classList.add('has-accent');
    }

    var header = element('header', 'preview-header');
    header.appendChild(element('p', 'preview-brand', 'LKS DIGITAL STUDIO · PRÉVIA'));
    header.appendChild(element('h2', 'preview-title', project.title));
    header.appendChild(element('p', 'preview-tagline', project.tagline));
    preview.appendChild(header);

    project.sections.forEach(function (section) {
      var article = element('article', 'preview-section preview-' + section.type);
      article.appendChild(element('h3', 'preview-heading', section.heading));
      article.appendChild(element('p', 'preview-body', section.body));

      if (Array.isArray(section.items) && section.items.length) {
        var list = element('ul', 'preview-list');

        section.items.forEach(function (item) {
          list.appendChild(element('li', '', item));
        });

        article.appendChild(list);
      }

      preview.appendChild(article);
    });

    preview.hidden = false;
  }

  function updateButton() {
    var hasText = prompt.value.trim().length >= 10;
    button.disabled = !hasText;
    status.textContent = hasText
      ? 'Sua ideia está pronta. A IA vai fazer algumas perguntas antes de criar o site.'
      : 'Digite pelo menos 10 caracteres para continuar.';
  }

  /* ---------- Conversa em tela cheia ---------- */
  /* Usadas quando a IA não consegue montar as próprias perguntas. */
  var DEFAULT_QUESTIONS = [
    { text: 'Deseja alguma cor específica no site?', options: ['Preto e prata', 'Azul', 'Verde', 'Vermelho', 'Rosa', 'Pode escolher por mim'] },
    { text: 'Deseja adicionar um catálogo de produtos ou serviços?', options: ['Sim, de produtos', 'Sim, de serviços', 'Não preciso'] },
    { text: 'Deseja adicionar mais alguma coisa?', options: ['Sobre nós', 'Galeria', 'Destaques', 'Contato'], multiple: true }
  ];
  var chat = null; /* conversa atual: { description, questions, index, answers } */

  function scrollDown() { scroller.scrollTop = scroller.scrollHeight; }
  function bubble(mine, value) {
    log.appendChild(element('p', 'msg-label' + (mine ? ' me' : ''), mine ? 'Você' : 'LKS Builder'));
    log.appendChild(element('div', 'msg ' + (mine ? 'msg-user' : 'msg-ai'), value));
    scrollDown();
  }
  function typing(label) {
    var old = log.querySelector('.typing');
    if (old) old.remove();
    if (!label) return;
    var node = element('div', 'typing');
    for (var i = 0; i < 3; i++) node.appendChild(element('i'));
    node.appendChild(element('span', '', label));
    log.appendChild(node);
    scrollDown();
  }
  function chip(label, onClick, className) {
    var node = element('button', className || '', label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    options.appendChild(node);
    return node;
  }
  function showFoot(withInput) {
    foot.hidden = false;
    form.style.display = withInput ? '' : 'none';
    scrollDown();
  }

  function openChat() {
    if (dialog.open) return;
    dialog.showModal();
    /* o botão voltar do celular fecha a conversa em vez de sair da página */
    history.pushState({ lksBuilder: true }, '');
    scrollDown();
  }
  function closeChat() {
    if (!dialog.open) return;
    dialog.close();
  }
  document.getElementById('bchat-close').addEventListener('click', closeChat);
  dialog.addEventListener('close', function () {
    resume.hidden = !chat;
    if (history.state && history.state.lksBuilder) history.back();
  });
  window.addEventListener('popstate', closeChat);
  document.addEventListener('lks:view', function (e) { if (e.detail.view !== 'builder') closeChat(); });
  resume.addEventListener('click', openChat);

  async function request(payload) {
    var response = await fetch('/api/builder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      var error = new Error((data.error && data.error.message) || 'Não foi possível falar com a IA agora.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function fail(current, message, retry) {
    typing();
    bubble(false, message);
    options.replaceChildren();
    chip('Tentar de novo', function () {
      foot.hidden = true;
      retry(current);
    }, 'is-next');
    showFoot(false);
  }

  async function loadQuestions(current) {
    typing('Lendo sua ideia');
    try {
      var data = await request({ step: 'questions', prompt: current.description });
      current.questions = data.questions;
    } catch (error) {
      if (current !== chat) return;
      /* 502 e 504: só as perguntas falharam, então segue com as padrão */
      if (error.status !== 502 && error.status !== 504) {
        return fail(current, error.status ? error.message : 'Sem conexão com a IA. Verifique sua internet.', loadQuestions);
      }
      current.questions = DEFAULT_QUESTIONS;
    }
    if (current !== chat) return;
    typing();
    bubble(false, 'Gostei da ideia! Antes de criar o site, quero saber algumas coisas.');
    ask(current);
  }

  function ask(current) {
    var question = current.questions[current.index];
    if (!question) return generate(current);
    var chosen = [];
    current.chosen = chosen;
    bubble(false, question.text);
    options.replaceChildren();
    question.options.forEach(function (label) {
      var node = chip(label, function () {
        if (!question.multiple) return answer(current, label);
        var i = chosen.indexOf(label);
        if (i < 0) chosen.push(label); else chosen.splice(i, 1);
        node.setAttribute('aria-pressed', String(i < 0));
        next.hidden = !chosen.length;
        scrollDown(); /* o rodapé muda de altura */
      });
      if (question.multiple) node.setAttribute('aria-pressed', 'false');
    });
    var next = chip('Continuar', function () { answer(current, chosen.join(', ')); }, 'is-next');
    next.hidden = true;
    chip('Pular', function () { answer(current, ''); });
    input.value = '';
    showFoot(true);
  }

  function answer(current, value) {
    if (current !== chat || foot.hidden) return;
    foot.hidden = true;
    bubble(true, value || 'Pular');
    if (value) current.answers.push({ question: current.questions[current.index].text, answer: value.slice(0, 500) });
    current.index += 1;
    ask(current);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var typed = input.value.trim();
    var value = (chat.chosen || []).concat(typed || []).join(', ');
    if (value) answer(chat, value);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });

  async function generate(current) {
    typing('Criando seu site');
    try {
      var data = await request({ prompt: current.description, answers: current.answers });
      if (current !== chat) return;
      if (!validProject(data.project)) throw new Error('A resposta da IA veio em um formato inesperado.');
      typing();
      bubble(false, 'Seu site está pronto! Veja a prévia abaixo. Você pode editar os textos e, quando gostar, tocar em "Publicar no ar".');
      var last = log.lastElementChild;
      renderProject(data.project);
      last.scrollIntoView({ behavior: 'smooth', block: 'start' });
      status.textContent = 'Projeto criado! Volte para a conversa para ver a prévia.';
    } catch (error) {
      if (current !== chat) return;
      fail(current, error.status || error.message.indexOf('formato') > 0 ? error.message : 'Sem conexão com a IA. Verifique sua internet.', generate);
    }
  }

  prompt.addEventListener('input', updateButton);
  button.addEventListener('click', function () {
    var description = prompt.value.trim();
    if (description.length < 10) return;
    chat = { description: description, questions: [], index: 0, answers: [], chosen: [] };
    log.replaceChildren();
    foot.hidden = true;
    preview.hidden = true;
    preview.replaceChildren();
    openChat();
    bubble(true, description);
    loadQuestions(chat);
  });

  updateButton();
})();
