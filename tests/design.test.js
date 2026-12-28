'use strict';
/** Identidade visual do Builder: node tests/design.test.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const D = require('../api/_lib/design');
const G = require('../api/_lib/segments');

let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('  ok  ', name); };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const make = (raw, seedText = 'x', answers = []) => D.sanitizeDesign(raw, { seedText, answers });
const hue = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  return d ? (60 * (max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360 : -1;
};

t('qualquer combinação de cores fica legível (4,5:1 em 5.000 paletas aleatórias)', () => {
  const random = D.seeded(1);
  const color = () => `#${Math.floor(random() * 0xffffff).toString(16).padStart(6, '0')}`;
  for (let i = 0; i < 5000; i++) {
    const c = D.buildColors({ primary: color(), secondary: color(), accent: color(), background: color(), surface: color(), text: color() });
    const pairs = [['text', 'background'], ['surfaceText', 'surface'], ['muted', 'background'], ['surfaceMuted', 'surface'], ['onPrimary', 'primary'],
      ['onPrimary', 'gradientEnd'], ['onAccent', 'accent'], ['accentText', 'background'], ['surfaceAccent', 'surface']];
    for (const [a, b] of pairs) assert(D.contrast(c[a], c[b]) >= 4.5, `${a} sobre ${b}: ${JSON.stringify(c)}`);
    assert(D.contrast(c.onPrimary, D.mix(c.primary, c.gradientEnd, 0.5)) >= 4.5);
  }
});
t('a paleta escolhida pela IA é preservada', () => {
  const palette = { primary: '#14284B', secondary: '#27477a', accent: '#c9a24b', background: '#f8f5ee', surface: '#ece5d6' };
  const { colors } = make({ palette });
  for (const k of Object.keys(palette)) assert.equal(colors[k], palette[k].toLowerCase());
});
t('valores maliciosos ou errados nunca passam', () => {
  const bad = ['red', '#fff', 'url(x)', '#12345g', '#123456;}', null, 5, {}, ['#123456']];
  for (const value of bad) {
    const d = make({ style: value, hero: value, type: '__proto__', motif: 'constructor', angle: value, palette: { primary: value, secondary: '#000000', accent: '#000000', background: '#000000', surface: '#000000' } });
    assert(Object.values(d.colors).every((c) => /^#[0-9a-f]{6}$/.test(c)));
    assert(d.style in D.STYLES && Number.isInteger(d.angle));
    for (const k of Object.keys(D.OPTIONS)) assert(D.OPTIONS[k].includes(d[k]), k);
  }
  for (const raw of [undefined, null, 'x', [], 7]) assert(make(raw).colors.primary);
});
t('sem paleta da IA, a cor pedida pelo cliente comanda a identidade', () => {
  const ask = (answer) => [{ question: 'Deseja alguma cor?', answer }];
  for (const [answer, from, to] of [['Azul bem escuro', 205, 235], ['verde musgo', 60, 90], ['Laranja', 10, 38], ['Vinho e dourado', 330, 360], ['sem azul, quero rosa', 320, 350]]) {
    for (let i = 0; i < 20; i++) {
      const h = hue(make({}, `s${i}`, ask(answer)).colors.primary);
      assert(h >= from && h <= to, `${answer}: ${h}`);
    }
  }
  assert.equal(make({}, 's', ask('#ff8800, por favor')).colors.primary, '#ff8800');
  assert.equal(D.requestedColor(ask('Pode escolher por mim')), null);
});
t('sem preferência, nenhuma família de cor domina', () => {
  const count = {}; const styles = new Set();
  for (let i = 0; i < 1200; i++) {
    const d = make({}, `projeto ${i}`); styles.add(d.style);
    const h = hue(d.colors.primary); const family = h < 0 ? 'neutro' : Math.floor(h / 45);
    count[family] = (count[family] || 0) + 1;
  }
  assert(Object.keys(count).length >= 8, JSON.stringify(count));
  assert(Math.max(...Object.values(count)) < 1200 * 0.32, JSON.stringify(count));
  assert.equal(styles.size, 14);
});
t('as inspirações enviadas à IA mudam a cada pedido', () => {
  const seen = new Set(Array.from({ length: 30 }, () => /como inspiração[^\n]+/.exec(D.designPrompt())[0]));
  assert(seen.size > 25);
});
t('o mesmo projeto gera sempre a mesma identidade', () => assert.deepEqual(make({}, 'abc'), make({}, 'abc')));
t('seções vizinhas nunca repetem o fundo e mantêm o layout válido da IA', () => {
  const sections = ['hero', 'about', 'catalog', 'gallery', 'cta', 'contact'].map((type) => ({ type, tone: 'primary', layout: 'grid' }));
  const looks = D.arrangeSections(sections, 'x', 'poster');
  const family = (l) => (l.tone === 'gradient' ? 'primary' : l.tone);
  for (let i = 2; i < looks.length; i++) assert.notEqual(family(looks[i]), family(looks[i - 1]));
  assert.notEqual(family(looks[1]), 'primary');
  assert.equal(looks[2].layout, 'grid');
});
t('toda opção oferecida à IA existe no CSS e no renderizador', () => {
  const css = read('css/site.css'); const js = read('js/site-renderer.js'); const plain = { images: 'natural', backdrop: 'plain', motion: 'soft', space: 'regular', divider: 'straight', align: 'left', size: 'regular' }; // o próprio desenho básico
  for (const s of Object.keys(D.STYLES)) assert(css.includes(`.style-${s}`), s);
  for (const k of ['type', 'hero', 'buttons', 'images', 'backdrop', 'motion', 'space', 'divider', 'align', 'size']) for (const o of D.OPTIONS[k]) assert(plain[k] === o || css.includes(`.${k}-${o}`), `${k}-${o}`);
  for (const o of ['ink', 'tint', 'line', 'gradient', 'glass', 'elevated', 'bordered']) assert(css.includes(`.cards-${o}`), o);
  for (const o of ['pills', 'floating', 'center', 'bar']) assert(css.includes(`.header-${o}`), o);
  assert(js.includes("design.header === 'minimal'"));
  for (const o of ['columns', 'band', 'simple']) assert(css.includes(`.footer-${o}`), o);
  for (const o of D.OPTIONS.motif) assert(js.includes(`    ${o}: function`), o);
  for (const [, preset] of Object.entries(D.STYLES)) {
    for (const k of Object.keys(D.OPTIONS)) for (const o of [].concat(preset[k])) assert(D.OPTIONS[k].includes(o), o);
    assert(preset.motif.length > 1);
  }
});
t('cada ramo é reconhecido na descrição', () => {
  const cases = { 'Quero um site para minha padaria em Bauru': 'padaria', 'Academia Força Total': 'academia', 'uma loja de roupas femininas': 'moda',
    'clínica veterinária': 'pet', 'Clínica odontológica': 'saude', 'escritório de advocacia': 'juridico', 'faço bolos sob encomenda': 'confeitaria', 'meu negócio novo': undefined };
  for (const [said, key] of Object.entries(cases)) assert.equal((G.detectSegment(said) || {}).key, key, said);
});
const BLACK_RED = { primary: '#d7182a', secondary: '#ff5340', accent: '#ffd166', background: '#0c0a0a', surface: '#1b1516' };
const forSegment = (brief, palette, answers = []) => D.sanitizeDesign({ palette, concept: 'Vermelho e preto.' }, { seedText: brief, brief, answers, concept: 'Vermelho e preto.', segment: G.detectSegment(brief) });
t('padaria não fica preta e vermelha; academia pode', () => {
  for (let i = 0; i < 40; i++) {
    const d = forSegment(`Padaria do bairro ${i}`, BLACK_RED);
    assert(!d.dark && d.colors.background !== BLACK_RED.background);
    const h = hue(d.colors.primary); assert(h >= 15 && h <= 60, h);
    assert(/combinam com padaria/.test(d.concept), 'a explicação acompanha a paleta nova');
  }
  assert.equal(forSegment('Academia de musculação', BLACK_RED).colors.primary, BLACK_RED.primary);
  const purple = { primary: '#8b3dff', secondary: '#c04bff', accent: '#e9d8ff', background: '#0b0811', surface: '#181221' };
  assert.equal(forSegment('Loja de roupas', purple).colors.background, purple.background);
  assert.notEqual(forSegment('Clínica médica', BLACK_RED).colors.background, BLACK_RED.background);
});
t('paleta da IA que combina com o ramo é mantida', () => {
  const beige = { primary: '#a98459', secondary: '#d8c3a5', accent: '#c98a3c', background: '#ffffff', surface: '#f7f0e6' };
  const d = forSegment('Padaria', beige);
  assert.equal(d.colors.primary, beige.primary); assert.equal(d.concept, 'Vermelho e preto.');
});
t('a cor pedida pelo cliente vale mais que a do ramo', () => {
  const ask = [{ question: 'Deseja alguma cor?', answer: 'Preto e vermelho' }];
  assert.equal(forSegment('Padaria', BLACK_RED, ask).colors.background, BLACK_RED.background);
  assert.equal(forSegment('Padaria com cores preto e vermelho', BLACK_RED).colors.background, BLACK_RED.background);
  assert.notEqual(forSegment('Padaria. Não quero cores fortes', BLACK_RED).colors.background, BLACK_RED.background);
  assert.notEqual(forSegment('Padaria, não quero preto nem vermelho', BLACK_RED).colors.background, BLACK_RED.background);
  assert.notEqual(forSegment('Padaria, sem fundo preto', BLACK_RED).colors.background, BLACK_RED.background);
});
t('toda paleta de ramo respeita as regras do próprio ramo', () => {
  for (const s of G.SEGMENTS) {
    for (const [name, primary, secondary, accent, background, surface] of s.palettes) {
      assert(G.fits(s, { primary, secondary, accent, background, surface }), `${s.key}: ${name}`);
      assert(G.suits(s, name), `${s.key}: ${name}`);
    }
    assert(s.styles.every((x) => x in D.STYLES), s.key);
  }
});
const P = require('../js/site-projeto');
t('estilos prontos: cores legíveis, opções existentes e todo ramo tem ao menos dois', () => {
  assert.equal(new Set(P.LOOKS.map((l) => l.key)).size, P.LOOKS.length);
  for (const l of P.LOOKS) {
    assert(l.palette && l.design.style in D.STYLES, l.key);
    for (const k of Object.keys(P.OPTIONS)) assert(P.OPTIONS[k].includes(l.design[k]), `${l.key}: ${k} ${l.design[k]}`);
    assert(l.tones.every((x) => P.TONES.includes(x)), l.key);
  }
  for (const s of G.SEGMENTS) assert(P.LOOKS.filter((l) => l.segments.includes(s.key)).length >= 2, s.key);
  assert.deepEqual(P.LOOKS.flatMap((l) => l.segments).filter((k) => !G.SEGMENTS.some((s) => s.key === k)), []);
});
t('paletas: nomes únicos e cores válidas', () => {
  assert.equal(new Set(P.PALETTES.map((p) => p[0])).size, P.PALETTES.length);
  for (const p of P.PALETTES) assert(p.length === 6 && p.slice(1).every((c) => /^#[0-9a-f]{6}$/i.test(c)), p[0]);
});
const sample = (extra) => ({ title: 'Loja', design: { colors: { primary: '#123456', secondary: '#234567', accent: '#ffcc00', background: '#ffffff', surface: '#eeeeee' } }, sections: [{ type: 'hero', heading: 'Oi', body: 'Texto' }], ...extra });
t('projeto de arquivo: só passam campos conhecidos, fotos e links seguros', () => {
  const p = P.clean(sample({ script: 'x', logo: 'javascript:alert(1)', icon: 'data:image/svg+xml;base64,AAAA', cta: { label: 'Ir', link: 'javascript:alert(1)' },
    sections: [{ type: 'hero', heading: 'Oi', body: 'x', img: 'https://mal.example/x.png', stock: { src: 'https://mal.example/x.png', link: 'https://www.pexels.com/x' }, html: '<b>' }, { type: 'constructor' }, { type: '__proto__' }, null, { type: 'faq', faq: [null, { q: 'A', a: 'B', c: 1 }] }] }));
  assert.deepEqual([p.logo, p.icon, p.cta.link, p.sections[0].img, p.sections[0].stock], [null, null, '', null, null]);
  assert(!('script' in p) && !('html' in p.sections[0]));
  assert.deepEqual(p.sections.map((s) => s.type), ['hero', 'faq']);
  assert.deepEqual(p.sections[1].faq, [{ q: 'A', a: 'B' }]);
  for (const bad of [null, [], 'x', {}, { title: 'a' }, sample({ sections: [] }), sample({ design: { colors: {} } })]) assert.equal(P.clean(bad), null);
});
t('trocar estilo muda o visual e preserva textos, fotos e contatos', () => {
  const photo = 'data:image/jpeg;base64,AAAA';
  const p = P.clean(sample({ contact: { whatsapp: '(14) 99999-0000' }, sections: [{ type: 'hero', heading: 'Oi', body: 'x', img: photo }, { type: 'features', heading: 'S', body: 'y', items: ['A'] }] }));
  const colors = { ...p.design.colors };
  P.applyLook(p, 'brasa', true); assert.deepEqual(p.design.colors, colors, 'mantém as cores quando pedido');
  P.applyLook(p, 'brasa'); assert.notDeepEqual(p.design.colors, colors);
  assert.equal(p.design.type, 'bebas'); assert.equal(p.sections[0].img, photo); assert.equal(p.sections[1].items[0], 'A'); assert.equal(p.contact.whatsapp, '14999990000');
  assert.deepEqual(P.clean(p), p);
});
t('mover, tirar e incluir itens mantém foto e descrição no item certo', () => {
  const s = P.cleanSection({ type: 'catalog', heading: 'C', items: ['A', 'B', 'C'], details: ['a', 'b', 'c'], imgs: ['data:image/png;base64,AAAA', null, 'data:image/png;base64,CCCC'] }, 1);
  P.reorderItems(s, [2, -1, 0]);
  assert.deepEqual([s.items, s.details, s.imgs], [['C', '', 'A'], ['c', '', 'a'], ['data:image/png;base64,CCCC', null, 'data:image/png;base64,AAAA']]);
});
t('páginas: excluir uma leva as seções dela para a primeira', () => {
  const p = P.clean(sample({ pages: ['Início', 'Loja', 'Contato'], sections: [{ type: 'hero', heading: 'a' }, { type: 'catalog', heading: 'b', page: 1 }, { type: 'contact', heading: 'c', page: 2 }] }));
  P.removePage(p, 1); assert.deepEqual([p.pages, p.sections.map((s) => s.page)], [['Início', 'Contato'], [0, 0, 1]]);
  P.removePage(p, 1); assert.deepEqual([p.pages, p.sections.map((s) => s.page)], [[], [0, 0, 0]]);
});
t('a revisão aponta o que impede o site de funcionar e some quando é resolvido', () => {
  const p = P.clean(sample({ sections: [{ type: 'hero', heading: 'a' }, { type: 'form', heading: 'b' }, { type: 'prices', heading: 'Preços' }] }));
  const must = () => P.review(p).filter((x) => x.must).map((x) => x.tab);
  assert.deepEqual(must().sort(), ['contato', 'contato', 'secoes']);
  p.contact.whatsapp = '14999990000'; p.sections[2].offers = [{ name: 'Pão', price: 'R$ 3', note: '' }];
  assert.deepEqual(must(), []);
});
t('site antigo abre igual: opções novas começam no visual de sempre', () => {
  const old = sample({}); for (const k of ['divider', 'align', 'size']) delete old.design[k];
  const p = P.clean(old); assert.deepEqual([p.design.divider, p.design.align, p.design.size, p.notice], ['straight', 'left', 'regular', '']);
  const before = P.copy(p); for (const k of ['divider', 'align', 'size']) delete before.design[k]; delete before.notice; delete before.noticeLink;
  assert(!P.compare(before, p).some((x) => /Divisa|Títulos|Tamanho|avisos/.test(x)), 'abrir um site antigo não conta como mudança');
  p.design.size = 'large'; P.applyLook(p, 'tropical'); assert.deepEqual([p.design.size, p.design.divider], ['large', 'wave'], 'trocar o estilo não diminui a letra');
});
t('como chegar pede rua e número: só a cidade não leva até a porta', () => {
  for (const v of ['Rua das Flores, 10', 'Av. Brasil', 'Praça da Matriz, s/n', 'Shopping Center, loja B']) assert(P.exactPlace(v), v);
  for (const v of ['Bauru, SP', 'Araraquara', '', undefined]) assert(!P.exactPlace(v), v);
  const p = P.clean(sample({ sections: [{ type: 'hero', heading: 'a' }, { type: 'place', heading: 'b' }, { type: 'video', heading: 'c' }] })), must = () => P.review(p).filter((x) => x.must).map((x) => x.text).join();
  assert(/endereço/.test(must()) && /link do YouTube/.test(must()));
  p.contact.address = 'Bauru, SP'; p.sections[2].video = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'; assert(!/endereço|YouTube/.test(must())); assert(P.review(p).some((x) => /rua e número/.test(x.text)));
});
t('link de vídeo, perfis e aviso só entram no formato certo', () => {
  const yt = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
  for (const v of ['https://youtu.be/dQw4w9WgXcQ?si=a', 'youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=3', 'https://m.youtube.com/shorts/dQw4w9WgXcQ']) assert.equal(P.cleanVideo(v), yt, v);
  for (const v of ['https://evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://www.youtube.com/@canal', 'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ', null]) assert.equal(P.cleanVideo(v), '', v);
  assert.deepEqual(P.cleanContact({ facebook: 'https://www.facebook.com/profile.php?id=100', tiktok: 'https://www.tiktok.com/@Loja?lang=pt', youtube: '@Loja-X' }), { facebook: '100', tiktok: 'loja', youtube: 'loja-x' });
  assert.deepEqual(P.cleanContact({ facebook: 'https://www.facebook.com/share/abc', tiktok: '<b>x</b>', youtube: 'https://youtube.com/channel/UCx' }), {});
  const p = P.clean(sample({ notice: 'a'.repeat(300), noticeLink: 'javascript:alert(1)' })); assert.equal(p.notice.length, 120); assert.equal(p.noticeLink, '');
});
t('gráfico: lê valores, escolhe um formato que serve e não troca o que a pessoa escreveu', () => {
  assert.deepEqual(P.measure('R$ 1,2 mil'), { n: 1200, unit: P.measure('R$ 3 mil').unit }); assert.equal(P.measure('87%').n, 87); assert.equal(P.measure('muitos'), null);
  const chart = (layout, values) => P.cleanSection({ type: 'chart', layout, points: values.map((v, i) => ({ label: 'L' + i, value: v })) }, 1);
  const form = (layout, values) => { const r = P.chartForm(chart(layout, values)); return typeof r === 'string' ? r : r.form; };
  assert.equal(form('ring', ['60%', '40%']), 'ring'); assert.notEqual(form('ring', ['60%', '70%']), 'ring', 'partes que passam do todo não viram pizza');
  assert.equal(form('bars', ['12 anos', '87%']), 'numbers', 'unidades diferentes não dividem o mesmo eixo'); assert.notEqual(form('line', ['1', '2']), 'line');
  assert.equal(chart('bars', Array(40).fill('1')).points.length, P.POINTS);
});
t('gráfico sem números não deixa publicar sem aviso', () => {
  const p = P.clean(sample({ sections: [{ type: 'hero', heading: 'Oi' }, { type: 'chart', heading: 'Resultados' }] }));
  assert(P.review(p).some((x) => x.must && /número/.test(x.text)));
});
t('fotos ilustrativas grandes existem e têm a largura informada', () => {
  const M = require('../js/site-modelos'), fs = require('fs');
  const names = fs.readdirSync('assets/modelos').filter((f) => /-[12]\.webp$/.test(f)).map((f) => f.replace('.webp', ''));
  assert(names.length >= 124);
  for (const n of names) for (const [file, w] of [[n, M.big(n)[0]], [n + 'g', M.big(n)[1]]]) {
    const b = fs.readFileSync(`assets/modelos/${file}.webp`), kind = b.toString('latin1', 12, 16);
    assert.equal(kind === 'VP8X' ? 1 + b.readUIntLE(24, 3) : kind === 'VP8L' ? 1 + (b.readUInt16LE(21) & 0x3fff) : b.readUInt16LE(26) & 0x3fff, w, file);
  }
  assert.equal(M.big(names[0].replace(/\d$/, '3')), null);
});
console.log(`\n${passed} passaram, 0 falharam`);
