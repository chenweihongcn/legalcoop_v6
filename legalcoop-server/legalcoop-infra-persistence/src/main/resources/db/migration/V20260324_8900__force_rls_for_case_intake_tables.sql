BEGIN;

-- 1. FORCE ROW LEVEL SECURITY on all new case intake tables
ALTER TABLE tenant_app.case_number_seq FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_legal_basis FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_amount_items FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_fee_agreements FORCE ROW LEVEL SECURITY;

-- 2. Ensure all policies use the strict unified isolation format
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_number_seq;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_number_seq
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_legal_basis;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_legal_basis
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_amount_items;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_amount_items
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_fee_agreements;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_fee_agreements
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

COMMIT;
