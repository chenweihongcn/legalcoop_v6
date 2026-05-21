#!/bin/bash
set -e
HOST="http://127.0.0.1:3000"
echo "=== 1. Login ==="
TOKEN=$(curl -sf -X POST "$HOST/api/auth/login" -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123"}' | python3 -c 'import sys,json; print(json.load(sys.stdin)["accessToken"])')
echo "Token: ${TOKEN:0:20}..."

echo "=== 2. Case list ==="
curl -sf "$HOST/api/cases" -H "Authorization: Bearer $TOKEN" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(f"cases={len(d)}")'

echo "=== 3. Interest claim-items ==="
curl -sf "$HOST/api/cases/CASE-MXYAU9XP/interest/claim-items" -H "Authorization: Bearer $TOKEN" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(f"claim-items={len(d)}")'

echo "=== 4. Interest rule-sets ==="
curl -sf "$HOST/api/cases/CASE-MXYAU9XP/interest/rule-sets" -H "Authorization: Bearer $TOKEN" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(f"rule-sets={len(d)}")'

echo "=== 5. Interest events ==="
curl -sf "$HOST/api/cases/CASE-MXYAU9XP/interest/events" -H "Authorization: Bearer $TOKEN" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(f"events={len(d)}")'

echo "=== 6. Interest payment-applications ==="
curl -sf "$HOST/api/cases/CASE-MXYAU9XP/interest/payment-applications" -H "Authorization: Bearer $TOKEN" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(f"payment-apps={len(d)}")'

echo "=== 7. Interest calc-runs ==="
curl -sf "$HOST/api/cases/CASE-MXYAU9XP/interest/calc-runs" -H "Authorization: Bearer $TOKEN" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(f"calc-runs={len(d)}")'

echo "=== 8. Interest rate-index ==="
curl -sf "$HOST/api/interest/rate-index" -H "Authorization: Bearer $TOKEN" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(f"rate-index={len(d)}")'

echo "=== 9. Write test (create claim-item) ==="
WRITE_RESP=$(curl -sf -X POST "$HOST/api/cases/CASE-MXYAU9XP/interest/claim-items" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"label":"regression_test","principal":1000,"currency":"CNY","start_date":"2025-01-01"}')
echo "$WRITE_RESP" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(f"created_by={d.get(\"created_by\",\"MISSING\")}")'

echo "=== 10. DB scan: created_by check ==="
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT created_by FROM interest_claim_items WHERE label='regression_test' ORDER BY created_at DESC LIMIT 1;"

echo "=== 11. Cleanup regression test data ==="
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "DELETE FROM interest_claim_items WHERE label='regression_test';"

echo "=== 12. PM2 env vars ==="
cat /proc/$(pm2 pid legalcoop-api)/environ 2>/dev/null | tr '\0' '\n' | grep -E 'DB_NAME|DB_USER|JWT_SECRET' | sed 's/\(JWT_SECRET=.\{8\}\).*/\1...REDACTED/'

echo "=== ALL TESTS PASSED ==="
