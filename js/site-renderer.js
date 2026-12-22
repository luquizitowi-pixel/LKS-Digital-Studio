/* Desenha os sites criados no LKS Builder a partir do projeto validado pelo servidor.
   Só usa textContent, nomes de listas fixas e cores hexadecimais: nada da IA vira HTML ou CSS. */
(function () {
  'use strict';

  var SVG = 'http://www.w3.org/2000/svg';
  var HEX = /^#[0-9a-f]{6}$/;
  var COLORS = ['primary', 'secondary', 'accent', 'background', 'surface', 'text', 'surfaceText', 'muted',
    'surfaceMuted', 'onPrimary', 'onAccent', 'accentText', 'surfaceAccent', 'gradientEnd'];
  var CHOICES = ['style', 'type', 'hero', 'header', 'buttons', 'cards', 'corners', 'motif', 'motifAlt'];
  var NAV = { about: 'Sobre', features: 'Destaques', catalog: 'Catálogo', gallery: 'Galeria', faq: 'Dúvidas', contact: 'Contato' };
  var NAME = /^[a-z]{2,20}$/;

  function valid(design) {
    return Boolean(design) && typeof design === 'object' && Boolean(design.colors) &&
      COLORS.every(function (k) { return HEX.test(design.colors[k]); }) &&
      CHOICES.every(function (k) { return NAME.test(design[k]); }) &&
      Number.isFinite(design.seed) && Number.isFinite(design.angle);
  }

  function el(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  /* ---------- Arte gerada: cada site tem desenhos próprios, sempre iguais para o mesmo projeto ---------- */
  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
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
    function add(label, value, href) { out.rows.push({ label: label, value: value, href: href }); }
    if (/^\d{10,11}$/.test(str('whatsapp'))) {
      out.whatsapp = { href: 'https://wa.me/55' + str('whatsapp') };
      add('WhatsApp', phone(str('whatsapp')), out.whatsapp.href);
    }
    if (/^\d{10,11}$/.test(str('phone')) && str('phone') !== str('whatsapp')) add('Telefone', phone(str('phone')), 'tel:+55' + str('phone'));
    if (str('address')) add('Endereço', str('address'), 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(str('address')));
    if (str('hours')) add('Horário', str('hours'));
    if (/^[\w.]{2,30}$/.test(str('instagram'))) add('Instagram', '@' + str('instagram'), 'https://www.instagram.com/' + str('instagram') + '/');
    if (/^[^\s@?&]+@[^\s@?&]+$/.test(str('email'))) add('E-mail', str('email'), 'mailto:' + str('email'));
    return out;
  }

  /* ---------- Fotografias ---------- */
  var current = { slots: [], credit: null }; /* espaços de imagem do site em tela */

  /* Troca o desenho pela foto só depois de ela carregar: nunca aparece imagem quebrada. */
  function place(slot, photo) {
    return new Promise(function (resolve) {
      var img = el('img', 'site-art site-photo');
      img.alt = photo.alt || '';
      img.onerror = function () { resolve(false); };
      img.onload = function () {
        slot.node.replaceWith(img);
        slot.node = img;
        slot.photo = photo;
        credits();
        resolve(true);
      };
      img.src = photo.src;
    });
  }
  function credits() {
    var stock = current.slots.map(function (s) { return s.photo; }).filter(function (p) { return p && p.link; });
    current.credit.hidden = !stock.length;
    current.credit.replaceChildren('Fotos ilustrativas do ', link('https://www.pexels.com', 'Pexels'), ': ');
    stock.forEach(function (p, i) { current.credit.append(i ? ', ' : '', link(p.link, p.author)); });
  }
  /* Busca as fotos depois de o site já estar na tela; sem elas, ficam os desenhos. */
  var found = {}; /* reabrir um site não repete a busca */
  async function loadPhotos() {
    var site = current;
    var wanted = site.slots.filter(function (s) { return s.query; }).slice(0, 12);
    if (!wanted.length) return 0;
    try {
      var queries = JSON.stringify({ queries: wanted.map(function (s) { return s.query; }) });
      var data = found[queries];
      if (!data) {
        var response = await fetch('/api/photos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: queries });
        if (!response.ok) return 0;
        data = await response.json();
        found[queries] = data;
      }
      if (site !== current) return 0;
      var placed = await Promise.all(wanted.map(function (slot, i) {
        var p = data.photos[i];
        return p && !slot.photo && /^https:\/\/images\.pexels\.com\//.test(p.src) && /^https:\/\/www\.pexels\.com\//.test(p.link) ? place(slot, p) : false;
      }));
      return placed.filter(Boolean).length;
    } catch (e) { return 0; }
  }

  /* ---------- Site ---------- */
  function render(root, project) {
    var design = project.design, random = seeded(design.seed), targets = {};
    var contact = readContact(project.contact);
    var slots = [];
    var second = design.motifAlt; /* as artes alternam entre dois desenhos do mesmo tema */

    /* Desenho que dá lugar a uma fotografia quando ela existir. */
    function picture(motif, className, query, label) {
      var node = art(motif, random, className);
      slots.push({ node: node, query: query || null, label: label });
      return node;
    }
    root.replaceChildren();
    root.className = ['builder-preview', 'site', design.dark ? 'is-dark' : 'is-light'].concat(
      CHOICES.map(function (k) { return k + '-' + design[k]; })).join(' ');
    COLORS.forEach(function (k) { root.style.setProperty('--s-' + k, design.colors[k]); });
    root.style.setProperty('--s-angle', design.angle + 'deg');

    function jump(name, label, className) {
      var button = el('button', className, label);
      button.type = 'button';
      button.addEventListener('click', function () {
        var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        targets[name].scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      });
      return button;
    }
    function has(type) { return project.sections.some(function (s) { return s.type === type; }); }
    var action = contact.whatsapp ? ['whatsapp', 'Chamar no WhatsApp'] : has('contact') ? ['contact', 'Entrar em contato'] : has('catalog') ? ['catalog', 'Ver catálogo'] : null;

    function callToAction() {
      return action[0] === 'whatsapp' ? link(contact.whatsapp.href, action[1], 'site-button') : jump(action[0], action[1], 'site-button');
    }

    var header = el('header', 'site-top');
    header.appendChild(el('h2', 'preview-title', project.title));
    var links = project.sections.filter(function (s, i, all) {
      return NAV[s.type] && all.findIndex(function (o) { return o.type === s.type; }) === i;
    }).slice(0, 5);
    if (links.length) {
      var nav = el('nav', 'site-nav');
      nav.setAttribute('aria-label', 'Seções do site');
      links.forEach(function (s) { nav.appendChild(jump(s.type, NAV[s.type])); });
      header.appendChild(nav);
    }
    root.appendChild(header);

    var first = project.sections[0].type === 'hero' ? project.sections[0] : null;
    root.appendChild(hero(first));
    project.sections.slice(first ? 1 : 0).forEach(function (section, i) {
      var node = build(section, i);
      if (!targets[section.type]) targets[section.type] = node;
      root.appendChild(node);
    });

    var credit = el('small', 'site-credit');
    credit.hidden = true;
    root.appendChild(credit);
    current = { slots: slots, credit: credit };

    function heading(value) {
      return el('h3', 'preview-heading' + (value.length > 34 ? ' is-long' : ''), value);
    }
    function list(items, className) {
      var ul = el('ul', className);
      items.forEach(function (item) { ul.appendChild(el('li', '', item)); });
      return ul;
    }

    function hero(section) {
      var node = el('article', 'site-hero' + (section ? ' preview-section preview-hero' : ''));
      var copy = el('div', 'site-copy');
      copy.appendChild(el('p', 'preview-tagline', project.tagline));
      if (section) {
        copy.appendChild(heading(section.heading));
        copy.appendChild(el('p', 'preview-body', section.body));
        if (section.items && section.items.length) copy.appendChild(list(section.items, 'site-badges'));
      }
      if (action) copy.appendChild(callToAction());
      var visual = el('div', 'site-visual');
      visual.appendChild(picture(design.motif, '', section && section.photo, 'Capa'));
      node.appendChild(visual);
      node.appendChild(copy);
      return node;
    }

    function build(section, index) {
      var tone = NAME.test(section.tone) ? section.tone : 'base';
      var layout = NAME.test(section.layout) ? section.layout : 'grid';
      var items = section.items || [];
      var node = el('article', 'preview-section preview-' + section.type + ' tone-' + tone + ' layout-' + layout);
      var head = el('div', 'site-head');
      head.appendChild(heading(section.heading));
      head.appendChild(el('p', 'preview-body', section.body));
      node.appendChild(head);

      if (section.type === 'catalog' || section.type === 'gallery') {
        if (items.length) {
          var tiles = el('div', 'site-tiles count-' + items.length);
          tiles.setAttribute('role', 'list');
          if (layout === 'carousel') { tiles.tabIndex = 0; tiles.setAttribute('aria-label', section.heading); }
          items.forEach(function (item, i) {
            var tile = el('div', 'site-tile');
            tile.setAttribute('role', 'listitem');
            tile.appendChild(picture(i % 2 ? second : design.motif, '', section.photos && section.photos[i], item));
            tile.appendChild(el('p', '', item));
            tiles.appendChild(tile);
          });
          node.appendChild(tiles);
        }
      } else if (items.length) {
        node.appendChild(list(items, 'site-items count-' + items.length));
      }
      if (section.faq) {
        var faq = el('div', 'site-faq');
        section.faq.forEach(function (entry) {
          var pair = el('div');
          pair.appendChild(el('h4', '', entry.q));
          pair.appendChild(el('p', '', entry.a));
          faq.appendChild(pair);
        });
        node.appendChild(faq);
      }
      if (section.type === 'contact' && contact.rows.length && !targets.contact) {
        var rows = el('dl', 'site-contact');
        contact.rows.forEach(function (row) {
          var pair = el('div'), value = el('dd');
          value.appendChild(row.href ? link(row.href, row.value) : document.createTextNode(row.value));
          pair.appendChild(el('dt', '', row.label));
          pair.appendChild(value);
          rows.appendChild(pair);
        });
        node.appendChild(rows);
      }
      if (layout === 'panel' || section.type === 'cta') {
        var visual = el('div', 'site-visual');
        visual.appendChild(picture(index % 2 ? design.motif : second, '', section.photo, section.heading));
        node.insertBefore(visual, head);
      }
      if (section.type === 'cta' && action) head.appendChild(callToAction());
      return node;
    }
    reveal(root);
  }

  /* Entrada suave das seções; sem suporte ou com movimento reduzido, tudo já aparece. */
  function reveal(root) {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.remove('is-waiting');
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
    return 'Identidade: ' + d.label + '; cores ' + [c.primary, c.secondary, c.accent, c.background, c.surface].join(' ') +
      '; ' + CHOICES.slice(1).map(function (k) { return k + ' ' + d[k]; }).join(', ') + '; ângulo ' + d.angle + '; semente ' + d.seed +
      '; seções ' + project.sections.map(function (s) { return s.type + ' ' + s.layout + '/' + s.tone; }).join(', ') + '.' +
      readContact(project.contact).rows.map(function (r) { return '\n' + r.label + ': ' + r.value; }).join('') +
      photoList();
  }

  function photoList() {
    var stock = current.slots.filter(function (s) { return s.photo && s.photo.link; });
    var own = current.slots.filter(function (s) { return s.photo && !s.photo.link; });
    return (stock.length ? '\nFotos: ' + stock.map(function (s) { return (/(\d+)\/?$/.exec(s.photo.link) || [0, s.photo.link])[1]; }).join(', ') + ' (Pexels)' : '') +
      (own.length ? '\nFotos próprias do cliente: ' + own.map(function (s) { return s.label; }).join(', ') : '');
  }

  window.LKS.site = { valid: valid, render: render, summary: summary, loadPhotos: loadPhotos, place: place, slots: function () { return current.slots; }, motifs: Object.keys(MOTIFS) };
})();
