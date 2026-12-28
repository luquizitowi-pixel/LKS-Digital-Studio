# Hospedagem

Um Worker (`hospedagem/worker.mjs`) e um banco D1 atendem todos os sites, no plano grátis e sem cartão. O banco funciona como uma pasta de arquivos; quem um dia quiser R2 só liga um balde em `BUCKET`. A instalação está em [CONFIGURAR.md](CONFIGURAR.md).

## Como os arquivos ficam

| Caminho | Conteúdo |
|---|---|
| `hosts/<endereço>.json` | Ponteiro: qual publicação esse endereço mostra e em que estado |
| `sites/<site>/…` | Arquivos e lista de cada publicação |
| `assets/<site>/<hash>.<ext>` | Fotos enviadas |
| `usage/<dia>/<site>/…` | Acessos e bytes medidos |

- `<site>` é um código aleatório, diferente do código do projeto.
- O nome dos arquivos é o hash do conteúdo. A gravação é recusada se não bater.
- Ficam guardadas a publicação no ar e as recentes, para voltar rápido.

## Quem pode o quê

- **Visitante:** só GET e HEAD, no endereço do site, e só os arquivos daquele site. A exceção é `/loja/…` ([LOJA.md](LOJA.md)), que o Worker repassa à LKS dizendo de qual site veio.
- **LKS:** `/_lks/…`, só em `ADMIN_HOST` e com `ADMIN_TOKEN`.
- **Cliente:** não fala com a hospedagem.

O navegador do visitante recebe uma política fechada: sem scripts de fora, sem cookies e sem moldura em outros sites. A única janela de fora permitida é o tocador `youtube-nocookie.com`, e só depois que o visitante toca no vídeo.

## Limites do plano grátis

| Limite | O que acontece ao chegar nele |
|---|---|
| 100 mil acessos por dia, na conta toda | Os sites param até o dia virar em Londres (21 h em Brasília). Não vira cobrança |
| 500 MB no banco | A LKS recusa arquivos novos a partir de 450 MB. Os sites no ar continuam |
| 50 consultas ao banco por pedido | Publicações vão em lotes que cabem nesse número |
| 10 milésimos de segundo de processamento | Uso comum medido e dentro do limite. **A publicação ainda não foi medida:** veja [ANTES-DA-API.md](../ANTES-DA-API.md) |

O painel mostra quanto de cada um já foi usado e avisa a partir de 80%.

## Estados de um endereço

| Estado | O visitante vê |
|---|---|
| `live` | O site |
| `suspended` | Aviso de indisponível (503) |
| `off` | "Site não encontrado" (404) |

Cada ordem leva um número crescente. A hospedagem ignora ordens com número menor, então uma tarefa atrasada não desfaz uma suspensão. Uma mudança pode levar cerca de 5 segundos para aparecer.
