'use strict';
/**
 * Identidade visual dos sites do LKS Builder.
 * A IA propõe conceito, cores livres e composição; aqui tudo é validado e o
 * contraste é corrigido, de modo que qualquer combinação de cores fique legível.
 * Nada do que a IA escreve vira CSS: só cores hexadecimais e nomes destas listas.
 */

const { fits } = require('./segments');

/* Cada estilo sugere opções compatíveis, usadas quando a IA omite ou erra um campo. */
const STYLES = {
  luxury: { label: 'Luxury Premium', type: ['playfair', 'cormorant', 'dmserif'], hero: ['framed', 'split', 'centered'], header: ['center', 'left'], buttons: ['outline', 'square'], cards: ['bordered', 'line'], corners: 'sharp', motif: ['rings', 'facets', 'arcs'] },
  corporate: { label: 'Modern Corporate', type: ['outfit', 'sora', 'inter'], hero: ['split', 'overlap'], header: ['left', 'bar'], buttons: ['soft', 'square'], cards: ['elevated', 'bordered'], corners: 'soft', motif: ['grid', 'diagonals', 'blocks'] },
  cinematic: { label: 'Dark Cinematic', type: ['bebas', 'syne', 'archivo'], hero: ['poster', 'centered'], header: ['left', 'floating'], buttons: ['square', 'outline'], cards: ['gradient', 'glass'], corners: 'sharp', motif: ['orbs', 'diagonals', 'arcs'] },
  minimalist: { label: 'Minimalist Elegance', type: ['inter', 'cormorant', 'outfit'], hero: ['editorial', 'centered'], header: ['left', 'center'], buttons: ['underline', 'outline'], cards: ['line', 'flat'], corners: 'sharp', motif: ['lines', 'rings', 'arcs'] },
  futuristic: { label: 'Futuristic Technology', type: ['grotesk', 'sora', 'syne'], hero: ['centered', 'split', 'poster'], header: ['floating', 'left'], buttons: ['cut', 'pill'], cards: ['glass', 'gradient'], corners: 'soft', motif: ['grid', 'orbs', 'dots'] },
  creative: { label: 'Creative Agency', type: ['syne', 'archivo', 'grotesk'], hero: ['editorial', 'poster', 'overlap'], header: ['left', 'floating'], buttons: ['pill', 'cut'], cards: ['flat', 'gradient'], corners: 'round', motif: ['blocks', 'arcs', 'waves'] },
  editorial: { label: 'Editorial Design', type: ['fraunces', 'dmserif', 'lora'], hero: ['editorial', 'framed'], header: ['center', 'left'], buttons: ['underline', 'square'], cards: ['line', 'flat'], corners: 'sharp', motif: ['lines', 'arcs', 'blocks'] },
  ecommerce: { label: 'Modern E-commerce', type: ['outfit', 'adventor', 'inter'], hero: ['overlap', 'split'], header: ['bar', 'left'], buttons: ['pill', 'soft'], cards: ['elevated', 'flat'], corners: 'round', motif: ['blocks', 'dots', 'arcs'] },
  glass: { label: 'Glassmorphism', type: ['sora', 'outfit', 'grotesk'], hero: ['centered', 'overlap'], header: ['floating'], buttons: ['pill', 'soft'], cards: ['glass'], corners: 'round', motif: ['orbs', 'waves', 'rings'] },
  bold: { label: 'Bold Colorful', type: ['archivo', 'bebas', 'syne'], hero: ['poster', 'overlap'], header: ['bar', 'left'], buttons: ['pill', 'square'], cards: ['flat', 'gradient'], corners: 'round', motif: ['blocks', 'waves', 'dots'] },
  organic: { label: 'Nature & Organic', type: ['fraunces', 'lora', 'dmserif'], hero: ['split', 'overlap', 'centered'], header: ['center', 'left'], buttons: ['pill', 'soft'], cards: ['flat', 'bordered'], corners: 'round', motif: ['leaves', 'waves', 'arcs'] },
  classic: { label: 'Contemporary Classic', type: ['lora', 'playfair', 'adventor'], hero: ['framed', 'split'], header: ['center', 'bar'], buttons: ['square', 'outline'], cards: ['bordered', 'elevated'], corners: 'sharp', motif: ['lines', 'facets', 'rings'] },
  boutique: { label: 'High-End Boutique', type: ['cormorant', 'dmserif', 'adventor'], hero: ['editorial', 'overlap', 'framed'], header: ['center', 'floating'], buttons: ['outline', 'underline'], cards: ['flat', 'line'], corners: 'soft', motif: ['arcs', 'leaves', 'rings'] },
  startup: { label: 'Vibrant Startup', type: ['outfit', 'sora', 'grotesk'], hero: ['centered', 'overlap', 'split'], header: ['floating', 'left'], buttons: ['pill', 'soft'], cards: ['elevated', 'gradient'], corners: 'round', motif: ['waves', 'orbs', 'dots'] },
};

const OPTIONS = {
  type: ['playfair', 'cormorant', 'fraunces', 'dmserif', 'lora', 'grotesk', 'sora', 'syne', 'outfit', 'archivo', 'bebas', 'adventor', 'inter'],
  hero: ['centered', 'split', 'editorial', 'poster', 'framed', 'overlap'],
  header: ['left', 'center', 'bar', 'floating'],
  buttons: ['pill', 'soft', 'square', 'cut', 'outline', 'underline'],
  cards: ['flat', 'bordered', 'elevated', 'glass', 'gradient', 'line'],
  corners: ['sharp', 'soft', 'round'],
  motif: ['orbs', 'grid', 'waves', 'rings', 'leaves', 'diagonals', 'dots', 'facets', 'blocks', 'arcs', 'lines'],
};

const TONES = ['base', 'surface', 'primary', 'gradient'];
const LAYOUTS = {
  about: ['split', 'centered', 'statement', 'panel'],
  features: ['grid', 'numbered', 'rows', 'panel'],
  catalog: ['grid', 'showcase', 'rows', 'carousel'],
  gallery: ['mosaic', 'strip', 'grid'],
  contact: ['split', 'card', 'centered'],
  cta: ['band', 'card', 'split'],
  faq: ['split', 'grid'],
};

/* Inspirações: principal, secundária, destaque, fundo, superfície. Nenhuma é padrão. */
const PALETTES = [
  ['azul-marinho com dourado', '#14284b', '#27477a', '#c9a24b', '#f8f5ee', '#ece5d6'],
  ['azul royal com branco', '#1f49c8', '#4f7bf0', '#f2b134', '#ffffff', '#eef3ff'],
  ['azul elétrico com preto', '#1463ff', '#00c2ff', '#e4ff3a', '#07090f', '#111624'],
  ['azul-petróleo com cobre', '#0f4c5c', '#1d7a8c', '#c8754a', '#f5f1ec', '#e6ddd3'],
  ['azul-gelo com grafite', '#3b5568', '#7fa3b8', '#e2725b', '#f3f7f9', '#e0eaef'],
  ['turquesa com coral', '#0b8a8f', '#36c5bd', '#ff6f59', '#f3fbfa', '#dcf2ef'],
  ['verde-esmeralda com dourado', '#0b5d47', '#148f6b', '#d4af52', '#071a15', '#0e2a22'],
  ['verde-oliva natural', '#5b6236', '#8a9152', '#c56b3c', '#f7f4ea', '#eae5d1'],
  ['verde-musgo com bege', '#3f4a33', '#6f7d58', '#b98b52', '#f4eee2', '#e6dcc8'],
  ['verde-sálvia com branco', '#4f7a68', '#a3c4b3', '#e08e79', '#fbfdfb', '#eaf3ee'],
  ['verde-limão com carvão', '#a6e22e', '#4fbf67', '#ffffff', '#12150f', '#1e2319'],
  ['menta com ameixa', '#5c2a4d', '#8f4c7b', '#7be0bd', '#f4fbf8', '#dff3ea'],
  ['vinho com dourado', '#5e1224', '#8c2440', '#cfa75a', '#faf5ef', '#efe3d6'],
  ['vermelho intenso com preto', '#d7182a', '#ff5340', '#ffd166', '#0c0a0a', '#1b1516'],
  ['vermelho com creme', '#b3261e', '#d95f45', '#1f3a4d', '#fdf6ea', '#f6e7cf'],
  ['tomate com azul-céu', '#e2492f', '#f58a5b', '#2a9dd6', '#fffaf5', '#fdebdd'],
  ['laranja queimado com creme', '#b4501e', '#dc8243', '#2f5d50', '#fbf3e4', '#f3e2c6'],
  ['laranja vibrante com grafite', '#ff6b1a', '#ffa53b', '#3fd0c9', '#17191d', '#24272d'],
  ['pêssego com terracota', '#a8492f', '#e79a78', '#3d5a6c', '#fff6f0', '#fde4d6'],
  ['amarelo-sol com preto', '#f5b700', '#ff8a00', '#e63946', '#11100c', '#201e16'],
  ['mostarda com azul-noite', '#1b2a49', '#3c5488', '#e0a526', '#fbf8ef', '#f1e9d2'],
  ['roxo violeta com preto', '#7a2ff2', '#c04bff', '#38e1c6', '#0b0713', '#171024'],
  ['lavanda com branco', '#6a5acd', '#b3a7f0', '#f08aa4', '#ffffff', '#f3f0ff'],
  ['ameixa com pêssego', '#4a1e4f', '#87407f', '#ffab85', '#fdf6f4', '#f7e3e3'],
  ['índigo com lima', '#2d2a8c', '#5a55e0', '#c5f042', '#f6f6ff', '#e6e6fb'],
  ['rosa sofisticado com vinho', '#7b1e3f', '#c9748f', '#b8894a', '#fdf4f5', '#f7e1e5'],
  ['rosa-choque com azul-noite', '#ff2e7e', '#ff7ab0', '#ffd23f', '#0e1230', '#1a2048'],
  ['rosé com verde-sálvia', '#b76e79', '#dca6a8', '#5f7f6b', '#fff9f7', '#fbeae7'],
  ['champagne com dourado', '#8c6a2f', '#c7a765', '#3e3a35', '#fbf7ee', '#f2e8d3'],
  ['prata com preto', '#c4c9d0', '#8b929b', '#ffffff', '#08090a', '#15171a'],
  ['preto com dourado', '#d1a954', '#8f6b2a', '#f4e3b8', '#0a0907', '#17140f'],
  ['tons terrosos com bege', '#7a4a2d', '#a9774f', '#5f6f52', '#f6efe4', '#e9dcc7'],
  ['café com creme', '#4b2e20', '#805339', '#d08c45', '#fbf5ea', '#f0e2cb'],
  ['caramelo com azul-petróleo', '#9c5a22', '#d79a55', '#176b78', '#fdf7ee', '#f5e6cf'],
  ['branco com cinza metálico', '#2c3036', '#7d8792', '#5f7fa3', '#ffffff', '#eff1f4'],
  ['concreto com amarelo-ácido', '#3a3d40', '#6d7276', '#e6ff3f', '#e9eaea', '#d9dbdb'],
  ['neon ciano e magenta', '#00d9ff', '#ff2bd6', '#f9f871', '#080a1a', '#12152d'],
  ['aurora verde e violeta', '#22d3a5', '#7c5cff', '#ffcf5c', '#0a1020', '#141c33'],
  ['pôr do sol', '#f2545b', '#f79d5c', '#5f2a77', '#fff7f0', '#ffe6d6'],
  ['oceano profundo', '#0a3d62', '#1289a7', '#ffc857', '#04141f', '#0a2433'],
  ['floresta com cogumelo', '#24483a', '#4f8268', '#c98a6b', '#efeae3', '#ddd4c8'],
  ['cereja com rosa-claro', '#9d1238', '#e0476e', '#2c6e63', '#fff5f7', '#ffe0e8'],
  ['areia com mar', '#25748c', '#66b3c4', '#e39a4f', '#faf6ee', '#efe5d2'],
  ['tinta com papel', '#1c1c1c', '#4c4742', '#c4402f', '#f7f3ea', '#eae3d4'],
];

/* ---------- Cores ---------- */
const HEX = /^#[0-9a-f]{6}$/i;
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => { const x = toRgb(a), y = toRgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };

function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const pole = (bg) => (contrast('#ffffff', bg) >= contrast('#000000', bg) ? '#ffffff' : '#000000');

/** Aproxima a cor do branco ou do preto só o necessário para atingir o contraste em todos os fundos. */
function readable(color, backgrounds, min) {
  const ok = (c) => backgrounds.every((bg) => contrast(c, bg) >= min);
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const c = mix(color, pole(backgrounds[0]), Math.min(t, 1));
    if (ok(c)) return c;
  }
  return pole(backgrounds[0]);
}

function hslToHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return toHex([f(0), f(8), f(4)]);
}

/** Paleta completa em torno de uma cor, com harmonia, saturação e fundo variáveis. */
function buildPalette(hue, saturation, random) {
  const shift = [30, 150, 180, 210, 120, -35][Math.floor(random() * 6)];
  const dark = random() < 0.4;
  const s = Math.max(0, Math.min(1, saturation));
  const l = dark ? 0.52 + random() * 0.1 : 0.28 + random() * 0.14;
  const paper = (hue + (random() < 0.5 ? 0 : shift) + 360) % 360;
  return {
    primary: hslToHex(hue, s, l),
    secondary: hslToHex((hue + 18) % 360, s * 0.8, l + 0.14),
    accent: hslToHex((hue + shift + 360) % 360, 0.72, dark ? 0.62 : 0.5),
    background: dark ? hslToHex(hue, 0.3, 0.05) : hslToHex(paper, 0.45, 0.975),
    surface: dark ? hslToHex(hue, 0.28, 0.1) : hslToHex(paper, 0.42, 0.925),
  };
}

/* Nome da cor -> [matiz, saturação]. Os termos compostos vêm antes dos simples. */
const COLOR_NAMES = [
  ['azul[- ]marinho|azul[- ]escuro', 218, 0.6], ['azul[- ]claro', 203, 0.65], ['turquesa|ciano', 180, 0.7], ['azul', 220, 0.75],
  ['(?:verde[- ])?esmeralda', 160, 0.75], ['(?:verde[- ])?(?:oliva|musgo|militar)', 74, 0.35], ['(?:verde[- ])?(?:s[aá]lvia|menta)', 152, 0.4], ['verde', 142, 0.55],
  ['dourad[oa]|ouro|mostarda', 43, 0.65], ['amarel[oa]', 48, 0.9], ['coral|p[eê]ssego', 14, 0.8], ['terracota', 16, 0.55], ['laranja', 24, 0.88],
  ['(?:vermelho[- ])?(?:vinho|bord[oô])', 345, 0.65], ['vermelh[oa]', 356, 0.75], ['pink|rosa', 335, 0.65],
  ['lavanda|lil[aá]s', 262, 0.5], ['rox[oa]|violeta', 272, 0.65], ['marrom|caf[eé]|terros[oa]s?', 24, 0.42], ['bege|creme|nude|champagne', 36, 0.32],
  ['prat[ae]|prateado|cinza|grafite|pret[oa]|branc[oa]', 215, 0.06],
];

/** O que o cliente disse sobre cores nas respostas e na descrição, sem o que ele recusou ("sem azul"). */
const REFUSAL = /(?<!\p{L})(?:sem|nem|n[aã]o (?:quero|gosto de|use|usar?)|menos|nada de|evit(?:e|ar?))\s+(?:o |a |as |os )?(?:cor(?:es)? |tons? |fundo )?[\p{L}-]+(?:\s+(?:e|ou|com)\s+(?:vermelh|pret|escur|fort)\p{L}*)?/giu;
function colorTalk(answers, brief = '') {
  const wanted = brief.replace(REFUSAL, ' ').match(/(?<!\p{L})(?:cor|cores|tons?|paleta|fundo)(?!\p{L})[^.!?\n]*/giu) || [];
  return answers.filter((a) => /\bcor(es)?\b|paleta/i.test(a.question)).map((a) => a.answer.replace(REFUSAL, ' ')).concat(wanted).join(' ');
}
/** O cliente pediu um clima escuro ou forte? Então o ramo não limita as cores. */
const wantsIntensity = (talk) => /(?<!\p{L})(escur|dark|fort|viv|vibrant|neon|intens)\p{L}*/iu.test(talk);

/** Primeira cor pedida pelo cliente (nome em português ou #hex). */
function requestedColor(answers, brief) {
  const said = colorTalk(answers, brief);
  const hex = /#[0-9a-f]{6}\b/i.exec(said);
  if (hex) return { hex: hex[0].toLowerCase() };
  let first = null;
  for (const [names, hue, saturation] of COLOR_NAMES) {
    const m = new RegExp(`(?<!\\p{L})(?:${names})(?!\\p{L})`, 'iu').exec(said);
    if (m && (!first || m.index < first.index)) first = { index: m.index, hue, saturation };
  }
  return first && { hue: first.hue, saturation: first.saturation };
}

/** Gerador pseudoaleatório com semente: o mesmo projeto se redesenha sempre igual. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (list, random) => list[Math.floor(random() * list.length)];

function fallbackPalette(request, random, segment) {
  if (request && request.hex) {
    const [r, g, b] = toRgb(request.hex).map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const hue = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { ...buildPalette(hue * 60, max ? d / max : 0, random), primary: request.hex };
  }
  if (request) return buildPalette(request.hue, request.saturation, random);
  if (segment) return asPalette(pick(segment.palettes, random));
  if (random() < 0.5) return buildPalette(random() * 360, 0.45 + random() * 0.45, random);
  return asPalette(pick(PALETTES, random));
}
const asPalette = ([name, primary, secondary, accent, background, surface]) => ({ name, primary, secondary, accent, background, surface });

/** Deriva todas as cores de uso. Todo texto fica com contraste de pelo menos 4,5:1. */
function buildColors(p) {
  const text = readable(p.text || mix(pole(p.background), p.primary, 0.12), [p.background], 7);
  const surfaceText = readable(text, [p.surface], 7);
  const onPrimary = readable(pole(p.primary), [p.primary], 4.5);

  // O gradiente se aproxima da cor principal até o texto ficar legível em toda a extensão.
  let gradientEnd = p.primary;
  for (let t = 0; t <= 1; t += 0.05) {
    const end = mix(p.secondary, p.primary, t);
    if ([0.25, 0.5, 0.75, 1].every((s) => contrast(onPrimary, mix(p.primary, end, s)) >= 4.5)) { gradientEnd = end; break; }
  }
  return {
    primary: p.primary, secondary: p.secondary, accent: p.accent,
    background: p.background, surface: p.surface, text, surfaceText,
    muted: readable(mix(text, p.background, 0.3), [p.background], 4.5),
    surfaceMuted: readable(mix(surfaceText, p.surface, 0.3), [p.surface], 4.5),
    onPrimary, onAccent: readable(pole(p.accent), [p.accent], 4.5),
    accentText: readable(p.accent, [p.background], 4.5),
    surfaceAccent: readable(p.accent, [p.surface], 4.5),
    gradientEnd,
  };
}

function hash(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Transforma a proposta da IA em uma identidade completa e segura.
 * @param raw proposta da IA (pode faltar ou vir errada)
 * @param opts { seedText, answers, concept, brief, segment } — concept já limpo; brief é a descrição do cliente
 */
function sanitizeDesign(raw, { seedText, answers = [], concept = null, brief = '', segment = null }) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const seed = hash(seedText);
  const random = seeded(seed);
  const own = (list, value) => typeof value === 'string' && list.includes(value);
  const style = own(Object.keys(STYLES), input.style) ? input.style : pick(segment ? segment.styles : Object.keys(STYLES), random);
  const preset = STYLES[style];

  const given = input.palette && typeof input.palette === 'object' ? input.palette : {};
  const valid = ['primary', 'secondary', 'accent', 'background', 'surface'].every((k) => typeof given[k] === 'string' && HEX.test(given[k]));
  const requested = requestedColor(answers, brief);
  // Sem pedido do cliente, a paleta da IA precisa combinar com o ramo do negócio.
  const free = !segment || requested || wantsIntensity(colorTalk(answers, brief));
  const accepted = valid && (free || fits(segment, given));
  const base = accepted ? given : fallbackPalette(requested, random, segment);
  const palette = {};
  for (const k of ['primary', 'secondary', 'accent', 'background', 'surface']) palette[k] = base[k].toLowerCase();
  if (accepted && typeof given.text === 'string' && HEX.test(given.text)) palette.text = given.text.toLowerCase();

  const design = { style, label: preset.label, seed, colors: buildColors(palette) };
  // O conceito escrito pela IA descreve as cores dela: se a paleta mudou, o texto muda junto.
  if (!accepted && base.name && segment) design.concept = `Escolhi ${base.name}, cores que combinam com ${segment.label}.`;
  else if (concept) design.concept = concept;
  for (const key of Object.keys(OPTIONS)) {
    const fallback = Array.isArray(preset[key]) ? pick(preset[key], random) : preset[key];
    design[key] = own(OPTIONS[key], input[key]) ? input[key] : fallback;
  }
  design.motifAlt = pick(preset.motif.filter((m) => m !== design.motif), random);
  const angle = Number(input.angle);
  design.angle = Number.isFinite(angle) && angle >= 0 && angle <= 360 ? Math.round(angle) : pick([45, 90, 120, 135, 160, 200, 315], random);
  design.dark = luminance(palette.background) < 0.18;
  return design;
}

/** Composição de cada seção; evita fundos iguais ou dois fundos coloridos em sequência. */
function arrangeSections(rawSections, seedText, hero) {
  const random = seeded(hash(`${seedText}#secoes`));
  const family = (tone) => (tone === 'gradient' ? 'primary' : tone);
  let previous = hero === 'poster' ? 'primary' : 'base'; // o hero poster já é um gradiente
  return rawSections.map((section) => {
    if (section.type === 'hero') return { layout: 'split', tone: 'base' }; // a composição do hero vem de design.hero
    const layouts = LAYOUTS[section.type];
    const layout = layouts.includes(section.layout) ? section.layout : pick(layouts, random);
    let tone = TONES.includes(section.tone) ? section.tone : pick(TONES, random);
    if (family(tone) === previous) tone = pick(TONES.filter((t) => family(t) !== previous), random);
    previous = family(tone);
    return { layout, tone };
  });
}

/** Trecho das instruções da IA. As inspirações são sorteadas a cada pedido para não favorecer nenhuma cor. */
function designPrompt(segment = null, random = Math.random) {
  const pool = segment ? [...segment.palettes] : [...PALETTES];
  const samples = Array.from({ length: Math.min(6, pool.length) }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return [
    'IDENTIDADE VISUAL (campo design): pense como a direção de arte de uma agência. Analise segmento, público, personalidade da marca, produto e a sensação desejada, e crie uma identidade exclusiva para este negócio.',
    'design = {"concept":"...","style":"...","palette":{"primary":"#rrggbb","secondary":"#rrggbb","accent":"#rrggbb","background":"#rrggbb","surface":"#rrggbb","text":"#rrggbb"},"angle":0-360,"type":"...","header":"...","hero":"...","buttons":"...","cards":"...","corners":"...","motif":"..."}',
    'concept: uma frase de até 160 caracteres, em português, dizendo ao cliente por que essa identidade combina com o negócio dele.',
    `style: ${Object.keys(STYLES).map((k) => `${k} (${STYLES[k].label})`).join(', ')}. Os demais campos são livres: combine características de estilos diferentes quando fizer sentido.`,
    'palette: escolha QUALQUER cor hexadecimal. primary domina, secondary forma o gradiente com ela, accent destaca botões e detalhes, background é o fundo e surface um tom próximo dele para seções alternadas. Fundos claros, escuros ou coloridos são válidos quando combinam com o negócio.',
    'Se o cliente pediu uma cor, ela deve ser a primary ou dominar a composição, com uma paleta profissional ao redor. Se não pediu, escolha as cores que o público espera desse tipo de negócio: comida artesanal, saúde e infantil pedem tons claros e suaves; academia, automotivo e moda jovem aceitam preto e cores fortes.',
    segment ? `Este negócio é do ramo ${segment.label}. Cores do ramo: ${segment.guide} Só fuja disso se o cliente pedir.` : 'Antes de escolher, imagine três concorrentes de sucesso desse ramo e o que o cliente deles sente ao entrar.',
    `Referências sorteadas só como inspiração, não copie: ${samples.map((p) => `${p[0]} (${p.slice(1).join(' ')})`).join('; ')}.`,
    'type (títulos): playfair, cormorant, fraunces, dmserif e lora são serifadas; grotesk, sora, syne, outfit e inter são modernas; archivo e bebas são de impacto; adventor é geométrica.',
    ...['header', 'hero', 'buttons', 'cards', 'corners', 'motif'].map((k) => `${k}: ${OPTIONS[k].join(', ')}.`),
    `Cada seção também recebe tone (${TONES.join(', ')}) e layout conforme o type: ${Object.keys(LAYOUTS).map((k) => `${k}: ${LAYOUTS[k].join('|')}`).join('; ')}. Alterne tones e varie os layouts e a ordem das seções conforme o negócio.`,
  ].join('\n');
}

module.exports = {
  STYLES, OPTIONS, TONES, LAYOUTS, PALETTES,
  contrast, mix, buildColors, buildPalette, requestedColor, seeded, sanitizeDesign, arrangeSections, designPrompt,
};
