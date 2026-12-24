# Testes da plataforma

Rodam com **Postgres, login do Supabase e PostgREST de verdade**, e com o motor da Cloudflare (Miniflare). São **simulados**: Mercado Pago (inclusive renovação e devolução), API de domínios da Cloudflare, Resend, Pexels e IA.

Só em Linux x86_64 com PostgreSQL. No Termux, `bash COMECAR.sh` roda os testes que funcionam no celular.

```
bash scripts/baixar-servicos-teste.sh
(cd hospedagem && npm install)
node tests/tudo.js                       # todas as suítes
LKS_MOTOR=cloudflare node tests/tudo.js  # todas, com a API no motor da Cloudflare
```

Uma por vez:

```
node tests/plataforma/banco.test.js
node tests/plataforma/publicacao.test.js
node tests/plataforma/pagamentos.test.js
node tests/plataforma/dominios.test.js
node tests/plataforma/seguranca.test.js
node tests/plataforma/equipe.test.js
node tests/plataforma/hospedagem.test.mjs
python3 tests/plataforma/montar.test.py
python3 tests/plataforma/projetos_tela.py
python3 tests/plataforma/publicar_tela.py
python3 tests/plataforma/admin_tela.py
```

Os últimos quatro usam `pip install playwright`.

| Teste | O que prova |
|---|---|
| `banco` | Regras de acesso, limites, versões e auditoria |
| `publicacao` | Fila, falhas, retomada, fotos e endereço |
| `pagamentos` | Ensaio antes de cobrar, pedido, assinatura, duplicidade, estorno e vencimento |
| `conta`, `minha_conta_tela`, `email_tela` | Área Minha conta: perfil, foto, preferências, avisos, aparelhos, duas etapas, conectar e desconectar (login real, GitHub simulado), troca de e-mail, separação entre contas e falhas |
| `comercial`, `comercial_tela` | Preços pelo painel, renovação automática, cancelamento, devolução, arquivos do site e fim da conta |
| `modelos`, `modelos_tela` | Catálogo, publicação com qualquer modelo sem cobrança a mais e as fotos do modelo no site publicado |
| `movimento` | Animações do site da LKS: entradas, demonstração da página inicial, pausa e opção de menos movimento |
| `aparencia` | Minha conta sem login: cores (preto e cinza, branco e cinza, sistema), tamanho do texto, animação, abertura, nome, rascunho; contraste do tema claro em todas as abas |
| `criar_tela` | Criar meu site: modo guiado em dez tipos de site, mudanças, versões, anexos, câmera, interromper, ficha da equipe (IA e câmera simuladas) |
| `equipe_tela` | IAs da LKS: Web, Criativa e Construtora montando o rascunho; modo vitrine, com a IA desligada, e a volta automática quando ela é ligada |
| `conectar` | O conector do domínio contra uma Cloudflare simulada; os pacotes são montados pela ferramenta oficial, sem publicar |
| `avancado_tela` | Modo avançado: ver e mudar o código, recusas, desfazer e as 20 versões |
| `dominios` | Posse, certificado, tomada, abandono, SSRF e consumo |
| `seguranca` | Varre todas as tabelas, funções e ações do painel; custos e segredos |
| `equipe` | Funções da equipe, avisos por e-mail e a conferência Pronto para vender, com defeitos provocados em cada item |
| `loja` | Pix conferido com o manual do Banco Central, preço do servidor, estoque com 12 compras ao mesmo tempo, repetição, isolamento entre lojas, avisos e expiração |
| `loja_tela` | O lojista monta a loja e um visitante sem conta compra pelo celular, com queda de internet no meio. **Nenhum dinheiro circula** |
| `ia` | Limites, orçamento, pedidos simultâneos, cabeçalhos trocados e banco fora do ar |
| `painel` | Código do celular, sessões, bloqueio por tentativas e recusa em cada ação |
| `backup` | Cópia, cifra, falhas e restauração idêntica em um banco vazio |
| `nuvem` | O pacote que iria para a Cloudflare, ligado no motor dela |
| `hospedagem` | O Worker |
| `montar` | O HTML do servidor é igual ao da prévia |
| `*_tela` | Cada parte pelo navegador |
| `jornada` | O caminho inteiro de um cliente novo, em ordem, com o e-mail de confirmação |
| `ensaio_ia` | O roteiro que vai validar a IA real, com respostas simuladas e sem gastar |
