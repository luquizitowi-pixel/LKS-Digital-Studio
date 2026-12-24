# Vitrine e equipe da LKS

## Vitrine

O site principal pode ficar no ar antes de a IA ser paga. Quando o servidor não tem a chave da IA (`ANTHROPIC_API_KEY`), `GET /api/publicacao?acao=config` responde `ia: false` e o site entra sozinho no modo vitrine:

- "Criar meu site" continua aberto, no [modo guiado](CRIAR-MEU-SITE.md): monta e muda o site por regras, e a tela diz que não é IA. Até 24/12/2026 a aba sumia neste modo.
- A conversa com as três IAs, em "IAs da LKS", some.
- "Usar este modelo" leva o modelo para "Criar meu site".
- "Minha conta" fica aberta, com aparência, nome e rascunho. O login aparece como "Abre em breve" até ser ligado.
- Os textos que falam da IA são trocados pelo que está em `data-vitrine`, no HTML.

Quando a chave é cadastrada e o site publicado de novo, tudo volta sozinho. Não há nada para mudar no código. A última resposta fica guardada no navegador, para a página não piscar.

**Atenção:** cadastrar a chave liga o consumo pago. Siga [ANTES-DA-API.md](../ANTES-DA-API.md).

## A equipe

Em "IAs da LKS", as três trabalham em sequência:

| Quem | O que faz | De onde vem |
|---|---|---|
| Web | Pergunta o nome e o ramo; no fim, entrega | Perguntas fixas |
| Criativa | Escolhe os modelos que combinam com o ramo e a sensação | Regras sobre os 124 modelos |
| Construtora | Monta o site e liga ou desliga seções | O mesmo desenho dos sites dos clientes |

**Isso não é inteligência artificial**, e a tela avisa. São regras prontas: não chama a IA nem gasta. As respostas ficam só no aparelho do visitante.

O rascunho segue para "Criar meu site", com ou sem IA. Com a IA ligada, ele **vai para a IA, não para o e-mail da LKS** (decisão do proprietário em 23/12/2026):

1. "Continuar em Criar meu site" abre "Criar meu site" com o rascunho na tela.
2. São três perguntas: cores; produtos, serviços e preços; dados da loja (nome, telefone com DDD, e-mail, cidade).
3. A IA escreve o site no modelo escolhido. O rascunho fica como versão anterior.
4. O cliente pede mudanças na conversa ou toca em "Publicar no ar", que leva à compra.

Para o passo 4 funcionar sozinho, conta, Mercado Pago e hospedagem precisam estar ligados. Sem eles, a compra ainda manda o pedido para a equipe: **não ligue só a IA**.

A aba Contato e o envio de pedidos por e-mail foram retirados. Ficou só o suporte técnico, em Minha conta > Ajuda, que também atende pedidos sobre dados pessoais.

Código: `js/vitrine.js`, `js/extras/equipe.js`, `css/equipe.css`. Teste: `tests/equipe_tela.py`.
