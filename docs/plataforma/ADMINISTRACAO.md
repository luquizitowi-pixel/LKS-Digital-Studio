# Painel da equipe

Fica em `/admin`. Só entra quem está em `lks_admins` (veja [CONFIGURAR.md](CONFIGURAR.md), passo 6). A tela sozinha não dá acesso: a API confere em cada pedido.

| Seção | Para quê |
|---|---|
| Resumo | Números do mês, custo estimado, pagamentos para conferir, falhas e sites com consumo alto |
| Projetos | Busca por nome, e-mail, endereço ou código. Filtros: no ar, fora, aguardando pagamento, vencidos, falha, suspensos, domínio para registrar, excluídos |
| Clientes | Contas, sites no ar e total pago |
| Pagamentos, Publicações, Domínios | Listas completas |
| Eventos | Auditoria: quem, quando, o quê e o resultado |

## Ações em um projeto

- **Suspender** e **Tirar do ar:** pedem o motivo.
- **Reativar**
- **Tentar publicar de novo:** publica a versão atual do cliente.
- **Conferir pagamento:** consulta o Mercado Pago na hora.

Toda ação fica na auditoria, inclusive as recusadas e as tentativas de quem não é da equipe. A auditoria não pode ser alterada nem apagada.

## Rotina sugerida

- **Todo dia:** Resumo (falhas e pagamentos para conferir) e Domínios (pedidos de registro).
- **Todo mês:** compare o custo estimado com as faturas.
