-- V064: Unified interest calc engine columns
-- case_fund_transactions: new transaction types + calc_run_id
-- case_interest_calc_runs: mode, has_estimates, timeline_events_json, fund_txn_id

DO $$ BEGIN
  -- 1. case_fund_transactions: add calc_run_id for linking interest calc results
  IF to_regclass('tenant_app.case_fund_transactions') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.case_fund_transactions ADD COLUMN IF NOT EXISTS calc_run_id VARCHAR(64)';
  END IF;

  -- 2. case_interest_calc_runs: add unified calc fields
  IF to_regclass('tenant_app.case_interest_calc_runs') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS mode VARCHAR(16)';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS has_estimates BOOLEAN DEFAULT false';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS timeline_events_json JSONB';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS fund_txn_id VARCHAR(64)';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS input_snapshot_json JSONB';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS delay_interest_total NUMERIC(16,2) DEFAULT 0';
    EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS penalty_total NUMERIC(16,2) DEFAULT 0';
  END IF;
END $$;
