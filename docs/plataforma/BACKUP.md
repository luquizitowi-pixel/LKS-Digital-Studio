# Cópia de segurança e restauração

## O que acontece todo dia

Às 3h17 da manhã, o GitHub roda sozinho o arquivo `.github/workflows/backup.yml`:

1. copia o banco inteiro num único instante: tabelas, dados, contas, senhas embaralhadas, celulares cadastrados, regras de acesso (RLS), índices, funções, gatilhos e permissões;
2. **restaura essa cópia em um banco descartável e compara tudo**. Se uma linha ou uma permissão ficar diferente, a cópia é recusada;
3. copia os arquivos dos sites (fotos, páginas, endereços). Só os novos são enviados;
   Copia também o código do projeto, com todo o histórico, e prova que ele abre sozinho. Só envia de novo quando o código muda;
4. fecha tudo com uma chave que só você tem;
5. guarda em um balde separado, lê de volta e confere;
6. apaga só as cópias vencidas. Ficam sempre as 3 últimas, mais uma por dia (7 dias), por semana (4) e por mês (6).

O resultado aparece no painel, em **Pronto para vender**. Se falhar ou passar de 36 horas, os proprietários recebem um e-mail (precisa da Resend ligada). O GitHub também avisa quando a execução falha.

## O que a cópia não leva

- As configurações das telas do Supabase, da Cloudflare, da Vercel e do Mercado Pago. Elas estão descritas em `CONFIGURAR.md` e `.env.example`.
- As chaves e senhas dos serviços. Em caso de perda, crie chaves novas.
- Arquivos no Storage do Supabase e segredos no Vault. A LKS não usa nenhum dos dois hoje; se um dia aparecerem, o painel mostra um aviso.
- As medições de acesso ainda não somadas (no máximo alguns minutos).

## Custo

R$ 0 no tamanho atual: o GitHub não cobra agendamentos em repositório público, e o balde das cópias cabe no plano grátis de um serviço compatível com S3. Se o repositório virar privado, o plano grátis do GitHub tem um limite mensal de uso.

## Por que as execuções aparecem como "skipped"

As execuções de 24 a 27/12/2026 foram puladas de propósito: a cópia só roda depois que a variável `LKS_BACKUP` vale `ligado`. Não é defeito. Se ela for ligada sem as chaves, a execução falha e avisa, em vez de fingir que copiou.

## Ligar pela primeira vez

Faça depois que a migração `009_copias.sql` estiver aplicada e os arquivos estiverem na branch `main` (o GitHub só agenda o que está nela).

### 1. Criar a sua chave (no Termux)

```
pkg install age
age-keygen -o chave-lks.txt
```

A tela mostra a **chave pública**, que começa com `age1`. O arquivo `chave-lks.txt` é a **chave secreta**.

**Guarde a chave secreta em dois lugares fora do celular** (papel e um gerenciador de senhas, por exemplo). Sem ela ninguém abre as cópias, nem a LKS, nem o Supabase. Nunca envie por mensagem e nunca coloque no GitHub.

### 2. Criar o balde das cópias

O R2 da Cloudflare pede cartão, então ele não é usado. Serve qualquer serviço compatível com S3. Sugestão: **Backblaze B2**, que oferece 10 GB grátis; confira no cadastro se continua sem pedir cartão.

1. Crie um balde **privado**, por exemplo `lks-copias`.
2. Ligue o **Object Lock** por 7 dias, para nem quem roubar a chave conseguir destruir as cópias recentes.
3. Crie uma chave de acesso **só para esse balde**.

Os arquivos dos sites são lidos pela própria hospedagem, com uma chave que só lê: gere uma com `openssl rand -hex 32` e grave no Worker com `npx wrangler secret put BACKUP_TOKEN`. Banco, sites e cópias ficam em três empresas diferentes.

### 3. Dar a senha ao leitor do banco (no Supabase)

A migração cria o papel `lks_backup`, que **só consegue ler** e nasce sem poder entrar. No SQL Editor, troque o texto por uma senha longa, só com letras e números:

```sql
alter role lks_backup login password 'TROQUE-POR-UMA-SENHA-LONGA';
```

O endereço usa o **Session pooler** (botão Connect, porta 5432), com `lks_backup` no lugar de `postgres`:

```
postgresql://lks_backup.CODIGO-DO-PROJETO:SENHA@ENDERECO-DO-POOLER:5432/postgres
```

### 4. Preencher no GitHub

Em Settings, Secrets and variables, Actions.

| Onde | Nome | Valor |
|---|---|---|
| Secrets | `LKS_BACKUP_DB_URL` | o endereço do passo 3 |
| Secrets | `LKS_BACKUP_S3_URL` | o endereço S3 do serviço do passo 2 |
| Secrets | `LKS_BACKUP_S3_BUCKET`, `LKS_BACKUP_S3_KEY`, `LKS_BACKUP_S3_SECRET` | `lks-copias` e a chave de leitura e escrita |
| Secrets | `LKS_SITES_HOSPEDAGEM_URL`, `LKS_SITES_HOSPEDAGEM_CHAVE` | `https://hospedagem.SEU-DOMINIO` e o `BACKUP_TOKEN` |
| Variables | `LKS_BACKUP_CHAVE_PUBLICA` | a chave que começa com `age1` (pode ter duas, separadas por vírgula) |
| Variables | `LKS_BACKUP` | `ligado` |

Opcionais, em Variables: `LKS_BACKUP_DIAS`, `LKS_BACKUP_SEMANAS`, `LKS_BACKUP_MESES`.

Depois abra **Actions, Cópia de segurança, Run workflow** e confira o painel.

O GitHub desliga agendamentos de repositórios públicos que ficam 60 dias sem mudanças. Se isso acontecer, o painel e o e-mail avisam em até 36 horas, e basta ligar de novo em Actions.

## Restaurar

Precisa de um computador ou servidor Linux com Node 18 ou mais novo, PostgreSQL 17 e `age`. A restauração **nunca escreve por cima**: só aceita um projeto novo e vazio, e nunca troca arquivo que já existe.

Preencha as variáveis `LKS_BACKUP_S3_*` e diga onde está a chave secreta:

```
export LKS_BACKUP_CHAVE_ARQUIVO=/caminho/chave-lks.txt
node scripts/backup/restaurar.js listar
node scripts/backup/restaurar.js conferir            # abre a última em um banco descartável; não muda nada
```

**Banco.** Crie um projeto novo no Supabase, com PostgreSQL 17, e aponte para ele com o usuário `postgres`:

```
export LKS_RESTAURAR_DB_URL='postgresql://postgres.PROJETO-NOVO:SENHA@ENDERECO:5432/postgres'
node scripts/backup/restaurar.js banco 2026-12-22T061700Z
```

Depois: troque `SUPABASE_URL` e as chaves no servidor e em `js/auth-config.js`; refaça as configurações de login do Supabase (confirmação de e-mail, endereços permitidos, SMTP); dê nova senha ao `lks_backup`. As pessoas entram com a mesma senha e o mesmo aplicativo de códigos, mas precisam entrar de novo.

**Arquivos dos sites.** Só se o balde se perder. Preencha `LKS_SITES_S3_*` com uma chave que grava no balde de destino:

```
node scripts/backup/restaurar.js arquivos 2026-12-22T061700Z
```

**Código do projeto.** Se o GitHub se perder:

```
node scripts/backup/restaurar.js codigo
git clone lks-codigo-NOME-DA-COPIA.bundle lks
```

Faça um **conferir** com a sua chave a cada três meses. É ele que prova que a chave guardada ainda funciona.

Se algo der errado, `LKS_BACKUP_DETALHES=1` mostra a mensagem completa. Não use no GitHub: ela pode ter dados de clientes.

## O que já foi provado

`node tests/tudo.js backup` faz o caminho inteiro com PostgreSQL 17 e o login do Supabase de verdade, em bancos isolados: cópia, cifra, restauração em outro "projeto", entrada com a mesma senha e o mesmo celular, e o site abrindo igual em outra hospedagem.

**Com a hospedagem real (28/12/2026):** um site publicado em `lks-sites-teste`, na Cloudflare, foi copiado pela internet, cifrado, conferido e restaurado em outra hospedagem, isolada. A página restaurada ficou idêntica à que estava no ar. O código do projeto entrou na mesma cópia. A chave de leitura usada foi temporária e já foi apagada.

**Ainda não provado:** a cópia do banco do Supabase real (só dos bancos de ensaio, com o mesmo PostgreSQL 17), o envio a um balde de verdade e a execução automática pelo GitHub. Dependem das chaves acima. Enquanto isso, **o backup não está pronto**.
