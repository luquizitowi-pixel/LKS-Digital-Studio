# Banco de dados

Migrações em `supabase/migrations/`, de 002 a 018. Elas só acrescentam, e podem ser repetidas. **Da 002 à 017, todas estão aplicadas no banco real; a 018 espera autorização**: da 002 à 012 desde 23/12/2026, e 013, 014, 016 e 017 em 28/12/2026 (para voltar atrás: `supabase/desfazer/`, que também tem a volta da 013 e da 014, conferidas no banco de testes), e a estrutura foi conferida: é idêntica à do banco de testes.

## O que está em cada banco (conferido em 28/12/2026)

| Mudança | Banco real | Banco de teste |
|---|---|---|
| 002 a 012 | Sim. 121 funções, colunas e permissões iguais às do código | Sim |
| Regras de acesso mais rápidas, feitas pelo proprietário em 27/12/2026 (`optimize_rls_initplan`) | Sim, 14:54 UTC | Sim, 14:50 UTC |
| Preços 5990, 1490 e 14990 em `lks_prices`, postos pelo proprietário em 27/12/2026 | Sim | Sim |
| 013, hospedagem e domínio separados | Sim, em 28/12/2026, com autorização | Sim, em 28/12/2026 |
| 014, titular do domínio | Sim, em 28/12/2026, com autorização | Sim, em 28/12/2026 |
| 016, pedido de revisão de site suspenso | Sim, em 28/12/2026, com autorização | Sim, em 28/12/2026 |
| 017, sair da conta encerra também o acesso direto ao banco | Sim, em 28/12/2026, com autorização | Sim, em 28/12/2026 |
| 018, e-mail ao dono quando um site no ar deixa de abrir | **Não.** Espera autorização | Sim, em 28/12/2026, com autorização |

**Sobre as datas.** Os bancos e o GitHub registram o horário universal (UTC), 3 horas à frente de Brasília. A 013 e a 014 entraram no banco de teste às 00:54 de 28/12 em UTC, que é 21:54 de **27/12** em Brasília. Não há relógio errado nem migração de origem desconhecida.

A mudança de 27/12 está guardada como `015_regras_de_acesso.sql`. As 31 regras dos dois bancos reais são idênticas entre si e às que o código cria. Ela não altera quem vê o quê, e não precisa ser aplicada de novo.

## Como 013, 014, 016 e 017 entraram no banco real

Ensaiado em 28/12/2026 em um banco isolado, na ordem em que o banco real está (a 015 entrou antes da 013) e com os preços de lá. As quatro entram sem mudar preços nem contas, repetir não altera nada, e desfazer (017, 016, 014, 013) devolve a estrutura idêntica à de antes. Aplicadas em 28/12/2026 com autorização do proprietário, com o banco real sem contas, projetos ou pedidos. Conferido logo depois: funções, colunas, índices e regras de acesso idênticos aos do banco de teste, e preços iguais aos de antes. A tela **Pronto para vender** acusa pelo número a que faltar.

| Tabela | Guarda | O cliente |
|---|---|---|
| `lks_projects`, `lks_project_versions` | Projetos e versões | Lê os próprios |
| `lks_sites` | Situação, endereço, plano e vencimento | Lê os próprios |
| `lks_assets` | Fotos | Lê as próprias |
| `lks_deployments` | Publicações e fila | Lê as próprias |
| `lks_orders` | Pedidos. Valor e dono não mudam; não podem ser apagados | Lê os próprios |
| `lks_domains` | Domínios próprios | Lê os próprios |
| `lks_domain_holders` | Dono do domínio a registrar. Apagado quando o registro termina | Lê os próprios |
| `lks_stores`, `lks_products` | Loja e produtos | Lê os próprios |
| `lks_shop_orders`, `lks_shop_items` | Pedidos feitos na loja do cliente. Não têm relação com `lks_orders`, que são os pagamentos à LKS | Lê os da própria loja, sem a chave do comprador |
| `lks_subscriptions` | Renovação automática. Valor e plano não mudam; não pode ser apagada | Lê as próprias, sem o código do provedor |
| `lks_requests` | Pedidos de devolução e a resposta | Lê os próprios |
| `lks_reviews` | Pedidos de revisão de site suspenso e a resposta | Lê os próprios, sem saber quem da equipe respondeu |
| `lks_prices` | Preços em vigor, uma linha só | Sem acesso direto |
| `lks_payment_events` | Avisos de pagamento | Sem acesso |
| `lks_admins` | Equipe e a função de cada pessoa | Sem acesso |
| `lks_notices` | Avisos por e-mail: o que aconteceu, para quem e se foi enviado. Sem o texto nem o endereço | Sem acesso |
| `lks_audit` | Auditoria. Só recebe linhas | Sem acesso |
| `lks_usage_daily`, `lks_ai_daily` | Consumo por dia | Sem acesso |
| `lks_rate`, `lks_cleanup`, `lks_slug_hold` | Limites, limpeza e endereços reservados | Sem acesso |

- Todas têm RLS. O visitante não lê nada.
- O cliente não grava direto em nenhuma. Ele só chama 5 funções: salvar, renomear, voltar versão, excluir e recuperar.
- Pagamento, publicação, endereço e situação só mudam por funções do servidor.
- As mudanças de situação do site seguem uma lista de caminhos permitidos (`lks_can_move`).

## Atenção ao aplicar

A **013** separa a hospedagem mensal (`paid_until`) do domínio anual (`domain_until`) e troca os preços. Quem já tinha o plano anual com domínio fica com as duas datas iguais à que já pagou. Ela troca funções que o código antigo usa: aplique junto com a publicação do código novo.

Sem a 010, a tela Publicação do cliente e os detalhes de um projeto no painel não abrem. Por isso ela vem antes do código.

A 006 dá a função de proprietário a quem já estava em `lks_admins`, porque essas pessoas já podiam tudo. O painel precisa dela: sem a 006, ele não abre.

A 002 retira do cliente a gravação **direta** em `lks_projects` e `lks_project_versions`. Nada no site atual grava ali. Se você usa essas tabelas em outro sistema, avise antes.
