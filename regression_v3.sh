#!/bin/bash
HOST="http://127.0.0.1:3000"
CASE_ID="CASE-MXYAU9XP"
PASS=0
FAIL=0

# Login
RESP=$(curl -s -X POST "$HOST/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"admin123"}')
TOKEN=$(echo "$RESP" | python3 -c 'import sys,json; print(json.load(sys.stdin)["accessToken"])')
if [ -z "$TOKEN" ]; then echo "FATAL: login failed"; exit 1; fi
echo "LOGIN OK token=${TOKEN:0:20}..."
PASS=$((PASS+1))

check() {
  local name=$1
  local code=$2
  local body=$3
  if [ "$code" = "200" ]; then
    local count=$(echo "$body" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(len(d) if isinstance(d,list) else d.get("total",len(d)))' 2>/dev/null)
    echo "PASS: $name -> HTTP $code, count=$count"
    PASS=$((PASS+1))
  else
    echo "FAIL: $name -> HTTP $code"
    FAIL=$((FAIL+1))
  fi
}

# GET endpoints
for EP_LABEL_URL in \
  "cases|/api/tenant/cases" \
  "claim-items|/api/tenant/cases/$CASE_ID/claim-items" \
  "rule-sets|/api/tenant/cases/$CASE_ID/interest-rule-sets" \
  "events|/api/tenant/cases/$CASE_ID/interest-events" \
  "payment-apps|/api/tenant/cases/$CASE_ID/payment-applications" \
  "calc-runs|/api/tenant/cases/$CASE_ID/interest-calc-runs" \
  "rate-index|/api/platform/interest-rate-index"
do
  LABEL=$(echo "$EP_LABEL_URL" | cut -d'|' -f1)
  URL=$(echo "$EP_LABEL_URL" | cut -d'|' -f2)
  BODY=$(curl -s -o /tmp/ep_body.txt -w '%{http_code}' "$HOST$URL" -H "Authorization: Bearer $TOKEN")
  HTTP_CODE=$BODY
  BODY_CONTENT=$(cat /tmp/ep_body.txt 2>/dev/null)
  check "$LABEL" "$HTTP_CODE" "$BODY_CONTENT"
done

# Write test - create claim-item
echo "--- WRITE TEST ---"
W_BODY=$(curl -s -o /tmp/w_body.txt -w '%{http_code}' -X POST "$HOST/api/tenant/cases/$CASE_ID/claim-items" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"label":"regression_test","amount":1000,"currency":"CNY","start_date":"2025-01-01","category":"principal"}')
W_CODE=$W_BODY
W_CONTENT=$(cat /tmp/w_body.txt 2>/dev/null)
CREATED_BY=$(echo "$W_CONTENT" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d.get("created_by","MISSING"))' 2>/dev/null)
echo "POST claim-item -> HTTP $W_CODE, created_by=$CREATED_BY"
if [ "$W_CODE" = "200" ] || [ "$W_CODE" = "201" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); fi

# DB check
echo "--- DB ACTOR CHECK ---"
DB_ACTOR=$(docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT created_by FROM tenant_app.case_claim_items WHERE label='regression_test' ORDER BY created_at DESC LIMIT 1;" 2>/dev/null | tr -d ' ')
echo "DB created_by='$DB_ACTOR'"
if [ -n "$DB_ACTOR" ] && [ "$DB_ACTOR" != "admin" ]; then echo "PASS: actor from JWT (not hardcoded)"; PASS=$((PASS+1)); else echo "FAIL: actor check"; FAIL=$((FAIL+1)); fi

# Cleanup
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "DELETE FROM tenant_app.case_claim_items WHERE label='regression_test';" 2>/dev/null

# ENV check
echo "--- ENV VARS ---"
PID=$(pm2 pid legalcoop-api)
cat /proc/$PID/environ 2>/dev/null | tr '\0' '\n' | grep -E 'DB_NAME|DB_USER|DB_PASSWORD' || echo "ENV not readable"

# Bundle scan
echo "--- BUNDLE SCAN ---"
echo "password hardcode: $(grep -c 'password: \"legalcoop\"' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs)"
echo "database hardcode: $(grep -c 'database: \"legalcoop\"' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs)"
echo "new Pool per-req: $(grep -c 'new pg3.default.Pool' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs)"
echo "p.end(): $(grep -c 'p\.end()' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs)"

echo ""
echo "=== RESULT: PASS=$PASS FAIL=$FAIL ==="
