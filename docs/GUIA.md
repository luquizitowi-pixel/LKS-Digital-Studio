# Guia de configuração e publicação

## 1. Rodar no celular (Termux)

```
pkg install -y nodejs unzip
termux-setup-storage
unzip -o ~/storage/downloads/LKS-Digital-Studio-novo.zip -d ~
cd ~/LKS-Digital-Studio-novo
bash COMECAR.sh
```

Abra `http://localhost:3000` no navegador. Extrair por cima mantém o seu `.env.local`.

## 2. Ligar a IA (Claude Haiku 5.5)

**Não compre agora:** a API é a última etapa. Veja [ANTES-DA-API.md](ANTES-DA-API.md).

1. Entre em platform.claude.com, crie a conta e compre crédito (mínimo de US$ 5). O crédito vale 1 ano e não é devolvido.
2. Em **API keys**, crie uma chave e copie.
3. No Termux: `nano ~/LKS-Digital-Studio-novo/.env.local` e escreva a chave depois de `ANTHROPIC_API_KEY=`.
4. Salve com Ctrl + O, Enter e saia com Ctrl + X. Rode `bash COMECAR.sh` de novo.
5. Para validar a IA e medir o custo: `node scripts/testar-ia.js`. Para ensaiar de graça: `node scripts/testar-ia.js --ensaio`.

A chave fica só no servidor. Nunca coloque em arquivos da pasta `js/`, em mensagens ou no GitHub. Deixe a recarga automática desligada: assim, o gasto nunca passa do crédito comprado.

## 3. Fotos e formulário

- `PEXELS_API_KEY`: chave gratuita em pexels.com/api.
- `FORMSPREE_FORM_ID`: a parte final do endereço do formulário criado em formspree.io.

## 4. Login de clientes (Supabase)

O código está pronto e desligado. Para ligar:

1. No Supabase, em **Authentication > URL Configuration**, coloque o endereço do site em Site URL e libere em Redirect URLs: `https://SEU-DOMINIO/?conta=senha` e `https://SEU-DOMINIO/?conta=confirmada`.
2. Em **Project Settings > API**, copie a Project URL e a chave pública (anon ou publishable) para `js/auth-config.js`. Nunca use a `service_role`.
3. Na hospedagem, cadastre as mesmas informações em `SUPABASE_URL` e `SUPABASE_ANON_KEY`.
4. Antes de abrir para clientes, corrija os avisos de segurança do banco descritos no relatório.

Para salvar projetos na conta, publicar e receber pagamentos pelo site, siga [Como ligar a plataforma](plataforma/CONFIGURAR.md).

## 5. O que o cliente muda sozinho em Personalizar

| Aba | O que tem |
|---|---|
| Estilo e Cores | 26 estilos prontos, paletas e cor própria |
| Detalhes | Letra, topo, botões, cantos, fundo, fotos, movimento, espaço, divisa entre as seções, posição dos títulos e tamanho das letras |
| Seções | Incluir, ordenar, ocultar e editar. Além das de sempre: Equipe, Vídeo e Como chegar |
| Fotos | Trocar cada foto. Elas vão sozinhas para o site publicado |
| Contato | WhatsApp, endereço, redes sociais e o aviso no topo |

Regras que valem sempre:

- **Equipe:** só com nomes que o cliente escreveu. A IA não inventa pessoas nem usa foto ilustrativa no lugar de alguém.
- **Vídeo:** só do YouTube. Nada do YouTube é carregado antes de o visitante tocar.
- **Como chegar:** a IA só inclui com rua e número. Sem endereço, a seção não aparece no site publicado.
- **Sites já criados não mudam.** As opções novas começam no visual que eles já tinham.

Para criar uma opção nova, inclua em `GROUPS` e em `OLD` (`js/site-projeto.js`), o desenho em `css/site.css` e o valor de cada estilo em `api/_lib/design.js`.

## 6. Publicar o site da LKS

1. Cadastre as variáveis na Vercel, em **Settings > Environment Variables**, incluindo `ALLOWED_ORIGINS` com o seu domínio e um `CHAT_SIGNING_SECRET` longo e aleatório.
2. Confira o endereço de teste que a Vercel cria para a branch.
3. Só então una a branch à `main`.
4. Rode `node scripts/set-domain.js https://SEU-DOMINIO` para ajustar busca e compartilhamento.

## 7. Publicar o site de um cliente à mão

Use este caminho enquanto a [publicação automática](plataforma/CONFIGURAR.md) não estiver ligada.

1. O pedido chega por e-mail com um código que começa com `LKS1:`.
2. Rode o projeto no seu aparelho, abra o estúdio, toque em **Colar código** e cole.
3. Coloque as fotos que o cliente enviar, em **Personalizar > Fotos**.
4. No menu de três pontos, toque em **Exportar site pronto (equipe LKS)**. Sai um `index.html` completo.
5. Confira o pagamento no seu banco e publique o arquivo na hospedagem.

A exportação só aparece quando o projeto roda em `localhost`.
