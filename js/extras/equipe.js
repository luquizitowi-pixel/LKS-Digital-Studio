/* Equipe da LKS: Atendimento pergunta, Criativa escolhe o visual, Web monta e Atendimento entrega.
   O rascunho sai de regras prontas do estúdio, neste aparelho: não chama a IA nem gasta nada. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, T = LKS.tela, view = document.getElementById('view-ias'), app = document.getElementById('ias-app');
  if (!P || !T || !view || !app || !LKS.site) return;
  var el = T.el, KEY = 'lks-equipe', still = matchMedia('(prefers-reduced-motion: reduce)'), root = document.documentElement;
  function only() { return root.classList.contains('vitrine'); }

  /* chave: [nome na tela, ramos dos modelos, título, três itens de exemplo] */
  var TYPES = {
    restaurante: ['Restaurante', 'restaurante', 'Comida boa, servida com calma', 'Prato da noite|Mesas para a família|Para dividir'],
    pizzaria: ['Pizzaria', 'restaurante hamburgueria', 'A pizza que junta todo mundo', 'Pizzas|Massas|Molhos da casa'],
    padaria: ['Padaria', 'padaria', 'Pão quente a qualquer hora', 'Pães artesanais|Doces|Café da manhã'],
    cafeteria: ['Cafeteria', 'cafeteria padaria', 'Um bom café muda o dia', 'Espresso|Cappuccino|Grãos'],
    confeitaria: ['Confeitaria', 'confeitaria', 'Doces para lembrar', 'Bolos|Tortas|Doces finos'],
    roupas: ['Loja de roupas', 'moda', 'Vista o que combina com você', 'Novidades|Básicos|Acessórios'],
    beleza: ['Salão de beleza', 'beleza', 'Realce o que já é seu', 'Cabelo|Maquiagem|Estética'],
    barbearia: ['Barbearia', 'barbearia', 'Corte certo, sem pressa', 'Corte|Barba|Acabamento'],
    academia: ['Academia', 'academia', 'Seu treino começa aqui', 'Musculação|Treino livre|Aulas'],
    clinica: ['Clínica de saúde', 'saude', 'Cuidado de perto, com clareza', 'Consultas|Exames|Acompanhamento'],
    dentista: ['Dentista', 'saude', 'Seu sorriso em boas mãos', 'Limpeza|Clareamento|Tratamentos'],
    pet: ['Pet shop', 'pet', 'Carinho para quem é da família', 'Banho e tosa|Ração|Brinquedos'],
    advocacia: ['Advocacia', 'juridico', 'Orientação clara para decidir melhor', 'Família|Trabalho|Empresas'],
    contabilidade: ['Contabilidade', 'juridico tecnologia', 'Contas em dia, cabeça no negócio', 'Impostos|Folha de pagamento|Abertura de empresa'],
    imobiliaria: ['Imobiliária', 'imoveis', 'O próximo endereço está aqui', 'Apartamentos|Casas|Aluguel'],
    obras: ['Construção e reforma', 'imoveis', 'Obra planejada do começo ao fim', 'Projetos|Reformas|Acabamento'],
    oficina: ['Oficina mecânica', 'automotivo', 'Seu carro pronto para a estrada', 'Revisão|Freios|Troca de óleo'],
    turismo: ['Turismo', 'turismo', 'A viagem que você imaginou', 'Praias|Serra|Roteiros'],
    eventos: ['Festas e eventos', 'eventos', 'O seu dia, em cada detalhe', 'Casamentos|Aniversários|Decoração'],
    tecnologia: ['Tecnologia', 'tecnologia', 'Tecnologia que simplifica', 'Sistemas|Suporte|Consultoria'],
    outro: ['Outro', '', 'Feito para quem procura o melhor', 'Primeiro serviço|Segundo serviço|Terceiro serviço']
  };
  var LIGHT = 'playfair cormorant dmserif', PLAIN = 'grotesk sora outfit archivo syne bebas', WARM = 'lora fraunces';
  function dark(m) { return P.luminance(P.asPalette(m.palette).background) < 0.18; }
  function font(m, names) { return names.split(' ').indexOf(m.design.type) >= 0; }
  var MOODS = {
    elegante: ['Elegante', 'Letras finas e muito espaço', function (m) { return !dark(m) && font(m, LIGHT); }],
    moderno: ['Moderno', 'Direto, com blocos de cor', function (m) { return !dark(m) && font(m, PLAIN); }],
    acolhedor: ['Acolhedor', 'Cantos suaves e tons quentes', function (m) { return !dark(m) && (font(m, WARM) || m.design.corners !== 'sharp'); }],
    marcante: ['Marcante', 'Fundo escuro e luz de estúdio', dark]
  };
  var PARTS = { about: 'Sobre o negócio', features: 'Serviços', catalog: 'Catálogo com fotos', gallery: 'Galeria', steps: 'Como funciona', faq: 'Dúvidas frequentes', place: 'Endereço', form: 'Formulário' };
  var FIRST = ['about', 'features', 'catalog'];

  /* ---------- Memória ---------- */
  function fresh() { return { name: '', type: '', other: '', mood: '', model: '', fixed: false, parts: FIRST.slice(), step: 'name' }; }
  function remember() {
    var s = fresh();
    try { Object.assign(s, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* sem armazenamento */ }
    var ok = typeof s.name === 'string' && typeof s.other === 'string' && (!s.type || TYPES[s.type]) && (!s.mood || MOODS[s.mood]) && (!s.model || P.MODELS.some(function (m) { return m.key === s.model; })) && Array.isArray(s.parts) && ASK[s.step];
    if (!ok) return fresh();
    s.parts = Object.keys(PARTS).filter(function (k) { return s.parts.indexOf(k) >= 0; });
    return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* sem armazenamento */ } }

  /* ---------- O que cada uma sabe fazer ---------- */
  function kind() { return s.type === 'outro' ? s.other : TYPES[s.type][0]; }
  /* Criativa: modelos em ordem de afinidade com o ramo e com a sensação pedida */
  function ranking() {
    var wanted = s.type ? TYPES[s.type][1].split(' ') : [], seed = P.hash(s.name || 'lks');
    return P.MODELS.map(function (m) {
      var n = m.segments.some(function (x) { return wanted.indexOf(x) >= 0; }) ? 4 : 0;
      if (s.mood && MOODS[s.mood][2](m)) n += 3;
      return [m, n + (P.hash(m.key + seed) % 100) / 100];
    }).sort(function (a, b) { return b[1] - a[1]; }).map(function (x) { return x[0]; });
  }
  /* Web: o projeto de verdade, o mesmo formato usado em "Criar meu site" */
  function build(key) {
    var t = TYPES[s.type || 'outro'], items = t[3].split('|'), sections = [{ type: 'hero', heading: t[2], body: 'Escreva aqui, em uma frase, o que você faz e para quem.' }];
    Object.keys(PARTS).forEach(function (k) {
      if (s.parts.indexOf(k) < 0) return;
      var d = P.SECTIONS[k], x = { type: k, heading: d[1], body: d[2] };
      if (k === 'features') { x.items = items; x.details = items.map(function () { return 'Explique este serviço em uma frase.'; }); }
      if (k === 'catalog' || k === 'gallery') x.items = items;
      if (k === 'steps') { x.items = ['Você entra em contato', 'Combinamos os detalhes', 'Fazemos acontecer']; }
      if (k === 'faq') x.faq = ['Como faço um pedido?', 'Quais são as formas de pagamento?', 'Vocês atendem na minha região?'].map(function (q) { return { q: q, a: 'Escreva aqui a sua resposta.' }; });
      sections.push(x);
    });
    sections.push({ type: 'cta', heading: 'Vamos conversar?', body: 'Aqui entram os seus contatos.' });
    var model = P.MODELS.find(function (m) { return m.key === key; });
    var p = P.clean({ title: s.name || 'Seu negócio', tagline: s.type ? kind() : '', sections: sections, contact: s.parts.indexOf('place') >= 0 ? { address: 'Seu endereço aqui' } : {}, design: { seed: P.hash(model.key), angle: 135, colors: P.asPalette(model.palette) } });
    P.applyLook(p, model.key, false);
    return p;
  }
  function modelNow() { return s.model || (s.type ? ranking()[0].key : ''); }
  function modelName(key) { return P.MODELS.find(function (m) { return m.key === key; }).name; }

  /* ---------- Cena: três elos ligados ---------- */
  var RING = 'r="110" class="eq-metal"/>';
  function link(n, x, art) {
    return '<g class="eq-link eq-l' + n + '"><circle cx="' + x + '" cy="130" r="118" class="eq-halo"/><circle cx="' + x + '" cy="130" ' + RING + '<circle cx="' + x + '" cy="130" r="103.500" class="eq-edge"/><circle cx="' + x + '" cy="130" r="116.500" class="eq-edge"/><circle cx="' + x + '" cy="130" r="110" class="eq-run"/><g transform="translate(' + x + ' 130)">' + art + '</g></g>';
  }
  /* volta a desenhar um pedaço do elo anterior por cima: é o que faz a corrente parecer presa */
  function over(id, x) { return '<g clip-path="url(#' + id + ')"><circle cx="' + x + '" cy="130" ' + RING + '<circle cx="' + x + '" cy="130" r="103.500" class="eq-edge"/><circle cx="' + x + '" cy="130" r="116.500" class="eq-edge"/></g>'; }
  var CHAIN = '<svg viewBox="0 0 720 260" focusable="false"><defs><linearGradient id="eq-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".2" stop-color="#7d848d"/><stop offset=".42" stop-color="#f4f6f8"/><stop offset=".6" stop-color="#4a5058"/><stop offset=".8" stop-color="#cfd5db"/><stop offset="1" stop-color="#646b74"/></linearGradient><radialGradient id="eq-b"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><clipPath id="eq-c1"><circle cx="270" cy="193" r="30"/></clipPath><clipPath id="eq-c2"><circle cx="450" cy="193" r="30"/></clipPath></defs>' +
    link(1, 180, '<g class="eq-voice"><rect x="-37" y="-14" width="8" height="28" rx="4"/><rect x="-21" y="-27" width="8" height="54" rx="4"/><rect x="-5" y="-38" width="8" height="76" rx="4"/><rect x="11" y="-22" width="8" height="44" rx="4"/><rect x="27" y="-11" width="8" height="22" rx="4"/></g>') +
    link(2, 360, '<g class="eq-orbit"><circle cy="-30" r="18"/><circle cx="26" cy="15" r="18"/><circle cx="-26" cy="15" r="18"/></g>') +
    link(3, 540, '<g class="eq-build"><rect x="-44" y="-36" width="88" height="20" rx="4"/><rect x="-44" y="-11" width="52" height="46" rx="4"/><rect x="13" y="-11" width="31" height="20" rx="4"/><rect x="13" y="14" width="31" height="21" rx="4"/></g>') +
    over('eq-c1', 180) + over('eq-c2', 360) + '<circle r="17" fill="url(#eq-b)" class="eq-spark"/></svg>';

  var box = el('section', 'eq'), stage = el('div', 'eq-stage'), art = el('div', 'eq-chain'), names = el('ol', 'eq-names');
  box.setAttribute('aria-label', 'Monte o rascunho do seu site');
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = CHAIN; /* desenho fixo, escrito aqui */
  var TEAM = [['atendimento', 'Atendimento', 'Ouve e entrega'], ['criativa', 'Criativa', 'Escolhe o visual'], ['web', 'Web', 'Monta o site']];
  TEAM.forEach(function (t) { var li = el('li'); li.append(el('strong', '', t[1]), el('span', '', t[2])); names.append(li); });
  stage.append(art, names);
  var desk = el('div', 'eq-desk'), talk = el('div', 'eq-talk'), notes = el('ul', 'eq-notes'), board = el('div', 'eq-board'), bar = el('div', 'eq-bar'), label = el('b'), page = el('div', 'eq-page'), site = el('div'), empty = el('div', 'eq-empty');
  notes.setAttribute('aria-label', 'O que já foi combinado');
  bar.append(el('i'), label, el('span', '', 'Rascunho'));
  page.tabIndex = 0; page.setAttribute('role', 'region'); page.setAttribute('aria-label', 'Rascunho do site');
  site.inert = true;
  empty.append(el('strong'), el('p', '', 'O seu site aparece aqui, montado na hora.'));
  page.append(empty, site);
  board.append(bar, page);
  var left = el('div', 'eq-left');
  left.append(stage, talk, notes);
  desk.append(left, board);
  var FINE = 'O rascunho é montado por regras prontas do estúdio, a partir das suas respostas, e fica guardado só neste aparelho. Textos e fotos são exemplos para trocar pelos seus.', fine = el('p', 'eq-fine', FINE);
  fine.dataset.vitrine = FINE + ' A conversa livre com cada IA ainda não está aberta.';
  box.append(desk, fine);
  app.before(box);

  /* ---------- Desenha o rascunho ---------- */
  var painted = '', timer = 0;
  function paint(focusOn) {
    label.textContent = s.name || 'Seu negócio';
    empty.firstChild.textContent = s.name || 'Seu negócio';
    var key = modelNow(), now = key && JSON.stringify([s.name, s.type, s.other, key, s.parts]);
    empty.hidden = Boolean(key); site.hidden = !key;
    if (now === painted) return;
    var top = painted ? page.scrollTop : 0;
    painted = now;
    if (!key) { site.replaceChildren(); swatches(null); return; }
    LKS.site.render(site, build(key), { demo: true, calm: true });
    swatches(P.asPalette(P.MODELS.find(function (m) { return m.key === key; }).palette));
    board.classList.remove('is-new'); void board.offsetWidth; board.classList.add('is-new');
    var target = focusOn && site.querySelectorAll('.preview-section')[1 + s.parts.indexOf(focusOn)];
    page.scrollTo({ top: target ? page.scrollTop + target.getBoundingClientRect().top - page.getBoundingClientRect().top : focusOn === '' ? 0 : top, behavior: 'instant' });
  }
  /* as bolas da Criativa ganham as cores do modelo escolhido */
  function swatches(c) { art.querySelectorAll('.eq-orbit circle').forEach(function (n, i) { n.style.fill = c ? [c.primary, c.accent, c.surface][i] : ''; }); }

  /* ---------- Perguntas ---------- */
  var ORDER = ['name', 'type', 'mood', 'model', 'parts', 'done'], WHO = { name: 0, type: 0, mood: 1, model: 1, parts: 2, done: 0 }, STOP = { name: 17, type: 17, mood: 50, model: 50, parts: 83, done: 100 };
  var from = 0;
  function chips(list, pick, on, many) {
    var row = el('div', 'eq-chips');
    row.setAttribute('role', 'group');
    list.forEach(function (x) {
      var b = T.button(x[1], function () { pick(x[0], b); });
      if (x[2]) b.append(el('small', '', x[2]));
      b.dataset.key = x[0];
      if (many || on) b.setAttribute('aria-pressed', String(many ? on.indexOf(x[0]) >= 0 : on === x[0]));
      row.append(b);
    });
    return row;
  }
  function field(id, text, value, max, done) {
    var f = el('form', 'eq-field'), l = el('label', 'sr-only', text), i = el('input'), b = el('button', 'btn btn-primary', 'Continuar');
    i.id = l.htmlFor = id; i.value = value; i.maxLength = max; i.placeholder = text; i.autocomplete = 'off'; i.required = true; i.enterKeyHint = 'next';
    b.type = 'submit';
    f.append(l, i, b);
    f.addEventListener('submit', function (e) { e.preventDefault(); var v = i.value.trim(); if (v) done(v); else i.focus(); });
    return { form: f, input: i };
  }
  var ASK = {
    name: ['Como se chama o seu negócio?', 'Eu anoto e passo para as outras duas.', function () {
      var f = field('eq-name', 'Nome do negócio', s.name, 60, function (v) { s.name = v; go(s.type ? next() : 'type'); });
      f.input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { s.name = f.input.value.trim(); paint(); }, 250); });
      return [f.form];
    }],
    type: ['O que você faz?', 'Escolha o mais parecido.', function () {
      var more = field('eq-other', 'Escreva o seu ramo', s.other, 60, function (v) { s.other = v; s.type = 'outro'; go(next()); });
      more.form.hidden = s.type !== 'outro';
      return [chips(Object.keys(TYPES).map(function (k) { return [k, TYPES[k][0]]; }), function (k) {
        if (k === 'outro') { more.form.hidden = false; more.input.focus(); return; }
        s.type = k; s.other = ''; if (!s.fixed) s.model = '';
        go(next());
      }, s.type), more.form];
    }],
    mood: ['Que sensação o site deve passar?', 'Com isso eu separo os modelos que combinam.', function () {
      return [chips(Object.keys(MOODS).map(function (k) { return [k, MOODS[k][0], MOODS[k][1]]; }), function (k) { s.mood = k; s.model = ''; from = 0; go('model'); }, s.mood)];
    }],
    model: ['Separei estes para você.', 'Toque no que mais combina. O seu nome já está neles.', function () {
      var list = ranking(), row = el('ul', 'eq-models');
      list.slice(from, from + 3).forEach(function (m) {
        var li = el('li'), b = T.button(m.name, function () { s.model = m.key; go('parts'); });
        b.setAttribute('aria-pressed', String(s.model === m.key));
        li.append(T.thumb(function () { return build(m.key); }), b);
        row.append(li);
      });
      return [row, T.button('Ver outros três', function () { from = (from + 3) % (list.length - list.length % 3); draw(true); }, 'btn btn-ghost')];
    }],
    parts: ['O que não pode faltar?', 'Ligue e desligue: eu monto e desmonto na hora.', function () {
      return [chips(Object.keys(PARTS).map(function (k) { return [k, PARTS[k]]; }), function (k, b) {
        var on = s.parts.indexOf(k) < 0;
        s.parts = Object.keys(PARTS).filter(function (x) { return x === k ? on : s.parts.indexOf(x) >= 0; });
        b.setAttribute('aria-pressed', String(on));
        save(); paint(on ? k : undefined);
      }, s.parts, true), T.button('Está bom assim', function () { go('done'); }, 'btn btn-primary')];
    }],
    done: ['', '', function () {
      var acts = el('div', 'eq-acts');
      if (!only()) acts.append(T.button('Enviar para a IA', carry, 'btn btn-primary'));
      acts.append(T.button('Ver em tela cheia', full, 'btn ' + (only() ? 'btn-primary' : 'btn-ghost')), T.button('Começar de novo', function () { reset(); go('name'); }, 'eq-again'));
      return [acts];
    }]
  };
  function next() { return s.fixed ? 'parts' : s.mood ? s.model ? 'done' : 'model' : 'mood'; }

  /* ---------- Entrega ---------- */
  function wish() {
    return 'Negócio: ' + s.name + ' (' + kind() + ')\nModelo: ' + modelName(modelNow()) + (s.mood ? '\nSensação: ' + MOODS[s.mood][0].toLowerCase() : '') + '\nSeções: ' + (s.parts.map(function (k) { return PARTS[k].toLowerCase(); }).join(', ') || 'só a abertura e o contato');
  }
  /* O rascunho entra na conversa da IA com as perguntas que faltam: cores, catálogo e os dados da loja.
     Depois da última resposta a IA escreve o site, no modelo escolhido, e o cliente publica e paga ali mesmo. */
  function carry() {
    var p = build(modelNow()), first = 'Quais cores você quer no seu site?';
    p.contact = {}; /* o endereço do rascunho é só exemplo */
    var questions = [
      { text: first, options: ['Manter as cores do modelo', 'Azul', 'Verde', 'Vermelho', 'Rosa', 'Marrom', 'Preto e dourado', 'Pode escolher por mim'], multiple: false },
      { text: 'Quer mudar alguma coisa nos produtos ou serviços? Escreva os nomes e, se quiser, os preços.', options: ['Deixar assim por enquanto'], multiple: false },
      { text: 'Para terminar, preciso dos dados da sua loja. É com eles que os botões do site funcionam: WhatsApp, ligação, e-mail e mapa.', options: [], multiple: false, form: true }
    ];
    LKS.estudio.open([{ title: p.title, project: p, siteAt: 1, version: 1, look: modelNow(), questions: questions, store: { name: s.name },
      msgs: [{ mine: true, text: 'Quero um site para o meu negócio.\n' + wish() }, { mine: false, text: 'Recebi o seu rascunho. Faltam três respostas para eu escrever o site de verdade.\n\n' + first }] }]);
    location.hash = 'builder';
  }
  function full() {
    var win = el('dialog', 'st-dialog ct-show'), head = el('div', 'st-dialog-head'), view = el('div', 'ct-stage'), inside = el('div');
    head.append(el('h2', '', s.name), T.iconButton('i-close', 'Fechar', function () { win.close(); }));
    view.tabIndex = 0; view.setAttribute('role', 'region'); view.setAttribute('aria-label', 'Rascunho em tela cheia');
    inside.inert = true;
    view.append(inside); win.append(head, view);
    win.addEventListener('close', function () { inside.replaceChildren(); win.remove(); });
    document.body.append(win); win.showModal();
    LKS.site.render(inside, build(modelNow()), { demo: true });
  }

  /* ---------- Passagem de uma para a outra ---------- */
  function draw(quiet) {
    var q = ASK[s.step], who = WHO[s.step], title = el('h2', '', s.step === 'done' ? s.name + ' já tem rosto.' : q[0]), at = ORDER.indexOf(s.step);
    title.tabIndex = -1;
    talk.replaceChildren(el('p', 'eq-who', 'LKS ' + TEAM[who][1]), title, el('p', 'eq-help', s.step !== 'done' ? q[1] : only() ? 'O rascunho está guardado neste aparelho. A IA que termina e publica o site ainda não abriu: quando abrir, volte aqui e envie para ela.' : 'Envie para a IA: ela pergunta o que falta, escreve o site e deixa pronto para você publicar.'));
    talk.append.apply(talk, q[2]());
    box.dataset.step = s.step;
    art.style.setProperty('--at', STOP[s.step] + '%');
    TEAM.forEach(function (t, i) {
      var on = i === who, was = i === 0 ? at > 1 : i === 1 ? at > 3 : at > 4;
      art.querySelector('.eq-l' + (i + 1)).setAttribute('class', 'eq-link eq-l' + (i + 1) + (on ? ' is-on' : '') + (was ? ' is-ok' : ''));
      names.children[i].className = on ? 'is-on' : was ? 'is-ok' : '';
      if (on) names.children[i].setAttribute('aria-current', 'step'); else names.children[i].removeAttribute('aria-current');
    });
    var told = [['name', 'Nome', s.name], ['type', 'Ramo', s.type && kind()], ['mood', 'Sensação', s.mood && MOODS[s.mood][0]], [s.fixed ? 'mood' : 'model', 'Modelo', s.model && modelName(s.model)], ['parts', 'Seções', at > 4 && String(s.parts.length + 2)]];
    notes.replaceChildren.apply(notes, told.filter(function (n) { return n[2] && n[0] !== s.step; }).map(function (n) {
      var li = el('li'), b = T.button('', function () { if (n[1] === 'Modelo') s.fixed = false; go(n[0]); });
      b.append(el('span', '', n[1]), el('b', '', n[2])); b.setAttribute('aria-label', 'Mudar ' + n[1].toLowerCase() + ': ' + n[2]);
      li.append(b); return li;
    }));
    if (!quiet) title.focus({ preventScroll: true });
  }
  function go(step) {
    clearTimeout(timer);
    s.step = step; save(); draw(); paint(''); reach();
  }
  function reach() {
    /* a corrente e a pergunta ficam juntas na tela: dá para ver a luz passar de uma para a outra */
    box.scrollIntoView({ behavior: still.matches || root.classList.contains('reduce-motion') ? 'auto' : 'smooth', block: 'start' });
  }
  function reset() { s = fresh(); from = 0; try { localStorage.removeItem(KEY); } catch (e) { /* sem armazenamento */ } }

  var s = remember(), arriving = false;
  draw(true);
  /* o site só é desenhado quando a pessoa chega aqui */
  function enter() { if (!view.hidden) paint(); }
  document.addEventListener('lks:view', function (e) { if (e.detail.view !== 'ias') return; requestAnimationFrame(function () { enter(); if (arriving) { arriving = false; reach(); } }); });
  document.addEventListener('lks:vitrine', function () { draw(true); });
  requestAnimationFrame(enter);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (l) { stage.classList.toggle('is-seen', l[l.length - 1].isIntersecting); }).observe(stage);
  stage.addEventListener('pointermove', function (e) {
    var b = stage.getBoundingClientRect();
    art.style.setProperty('--rx', ((e.clientX - b.left) / b.width - 0.5).toFixed(3));
    art.style.setProperty('--ry', ((e.clientY - b.top) / b.height - 0.5).toFixed(3));
  }, { passive: true });

  LKS.equipe = {
    /* vindo do catálogo, com o modelo já escolhido */
    start: function (key) { s.model = key; s.fixed = true; s.mood = ''; s.step = !s.name ? 'name' : !s.type ? 'type' : 'parts'; save(); draw(true); arriving = true; location.hash = 'ias'; },
    forget: function () { reset(); draw(true); paint(); }
  };
})();
