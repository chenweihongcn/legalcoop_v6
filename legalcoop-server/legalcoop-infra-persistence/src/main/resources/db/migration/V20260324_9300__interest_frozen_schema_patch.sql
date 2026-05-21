-- V20260324_9300: Interest module frozen schema patch
-- Mirror of Node migration V019__interest_frozen_schema_patch.sql

-- 1. case_claim_items — frozen fields
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS title_source_type   VARCHAR(32);
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS title_source_no     VARCHAR(128);
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS amount_mode         VARCHAR(32)  NOT NULL DEFAULT 'FIXED';
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS base_amount         NUMERIC(18,2);
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS rate_ref_type       VARCHAR(32);
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS rate_expression     VARCHAR(256);
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS term_bucket         VARCHAR(32);
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS reset_mode          VARCHAR(32);
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS transition_policy   VARCHAR(64);
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS due_date            DATE;
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS participates_overdue_base BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS source_text_snapshot TEXT;
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS priority_order      INT NOT NULL DEFAULT 0;

-- 2. case_interest_rule_sets — frozen fields
ALTER TABLE tenant_app.case_interest_rule_sets ADD COLUMN IF NOT EXISTS rule_version_code    VARCHAR(32);
ALTER TABLE tenant_app.case_interest_rule_sets ADD COLUMN IF NOT EXISTS overdue_daily_rate   NUMERIC(10,8);
ALTER TABLE tenant_app.case_interest_rule_sets ADD COLUMN IF NOT EXISTS fx_policy_json       JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 3. case_interest_calc_runs — frozen fields
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS as_of_date              DATE;
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS snapshot_hash            VARCHAR(64);
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS total_general_interest   NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS total_overdue_interest   NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS total_penalty            NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS grand_total_outstanding  NUMERIC(18,2) NOT NULL DEFAULT 0;

-- 4. case_interest_calc_run_lines — frozen fields
ALTER TABLE tenant_app.case_interest_calc_run_lines ADD COLUMN IF NOT EXISTS rate_ref_type       VARCHAR(32);
ALTER TABLE tenant_app.case_interest_calc_run_lines ADD COLUMN IF NOT EXISTS rate_expression     VARCHAR(256);
ALTER TABLE tenant_app.case_interest_calc_run_lines ADD COLUMN IF NOT EXISTS penalty_amount      NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE tenant_app.case_interest_calc_run_lines ADD COLUMN IF NOT EXISTS note                TEXT;

-- 5. interest_rate_index_entries — frozen fields
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS rate_type          VARCHAR(32) NOT NULL DEFAULT 'ANNUAL';
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS term_label         VARCHAR(32);
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS publish_date       DATE;
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS source_url         VARCHAR(512);
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS enabled            BOOLEAN NOT NULL DEFAULT TRUE;
