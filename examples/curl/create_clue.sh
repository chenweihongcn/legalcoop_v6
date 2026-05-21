#!/usr/bin/env bash
set -euo pipefail
BASE_URL="${BASE_URL:-http://localhost:8080}"
TENANT_TOKEN="${TENANT_TOKEN:-<TENANT_JWT>}"
curl -X POST "${BASE_URL}/api/tenant/investigation/clues" -H "Authorization: Bearer ${TENANT_TOKEN}" -H "Content-Type: application/json" -d '{"caseId":"CASE-DEMO-001","clueType":"BANK_ACCOUNT","source":"CLIENT_SUBMISSION","occurAt":"2026-03-09T12:00:00Z","score":"B","relatedSubjectId":"SUB-001","summary":"客户提供疑似银行账户","attachments":["FILE-001"]}'
