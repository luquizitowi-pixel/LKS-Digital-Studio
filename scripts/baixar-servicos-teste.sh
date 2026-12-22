#!/usr/bin/env bash
# Baixa os serviços de verdade usados nos testes da plataforma: login do Supabase (auth), PostgREST e, no Ubuntu 24.04, o PostgreSQL 17
# com a trava "safeupdate", como no Supabase. Só Linux x86_64. Sem o PostgreSQL 17, os testes usam o que estiver instalado.
set -e
D="${LKS_SERVICOS:-$HOME/.cache/lks-servicos}"; P="${LKS_PG17:-/opt/lks-pg17}"; mkdir -p "$D"
AUTH=2.200.0; REST=14.1; PG=17.12-1.pgdg24.04+1
if [ "$(cat "$D/versoes" 2>/dev/null)" != "$AUTH $REST" ]; then
  rm -rf "$D/auth" "$D/postgrest"; mkdir -p "$D/auth"
  curl -fsSL "https://github.com/PostgREST/postgrest/releases/download/v$REST/postgrest-v$REST-linux-static-x86-64.tar.xz" | tar xJ -C "$D"
  curl -fsSL "https://github.com/supabase/auth/releases/download/v$AUTH/auth-v$AUTH-x86.tar.gz" | tar xz -C "$D/auth"
  echo "$AUTH $REST" > "$D/versoes"
fi
if grep -q 'VERSION_ID="24.04"' /etc/os-release && [ ! -x "$P/usr/lib/postgresql/17/bin/postgres" ]; then
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; SITE=https://apt.postgresql.org/pub/repos/apt/pool/main/p
  while read -r sum file; do
    curl -fsSL -o "$T/x.deb" "$SITE/$file"; echo "$sum  $T/x.deb" | sha256sum -c --quiet -; dpkg -x "$T/x.deb" "$P"
  done <<LISTA
b514c145a5bab6a984ffb9c457f590fce79d574a68e7b8672c6511030f803428 postgresql-17/postgresql-17_${PG}_amd64.deb
f34a296d8374df264afcb54cf2b171afe9bfad3b9971ea60a091db86ff6c8ded postgresql-17/postgresql-client-17_${PG}_amd64.deb
60831e6e27c955c5d05070e59b521c4c131d30be3bd19d5402086c976cd89e80 postgresql-17/postgresql-server-dev-17_${PG}_amd64.deb
c982d16d81c3dacba5b85797af37c5e6b34a73e20ddbbf41a61098276db53a3d postgresql-18/libpq5_18.7-1.pgdg24.04+2_amd64.deb
LISTA
  curl -fsSL -o "$T/safeupdate.c" https://raw.githubusercontent.com/eradman/pg-safeupdate/37dbc9c4acf5e2504adf2b218e9c6b41751022f3/safeupdate.c
  echo "1351fc18b9a1e2dcc72185d349c178244458b5d9eb30007609c3d599b38aeb38  $T/safeupdate.c" | sha256sum -c --quiet -
  gcc -shared -fPIC -O2 -I"$P/usr/include/postgresql/17/server" -o "$P/usr/lib/postgresql/17/lib/safeupdate.so" "$T/safeupdate.c"
fi
echo "Serviços de teste em $D e $P"
