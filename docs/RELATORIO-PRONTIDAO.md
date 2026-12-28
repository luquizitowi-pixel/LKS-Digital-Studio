# Auditoria de prontidão comercial

> Relatório antigo, guardado como histórico. Os preços daqui mudaram em 28/12/2026: valem os de [PAGAMENTOS.md](plataforma/PAGAMENTOS.md).

> **Atualização de 22/12/2026, depois deste relatório:** as migrações 007, 008 e 009 foram aplicadas no Supabase real. A ordem das próximas etapas mudou: os créditos de IA são a **última** compra. Vale o que está em [ANTES-DA-API.md](ANTES-DA-API.md).

22 de dezembro de 2026. Trabalho só na branch `claude/jolly-babbage-cwgk3e`. Nada foi publicado, contratado ou cobrado, e nenhum serviço real foi alterado.

> **Se um cliente entrar hoje na LKS, criar um site, pagar e pedir a publicação, ele sairá com o site publicado na internet?**
>
> **NÃO.** O código faz esse caminho inteiro neste computador, mas o que está no ar é uma versão antiga, sem IA, login, pagamento nem hospedagem ligados. Os impedimentos estão na parte 6.

**Como ler a situação de cada item**

- **Testado localmente:** neste computador, com banco e login do Supabase de verdade, na mesma versão do real, e a hospedagem no motor oficial da Cloudflare.
- **Simulado:** o serviço externo foi imitado. Vale para IA, Mercado Pago, e-mail, fotos e certificados.
- **Serviço real** e **Produção:** só quando aconteceu de verdade.

## 1. Estado atual

| Onde | O que existe hoje |
|---|---|
| `luquizitowi-pixel-lks-digital-studi.vercel.app` | Versão antiga com o construtor. A IA responde "ainda não está configurada". No código dela, os preços são antigos: R$ 24,90 e R$ 69,80 |
| `lks-digital-studio.vercel.app` | Versão mais antiga ainda, sem construtor. A mensagem de erro do chat mostra um número de WhatsApp |
| Vercel | Plano grátis, que não permite uso comercial. Dois projetos ligados ao mesmo código |
| Supabase | Ativo, 0 usuários. Migrações 002 a 006 aplicadas; 007, 008 e 009 entraram depois |
| Cloudflare | Conta sem nenhum domínio. A hospedagem dos clientes não foi publicada |
| `lksdigital.com.br` | Não responde |
| Branch de desenvolvimento | Produto completo, sem nenhuma chave cadastrada |

## 2. Porcentagem real

| Medida | Valor | Base |
|---|---|---|
| Código do fluxo comercial | **95%** | Os 23 passos existem e estão ligados. Os 5% são ajustes que só a IA e a Cloudflare reais vão mostrar |
| Comprovado com serviços reais, em produção | **4%** | 1 de 23 passos: abrir o site |
| **Pronto para vender** | **60%** | Avaliação minha: o código pesa mais, mas nenhuma venda pode acontecer hoje |

## 3. Notas

| | Nota | Motivo |
|---|---|---|
| Qualidade do código | 8,5 | Testado nos dois motores. Faltam uso real e aparelhos de verdade |
| Segurança | 8 | Regras no banco, limites, código do celular no painel, cópia cifrada. Mas 007 e 008 não estão no banco real, e a cópia não está ligada |
| Inteligência artificial | 6 | Regras, conferências e limites prontos. **A qualidade das respostas nunca foi vista com a IA real** |
| Publicação | 7 | Automática, com repetição e volta de versão. Nunca rodou na Cloudflare real |
| Experiência do cliente | 7,5 | Fluxo simples no celular. Nenhum cliente de verdade usou |
| Prontidão comercial | 3 | Hoje não dá para vender |

## 4. Funcionalidades concluídas

| Passos do cliente | Situação |
|---|---|
| 1. Abrir o site | **Produção**, na versão antiga |
| 2 e 3. Criar conta e entrar | Testado localmente |
| 4 a 9. Construtor, descrição, perguntas, respostas, recomendações | Testado localmente, IA simulada |
| 10 e 11. Criar o site e ver a prévia | Testado localmente, IA e fotos simuladas |
| 12 e 13. Pedir mudanças e a IA fazer | Testado localmente, IA simulada |
| 14. Salvar, com salvamento automático e versões | Testado localmente |
| 15 e 16. Pedir a publicação e ver os preços | Testado localmente |
| 17 a 19. Pagar, confirmar e reconhecer | Testado localmente, Mercado Pago simulado |
| 20 e 21. Publicar sozinho e receber o endereço | Testado localmente, na Cloudflare simulada |
| 22. Abrir em outro navegador, sem conta | Testado localmente. Outro aparelho pela internet: pendente |
| 23. Voltar e administrar | Testado localmente |

**Pagamento.** O valor vem do servidor. Aviso falso, repetido, antigo ou de outro valor não libera nada. Recusado e cancelado não publicam. Se o aviso se perder, a volta do cliente e a fila acham o pagamento. Estorno suspende sem apagar.

**Condições de venda.** O primeiro pagamento mensal é um só: publicação mais 1º mês, R$ 41,90. Não dá para pagar só os R$ 29,90 e deixar a hospedagem para depois, e a tela explica isso. Depois, cada mês custa R$ 12,00. O cliente pode trocar para o plano anual pagando só R$ 79,90. Nada é cobrado sozinho: sem pagar, há 7 dias de tolerância e depois o site é suspenso. Nenhum preço foi alterado.

## 5. Funcionalidades incompletas

- **Imagens:** a LKS não cria imagens com IA. Usa fotos do cliente, do banco Pexels ou ilustrações próprias.
- **Registro do domínio do cliente:** é manual, feito pela equipe. O site entra no ar antes, no endereço da LKS.
- **Contas falsas:** muitas delas podem gastar o orçamento diário da IA e parar o atendimento até o dia seguinte.
- **Conteúdo golpista:** não há filtro geral. A equipe suspende por denúncia.

## 6. Problemas encontrados

**O que impede a entrega hoje, na ordem de resolver**

1. Não há domínio para a LKS nem para os sites dos clientes.
2. A hospedagem dos clientes não existe na Cloudflare real.
3. As migrações 007, 008 e 009 não estão no banco. Sem a 007, a IA fica parada; sem a 008, o painel não abre.
4. Não há chave da IA, do Mercado Pago nem do Supabase no servidor.
5. O login está desligado, porque o endereço definitivo não foi escolhido.
6. A versão no ar não é a atual, e o plano da Vercel não permite venda.

**Falhas no código, encontradas agora**

| Problema | Efeito para o cliente |
|---|---|
| Uma falha de conexão ao tocar em "Publicar no ar" abria o Pix manual | Ele podia pagar e o site não ir ao ar sozinho |
| Quem gastava as 5 edições grátis era mandado ao formulário de contato | Saía do caminho de compra |
| "Não sei" virava uma resposta comum | Não recebia recomendação |
| As perguntas eram quase iguais para todo negócio | Parecia um modelo pronto |
| Algumas cores tinham nomes como "jantar à luz baixa" | Não dava para saber a cor |

## 7. Correções realizadas

- Sem resposta do servidor, a tela avisa que nada foi cobrado e não oferece outro pagamento.
- O Pix manual só aparece com a venda automática desligada, e agora avisa que a publicação não é na hora.
- Sem edições grátis, o cliente fica no construtor e recebe duas saídas: publicar ou pedir a mudança à IA.
- Quem responde "não sei" recebe uma recomendação, que segue para a criação do site.
- A IA foi orientada a perguntar o que é próprio do ramo, a não repetir o que já foi dito e a sugerir saídas para quem não tem logotipo, fotos ou textos. **O efeito dessas orientações só se prova com a IA real.**
- As cores têm nomes que dizem a cor.

## 8. Testes

Bateria completa, repetida depois da última correção:

| Motor | Suítes | Testes |
|---|---|---|
| Atual (Node) | 25 de 25 | 776 passaram, 0 falharam |
| Cloudflare simulada | 25 de 25 | 775 passaram, 0 falharam. O outro não se aplica: é o limite em memória, que lá não existe |

Entraram testes novos para a falha de conexão ao publicar, o fim das edições grátis e o "não sei". Na primeira tentativa, dois deles falharam por erro no próprio teste; corrigi o teste e repeti.

**Cinco negócios.** Academia, restaurante, loja de roupas, advocacia e portfólio de fotografia foram testados **sem a IA real**. Provado: o servidor reconhece os cinco e sugere cores próprias para cada um. O portfólio foi reconhecido pelo ramo de casamentos, não como "portfólio". **Não provado:** qualidade dos textos, das perguntas e dos layouts.

**Não executados:** IA, Mercado Pago, e-mail e fotos reais (faltam chaves); Cloudflare real (falta autorização); celular de verdade (só simulado).

### Promessa e entrega

| Promessa | Implementação | Comprovada na prática? | Falta |
|---|---|---|---|
| Criar o site conversando com a IA | Completa | Não, só com IA simulada | Chave e teste real |
| Personalizar | Completa | Localmente | Colocar no ar |
| Publicar em poucos minutos | Completa | Na Cloudflare simulada | Domínio, hospedagem e chaves |
| Pagar com segurança | Completa | Com Mercado Pago simulado | Conta, chaves e venda de teste |
| Domínio próprio no plano anual | Ligação automática, registro manual | Simulada | Cloudflare real. Não leva "poucos minutos" |

**É honesto anunciar "Crie seu site com inteligência artificial, personalize e publique em poucos minutos."? Hoje, não**, porque nenhuma das três partes funciona no ar. Passa a ser honesto depois de uma venda de teste real completa. O domínio próprio precisa ficar fora do "poucos minutos".

## 9. Serviços a contratar

| Serviço | Tipo | Custo |
|---|---|---|
| Domínio .com.br | Obrigatório | R$ 40 por ano |
| Cloudflare Workers pago | Obrigatório | US$ 5 por mês |
| Créditos da Anthropic | Obrigatório, variável | A partir de US$ 5 |
| Mercado Pago | Obrigatório, variável | Pix 0,99%; cartão de 3,98% a 4,99% por venda |
| Supabase, Cloudflare R2, Pexels, Formspree | Grátis no começo | R$ 0 |
| Resend | Grátis no começo. Necessário para o e-mail de confirmação de conta, a menos que você use outro serviço de envio | R$ 0 |
| Registro do domínio de cada cliente | Variável, só no plano anual | R$ 40 por ano, pago pela LKS |
| Supabase pago | Futuro, perto de 115 clientes | US$ 25 por mês |
| Vercel paga | Dispensável se a LKS for para a Cloudflare | Cerca de US$ 20 por mês |

## 10. Chaves a cadastrar

Sempre no servidor, nunca pelo chat. O passo a passo está em [CONFIGURAR.md](plataforma/CONFIGURAR.md).

- **Obrigatórias:** `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `LKS_PUBLIC_URL`, `LKS_HOSTING_URL`, `LKS_HOSTING_TOKEN`, `LKS_CRON_SECRET`, `LKS_SITES_DOMAIN`, `LKS_OWNER_EMAIL`.
- **Para fotos, e-mails e formulário:** `PEXELS_API_KEY`, `RESEND_API_KEY`, `LKS_EMAIL_FROM`, `FORMSPREE_FORM_ID`.
- **Para o domínio próprio dos clientes:** `LKS_CF_API_TOKEN`, `LKS_CF_ZONE_ID`.
- **No arquivo público `js/auth-config.js`:** o endereço e a chave pública do Supabase.

## 11. Migrações a aplicar

`007_controle_ia.sql`, `008_painel.sql` e `009_copias.sql`, nesta ordem e antes do código novo. Só acrescentam: não apagam tabelas nem linhas.

## 12. Custo inicial

**Cerca de R$ 99:** domínio R$ 40, primeiro mês da Cloudflare R$ 29 e créditos da IA R$ 29. Dólar a R$ 5,86, sem os impostos do cartão internacional.

## 13. Custo mensal

Projeção por hipótese, porque ainda não há clientes para medir:

| Clientes | 10 | 30 | 50 | 100 | 500 |
|---|---|---|---|---|---|
| Total por mês | R$ 36 | R$ 42 | R$ 48 | R$ 64 | R$ 382 |
| Por cliente | R$ 3,58 | R$ 1,40 | R$ 0,97 | R$ 0,64 | R$ 0,76 |

O fixo é cerca de R$ 33. **Dá para começar com pouco:** com R$ 70 por mês sobram uns R$ 37 para a IA. Fora da conta: taxas do Mercado Pago, impostos e o domínio de cada cliente. No plano anual, dos R$ 79,90 saem R$ 40 do registro. O detalhe está em [CUSTOS.md](plataforma/CUSTOS.md).

## 14. Riscos restantes

- A IA real pode errar mais, demorar mais ou custar mais que a estimativa.
- Quatro pontos só a Cloudflare real prova: um Worker chamar outro no mesmo domínio, certificado de domínio de cliente, pedido cancelado no meio e a distância até o banco.
- As cópias automáticas só rodam depois que o código estiver na `main`. O Supabase grátis não faz cópia.
- Enquanto as versões antigas estiverem no ar, quem visitar encontra uma IA que não responde.

## 15. Autorizações necessárias

Só a primeira foi dada. Na ordem:

1. ~~Aplicar 007, 008 e 009 no Supabase real.~~ Autorizado e feito.
2. Criar o armazenamento e publicar a hospedagem na Cloudflare, no plano grátis.
3. Publicar a LKS nova em um endereço de teste e fazer uma venda com cartão de teste.
4. Ligar as cópias de segurança.
5. Usar a chave da Anthropic para testar os cinco negócios, só quando restar apenas isso.
6. Contratar o Workers pago (US$ 5 por mês), antes de vender.
7. Colocar o código na `main` e trocar a versão no ar.
8. Fazer uma venda real de R$ 41,90 e estornar, como prova final.
9. Apagar o projeto repetido na Vercel (`lks-digital-studio`) e os 8 arquivos antigos listados em [RELATORIO-ENGENHARIA.md](RELATORIO-ENGENHARIA.md), parte K.
