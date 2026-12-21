(function () {
  'use strict';

  var prompt = document.getElementById('builder-prompt');
  var button = document.getElementById('builder-start');
  var status = document.getElementById('builder-status');
  var preview = document.getElementById('builder-preview');

  if (!prompt || !button || !status || !preview) return;

  var allowedThemes = ['dark', 'light', 'minimal'];
  var allowedSections = ['hero', 'about', 'features', 'gallery', 'contact', 'cta'];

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
    preview.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateButton() {
    var hasText = prompt.value.trim().length >= 10;
    button.disabled = !hasText || button.dataset.loading === 'true';

    if (button.dataset.loading !== 'true') {
      status.textContent = hasText
        ? 'Sua ideia está pronta para ser transformada em um projeto.'
        : 'Digite pelo menos 10 caracteres para continuar.';
    }
  }

  prompt.addEventListener('input', updateButton);

  button.addEventListener('click', async function () {
    var description = prompt.value.trim();

    if (description.length < 10 || button.dataset.loading === 'true') return;

    button.dataset.loading = 'true';
    button.disabled = true;
    button.textContent = 'Criando seu projeto...';
    status.textContent = 'A inteligência artificial está preparando a primeira versão do seu site.';
    preview.hidden = true;
    preview.replaceChildren();

    try {
      var response = await fetch('/api/builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: description })
      });

      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        var message = data.error && data.error.message;
        throw new Error(message || 'Não foi possível gerar o projeto agora.');
      }

      if (!validProject(data.project)) {
        throw new Error('A resposta da IA veio em um formato inesperado. Tente novamente.');
      }

      renderProject(data.project);
      status.textContent = 'Projeto criado! Esta é a primeira prévia do seu site.';
    } catch (error) {
      status.textContent = error.message ||
        'Ocorreu um erro ao criar o projeto. Tente novamente.';
    } finally {
      button.dataset.loading = 'false';
      button.textContent = 'Começar a criar meu site';
      button.disabled = prompt.value.trim().length < 10;
    }
  });

  updateButton();
})();
