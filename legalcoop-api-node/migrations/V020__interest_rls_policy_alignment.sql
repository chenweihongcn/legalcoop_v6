-- V020: Interest RLS policy alignment — ensure all policies match frozen spec
-- Idempotent: DROP IF EXISTS + CREATE, safe to re-run
-- Mirror of Java V20260324_9400__interest_rls_policy_alignment.sql
BEGIN;

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_claim_items;
CREATE POLICY "tenant_isolation" ON tenant_app.case_claim_items
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_rule_sets;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_rule_sets
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_events;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_events
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_payment_applications;
CREATE POLICY "tenant_isolation" ON tenant_app.case_payment_applications
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_calc_runs;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_calc_runs
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_calc_run_lines;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_calc_run_lines
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

CREATE INDEX IF NOT EXISTS idx_rate_index_code ON platform_app.interest_rate_index_entries(index_code);
CREATE INDEX IF NOT EXISTS idx_calc_lines_tenant ON tenant_app.case_interest_calc_run_lines(tenant_id);

COMMIT;
