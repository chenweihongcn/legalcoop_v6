#!/usr/bin/env bash
# check_case_lifecycle_closure.sh — CI gate for lifecycle_status 闭环改造
# Exit 0 = pass, non-zero = fail
set -euo pipefail

DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-legalcoop}"
DB_USER="${DB_USER:-legalcoop}"
export PGPASSWORD="${DB_PASSWORD:-legalcoop}"

PASS=0
FAIL=0

check() {
  local desc="$1" cmd="$2"
  if eval "$cmd" >/dev/null 2>&1; then
    echo "✅ $desc"
    PASS=$((PASS+1))
  else
    echo "❌ $desc"
    FAIL=$((FAIL+1))
  fi
}

echo "═══════════════════════════════════════════════"
echo " lifecycle_status 闭环改造 CI 门禁检查"
echo "═══════════════════════════════════════════════"

# 1. lifecycle_status 列存在
check "cases 表包含 lifecycle_status 列" \
  "psql -h $DB_HOST -p $DB_PORT -d $DB_NAME -U $DB_USER -tAc \"SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='lifecycle_status'\" | grep -q lifecycle_status"

# 2. CHECK 约束存在
check "lifecycle_status CHECK 约束存在" \
  "psql -h $DB_HOST -p $DB_PORT -d $DB_NAME -U $DB_USER -tAc \"SELECT constraint_name FROM information_schema.check_constraints WHERE constraint_name LIKE '%lifecycle_status%'\" | grep -q lifecycle"

# 3. case_lifecycle_transitions 表存在
check "case_lifecycle_transitions 表存在" \
  "psql -h $DB_HOST -p $DB_PORT -d $DB_NAME -U $DB_USER -tAc \"SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename='case_lifecycle_transitions'\" | grep -q case_lifecycle_transitions"

# 4. 索引存在
check "idx_cases_tenant_lifecycle 索引存在" \
  "psql -h $DB_HOST -p $DB_PORT -d $DB_NAME -U $DB_USER -tAc \"SELECT indexname FROM pg_indexes WHERE schemaname='tenant_app' AND indexname='idx_cases_tenant_lifecycle'\" | grep -q idx_cases_tenant_lifecycle"

# 5. 无 NULL lifecycle_status
check "所有案件 lifecycle_status 非 NULL" \
  "test \$(psql -h $DB_HOST -p $DB_PORT -d $DB_NAME -U $DB_USER -tAc \"SELECT COUNT(*) FROM tenant_app.cases WHERE lifecycle_status IS NULL\") -eq 0"

# 6. 所有值在合法范围内
check "所有 lifecycle_status 值在合法枚举内" \
  "test \$(psql -h $DB_HOST -p $DB_PORT -d $DB_NAME -U $DB_USER -tAc \"SELECT COUNT(*) FROM tenant_app.cases WHERE lifecycle_status NOT IN ('INTAKE_REVIEW','IN_PROGRESS','PAUSED','MANDATE_TERMINATED','ARCHIVED')\") -eq 0"

# 7. 前端 caseStageStatus.ts 包含 LIFECYCLE_TO_TAB
check "caseStageStatus.ts 包含 LIFECYCLE_TO_TAB" \
  "grep -q 'LIFECYCLE_TO_TAB' legalcoop-web/src/config/caseStageStatus.ts"

# 8. vite.config.ts 包含 lifecycle-transition handler
check "vite.config.ts 包含 lifecycle-transition POST handler" \
  "grep -q 'lifecycle-transition' legalcoop-web/vite.config.ts"

# 9. vite-config-bundle.mjs 包含 lifecycle-transition handler
check "vite-config-bundle.mjs 包含 lifecycle-transition handler" \
  "grep -q 'lifecycle-transition' legalcoop-api-node/vite-config-bundle.mjs"

# 10. V013 migration 文件存在
check "V013 migration 文件存在" \
  "test -f legalcoop-api-node/migrations/V013__case_lifecycle_closure.sql"

# 11. E2E 测试文件存在
check "case-lifecycle-closure.spec.ts 存在" \
  "test -f legalcoop-web/e2e/case-lifecycle-closure.spec.ts"

# 12. CaseDetailView 包含 lifecycle-progress-bar
check "CaseDetailView 包含 lifecycle-progress-bar" \
  "grep -q 'lifecycle-progress-bar' legalcoop-web/src/views/CaseDetailView.vue"

echo ""
echo "═══════════════════════════════════════════════"
echo " 结果: $PASS 通过, $FAIL 失败 (共 $((PASS+FAIL)) 项)"
echo "═══════════════════════════════════════════════"

exit $FAIL
