# API da plataforma

Todas as rotas recebem `acao` e devolvem JSON. O login vai no cabeçalho `Authorization: Bearer <token do Supabase>`. Erros têm o formato `{"error":{"code","message"}}`.

| Rota | GET | POST |
|---|---|---|
| `/api/projetos` | `listar`, `abrir`, `versoes`, `versao`, `foto` | `salvar`, `foto`, `renomear`, `voltar`, `duplicar`, `excluir`, `recuperar` |
| `/api/publicacao` | `config` (sem login), `situacao`, `endereco`, `dominio` | `endereco`, `publicar`, `andamento`, `cancelar`, `despublicar`, `dominio`, `verificar_dominio`, `remover_dominio` |
| `/api/pagamentos` | `pedidos` | `criar`, `conferir`; com `?origem=mercadopago`, o aviso assinado |
| `/api/admin` | `resumo`, `projetos`, `clientes`, `projeto`, `pagamentos`, `publicacoes`, `dominios`, `eventos` | `suspender`, `reativar`, `despublicar`, `tentar_de_novo`, `conferir_pagamento` |
| `/api/processar` | | A fila. Só com `LKS_CRON_SECRET` |

## Regras comuns

- 401 sem login; 403 fora da equipe; 404 para projeto de outra conta (sem revelar que existe); 429 acima do limite; 503 quando falta configurar algo.
- Limites por conta, guardados no banco: 120 pedidos por minuto, além de limites próprios para pagamento, publicação e domínio.
- Salvar com uma versão antiga devolve 409, para não sobrescrever o que foi feito em outro aparelho.

## Fila (`/api/processar`)

Etapas: conferir pagamentos, vencimentos, sincronizar endereços, publicar, conferir domínios, medir consumo e limpar. Uma etapa com erro não impede as outras.
