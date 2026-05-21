-- V065: Interest engine P0 gap fixes
-- 1. case_interest_calc_runs: add calc_scope, rule_snapshot_json, outstanding_total, locked_by/at, superseded_by, voided_by/at
-- 2. case_delay_calc_lines: add rate_capped, cap_applied_rate, pause_reason
-- 3. case_interest_calc_runs: add confirmed_by/confirmed_at if missing (unified layer state machine)

DO $$ BEGIN
  -- === 1. case_interest_calc_runs new columns ===
  IF to_regclass('tenant_app.case_interest_calc_runs') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS calc_scope VARCHAR(32) DEFAULT ''ESTIMATION''';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS rule_snapshot_json JSONB';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS outstanding_total NUMERIC(16,2) DEFAULT 0';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS locked_by VARCHAR(128)';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS superseded_by VARCHAR(64)';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS voided_by VARCHAR(128)';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS confirmed_by VARCHAR(128)';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ';
  END IF;

  -- === 2. case_delay_calc_lines new columns ===
  IF to_regclass('tenant_app.case_delay_calc_lines') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.case_delay_calc_lines ADD COLUMN IF NOT EXISTS rate_capped BOOLEAN DEFAULT false';
    EXECUTE 'ALTER TABLE tenant_app.case_delay_calc_lines ADD COLUMN IF NOT EXISTS cap_applied_rate NUMERIC(10,6)';
    EXECUTE 'ALTER TABLE tenant_app.case_delay_calc_lines ADD COLUMN IF NOT EXISTS pause_reason VARCHAR(64)';
    EXECUTE 'ALTER TABLE tenant_app.case_delay_calc_lines ADD COLUMN IF NOT EXISTS original_currency VARCHAR(8)';
    EXECUTE 'ALTER TABLE tenant_app.case_delay_calc_lines ADD COLUMN IF NOT EXISTS original_amount NUMERIC(18,2)';
    EXECUTE 'ALTER TABLE tenant_app.case_delay_calc_lines ADD COLUMN IF NOT EXISTS fx_rate_applied NUMERIC(12,6)';
  END IF;

  -- === 3. case_delay_calc_runs: add calc_scope for dual-layer alignment ===
  IF to_regclass('tenant_app.case_delay_calc_runs') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.case_delay_calc_runs ADD COLUMN IF NOT EXISTS calc_scope VARCHAR(32) DEFAULT ''EXECUTION''';
  END IF;
END $$;
