# Endereços e domínios

## Endereço da LKS

Todo site ganha `nome.SEU-DOMINIO`. O nome é normalizado (sem acento e sem espaço), único, e nomes como `www`, `admin` e `login` são reservados.

## Domínio próprio

Custa R$ 149,90 por ano, em um único pagamento, somado à hospedagem mensal. Vence em data própria: veja [PAGAMENTOS.md](PAGAMENTOS.md). O cliente digita o domínio e o sistema:

1. **Normaliza.** `https://Loja.com.br/x` vira `www.loja.com.br`. O endereço sem `www` leva para ele.
2. **Consulta.** Diz se já existe registro. "Parece livre" não é garantia: quem confirma é o serviço de registro.
3. **Cadastra o domínio** na conta grátis da LKS na Cloudflare e mostra **dois servidores DNS**.
4. **Espera a troca.** O cliente cola os dois servidores onde registrou o domínio. É essa troca que prova a posse. Pode levar de minutos a 2 dias, e a tela diz isso.
5. **Liga** o DNS e o desvio para o site. O certificado é emitido pela Cloudflare, e o sistema confere se o site abre.

Estados: `aguardando_dns` → `emitindo_certificado` → `ativo`.

Trocar os servidores muda **tudo** no domínio. Se ele já tem e-mail ou outro site, os registros precisam ser recriados antes; a tela avisa.

O registro TXT `_lks-verificacao` só é pedido quando duas contas disputam o mesmo domínio.

O Cloudflare for SaaS, usado antes, foi retirado: exige cartão.

## Quem registra

O preço cobre o registro por 12 meses nas terminações `.br`, `.com`, `.net` e `.org`. O sistema **não compra domínios sozinho**:

1. O cliente toca em **Pedir para a LKS registrar** e informa quem vai ser o dono: nome, CPF ou CNPJ, telefone, endereço e CEP (para CNPJ, também a pessoa responsável). A tela diz que o domínio só é dele depois do registro concluído.
2. O pedido chega por e-mail ao proprietário e aparece no painel, em Domínios, situação "Domínio para registrar".
3. No painel, em Domínios, toque em **Ver titular** e registre com esses dados (o custo é seu, cerca de R$ 40 por ano no `.com.br`), coloca os dois servidores DNS, e o sistema termina o resto.

Quem prefere registrar por conta própria, ou já tem um domínio, segue o passo a passo na tela.

**Outras terminações** custam mais. O sistema recusa o pedido de registro (`domain_costlier`) e explica. Ainda não existe venda com preço à parte: a lista fica em `BASE`, em `api/_lib/dominios.js`.

**O domínio fica sempre no nome do cliente** (decisão de 28/12/2026). Os dados do dono ficam na tabela `lks_domain_holders` (migração 014):

- só o proprietário vê, com o código do celular, e cada consulta fica na auditoria, sem os dados;
- não vão para e-mails nem registros;
- são apagados quando o domínio é confirmado, removido, ou quando o pedido vence em 30 dias.

**A conferir no primeiro registro real:** se o Registro.br aceita que a sua conta registre com o CPF ou CNPJ de outra pessoa. Alguns CPFs já ligados a outro provedor podem precisar de uma autorização do dono.

**Renovação no registro:** pagar os R$ 149,90 renova o contrato com a LKS. Renovar no serviço de registro continua sendo tarefa manual. Use o filtro "Domínio vencendo ou vencido" do painel.

## Proteção contra tomada de domínio

- Pedir um domínio não reserva nada. Só a troca dos servidores DNS prova a posse. Em disputa, vale também o TXT, com código diferente em cada pedido.
- Ninguém toma um domínio em uso enquanto o dono atual não perder a prova. Se o novo provar a posse com o TXT, a troca é feita.
- Todo dia o sistema confere se o domínio ainda aponta para a LKS. Depois de 3 falhas seguidas, desliga o endereço.
- DNS ou Cloudflare fora do ar não contam como falha do cliente.
- Pedido sem verificação expira em 7 dias (30, se a LKS for registrar). Máximo de 3 por site.
- Remover o domínio ou excluir o projeto desliga o endereço.

## O que falta validar

O DNS foi testado com um servidor local de verdade. A API da Cloudflare foi **simulada**. Falta ligar um domínio de verdade.
