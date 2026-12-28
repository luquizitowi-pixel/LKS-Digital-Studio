# Pagamentos

## Preços

| O que | Valor | Quando |
|---|---|---|
| Publicação | R$ 59,90 | Uma vez por site |
| Hospedagem | R$ 14,90 | Todo mês, com ou sem domínio próprio |
| Domínio próprio (opcional) | R$ 149,90 | Uma vez por ano, somado à hospedagem |

**Primeiro pagamento:** R$ 74,80 (publicação e 1º mês) ou R$ 224,70 (com 1 ano de domínio). Depois, R$ 14,90 por mês, e R$ 149,90 a cada 12 meses só de quem quiser manter o domínio. Quem já publicou acrescenta o domínio pagando só os R$ 149,90, com a hospedagem em dia.

A hospedagem (`paid_until`) e o domínio (`domain_until`) têm vencimentos, pagamentos e devoluções separados.

O banco precisa da migração **013**. Sem ela, o servidor mostra os preços novos e **recusa cobrar**, para nunca cobrar um valor e liberar outra coisa.

**Para mudar um preço:** painel, seção **Preços**. Só o proprietário pode, e a mudança fica na auditoria. Vale no site, na conversa da IA e nas cobranças novas em até 1 minuto.

Os valores iniciais estão em `api/_lib/planos.js` e `js/config.js`, e só aparecem enquanto o banco não tem a migração 013. Um teste falha se ficarem diferentes.

## Modelos de site

Os 124 modelos estão incluídos: nenhum é cobrado à parte, por decisão do proprietário. Origem das fotos ilustrativas: [FOTOS.md](FOTOS.md).

## Só Pix

Decisão do proprietário em 28/12/2026: a LKS não aceita cartão, boleto nem outro meio.

1. O cliente escolhe o endereço e toca em **Pagar**. Antes de cobrar, o servidor ensaia a publicação.
2. O servidor cria a cobrança no Mercado Pago (`POST /v1/payments`, `pix`), com o valor do servidor e o número do pedido. Valor, moeda, pedido e formato do código são conferidos antes de ir para a tela.
3. A tela mostra o QR Code, o copia e cola, o botão de copiar e a validade (a do pedido, até 3 dias). Fechar e abrir mostra o mesmo código.
4. O aviso do Mercado Pago, a tela aberta (a cada 6 segundos e ao voltar do aplicativo do banco) e a fila (de 10 em 10 minutos) conferem o pagamento **no provedor**.
5. Confirmado, o período é liberado e a publicação entra na fila na mesma hora.

**Contra pagamento em dobro**

- Um pedido aberto por site, e uma cobrança por pedido: tocar de novo devolve o mesmo código.
- Trocar de opção ou de preço inutiliza o código antigo antes de mostrar o novo. Se ele não puder ser inutilizado, o novo não aparece.
- Se o código antigo já foi pago, vale ele, e nada novo é cobrado.
- Se mesmo assim chegarem dois pagamentos, o segundo não soma tempo e aparece no painel para devolver.

O número do Pix fica em `lks_orders.preference_id`. Não foi preciso mudar o banco.

## Renovação

Cada período é pago por Pix, na tela Publicação. Os avisos saem antes, no dia e no atraso. Nada é cobrado sozinho.

A renovação automática no cartão, feita antes desta decisão, está **desligada**: a tela não oferece e o servidor recusa (`pix_only`). O código continua só para conferir e parar o que existir, e nenhum cliente chegou a ligar. Só os testes a ligam, com `LKS_RENOVACAO_CARTAO=1`. Não preencha essa variável no site.

O Pix Automático (débito autorizado no banco) não foi feito. Na Efí ele custa R$ 3,50 por cobrança, cerca de 23% da mensalidade; no Mercado Pago a tarifa não foi confirmada.

## Vencimento, passo a passo

| Quando | Hospedagem | Domínio próprio |
|---|---|---|
| 30 e 7 dias antes | | E-mail |
| 3 dias antes | E-mail | |
| No dia, se não foi pago | E-mail | E-mail |
| Atraso | E-mail no 1º, 3º e 6º dia | E-mail no 1º e 3º dia |
| Depois de 7 dias | Suspende e avisa | Desliga só o domínio e avisa |
| Pagou | Reativa sozinho e avisa | Religa sozinho |

Cada aviso sai uma vez só, mesmo que a fila rode de novo.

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
| Código vencido | A tela gera outro no mesmo clique |
| Reembolso parcial | Só fica anotado para a equipe |
| Estorno total ou contestação | Retira o período e suspende |
| Hospedagem venceu | 7 dias de tolerância, depois suspende. Nada é apagado, e pagar traz o site de volta no mesmo endereço |
| Domínio venceu | 7 dias de tolerância, depois só o endereço próprio é desligado. O site segue no endereço da LKS |
| Mercado Pago fora do ar | Ninguém é suspenso. O sistema espera ele voltar |

**Ação manual:** responder às devoluções, devolver pagamentos em duplicidade (botão na tela do projeto).

## O que falta validar

Os testes usam um Mercado Pago **simulado** (`tests/plataforma/mercadopago-simulado.js`). A assinatura foi comparada com a biblioteca oficial. O fluxo no ambiente de testes real depende das suas credenciais: siga o passo 4 de [CONFIGURAR.md](CONFIGURAR.md).

O que a documentação não esclarece, e só o teste com a conta real responde:

- se o Pix é criado só com o e-mail do cliente. A referência não marca o CPF como obrigatório, mas o exemplo oficial o envia. Se for exigido, a tela avisa que o Pix não foi criado e ninguém é cobrado;
- como aprovar um Pix de teste sem dinheiro;
- o prazo máximo para devolver.

O Mercado Pago chama esta API de "Legacy" e recomenda a Orders API, sem data para desligar a atual. Ela foi mantida porque consulta, assinatura e devolução já estão prontas e testadas nela.

## Endereço de teste

Em `teste.lksdigital.com.br`, o servidor pergunta ao Mercado Pago (`/users/me`) se a chave é de uma conta de teste antes de criar qualquer cobrança. Se não for, ou se houver dúvida, recusa com `payment_test_only`. A chave de teste também começa com `APP_USR`, por isso o começo dela não serve para diferenciar. A resposta real do provedor ainda não foi vista: confirmar quando as credenciais de teste forem cadastradas.

## Por que o Mercado Pago

Tarifas públicas para receber Pix, consultadas em 28/12/2026. As do seu contrato podem ser outras.

A do Mercado Pago veio de sites de terceiros: a página oficial recusou a consulta. **Confira na conta antes de vender.** Efí, Woovi e Asaas foram lidas nas páginas oficiais; a do Asaas é ambígua sobre qual valor vale hoje.

| | Tarifa | Pix de R$ 14,90 | R$ 74,80 | R$ 224,70 | Um cliente no 1º ano (R$ 238,70) |
|---|---|---|---|---|---|
| **Mercado Pago (em uso)** | 0,99% | R$ 0,15 | R$ 0,74 | R$ 2,22 | R$ 2,39 |
| Efí | 1,19% | R$ 0,18 | R$ 0,89 | R$ 2,67 | R$ 2,87 |
| Woovi | 0,80%, mínimo de R$ 0,50 | R$ 0,50 | R$ 0,60 | R$ 1,80 | R$ 6,10 |
| Asaas | R$ 1,99 (R$ 0,99 nos 3 primeiros meses) | R$ 1,99 | R$ 1,99 | R$ 1,99 | R$ 23,88 |
| PagBank | Tarifa on-line não aparece na página oficial; sites de terceiros citam 1,89% | R$ 0,28 | R$ 1,41 | R$ 4,25 | R$ 4,51 |

**Recomendação: continuar no Mercado Pago.** A mensalidade é o pagamento mais repetido, e nela ele é o mais barato. Trocar também jogaria fora assinatura, consulta e devolução prontas e testadas.

Fontes: [Mercado Pago](https://www.mercadopago.com.br/ferramentas-para-vender/check-out), [Efí](https://sejaefi.com.br/tarifas), [Woovi](https://woovi.com/pricing), [Asaas](https://www.asaas.com/precos-e-taxas), [PagBank](https://pagbank.com.br/taxas).
