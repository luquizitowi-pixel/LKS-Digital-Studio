# Publicação

## Caminho de uma publicação

`na_fila` → `preparando` → `publicando` → `verificando` → `publicada` (ou `falhou`, ou `cancelada`)

1. **Pedido.** O banco confere dono, pagamento, endereço e suspensão, e aceita só uma publicação por vez para cada site.
2. **Preparação.** O servidor monta o HTML a partir do projeto salvo.
3. **Envio.** Só vão os arquivos que ainda não estão lá.
4. **Troca.** O endereço passa a apontar para a versão nova.
5. **Conferência.** O servidor abre o endereço e procura o código daquela publicação. Só então ela vira `publicada`.

## Antes de cobrar

Quando o cliente toca em pagar, o servidor faz antes um **ensaio completo**: monta o site, confere se a fila deu sinal nos últimos 5 minutos, envia os arquivos e as fotos para a hospedagem e abre o endereço pela internet. O Mercado Pago só abre se tudo deu certo.

- **Problema no conteúdo** (foto que não chegou, site vazio, campo que pede senha ou cartão): a tela diz o que ajustar.
- **Problema nosso:** a tela avisa que nada foi cobrado e o proprietário recebe um aviso. As vendas voltam sozinhas quando o problema acaba.

Isso reduz muito o risco, mas não é garantia absoluta: um serviço pode cair entre o ensaio e o pagamento. Nesse caso vale a insistência, abaixo.

## Quando algo falha

- Erro passageiro: tenta de novo sozinho, até 5 vezes, com espera crescente.
- Erro definitivo, como foto sumida: falha na hora e explica.
- Endereço que não abre: volta para a versão anterior.
- Função que caiu no meio: a trava vence e a fila continua o trabalho.

**O último site que funcionava continua no ar em todos os casos.**

## Insistência

Site pago que falhou por problema passageiro volta para a fila sozinho a cada 30 minutos, e a cada 6 horas depois de 12 falhas em um dia, até publicar. Ninguém precisa clicar. Falha de conteúdo não entra aqui, porque só o cliente pode ajustar.

## Quem move a fila

A tela, enquanto está aberta, e o Worker, que chama `/api/processar` a cada minuto. A janela pode ser fechada.

## Vigia dos sites no ar

A cada 5 minutos a fila visita até 8 sites publicados, em rodízio (cerca de 96 por hora). Se um não abre, ela religa o endereço e confere de novo. Voltou: fica anotado no painel. Não voltou: fica anotado e, com a migração 018 aplicada e a Resend ligada, o dono recebe um e-mail, no máximo um por dia por site. Se a hospedagem inteira cair, é um aviso só. A vigia nunca muda o conteúdo do site nem olha site suspenso. Ela confere o endereço da LKS; o domínio próprio tem conferência separada.

Limite: a vigia roda na mesma fila. Se a fila parar, ela para junto; o painel mostra isso em Pronto para vender.

## Versões

- Cada salvamento diferente cria uma versão. Ficam as 50 últimas, e a que está no ar nunca é apagada.
- **Comparar com a atual** e **Ver o que mudou** mostram as diferenças em frases (`compare` em `js/site-projeto.js`).
- Atualizar o site está incluído no plano pago, sem cobrança nova.

## Suspender, tirar do ar e excluir

| Ação | Quem | Site | Plano pago | Volta |
|---|---|---|---|---|
| **Suspender** | Equipe, ou o sistema por falta de pagamento ou estorno | Aviso 503 | Continua contando | Equipe reativa, ou o pagamento, se esse foi o motivo |
| **Tirar do ar** | Cliente ou equipe | 404 | Continua | O cliente publica de novo |
| **Excluir** | Cliente | 404 | Continua até o fim do período | Recuperável por 30 dias. Depois some tudo, menos os pagamentos e a auditoria |

O endereço de um projeto excluído fica 90 dias reservado ao antigo dono.
