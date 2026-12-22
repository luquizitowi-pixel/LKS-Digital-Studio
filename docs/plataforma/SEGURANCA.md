# Segurança

| Risco | Proteção | Teste |
|---|---|---|
| Um cliente mexer no site de outro | RLS, conferência do dono em cada função e resposta "não encontrado" | `banco`, `publicacao`, `pagamentos`, `dominios`, `seguranca` |
| Cliente virar equipe | Só o proprietário muda a equipe. O primeiro acesso exige o e-mail definido no servidor, confirmado, e fecha depois de usado. A API confere em cada pedido | `seguranca`, `equipe` |
| Pessoa da equipe fazer mais do que deve | Lista de ações por função no servidor; a recusa vai para a auditoria | `equipe` |
| Site de golpe pedindo senha ou cartão | Formulário com campo sensível não é publicado | `pagamentos` |
| Código malicioso no site publicado | O cliente envia dados, nunca HTML. O servidor monta a página e a política do navegador bloqueia scripts de fora | `montar`, `publicacao`, `hospedagem` |
| Arquivo disfarçado | Confere o conteúdo da imagem, não o nome. SVG e outros tipos são recusados. Nada é executado | `publicacao` |
| Aviso de pagamento falso | Assinatura, prazo e consulta ao Mercado Pago | `pagamentos` |
| Valor alterado | O preço vem do servidor e o pedido é imutável | `pagamentos` |
| Servidor abrir endereço interno (SSRF) | IPs internos bloqueados na hora da conexão, sem seguir redirecionamento | `dominios` |
| Pedido forjado por outro site (CSRF) | Login no cabeçalho, sem cookies | |
| Tomada de domínio | TXT exclusivo e conferência diária | `dominios` |
| Excesso de uso | Limites por conta no banco e trava de gasto da IA | `seguranca`, `banco` |
| Vazamento de segredo | Segredos só no servidor; registros sem token, e-mail ou conteúdo | `seguranca` |

## Riscos que continuam

- **`SUPABASE_SERVICE_ROLE_KEY`** dá acesso total ao banco. Se vazar, troque na hora.
- **Sessão no navegador.** O login fica no `localStorage`. A política do site impede scripts de fora, mas um aparelho infectado pode ler.
- **Conteúdo abusivo.** O bloqueio de formulários reconhece nomes comuns de campos sensíveis, mas não há filtro geral de golpes. A equipe precisa suspender quando receber denúncia.
- **Verificação em duas etapas** não existe para a equipe. Use senha forte e única.
- **Cópias de segurança** dependem do plano do Supabase.

## Se algo vazar

1. Troque a credencial no serviço de origem e na Vercel.
2. `LKS_HOSTING_TOKEN` e `LKS_CRON_SECRET` precisam mudar também no Worker.
3. Olhe **Eventos** no painel.
