#!/usr/bin/env bash
# Implanta (ou atualiza) uma versão no servidor, à mão, a partir de uma branch
# ou tag do GitHub. Serve enquanto o deploy automático (CI) não está ativo.
#
#   1. Busca a versão no GitHub e confere que não há alteração local
#   2. Para a aplicação (pm2 stop)
#   3. Troca o código, instala dependências (npm ci)
#   4. Backup + migrations + verificações (scripts/deploy-migrate.sh)
#   5. Compila e sobe a aplicação
#
# Uso: bash scripts/implantar.sh [ref] [arquivo_env] [--app <nome-pm2>] [--yes]
#   ref: branch ou tag (padrão: modernizacao)
#   arquivo_env: padrão ".env"
#   --app: nome do processo no pm2 (padrão: dsup)
#
# Primeira vez (o servidor ainda está numa versão sem este script):
#   git fetch origin && git checkout modernizacao && bash scripts/implantar.sh
#
# Se der errado depois das migrations, ver docs/ROLLBACK.md.
#
# Tudo fica dentro de main(): o script troca de versão no meio (git checkout),
# e o bash lê o arquivo aos poucos. Dentro de uma função, ele já leu tudo antes
# de começar.
set -euo pipefail

main() {
  local SCRIPT_DIR REF ENV_FILE APP FORCE ALVO resposta
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  cd "$SCRIPT_DIR/.."

  REF=""
  ENV_FILE=".env"
  APP="dsup"
  FORCE="${FORCE:-0}"
  while [ $# -gt 0 ]; do
    case "$1" in
      --app) APP="$2"; shift 2 ;;
      --yes) FORCE=1; shift ;;
      *) if [ -z "$REF" ]; then REF="$1"; else ENV_FILE="$1"; fi; shift ;;
    esac
  done
  REF="${REF:-modernizacao}"

  if [ ! -f "$ENV_FILE" ]; then
    echo "ERRO: arquivo de ambiente '$ENV_FILE' não encontrado." >&2
    exit 1
  fi
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "ERRO: há arquivos versionados alterados no servidor (git status). Resolva antes de implantar." >&2
    exit 1
  fi

  echo "==> [1/5] Buscando '$REF' no GitHub"
  git fetch --tags origin
  ALVO="$REF"
  if git show-ref --verify --quiet "refs/remotes/origin/$REF"; then ALVO="origin/$REF"; fi
  if ! git rev-parse --verify --quiet "$ALVO^{commit}" >/dev/null; then
    echo "ERRO: '$REF' não encontrada no GitHub." >&2
    exit 1
  fi

  echo ""
  echo "Versão atual: $(git log -1 --format='%h %s')"
  echo "Nova versão:  $(git log -1 --format='%h %s' "$ALVO")"
  echo "Migrations pendentes serão aplicadas (com backup antes)."
  echo "A aplicação '$APP' fica fora do ar durante o processo (alguns minutos)."
  if [ "$FORCE" != "1" ]; then
    read -r -p "Digite 'confirmo' para implantar: " resposta
    if [ "$resposta" != "confirmo" ]; then
      echo "Cancelado. Nenhuma alteração foi feita."
      exit 1
    fi
  fi

  falhou() {
    echo "" >&2
    echo "ERRO na implantação. A aplicação '$APP' pode estar parada (pm2 status)." >&2
    echo "  - Se as migrations já rodaram e for preciso voltar: bash scripts/rollback-modernizacao.sh" >&2
    echo "  - O caminho do backup do banco está nas mensagens acima (backups/*.sql.gz)." >&2
  }
  trap falhou ERR

  echo "==> [2/5] Parando a aplicação"
  pm2 stop "$APP"

  echo "==> [3/5] Trocando o código e instalando dependências"
  if [ "$ALVO" = "origin/$REF" ]; then
    git checkout "$REF"
    git merge --ff-only "origin/$REF"
  else
    git checkout --detach "$ALVO"
  fi
  npm ci

  echo "==> [4/5] Backup, migrations e verificações"
  bash "$SCRIPT_DIR/deploy-migrate.sh" "$ENV_FILE"

  echo "==> [5/5] Compilando e subindo a aplicação"
  npm run build
  pm2 start "$APP"
  trap - ERR

  echo ""
  echo "Implantação concluída: $(git log -1 --format='%h %s')"
}

main "$@"
