# Publicação

## Caminho de uma publicação

`na_fila` → `preparando` → `publicando` → `verificando` → `publicada` (ou `falhou`, ou `cancelada`)

1. **Pedido.** O banco confere dono, pagamento, endereço e suspensão, e aceita só uma publicação por vez para cada site.
2. **Preparação.** O servidor monta o HTML a partir do projeto salvo.
3. **Envio.** Só vão os arquivos que ainda não estão lá.
4. **Troca.** O endereço passa a apontar para a versão nova.
5. **Conferência.** O servidor abre o endereço e procura o código daquela publicação. Só então ela vira `publicada`.

## Quando algo falha

- Erro passageiro: tenta de novo sozinho, até 5 vezes, com espera crescente.
- Erro definitivo, como foto sumida: falha na hora e explica.
- Endereço que não abre: volta para a versão anterior.
- Função que caiu no meio: a trava vence e a fila continua o trabalho.

**O último site que funcionava continua no ar em todos os casos.**

## Quem move a fila

A tela, enquanto está aberta, e o Worker, que chama `/api/processar` a cada minuto. A janela pode ser fechada.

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
