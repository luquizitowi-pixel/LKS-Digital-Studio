# Arquitetura da publicação de sites

Outros documentos: [ligar tudo](CONFIGURAR.md) · [hospedagem](HOSPEDAGEM.md) · [publicação](PUBLICACAO.md) · [pagamentos](PAGAMENTOS.md) · [domínios](DOMINIOS.md) · [loja](LOJA.md) · [painel da equipe](ADMINISTRACAO.md) · [API](API.md) · [banco](BANCO.md) · [segurança](SEGURANCA.md) · [custos](CUSTOS.md) · [testes](TESTES.md)

A LKS roda hoje na Vercel. O mesmo código também roda inteiro na Cloudflare, pronto para a troca: [CLOUDFLARE.md](CLOUDFLARE.md).

Decisão tomada em dezembro de 2026. Vale para a primeira versão.

## Escolha

| Parte | Serviço | Por quê |
|---|---|---|
| Sites dos clientes | **Cloudflare: um Worker e um banco D1** | Um só projeto atende todos os sites; sem cobrança de tráfego; subdomínios e domínios próprios com SSL |
| Contas, projetos, fila e pagamentos | **Supabase** (já existente) | Login pronto e regras de acesso no próprio banco |
| Painel, IA e API | Hoje **Vercel**; para vender, **Cloudflare** | O plano grátis da Vercel não permite uso comercial |
| Pagamento | **Mercado Pago, só Pix** | QR Code e copia e cola na própria LKS; não há cartão nem boleto |

## Alternativas comparadas

Valores consultados em dezembro de 2026, por busca nas páginas oficiais. As páginas não puderam ser abertas diretamente neste ambiente: **confira antes de contratar**.

| Opção | Custo | Sites e domínios | Motivo da decisão |
|---|---|---|---|
| **Workers + D1** | Grátis até 100 mil acessos por dia e 500 MB, sem cartão | Domínio próprio como zona grátis | **Escolhida** |
| Workers + R2 | Grátis até 100 mil acessos por dia e 10 GB, com cartão. Depois, US$ 5 por mês com 10 milhões de acessos; US$ 0,30 por milhão extra; US$ 0,015 por GB guardado; tráfego grátis | 100 domínios próprios incluídos; US$ 0,10 por mês cada extra | Pede cartão. É o caminho natural se os 500 MB acabarem |
| Cloudflare Pages | Parecido | Um projeto por site | Limite de projetos por conta |
| Vercel | Pro cerca de US$ 20 por mês; tráfego cobrado além da cota | Um projeto ou domínio por site | Mistura os sites dos clientes com o painel. O plano grátis é para uso não comercial |
| Supabase Storage | Grátis: 1 GB e 5 GB de tráfego. Pro: US$ 25, 250 GB de tráfego, US$ 0,09 por GB extra | Sem domínio por site | Não é hospedagem de páginas; tráfego pago |
| S3 e semelhantes | Armazenamento e tráfego cobrados | Precisa de CDN à parte | Mais peças para manter |

## Como funciona

```
Navegador ── login ──────────────► Supabase Auth
    │
    └── /api (Vercel) ── RLS ────► Supabase: projetos, versões, fila, pedidos, auditoria
             │
             ├── pagamento ──────► Mercado Pago ── aviso assinado ──► /api/pagamentos
             └── publicação ─────► Worker (endereço de administração, com token) ──► D1
                                      ▲
Visitante ── cliente.lksdigital.com.br┘        A cada minuto o Worker acorda /api/processar
```

1. **O servidor monta o site.** O cliente envia só o projeto (textos, cores e fotos). O HTML é gerado pelo mesmo desenho da prévia; não há como subir código.
2. **Arquivos imutáveis.** O nome de cada arquivo é o hash do conteúdo, e a hospedagem confere o hash ao gravar.
3. **Troca por ponteiro.** O endereço aponta para uma publicação já conferida. Uma falha antes da troca não afeta o site no ar.
4. **Ordem das mudanças.** Cada ponteiro tem um número que só cresce: uma tarefa atrasada não desfaz uma suspensão.
5. **Fila no banco.** Cada publicação é uma linha com estado, tentativas e prazo de trava. Se a função cair, outra continua.

## Isolamento

- Cada site tem um espaço próprio na hospedagem, com identificador aleatório.
- O Worker só entrega arquivos do site dono do endereço.
- A administração só responde no endereço próprio dela e com token.
- No banco, as regras (RLS) filtram pelo dono; pagamento, estado e endereço só mudam por funções do servidor.

## Consequências financeiras

Fixo de R$ 0 por mês, com limites. Os tetos, o que acontece ao chegar neles e quantos clientes cabem estão em [CUSTOS.md](CUSTOS.md).

## Migração futura

Os sites são arquivos estáticos comuns, e o Worker usa só a API padrão de requisições e um armazenamento de chave e valor. `scripts/hospedagem-local.mjs` roda o mesmo código em Node com uma pasta, o que mostra que ele pode sair da Cloudflare.

## Fontes

[Workers, preços](https://developers.cloudflare.com/workers/platform/pricing/) · [R2, preços](https://developers.cloudflare.com/r2/pricing/) · [Cloudflare for SaaS, planos](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/) · [Worker como origem](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/) · [Supabase, preços](https://supabase.com/pricing) · [Supabase, pausa](https://supabase.com/docs/guides/platform/free-project-pausing) · [Vercel, cron](https://vercel.com/docs/cron-jobs/usage-and-pricing) · [Mercado Pago, avisos](https://www.mercadopago.com.br/developers/en/docs/checkout-pro/payment-notifications)
