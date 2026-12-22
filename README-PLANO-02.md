# LKS Digital Studio — Plano 2: Contas e usuários

Este pacote adiciona a base de autenticação Supabase de forma aditiva, sem substituir arquivos existentes.
Ele não ativa autenticação automaticamente na interface: a integração visual deve ser conectada à tela Minha Conta em uma etapa controlada, após configurar as variáveis.

## O que contém
- `api/auth.js`: endpoint serverless para consultar a sessão/token e validar identidade no Supabase Auth.
- `js/auth-client.js`: cliente de autenticação para navegador, carregado somente quando configurado.
- `supabase/PLANO-02-schema.sql`: tabelas mínimas de perfil e políticas RLS.
- `.env.plano-02.example`: nomes das variáveis necessárias.
- `PLANO-02-INTEGRACAO.md`: instalação e configuração.

## Segurança
- Nunca coloque `SUPABASE_SERVICE_ROLE_KEY` no navegador.
- A chave `SUPABASE_ANON_KEY` é pública por natureza, mas a segurança dos dados depende de RLS.
- Não compartilhe `.env.local`, tokens ou chaves.
- Não há criação de contas/admin privilegiado por este pacote.
- Sem as variáveis Supabase, o módulo informa que a autenticação não está configurada e não simula login.

## Limite importante
Como este pacote é instalado sem enviar o projeto atual para análise, ele evita sobrescrever `index.html`, `js/account.js`, `api/*` existentes e `package.json`. A conexão visual com a tela existente precisa ser feita depois de verificar os seletores e o fluxo atual, para não quebrar a LKS.
