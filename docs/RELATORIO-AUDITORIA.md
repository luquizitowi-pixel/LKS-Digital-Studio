# Relatório: auditorias, novidades, testes e custos

Dezembro de 2026, branch `claude/jolly-babbage-cwgk3e`. A `main`, a produção da Vercel e o banco do Supabase não foram alterados.

## 1. Primeira auditoria: o que foi encontrado

| Área | Problema | Situação |
|---|---|---|
| Autenticação | O login nunca funcionou: `js/auth-config.js` está vazio | Código completo; falta configurar |
| Autenticação | Sem tela de senha nova; erros em inglês | Corrigido |
| Conta | Painel com "Sem dados" e "Aguarda integração" | Mostra dados reais do aparelho |
| Edição | Contato errado não podia ser corrigido na prévia | Corrigido |
| Edição | Fotos e textos trocavam de lugar ao reordenar | Corrigido |
| Edição | A IA só recriava o site inteiro; havia uma só versão anterior | A IA altera o site; 8 versões e desfazer |
| Exportação | O HTML exportado saía sem o visual, e a equipe não tinha como publicar | Corrigido |
| Fotos | A foto escolhida não ficava gravada no projeto | Corrigido |
| IA | Sem nova tentativa, sem limite de gasto e sem registro de tokens | Corrigido |
| IA | Falta de crédito aparecia como erro comum | Corrigido |
| Navegação | Endereço com `#` malformado quebrava a página | Corrigido |
| Desempenho | Biblioteca de login (233 KB) baixada por todos | Só com login configurado |
| Abuso | O limite por IP vale por servidor, não para o site todo | Limitação da hospedagem; ver item 9 |
| Documentação | README desatualizado; arquivos antigos na raiz | README refeito; os antigos foram mantidos |

## 2. Novas funcionalidades

- **Design:** 26 estilos prontos por segmento, 60 paletas, cores livres com contraste automático e 12 grupos de detalhes (letras, abertura, menu, botões, cartões, cantos, fundos, espaço, imagens, animação e outros).
- **Conteúdo:** 12 tipos de seção, incluindo etapas, preços, depoimentos e formulário; reordenar, ocultar, duplicar e excluir; até 6 páginas; logotipo, botão principal, WhatsApp fixo e frase do rodapé.
- **IA:** muda o site pronto pela conversa. Não inventa preço, contato nem depoimento.
- **Experiência:** desfazer e refazer, versões com miniatura, sugestões do que falta, tempo de espera com Cancelar, prévia em celular, tablet, computador e tela cheia.
- **Projetos:** duplicar, renomear, baixar, abrir, backup e código que chega à equipe junto com o pedido.
- **Publicação:** título e descrição para o Google, ícone da aba e exportação do site em um único arquivo.

## 3. Defeitos corrigidos durante os testes

1. Números internos do site contavam como preço informado, e a IA podia incluir um preço inventado.
2. Se o cliente reordenasse seções enquanto a IA trabalhava, a mudança cairia na seção errada.
3. O código enviado à equipe perdia os espaços vazios da galeria.
4. Com logotipo, não havia como corrigir o nome do site.
5. O rodapé do site criado sumia por conflito com o da LKS.
6. "Sair da conta" aparecia para visitantes.
7. Barra da prévia, linha de etapas e lista de contato desalinhadas no celular.
8. Botão pouco legível na paleta preto e branco.

## 4. Segunda auditoria

Refeita com ferramentas diferentes da primeira.

| Verificação | Resultado |
|---|---|
| Acessibilidade automática (axe, WCAG 2.2 AA) nas telas públicas, na conta, no estúdio e no painel, em 320, 390, 820 e 1280 px | 1 defeito (ordem dos títulos), corrigido; repetida em 320 e 1280 px com 0 |
| Rolagem lateral nas mesmas larguras | Nenhuma |
| Os 26 estilos com site completo, em 390 e 1180 px | Nenhum texto cortado |
| Arquivo de projeto malicioso, na prévia e no site exportado | Vira só texto |
| Tamanho dos pedidos | O contato não tinha limite e a edição recusava sites longos; corrigidos, também no servidor local |
| Dependências (`npm audit`) | 0 vulnerabilidades |
| Chaves no código | Nenhuma |
| Peso da primeira visita | 41 arquivos, cerca de 624 KB comprimidos |
| Supabase (só leitura) | 3 tabelas vazias, com RLS ligada; avisos abaixo |

Avisos do Supabase, não corrigidos porque exigem alterar o banco:

- `handle_new_user()` pode ser chamada por qualquer pessoa pela API. Retire a permissão `EXECUTE` de `anon`, `authenticated` e `public`.
- `set_profile_updated_at` está sem `search_path` fixo.

## 5. Resultados dos testes

| Suíte | Resultado |
|---|---|
| API | 97 de 97 |
| Autenticação | 13 de 13 |
| Identidade visual e formato do projeto | 21 de 21 |
| Site no navegador | 91 de 91 |
| Construtor no navegador | 61 de 61 |
| Personalizar, versões e exportação | 60 de 60 |
| Conteúdo da publicação e estrutura | Aprovado |

Nesses testes, a IA, o Pexels e o Formspree são **simulados**.

### Não testado

| Item | Motivo |
|---|---|
| Qualidade e custo da IA real | Não há chave |
| Fotos reais do Pexels e e-mail real do Formspree | Não há chaves |
| Cadastro, login e troca de senha reais | Supabase não configurado no site |
| Pagamento de um Pix real | Exige dinheiro; o código gerado foi validado |
| Voz e câmera em um celular físico; Safari e Firefox | Só havia o Chromium |
| Abrir o endereço de teste da Vercel | Bloqueado na rede do ambiente; a Vercel informa que ficou pronto |

## 6. Custos da IA (Claude Haiku 5.5)

Preço usado: US$ 0,10 por milhão de tokens de entrada e US$ 0,50 por milhão de saída. O raciocínio do modelo conta como saída.

- **Calculado:** pior caso, com a resposta batendo no limite do código. Entrada: cerca de 3 letras por token.
- **Estimado:** uso comum, por hipótese sobre o tamanho das respostas.
- **Medido:** nenhum. Rode `node scripts/testar-ia.js` com a sua chave.

| Ação | Estimado (US$) | Máximo calculado (US$) |
|---|---|---|
| Mensagem na conversa | 0,0005 | 0,0015 |
| Perguntas | 0,0005 | 0,0016 |
| Criar o site | 0,003 | 0,0063 (0,0126 se precisar tentar de novo) |
| Mudar o site | 0,001 | 0,0037 |
| Projeto com 9 mensagens e 3 mudanças | 0,012 | 0,039 |

Com US$ 5 (cerca de R$ 28), a estimativa é de 400 projetos, e o pior caso calculado é de 125. Mandar fotos e PDFs aumenta o custo.

Proteções: limite diário de US$ 1 por servidor (`LKS_AI_DAILY_USD`), limite de pedidos por visitante e crédito pré-pago. Chamadas interrompidas por demora podem ser cobradas pela Anthropic sem entrar na conta do limite diário.

## 7. Instalação, chave da IA e publicação

Passo a passo em [GUIA.md](GUIA.md).

## 8. O que precisa de credenciais

`ANTHROPIC_API_KEY`, `PEXELS_API_KEY`, `FORMSPREE_FORM_ID`, configuração do Supabase, `ALLOWED_ORIGINS` e `CHAT_SIGNING_SECRET`.

## 9. Pendências

Dependem de banco, serviço externo ou custo, e não foram simuladas:

- Sites salvos na nuvem e painel do cliente. As tabelas existem, mas nada as usa.
- Confirmação automática do Pix e publicação automática. Hoje a equipe confere e publica.
- Registro de domínio automático.
- Avisos por e-mail ou celular.
- Limite de uso rígido para o site inteiro, com o firewall da Vercel ou um banco.
- As 5 edições de texto grátis são contadas no aparelho; quem limpar os dados do navegador recomeça.
- Arquivos antigos na raiz (`LEIA-ME.txt`, `STATUS-12-PLANOS.txt`, `INSTALAR-LKS-12-PLANOS.sh` e outros) continuam até você autorizar a retirada.
