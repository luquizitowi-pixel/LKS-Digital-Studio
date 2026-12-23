# Vitrine e equipe da LKS

## Vitrine

O site principal pode ficar no ar antes de a IA ser paga. Quando o servidor não tem a chave da IA (`ANTHROPIC_API_KEY`), `GET /api/publicacao?acao=config` responde `ia: false` e o site entra sozinho no modo vitrine:

- "Criar meu site" e a conversa com as IAs somem. Links antigos para essas áreas levam a "IAs da LKS".
- Os modelos oferecem "Quero este modelo", que abre a equipe com o modelo já escolhido.
- O rascunho não é enviado a ninguém: fica guardado no aparelho, e a tela avisa que a IA que termina o site ainda não abriu.
- "Minha conta" fica aberta, com aparência, nome e rascunho. O login aparece como "Abre em breve" até ser ligado.
- Os textos que falam da IA são trocados pelo que está em `data-vitrine`, no HTML.

Quando a chave é cadastrada e o site publicado de novo, tudo volta sozinho. Não há nada para mudar no código. A última resposta fica guardada no navegador, para a página não piscar.

**Atenção:** cadastrar a chave liga o consumo pago. Siga [ANTES-DA-API.md](../ANTES-DA-API.md).

## A equipe

Em "IAs da LKS", as três trabalham em sequência:

| Quem | O que faz | De onde vem |
|---|---|---|
| Atendimento | Pergunta o nome e o ramo; no fim, entrega | Perguntas fixas |
| Criativa | Escolhe os modelos que combinam com o ramo e a sensação | Regras sobre os 124 modelos |
| Web | Monta o site e liga ou desliga seções | O mesmo desenho dos sites dos clientes |

**Isso não é inteligência artificial**, e a tela avisa. São regras prontas: não chama a IA nem gasta. As respostas ficam só no aparelho do visitante.

Com a IA ligada, o rascunho **vai para a IA, não para o e-mail da LKS** (decisão do proprietário em 23/12/2026):

1. "Enviar para a IA" abre "Criar meu site" com o rascunho na tela.
2. São três perguntas: cores; produtos, serviços e preços; dados da loja (nome, telefone com DDD, e-mail, cidade).
3. A IA escreve o site no modelo escolhido. O rascunho fica como versão anterior.
4. O cliente pede mudanças na conversa ou toca em "Publicar no ar", que leva à compra.

Para o passo 4 funcionar sozinho, conta, Mercado Pago e hospedagem precisam estar ligados. Sem eles, a compra ainda manda o pedido para a equipe: **não ligue só a IA**.

O formulário da aba Contato continua, para dúvidas e pedidos sobre dados pessoais.

Código: `js/vitrine.js`, `js/extras/equipe.js`, `css/equipe.css`. Teste: `tests/equipe_tela.py`.
