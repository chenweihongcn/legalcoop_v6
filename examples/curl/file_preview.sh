#!/usr/bin/env bash
set -euo pipefail
BASE_URL="${BASE_URL:-http://localhost:8080}"
TENANT_TOKEN="${TENANT_TOKEN:-<TENANT_JWT>}"
FILE_ID="${FILE_ID:-FILE-001}"
curl -X GET "${BASE_URL}/api/tenant/files/${FILE_ID}/preview" -H "Authorization: Bearer ${TENANT_TOKEN}"
