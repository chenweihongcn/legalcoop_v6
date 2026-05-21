#!/bin/bash
set -e
API="http://127.0.0.1:3000"

echo "=== 1. Login ==="
LOGIN=$(curl -s -X POST "$API/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}')
TOKEN=$(echo "$LOGIN" | grep -o '"accessToken":"[^"]*"' | head -1 | cut -d'"' -f4)
if [ -z "$TOKEN" ]; then
  TOKEN=$(echo "$LOGIN" | grep -o '"token":"[^"]*"' | head -1 | cut -d'"' -f4)
fi
if [ -z "$TOKEN" ]; then echo "LOGIN FAILED"; echo "$LOGIN"; exit 1; fi
echo "LOGIN OK: ${TOKEN:0:20}..."

AUTH="Authorization: Bearer $TOKEN"

echo ""
echo "=== 2. Create case with claimItems ==="
CREATE_BODY='{
  "caseName": "claim-items-alignment-test",
  "clientName": "Test Client",
  "stageCode": "INTAKE",
  "riskLevel": "MEDIUM",
  "caseType": "exec_full",
  "principalAmount": "550000",
  "status": "ACTIVE",
  "intakeSnapshot": "{}",
  "claimItems": [
    { "category": "PRINCIPAL", "label": "借款本金", "amountMode": "FIXED", "amount": "500000", "note": "主合同借款本金" },
    { "category": "CONFIRMED_INTEREST", "label": "判决确认一般利息", "amountMode": "FIXED", "amount": "30000", "note": "判决确认截至2025-12-31" },
    { "category": "RATE_INTEREST", "label": "一般利息", "amountMode": "RATE_CALC", "baseAmount": "500000", "rateRefType": "LPR", "rateValue": "3.85", "startDate": "2026-01-01", "dueDate": "2026-03-24", "note": "按LPR计算" },
    { "category": "LITIGATION_FEE", "label": "诉讼费", "amountMode": "FIXED", "amount": "8750", "note": "" },
    { "category": "PRESERVATION_FEE", "label": "保全费", "amountMode": "FIXED", "amount": "5000", "note": "" },
    { "category": "OTHER", "label": "其他款项-鉴定费", "amountMode": "FORMULA", "formulaDesc": "按实际发生计算的鉴定费", "formulaAmount": "6250", "note": "暂记金额" }
  ],
  "subjects": [
    { "type": "client", "name": "Test Client" },
    { "type": "applicant", "name": "Test Applicant" },
    { "type": "respondent", "name": "Test Respondent" }
  ]
}'

CREATE_RESP=$(curl -s -X POST "$API/api/tenant/cases" \
  -H "Content-Type: application/json" \
  -H "$AUTH" \
  -d "$CREATE_BODY")
echo "CREATE RESPONSE:"
echo "$CREATE_RESP" | python3 -m json.tool 2>/dev/null || echo "$CREATE_RESP"
CASE_ID=$(echo "$CREATE_RESP" | grep -o '"caseId":"[^"]*"' | head -1 | cut -d'"' -f4)
if [ -z "$CASE_ID" ]; then
  CASE_ID=$(echo "$CREATE_RESP" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
fi
echo ""
echo "CASE_ID: $CASE_ID"

echo ""
echo "=== 3. GET claim-items for this case ==="
CLAIM_ITEMS=$(curl -s "$API/api/tenant/cases/$CASE_ID/claim-items" -H "$AUTH")
echo "CLAIM ITEMS:"
echo "$CLAIM_ITEMS" | python3 -m json.tool 2>/dev/null || echo "$CLAIM_ITEMS"

echo ""
echo "=== 4. DB Evidence: claim items in case_claim_items ==="
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \
  "SELECT id, category, label, amount, amount_mode, base_amount, rate_ref_type, rate_value, start_date, due_date, note, sort_order
   FROM tenant_app.case_claim_items
   WHERE case_id='$CASE_ID'
   ORDER BY sort_order;"

echo ""
echo "=== 5. Audit events for this case ==="
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \
  "SELECT action_code, target_type, target_id, actor_user_id
   FROM tenant_app.audit_events
   WHERE action_code='CLAIM_ITEM_CREATE'
   ORDER BY created_at DESC LIMIT 10;"

echo ""
echo "=== 6. Existing endpoints regression ==="
for EP in cases cases/$CASE_ID claim-items interest-rule-sets interest-events payment-applications interest-calc-runs; do
  HTTP=$(curl -s -o /dev/null -w "%{http_code}" "$API/api/tenant/cases/$CASE_ID/$EP" -H "$AUTH" 2>/dev/null || curl -s -o /dev/null -w "%{http_code}" "$API/api/tenant/$EP" -H "$AUTH" 2>/dev/null)
  echo "  $EP -> HTTP $HTTP"
done

echo ""
echo "=== DONE ==="
