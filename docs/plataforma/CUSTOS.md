# Custos e limites

Preços consultados em dezembro de 2026, por busca nas páginas oficiais. **Confira antes de contratar.** A conta do painel está em `api/_lib/custos.js`.

## Fixo por mês: R$ 0

Tudo o que a LKS usa cabe em plano grátis. Nenhum pede cartão.

Análise completa e pedido enviado à Cloudflare: [CLOUDFLARE-AUTORIZACAO.md](CLOUDFLARE-AUTORIZACAO.md).

**Uso comercial, conferido nas páginas oficiais em 28/12/2026:**

- **Vercel Hobby: não serve.** "You shall only use the Services under a Hobby plan for your personal or non-commercial use" ([termos](https://vercel.com/legal/terms), seção 4). O Pro custa US$ 20 por mês.
- **Cloudflare grátis, site da LKS: não proibido, mas não é o plano indicado.** Nenhum termo lido proíbe uso comercial e a [página do plano](https://www.cloudflare.com/plans/free/) cita loja virtual. Só que a [tabela oficial](https://www.cloudflare.com/plans/network-cdn.md) o descreve como "For personal or hobby projects that aren't business-critical".
- **Cloudflare grátis, sites dos clientes: NÃO tratar como permitido.** Não há confirmação expressa. Os [termos](https://www.cloudflare.com/terms/), seção 2.2.1(a), proíbem vender acesso aos serviços a terceiros sem permissão por escrito e não dizem se hospedar o site do cliente conta. **Não vender antes da resposta por escrito.**
- **Caminhos oficiais para quem atende clientes:** Workers for Platforms (US$ 25 por mês) e o [programa para agências e hospedagens](https://blog.cloudflare.com/self-serve-partners-beta/), descrito como beta fechado; se está aberto hoje, não foi confirmado.
- **O que os termos dizem de cada plano pago** ([plataforma de desenvolvimento](https://www.cloudflare.com/service-specific-terms-developer-platform/), seção 10):
  - Workers for Platforms (US$ 25): é o único com permissão escrita para oferecer funções dos Workers aos usuários finais do cliente ("for use by your End Users").
  - Workers Paid (US$ 5): **não** traz essa permissão. A regra contra revenda vale também para planos pagos.
  - A LKS usa hoje um único Worker comum para todos os sites. Se a resposta da Cloudflare exigir o Workers for Platforms, a hospedagem precisa ser adaptada, com autorização.
- **Domínio próprio de cliente:** os [termos do SSL for SaaS](https://www.cloudflare.com/service-specific-terms-application-services/) permitem proteger endereços dos clientes finais "as part of your integrated SaaS application" e proíbem agir como revenda. A LKS usa hoje uma zona por domínio, não esse serviço. Incluir isso na pergunta à Cloudflare.
- **Cartão:** a seção 2.2.1(h) proíbe coletar dados de cartão em site no plano grátis. A LKS só usa Pix e não pede cartão.
- Os termos da Cloudflare mudam em 15/01/2027. As duas regras acima continuam.

| Serviço | Grátis até | Ao passar do limite |
|---|---|---|
| Cloudflare Workers (LKS, sites e fila) | 100 mil acessos por dia; 10 milésimos de segundo por pedido | Para até o dia virar. Sem cobrança |
| Cloudflare D1 (arquivos dos sites) | 500 MB por banco e 5 GB na conta; 5 milhões de linhas lidas e 100 mil gravadas por dia | Recusa gravar. A LKS para em 450 MB |
| Cloudflare DNS, certificados e tráfego | Sem cobrança por tráfego | Pode limitar quem serve muito vídeo ou arquivo grande |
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

Taxa do Mercado Pago no Pix, único meio aceito: 0,99%. Em R$ 14,90, cerca de R$ 0,15.

**API do Mercado Pago:** a LKS usa a API de Pagamentos. A [documentação](https://www.mercadopago.com.br/developers/en/docs/checkout-api-payments/overview.md) diz que ela continua funcionando, só com correções, e recomenda a Orders API para integrações novas. Não há data de desligamento. A Orders API documenta como [aprovar um Pix de teste](https://www.mercadopago.com.br/developers/en/docs/checkout-api-orders/integration-test/pix); a atual, não. Trocar exige autorização.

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
