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
- Preços aprovados em 28/12/2026. Não mude sem autorização: **R$ 59,90** para publicar (uma vez por site), **R$ 14,90 por mês** de hospedagem (sempre) e **R$ 149,90 por ano** de domínio próprio (opcional, **somado** à hospedagem). Primeiro pagamento: R$ 74,80, ou R$ 224,70 com domínio. Os modelos de site não são cobrados à parte.
- Pagamento **só por Pix**, com QR Code e copia e cola na própria LKS (decidido em 28/12/2026). Não ofereça cartão, boleto nem outro meio. Pix confirmado no provedor inicia a publicação sozinho; prazo máximo de 48 horas.
- Hospedagem e domínio vencem em datas separadas. O valor sai sempre do servidor (`api/_lib/planos.js` e tabela `lks_prices`). Domínio nunca aparece como mensal. O domínio é registrado no nome do cliente (decidido em 28/12/2026).
- Vencimento: avisos 3 dias antes, no dia e durante o atraso; suspensão depois de 7 dias, sem apagar nada; pagar reativa sozinho. Ninguém é suspenso com o provedor de pagamento fora do ar.
- Atendimento só por IA: não ofereça contato humano. A exceção é o e-mail de privacidade, exigido pela lei.
- A IA do produto é a configurada em `api/_lib/ia-config.js`. Não troque sem autorização.

## Testes

`node tests/tudo.js` e `LKS_MOTOR=cloudflare node tests/tudo.js`. Preparação em [docs/plataforma/TESTES.md](docs/plataforma/TESTES.md).
