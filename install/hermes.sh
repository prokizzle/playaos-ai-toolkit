#!/usr/bin/env bash
set -euo pipefail

SKILL_SRC="$(cd "$(dirname "$0")/.." && pwd)/dist/hermes/productivity/playaos"
SKILL_DST="${HOME}/.hermes/skills/productivity/playaos"

if [ ! -d "$SKILL_SRC" ]; then
  echo "Error: dist not built. Run: pnpm export:hermes" >&2
  exit 1
fi

# Clean the destination first so a renamed/removed source file leaves no stale copy.
rm -rf "$SKILL_DST"
mkdir -p "$SKILL_DST"
cp -r "$SKILL_SRC/." "$SKILL_DST/"
echo "PlayaOS skill installed to $SKILL_DST"
echo "Run: hermes skills list | grep playaos"
