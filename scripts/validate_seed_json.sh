#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SEED_DIR="$ROOT_DIR/examples/seed-data"
for f in "$SEED_DIR"/*.json; do
  python - <<'PY2' "$f"
import json,sys
with open(sys.argv[1], 'r', encoding='utf-8') as fh:
    json.load(fh)
print(f"[OK] {sys.argv[1].split('/')[-1]}")
PY2
done
echo "Seed JSON validation passed."
