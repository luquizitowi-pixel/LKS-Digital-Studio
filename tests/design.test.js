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
  const css = read('css/site.css'); const js = read('js/site-renderer.js');
  for (const s of Object.keys(D.STYLES)) assert(css.includes(`.style-${s}`), s);
  for (const k of ['type', 'hero', 'buttons']) for (const o of D.OPTIONS[k]) assert(css.includes(`.${k}-${o}`), `${k}-${o}`);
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
console.log(`\n${passed} passaram, 0 falharam`);
