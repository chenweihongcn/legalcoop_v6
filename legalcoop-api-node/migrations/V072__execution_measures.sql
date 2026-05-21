-- V072: Create case_execution_measures table
-- Structured execution measures with state machine tracking

CREATE TABLE IF NOT EXISTS tenant_app.case_execution_measures (
  measure_id        TEXT        PRIMARY KEY DEFAULT 'MES-' || upper(substring(md5(random()::text||clock_timestamp()::text) for 8)),
  tenant_id         TEXT        NOT NULL,
  case_id           TEXT        NOT NULL,
  measure_type      TEXT        NOT NULL,  -- FREEZE_BANK, FREEZE_PROPERTY, SEIZURE, DETENTION, RESTRICT_EXIT, RESTRICT_SPEND, GARNISHMENT, AUCTION, SEARCH, CREDIT_PUNISHMENT, OTHER
  target_description TEXT,                 -- e.g. "张三 - 工商银行尾号1234"
  related_clue_id   TEXT,                  -- FK to case_clues (optional)
  related_collab_id TEXT,                  -- FK to case_collaborations (optional)
  status            TEXT        NOT NULL DEFAULT 'DRAFTED',  -- DRAFTED → APPLIED → APPROVED → EXECUTED → EFFECTIVE → EXPIRED/DISPOSED/FAILED
  ruling_no         TEXT,                  -- 裁定书编号
  applied_at        TIMESTAMPTZ,           -- 申请时间
  approved_at       TIMESTAMPTZ,           -- 裁定/批准时间
  executed_at       TIMESTAMPTZ,           -- 执行时间
  effective_until   TIMESTAMPTZ,           -- 有效期截止（冻结/查封到期）
  disposed_at       TIMESTAMPTZ,           -- 解除/终结时间
  amount_involved   NUMERIC(18,2),         -- 涉及金额
  result_note       TEXT,                  -- 执行结果备注
  detail_json       JSONB       DEFAULT '{}'::jsonb,  -- 扩展字段
  created_by        TEXT,
  updated_by        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS policy
ALTER TABLE tenant_app.case_execution_measures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS execution_measures_tenant_isolation ON tenant_app.case_execution_measures;
CREATE POLICY execution_measures_tenant_isolation ON tenant_app.case_execution_measures
  USING (tenant_id = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true));

-- Check constraint for status
ALTER TABLE tenant_app.case_execution_measures
  ADD CONSTRAINT chk_execution_measure_status
  CHECK (status IN ('DRAFTED','APPLIED','APPROVED','EXECUTED','EFFECTIVE','EXPIRED','DISPOSED','FAILED'));

-- Check constraint for measure_type
ALTER TABLE tenant_app.case_execution_measures
  ADD CONSTRAINT chk_execution_measure_type
  CHECK (measure_type IN ('FREEZE_BANK','FREEZE_PROPERTY','SEIZURE','DETENTION','RESTRICT_EXIT','RESTRICT_SPEND','GARNISHMENT','AUCTION','SEARCH','CREDIT_PUNISHMENT','OTHER'));

-- Indexes
CREATE INDEX IF NOT EXISTS idx_exec_measures_case ON tenant_app.case_execution_measures(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_exec_measures_status ON tenant_app.case_execution_measures(status);
CREATE INDEX IF NOT EXISTS idx_exec_measures_type ON tenant_app.case_execution_measures(measure_type);
CREATE INDEX IF NOT EXISTS idx_exec_measures_effective ON tenant_app.case_execution_measures(effective_until) WHERE effective_until IS NOT NULL AND status = 'EFFECTIVE';

COMMENT ON TABLE tenant_app.case_execution_measures IS '执行措施结构化表 — 冻结/查封/拘留/限高/限出等';
