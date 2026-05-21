#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SEED_DIR="$ROOT_DIR/examples/seed-data"
echo "[INFO] Loading example seed files from $SEED_DIR"
for f in "$SEED_DIR"/*.json; do
  echo "[LOAD] $(basename "$f")"
  python - <<'PY2' "$f"
import json,sys
with open(sys.argv[1], 'r', encoding='utf-8') as fh:
    json.load(fh)
print('[OK]', sys.argv[1])
PY2
done
echo "[DONE] Example seed files validated and ready for import."
