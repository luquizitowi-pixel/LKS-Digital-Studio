'use strict';
/**
 * Identidade visual dos sites do LKS Builder.
 * A IA propõe conceito, cores livres e composição; aqui tudo é validado e o
 * contraste é corrigido, de modo que qualquer combinação de cores fique legível.
 * Nada do que a IA escreve vira CSS: só cores hexadecimais e nomes destas listas.
 */

const { fits } = require('./segments');
/* As mesmas regras valem no navegador (js/site-projeto.js). */
const P = require('../../js/site-projeto');
const { OPTIONS, TONES, LAYOUTS, PALETTES, buildColors, buildPalette, asPalette, contrast, mix, luminance, seeded, hash } = P;
const HEX = /^#[0-9a-f]{6}$/i;
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/* Cada estilo sugere opções compatíveis, usadas quando a IA omite ou erra um campo. */
const STYLES = {
  luxury: { label: 'Luxury Premium', type: ['playfair', 'cormorant', 'dmserif'], hero: ['full', 'framed', 'split', 'centered'], header: ['center', 'left'], buttons: ['outline', 'square'], cards: ['bordered', 'line'], corners: 'sharp', motif: ['rings', 'facets', 'arcs'], footer: ['simple', 'columns'], backdrop: ['glow', 'plain'], images: ['natural', 'framed'], motion: 'soft', space: 'airy', divider: 'straight', align: 'center', size: 'regular' },
  corporate: { label: 'Modern Corporate', type: ['outfit', 'sora', 'inter'], hero: ['split', 'overlap'], header: ['left', 'bar'], buttons: ['soft', 'square'], cards: ['elevated', 'bordered'], corners: 'soft', motif: ['grid', 'diagonals', 'blocks'], footer: ['columns'], backdrop: ['plain', 'dotted'], images: ['natural'], motion: 'rise', space: 'regular', divider: 'straight', align: 'left', size: 'regular' },
  cinematic: { label: 'Dark Cinematic', type: ['bebas', 'syne', 'archivo'], hero: ['full', 'poster', 'centered'], header: ['left', 'floating'], buttons: ['square', 'outline'], cards: ['gradient', 'glass'], corners: 'sharp', motif: ['orbs', 'diagonals', 'arcs'], footer: ['band', 'columns'], backdrop: ['glow', 'plain'], images: ['natural', 'mono'], motion: ['zoom', 'soft'], space: 'regular', divider: 'slant', align: 'left', size: 'regular' },
  minimalist: { label: 'Minimalist Elegance', type: ['inter', 'cormorant', 'outfit'], hero: ['editorial', 'centered'], header: ['left', 'center'], buttons: ['underline', 'outline'], cards: ['line', 'flat'], corners: 'sharp', motif: ['lines', 'rings', 'arcs'], footer: ['simple'], backdrop: ['plain'], images: ['natural', 'framed'], motion: 'soft', space: 'airy', divider: 'straight', align: 'left', size: 'regular' },
  futuristic: { label: 'Futuristic Technology', type: ['grotesk', 'sora', 'syne'], hero: ['centered', 'split', 'poster'], header: ['floating', 'left'], buttons: ['cut', 'pill'], cards: ['glass', 'gradient'], corners: 'soft', motif: ['grid', 'orbs', 'dots'], footer: ['columns', 'band'], backdrop: ['striped', 'dotted', 'glow'], images: ['natural', 'tinted'], motion: 'slide', space: 'regular', divider: 'slant', align: 'left', size: 'regular' },
  creative: { label: 'Creative Agency', type: ['syne', 'archivo', 'grotesk'], hero: ['editorial', 'poster', 'overlap'], header: ['minimal', 'left', 'pills'], buttons: ['pill', 'cut'], cards: ['flat', 'gradient'], corners: 'round', motif: ['blocks', 'arcs', 'waves'], footer: ['band', 'simple'], backdrop: ['plain', 'striped'], images: ['natural', 'framed'], motion: ['slide', 'zoom'], space: 'regular', divider: 'slant', align: 'left', size: 'regular' },
  editorial: { label: 'Editorial Design', type: ['fraunces', 'dmserif', 'lora'], hero: ['editorial', 'framed'], header: ['center', 'left'], buttons: ['underline', 'square'], cards: ['line', 'flat'], corners: 'sharp', motif: ['lines', 'arcs', 'blocks'], footer: ['simple', 'columns'], backdrop: ['plain'], images: ['natural', 'framed'], motion: 'soft', space: 'airy', divider: 'straight', align: 'left', size: 'regular' },
  ecommerce: { label: 'Modern E-commerce', type: ['outfit', 'adventor', 'inter'], hero: ['mosaic', 'overlap', 'split'], header: ['bar', 'left'], buttons: ['pill', 'soft'], cards: ['elevated', 'flat'], corners: 'round', motif: ['blocks', 'dots', 'arcs'], footer: ['columns'], backdrop: ['plain', 'dotted'], images: ['natural'], motion: 'rise', space: 'regular', divider: 'straight', align: 'center', size: 'regular' },
  glass: { label: 'Glassmorphism', type: ['sora', 'outfit', 'grotesk'], hero: ['centered', 'overlap'], header: ['floating'], buttons: ['pill', 'soft'], cards: ['glass'], corners: 'round', motif: ['orbs', 'waves', 'rings'], footer: ['simple', 'columns'], backdrop: ['mesh', 'glow'], images: ['natural'], motion: 'rise', space: 'regular', divider: 'curve', align: 'center', size: 'regular' },
  bold: { label: 'Bold Colorful', type: ['archivo', 'bebas', 'syne'], hero: ['poster', 'overlap'], header: ['bar', 'left'], buttons: ['shadow', 'pill', 'square'], cards: ['ink', 'flat', 'gradient'], corners: 'round', motif: ['blocks', 'waves', 'dots'], footer: ['band'], backdrop: ['plain', 'dotted'], images: ['natural'], motion: ['slide', 'zoom'], space: 'regular', divider: 'wave', align: 'left', size: 'regular' },
  organic: { label: 'Nature & Organic', type: ['fraunces', 'lora', 'dmserif'], hero: ['full', 'split', 'overlap', 'mosaic'], header: ['center', 'left'], buttons: ['pill', 'soft'], cards: ['flat', 'bordered'], corners: 'round', motif: ['leaves', 'waves', 'arcs'], footer: ['columns', 'simple'], backdrop: ['plain', 'glow', 'mesh'], images: ['natural', 'arch'], motion: 'rise', space: 'regular', divider: 'wave', align: 'left', size: 'regular' },
  classic: { label: 'Contemporary Classic', type: ['lora', 'playfair', 'adventor'], hero: ['framed', 'split'], header: ['center', 'bar'], buttons: ['square', 'outline'], cards: ['bordered', 'elevated'], corners: 'sharp', motif: ['lines', 'facets', 'rings'], footer: ['columns'], backdrop: ['plain'], images: ['natural', 'framed'], motion: 'soft', space: 'regular', divider: 'straight', align: 'center', size: 'regular' },
  boutique: { label: 'High-End Boutique', type: ['cormorant', 'dmserif', 'adventor'], hero: ['mosaic', 'editorial', 'overlap', 'framed'], header: ['center', 'floating'], buttons: ['outline', 'underline'], cards: ['flat', 'line'], corners: 'soft', motif: ['arcs', 'leaves', 'rings'], footer: ['simple', 'columns'], backdrop: ['glow', 'plain'], images: ['natural', 'arch'], motion: 'soft', space: 'airy', divider: 'curve', align: 'center', size: 'regular' },
  startup: { label: 'Vibrant Startup', type: ['outfit', 'sora', 'grotesk'], hero: ['centered', 'overlap', 'split'], header: ['floating', 'left'], buttons: ['gradient', 'pill', 'soft'], cards: ['elevated', 'gradient'], corners: 'round', motif: ['waves', 'orbs', 'dots'], footer: ['columns', 'band'], backdrop: ['mesh', 'dotted', 'glow'], images: ['natural'], motion: 'rise', space: 'regular', divider: 'curve', align: 'center', size: 'regular' },
};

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
  let previous = hero === 'poster' || hero === 'full' ? 'primary' : 'base'; // o hero poster já é um gradiente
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
    'design = {"concept":"...","style":"...","palette":{"primary":"#rrggbb","secondary":"#rrggbb","accent":"#rrggbb","background":"#rrggbb","surface":"#rrggbb","text":"#rrggbb"},"angle":0-360,"type":"...","header":"...","hero":"...","buttons":"...","cards":"...","corners":"...","motif":"...","images":"...","backdrop":"...","footer":"...","motion":"...","space":"...","divider":"...","align":"...","size":"..."}',
    'concept: uma frase de até 160 caracteres, em português, dizendo ao cliente por que essa identidade combina com o negócio dele.',
    `style: ${Object.keys(STYLES).map((k) => `${k} (${STYLES[k].label})`).join(', ')}. Os demais campos são livres: combine características de estilos diferentes quando fizer sentido.`,
    'palette: escolha QUALQUER cor hexadecimal. primary domina, secondary forma o gradiente com ela, accent destaca botões e detalhes, background é o fundo e surface um tom próximo dele para seções alternadas. Fundos claros, escuros ou coloridos são válidos quando combinam com o negócio.',
    'Se o cliente pediu uma cor, ela deve ser a primary ou dominar a composição, com uma paleta profissional ao redor. Se não pediu, escolha as cores que o público espera desse tipo de negócio: comida artesanal, saúde e infantil pedem tons claros e suaves; academia, automotivo e moda jovem aceitam preto e cores fortes.',
    segment ? `Este negócio é do ramo ${segment.label}. Cores do ramo: ${segment.guide} Só fuja disso se o cliente pedir.` : 'Antes de escolher, imagine três concorrentes de sucesso desse ramo e o que o cliente deles sente ao entrar.',
    `Referências sorteadas só como inspiração, não copie: ${samples.map((p) => `${p[0]} (${p.slice(1).join(' ')})`).join('; ')}.`,
    'type (títulos): playfair, cormorant, fraunces, dmserif e lora são serifadas; grotesk, sora, syne, outfit e inter são modernas; archivo e bebas são de impacto; adventor é geométrica.',
    ...['header', 'hero', 'buttons', 'cards', 'corners', 'motif', 'images', 'backdrop', 'footer', 'motion', 'space', 'divider', 'align', 'size'].map((k) => `${k}: ${OPTIONS[k].join(', ')}.`),
    'divider é o recorte entre as seções; align, a posição dos títulos; size: use large só quando o público for de pessoas idosas ou o cliente pedir letras grandes.',
    `Cada seção também recebe tone (${TONES.join(', ')}) e layout conforme o type: ${Object.keys(LAYOUTS).map((k) => `${k}: ${LAYOUTS[k].join('|')}`).join('; ')}. Alterne tones e varie os layouts e a ordem das seções conforme o negócio.`,
  ].join('\n');
}

module.exports = {
  STYLES, OPTIONS, TONES, LAYOUTS, PALETTES,
  contrast, mix, buildColors, buildPalette, requestedColor, seeded, sanitizeDesign, arrangeSections, designPrompt,
};
