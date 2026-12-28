# Antes de pagar a API

Regra completa em [CLAUDE.md](../CLAUDE.md). Situação em 28 de dezembro de 2026. O relatório mais novo está em [RELATORIO-SAAS.md](RELATORIO-SAAS.md).

> **Ainda não é hora de comprar créditos de IA.** Restam pendências que se resolvem sem eles.

**Colunas:** *Simulado* quer dizer que o serviço de fora foi imitado. *Real* quer dizer o serviço de verdade.

| Critério | Implementado | Testado neste computador | Comprovado no serviço real |
|---|---|---|---|
| Construtor | Sim | Sim, IA simulada | Não |
| Criar meu site sem IA (modo guiado) | Sim | Sim | Sim, no site principal, em 26/12/2026: seis tipos de site criados e alterados |
| Gráficos, estrutura por ramo e fotos mais nítidas nos sites (28/12/2026) | Sim | Sim; com a IA, só respostas simuladas | Não. Falta publicar |
| Equipe Web, Criativa e Construtora em uma chamada | Sim | Sim, IA simulada | Não |
| Pesquisa na internet | Preparada e desligada. É paga: US$ 0,01 por pesquisa | Sim, simulada | Não |
| Contas e projetos | Sim | Sim, com o mesmo programa de login e banco do Supabase | Sim, no endereço de teste, em 26/12/2026: cadastro, entrada, sessão, projeto salvo e aberto em outro aparelho, e troca de senha pelo e-mail |
| Minha conta (perfil, conexões, duas etapas, avisos, dados) | Sim | Sim, com login e banco de verdade; GitHub e e-mail simulados | Migração 011 aplicada no Supabase real. Nenhuma conta foi criada lá |
| Edição e salvamento | Sim | Sim | Não |
| Pagamento só por Pix, com QR Code e copia e cola na LKS | Sim | Sim, Mercado Pago simulado | Não |
| Renovação por Pix, cancelamento e devolução | Sim | Sim, Mercado Pago simulado | Não |
| Preços novos (R$ 59,90, R$ 14,90 por mês e R$ 149,90 por ano), com hospedagem e domínio separados | Sim | Sim | Em parte: os preços aparecem no site principal e no de teste, e os dois bancos já separam hospedagem e domínio (28/12/2026). Nenhuma cobrança foi feita |
| Avisos de vencimento, suspensão após 7 dias e reativação sozinha | Sim | Sim, com Mercado Pago e Resend simulados | Não |
| Preços pelo painel | Sim | Sim | Banco pronto no Supabase real. A tela ainda não está no ar |
| Confirmação segura do pagamento | Sim | Sim, avisos falsos, repetidos e recusados | Não |
| Publicação automática | Sim | Sim, no motor da Cloudflare | Não |
| Hospedagem | Preparada | Sim, no motor da Cloudflare | Não |
| Limites da IA e segurança | Sim | Sim | Migrações 007 e 008 aplicadas no Supabase real |
| Vigia dos sites no ar (religa sozinha e avisa) | Sim, em 28/12/2026 | Sim, na hospedagem local | No endereço de teste, em 28/12/2026: site publicado, derrubado de propósito e religado sozinho em cerca de 33 segundos. O e-mail não foi testado. Falta o principal |
| Loja virtual | Sim | Sim, compra completa sem dinheiro | Não. O banco real já está pronto (012 aplicada); falta publicar |
| Domínio próprio, registrado no nome do cliente | Sim | Sim, Cloudflare simulada | Não |
| E-mails | Sim | Sim, Resend simulada | Não |
| Suspensão e pedido de revisão | Sim | Sim | No endereço de teste, em 28/12/2026: site publicado, suspenso, fora do ar, corrigido, revisão pedida e versão corrigida no ar. A suspensão e a aceitação foram feitas pelo banco de teste, não pelo painel; a data paga foi posta à mão, sem pagamento |
| Cópia de segurança (banco, fotos e código) | Preparada | Sim, com restauração | Migração 009 aplicada. A cópia não está ligada |
| Testes sem API | Sim | Ver "Testes" | Não se aplica |

## Comprovado no Supabase real

- A migração 011 foi aplicada em 23/12/2026, com backup antes. Estrutura idêntica à do ensaio, dados sem mudança.
- As migrações 007, 008 e 009 foram aplicadas em 22/12/2026. Funções, colunas, índices, regras e políticas são idênticos aos do banco de testes.
- Quem não entrou recebe recusa nas 25 tabelas e nas 6 funções testadas. Foram só leituras e chamadas recusadas: nada foi gravado.
- O cadastro exige confirmar o e-mail.

## Testes

| Motor | Suítes | Testes |
|---|---|---|
| Atual (Node) | 41 de 41 em 28/12/2026 | 1.463 passaram, 0 falharam (85 são conferências de acessibilidade). Numa rodada anterior do dia, uma dessas falhou ao medir um texto durante a entrada animada e passou em 2 repetições |
| Motor da Cloudflare, neste computador | 41 de 41 em 28/12/2026, contando uma repetição | 1.462 passaram (1.445 na rodada e 17 do painel na repetição), 0 falharam. O conjunto do painel não ligou na primeira vez, por disputa de porta entre dois testes, e passou ao repetir (um teste só existe no motor Node) |

**Pendência antes de vender:** confirmação por escrito da Cloudflare de que o plano grátis pode hospedar os sites dos clientes ([CUSTOS.md](plataforma/CUSTOS.md)).

O site principal pode ficar no ar como [vitrine](plataforma/VITRINE.md), sem a IA: modelos, e "Criar meu site" no modo guiado, por regras.

O teste `jornada` percorre o caminho inteiro em ordem: descrever, responder "não sei", criar, mudar, criar a conta, confirmar pelo link do e-mail, escolher o endereço, ver o preço, ter o pagamento recusado, pagar, publicar sozinho, abrir em outro aparelho e voltar para mudar o site.

## O que falta antes da API


| Pendência | Custo | Alternativa grátis | Quem faz |
|---|---|---|---|
| ~~Aplicar as migrações 013, 014, 016 e 017 no banco real~~ Feito em 28/12/2026, com autorização | Grátis | | |
| Credenciais **de teste** do Mercado Pago | Grátis | | Você cria, e cadastra em formulário seguro |
| Chave do Pexels, para fotos | Grátis | | Você cria |
| Conta na Resend, para os e-mails de confirmação | Grátis até 100 por dia. Precisa do domínio | | Juntos |
| Hospedagem na Cloudflare real | Grátis, sem cartão | | Eu publico, com autorização |
| Venda de teste com o Mercado Pago de teste | Grátis | | Eu, com autorização |
| Ligar a cópia de segurança | Grátis | | Juntos |

**Workers pago:** saiu do plano. O resultado da medição está abaixo.

## Processamento na Cloudflare real, medido em 26/12/2026

Limite do plano grátis: **10 ms de processamento por pedido**, também para o relógio da fila ([documentação](https://developers.cloudflare.com/workers/platform/limits/)). Esperar o banco ou a rede não conta. A Cloudflare tolera estouros raros e encerra o pedido quando eles são constantes. A chave de acesso usada aqui não consegue ler a assinatura, então o plano grátis precisa ser confirmado no painel.

| Medição real, de 23 a 26/12 | `lks-app-teste` | `lks-sites-teste` |
|---|---|---|
| Pedidos | 22.687 | 497 |
| Erros | 0 | 0 |
| Encerrados por excesso (`exceededCpu`) | 0 | 0 |
| Metade dos pedidos gasta até | 1,7 ms | 2,2 ms |
| 99 de cada 100 gastam até | 4,7 ms | 6,5 ms |
| Maior valor | **10,4 ms** | 8,5 ms |

O maior valor passou um pouco de 10 ms e o pedido terminou bem. Veio da fila (`/api/processar`), que responde por quase todos os pedidos. Os outros mais pesados foram `/api/conta` e `/api/publicacao`, com até 9 ms, em poucas chamadas.

**A publicação de um site não foi medida na Cloudflare real:** nenhuma aconteceu no teste, porque exige pagamento, e o pagamento de teste ainda não está ligado.

**Estimativa neste computador, que não é medição da Cloudflare:** montar o site gasta de 2 a 4 ms com o programa já aquecido e cerca de 15 ms na primeira vez. O mais pesado da primeira vez é desenhar a página (3 a 4 ms), conferir o projeto (cerca de 3 ms) e carregar o programa que desenha (cerca de 2 ms). Estilos e impressões digitais dos arquivos somam cerca de 1,5 ms.

**Conclusão:** o uso atual cabe no plano grátis. Para a publicação ainda não há prova. A primeira depois de uma pausa pode encostar no limite ou passar dele. Se for interrompida, a fila tenta de novo depois de 2 minutos.

**Otimizações grátis, se a medição real passar do limite:**

1. Dividir a publicação em etapas (montar, enviar, conferir), cada uma em um pedido com os seus próprios 10 ms. É a que mais ajuda.
2. Carregar o programa que desenha e preparar os estilos quando o Worker liga, fora do tempo do pedido.
3. Aproveitar o site montado no ensaio antes da cobrança, em vez de montar de novo.

**Como medir:** depois da compra de teste, no painel da Cloudflare, em Workers & Pages > `lks-app-teste` > Observability, filtre `/api/processar?parte=publicar` e `/api/pagamentos` e leia **CPU time**. Em **Metrics**, confira se apareceu "Exceeded CPU limit". Não use **Wall time**: é o tempo total, com espera.

## O que vai depender só da API

- Qualidade das perguntas, dos textos e dos layouts.
- Tempo de resposta e custo reais.

**Quanto:** US$ 5, a compra mínima. **Quanto dura:** pela estimativa de US$ 0,012 por projeto, cerca de 400 projetos. Nunca foi medido. O crédito vale 1 ano, e o limite no banco impede gastar mais de US$ 5 por mês ou US$ 1 por dia.

**Testes logo após a ativação:**

1. `node scripts/testar-ia.js`: academia, restaurante, loja, escritório e portfólio, com gasto máximo de US$ 0,20.
2. Leitura dos cinco sites por você.
3. Uma jornada completa no endereço de teste.
4. Correção da estimativa de custo com os números medidos.

O roteiro já pode ser ensaiado de graça: `node scripts/testar-ia.js --ensaio`. O ensaio usa respostas simuladas e **não prova que a IA funciona**.
