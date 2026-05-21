-- V028: 和解协议表 + 外汇汇率快照表 + 规则变更审计支持
-- Phase 7: 外币 + 历史规则 + 和解

-- 1. 和解协议表
CREATE TABLE IF NOT EXISTS tenant_app.case_delay_settlement_agreements (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  case_id               VARCHAR(64) NOT NULL,
  status                VARCHAR(32) NOT NULL DEFAULT 'DRAFT',      -- DRAFT | CONFIRMED | REVOKED
  settlement_type       VARCHAR(32) NOT NULL DEFAULT 'FULL',       -- FULL | PARTIAL
  agreed_total          NUMERIC(16,2) DEFAULT 0,
  agreed_principal      NUMERIC(16,2) DEFAULT 0,
  agreed_general_interest NUMERIC(16,2) DEFAULT 0,
  agreed_doubled_interest NUMERIC(16,2) DEFAULT 0,
  agreed_fee            NUMERIC(16,2) DEFAULT 0,
  waived_amount         NUMERIC(16,2) DEFAULT 0,
  custom_daily_rate     NUMERIC(12,8),                             -- 和解约定日利率覆盖
  payment_schedule_json JSONB DEFAULT '[]'::jsonb,                 -- [{date, amount, note}]
  effective_date        DATE,
  deadline              DATE,
  note                  TEXT,
  fx_currency           VARCHAR(8) DEFAULT 'CNY',
  fx_rate               NUMERIC(12,6),
  confirmed_by          VARCHAR(64),
  confirmed_at          TIMESTAMPTZ,
  revoked_by            VARCHAR(64),
  revoked_at            TIMESTAMPTZ,
  extra_json            JSONB DEFAULT '{}'::jsonb,
  created_by            VARCHAR(64),
  updated_by            VARCHAR(64),
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_settlement_case ON tenant_app.case_delay_settlement_agreements(case_id);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP idx_settlement_case: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_delay_settlement_agreements ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP enable RLS on case_delay_settlement_agreements: %', SQLERRM;
END $$;
DO $$
BEGIN
  DROP POLICY IF EXISTS tenant_isolation_settlement ON tenant_app.case_delay_settlement_agreements;
  CREATE POLICY tenant_isolation_settlement ON tenant_app.case_delay_settlement_agreements
    USING (tenant_id = current_setting('app.current_tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP policy on case_delay_settlement_agreements: %', SQLERRM;
END $$;

-- 2. 汇率快照表（手动录入或第三方抓取）
CREATE TABLE IF NOT EXISTS platform_app.fx_rate_snapshots (
  id                 VARCHAR(64) PRIMARY KEY,
  base_currency      VARCHAR(8) NOT NULL,
  quote_currency     VARCHAR(8) NOT NULL,
  rate               NUMERIC(12,6) NOT NULL,
  rate_date          DATE NOT NULL,
  source             VARCHAR(32) DEFAULT 'MANUAL',  -- MANUAL | PBOC | REUTERS
  note               TEXT,
  created_at         TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_fx_rate_pair_date ON platform_app.fx_rate_snapshots(base_currency, quote_currency, rate_date DESC);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP idx_fx_rate_pair_date: %', SQLERRM;
END $$;

-- 3. 给 audit_events 增加 DELAY_RULE_CHANGED 动作的索引优化
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_audit_events_action_target ON tenant_app.audit_events(action_code, target_id);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP idx_audit_events_action_target: %', SQLERRM;
END $$;
