#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SUM_FILE="${ROOT_DIR}/artifacts/SHA256SUMS"
if [[ ! -f "${SUM_FILE}" ]]; then
  echo "Missing checksum file: ${SUM_FILE}" >&2
  exit 1
fi
(
  cd "${ROOT_DIR}"
  sha256sum -c "artifacts/SHA256SUMS"
)
export ROOT_DIR
PACKAGE_NAME="$(python - <<'PY'
import json, os, pathlib
root = pathlib.Path(os.environ['ROOT_DIR'])
meta = json.loads((root / 'project-metadata.json').read_text(encoding='utf-8'))
print(meta['packageName'])
PY
)"
ZIP_FILE="$(dirname "${ROOT_DIR}")/${PACKAGE_NAME}.zip"
ZIP_SUM_FILE="${ZIP_FILE}.sha256"
if [[ -f "${ZIP_FILE}" && -f "${ZIP_SUM_FILE}" ]]; then
  (
    cd "$(dirname "${ZIP_FILE}")"
    sha256sum -c "$(basename "${ZIP_SUM_FILE}")"
  )
fi
