# LKS Digital Studio: instruções permanentes

Fale sempre em português do Brasil, simples e sem termos técnicos. O proprietário usa um celular Android.

## Regra financeira obrigatória

Definida pelo proprietário em 22/12/2026. **Leia antes de recomendar qualquer gasto.**

1. **Não peça a compra de créditos de API** (Anthropic ou qualquer outra IA) antes de a LKS estar tecnicamente pronta. Primeiro faça tudo o que pode ser desenvolvido, corrigido e testado sem gastar.
2. A API é a **última** pendência: só é paga quando faltar apenas o crédito para a IA funcionar de verdade.
3. Podem ser propostos antes, se forem mesmo necessários: a ferramenta de desenvolvimento, o domínio `.com.br` e a infraestrutura indispensável. Explique antes por que é preciso, quanto custa e se existe alternativa gratuita.
4. Nunca contrate nem pague nada. Quem paga é o proprietário.

### Quando avisar que chegou a hora da API

Só quando **todos** estiverem demonstrados: construtor pronto; contas e projetos; edição e salvamento; pagamento preparado e validado; confirmação do pagamento segura; publicação automática validada no ambiente disponível; hospedagem preparada; limites de consumo e segurança; testes sem API aprovados; nenhuma outra pendência técnica que possa ser resolvida antes.

O aviso traz: o que está 100% pronto; o que foi testado; o que foi comprovado com serviços reais; o que depende só dos créditos; quanto pagar; quanto tempo esse valor deve durar; quais testes serão feitos logo após a ativação.

A situação de cada critério fica em [docs/ANTES-DA-API.md](docs/ANTES-DA-API.md). Mantenha atualizada.

## Honestidade nos resultados

Diferencie sempre: funcionalidade implementada, teste automatizado, teste com serviço simulado, teste com serviço real e funcionamento em produção. Não chame de venda real a que usou o Mercado Pago simulado, de IA funcionando a que usou respostas simuladas, nem de hospedagem pronta a que nunca publicou na Cloudflare real.

## Proteção do projeto

- Trabalhe só na branch de desenvolvimento autorizada. Não altere a `main`, não faça merge e não publique em produção sem autorização.
- Migração no Supabase real, publicação, contratação, exclusão de dados e operação financeira: só com autorização específica para aquela ação.
- Nunca exponha chaves, tokens, números ou endereços pessoais em código, registros, relatórios ou commits.
- Não remova funcionalidades nem enfraqueça proteções ou testes para conseguir aprovação. Não crie funcionalidades que não foram pedidas.
- Não mude os preços: R$ 29,90 para publicar, R$ 12,00 por mês ou R$ 79,90 por ano com domínio próprio. Modelos pagos: R$ 3,00 e R$ 5,00, compra única.
- A IA do produto é a configurada em `api/_lib/ia-config.js`. Não troque sem autorização.

## Testes

`node tests/tudo.js` e `LKS_MOTOR=cloudflare node tests/tudo.js`. Preparação em [docs/plataforma/TESTES.md](docs/plataforma/TESTES.md).
