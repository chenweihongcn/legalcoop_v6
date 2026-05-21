-- V20260310_4100: Add platform bypass RLS policies
-- Per docs/09 §6: platform must be able to read tenant data in controlled manner
-- Uses app.platform_bypass session variable to allow cross-tenant reads
-- Only applies to tables that already have RLS enabled

-- cases (RLS in V1200)
CREATE POLICY p_platform_bypass_cases ON tenant_app.cases
    FOR SELECT
    USING (current_setting('app.platform_bypass', true) = 'true');

-- audit_events (RLS in V1200) — FOR ALL to support platform audit writes too
CREATE POLICY p_platform_bypass_audit ON tenant_app.audit_events
    FOR ALL
    USING (current_setting('app.platform_bypass', true) = 'true');

-- asset_clues (RLS in V1200)
CREATE POLICY p_platform_bypass_clues ON tenant_app.asset_clues
    FOR SELECT
    USING (current_setting('app.platform_bypass', true) = 'true');

-- evidences (RLS in V2300)
CREATE POLICY p_platform_bypass_evidences ON tenant_app.evidences
    FOR SELECT
    USING (current_setting('app.platform_bypass', true) = 'true');

-- documents (RLS in V2500)
CREATE POLICY p_platform_bypass_documents ON tenant_app.documents
    FOR SELECT
    USING (current_setting('app.platform_bypass', true) = 'true');

-- Grant platform_app table access for V4000 tables to lc_app
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform_app TO lc_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA platform_app TO lc_app;
