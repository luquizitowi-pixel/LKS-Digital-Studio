# Conectar o domínio

Um comando liga `lksdigital.com.br` à Cloudflare. **Ele ainda não foi usado na conta real:** foi testado contra uma Cloudflare simulada, porque o domínio ainda não foi comprado.

## Ordem

| # | Quem | O quê | Custo |
|---|---|---|---|
| 1 | Proprietário | Comprar `lksdigital.com.br` no [registro.br](https://registro.br) | Taxa anual do registro.br |
| 2 | Proprietário | Criar o token da Cloudflare (abaixo) e salvar no formulário seguro | Grátis |
| 3 | Conector | Cadastrar o domínio, criar o DNS e os desvios | Grátis |
| 4 | Proprietário | No registro.br, **Alterar servidores DNS** e colar os dois nomes que o conector mostrar | Grátis |
| 5 | Proprietário | Ativar o R2 e o Workers Paid no painel da Cloudflare | R2 grátis até 10 GB; Workers Paid US$ 5 por mês |
| 6 | Conector | Publicar em `teste.lksdigital.com.br`, com chaves internas novas | Incluído |
| 7 | Proprietário | Preencher no painel as chaves que só ele tem (o conector lista os nomes) | |
| 8 | Conector | Conferir os endereços reais (`testar`) | |
| 9 | Conector | Ligar o `www`, **só com autorização** | Incluído |

## Token da Cloudflare

**My Profile > API Tokens > Create Token > Create Custom Token**, só para a conta da LKS:

- Conta: Account Settings (Read), Workers Scripts (Edit), Workers R2 Storage (Edit)
- Zona, em "All zones from an account": Zone (Edit), DNS (Edit), Workers Routes (Edit), SSL and Certificates (Edit), Single Redirect (Edit)

O token nunca vai para o chat nem para arquivos. Depois da ligação, ele pode ser apagado. A chave `LKS_CF_API_TOKEN`, que o site usa todo dia, é outra e só precisa de SSL and Certificates (Edit) nessa zona.

## Comandos

```
node scripts/conectar-dominio.js                 # só olha
node scripts/conectar-dominio.js teste --sim     # liga em teste.DOMINIO
node scripts/conectar-dominio.js testar          # confere os endereços reais
node scripts/conectar-dominio.js no-ar --sim     # liga o www
```

No ambiente de nuvem, use `NODE_USE_ENV_PROXY=1` antes do comando. Domínio e dados públicos do login ficam em `nuvem/ligar.json`.

## O que ele nunca faz

- Trocar ou apagar um registro de DNS ou desvio que não criou: avisa e deixa como está.
- Contratar plano: se faltar, para e explica.
- Mostrar uma chave, ou aceitar chave secreta no lugar da pública.
- Mudar o repositório: endereço e login entram só na cópia que vai para a Cloudflare. A Vercel e a prévia não mudam.

Pode ser repetido à vontade. As chaves internas que já funcionam não são trocadas.
