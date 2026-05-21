#!/usr/bin/env bash
# ====================================================================
# LegalCoop Smoke Test — Round 7 hardened
# Tests health, API auth, cross-tenant 404, permission 403
# ====================================================================
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8080}"
TENANT_TOKEN="${TENANT_TOKEN:-}"
RESTRICTED_TOKEN="${RESTRICTED_TOKEN:-}"
OTHER_TOKEN="${OTHER_TOKEN:-}"
CASE_ID="${CASE_ID:-CASE-DEMO-001}"
PASS=0
FAIL=0

pass() { echo "[PASS] $1"; PASS=$((PASS+1)); }
fail() { echo "[FAIL] $1" >&2; FAIL=$((FAIL+1)); }

# check HTTP status code matches expected
check_status() {
  local method="$1" url="$2" expected="$3" token="$4" payload="${5:-}"
  local args=(-s -o /dev/null -w "%{http_code}")
  [ -n "$token" ] && args+=(-H "Authorization: Bearer ${token}")
  [ "$method" = "POST" ] && args+=(-X POST -H "Content-Type: application/json" -d "$payload")
  [ "$method" = "PATCH" ] && args+=(-X PATCH -H "Content-Type: application/json" -d "$payload")
  local actual
  actual=$(curl "${args[@]}" "${url}")
  if [ "$actual" = "$expected" ]; then
    pass "$method $url → $actual"
  else
    fail "$method $url → expected $expected, got $actual"
  fi
}

echo "=== Health Checks ==="
check_status GET "${BASE_URL}/actuator/health/readiness" "200" ""
check_status GET "${BASE_URL}/actuator/health/liveness" "200" ""

if [ -z "${TENANT_TOKEN}" ]; then
  echo "[WARN] TENANT_TOKEN empty; skipping API checks."
  echo "[PASS] Smoke test completed (health only). Pass=$PASS Fail=$FAIL"
  exit $FAIL
fi

echo ""
echo "=== Auth API (case_operator token) ==="
check_status GET "${BASE_URL}/api/tenant/cases" "200" "$TENANT_TOKEN"
check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}" "200" "$TENANT_TOKEN"
check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/overview" "200" "$TENANT_TOKEN"
check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/clues" "200" "$TENANT_TOKEN"
check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/graph?mode=penetration&depth=1" "200" "$TENANT_TOKEN"
check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/graph/expand" "200" "$TENANT_TOKEN" \
  '{"nodeId":"SUB-001","depth":1,"filters":{"includeTypes":["SUBJECT","ASSET","EVENT","CLUE"]}}'
check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/tracks" "200" "$TENANT_TOKEN"

# POST clue
check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/clues" "200" "$TENANT_TOKEN" \
  '{"clueType":"ACCOUNT","source":"MANUAL","summary":"smoke test clue"}'

echo ""
echo "=== Cross-Tenant 404 ==="
if [ -n "${OTHER_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}" "404" "$OTHER_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/graph?mode=penetration&depth=1" "404" "$OTHER_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/tracks" "404" "$OTHER_TOKEN"
else
  echo "[SKIP] OTHER_TOKEN empty; skipping cross-tenant checks."
fi

echo ""
echo "=== Permission 403 (restricted_viewer) ==="
if [ -n "${RESTRICTED_TOKEN}" ]; then
  # restricted_viewer CAN view cases and graph
  check_status GET "${BASE_URL}/api/tenant/cases" "200" "$RESTRICTED_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/graph?mode=penetration&depth=1" "200" "$RESTRICTED_TOKEN"
  # restricted_viewer CANNOT create clues (clue.create denied)
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/clues" "403" "$RESTRICTED_TOKEN" \
    '{"clueType":"ACCOUNT","source":"MANUAL","summary":"should fail"}'
  # restricted_viewer CANNOT expand graph (graph.expand denied)
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/graph/expand" "403" "$RESTRICTED_TOKEN" \
    '{"nodeId":"SUB-001","depth":1,"filters":{"includeTypes":["SUBJECT"]}}'
  # restricted_viewer CANNOT create tracks (track.create denied)
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/tracks" "403" "$RESTRICTED_TOKEN" \
    '{"type":"FIELD_VISIT","title":"should fail"}'
else
  echo "[SKIP] RESTRICTED_TOKEN empty; skipping 403 checks."
fi

echo ""
echo "=== File & Evidence API ==="
if [ -n "${TENANT_TOKEN}" ]; then
  check_status POST "${BASE_URL}/api/tenant/files/presign-upload" "200" "$TENANT_TOKEN" \
    '{"fileName":"smoke.pdf","contentType":"application/pdf","size":1024,"bizType":"EVIDENCE"}'
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/evidences" "200" "$TENANT_TOKEN"
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/evidences" "200" "$TENANT_TOKEN" \
    '{"title":"smoke evidence","evidenceType":"CONTRACT","fileId":"FILE-001","summary":"test"}'
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/evidences/EV-001" "200" "$TENANT_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/files/FILE-001/presign-download" "200" "$TENANT_TOKEN"
fi

if [ -n "${RESTRICTED_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/evidences" "200" "$RESTRICTED_TOKEN"
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/evidences" "403" "$RESTRICTED_TOKEN" \
    '{"title":"fail","evidenceType":"CONTRACT","fileId":"FILE-001","summary":"x"}'
fi

echo ""
echo "=== Document Center API ==="
if [ -n "${TENANT_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/documents" "200" "$TENANT_TOKEN"
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/documents" "200" "$TENANT_TOKEN" \
    '{"title":"smoke doc","documentType":"APPLICATION","summary":"smoke test"}'
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/documents/DOC-001" "200" "$TENANT_TOKEN"
  check_status PATCH "${BASE_URL}/api/tenant/cases/${CASE_ID}/documents/DOC-002/status" "200" "$TENANT_TOKEN" \
    '{"status":"REVIEWING"}'
fi

if [ -n "${RESTRICTED_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/documents" "200" "$RESTRICTED_TOKEN"
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/documents" "403" "$RESTRICTED_TOKEN" \
    '{"title":"fail","documentType":"OTHER","summary":"x"}'
fi

echo ""
echo "=== Timeline API ==="
if [ -n "${TENANT_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/timeline" "200" "$TENANT_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/timeline/AE-TL-001" "200" "$TENANT_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/timeline?type=CLUE_CREATED" "200" "$TENANT_TOKEN"
fi

if [ -n "${RESTRICTED_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/timeline" "200" "$RESTRICTED_TOKEN"
fi

echo ""
echo "=== Task & Alert API ==="
if [ -n "${TENANT_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/tasks" "200" "$TENANT_TOKEN"
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/tasks" "200" "$TENANT_TOKEN" \
    '{"title":"smoke task","taskType":"OTHER","priority":"LOW"}'
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/alerts" "200" "$TENANT_TOKEN"
fi

if [ -n "${RESTRICTED_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/tasks" "200" "$RESTRICTED_TOKEN"
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/tasks" "403" "$RESTRICTED_TOKEN" \
    '{"title":"nope","taskType":"OTHER"}'
fi

echo ""
echo "=== Audit Tab API ==="
if [ -n "${TENANT_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/audit-events" "200" "$TENANT_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/audit-events/AE-TL-001" "200" "$TENANT_TOKEN"
fi

if [ -n "${RESTRICTED_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/audit-events" "403" "$RESTRICTED_TOKEN"
fi

echo ""
echo "=== Fund API ==="
if [ -n "${TENANT_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/funds/summary" "200" "$TENANT_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/fund-transactions" "200" "$TENANT_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/fund-allocations" "200" "$TENANT_TOKEN"
fi

if [ -n "${RESTRICTED_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/funds/summary" "200" "$RESTRICTED_TOKEN"
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/fund-transactions" "403" "$RESTRICTED_TOKEN" \
    '{"type":"RECEIPT","amount":100,"currency":"CNY"}'
fi

echo ""
echo "=== Archive & Retrospective API ==="
if [ -n "${TENANT_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/archive-readiness" "200" "$TENANT_TOKEN"
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/retrospective" "200" "$TENANT_TOKEN"
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/retrospective" "200" "$TENANT_TOKEN" \
    '{"outcome":"test","lessonsLearned":"lessons","nextActions":"next"}'
fi

if [ -n "${RESTRICTED_TOKEN}" ]; then
  check_status GET "${BASE_URL}/api/tenant/cases/${CASE_ID}/archive-readiness" "200" "$RESTRICTED_TOKEN"
  check_status POST "${BASE_URL}/api/tenant/cases/${CASE_ID}/archive/finalize" "403" "$RESTRICTED_TOKEN" \
    '{"summary":"test","resultNote":"test"}'
fi

echo ""
echo "=== Summary: Pass=$PASS Fail=$FAIL ==="
[ $FAIL -eq 0 ] && echo "[PASS] Smoke test completed" || echo "[FAIL] Some tests failed"
exit $FAIL
