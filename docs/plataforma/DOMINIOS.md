# Endereços e domínios

## Endereço da LKS

Todo site ganha `nome.SEU-DOMINIO`. O nome é normalizado (sem acento e sem espaço), único, e nomes como `www`, `admin` e `login` são reservados.

## Domínio próprio

Faz parte do plano de R$ 79,90 por ano, mais R$ 29,90 da publicação no primeiro pagamento. O cliente digita o domínio e o sistema:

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

O caminho principal é o **próprio cliente**: a tela ensina a registrar no nome dele, abre o Registro.br (ou a lista oficial de serviços autorizados, para outras terminações) e entrega os dois servidores prontos para copiar. O sistema confere o DNS sozinho, sem ninguém da LKS.

O sistema **não compra domínios**. Quando o cliente toca em **Pedir para a LKS registrar**, o pedido aparece no painel, em Domínios. A equipe registra em nome do cliente, coloca os dois servidores e o sistema termina o resto.

## Proteção contra tomada de domínio

- Pedir um domínio não reserva nada. Só a troca dos servidores DNS prova a posse. Em disputa, vale também o TXT, com código diferente em cada pedido.
- Ninguém toma um domínio em uso enquanto o dono atual não perder a prova. Se o novo provar a posse com o TXT, a troca é feita.
- Todo dia o sistema confere se o domínio ainda aponta para a LKS. Depois de 3 falhas seguidas, desliga o endereço.
- DNS ou Cloudflare fora do ar não contam como falha do cliente.
- Pedido sem verificação expira em 7 dias (30, se a LKS for registrar). Máximo de 3 por site.
- Remover o domínio ou excluir o projeto desliga o endereço.

## O que falta validar

O DNS foi testado com um servidor local de verdade. A API da Cloudflare foi **simulada**. Falta ligar um domínio de verdade.
