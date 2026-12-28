/* Regras prontas do estúdio: ramos, sensações, seções e a escolha do modelo. Rodam neste aparelho, sem chamar a IA.
   Usadas pela equipe ("IAs da LKS") e pelo modo guiado de "Criar meu site". */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto;

  /* chave: [nome na tela, ramos dos modelos, título, itens de exemplo, seções de início (vazio: as comuns)] */
  var TYPES = {
    restaurante: ['Restaurante', 'restaurante', 'Comida boa, servida com calma', 'Prato da noite|Mesas para a família|Para dividir'],
    pizzaria: ['Pizzaria', 'restaurante hamburgueria', 'A pizza que junta todo mundo', 'Pizzas|Massas|Molhos da casa'],
    padaria: ['Padaria', 'padaria', 'Pão quente a qualquer hora', 'Pães artesanais|Doces|Café da manhã'],
    cafeteria: ['Cafeteria', 'cafeteria padaria', 'Um bom café muda o dia', 'Espresso|Cappuccino|Grãos'],
    confeitaria: ['Confeitaria', 'confeitaria', 'Doces para lembrar', 'Bolos|Tortas|Doces finos'],
    roupas: ['Loja de roupas', 'moda', 'Vista o que combina com você', 'Novidades|Básicos|Acessórios'],
    loja: ['Loja', 'moda tecnologia', 'Escolha o seu e receba bem', 'Mais procurados|Novidades|Ofertas', 'catalog steps faq'],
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
    escola: ['Escola e cursos', 'infantil tecnologia', 'Aprender faz parte do caminho', 'Turmas|Aulas particulares|Atividades', 'about features steps faq'],
    tecnologia: ['Tecnologia', 'tecnologia', 'Tecnologia que simplifica', 'Sistemas|Suporte|Consultoria'],
    empresa: ['Empresa de serviços', 'juridico tecnologia imoveis', 'Trabalho bem feito, do início ao fim', 'Atendimento|Projetos|Acompanhamento', 'about features steps'],
    portfolio: ['Portfólio', 'eventos moda', 'Trabalhos que falam por si', 'Projeto um|Projeto dois|Projeto três', 'gallery about features'],
    pessoal: ['Página pessoal', 'eventos moda', 'Prazer em conhecer você', 'O que eu faço|No que acredito|Onde me encontrar', 'about gallery'],
    vendas: ['Página de vendas', 'tecnologia academia', 'Uma oferta clara, em uma página só', 'O que você recebe|Para quem é|Como funciona', 'features steps faq'],
    outro: ['Outro', '', 'Feito para quem procura o melhor', 'Primeiro serviço|Segundo serviço|Terceiro serviço']
  };
  /* ramo: [seções na ordem que convence aquele público, frase da abertura, títulos com as palavras do ramo] */
  var PLANS = {
    restaurante: ['catalog about gallery', 'Veja o cardápio, conheça a casa e fale com a gente para reservar.', { catalog: 'Do nosso cardápio', about: 'A nossa casa', gallery: 'Um pouco do ambiente' }],
    pizzaria: ['catalog steps gallery', 'Escolha o sabor e peça direto com a gente.', { catalog: 'Sabores da casa', steps: 'Como pedir', gallery: 'Saindo do forno' }],
    padaria: ['about catalog gallery', 'Pães, doces e café para começar bem o dia.', { about: 'A nossa padaria', catalog: 'Saindo do forno', gallery: 'Um pouco da vitrine' }],
    cafeteria: ['about catalog gallery', 'Um lugar para fazer uma pausa, conversar e tomar um bom café.', { about: 'O nosso café', catalog: 'Para acompanhar a pausa', gallery: 'O ambiente' }],
    confeitaria: ['catalog gallery steps', 'Encomende bolos e doces para o seu momento.', { catalog: 'Nossos doces', gallery: 'Feitos por aqui', steps: 'Como encomendar' }],
    roupas: ['catalog gallery about', 'Veja as peças e monte o seu visual.', { catalog: 'A coleção', gallery: 'Para se inspirar', about: 'A nossa marca' }],
    beleza: ['features gallery about', 'Conheça os cuidados que oferecemos e marque o seu horário.', { features: 'Nossos cuidados', gallery: 'Trabalhos e espaço', about: 'Quem cuida de você' }],
    barbearia: ['features gallery steps', 'Escolha o serviço e marque o seu horário.', { features: 'Serviços da casa', gallery: 'Cortes e ambiente', steps: 'Como marcar' }],
    academia: ['features steps gallery', 'Conheça as modalidades e venha treinar com a gente.', { features: 'Modalidades', steps: 'Como começar', gallery: 'O espaço' }],
    clinica: ['about features steps faq', 'Conheça os atendimentos e marque a sua consulta.', { about: 'Sobre a clínica', features: 'Atendimentos', steps: 'Como marcar', faq: 'Antes da consulta' }],
    dentista: ['features about steps faq', 'Conheça os tratamentos e marque a sua avaliação.', { features: 'Tratamentos', about: 'O consultório', steps: 'Como é o atendimento' }],
    pet: ['features gallery faq', 'Veja os serviços e marque um horário para o seu pet.', { features: 'Cuidados para o seu pet', gallery: 'Quem passa por aqui' }],
    advocacia: ['about features faq', 'Conheça as áreas de atuação e fale sobre o seu caso.', { about: 'O escritório', features: 'Áreas de atuação' }],
    contabilidade: ['features steps faq', 'Veja como cuidamos da parte contábil da sua empresa.', { features: 'O que fazemos por você', steps: 'Como começar' }],
    imobiliaria: ['catalog steps about', 'Conte o que você procura e veja as opções.', { catalog: 'Tipos de imóvel', steps: 'Do primeiro contato às chaves', about: 'A imobiliária' }],
    obras: ['gallery features steps', 'Veja o que fazemos e peça uma visita.', { gallery: 'Obras e detalhes', features: 'O que fazemos', steps: 'Como a obra acontece' }],
    oficina: ['features steps faq', 'Veja os serviços e agende uma avaliação.', { features: 'Serviços da oficina', steps: 'Como atendemos' }],
    turismo: ['gallery catalog faq', 'Escolha o destino e planeje a viagem com a gente.', { gallery: 'Lugares para sonhar', catalog: 'Destinos e roteiros', faq: 'Antes de viajar' }],
    eventos: ['gallery features steps', 'Conte a sua ideia e planeje a festa com a gente.', { gallery: 'Festas e detalhes', features: 'O que preparamos', steps: 'Do convite à festa' }],
    escola: ['about features steps faq', 'Conheça as turmas e venha fazer uma visita.', { about: 'A nossa escola', features: 'Turmas e aulas', steps: 'Como entrar' }],
    tecnologia: ['features about steps faq', 'Conte o que precisa resolver e veja como podemos ajudar.', { features: 'O que fazemos', steps: 'Como trabalhamos' }],
    empresa: ['about features steps', 'Conheça os serviços e fale com a gente.', { steps: 'Como trabalhamos' }],
    portfolio: ['gallery about features', 'Veja os trabalhos e fale sobre o seu projeto.', { gallery: 'Trabalhos', about: 'Sobre mim', features: 'O que eu faço' }]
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
  /* estilos pedidos por escrito na conversa: escolhem o modelo e ajustam o acabamento */
  var STYLES = {
    minimalista: ['minimalista', function (m) { return !dark(m) && m.design.style === 'minimalist' && m.design.space === 'airy' ? 2 : m.design.style === 'minimalist' ? 1 : 0; }, { space: 'airy', cards: 'flat', backdrop: 'plain' }],
    futurista: ['futurista', function (m) { return dark(m) ? (font(m, 'grotesk sora') ? 2 : 1) : 0; }, { type: 'sora', backdrop: 'glow', cards: 'glass', buttons: 'gradient' }],
    revista: ['de revista', function (m) { return m.design.style === 'editorial' ? 2 : font(m, LIGHT) ? 1 : 0; }, { type: 'dmserif', size: 'large' }],
    colorido: ['colorido', function (m) { return !dark(m) && m.design.style !== 'editorial' ? 1 : 0; }, { cards: 'ink', backdrop: 'mesh' }]
  };
  var PARTS = { about: 'Sobre o negócio', features: 'Serviços', catalog: 'Catálogo com fotos', gallery: 'Galeria', steps: 'Como funciona', faq: 'Dúvidas frequentes', place: 'Endereço', form: 'Formulário' };
  var FIRST = ['about', 'features', 'catalog'];

  function kind(s) { return s.type === 'outro' ? s.other || 'Outro' : s.type ? TYPES[s.type][0] : ''; }
  function ranking(s) {
    var wanted = s.type ? TYPES[s.type][1].split(' ') : [], seed = P.hash(s.name || 'lks');
    return P.MODELS.map(function (m) {
      var n = m.segments.some(function (x) { return wanted.indexOf(x) >= 0; }) ? 4 : 0;
      if (s.mood && MOODS[s.mood][2](m)) n += 3;
      if (s.style && STYLES[s.style]) n += STYLES[s.style][1](m) * 3;
      return [m, n + (P.hash(m.key + seed) % 100) / 100];
    }).sort(function (a, b) { return b[1] - a[1]; }).map(function (x) { return x[0]; });
  }
  function example(k, s) {
    var d = P.SECTIONS[k], items = (s.items && s.items.length ? s.items : TYPES[s.type || 'outro'][3].split('|')), x = { type: k, heading: d[1], body: d[2] || '' };
    if (k === 'features') { x.items = items; x.details = items.map(function () { return 'Explique este serviço em uma frase.'; }); }
    if (k === 'catalog' || k === 'gallery') x.items = items;
    if (k === 'steps') x.items = ['Você entra em contato', 'Combinamos os detalhes', 'Fazemos acontecer'];
    if (k === 'faq') x.faq = ['Como faço um pedido?', 'Quais são as formas de pagamento?', 'Vocês atendem na minha região?'].map(function (q) { return { q: q, a: 'Escreva aqui a sua resposta.' }; });
    var plan = PLANS[s.type];
    if (plan && plan[2][k]) x.heading = plan[2][k];
    return x;
  }
  /* O projeto de verdade, o mesmo formato usado pela IA. s: { name, type, other, parts, items?, contact? } */
  function build(s, key) {
    var t = TYPES[s.type || 'outro'], sections = [{ type: 'hero', heading: s.heading || t[2], body: PLANS[s.type] ? PLANS[s.type][1] : 'Escreva aqui, em uma frase, o que você faz e para quem.' }];
    s.parts.filter(function (k) { return PARTS[k]; }).forEach(function (k) { sections.push(example(k, s)); });
    sections.push({ type: 'cta', heading: 'Vamos conversar?', body: s.contact && Object.keys(s.contact).length ? 'Entre em contato por um destes canais.' : 'Aqui entram os seus contatos.' });
    var model = P.MODELS.find(function (m) { return m.key === key; }), contact = Object.assign({}, s.contact);
    if (s.parts.indexOf('place') >= 0 && !contact.address) contact.address = 'Seu endereço aqui';
    var p = P.clean({ title: s.name || 'Seu negócio', tagline: s.type ? kind(s) : '', sections: sections, contact: contact, design: { seed: P.hash(model.key), angle: 135, colors: P.asPalette(model.palette) } });
    P.applyLook(p, model.key, false);
    return p;
  }

  /* Pedido de "mais" alguma coisa em um site pronto: muda só o acabamento. O modelo, as seções, os textos e as fotos ficam. */
  var FINISH = {
    elegante: { type: 'playfair', buttons: 'square', cards: 'line', corners: 'sharp', backdrop: 'plain', divider: 'straight', motion: 'soft', space: 'airy' },
    moderno: { type: 'sora', buttons: 'soft', cards: 'elevated', corners: 'soft', backdrop: 'glow', divider: 'straight', motion: 'rise', space: 'regular' },
    acolhedor: { type: 'fraunces', buttons: 'pill', cards: 'tint', corners: 'round', backdrop: 'plain', divider: 'curve', motion: 'soft', space: 'airy' },
    marcante: { type: 'archivo', buttons: 'square', cards: 'ink', corners: 'sharp', backdrop: 'plain', divider: 'slant', motion: 'zoom', space: 'regular' }
  };
  /** Seções de início do ramo. */
  function parts(type) { return (PLANS[type] ? PLANS[type][0] : TYPES[type][4] || FIRST.join(' ')).split(' '); }

  LKS.regras = { FINISH: FINISH, startParts: parts, TYPES: TYPES, MOODS: MOODS, STYLES: STYLES, PARTS: PARTS, FIRST: FIRST, kind: kind, ranking: ranking, build: build, example: example };
})();
