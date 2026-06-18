#!/usr/bin/env bash
set -euo pipefail

SKILL_SRC="$(cd "$(dirname "$0")/.." && pwd)/dist/openclaw/playaos"

if [ ! -d "$SKILL_SRC" ]; then
  echo "Error: dist not built. Run: pnpm export:openclaw" >&2
  exit 1
fi

echo "OpenClaw skill ready at: $SKILL_SRC"
echo "Install via your OpenClaw workspace skill directory,"
echo "or run: openclaw skills install \"$SKILL_SRC\""
