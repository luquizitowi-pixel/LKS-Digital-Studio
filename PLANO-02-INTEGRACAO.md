# Instalação e ativação — Plano 2

## Instalação pelo Termux
O instalador copia somente arquivos novos. Se `api/auth.js`, `js/auth-client.js` ou o SQL já existirem, ele preserva os originais e guarda a versão do pacote em `plano-02-pendentes/` para revisão.

## Configuração Supabase
1. No painel Supabase, abra Project Settings → API.
2. Copie Project URL e a chave publishable/anon.
3. Na Vercel, cadastre `SUPABASE_URL` e `SUPABASE_ANON_KEY` para Production e Preview.
4. Não cadastre a service-role no navegador. Se futuramente necessária, mantenha somente no servidor.
5. No Supabase SQL Editor, execute `supabase/PLANO-02-schema.sql`.

## Dependência
O projeto já deve ter `@supabase/supabase-js`. O instalador não instala dependências automaticamente nem altera `package.json`, evitando mudanças inesperadas.

## Endpoint
`GET /api/auth` com `Authorization: Bearer <access_token>` valida a sessão e retorna apenas campos públicos mínimos do usuário.
Sem token: HTTP 401. Sem configuração: HTTP 503. Método não suportado: HTTP 405.

## Cliente
`js/auth-client.js` disponibiliza `window.LKSAuth` (signUp, signIn, signOut, getSession, getUser e requestPasswordReset). Para inicializar, carregue o SDK oficial do Supabase antes do arquivo e defina `window.LKS_AUTH_CONFIG = { url: '...', anonKey: '...' }`. Faça isso somente depois de decidir a integração da interface existente.

## Testes
Após a instalação, rode `npm run test:api`. O script de instalação informa o resultado real; não presume que os testes passarão nem altera testes existentes.
