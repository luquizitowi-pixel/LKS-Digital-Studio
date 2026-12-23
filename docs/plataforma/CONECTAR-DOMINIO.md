# Conectar o domínio

Um comando liga `lksdigital.com.br` à Cloudflare. O domínio foi comprado e a zona grátis já existe na Cloudflare real, já ativa: o registro.br aponta para ela. **O conector ainda não foi usado na conta real:** foi testado contra uma Cloudflare simulada.

**Servidores para colar no registro.br:** `eleanor.ns.cloudflare.com` e `johnathan.ns.cloudflare.com`.

## Ordem

| # | Quem | O quê | Custo |
|---|---|---|---|
| 1 | Proprietário | Comprar `lksdigital.com.br` no [registro.br](https://registro.br) | Feito |
| 2 | Proprietário | Criar o token da Cloudflare (abaixo) e salvar no formulário seguro | Grátis |
| 3 | Conector | Cadastrar o domínio, criar o DNS e os desvios | Grátis |
| 4 | Proprietário | No registro.br, **Alterar servidores DNS** e colar os dois nomes acima | Feito: domínio ativo desde 23/12/2026 |
| 5 | Conector e assistente | Criar o banco grátis dos sites (D1) e um projeto do Supabase só para o teste | Grátis |
| 6 | Conector | Publicar em `teste.lksdigital.com.br`, com chaves internas novas | Grátis |
| 7 | Proprietário | Preencher no painel as chaves que só ele tem (o conector lista os nomes) | |
| 8 | Conector | Conferir os endereços reais (`testar`) | |
| 9 | Conector | Ligar o `www`, **só com autorização** | Grátis |

## O teste é separado de tudo

| | Teste | No ar |
|---|---|---|
| Site da LKS | `teste` | `www` e o endereço sem www |
| Sites de clientes | só `site-teste-1` e `site-teste-2` | qualquer nome (`*`) |
| Workers | `lks-app-teste`, `lks-sites-teste` | `lks-app`, `lks-sites` |
| Arquivos dos sites (D1) | `lks-sites-teste` | `lks-sites` |
| Contas e projetos (Supabase) | projeto próprio, em `"teste"` no `nuvem/ligar.json` | projeto real |

O registro `*` responderia também pelo `www`, por isso não existe no teste. O conector para se o teste apontar para o banco real. No painel do teste, a conferência "Endereços dos sites" acusa falha: ela sorteia um nome, e só os dois acima existem.

## Token da Cloudflare

**My Profile > API Tokens > Create Token > Create Custom Token**, só para a conta da LKS:

- Conta: Account Settings (Read), Workers Scripts (Edit), D1 (Edit)
- Zona, em "All zones from an account": Zone (Edit), DNS (Edit), Workers Routes (Edit), Single Redirect (Edit)

Para ligar só o teste, a parte da zona pode ficar restrita a `lksdigital.com.br`, com Zone em Read.

O token nunca vai para o chat nem para arquivos. Depois da ligação, ele pode ser apagado. A chave `LKS_CF_API_TOKEN`, que o site usa todo dia, é outra: Zone (Edit), DNS (Edit) e Workers Routes (Edit), em todas as zonas da conta, porque cada domínio de cliente vira uma zona.

## Comandos

```
node scripts/conectar-dominio.js                 # só olha
node scripts/conectar-dominio.js teste --sim     # liga em teste.DOMINIO
node scripts/conectar-dominio.js testar          # confere os endereços reais
node scripts/conectar-dominio.js no-ar --sim     # liga o www e os sites dos clientes
```

No ambiente de nuvem, use `NODE_USE_ENV_PROXY=1` antes do comando. Domínio e dados públicos do login ficam em `nuvem/ligar.json`.

## O que ele nunca faz

- Trocar ou apagar um registro de DNS ou desvio que não criou: avisa e deixa como está.
- Contratar plano ou usar algo que peça cartão.
- Mostrar uma chave, ou aceitar chave secreta no lugar da pública.
- Mudar o repositório: endereço e login entram só na cópia que vai para a Cloudflare. A Vercel e a prévia não mudam.

Pode ser repetido à vontade. As chaves internas que já funcionam não são trocadas.
