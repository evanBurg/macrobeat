#!/usr/bin/env bash
# Run on your PC: copies the party (database, data folder, .env, YouTube cookies) to the Pi.
# Usage: pnpm pi:migrate <user@pi-host> [--yes]     (PI_REPO overrides the repo folder on the Pi, default ~/macrobeat)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
HOST=""; YES=0
for a in "$@"; do
  case "$a" in
    --yes | -y) YES=1 ;;
    *) HOST="$a" ;;
  esac
done
[[ -n "$HOST" ]] || { echo "Usage: pnpm pi:migrate <user@pi-host> [--yes]"; exit 1; }
PI_REPO="${PI_REPO:-macrobeat}"
ENV_FILE="$REPO_DIR/.env"

env_get() { grep -E "^$1=" "$ENV_FILE" 2> /dev/null | tail -n 1 | cut -d= -f2- | tr -d '"\r' || true; }

DATA_DIR="$(env_get DATA_DIR)"
DATA_DIR="${DATA_DIR:-$REPO_DIR/data}"
[[ "$DATA_DIR" = /* ]] || DATA_DIR="$REPO_DIR/$DATA_DIR"
DB_FILE="$DATA_DIR/macrobeat.db"
[[ -f "$DB_FILE" ]] || { echo "No database at $DB_FILE, nothing to move."; exit 1; }
[[ -f "$ENV_FILE" ]] || { echo "No .env in $REPO_DIR."; exit 1; }

COOKIES="$(env_get YTDLP_COOKIES)"
COOKIES="${COOKIES:-$HOME/.config/macrobeat/youtube-cookies.txt}"
COOKIES="${COOKIES/#\~/$HOME}"

echo "This copies your party to $HOST (folder ~/$PI_REPO)."
echo "Stop the Macrobeat server on this PC first, so nothing new gets saved after the copy."
if [[ "$YES" != 1 ]]; then
  read -r -p "Is the PC server stopped? [y/N] " answer
  [[ "$answer" =~ ^[Yy] ]] || { echo "Okay, stop it and run this again."; exit 1; }
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Taking a clean snapshot of the database..."
SNAP="$TMP/macrobeat.db" SRC="$DB_FILE" node -e '
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(process.env.SRC);
db.exec(`VACUUM INTO \x27${process.env.SNAP.replace(/\x27/g, "\x27\x27")}\x27`);
db.close();
'

echo "Checking the Pi..."
ssh "$HOST" "test -d '$PI_REPO' || { echo 'No ~/$PI_REPO on the Pi yet. Clone the repo there first.'; exit 1; }"
PI_HOME="$(ssh "$HOST" 'printf %s "$HOME"')"

if ssh "$HOST" 'systemctl is-active --quiet macrobeat'; then
  echo "The Pi's Macrobeat is running. It has to stop while its data is replaced."
  if [[ "$YES" != 1 ]]; then
    read -r -p "Stop it now? [y/N] " answer
    [[ "$answer" =~ ^[Yy] ]] || { echo "Nothing copied."; exit 1; }
  fi
  ssh -t "$HOST" 'sudo systemctl stop macrobeat'
fi

echo "Copying the data folder..."
ssh "$HOST" "mkdir -p '$PI_REPO/data'"
rsync -a --exclude='/cache/' --exclude='/logs/' --exclude='/backups/' --exclude='/bin/' --exclude='/macrobeat.db*' "$DATA_DIR/" "$HOST:$PI_REPO/data/"
ssh "$HOST" "rm -f '$PI_REPO/data/macrobeat.db-wal' '$PI_REPO/data/macrobeat.db-shm'"
rsync -a "$TMP/macrobeat.db" "$HOST:$PI_REPO/data/macrobeat.db"

echo "Copying .env..."
rsync -a --chmod=F600 "$ENV_FILE" "$HOST:$PI_REPO/.env"

if [[ -f "$COOKIES" ]]; then
  echo "Copying the YouTube cookies..."
  PI_COOKIES="$PI_HOME/.config/macrobeat/youtube-cookies.txt"
  ssh "$HOST" "mkdir -p '$PI_HOME/.config/macrobeat'"
  rsync -a --chmod=F600 "$COOKIES" "$HOST:$PI_COOKIES"
  ssh "$HOST" "cd '$PI_REPO' && umask 077 && { grep -v '^YTDLP_COOKIES=' .env > .env.tmp || true; printf 'YTDLP_COOKIES=%s\n' '$PI_COOKIES' >> .env.tmp; cat .env.tmp > .env; rm -f .env.tmp; chmod 600 .env; }"
else
  echo "No YouTube cookies file at $COOKIES, skipping (only needed if downloads ask you to sign in)."
fi

echo ""
echo "Done. On the Pi, start it again with:  sudo systemctl restart macrobeat"
echo "Check your .env for PC-only values (like YTDLP_PATH, PUBLIC_URL or MDNS_HOST) before you do."
