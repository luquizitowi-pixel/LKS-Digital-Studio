# Pagamentos

## Preços

| Plano | Primeiro pagamento | Renovação |
|---|---|---|
| Hospedagem mensal | R$ 41,90 (publicação de R$ 29,90 e o 1º mês) | R$ 12,00 por mês |
| Domínio próprio | R$ 109,80 (publicação de R$ 29,90 e o 1º ano) | R$ 79,90 por ano |

A publicação é cobrada uma única vez por site. Quem já publicou e troca para o plano com domínio paga só os R$ 79,90.

Os valores estão em `api/_lib/planos.js` (cobrança) e `js/config.js` (tela). Um teste falha se ficarem diferentes. **Mude os dois juntos.**

Não há cobrança automática. O cliente paga cada período pelo site.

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
| Reembolso parcial | Só fica anotado para a equipe |
| Estorno total ou contestação | Retira o período e suspende |
| Venceu | 7 dias de tolerância, depois suspende. Nada é apagado |

**Ação manual:** devolver pagamentos em duplicidade e, se a LKS ganhar uma contestação de cartão, devolver o período ao cliente.

## O que falta validar

Os testes usam um Mercado Pago **simulado** (`tests/plataforma/mercadopago-simulado.js`). A assinatura foi comparada com a biblioteca oficial. O fluxo no ambiente de testes real depende das suas credenciais: siga o passo 4 de [CONFIGURAR.md](CONFIGURAR.md).
