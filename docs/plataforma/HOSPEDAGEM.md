# Hospedagem

Um Worker (`hospedagem/worker.mjs`) e um bucket R2 atendem todos os sites. A instalação está em [CONFIGURAR.md](CONFIGURAR.md).

## Como os arquivos ficam

| Caminho no R2 | Conteúdo |
|---|---|
| `hosts/<endereço>.json` | Ponteiro: qual publicação esse endereço mostra e em que estado |
| `sites/<site>/…` | Arquivos e lista de cada publicação |
| `assets/<site>/<hash>.<ext>` | Fotos enviadas |
| `usage/<dia>/<site>/…` | Acessos e bytes medidos |

- `<site>` é um código aleatório, diferente do código do projeto.
- O nome dos arquivos é o hash do conteúdo. O R2 recusa se não bater.
- Ficam guardadas a publicação no ar e as recentes, para voltar rápido.

## Quem pode o quê

- **Visitante:** só GET e HEAD, no endereço do site, e só os arquivos daquele site.
- **LKS:** `/_lks/…`, só em `ADMIN_HOST` e com `ADMIN_TOKEN`.
- **Cliente:** não fala com a hospedagem.

O navegador do visitante recebe uma política fechada: sem scripts de fora, sem cookies e sem moldura em outros sites. A única janela de fora permitida é o tocador `youtube-nocookie.com`, e só depois que o visitante toca no vídeo.

## Estados de um endereço

| Estado | O visitante vê |
|---|---|
| `live` | O site |
| `suspended` | Aviso de indisponível (503) |
| `off` | "Site não encontrado" (404) |

Cada ordem leva um número crescente. A hospedagem ignora ordens com número menor, então uma tarefa atrasada não desfaz uma suspensão. Uma mudança pode levar cerca de 5 segundos para aparecer.
