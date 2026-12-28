# A Cloudflare autoriza a LKS a hospedar sites de clientes?

**Situação em 28/12/2026: AGUARDANDO AUTORIZAÇÃO.** Não vender antes da resposta por escrito. Silêncio ou resposta genérica não valem.

São duas permissões diferentes: usar para fins comerciais, e oferecer hospedagem a usuários finais. A LKS precisa das duas.

| Plano | Uso comercial | Hospedar sites de clientes |
|---|---|---|
| Grátis | Não proibido nos termos lidos, mas descrito como "for personal or hobby projects" | Sem permissão expressa |
| Workers Paid, US$ 5 | Sim, é plano pago | Sem permissão expressa |
| Workers for Platforms, US$ 25 | Sim | Permissão escrita para oferecer funções dos Workers aos usuários finais, respeitando o resto do contrato |

## Onde está escrito

- [Contrato](https://www.cloudflare.com/terms/), 2.2.1(a): proíbe "rent, lease, loan, export, or sell access to the Services to any third party", salvo permissão por escrito. Vale para grátis e pagos. A versão de 15/01/2027 mantém o texto.
- [Termos da plataforma](https://www.cloudflare.com/service-specific-terms-developer-platform/), item 10: "you may use Workers for Platforms to make available certain Workers functionality for use by your End Users". Item 8: a plataforma "can be used to host content".
- [Documentação](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/): "Host applications under a subdomain of your domain", e domínio próprio por "custom hostnames".
- [Termos do SSL for SaaS](https://www.cloudflare.com/service-specific-terms-application-services/): valem para "subdomains" dos clientes finais dentro de uma aplicação SaaS. **Não citam domínio raiz** e proíbem agir como revenda.
- [Preço](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/reference/pricing/): US$ 25 por mês, comprado no painel. Uma [página](https://developers.cloudflare.com/use-cases/saas/) pede também o Workers Paid; não está escrito se os US$ 5 são somados.

## O que ninguém escreveu

- Se manter os domínios dos clientes como zonas na conta da LKS (como hoje) é permitido, e quantos cabem.
- Se um único Worker comum servindo páginas prontas conta como "vender acesso".
- Quem na Cloudflare pode dar a permissão.

## Pedido enviado

Em 28/12/2026, 15h59 UTC, por e-mail, a `enterprise@cloudflare.com`, em inglês e português. **Sem protocolo.** O endereço apareceu numa busca, ligado a um folheto antigo da Cloudflare que não abriu para conferência; nenhuma página atual lida o cita. Se não houver resposta, usar o [formulário de vendas](https://www.cloudflare.com/resource/contact-enterprise-sales/). Conta grátis só abre chamado de [cobrança, conta e registro de domínio](https://developers.cloudflare.com/support/contacting-cloudflare-support/).

## Adaptações, se a resposta exigir Workers for Platforms

Não fazer antes da resposta.

1. Cada site vira um Worker isolado dentro de um "dispatch namespace"; um Worker de entrada escolhe pelo endereço.
2. `api/_lib/hospedagem.js` passa a publicar, suspender e apagar esses Workers. A fila, os pagamentos e a vigia não mudam.
3. Domínio próprio: trocar zonas por custom hostnames (100 inclusos, US$ 0,10 por extra; pede dados de pagamento). O domínio sem `www` só funciona direto no Enterprise; seria preciso desviar para o `www` no DNS do cliente.
4. Mover os sites publicados, com ensaio e volta atrás, e refazer os testes.

## Alternativas

| Serviço | O que o contrato diz | Preço |
|---|---|---|
| [Hetzner Cloud](https://www.hetzner.com/legal/terms-and-conditions/) | 7.1: o cliente pode "grant third parties a contractual term of use". É a permissão mais clara encontrada | Desde € 5,49 por mês, sem imposto. É um servidor: a LKS cuidaria de segurança, certificados e atualizações |
| [Bunny](https://bunny.net/bunny-for-platforms/) | A propaganda oferece para plataformas; o contrato fala em "your own use" | Mínimo de US$ 1; preço para plataformas não publicado |
| Vercel | O grátis proíbe uso comercial; os termos proíbem "service bureau" | Pro, US$ 20 |
| Fly.io | Proíbe uso em benefício de terceiros | Descartado |

Nenhuma alternativa gratuita com permissão expressa foi encontrada.
