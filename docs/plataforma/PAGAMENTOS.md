# Pagamentos

## Preços

| Plano | Primeiro pagamento | Renovação |
|---|---|---|
| Hospedagem mensal | R$ 41,90 (publicação de R$ 29,90 e o 1º mês) | R$ 12,00 por mês |
| Domínio próprio | R$ 109,80 (publicação de R$ 29,90 e o 1º ano) | R$ 79,90 por ano |

A publicação é cobrada uma única vez por site. Quem já publicou e troca para o plano com domínio paga só os R$ 79,90.

**Para mudar um preço:** painel, seção **Preços**. Só o proprietário pode, e a mudança fica na auditoria. Vale no site, na conversa da IA e nas cobranças novas em até 1 minuto. Quem já ligou a renovação automática continua no valor que aceitou.

Os valores iniciais estão em `api/_lib/planos.js` e `js/config.js`, e só valem enquanto o banco não tem a migração 010. Um teste falha se ficarem diferentes.

## Modelos de site

23 modelos: 15 gratuitos, 4 da coleção especial (R$ 3,00) e 4 da premium (R$ 5,00). Preços em `api/_lib/modelos.js` e `js/config.js`; um teste falha se ficarem diferentes. Eles não mudam pelo painel.

- Compra única por conta: vale para todos os sites da pessoa.
- Montar e editar com um modelo pago é livre. A compra é pedida antes de publicar.
- O modelo só é liberado quando a LKS consulta o Mercado Pago e o pagamento está aprovado. Voltar da página de pagamento não libera.
- Devolvido o dinheiro, o modelo sai da conta. O site que já está no ar continua, e a próxima publicação pede o modelo de novo.
- As vendas aparecem no painel, seção **Modelos**, separadas do valor recebido com os planos.
- Precisa da migração 011. Sem ela a tela avisa que a compra ainda não abriu.
- Origem das fotos ilustrativas: [FOTOS.md](FOTOS.md).

## Renovação automática

- É opcional, no **cartão de crédito**. No Pix o cliente renova pela tela a cada período.
- O cliente autoriza na página do Mercado Pago. A LKS não vê o cartão e não guarda o e-mail informado.
- A primeira cobrança é no dia em que o período já pago termina.
- Para sozinha quando o cliente desliga, cancela, troca de plano, exclui o projeto ou apaga a conta, e quando a equipe suspende o site ou devolve o dinheiro.
- Se o Mercado Pago não responder na hora de parar, a fila insiste até conseguir.
- A LKS consulta as cobranças pela fila. Não depende do aviso chegar.

## Cancelamento e devolução

- **Cancelar o plano:** o cliente faz sozinho. O site fica no ar até o último dia pago, sem os 7 dias de tolerância. Dá para voltar atrás até lá.
- **Devolver:** o cliente pede na tela Publicação. O pedido aparece em **Devoluções** no painel e chega por e-mail. Só o proprietário devolve, com motivo e código do celular recente. A devolução é sempre do valor inteiro daquele pagamento.
- O período só sai do site quando o Mercado Pago confirma que o dinheiro voltou.
- Em compras pela internet, o [Código de Defesa do Consumidor, artigo 49](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm), dá 7 dias para desistir. O painel marca os pedidos feitos nesse prazo.

## Segurança

- O navegador só informa o plano. O valor vem do servidor e não pode ser alterado depois, nem pelo próprio servidor.
- O aviso do Mercado Pago precisa ter assinatura válida e recente. Mesmo assim ele só serve de campainha: o servidor consulta o pagamento no Mercado Pago antes de liberar.
- Valor, moeda e pedido precisam bater. Aviso repetido não soma tempo.
- Aviso perdido não é problema: a volta do cliente e a fila conferem de novo.

## O que acontece em cada caso

| Situação | Resultado |
|---|---|
| Aprovado | Libera o período e coloca a publicação na fila |
| Pendente ou em análise | Continua aguardando |
| Recusado | O cliente pode tentar de novo no mesmo pedido |
| Pago duas vezes | O segundo não soma tempo e aparece no painel para devolver |
| Cobrança automática recusada | O cliente recebe um e-mail e vê o aviso na tela. O site segue no ar até o vencimento e a tolerância |
| Reembolso parcial | Só fica anotado para a equipe |
| Estorno total ou contestação | Retira o período e suspende |
| Venceu | 7 dias de tolerância, depois suspende. Nada é apagado |

**Ação manual:** responder às devoluções, devolver pagamentos em duplicidade (botão na tela do projeto) e, se a LKS ganhar uma contestação de cartão, devolver o período ao cliente.

## O que falta validar

Os testes usam um Mercado Pago **simulado** (`tests/plataforma/mercadopago-simulado.js`). A assinatura foi comparada com a biblioteca oficial. O fluxo no ambiente de testes real depende das suas credenciais: siga o passo 4 de [CONFIGURAR.md](CONFIGURAR.md).

A renovação automática e a devolução seguem a documentação oficial ([criar](https://www.mercadopago.com.br/developers/pt/reference/online-payments/subscriptions/create-preapproval/post), [devolver](https://www.mercadopago.com.br/developers/pt/reference/chargebacks/_payments_id_refunds/post)). O que ela não esclarece, e só o teste real responde:

- o valor mínimo de uma cobrança recorrente;
- o endereço exato da página de autorização (a LKS só abre endereços do Mercado Pago);
- quantas vezes ele tenta de novo um cartão recusado e o prazo máximo para devolver.
