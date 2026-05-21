-- V027: 执行利息引擎统一 — 增量列扩展
-- Mirror of Flyway V20260331_0200__interest_engine_unification.sql

-- 1a: case_delay_debts
ALTER TABLE tenant_app.case_delay_debts
  ADD COLUMN IF NOT EXISTS claim_item_id      VARCHAR(64),
  ADD COLUMN IF NOT EXISTS rate_ref_type       VARCHAR(32),
  ADD COLUMN IF NOT EXISTS rate_expression     VARCHAR(256),
  ADD COLUMN IF NOT EXISTS term_bucket         VARCHAR(32),
  ADD COLUMN IF NOT EXISTS reset_mode          VARCHAR(32) DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS transition_policy   VARCHAR(64),
  ADD COLUMN IF NOT EXISTS currency            VARCHAR(8) DEFAULT 'CNY';

CREATE INDEX IF NOT EXISTS idx_delay_debts_claim_item ON tenant_app.case_delay_debts(claim_item_id) WHERE claim_item_id IS NOT NULL;

-- 1b: case_delay_payment_events
ALTER TABLE tenant_app.case_delay_payment_events
  ADD COLUMN IF NOT EXISTS source_txn_id            VARCHAR(64),
  ADD COLUMN IF NOT EXISTS allocate_mode             VARCHAR(32) DEFAULT 'AUTO',
  ADD COLUMN IF NOT EXISTS allocate_order_snapshot    JSONB;

-- 1c: case_interest_events
ALTER TABLE tenant_app.case_interest_events
  ADD COLUMN IF NOT EXISTS affects_general_interest     BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS affects_overdue_interest      BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS end_date                      DATE,
  ADD COLUMN IF NOT EXISTS linked_recovery_event_id      VARCHAR(64);

-- 1d: case_delay_interest_rules
ALTER TABLE tenant_app.case_delay_interest_rules
  ADD COLUMN IF NOT EXISTS rule_version_mode           VARCHAR(32) DEFAULT 'CURRENT_SIMULATION',
  ADD COLUMN IF NOT EXISTS settlement_override_json     JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS fx_conversion_policy         VARCHAR(32) DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS fx_rate_snapshot              JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS general_interest_stop_policy  VARCHAR(32) DEFAULT 'CONTINUE',
  ADD COLUMN IF NOT EXISTS custom_payment_order_json     JSONB;

-- 1e: case_delay_calc_runs
ALTER TABLE tenant_app.case_delay_calc_runs
  ADD COLUMN IF NOT EXISTS input_snapshot_json   JSONB,
  ADD COLUMN IF NOT EXISTS input_snapshot_hash   VARCHAR(64),
  ADD COLUMN IF NOT EXISTS rule_snapshot_json     JSONB,
  ADD COLUMN IF NOT EXISTS confirmed_by           VARCHAR(64),
  ADD COLUMN IF NOT EXISTS confirmed_at           TIMESTAMPTZ;

-- 1f: case_delay_calc_lines
ALTER TABLE tenant_app.case_delay_calc_lines
  ADD COLUMN IF NOT EXISTS rate_ref_type             VARCHAR(32),
  ADD COLUMN IF NOT EXISTS rate_applied               NUMERIC(10,6),
  ADD COLUMN IF NOT EXISTS general_interest_paused    BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS overdue_interest_paused    BOOLEAN DEFAULT FALSE;
