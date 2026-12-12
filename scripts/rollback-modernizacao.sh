#!/usr/bin/env bash
# Rollback completo da modernização no servidor (banco + código).
#
#   1. Backup completo do banco (scripts/backup-db.sh), por segurança
#   2. Para a aplicação (pm2 stop)
#   3. Desfaz as migrations da modernização sem perder chamados
#      (scripts/rollback-modernizacao.mjs; salva o que só existe na versão
#      nova em backups/rollback-modernizacao_*.json)
#   4. Volta o código para a versão anterior (tag pre-modernizacao), instala e compila
#   5. Sobe a aplicação de novo
#
# Uso: bash scripts/rollback-modernizacao.sh [arquivo_env] [--ref <tag-ou-commit>] [--app <nome-pm2>] [--yes]
#   arquivo_env: padrão ".env"
#   --ref: versão do código para a qual voltar (padrão: pre-modernizacao)
#   --app: nome do processo no pm2 (padrão: dsup)
#
# Depois do rollback, reverta também o merge na main (git revert -m 1 <merge>)
# para o próximo push não implantar a modernização de novo. Ver docs/ROLLBACK.md.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/.."

ENV_FILE=".env"
REF="pre-modernizacao"
APP="dsup"
FORCE="${FORCE:-0}"
while [ $# -gt 0 ]; do
  case "$1" in
    --ref) REF="$2"; shift 2 ;;
    --app) APP="$2"; shift 2 ;;
    --yes) FORCE=1; shift ;;
    *) ENV_FILE="$1"; shift ;;
  esac
done

if ! git rev-parse --verify --quiet "$REF^{commit}" >/dev/null; then
  git fetch --tags origin || true
  if ! git rev-parse --verify --quiet "$REF^{commit}" >/dev/null; then
    echo "ERRO: versão '$REF' não encontrada no git (faltou o git fetch --tags?)." >&2
    exit 1
  fi
fi

# shellcheck disable=SC1090
source "$SCRIPT_DIR/lib/load-env.sh" "$ENV_FILE"

echo "==> Simulação (nada é alterado):"
node "$SCRIPT_DIR/rollback-modernizacao.mjs"
echo ""
echo "O código vai voltar para: $REF ($(git log -1 --format='%h %s' "$REF"))"
echo "A aplicação '$APP' fica fora do ar durante o processo (alguns minutos)."
if [ "$FORCE" != "1" ]; then
  read -r -p "Digite 'confirmo' para fazer o rollback: " resposta
  if [ "$resposta" != "confirmo" ]; then
    echo "Cancelado. Nenhuma alteração foi feita."
    exit 1
  fi
fi

echo "==> [1/5] Backup completo do banco"
BACKUP_FILE="$(bash "$SCRIPT_DIR/backup-db.sh" "$ENV_FILE" backups)"

falhou() {
  echo "" >&2
  echo "ERRO no rollback. A aplicação '$APP' pode estar parada." >&2
  echo "  - Rode este script de novo: cada etapa do banco confere o que já foi feito." >&2
  echo "  - Último recurso (perde o que foi gravado depois do backup):" >&2
  echo "      bash scripts/restore-db.sh '$BACKUP_FILE' '$ENV_FILE'" >&2
}
trap falhou ERR

echo "==> [2/5] Parando a aplicação"
pm2 stop "$APP"

echo "==> [3/5] Desfazendo as migrations da modernização"
node "$SCRIPT_DIR/rollback-modernizacao.mjs" --executar --confirmo

echo "==> [4/5] Voltando o código para $REF"
git checkout --detach "$REF"
npm ci
npx prisma migrate status --schema=prisma/schema.prisma
npm run build

echo "==> [5/5] Subindo a aplicação"
pm2 start "$APP"
trap - ERR

echo ""
echo "Rollback concluído. Backup completo do banco: $BACKUP_FILE"
echo "Falta: reverter o merge da modernização na main (git revert -m 1 <merge>) e dar push,"
echo "senão o próximo deploy implanta a versão nova de novo."
