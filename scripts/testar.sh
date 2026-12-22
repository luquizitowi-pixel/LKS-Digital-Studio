#!/data/data/com.termux/files/usr/bin/bash
P="${1:-.}"; falhas=0
ok(){ echo "  OK   $*"; }; no(){ echo "  FALHA $*"; falhas=$((falhas+1)); }
echo "Testes de estrutura em: $P"
[ -f "$P/package.json" ] && ok "package.json" || no "package.json ausente"
# Procura só chaves reais atribuídas a variáveis (valor longo), ignora comentários e docs
if grep -rIn --exclude-dir=node_modules --exclude-dir=.backups --exclude-dir=docs --exclude=testar.sh -E "(SUPABASE_SERVICE_ROLE_KEY|service_role_key|sk_live_)[A-Za-z0-9_]*\s*[:=]\s*['\"][A-Za-z0-9._-]{20,}['\"]" "$P" >/dev/null 2>&1; then
  no "possível chave real atribuída no código"
else
  ok "nenhuma chave real atribuída no código"
fi
if [ -f "$P/package.json" ] && command -v node >/dev/null 2>&1; then
  node -e "JSON.parse(require('fs').readFileSync('$P/package.json','utf8'))" && ok "package.json válido" || no "package.json inválido"
fi
echo "Resultado: $([ $falhas -eq 0 ] && echo APROVADO || echo "$falhas falha(s)")"
exit $falhas
