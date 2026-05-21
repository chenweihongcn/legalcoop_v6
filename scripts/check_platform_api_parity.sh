#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────
# Platform API Parity & Quality Check
# 1) 检查 dev (vite.config.ts) / prod (vite-config-bundle.mjs) 路由一致性
# 2) 检查处理函数存在性
# 3) 检查 platform_bypass 安全规范
# 4) 检查前端 silent catch 回归
# ──────────────────────────────────────────────────────────
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
PASS=0; FAIL=0; WARN=0

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/.."

DEV_FILE="legalcoop-web/vite.config.ts"
PROD_FILE="legalcoop-api-node/vite-config-bundle.mjs"
VIEWS_DIR="legalcoop-web/src/views/platform"

check_handler() {
  local desc="$1" dev_pattern="$2" prod_pattern="$3"
  local dev_count prod_count
  dev_count=$(grep -c "$dev_pattern" "$DEV_FILE" 2>/dev/null | tr -d '\r\n' ; echo)
  prod_count=$(grep -c "$prod_pattern" "$PROD_FILE" 2>/dev/null | tr -d '\r\n' ; echo)
  dev_count=$((${dev_count:-0} + 0))
  prod_count=$((${prod_count:-0} + 0))

  if [ "$dev_count" -gt 0 ] && [ "$prod_count" -gt 0 ]; then
    printf "${GREEN}[PASS]${NC} %-55s dev=%d prod=%d\n" "$desc" "$dev_count" "$prod_count"
    PASS=$((PASS + 1))
  elif [ "$dev_count" -eq 0 ] && [ "$prod_count" -eq 0 ]; then
    printf "${YELLOW}[WARN]${NC} %-55s 两端都不存在\n" "$desc"
    WARN=$((WARN + 1))
  else
    printf "${RED}[FAIL]${NC} %-55s dev=%d prod=%d  ← 漂移!\n" "$desc" "$dev_count" "$prod_count"
    FAIL=$((FAIL + 1))
  fi
}

echo "=========================================="
echo " Platform API Parity & Quality Check"
echo "=========================================="
echo ""

# ── 1. Handler 函数存在性 ──
echo "── 1. 处理函数存在性检查 ──"
echo ""
echo "  仪表盘 (Dashboard)"
check_handler "  handlePlatformDashboardSummary"        "handlePlatformDashboardSummary"  "handlePlatformDashboardSummary"
check_handler "  handlePlatformAttentionTenants"        "handlePlatformAttentionTenants"  "handlePlatformAttentionTenants"
check_handler "  handlePlatformRecentTickets"           "handlePlatformRecentTickets"     "handlePlatformRecentTickets"

echo ""
echo "  租户管理 (Tenants)"
check_handler "  handlePlatformTenantList"              "handlePlatformTenantList"        "handlePlatformTenantList"
check_handler "  handlePlatformTenantDetail"            "handlePlatformTenantDetail"      "handleTenantDetail"
check_handler "  handleCreateTenant"                    "handleCreateTenant"              "handleCreateTenant"
check_handler "  handleDeleteTenant"                    "handleDeleteTenant"              "handleDeleteTenant"
check_handler "  handlePlatformTenantStatus"            "handlePlatformTenantStatus"      "handleTenantStatus"
check_handler "  handlePlatformTenantProfile"           "handlePlatformTenantProfile"     "handleTenantProfile"
check_handler "  handlePlatformTenantUsageSummary"      "handlePlatformTenantUsageSummary"  "handleTenantUsageSummary"
check_handler "  handlePlatformTenantActivitySummary"   "handlePlatformTenantActivitySummary" "handleTenantActivitySummary"
check_handler "  handlePlatformTenantSupportNotes"      "handlePlatformTenantSupportNotes"  "handleTenantSupportNotes"
check_handler "  handleListUsers"                       "handleListUsers"                 "handleListUsers"
check_handler "  handleResetPassword"                   "handleResetPassword"             "handleResetPassword"

echo ""
echo "  管理员安全 (Admins — prod 使用内联路由)"
check_handler "  GET  /api/platform/admins"             "handlePlatformAdminList"         "GET.*admins"
check_handler "  POST /api/platform/admins"             "handlePlatformAdminCreate"       "POST.*admins"
check_handler "  PATCH admins/:id/status"               "handlePlatformAdminStatusUpdate" "admins.*status"
check_handler "  POST  admins/:id/reset-password"       "handlePlatformAdminResetPassword" "admins.*reset-password"
check_handler "  PATCH admins/:id/email"                "handlePlatformAdminEmailUpdate"  "admins.*email"
check_handler "  GET  /api/platform/login-logs"         "handlePlatformLoginLogs"         "platform.*login-logs"

echo ""
echo "  审计日志 (Audit)"
check_handler "  handlePlatformAuditList"               "handlePlatformAuditList"         "handlePlatformAuditList"
check_handler "  handlePlatformAuditDetail"             "handlePlatformAuditDetail"       "handlePlatformAuditDetail"

echo ""
echo "  工单工作台 (Tickets)"
check_handler "  handlePlatformTicketList"              "handlePlatformTicketList"        "handlePlatformTicketList"
check_handler "  handlePlatformTicketCreate"            "handlePlatformTicketCreate"      "handlePlatformTicketCreate"
check_handler "  handlePlatformTicketDetail"            "handlePlatformTicketDetail"      "handlePlatformTicketDetail"
check_handler "  handlePlatformTicketUpdate"            "handlePlatformTicketUpdate"      "handlePlatformTicketUpdate"
check_handler "  handlePlatformTicketUpdates"           "handlePlatformTicketUpdates"     "handlePlatformTicketUpdates"
check_handler "  handlePlatformTicketCreateUpdate"      "handlePlatformTicketCreateUpdate" "handlePlatformTicketCreateUpdate"

# ── 2. 路由匹配检查 ──
echo ""
echo "── 2. 路由匹配检查 ──"
check_handler "  /api/platform/tickets route"           "platform.*tickets"               "platform.*tickets"
check_handler "  /api/platform/admins route"            "platform.*admins"                "platform.*admins"
check_handler "  /api/platform/login-logs route"        "platform.*login-logs"            "platform.*login-logs"
check_handler "  /api/platform/audit-events route"      "platform.*audit.events"          "platform.*audit.events"
check_handler "  /api/platform/dashboard route"         "platform.*dashboard"             "platform.*dashboard"

# ── 3. platform_bypass 安全检查 ──
echo ""
echo "── 3. platform_bypass 安全规范检查 ──"
dev_bypass=$(grep -c "SET LOCAL app.platform_bypass" "$DEV_FILE" 2>/dev/null | tr -d '\r\n'; echo)
prod_bypass=$(grep -c "SET LOCAL app.platform_bypass" "$PROD_FILE" 2>/dev/null | tr -d '\r\n'; echo)
dev_bypass=$((${dev_bypass:-0} + 0)); prod_bypass=$((${prod_bypass:-0} + 0))
echo "  dev  SET LOCAL app.platform_bypass: $dev_bypass 处"
echo "  prod SET LOCAL app.platform_bypass: $prod_bypass 处"

dev_session=$(grep -c "SET app.platform_bypass" "$DEV_FILE" 2>/dev/null | tr -d '\r\n'; echo)
prod_session=$(grep -c "SET app.platform_bypass" "$PROD_FILE" 2>/dev/null | tr -d '\r\n'; echo)
dev_session=$((${dev_session:-0} + 0)); prod_session=$((${prod_session:-0} + 0))
dev_session_only=$((dev_session - dev_bypass))
prod_session_only=$((prod_session - prod_bypass))
if [ "$dev_session_only" -gt 0 ] || [ "$prod_session_only" -gt 0 ]; then
  printf "${RED}[FAIL]${NC} 发现 session-level SET (非 LOCAL)! dev=%d prod=%d\n" "$dev_session_only" "$prod_session_only"
  FAIL=$((FAIL + 1))
else
  printf "${GREEN}[PASS]${NC} 全部使用 SET LOCAL（事务级 bypass）\n"
  PASS=$((PASS + 1))
fi

# ── 4. Silent Catch 回归检查 ──
echo ""
echo "── 4. 前端 Silent Catch 回归检查 ──"
SILENT_TOTAL=0
for vue_file in "$VIEWS_DIR"/*.vue; do
  fname=$(basename "$vue_file")
  silent_count=$(grep -cP 'catch\s*\{' "$vue_file" 2>/dev/null | tr -d '\r\n'; echo)
  silent_count=$((${silent_count:-0} + 0))
  if [ "$silent_count" -gt 0 ]; then
    printf "${RED}[FAIL]${NC} %-40s %d 个 silent catch\n" "$fname" "$silent_count"
    SILENT_TOTAL=$((SILENT_TOTAL + silent_count))
    FAIL=$((FAIL + 1))
  else
    printf "${GREEN}[PASS]${NC} %-40s 无 silent catch\n" "$fname"
    PASS=$((PASS + 1))
  fi
done

# ── Summary ──
echo ""
echo "=========================================="
printf "  PASS: %d  FAIL: %d  WARN: %d\n" "$PASS" "$FAIL" "$WARN"
if [ "$FAIL" -gt 0 ]; then
  printf "${RED}  ❌ 存在漂移或质量问题，需要修复!${NC}\n"
  exit 1
else
  printf "${GREEN}  ✅ 平台管理端一致性 & 质量检查全部通过${NC}\n"
  exit 0
fi
