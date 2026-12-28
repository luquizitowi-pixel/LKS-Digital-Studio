# E-mails de login: revisão e instalação no Supabase de teste

Conferidos em 26/12/2026. **Só no projeto de teste** (`tqgpogrmbxxykiyhowcq`). Não mexa no projeto de produção.

## Revisão dos três modelos

| Arquivo em `supabase/emails/` | Completo | Português | Cita o Supabase | Botão |
|---|---|---|---|---|
| `confirmar-cadastro.html` | Sim | Sim | Não | Confirmar o meu e-mail |
| `recuperar-senha.html` | Sim | Sim | Não | Criar senha nova |
| `trocar-email.html` | Sim | Sim | Não | Confirmar o novo e-mail |

O único código especial que precisa ficar como está é `{{ .ConfirmationURL }}` (o link) e, na troca de e-mail, `{{ .NewEmail }}` (o endereço novo). O endereço do link ainda passa por `supabase.co`: tirar isso exige domínio próprio no Supabase, que é pago.

## Antes: o que impede hoje

Desde 3 de junho de 2026, projetos grátis novos do Supabase **não podem mudar os modelos enquanto usam o envio de e-mail dele** ([documentação](https://supabase.com/docs/guides/auth/auth-email-templates)). O projeto de teste foi criado depois dessa data. Por isso o envio próprio vem primeiro. A Resend é grátis até 100 e-mails por dia.

O envio padrão também só entrega para e-mails de quem é da organização no Supabase. Clientes de verdade não receberiam nada.

## Passo 1: envio próprio (Resend)

1. Crie a conta em `resend.com`, no plano grátis.
2. Em **Domains**, adicione `avisos.lksdigital.com.br`. Usar esse nome separado não atrapalha o e-mail `privacidade@lksdigital.com.br`.
3. A Resend mostra alguns registros de DNS. **Pare aqui e peça para cadastrar:** mudança de DNS precisa da sua autorização.
4. Com o domínio verificado, crie uma chave em **API Keys**, com permissão só de envio. Não mande a chave na conversa.

## Passo 2: ligar no Supabase de teste

1. Abra `https://supabase.com/dashboard/project/tqgpogrmbxxykiyhowcq/auth/smtp`. Confira que o código no endereço é esse.
2. Ligue o envio próprio (**Enable custom SMTP**) e preencha:

| Campo | Valor |
|---|---|
| Sender email | `conta@avisos.lksdigital.com.br` |
| Sender name | `LKS Digital Studio` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | a chave da Resend |

3. Salve.

## Passo 3: colar os modelos

Abra `https://supabase.com/dashboard/project/tqgpogrmbxxykiyhowcq/auth/templates`. Para cada linha, abra o modelo, troque o assunto, apague todo o conteúdo antigo, cole o arquivo inteiro e salve.

| Modelo no painel | Assunto | Arquivo |
|---|---|---|
| Confirm sign up | `Confirme o seu e-mail` | [confirmar-cadastro.html](../../supabase/emails/confirmar-cadastro.html) |
| Reset password | `Crie uma senha nova` | [recuperar-senha.html](../../supabase/emails/recuperar-senha.html) |
| Change email address | `Confirme o novo e-mail` | [trocar-email.html](../../supabase/emails/trocar-email.html) |

No GitHub, abra o arquivo e toque em copiar (os dois quadradinhos): isso copia o conteúdo certo.

## Passo 4: conferir

1. Em `https://teste.lksdigital.com.br`, peça **Esqueci a senha** com a conta de teste.
2. O e-mail precisa chegar em português, com remetente LKS Digital Studio, e o botão precisa abrir a tela de senha nova.

Se der errado, desligue o envio próprio: volta a ser como antes, sem perder contas.
