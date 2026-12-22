#!/data/data/com.termux/files/usr/bin/bash
# Instalador seguro - LKS Digital Studio (12 planos)
# Uso: bash INSTALAR-LKS-12-PLANOS.sh
set -u

ORIGEM="$(cd "$(dirname "$0")" && pwd)"
DESTINO="/storage/emulated/0/Download/LKS-Digital-Studio"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="$DESTINO/.backups/$STAMP"
PENDENTES="$DESTINO/.pendentes-$STAMP"
LOG="$DESTINO/.logs/instalacao-$STAMP.log"

log(){ echo "[$(date +%H:%M:%S)] $*"; }

echo "=== Instalador LKS Digital Studio - 12 planos ==="

# 1) Verificação de dependências
log "Verificando dependências..."
FALTAM=0
for cmd in bash cp mkdir date find; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "ERRO: falta '$cmd'"; FALTAM=1; }
done
command -v node >/dev/null 2>&1 && log "Node.js: $(node -v)" || log "AVISO: Node.js não instalado (pkg install nodejs)"
command -v git  >/dev/null 2>&1 || log "AVISO: git não instalado (pkg install git)"
[ "$FALTAM" -eq 1 ] && { echo "Instale as dependências e rode novamente."; exit 1; }

# 2) Pasta de destino
if [ ! -d "$DESTINO" ]; then
  mkdir -p "$DESTINO" || { echo "ERRO: sem acesso a $DESTINO. Rode: termux-setup-storage"; exit 1; }
  log "Pasta criada: $DESTINO"
fi
mkdir -p "$DESTINO/.logs" "$BACKUP"
exec > >(tee -a "$LOG") 2>&1

# 3) Backup automático do que já existe
log "Gerando backup em $BACKUP ..."
if [ -n "$(ls -A "$DESTINO" 2>/dev/null | grep -v '^\.')" ]; then
  find "$DESTINO" -mindepth 1 -maxdepth 1 ! -name '.*' -exec cp -a {} "$BACKUP"/ \;
  log "Backup concluído."
else
  log "Destino vazio: nada a copiar no backup."
fi

# 4) Copia o payload sem sobrescrever silenciosamente
log "Copiando arquivos do pacote..."
PAYLOAD="$ORIGEM/payload"
if [ -d "$PAYLOAD" ]; then
  ( cd "$PAYLOAD" && find . -type f ) | while read -r f; do
    rel="${f#./}"
    alvo="$DESTINO/$rel"
    mkdir -p "$(dirname "$alvo")"
    if [ -e "$alvo" ] && ! cmp -s "$PAYLOAD/$rel" "$alvo"; then
      mkdir -p "$PENDENTES/$(dirname "$rel")"
      cp "$PAYLOAD/$rel" "$PENDENTES/$rel"
      log "EXISTENTE (não sobrescrito): $rel -> $PENDENTES/$rel"
    elif [ ! -e "$alvo" ]; then
      cp "$PAYLOAD/$rel" "$alvo"
      log "Novo: $rel"
    fi
  done
else
  log "Pacote sem payload de código."
fi
cp -n "$ORIGEM/planos/STATUS.txt" "$DESTINO/STATUS-12-PLANOS.txt" 2>/dev/null || true

# 5) Verifica se existe código-fonte do projeto
if [ -f "$DESTINO/package.json" ] || [ -d "$DESTINO/src" ] || [ -d "$DESTINO/supabase" ]; then
  log "Código-fonte detectado. Rodando testes..."
  bash "$ORIGEM/scripts/testar.sh" "$DESTINO" && STATUS_TESTES=OK || STATUS_TESTES=FALHOU
else
  log "ATENÇÃO: código-fonte da LKS não encontrado em $DESTINO."
  log "Os planos 01 a 12 NÃO foram implementados nesta instalação."
  log "Coloque o projeto nessa pasta e rode o instalador novamente."
  STATUS_TESTES=NAO_EXECUTADO
fi

echo
log "Concluído. Testes: $STATUS_TESTES"
log "Backup: $BACKUP"
log "Log: $LOG"
[ "$STATUS_TESTES" = "FALHOU" ] && exit 1
exit 0
