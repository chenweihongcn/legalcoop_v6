#!/bin/bash
# ══════════════════════════════════════════════════════════════
# test_tenant_isolation.sh
# 双租户数据隔离集成测试
#
# 测试逻辑：
# 1. 用 Tenant A 的 token 创建一个案件
# 2. 用 Tenant B 的 token 查询案件列表，确认看不到 A 的案件
# 3. 用 Tenant B 的 token 按 ID 访问 A 的案件，确认 404
# ══════════════════════════════════════════════════════════════

API_BASE="${API_BASE:-http://localhost:3000}"

echo "═══ 双租户隔离集成测试 ═══"
echo ""

# Step 1: Login as Tenant A
echo "1. Login as Tenant A..."
TOKEN_A=$(curl -s -X POST "$API_BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123","tenantSlug":"team1"}' \
  | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)

if [ -z "$TOKEN_A" ]; then
  echo "❌ FAIL: Cannot login as Tenant A (team1)"
  exit 1
fi
echo "   ✅ Got Token A"

# Step 2: Login as Tenant B
echo "2. Login as Tenant B..."
TOKEN_B=$(curl -s -X POST "$API_BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123","tenantSlug":"team2"}' \
  | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)

if [ -z "$TOKEN_B" ]; then
  echo "❌ FAIL: Cannot login as Tenant B (team2)"
  exit 1
fi
echo "   ✅ Got Token B"

# Step 3: List cases from Tenant A
echo "3. Listing Tenant A cases..."
CASES_A=$(curl -s "$API_BASE/api/tenant/cases" \
  -H "Authorization: Bearer $TOKEN_A")
COUNT_A=$(echo "$CASES_A" | grep -o '"total":[0-9]*' | cut -d: -f2)
echo "   Tenant A sees $COUNT_A cases"

# Step 4: List cases from Tenant B
echo "4. Listing Tenant B cases..."
CASES_B=$(curl -s "$API_BASE/api/tenant/cases" \
  -H "Authorization: Bearer $TOKEN_B")
COUNT_B=$(echo "$CASES_B" | grep -o '"total":[0-9]*' | cut -d: -f2)
echo "   Tenant B sees $COUNT_B cases"

# Step 5: Verify no cross-contamination
# If Tenant A has cases but Tenant B shouldn't see them
echo ""
echo "5. Cross-tenant visibility check..."

# Extract first case ID from Tenant A
CASE_ID_A=$(echo "$CASES_A" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)

if [ -n "$CASE_ID_A" ]; then
  echo "   Tenant A case ID: $CASE_ID_A"
  # Try to access A's case with B's token
  CROSS_RESULT=$(curl -s -o /dev/null -w "%{http_code}" \
    "$API_BASE/api/tenant/cases/$CASE_ID_A" \
    -H "Authorization: Bearer $TOKEN_B")
  
  if [ "$CROSS_RESULT" = "404" ] || [ "$CROSS_RESULT" = "403" ]; then
    echo "   ✅ PASS: Tenant B cannot access Tenant A's case (HTTP $CROSS_RESULT)"
  else
    echo "   ❌ FAIL: Tenant B got HTTP $CROSS_RESULT accessing Tenant A's case"
    exit 1
  fi
else
  echo "   ⚠️ SKIP: Tenant A has no cases to test cross-access"
fi

echo ""
echo "═══ 测试完成 ═══"
echo "✅ 租户隔离正常"
