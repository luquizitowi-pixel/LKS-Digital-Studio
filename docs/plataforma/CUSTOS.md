# Custos e limites

Preços consultados em dezembro de 2026, por busca nas páginas oficiais. **Confira antes de contratar.** A conta do painel está em `api/_lib/custos.js`.

## Fixo por mês

| Serviço | Com a LKS na Cloudflare | Com a LKS na Vercel |
|---|---|---|
| Cloudflare Workers | US$ 5 | US$ 5 |
| Cloudflare R2 (arquivos) | Grátis até 10 GB | Grátis até 10 GB |
| Vercel | Não usa | Cerca de US$ 20. O [plano grátis](https://vercel.com/docs/plans/hobby) é [não comercial](https://vercel.com/docs/limits/fair-use-guidelines) |
| Supabase | Grátis no começo | Grátis no começo |
| Domínio .com.br da LKS | R$ 40 por ano | R$ 40 por ano |
| **Total** | **Cerca de R$ 33** | **Cerca de R$ 150** |

O Supabase grátis tem 500 MB de banco e 5 GB de saída por mês, não faz cópia e pausa após 1 semana sem uso. A fila da LKS usa o banco a cada minuto. As cópias da LKS ([BACKUP.md](BACKUP.md)) cobrem a falta de cópia.

## Projeção com a LKS na Cloudflare

Saída de `node scripts/projecao-custos.js`:

| Clientes | Cloudflare | Supabase | IA | Domínio da LKS | Total por mês | Mensalidades recebidas |
|---|---|---|---|---|---|---|
| 10 | R$ 29,31 | R$ 0,00 | R$ 3,14 | R$ 3,33 | **R$ 35,78** | R$ 84,00 |
| 30 | R$ 29,31 | R$ 0,00 | R$ 9,42 | R$ 3,33 | **R$ 42,07** | R$ 252,00 |
| 50 | R$ 29,31 | R$ 0,00 | R$ 15,71 | R$ 3,33 | **R$ 48,35** | R$ 420,00 |
| 100 | R$ 29,31 | R$ 0,00 | R$ 31,41 | R$ 3,33 | **R$ 64,05** | R$ 840,00 |
| 500 | R$ 75,50 | R$ 146,54 | R$ 157,06 | R$ 3,33 | **R$ 382,43** | R$ 4200,00 |

Passa de R$ 70 por mês: 115 clientes. Supabase Pro: 115 clientes. Cloudflare acima dos US$ 5: 278 clientes.

**O consumo é hipótese**, porque ainda não há clientes para medir: 3.000 visitas por site ao mês, 6 arquivos por visita, 5 MB guardados, 30% com domínio próprio, 3 projetos e 10 mudanças com IA por cliente ao mês, 1 MB de banco por cliente. Troque pelos números do painel: `node scripts/projecao-custos.js visitas=1000 comDominio=0.5`.

- O valor recebido é só das mensalidades de R$ 12,00, antes das taxas. Ficam de fora as publicações, os domínios, os impostos e o registro do domínio de cada cliente, que a LKS paga.
- A conta passa para o Supabase Pro aos 80% do que é grátis. A saída de dados, por causa das cópias diárias, chega antes do espaço.
- A IA nunca passa do orçamento do painel, que começa em US$ 5 por mês e US$ 1 por dia. Pela hipótese acima, ele aperta perto de 100 clientes: aumente no painel, ou a IA para antes do fim do mês.

Taxas do Mercado Pago: Pix 0,99%; cartão de 3,98% a 4,99%. Em R$ 12,00: cerca de R$ 0,12 no Pix e R$ 0,60 no cartão.

O plano com domínio inclui o **registro do domínio**, um custo real que a LKS paga. Confira o preço no Registro.br antes de cada pedido.

## Pedido longo na criação do site

O cliente pode escrever até 20.000 linhas (ou 1 milhão de letras). A IA lê tudo uma única vez, em partes, e guarda um resumo de até 12.000 letras, usado dali em diante. No tamanho máximo, a leitura custa cerca de US$ 0,04 (estimativa pela tabela de preços; não medida com a IA real). O limite é de 6 leituras longas por hora e 12 por dia por pessoa, e todas contam no orçamento da IA.

## De onde vem cada número do painel

| Número | Origem |
|---|---|
| Acessos e transferência | **Medido** pelo Worker. Se ele reiniciar no meio de um bloco de 20 segundos, esse bloco se perde |
| Publicações, falhas, recebido, banco, fotos | **Medido** no banco |
| Tokens de IA | **Medido** em cada resposta |
| Custo em dólar e taxa de pagamento | **Estimado** com a tabela de preços |
| Vercel e Supabase | **Fora da conta.** Veja a fatura deles |

## Limites contra abuso

| O quê | Limite |
|---|---|
| Projetos por conta | 20 |
| Foto | 3 MB |
| Versões guardadas por projeto | 50 |
| Domínios por site | 3 |
| Pedidos à API | 120 por minuto por conta |
| Gasto com IA | Orçamento por dia e por mês no banco, um só para todos os servidores |

O painel destaca sites acima de 300 mil acessos ou 20 GB no mês. Nada é bloqueado sozinho: a equipe decide.
