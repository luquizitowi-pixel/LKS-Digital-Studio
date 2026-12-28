# Publicar no site principal e voltar atrás

Só com autorização expressa do proprietário para aquela publicação. Vendas, login, banco e DNS não entram aqui.

## Antes

1. Backup conferido: ZIP abre, código e banco restauram fora do site principal.
2. Bateria completa aprovada nos dois motores ([TESTES.md](plataforma/TESTES.md)).
3. Anotar a versão no ar. Em 28/12/2026: `6710daf`, publicação `dpl_D1fDwZ4DpqN3EPSHSLJGPRNtEagu`.
4. `main` protegida (abaixo).

## Publicar

1. Abrir um Pull Request da branch de desenvolvimento para a `main` e conferir que só há o que foi aprovado.
2. Juntar com "Create a merge commit". Não usar squash: o desfazer depende desse ponto único. A Vercel publica sozinha.
3. Conferir em `https://www.lksdigital.com.br`: arquivos iguais aos da versão, telas principais, console sem erros e `/api/publicacao?acao=config` com `enabled`, `payments` e `ia` em `false`.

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

## Cloudflare: ajustes preparados, não aplicados

Valem só para endereços que passam pela Cloudflare: hoje, os quatro do ambiente de teste. O principal é servido pela Vercel, que já leva http para https.

| Ajuste (SSL/TLS > Edge Certificates) | Hoje | Preparado | Desfazer |
|---|---|---|---|
| Minimum TLS Version (`min_tls_version`) | 1.0 | **1.2** | Voltar a 1.0 |
| Always Use HTTPS (`always_use_https`) | off | **on** | Voltar a off |

Compatibilidade: de 23 a 28/12, todo acesso seguro medido usou TLS 1.3, mas quase todo ele foi teste nosso. TLS 1.2 abre em TLS 1.2 e 1.3 nos dois sites. Depois de aplicar: TLS 1.1 deve ser recusado, 1.2 e 1.3 devem abrir, e http deve responder 301.
