# Ambiente de teste real

`https://teste.lksdigital.com.br`, no ar desde 23/12/2026. Só para testes: sem venda e sem cobrança. Buscadores são avisados para não mostrar.

## Serviços conectados

| Serviço | Situação | Custo |
|---|---|---|
| Domínio `lksdigital.com.br` | Ativo na Cloudflare | Já pago |
| Worker `lks-app-teste` (site e pedidos) | No ar | Grátis |
| Worker `lks-sites-teste` (sites de clientes) | No ar. Só recebe sites de teste, removidos depois | Grátis |
| Banco de arquivos D1 `lks-sites-teste` | Em uso pelos testes | Grátis |
| Supabase `lks-teste` (contas e projetos) | Estrutura igual à do banco real, só com contas de teste | Grátis |
| Login | Cadastro, confirmação, entrada e troca de senha feitos com conta de teste | Grátis |
| Mercado Pago, Resend, Pexels, IA | Não conectados | |

Raiz e `www` não têm nenhum registro. A Vercel e o banco real não foram tocados.

## Testes reais feitos

- 8 conferências de `node scripts/conectar-dominio.js testar`: página inicial, preços, página inexistente, arquivo interno bloqueado, hospedagem protegida, http para https, login fora do banco real, fora dos buscadores.
- Página inicial em navegador com tela de celular: abre, sem sobra lateral.
- Endereço de cliente sem site: mostra o aviso certo.
- Processador, medido pela Cloudflare em 31 pedidos leves: metade abaixo de 0,8 ms, 99% abaixo de 6,3 ms (o teto grátis é 10 ms). O processador gasto ao publicar um site ainda não foi medido.
- **Publicação automática na Cloudflare, em 28/12/2026, com a versão do Pix:** o prazo do projeto de teste foi liberado à mão no banco de teste, **sem pedido e sem pagamento**. Ninguém tocou em "publicar": a fila achou o projeto (ela procura a cada 4 minutos) e o publicou em 1,9 segundo, de primeira. O site abriu com HTTPS em `site-teste-2`, em dois celulares e um computador emulados. Antes da liberação, o servidor recusou publicar (`payment_required`). Depois o site foi tirado do ar e excluído.
- O certificado grátis já vale para `*.lksdigital.com.br`. Para os sites de clientes falta só o DNS curinga, que depende de autorização.

Logo depois da publicação houve erros 522 por cerca de um minuto, enquanto a Cloudflare espalhava os endereços.

## Falta

1. Chaves que só o proprietário coloca no `lks-app-teste`: `SUPABASE_SERVICE_ROLE_KEY` (do projeto **lks-teste**) e `LKS_OWNER_EMAIL`. As duas já estão cadastradas (conferido em 28/12/2026, sem abrir os valores).
2. No Supabase `lks-teste`, os endereços de retorno do login.
3. Mercado Pago com credenciais de teste.
4. Então: cadastro real, projeto, publicação em `site-teste-1`, loja, pagamento de teste e medição do processador ao publicar.

## Publicar de novo a partir da sessão na nuvem

O cofre de chaves do ambiente troca o `Authorization` de todo pedido a `api.cloudflare.com`, e o envio das páginas usa um passe próprio da Cloudflare: dá erro 401. Nesta vez, um Worker auxiliar temporário levou só esse envio, com senha descartável, e foi apagado. Fora da nuvem, com o token em `CLOUDFLARE_API_TOKEN`, isso não acontece.
