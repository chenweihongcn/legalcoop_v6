#!/bin/bash
# apply_migrations_docker.sh — 通过 docker exec 执行 V012-V014 迁移
# 用法: bash /tmp/apply_migrations_docker.sh
set -euo pipefail

CONTAINER="legalcoop-postgres"
DB_USER="legalcoop"
DB_NAME="legalcoop"

run_sql() {
  docker exec -i "$CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1
}

echo "═══════════════════════════════════════════════"
echo " LegalCoop 生产迁移 V012-V014 (Docker 版)"
echo " 时间: $(date -Iseconds)"
echo "═══════════════════════════════════════════════"

# ── 预检 ──
echo "[pre-check] 测试数据库连接..."
echo "SELECT 1;" | run_sql >/dev/null
echo "[pre-check] ✅ 数据库连接正常"

# ── V012: case_number_seq + next_case_no() ──
echo ""
echo "── V012: case_number_seq ──"
V012_EXISTS=$(echo "SELECT COUNT(*) FROM pg_tables WHERE schemaname='tenant_app' AND tablename='case_number_seq';" | run_sql -tA)
if [ "$V012_EXISTS" -eq 0 ]; then
  echo "[V012] 执行中..."
  run_sql <<'EOSQL'
BEGIN;
CREATE TABLE IF NOT EXISTS tenant_app.case_number_seq (
  tenant_id  VARCHAR(32) NOT NULL,
  year       INTEGER     NOT NULL,
  seq        INTEGER     NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, year)
);
ALTER TABLE tenant_app.case_number_seq ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_number_seq FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_case_number_seq ON tenant_app.case_number_seq;
CREATE POLICY tenant_isolation_case_number_seq ON tenant_app.case_number_seq
  USING  (tenant_id = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true));

CREATE OR REPLACE FUNCTION tenant_app.next_case_no(p_tenant_id TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_year INT := EXTRACT(YEAR FROM CURRENT_DATE);
  v_seq  INT;
BEGIN
  INSERT INTO tenant_app.case_number_seq (tenant_id, year, seq, updated_at)
  VALUES (p_tenant_id, v_year, 1, NOW())
  ON CONFLICT (tenant_id, year) DO UPDATE SET seq = tenant_app.case_number_seq.seq + 1, updated_at = NOW()
  RETURNING seq INTO v_seq;
  RETURN 'A' || SUBSTRING(v_year::TEXT FROM 3) || LPAD(EXTRACT(MONTH FROM CURRENT_DATE)::TEXT, 2, '0') || '-' || LPAD(v_seq::TEXT, 4, '0');
END;
$$;
COMMIT;
EOSQL
  echo "[V012] ✅ 完成"
else
  echo "[V012] ⏭️  已存在，跳过"
fi

# ── V013: lifecycle_status + case_lifecycle_transitions ──
echo ""
echo "── V013: lifecycle_status ──"
V013_EXISTS=$(echo "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='lifecycle_status';" | run_sql -tA)
if [ "$V013_EXISTS" -eq 0 ]; then
  echo "[V013] 执行中..."
  run_sql <<'EOSQL'
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='lifecycle_status'
  ) THEN
    ALTER TABLE tenant_app.cases ADD COLUMN lifecycle_status VARCHAR(32);
  END IF;
END $$;

UPDATE tenant_app.cases SET lifecycle_status = CASE
  WHEN status = 'PENDING_REVIEW' THEN 'INTAKE_REVIEW'
  WHEN status = 'REJECTED' THEN 'MANDATE_TERMINATED'
  WHEN status = 'CLOSED' THEN 'ARCHIVED'
  WHEN process_stage = 'CLOSED' THEN 'ARCHIVED'
  WHEN stage_code IN ('PAUSED','SUSPENDED','HOLD') THEN 'PAUSED'
  WHEN stage_code IN ('WITHDRAWN','TERMINATED_MANDATE','CANCELLED_MANDATE') THEN 'MANDATE_TERMINATED'
  ELSE 'IN_PROGRESS'
END
WHERE lifecycle_status IS NULL;

ALTER TABLE tenant_app.cases ALTER COLUMN lifecycle_status SET NOT NULL;
ALTER TABLE tenant_app.cases ALTER COLUMN lifecycle_status SET DEFAULT 'IN_PROGRESS';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.check_constraints WHERE constraint_name='chk_lifecycle_status') THEN
    ALTER TABLE tenant_app.cases ADD CONSTRAINT chk_lifecycle_status
      CHECK (lifecycle_status IN ('INTAKE_REVIEW','IN_PROGRESS','PAUSED','MANDATE_TERMINATED','ARCHIVED'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cases_tenant_lifecycle ON tenant_app.cases (tenant_id, lifecycle_status);

CREATE TABLE IF NOT EXISTS tenant_app.case_lifecycle_transitions (
  id          VARCHAR(32) PRIMARY KEY,
  tenant_id   VARCHAR(32) NOT NULL,
  case_id     VARCHAR(32) NOT NULL REFERENCES tenant_app.cases(id) ON DELETE CASCADE,
  from_status VARCHAR(32) NOT NULL,
  to_status   VARCHAR(32) NOT NULL,
  reason      TEXT,
  remark      TEXT,
  operator_id VARCHAR(64) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lifecycle_trans_tenant_case
  ON tenant_app.case_lifecycle_transitions (tenant_id, case_id, created_at);

ALTER TABLE tenant_app.case_lifecycle_transitions ENABLE ROW LEVEL SECURITY;
COMMIT;
EOSQL
  echo "[V013] ✅ 完成"
else
  echo "[V013] ⏭️  已存在，跳过"
fi

# ── V014: RLS policy fix (app.current_tenant + FORCE RLS) ──
echo ""
echo "── V014: RLS policy fix ──"
echo "[V014] 执行中（幂等）..."
run_sql <<'EOSQL'
BEGIN;
DROP POLICY IF EXISTS tenant_isolation_lifecycle_trans ON tenant_app.case_lifecycle_transitions;
CREATE POLICY tenant_isolation_lifecycle_trans ON tenant_app.case_lifecycle_transitions
  USING  (tenant_id = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true));
ALTER TABLE tenant_app.case_lifecycle_transitions FORCE ROW LEVEL SECURITY;
COMMIT;
EOSQL
echo "[V014] ✅ 完成"

# ── 验证 ──
echo ""
echo "══════════ 验证结果 ══════════"
echo "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename IN ('case_number_seq','case_lifecycle_transitions') ORDER BY tablename;" | run_sql
echo "SELECT column_name, is_nullable FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='lifecycle_status';" | run_sql
echo "SELECT relforcerowsecurity FROM pg_class WHERE relname='case_lifecycle_transitions';" | run_sql
echo ""
echo "✅ 全部迁移完成。请重启 Node.js 服务: systemctl restart legalcoop-node"
