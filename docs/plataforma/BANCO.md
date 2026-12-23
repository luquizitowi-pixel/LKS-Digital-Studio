# Banco de dados

Migrações em `supabase/migrations/`, de 002 a 012. Elas só acrescentam, e podem ser repetidas. **Da 002 à 012 estão aplicadas no banco real** desde 23/12/2026 (para voltar atrás: `supabase/desfazer/`), e a estrutura foi conferida: é idêntica à do banco de testes.

| Tabela | Guarda | O cliente |
|---|---|---|
| `lks_projects`, `lks_project_versions` | Projetos e versões | Lê os próprios |
| `lks_sites` | Situação, endereço, plano e vencimento | Lê os próprios |
| `lks_assets` | Fotos | Lê as próprias |
| `lks_deployments` | Publicações e fila | Lê as próprias |
| `lks_orders` | Pedidos. Valor e dono não mudam; não podem ser apagados | Lê os próprios |
| `lks_domains` | Domínios próprios | Lê os próprios |
| `lks_stores`, `lks_products` | Loja e produtos | Lê os próprios |
| `lks_shop_orders`, `lks_shop_items` | Pedidos feitos na loja do cliente. Não têm relação com `lks_orders`, que são os pagamentos à LKS | Lê os da própria loja, sem a chave do comprador |
| `lks_subscriptions` | Renovação automática. Valor e plano não mudam; não pode ser apagada | Lê as próprias, sem o código do provedor |
| `lks_requests` | Pedidos de devolução e a resposta | Lê os próprios |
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

Sem a 010, a tela Publicação do cliente e os detalhes de um projeto no painel não abrem. Por isso ela vem antes do código.

A 006 dá a função de proprietário a quem já estava em `lks_admins`, porque essas pessoas já podiam tudo. O painel precisa dela: sem a 006, ele não abre.

A 002 retira do cliente a gravação **direta** em `lks_projects` e `lks_project_versions`. Nada no site atual grava ali. Se você usa essas tabelas em outro sistema, avise antes.
