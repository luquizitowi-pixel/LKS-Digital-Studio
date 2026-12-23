# API da plataforma

Todas as rotas recebem `acao` e devolvem JSON. O login vai no cabeçalho `Authorization: Bearer <token do Supabase>`. Erros têm o formato `{"error":{"code","message"}}`.

| Rota | GET | POST |
|---|---|---|
| `/api/projetos` | `listar`, `abrir`, `versoes`, `versao`, `foto`, `loja` | `salvar`, `foto`, `renomear`, `voltar`, `duplicar`, `excluir`, `recuperar`, `conta_nome`, `conta_encerrar`, `loja_salvar`, `produto_salvar`, `produto_excluir`, `produtos_trazer`, `pedido_situacao` |
| `/api/conta` | `ver`, `exportar` | `perfil`, `foto`, `preferencias`, `avisar`, `avisos_lidos`, `avisos_limpar`, `acesso_encerrar`, `contato_pedir`, `contato_confirmar`, `contato_tirar`, `duas_etapas` |
| `/api/publicacao` | `config` (sem login), `situacao`, `endereco`, `dominio`, `arquivos`; só para a hospedagem: `loja_vitrine`, `loja_pedido` | `endereco`, `publicar`, `andamento`, `cancelar`, `despublicar`, `dominio`, `verificar_dominio`, `remover_dominio`; só para a hospedagem: `loja_comprar` |
| `/api/pagamentos` | `pedidos` | `criar`, `conferir`, `renovar`, `parar_renovacao`, `cancelar_plano`, `pedir_devolucao`; com `?origem=mercadopago`, o aviso assinado |
| `/api/admin` | `eu`, `pronto`, `equipe`, `resumo`, `projetos`, `clientes`, `projeto`, `pagamentos`, `publicacoes`, `dominios`, `eventos`, `acessos`, `ia`, `precos`, `assinaturas`, `devolucoes` | `codigo_novo`, `codigo`, `acesso_encerrar`, `equipe_celular`, `ia_mudar`, `ia_liberar`, `precos_mudar`, `devolver`, `devolucao_recusar`, `parar_renovacao`, `equipe_mudar`, `email_teste`, `suspender`, `reativar`, `despublicar`, `tentar_de_novo`, `conferir_pagamento` |
| `/api/processar` | | A fila. Só com `LKS_CRON_SECRET` |

## Regras comuns

- 401 sem login; 403 fora da equipe; 404 para projeto de outra conta (sem revelar que existe); 429 acima do limite; 503 quando falta configurar algo.
- No painel, cada função (proprietário, equipe, suporte) tem a sua lista de ações em `api/admin.js`. Fora dela, 403 com `role_denied` e registro na auditoria.
- Limites por conta, guardados no banco: 120 pedidos por minuto, além de limites próprios para pagamento, publicação e domínio.
- Salvar com uma versão antiga devolve 409, para não sobrescrever o que foi feito em outro aparelho.

## Fila (`/api/processar`)

Etapas: conferir pagamentos, conferir renovações, vencimentos, sincronizar endereços, insistir nas publicações pagas que falharam, publicar, enviar avisos por e-mail, conferir domínios, medir consumo e limpar. Uma etapa com erro não impede as outras. Na Cloudflare, `?parte=` divide as etapas em 5 chamadas.

## Loja no site publicado

`GET /loja/vitrine`, `GET /loja/pedido?codigo=&chave=` e `POST /loja/pedido`, no endereço do próprio site. O Worker repassa com a chave interna e o código do site; direto na API, sem essa chave, a resposta é 404.
