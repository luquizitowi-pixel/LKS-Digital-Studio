/* Desenha os sites criados no LKS Estúdio a partir do projeto validado (js/site-projeto.js).
   Só usa textContent, nomes de listas fixas e cores hexadecimais: nada da IA vira HTML ou CSS. */
(function (start) {
  if (typeof module === 'object' && module.exports) module.exports = start; /* servidor: ver api/_lib/montar.js */
  else start(window, document);
})(function (window, document) {
  'use strict';

  var SVG = 'http://www.w3.org/2000/svg';
  var P = window.LKS.projeto, M = window.LKS.modelos;
  var COLORS = ['primary', 'secondary', 'accent', 'background', 'surface', 'text', 'surfaceText', 'muted',
    'surfaceMuted', 'onPrimary', 'onAccent', 'accentText', 'surfaceAccent', 'gradientEnd', 'chart'];
  var CHOICES = ['style'].concat(Object.keys(P.OPTIONS));
  var NAV = { about: 'Sobre', features: 'Serviços', steps: 'Como funciona', catalog: 'Catálogo', store: 'Loja', gallery: 'Galeria', prices: 'Preços', testimonials: 'Depoimentos', chart: 'Resultados', team: 'Equipe', video: 'Vídeo', place: 'Onde estamos', faq: 'Dúvidas', form: 'Fale conosco', contact: 'Contato' };

  function el(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  /* ---------- Arte gerada: cada site tem desenhos próprios, sempre iguais para o mesmo projeto ---------- */
  var seeded = P.seeded;
  function range(n) { return Array.from({ length: n }, function (_, i) { return i; }); }

  var MOTIFS = {
    orbs: function (add, r) {
      range(6).forEach(function (i) { add('circle', { cx: r() * 600, cy: r() * 600, r: 60 + r() * 170 }, 'f' + (i % 3 + 1), 0.35 + r() * 0.4); });
    },
    grid: function (add, r) {
      range(13).forEach(function (i) {
        add('path', { d: 'M' + i * 50 + ' 0V600M0 ' + i * 50 + 'H600' }, 's3', 0.28);
      });
      range(9).forEach(function (i) { add('rect', { x: Math.floor(r() * 12) * 50, y: Math.floor(r() * 12) * 50, width: 50 * (1 + Math.floor(r() * 3)), height: 50 }, 'f' + (i % 3 + 1), 0.75); });
    },
    waves: function (add, r) {
      var phase = r() * 6, height = 40 + r() * 50;
      range(7).forEach(function (i) {
        var y = 90 + i * 80, d = 'M0 600V' + y;
        for (var x = 0; x <= 600; x += 50) d += 'L' + x + ' ' + (y + Math.sin(x / 95 + phase + i * 0.7) * height).toFixed(1);
        add('path', { d: d + 'V600Z', 'stroke-linejoin': 'round' }, 'f' + (i % 3 + 1), 0.42);
      });
    },
    rings: function (add, r) {
      var cx = 180 + r() * 240, cy = 180 + r() * 240;
      add('circle', { cx: cx, cy: cy, r: 74 }, 'f3', 0.9);
      range(9).forEach(function (i) { add('circle', { cx: cx, cy: cy, r: 110 + i * 42 }, 's' + (i % 2 ? 1 : 3), 0.75 - i * 0.06); });
    },
    leaves: function (add, r) {
      range(11).forEach(function (i) {
        var x = 40 + r() * 520, y = 60 + r() * 500, size = 90 + r() * 130;
        add('path', {
          d: 'M0 0C' + size * 0.55 + ' ' + -size * 0.5 + ' ' + size * 0.55 + ' ' + -size * 1.1 + ' 0 ' + -size * 1.6 + 'C' + -size * 0.55 + ' ' + -size * 1.1 + ' ' + -size * 0.55 + ' ' + -size * 0.5 + ' 0 0Z',
          transform: 'translate(' + x + ' ' + y + ') rotate(' + r() * 360 + ')'
        }, 'f' + (i % 3 + 1), 0.7);
      });
    },
    diagonals: function (add, r) {
      var x = -500;
      range(12).forEach(function (i) {
        var w = 24 + r() * 90;
        add('path', { d: 'M' + x + ' 600L' + (x + 600) + ' 0h' + w + 'L' + (x + w) + ' 600Z' }, 'f' + (i % 3 + 1), 0.35 + r() * 0.55);
        x += w + 20 + r() * 50;
      });
    },
    dots: function (add, r) {
      var cx = r() * 12, cy = r() * 12;
      range(144).forEach(function (i) {
        var x = i % 12, y = Math.floor(i / 12), d = Math.hypot(x - cx, y - cy);
        add('circle', { cx: 25 + x * 50, cy: 25 + y * 50, r: Math.max(2.5, 21 - d * 2.1) }, 'f' + (d < 3 ? 3 : d < 7 ? 1 : 2), 0.9);
      });
    },
    facets: function (add, r) {
      var points = range(16).map(function (i) {
        var x = i % 4, y = Math.floor(i / 4), inner = x % 3 && y % 3;
        return [x * 200 + (inner ? (r() - 0.5) * 130 : 0), y * 200 + (inner ? (r() - 0.5) * 130 : 0)];
      });
      range(9).forEach(function (i) {
        var k = i + Math.floor(i / 3), a = points[k], b = points[k + 1], c = points[k + 4], d = points[k + 5];
        add('path', { d: 'M' + a + 'L' + b + 'L' + c + 'Z' }, 'f' + (1 + Math.floor(r() * 3)), 0.3 + r() * 0.6);
        add('path', { d: 'M' + b + 'L' + d + 'L' + c + 'Z' }, 'f' + (1 + Math.floor(r() * 2)), 0.3 + r() * 0.6);
      });
    },
    blocks: function (add, r) {
      range(16).forEach(function (i) {
        var x = (i % 4) * 150, y = Math.floor(i / 4) * 150, kind = Math.floor(r() * 4), c = 'f' + (1 + Math.floor(r() * 3));
        if (kind === 0) add('rect', { x: x, y: y, width: 150, height: 150 }, c, 0.9);
        if (kind === 1) add('circle', { cx: x + 75, cy: y + 75, r: 75 }, c, 0.9);
        if (kind === 2) add('path', { d: 'M' + x + ' ' + y + 'h150a150 150 0 0 1 -150 150Z' }, c, 0.9);
        if (kind === 3) add('path', { d: 'M' + x + ' ' + (y + 150) + 'h150v-150Z' }, c, 0.9);
      });
    },
    arcs: function (add, r) {
      var flip = r() < 0.5;
      range(7).forEach(function (i) { add('circle', { cx: flip ? 600 : 0, cy: 600, r: 560 - i * 78 }, 'f' + (i % 3 + 1), 0.85); });
      add('circle', { cx: flip ? 170 : 430, cy: 150, r: 46 + r() * 30 }, 'f3', 0.95);
    },
    lines: function (add, r) {
      var bend = 60 + r() * 160;
      range(20).forEach(function (i) {
        add('path', { d: 'M' + (i * 32 - 10) + ' 0C' + (i * 32 + bend) + ' 200 ' + (i * 32 - bend) + ' 400 ' + (i * 32 + 10) + ' 600' }, i % 5 ? 's1' : 's3', 0.75);
      });
    }
  };

  function art(motif, random, className) {
    var svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 600 600');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'site-art ' + (className || ''));
    (MOTIFS[motif] || MOTIFS.arcs)(function (tag, attributes, paint, opacity) {
      var shape = document.createElementNS(SVG, tag);
      Object.keys(attributes).forEach(function (k) { shape.setAttribute(k, attributes[k]); });
      shape.setAttribute('class', paint);
      shape.setAttribute('opacity', Math.max(0.08, opacity).toFixed(2));
      svg.appendChild(shape);
    }, random);
    return svg;
  }

  /* ---------- Fotos em vários tamanhos ----------
     O navegador escolhe o tamanho pela tela. O maior nunca passa do original: foto pequena não é esticada para parecer grande. */
  function pexels(src) {
    var m = /^(https:\/\/images\.pexels\.com\/[^?]+)\?(?:.*&)?w=(\d+)&h=(\d+)$/.exec(src);
    if (!m) return null;
    var most = Number(m[2]), ratio = m[3] / m[2];
    function at(w) { return m[1] + '?auto=compress&cs=tinysrgb&fit=crop&w=' + w + '&h=' + Math.round(w * ratio); }
    return { src: at(Math.min(1200, most)), set: [480, 800, 1200, 1800, 2400].filter(function (w) { return w < most; }).concat(most).map(function (w) { return at(w) + ' ' + w + 'w'; }).join(', ') };
  }
  var WIDE = '(min-width:720px) 60vw, 100vw', PART = '(min-width:1000px) 34vw, (min-width:720px) 50vw, 100vw';
  function fill(img, src, sizes) {
    var many = pexels(src);
    if (many) { img.setAttribute('sizes', sizes); img.setAttribute('srcset', many.set); }
    img.src = many ? many.src : src;
  }

  /* ---------- Gráficos ----------
     Desenho simples com medidas em porcentagem: acompanha a largura e não usa estilo dentro da página. Todo valor está escrito no texto. */
  function shape(tag, attributes, className) {
    var node = document.createElementNS(SVG, tag);
    Object.keys(attributes).forEach(function (k) { node.setAttribute(k, attributes[k]); });
    if (className) node.setAttribute('class', className);
    return node;
  }
  function drawing(className, attributes) { return shape('svg', Object.assign({ 'aria-hidden': 'true', focusable: 'false' }, attributes), className); }
  var EXAMPLE = [['Exemplo 1', '35%'], ['Exemplo 2', '48%'], ['Exemplo 3', '72%'], ['Exemplo 4', '90%']].map(function (v) { return { label: v[0], value: v[1], before: '20%' }; });
  function pct(v) { return Number(v.toFixed(2)) + '%'; }
  function meter(share, className) {
    var svg = drawing('site-meter ' + (className || ''), {});
    svg.append(shape('rect', { width: '100%', height: '100%', rx: 5 }, 'is-track'), shape('rect', { width: pct(share), height: '100%', rx: 5 }, 'is-bar'));
    return svg;
  }

  function link(href, label, className) {
    var node = el('a', className, label);
    node.href = href;
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
    return node;
  }

  /* Contatos informados pelo cliente. Os endereços são montados aqui, nunca recebidos prontos. */
  function readContact(raw) {
    var c = raw && typeof raw === 'object' ? raw : {}, out = { rows: [] };
    function str(k) { return typeof c[k] === 'string' ? c[k].trim() : ''; }
    function phone(v) { return '(' + v.slice(0, 2) + ') ' + v.slice(2, -4) + '-' + v.slice(-4); }
    function add(label, value, href, social) { out.rows.push({ label: label, value: value, href: href, social: Boolean(social) }); }
    if (/^\d{10,11}$/.test(str('whatsapp'))) {
      out.whatsapp = { href: 'https://wa.me/55' + str('whatsapp') };
      add('WhatsApp', phone(str('whatsapp')), out.whatsapp.href);
    }
    if (/^\d{10,11}$/.test(str('phone')) && str('phone') !== str('whatsapp')) {
      out.phone = 'tel:+55' + str('phone');
      add('Telefone', phone(str('phone')), out.phone);
    }
    out.address = str('address');
    out.hours = str('hours');
    if (str('address')) add('Endereço', str('address'), 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(str('address')));
    if (str('hours')) add('Horário', str('hours'));
    if (/^[\w.]{2,30}$/.test(str('instagram'))) add('Instagram', '@' + str('instagram'), 'https://www.instagram.com/' + str('instagram') + '/', true);
    [['facebook', 'Facebook', 'https://www.facebook.com/', ''], ['tiktok', 'TikTok', 'https://www.tiktok.com/@', '@'], ['youtube', 'YouTube', 'https://www.youtube.com/@', '@']].forEach(function (n) {
      if (/^[\w.-]{2,60}$/.test(str(n[0]))) add(n[1], n[3] + str(n[0]), n[2] + str(n[0]), true);
    });
    if (/^[^\s@?&]+@[^\s@?&]+$/.test(str('email'))) {
      out.email = 'mailto:' + str('email');
      add('E-mail', str('email'), out.email);
    }
    return out;
  }

  /* Primeira letra do primeiro e do último nome, para quem ainda não tem foto */
  function initials(name) {
    var words = name.split(/\s+/).filter(function (w) { return /^[\p{L}\p{N}]/u.test(w); }), last = words.length > 1 ? words[words.length - 1] : '';
    return ((words[0] || '').charAt(0) + last.charAt(0)).toUpperCase();
  }

  /* ---------- Fotografias ---------- */
  var current = { slots: [], credit: null, project: null }; /* site em tela */

  /* Troca o desenho pela foto só depois de ela carregar: nunca aparece imagem quebrada.
     A foto fica no projeto: a do cliente em img/imgs, a do Pexels em stock/stocks. */
  function place(slot, photo) {
    return new Promise(function (resolve) {
      var site = slot.site, img = el('img', 'site-art site-photo');
      img.alt = photo.alt || '';
      img.onerror = function () { resolve(false); };
      img.onload = function () {
        if (slot.node.classList.contains('is-sample')) site.samples -= 1;
        slot.node.replaceWith(img);
        slot.node = img;
        slot.photo = photo;
        var field = photo.link ? 'stock' : 'img', value = photo.link ? photo : photo.src;
        if (slot.item === null) slot.section[field] = value; else slot.section[field + 's'][slot.item] = value;
        credits(site);
        resolve(true);
      };
      fill(img, photo.src, slot.section.type === 'hero' ? WIDE : PART);
    });
  }
  function credits(site) {
    var stock = site.slots.map(function (s) { return s.photo; }).filter(function (p) { return p && p.link; });
    site.credit.hidden = !stock.length && !site.samples;
    if (!stock.length) return site.credit.replaceChildren('Fotos ilustrativas');
    site.credit.replaceChildren('Fotos ilustrativas do ', link('https://www.pexels.com', 'Pexels'), ': ');
    stock.forEach(function (p, i) { site.credit.append(i ? ', ' : '', link(p.link, p.author)); });
  }
  /* Busca as fotos que faltam depois de o site já estar na tela; sem elas, ficam os desenhos. */
  async function loadPhotos() {
    var site = current;
    var wanted = site.slots.filter(function (s) { return s.query && !s.photo; }).slice(0, 24);
    if (!wanted.length) return 0;
    try {
      var response = await fetch('/api/photos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queries: wanted.map(function (s) { return s.query; }) })
      });
      if (!response.ok) return 0;
      var data = await response.json();
      if (site !== current) return 0;
      var used = site.slots.map(function (s) { return s.photo && s.photo.link; });
      var placed = await Promise.all(wanted.map(function (slot, i) {
        var p = data.photos[i];
        return p && !slot.photo && used.indexOf(p.link) < 0 && /^https:\/\/images\.pexels\.com\//.test(p.src) && /^https:\/\/www\.pexels\.com\//.test(p.link) ? place(slot, p) : false;
      }));
      return placed.filter(Boolean).length;
    } catch (e) { return 0; }
  }

  /* ---------- Site ---------- */
  function look(root, design) {
    root.className = ['builder-preview', 'site', design.dark ? 'is-dark' : 'is-light'].concat(
      CHOICES.map(function (k) { return k + '-' + design[k]; })).join(' ');
    COLORS.forEach(function (k) { root.style.setProperty('--s-' + k, design.colors[k]); });
    root.style.setProperty('--s-angle', design.angle + 'deg');
    var model = P.modelOf({ design: design });
    if (!model) return;
    ['has-model', 'model-' + model.key, 'tier-' + model.tier, 'pages-' + model.pages].concat(design.scene ? ['has-cover', 'cover-' + model.cover].concat(model.other ? 'cover-b' : []) : []).forEach(function (c) { root.classList.add(c); });
    if (design.scene) root.classList.remove('hero-' + design.hero);
  }

  /* opts.thumb: miniatura só com menu e abertura. opts.detached: site inteiro para exportar.
     opts.demo: amostra com movimento, no catálogo. Nenhum dos três vira o site em tela. opts.page: página aberta. opts.calm: sem repetir as entradas. */
  function render(root, project, opts) {
    var thumb = Boolean(opts && opts.thumb);
    var design = project.design, contact = readContact(project.contact);
    var pages = project.pages, targets = {}, nodes = [], tabs = [];
    var site = { slots: [], credit: el('small', 'site-credit'), project: project, page: 0, samples: 0 };
    root.replaceChildren();
    look(root, design);
    root.classList.toggle('is-calm', Boolean(opts && opts.calm));
    if (thumb) root.classList.add('is-thumb');
    /* Modelos: capa própria e fotos ilustrativas do ramo. opts.photo diz de onde vem cada foto; no servidor, do próprio site publicado. */
    var model = P.modelOf(project), covered = Boolean(model) && design.scene, about = model ? M.theme(project) : '', turn = covered ? 3 : 0;
    /* no site publicado, só a foto da abertura vem primeiro; as outras chegam perto da hora */
    function later(img, first) {
      if (!(opts && opts.detached)) return;
      if (first) img.setAttribute('fetchpriority', 'high'); else { img.setAttribute('loading', 'lazy'); img.setAttribute('decoding', 'async'); }
    }
    function sample(n) {
      var img = el('img', 'site-art site-photo is-sample'), name = M.photo(about, n);
      img.alt = '';
      site.samples += 1;
      /* fora da tela (arquivo pronto) o endereço da foto só vale depois: não trocar por desenho */
      if (!(opts && opts.detached)) img.onerror = function () { img.replaceWith(art(design.motif, seeded(design.seed + n))); };
      if (thumb) img.decoding = 'async'; /* miniatura: a foto não segura a tela */
      function file(which) { return opts && opts.photo ? opts.photo(which) : 'assets/modelos/' + which + '.webp'; }
      var big = !thumb && !(opts && opts.single) && M.big(name);
      if (big) { img.setAttribute('sizes', n ? PART : WIDE); img.setAttribute('srcset', file(name) + ' ' + big[0] + 'w, ' + file(name + 'g') + ' ' + big[1] + 'w'); }
      later(img, n === 0 && covered);
      img.src = file(name);
      return img;
    }

    /* Liga o elemento ao campo do projeto: é por aqui que a edição de texto salva. */
    function bind(node, path) { node.lksPath = path; return node; }

    /* Foto do cliente, foto já escolhida do Pexels ou desenho, nesta ordem. O desenho de cada espaço é sempre o mesmo. */
    function picture(section, index, item, label, className) {
      var own = item === null ? section.img : section.imgs[item];
      var photo = own ? { src: own, alt: label } : item === null ? section.stock : section.stocks[item];
      var number = (item === null ? 0 : item + 1) + index * 17;
      var motif = number % 2 ? design.motifAlt : design.motif, node;
      function draw() {
        if (section.type === 'team') { var face = el('span', 'site-art site-initials', initials(section.items[item] || '')); face.setAttribute('aria-hidden', 'true'); return face; }
        /* a primeira foto do ramo é da abertura; as seguintes, na ordem das seções */
        if (model) return sample(section.type === 'hero' ? 0 : turn++);
        return art(motif, seeded(design.seed + number * 7919), className);
      }
      var slot = { site: site, section: section, item: item, label: label, photo: photo || null,
        query: (item === null ? section.photo : section.photos[item]) || null };
      if (photo) {
        node = el('img', 'site-art site-photo');
        node.alt = photo.alt || '';
        if (!(opts && opts.detached)) node.onerror = function () { var d = draw(); node.replaceWith(d); slot.node = d; slot.photo = null; credits(site); };
        later(node, section.type === 'hero');
        fill(node, photo.src, section.type === 'hero' ? WIDE : PART);
      } else node = draw();
      slot.node = node;
      site.slots.push(slot);
      return node;
    }

    function showPage(n) {
      site.page = n;
      nodes.forEach(function (node) { node.hidden = pages.length > 1 && Number(node.dataset.page) !== n; });
      tabs.forEach(function (t, i) { if (i === n) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
    }
    function scrollTo(node) {
      var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      node.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    }
    /* Botão que leva a uma seção; na exportação vira um link comum (data-go). */
    function jump(name, label, className) {
      var button = el('button', className, label);
      button.type = 'button';
      button.dataset.go = name;
      button.addEventListener('click', function () {
        var target = targets[name];
        if (!target) return;
        if (pages.length > 1) showPage(Number(target.dataset.page));
        scrollTo(target);
      });
      return button;
    }
    var visible = thumb ? project.sections.slice(0, 1) : project.sections.filter(function (s) {
      /* no site publicado, seção sem o dado que a faz funcionar não aparece */
      return !s.off && !(opts && opts.detached && ((s.type === 'store' && !opts.store) || (s.type === 'form' && !reach()) || (s.type === 'chart' && !P.plotted(s).length) || (s.type === 'video' && !s.video) || (s.type === 'place' && !contact.address)));
    });
    function reach() { return contact.whatsapp || contact.email || contact.phone; }
    function has(type) { return visible.some(function (s) { return s.type === type; }); }

    /* Botão principal: escolha do cliente ou o melhor contato disponível */
    function callToAction() {
      var name = project.cta.label, wa = contact.whatsapp;
      if (project.cta.link) return link(project.cta.link, name || 'Saiba mais', 'site-button');
      if (thumb) return el('span', 'site-button', name || 'Entrar em contato');
      if (has('store')) return jump('store', name || 'Comprar agora', 'site-button');
      if (wa) return link(wa.href, name || 'Chamar no WhatsApp', 'site-button');
      if (contact.phone) return link(contact.phone, name || 'Ligar agora', 'site-button');
      if (contact.email && !has('form')) return link(contact.email, name || 'Enviar e-mail', 'site-button');
      /* sem contato cadastrado, o site publicado leva só ao que existe */
      var to = (opts && opts.detached && !reach() ? ['store', 'catalog', 'prices'] : ['form', 'contact', 'store', 'catalog', 'prices']).find(has);
      return to ? jump(to, name || { form: 'Entrar em contato', contact: 'Entrar em contato', store: 'Ver a loja', catalog: 'Ver catálogo', prices: 'Ver preços' }[to], 'site-button') : null;
    }
    /* "Tenho interesse" de cada produto ou serviço: abre o contato já com o nome dele. */
    function askFor(name) {
      var text = encodeURIComponent('Olá! Vim pelo site e tenho interesse em: ' + name);
      var href = contact.whatsapp ? contact.whatsapp.href + '?text=' + text : contact.email ? contact.email + '?subject=' + encodeURIComponent('Interesse em ' + name) + '&body=' + text : contact.phone;
      if (!href || !name) return '';
      var label = contact.whatsapp || contact.email ? 'Tenho interesse' : 'Ligar para pedir', node = link(href, label, 'site-ask');
      node.setAttribute('aria-label', label + ': ' + name);
      return node;
    }
    function brand(tag, className) {
      if (!project.logo) return bind(el(tag, className, project.title), ['title']);
      var node = el(tag, className + ' has-logo'), img = el('img', 'site-logo');
      img.src = project.logo;
      img.alt = project.title;
      node.append(img);
      return node;
    }

    if (project.notice && !thumb) {
      var notice = project.noticeLink ? link(project.noticeLink, project.notice, 'site-notice') : bind(el('p', 'site-notice', project.notice), ['notice']);
      root.append(notice);
    }
    var header = el('header', 'site-top');
    header.appendChild(brand('h2', 'preview-title'));
    var nav = el('nav', 'site-nav');
    nav.setAttribute('aria-label', pages.length > 1 ? 'Páginas do site' : 'Seções do site');
    if (pages.length > 1) {
      pages.forEach(function (name, i) {
        var b = el('button', '', name);
        b.type = 'button';
        b.dataset.pageLink = i;
        b.addEventListener('click', function () { showPage(i); scrollTo(root); });
        tabs.push(b);
        nav.append(b);
      });
    } else {
      visible.filter(function (s, i) { return NAV[s.type] && visible.findIndex(function (o) { return o.type === s.type; }) === i; })
        .slice(0, 6).forEach(function (s) { nav.append(jump(s.type, NAV[s.type])); });
      if (thumb) ['Sobre', 'Contato'].forEach(function (t) { nav.append(el('span', '', t)); });
    }
    if (nav.childElementCount) {
      if (design.header === 'minimal') {
        var menu = el('details', 'site-menu');
        menu.append(el('summary', '', 'Menu'), nav);
        nav.addEventListener('click', function () { menu.open = false; });
        header.append(menu);
      } else header.append(nav);
    }
    root.appendChild(header);

    visible.forEach(function (section, i) {
      var index = project.sections.indexOf(section);
      var node = section.type === 'hero' ? hero(section, index) : build(section, index);
      if (!targets[section.type]) targets[section.type] = node;
      node.dataset.page = section.page;
      node.dataset.section = index;
      node.dataset.type = section.type;
      nodes.push(node);
      root.appendChild(node);
      /* a primeira de cada página encosta no menu: não entra na divisa */
      if (visible.findIndex(function (s) { return s.page === section.page; }) === i) node.classList.add('is-first');
      if (section.type === 'hero' && model && !thumb) { var strip = ribbon(section.page); if (strip) node.appendChild(strip); }
    });
    if (!thumb) {
      root.append(footer(), site.credit);
      if (project.float && contact.whatsapp) {
        var float = link(contact.whatsapp.href, 'WhatsApp', 'site-float');
        float.setAttribute('aria-label', 'Chamar no WhatsApp');
        root.append(float);
      }
      credits(site);
      var before = opts && opts.page;
      showPage(before > 0 && before < pages.length ? before : 0);
      if (opts && opts.demo) { reveal(root); rest(root); }
      else if (!opts || !opts.detached) { current = site; root.classList.add('is-main'); if (window.LKS.site.onCss) window.LKS.site.onCss(project.css || ''); reveal(root); rest(root); }
    }

    function heading(section, index) {
      return bind(el('h3', 'preview-heading' + (section.heading.length > 34 ? ' is-long' : ''), section.heading), ['sections', index, 'heading']);
    }
    /* Item simples, ou nome com descrição quando houver detalhe */
    function entry(node, section, index, i) {
      if (!section.details[i]) {
        node.append(bind(el('span', 'site-item', section.items[i]), ['sections', index, 'items', i]));
        return node;
      }
      node.classList.add('has-detail');
      node.append(bind(el('strong', 'site-item', section.items[i]), ['sections', index, 'items', i]),
        bind(el('p', 'site-detail', section.details[i]), ['sections', index, 'details', i]));
      return node;
    }
    function list(section, index, className, tag) {
      var ul = el(tag || 'ul', className);
      section.items.forEach(function (item, i) { if (item) ul.appendChild(entry(el('li'), section, index, i)); });
      return ul;
    }

    /* Faixa que desliza com o que o próprio site oferece. É enfeite: os mesmos nomes estão nas seções. */
    function ribbon(page) {
      var names = [];
      visible.forEach(function (s) {
        if (['features', 'catalog', 'steps'].indexOf(s.type) >= 0) s.items.forEach(function (v) { if (v && v.length < 40 && names.indexOf(v) < 0) names.push(v); });
      });
      if (names.length < 3 || page) return null;
      names = names.slice(0, 10);
      var strip = el('div', 'site-ribbon'), track = el('div', 'site-ribbon-track');
      strip.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 2; i++) { var set = el('span', 'site-ribbon-set'); while (set.childElementCount < Math.max(8, names.length)) names.forEach(function (v) { set.append(el('span', '', v)); }); track.append(set); }
      strip.append(track);
      return strip;
    }
    function hero(section, index) {
      var node = el('article', 'site-hero preview-section preview-hero');
      var copy = el('div', 'site-copy');
      if (project.tagline) copy.appendChild(bind(el('p', 'preview-tagline', project.tagline), ['tagline']));
      copy.appendChild(heading(section, index));
      if (section.body) copy.appendChild(bind(el('p', 'preview-body', section.body), ['sections', index, 'body']));
      if (section.items.length && !thumb) copy.appendChild(list(section, index, 'site-badges'));
      var action = callToAction();
      if (action) copy.appendChild(action);
      var visual = el('div', 'site-visual');
      if (covered) {
        visual.appendChild(M.cover(document, model, project.title, function (n) {
          if (!n) return picture(section, index, null, 'Capa');
          var other = thumb ? null : extraPhoto(n - 1);
          if (!other) return sample(n);
          var img = el('img', 'site-art site-photo');
          img.alt = '';
          later(img, true);
          fill(img, other, PART);
          return img;
        }));
      } else visual.appendChild(picture(section, index, null, 'Capa'));
      if (!covered && design.hero === 'mosaic') {
        /* mais duas fotos do próprio site; sem elas, desenhos */
        [1, 2].forEach(function (n) {
          var other = thumb ? null : extraPhoto(n - 1);
          var tile;
          if (other) {
            tile = el('img', 'site-art site-photo');
            tile.alt = '';
            later(tile, true);
            fill(tile, other, PART);
          } else tile = model ? sample(n) : art(n % 2 ? design.motifAlt : design.motif, seeded(design.seed + n * 104729));
          visual.appendChild(tile);
        });
      }
      node.append(visual, copy);
      return node;
    }
    function extraPhoto(n) {
      var all = [];
      visible.forEach(function (s) {
        s.items.forEach(function (_, i) { var p = s.imgs[i] || (s.stocks[i] && s.stocks[i].src); if (p) all.push(p); });
      });
      return all[n];
    }

    function build(section, index) {
      var layout = section.layout, type = section.type, items = section.items;
      var node = el('article', 'preview-section preview-' + type + (type === 'store' ? ' preview-catalog' : '') + ' tone-' + section.tone + ' layout-' + layout);
      var head = el('div', 'site-head');
      head.appendChild(heading(section, index));
      if (section.body) head.appendChild(bind(el('p', 'preview-body', section.body), ['sections', index, 'body']));
      node.appendChild(head);

      if (type === 'catalog' || type === 'gallery') {
        if (items.length) {
          var tiles = el('div', 'site-tiles count-' + items.length);
          tiles.setAttribute('role', 'list');
          if (layout === 'carousel') { tiles.tabIndex = 0; tiles.setAttribute('aria-label', section.heading); }
          items.forEach(function (item, i) {
            var tile = el('div', 'site-tile'), text = el('div', 'site-tile-text');
            tile.setAttribute('role', 'listitem');
            tile.appendChild(picture(section, index, i, item || 'Foto ' + (i + 1)));
            if (item) {
              tile.appendChild(entry(text, section, index, i));
              if (type === 'catalog') text.append(askFor(item));
            }
            tiles.appendChild(tile);
          });
          node.appendChild(tiles);
        }
      } else if (type === 'store') node.append(shop(section));
      else if (type === 'team') {
        var team = el('div', 'site-team');
        team.setAttribute('role', 'list');
        items.forEach(function (item, i) {
          if (!item) return;
          var person = el('div', 'site-person'), who = el('div', 'site-person-text');
          person.setAttribute('role', 'listitem');
          person.append(picture(section, index, i, item), entry(who, section, index, i));
          team.append(person);
        });
        if (items.length) node.append(team);
      } else if (type === 'video') node.append(player(section, index));
      else if (type === 'chart') node.append(chart(section, index));
      else if (type === 'place') node.append(directions());
      else if (type === 'steps') {
        if (items.length) node.appendChild(list(section, index, 'site-steps', 'ol'));
      } else if (items.length) {
        node.appendChild(list(section, index, 'site-items count-' + items.length));
      }
      if (type === 'faq' && section.faq.length) {
        var faq = el('div', 'site-faq');
        section.faq.forEach(function (entry, i) {
          var pair = el('div');
          pair.append(bind(el('h4', '', entry.q), ['sections', index, 'faq', i, 'q']), bind(el('p', '', entry.a), ['sections', index, 'faq', i, 'a']));
          faq.appendChild(pair);
        });
        node.appendChild(faq);
      }
      if (type === 'prices' && section.offers.length) {
        var offers = el('ul', 'site-offers');
        section.offers.forEach(function (o, i) {
          var row = el('li'), what = el('div');
          what.append(bind(el('strong', '', o.name), ['sections', index, 'offers', i, 'name']));
          if (o.note) what.append(bind(el('p', '', o.note), ['sections', index, 'offers', i, 'note']));
          what.append(askFor(o.name));
          row.append(what);
          if (o.price) row.append(bind(el('b', '', o.price), ['sections', index, 'offers', i, 'price']));
          offers.append(row);
        });
        node.appendChild(offers);
      }
      if (type === 'testimonials' && section.quotes.length) {
        var quotes = el('div', 'site-quotes');
        section.quotes.forEach(function (q, i) {
          var figure = el('figure'), quote = el('blockquote');
          quote.append(bind(el('p', '', q.text), ['sections', index, 'quotes', i, 'text']));
          figure.append(quote);
          if (q.name) figure.append(bind(el('figcaption', '', q.name), ['sections', index, 'quotes', i, 'name']));
          quotes.append(figure);
        });
        node.appendChild(quotes);
      }
      if (type === 'form') node.appendChild(contactForm(section));
      if (type === 'contact' && contact.rows.length) node.appendChild(contactRows());
      if (layout === 'panel' || type === 'cta') {
        var visual = el('div', 'site-visual');
        visual.appendChild(picture(section, index, null, section.heading || P.SECTIONS[type][0]));
        node.insertBefore(visual, head);
      }
      if (type === 'cta') { var action = callToAction(); if (action) head.appendChild(action); }
      return node;
    }

    /* No site publicado quem preenche é js/site-loja.js, com os produtos do banco. Aqui aparece como a loja vai ficar. */
    function shop(section) {
      var box = el('div', 'site-shop');
      if (opts && opts.detached) { box.dataset.shop = ''; box.append(el('p', 'site-note', 'Carregando os produtos...')); return box; }
      if (section.offers.length) {
        var tiles = el('div', 'site-tiles');
        section.offers.forEach(function (o) {
          var tile = el('div', 'site-tile'), text = el('div', 'site-tile-text');
          text.append(el('strong', 'site-item', o.name));
          if (o.note) text.append(el('p', 'site-detail', o.note));
          if (o.price) text.append(el('b', 'site-price', o.price));
          tile.append(text); tiles.append(tile);
        });
        box.append(tiles);
      }
      box.append(el('p', 'site-note', 'Prévia da loja. Os produtos, a sacola e os pedidos funcionam no site publicado. Cadastre tudo em Minha conta, Projetos, Loja.'));
      return box;
    }
    /* Só números escritos pela pessoa. Sem nenhum, a prévia mostra um exemplo avisado, que não vai para o site publicado. */
    function chart(section, index) {
      var empty = !P.plotted(section).length, data = empty ? Object.assign({}, section, { points: EXAMPLE }) : section;
      var points = P.plotted(data), form = P.chartForm(data), box = el('div', 'site-chart form-' + form + (empty ? ' is-example' : '')), ul = el('ul', 'site-points count-' + points.length + (points.length > 6 ? ' is-many' : ''));
      var top = Math.max.apply(null, points.map(function (p) { return Math.max(p.m.n, form === 'compare' ? p.b.n : 0); })) || 1, sum = points.reduce(function (t, p) { return t + p.m.n; }, 0) || 1;
      if (points[0].m.unit === '%' && top <= 100 && form !== 'line') top = 100; /* porcentagem se lê de 0 a 100 */
      function words(p, tag, field, className) { var node = el(tag, className, p[field]); return empty ? node : bind(node, ['sections', index, 'points', p.at, field]); }
      function row(p) { var li = el('li'); li.append(words(p, 'span', 'label', 'site-point'), words(p, 'b', 'value', 'site-value')); ul.append(li); return li; }
      /* valor logo acima da marca, em degraus de 5% (classes at-0 a at-20): a página não usa estilo embutido */
      function above(li, height) { li.childNodes[1].classList.add('at-' + Math.ceil(height / 5)); }
      if (form === 'numbers') points.forEach(function (p) {
        var li = row(p);
        li.childNodes[1].classList.add('is-count');
        if (p.m.unit === '%' && p.m.n <= 100) li.append(meter(p.m.n));
      });
      if (form === 'bars') points.forEach(function (p) { row(p).append(meter(p.m.n / top * 100)); });
      if (form === 'columns') points.forEach(function (p) {
        var svg = drawing('site-column', {}), h = p.m.n / top * 100;
        svg.append(shape('rect', { y: pct(100 - h * 0.88), width: '100%', height: pct(h * 0.88), rx: 4 }, 'is-bar'));
        var li = row(p);
        above(li, h * 0.88);
        li.append(svg);
      });
      if (form === 'compare') {
        var key = el('p', 'site-key');
        section.series.forEach(function (name, i) { var one = el('span', i ? 'is-now' : 'is-before'); one.append(bind(el('span', '', name), ['sections', index, 'series', i])); key.append(one); });
        box.append(key);
        points.forEach(function (p) {
          var li = el('li'), was = el('div', 'is-before'), now = el('div', 'is-now');
          was.append(meter(p.b.n / top * 100), words(p, 'b', 'before', 'site-value'));
          now.append(meter(p.m.n / top * 100), words(p, 'b', 'value', 'site-value'));
          li.append(words(p, 'span', 'label', 'site-point'), was, now);
          ul.append(li);
        });
      }
      if (form === 'ring') {
        var ring = drawing('site-ring', { viewBox: '0 0 120 120' }), at = 0;
        points.sort(function (a, b) { return b.m.n - a.m.n; });
        points.forEach(function (p, i) {
          var share = p.m.n / sum * 100, gap = share > 2 ? 0.7 : 0;
          ring.append(shape('circle', { cx: 60, cy: 60, r: 48, pathLength: 100, 'stroke-dasharray': (share - gap).toFixed(2) + ' 100', 'stroke-dashoffset': (-at).toFixed(2), transform: 'rotate(-90 60 60)' }, 'p' + (i + 1)));
          at += share;
          var li = row(p), mark = el('i', 'p' + (i + 1));
          li.insertBefore(mark, li.childNodes[0]);
        });
        box.append(ring);
      }
      if (form === 'line') {
        var plot = drawing('site-line', {}), area = shape('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', width: '100%', height: '100%' }), n = points.length;
        var spots = points.map(function (p, i) { return [(i + 0.5) / n * 100, 100 - p.m.n / top * 80]; }), high = points.reduce(function (best, p, i) { return p.m.n > points[best].m.n ? i : best; }, 0);
        area.append(shape('path', { d: 'M' + spots[0][0].toFixed(2) + ' 100L' + spots.map(function (s) { return s[0].toFixed(2) + ' ' + s[1].toFixed(2); }).join('L') + 'L' + spots[n - 1][0].toFixed(2) + ' 100Z' }, 'is-area'));
        plot.append(area);
        spots.forEach(function (s, i) { if (i) plot.append(shape('line', { x1: pct(spots[i - 1][0]), y1: pct(spots[i - 1][1]), x2: pct(s[0]), y2: pct(s[1]) }, 'is-stroke')); });
        box.append(plot);
        points.forEach(function (p, i) {
          var li = row(p), spot = drawing('site-spot', {});
          spot.append(shape('circle', { cx: '50%', cy: pct(spots[i][1]), r: 5 }));
          /* o valor fica logo acima do ponto; com muitos pontos, só as pontas e o maior ficam escritos */
          above(li, 100 - spots[i][1]);
          if (n > 6 && i && i !== n - 1 && i !== high) { li.classList.add('is-quiet'); li.tabIndex = 0; }
          li.append(spot);
        });
      }
      box.append(ul);
      if (empty) box.append(el('p', 'site-note', 'Exemplo. Coloque os seus números em Personalizar, Seções. Este desenho não vai para o site publicado.'));
      else if (section.source) box.append(bind(el('p', 'site-source', section.source), ['sections', index, 'source']));
      return box;
    }
    /* O vídeo abre no YouTube; no site publicado, toca na própria página (js/site-pagina.js). */
    function player(section, index) {
      var box = el('div', 'site-video');
      if (!/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(section.video)) {
        box.append(el('p', 'site-note', 'Cole o link do vídeo em Personalizar, Seções, Vídeo.'));
        return box;
      }
      var play = link(section.video, '', 'site-play');
      play.setAttribute('aria-label', 'Assistir ao vídeo: ' + (section.heading || project.title));
      play.append(picture(section, index, null, section.heading || 'Vídeo'), el('span', 'site-play-icon'));
      box.append(play);
      return box;
    }
    function directions() {
      var box = el('div', 'site-place');
      if (!contact.address) {
        box.append(el('p', 'site-note', 'Cadastre o endereço em Personalizar, Contato.'));
        return box;
      }
      var to = encodeURIComponent(contact.address);
      box.append(el('p', 'site-address', contact.address));
      if (contact.hours) box.append(el('p', 'site-hours', contact.hours));
      var ways = el('div', 'site-ways');
      ways.append(link('https://www.google.com/maps/dir/?api=1&destination=' + to, 'Como chegar', 'site-button'), link('https://waze.com/ul?q=' + to + '&navigate=yes', 'Abrir no Waze', 'site-ask'));
      box.append(ways);
      return box;
    }

    function contactRows() {
      var rows = el('dl', 'site-contact');
      contact.rows.forEach(function (row) {
        var pair = el('div'), value = el('dd');
        value.appendChild(row.href ? link(row.href, row.value) : document.createTextNode(row.value));
        pair.append(el('dt', '', row.label), value);
        rows.appendChild(pair);
      });
      return rows;
    }

    /* Formulário que monta a mensagem e abre o WhatsApp ou o e-mail do dono do site: não depende de servidor. */
    function contactForm(section) {
      if (contact.phone && !contact.whatsapp && !contact.email) return link(contact.phone, 'Ligar agora', 'site-button');
      var form = el('form', 'site-form');
      var target = contact.whatsapp ? contact.whatsapp.href + '?text=' : contact.email ? contact.email + '?subject=' + encodeURIComponent('Contato pelo site') + '&body=' : '';
      section.fields.forEach(function (name, i) {
        var label = el('label', '', name), long = /mensagem|descri|observa|pedido/i.test(name);
        var input = el(long ? 'textarea' : 'input');
        if (long) input.rows = 4;
        else input.type = /e-?mail/i.test(name) ? 'email' : /telefone|whats|celular/i.test(name) ? 'tel' : /\bdata\b/i.test(name) ? 'date' : 'text';
        input.name = name;
        input.maxLength = long ? 1000 : 160;
        input.required = i === 0;
        if (/^nome/i.test(name)) input.autocomplete = 'name';
        label.append(input);
        form.append(label);
      });
      var send = el('button', 'site-button', contact.whatsapp ? 'Enviar pelo WhatsApp' : 'Enviar mensagem');
      send.type = 'submit';
      send.disabled = !target;
      form.append(send);
      if (!target) form.append(el('p', 'site-note', 'Cadastre um WhatsApp ou e-mail para receber as mensagens.'));
      form.dataset.to = target;
      form.addEventListener('submit', function (e) { e.preventDefault(); sendForm(form); });
      return form;
    }

    function footer() {
      var node = el('footer', 'site-foot'), top = el('div', 'site-foot-top');
      top.append(brand('strong', 'site-foot-brand'));
      if (design.footer !== 'simple') {
        if (project.tagline) top.append(el('p', '', project.tagline));
        if (contact.rows.length) {
          var ul = el('ul');
          /* com mais de uma rede, só o @ não diz qual é qual */
          var many = contact.rows.filter(function (row) { return row.social; }).length > 1;
          contact.rows.forEach(function (row) {
            var li = el('li'), text = row.social && (many || row.label !== 'Instagram') ? row.label + ': ' + row.value : row.value;
            li.append(row.href ? link(row.href, text) : text);
            ul.append(li);
          });
          top.append(ul);
        }
      }
      node.append(top, el('small', '', '© ' + new Date().getFullYear() + ' ' + project.title + (project.note ? '. ' + project.note : '')));
      return node;
    }
    return site;
  }

  function formMessage(form) {
    var lines = ['Olá! Vim pelo site.'];
    form.querySelectorAll('[name]').forEach(function (i) {
      var v = i.type === 'date' ? i.value.split('-').reverse().join('/') : i.value.trim();
      if (v) lines.push(i.name + ': ' + v);
    });
    return lines.join('\n');
  }
  function sendForm(form) {
    if (!form.dataset.to || !form.reportValidity()) return;
    window.open(form.dataset.to + encodeURIComponent(formMessage(form)), '_blank', 'noopener');
  }

  /* Modelos: o que saiu da tela para de se mexer, para poupar bateria. */
  function rest(root) {
    if (!root.classList.contains('has-model') || !('IntersectionObserver' in window)) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { entry.target.classList.toggle('is-away', !entry.isIntersecting); });
    });
    root.querySelectorAll('.site-hero').forEach(function (node) { observer.observe(node); });
  }

  /* Entrada das seções; sem suporte ou com movimento reduzido, tudo já aparece. */
  function reveal(root) {
    if (root.classList.contains('motion-still') || root.classList.contains('is-calm') || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.remove('is-waiting');
        if (window.LKS.pagina) entry.target.querySelectorAll('.is-count').forEach(window.LKS.pagina.countUp);
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    root.querySelectorAll('.preview-section:not(.site-hero)').forEach(function (node) {
      node.classList.add('is-waiting');
      observer.observe(node);
    });
  }

  /* Resumo para a equipe da LKS reproduzir a identidade na publicação. */
  function summary(project) {
    var d = project.design, c = d.colors;
    return 'Identidade: ' + d.label + '; cores ' + [c.primary, c.secondary, c.accent, c.background, c.surface].join(' ') + '.' +
      readContact(project.contact).rows.map(function (r) { return '\n' + r.label + ': ' + r.value; }).join('') + photoList();
  }
  function photoList() {
    var stock = current.slots.filter(function (s) { return s.photo && s.photo.link; });
    var own = current.slots.filter(function (s) { return s.photo && !s.photo.link; });
    return (stock.length ? '\nFotos: ' + stock.length + ' (Pexels)' : '') +
      (own.length ? '\nFotos próprias do cliente: ' + own.map(function (s) { return s.label; }).join(', ') : '');
  }

  window.LKS.site = {
    render: render, summary: summary, loadPhotos: loadPhotos, place: place,
    slots: function () { return current.slots; }, page: function () { return current.page || 0; }, motifs: Object.keys(MOTIFS)
  };
});
