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

  function kind(s) { return s.type === 'outro' ? s.other || 'Outro' : TYPES[s.type][0]; }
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
    return x;
  }
  /* O projeto de verdade, o mesmo formato usado pela IA. s: { name, type, other, parts, items?, contact? } */
  function build(s, key) {
    var t = TYPES[s.type || 'outro'], sections = [{ type: 'hero', heading: s.heading || t[2], body: 'Escreva aqui, em uma frase, o que você faz e para quem.' }];
    Object.keys(PARTS).forEach(function (k) { if (s.parts.indexOf(k) >= 0) sections.push(example(k, s)); });
    sections.push({ type: 'cta', heading: 'Vamos conversar?', body: s.contact && Object.keys(s.contact).length ? 'Entre em contato por um destes canais.' : 'Aqui entram os seus contatos.' });
    var model = P.MODELS.find(function (m) { return m.key === key; }), contact = Object.assign({}, s.contact);
    if (s.parts.indexOf('place') >= 0 && !contact.address) contact.address = 'Seu endereço aqui';
    var p = P.clean({ title: s.name || 'Seu negócio', tagline: s.type ? kind(s) : '', sections: sections, contact: contact, design: { seed: P.hash(model.key), angle: 135, colors: P.asPalette(model.palette) } });
    P.applyLook(p, model.key, false);
    return p;
  }

  LKS.regras = { TYPES: TYPES, MOODS: MOODS, STYLES: STYLES, PARTS: PARTS, FIRST: FIRST, kind: kind, ranking: ranking, build: build, example: example };
})();
