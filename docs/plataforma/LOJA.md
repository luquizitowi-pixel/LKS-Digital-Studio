# Loja virtual

O cliente vende no próprio site: vitrine, sacola, estoque, pedido e Pix. Situação: **implementada e testada neste computador** (`loja` e `loja_tela`), com banco e hospedagem de verdade rodando aqui. Nunca funcionou em produção, e nenhum pagamento real foi feito.

## Como o lojista usa

1. No editor, inclui a seção **Loja com sacola** (a IA inclui sozinha quando o cliente pede para vender pelo site).
2. Em **Minha conta, Projetos, Loja**: configura o Pix e a entrega e cadastra os produtos.
3. Publica o site. Depois disso, preço, estoque e foto mudam no site em até meio minuto, sem publicar de novo.

A seção só aparece no site publicado, e só com um produto à venda. Os arquivos para baixar não levam a loja, porque ela depende do servidor.

## O caminho de uma compra

1. O comprador escolhe, sem precisar de conta. A sacola fica no aparelho dele.
2. Ele envia o pedido. **Preço, frete e estoque valem os do banco**, nunca os da tela.
3. O estoque baixa na mesma operação. Duas pessoas não compram a última unidade.
4. Aparece o Pix copia e cola e o QR Code, com a chave e o valor do lojista.
5. O lojista recebe um aviso, confere o dinheiro no banco dele e marca como pago.
6. O comprador acompanha por um link secreto.

Repetir o envio depois de uma queda de internet devolve o mesmo pedido. Pedido sem pagamento por 3 dias é cancelado e o estoque volta.

## Para onde vai o dinheiro

**Direto para o lojista.** A LKS não recebe, não guarda e não repassa. Por isso não há comissão, e também **não há confirmação automática**: só o banco do lojista sabe que o Pix entrou. O painel lembra de não confiar em comprovante.

### Cartão e confirmação automática: não implementados

Para isso cada lojista ligaria a própria conta do Mercado Pago à LKS (autorização OAuth). Falta, fora do código:

1. criar no Mercado Pago uma aplicação da LKS com esse acesso ligado e passar pela aprovação deles;
2. cada lojista ter conta própria e autorizar;
3. guardar a autorização cifrada e renová-la.

O pedido já tem código único, valor fixo e situação própria, então o pagamento automático entraria como mais uma forma de marcar `pago`. Nenhuma tela promete isso hoje.

## Limites

| O quê | Limite |
|---|---|
| Produtos por loja | 100 |
| Fotos | 160 e 20 MB por projeto; 60 MB por conta |
| Pedidos | 12 tentativas por hora em cada conexão |
| E-mails de pedido | 20 por dia por loja. Na conta aparecem todos |
| Frete | Um valor fixo |

## Dados do comprador

Nome, celular, endereço e recado ficam no pedido. Só o dono da loja lê (RLS). O link de acompanhamento não mostra esses dados, e o e-mail ao lojista também não.
