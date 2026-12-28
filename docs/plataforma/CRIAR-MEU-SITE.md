# Criar meu site

Conversa em tela cheia que monta o site, mostra a prévia e aceita mudanças. Fica sempre no menu.

## Dois modos

| | Com IA | Modo guiado |
|---|---|---|
| Quando | O servidor tem `ANTHROPIC_API_KEY` | Não tem, ou a chave saiu |
| Como entende | Haiku 5.5 | Regras em `js/estudio/regras.js` |
| Custo | Pago, com limite no banco | Zero, roda no aparelho |
| O que a tela diz | Conversa normal | "Modo guiado", sem inteligência artificial |

O modo guiado entende ramo, nome, estilo, cores, páginas, seções, contatos, título e animações. O que não entende, ele diz que precisa da IA e não mexe no site.

## Estrutura por ramo

Cada ramo começa com seções, ordem e títulos próprios: `PLANS` em `js/estudio/regras.js` (modo guiado) e em `api/_lib/segments.js` (IA).

"Mais sofisticado", "mais moderno" e parecidos mudam só o acabamento (`FINISH`): letras, botões, cartões e espaços. Modelo, textos, fotos e seções ficam. "Mudar completamente o visual" ainda troca o modelo.

## Gráficos

Seção `chart`, em seis formatos: barras, colunas, linha, circular, números em destaque e antes e depois. Se o formato não servir para os números, o site usa um que serve (`chartForm`, em `js/site-projeto.js`).

- Só entram números que o cliente escreveu. O servidor descarta os que a IA inventar.
- Sem números, a prévia mostra um exemplo avisado, que não vai para o site publicado, e a revisão impede publicar assim.
- Site novo só ganha gráfico quando o cliente pede ou informa números.

## As três funções

- **Web:** entende o negócio e o público. Pesquisa na internet só com `LKS_PESQUISA_WEB=1`.
- **Criativa:** visual, cores, letras e estrutura.
- **Construtora:** páginas, seções e mudanças.

Não são três robôs. O coordenador (`api/_lib/equipe.js`) reúne as três em **uma chamada por mensagem**. O que cada uma decidiu fica numa ficha do projeto, que acompanha as próximas chamadas e aparece em "Equipe neste projeto".

## Pesquisa na internet

Vem desligada, e a IA é instruída a nunca dizer que pesquisou. Ligada: no máximo duas por mensagem, US$ 0,01 cada mais o texto lido, dentro dos limites do banco, com as fontes na tela. Nunca foi usada com o serviço real.

## Anexos

Imagens, arquivos de texto, câmera e voz. A permissão só é pedida no toque. A voz vira texto pelo navegador; sem suporte, a tela explica a alternativa.

Teste: `tests/criar_tela.py`.
