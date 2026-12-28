# Pagamentos

## Preços

| O que | Valor | Quando |
|---|---|---|
| Publicação | R$ 59,90 | Uma vez por site |
| Hospedagem | R$ 14,90 | Todo mês, com ou sem domínio próprio |
| Domínio próprio (opcional) | R$ 149,90 | Uma vez por ano, somado à hospedagem |

**Primeiro pagamento:** R$ 74,80 (publicação e 1º mês) ou R$ 224,70 (com 1 ano de domínio). Depois, R$ 14,90 por mês, e R$ 149,90 a cada 12 meses só de quem quiser manter o domínio. Quem já publicou acrescenta o domínio pagando só os R$ 149,90, com a hospedagem em dia.

A hospedagem (`paid_until`) e o domínio (`domain_until`) têm vencimentos, pagamentos, devoluções e renovações automáticas separados.

O banco precisa da migração **013**. Sem ela, o servidor mostra os preços novos e **recusa cobrar**, para nunca cobrar um valor e liberar outra coisa.

**Para mudar um preço:** painel, seção **Preços**. Só o proprietário pode, e a mudança fica na auditoria. Vale no site, na conversa da IA e nas cobranças novas em até 1 minuto. Quem já ligou a renovação automática continua no valor que aceitou.

Os valores iniciais estão em `api/_lib/planos.js` e `js/config.js`, e só aparecem enquanto o banco não tem a migração 013. Um teste falha se ficarem diferentes.

## Modelos de site

Os 124 modelos estão incluídos: nenhum é cobrado à parte, por decisão do proprietário. Origem das fotos ilustrativas: [FOTOS.md](FOTOS.md).

## Renovação automática

- A hospedagem e o domínio ligam e desligam separados.
- É opcional, no **cartão de crédito**. No Pix o cliente renova pela tela a cada período.
- O cliente autoriza na página do Mercado Pago. A LKS não vê o cartão e não guarda o e-mail informado.
- A primeira cobrança é no dia em que o período já pago termina.
- Para sozinha quando o cliente desliga, cancela, exclui o projeto ou apaga a conta, e quando a equipe suspende o site ou devolve o dinheiro.
- Se o Mercado Pago não responder na hora de parar, a fila insiste até conseguir.
- A LKS consulta as cobranças pela fila. Não depende do aviso chegar.

## Vencimento, passo a passo

| Quando | Hospedagem | Domínio próprio |
|---|---|---|
| 30 e 7 dias antes | | E-mail |
| 3 dias antes | E-mail | |
| No dia, se não foi pago | E-mail | E-mail |
| Atraso | E-mail no 1º, 3º e 6º dia | E-mail no 1º e 3º dia |
| Depois de 7 dias | Suspende e avisa | Desliga só o domínio e avisa |
| Pagou | Reativa sozinho e avisa | Religa sozinho |

Cada aviso sai uma vez só, mesmo que a fila rode de novo. Quem tem renovação automática recebe o aviso da cobrança no lugar do de vencimento.

Antes de suspender, o servidor testa o Mercado Pago e procura de novo os pagamentos daquele site. Se achar um, o site continua. Se o Mercado Pago não responder, ninguém é suspenso.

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
| Hospedagem venceu | 7 dias de tolerância, depois suspende. Nada é apagado, e pagar traz o site de volta no mesmo endereço |
| Domínio venceu | 7 dias de tolerância, depois só o endereço próprio é desligado. O site segue no endereço da LKS |
| Mercado Pago fora do ar | Ninguém é suspenso. O sistema espera ele voltar |

**Ação manual:** responder às devoluções, devolver pagamentos em duplicidade (botão na tela do projeto) e, se a LKS ganhar uma contestação de cartão, devolver o período ao cliente.

## O que falta validar

Os testes usam um Mercado Pago **simulado** (`tests/plataforma/mercadopago-simulado.js`). A assinatura foi comparada com a biblioteca oficial. O fluxo no ambiente de testes real depende das suas credenciais: siga o passo 4 de [CONFIGURAR.md](CONFIGURAR.md).

A renovação automática e a devolução seguem a documentação oficial ([criar](https://www.mercadopago.com.br/developers/pt/reference/online-payments/subscriptions/create-preapproval/post), [devolver](https://www.mercadopago.com.br/developers/pt/reference/chargebacks/_payments_id_refunds/post)). O que ela não esclarece, e só o teste real responde:

- o valor mínimo de uma cobrança recorrente;
- o endereço exato da página de autorização (a LKS só abre endereços do Mercado Pago);
- quantas vezes ele tenta de novo um cartão recusado e o prazo máximo para devolver.

## Endereço de teste

Em `teste.lksdigital.com.br`, o servidor pergunta ao Mercado Pago (`/users/me`) se a chave é de uma conta de teste antes de criar qualquer cobrança. Se não for, ou se houver dúvida, recusa com `payment_test_only`. A chave de teste também começa com `APP_USR`, por isso o começo dela não serve para diferenciar. A resposta real do provedor ainda não foi vista: confirmar quando as credenciais de teste forem cadastradas.

## Mercado Pago ou Asaas

Comparação feita em 28/12/2026, com as páginas públicas. As taxas do seu contrato podem ser outras: confira na conta.

| | Mercado Pago (em uso) | Asaas |
|---|---|---|
| Pix | 0,99% | R$ 1,99 por Pix (R$ 0,99 nos 3 primeiros meses) |
| Cartão à vista | 3,98% a 4,98%, conforme o prazo | R$ 0,49 + 2,99% |
| Pix de R$ 14,90 | R$ 0,15 | R$ 1,99 |
| Cartão de R$ 14,90 | R$ 0,59 a R$ 0,74 | R$ 0,94 |
| Pix de R$ 224,70 | R$ 2,22 | R$ 1,99 |
| Cartão de R$ 224,70 | R$ 8,94 a R$ 11,19 | R$ 7,21 |

**Recomendação: continuar no Mercado Pago.** A mensalidade é o pagamento mais repetido, e nela o Asaas custaria cerca de 13% do valor no Pix. O Asaas só ganha em valores altos. Trocar também jogaria fora integração e testes prontos. Vale rever se o Pix recorrente virar o principal meio de renovação: a tarifa dele não foi confirmada em nenhum dos dois.

Fontes: [Asaas](https://www.asaas.com/precos-e-taxas), [Mercado Pago, link de pagamento](https://www.mercadopago.com.br/ferramentas-para-vender/link-de-pagamento), [Mercado Pago, checkout](https://www.mercadopago.com.br/ferramentas-para-vender/check-out).
