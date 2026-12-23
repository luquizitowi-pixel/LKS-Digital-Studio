/* Catálogo de modelos prontos, com prévia em movimento. Todos estão incluídos: nenhum é cobrado à parte. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, T = LKS.tela, S = LKS.estudio;
  if (!P || !S || !P.MODELS) return;
  var el = T.el, button = T.button;
  /* Exemplo de cada modelo: nome, título, frase e três itens. Só aparece na prévia; o site da pessoa tem os textos dela. */
  var SAMPLES = {
    rubro: ['Garagem Norte', 'Seu carro pronto para a estrada', 'Revisão completa e orçamento explicado item por item.', 'Troca de óleo|Lavagem|Revisão'],
    folio: ['Luz de Agosto', 'Fotografias que contam a sua história', 'Ensaios, casamentos e marcas, com entrega em álbum.', 'Produtos e marcas|Ambientes|Álbum impresso'],
    colecao: ['Casa Linho', 'Móveis para viver bem todos os dias', 'Sofás, poltronas e mesas feitos sob medida.', 'Sala de estar|Sofás|Poltronas'],
    colmeia: ['Traço Obras', 'Do primeiro traço à entrega da chave', 'Projeto e obra acompanhados pela mesma equipe.', 'Construção|Casas|Prédios'],
    arcada: ['Estúdio Flor de Sal', 'Beleza com calma e cuidado', 'Tratamentos de pele, massagens e maquiagem.', 'Massagem|Limpeza de pele|Maquiagem'],
    compasso: ['Pulso Treino', 'Seu ritmo. Sua força.', 'Treino acompanhado de perto, para qualquer nível.', 'Sala completa|Treino livre|Musculação'],
    orbe: ['Clínica Bem Cuidar', 'Saúde que começa por escutar você', 'Consultas com calma, em um lugar tranquilo.', 'Exames|Repouso|Consultas'],
    lombada: ['Nó Sistemas', 'Tecnologia que trabalha por você', 'Sistemas simples para o dia a dia da empresa.', 'Consultoria|Sistemas|Manutenção'],
    mostruario: ['Loja Varal', 'Roupa boa, sem complicação', 'Peças novas toda semana, para usar muito.', 'Camisetas|Camisas|Casacos'],
    balcao: ['Café da Esquina', 'Um café para ficar mais um pouco', 'Grãos torrados na semana, coados na hora.', 'Café em grãos|Café com leite|Café para viagem'],
    cardapio: ['Brasa 21', 'Hambúrguer no ponto, do seu jeito', 'Pão da casa, carne fresca e batata crocante.', 'Batata frita|Minis da casa|Hambúrguer clássico'],
    bolhas: ['Salão Aurora', 'O seu evento, do convite ao brinde', 'Festas e casamentos com equipe própria do início ao fim.', 'Jantares|Shows|Decoração'],
    quintal: ['Quintal dos Bichos', 'Eles merecem um dia feliz', 'Banho, tosa e creche para cachorro e gato.', 'Filhotes|Gatos|Cachorros'],
    parecer: ['Moraes & Lima', 'Clareza para decidir com segurança', 'Advocacia próxima, em linguagem simples.', 'Contratos|Empresas|Família'],
    fermento: ['Pão da Vila', 'Pão quentinho, do forno para a mesa', 'Fermentação natural e receita de família.', 'Doces da vitrine|Pão de campanha|Croissant'],
    mostarda: ['Oficina Jatobá', 'Móveis com história e madeira boa', 'Peças de marcenaria para sala, quarto e varanda.', 'Sala de estar|Sofás|Poltronas'],
    litoral: ['Pousada Maré Mansa', 'Acorde de frente para o mar', 'Quartos a poucos passos da praia.', 'Trilha da serra|Passeio de barco|Piscina'],
    atelie: ['Ateliê Dona Rosa', 'Bolos que viram lembrança', 'Doces e bolos feitos à mão, um de cada vez.', 'Taças de morango|Bolo de festa|Bolo de chocolate'],
    laminas: ['Prumo Arquitetura', 'Casas que abrem espaço para a luz', 'Arquitetura e obra do início ao fim.', 'Obras|Casas|Prédios'],
    relojoaria: ['Aurum', 'O tempo, bem guardado', 'Joias e relógios escolhidos um a um.', 'Colares|Cronógrafos|Relógios clássicos'],
    casanobre: ['Restaurante Jardim', 'Mesa posta, noite sem pressa', 'Cozinha autoral para poucas mesas por noite.', 'Prato da noite|Mesas no deque|Para dividir'],
    revista: ['Maison Clara', 'A coleção que você vai querer guardar', 'Moda feita em pequenas quantidades.', 'Camisetas|Camisas|Casacos'],
    cobre: ['Vértice Engenharia', 'Construção com precisão e palavra', 'Prédios, casas e galpões entregues no prazo.', 'Obras|Casas|Prédios'],
    vertice: ['Porto Sul Transportes', 'Sua carga no destino, no prazo combinado', 'Transporte, armazenagem e entrega com rastreio.', 'Portos|Armazenagem|Frota própria'],
    carbono: ['Rota 7 Motos', 'Motos revisadas, prontas para a estrada', 'Venda, troca e oficina no mesmo endereço.', 'Esportivas|Custom|Clássicas'],
    memorial: ['Prado & Reis Advocacia', 'Orientação jurídica com clareza e presença', 'Direito civil, empresarial e de família.', 'Contratos|Empresas|Família'],
    residencial: ['Morada Imóveis', 'O endereço certo para a sua próxima fase', 'Apartamentos, casas e terrenos com visita marcada.', 'Apartamentos|Decorados|Casas'],
    colunata: ['Lume Iluminação', 'Luz desenhada para cada ambiente', 'Luminárias, pendentes e projeto completo.', 'Linha branca|Sala de jantar|Pendentes'],
    persiana: ['Instituto Saber', 'Cursos que abrem a próxima porta', 'Turmas pequenas, professores presentes e certificado.', 'Graduação|Aulas presenciais|Grupos de estudo'],
    esquadro: ['Horizonte Solar', 'Energia solar que se paga com o tempo', 'Projeto, instalação e acompanhamento da geração.', 'Energia eólica|Usinas|Telhado solar'],
    gabarito: ['Metalúrgica Forja', 'Peças sob medida, com tolerância conferida', 'Usinagem, solda e montagem industrial.', 'Peças usinadas|Projetos|Tubulação'],
    triptico: ['Vinícola Serra Alta', 'Vinhos com o sotaque da nossa terra', 'Visita às videiras e degustação guiada.', 'Colheita|Degustação|Rosés'],
    prospecto: ['Sorriso Pleno Odontologia', 'Seu sorriso cuidado em cada detalhe', 'Dentistas de todas as especialidades em um só lugar.', 'Avaliação|Clareamento|Implantes'],
    bisel: ['Eixo Eletrônicos', 'Som e imagem no seu melhor', 'Fones, câmeras e assistência técnica própria.', 'Câmeras|Fones sem fio|Fones de estúdio'],
    facetado: ['Fogo Alto Churrascaria', 'Carne no ponto, brasa de verdade', 'Cortes nobres assados devagar na lenha.', 'Contrafilé|Tábua para dividir|Costela'],
    quadrante: ['Estúdio Equilíbrio Yoga', 'Mais fôlego para o seu dia', 'Aulas de yoga e pilates em turmas pequenas.', 'Meditação|Yoga ao ar livre|Alongamento'],
    hemisferio: ['Marés Náutica', 'O mar mais perto de você', 'Lanchas, veleiros e passeios com tripulação.', 'Lanchas|Passeios|Veleiros'],
    vetor: ['Expresso Atlas Logística', 'Do armazém à porta do cliente', 'Frota própria e entrega em todo o estado.', 'Portos|Armazenagem|Frota própria'],
    rumo: ['Campo Forte Agro', 'Tecnologia que rende mais por hectare', 'Sementes, insumos e agrônomo ao seu lado.', 'Mudas|Orgânicos|Colheita'],
    prateleira: ['Óptica Clara', 'Óculos que combinam com o seu rosto', 'Armações, lentes e exame com hora marcada.', 'Solares|Esportivos|Armações de metal'],
    indice: ['Couro Nobre Calçados', 'Sapatos feitos para durar', 'Couro legítimo e solado que se troca.', 'Sapatos de festa|Linha casual|Botas'],
    tarja: ['Balanço Certo Contabilidade', 'Contas em dia, decisões melhores', 'Contabilidade e finanças para pequenas empresas.', 'Investimentos|Planejamento|Consultoria'],
    painel: ['Brilho Limpeza Predial', 'Ambientes limpos, rotina sem preocupação', 'Equipe treinada para empresas e condomínios.', 'Carpetes|Vidros|Pisos'],
    suico: ['Estúdio Grade', 'Projeto claro, resultado exato', 'Sistemas e sites com desenho cuidadoso.', 'Consultoria|Sistemas|Manutenção'],
    reticula: ['Olhar Direto Fotografia', 'Imagens que explicam a sua marca', 'Fotografia de produto, retrato e arquitetura.', 'Produtos e marcas|Ambientes|Álbum impresso'],
    degraus: ['Colégio Avançar', 'Ensino que acompanha cada aluno', 'Do fundamental ao vestibular, com reforço incluído.', 'Graduação|Aulas presenciais|Grupos de estudo'],
    dossie: ['Casa Alta Imóveis', 'Imóveis escolhidos com critério', 'Curadoria de casas e apartamentos na cidade.', 'Apartamentos|Decorados|Casas'],
    passe: ['Jardim de Inverno', 'Flores para dizer o que importa', 'Buquês e arranjos montados na hora.', 'Girassóis|Presentes|Tulipas'],
    diptico: ['Pele & Calma Estética', 'Cuidado de pele com tempo e técnica', 'Tratamentos pensados para cada pessoa.', 'Massagem|Limpeza de pele|Maquiagem'],
    encadernado: ['Marcenaria Veio', 'Ambientes planejados até o último detalhe', 'Cozinhas planejadas e closets sob medida.', 'Cozinhas|Banheiros|Cozinha com ilha'],
    edicao: ['Loja Trama', 'A nova coleção chegou', 'Roupas de corte limpo, em tecido natural.', 'Camisetas|Camisas|Casacos'],
    oliva: ['Sítio Boa Terra', 'Da horta para a sua mesa', 'Orgânicos colhidos no dia e entregues em casa.', 'Mudas|Orgânicos|Colheita'],
    cais: ['Marina Azul Passeios', 'Um dia no mar, sem pressa', 'Passeios de barco com tripulação e almoço a bordo.', 'Trilha da serra|Passeio de barco|Piscina'],
    hospede: ['Hotel Alameda', 'Durma bem no centro de tudo', 'Quartos silenciosos e café da manhã completo.', 'Piscina|Suíte master|Quarto duplo'],
    tabua: ['Casa da Costela', 'Assado lento, mesa cheia', 'Costela de doze horas e cortes na tábua.', 'Contrafilé|Tábua para dividir|Costela'],
    partitura: ['Escola Compasso de Música', 'Música para tocar de verdade', 'Aulas de piano, violão e gravação em estúdio.', 'Gravação|Violão|Piano'],
    lapidado: ['Joalheria Quartzo', 'Peças que atravessam gerações', 'Joias e alianças feitas sob encomenda.', 'Colares|Cronógrafos|Relógios clássicos'],
    arquivo: ['Lacerda Cartório', 'Documentos resolvidos com segurança', 'Registros, escrituras e direito imobiliário.', 'Contratos|Empresas|Família'],
    terracota: ['Barro Vivo Interiores', 'Móveis que aquecem a casa', 'Peças de decoração feitas por artesãos.', 'Sala de estar|Sofás|Poltronas'],
    torra: ['Torra Clara Café', 'Café de origem, torrado na semana', 'Grãos selecionados e barista na casa.', 'Café em grãos|Café com leite|Café para viagem'],
    obsidiana: ['Ateliê Lustre', 'Luz como peça de arte', 'Luminárias de autor para casas e hotéis.', 'Linha branca|Sala de jantar|Pendentes'],
    alfaiataria: ['Alfaiataria Souto', 'O terno feito para o seu corpo', 'Sob medida, com três provas e tecido italiano.', 'Camisas|Linho|Ternos'],
    garrafeira: ['Adega Dom Lobo', 'Rótulos raros, conversa boa', 'Vinhos escolhidos por sommelier, taça a taça.', 'Colheita|Degustação|Rosés'],
    cobertura: ['Vista Alta Imóveis', 'Coberturas com a cidade aos pés', 'Imóveis de alto padrão, visita com hora marcada.', 'Apartamentos|Decorados|Casas'],
    penumbra: ['Bar Penumbra', 'Coquetéis para noites longas', 'Drinks clássicos e carta de whisky.', 'Coquetéis|Gim-tônica|Whisky'],
    omakase: ['Sushi Kaze', 'Peixe fresco, corte preciso', 'Balcão japonês para doze pessoas por noite.', 'Barca|Uramaki|Salmão'],
    timoneiro: ['Iates do Atlântico', 'Navegar é uma arte', 'Lanchas e iates com tripulação completa.', 'Lanchas|Passeios|Veleiros'],
    grandhotel: ['Grand Hotel Imperial', 'A cidade recebe você de braços abertos', 'Suítes, spa e jantar à luz de velas.', 'Piscina|Suíte master|Quarto duplo'],
    capital: ['Lastro Investimentos', 'Patrimônio cuidado com método', 'Consultoria financeira independente para famílias.', 'Investimentos|Planejamento|Consultoria'],
    exposicao: ['Ateliê Norte Arquitetura', 'Espaços feitos de luz e silêncio', 'Arquitetura residencial do estudo à obra.', 'Obras|Casas|Prédios'],
    aco: ['Usina Prisma', 'Precisão industrial em cada peça', 'Usinagem e soldagem para grandes projetos.', 'Peças usinadas|Projetos|Tubulação'],
    veludo: ['Espaço Âmbar', 'Beleza em tempo de spa', 'Massagens, estética e dia da noiva.', 'Massagem|Limpeza de pele|Maquiagem'],
    consultorio: ['Clínica Vértebra', 'Medicina com tempo para ouvir', 'Consultas longas e acompanhamento de perto.', 'Exames|Repouso|Consultas'],
    compendio: ['Livraria Página Dois', 'Livros para voltar sempre', 'Clássicos, lançamentos e um café no fundo.', 'Acervo|Lançamentos|Clássicos'],
    acervo: ['Barros & Nunes Advocacia', 'Experiência que se lê nos resultados', 'Direito do trabalho, civil e empresarial.', 'Contratos|Empresas|Família'],
    quadricula: ['Escala Engenharia', 'Obra planejada antes do primeiro tijolo', 'Projeto, cálculo e construção com prazo.', 'Obras|Casas|Prédios'],
    cota: ['Aqua Projetos', 'A piscina certa para o seu quintal', 'Piscinas de alvenaria, vinil e aquecimento.', 'Projetos sob medida|Aquecimento|Áreas de lazer'],
    almanaque: ['Empório da Serra', 'O melhor da roça na sua mesa', 'Queijos, azeites e produtos de pequenos produtores.', 'Hortifruti|Antepastos|Queijos azuis'],
    encaixe: ['Núcleo Coworking', 'O escritório pronto para começar', 'Coworking com salas de reunião e internet rápida.', 'Estações de trabalho|Salas privativas|Sala de reunião'],
    panorama: ['Rota Livre Turismo', 'Sua viagem resolvida do início ao fim', 'Turismo em grupo ou sob medida, com guia próprio.', 'Trilha da serra|Passeio de barco|Piscina'],
    travessa: ['Cantina Bela Massa', 'Massa fresca todo santo dia', 'Receita italiana, molho de panela e forno a lenha.', 'Pizzas|Espaguete|Massa fresca'],
    marcador: ['Guarda Certa Segurança', 'Proteção que trabalha dia e noite', 'Câmeras de segurança, alarme e monitoramento.', 'Câmeras|Centrais de alarme|Fechaduras digitais'],
    fita: ['Farmácia Bem Viver', 'Saúde perto, com quem explica', 'Farmácia de manipulação e entrega no bairro.', 'Organizadores|Manipulados|Genéricos'],
    fichario: ['Exata Contábil', 'Tudo em dia, tudo no lugar', 'Contabilidade, folha de pagamento e abertura de empresa.', 'Investimentos|Planejamento|Consultoria'],
    expediente: ['Prumo Reformas', 'Reforma com cronograma na mão', 'Engenharia e construção sem surpresa no preço.', 'Obras|Casas|Prédios'],
    sobreposto: ['Ciclo Norte', 'Pedale mais longe', 'Bicicletas, revisão e passeios em grupo.', 'Passeios em grupo|Urbanas|Speed'],
    duotom: ['Força Máxima', 'Treino sério, resultado visível', 'Academia completa com professor em todo horário.', 'Sala completa|Treino livre|Musculação'],
    sanfona: ['Peixaria Porto Velho', 'Do barco para a sua cozinha', 'Peixes e frutos do mar fresquinhos toda manhã.', 'Peixe inteiro|Pratos da casa|Camarão'],
    folhadupla: ['Studio Vila Nova', 'Realce o que já é seu', 'Cabelo, maquiagem e estética em um só lugar.', 'Massagem|Limpeza de pele|Maquiagem'],
    mural: ['Ferragens Aliança', 'Tudo para a sua obra em um balcão só', 'Ferramentas, elétrica e hidráulica com orientação.', 'Material elétrico|Ferramentas manuais|Martelos'],
    fachada: ['Horta Viva', 'Orgânicos colhidos para você', 'Cestas da horta entregues toda semana.', 'Mudas|Orgânicos|Colheita'],
    cartela: ['Tom Interiores', 'A casa no tom certo', 'Decoração, móveis e consultoria de cores.', 'Sala de estar|Sofás|Poltronas'],
    amostras: ['Pedra & Forma', 'Banheiros e cozinhas em pedra natural', 'Mármore e granito cortados sob medida.', 'Banheiros|Cozinhas|Ambientes'],
    remetente: ['Pousada Mirante', 'Mande notícias daqui', 'Pousada na serra, com café da manhã e trilhas.', 'Trilha da serra|Passeio de barco|Piscina'],
    perspectiva: ['Norte Imobiliária', 'Veja a sua casa de outro ângulo', 'Venda e aluguel de imóveis com fotos de verdade.', 'Apartamentos|Decorados|Casas'],
    corredor: ['Lógica Sistemas', 'Tecnologia que simplifica a rotina', 'Software de gestão e suporte por pessoas.', 'Consultoria|Sistemas|Manutenção'],
    menucasa: ['Restaurante Sobral', 'Comida de verdade, servida com calma', 'Cozinha brasileira com ingredientes da estação.', 'Prato da noite|Mesas no deque|Para dividir'],
    ceramista: ['Cerâmica Alvorada', 'Peças feitas no torno, uma a uma', 'Cerâmica utilitária e oficinas aos sábados.', 'Xícaras|Oficinas|Peças no torno'],
    infusao: ['Casa de Chá Camélia', 'Uma pausa com perfume de folhas', 'Chás especiais, infusões e bolos do dia.', 'Infusões|Chá da tarde|Chá preto'],
    herbario: ['Flor de Laranjeira', 'Buquês com a cara de quem recebe', 'Floricultura com entrega no mesmo dia.', 'Girassóis|Presentes|Tulipas'],
    oficio: ['Oficina do Couro', 'Calçados com costura à mão', 'Sapatos e botas feitos por quem entende.', 'Sapatos de festa|Linha casual|Botas'],
    itinerario: ['Caminhos do Sul', 'Viaje devagar, veja mais', 'Roteiros de turismo em grupos pequenos.', 'Trilha da serra|Passeio de barco|Piscina'],
    antiquario: ['Sebo do Largo', 'Livros com história dentro e fora', 'Edições raras, usados e novidades.', 'Acervo|Lançamentos|Clássicos'],
    cartavinhos: ['Vinhos da Colina', 'Cada safra, uma conversa', 'Adega com degustação às sextas.', 'Colheita|Degustação|Rosés'],
    paleta: ['Retina Fotografia', 'Retratos com luz natural', 'Ensaios e fotografia de família no estúdio.', 'Produtos e marcas|Ambientes|Álbum impresso'],
    despensa: ['Armazém Dona Lina', 'Queijos, conservas e boas histórias', 'Empório com seleção de produtores da região.', 'Hortifruti|Antepastos|Queijos azuis'],
    hidro: ['Azul Piscinas', 'Verão o ano inteiro em casa', 'Construção, aquecimento e manutenção de piscinas.', 'Projetos sob medida|Aquecimento|Áreas de lazer'],
    ateneu: ['Colégio São Bento', 'Formação para a vida toda', 'Ensino bilíngue e aulas de arte e ciência.', 'Graduação|Aulas presenciais|Grupos de estudo'],
    brasao: ['Solar das Acácias', 'Casamentos em um jardim centenário', 'Espaço para festa, buffet e cerimônia ao ar livre.', 'Recepções|Shows|Cerimônias'],
    trilho: ['Módulo Planejados', 'Cada centímetro bem pensado', 'Armários, cozinhas e closets planejados.', 'Cozinhas|Banheiros|Cozinha com ilha'],
    hangar: ['Altitude Táxi Aéreo', 'O seu tempo voa com você', 'Voos fretados e aviação executiva.', 'Passagens aéreas|Roteiros prontos|Voos fretados'],
    gabinete: ['Vasconcelos Advogados', 'Tradição em causas difíceis', 'Advocacia empresarial e tributária.', 'Contratos|Empresas|Família'],
    mirante: ['Mirante Residências', 'More onde a vista começa', 'Apartamentos de alto padrão à beira-mar.', 'Apartamentos|Decorados|Casas'],
    ourives: ['Ourivesaria Leal', 'Ouro trabalhado à mão', 'Joias e alianças com certificado.', 'Colares|Cronógrafos|Relógios clássicos'],
    nocturno: ['Taberna Nove', 'A noite começa no balcão', 'Bar de coquetéis autorais e petiscos.', 'Coquetéis|Gim-tônica|Whisky'],
    calacata: ['Marmoraria Alto Relevo', 'A pedra que define o ambiente', 'Mármore importado para banheiros e cozinhas.', 'Banheiros|Cozinhas|Ambientes'],
    cruzeiro: ['Atlântica Iates', 'O horizonte é seu', 'Passeios de iate com chef a bordo.', 'Lanchas|Passeios|Veleiros'],
    diretoria: ['Prisma Consultoria', 'Decisões claras para empresas sérias', 'Gestão, estratégia e finanças corporativas.', 'Investimentos|Planejamento|Consultoria'],
    provafinal: ['Maison Duarte', 'Sob medida, sem pressa', 'Alfaiataria e ternos para noivos.', 'Camisas|Linho|Ternos'],
    jardimreal: ['Quinta do Lago', 'O cenário do seu grande dia', 'Casamentos e eventos à beira do lago.', 'Recepções|Shows|Cerimônias'],
    trufa: ['Doceria Belmonte', 'Doces para ocasiões raras', 'Bolos e sobremesas de confeitaria fina.', 'Taças de morango|Bolo de festa|Bolo de chocolate'],
    seda: ['Casa Amélie', 'Vestir-se é um ritual', 'Moda feminina em seda e linho.', 'Camisetas|Camisas|Casacos'],
    arranhaceu: ['Torre Norte', 'Construímos o próximo horizonte', 'Incorporação e construção de edifícios.', 'Obras|Casas|Prédios'],
    sentinela: ['Forte Sentinela', 'Tranquilidade vigiada 24 horas', 'Portaria remota, câmeras de segurança e alarme.', 'Câmeras|Centrais de alarme|Fechaduras digitais']
  };
  /* Tipo de negócio -> ramos dos modelos que combinam com ele */
  var AREAS = [['', 'Todos os negócios', ''], ['comida', 'Comida e bebida', 'padaria confeitaria cafeteria hamburgueria sorveteria restaurante'], ['moda', 'Moda, joias e beleza', 'moda joalheria barbearia beleza'], ['saude', 'Saúde, esporte e pet', 'saude academia pet'],
    ['casa', 'Imóveis, casa e obra', 'imoveis'], ['empresa', 'Empresas, direito e finanças', 'juridico tecnologia'], ['auto', 'Veículos e oficina', 'automotivo'], ['ensino', 'Escolas e cursos', 'infantil'], ['eventos', 'Eventos e viagens', 'eventos turismo'], ['campo', 'Campo e natureza', 'agro']];
  var FILTERS = [['', 'Todos'], ['classico', 'Clássicos'], ['especial', 'Coleção especial'], ['premium', 'Coleção premium']];
  var TITLES = { classico: ['Clássicos', 'Catálogos, portfólios e vitrines para todo tipo de negócio.'], especial: ['Coleção especial', 'Paletas de materiais reais: mostarda queimada, areia, sálvia e cobre.'], premium: ['Coleção premium', 'O acabamento mais trabalhado: fio de ouro, revista aberta em profundidade e luz de estúdio.'] };

  /* ---------- Amostras ---------- */
  function sample(model) {
    var s = SAMPLES[model.key], items = s[3].split('|');
    var p = P.clean({ title: s[0], tagline: '', design: { seed: P.hash(model.key), angle: 135, colors: P.asPalette(model.palette) }, sections: [
      { type: 'hero', heading: s[1], body: s[2] }, { type: 'catalog', heading: 'Nosso catálogo', body: '', items: items },
      { type: 'features', heading: 'Por que escolher a gente', body: '', items: ['Atendimento próximo', 'Feito com capricho', 'Prazo combinado'] },
      { type: 'about', heading: 'Conte aqui a sua história', body: 'Este espaço é para o seu texto: como tudo começou, quem faz e o que você quer que as pessoas sintam.' }, { type: 'cta', heading: 'Vamos conversar?', body: 'Aqui entram os seus contatos.' }] });
    P.applyLook(p, model.key, false);
    return p;
  }
  function card(model) {
    var li = el('li', 'sp-look ct-card ct-' + model.tier), b = button(model.name, function () { show(model); }), now = S.project() && P.modelOf(S.project());
    b.setAttribute('aria-pressed', String(Boolean(now && now.key === model.key)));
    b.setAttribute('aria-describedby', 'ct-' + model.key);
    var about = el('p', 'st-small', model.about);
    about.id = 'ct-' + model.key;
    li.append(T.thumb(function () { return sample(model); }), b, about);
    return li;
  }

  /* ---------- Catálogo ---------- */
  var box = null, list = null, filter = '', area = '';
  function drawList() {
    if (!box) return;
    list.replaceChildren();
    var fits = AREAS.find(function (a) { return a[0] === area; })[2].split(' '), total = 0;
    P.TIERS.forEach(function (tier) {
      if (filter && filter !== tier) return;
      var models = P.MODELS.filter(function (m) { return m.tier === tier && (!area || m.segments.some(function (s) { return fits.indexOf(s) >= 0; })); }), g = el('section', 'sp-group ct-group'), ul = el('ul', 'sp-looks');
      if (!models.length) return;
      total += models.length;
      g.append(el('h3', '', TITLES[tier][0] + ' (' + models.length + ')'), el('p', 'st-small', TITLES[tier][1]));
      models.forEach(function (m) { ul.append(card(m)); });
      g.append(ul);
      list.append(g);
    });
    if (!total) list.append(el('p', 'st-small', 'Nenhum modelo desta coleção é próprio para esse negócio. Toque em "Todos" para ver os outros.'));
  }
  function open(only) {
    if (box) box.close();
    filter = only || '';
    area = '';
    var mine = el('dialog', 'st-dialog ct'), head = el('div', 'st-dialog-head'), body = el('div', 'st-dialog-body'), row = el('div', 'sp-chips');
    box = mine;
    list = el('div', 'ct-list');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Mostrar');
    FILTERS.forEach(function (f) {
      var b = button(f[1], function () {
        filter = f[0];
        row.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        drawList();
        body.scrollTop = 0;
      });
      b.setAttribute('aria-pressed', String(f[0] === filter));
      row.append(b);
    });
    var pickArea = el('label', 'ct-area', 'Tipo de negócio'), select = el('select');
    AREAS.forEach(function (a) { var o = el('option', '', a[1]); o.value = a[0]; select.append(o); });
    select.addEventListener('change', function () { area = select.value; drawList(); body.scrollTop = 0; });
    pickArea.append(select);
    head.append(el('h2', '', 'Modelos de site'), T.iconButton('i-close', 'Fechar', function () { mine.close(); }));
    body.append(el('p', 'st-small', 'Toque em um modelo para ver em movimento. Todos estão incluídos, sem custo a mais.'), pickArea, row, list);
    mine.append(head, body);
    mine.addEventListener('close', function () { mine.remove(); if (box === mine) box = null; });
    document.body.append(mine);
    mine.showModal();
    drawList();
  }

  /* ---------- Um modelo ---------- */
  function use(model, fresh) {
    if (LKS.vitrine()) { LKS.equipe.start(model.key); return; } /* a resposta do servidor chegou com a prévia já aberta */
    var project = S.project();
    if (project && !fresh) {
      S.change(function (q) { P.applyLook(q, model.key, false); });
      location.hash = 'builder';
      T.toast('Modelo ' + model.name + ' aplicado.', ['Desfazer', function () { S.undo(); }]);
      return;
    }
    if (project) document.querySelector('[data-new-chat]').click();
    S.look(model.key);
    location.hash = 'builder';
    document.getElementById('builder-prompt').focus(); /* o nome do modelo fica logo acima, com o X para tirar */
  }
  function show(model) {
    var win = el('dialog', 'st-dialog ct-show ct-' + model.tier), head = el('div', 'st-dialog-head'), stage = el('div', 'ct-stage'), page = el('div'), foot = el('div', 'ct-foot'), acts = el('div', 'ct-acts'), project = S.project();
    stage.tabIndex = 0;
    stage.setAttribute('role', 'region');
    stage.setAttribute('aria-label', 'Prévia do modelo ' + model.name);
    page.inert = true;
    stage.append(page);
    function shut() { win.close(); if (box) box.close(); }
    function pick(text, look, fresh) { return button(text, function () { shut(); use(model, fresh); }, 'btn ' + look); }
    if (LKS.vitrine()) {
      acts.append(button('Quero este modelo', function () { shut(); LKS.contato('Olá! Vi os modelos no site da LKS e quero o modelo "' + model.name + '" para o meu negócio.\n\nMeu negócio: ', null, 'Site institucional'); }, 'btn btn-primary'),
        button('Testar com o meu nome', function () { shut(); LKS.equipe.start(model.key); }, 'btn btn-ghost'));
    } else acts.append(pick(project ? 'Usar neste site' : 'Usar este modelo', 'btn-primary'));
    if (project && !LKS.vitrine()) acts.append(pick('Começar outro site', 'btn-ghost', true));
    head.append(el('h2', '', model.name), T.iconButton('i-close', 'Fechar', function () { win.close(); }));
    foot.append(acts);
    win.append(head, stage, el('p', 'ct-note', 'Exemplo com nome e textos inventados. No seu site entram os seus.'), foot);
    win.addEventListener('close', function () { page.replaceChildren(); win.remove(); });
    document.body.append(win);
    win.showModal();
    LKS.site.render(page, sample(model), { demo: true });
  }

  LKS.catalogo = { open: open, show: function (key) { var m = P.MODELS.find(function (x) { return x.key === key; }); if (m) show(m); } };

  /* ---------- Vitrine na página inicial ---------- */
  var home = document.getElementById('view-inicio');
  if (home) {
    var shelf = el('section', 'ct-home container'), row = el('ul', 'ct-row'), chosen = ['tarja', 'encadernado', 'folio', 'relojoaria', 'prateleira', 'rubro', 'grandhotel', 'triptico', 'timoneiro', 'colecao'];
    shelf.setAttribute('aria-labelledby', 'ct-home-title');
    var h = el('h2', 'section-title', 'Modelos que já nascem bonitos'), all = button('Ver todos os modelos', function () { open(); }, 'btn btn-ghost');
    h.id = 'ct-home-title';
    chosen.forEach(function (key) { var c = card(P.MODELS.find(function (m) { return m.key === key; })); c.querySelector('button').removeAttribute('aria-pressed'); row.append(c); });
    var lead = el('p', 'ct-lead', 'São ' + P.MODELS.length + ' modelos, todos incluídos. Escolha um e conte sobre o seu negócio: a IA escreve o resto.');
    lead.dataset.vitrine = 'São ' + P.MODELS.length + ' modelos, todos incluídos. Escolha um, teste com o nome do seu negócio e peça pelo formulário.';
    shelf.append(h, lead, row, all);
    home.append(shelf);
  }
})();
