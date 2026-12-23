# Vitrine e equipe da LKS

## Vitrine

O site principal pode ficar no ar antes de a IA ser paga. Quando o servidor não tem a chave da IA (`ANTHROPIC_API_KEY`), `GET /api/publicacao?acao=config` responde `ia: false` e o site entra sozinho no modo vitrine:

- "Criar meu site", a conta e a conversa com as IAs somem. Links antigos para essas áreas levam a "IAs da LKS".
- Os modelos oferecem "Quero este modelo", que abre o formulário já preenchido, e "Testar com o meu nome".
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

A entrega vai para o formulário, com o rascunho anexado; a LKS abre em "Abrir projeto". Com a IA ligada aparece também "Continuar com a IA", que abre o rascunho em "Criar meu site", e volta a conversa com cada uma.

Código: `js/vitrine.js`, `js/extras/equipe.js`, `css/equipe.css`. Teste: `tests/equipe_tela.py`.
