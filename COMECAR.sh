#!/data/data/com.termux/files/usr/bin/bash
# Abre o site da LKS no próprio celular. Uso: bash COMECAR.sh
# Não publica nada e não mexe em outras pastas.
set -e
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || pkg install -y nodejs
[ -f .env.local ] || cp .env.example .env.local
echo "Conferindo o código..."
node tests/api.test.js 2>/dev/null | tail -1
node tests/design.test.js | tail -1
set -a; . ./.env.local; set +a
[ -n "$ANTHROPIC_API_KEY" ] || echo "AVISO: sem ANTHROPIC_API_KEY no .env.local, a IA não cria sites."
[ -n "$PEXELS_API_KEY" ] || echo "AVISO: sem PEXELS_API_KEY no .env.local, os sites usam ilustrações no lugar das fotos."
echo "Abra no navegador: http://localhost:3000   (para parar: Ctrl + C)"
if [ -n "$LKS_HOSTING_TOKEN" ] && [ "$LKS_HOSTING_URL" = "http://127.0.0.1:8787" ]; then
  node scripts/hospedagem-local.mjs 8787 & HOSPEDAGEM=$!
  trap 'kill $HOSPEDAGEM 2>/dev/null' EXIT INT TERM
  echo "Sites publicados abrem em http://NOME.$LKS_SITES_DOMAIN:8787"
fi
node scripts/dev-server.js 3000
