/* Modo guiado de "Criar meu site": entende pedidos comuns por regras prontas, neste aparelho, enquanto a IA não está ligada.
   Não é inteligência artificial, e a tela diz isso. O que ele não entende, ele avisa em vez de fingir que fez. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, R = LKS.regras;
  if (!P || !R) return;

  function plain(t) { return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function has(t, words) { return new RegExp('(?:^|[^a-z0-9])(?:' + words + ')').test(t); }
  function first(list, t) { for (var i = 0; i < list.length; i++) if (has(t, list[i][1])) return list[i][0]; return ''; }

  /* ---------- O que dá para reconhecer no texto ---------- */
  var TRADES = [
    ['pizzaria', 'pizza'], ['confeitaria', 'confeit|bolos?\\b|doces?\\b|brigadeir|docer|sorvet'], ['padaria', 'padaria|panific'], ['cafeteria', 'cafeteria|cafe\\b(?! da manha)'],
    ['restaurante', 'restaurant|hamburg|lanchon|churrasc|sushi|bar\\b|marmit|food ?truck|comida|acai'],
    ['barbearia', 'barbear|barbeir'], ['beleza', 'sala[o] de beleza|salao|beleza|cabelei|manicur|unhas?\\b|estetic|maqui|sobrancelh|cilios|spa\\b'],
    ['academia', 'academia|crossfit|personal\\b|pilates|fitness|muscula'], ['dentista', 'dentist|odonto'], ['clinica', 'clinica|consultorio|medic[oa]|psicolog|fisioter|nutri|terapeut|farmac|laborator'],
    ['pet', 'pets?\\b|pet ?shop|veterin|banho e tosa'], ['advocacia', 'advoca|advoga|jurid'], ['contabilidade', 'contab|contador'], ['imobiliaria', 'imobili|corretor|imove'],
    ['obras', 'constru(?:cao|tora)|reformas?\\b|engenh|arquitet|pedreir|pintor|eletricist|encanador|marcen|moveis planej'], ['oficina', 'oficina|mecanic|auto ?center|carros?\\b|motos?\\b|lava ?(?:rapido|jato)|borrachar'],
    ['turismo', 'turis|viagens?\\b|hotel|pousada|passeios?\\b'], ['portfolio', 'portfolio|fotograf[oa]|designer|artista|tatua|ilustrad|music[oa]\\b|banda\\b'],
    ['eventos', 'festas?\\b|eventos?\\b|casament|buffet|cerimonial|decorac'], ['escola', 'escola|cursos?\\b|aulas\\b|professor|creche|faculdade|idiomas'],
    ['roupas', 'roupas?\\b|moda\\b|boutique|brecho|calcad|sapat|tenis\\b|joia'], ['tecnologia', 'tecnologia|software|sistemas?\\b|aplicativo|informatica|startup|assistencia tecnica'],
    ['vendas', 'landing|pagina de vendas?|infoproduto|lancamento'], ['pessoal', '(?:site|pagina|blog) pessoal|curriculo|blog\\b|sobre mim'],
    ['loja', 'loja|catalogo|e-?commerce|vendo\\b|vendemos|produtos'], ['empresa', 'empresa|servicos|consultor|institucional|autonom|escritorio']
  ];
  /* o formato pedido muda as seções, mesmo quando já se sabe o ramo */
  var SHAPES = [['vendas', 'landing|pagina de vendas?'], ['portfolio', 'portfolio'], ['loja', 'loja virtual|e-?commerce|catalogo']];
  var STYLE_WORDS = [['futurista', 'futurist|cyber|neon\\b|high.?tech|tecnologico'], ['revista', 'revista|editorial|jornal'], ['minimalista', 'minimalis|\\bclean\\b|limpo\\b|simples e'], ['colorido', 'colorid|vibrant|divertid|alegre']];
  var MOOD_WORDS = [['marcante', 'marcante|escuro|dark\\b|fundo preto|impact|ousad'], ['elegante', 'elegan|luxo|luxuos|sofistic|chique|classic|delicad|premium'], ['acolhedor', 'acolhed|aconcheg|familiar|simpatic|rustic|artesan'], ['moderno', 'modern|profission|seri[oa]\\b|corporat']];
  /* cor pedida -> [paleta clara, paleta escura] */
  var COLORS = [
    ['preto e dourado', 'preto (?:e|com) dourad|dourado (?:e|com) preto', 'champagne com dourado', 'preto com dourado'], ['preto e branco', 'preto (?:e|com) branco|branco (?:e|com) preto', 'preto e branco', 'prata com preto'],
    ['azul-marinho', 'azul[ -](?:marinho|escuro)', 'azul-marinho com dourado', 'oceano profundo'], ['azul-claro', 'azul[ -](?:claro|celeste|bebe)', 'céu com girassol', 'noite com prata'], ['turquesa', 'turquesa|ciano', 'turquesa com coral', 'neon ciano e magenta'], ['azul', 'azul|azuis', 'azul royal com branco', 'azul elétrico com preto'],
    ['verde-escuro', 'verde[ -](?:escuro|musgo)', 'verde-musgo com bege', 'verde-esmeralda com dourado'], ['verde', 'verdes?\\b', 'jade com pérola', 'ônix com esmeralda'], ['vinho', 'vinho\\b|bordo', 'vinho com dourado', 'vermelho intenso com preto'], ['vermelho', 'vermelh', 'vermelho com creme', 'vermelho intenso com preto'],
    ['rosa', 'rosa\\b|pink', 'cereja com rosa-claro', 'rosa-choque com azul-noite'], ['lilás', 'lilas|lavanda', 'lavanda com branco', 'roxo violeta com preto'], ['roxo', 'rox[oa]|violeta', 'ametista com ouro', 'roxo violeta com preto'], ['laranja', 'laranja', 'laranja queimado com creme', 'laranja vibrante com grafite'],
    ['amarelo', 'amarel', 'mostarda com azul-noite', 'amarelo-sol com preto'], ['dourado', 'dourad', 'champagne com dourado', 'preto com dourado'], ['marrom', 'marrom|marrons|terros', 'café com creme', 'cobre com carvão'], ['bege', 'bege|creme\\b|nude', 'areia com mar', 'cobre com carvão'], ['cinza', 'cinza|prata', 'branco com cinza metálico', 'prata com preto']
  ];
  var PIECES = [
    ['chart', 'grafic|estatistic|indicador|infografic|comparativo'],     ['store', 'loja virtual|sacola|carrinho'], ['testimonials', 'depoiment|avaliac'], ['prices', 'tabela de precos|precos\\b|planos\\b|valores\\b'], ['team', 'equipe|time\\b|profissionais\\b'], ['video', 'videos?\\b'], ['form', 'formulario'], ['place', 'mapa|endereco|localizacao|como chegar|onde estamos'],
    ['faq', 'duvidas|perguntas frequentes|faq\\b'], ['steps', 'como funciona|passo a passo|etapas'], ['gallery', 'galeria|fotos dos? trabalhos?|fotos do espaco'], ['catalog', 'catalogo|produtos|cardapio|colecao'], ['features', 'servicos|especialidades|modalidades|areas de atuacao'], ['about', 'sobre\\b|nossa historia|quem somos'], ['contact', 'contatos?\\b']
  ];
  function color(t, dark) {
    for (var i = 0; i < COLORS.length; i++) if (has(t, COLORS[i][1])) return { label: COLORS[i][0], palette: P.PALETTES.find(function (p) { return p[0] === COLORS[i][dark ? 3 : 2]; }) };
    return null;
  }
  /* "azul-marinho com detalhes dourados": a segunda cor fica só nos detalhes */
  var TOUCH = { 'azul-marinho': '#1f3b73', 'azul-claro': '#5aa9e6', turquesa: '#1fb5ad', azul: '#2f6fed', 'verde-escuro': '#1f5d46', verde: '#2f9e6e', vinho: '#8c2440', vermelho: '#d7263d', rosa: '#d9527e', 'lilás': '#a78bfa', roxo: '#7d55b8', laranja: '#f07d1a', amarelo: '#f5b700', dourado: '#c9a24b', marrom: '#8f5b43', bege: '#d8c3a5', cinza: '#9aa5b1' };
  function colors(t, dark) {
    var cut = /\s(?:com|e)\s+(?:os |alguns )?(?:detalhes|toques|destaques|acentos?)\b/.exec(t), touch = cut && color(t.slice(cut.index), false), base = color(touch ? t.slice(0, cut.index) : t, dark);
    if (!touch || !TOUCH[touch.label]) return base && Object.assign(base, { touch: '' });
    if (!base) return /\bpret[oa]/.test(t.slice(0, cut.index)) ? { label: 'preto e branco', palette: color('preto e branco', true).palette, touch: touch.label, dark: true } : { label: '', touch: touch.label };
    return Object.assign(base, { touch: touch.label });
  }
  function paint(p, g) {
    var c = g.color && COLORS.find(function (x) { return x[0] === g.color; });
    if (c) P.applyPalette(p, P.asPalette(P.PALETTES.find(function (x) { return x[0] === c[g.dark ? 3 : 2]; })));
    else if (g.dark && P.luminance(p.design.colors.background) > 0.18) P.applyPalette(p, P.asPalette(P.PALETTES.find(function (x) { return x[0] === 'prata com preto'; })));
    if (g.touch) { var now = {}; P.PALETTE.forEach(function (k) { now[k] = p.design.colors[k]; }); now.accent = TOUCH[g.touch]; P.applyPalette(p, now); }
  }
  function colorName(g) { return [g.color, g.touch && 'detalhes em ' + g.touch].filter(Boolean).join(' com '); }

  /* Números escritos na conversa: "gráfico: janeiro 120, fevereiro 180". Nada é inventado: sem números, a seção entra com um exemplo avisado. */
  var AMOUNT = '(?:R\\$\\s?)?\\d[\\d.]*(?:,\\d+)?\\s?(?:%|\\+|mil\\b|milh(?:ão|ões)\\b|anos?\\b|dias?\\b|horas?\\b)?';
  function numbers(text) {
    var m = /(?:gr[áa]fic|estat[íi]stic|indicador|infogr[áa]fic|n[úu]meros)[^:]*:\s*([^!?]+)/i.exec(text);
    if (!m) return [];
    return m[1].split(/\s*(?:[;\n]|,(?!\d)|\.(?!\d)|\s+e\s+)\s*/).map(function (x) {
      var a = new RegExp('^(.*?[^\\s:=])\\s*[:=]?\\s+(' + AMOUNT + ')$', 'i').exec(x), b = new RegExp('^(' + AMOUNT + ')\\s+(?:d[eao]s?\\s+)?(\\D.*)$', 'i').exec(x), r = a ? [a[1], a[2]] : b ? [b[2], b[1]] : null;
      return r && { label: r[0][0].toUpperCase() + r[0].slice(1, 60), value: r[1].trim() };
    }).filter(Boolean).slice(0, P.POINTS);
  }
  var FORMS = [['compare', 'antes e depois'], ['ring', 'grafico (?:de |em )?(?:pizza|rosca|circul)|circular|rosca\\b|donut'], ['line', 'grafico\\w* (?:de |em |para )?linhas?|evolucao'], ['columns', 'colunas?\\b'], ['bars', 'barras?\\b'], ['numbers', 'indicador|estatistic|numeros em destaque']];
  function chartLook(t, points) {
    var asked = first(FORMS, t);
    if (asked || points.length < 2) return asked || 'bars';
    var time = points.every(function (p) { return /^(?:19|20)\d\d$|^(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)/i.test(p.label); });
    if (time) return points.length > 4 ? 'line' : 'columns';
    var whole = points.every(function (p) { return /%$/.test(p.value); }) && Math.abs(points.reduce(function (n, p) { return n + P.measure(p.value).n; }, 0) - 100) < 1.5;
    return whole ? 'ring' : 'bars';
  }

  function pieces(t) { return PIECES.filter(function (x) { return has(t, x[1]); }).map(function (x) { return x[0]; }); }
  var QUOTED = /["“']([^"”']{2,60})["”']/;
  function name(text) {
    var m = /(?:se chama|chamad[ao]|(?:o )?nome (?:do (?:neg[óo]cio|site) |da (?:loja|empresa|marca|cl[íi]nica) )?(?:é|e|ser[áa]|:)|com o nome(?: de)?)\s*:?\s*(.{2,80})/i.exec(text);
    if (!m) return '';
    var q = QUOTED.exec(m[1]);
    if (q && q.index < 2) return q[1].trim();
    return m[1].split(/[.,;:\n!?]|\s(?:em|com|e (?:quero|preciso|vend|faz|fic)|que|no|na|para|fica)\s/i)[0].trim().slice(0, 60);
  }
  /* "vendo pão, bolo e café" ou "serviços: corte, barba" viram a lista de itens */
  function items(text) {
    var m = /(?:vend(?:o|emos)|trabalh(?:o|amos) com|fa(?:ç|c)(?:o|emos)|fazemos|ofere(?:ç|c)(?:o|emos)|(?:produtos|servi[çc]os|card[áa]pio|itens)\s*(?:s[ãa]o|como|:))\s*:?\s*([^.\n!?]+)/i.exec(text);
    if (!m) return [];
    var list = m[1].split(/\s*[,;]\s*|\s+e\s+/i).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 1 && x.length <= 40; });
    return list.length > 1 ? list.slice(0, 6).map(function (x) { return x[0].toUpperCase() + x.slice(1); }) : [];
  }
  function contact(text) {
    var g = LKS.loja.guess(text), raw = {}, insta = /(?:instagram|insta)\D{0,12}@?([\w.]{3,30})|(?:^|\s)@([\w.]{3,30})/i.exec(text), street = /((?:rua|r\.|avenida|av\.?|alameda|pra[çc]a|travessa|rodovia)\s[^\n.;]{3,90})/i.exec(text);
    if (g.phone) raw[/fixo/i.test(text) ? 'phone' : 'whatsapp'] = g.phone;
    if (g.email) raw.email = g.email;
    if (insta) raw.instagram = insta[1] || insta[2];
    if (street) raw.address = street[1].trim();
    return P.cleanContact(raw);
  }
  /* tudo o que o texto conta, sem mudar nada ainda */
  function read(text) {
    var called = name(text), t = plain(called ? text.replace(called, ' ') : text);
    /* "gráficos modernos" fala do gráfico, não do site inteiro */
    t = t.replace(/(graficos?|numeros|indicadores|infograficos?) (?:mais )?(?:modern|elegant|bonit|profission|premium|sofistic|colorid)\w*/g, '$1').replace(/(graficos?) (?:de |em )?pizza/g, '$1 circular');
    var style = first(STYLE_WORDS, t), mood = first(MOOD_WORDS, t), dark = has(t, 'fundo (?:preto|escuro)|escuro|dark\\b') || style === 'futurista';
    return { t: t, name: called, type: first(TRADES, t), shape: first(SHAPES, t), style: style, mood: mood, dark: dark, color: colors(t, dark), points: numbers(text), pieces: pieces(t), items: items(text), contact: contact(text) };
  }

  /* ---------- Conversa antes do site existir ---------- */
  function state(c) {
    if (!c.guide) c.guide = { name: '', type: '', other: '', shape: '', mood: '', style: '', color: '', dark: false, pieces: [], items: [], contact: {}, asked: {}, waiting: '', used: [] };
    return c.guide;
  }
  var SKIP = /^(?:pular|n[aã]o sei|ainda n[aã]o tenho|tanto faz|pode escolher|escolha por mim|sem prefer)/i;
  function chips(list) { return list.map(function (x) { return typeof x === 'string' ? { label: x, text: x } : x; }); }
  function learn(g, text) {
    var x = read(text);
    if (g.waiting === 'name' && !SKIP.test(text) && !x.name && text.length <= 60 && !/\n|\?/.test(text)) x.name = text.replace(/^(?:é|o nome é|chama|se chama)\s+/i, '').replace(/[."“”]+$/g, '').trim();
    if (g.waiting === 'type' && !x.type && text.length <= 60 && !SKIP.test(text)) { x.type = 'outro'; g.other = text.trim(); }
    if (x.name) g.name = x.name[0].toUpperCase() + x.name.slice(1);
    if (x.type && (g.waiting !== 'name' || !g.type) && (!g.type || g.type === 'outro' || g.waiting === 'type')) { g.type = x.type; if (x.type !== 'outro') g.other = ''; }
    if (g.waiting !== 'name' || x.pieces.length > 1) g.pieces = g.pieces.concat(x.pieces.filter(function (k) { return g.pieces.indexOf(k) < 0; }));
    ['shape', 'mood', 'style'].forEach(function (k) { if (x[k]) g[k] = x[k]; });
    if (x.dark) g.dark = true;
    if (x.color) { g.color = x.color.label; g.touch = x.color.touch; }
    if (x.points.length) { g.points = x.points; g.form = chartLook(x.t, x.points); }
    if (x.items.length) g.items = x.items;
    Object.assign(g.contact, x.contact);
    return x;
  }
  function wait(g, key, text, options) { g.waiting = key; g.asked[key] = true; return { say: text, chips: chips(options) }; }
  var MONEY = 'quanto custa|preco d[oe]|valor d[oe]|quanto (?:fica|pago|e\\b)|gratis|mensalidade';
  /* Dúvidas sobre a LKS: respostas fixas, sem inventar. Só vale para pergunta, nunca para um pedido de site. */
  var DOUBTS = [
    ['(?:nao|sem) (?:renov|pag)|atras\\w* (?:o |a )?(?:pagamento|mensalidade)|vence', 'A hospedagem é mensal. Você recebe avisos por e-mail antes de vencer, no dia e durante o atraso. O site fica no ar por mais 7 dias e depois sai, sem apagar nada. Assim que o pagamento é confirmado, ele volta sozinho no mesmo endereço.'],
    ['quanto tempo.*(?:ar|public)|prazo.*(?:ar|public)|(?:ar|public).*(?:quanto tempo|prazo)', 'Depois do pagamento confirmado, o site vai ao ar em até 48 horas, e costuma levar minutos. Aparecer no Google leva mais tempo, e isso só o Google decide.'],
    ['site.{0,25}suspenso', 'Site suspenso sai do ar, mas nada é apagado: o projeto continua na sua conta.\n\nSe foi por falta de pagamento, pague em **Minha conta > Projetos > Publicação** e ele volta sozinho. Se foi a LKS que suspendeu, o motivo aparece em **Minha conta > Projetos > Publicação**. Corrija no projeto o que ele aponta, salve e toque em **Já corrigi, pedir revisão**. Me conte o motivo se quiser ajuda para entender. Eu não consigo reativar o site por aqui: só a equipe reativa.'],
    ['pagamento.*(?:ligad|configurad)', 'Enquanto o pagamento não estiver ligado, não dá para publicar, e nada é cobrado. Salve o projeto na sua conta e volte mais tarde. Eu não consigo ligar o pagamento por aqui.'],
    ['dominio.*ligado', 'O domínio próprio só aparece para compra quando a LKS o liga. Até lá, dá para publicar com o endereço da LKS, se o pagamento estiver ligado. Eu não consigo ligar isso por aqui.'],
    ['dns|nameserver', 'No serviço onde o domínio foi registrado, como o Registro.br, abra o domínio e procure **Alterar servidores DNS**. Apague os que estiverem lá, cole os dois que aparecem na tela **Publicação** e salve. A troca pode levar algumas horas, e a tela confere sozinha.\n\nSe o domínio tem e-mail, combine antes com quem cuida dele.'],
    ['perd\\w*.*celular|troc\\w* (?:de|o) celular|troquei.*celular', 'Use a chave que você guardou ao cadastrar o celular: com ela, o aplicativo de códigos do aparelho novo volta a mostrar o código. Ligar o código só ajuda se essa chave estiver em um lugar seguro.\n\nSem a chave, eu não consigo tirar o código da conta por aqui.'],
    ['devolucao|reembolso|dinheiro de volta', 'Abra **Minha conta > Projetos > Publicação** e, em Pagamentos, toque em **Pedir devolução**. A LKS analisa, e a resposta aparece no mesmo lugar. Eu não consigo aprovar nem recusar o pedido.'],
    ['diferenca.*landing|landing.*(?:diferenca|o que e)|o que e.*landing', 'Um **site** apresenta o negócio inteiro, em várias seções ou páginas. Uma **landing page** é uma página só, feita para um objetivo, como vender um produto ou receber contatos.\n\nOs dois podem ser criados aqui.'],
    ['servicos?.*(?:lks|voces|ofere)|(?:lks|voces).*(?:faz|ofere|servico)', 'A LKS faz sites institucionais, landing pages, identidade visual, design e comunicação visual, e atendimento com IA para sites. Aqui na conversa você já cria o site.'],
    ['como (?:comeco|funciona|faco|crio)|por onde comec', 'Conte que site você quer, com o nome e o estilo. Eu monto a prévia aqui mesmo, e depois você pede mudanças: cores, páginas, seções, fotos e contatos. Também dá para falar pelo microfone, tirar foto ou anexar arquivos.'],
    ['dominio', 'Dá para usar um endereço próprio, como suaempresa.com.br. É opcional, pago uma vez por ano e somado à hospedagem mensal. O preço aparece em “Publicar no ar”, antes de qualquer pagamento.'],
    ['loja virtual|vende[rm]? (?:online|pela internet|no site)', 'Dá para criar um site com loja: vitrine, sacola e pedidos. A loja só recebe pedidos depois que o site é publicado.'],
    ['voce e (?:uma )?(?:ia|robo|pessoa|humano)|inteligencia artificial', 'Agora você está no modo guiado: eu sigo regras prontas, sem inteligência artificial. Entendo os pedidos mais comuns e aviso quando não entendo.'],
    ['meus dados|privacidade|apagar.*(?:conta|dados)', 'As conversas e os sites ficam só neste aparelho até você salvar na conta. Em **Minha conta > Privacidade** você baixa ou apaga os seus dados. Para outros pedidos, escreva para privacidade@lksdigital.com.br.'],
    ['suporte|falar com|atendente|telefone d[ae]|contato d[ae]|problema|nao (?:funciona|abre)', 'Tento ajudar por aqui: diga em qual parte você parou. As respostas prontas ficam em **Minha conta > Ajuda**. Pedidos sobre dados pessoais: privacidade@lksdigital.com.br. A LKS não dá suporte por e-mail nem por WhatsApp.']
  ];
  function doubt(text) {
    var t = plain(text).trim();
    if (!/\?\s*$/.test(t) && !/^(?:quais|qual|como|o que|quem|onde|por que|quanto|voces?|tem|da para|posso)\b/.test(t)) return '';
    if (/^(?:voces? )?(?:pode|podem|consegue|da para)\s+(?:cri|faz|mont|troc|mud|coloc|adicion|tir)/.test(t)) return '';
    for (var i = 0; i < DOUBTS.length; i++) if (new RegExp(DOUBTS[i][0]).test(t)) return DOUBTS[i][1];
    return '';
  }

  function start(c, text) {
    var g = state(c), t = plain(text);
    if (has(t, MONEY) && !read(text).type) return { say: 'Criar, mudar e ver a prévia não custa nada. O valor para colocar no ar aparece na tela “Publicar no ar”, antes de qualquer pagamento.\n\nQue tipo de site você quer?', chips: chips(['Restaurante', 'Loja', 'Portfólio']) };
    learn(g, text);
    if (!g.type) return wait(g, 'type', 'Vamos criar o seu site. Que tipo de site é? Toque em uma opção ou escreva com as suas palavras.', ['Restaurante', 'Loja', 'Salão de beleza', 'Academia', 'Clínica', 'Escola', 'Imobiliária', 'Portfólio', 'Página de vendas', 'Página pessoal', 'Empresa de serviços']);
    if (!g.name && !g.asked.name) return wait(g, 'name', 'Entendi: **' + R.kind(g).toLowerCase() + '**. Como o site vai se chamar?', ['Ainda não tenho nome']);
    if (!g.mood && !g.style && !c.look && !g.asked.mood) return wait(g, 'mood', 'Que visual combina com ' + (g.name ? '**' + g.name + '**' : 'o seu site') + '? Se quiser, diga também uma cor.', ['Minimalista', 'Elegante', 'Moderno', 'Futurista', 'De revista', 'Acolhedor', 'Colorido', 'Escuro e marcante', 'Pode escolher por mim']);
    return make(c);
  }

  function modelFor(g, look) {
    if (look && P.MODELS.some(function (m) { return m.key === look; })) return look;
    var list = R.ranking(g), fresh = list.find(function (m) { return g.used.indexOf(m.key) < 0; }) || list[0];
    return fresh.key;
  }
  /* cores, acabamento do estilo e modelo; os textos, fotos e contatos não mudam */
  function dress(p, g, key) {
    P.applyLook(p, key, false);
    if (g.style) { var extra = Object.assign({}, R.STYLES[g.style][2]); Object.assign(p.design, extra); }
    paint(p, g);
    if (g.used.indexOf(key) < 0) g.used.push(key);
    if (g.used.length > 40) g.used.shift();
  }
  function insert(p, type, page) {
    var s = R.PARTS[type] ? P.cleanSection(R.example(type, { type: '' }), 1) : P.newSection(type), at = p.sections.findIndex(function (x) { return x.type === 'cta' || x.type === 'contact'; });
    s.page = page || 0;
    s.tone = p.sections.length % 2 ? 'surface' : 'base';
    p.sections.splice(at < 0 || type === 'contact' ? p.sections.length : at, 0, s);
    return s;
  }
  function label(type) { return R.PARTS[type] || (P.SECTIONS[type] || [type])[0]; }
  function look(g, key) {
    var m = P.MODELS.find(function (x) { return x.key === key; }) || {};
    return 'modelo ' + m.name + (g.style ? ', visual ' + R.STYLES[g.style][0] : g.mood ? ', visual ' + R.MOODS[g.mood][0].toLowerCase() : '') + (g.color || g.touch ? ', em ' + colorName(g) : g.dark ? ', com fundo escuro' : '');
  }
  function team(c, key) {
    var g = state(c), p = c.project;
    return { web: [R.kind(g), g.name && 'nome: ' + g.name, g.items.length && 'oferece: ' + g.items.join(', ')].filter(Boolean).join('; '), criativa: look(g, key || (p && p.design.model)), construtora: '' };
  }
  function make(c) {
    var g = state(c), key = modelFor(g, c.look);
    g.waiting = '';
    var parts = R.startParts(g.shape || g.type), extra = [];
    g.pieces.forEach(function (k) { if (R.PARTS[k]) { if (parts.indexOf(k) < 0) parts.push(k); } else extra.push(k); });
    if (extra.indexOf('store') >= 0) parts = parts.filter(function (k) { return k !== 'catalog'; });
    if (!g.contact.address) parts = parts.filter(function (k) { return k !== 'place'; });
    if (Object.keys(g.contact).length && extra.indexOf('contact') < 0) extra.push('contact');
    var p = R.build({ name: g.name || 'Seu negócio', type: g.type, other: g.other, parts: parts, items: g.items, contact: g.contact }, key);
    /* sem endereço de verdade, nada de endereço de exemplo no site */
    p.contact = P.cleanContact(g.contact);
    extra.forEach(function (k) { var s = insert(p, k); if (k === 'chart' && g.points) { s.points = g.points; s.layout = g.form; } });
    dress(p, g, key);
    p = P.clean(p);
    g.key = key;
    var sheet = team(c, key);
    sheet.construtora = p.sections.length + ' seções: ' + p.sections.map(function (s) { return s.type === 'hero' ? 'abertura' : label(s.type).toLowerCase(); }).join(', ');
    var tool = has(plain(c.msgs.map(function (m) { return m.mine ? m.text : ''; }).join(' ')), 'sistemas? de|paine(?:l|is)|aplicativo|area de login') ? '\n\nSistemas e painéis com login próprio ainda não são montados aqui: este é o site que apresenta o seu serviço.' : '';
    return { team: sheet, project: p, say: 'O rascunho do seu site está pronto, aqui embaixo.\n\n**Web:** ' + sheet.web + '.\n**Criativa:** ' + sheet.criativa + '.\n**Construtora:** ' + sheet.construtora + '.\n\nOs textos e as fotos são exemplos: troque pelos seus em “Personalizar”, ou peça mudanças por aqui.' + tool, chips: EDITS() };
  }
  function EDITS() { return chips(['Mudar completamente o visual', 'Deixar mais moderno', 'Trocar para azul', 'Azul-marinho com detalhes dourados', 'Adicionar gráficos', 'Adicionar página de produtos', 'Adicionar depoimentos']); }

  /* ---------- Mudanças no site pronto ---------- */
  var REMOVE = '(?:tir[ae]|remov|apag|exclu|delet|sem\\b|esconde)', ADD = '(?:adicion|coloc|colo[qc]u|inclu|acrescent|cri[ae]|ponh|bot[ae]\\b|quero|faltou|insir)';
  function edit(c, text, files) {
    var g = state(c), x = read(text), t = x.t, done = [], redress = false;
    if (has(t, 'desfa[zc]|volt[ae]r? (?:como|para a versao|a versao)|volta atras')) return { undo: true, say: 'Desfiz a última mudança.', chips: EDITS() };
    var next = P.copy(c.project), renamed = /(?:troc|mud|alter|coloc|nome|cham)/.test(t) && (x.name || (/nome/.test(t) && (QUOTED.exec(text) || [])[1]) || (/nome\s+(?:do site |da loja |da empresa )?(?:para|pra|por)\s+(.{2,60}?)[.!]?$/i.exec(text) || [])[1]);
    if (renamed) { next.title = renamed.trim(); g.name = next.title; done.push('troquei o nome para ' + next.title); }
    var headline = /(?:t[ií]tulo|frase|manchete|chamada)[^"“]*["“]([^"”]{2,160})["”]/i.exec(text), hero = next.sections.find(function (s) { return s.type === 'hero'; });
    if (headline && hero) { hero.heading = headline[1]; done.push('mudei o título da abertura'); }

    /* visual: recomeçar, estilo, sensação ou cor */
    var finish = null, anew = has(t, 'completamente|do zero|outro (?:visual|modelo|layout|design|estilo)|nao gostei|refa[zc]') || /(?:mud|troc|renov)\w* (?:o |de |todo o )?(?:visual|layout|design|modelo|estilo)\b/.test(t);
    /* "mais elegante", "mais moderno": só o acabamento muda. Se ele já é esse, aí sim vem outro modelo. */
    if (!anew && x.mood && !x.style && /\bmais\b/.test(t) && !(x.mood === 'marcante' && x.dark)) {
      finish = R.FINISH[x.mood];
      if (Object.keys(finish).every(function (k) { return next.design[k] === finish[k]; })) finish = null;
    }
    if (finish) {
      Object.assign(next.design, finish);
      g.mood = x.mood; g.style = '';
      done.push('deixei o acabamento mais ' + R.MOODS[x.mood][0].toLowerCase() + ': letras, botões, cartões e espaços');
    } else if (x.style || x.mood || anew) {
      if (x.style || x.mood) { g.style = x.style; g.mood = x.mood; }
      else if (anew) { g.style = ''; if (!x.color) { g.color = ''; g.touch = ''; } g.dark = false; }
      redress = true;
    }
    if (x.dark && !x.style) g.dark = true;
    if (has(t, 'fundo (?:claro|branco)|mais claro')) { g.dark = false; if (P.luminance(next.design.colors.background) < 0.18) redress = redress || !x.color; }
    if (x.color) { if (x.color.label) g.color = x.color.label; g.touch = x.color.touch; if (x.color.dark) g.dark = true; }
    if (redress) {
      var key = modelFor(g);
      dress(next, g, key); g.key = key;
      done.push('troquei o visual: ' + look(g, key));
    } else if (x.color || (x.dark && has(t, 'fundo|escur'))) {
      if (x.color && !x.color.label) { var only = { touch: g.touch }; paint(next, only); } /* só os detalhes mudam de cor */
      else if (x.color) paint(next, g);
      else P.applyPalette(next, P.asPalette(P.PALETTES.find(function (q) { return q[0] === 'prata com preto'; })));
      done.push('mudei as cores para ' + (!x.color ? 'fundo escuro' : x.color.label ? colorName(g) : 'detalhes em ' + g.touch));
    }
    if (has(t, 'anima|movimento')) {
      var off = has(t, REMOVE + '|menos'), motions = ['zoom', 'slide', 'rise'];
      next.design.motion = off ? 'still' : motions[(motions.indexOf(next.design.motion) + 1) % motions.length];
      done.push(off ? 'tirei as animações' : 'mudei as animações para “' + P.GROUPS.motion[1][next.design.motion].toLowerCase() + '”');
    }
    if (/letras?|texto|fonte/.test(t) && has(t, 'maior|grande|aument')) { next.design.size = 'large'; done.push('aumentei os títulos'); }
    else if (/letras?|texto|fonte/.test(t) && has(t, 'menor|pequen|diminu')) { next.design.size = 'small'; done.push('diminuí os títulos'); }
    if (/bot(?:ao|oes)/.test(t) && has(t, 'redond|arredond')) { next.design.buttons = 'pill'; done.push('arredondei os botões'); }
    if (has(t, 'mais espaco|respir')) { next.design.space = 'airy'; done.push('dei mais espaço entre as partes'); }

    /* contatos e lista de itens escritos pela pessoa */
    if (Object.keys(x.contact).length) { Object.assign(next.contact, x.contact); if (!next.sections.some(function (s) { return s.type === 'contact'; })) insert(next, 'contact'); done.push('coloquei os seus contatos'); }
    if (x.items.length) {
      var target = next.sections.find(function (s) { return s.type === (has(t, 'servic') ? 'features' : 'catalog'); }) || next.sections.find(function (s) { return s.items.length; });
      if (target) { P.reorderItems(target, x.items.map(function (n) { return target.items.indexOf(n); })); target.items = x.items.slice(0, P.MAX.items); target.details = x.items.map(function (n, i) { return target.details[i] || ''; }); g.items = x.items; done.push('atualizei a lista de “' + target.heading + '”'); }
    }

    /* gráficos: os números que a pessoa escreveu, ou um exemplo avisado */
    var graph = next.sections.find(function (s) { return s.type === 'chart'; }), form = first(FORMS, t), said = false;
    if (x.pieces.indexOf('chart') >= 0 && !new RegExp(REMOVE + '[^.;,]*grafic').test(t)) {
      var where = /secao (?:de |do |da |dos |das |sobre )?["“]?([a-z]+(?: [a-z]+)?)/.exec(t), near = where && where[1].split(' ')[0];
      if (graph && x.points.length) { graph.points = x.points; graph.layout = chartLook(t, x.points); done.push('atualizei os números do gráfico'); said = true; }
      else if (graph && form && graph.layout !== form) { graph.layout = form; done.push('mudei o gráfico para “' + P.LAYOUT_NAMES[form].toLowerCase() + '”'); said = true; }
      else if (!graph && next.sections.length < P.MAX.sections && (has(t, ADD) || x.points.length)) {
        var beside = near ? next.sections.findIndex(function (s) { return s.type !== 'hero' && plain(s.heading).indexOf(near) >= 0; }) : -1;
        insert(next, 'chart');
        graph = next.sections.find(function (s) { return s.type === 'chart'; });
        if (beside >= 0) { next.sections.splice(next.sections.indexOf(graph), 1); next.sections.splice(beside + 1, 0, graph); graph.page = next.sections[beside].page; graph.heading = 'Em números'; }
        graph.points = x.points; graph.layout = chartLook(t, x.points);
        done.push(x.points.length ? 'coloquei os seus números em um gráfico' : 'incluí a seção de gráficos com um exemplo: escreva os seus números em “Personalizar”, porque o exemplo não vai para o site publicado');
        said = true;
      }
    }

    /* seções e páginas, uma parte da frase de cada vez */
    t.split(/[.;,\n]|\se\s(?=(?:tir|remov|apag|exclu|adicion|coloc|inclu|cri|ponh)\w*)/).forEach(function (part) {
      var kinds = pieces(part).filter(function (k) { return k !== 'chart' || !said; }), page = /pagina/.test(part);
      if (has(part, REMOVE)) {
        if (page && next.pages.length) { var n = next.pages.findIndex(function (q, i) { return i && part.indexOf(plain(q)) >= 0; }); if (n > 0) { done.push('tirei a página ' + next.pages[n]); P.removePage(next, n); return; } }
        kinds.forEach(function (k) {
          var before = next.sections.length;
          next.sections = next.sections.filter(function (s) { return s.type !== k; });
          if (next.sections.length < before) done.push('tirei a seção ' + label(k).toLowerCase());
        });
        return;
      }
      if (!page && !has(part, ADD)) return;
      if (page && !kinds.length && has(part, ADD)) kinds = ['about'];
      kinds.forEach(function (k) {
        if (x.items.length && !page && next.sections.some(function (s) { return s.type === k; })) return;
        if (Object.keys(x.contact).length && (k === 'contact' || k === 'place') && !page) return;
        if (page) {
          if (next.pages.length >= P.MAX.pages) { done.push('não incluí mais páginas: o limite é ' + P.MAX.pages); return; }
          if (!next.pages.length) { next.pages = ['Início']; next.sections.forEach(function (s) { s.page = 0; }); }
          var title = { catalog: 'Produtos', features: 'Serviços', about: 'Sobre', gallery: 'Galeria', contact: 'Contato', faq: 'Dúvidas', prices: 'Preços', store: 'Loja', team: 'Equipe' }[k] || label(k);
          if (next.pages.indexOf(title) >= 0) { done.push('a página ' + title + ' já existe'); return; }
          next.pages.push(title);
          var old = next.sections.find(function (s) { return s.type === k && k !== 'contact'; });
          if (old && next.sections.filter(function (s) { return s.page === 0; }).length > 2) old.page = next.pages.length - 1; else insert(next, k, next.pages.length - 1);
          done.push('criei a página ' + title);
        } else if (next.sections.length >= P.MAX.sections) done.push('não incluí mais seções: o limite é ' + P.MAX.sections);
        else if (next.sections.some(function (s) { return s.type === k; }) && ['catalog', 'gallery', 'features'].indexOf(k) < 0) done.push('a seção ' + label(k).toLowerCase() + ' já está no site');
        else { insert(next, k); done.push('incluí a seção ' + label(k).toLowerCase() + (k === 'testimonials' ? ' (escreva nela só depoimentos de verdade)' : '')); }
      });
    });

    var pictures = photos(next, text, files);
    if (pictures) done.push(pictures);
    if (!done.length) {
      if (has(t, MONEY)) return { say: 'Criar e mudar não custa nada. O valor para colocar no ar aparece em “Publicar no ar”, antes de qualquer pagamento.', chips: EDITS() };
      return { say: 'Esse pedido precisa da inteligência artificial, que ainda não está ligada no site. O seu projeto não mudou.\n\nNo modo guiado eu consigo trocar o visual, as cores e o nome, incluir ou tirar seções e páginas, e colocar contatos, listas de produtos e fotos. Textos e detalhes você muda em “Personalizar”.', chips: EDITS() };
    }
    next = P.clean(next);
    var sheet = team(c, g.key);
    sheet.construtora = done.join('; ');
    return { team: sheet, change: next, label: text, say: 'Pronto: ' + done.join('; ') + '.', chips: EDITS() };
  }
  /* fotos anexadas entram no site: logotipo, abertura e depois os espaços do catálogo e da galeria */
  function photos(p, text, files) {
    var list = (files || []).filter(function (f) { return f.src; }), t = plain(text || '');
    if (!list.length) return '';
    if (has(t, 'logo')) { p.logo = list[0].src; return 'coloquei o seu logotipo'; }
    var n = 0, hero = p.sections.find(function (s) { return s.type === 'hero'; });
    list.forEach(function (f) {
      if (hero && (!hero.img || has(t, 'capa|abertura|principal|fundo')) && !hero.lksNew) { hero.img = f.src; hero.lksNew = true; n++; return; }
      p.sections.some(function (s) {
        if (s.type !== 'catalog' && s.type !== 'gallery') return false;
        for (var i = 0; i < s.items.length; i++) if (!s.imgs[i]) { s.imgs[i] = f.src; n++; return true; }
        return false;
      });
    });
    if (hero) delete hero.lksNew;
    return n ? 'coloquei ' + (n === 1 ? 'a sua foto' : 'as suas ' + n + ' fotos') + ' no site' : '';
  }

  /** Responde uma mensagem. { say, chips, team?, project? (site novo), change? (site mudado), undo? } */
  function answer(c, text, files) {
    var words = (text || '') + (files || []).map(function (f) { return f.kind === 'text' && f.data ? '\n' + f.data : ''; }).join('');
    var tip = !(files || []).length && doubt(words);
    if (tip) return { say: tip, chips: c.project ? EDITS() : chips(['Restaurante', 'Loja', 'Portfólio', 'Página de vendas']) };
    var out = c.project ? edit(c, words, files) : start(c, words);
    if (out.project) photos(out.project, words, c.msgs.reduce(function (all, m) { return all.concat(m.files || []); }, []));
    if ((files || []).some(function (f) { return f.kind === 'pdf'; })) out.say += '\n\nO PDF ficou guardado na conversa, mas só a inteligência artificial consegue ler o que está nele.';
    return out;
  }

  LKS.guiado = {
    answer: answer,
    read: read,
    /* rascunho guardado das antigas "IAs da LKS" */
    fromDraft: function (s, key) {
      var p = R.build({ name: s.name, type: s.type, other: s.other, parts: s.parts.filter(function (k) { return k !== 'place'; }), contact: {} }, key);
      var guide = { name: s.name, type: s.type, other: s.other, shape: '', mood: s.mood, style: '', color: '', dark: false, pieces: [], items: [], contact: {}, asked: { name: true, mood: true }, waiting: '', used: [key], key: key };
      LKS.estudio.open([{ title: p.title, project: p, siteAt: 2, version: 1, guide: guide, chips: EDITS(), team: { web: R.kind(guide) + '; nome: ' + s.name, criativa: look(guide, key), construtora: p.sections.length + ' seções' },
        msgs: [{ mine: true, text: 'Continuar o rascunho de ' + s.name + '.' }, { mine: false, text: 'O rascunho que você montou com a equipe está aqui embaixo. Diga o que quer mudar, ou toque em “Personalizar” para colocar os seus textos, fotos e contatos.' }] }]);
    }
  };
})();
