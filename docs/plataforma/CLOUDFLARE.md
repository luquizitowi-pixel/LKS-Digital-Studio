# A LKS na Cloudflare

Este guia prepara a troca da Vercel pela Cloudflare. **Nada aqui foi publicado.** Enquanto a troca não for feita, a Vercel continua funcionando como sempre: os dois lugares usam o mesmo código.

## O que é usado, e por quê

| Peça | Para quê | Custo |
|---|---|---|
| Worker `lks-app` (`nuvem/`) | As funções de `/api` e o relógio da fila | Grátis até 100 mil pedidos por dia |
| Arquivos estáticos do Worker | As páginas da LKS | Grátis e sem limite de acessos |
| Worker `lks-sites` (`hospedagem/`) | Os sites dos clientes | O mesmo teto de 100 mil |
| D1 | Arquivos e fotos dos clientes | Grátis até 500 MB |
| Zonas grátis | Domínio próprio dos clientes | Grátis |

**Não são usados por pedirem cartão ou cobrarem:** Workers Paid, R2 e Cloudflare for SaaS. **Nem por necessidade:** KV, Durable Objects e Queues (o banco já faz a trava e a fila). As contas e os projetos continuam no Supabase.

O plano grátis permite 50 chamadas externas e 10 milésimos de segundo de processamento por pedido. Por isso as publicações sobem em lote, e a fila roda em 5 partes separadas, com uma publicação por minuto. **O uso comum foi medido na Cloudflare real e cabe no limite; a publicação de um site ainda não foi medida.** Os números estão em [ANTES-DA-API.md](../ANTES-DA-API.md).

## O que mudou no código

| Diferença da Cloudflare | Solução | Onde |
|---|---|---|
| A função recebe outro formato de pedido | Tradutor, sem nenhuma regra dentro | `nuvem/entrada.mjs` |
| Não dá para escolher o servidor de DNS, e DNS com defeito parece "não existe" | Consulta por HTTPS, que separa os dois casos | `api/_lib/rede.js` |
| Não dá para conferir o IP na hora de conectar | Confere antes; a borda da Cloudflare também recusa endereço interno | `api/_lib/rede.js` |
| Destino fora do ar vira uma página de erro 52x | Tratado como queda de conexão, inclusive na conta da IA | `api/_lib/rede.js`, `ia.js`, `plataforma.js` |
| Proibido sortear números enquanto o código carrega | Sorteio só no primeiro uso | `api/_lib/security.js` |
| Os arquivos do site do cliente não estão no disco | Vão junto no pacote | `nuvem/wrangler.toml` |
| Quem fecha a página pode cancelar o pedido | O trabalho ganha até 30 segundos para terminar | `nuvem/entrada.mjs` |
| O endereço do visitante vem em outro cabeçalho | Só vale o que a Cloudflare escreve; fica fixo no código | `nuvem/entrada.mjs` |

As páginas públicas e os cabeçalhos de segurança saem de `.vercelignore` e `vercel.json` (`scripts/preparar-cloudflare.js`). Há uma lista só para os dois lugares.

## Fazer a troca

**Caminho curto:** `scripts/conectar-dominio.js` faz sozinho os passos 2, 3, 5, 7, 8 e 10 ([CONECTAR-DOMINIO.md](CONECTAR-DOMINIO.md)). O passo a passo abaixo é o caminho manual.

Precisa de computador, de um domínio com DNS na Cloudflare e de a hospedagem dos clientes já estar ligada ([CONFIGURAR.md](CONFIGURAR.md)).

1. Confira o pacote, sem publicar: `cd hospedagem && npm install && npm run conferir:app`.
2. Em `nuvem/wrangler.toml`, troque `lksdigital.com.br` pelo seu domínio. Para testar antes, use `teste.SEU-DOMINIO/*` na rota.
3. No DNS da Cloudflare, crie `AAAA` `teste` com valor `100::` e proxy ligado.
4. Cadastre cada chave: `npx wrangler secret put NOME -c ../nuvem/wrangler.toml`. São as mesmas variáveis da Vercel ([lista](CONFIGURAR.md#6-variáveis-na-vercel)), mais `ANTHROPIC_API_KEY`, `FORMSPREE_FORM_ID` e `PEXELS_API_KEY`. Não cadastre `LKS_PROXY`.
5. Publique: `npm run publicar:app`.
6. Abra `https://teste.SEU-DOMINIO/admin` e, em **Pronto para vender**, confira cada item. Faça a venda de teste do [passo 8](CONFIGURAR.md#8-conferência-antes-de-vender).
7. Com tudo certo, mude a rota para `www.SEU-DOMINIO/*`, publique de novo e troque no DNS o `www` por `AAAA` `100::` com proxy ligado.
8. Crie em **Rules > Redirect Rules** o desvio do domínio sem `www` para o `www`, e no DNS um `AAAA` `@` com `100::` e proxy ligado.
9. Atualize o endereço em: `LKS_PUBLIC_URL`, `ALLOWED_ORIGINS`, Webhooks do Mercado Pago e **URL Configuration** do Supabase.
10. Em `hospedagem/wrangler.toml`, deixe `LKS_URL = ""` e publique: o `lks-app` já tem relógio próprio. Os dois ligados ao mesmo tempo não causam publicação nem cobrança em dobro, só pedidos a mais.

## Voltar atrás

- **Versão com problema:** `npx wrangler rollback -c ../nuvem/wrangler.toml`.
- **Voltar para a Vercel:** no DNS, aponte o `www` para a Vercel com **Somente DNS**, devolva `LKS_URL` no `hospedagem/wrangler.toml` e publique. O banco e os arquivos dos clientes não mudam de lugar em nenhum dos casos.

Só apague o projeto da Vercel depois de algumas semanas sem problema.

## O que só a Cloudflare de verdade pode provar

- Os sites dos clientes e a hospedagem ficam na mesma zona do `lks-app`. A opção `global_fetch_strictly_public` existe para isso, mas o motor local a ignora.
- Tempo de processamento da publicação dentro do limite grátis.
- Domínio próprio de um cliente, da troca dos servidores ao certificado.
- Cancelamento quando a pessoa fecha a página: o motor local nunca cancela.
- Tempo de resposta entre a Cloudflare e o Supabase.

Os passos 5 e 6, em `teste.SEU-DOMINIO`, provam tudo isso antes de qualquer visitante chegar.

## Testar neste computador

```
node tests/plataforma/nuvem.test.js
LKS_MOTOR=cloudflare node tests/tudo.js
```

O primeiro liga o pacote que iria para o ar. O segundo roda todas as suítes com as funções no motor da Cloudflare.
