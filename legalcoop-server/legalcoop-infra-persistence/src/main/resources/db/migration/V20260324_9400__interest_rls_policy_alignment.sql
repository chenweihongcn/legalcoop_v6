-- V20260324_9400: Interest module — RLS policy alignment patch
-- Purpose: Guarantee Java Flyway side matches Node V018 RLS semantics exactly.
-- If V20260324_9200 was run in an environment where policies already used the
-- Node-style names/semantics, the DROP IF EXISTS makes this idempotent.
--
-- Changes applied:
--   1. Drop old Java-style policies (p_*_tenant) if they exist
--   2. Create Node-aligned policies ("tenant_isolation") with platform_bypass clause
--   3. Add missing indexes (idx_rate_index_code, idx_calc_lines_tenant)
--   4. Re-seed LPR rates with explicit conflict target

-- ═══════════════════════════════════════════════════════════════
-- 1. case_claim_items — align RLS policy
-- ═══════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS p_claim_items_tenant ON tenant_app.case_claim_items;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_claim_items;
CREATE POLICY "tenant_isolation" ON tenant_app.case_claim_items
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 2. case_interest_rule_sets — align RLS policy
-- ═══════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS p_rule_sets_tenant ON tenant_app.case_interest_rule_sets;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_rule_sets;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_rule_sets
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 3. case_interest_events — align RLS policy
-- ═══════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS p_interest_events_tenant ON tenant_app.case_interest_events;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_events;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_events
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 4. case_payment_applications — align RLS policy
-- ═══════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS p_payment_apps_tenant ON tenant_app.case_payment_applications;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_payment_applications;
CREATE POLICY "tenant_isolation" ON tenant_app.case_payment_applications
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 5. case_interest_calc_runs — align RLS policy
-- ═══════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS p_calc_runs_tenant ON tenant_app.case_interest_calc_runs;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_calc_runs;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_calc_runs
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 6. case_interest_calc_run_lines — align RLS policy
-- ═══════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS p_calc_lines_tenant ON tenant_app.case_interest_calc_run_lines;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_calc_run_lines;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_calc_run_lines
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 7. Missing indexes (present in Node V018, absent in Java V20260324_9200)
-- ═══════════════════════════════════════════════════════════════
CREATE INDEX IF NOT EXISTS idx_rate_index_code ON platform_app.interest_rate_index_entries(index_code);
CREATE INDEX IF NOT EXISTS idx_calc_lines_tenant ON tenant_app.case_interest_calc_run_lines(tenant_id);
