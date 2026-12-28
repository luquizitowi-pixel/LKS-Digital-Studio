# Segurança

| Risco | Proteção | Teste |
|---|---|---|
| Um cliente mexer no site de outro | RLS, conferência do dono em cada função e resposta "não encontrado" | `banco`, `publicacao`, `pagamentos`, `dominios`, `seguranca` |
| Cliente virar equipe | Só o proprietário muda a equipe. O primeiro acesso exige o e-mail definido no servidor, confirmado, e fecha depois de usado. A API confere em cada pedido | `seguranca`, `equipe` |
| Pessoa da equipe fazer mais do que deve | Lista de ações por função no servidor; a recusa vai para a auditoria | `equipe` |
| Site de golpe pedindo senha ou cartão | Formulário com campo sensível não é publicado | `pagamentos` |
| Código malicioso no site publicado | O cliente envia dados, nunca HTML. O servidor monta a página e a política do navegador bloqueia scripts de fora | `montar`, `publicacao`, `hospedagem` |
| Arquivo disfarçado | Confere o conteúdo da imagem, não o nome. SVG e outros tipos são recusados. Nada é executado | `publicacao` |
| Aviso de pagamento falso | Assinatura, prazo e consulta ao Mercado Pago | `pagamentos` |
| Valor alterado | O preço vem do servidor e o pedido é imutável | `pagamentos` |
| Servidor abrir endereço interno (SSRF) | IPs internos bloqueados na hora da conexão, sem seguir redirecionamento | `dominios` |
| Pedido forjado por outro site (CSRF) | Login no cabeçalho, sem cookies | |
| Tomada de domínio | Troca dos servidores DNS, TXT exclusivo em disputa e conferência diária | `dominios` |
| Comprador mudar preço ou comprar sem estoque | Preço, frete e estoque vêm do banco, com trava | `loja` |
| Alguém ver o pedido de outra pessoa | Link com chave de 128 bits, que não mostra nome nem endereço | `loja` |
| Pedidos falsos em massa | 12 por hora em cada conexão, 20 e-mails por dia por loja, expiração em 3 dias. Muitas conexões diferentes ainda conseguem prender estoque: o lojista cancela | `loja` |
| Excesso de uso da API | Limites por conta no banco | `seguranca`, `banco` |
| Gasto sem limite com a IA | O banco conta por conta, visita, endereço e projeto. Cada chamada reserva o custo máximo antes de sair, com trava contra pedidos simultâneos. Banco fora do ar: a IA para | `ia` |
| Visitante trocar cabeçalhos para parecer outra pessoa | O endereço só vale quando escrito pela hospedagem (Vercel ou Cloudflare) | `api`, `ia`, `nuvem` |
| Senha da equipe roubada | O painel exige também o código do celular, conferido no servidor em cada pedido; sair encerra a sessão na hora | `painel` |
| Cliente cobrado depois de cancelar | A LKS manda parar e a fila insiste até o Mercado Pago confirmar. A conta não é apagada enquanto houver cobrança viva | `comercial` |
| Devolução indevida ou em dobro | Só o proprietário, com código do celular recente e motivo. Chave única por pagamento | `comercial` |
| CSS próprio do cliente com código ou rastreio | Só regras simples, conferidas no servidor e presas ao site. Sem endereços de fora, `@import`, nem elementos fixos na tela | `comercial`, `avancado_tela` |
| Alguém com o aparelho aberto apagar a conta | Pede a senha, conferida no servidor, com limite de tentativas | `comercial` |
| Cliente levado para um pagamento falso | Só abre endereço `https` do próprio Mercado Pago | `pagamentos` |
| Perda do banco | Cópia diária cifrada, com prova de restauração. **Precisa ser ligada** ([BACKUP.md](BACKUP.md)) | `backup` |
| Vazamento de segredo | Segredos só no servidor; registros sem token, e-mail ou conteúdo | `seguranca` |

## Riscos que continuam

- **`SUPABASE_SERVICE_ROLE_KEY`** dá acesso total ao banco. Se vazar, troque na hora.
- **Sessão no navegador.** O login fica no `localStorage`. A política do site impede scripts de fora, mas um aparelho infectado pode ler.
- **Conteúdo abusivo.** O bloqueio de formulários reconhece nomes comuns de campos sensíveis, mas não há filtro geral de golpes. A equipe precisa suspender quando receber denúncia.
- **Sair da conta.** A partir da migração 017, a sessão encerrada não lê nem grava nada, nem direto no Supabase. Conferido no ambiente de teste em 28/12/2026. **O banco real ainda não tem a 017**, mas o login lá está desligado e não há contas.
- **Contas falsas.** Quem criar muitas contas pode gastar o orçamento do dia da IA e parar o atendimento até o dia seguinte. O gasto nunca passa do teto. Se acontecer, ligue o Turnstile no login do Supabase.
- **Cópias de segurança** só existem depois de ligadas.

## O proprietário perdeu o celular

Outro proprietário libera em **Equipe**. Se só existe um, rode no SQL Editor do Supabase, trocando `SEU-EMAIL` nas duas linhas:

```sql
delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'SEU-EMAIL');
select public.lks_panel_reset(id, email) from auth.users where email = 'SEU-EMAIL';
```

Saia e entre de novo no painel: ele pede para cadastrar um celular novo. Quem abre o SQL Editor tem poder total sobre a LKS, então proteja a conta do Supabase com código no celular também.

## Se algo vazar

1. Troque a credencial no serviço de origem e na Vercel.
2. `LKS_HOSTING_TOKEN` e `LKS_CRON_SECRET` precisam mudar também no Worker.
3. Olhe **Eventos** no painel.

## GitHub

Conferido em 28/12/2026: repositório público, um único dono, sem cópias de terceiros, aviso de chaves vazadas ligado. O histórico inteiro foi procurado e não tem chave real.

**Proteger a `main` (falta fazer):** o acesso do Claude não pode mudar isso, só o dono. No GitHub: Settings, Branches, Add classic branch protection rule. Em "Branch name pattern", escreva `main`, marque **Require a pull request before merging**, desmarque "Require approvals" e deixe desligados "Allow force pushes" e "Allow deletions". Depois, Create.

**Antes de tornar o repositório privado**, saiba o que muda:

- **A Vercel grátis pode parar de publicar.** Em repositório privado, ela só aceita mudanças assinadas pelo dono da conta ([regra](https://vercel.com/docs/git)), e as feitas pelo Claude têm outra assinatura. O site que já está no ar continua.
- A proteção da `main` pode deixar de valer no plano grátis do GitHub. Confira em Settings, Branches.
- A cópia de segurança passa a gastar os minutos mensais grátis do GitHub.

O caminho sem surpresa é passar o site principal para a Cloudflare e só depois fechar o repositório. Para fechar: Settings, General, Danger Zone, Change visibility.

## Endereços e serviços (conferido em 28/12/2026)

| Endereço | Onde está | Observação |
|---|---|---|
| `www.lksdigital.com.br` | Vercel, projeto `luquizitowi-pixel-lks-digital-studio` | **Oficial** |
| `lksdigital.com.br` | Mesmo projeto | Desvio permanente para o www, em `vercel.json` |
| `luquizitowi-pixel-lks-digital-studi.vercel.app` | Mesmo projeto | Abre sem desvio, para não esconder sites que alguém criou nele sem conta (ficam no navegador, por endereço). Indica o www ao Google |
| `lks-digital-studio.vercel.app` | Projeto `lks-digital-studio` | **Repetido:** publica o mesmo código. Pode ser apagado pelo dono |
| `teste.lksdigital.com.br` | Cloudflare, `lks-app-teste` | Fora do Google |

### Projetos presos no endereço sem www

O navegador guarda os projetos separados por endereço. O que alguém criou sem conta em `lksdigital.com.br` não aparece em `www.lksdigital.com.br`, e nenhum site consegue ler o que é de outro endereço. Por isso existe `https://lksdigital.com.br/recuperar`, a única página que abre sem desvio: ela lê o que ficou naquele navegador e baixa um arquivo. No `www`, **Abrir projeto** recebe o arquivo, confere cada campo, não troca o que já existe e não repete o que já está igual. A página não apaga nem envia nada.

**Limite:** se a pessoa limpou o navegador ou trocou de aparelho, não há de onde recuperar.

O DNS foi ligado à Vercel pelo proprietário em 27/12/2026. O conector (`conectar-dominio.js no-ar`) não troca registros que não criou: antes de levar o principal para a Cloudflare, os três registros da Vercel precisam sair.
