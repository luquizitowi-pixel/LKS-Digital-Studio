# Como ligar a plataforma

Sem estes passos, a parte de contas, publicação e pagamento fica desligada e o resto do site funciona igual. Faça na ordem. **Ligue primeiro com credenciais de teste.**

## 1. Banco (Supabase)

1. Faça uma cópia do banco: **Database > Backups** (ou exporte as tabelas).
2. **No projeto atual da LKS isto já foi feito, até a 017, no banco real e no de teste.** Em um projeto novo, em **SQL Editor**, rode um arquivo por vez, nesta ordem: `supabase/migrations/002_projetos.sql`, `003_publicacao.sql`, `004_pagamentos.sql`, `005_dominios_uso.sql`, `006_equipe_avisos.sql`, `007_controle_ia.sql`, `008_painel.sql`, `009_copias.sql`, `010_comercial.sql`, `011_conta.sql`, `012_loja_dominio.sql`, `013_hospedagem_e_dominio.sql`, `014_titular_do_dominio.sql`, `015_regras_de_acesso.sql`, `016_revisao_de_suspensao.sql`, `017_sessao_encerrada.sql`, `018_vigia_dos_sites.sql` (só ela ainda não foi aplicada). **A 007, a 008, a 010 e a 011 precisam estar no banco antes de publicar esta versão do código:** sem a 007 a IA fica parada, sem a 008 o painel não abre, e sem a 010 a tela Publicação não abre, sem a 011 a Minha conta não carrega, e sem a 012 não há loja nem domínio próprio, e o Resumo do painel não abre. Sem a 013, o site abre, mas não cobra. Sem a 014, não dá para pedir registro de domínio nem baixar os dados da conta. Cada um roda inteiro ou não faz nada, e pode ser repetido.
3. Eles contam com as tabelas `lks_projects` e `lks_project_versions`, que já existem no projeto atual. Nenhum apaga tabelas ou linhas.
4. Em **Authentication > URL Configuration**, preencha o endereço do site e libere `https://SEU-DOMINIO/?conta=senha` e `https://SEU-DOMINIO/?conta=confirmada`. Para entrar com o Google, libere também `https://SEU-DOMINIO/?conta=google` e ligue o provedor Google em **Authentication > Sign In / Providers** com o ID e o segredo criados no Google Cloud (sem custo). O botão aparece sozinho quando o provedor está ligado. GitHub, Microsoft, troca de e-mail e os outros endereços a liberar estão em [MINHA-CONTA.md](MINHA-CONTA.md).
5. Em **Authentication**, mantenha a confirmação de e-mail ligada e configure um SMTP próprio: o envio padrão do Supabase é só para testes. Com a Resend (passo 5), use servidor `smtp.resend.com`, porta `465`, usuário `resend` e a chave da Resend como senha. Depois, em **Authentication > Emails**, cole os modelos com a cara da LKS que estão em `supabase/emails/` (cadastro, senha e troca de e-mail). Passo a passo para o projeto de teste em [EMAILS-DE-LOGIN.md](EMAILS-DE-LOGIN.md).

## 2. Hospedagem dos clientes (Cloudflare)

Precisa de um domínio cujo DNS esteja na Cloudflare.

1. Crie o banco: `npx wrangler d1 create lks-sites` e coloque o número dele em `database_id`, em `hospedagem/wrangler.toml`. É grátis e não pede cartão. O conector faz isso sozinho.
2. Em `hospedagem/wrangler.toml`, troque `lksdigital.com.br` pelo seu domínio.
3. No computador (a ferramenta da Cloudflare não roda no Termux), dentro de `hospedagem/`:

```
npm install
npx wrangler login
npx wrangler secret put ADMIN_TOKEN
npx wrangler secret put CRON_SECRET
npx wrangler deploy
```

Para cada segredo, gere um valor diferente com `openssl rand -hex 32` e guarde: os mesmos valores vão para a Vercel.

4. No DNS da Cloudflare:

| Tipo | Nome | Valor | Proxy |
|---|---|---|---|
| AAAA | `*` | `100::` | Ligado |
| AAAA | `hospedagem` | `100::` | Ligado |
| (o que a Vercel pedir) | `www` e raiz | (o que a Vercel pedir) | **Somente DNS** |

A rota `*/*` recebe tudo o que passa pelo proxy. Por isso o site da LKS precisa ficar em "Somente DNS".

## 3. Domínio próprio dos clientes

Crie um token de API com **Zone (Edit)**, **DNS (Edit)** e **Workers Routes (Edit)**, em todas as zonas da conta. Preencha `LKS_CF_API_TOKEN` e `LKS_CF_ACCOUNT_ID`. Cada domínio de cliente vira uma zona grátis na sua conta ([DOMINIOS.md](DOMINIOS.md)). A Cloudflare pode limitar quantas zonas grátis uma conta nova cria: se recusar, o cliente é avisado e nada é cobrado.

Sem isto, o plano com domínio próprio não é oferecido.

## 4. Pagamento (Mercado Pago)

1. A conta é do responsável adulto autorizado, com uma **chave Pix cadastrada** no aplicativo.
2. Em **Suas integrações**, crie uma aplicação para pagamentos on-line com **Checkout Transparente (API de Pagamentos)**.
3. No endereço de teste, use só o token de uma **conta de teste do tipo vendedor**. O servidor recusa qualquer outro.
4. Em **Webhooks**, cadastre `https://SEU-DOMINIO/api/pagamentos?origem=mercadopago`, evento **Pagamentos**, e copie a assinatura secreta.
5. Gere um Pix na tela Publicação e confira: valor, QR Code, código e validade. A documentação que lemos não explica como aprovar um Pix de teste; se não houver como, a aprovação só se comprova com um Pix real de valor aprovado por você.
6. Só depois troque pelo token de produção, no site principal.

## 5. Avisos por e-mail (Resend)

Opcional. Sem isto a venda e a publicação funcionam, mas ninguém recebe e-mail.

1. Crie uma conta em [resend.com](https://resend.com), adicione o seu domínio e crie no DNS os registros que ela mostra.
2. Crie uma chave de API e preencha `RESEND_API_KEY` e `LKS_EMAIL_FROM` na Vercel. Ex.: `LKS Digital Studio <avisos@SEU-DOMINIO>`.
3. No painel, em **Pronto para vender**, toque em **Enviar e-mail de teste**.

O cliente recebe: pagamento confirmado, site no ar (com endereço, painel e como baixar o código), pedido novo na loja, publicação com problema, plano perto de vencer, vencido, site suspenso ou de volta e domínio ligado. O proprietário recebe: venda, publicação com problema, pagamento para conferir, pedido de registro de domínio e cobrança segurada. O plano grátis da Resend tem limite por dia; o que passar é enviado depois, em até 1 dia.

## 6. Variáveis na Vercel

Na Cloudflare são as mesmas; veja [CLOUDFLARE.md](CLOUDFLARE.md).

**Settings > Environment Variables**. Nunca em arquivos da pasta `js/`.

| Variável | De onde vem |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Supabase, Project Settings > API |
| `SUPABASE_SERVICE_ROLE_KEY` | Mesmo lugar. **Secreta: dá acesso total ao banco** |
| `LKS_PUBLIC_URL` | Endereço do site, ex.: `https://www.seudominio.com.br` |
| `LKS_HOSTING_URL` | `https://hospedagem.SEU-DOMINIO` |
| `LKS_HOSTING_TOKEN` | O `ADMIN_TOKEN` do Worker |
| `LKS_CRON_SECRET` | O `CRON_SECRET` do Worker |
| `LKS_SITES_DOMAIN` | `SEU-DOMINIO` (os sites ficam em `cliente.SEU-DOMINIO`) |
| `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | Mercado Pago |
| `LKS_CF_API_TOKEN`, `LKS_CF_ACCOUNT_ID` | Cloudflare, passo 3. Opcionais |
| `LKS_OWNER_EMAIL` | O seu e-mail de acesso. É ele que abre o painel na primeira vez |
| `RESEND_API_KEY`, `LKS_EMAIL_FROM` | Resend, passo 5. Opcionais |
| `LKS_GRACE_DAYS` | Opcional. Dias de tolerância. Padrão: 7 |

`LKS_SITES_URL`, `LKS_SITES_RESOLVE`, `LKS_CHECK_MS`, `LKS_DNS_SERVER`, `LKS_CF_API_URL`, `MP_API_URL` e `RESEND_API_URL` existem só para testes. **Não cadastre na Vercel.**

Preencha também `js/auth-config.js` com a URL e a chave **pública** (anon). É isso que faz o login aparecer.

## 7. Primeiro acesso ao painel

1. Preencha `LKS_OWNER_EMAIL` na Vercel com o seu e-mail.
2. Crie a conta pelo site com esse mesmo e-mail e confirme pelo link recebido.
3. Entre em `https://SEU-DOMINIO/admin`. Você vira o proprietário.

4. O painel pede para ligar o código do celular (Google Authenticator ou parecido). É obrigatório para toda a equipe.

Isso só vale enquanto não existe um proprietário. As outras pessoas entram pela seção **Equipe** do painel.

## 8. Conferência antes de vender

Abra **Pronto para vender** no painel. Ele testa cada serviço na hora e diz o que falta. Com tudo certo, faça uma venda de teste:

1. Crie uma conta de teste, um site, escolha o endereço e gere o Pix de teste.
2. O site precisa abrir sozinho em até 2 minutos, com a janela aberta ou fechada.
3. Mude um texto, atualize, volte para a versão anterior e tire do ar.
4. No painel, suspenda e reative.
5. Peça a devolução pela conta do cliente, devolva pelo painel e confira se o site foi suspenso.
6. Entre com uma segunda conta e confira que nada da primeira aparece.

## Testar no celular (Termux)

`bash COMECAR.sh` abre o site. Para testar também a publicação no aparelho, use um projeto **de teste** do Supabase e as variáveis comentadas no fim do `.env.example`. O script liga a hospedagem local sozinho, e os sites abrem em `http://nome.sites.localhost:8787`. O aviso do Mercado Pago não chega ao celular; use **Já paguei, conferir**.

## Como voltar atrás

- **Parar só os e-mails:** retire `RESEND_API_KEY`.
- **Desligar tudo sem apagar nada:** esvazie `js/auth-config.js`. O login e a publicação somem, e os sites já publicados continuam no ar.
- **Parar só as vendas:** retire `MP_ACCESS_TOKEN`.
- **Worker com problema:** `npx wrangler rollback`.
