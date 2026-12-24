# LKS Digital Studio — site oficial

Site com abertura cinematográfica, **Criar meu site** (conversa em tela cheia que monta o site), Início, Estúdio, Serviços, Soluções, IAs da LKS e Minha conta. O backend fica em `api/`. Como a criação funciona: [docs/plataforma/CRIAR-MEU-SITE.md](docs/plataforma/CRIAR-MEU-SITE.md).

- Localização: Bauru, São Paulo, Brasil

## Estrutura

```
LKS-Digital-Studio/
├── index.html              página única com todas as áreas (navegação por #hash)
├── css/styles.css          estilos (preto, prata, geometria angular)
├── js/
│   ├── boot.js             decide se a abertura aparece (1x por sessão)
│   ├── config.js           número e mensagem do WhatsApp (públicos)
│   ├── app.js              navegação, abertura, soluções, formulário
│   ├── chat.js             interface das IAs
│   ├── site-projeto.js     formato do site criado: opções, estilos, paletas e conferência (navegador e servidor)
│   ├── site-renderer.js    desenha o site criado
│   ├── builder.js          LKS Estúdio: conversa, versões, desfazer
│   ├── estudio/            painel Personalizar, arquivos e exportação, anexos, voz, memória
│   ├── plataforma/         projetos na conta, publicação e painel da equipe
│   └── extras/previa.js    barra da prévia, publicação e Pix
├── api/                    funções serverless (rodam só no servidor)
│   ├── chat.js             POST /api/chat → IAs
│   ├── builder.js          POST /api/builder → perguntas, criação e mudança do site
│   ├── photos.js           POST /api/photos → fotos do Pexels
│   ├── auth.js             GET /api/auth → confere a sessão do Supabase
│   ├── conversa.js         POST /api/conversa → conversa do LKS Estúdio (criar site)
│   ├── contact.js          POST /api/contact → Formspree
│   ├── projetos.js         projetos, versões e fotos da conta
│   ├── publicacao.js       endereço, publicação e domínio próprio
│   ├── pagamentos.js       pedidos e avisos do Mercado Pago
│   ├── processar.js        fila, acordada a cada minuto
│   ├── admin.js            painel da equipe
│   └── _lib/               personalidades das IAs e utilitários de segurança
├── admin.html              painel da equipe (/admin)
├── nuvem/                  a LKS inteira em um Worker da Cloudflare (preparado, ainda não ligado)
├── hospedagem/             Worker da Cloudflare que entrega os sites dos clientes
├── supabase/migrations/    banco de dados
├── assets/                 logo-lks.png, argola-lks.png/.webp, favicon.png, og.jpg, fontes Inter
├── scripts/                dev-server.js (servidor local) e set-domain.js (SEO)
├── tests/                  testes da API (Node) e de navegador (Playwright)
├── vercel.json             cabeçalhos de segurança (CSP etc.) e cache
├── .env.example            variáveis de ambiente
└── robots.txt, site.webmanifest, 404.html
```

HTML, CSS e JavaScript puros, com as fontes hospedadas no próprio site. A biblioteca do Supabase só é carregada quando o login está configurado.

Outros documentos: [mudar para a Cloudflare](docs/plataforma/CLOUDFLARE.md), [cópia de segurança](docs/plataforma/BACKUP.md), [plataforma de publicação](docs/plataforma/ARQUITETURA.md), [guia de configuração e publicação](docs/GUIA.md), [relatório de engenharia](docs/RELATORIO-ENGENHARIA.md) e [relatório das auditorias anteriores](docs/RELATORIO-AUDITORIA.md).

## Publicar na Vercel (onde a LKS está hoje)

A Vercel hospeda os arquivos estáticos e executa a pasta `api/` como funções serverless, sem configuração extra.

1. Crie uma conta em vercel.com e um repositório no GitHub com o conteúdo desta pasta (ou use a Vercel CLI: `npx vercel` dentro da pasta).
2. Na Vercel: **Add New → Project**, importe o repositório. Framework: *Other*. Não precisa de comando de build.
3. Em **Settings → Environment Variables**, cadastre:

   | Variável | Obrigatória | Para quê |
   |---|---|---|
   | `ANTHROPIC_API_KEY` | sim, para as IAs | Chave da API da Anthropic (console.anthropic.com). Fica só no servidor. |
   | `FORMSPREE_FORM_ID` | sim, para o formulário | Crie um formulário em formspree.io e copie só o código final de `https://formspree.io/f/CODIGO`. |
   | `ALLOWED_ORIGINS` | recomendada | Seu domínio, ex.: `https://www.seudominio.com.br` (bloqueia o uso da API por outros sites). |
   | `CHAT_SIGNING_SECRET` | não | Assina o histórico do chat. Sem ele, a assinatura deriva da `ANTHROPIC_API_KEY`. |
   | `PEXELS_API_KEY` | não | Fotografias dos sites criados. Sem ela, entram ilustrações. |
   | `LKS_AI_DAILY_USD`, `LKS_AI_MONTHLY_USD` | não | Teto a mais de gasto com IA, em dólares. O valor principal fica no banco e muda no painel. |
   | `LKS_AI_LOG` | não | `0` desliga o registro de tokens e custo. |
   | `LKS_AI_MODEL` | não | Modelo das IAs. Padrão: `claude-haiku-5-5`. |

4. Faça o deploy (**Redeploy** depois de cadastrar variáveis).
5. Em **Settings → Domains**, conecte seu domínio.
6. Rode, na sua máquina, `node scripts/set-domain.js https://www.seudominio.com.br`, publique de novo e pronto: isso ajusta canonical, `og:url`, imagem de compartilhamento absoluta e cria o `sitemap.xml`.

Sem `ANTHROPIC_API_KEY`, "Criar meu site" funciona no modo guiado, por regras, e a tela avisa. Sem `FORMSPREE_FORM_ID`, o formulário de suporte (Minha conta, Ajuda) mostra um aviso e mantém o texto.

> A Vercel cobra por uso conforme o plano, e a Anthropic cobra por uso da API. Defina um limite de gastos nos dois painéis.

## Rodar no computador

Requer Node 18 ou superior. Sem instalar nada:

```
node scripts/dev-server.js          # abre em http://localhost:3000
```

Para testar as IAs de verdade localmente, exporte as variáveis antes (`ANTHROPIC_API_KEY=... node scripts/dev-server.js`).

## Testes

```
npm test                            # API, autenticação e conteúdo do deploy
node tests/e2e-servers.js &         # servidores simulados para os testes de navegador
python3 tests/e2e.py                # site (precisa de: pip install playwright && playwright install chromium)
python3 tests/e2e_construtor.py     # construtor, preços e Pix
python3 tests/e2e_estudio.py        # Personalizar, versões, projetos e site exportado
python3 tests/botoes.py             # toca em todos os botões do site pronto
node scripts/testar-ia.js --ensaio  # ensaio grátis da validação da IA, com respostas simuladas
node scripts/testar-ia.js           # IA de verdade, com a sua chave: cinco negócios e o custo medido
```

Para rodar tudo de uma vez, com banco e serviços de teste: `node tests/tudo.js` ([TESTES.md](docs/plataforma/TESTES.md)).

Os testes usam um provedor de IA **simulado**. A conversa com a IA real só funciona depois que você cadastra a sua chave.

## Como as IAs funcionam

- O navegador envia a conversa para `/api/chat`; o servidor valida (assistente, papéis, tamanho, quantidade de mensagens), limita requisições por IP, anexa as instruções oficiais da LKS e chama a API da Anthropic. A chave nunca vai para o navegador.
- Instruções das três IAs: `api/_lib/assistants.js`. Elas foram configuradas para não inventar preços, prazos, clientes, trabalhos ou promessas, e para encaminhar propostas ao WhatsApp. Edite esse arquivo para ajustar o tom ou acrescentar informações oficiais.
- O limite de uso e o orçamento da IA ficam no banco (`api/_lib/controle.js` e migração `007_controle_ia.sql`): cada chamada reserva o valor máximo antes e acerta depois. Se o banco não responder, a IA para. Detalhes em [SEGURANCA.md](docs/plataforma/SEGURANCA.md).
- Nenhuma conversa é gravada pela LKS. O histórico das IAs fica no `sessionStorage` do visitante, durante a sessão.
- LKS Estúdio (`#builder`): tela própria em `js/builder.js` e `css/estudio.css`. Conversas, sites e fotos ficam no IndexedDB do aparelho; a memória da IA, no `localStorage` (`js/estudio/memoria.js`). Um site só vai para o Supabase quando a pessoa salva na conta ou publica.
- Anexos (`api/_lib/anexos.js`): até 3 por mensagem; imagens reduzidas no aparelho, PDF de até 2 MB e 15 páginas, texto de até 12 mil caracteres. O arquivo vai à IA uma vez; depois, só a nota que ela escreveu.
- Voz (`js/estudio/voz.js`): o navegador transforma a fala em texto. Não funciona no Firefox. O microfone é liberado só para o próprio site em `vercel.json`.
- Toda chamada à IA passa por `api/_lib/ia.js`. Trocar de modelo é mudar `LKS_AI_MODEL`; usar outra empresa de IA exige adaptar só esse arquivo e a tabela de preços em `ia-config.js`. O raciocínio do modelo conta no limite de resposta, por isso os limites têm folga.

## Editar conteúdo

- Preços de publicação, hospedagem e domínio: painel `/admin`, seção Preços. Os iniciais ficam em `js/config.js` e `api/_lib/planos.js` ([PAGAMENTOS.md](docs/plataforma/PAGAMENTOS.md)).
- Modo avançado do construtor (código): `js/estudio/codigo.js` para a tela e `readCss` em `js/site-projeto.js` para as regras aceitas.
- Identidade visual dos sites do Builder: opções, 26 estilos e 60 paletas em `js/site-projeto.js`; instruções para a IA em `api/_lib/design.js`; desenho em `js/site-renderer.js` e `css/site.css`. As cores são livres: o servidor valida e corrige o contraste.
- Cores por ramo do Builder: `api/_lib/segments.js`. A paleta da IA que não combina com o ramo é trocada, a menos que o cliente tenha pedido a cor.
- Pedido longo: até 20.000 linhas. `api/_lib/resumo.js` lê tudo em partes e devolve um resumo, que o aparelho guarda. Telefone, preço ou e-mail que não esteja no texto do cliente sai do resumo.
- Dados da loja (`js/estudio/loja.js`): telefone com DDD e cidade são obrigatórios antes de criar. São eles que fazem funcionar os botões do site, conferidos um a um em `tests/botoes.py`.
- Fotografias dos sites criados: `api/photos.js` busca no Pexels com `PEXELS_API_KEY`; sem a chave ficam as ilustrações.
- O deploy só leva o que está liberado no `.vercelignore`; libere ali novos arquivos públicos da raiz.
- Textos, serviços e soluções: `index.html`.
- Número e mensagem do WhatsApp: `js/config.js` (e os links estáticos do `index.html`; os botões são reescritos pelo JavaScript ao carregar).
- Assuntos do suporte: `index.html` (lista do `<select>`) e `SERVICES` em `api/contact.js`.
- Textos legais: seções `#privacidade`, `#termos`, `#cookies` e `#direitos` do `index.html`. Se adicionar novos recursos (análise de acesso, cookies, etc.), atualize esses textos.
