# Endereços e domínios

## Endereço da LKS

Todo site ganha `nome.SEU-DOMINIO`. O nome é normalizado (sem acento e sem espaço), único, e nomes como `www`, `admin` e `login` são reservados.

## Domínio próprio

Faz parte do plano de R$ 79,90 por ano, mais R$ 29,90 da publicação no primeiro pagamento. O cliente digita o domínio e o sistema:

1. **Normaliza.** `https://Loja.com.br/x` vira `www.loja.com.br`. A raiz não aceita CNAME na maioria dos provedores, então o site fica no `www` e o cliente cria um redirecionamento.
2. **Consulta.** Diz se já existe registro. "Parece livre" não é garantia: quem confirma é o serviço de registro.
3. **Pede dois registros de DNS:**

| Tipo | Nome | Valor |
|---|---|---|
| TXT | `_lks-verificacao.www.loja.com.br` | Código exclusivo do pedido |
| CNAME | `www.loja.com.br` | `dominios.SEU-DOMINIO` |

4. **Emite o certificado** pela Cloudflare e confere se o site abre.

Estados: `aguardando_dns` → `emitindo_certificado` → `ativo`.

## Quem registra

O caminho principal é o **próprio cliente**: a tela ensina a registrar no nome dele, abre o Registro.br (ou a lista oficial de serviços autorizados, para outras terminações) e entrega os dois registros prontos para copiar. O sistema confere o DNS sozinho, sem ninguém da LKS.

O sistema **não compra domínios**. Quando o cliente toca em **Pedir para a LKS registrar**, o pedido aparece no painel, em Domínios. A equipe registra em nome do cliente, cria os registros de DNS e o sistema termina o resto.

## Proteção contra tomada de domínio

- Pedir um domínio não reserva nada. Só o TXT prova a posse, e cada pedido tem um código diferente.
- Ninguém toma um domínio em uso enquanto o registro do dono atual estiver no DNS. Se ele sumir e o novo provar a posse, a troca é feita.
- Todo dia o sistema confere se o domínio ainda aponta para a LKS. Depois de 3 falhas seguidas, desliga e apaga o certificado.
- DNS ou Cloudflare fora do ar não contam como falha do cliente.
- Pedido sem verificação expira em 7 dias (30, se a LKS for registrar). Máximo de 3 por site.
- Remover o domínio ou excluir o projeto desliga o endereço e o certificado.

## O que falta validar

O DNS foi testado com um servidor local de verdade. A API de certificados da Cloudflare foi **simulada** e depende da sua conta.
