# Custos e limites

Preços consultados em dezembro de 2026, por busca nas páginas oficiais. **Confira antes de contratar.** A conta do painel está em `api/_lib/custos.js`.

## Fixo por mês: R$ 0

Tudo o que a LKS usa cabe em plano grátis que aceita uso comercial. Nenhum pede cartão.

| Serviço | Grátis até | Ao passar do limite |
|---|---|---|
| Cloudflare Workers (LKS, sites e fila) | 100 mil acessos por dia; 10 milésimos de segundo por pedido | Para até o dia virar. Sem cobrança |
| Cloudflare D1 (arquivos dos sites) | 500 MB por banco | Recusa gravar. A LKS para em 450 MB |
| Cloudflare DNS e certificados | Sem limite de acessos | |
| Supabase Free | 500 MB de banco, 5 GB de saída por mês | Só leitura, ou pausa. Sem cobrança |
| Resend Free | 100 e-mails por dia, 3 mil por mês, 1 domínio | O resto espera a vez |
| Pexels | 200 buscas por hora | Site sai com ilustração |
| Vercel Hobby | **Não serve para vender:** é [só para uso pessoal ou não comercial](https://vercel.com/legal/terms), seção 4 dos termos (conferido em 28/12/2026) | Por isso o destino é a Cloudflare |

Pagos: o domínio (R$ 40 por ano, comprado) e a IA (crédito pré-pago, ainda não comprado).

**Retirados do projeto por pedirem cartão ou cobrarem:** Workers Paid, R2, Cloudflare for SaaS e Vercel Pro.

## Quantos clientes cabem

Saída de `node scripts/projecao-custos.js`:

| Teto grátis | Clientes que cabem |
|---|---|
| Acessos | 696 |
| **Arquivos dos sites** | **90** |
| Banco | 400 |
| E-mails | 500 |

| Clientes | Serviços | IA | Domínio da LKS | Total por mês |
|---|---|---|---|---|
| 10 | R$ 0,00 | R$ 3,14 | R$ 3,33 | **R$ 6,47** |
| 30 | R$ 0,00 | R$ 9,42 | R$ 3,33 | **R$ 12,76** |
| 50 | R$ 0,00 | R$ 15,71 | R$ 3,33 | **R$ 19,04** |
| 90 | R$ 0,00 | R$ 28,27 | R$ 3,33 | **R$ 31,60** |

**O consumo é hipótese**, porque ainda não há clientes para medir: 1.000 visitas por site ao mês, 4 pedidos por visita, 5 MB guardados, 6 e-mails, 3 projetos e 10 mudanças com IA por cliente ao mês. Troque pelos números do painel: `node scripts/projecao-custos.js visitas=3000 guardadoMb=8`.

- O teto de acessos é **de todos os sites juntos**. Um site que viraliza pode parar os outros naquele dia. É o principal risco de ficar no grátis.
- O Supabase grátis pausa após 1 semana sem uso; a fila usa o banco a cada minuto. Ele não faz cópia: ligue a da LKS ([BACKUP.md](BACKUP.md)).
- A IA nunca passa do orçamento do painel, que começa em US$ 5 por mês e US$ 1 por dia.

Taxas do Mercado Pago: Pix 0,99%; cartão de 3,98% a 4,99%. Em R$ 14,90: cerca de R$ 0,15 no Pix e de R$ 0,59 a R$ 0,74 no cartão.

O domínio próprio (R$ 149,90 por ano) inclui o **registro do domínio**, um custo real que a LKS paga. Confira o preço no Registro.br antes de cada pedido.

## Pedido longo na criação do site

O cliente pode escrever até 20.000 linhas (ou 1 milhão de letras). A IA lê tudo uma única vez, em partes, e guarda um resumo de até 12.000 letras, usado dali em diante. No tamanho máximo, a leitura custa cerca de US$ 0,04 (estimativa pela tabela de preços; não medida com a IA real). O limite é de 6 leituras longas por hora e 12 por dia por pessoa, e todas contam no orçamento da IA.

## De onde vem cada número do painel

| Número | Origem |
|---|---|
| Acessos e transferência | **Medido** pelo Worker. Se ele reiniciar no meio de um bloco de 20 segundos, esse bloco se perde |
| Publicações, falhas, recebido, banco, fotos | **Medido** no banco |
| Tokens de IA | **Medido** em cada resposta |
| Custo em dólar e taxa de pagamento | **Estimado** com a tabela de preços |
| Limites dos planos grátis | **Medido** no banco e na hospedagem. Os acessos ao site da LKS e à fila aparecem só no painel da Cloudflare |

## Limites contra abuso

| O quê | Limite |
|---|---|
| Projetos por conta | 20 |
| Foto | 3 MB |
| Versões guardadas por projeto | 50 |
| Domínios por site | 3 |
| Produtos por loja | 100 |
| Fotos por projeto e por conta | 20 MB e 60 MB |
| Pedidos à API | 120 por minuto por conta |
| Gasto com IA | Orçamento por dia e por mês no banco, um só para todos os servidores |

O painel destaca sites acima de 300 mil acessos ou 20 GB no mês. Nada é bloqueado sozinho: a equipe decide.
