#!/bin/bash
HOST="http://127.0.0.1:3000"
CASE_ID="CASE-MXYAU9XP"
PASS=0; FAIL=0

# Login
RESP=$(curl -s -X POST "$HOST/api/auth/login" -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123"}')
TOKEN=$(echo "$RESP" | python3 -c 'import sys,json; print(json.load(sys.stdin)["accessToken"])')
if [ -z "$TOKEN" ]; then echo "FATAL: login failed"; exit 1; fi
echo "LOGIN OK"
PASS=$((PASS+1))

check() {
  local name=$1 code=$2 body=$3
  if [ "$code" = "200" ]; then
    local cnt=$(echo "$body" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(len(d) if isinstance(d,list) else d.get("total",len(d)))' 2>/dev/null)
    echo "PASS: $name -> $code count=$cnt"; PASS=$((PASS+1))
  else echo "FAIL: $name -> $code"; FAIL=$((FAIL+1)); fi
}

# GET endpoints
for L_U in "cases|/api/tenant/cases" "claim-items|/api/tenant/cases/$CASE_ID/claim-items" "rule-sets|/api/tenant/cases/$CASE_ID/interest-rule-sets" "events|/api/tenant/cases/$CASE_ID/interest-events" "payment-apps|/api/tenant/cases/$CASE_ID/payment-applications" "calc-runs|/api/tenant/cases/$CASE_ID/interest-calc-runs" "rate-index|/api/platform/interest-rate-index"; do
  LABEL=$(echo "$L_U" | cut -d'|' -f1); URL=$(echo "$L_U" | cut -d'|' -f2)
  HTTP=$(curl -s -o /tmp/b.txt -w '%{http_code}' "$HOST$URL" -H "Authorization: Bearer $TOKEN")
  check "$LABEL" "$HTTP" "$(cat /tmp/b.txt)"
done

# --- AUDIT EVIDENCE: create claim item ---
echo "=== AUDIT EVIDENCE ==="
CI_CODE=$(curl -s -o /tmp/ci.json -w '%{http_code}' -X POST "$HOST/api/tenant/cases/$CASE_ID/claim-items" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"label":"audit_test_ci","amount":5000,"currency":"CNY","category":"PRINCIPAL","startDate":"2025-01-01"}')
CI_ID=$(python3 -c 'import json; d=json.load(open("/tmp/ci.json")); print(d.get("data",d).get("id","?"))' 2>/dev/null)
echo "1. CLAIM_ITEM_CREATE -> HTTP $CI_CODE, id=$CI_ID"
if [ "$CI_CODE" = "200" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); fi

# --- create event ---
EV_CODE=$(curl -s -o /tmp/ev.json -w '%{http_code}' -X POST "$HOST/api/tenant/cases/$CASE_ID/interest-events" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"eventType":"DUE_DATE","eventDate":"2025-06-01","description":"audit test due date"}')
EV_ID=$(python3 -c 'import json; d=json.load(open("/tmp/ev.json")); print(d.get("data",d).get("id","?"))' 2>/dev/null)
echo "2. INTEREST_EVENT_CREATE -> HTTP $EV_CODE, id=$EV_ID"
if [ "$EV_CODE" = "200" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); fi

# --- create payment application (manual) ---
PA_CODE=$(curl -s -o /tmp/pa.json -w '%{http_code}' -X POST "$HOST/api/tenant/cases/$CASE_ID/payment-applications" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"totalAmount":100,"effectiveDate":"2025-02-01","note":"audit test manual pay","appliedJson":[]}')
PA_ID=$(python3 -c 'import json; d=json.load(open("/tmp/pa.json")); print(d.get("data",d).get("id","?"))' 2>/dev/null)
echo "3. PAYMENT_APPLY_MANUAL -> HTTP $PA_CODE, id=$PA_ID"
if [ "$PA_CODE" = "200" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); fi

# --- create calc run (preview) ---
CR_CODE=$(curl -s -o /tmp/cr.json -w '%{http_code}' -X POST "$HOST/api/tenant/cases/$CASE_ID/interest-calc-runs" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"calcDate":"2025-07-01"}')
CR_ID=$(python3 -c 'import json; d=json.load(open("/tmp/cr.json")); print(d.get("data",d).get("id","?"))' 2>/dev/null)
echo "4. INTEREST_CALC_PREVIEW -> HTTP $CR_CODE, id=$CR_ID"
if [ "$CR_CODE" = "200" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); fi

# --- confirm calc run ---
CF_CODE=$(curl -s -o /tmp/cf.json -w '%{http_code}' -X PATCH "$HOST/api/tenant/cases/$CASE_ID/interest-calc-runs/$CR_ID/confirm" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json')
echo "5. INTEREST_CALC_CONFIRM -> HTTP $CF_CODE"
if [ "$CF_CODE" = "200" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); fi

# --- revoke payment ---
RV_CODE=$(curl -s -o /tmp/rv.json -w '%{http_code}' -X PATCH "$HOST/api/tenant/cases/$CASE_ID/payment-applications/$PA_ID/revoke" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json')
echo "6. PAYMENT_APPLY_REVOKE -> HTTP $RV_CODE"
if [ "$RV_CODE" = "200" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); fi

# --- DB: query audit_events for evidence ---
echo ""
echo "=== AUDIT DB EVIDENCE ==="
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "
  SELECT action_code, actor_user_id, actor_role_code, target_type, target_id, reason
  FROM tenant_app.audit_events
  WHERE action_code IN ('CLAIM_ITEM_CREATE','PAYMENT_APPLY_MANUAL','PAYMENT_APPLY_AUTO','INTEREST_CALC_CONFIRM','INTEREST_CALC_PREVIEW','INTEREST_EVENT_CREATE','PAYMENT_APPLY_REVOKE')
  ORDER BY created_at DESC LIMIT 10;
"

# --- Bundle scan ---
echo ""
echo "=== BUNDLE SCAN ==="
echo "DB_HOST localhost: $(grep -c 'DB_HOST || \"localhost\"' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs)"
echo "DB_PORT 5432: $(grep -c 'DB_PORT || \"5432\"' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs)"
echo "password legalcoop: $(grep -c 'password: \"legalcoop\"' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs)"
echo "database legalcoop: $(grep -c 'database: \"legalcoop\"' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs)"
echo "new per-req Pool: $(grep -c 'new pg3.default.Pool' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs)"

# --- Cleanup ---
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "DELETE FROM tenant_app.case_claim_items WHERE label='audit_test_ci';" 2>/dev/null
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "DELETE FROM tenant_app.case_interest_events WHERE description='audit test due date';" 2>/dev/null
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "DELETE FROM tenant_app.case_interest_calc_run_lines WHERE run_id='$CR_ID';" 2>/dev/null
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "DELETE FROM tenant_app.case_interest_calc_runs WHERE id='$CR_ID';" 2>/dev/null
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "DELETE FROM tenant_app.case_payment_applications WHERE id='$PA_ID';" 2>/dev/null

echo ""
echo "=== RESULT: PASS=$PASS FAIL=$FAIL ==="
