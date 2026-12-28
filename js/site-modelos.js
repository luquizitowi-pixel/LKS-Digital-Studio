/* Capas dos modelos de site, no estilo de catálogo impresso e portfólio. Aqui ficam as peças e a escolha das fotos ilustrativas;
   o desenho de cada capa está em css/site.css. Usado no navegador e no servidor. Fotos de uso livre: docs/plataforma/FOTOS.md. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.LKS.modelos = make();
})(typeof window === 'undefined' ? this : window, function () {
  'use strict';

  /* capa -> [molduras de foto, blocos de cor] */
  var COVERS = { corte: [1, 4], bloco: [2, 5], trio: [3, 3], hexa: [2, 5], arco: [2, 4], paralelo: [3, 4], curva: [2, 4], vertical: [1, 4], grade: [3, 4], mesa: [1, 4], faixa: [1, 4], circulos: [3, 5], janela: [1, 4], noite: [1, 4], livro: [3, 6],
    quadro: [1, 4], coluna: [3, 3], esquadro: [2, 4], dobra: [3, 5], chanfro: [1, 4], setor: [2, 3], seta: [1, 3], prateleira: [3, 4], tarja: [2, 3], moldura: [2, 4], capa: [2, 5], escada: [3, 4], suico: [2, 4], diagonal: [1, 3],
    xadrez: [2, 3], panorama: [3, 3], cartela: [1, 6], parede: [2, 3], marcador: [1, 3], planta: [1, 4], pasta: [2, 4], sobreposto: [2, 3], sanfona: [2, 3], postal: [2, 4], lombadas: [1, 5], mural: [3, 3] };

  /* Ramo -> palavras que o identificam no texto do próprio site. As fotos são assets/modelos/<ramo>-1 a 5. A primeira palavra encontrada decide. */
  var THEMES = [
    ['farmacia', 'farm[aá]c|drogari|rem[eé]dio|manipula[çc]'], ['livraria', 'livro|livrari|sebo\\b|editora|biblioteca'], ['bicicleta', 'bicicl|bike|ciclis|pedal|pedale'], ['massa', 'massas?\\b|cantina|italian|pizza|lasanha|macarr'],
    ['peixe', 'peix(?:aria|es\\b)|frutos do mar|camar[ãa]o|pescad|bacalha'], ['queijo', 'queij|emp[oó]rio|latic[ií]n|mercearia|azeite|supermerc|mercadinho'], ['cha', 'ch[aá]s?(?![a-zà-ú])|infus'], ['ceramica', 'cer[aâ]mica|olaria|artesanato|lou[çc]as?\\b'],
    ['marmore', 'm[aá]rmore|marmorari|granito|banheir|porcelanato|revestimento'], ['seguranca', 'c[aâ]meras? de seguran|seguran[çc]a eletr|alarme|monitoramento|portaria|vigil[aâ]n|fechadura'], ['piscina', 'piscina|nata[çc]'],
    ['aviao', 'ag[eê]ncia de viage|passage(?:m|ns) a[eé]rea|cruzeiro|interc[aâ]mbio|a[eé]reo|avia[çc]'], ['escritorio', 'cowork|salas? de reuni|salas? comercia|escrit[oó]rio compart'], ['ferramenta', 'ferrament|ferragen|material de constru|hidr[aá]ulic|parafus'],
    ['japones', 'sushi|japon|temaki|sashimi|yakisoba|oriental'], ['carne', 'churrasc|parrill|carnes?\\b|a[çc]oug|steak|costela|picanha|grelhad'], ['vinho', 'vinh|vin[ií]col|adega|enotec|sommelier|wine|uvas?\\b'], ['bar', 'bar\\b|drink|coquet|cervej|chopp|pub\\b|whisk'],
    ['odonto', 'odont|dentist|dental|ortodon|implante|sorriso|clareamento'], ['optica', '[oó]p?tica|[oó]culos|lentes?\\b|eyewear'], ['alfaiate', 'alfaiat|ternos?\\b|camisaria|smoking'], ['calcado', 'cal[çc]ad|sapat|t[eê]nis\\b|sand[aá]li|botas?\\b|shoe'],
    ['planejado', 'planejad|sob medida para cozinha|modulad|arm[aá]rio|closet'], ['luz', 'ilumina[çc]|lumin[aá]ri|lustre|abajur|lighting'], ['imovel', 'im[oó]ve|imobili|corretor|apartament|condom[ií]nio|loteament|real estate'],
    ['ensino', 'cursos?\\b|col[eé]gio|faculdade|universid|ensino|aulas?\\b|idioma|ingl[eê]s|vestibular'], ['financas', 'financ|finan[çc]a|cont[aá]bil|contador|investiment|seguros?\\b|tribut|imposto'], ['musica', 'm[uú]sic|viol[ãa]o|piano|guitarra'],
    ['yoga', 'yoga|ioga|pilates|medita[çc]'], ['hotel', 'hotel|hot[eé]is|resort|su[ií]te|hosped'], ['nautica', 'n[aá]utic|barco|lancha|iate|veleiro|mergulho'], ['moto', 'motos?\\b|motoc'], ['flores', 'flores\\b|floric|florist|buqu[eê]|arranjo'],
    ['energia', 'energia|solar\\b|fotovolta|e[oó]lic|eletricist'], ['logistica', 'log[ií]stic|transport|fretes?\\b|cargas?\\b|mudan[çc]as\\b|armaz[eé]m|armazenage'], ['industria', 'ind[uú]stri|metal[uú]rg|usinage|solda|caldeir|f[aá]brica'], ['limpeza', 'limpeza predial|higieniza|faxin|diarista|limpeza|cleaning'],
    ['audio', 'eletr[oô]nic|fones?\\b|caixa de som|gadget|smartwatch|assist[eê]ncia t[eé]cnica|headphone'],
    ['burger', 'hamb[uú]rg|burger|lanch|batata frita|hot ?dog|fast food'], ['sorvete', 'sorvet|gelat|a[çc]a[ií]|ice cream|milk ?shake'],
    ['doces', 'confeit|doce|bolo|brigadeir|cupcake|cake|dessert|sobremesa'], ['padaria', 'padar|p[ãa]o|p[ãa]es|bakery|bread|croissant|fermenta'],
    ['cafe', 'caf[eé]|cafeteria|coffee|espresso|barista'], ['restaurante', 'restaurant|gastronom|cozinha|chef|almo[çc]o|jantar|marmit|prato|food|bistr[oô]'],
    ['barba', 'barb|navalha|corte masculino'], ['joia', 'joia|joalher|rel[oó]gio|relojoar|alian[çc]a|jewel|watch|semijoia'],
    ['beleza', 'beleza|est[eé]tic|sal[ãa]o|cabel|manicure|unha|maqui|skin|spa\\b|massag|beauty|c[ií]lio|sobrancelha'], ['academia', 'academia|muscula|treino|fitness|crossfit|personal|gym|esporte'],
    ['pet', 'pet\\b|pet ?shop|cachorr|gato|veterin|banho e tosa|dog|puppy'], ['saude', 'sa[uú]de|cl[ií]nic|m[eé]dic|psic[oó]|fisio|nutri|health|enferm|consult[oó]rio'],
    ['juridico', 'advoca|advogad|jur[ií]dic|direito|law|cart[oó]rio'], ['infantil', 'infantil|crian[çc]a|escola|creche|brinqued|beb[eê]|kids|toys'],
    ['festa', 'festa|evento|casament|bal[ãa]o|bal[õo]es|buffet|anivers[aá]rio|wedding|party|decora[çc][ãa]o de'], ['foto', 'fotogr|photograph|filmag|audiovisual|ensaio|c[aâ]mera'],
    ['carro', 'carro|auto\\b|automo|oficina|mec[aâ]nic|ve[ií]cul|lava ?jato|pneu|car\\b|garage'], ['casa', 'm[oó]ve[il]|sof[aá]|interior|decora|marcenar|cortina|estofad|furniture|colch'],
    ['moda', 'moda|roupa|loja de|vestid|boutique|camis|bolsa|fashion|clothes|brech[oó]|costur'],
    ['obra', 'constru|engenhar|arquitet|obra|reforma|pedreir|building|house|empreiteir'], ['viagem', 'viage|viajar|turism|pousada|praia|passeio|trilha|travel|beach|chal[eé]'],
    ['agro', 'agro|fazend|s[ií]tio|horta|planta|jardin|jardim|colheita|farm\\b|hortifruti|org[aâ]nic|rural|garden'],
    ['tec', 'tecnolog|software|sistema|inform[aá]tic|aplicativo|computador|celular|site|digital|laptop|technology|internet'],
  ].map(function (t) { return [t[0], new RegExp('(?:^|[^a-zà-ú])(?:' + t[1] + ')', 'gi')]; });
  var HOW_MANY = 5;

  function theme(project) {
    /* o nome e a abertura valem mais que o resto do texto */
    var first = project.sections.find(function (s) { return s.type === 'hero'; }) || {};
    var texts = [[[project.title, project.tagline, first.heading, first.photo].join(' . '), 4], [project.sections.map(function (s) { return [s.heading, s.body].concat(s.items, s.photos || []).join(' . '); }).join(' . '), 1]];
    var best = ['negocio', 0];
    THEMES.forEach(function (t) {
      var n = texts.reduce(function (sum, x) { return sum + (x[0].match(t[1]) || []).length * x[1]; }, 0);
      if (n > best[1]) best = [t[0], n];
    });
    return best[0];
  }
  /** Nome da foto número n (a contar do zero) do ramo: 0 a 2 são as da capa. As seções usam primeiro as que a capa não mostrou. */
  function photo(name, n) { return name + '-' + (n < 3 ? n + 1 : [4, 5, 2, 3, 1][(n - 3) % HOW_MANY]); }

  /* As duas primeiras fotos de cada ramo têm uma versão maior (nome + "g"), tirada do original. Larguras em pixels das que não são 900 e 1800. */
  var WIDTHS = { 'alfaiate-1': [600, 1200], 'audio-2': [595, 1191], 'carne-1': [719, 1439], 'cha-2': [600, 1200], 'doces-1': [720, 1440], 'flores-2': [600, 1200], 'luz-1': [600, 1200], 'luz-2': [675, 1350], 'sorvete-2': [600, 1200], 'vinho-2': [600, 1200] };
  function big(name) { return /-[12]$/.test(name) ? WIDTHS[name] || [900, 1800] : null; }

  /** Monta a capa. pictures: função que devolve a foto de cada moldura. */
  function cover(document, model, title, pictures) {
    var kind = COVERS[model.cover], box = document.createElement('div'), i;
    function piece(tag, name, text) { var n = document.createElement(tag); n.className = name; if (text) n.textContent = text; box.appendChild(n); return n; }
    box.className = 'site-cover';
    for (i = 1; i <= kind[1]; i++) piece('i', 'cs s' + i).setAttribute('aria-hidden', 'true');
    for (i = 1; i <= kind[0]; i++) piece('span', 'cf f' + i).appendChild(pictures(i - 1));
    piece('b', 'cv', title).setAttribute('aria-hidden', 'true');
    return box;
  }
  return { cover: cover, theme: theme, photo: photo, big: big, themes: THEMES.map(function (t) { return t[0]; }).concat('negocio'), COUNT: HOW_MANY };
});
