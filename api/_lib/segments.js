'use strict';
/**
 * Ramos de negócio: cores que o público espera em cada um.
 * A IA recebe a orientação do ramo e o servidor confere o resultado: se ela fugir
 * (padaria preta e vermelha, por exemplo), entra uma paleta do próprio ramo.
 * A cor pedida pelo cliente sempre vale mais que a do ramo.
 *
 * Limites opcionais: light (fundos claros), noRed (sem vermelho forte), maxChroma
 * (intensidade máxima da cor principal), minLight (principal não pode ser escura demais),
 * hues (faixa de matiz da principal). Sem limites, claro e escuro são aceitos.
 */
const SEGMENTS = [
  { key: 'padaria', label: 'padaria', words: 'padari\\w*|panificador\\w*|paes|pao', light: true, noRed: true, maxChroma: 0.6, minLight: 0.08, hues: [15, 60],
    guide: 'branco, bege, creme, trigo e caramelo claro, com clima de pão quente e luz da manhã. Nunca fundo escuro, preto, vermelho ou cores fortes.',
    avoid: 'pret|vermelh|neon|eletric|rox|violeta|grafite|escur|vinho', styles: ['organic', 'classic', 'editorial', 'minimalist'], photo: 'fresh bread bakery',
    palettes: [['branco com bege', '#a98459', '#d8c3a5', '#c98a3c', '#ffffff', '#f7f0e6'], ['trigo com creme', '#b07d4a', '#d9b382', '#8a5a2b', '#fffaf1', '#f6ead7'],
      ['caramelo com baunilha', '#b9773a', '#e0b27a', '#6f8a5b', '#fdf6ea', '#f5e8d3'], ['trigo com verde-sálvia', '#a67c45', '#cfae7b', '#7f9a7a', '#fffdf8', '#f3ecdd']] },
  { key: 'confeitaria', label: 'confeitaria', words: 'confeitari\\w*|confeiteir\\w*|bolos?|doces|docinhos|doceri\\w*|brigadeir\\w*|cupcakes?', light: true, noRed: true, maxChroma: 0.5, minLight: 0.05,
    guide: 'tons claros e delicados: rosa-claro, creme, baunilha, lavanda, menta ou chocolate ao leite. Nunca fundo escuro nem cores agressivas.',
    avoid: 'pret|vermelh|neon|eletric|grafite|escur', styles: ['boutique', 'organic', 'editorial'], photo: 'cake pastry shop',
    palettes: [['rosé com creme', '#b76e79', '#dca6a8', '#8a6a4f', '#fff9f7', '#fbeae7'], ['lavanda com branco', '#8577c9', '#b3a7f0', '#d9829a', '#ffffff', '#f5f2ff'],
      ['chocolate ao leite com baunilha', '#94684a', '#c79a76', '#d9829a', '#fffaf3', '#f7ebdc'], ['menta com pêssego', '#5f9a86', '#a3d0c0', '#e59a7c', '#fbfefc', '#e8f5ef']] },
  { key: 'cafeteria', label: 'cafeteria', words: 'cafeteri\\w*|cafes?(?= especia|teria| gourmet)|coffee|barista', noRed: true, maxChroma: 0.6,
    guide: 'café, creme, caramelo, madeira e verde fechado. Fundo claro e quente é a primeira opção; marrom profundo também combina.',
    avoid: 'neon|eletric|rox', styles: ['organic', 'editorial', 'classic'], photo: 'coffee shop interior',
    palettes: [['café com creme', '#4b2e20', '#805339', '#d08c45', '#fbf5ea', '#f0e2cb'], ['caramelo com verde', '#8a5a2e', '#c08a52', '#4d6b52', '#fdf8ef', '#f2e6d2'], ['café escuro com caramelo', '#c89b6a', '#8f6540', '#e8cfa6', '#1a110c', '#281b14']] },
  { key: 'hamburgueria', label: 'hamburgueria e pizzaria', words: 'hamburgu\\w*|burgers?|pizzari\\w*|pizzas?|lanchonete|lanches|churrascari\\w*|fast ?food|delivery de comida',
    guide: 'cores quentes que abrem o apetite: vermelho-tomate, mostarda, laranja e creme, ou fundo escuro com brasa.',
    styles: ['bold', 'cinematic', 'ecommerce'], photo: 'burger pizza restaurant',
    palettes: [['tomate com creme', '#b3261e', '#d95f45', '#e0a526', '#fdf6ea', '#f6e7cf'], ['preto com laranja', '#e2571e', '#f59a2f', '#ffd166', '#14100d', '#221a15'], ['mostarda com carvão', '#f0ae1c', '#e2711d', '#fff1c9', '#151310', '#24201a']] },
  { key: 'sorveteria', label: 'sorveteria e açaí', words: 'sorvete\\w*|gelato|acai|milk ?shakes?|picole\\w*',
    guide: 'cores alegres e refrescantes: roxo-açaí, rosa, menta, manga e branco.',
    styles: ['bold', 'ecommerce', 'startup'], photo: 'ice cream acai bowl', light: true,
    palettes: [['açaí com manga', '#5b2a86', '#9b5fc0', '#ffb238', '#fffaf5', '#f4e9fa'], ['morango com menta', '#d9527e', '#f59ab5', '#3fb59a', '#fffafb', '#ffe9ef'], ['manga com turquesa', '#d97a06', '#ffb84d', '#0f9a95', '#fffaf0', '#ffeed1']] },
  { key: 'restaurante', label: 'restaurante', words: 'restaurantes?|bistro|marmit\\w*|gastronomi\\w*|buffet|culinari\\w*|sushi|cozinha',
    guide: 'tons de comida e aconchego: vinho, terracota, oliva, creme, cobre; escuro elegante só para jantar sofisticado.', avoid: 'neon|eletric',
    styles: ['editorial', 'classic', 'luxury', 'organic'], photo: 'restaurant dish', maxChroma: 0.72,
    palettes: [['terracota com creme', '#a8492f', '#d98a62', '#5f6f42', '#fff8f0', '#f9e6d6'], ['oliva com creme', '#5b6236', '#8a9152', '#c56b3c', '#f7f4ea', '#eae5d1'], ['vinho com dourado', '#5e1224', '#8c2440', '#cfa75a', '#faf5ef', '#efe3d6'], ['café escuro com dourado', '#c8955a', '#8d5f38', '#e6cfa3', '#14100c', '#211a14']] },
  { key: 'academia', label: 'academia', words: 'academias?|crossfit|musculacao|personal(?: trainer)?|fitness|artes marciais|jiu ?jitsu|muay ?thai|boxe|treinos?',
    guide: 'energia e contraste: preto com vermelho, com amarelo, com verde-limão, com laranja ou azul elétrico.',
    styles: ['cinematic', 'bold', 'futuristic'], photo: 'gym workout',
    palettes: [['preto com vermelho', '#d7182a', '#ff5340', '#ffd166', '#0c0a0a', '#1b1516'], ['carvão com verde-limão', '#a6e22e', '#4fbf67', '#ffffff', '#12150f', '#1e2319'], ['preto com amarelo', '#f5b700', '#ff8a00', '#f4f4f0', '#11100c', '#201e16'], ['preto com azul elétrico', '#2f7bff', '#00c2ff', '#e4ff3a', '#07090f', '#111624']] },
  { key: 'moda', label: 'loja de roupas', words: 'roupas?|moda|boutique|vestuario|streetwear|calcados|tenis|sapatos?|camisetas?|lingerie|brecho',
    guide: 'atitude de marca de moda: preto com roxo, preto com verde, preto e branco, ou neutros elegantes como areia e off-white, conforme o público.',
    styles: ['boutique', 'creative', 'cinematic', 'editorial', 'ecommerce'], photo: 'fashion clothing store',
    palettes: [['preto com roxo', '#8b3dff', '#c04bff', '#e9d8ff', '#0b0811', '#181221'], ['preto com verde', '#1fae6a', '#5fd39a', '#eafff3', '#080c0a', '#121a16'], ['tinta com papel', '#1c1c1c', '#4c4742', '#a5835a', '#f8f6f1', '#ebe6dc'], ['areia com oliva', '#6b6a4b', '#a39f78', '#b5673e', '#faf7f0', '#eee7d9']] },
  { key: 'joalheria', label: 'joalheria', words: 'joias?|joalheri\\w*|semijoias?|aliancas?|relojoari\\w*|bijuteri\\w*', noRed: true, maxChroma: 0.62,
    guide: 'dourado, champagne, vinho, esmeralda ou preto com metal nobre, com muito respiro.', avoid: 'neon|eletric|laranja',
    styles: ['luxury', 'boutique', 'classic'], photo: 'jewelry gold ring',
    palettes: [['champagne com dourado', '#8c6a2f', '#c7a765', '#3e3a35', '#fbf7ee', '#f2e8d3'], ['preto com dourado', '#d1a954', '#8f6b2a', '#f4e3b8', '#0a0907', '#17140f'], ['esmeralda com dourado', '#0b5d47', '#148f6b', '#c9a24b', '#fbfaf5', '#eaf0e8']] },
  { key: 'barbearia', label: 'barbearia', words: 'barbeari\\w*|barbeiros?|barber\\w*',
    guide: 'masculino e clássico: preto, couro, cobre, verde-garrafa ou azul-noite com detalhe metálico.',
    styles: ['cinematic', 'classic', 'luxury'], photo: 'barber shop',
    palettes: [['preto com cobre', '#c47a45', '#8a4f2a', '#e9c9a1', '#0f0c0a', '#1d1713'], ['verde-garrafa com latão', '#1f4a3a', '#3b7a62', '#c79b4b', '#f6f1e7', '#e6dcc9'], ['azul-noite com couro', '#1b2a49', '#3c5488', '#b8733a', '#f6f2ea', '#e8dfd0']] },
  { key: 'beleza', label: 'beleza e estética', words: 'salao|cabeleireir\\w*|estetica|manicure|unhas?|maquia\\w*|sobrancelh\\w*|cilios|spa|depila\\w*|cosmetic\\w*', noRed: true, maxChroma: 0.62,
    guide: 'suave e sofisticado: rosé, nude, champagne, lavanda, sálvia ou vinho delicado, quase sempre com fundo claro.', avoid: 'neon|eletric|vermelho e preto',
    styles: ['boutique', 'minimalist', 'editorial'], photo: 'beauty salon spa',
    palettes: [['rosé com sálvia', '#b76e79', '#dca6a8', '#5f7f6b', '#fff9f7', '#fbeae7'], ['nude com champagne', '#9a705c', '#cfa995', '#b8894a', '#fdf9f5', '#f5e9e0'], ['ameixa com pêssego', '#6b2f63', '#a0628f', '#f0a184', '#fdf8f7', '#f7e8ea']] },
  { key: 'pet', label: 'pet shop e veterinária', words: 'pets?|pet ?shop|veterinari\\w*|banho e tosa|cachorros?|caes|gatos?|animais',
    guide: 'alegre, limpo e amigável: turquesa, azul-céu, amarelo, laranja e verde sobre fundo claro.', light: true,
    styles: ['startup', 'bold', 'ecommerce'], photo: 'happy dog pet',
    palettes: [['turquesa com coral', '#0b8a8f', '#36c5bd', '#ff6f59', '#f3fbfa', '#dcf2ef'], ['azul-céu com amarelo', '#1f6fc8', '#5fa8f0', '#ffc233', '#fafdff', '#e6f2ff'], ['laranja com verde', '#c9590e', '#f59a4a', '#3f8f5f', '#fffaf3', '#ffecd6']] },
  { key: 'saude', label: 'saúde', words: 'clinicas?(?! veterinari)|dentistas?|odontolog\\w*|medic[oa]s?|psicolog\\w*|fisioterap\\w*|nutricionistas?|farmaci\\w*|terapeutas?|terapias?|saude|consultorio medico|laboratorio', light: true, noRed: true, maxChroma: 0.7,
    guide: 'higiene, calma e confiança: branco com azul-claro, verde-água, sálvia ou lavanda. Nunca preto ou vermelho.', avoid: 'pret|vermelh|neon|eletric|escur|grafite',
    styles: ['minimalist', 'corporate', 'organic'], photo: 'modern clinic',
    palettes: [['azul-claro com branco', '#2f6fa8', '#7fb3dc', '#e08e6d', '#ffffff', '#edf5fb'], ['verde-água com branco', '#1f7f7a', '#6bbdb5', '#e5987b', '#fbfefd', '#e6f4f2'], ['sálvia com branco', '#4f7a68', '#a3c4b3', '#e08e79', '#fbfdfb', '#eaf3ee'], ['lavanda com branco', '#6a62b5', '#aaa4e0', '#e39a86', '#ffffff', '#f2f1fc']] },
  { key: 'juridico', label: 'advocacia, contabilidade e consultoria', words: 'advoca\\w*|advogad\\w*|juridic\\w*|contabil\\w*|contador\\w*|consultori\\w*|seguros?|corretora|financeir\\w*|investimentos?', noRed: true, maxChroma: 0.62,
    guide: 'sóbrio e confiável: azul-marinho, grafite, verde-escuro, vinho ou areia, com destaque metálico.', avoid: 'neon|eletric|rosa|laranja',
    styles: ['corporate', 'classic', 'editorial'], photo: 'business office meeting',
    palettes: [['marinho com dourado', '#14284b', '#27477a', '#c9a24b', '#f8f5ee', '#ece5d6'], ['grafite com areia', '#33383f', '#69727d', '#a98147', '#fafaf8', '#eceae5'], ['verde-escuro com latão', '#1f4438', '#47796a', '#b98f45', '#f7f7f2', '#e6ebe4']] },
  { key: 'imoveis', label: 'imóveis, construção e arquitetura', words: 'imobiliari\\w*|imoveis|corretor(?:a|es)? de imoveis|construtor\\w*|construcao|arquitet\\w*|engenhari\\w*|reformas?|marcenari\\w*|moveis|decoracao|pedreiro|interiores',
    guide: 'materiais e solidez: concreto, areia, terracota, azul-petróleo, verde-musgo e madeira.', avoid: 'neon|rosa', maxChroma: 0.72,
    styles: ['editorial', 'corporate', 'minimalist'], photo: 'modern house architecture',
    palettes: [['petróleo com cobre', '#0f4c5c', '#1d7a8c', '#c8754a', '#f5f1ec', '#e6ddd3'], ['concreto com terracota', '#3a3d40', '#6d7276', '#c0623a', '#f3f2f0', '#e2e0dc'], ['musgo com madeira', '#3f4a33', '#6f7d58', '#b98b52', '#f6f2e8', '#e8dfcc']] },
  { key: 'automotivo', label: 'automotivo', words: 'oficina|mecanic\\w*|carros?|automotiv\\w*|motos?|lava ?(?:jato|rapido|car)|autopecas|funilaria|concessionaria|pneus?',
    guide: 'força e precisão: preto ou grafite com vermelho, laranja, amarelo ou azul.',
    styles: ['cinematic', 'corporate', 'bold'], photo: 'car workshop garage',
    palettes: [['grafite com laranja', '#ff6b1a', '#ffa53b', '#e8eaed', '#17191d', '#24272d'], ['preto com vermelho', '#d7182a', '#f0523f', '#e9e9e9', '#0d0d0e', '#1b1c1e'], ['azul com grafite', '#1d4fa3', '#4b86dd', '#f0a01f', '#f6f8fb', '#e3e9f1']] },
  { key: 'infantil', label: 'educação e infantil', words: 'escolas?|creches?|infantil|criancas?|bebes?|brinquedos?|cursos?|professor\\w*|aulas?|reforco escolar|educa\\w*',
    guide: 'claro, alegre e acolhedor: azul, amarelo, coral, verde e turquesa sobre fundo claro.', light: true, avoid: 'pret|escur|grafite',
    styles: ['startup', 'bold', 'organic'], photo: 'children learning classroom',
    palettes: [['azul com amarelo-sol', '#2459c4', '#5f8df0', '#ffc02e', '#fdfeff', '#e9f0ff'], ['coral com turquesa', '#d2503c', '#f59280', '#149a96', '#fffaf8', '#ffe9e4'], ['verde com laranja', '#2f7f52', '#74bd8f', '#f28b2f', '#fbfefb', '#e6f5ea']] },
  { key: 'eventos', label: 'casamentos, flores e eventos', words: 'casamentos?|noivas?|floricultur\\w*|flores|cerimonial\\w*|debutantes?|festas?|decoracao de festas',
    guide: 'romântico e leve: branco, rosé, sálvia, champagne ou lavanda.', light: true, noRed: true, maxChroma: 0.6, avoid: 'pret|neon|eletric|escur',
    styles: ['boutique', 'editorial', 'organic'], photo: 'wedding flowers',
    palettes: [['sálvia com rosé', '#5f7f6b', '#a5bfae', '#c9808a', '#fdfcf9', '#eff3ec'], ['rosé com champagne', '#a9616d', '#d8a3a8', '#b8925a', '#fffaf8', '#f9ebe8'], ['lavanda com verde', '#7568b0', '#b3a9da', '#6d8f73', '#fdfcff', '#f1eef9']] },
  { key: 'turismo', label: 'turismo e hospedagem', words: 'turismo|viagens?|hote(?:l|is)|pousadas?|passeios?|trilhas?|ecoturismo|praias?|hospedagem de turistas|chales?',
    guide: 'as cores do destino: mar, areia, mata, pôr do sol.', styles: ['cinematic', 'editorial', 'organic'], photo: 'travel landscape',
    palettes: [['areia com mar', '#25748c', '#66b3c4', '#e39a4f', '#faf6ee', '#efe5d2'], ['mata com sol', '#24583f', '#4f8f68', '#e8a33a', '#f6f5ec', '#e3e8d8'], ['coral com roxo', '#b8433f', '#ef8a5a', '#5f2a77', '#fff7f0', '#ffe6d6']] },
  { key: 'agro', label: 'natureza, agro e jardinagem', words: 'jardin\\w*|paisagis\\w*|plantas?|agro\\w*|fazendas?|sitio rural|organicos?|horta|naturais|hortifruti',
    guide: 'verdes, terra, palha e madeira.', noRed: true, avoid: 'neon|rox|rosa', styles: ['organic', 'editorial'], photo: 'green plants garden',
    palettes: [['oliva natural', '#5b6236', '#8a9152', '#c56b3c', '#f7f4ea', '#eae5d1'], ['floresta com cogumelo', '#24483a', '#4f8268', '#c98a6b', '#f4f0ea', '#e2dad0'], ['folha com palha', '#3f7a3a', '#7fae62', '#d09a3c', '#fcfbf3', '#eef0dc']] },
  { key: 'tecnologia', label: 'tecnologia', words: 'tecnologi\\w*|software|aplicativos?|startup|programac\\w*|inteligencia artificial|informatica|celulares|assistencia tecnica|games?|gamer|e-?sports?',
    guide: 'digital e atual: azul elétrico, ciano, índigo, violeta, lima ou neon; claro ou escuro.',
    styles: ['futuristic', 'glass', 'startup'], photo: 'technology computer',
    palettes: [['azul elétrico com preto', '#1463ff', '#00c2ff', '#e4ff3a', '#07090f', '#111624'], ['índigo com lima', '#2d2a8c', '#5a55e0', '#c5f042', '#f6f6ff', '#e6e6fb'], ['azul-noite com verde-água', '#22d3a5', '#7c5cff', '#ffcf5c', '#0a1020', '#141c33'], ['violeta com ciano', '#7a2ff2', '#c04bff', '#38e1c6', '#0b0713', '#171024']] },
];
for (const s of SEGMENTS) s.pattern = new RegExp(`\\b(?:${s.words})\\b`);

const plain = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Ramo citado primeiro na descrição do cliente, ou null. */
function detectSegment(description) {
  const said = plain(String(description || ''));
  let best = null;
  for (const segment of SEGMENTS) {
    const m = segment.pattern.exec(said);
    if (m && (!best || m.index < best.index)) best = { index: m.index, segment };
  }
  return best && best.segment;
}

function measure(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const max = Math.max(r, g, b), chroma = max - Math.min(r, g, b);
  const turn = !chroma ? 0 : max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  return { hue: turn * 60, chroma, light: 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b) };
}

/** A paleta respeita o que o público espera desse ramo? */
function fits(segment, palette) {
  const p = measure(palette.primary);
  if (segment.light && (measure(palette.background).light < 0.7 || measure(palette.surface).light < 0.55)) return false;
  if (segment.minLight && p.light < segment.minLight) return false;
  if (segment.maxChroma && p.chroma > segment.maxChroma) return false;
  if (segment.hues && p.chroma > 0.1 && (p.hue < segment.hues[0] || p.hue > segment.hues[1])) return false;
  const red = (c) => { const m = measure(c); return m.chroma > 0.6 && (m.hue >= 340 || m.hue <= 12); };
  return !(segment.noRed && [palette.primary, palette.secondary, palette.accent, palette.background, palette.surface].some(red));
}

/** Tira das perguntas as sugestões de cor que não combinam com o ramo. */
function suits(segment, option) {
  return !(segment && segment.avoid && new RegExp(`\\b(?:${segment.avoid})`).test(plain(option)));
}

/* Estrutura e clima por ramo, para os sites não saírem todos iguais. A IA usa como ponto de partida. */
const PLANS = {
  padaria: 'abertura com foto de pão, história da casa, produtos do dia em catalog, galeria e como chegar. Clima caseiro e luminoso.',
  confeitaria: 'doces em catalog showcase, galeria grande, como encomendar em steps e dúvidas. Clima delicado, foto em destaque.',
  cafeteria: 'ambiente primeiro, cardápio em catalog, galeria e como chegar. Clima calmo, quase revista.',
  hamburgueria: 'cardápio logo depois da abertura, preços se informados, como pedir em steps. Clima intenso, letras de impacto e fotos grandes.',
  sorveteria: 'sabores em catalog carousel, galeria e como chegar. Clima alegre e colorido.',
  restaurante: 'fotografia em primeiro lugar (hero full, overlap ou mosaic), pratos em catalog, história, galeria do ambiente e reserva em form.',
  academia: 'abertura poster ou full com letras de impacto, modalidades em features numbered, como começar em steps, preços se informados, chamada forte. Clima de energia.',
  moda: 'catálogo como vitrine (catalog showcase ou carousel), galeria de editorial e pouca conversa. Muito espaço em volta das peças.',
  joalheria: 'poucas peças grandes, muito espaço, história e atendimento reservado. Letras finas, botões discretos.',
  barbearia: 'serviços com preço se informado, galeria de cortes e como marcar. Clima marcante e masculino sem exagero.',
  beleza: 'cuidados em features ou catalog, galeria, equipe se citada e como marcar. Clima leve e sofisticado.',
  pet: 'serviços em features grid, galeria, dúvidas e contato rápido. Clima alegre e acolhedor.',
  saude: 'quem cuida e como é o atendimento antes de tudo, especialidades em features, etapas da consulta em steps, dúvidas e como chegar. Clima limpo, confiável e acolhedor, sem promessa de resultado.',
  juridico: 'escritório, áreas de atuação em features rows, como funciona o atendimento e dúvidas. Clima corporativo e sóbrio, sem promessa de resultado.',
  imoveis: 'projetos ou tipos de imóvel em catalog showcase ou gallery, como trabalhamos em steps e contato em form. Fotos largas e linhas retas.',
  automotivo: 'serviços em features grid, etapas do atendimento, dúvidas e como chegar. Clima técnico e forte.',
  infantil: 'turmas em features, dia a dia em gallery, como entrar em steps e dúvidas dos pais. Clima alegre, cantos redondos.',
  eventos: 'galeria grande logo no começo, o que preparamos, etapas do planejamento e form com a data. Clima de emoção e elegância.',
  turismo: 'destinos ou quartos em catalog showcase, galeria larga, dúvidas e reserva em form. Fotografia ampla.',
  agro: 'produtos ou serviços, etapas do trabalho e galeria do campo. Clima natural.',
  tecnologia: 'o problema que resolve, recursos em features grid, como funciona em steps, números em chart se informados, dúvidas. Clima preciso e atual.',
};

module.exports = { PLANS, SEGMENTS, detectSegment, fits, suits, plain };
