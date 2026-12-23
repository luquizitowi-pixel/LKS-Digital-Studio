# Minha conta: análise, arquitetura e o que falta ligar

Escrito em 23/12/2026. A migração 011 foi aplicada no banco real em 23/12/2026, com backup antes e conferência depois: estrutura idêntica à do ensaio e dados sem mudança.

## O que existia

Seis abas, com aparência, nome, senha, sair e apagar a conta. Projetos, publicação, pagamentos, domínios e avisos por e-mail já funcionavam no servidor, mas quase nada aparecia na conta. Não havia foto, dados da pessoa, preferências na conta, avisos na tela, lista de aparelhos, duas etapas para clientes nem cópia dos dados.

## O que mudou na estrutura

| Peça | Função |
| --- | --- |
| `supabase/migrations/011_conta.sql` | Tabelas `lks_accounts` (perfil, foto, preferências, e-mail de avisos) e `lks_inbox` (avisos na tela). Só acrescenta; pode ser aplicada de novo. Redefine `lks_my_project` e `lks_notices_next` sem mudar o que já faziam. |
| `api/conta.js` | Uma rota para ver, salvar, exportar e proteger a conta. Tudo é conferido no servidor. |
| `js/plataforma/conta.js`, `js/account.js`, `js/account-auth.js`, `js/auth-client.js` | Tela e login. |
| `css/conta.css` | Visual, só com os tons do tema. |

Decisões:

- O navegador não lê nem grava as tabelas novas: só a API, com a pessoa identificada pelo login.
- **Duas etapas valem no servidor e no banco.** Quem ligou não consegue ver nem mudar nada só com a senha, nem chamando o banco direto.
- Google, GitHub e Microsoft usam o login do Supabase, com `state` e PKCE. O segredo de cada serviço fica no Supabase. A ficha de acesso devolvida é jogada fora: a LKS não usa.
- O e-mail de avisos é separado do e-mail de entrada e só vale depois de um código de 6 números (15 minutos, 5 tentativas).
- Avisos de pagamento, vencimento e problema não podem ser desligados. "Site no ar" e "domínio ligado" podem.
- Avisos na tela somem depois de 90 dias. O registro de segurança continua.
- Os limites mostrados (20 projetos, 200 MB) são os que o banco aplica.

## Como ligar cada parte

| Parte | O que falta |
| --- | --- |
| Toda a conta | Ligar login e hospedagem ([CONFIGURAR.md](CONFIGURAR.md)). Variáveis: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LKS_HOSTING_URL`, `LKS_HOSTING_TOKEN`, `LKS_SITES_DOMAIN`. |
| Google | Supabase, Authentication, Providers, Google: Client ID e Secret do Google Cloud (gratuito). |
| GitHub (opcional) | O mesmo caminho, com um OAuth App do GitHub. |
| Microsoft (opcional) | O mesmo caminho, provedor Azure, com um aplicativo do Microsoft Entra. |
| Conectar a uma conta já aberta | Supabase, Authentication, Sign In / Providers: ligar **Allow manual linking**. |
| Voltar para o site certo | Em URL Configuration, permitir `https://ENDEREÇO/?conta=google`, `?conta=conectada`, `?conta=email`, `?conta=senha` e `?conta=confirmada`. |
| Duas etapas | Supabase, Authentication, Multi-Factor: aplicativo de códigos (TOTP) ligado. É o padrão e é gratuito. |
| E-mail de avisos e avisos por e-mail | `RESEND_API_KEY` e `LKS_EMAIL_FROM`. |
| Pagamentos | `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET`. |

Os botões de conectar aparecem sozinhos quando o provedor é ligado no Supabase. Enquanto não, a tela diz "Disponível após configuração".

**Cliente que perdeu o celular e a chave:** no Supabase, em Authentication, Users, abra a pessoa e remova o fator. Confirme antes que é ela mesma.

## O que não existe

Google Drive, Dropbox, agendas, ler ou enviar pelo Gmail do cliente, outros idiomas, envio de novidades e histórico das mensagens do formulário. A tela não promete nada disso. Para incluir outro provedor de login basta uma linha em `SERVICES`, em `js/plataforma/conta.js`.
