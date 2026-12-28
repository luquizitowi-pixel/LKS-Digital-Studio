# Painel da equipe

Fica em `/admin`. O primeiro acesso está em [CONFIGURAR.md](CONFIGURAR.md), passo 7. A tela sozinha não dá acesso: a API confere em cada pedido.

| Seção | Para quê |
|---|---|
| Pronto para vender | Testa na hora banco, hospedagem, endereços, fila, Mercado Pago, IA, fotos, domínios e e-mail, e diz o que fazer em cada problema |
| Resumo | Números do mês, lojas, quanto de cada limite grátis foi usado (aviso a partir de 80%), custo estimado, pagamentos para conferir, falhas e sites com consumo alto |
| Projetos | Busca por nome, e-mail, endereço ou código. Filtros: no ar, fora, aguardando pagamento, inadimplentes, cancelados pelo cliente, falha, suspensos, domínio para registrar, excluídos |
| Clientes | Contas, sites no ar e total pago |
| Pagamentos, Publicações, Domínios | Listas completas |
| Assinaturas | Renovações automáticas, cartões recusados e a receita prevista por mês |
| Devoluções | Pedidos dos clientes: devolver ou recusar com resposta |
| Preços | Publicação, mês e ano |
| Eventos | Auditoria: quem, quando, o quê e o resultado |
| Equipe | Incluir, mudar a função e retirar pessoas |

## Funções

| | Suporte | Equipe | Proprietário |
|---|---|---|---|
| Ver projetos, clientes, publicações e domínios | Sim | Sim | Sim |
| Tentar publicar de novo e conferir pagamento | Sim | Sim | Sim |
| Ver resumo, pagamentos, total pago e eventos | | Sim | Sim |
| Suspender, reativar e tirar do ar | | Sim | Sim |
| Ver assinaturas e devoluções, desligar uma renovação | | Sim | Sim |
| Devolver dinheiro, recusar devolução e mudar preços | | | Sim |
| Pronto para vender, e-mail de teste e Equipe | | | Sim |

- A pessoa precisa ter conta no site, com o e-mail confirmado.
- Todos precisam do código do celular para abrir o painel. Celular perdido: um proprietário libera em **Equipe**; se for o único, veja [SEGURANCA.md](SEGURANCA.md).
- Sempre sobra um proprietário: o sistema não deixa retirar o último.
- A mudança vale no próximo toque da pessoa, sem ela precisar sair.

## Ações em um projeto

- **Suspender** e **Tirar do ar:** pedem o motivo. O motivo da suspensão aparece para o cliente na tela Publicação: diga o que ele precisa corrigir e não escreva dados de outras pessoas.
- **Revisões:** o cliente suspenso corrige, salva e toca em "Já corrigi, pedir revisão". O pedido não reativa nada. Em Revisões, **Conferir a correção** mostra os textos, links, produtos e fotos da versão atual, com o site ainda fora do ar.
  - **Aceitar e publicar esta versão** publica só a versão conferida. A antiga, que motivou a suspensão, não reaparece. Sem hospedagem em dia, o site fica liberado e espera o pagamento.
  - **Ainda falta corrigir** responde ao cliente e mantém a suspensão. Ele pode pedir até 3 vezes em 24 horas.
- **Reativar**, na tela do projeto, devolve a versão que estava no ar antes da suspensão. Use quando a suspensão foi engano.
- **Reativar**
- **Tentar publicar de novo:** publica a versão atual do cliente.
- **Conferir pagamento:** consulta o Mercado Pago na hora.
- **Desligar renovação:** o Mercado Pago deixa de cobrar aquele cliente.
- **Devolver:** aparece em cada pagamento que entrou e ainda não voltou.

Toda ação fica na auditoria, inclusive as recusadas e as tentativas de quem não é da equipe. A auditoria não pode ser alterada nem apagada.

## Rotina sugerida

- **Quando chegar um e-mail da LKS:** ele diz o que aconteceu e se você precisa agir. Sem o e-mail ligado, olhe o Resumo e os Domínios todo dia.
- **Todo mês:** compare o custo estimado com as faturas.
