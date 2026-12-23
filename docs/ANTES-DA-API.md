# Antes de pagar a API

Regra completa em [CLAUDE.md](../CLAUDE.md). Situação em 23 de dezembro de 2026. O relatório completo está em [RELATORIO-FINAL.md](RELATORIO-FINAL.md).

> **Ainda não é hora de comprar créditos de IA.** Restam pendências que se resolvem sem eles.

**Colunas:** *Simulado* quer dizer que o serviço de fora foi imitado. *Real* quer dizer o serviço de verdade.

| Critério | Implementado | Testado neste computador | Comprovado no serviço real |
|---|---|---|---|
| Construtor | Sim | Sim, IA simulada | Não |
| Contas e projetos | Sim | Sim, com o mesmo programa de login e banco do Supabase | Estrutura e isolamento, sim. Nenhuma conta foi criada lá |
| Minha conta (perfil, conexões, duas etapas, avisos, dados) | Sim | Sim, com login e banco de verdade; GitHub e e-mail simulados | Não. Falta aplicar a migração 011 |
| Edição e salvamento | Sim | Sim | Não |
| Pagamento | Sim | Sim, Mercado Pago simulado | Não |
| Renovação automática, cancelamento e devolução | Sim | Sim, Mercado Pago simulado | Não |
| Preços pelo painel | Sim | Sim | Banco pronto no Supabase real. A tela ainda não está no ar |
| Confirmação segura do pagamento | Sim | Sim, avisos falsos, repetidos e recusados | Não |
| Publicação automática | Sim | Sim, no motor da Cloudflare | Não |
| Hospedagem | Preparada | Sim, no motor da Cloudflare | Não |
| Limites da IA e segurança | Sim | Sim | Migrações 007 e 008 aplicadas no Supabase real |
| Cópia de segurança | Preparada | Sim, com restauração | Migração 009 aplicada. A cópia não está ligada |
| Testes sem API | Sim | Ver "Testes" | Não se aplica |

## Comprovado no Supabase real

- As migrações 007, 008 e 009 foram aplicadas em 22/12/2026. Funções, colunas, índices, regras e políticas são idênticos aos do banco de testes.
- Quem não entrou recebe recusa nas 25 tabelas e nas 6 funções testadas. Foram só leituras e chamadas recusadas: nada foi gravado.
- O cadastro exige confirmar o e-mail.

## Testes

| Motor | Suítes | Testes |
|---|---|---|
| Atual (Node) | 39 de 39 | 1213 passaram, 0 falharam |
| Cloudflare simulada | 39 de 39 | 1212 passaram, 0 falharam. O outro não se aplica: é o limite em memória, que lá não existe |

Uma verificação de `minha_conta_tela` (a nova seção começa pelo título, no celular) falhou uma vez em 23/12/2026 e não se repetiu em 5 execuções seguidas nem na bateria seguinte. A causa não foi encontrada; o teste agora registra os detalhes se acontecer de novo.

O site principal pode ficar no ar como [vitrine](plataforma/VITRINE.md), sem a IA: modelos, rascunho montado por regras prontas e pedido pelo formulário.

O teste `jornada` percorre o caminho inteiro em ordem: descrever, responder "não sei", criar, mudar, criar a conta, confirmar pelo link do e-mail, escolher o endereço, ver o preço, ter o pagamento recusado, pagar, publicar sozinho, abrir em outro aparelho e voltar para mudar o site.

## O que falta antes da API

| Pendência | Custo | Alternativa grátis | Quem faz |
|---|---|---|---|
| Aplicar a migração 011 no Supabase | Grátis | | Eu, com autorização |
| Domínio `.com.br` | R$ 40 por ano | Não há: cada cliente precisa de um endereço próprio dentro dele, e os endereços grátis não permitem isso | Você compra |
| DNS do domínio na Cloudflare | Grátis | | Conector pronto ([passos](plataforma/CONECTAR-DOMINIO.md)), testado só com Cloudflare simulada |
| Credenciais **de teste** do Mercado Pago | Grátis | | Você cria, e cadastra em formulário seguro |
| Chave do Pexels, para fotos | Grátis | | Você cria |
| Conta na Resend, para os e-mails de confirmação | Grátis no começo. Precisa do domínio | | Juntos |
| Hospedagem na Cloudflare real | Grátis para testar; exige cadastrar um meio de pagamento para o armazenamento | | Eu publico, com autorização |
| LKS nova em endereço de teste, com o login ligado | Grátis para testar | | Eu publico, com autorização |
| Venda de teste com o Mercado Pago de teste | Grátis | | Eu, com autorização |
| Ligar a cópia de segurança | Grátis | | Juntos |

**Workers pago (US$ 5 por mês):** só antes de vender. O [plano grátis](https://developers.cloudflare.com/workers/platform/limits/) permite 100 mil acessos por dia, 50 chamadas externas por pedido e 10 milésimos de segundo de processamento. Publicar um site com 16 fotos usa 47 chamadas, perto demais do limite. O tempo de processamento ainda não foi medido na Cloudflare real: se o teste grátis esbarrar nele, eu aviso antes de propor o gasto.

## O que vai depender só da API

- Qualidade das perguntas, dos textos e dos layouts.
- Tempo de resposta e custo reais.

**Quanto:** US$ 5, a compra mínima. **Quanto dura:** pela estimativa de US$ 0,012 por projeto, cerca de 400 projetos. Nunca foi medido. O crédito vale 1 ano, e o limite no banco impede gastar mais de US$ 5 por mês ou US$ 1 por dia.

**Testes logo após a ativação:**

1. `node scripts/testar-ia.js`: academia, restaurante, loja, escritório e portfólio, com gasto máximo de US$ 0,20.
2. Leitura dos cinco sites por você.
3. Uma jornada completa no endereço de teste.
4. Correção da estimativa de custo com os números medidos.

O roteiro já pode ser ensaiado de graça: `node scripts/testar-ia.js --ensaio`. O ensaio usa respostas simuladas e **não prova que a IA funciona**.
