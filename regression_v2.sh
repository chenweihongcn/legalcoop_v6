#!/bin/bash
HOST="http://127.0.0.1:3000"

# Login
RESP=$(curl -sf -X POST "$HOST/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"admin123"}')
TOKEN=$(echo "$RESP" | python3 -c 'import sys,json; print(json.load(sys.stdin)["accessToken"])')
echo "LOGIN: OK token=${TOKEN:0:20}..."

# Test each endpoint and show raw response length
for EP in \
  "cases" \
  "cases/CASE-MXYAU9XP/interest/claim-items" \
  "cases/CASE-MXYAU9XP/interest/rule-sets" \
  "cases/CASE-MXYAU9XP/interest/events" \
  "cases/CASE-MXYAU9XP/interest/payment-applications" \
  "cases/CASE-MXYAU9XP/interest/calc-runs" \
  "interest/rate-index"
do
  HTTP_CODE=$(curl -sf -o /tmp/ep_resp.json -w '%{http_code}' "$HOST/api/$EP" -H "Authorization: Bearer $TOKEN")
  SIZE=$(wc -c < /tmp/ep_resp.json)
  HEAD=$(head -c 80 /tmp/ep_resp.json)
  echo "GET $EP -> HTTP $HTTP_CODE, ${SIZE}B, preview: $HEAD"
done

# Write test
echo "--- WRITE TEST ---"
WRITE_CODE=$(curl -sf -o /tmp/write_resp.json -w '%{http_code}' -X POST "$HOST/api/cases/CASE-MXYAU9XP/interest/claim-items" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"label":"regression_test","principal":1000,"currency":"CNY","start_date":"2025-01-01"}')
echo "POST claim-items -> HTTP $WRITE_CODE"
cat /tmp/write_resp.json | python3 -c 'import sys,json; d=json.load(sys.stdin); print(f"created_by={d.get(\"created_by\",\"MISSING\")}")' 2>/dev/null || echo "WRITE_PARSE_FAIL: $(cat /tmp/write_resp.json)"

# DB check
echo "--- DB CHECK ---"
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT created_by FROM interest_claim_items WHERE label='regression_test' ORDER BY created_at DESC LIMIT 1;"

# Cleanup
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "DELETE FROM interest_claim_items WHERE label='regression_test';" 2>/dev/null

# ENV check
echo "--- ENV CHECK ---"
PID=$(pm2 pid legalcoop-api)
cat /proc/$PID/environ 2>/dev/null | tr '\0' '\n' | grep -E 'DB_NAME|DB_USER|DB_PASSWORD' || echo "ENV_NOT_READABLE"

echo "=== REGRESSION COMPLETE ==="
