# LKS Digital Studio — Plano 02: Contas e usuários

## O que este pacote contém
- `js/auth/lks-auth.js`: camada de autenticação para cadastro, login, logout,
  sessão, leitura do usuário, recuperação de senha e eventos de autenticação.
- `supabase/migrations/001_accounts.sql`: tabela de perfil vinculada a
  `auth.users`, políticas RLS e criação automática de perfil.
- `instalar.sh`: instala os arquivos sem sobrescrever arquivos existentes.

## Estado desta entrega
Esta é a **base técnica isolada** do Plano 02. Ela não afirma que o formulário
visual da página já esteja conectado: a integração com os elementos reais da
interface depende de conferir o HTML/JS atual da LKS. O instalador não modifica
`index.html`, `js/account.js`, `js/app.js` nem configurações de produção.

## Instalação
No Termux:
```bash
cd /storage/emulated/0/Download/LKS-Digital-Studio
bash /storage/emulated/0/Download/LKS-PLANO-02/instalar.sh
```
Ou extraia o ZIP na pasta do projeto e execute `bash instalar.sh`.

## Configuração Supabase
1. Abra o painel do projeto Supabase e entre em SQL Editor.
2. Revise e execute `supabase/migrations/001_accounts.sql`.
3. Em Authentication > URL Configuration, configure a URL do site e URLs
   de redirecionamento permitidas.
4. Use somente Project URL e publishable/anon key no navegador.
5. Nunca exponha `service_role`, senha do banco ou segredos em arquivos públicos.

## Integração JavaScript (quando a interface for conectada)
```js
import { createClient } from '@supabase/supabase-js';
import { createLksAuth } from './auth/lks-auth.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const auth = createLksAuth(supabase);
```

A interface deve tratar erros exibindo mensagens amigáveis, sem registrar senhas,
tokens ou objetos de sessão no console. A autenticação por e-mail pode exigir
confirmação de endereço, conforme a configuração do projeto Supabase.

## Limites
- Nenhuma chave ou senha está incluída.
- Nenhuma conta é criada automaticamente.
- Nenhuma alteração é feita no deploy/Vercel.
- Não execute a migração SQL sem conferir o projeto Supabase correto.
