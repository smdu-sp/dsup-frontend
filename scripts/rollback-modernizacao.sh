#!/usr/bin/env bash
# Rollback completo da modernização no servidor (banco + código).
#
#   1. Backup completo do banco (scripts/backup-db.sh), por segurança
#   2. Para a aplicação (pm2 stop)
#   3. Desfaz as migrations da modernização sem perder chamados
#      (scripts/rollback-modernizacao.mjs; salva o que só existe na versão
#      nova em backups/rollback-modernizacao_*.json)
#   4. Volta o código para a versão anterior (branch main), instala e compila
#   5. Sobe a aplicação de novo
#
# Uso: bash scripts/rollback-modernizacao.sh [arquivo_env] [--ref <branch-tag-ou-commit>] [--app <nome-pm2>] [--yes]
#   arquivo_env: padrão ".env"
#   --ref: versão do código para a qual voltar (padrão: main; a tag
#          pre-modernizacao marca a versão que estava em produção antes)
#   --app: nome do processo no pm2 (padrão: dsup)
#
# Ver docs/ROLLBACK.md.
#
# Tudo fica dentro de main(): o script troca de versão no meio (git checkout),
# e o bash lê o arquivo aos poucos. Dentro de uma função, ele já leu tudo antes
# de começar.
set -euo pipefail

MIGRATION_MODERNIZACAO="prisma/migrations/20261211120000_catalogo_servicos/migration.sql"

main() {
  local SCRIPT_DIR ENV_FILE REF APP FORCE resposta BACKUP_FILE
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  cd "$SCRIPT_DIR/.."

  ENV_FILE=".env"
  REF="main"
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

  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "ERRO: há arquivos versionados alterados no servidor (git status). Resolva antes do rollback." >&2
    exit 1
  fi

  git fetch --tags origin
  local ALVO="$REF"
  if git show-ref --verify --quiet "refs/remotes/origin/$REF"; then ALVO="origin/$REF"; fi
  if ! git rev-parse --verify --quiet "$ALVO^{commit}" >/dev/null; then
    echo "ERRO: versão '$REF' não encontrada no git." >&2
    exit 1
  fi
  if git cat-file -e "$ALVO:$MIGRATION_MODERNIZACAO" 2>/dev/null; then
    echo "ERRO: '$REF' já contém a modernização (tem as migrations novas); não é uma versão anterior." >&2
    echo "      Use --ref pre-modernizacao para voltar à versão que estava em produção antes." >&2
    exit 1
  fi

  # shellcheck disable=SC1090
  source "$SCRIPT_DIR/lib/load-env.sh" "$ENV_FILE"

  echo "==> Simulação (nada é alterado):"
  node "$SCRIPT_DIR/rollback-modernizacao.mjs"
  echo ""
  echo "O código vai voltar para: $REF ($(git log -1 --format='%h %s' "$ALVO"))"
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
    echo "ERRO no rollback. A aplicação '$APP' pode estar parada (pm2 status)." >&2
    echo "  - Rode o rollback de novo: cada etapa do banco confere o que já foi feito." >&2
    echo "    (se o código já voltou, o script não existe mais nesta versão: use" >&2
    echo "     git checkout modernizacao -- scripts/ e rode de novo)" >&2
    echo "  - Último recurso (perde o que foi gravado depois do backup):" >&2
    echo "      bash scripts/restore-db.sh '$BACKUP_FILE' '$ENV_FILE'" >&2
  }
  trap falhou ERR

  echo "==> [2/5] Parando a aplicação"
  pm2 stop "$APP"

  echo "==> [3/5] Desfazendo as migrations da modernização"
  node "$SCRIPT_DIR/rollback-modernizacao.mjs" --executar --confirmo

  echo "==> [4/5] Voltando o código para $REF"
  if [ "$ALVO" = "origin/$REF" ]; then
    git checkout "$REF"
    git merge --ff-only "origin/$REF"
  else
    git checkout --detach "$ALVO"
  fi
  npm ci
  npx prisma migrate status --schema=prisma/schema.prisma
  npm run build

  echo "==> [5/5] Subindo a aplicação"
  pm2 start "$APP"
  trap - ERR

  echo ""
  echo "Rollback concluído. O servidor está em $REF."
  echo "Backup completo do banco: $BACKUP_FILE"
}

main "$@"
