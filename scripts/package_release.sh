#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export ROOT_DIR
PACKAGE_NAME="$(python - <<'PY'
import json, os, pathlib
root = pathlib.Path(os.environ['ROOT_DIR'])
meta = json.loads((root / 'project-metadata.json').read_text(encoding='utf-8'))
print(meta['packageName'])
PY
)"
PARENT_DIR="$(dirname "${ROOT_DIR}")"
OUTPUT_ZIP="${PARENT_DIR}/${PACKAGE_NAME}.zip"
OUTPUT_SHA="${OUTPUT_ZIP}.sha256"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT
mkdir -p "${TMP_DIR}/${PACKAGE_NAME}"
rsync -a --exclude '*.zip' --exclude '*.sha256' --exclude 'artifacts/SHA256SUMS' "${ROOT_DIR}/" "${TMP_DIR}/${PACKAGE_NAME}/"
(
  cd "${TMP_DIR}/${PACKAGE_NAME}"
  find . -type f ! -path './artifacts/SHA256SUMS' -print0 | sort -z | xargs -0 sha256sum > artifacts/SHA256SUMS
)
(
  cd "${TMP_DIR}"
  zip -qr "${OUTPUT_ZIP}" "${PACKAGE_NAME}"
)
(
  cd "${PARENT_DIR}"
  sha256sum "$(basename "${OUTPUT_ZIP}")" > "$(basename "${OUTPUT_SHA}")"
)
echo "Created ${OUTPUT_ZIP}"
echo "Wrote ${OUTPUT_SHA}"
