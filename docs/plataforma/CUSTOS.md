# Custos e limites

Preços consultados em dezembro de 2026, por busca nas páginas oficiais. **Confira antes de contratar.** A conta do painel está em `api/_lib/custos.js`.

## Fixo por mês

| Serviço | Para testar | Recomendado para vender |
|---|---|---|
| Cloudflare Workers | Grátis (100 mil acessos por dia) | US$ 5 |
| Cloudflare R2 | Grátis até 10 GB | Grátis até 10 GB |
| Supabase | Grátis (500 MB; pausa após 7 dias com pouco uso) | US$ 25 |
| Vercel | Grátis | Cerca de US$ 20. O [plano grátis](https://vercel.com/docs/plans/hobby) é para uso pessoal, [não comercial](https://vercel.com/docs/limits/fair-use-guidelines) |
| **Total** | **Zero** | **Cerca de US$ 50** |

## Exemplo: 100 sites

Cada site com 3.000 visitas por mês, 6 arquivos por visita e 5 MB guardados:

- Acessos: 100 × 3.000 × 6 = 1,8 milhão. Cabe nos 10 milhões incluídos.
- Arquivos: 0,5 GB. Cabe nos 10 GB grátis.
- Custo a mais por causa dos sites: **zero**. O fixo de US$ 50 dá US$ 0,50 por site.

Taxas do Mercado Pago: Pix 0,99%; cartão de 3,98% a 4,99%. Em R$ 12,00: cerca de R$ 0,12 no Pix e R$ 0,60 no cartão.

O plano com domínio inclui o **registro do domínio**, um custo real que a LKS paga. Confira o preço no Registro.br antes de cada pedido.

## Pedido longo na criação do site

O cliente pode escrever até 20.000 linhas (ou 1 milhão de letras). A IA lê tudo uma única vez, em partes, e guarda um resumo de até 12.000 letras, usado dali em diante. No tamanho máximo, a leitura custa cerca de US$ 0,04 (estimativa pela tabela de preços; não medida com a IA real). O limite é de 6 leituras longas por hora por visitante, e todas contam em `LKS_AI_DAILY_USD`.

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
| Gasto com IA | `LKS_AI_DAILY_USD` por dia, por servidor |

O painel destaca sites acima de 300 mil acessos ou 20 GB no mês. Nada é bloqueado sozinho: a equipe decide.
