#!/usr/bin/env bash
set -euo pipefail
BASE_URL="${BASE_URL:-http://localhost:8080}"
TENANT_TOKEN="${TENANT_TOKEN:-<TENANT_JWT>}"
CASE_ID="${CASE_ID:-CASE-DEMO-001}"
curl -X POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/graph/expand" -H "Authorization: Bearer ${TENANT_TOKEN}" -H "Content-Type: application/json" -d '{"nodeId":"SUB-001","depth":1,"filters":{"includeTypes":["SUBJECT","ASSET","EVENT","CLUE"],"onlyHighValue":false}}'
