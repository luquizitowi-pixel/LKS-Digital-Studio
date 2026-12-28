# Publicar no site principal e voltar atrás

Só com autorização expressa do proprietário para aquela publicação. Vendas, login, banco e DNS não entram aqui.

## Antes

1. Backup conferido: ZIP abre, código e banco restauram fora do site principal.
2. Bateria completa aprovada nos dois motores ([TESTES.md](plataforma/TESTES.md)).
3. Anotar a versão no ar. Em 28/12/2026: `6710daf`, publicação `dpl_D1fDwZ4DpqN3EPSHSLJGPRNtEagu`.
4. Proteção da `main`: opcional. O proprietário a dispensou em 28/12/2026.

## Publicar

1. Abrir um Pull Request da branch de desenvolvimento para a `main` e conferir que só há o que foi aprovado.
2. Juntar com "Create a merge commit". Não usar squash: o desfazer depende desse ponto único. A Vercel publica sozinha.
3. Conferir em `https://www.lksdigital.com.br`: arquivos iguais aos da versão, telas principais, console sem erros e `/api/publicacao?acao=config` com `enabled`, `payments` e `ia` em `false`.

Conferir com calma: baixar todos os arquivos e abrir vários navegadores ao mesmo tempo aciona o desafio contra robôs da Vercel (403 com `X-Vercel-Mitigated: challenge`) para aquele computador. Não é defeito do site.

**Última publicação:** 28/12/2026, `1dc224e`, `dpl_A6BoikTGAfy4VgwjrSJ66JbooRkF` (e `dpl_BAJ71gCE8N1q1pcVUQtPR7ZfYZCV` no projeto repetido). Versão anterior, para voltar: `6710daf`.

## Voltar atrás

Motivos: página não abre, erro no console, valor errado, ou venda, login ou cobrança ligados sem querer.

1. **Vercel, a volta rápida:** projeto `luquizitowi-pixel-lks-digital-studio` > Deployments > a versão anotada > menu > Instant Rollback (ou Promote to Production). Repetir no projeto `lks-digital-studio`, que tem um endereço só da Vercel.
2. **GitHub, para a próxima publicação não trazer o defeito de volta:** no Pull Request, botão Revert, e juntar o novo Pull Request.
3. Depois de um Instant Rollback, a Vercel para de pôr versões novas no ar sozinha. Para voltar ao normal, promover a versão corrigida.
4. Conferir de novo a lista de "Publicar", passo 3.

O banco não muda nessa publicação, então não há nada a desfazer nele.

**Comprovado:** em cópia local, publicar deixa os arquivos iguais aos testados e desfazer deixa iguais aos do ar. **Não comprovado:** o botão da Vercel, porque testá-lo mexeria no site principal.

## Proteger a `main`

GitHub > Settings > Rules > Rulesets > New branch ruleset: nome `Proteger principal`, Enforcement **Active**, alvo **Include default branch**, e marcar **Restrict deletions**, **Block force pushes** e **Require a pull request before merging** com 0 aprovações. Sem exceções em "Bypass list". Conferir: `gh api repos/{dono}/{repo}/rules/branches/main` lista `deletion`, `non_fast_forward` e `pull_request`.

## Cloudflare: regras do ambiente de teste, aplicadas em 28/12/2026

Só para o ambiente de teste. As chaves gerais "Minimum TLS Version" e "Always Use HTTPS" **não** servem aqui: valem para o domínio inteiro. Por endereço, o TLS mínimo exige um complemento pago. Por isso, duas regras do plano grátis:

| Regra nova | Condição | Efeito |
|---|---|---|
| `LKS teste: recusar TLS antigo` (Security > Custom rules) | `(ssl and http.host in {"teste.lksdigital.com.br" "hospedagem-teste.lksdigital.com.br" "site-teste-1.lksdigital.com.br" "site-teste-2.lksdigital.com.br"} and cf.tls_version in {"TLSv1" "TLSv1.1"})` | Block (403) |
| `LKS teste: https na hospedagem` (Rules > Redirect Rules) | `(not ssl and http.host eq "hospedagem-teste.lksdigital.com.br")` | 301 para o mesmo endereço em https |

Os outros três endereços de teste já levam http para https (conferido em 28/12/2026). A regra de desvio que existe hoje não muda.

A regra de TLS recusa o pedido depois que a conexão antiga abre; não impede a abertura, como a chave geral faria. Conferido nos quatro endereços: TLS 1.0 e 1.1 dão 403, 1.2 e 1.3 abrem, http dá 301. Levou alguns minutos para valer em todos os servidores. Desfazer: apagar as duas regras.
