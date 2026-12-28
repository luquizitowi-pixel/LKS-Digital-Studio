/**
 * Regras dos sites criados no LKS Estúdio, usadas pelo navegador e pelo servidor:
 * opções visuais, paletas, estilos prontos, contraste e validação do projeto.
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.LKS.projeto = make();
})(typeof window === 'undefined' ? this : window, function () {
  'use strict';

  /* Grupo -> [nome na tela, { opção: nome na tela }]. Cada opção existe em css/site.css. */
  const GROUPS = {
    type: ['Letras', { playfair: 'Clássica', cormorant: 'Fina e nobre', fraunces: 'Artesanal', dmserif: 'Revista', lora: 'Livro', grotesk: 'Técnica', sora: 'Digital', syne: 'Autoral', outfit: 'Moderna', archivo: 'Impacto', bebas: 'Cartaz', adventor: 'Geométrica', inter: 'Leve' }],
    hero: ['Abertura', { centered: 'Centralizada', split: 'Texto e foto', editorial: 'Revista', poster: 'Cartaz colorido', framed: 'Moldura', overlap: 'Cartão sobre foto', full: 'Foto inteira', mosaic: 'Mosaico de fotos' }],
    header: ['Menu', { left: 'Simples', center: 'Centralizado', bar: 'Barra colorida', floating: 'Flutuante', pills: 'Em cápsulas', minimal: 'Escondido' }],
    buttons: ['Botões', { pill: 'Arredondado', soft: 'Suave', square: 'Reto', cut: 'Chanfrado', outline: 'Contorno', underline: 'Sublinhado', gradient: 'Degradê', shadow: 'Sombra forte' }],
    cards: ['Cartões', { flat: 'Lisos', bordered: 'Com borda', elevated: 'Com sombra', glass: 'Vidro', gradient: 'Degradê', line: 'Linha no topo', ink: 'Cor cheia', tint: 'Tom da marca' }],
    corners: ['Cantos', { sharp: 'Retos', soft: 'Suaves', round: 'Redondos' }],
    images: ['Fotos', { natural: 'Naturais', framed: 'Com moldura', arch: 'Em arco', mono: 'Preto e branco', tinted: 'Com a cor da marca' }],
    backdrop: ['Fundo', { plain: 'Liso', glow: 'Luz suave', mesh: 'Degradê', dotted: 'Pontos', striped: 'Linhas' }],
    motif: ['Desenhos', { orbs: 'Esferas', grid: 'Grade', waves: 'Ondas', rings: 'Anéis', leaves: 'Folhas', diagonals: 'Diagonais', dots: 'Pontos', facets: 'Facetas', blocks: 'Blocos', arcs: 'Arcos', lines: 'Linhas' }],
    footer: ['Rodapé', { simple: 'Simples', columns: 'Colunas', band: 'Faixa colorida' }],
    motion: ['Animação', { rise: 'Subir', soft: 'Aparecer', zoom: 'Aproximar', slide: 'Deslizar', still: 'Sem animação' }],
    space: ['Espaço', { compact: 'Compacto', regular: 'Normal', airy: 'Amplo' }],
    divider: ['Divisa entre as seções', { straight: 'Reta', wave: 'Onda', curve: 'Curva', slant: 'Diagonal', zigzag: 'Zigue-zague' }],
    align: ['Títulos das seções', { left: 'À esquerda', center: 'No centro' }],
    size: ['Tamanho das letras', { small: 'Títulos discretos', regular: 'Normal', large: 'Letras grandes' }],
  };
  const OPTIONS = {};
  Object.keys(GROUPS).forEach((k) => { OPTIONS[k] = Object.keys(GROUPS[k][1]); });
  /* Sites criados antes destas opções existirem continuam iguais. */
  const OLD = { images: 'natural', backdrop: 'plain', footer: 'simple', motion: 'rise', space: 'regular', divider: 'straight', align: 'left', size: 'regular' };

  const TONES = ['base', 'surface', 'primary', 'gradient'];
  const TONE_NAMES = { base: 'Fundo do site', surface: 'Tom suave', primary: 'Cor principal', gradient: 'Degradê' };
  const LAYOUTS = {
    about: ['split', 'centered', 'statement', 'panel'],
    features: ['grid', 'numbered', 'rows', 'panel'],
    steps: ['timeline', 'grid', 'rows'],
    catalog: ['grid', 'showcase', 'rows', 'carousel'],
    store: ['grid', 'rows'],
    gallery: ['mosaic', 'strip', 'grid'],
    prices: ['table', 'cards'],
    testimonials: ['grid', 'large'],
    team: ['grid', 'rows'],
    video: ['centered', 'split'],
    place: ['panel', 'split', 'centered'],
    faq: ['split', 'grid'],
    form: ['split', 'card'],
    contact: ['split', 'card', 'centered'],
    cta: ['band', 'card', 'split'],
    chart: ['bars', 'columns', 'line', 'ring', 'numbers', 'compare'],
  };
  const LAYOUT_NAMES = { split: 'Duas colunas', centered: 'Centralizado', statement: 'Frase grande', panel: 'Com foto ao lado', grid: 'Grade', numbered: 'Numerado', rows: 'Lista', timeline: 'Linha do tempo', showcase: 'Destaque no primeiro', carousel: 'Carrossel', mosaic: 'Mosaico', strip: 'Faixa', table: 'Tabela', bars: 'Barras', columns: 'Colunas', line: 'Linha', ring: 'Circular', numbers: 'Números em destaque', compare: 'Antes e depois', cards: 'Cartões', large: 'Um por linha', card: 'Cartão', band: 'Faixa' };
  /* tipo -> [nome, título inicial, texto inicial] das seções que o cliente pode incluir */
  const SECTIONS = {
    hero: ['Abertura'],
    about: ['Sobre', 'Sobre nós', 'Conte aqui a história do seu negócio.'],
    features: ['Destaques e serviços', 'Nossos serviços', 'Veja o que fazemos.'],
    steps: ['Como funciona', 'Como funciona', 'Do primeiro contato à entrega.'],
    catalog: ['Catálogo', 'Catálogo', 'Conheça nossos produtos.'],
    store: ['Loja com sacola', 'Nossa loja', 'Escolha os produtos e faça o pedido por aqui.'],
    gallery: ['Galeria', 'Galeria', 'Veja nosso trabalho em fotos.'],
    prices: ['Tabela de preços', 'Preços', 'Confira os valores.'],
    testimonials: ['Depoimentos', 'O que dizem nossos clientes', 'Opiniões de quem já conhece.'],
    team: ['Equipe', 'Nossa equipe', 'Conheça quem vai atender você.'],
    chart: ['Gráficos e números', 'Resultados', 'Números que mostram o nosso trabalho.'],
    video: ['Vídeo', 'Veja em vídeo', 'Assista e conheça melhor o nosso trabalho.'],
    place: ['Como chegar', 'Onde estamos', 'Venha nos visitar.'],
    faq: ['Perguntas frequentes', 'Dúvidas frequentes', 'Respostas para o que mais perguntam.'],
    form: ['Formulário', 'Fale com a gente', 'Preencha e envie. A mensagem chega direto para nós.'],
    contact: ['Contato', 'Contato', 'Fale com a gente por um destes canais.'],
    cta: ['Chamada final', 'Vamos conversar?', 'Entre em contato e tire suas dúvidas.'],
  };
  const POINTS = 12;
  const FIELDS = ['Nome', 'Telefone', 'E-mail', 'Data desejada', 'Assunto', 'Mensagem'];
  const MAX = { sections: 16, items: 12, pages: 6, css: 20000 };

  /* Paletas: principal, secundária, destaque, fundo, superfície. Nenhuma é padrão. */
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
    ['jade com pérola', '#1c6b57', '#4fa58c', '#d98f5c', '#fbfaf6', '#e9f0ea'],
    ['noite com prata', '#aab6c8', '#5e6f8c', '#e8edf5', '#0b1020', '#151c30'],
    ['ametista com ouro', '#4b2a7b', '#7d55b8', '#d2a64a', '#faf7fd', '#ece4f6'],
    ['rubi com marfim', '#8f1231', '#c23a55', '#b98a3e', '#fdf9f2', '#f4e8dc'],
    ['safira com gelo', '#123a8c', '#3f74d6', '#e58a3c', '#f7fafe', '#e4edfa'],
    ['cobre com carvão', '#c9793f', '#8f4f28', '#f1d3b0', '#131110', '#211d1a'],
    ['lima com azul-noite', '#b8e34a', '#58b98a', '#ffffff', '#0b1526', '#15233b'],
    ['tangerina com lilás', '#e0641f', '#f6a15c', '#7a63c9', '#fffaf6', '#fbeadd'],
    ['grafite com rosa', '#2f3239', '#646a76', '#e2557f', '#fafafb', '#ebecef'],
    ['pinho com vermelho', '#1d4d3a', '#4c8a6d', '#c5372c', '#faf8f2', '#e8ece1'],
    ['céu com girassol', '#1d6fb8', '#63aee8', '#f3b61f', '#fcfeff', '#e5f2fc'],
    ['cacau com framboesa', '#5a3324', '#8f5b43', '#d1386a', '#fdf8f3', '#f3e5da'],
    ['ônix com esmeralda', '#19b27b', '#0c7a58', '#d8f5e8', '#070b0a', '#111a17'],
    ['nude com ameixa', '#8a5a5f', '#c39a94', '#4d2b4f', '#fdf9f6', '#f3e7e0'],
    ['aço com laranja', '#2b4257', '#5d7f9b', '#f07d1a', '#f6f8f9', '#e2e9ee'],
    ['preto e branco', '#111111', '#4a4a4a', '#2b2b2b', '#ffffff', '#f1f1f1'],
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

  const asPalette = ([name, primary, secondary, accent, background, surface]) => ({ name, primary, secondary, accent, background, surface });
  const PALETTE = ['primary', 'secondary', 'accent', 'background', 'surface'];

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
      /* barras e linhas dos gráficos: visíveis nos dois fundos claros ou escuros do site */
      chart: [p.primary, p.accent, p.secondary].find((c) => [p.background, p.surface].every((b) => contrast(c, b) >= 3)) || readable(p.primary, [p.background, p.surface], 3),
    };
  }

  function hash(value) {
    let h = 2166136261;
    for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
    return h >>> 0;
  }


  /* Estilos prontos: mudam cores, letras, formas e composição de uma vez. O texto do cliente fica. */
  const CUTS = { atelier: 'curve', tropical: 'wave', foco: 'slant', ringue: 'zigzag', serenidade: 'curve', recreio: 'wave', patinhas: 'wave', jardim: 'curve', horizonte: 'wave', orbita: 'curve', circuito: 'slant', lancamento: 'curve', manifesto: 'zigzag' };
  const CENTERED = ['atelier', 'bistro', 'joia', 'jardim', 'recreio', 'orbita', 'lancamento'];
  const LOOKS = [
    /* chave, nome, paleta, estilo, letras, abertura, menu, botões, cartões, cantos, desenho, rodapé, fundo, fotos, animação, espaço, tons, ramos */
    ['forno', 'Forno a lenha', 'café com creme', 'organic', 'fraunces', 'overlap', 'left', 'pill', 'flat', 'round', 'leaves', 'columns', 'plain', 'natural', 'rise', 'regular', 'base surface primary', 'padaria cafeteria restaurante confeitaria'],
    ['atelier', 'Ateliê de doces', 'rosé com verde-sálvia', 'boutique', 'cormorant', 'mosaic', 'center', 'outline', 'tint', 'round', 'arcs', 'simple', 'glow', 'arch', 'soft', 'airy', 'base surface', 'confeitaria eventos beleza'],
    ['bistro', 'Bistrô', 'vinho com dourado', 'editorial', 'playfair', 'full', 'center', 'square', 'line', 'sharp', 'lines', 'columns', 'plain', 'natural', 'soft', 'airy', 'base surface primary', 'restaurante cafeteria'],
    ['brasa', 'Brasa', 'cobre com carvão', 'cinematic', 'bebas', 'full', 'left', 'square', 'ink', 'sharp', 'diagonals', 'band', 'glow', 'natural', 'zoom', 'regular', 'base surface gradient', 'hamburgueria barbearia restaurante'],
    ['tropical', 'Tropical', 'tangerina com lilás', 'bold', 'archivo', 'poster', 'pills', 'shadow', 'gradient', 'round', 'waves', 'band', 'plain', 'natural', 'slide', 'regular', 'base gradient surface', 'sorveteria hamburgueria infantil'],
    ['foco', 'Foco total', 'lima com azul-noite', 'futuristic', 'archivo', 'full', 'floating', 'cut', 'ink', 'soft', 'diagonals', 'band', 'striped', 'mono', 'slide', 'compact', 'base surface primary', 'academia automotivo'],
    ['ringue', 'Ringue', 'vermelho intenso com preto', 'cinematic', 'bebas', 'poster', 'bar', 'square', 'bordered', 'sharp', 'diagonals', 'columns', 'striped', 'tinted', 'slide', 'compact', 'base surface gradient', 'academia automotivo'],
    ['navalha', 'Navalha', 'noite com prata', 'classic', 'dmserif', 'split', 'left', 'outline', 'bordered', 'sharp', 'lines', 'columns', 'plain', 'mono', 'soft', 'regular', 'base surface', 'barbearia joalheria automotivo'],
    ['vitrine', 'Vitrine', 'preto e branco', 'ecommerce', 'outfit', 'mosaic', 'left', 'square', 'flat', 'sharp', 'blocks', 'columns', 'plain', 'natural', 'rise', 'regular', 'base surface', 'moda joalheria tecnologia'],
    ['passarela', 'Passarela', 'grafite com rosa', 'creative', 'syne', 'editorial', 'minimal', 'underline', 'line', 'sharp', 'arcs', 'simple', 'plain', 'framed', 'zoom', 'airy', 'base surface primary', 'moda beleza'],
    ['joia', 'Joia', 'preto com dourado', 'luxury', 'cormorant', 'framed', 'center', 'outline', 'line', 'sharp', 'rings', 'simple', 'glow', 'natural', 'soft', 'airy', 'base surface', 'joalheria moda beleza'],
    ['serenidade', 'Serenidade', 'jade com pérola', 'minimalist', 'outfit', 'split', 'left', 'pill', 'tint', 'round', 'waves', 'columns', 'glow', 'arch', 'soft', 'airy', 'base surface', 'saude beleza'],
    ['clinica', 'Clínica', 'céu com girassol', 'corporate', 'sora', 'split', 'left', 'soft', 'elevated', 'soft', 'arcs', 'columns', 'plain', 'natural', 'rise', 'regular', 'base surface primary', 'saude pet infantil'],
    ['tribuna', 'Tribuna', 'azul-marinho com dourado', 'classic', 'lora', 'overlap', 'bar', 'square', 'bordered', 'sharp', 'lines', 'columns', 'plain', 'natural', 'soft', 'regular', 'base surface primary', 'juridico imoveis'],
    ['alicerce', 'Alicerce', 'aço com laranja', 'corporate', 'grotesk', 'full', 'left', 'square', 'ink', 'sharp', 'grid', 'columns', 'dotted', 'natural', 'rise', 'regular', 'base primary surface', 'imoveis automotivo'],
    ['galeria', 'Galeria de arte', 'tinta com papel', 'editorial', 'dmserif', 'editorial', 'minimal', 'underline', 'line', 'sharp', 'blocks', 'simple', 'plain', 'framed', 'soft', 'airy', 'base surface', 'imoveis moda eventos'],
    ['recreio', 'Recreio', 'céu com girassol', 'startup', 'outfit', 'mosaic', 'pills', 'shadow', 'gradient', 'round', 'dots', 'band', 'dotted', 'natural', 'zoom', 'regular', 'base surface gradient', 'infantil pet sorveteria'],
    ['patinhas', 'Patinhas', 'turquesa com coral', 'bold', 'outfit', 'overlap', 'pills', 'pill', 'tint', 'round', 'dots', 'band', 'plain', 'natural', 'rise', 'regular', 'base surface primary', 'pet infantil'],
    ['jardim', 'Jardim', 'verde-sálvia com branco', 'organic', 'cormorant', 'split', 'center', 'pill', 'flat', 'round', 'leaves', 'simple', 'mesh', 'arch', 'soft', 'airy', 'base surface', 'eventos agro beleza saude'],
    ['roca', 'Roça', 'verde-oliva natural', 'organic', 'lora', 'full', 'left', 'soft', 'elevated', 'soft', 'leaves', 'columns', 'plain', 'natural', 'rise', 'regular', 'base surface primary', 'agro turismo padaria'],
    ['horizonte', 'Horizonte', 'areia com mar', 'cinematic', 'syne', 'full', 'floating', 'pill', 'elevated', 'round', 'waves', 'columns', 'glow', 'natural', 'zoom', 'airy', 'base surface gradient', 'turismo imoveis'],
    ['orbita', 'Órbita', 'aurora verde e violeta', 'glass', 'sora', 'centered', 'floating', 'gradient', 'glass', 'round', 'orbs', 'simple', 'mesh', 'natural', 'rise', 'regular', 'base surface gradient', 'tecnologia'],
    ['circuito', 'Circuito', 'azul elétrico com preto', 'futuristic', 'grotesk', 'split', 'floating', 'cut', 'glass', 'soft', 'grid', 'columns', 'dotted', 'tinted', 'slide', 'regular', 'base surface', 'tecnologia automotivo'],
    ['lancamento', 'Lançamento', 'índigo com lima', 'startup', 'outfit', 'centered', 'pills', 'gradient', 'elevated', 'round', 'dots', 'columns', 'glow', 'natural', 'rise', 'regular', 'base surface primary', 'tecnologia infantil juridico'],
    ['manifesto', 'Manifesto', 'concreto com amarelo-ácido', 'creative', 'archivo', 'poster', 'minimal', 'shadow', 'bordered', 'sharp', 'blocks', 'band', 'striped', 'mono', 'slide', 'compact', 'base primary surface', 'moda tecnologia'],
    ['essencial', 'Essencial', 'branco com cinza metálico', 'minimalist', 'inter', 'centered', 'left', 'soft', 'flat', 'soft', 'rings', 'simple', 'plain', 'natural', 'soft', 'airy', 'base surface', 'juridico saude tecnologia'],
  ].map((l) => {
    const design = { style: l[3], divider: CUTS[l[0]] || 'straight', align: CENTERED.includes(l[0]) ? 'center' : 'left', size: 'regular' };
    ['type', 'hero', 'header', 'buttons', 'cards', 'corners', 'motif', 'footer', 'backdrop', 'images', 'motion', 'space'].forEach((k, i) => { design[k] = l[4 + i]; });
    return { key: l[0], name: l[1], palette: PALETTES.find((p) => p[0] === l[2]), design, tones: l[16].split(' '), segments: l[17].split(' ') };
  });


  /* Modelos no estilo de catálogo impresso e portfólio: capa própria com fotos (js/site-modelos.js e css/site.css), cores próprias e páginas numeradas.
     Os três acabamentos (clássico, especial e premium) são só uma forma de organizar o catálogo: nenhum modelo é cobrado. */
  const TIERS = ['classico', 'especial', 'premium'];
  const MODELS = [
    /* chave, nome, acabamento, cores (as cinco), capa, páginas (a: blocos fortes, b: portfólio, c: elegante), estilo, letras, menu, botões, cartões, cantos, rodapé, movimento, espaço, tons, ramos, frase */
    ['rubro', 'Rubro', 0, '#b8142a #17171a #d7263d #ffffff #f2f2f3', 'corte', 'a', 'corporate', 'outfit', 'left', 'square', 'flat', 'sharp', 'band', 'slide', 'regular', 'base surface primary', 'automotivo academia', 'Cortes diagonais em vermelho e preto sobre a foto'],
    ['folio', 'Fólio', 0, '#151515 #3a3a3a #ffc60b #ffffff #f4f4f1', 'bloco', 'b', 'minimalist', 'outfit', 'left', 'square', 'flat', 'sharp', 'columns', 'rise', 'regular', 'base surface', 'eventos moda', 'Portfólio com bloco amarelo, cantoneiras e páginas numeradas'],
    ['colecao', 'Coleção', 0, '#191919 #4a4a4a #b8733a #ffffff #f5f2ee', 'trio', 'c', 'editorial', 'playfair', 'center', 'square', 'line', 'sharp', 'columns', 'soft', 'regular', 'base surface', 'imoveis', 'Três fotos atravessam a divisa entre o preto e o branco'],
    ['colmeia', 'Colmeia', 0, '#14304f #0c1c30 #f08a24 #ffffff #edf2f7', 'hexa', 'a', 'corporate', 'sora', 'left', 'soft', 'elevated', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'imoveis tecnologia', 'Hexágonos azul-marinho e laranja, com cara de engenharia'],
    ['arcada', 'Arcada', 0, '#8a4b3c #5b2f28 #d9a28b #fffaf5 #f6e8de', 'arco', 'c', 'minimalist', 'fraunces', 'center', 'pill', 'tint', 'round', 'simple', 'soft', 'airy', 'base surface', 'beleza', 'Arcos e cápsulas em terracota e creme'],
    ['compasso', 'Compasso', 0, '#16181d #2b2f38 #ff5a1f #ffffff #f1f1f2', 'paralelo', 'a', 'corporate', 'archivo', 'left', 'cut', 'ink', 'sharp', 'band', 'slide', 'compact', 'base primary surface', 'academia', 'Fotos inclinadas em movimento, preto e laranja'],
    ['orbe', 'Orbe', 0, '#0f6b78 #0a4450 #ff8a73 #ffffff #e9f4f4', 'curva', 'a', 'minimalist', 'outfit', 'left', 'pill', 'elevated', 'round', 'columns', 'soft', 'airy', 'base surface', 'saude', 'Curvas grandes e foto redonda, limpo e tranquilo'],
    ['lombada', 'Lombada', 0, '#121317 #2d3038 #ff6b1a #ffffff #f3f3f4', 'vertical', 'b', 'minimalist', 'grotesk', 'left', 'square', 'bordered', 'sharp', 'band', 'slide', 'regular', 'base surface primary', 'tecnologia', 'Nome em pé na faixa preta, como lombada de livro'],
    ['mostruario', 'Mostruário', 0, '#23252b #494d57 #f2c12e #ffffff #f3f3f0', 'grade', 'a', 'ecommerce', 'outfit', 'bar', 'square', 'bordered', 'sharp', 'columns', 'zoom', 'regular', 'base surface', 'moda', 'Grade de produtos em grafite e amarelo'],
    ['balcao', 'Balcão', 0, '#2e2a27 #6b4a33 #c98a3c #fffdf9 #f3ece2', 'mesa', 'c', 'minimalist', 'dmserif', 'left', 'soft', 'elevated', 'soft', 'columns', 'soft', 'regular', 'base surface primary', 'cafeteria restaurante', 'Bloco café com foto larga, como capa de revista'],
    ['cardapio', 'Cardápio', 0, '#7c1c22 #1d1514 #e0a23a #fffaf3 #f6eadb', 'faixa', 'a', 'corporate', 'bebas', 'left', 'square', 'flat', 'sharp', 'band', 'rise', 'regular', 'base surface primary', 'hamburgueria restaurante', 'Faixas cor de vinho e mostarda em volta da foto'],
    ['bolhas', 'Círculos', 0, '#432a4a #7a4560 #cf9550 #ffffff #f6f1f4', 'circulos', 'b', 'minimalist', 'outfit', 'pills', 'pill', 'tint', 'round', 'band', 'zoom', 'regular', 'base surface primary', 'eventos infantil sorveteria', 'Fotos redondas em ameixa e mel, leves e elegantes'],
    ['quintal', 'Quintal', 0, '#1f4d36 #3b7a57 #8ccf6d #ffffff #eff6ec', 'bloco b', 'b', 'minimalist', 'sora', 'left', 'soft', 'flat', 'soft', 'columns', 'rise', 'regular', 'base surface primary', 'pet agro', 'Portfólio verde, com foto sobre bloco de cor'],
    ['parecer', 'Parecer', 0, '#1b2a4a #0f1a30 #b98a3e #ffffff #eff1f6', 'corte b', 'c', 'minimalist', 'lora', 'bar', 'square', 'bordered', 'sharp', 'columns', 'soft', 'regular', 'base surface', 'juridico', 'Corte diagonal azul-marinho com fio dourado'],
    ['fermento', 'Fermento', 0, '#5a3420 #8a5a34 #e3a24a #fffaf2 #f7ead6', 'arco b', 'c', 'minimalist', 'fraunces', 'left', 'pill', 'elevated', 'round', 'columns', 'rise', 'regular', 'base surface primary', 'padaria confeitaria', 'Fotos em arco, tons de pão e trigo'],

    ['mostarda', 'Mostarda', 1, '#1c1a18 #4a3a26 #c9801d #ffffff #f7f1e6', 'vertical b', 'c', 'editorial', 'playfair', 'left', 'square', 'flat', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'imoveis moda', 'Catálogo de móveis: mostarda queimada, preto e serifa'],
    ['litoral', 'Litoral', 1, '#0e4a5c #072c3a #e8b27a #fdfcf9 #ecf3f3', 'curva b', 'c', 'minimalist', 'dmserif', 'floating', 'pill', 'elevated', 'round', 'columns', 'soft', 'airy', 'base surface primary', 'turismo', 'Azul profundo e areia, com a foto em grande curva'],
    ['atelie', 'Ateliê de papel', 1, '#5b6652 #8f7a66 #c98f7c #fbf8f3 #efe8dd', 'grade b', 'c', 'editorial', 'cormorant', 'center', 'outline', 'line', 'soft', 'simple', 'soft', 'airy', 'base surface', 'moda confeitaria beleza eventos', 'Mosaico em sálvia, barro e rosa queimado'],
    ['laminas', 'Lâminas', 1, '#12343b #0a1f24 #c77b43 #ffffff #edf1f0', 'janela', 'a', 'corporate', 'sora', 'left', 'square', 'elevated', 'sharp', 'columns', 'rise', 'airy', 'base surface primary', 'imoveis tecnologia', 'Uma só foto cortada em lâminas, petróleo e cobre'],

    ['relojoaria', 'Relojoaria', 2, '#0e0e10 #2a2621 #c6a15b #121214 #1b1a1c', 'noite', 'c', 'editorial', 'cormorant', 'center', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface', 'joalheria barbearia', 'Preto profundo, fio de ouro e foto em tela cheia'],
    ['casanobre', 'Casa Nobre', 2, '#14332b #0b1f1a #b8935a #fbf9f4 #efeae0', 'trio b', 'c', 'editorial', 'playfair', 'center', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'restaurante eventos cafeteria', 'Verde-garrafa e latão, três fotos em alturas diferentes'],
    ['revista', 'Revista', 2, '#5e1224 #2a0b13 #c79a6b #fffdfa #f5ece6', 'livro', 'c', 'editorial', 'dmserif', 'left', 'square', 'elevated', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'moda beleza joalheria', 'Uma revista aberta, com páginas em profundidade'],
    ['cobre', 'Concreto e cobre', 2, '#24272b #3c4046 #b4693c #f7f6f4 #e7e5e1', 'livro b', 'a', 'corporate', 'grotesk', 'left', 'square', 'elevated', 'sharp', 'columns', 'rise', 'airy', 'base surface primary', 'imoveis juridico tecnologia automotivo', 'Pilha de catálogos em grafite e cobre'],

    /* Linha executiva */
    ['vertice', 'Vértice', 0, '#1d3557 #0f1e33 #d98324 #ffffff #eef2f6', 'diagonal', 'a', 'corporate', 'sora', 'left', 'square', 'elevated', 'sharp', 'columns', 'slide', 'regular', 'base surface primary', 'imoveis tecnologia', 'Corte reto e dois filetes paralelos, azul e âmbar'],
    ['carbono', 'Carbono', 0, '#1a1c20 #33373e #c8102e #ffffff #f1f1f2', 'diagonal b', 'a', 'corporate', 'archivo', 'left', 'cut', 'ink', 'sharp', 'band', 'slide', 'compact', 'base surface primary', 'automotivo academia', 'Grafite e vermelho em corte de alta velocidade'],
    ['memorial', 'Memorial', 0, '#2b2d31 #4a4e55 #a67c3d #ffffff #f3f2ef', 'quadro', 'c', 'minimalist', 'lora', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface', 'juridico imoveis', 'Foto com fio de bronze e margens largas'],
    ['residencial', 'Residencial', 0, '#21433f #122826 #c69c5b #ffffff #eff3f1', 'quadro b', 'c', 'corporate', 'outfit', 'left', 'square', 'elevated', 'sharp', 'columns', 'soft', 'regular', 'base surface primary', 'imoveis', 'Verde-escuro e foto de ponta a ponta, para imóveis'],
    ['colunata', 'Colunata', 0, '#34302b #57504a #b5613b #ffffff #f4f0ea', 'coluna', 'a', 'editorial', 'dmserif', 'left', 'square', 'flat', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'imoveis', 'Três fotos altas em colunas, barro e carvão'],
    ['persiana', 'Persiana', 0, '#26415e #16283b #e0a458 #ffffff #eef2f5', 'coluna b', 'a', 'corporate', 'outfit', 'left', 'soft', 'elevated', 'sharp', 'band', 'rise', 'regular', 'base surface primary', 'infantil tecnologia', 'Lâminas verticais em azul-aço e trigo'],
    ['esquadro', 'Esquadro', 0, '#183a37 #0e2422 #ef8354 #ffffff #edf3f1', 'esquadro', 'a', 'corporate', 'grotesk', 'left', 'square', 'bordered', 'sharp', 'columns', 'slide', 'regular', 'base surface primary', 'imoveis tecnologia', 'Moldura em L, precisa como desenho técnico'],
    ['gabarito', 'Gabarito', 0, '#3a3f47 #1f2328 #f2a900 #ffffff #f2f3f4', 'esquadro b', 'a', 'corporate', 'archivo', 'left', 'square', 'flat', 'sharp', 'band', 'slide', 'compact', 'base surface primary', 'imoveis automotivo', 'Grafite e amarelo de obra, em ângulos retos'],
    ['triptico', 'Tríptico', 0, '#6b2737 #3f151f #d9a05b #ffffff #f7f0ec', 'dobra', 'c', 'minimalist', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'regular', 'base surface primary', 'restaurante eventos', 'Folder de três abas aberto sobre a mesa'],
    ['prospecto', 'Prospecto', 0, '#0f4c81 #0a2f52 #f0a202 #ffffff #ecf2f8', 'dobra b', 'a', 'corporate', 'outfit', 'left', 'soft', 'elevated', 'soft', 'columns', 'rise', 'regular', 'base surface primary', 'saude juridico', 'Folder de duas abas, azul institucional'],
    ['bisel', 'Bisel', 0, '#222831 #393e46 #00a6a6 #ffffff #eef1f2', 'chanfro', 'a', 'corporate', 'sora', 'left', 'cut', 'elevated', 'sharp', 'columns', 'slide', 'regular', 'base surface primary', 'tecnologia automotivo', 'Cantos chanfrados, grafite e azul-petróleo'],
    ['facetado', 'Facetado', 0, '#7a1f2b #45121a #e3b04b #ffffff #f6efee', 'chanfro b', 'a', 'corporate', 'archivo', 'left', 'cut', 'flat', 'sharp', 'band', 'slide', 'compact', 'base surface primary', 'restaurante hamburgueria', 'Vinho e ouro velho com a foto em corte'],
    ['quadrante', 'Quadrante', 0, '#2f4858 #1b2b36 #f26419 #ffffff #eff3f5', 'setor', 'a', 'minimalist', 'outfit', 'left', 'pill', 'elevated', 'soft', 'columns', 'soft', 'regular', 'base surface primary', 'saude academia', 'Um quarto de círculo recorta a foto'],
    ['hemisferio', 'Hemisfério', 0, '#0b525b #06343a #e9b44c #ffffff #eaf3f3', 'setor b', 'a', 'corporate', 'sora', 'left', 'pill', 'elevated', 'soft', 'columns', 'soft', 'regular', 'base surface primary', 'turismo', 'Arcos amplos em azul-petróleo e areia'],
    ['vetor', 'Vetor', 0, '#1f2a44 #111827 #e4572e #ffffff #eef0f5', 'seta', 'a', 'corporate', 'archivo', 'left', 'cut', 'flat', 'sharp', 'band', 'slide', 'compact', 'base surface primary', 'automotivo tecnologia', 'A foto em forma de seta indica o caminho'],
    ['rumo', 'Rumo', 0, '#0f5132 #083321 #f4b942 #ffffff #edf4ef', 'seta b', 'a', 'corporate', 'outfit', 'left', 'square', 'elevated', 'sharp', 'columns', 'slide', 'regular', 'base surface primary', 'agro tecnologia', 'Verde firme e dourado, com direção'],
    ['prateleira', 'Prateleira', 0, '#22333b #0a1418 #c6723b #ffffff #f1efec', 'prateleira', 'a', 'ecommerce', 'outfit', 'bar', 'square', 'bordered', 'sharp', 'columns', 'zoom', 'regular', 'base surface primary', 'moda joalheria', 'Três fichas de produto, como página de catálogo'],
    ['indice', 'Índice', 0, '#40342b #251d17 #a8763e #fffdf9 #f3ede4', 'prateleira b', 'c', 'ecommerce', 'fraunces', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'regular', 'base surface', 'moda', 'Foto e legenda alternadas, como índice de revista'],
    ['tarja', 'Tarja', 0, '#14213d #0b1326 #fca311 #ffffff #eff1f5', 'tarja', 'a', 'corporate', 'outfit', 'left', 'square', 'elevated', 'sharp', 'band', 'slide', 'regular', 'base surface primary', 'juridico tecnologia', 'Bloco azul-noite com a foto larga e a menor à frente'],
    ['painel', 'Painel', 0, '#4a5759 #2b3436 #b0413e #ffffff #f1f3f2', 'tarja b', 'a', 'corporate', 'grotesk', 'left', 'square', 'elevated', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'imoveis tecnologia', 'Painel branco sobre a foto inteira'],
    ['suico', 'Suíço', 0, '#111111 #3d3d3d #e63022 #ffffff #f4f4f4', 'suico', 'b', 'minimalist', 'archivo', 'left', 'square', 'bordered', 'sharp', 'simple', 'slide', 'airy', 'base surface', 'tecnologia moda', 'Muito branco, fio fino e um ponto de vermelho'],
    ['reticula', 'Retícula', 0, '#1c2541 #3a506b #c98d26 #ffffff #f0f3f7', 'suico b', 'b', 'minimalist', 'grotesk', 'left', 'square', 'line', 'sharp', 'columns', 'rise', 'airy', 'base surface', 'tecnologia eventos', 'Duas fotos em malha exata, azul e mostarda'],
    ['degraus', 'Degraus', 0, '#274156 #162836 #d1495b #ffffff #eff2f5', 'escada', 'a', 'corporate', 'outfit', 'left', 'square', 'elevated', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'infantil juridico academia', 'Fotos em degraus que sobem da esquerda para a direita'],

    ['dossie', 'Dossiê', 1, '#2d3142 #1b1e2b #bf8b5e #ffffff #f1efec', 'escada b', 'c', 'editorial', 'playfair', 'left', 'square', 'elevated', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'imoveis eventos', 'Fotos sobrepostas como folhas de um dossiê'],
    ['passe', 'Passe-partout', 1, '#3b3a36 #22211f #b08d57 #ffffff #f5f2ec', 'moldura', 'c', 'editorial', 'cormorant', 'center', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface primary', 'eventos beleza', 'Foto montada em papel, com margem e legenda'],
    ['diptico', 'Díptico', 1, '#5c4742 #392b28 #b9815f #fffdfb #f3ebe5', 'moldura b', 'c', 'editorial', 'fraunces', 'left', 'soft', 'line', 'soft', 'columns', 'soft', 'airy', 'base surface primary', 'beleza moda', 'Duas ampliações sobre papel, em tons de pele'],
    ['encadernado', 'Encadernado', 1, '#1f3a3d #112325 #d5a253 #ffffff #eef1ee', 'capa', 'a', 'corporate', 'dmserif', 'left', 'square', 'elevated', 'sharp', 'columns', 'rise', 'airy', 'base surface primary', 'imoveis', 'O catálogo impresso em pé, com o nome da empresa'],
    ['edicao', 'Edição', 1, '#432534 #28141e #cf9d62 #ffffff #f5eff0', 'capa b', 'c', 'editorial', 'playfair', 'left', 'square', 'elevated', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'moda beleza', 'Dois volumes impressos lado a lado, ameixa e ouro'],
    ['oliva', 'Oliva', 1, '#4a5033 #2c301d #c08a3e #fffefa #f1efe3', 'coluna', 'c', 'minimalist', 'lora', 'left', 'soft', 'line', 'soft', 'columns', 'soft', 'airy', 'base surface primary', 'agro restaurante', 'Colunas altas em verde-oliva e mel'],
    ['cais', 'Cais', 1, '#23395b #14233a #c9a27e #ffffff #eef1f5', 'diagonal', 'c', 'minimalist', 'dmserif', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'turismo', 'Azul de porto e corda, em corte calmo'],
    ['hospede', 'Hóspede', 1, '#4b3b2f #2c221b #c49a5a #fffdf8 #f3ece1', 'setor b', 'c', 'editorial', 'playfair', 'left', 'pill', 'line', 'soft', 'columns', 'soft', 'airy', 'base surface primary', 'turismo', 'Madeira e dourado, acolhedor como um bom hotel'],
    ['tabua', 'Tábua', 1, '#3a2a21 #1f1611 #c2622d #fffdfa #f4ece3', 'tarja', 'a', 'corporate', 'dmserif', 'left', 'square', 'flat', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'restaurante hamburgueria', 'Carvão, madeira e brasa em blocos largos'],
    ['partitura', 'Partitura', 1, '#2a2438 #181422 #c08552 #ffffff #f1eff4', 'suico b', 'b', 'editorial', 'cormorant', 'left', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface', 'eventos infantil', 'Pautas finas e muito espaço, para arte e música'],
    ['lapidado', 'Lapidado', 1, '#28464b #162a2e #b86b4b #ffffff #edf2f1', 'chanfro', 'c', 'minimalist', 'lora', 'left', 'cut', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'joalheria moda', 'Corte de lapidação em petróleo e cobre'],
    ['arquivo', 'Arquivo', 1, '#36413e #1f2725 #b88746 #ffffff #f0f2ef', 'dobra', 'c', 'minimalist', 'lora', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'regular', 'base surface primary', 'juridico', 'Folder verde-chumbo, sóbrio e organizado'],
    ['terracota', 'Terracota', 1, '#8c3f27 #54230f #d9a35f #fffdfa #f6ebe2', 'prateleira', 'c', 'ecommerce', 'fraunces', 'left', 'soft', 'line', 'soft', 'columns', 'soft', 'regular', 'base surface primary', 'imoveis moda', 'Fichas de catálogo em barro cozido e palha'],
    ['torra', 'Torra', 1, '#3e2723 #241512 #b9834b #fffcf7 #f3eadf', 'quadro', 'c', 'editorial', 'dmserif', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'cafeteria padaria', 'Café torrado e papel cru com fio de cobre'],

    ['obsidiana', 'Obsidiana', 2, '#101113 #26282c #b99a5f #131416 #1c1e21', 'quadro', 'c', 'editorial', 'cormorant', 'left', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface', 'joalheria moda', 'Preto absoluto e fio dourado em volta da foto'],
    ['alfaiataria', 'Alfaiataria', 2, '#1b2030 #0f121c #b08a5b #fdfcfa #efece6', 'moldura b', 'c', 'editorial', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'moda barbearia', 'Azul-tinta e camelo, com fotos em papel'],
    ['garrafeira', 'Garrafeira', 2, '#2b0f16 #170709 #bd9355 #fffdfa #f3eae4', 'capa', 'c', 'editorial', 'cormorant', 'left', 'outline', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'restaurante eventos', 'Catálogo bordô em pé, com letra fina e ouro'],
    ['cobertura', 'Cobertura', 2, '#1e2a2f #10181b #c2a272 #ffffff #f0efeb', 'escada', 'c', 'editorial', 'dmserif', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'imoveis', 'Alto padrão em degraus, petróleo e areia'],
    ['penumbra', 'Balcão da noite', 2, '#141210 #2a221a #cf9446 #171411 #211c17', 'tarja', 'c', 'editorial', 'dmserif', 'left', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface', 'restaurante eventos', 'Preto quente e âmbar, para casas noturnas'],
    ['omakase', 'Omakase', 2, '#16191a #2c3233 #c8553d #17191a #202425', 'suico', 'c', 'editorial', 'cormorant', 'left', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface', 'restaurante', 'Contenção japonesa: preto, vermelho e silêncio'],
    ['timoneiro', 'Timoneiro', 2, '#0f2537 #081521 #c9a66b #ffffff #edf1f4', 'setor', 'c', 'editorial', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'turismo', 'Azul-marinho e latão em grande arco'],
    ['grandhotel', 'Grand Hotel', 2, '#3a1d1d #211010 #c39b5e #fffdf9 #f4ece3', 'moldura', 'c', 'editorial', 'cormorant', 'center', 'outline', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'turismo eventos', 'Mogno e ouro, com a elegância de um clássico'],
    ['capital', 'Capital', 2, '#16302b #0b1b18 #b59a5b #ffffff #eef1ee', 'capa b', 'c', 'corporate', 'lora', 'left', 'square', 'elevated', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'juridico tecnologia', 'Relatório anual em verde-banco e ouro velho'],
    ['exposicao', 'Galeria branca', 2, '#1f1f1f #4b4742 #a58a63 #ffffff #f6f5f2', 'coluna b', 'c', 'editorial', 'cormorant', 'center', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface', 'imoveis moda', 'Fotos altas em parede branca, como exposição'],
    ['aco', 'Aço escovado', 2, '#1b1f24 #343b44 #8fa3b5 #16191d #20252b', 'vertical b', 'a', 'corporate', 'grotesk', 'left', 'square', 'line', 'sharp', 'columns', 'slide', 'airy', 'base surface', 'tecnologia automotivo imoveis', 'Grafite e azul-gelo, frio como metal polido'],
    ['veludo', 'Veludo', 2, '#3c1430 #220a1b #c99a72 #fffcfb #f4e9ec', 'diagonal b', 'c', 'editorial', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'beleza eventos', 'Ameixa profunda e rosé em corte suave'],
    ['consultorio', 'Consultório', 2, '#1d4350 #0e272f #b99b73 #ffffff #edf3f4', 'esquadro', 'c', 'editorial', 'lora', 'left', 'square', 'line', 'soft', 'columns', 'soft', 'airy', 'base surface primary', 'saude', 'Azul-sereno e areia, medicina com hora marcada'],

    /* Linha de editora */
    ['compendio', 'Compêndio', 0, '#1f3b4d #12242f #d08c3f #ffffff #eef2f4', 'lombadas', 'c', 'editorial', 'lora', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'regular', 'base surface primary', 'infantil juridico', 'Volumes na estante, com o nome na lombada'],
    ['acervo', 'Acervo', 0, '#5c2e2e #381a1a #c99a4b #ffffff #f4eeea', 'lombadas b', 'a', 'corporate', 'dmserif', 'left', 'square', 'elevated', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'juridico infantil', 'Estante em vinho e ouro velho'],
    ['quadricula', 'Quadrícula', 0, '#1c4a5a #0f2e39 #e8a33d #ffffff #ecf2f4', 'planta', 'a', 'corporate', 'grotesk', 'left', 'square', 'bordered', 'sharp', 'columns', 'slide', 'regular', 'base surface primary', 'imoveis', 'Papel quadriculado e cotas de projeto'],
    ['cota', 'Cota', 0, '#22304a #131d30 #f07f3c #ffffff #eef1f5', 'planta b', 'a', 'corporate', 'sora', 'left', 'square', 'elevated', 'sharp', 'band', 'slide', 'regular', 'base surface primary', 'imoveis tecnologia', 'Prancheta azul com medidas em laranja'],
    ['almanaque', 'Almanaque', 0, '#2d4a3e #1a2e26 #dba545 #ffffff #eff3ef', 'xadrez', 'a', 'corporate', 'outfit', 'left', 'square', 'flat', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'agro restaurante', 'Quadros de foto e cor em verde e mel'],
    ['encaixe', 'Quadrante duplo', 0, '#283044 #181d2b #e2703a #ffffff #eff1f4', 'xadrez b', 'a', 'corporate', 'archivo', 'left', 'square', 'elevated', 'sharp', 'band', 'slide', 'compact', 'base surface primary', 'tecnologia juridico', 'Encaixe de fotos sobre azul-noite'],
    ['panorama', 'Panorama', 0, '#1d4e6b #0f2f42 #efaa3c #ffffff #ecf3f7', 'panorama', 'a', 'corporate', 'outfit', 'left', 'soft', 'elevated', 'sharp', 'columns', 'slide', 'regular', 'base surface primary', 'turismo', 'Três fotos largas em faixas deslocadas'],
    ['travessa', 'Travessa', 0, '#3d2b28 #241816 #d6793a #ffffff #f4efeb', 'panorama b', 'a', 'corporate', 'dmserif', 'left', 'square', 'flat', 'sharp', 'columns', 'slide', 'regular', 'base surface primary', 'restaurante', 'Faixas em escada, terra e laranja queimado'],
    ['marcador', 'Marcador', 0, '#263238 #151d21 #d6453d #ffffff #f0f2f3', 'marcador', 'a', 'minimalist', 'outfit', 'left', 'square', 'bordered', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'tecnologia saude', 'Foto com fita vermelha, como página marcada'],
    ['fita', 'Fita', 0, '#173f3a #0d2623 #e5a93f #ffffff #edf3f2', 'marcador b', 'a', 'corporate', 'sora', 'left', 'soft', 'elevated', 'soft', 'columns', 'soft', 'regular', 'base surface primary', 'saude', 'Verde-hospitalar com fita dourada'],
    ['fichario', 'Fichário', 0, '#2b4162 #182740 #e0a030 #ffffff #eef2f7', 'pasta', 'a', 'corporate', 'outfit', 'left', 'square', 'elevated', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'juridico tecnologia', 'Folhas saindo de uma pasta de arquivo'],
    ['expediente', 'Expediente', 0, '#3b4a3f #232d26 #cf8a3a #ffffff #f1f3ef', 'pasta b', 'a', 'corporate', 'grotesk', 'left', 'square', 'bordered', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'juridico imoveis', 'Pasta de projeto em verde-oliva e âmbar'],
    ['sobreposto', 'Sobreposição', 0, '#1a3a5f #0e233b #ee8434 #ffffff #edf2f7', 'sobreposto', 'a', 'corporate', 'archivo', 'left', 'square', 'elevated', 'sharp', 'band', 'slide', 'compact', 'base surface primary', 'automotivo academia', 'Cor transparente cruzando duas fotos'],
    ['duotom', 'Duotom', 0, '#2a2d34 #17191e #e25b3a #ffffff #f1f1f2', 'sobreposto b', 'a', 'corporate', 'sora', 'left', 'cut', 'ink', 'sharp', 'band', 'slide', 'compact', 'base surface primary', 'academia automotivo', 'Grafite e coral em camadas'],
    ['sanfona', 'Sanfona', 0, '#14505c #0a2f37 #e6a15a #ffffff #edf4f4', 'sanfona', 'c', 'minimalist', 'lora', 'left', 'soft', 'line', 'soft', 'columns', 'soft', 'regular', 'base surface primary', 'restaurante turismo', 'Folheto dobrado em quatro, petróleo e areia'],
    ['folhadupla', 'Folha dupla', 0, '#4d2f45 #2e1a29 #dba24f #ffffff #f4eff2', 'sanfona b', 'a', 'corporate', 'playfair', 'left', 'square', 'elevated', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'eventos beleza', 'Folheto que abre para os lados, ameixa e mel'],
    ['mural', 'Mural', 0, '#233d4d #132530 #fe7f2d #ffffff #eef2f4', 'mural', 'a', 'corporate', 'archivo', 'left', 'square', 'flat', 'sharp', 'band', 'slide', 'compact', 'base surface primary', 'imoveis automotivo', 'Fotos coladas borda a borda, azul e laranja'],
    ['fachada', 'Fachada', 0, '#2f3e34 #1b2620 #e3b04b #ffffff #f0f3f0', 'mural b', 'a', 'ecommerce', 'outfit', 'left', 'square', 'bordered', 'sharp', 'columns', 'zoom', 'regular', 'base surface primary', 'moda agro', 'Mural de fotos sobre verde-escuro'],
    ['cartela', 'Cartela', 0, '#38423b #202723 #c07a4a #ffffff #f1f1ed', 'cartela', 'c', 'minimalist', 'outfit', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'imoveis moda', 'Foto com amostras de cor, como mostruário'],
    ['amostras', 'Amostras', 0, '#1f4e5f #122f3a #dd9b4e #ffffff #edf2f4', 'cartela b', 'a', 'corporate', 'sora', 'left', 'square', 'elevated', 'sharp', 'columns', 'rise', 'regular', 'base surface primary', 'imoveis tecnologia', 'Coluna de materiais ao lado da foto'],
    ['remetente', 'Remetente', 0, '#24476b #142a42 #d9553f #ffffff #eff3f7', 'postal', 'c', 'minimalist', 'dmserif', 'left', 'soft', 'line', 'soft', 'columns', 'soft', 'regular', 'base surface primary', 'turismo eventos', 'Cartão-postal com selo e verso pautado'],
    ['perspectiva', 'Perspectiva', 0, '#2c3440 #191e26 #e09f3e #ffffff #f0f1f3', 'parede', 'a', 'corporate', 'grotesk', 'left', 'square', 'elevated', 'sharp', 'columns', 'slide', 'regular', 'base surface primary', 'imoveis eventos', 'Fotos em ângulo, como sala de exposição'],
    ['corredor', 'Corredor', 0, '#17324d #0c1e30 #37a3a5 #ffffff #edf3f6', 'parede b', 'a', 'corporate', 'sora', 'left', 'soft', 'elevated', 'sharp', 'columns', 'slide', 'regular', 'base surface primary', 'tecnologia saude', 'Uma parede de foto em perspectiva, azul e água'],
    ['menucasa', 'Menu da casa', 0, '#5a1f24 #351114 #d9a441 #ffffff #f6efec', 'moldura', 'c', 'minimalist', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'regular', 'base surface primary', 'restaurante cafeteria', 'Carta de restaurante em vinho e dourado'],

    ['ceramista', 'Ceramista', 1, '#4a3f38 #2d2521 #b5714a #fffefc #f2ece5', 'cartela', 'c', 'editorial', 'fraunces', 'left', 'soft', 'line', 'soft', 'columns', 'soft', 'airy', 'base surface primary', 'moda imoveis', 'Argila, areia e papel, com amostras de esmalte'],
    ['infusao', 'Infusão', 1, '#3f4a36 #262d20 #b98444 #fffefa #f0eee3', 'xadrez', 'c', 'editorial', 'lora', 'left', 'soft', 'line', 'soft', 'columns', 'soft', 'airy', 'base surface primary', 'cafeteria', 'Verde-folha e âmbar em quadros calmos'],
    ['herbario', 'Herbário', 1, '#2f4a3c #1a2c23 #bf8f4f #fdfdf9 #eceee4', 'postal b', 'c', 'editorial', 'cormorant', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'eventos agro', 'Pranchas botânicas em papel natural'],
    ['oficio', 'Ofício', 1, '#2f2a26 #1c1815 #b4743c #fffdf9 #f2ece3', 'mural', 'c', 'editorial', 'dmserif', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'imoveis moda', 'Couro, madeira e papel em mural sóbrio'],
    ['itinerario', 'Itinerário', 1, '#294b5a #162d37 #cb9a62 #ffffff #eef2f1', 'panorama', 'c', 'minimalist', 'dmserif', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'turismo', 'Horizontes em sequência, azul-serra e areia'],
    ['antiquario', 'Antiquário', 1, '#4b2e2b #2c1a18 #b98b4a #fffdf8 #f3ebe0', 'lombadas', 'c', 'editorial', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'moda infantil', 'Encadernação em couro e letras douradas'],
    ['cartavinhos', 'Carta de vinhos', 1, '#4a1626 #2b0b15 #c49a5a #fffdfb #f4ebe9', 'sanfona', 'c', 'editorial', 'cormorant', 'left', 'outline', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'restaurante eventos', 'Folheto bordô em quatro dobras'],
    ['paleta', 'Pigmento', 1, '#33475b #1d2a38 #c4795a #ffffff #f0f1f2', 'sobreposto', 'c', 'minimalist', 'lora', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'eventos beleza', 'Azul-ardósia e argila em transparência'],
    ['despensa', 'Despensa', 1, '#3d3a2a #242217 #c48a37 #fffefa #f2efe2', 'prateleira', 'c', 'ecommerce', 'lora', 'left', 'soft', 'line', 'soft', 'columns', 'soft', 'regular', 'base surface primary', 'restaurante agro', 'Fichas de produto em oliva e mel'],
    ['hidro', 'Lâmina d\'água', 1, '#1f5560 #11343b #cfa06a #ffffff #ebf3f3', 'marcador', 'c', 'minimalist', 'dmserif', 'left', 'pill', 'line', 'soft', 'columns', 'soft', 'airy', 'base surface primary', 'imoveis turismo', 'Azul-piscina profundo e areia clara'],
    ['ateneu', 'Ateneu', 1, '#22385a #122038 #c59b57 #ffffff #eff1f5', 'xadrez b', 'c', 'editorial', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'infantil juridico', 'Azul acadêmico e ouro, com fotos encaixadas'],
    ['brasao', 'Brasão', 1, '#3a2230 #22131c #bf9560 #fffdfc #f3edef', 'marcador b', 'c', 'editorial', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'eventos moda', 'Ameixa e champanhe com fita de cetim'],
    ['trilho', 'Trilho', 1, '#3b3f44 #22252a #c27a41 #ffffff #f0f0ee', 'planta', 'c', 'minimalist', 'grotesk', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'regular', 'base surface primary', 'imoveis tecnologia', 'Prancha técnica em grafite e cobre'],

    ['hangar', 'Hangar', 2, '#15202b #0a1119 #bfa06a #ffffff #eef0f2', 'parede b', 'c', 'editorial', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'turismo', 'Azul-noite e champanhe, luxo em movimento'],
    ['gabinete', 'Gabinete', 2, '#1c2620 #0e1511 #b8965a #ffffff #eff1ee', 'lombadas', 'c', 'editorial', 'cormorant', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'juridico', 'Coleção encadernada em verde-escuro e ouro'],
    ['mirante', 'Mirante', 2, '#20303a #111c23 #c4a171 #ffffff #eef0ef', 'panorama b', 'c', 'editorial', 'dmserif', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'imoveis turismo', 'Vistas largas em escada, petróleo e areia'],
    ['ourives', 'Ourives', 2, '#161312 #2b2420 #c7a060 #181514 #221d1b', 'cartela', 'c', 'editorial', 'cormorant', 'left', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface', 'joalheria', 'Bancada escura com amostras de metal'],
    ['nocturno', 'Noturno', 2, '#111417 #232a30 #c98f4e #14171b #1d2126', 'mural', 'c', 'editorial', 'dmserif', 'left', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface', 'restaurante eventos', 'Mural escuro com luz âmbar'],
    ['calacata', 'Calacata', 2, '#2a2c2f #17181a #b39264 #ffffff #f2f1ee', 'cartela b', 'c', 'editorial', 'cormorant', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'imoveis', 'Pedra clara, grafite e latão'],
    ['cruzeiro', 'Cruzeiro', 2, '#102a43 #081828 #c8a467 #ffffff #edf1f4', 'postal', 'c', 'editorial', 'playfair', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'turismo', 'Postal de viagem em azul-marinho e ouro'],
    ['diretoria', 'Diretoria', 2, '#24282f #13161b #a98b5d #ffffff #f0f0ef', 'pasta', 'c', 'corporate', 'lora', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'juridico tecnologia', 'Pasta executiva em grafite e bronze'],
    ['provafinal', 'Prova final', 2, '#17181b #2a2d33 #b98e63 #1a1b1f #24262b', 'sobreposto', 'c', 'editorial', 'playfair', 'left', 'outline', 'line', 'sharp', 'simple', 'soft', 'airy', 'base surface', 'moda barbearia', 'Alta costura em preto e camelo'],
    ['jardimreal', 'Jardim real', 2, '#22382c #12211a #c19c66 #fffefb #eef0e8', 'parede', 'c', 'editorial', 'cormorant', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'eventos turismo', 'Verde-jardim e champanhe em perspectiva'],
    ['trufa', 'Trufa', 2, '#33201a #1c110d #c08f56 #fffdfa #f2e9e1', 'sanfona b', 'c', 'editorial', 'cormorant', 'left', 'square', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'confeitaria cafeteria', 'Chocolate amargo e ouro em folheto nobre'],
    ['seda', 'Seda', 2, '#3a2a2c #211718 #c3936f #fffdfb #f4ebe6', 'xadrez', 'c', 'editorial', 'cormorant', 'left', 'outline', 'line', 'sharp', 'columns', 'soft', 'airy', 'base surface primary', 'moda beleza joalheria', 'Rosé e cacau, com quadros de foto'],
    ['arranhaceu', 'Arranha-céu', 2, '#1a222c #0d1218 #8fa9bd #161c24 #202831', 'panorama', 'a', 'corporate', 'grotesk', 'left', 'square', 'line', 'sharp', 'columns', 'slide', 'airy', 'base surface', 'imoveis tecnologia', 'Azul-aço e vidro, noite de cidade grande'],
    ['sentinela', 'Sentinela', 2, '#14181d #262d35 #c2a05c #171b21 #20262d', 'marcador', 'a', 'corporate', 'sora', 'left', 'square', 'line', 'sharp', 'columns', 'slide', 'airy', 'base surface', 'tecnologia', 'Vigilância discreta em grafite e ouro'],
  ].map((l) => {
    const design = { style: l[6], divider: 'straight', align: l[8] === 'center' && l[5] === 'c' ? 'center' : 'left', size: 'regular', hero: 'split', motif: 'blocks', backdrop: 'plain', images: 'natural' };
    ['type', 'header', 'buttons', 'cards', 'corners', 'footer', 'motion', 'space'].forEach((k, i) => { design[k] = l[7 + i]; });
    return { key: l[0], name: l[1], tier: TIERS[l[2]], about: l[17], palette: [l[1]].concat(l[3].split(' ')), cover: l[4].split(' ')[0], other: l[4].includes(' '), pages: l[5], design, tones: l[15].split(' '), segments: l[16].split(' ') };
  });
  /* Formatos de seção que combinam com cada tipo de página; os outros continuam no painel. */
  const PAGE_LAYOUTS = {
    a: { about: ['panel'], features: ['grid', 'numbered', 'panel'], steps: ['grid', 'timeline'], catalog: ['grid', 'showcase'], gallery: ['mosaic'], prices: ['cards'], testimonials: ['grid'], cta: ['band'] },
    b: { about: ['panel'], features: ['numbered', 'rows', 'panel'], steps: ['rows', 'timeline'], catalog: ['showcase', 'grid'], gallery: ['mosaic'], prices: ['table'], testimonials: ['large', 'grid'], cta: ['band'] },
    c: { about: ['panel'], features: ['rows', 'panel'], steps: ['timeline', 'rows'], catalog: ['grid'], gallery: ['strip', 'mosaic'], prices: ['table'], testimonials: ['large'], cta: ['band'] },
  };
  const findLook = (key) => LOOKS.concat(MODELS).find((l) => l.key === key);
  /** O modelo do projeto, ou undefined. */
  const modelOf = (project) => MODELS.find((m) => m.key === project.design.model);

  /* ---------- Projeto ---------- */
  const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  // eslint-disable-next-line no-control-regex
  const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max) : '');
  const list = (v, max, read) => (Array.isArray(v) ? v : []).slice(0, max).map(read);
  const PHOTO = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  /* Foto guardada na conta: "lks:" e o hash do arquivo. O endereço real é montado por quem desenha. */
  const isAsset = (v) => typeof v === 'string' && /^lks:[0-9a-f]{64}\.(?:jpg|png|webp)$/.test(v);
  const ownPhoto = (v) => (isAsset(v) || (typeof v === 'string' && v.length < 4e6 && PHOTO.test(v)) ? v : null);
  /** Cópia do projeto trocando cada foto do cliente pelo que work devolver. */
  function mapPhotos(project, work) {
    const out = copy(project), one = (v) => (v ? work(v) : v);
    out.logo = one(out.logo);
    out.icon = one(out.icon);
    out.sections.forEach((s) => { s.img = one(s.img); s.imgs = s.imgs.map(one); });
    return out;
  }
  function photos(project) {
    const all = [];
    mapPhotos(project, (v) => { all.push(v); return v; });
    return all;
  }
  function stockPhoto(v) {
    if (!isObject(v) || !/^https:\/\/images\.pexels\.com\/[^\s"'<>]+$/.test(v.src) || !/^https:\/\/www\.pexels\.com\/[^\s"'<>]+$/.test(v.link)) return null;
    return { src: v.src, link: v.link, alt: str(v.alt, 160), author: str(v.author, 80) || 'Pexels' };
  }
  const safeLink = (v) => { const s = str(v, 300); return /^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/.test(s) ? s : ''; };
  const digits = (v) => { const n = str(v, 30).replace(/\D/g, ''); const local = n.length > 11 ? n.replace(/^55/, '') : n; return /^\d{10,11}$/.test(local) ? local : ''; };

  function cleanContact(raw) {
    const c = isObject(raw) ? raw : {}, out = {};
    const put = (k, v) => { if (v) out[k] = v; };
    put('whatsapp', digits(c.whatsapp));
    put('phone', digits(c.phone));
    put('address', str(c.address, 160));
    put('hours', str(c.hours, 160));
    const insta = str(c.instagram, 60).replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '').toLowerCase();
    put('instagram', /^[\w.]{2,30}$/.test(insta) ? insta : '');
    const email = str(c.email, 120).toLowerCase();
    put('email', /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(email) ? email : '');
    /* perfil escrito como @nome, nome ou endereço completo; páginas que não são perfil ficam de fora */
    const profile = (k, host, rule) => {
      const id = k === 'facebook' && /profile\.php\?(?:.*&)?id=(\d+)/i.exec(str(c[k], 200));
      const name = id ? id[1] : str(c[k], 200).replace(host, '').replace(/^@/, '').replace(/[/?#].*$/, '');
      put(k, rule.test(name) && !/^(profile\.php|channel|user|watch|shorts|playlist|c|pages|groups|share|people|video|video\w*|www\..*)$/i.test(name) ? name.toLowerCase() : '');
    };
    profile('facebook', /^.*(?:facebook|fb)\.com\//i, /^[\w.]{3,60}$/);
    profile('tiktok', /^.*tiktok\.com\//i, /^[\w.]{2,24}$/);
    profile('youtube', /^.*youtube\.com\//i, /^[\w.-]{3,40}$/);
    return out;
  }
  /** Endereço de um vídeo do YouTube, sempre no mesmo formato. Vazio se não for um. */
  function cleanVideo(v) {
    const m = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i.exec(str(v, 300));
    return m ? `https://www.youtube.com/watch?v=${m[1]}` : '';
  }
  /** O endereço leva até a porta? Só a cidade não serve para "como chegar". */
  const exactPlace = (v) => /\d|(^|[\s,.])(r|rua|av|avenida|al|alameda|praça|pca|pça|travessa|tv|rod|rodovia|estrada|largo|viela|sítio|chácara|fazenda|quadra|km|s\/n|shopping|galeria|mercado|feira)(?=[\s,./]|$)/i.test(str(v, 200));
  /* ---------- Gráficos ----------
     Cada linha guarda o valor como a pessoa escreveu ("35%", "R$ 1,2 mil"); a medida sai dele. Sem número de verdade, nada é desenhado. */
  const SCALE = [[/^(mil|k)$/i, 1e3], [/^(mi|milh(ão|ao|ões|oes))$/i, 1e6], [/^(bi|bilh(ão|ao|ões|oes))$/i, 1e9]];
  /** "R$ 1.250,50 mil" -> { n: 1250500, unit: 'r$' }. Null sem número, ou se for negativo. */
  function measure(v) {
    const m = /^(\D*?)(\d[\d.]*(?:,\d+)?)\s*(.*)$/.exec(str(v, 40));
    if (!m || /[-−]\s*$/.test(m[1])) return null;
    const raw = m[2].replace(/\.$/, ''), n = Number((raw.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, '').replace(',', '.') : raw));
    if (!Number.isFinite(n)) return null;
    const words = m[3].split(/\s+/), scale = SCALE.find((s) => s[0].test(words[0]));
    if (scale) words.shift();
    return { n: n * (scale ? scale[1] : 1), unit: `${m[1].replace(/[+\s]/g, '')} ${words.join(' ').replace(/^\+$/, '')}`.trim().toLowerCase().replace(/([a-zà-ú]{2})s\b/g, '$1') };
  }
  /** Linhas que dá para desenhar, com a posição de cada uma no projeto. */
  const plotted = (s) => (s.points || []).map((p, at) => ({ ...p, at, m: measure(p.value), b: measure(p.before) })).filter((p) => p.m);
  /** O formato que mostra estes números sem enganar: o escolhido, ou o mais próximo que serve para eles. */
  function chartForm(s) {
    const all = plotted(s), n = all.length, long = all.some((p) => p.label.length > 12);
    let form = LAYOUTS.chart.includes(s.layout) ? s.layout : 'bars';
    if (form === 'compare' && !(n && all.every((p) => p.b && p.b.unit === p.m.unit))) form = 'bars';
    if (form === 'numbers' || n < 2 && form !== 'compare') return 'numbers';
    if (all.some((p) => p.m.unit !== all[0].m.unit)) return 'numbers'; /* reais e porcentagem não cabem na mesma régua */
    const sum = all.reduce((t, p) => t + p.m.n, 0);
    if (form === 'ring' && (n > 6 || !sum || (all[0].m.unit === '%' && Math.abs(sum - 100) > 1.5))) form = 'bars'; /* círculo só para partes de um todo */
    if (form === 'line' && (n < 3 || long)) form = 'columns';
    if (form === 'columns' && (n > 8 || long)) form = 'bars';
    return form;
  }
  function cleanSection(raw, pages) {
    if (!isObject(raw) || !Object.prototype.hasOwnProperty.call(SECTIONS, raw.type)) return null;
    const type = raw.type, s = { type, heading: str(raw.heading, 160), body: str(raw.body, 1500) };
    s.items = list(raw.items, MAX.items, (v) => str(v, 160));
    s.details = s.items.map((_, i) => str((raw.details || [])[i], 300));
    s.photo = str(raw.photo, 80) || null;
    s.photos = s.items.map((_, i) => str((raw.photos || [])[i], 80) || null);
    s.img = ownPhoto(raw.img);
    s.stock = stockPhoto(raw.stock);
    s.imgs = s.items.map((_, i) => ownPhoto((raw.imgs || [])[i]));
    s.stocks = s.items.map((_, i) => stockPhoto((raw.stocks || [])[i]));
    if (type === 'faq') s.faq = list(raw.faq, MAX.items, (v) => ({ q: str(v && v.q, 200), a: str(v && v.a, 600) })).filter((v) => v.q || v.a);
    /* na loja, são só os produtos citados na criação: os de verdade ficam no banco, em Projetos, Loja */
    if (type === 'prices' || type === 'store') s.offers = list(raw.offers, 20, (v) => ({ name: str(v && v.name, 100), price: str(v && v.price, 40), note: str(v && v.note, 200) })).filter((v) => v.name || v.price);
    if (type === 'testimonials') s.quotes = list(raw.quotes, MAX.items, (v) => ({ text: str(v && v.text, 500), name: str(v && v.name, 80) })).filter((v) => v.text);
    if (type === 'video') s.video = cleanVideo(raw.video);
    if (type === 'chart') {
      s.points = list(raw.points, POINTS, (v) => ({ label: str(v && v.label, 60), value: str(v && v.value, 40), before: str(v && v.before, 40) })).filter((v) => v.label || v.value);
      s.series = [0, 1].map((i) => str((Array.isArray(raw.series) ? raw.series : [])[i], 40) || ['Antes', 'Depois'][i]);
      s.source = str(raw.source, 160);
    }
    if (type === 'form') {
      s.fields = list(raw.fields, 8, (v) => str(v, 60)).filter(Boolean);
      if (!s.fields.length) s.fields = ['Nome', 'Telefone', 'Mensagem'];
    }
    s.tone = TONES.includes(raw.tone) ? raw.tone : 'base';
    s.layout = type === 'hero' ? 'split' : LAYOUTS[type].includes(raw.layout) ? raw.layout : LAYOUTS[type][0];
    s.page = Number.isInteger(raw.page) && raw.page > 0 && raw.page < pages ? raw.page : 0;
    if (raw.off === true) s.off = true;
    if (raw.fresh === true) s.fresh = true;
    return s;
  }
  function cleanDesign(raw) {
    if (!isObject(raw) || !isObject(raw.colors)) return null;
    const base = {};
    for (const k of PALETTE) { if (!HEX.test(raw.colors[k])) return null; base[k] = raw.colors[k].toLowerCase(); }
    if (HEX.test(raw.colors.text)) base.text = raw.colors.text.toLowerCase();
    const d = { style: /^[a-z]{2,20}$/.test(raw.style) ? raw.style : 'minimalist', label: str(raw.label, 60), concept: str(raw.concept, 220) };
    d.seed = Number.isFinite(raw.seed) ? raw.seed >>> 0 : 1;
    d.angle = Number.isFinite(raw.angle) ? Math.round(Math.abs(raw.angle)) % 361 : 135;
    d.colors = buildColors(base);
    d.dark = luminance(base.background) < 0.18;
    for (const k of Object.keys(OPTIONS)) d[k] = OPTIONS[k].includes(raw[k]) ? raw[k] : OLD[k] || OPTIONS[k][0];
    d.motifAlt = OPTIONS.motif.includes(raw.motifAlt) && raw.motifAlt !== d.motif ? raw.motifAlt : OPTIONS.motif[(OPTIONS.motif.indexOf(d.motif) + 4) % OPTIONS.motif.length];
    /* scene: a capa do modelo na abertura. Desligada, vale a abertura escolhida no painel. Projeto sem modelo não ganha campo novo. */
    if (MODELS.some((m) => m.key === raw.model)) { d.model = raw.model; d.scene = raw.scene !== false; }
    return d;
  }
  /**
   * Cópia do projeto só com campos conhecidos, dentro dos limites. Serve para projetos
   * antigos, arquivos abertos pelo cliente e respostas do servidor. Null se não for um projeto.
   */
  function clean(raw) {
    if (!isObject(raw)) return null;
    const design = cleanDesign(raw.design), title = str(raw.title, 100);
    if (!design || !title || !Array.isArray(raw.sections)) return null;
    const pages = list(raw.pages, MAX.pages, (v) => str(v, 40) || 'Página');
    const sections = list(raw.sections, MAX.sections, (s) => cleanSection(s, pages.length)).filter(Boolean);
    if (!sections.length) return null;
    const css = cleanCss(raw.css);
    const seo = isObject(raw.seo) ? raw.seo : {}, cta = isObject(raw.cta) ? raw.cta : {}, tips = isObject(raw.suggested) ? raw.suggested : {};
    return {
      title, tagline: str(raw.tagline, 240), design, sections, pages: pages.length > 1 ? pages : [], ...(css ? { css } : {}),
      contact: cleanContact(raw.contact),
      seo: { title: str(seo.title, 70), description: str(seo.description, 170) },
      cta: { label: str(cta.label, 40), link: safeLink(cta.link) },
      logo: ownPhoto(raw.logo), icon: ownPhoto(raw.icon), float: raw.float === true, note: str(raw.note, 200),
      notice: str(raw.notice, 120), noticeLink: safeLink(raw.noticeLink),
      suggested: { key: str(tips.key, 20), label: str(tips.label, 60), palettes: list(tips.palettes, 6, (p) => p).filter((p) => Array.isArray(p) && p.length === 6 && p.slice(1).every((c) => HEX.test(c))).map((p) => [str(p[0], 40)].concat(p.slice(1))) },
    };
  }
  /* ---------- CSS próprio (modo avançado) ----------
     Só regras simples, conferidas uma a uma. Nada que carregue arquivo de fora, cubra a tela ou escape do site. */
  const FUNCTIONS = /^(rgba?|hsla?|calc|clamp|min|max|var|(repeating-)?(linear|radial|conic)-gradient|(translate|scale|rotate|skew)([XYZ]|3d)?|matrix|perspective|blur|brightness|contrast|grayscale|opacity|saturate|sepia|invert|hue-rotate|drop-shadow|cubic-bezier|steps|minmax|repeat|fit-content|polygon|circle|ellipse|inset)$/i;
  function balanced(t) { const open = []; for (const c of t) { if (c === '(' || c === '[') open.push(c); if ((c === ')' && open.pop() !== '(') || (c === ']' && open.pop() !== '[')) return false; } return !open.length; }
  function pieces(t) { const out = ['']; let n = 0; for (const c of t) { if (c === '(') n++; if (c === ')') n--; if (c === ',' && !n) out.push(''); else out[out.length - 1] += c; } return out.map((x) => x.trim()); }
  function badSelector(s) {
    const bare = s.replace(/\[[\w-]+([~^$*|]?="[\w\s#:/.-]*")?\]/g, '');
    if (!bare && !s) return 'há um seletor vazio';
    if (!/^[\w\s.#>+~:()*,-]*$/.test(bare) || !balanced(s) || /^[+~]/.test(s)) return `o seletor "${s.slice(0, 60)}" não é aceito`;
    const own = /^(?::root|html|body|\.site)(?![\w-])/.exec(s);
    return own && !/^(\s*$|\s*>\s*[^\s+~>]|\s+[^\s+~>])/.test(s.slice(own[0].length)) ? `o seletor "${s.slice(0, 60)}" não é aceito` : '';
  }
  function badRule(text) {
    const m = /^([a-z-]+|--[\w-]+)\s*:\s*([\s\S]+)$/i.exec(text);
    if (!m) return `não entendi "${text.slice(0, 60)}"`;
    const name = m[1].toLowerCase(), plain = m[2].replace(/"[^"]*"|'[^']*'/g, '');
    if (/^(behavior|-moz-binding|src)$/.test(name) || /["'\\<>{}@:]/.test(plain) || /[\\<{}@]/.test(m[2]) || !balanced(plain)) return `"${text.slice(0, 60)}" não é aceito`;
    const call = (plain.match(/[\w-]*\(/g) || []).map((f) => f.slice(0, -1)).find((f) => f && !FUNCTIONS.test(f));
    if (call) return `a função ${call}() não é aceita. Para fotos, use a aba Fotos`;
    return name === 'position' && !/^(static|relative|absolute)(\s*!important)?$/i.test(m[2].trim()) ? 'position só aceita static, relative ou absolute' : '';
  }
  /** Lê o CSS e devolve { rules, error }. rules: [media, seletores, declarações]. */
  function readCss(raw) {
    let rest = String(raw || '').replace(/\/\*[\s\S]*?\*\//g, ' ').trim(), media = '';
    const rules = [], fail = (error) => ({ rules: [], error });
    if (/\/\*|\*\//.test(rest)) return fail('há um comentário sem fim');
    if ((rest.match(/"[^"]*"|'[^']*'/g) || []).some((q) => /[\n\r\f]/.test(q)) || rest.includes('\0')) return fail('um texto entre aspas precisa ficar em uma linha só');
    if (rest.length > MAX.css) return fail(`o CSS passou de ${MAX.css} letras`);
    while (rest) {
      if (media && rest[0] === '}') { media = ''; rest = rest.slice(1).trim(); continue; }
      const m = !media && /^@media\s*(\((?:min|max)-width:\s*\d{1,4}px\)(?:\s+and\s+\((?:min|max)-width:\s*\d{1,4}px\))?)\s*\{/i.exec(rest);
      if (m) { media = m[1]; rest = rest.slice(m[0].length).trim(); continue; }
      if (rest[0] === '@') return fail('o único comando com @ aceito é @media com min-width ou max-width em px');
      const r = /^([^{}]*)\{([^{}]*)\}/.exec(rest);
      if (!r) return fail(`falta abrir ou fechar uma chave perto de "${rest.slice(0, 40)}"`);
      const selectors = pieces(r[1]), lines = r[2].split(';').map((x) => x.trim()).filter(Boolean);
      const wrong = selectors.map(badSelector).concat(lines.map(badRule)).find(Boolean);
      if (wrong) return fail(wrong);
      if (lines.length) rules.push([media, selectors, lines]);
      rest = rest.slice(r[0].length).trim();
    }
    return media ? fail('falta fechar o @media com }') : { rules, error: '' };
  }
  /** O CSS do cliente preso dentro do site. scope: seletor do site, com o mesmo peso na prévia e no ar. */
  function compileCss(raw, scope) {
    return readCss(raw).rules.map(([media, selectors, lines]) => {
      const rule = `${selectors.map((s) => { const own = /^(?::root|html|body|\.site)(?![\w-])/.exec(s); return own ? scope + s.slice(own[0].length) : `${scope} ${s}`; }).join(',')}{${lines.join(';')}}`;
      return media ? `@media ${media}{${rule}}` : rule;
    }).join('\n');
  }
  function cleanCss(raw) { const t = typeof raw === 'string' ? raw.replace(/\r/g, '').trim() : ''; return t && !readCss(t).error ? t : ''; }

  /** Copia listas e objetos; textos e fotos são compartilhados, então desfazer não gasta memória com fotos. */
  function copy(v) {
    if (Array.isArray(v)) return v.map(copy);
    if (!isObject(v)) return v;
    const out = {};
    Object.keys(v).forEach((k) => { out[k] = copy(v[k]); });
    return out;
  }
  function get(project, path) { return path.reduce((o, k) => (o === undefined || o === null ? o : o[k]), project); }
  function set(project, path, value) { const last = path[path.length - 1]; get(project, path.slice(0, -1))[last] = value; }

  function applyPalette(project, colors) {
    const d = project.design;
    d.colors = buildColors(colors);
    d.dark = luminance(colors.background) < 0.18;
    d.concept = '';
  }
  function applyLook(project, key, keepColors) {
    const look = findLook(key);
    if (!look) return;
    delete project.design.model;
    delete project.design.scene;
    if (look.tier) { project.design.model = key; project.design.scene = true; }
    /* o tamanho das letras é conforto de leitura, não estilo: continua o que a pessoa escolheu */
    Object.assign(project.design, look.design, { label: look.name, size: project.design.size });
    if (project.design.motifAlt === project.design.motif) project.design.motifAlt = OPTIONS.motif[(OPTIONS.motif.indexOf(project.design.motif) + 4) % OPTIONS.motif.length];
    if (!keepColors) applyPalette(project, asPalette(look.palette));
    const random = seeded(hash(key));
    let n = look.design.hero === 'poster' || look.design.hero === 'full' ? 0 : 1;
    project.sections.forEach((s) => {
      if (s.type === 'hero') return;
      s.tone = look.tones[n++ % look.tones.length];
      if (s.type === 'chart') return; /* o formato do gráfico depende dos números, não do estilo */
      const fit = (look.pages && PAGE_LAYOUTS[look.pages][s.type]) || LAYOUTS[s.type];
      s.layout = fit[Math.floor(random() * fit.length)];
    });
  }
  function newSection(type) {
    const info = SECTIONS[type];
    return cleanSection({ type, heading: info[1], body: info[2], fresh: true }, 1);
  }
  /** Tira, muda ou inclui itens mantendo textos, detalhes e fotos alinhados. order: posições antigas, -1 para item novo. */
  function reorderItems(section, order) {
    ['items', 'details', 'photos', 'imgs', 'stocks'].forEach((k) => {
      const old = section[k] || [];
      section[k] = order.map((i) => (i < 0 || old[i] === undefined ? (k === 'items' || k === 'details' ? '' : null) : old[i]));
    });
  }
  function removePage(project, n) {
    project.pages.splice(n, 1);
    project.sections.forEach((s) => { if (s.page === n) s.page = 0; else if (s.page > n) s.page -= 1; });
    if (project.pages.length < 2) { project.pages = []; project.sections.forEach((s) => { s.page = 0; }); }
  }

  /** Aplica o que a IA mudou (já conferido pelo servidor). As posições se referem ao projeto recebido. */
  function applyChanges(project, changes) {
    const c = changes, before = project.sections.slice();
    if (c.title) project.title = c.title;
    if (c.tagline) project.tagline = c.tagline;
    if (typeof c.notice === 'string') { project.notice = c.notice; if (!c.notice) project.noticeLink = ''; }
    if (c.contact) Object.assign(project.contact, c.contact);
    if (c.palette) applyPalette(project, c.palette);
    if (c.design) Object.assign(project.design, c.design);
    (c.sections || []).forEach((change) => {
      const s = before[change.n];
      if (!s) return;
      const patch = Object.assign({}, change);
      delete patch.n;
      if (patch.items) {
        /* item que continua com o mesmo nome mantém a foto e o detalhe */
        const order = patch.items.map((name, i) => { const same = s.items.indexOf(name); return same >= 0 ? same : patch.items.length === s.items.length ? i : -1; });
        const old = s.items;
        reorderItems(s, order);
        patch.details = patch.details || patch.items.map((name, i) => (old[order[i]] === name ? s.details[i] : ''));
        if (patch.photos) patch.photos.forEach((p, i) => { if (p && p !== s.photos[i]) s.stocks[i] = null; });
        else patch.items.forEach((name, i) => { if (old[order[i]] !== name) { s.photos[i] = null; s.stocks[i] = null; } });
      }
      if (patch.photo && patch.photo !== s.photo) s.stock = null;
      Object.assign(s, patch);
    });
    let sections = Array.isArray(c.order) ? c.order.map((n) => before[n]).filter(Boolean) : before.slice();
    before.forEach((s) => { if (!sections.includes(s)) sections.push(s); });
    (c.add || []).forEach((entry) => {
      const at = sections.indexOf(before[entry.after]);
      sections.splice(at < 0 ? sections.length : at + 1, 0, entry.section);
    });
    const gone = (c.remove || []).map((n) => before[n]);
    sections = sections.filter((s) => !gone.includes(s));
    if (sections.length) project.sections = sections;
    return clean(project);
  }

  /** Ficha enxuta para a IA editar: sem fotos e sem dados que ela não precisa ver. */
  function outline(project) {
    const d = { palette: {} };
    PALETTE.forEach((k) => { d.palette[k] = project.design.colors[k]; });
    Object.keys(OPTIONS).forEach((k) => { d[k] = project.design[k]; });
    return {
      title: project.title, tagline: project.tagline, notice: project.notice, design: d, contact: project.contact,
      sections: project.sections.map((s, n) => {
        const o = { n, type: s.type, heading: s.heading, body: s.body.slice(0, 600), layout: s.layout, tone: s.tone };
        if (s.items.length) o.items = s.items;
        if (s.details.some(Boolean)) o.details = s.details;
        if (s.video) o.video = s.video;
        if (s.source) o.source = s.source;
        ['faq', 'offers', 'fields', 'points', 'series'].forEach((k) => { if (s[k] && s[k].length) o[k] = s[k]; });
        return o;
      }),
    };
  }

  const seoTitle = (p) => p.seo.title || (p.tagline && `${p.title} | ${p.tagline}`.length <= 60 ? `${p.title} | ${p.tagline}` : p.title);
  function seoDescription(p) {
    if (p.seo.description) return p.seo.description;
    const text = `${p.tagline ? `${p.tagline.replace(/[.!?]?$/, '.')} ` : ''}${p.sections[0].body}`.replace(/\s+/g, ' ').trim();
    return text.length <= 155 ? text : `${text.slice(0, 154).replace(/\s+\S*$/, '')}…`;
  }

  /** Campo que um site honesto não pede em formulário: senha, código ou dados do cartão. Site com um destes não é publicado. */
  function sensitive(field) {
    const f = String(field).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    return /\b(senha|password|cvv|cvc|token|pin)\b|codigo (de seguranca|de verificacao|do sms|do whatsapp|recebido)|(numero|validade|dados|codigo|foto|nome) (impresso )?(do|no|de) (seu )?cartao|^cartao( de (credito|debito))?$/.test(f);
  }

  /** O que falta para o site ficar pronto. tab: aba de Personalizar que resolve. must: impede algo de funcionar. */
  function review(p) {
    const tips = [], on = p.sections.filter((s) => !s.off), has = (t) => on.some((s) => s.type === t);
    const tip = (text, tab, must) => tips.push({ text, tab, must: Boolean(must) });
    if (!p.contact.whatsapp && !p.contact.phone && !p.contact.email) tip('Coloque um WhatsApp, telefone ou e-mail para o cliente conseguir falar com você.', 'contato', true);
    else if (!p.contact.whatsapp) tip('Com o WhatsApp, o botão principal abre a conversa direto.', 'contato');
    if (has('form') && !p.contact.whatsapp && !p.contact.email) tip('O formulário precisa de um WhatsApp ou e-mail para enviar as mensagens.', 'contato', true);
    if (on.some((s) => s.type === 'form' && s.fields.some(sensitive))) tip('Por segurança, o formulário não pode pedir senha nem dados de cartão. Tire esse campo para poder publicar.', 'secoes', true);
    if (has('store')) tip('Cadastre os produtos, o Pix e a entrega em Minha conta, Projetos, Loja. A seção só aparece no site com pelo menos um produto.', 'secoes', true);
    if (on.some((s) => s.type === 'chart' && !plotted(s).length)) tip('Escreva os seus números na seção Gráficos. O gráfico de exemplo não vai para o site publicado.', 'secoes', true);
    if (on.some((s) => s.type === 'video' && !s.video)) tip('Cole o link do YouTube na seção Vídeo. Sem ele, a seção não aparece no site.', 'secoes', true);
    if (has('place') && !p.contact.address) tip('A seção Como chegar precisa do seu endereço. Sem ele, ela não aparece no site.', 'contato', true);
    else if (has('place') && !exactPlace(p.contact.address)) tip('Complete o endereço com rua e número. Só com a cidade, o mapa não leva o cliente até a sua porta.', 'contato');
    [['team', 'items', 'pessoas'], ['faq', 'faq', 'perguntas'], ['prices', 'offers', 'preços'], ['testimonials', 'quotes', 'depoimentos'], ['catalog', 'items', 'itens'], ['gallery', 'items', 'fotos'], ['features', 'items', 'itens'], ['steps', 'items', 'etapas']].forEach((r) => {
      on.filter((s) => s.type === r[0] && !(s[r[1]] || []).some((v) => v) && !s.imgs.some(Boolean)).forEach((s) => tip(`A seção "${s.heading || SECTIONS[s.type][0]}" ainda não tem ${r[2]}.`, 'secoes', true));
    });
    on.filter((s) => s.fresh && SECTIONS[s.type][2] === s.body && ['about', 'steps'].includes(s.type)).forEach((s) => tip(`Escreva o texto da seção "${s.heading}".`, 'secoes', true));
    if (!on.some((s) => s.img || s.imgs.some(Boolean))) tip('Fotos reais do seu negócio passam mais confiança que fotos ilustrativas.', 'fotos');
    if (!p.contact.address && !p.contact.hours) tip('Endereço e horário ajudam quem quer visitar você.', 'contato');
    if (!has('contact') && ['whatsapp', 'phone', 'email', 'address'].some((k) => p.contact[k])) tip('Inclua a seção Contato para mostrar telefone, endereço e horário no site.', 'secoes');
    if (!has('faq')) tip('Perguntas frequentes respondem dúvidas antes do contato.', 'secoes');
    if (on[0].heading.length > 60) tip('O título da abertura está longo. Até 60 letras funciona melhor.', 'secoes');
    if (!p.logo) tip('Se você tem um logotipo, ele pode aparecer no lugar do nome.', 'contato');
    return tips;
  }

  /** O que mudou de um projeto para outro, em frases. As seções são casadas por tipo, na ordem em que aparecem. */
  function compare(before, after) {
    const out = [], same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    const say = (cond, text) => { if (cond) out.push(text); };
    const short = (v) => (v.length > 60 ? `${v.slice(0, 57)}...` : v);
    say(before.title !== after.title, `Nome do site: de "${short(before.title)}" para "${short(after.title)}"`);
    say(before.tagline !== after.tagline, 'Frase de apresentação alterada');
    say(!same(before.design.colors, after.design.colors), 'Cores alteradas');
    const model = (p) => (modelOf(p) || { name: 'nenhum' }).name;
    say(model(before) !== model(after), `Modelo: de ${model(before)} para ${model(after)}`);
    Object.keys(GROUPS).forEach((k) => {
      const [name, options] = GROUPS[k], a = before.design[k], b = after.design[k];
      say(a !== b && !(a === undefined && b === OLD[k]), `${name}: de ${options[a] || 'outro'} para ${options[b] || 'outro'}`);
    });
    const name = (s) => `"${short(s.heading || SECTIONS[s.type][0])}"`, left = before.sections.slice(), order = [];
    after.sections.forEach((s) => {
      let i = left.findIndex((o) => same(o, s));
      if (i < 0) i = left.findIndex((o) => o.type === s.type && o.heading === s.heading);
      if (i < 0) i = left.findIndex((o) => o.type === s.type && !after.sections.some((n) => same(n, o)));
      if (i < 0) { out.push(`Seção nova: ${name(s)}`); return; }
      const old = left.splice(i, 1)[0];
      order.push(before.sections.indexOf(old));
      if (same(old, s)) return;
      const parts = [], photo = (v) => [v.photo, v.photos, v.img, v.stock, v.imgs, v.stocks], text = (v) => [v.heading, v.body, v.items, v.details, v.faq, v.offers, v.quotes, v.fields, v.video];
      if (!same(text(old), text(s))) parts.push('textos');
      if (!same(photo(old), photo(s))) parts.push('fotos');
      if (old.tone !== s.tone || old.layout !== s.layout) parts.push('visual');
      if (old.page !== s.page) parts.push('página');
      if (Boolean(old.off) !== Boolean(s.off)) parts.push(s.off ? 'agora escondida' : 'agora visível');
      if (parts.length) out.push(`Seção ${name(s)}: ${parts.join(', ')}`);
    });
    left.forEach((s) => out.push(`Seção retirada: ${name(s)}`));
    say(order.some((v, i) => i && v < order[i - 1]), 'Ordem das seções alterada');
    say(!same(before.pages, after.pages), 'Páginas alteradas');
    say((before.css || '') !== (after.css || ''), 'CSS próprio alterado');
    say(!same(before.contact, after.contact), 'Dados de contato alterados');
    say(before.logo !== after.logo || before.icon !== after.icon, 'Logotipo ou ícone alterado');
    say(!same(before.seo, after.seo), 'Título ou descrição para buscas alterados');
    say(!same(before.cta, after.cta) || before.float !== after.float || before.note !== after.note || (before.notice || '') !== (after.notice || '') || (before.noticeLink || '') !== (after.noticeLink || ''), 'Botões ou avisos alterados');
    if (!out.length && !same(before, after)) out.push('Pequenos ajustes de visual');
    return out;
  }

  return {
    compare, GROUPS, OPTIONS, TONES, TONE_NAMES, LAYOUTS, LAYOUT_NAMES, SECTIONS, FIELDS, MAX, POINTS, PALETTES, LOOKS, MODELS, TIERS, findLook, modelOf, PALETTE,
    contrast, mix, luminance, buildColors, buildPalette, asPalette, seeded, hash,
    clean, readCss, compileCss, isAsset, photos, mapPhotos, cleanContact, cleanSection, cleanVideo, exactPlace, copy, get, set, applyPalette, applyLook, newSection, reorderItems, removePage, measure, plotted, chartForm, applyChanges, outline, seoTitle, seoDescription, review, sensitive,
  };
});
