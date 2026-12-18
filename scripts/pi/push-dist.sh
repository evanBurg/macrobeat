#!/usr/bin/env bash
# Run on your PC: builds the client into a temp folder and copies it to the Pi's dist/. Never touches this repo's own dist/.
# Usage: pnpm pi:push-dist <user@pi-host>     (PI_REPO overrides the repo folder on the Pi, default ~/macrobeat)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
HOST="${1:-}"
[[ -n "$HOST" ]] || { echo "Usage: pnpm pi:push-dist <user@pi-host>"; exit 1; }
PI_REPO="${PI_REPO:-macrobeat}"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cd "$REPO_DIR"
pnpm exec vite build --outDir "$TMP/dist" --emptyOutDir
ssh "$HOST" "mkdir -p '$PI_REPO/dist'"
rsync -a --delete "$TMP/dist/" "$HOST:$PI_REPO/dist/"
echo "Done. Phones just need a refresh. The server doesn't need a restart for client changes."
