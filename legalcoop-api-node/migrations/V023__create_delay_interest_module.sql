-- V023: 迟延履行期间债务利息模块（加倍利息）
BEGIN;

-- 1) 规则表
CREATE TABLE IF NOT EXISTS tenant_app.case_delay_interest_rules (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  case_id               VARCHAR(64) NOT NULL,
  rule_version          VARCHAR(32) NOT NULL DEFAULT 'CN_EXEC_DELAY_V1',
  daily_rate            NUMERIC(12,8) NOT NULL DEFAULT 0.00017500,
  payment_allocation_mode VARCHAR(32) NOT NULL DEFAULT 'FIFO',
  calc_rounding_mode    VARCHAR(32) NOT NULL DEFAULT 'HALF_UP_2',
  lock_after_confirm    BOOLEAN NOT NULL DEFAULT FALSE,
  enabled               BOOLEAN NOT NULL DEFAULT TRUE,
  extra_json            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by            VARCHAR(64),
  updated_by            VARCHAR(64),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, case_id)
);
CREATE INDEX IF NOT EXISTS idx_delay_rules_tenant_case ON tenant_app.case_delay_interest_rules(tenant_id, case_id);
ALTER TABLE tenant_app.case_delay_interest_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_delay_interest_rules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_delay_rules ON tenant_app.case_delay_interest_rules;
CREATE POLICY tenant_isolation_delay_rules ON tenant_app.case_delay_interest_rules
  USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

-- 2) 债务项表（执行债务）
CREATE TABLE IF NOT EXISTS tenant_app.case_delay_debts (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  case_id               VARCHAR(64) NOT NULL,
  debt_code             VARCHAR(64) NOT NULL,
  debt_type             VARCHAR(32) NOT NULL,
  debt_name             VARCHAR(128) NOT NULL,
  principal_amount      NUMERIC(18,2) NOT NULL DEFAULT 0,
  fee_amount            NUMERIC(18,2) NOT NULL DEFAULT 0,
  penalty_amount        NUMERIC(18,2) NOT NULL DEFAULT 0,
  other_amount          NUMERIC(18,2) NOT NULL DEFAULT 0,
  general_interest_mode VARCHAR(16) NOT NULL DEFAULT 'FIXED',
  general_interest_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  general_interest_rate NUMERIC(12,8),
  title_effective_date  DATE,
  due_date              DATE,
  start_calc_date       DATE,
  is_monetary_obligation BOOLEAN NOT NULL DEFAULT TRUE,
  enabled               BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order            INT NOT NULL DEFAULT 0,
  extra_json            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by            VARCHAR(64),
  updated_by            VARCHAR(64),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, case_id, debt_code)
);
CREATE INDEX IF NOT EXISTS idx_delay_debts_tenant_case ON tenant_app.case_delay_debts(tenant_id, case_id, sort_order);
ALTER TABLE tenant_app.case_delay_debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_delay_debts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_delay_debts ON tenant_app.case_delay_debts;
CREATE POLICY tenant_isolation_delay_debts ON tenant_app.case_delay_debts
  USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

-- 3) 分期履行节点
CREATE TABLE IF NOT EXISTS tenant_app.case_delay_installments (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  case_id               VARCHAR(64) NOT NULL,
  debt_id               VARCHAR(64) NOT NULL REFERENCES tenant_app.case_delay_debts(id) ON DELETE CASCADE,
  installment_no        INT NOT NULL,
  due_date              DATE NOT NULL,
  amount                NUMERIC(18,2) NOT NULL,
  enabled               BOOLEAN NOT NULL DEFAULT TRUE,
  extra_json            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by            VARCHAR(64),
  updated_by            VARCHAR(64),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (debt_id, installment_no)
);
CREATE INDEX IF NOT EXISTS idx_delay_installments_tenant_case ON tenant_app.case_delay_installments(tenant_id, case_id, due_date);
ALTER TABLE tenant_app.case_delay_installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_delay_installments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_delay_installments ON tenant_app.case_delay_installments;
CREATE POLICY tenant_isolation_delay_installments ON tenant_app.case_delay_installments
  USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

-- 4) 回款事件
CREATE TABLE IF NOT EXISTS tenant_app.case_delay_payment_events (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  case_id               VARCHAR(64) NOT NULL,
  event_date            DATE NOT NULL,
  source_type           VARCHAR(32) NOT NULL,
  amount                NUMERIC(18,2) NOT NULL,
  reference_no          VARCHAR(128),
  note                  TEXT,
  enabled               BOOLEAN NOT NULL DEFAULT TRUE,
  extra_json            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by            VARCHAR(64),
  updated_by            VARCHAR(64),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_delay_payment_events_tenant_case ON tenant_app.case_delay_payment_events(tenant_id, case_id, event_date);
ALTER TABLE tenant_app.case_delay_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_delay_payment_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_delay_payment_events ON tenant_app.case_delay_payment_events;
CREATE POLICY tenant_isolation_delay_payment_events ON tenant_app.case_delay_payment_events
  USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

-- 5) 回款分配
CREATE TABLE IF NOT EXISTS tenant_app.case_delay_payment_allocations (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  case_id               VARCHAR(64) NOT NULL,
  payment_event_id      VARCHAR(64) NOT NULL REFERENCES tenant_app.case_delay_payment_events(id) ON DELETE CASCADE,
  debt_id               VARCHAR(64) NOT NULL REFERENCES tenant_app.case_delay_debts(id) ON DELETE CASCADE,
  allocated_principal   NUMERIC(18,2) NOT NULL DEFAULT 0,
  allocated_general_interest NUMERIC(18,2) NOT NULL DEFAULT 0,
  allocated_doubled_interest NUMERIC(18,2) NOT NULL DEFAULT 0,
  allocated_fee         NUMERIC(18,2) NOT NULL DEFAULT 0,
  allocated_other       NUMERIC(18,2) NOT NULL DEFAULT 0,
  note                  TEXT,
  created_by            VARCHAR(64),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_delay_payment_alloc_tenant_case ON tenant_app.case_delay_payment_allocations(tenant_id, case_id, payment_event_id);
ALTER TABLE tenant_app.case_delay_payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_delay_payment_allocations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_delay_payment_allocations ON tenant_app.case_delay_payment_allocations;
CREATE POLICY tenant_isolation_delay_payment_allocations ON tenant_app.case_delay_payment_allocations
  USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

-- 6) 计算批次
CREATE TABLE IF NOT EXISTS tenant_app.case_delay_calc_runs (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  case_id               VARCHAR(64) NOT NULL,
  rule_id               VARCHAR(64),
  as_of_date            DATE NOT NULL,
  is_trial              BOOLEAN NOT NULL DEFAULT TRUE,
  status                VARCHAR(32) NOT NULL DEFAULT 'PREVIEW',
  principal_total       NUMERIC(18,2) NOT NULL DEFAULT 0,
  general_interest_total NUMERIC(18,2) NOT NULL DEFAULT 0,
  doubled_interest_total NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_payable         NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_paid            NUMERIC(18,2) NOT NULL DEFAULT 0,
  outstanding_total     NUMERIC(18,2) NOT NULL DEFAULT 0,
  line_count            INT NOT NULL DEFAULT 0,
  explanation_text      TEXT,
  snapshot_json         JSONB NOT NULL DEFAULT '{}'::jsonb,
  locked_by             VARCHAR(64),
  locked_at             TIMESTAMPTZ,
  created_by            VARCHAR(64),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_delay_calc_runs_tenant_case ON tenant_app.case_delay_calc_runs(tenant_id, case_id, created_at DESC);
ALTER TABLE tenant_app.case_delay_calc_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_delay_calc_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_delay_calc_runs ON tenant_app.case_delay_calc_runs;
CREATE POLICY tenant_isolation_delay_calc_runs ON tenant_app.case_delay_calc_runs
  USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

-- 7) 计算明细
CREATE TABLE IF NOT EXISTS tenant_app.case_delay_calc_lines (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  case_id               VARCHAR(64) NOT NULL,
  run_id                VARCHAR(64) NOT NULL REFERENCES tenant_app.case_delay_calc_runs(id) ON DELETE CASCADE,
  debt_id               VARCHAR(64),
  period_start          DATE NOT NULL,
  period_end            DATE NOT NULL,
  days                  INT NOT NULL,
  unpaid_base           NUMERIC(18,2) NOT NULL DEFAULT 0,
  daily_rate            NUMERIC(12,8) NOT NULL DEFAULT 0.00017500,
  doubled_interest_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  general_interest_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  trigger_event_type    VARCHAR(64),
  trigger_event_id      VARCHAR(64),
  explanation           TEXT,
  sort_order            INT NOT NULL DEFAULT 0,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_delay_calc_lines_run ON tenant_app.case_delay_calc_lines(run_id, sort_order);
ALTER TABLE tenant_app.case_delay_calc_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_delay_calc_lines FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_delay_calc_lines ON tenant_app.case_delay_calc_lines;
CREATE POLICY tenant_isolation_delay_calc_lines ON tenant_app.case_delay_calc_lines
  USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

COMMIT;
