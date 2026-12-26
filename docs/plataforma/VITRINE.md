# Site sem a IA ligada

O site pode ficar no ar antes de a IA ser paga. Quando o servidor não tem `ANTHROPIC_API_KEY`, `GET /api/publicacao?acao=config` responde `ia: false`:

- "Criar meu site" funciona no [modo guiado](CRIAR-MEU-SITE.md), por regras, e a tela diz que não é IA.
- Textos com `data-vitrine`, no HTML, trocam o que falaria da IA. O que depende dela (`so-ia`) some.
- Quando a chave entra e o site é publicado de novo, tudo volta sozinho.

**Atenção:** cadastrar a chave liga o consumo pago. Siga [ANTES-DA-API.md](../ANTES-DA-API.md).

## Uma conversa só

A aba "IAs da LKS", com três assistentes, saiu em 25/12/2026. Endereços antigos (`#ias`, `#contato`) abrem "Criar meu site". Rascunhos feitos lá continuam em Minha conta.

## Sem e-mail e sem Formspree

O formulário e o envio por e-mail saíram. Dúvidas são respondidas na conversa. Não há suporte por uma pessoa.

Por isso o Pix manual também saiu: sem o aviso "Já paguei", a LKS não saberia de quem é o pagamento. Enquanto conta, Mercado Pago e hospedagem não estão ligados, "Publicar no ar" mostra os preços e avisa que nada é cobrado. Com eles ligados, a compra é automática.

Pedidos sobre dados pessoais: privacidade@lksdigital.com.br, encaminhado pela Cloudflare desde 26/12/2026.
