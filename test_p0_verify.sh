#!/bin/bash
set -e
API="http://127.0.0.1:3000"

echo "=== 1. Login ==="
LOGIN=$(curl -s -X POST "$API/api/auth/login" -H "Content-Type: application/json" -d '{"username":"admin","password":"admin123"}')
TOKEN=$(echo "$LOGIN" | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)
if [ -z "$TOKEN" ]; then echo "LOGIN FAILED: $LOGIN"; exit 1; fi
echo "Token OK"
AUTH="Authorization: Bearer $TOKEN"

echo ""
echo "=== 2. Create case with unified categories ==="
CASE_BODY='{"caseName":"P0验证-category统一+利率修正","clientName":"P0验证客户","caseType":"ENFORCEMENT","principalAmount":"550000","claimItems":[{"category":"PRINCIPAL","label":"借款本金","amountMode":"FIXED","amount":"500000","baseAmount":"","rateRefType":"","rateValue":"","startDate":"","dueDate":"","formulaDesc":"","formulaAmount":"","note":""},{"category":"GENERAL_INTEREST_FIXED","label":"判决确认一般利息","amountMode":"FIXED","amount":"30000","baseAmount":"","rateRefType":"","rateValue":"","startDate":"","dueDate":"","formulaDesc":"","formulaAmount":"","note":""},{"category":"GENERAL_INTEREST_FLOATING","label":"一般利息","amountMode":"RATE_CALC","amount":"","baseAmount":"500000","rateRefType":"LPR","rateValue":"3.85","startDate":"2026-01-01","dueDate":"2026-03-24","formulaDesc":"","formulaAmount":"","note":"按LPR计算"},{"category":"CASE_FEE","label":"诉讼费","amountMode":"FIXED","amount":"8750","baseAmount":"","rateRefType":"","rateValue":"","startDate":"","dueDate":"","formulaDesc":"","formulaAmount":"","note":""},{"category":"ANNOUNCEMENT_FEE","label":"公告费","amountMode":"FIXED","amount":"2000","baseAmount":"","rateRefType":"","rateValue":"","startDate":"","dueDate":"","formulaDesc":"","formulaAmount":"","note":""},{"category":"EXECUTION_FEE_ADVANCE","label":"执行垫付费","amountMode":"FIXED","amount":"3000","baseAmount":"","rateRefType":"","rateValue":"","startDate":"","dueDate":"","formulaDesc":"","formulaAmount":"","note":""},{"category":"PRESERVATION_FEE","label":"保全费","amountMode":"FIXED","amount":"5000","baseAmount":"","rateRefType":"","rateValue":"","startDate":"","dueDate":"","formulaDesc":"","formulaAmount":"","note":""},{"category":"OTHER_MONEY","label":"其他款项","amountMode":"FIXED","amount":"1500","baseAmount":"","rateRefType":"","rateValue":"","startDate":"","dueDate":"","formulaDesc":"","formulaAmount":"","note":""}]}'
CREATE=$(curl -s -X POST "$API/api/tenant/cases" -H "Content-Type: application/json" -H "$AUTH" -d "$CASE_BODY")
CASE_ID=$(echo "$CREATE" | grep -o '"caseId":"[^"]*"' | cut -d'"' -f4)
CASE_NO=$(echo "$CREATE" | grep -o '"caseNo":"[^"]*"' | cut -d'"' -f4)
echo "Created: $CASE_ID ($CASE_NO)"
if [ -z "$CASE_ID" ]; then echo "CASE CREATE FAILED: $CREATE"; exit 1; fi

echo ""
echo "=== 3. Verify claim items in DB ==="
ITEMS=$(curl -s "$API/api/tenant/cases/$CASE_ID/claim-items" -H "$AUTH")
echo "$ITEMS" | python3 -c "
import sys, json
data = json.load(sys.stdin)
items = data.get('data', data) if isinstance(data, dict) else data
print(f'Total claim items: {len(items)}')
print()
print('--- Category verification ---')
for it in items:
    cat = it.get('category','?')
    label = it.get('label','?')
    amt = it.get('amount', 0)
    mode = it.get('amountMode','?')
    base = it.get('baseAmount')
    rv = it.get('rateValue')
    print(f'  {cat:30s} | {label:15s} | amount={amt} | mode={mode} | base={base} | rate={rv}')
"

echo ""
echo "=== 4. Run interest calc preview ==="
PREVIEW=$(curl -s -X POST "$API/api/tenant/cases/$CASE_ID/interest-calc-runs" \
  -H "Content-Type: application/json" -H "$AUTH" \
  -d '{"calcDate":"2026-03-24"}')
echo "$PREVIEW" | python3 -c "
import sys, json
data = json.load(sys.stdin)
d = data.get('data', data) if isinstance(data, dict) else data
print('Preview result:')
print(f'  totalPrincipal     = {d.get(\"totalPrincipal\",\"?\")}')
print(f'  totalInterest      = {d.get(\"totalInterest\",\"?\")}')
print(f'  totalOverdue       = {d.get(\"totalOverdue\",\"?\")}')
print(f'  totalFees          = {d.get(\"totalFees\",\"?\")}')
print(f'  totalPaid          = {d.get(\"totalPaid\",\"?\")}')
print(f'  grandTotal         = {d.get(\"grandTotal\",\"?\")}')
run_id = d.get('id','?')
print(f'  runId              = {run_id}')
"

RUN_ID=$(echo "$PREVIEW" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)

echo ""
echo "=== 5. Verify calc_run_lines ==="
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "
SELECT category, label, base_amount, rate_applied, days, interest_amount, outstanding
FROM tenant_app.case_interest_calc_run_lines
WHERE run_id = '$RUN_ID'
ORDER BY sort_order;
"

echo ""
echo "=== 6. Fee bucket hit verification ==="
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "
SELECT category, label, base_amount
FROM tenant_app.case_interest_calc_run_lines
WHERE run_id = '$RUN_ID'
  AND category IN ('CASE_FEE','ANNOUNCEMENT_FEE','EXECUTION_FEE_ADVANCE','PRESERVATION_FEE','APPRAISAL_FEE','AUCTION_FEE','OTHER_MONEY')
ORDER BY sort_order;
"

echo ""
echo "=== 7. RATE interest verification ==="
echo "Expected: base=500000, rate=3.85% -> decimal 0.0385"
echo "  days from 2026-01-01 to 2026-03-24 = 82 days"
echo "  interest = 500000 * 0.0385 / 365 * 82 = 4326.03"
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "
SELECT category, base_amount, rate_applied, days, interest_amount, outstanding
FROM tenant_app.case_interest_calc_run_lines
WHERE run_id = '$RUN_ID'
  AND category = 'GENERAL_INTEREST_FLOATING';
"

echo ""
echo "=== 8. All claim_items raw DB ==="
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "
SELECT category, label, amount, amount_mode, base_amount, rate_value, start_date, due_date
FROM tenant_app.case_claim_items
WHERE case_id = '$CASE_ID'
ORDER BY sort_order;
"

echo ""
echo "=== DONE ==="
