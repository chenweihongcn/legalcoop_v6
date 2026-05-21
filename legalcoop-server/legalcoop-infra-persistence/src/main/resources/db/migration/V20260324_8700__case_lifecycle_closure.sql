-- V20260324_8700: Case Lifecycle Status Closure
-- 为案件添加统一的 lifecycle_status 列，作为前后端状态的单一真源

-- 1. 新增 lifecycle_status 列
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'lifecycle_status'
  ) THEN
    ALTER TABLE tenant_app.cases ADD COLUMN lifecycle_status VARCHAR(32);
  END IF;
END $$;

-- 2. 数据回填
UPDATE tenant_app.cases SET lifecycle_status = CASE
  WHEN status = 'PENDING_REVIEW' THEN 'INTAKE_REVIEW'
  WHEN status = 'REJECTED' THEN 'MANDATE_TERMINATED'
  WHEN status = 'CLOSED' THEN 'ARCHIVED'
  WHEN stage_code IN ('PAUSED', 'SUSPENDED', 'HOLD') THEN 'PAUSED'
  WHEN stage_code IN ('WITHDRAWN', 'TERMINATED_MANDATE', 'CANCELLED_MANDATE') THEN 'MANDATE_TERMINATED'
  ELSE 'IN_PROGRESS'
END
WHERE lifecycle_status IS NULL;

-- 3. NOT NULL + CHECK
ALTER TABLE tenant_app.cases ALTER COLUMN lifecycle_status SET NOT NULL;
ALTER TABLE tenant_app.cases ALTER COLUMN lifecycle_status SET DEFAULT 'IN_PROGRESS';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.check_constraints
    WHERE constraint_name = 'chk_lifecycle_status'
  ) THEN
    ALTER TABLE tenant_app.cases ADD CONSTRAINT chk_lifecycle_status
      CHECK (lifecycle_status IN ('INTAKE_REVIEW', 'IN_PROGRESS', 'PAUSED', 'MANDATE_TERMINATED', 'ARCHIVED'));
  END IF;
END $$;

-- 4. 索引
CREATE INDEX IF NOT EXISTS idx_cases_tenant_lifecycle
  ON tenant_app.cases (tenant_id, lifecycle_status);

-- 5. 流转历史表
CREATE TABLE IF NOT EXISTS tenant_app.case_lifecycle_transitions (
  id            VARCHAR(32)   PRIMARY KEY,
  tenant_id     VARCHAR(32)   NOT NULL,
  case_id       VARCHAR(32)   NOT NULL REFERENCES tenant_app.cases(id) ON DELETE CASCADE,
  from_status   VARCHAR(32)   NOT NULL,
  to_status     VARCHAR(32)   NOT NULL,
  reason        TEXT,
  remark        TEXT,
  operator_id   VARCHAR(64)   NOT NULL,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lifecycle_trans_tenant_case
  ON tenant_app.case_lifecycle_transitions (tenant_id, case_id, created_at);

-- 6. RLS
ALTER TABLE tenant_app.case_lifecycle_transitions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'case_lifecycle_transitions' AND schemaname = 'tenant_app'
      AND policyname = 'tenant_isolation_lifecycle_trans'
  ) THEN
    CREATE POLICY tenant_isolation_lifecycle_trans ON tenant_app.case_lifecycle_transitions
      USING (tenant_id = current_setting('app.current_tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
  END IF;
END $$;
