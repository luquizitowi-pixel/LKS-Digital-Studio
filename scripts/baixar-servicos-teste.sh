#!/usr/bin/env bash
# Baixa o login do Supabase (auth) e o PostgREST para os testes da plataforma. Só Linux x86_64; precisa do PostgreSQL instalado.
set -e
D="${LKS_SERVICOS:-$HOME/.cache/lks-servicos}"; mkdir -p "$D"; cd "$D"
[ -x postgrest ] || curl -fsSL https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz | tar xJ
[ -x auth/auth ] || { mkdir -p auth; curl -fsSL https://github.com/supabase/auth/releases/download/v2.170.0/auth-v2.170.0-x86.tar.gz | tar xz -C auth; }
echo "Serviços de teste em $D"
