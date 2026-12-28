# Relatório de engenharia: correção, segurança e preparação para a Cloudflare

> Relatório antigo, guardado como histórico. Os preços daqui mudaram em 28/12/2026: valem os de [PAGAMENTOS.md](plataforma/PAGAMENTOS.md).

Dezembro de 2026. Trabalho só na branch `claude/jolly-babbage-cwgk3e`. Nada foi publicado, contratado ou cobrado, e o banco real não foi alterado.

**A LKS ainda não está pronta para vender.** O código está pronto e testado neste computador. Faltam configurações e autorizações, listadas na parte K.

Como ler: **Testado localmente** usa banco, login e API do Supabase de verdade, na mesma versão do real, neste computador. **Cloudflare simulada** usa o motor oficial da Cloudflare, neste computador. Mercado Pago, IA, e-mail, fotos e certificados são **simulados**. **Nada foi testado na Cloudflare real.**

## A. Estado inicial

Site em HTML, CSS e JavaScript puros, sem etapa de montagem; 11 funções em `api/`; Supabase (login e banco); Worker e R2 para os sites dos clientes; Mercado Pago, Anthropic, Pexels, Formspree e Resend. Só a parte `api/` e os cabeçalhos dependiam da Vercel.

| Prioridade | Problema encontrado | Situação |
|---|---|---|
| P0 | Trocar um cabeçalho do pedido burlava o limite da IA (9 de 9 pedidos passaram) | Corrigido |
| P0 | Limite e orçamento da IA ficavam na memória de cada servidor | Corrigido, depende da migração 007 |
| P0 | Nenhuma cópia de segurança | Pronto, precisa ser ligado |
| P1 | Painel da equipe abria só com a senha | Corrigido, depende da migração 008 |
| P1 | Incompatibilidades com a Cloudflare | Corrigidas; resta a prova real (parte E) |
| P2 | Link de senha nova caía na página inicial | Corrigido |
| P2 | Endereço de pagamento sem `https` seria aceito, se o provedor o enviasse | Corrigido |
| P2 | Ferramenta de publicação com 4 falhas conhecidas (não vai para o site) | Atualizada: zero |
| P3 | Custos e guias desatualizados | Corrigido |
| P3 | Arquivos antigos na raiz | Esperam a sua decisão (parte K) |

**Pontos únicos de falha:** Supabase (sem ele, param contas, vendas e IA; os sites publicados continuam no ar) e a conta da Cloudflare (sem ela, os sites dos clientes caem).

## B. Correções

| O quê | Como | Por quê |
|---|---|---|
| Limites da IA | O banco conta por conta, visita, endereço e projeto. Cada chamada reserva o custo máximo e acerta depois. Banco fora do ar: a IA para | Nenhum servidor sozinho sabe o total, e pedidos simultâneos furavam a conta |
| Endereço do visitante | Só vale o que a hospedagem escreve | O visitante pode inventar cabeçalhos |
| Painel | Código do celular conferido no servidor, bloqueio após 5 erros, acesso com validade, encerramento na hora, código de novo para ações críticas | Senha roubada não pode bastar |
| Cópia de segurança | Banco e arquivos, cifrados, com restauração em banco vazio a cada execução | Cópia sem prova não é cópia |
| Cloudflare | Um tradutor em volta do mesmo código | Uma versão só para os dois lugares |
| Pagamento | Só abre endereço seguro do Mercado Pago | Evita levar o cliente a uma página falsa |

## C. Arquivos

A lista completa: `git diff --name-status 1b08e0e..HEAD`.

- **Criados:** `api/_lib/{controle,ia-config,painel,rede}.js`; `nuvem/`; `scripts/backup/`, `scripts/preparar-cloudflare.js`, `scripts/projecao-custos.js`; migrações `007`, `008` e `009`; `.github/workflows/backup.yml`; `BACKUP.md`, `CLOUDFLARE.md` e este relatório; suítes `ia`, `painel`, `backup`, `nuvem`, `conta_tela` e `tests/tudo.js`.
- **Modificados:** as funções que usam IA, o painel, o login, `vercel.json` (não gera prévia desta branch), os testes e os guias.
- **Removido:** `api/_lib/visita.js`. O conteúdo foi para `rede.js`, que serve aos dois lugares.

## D. Segurança

| Ameaça | Resultado da conferência |
|---|---|
| XSS e execução de código | O site do cliente é montado no servidor a partir de dados; texto da IA e do cliente nunca vira HTML. Testado |
| CSRF | O login vai em cabeçalho, sem cookies |
| Injeção no banco | As funções do banco recebem valores separados do comando, e os códigos são validados antes |
| Acesso ao que é de outro (IDOR) | Regras no banco e conferência do dono; resposta "não encontrado". Testado em todas as ações |
| SSRF, caminhos estranhos, desvio de endereço | IP interno recusado, sem seguir desvio; caminhos conferidos. Testado |
| Arquivos enviados | Conferidos pelo conteúdo, não pelo nome; SVG recusado; 3 MB. Testado |
| Avisos falsos e repetidos de pagamento | Assinatura, prazo, consulta ao provedor, e repetido não soma. Testado |
| Segredos | Nenhum no código, no navegador ou nos registros. O histórico foi varrido atrás de chaves da Anthropic, do Mercado Pago e do Supabase. Testado |
| Cabeçalhos | CSP, HSTS, nosniff, Referrer-Policy e Permissions-Policy, iguais nos dois lugares. Testado |

**Riscos que continuam:** muitas contas falsas podem gastar o orçamento do dia da IA e parar o atendimento até o dia seguinte; não há filtro geral de conteúdo golpista nos sites, e a equipe suspende por denúncia; quem copiar o acesso de um cliente ainda lê os dados daquela conta por até 1 hora depois da saída. Detalhes em [SEGURANCA.md](plataforma/SEGURANCA.md).

## E. Cloudflare

A LKS inteira roda no motor da Cloudflare: páginas, 11 funções, fila e hospedagem. **A Vercel deixa de ser obrigatória, e continua funcionando com o mesmo código.** As adaptações, o passo a passo e a volta estão em [CLOUDFLARE.md](plataforma/CLOUDFLARE.md).

Limitações:

- Precisa do Workers pago: publicar um site com 16 fotos faz 47 chamadas, e o grátis permite 50.
- Só a Cloudflare real prova: um Worker chamar outro no mesmo domínio, certificado de domínio de cliente, pedido cancelado no meio e a distância até o Supabase.

**Fotos:** ficam no R2, que não cobra tráfego. O Supabase Storage não é usado. A redução acontece no aparelho do cliente, sem gastar servidor.

## F. Funcionalidades

- **Preservadas:** criação por conversa, perguntas, edição por conversa e manual, estilos e paletas, páginas, histórico, prévia em celular, tablet e computador, download, cópia, projetos na conta, publicação, atualização, volta de versão, retirada, exclusão e recuperação, domínios, pagamento, painel, formulário e WhatsApp.
- **Preços iguais:** R$ 29,90 para publicar, R$ 12,00 por mês, R$ 79,90 por ano com domínio. O teste compara a tela com o servidor.
- **Formulário:** passa pelo servidor, com validação, armadilha para robôs e limite por dia. Sem configuração, leva ao WhatsApp.
- **Telas:** 11 telas, em celular e computador, com a ferramenta axe: nenhuma falha de acessibilidade (WCAG A e AA) apontada, nada sobrando na largura e nenhum erro. A ferramenta não substitui o uso por pessoas.
- **Velocidade:** conteúdo principal em 1,9 segundo, simulando 4G lento e aparelho fraco.
- **Não existe:** uma tela para ver o código do site (o cliente baixa o arquivo pronto) e cobrança automática no cartão (cada mês ou ano é pago pelo cliente; sem pagamento, há 7 dias de tolerância e depois o site é suspenso).

## G. Testes

| Motor | Suítes | Testes |
|---|---|---|
| Atual (Node) | 25 de 25 | 771 passaram, 0 falharam. Um teste novo do painel entrou depois; a suíte dele foi repetida: 17 de 17 |
| Cloudflare simulada | 25 de 25 | 771 passaram, 0 falharam |

- **Falharam no caminho e foram corrigidos:** a conta de custos com o preço antigo do R2; o endereço de pagamento vazio; as opções do simulador novo. Com ele, 8 suítes falharam no motor da Cloudflare: o ambiente de teste perdia o aviso de resposta comprimida. O motor descomprime certo numa conexão normal, então a correção foi só no teste, e a bateria inteira foi repetida. O limite por minuto (`seguranca`) falhou uma vez com o computador cheio e não repetiu.
- **Um não se aplica** à Cloudflare: o limite em memória, que lá não existe.
- **Não executados, e por quê:** IA, Mercado Pago, Resend, Pexels e Formspree reais (faltam as chaves); Cloudflare real (sem autorização); cópia do banco real (sem autorização); aparelho Android ou iPhone de verdade (só simulado).

## H. Banco

Aplicadas no Supabase real: 002 a 009. As três últimas entraram em 22/12/2026, depois deste relatório:

| Migração | O que faz | Sem ela |
|---|---|---|
| `007_controle_ia.sql` | Limites, orçamento e consumo da IA | Com o código novo, a IA fica parada |
| `008_painel.sql` | Código do celular e acessos do painel | Com o código novo, o painel não abre |
| `009_copias.sql` | Leitor do banco para as cópias | Não há cópia |

As três só acrescentam: não apagam tabelas nem linhas. Foram testadas em um banco igual ao real. **Precisam entrar antes do código.** Conferir também no Supabase: senha com 8 letras ou mais e envio de e-mail próprio.

## I. Custos

| | Valor |
|---|---|
| Fixo por mês na Cloudflare, com o domínio | Cerca de R$ 33 |
| Fixo por ano | Cerca de R$ 392 |
| Sobra para a IA dentro de R$ 70 | Cerca de R$ 37 por mês |

Projeção por hipótese, não por medição:

| Clientes | 10 | 30 | 50 | 100 | 500 |
|---|---|---|---|---|---|
| Total por mês | R$ 36 | R$ 42 | R$ 48 | R$ 64 | R$ 382 |

Os R$ 70 são passados perto de 115 clientes, quando entra o Supabase pago (US$ 25). Variáveis: IA, taxa do Mercado Pago, registro do domínio de cada cliente e impostos. Hipóteses e contas em [CUSTOS.md](plataforma/CUSTOS.md).

## J. Git

- Branch: `claude/jolly-babbage-cwgk3e`, a partir de `1b08e0e`.
- `main`: intacta em `0292cda`.
- Revisar: `git log --oneline 1b08e0e..HEAD` e `git diff 1b08e0e..HEAD`, ou no GitHub, comparando a branch com a `main`.

| Critério de aceitação | Situação |
|---|---|
| 1 a 3. Limites, controle e orçamento da IA | Testado localmente e na Cloudflare simulada |
| 4 e 5. Cópia e restauração | Testado localmente, em banco isolado |
| 6. Acesso do painel | Testado localmente e na Cloudflare simulada |
| 7. Incompatibilidades com a Cloudflare | Corrigidas; quatro pontos dependem da Cloudflare real |
| 8 a 10. Construtor, publicação e isolamento | Testado localmente e na Cloudflare simulada, com IA simulada |
| 11. Funções comerciais | Testado com Mercado Pago simulado |
| 12. Regressão | Executada nos dois motores |
| 13. Problemas restantes | Neste relatório |
| 14. Produção | Nenhuma alteração |

## K. Próxima etapa

Nesta ordem:

1. Comprar o domínio e colocar o DNS na Cloudflare.
2. Autorizar as migrações 007, 008 e 009. **Feito em 22/12/2026.**
3. Contratar o Workers pago (US$ 5) e cadastrar as chaves ([CONFIGURAR.md](plataforma/CONFIGURAR.md)).
4. Ligar as cópias ([BACKUP.md](plataforma/BACKUP.md)). O horário automático só funciona depois que o código estiver na `main`.
5. Autorizar a publicação em um endereço de teste e fazer uma venda de teste.
6. Autorizar a troca definitiva.

**Decisão sua:** apagar ou manter os arquivos antigos que nada usa: `LEIA-ME.txt`, `STATUS-12-PLANOS.txt`, `INSTALAR-LKS-12-PLANOS.sh`, `README-PLANO-02.md`, `PLANO-02-INTEGRACAO.md`, `supabase-bundle-test.js`, `.supabase-bundle-test.js` e `js/auth/lks-auth.js`. Os textos dizem que nada foi implementado, o que não é mais verdade.
