-- =====================================================================
-- V20260310_1200__enable_rls.sql
-- Enable RLS per docs/09-security-and-multitenancy.md §3 and
-- docs/12-database-design-specification.md §7
-- =====================================================================

-- RLS uses current_setting('app.current_tenant', true)
-- The application layer sets this via: SET LOCAL app.current_tenant = '<TENANT_ID>';

-- cases
ALTER TABLE tenant_app.cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.cases FORCE ROW LEVEL SECURITY;
CREATE POLICY p_cases_tenant_isolation ON tenant_app.cases
    USING (tenant_id = current_setting('app.current_tenant', true));

-- subjects
ALTER TABLE tenant_app.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.subjects FORCE ROW LEVEL SECURITY;
CREATE POLICY p_subjects_tenant_isolation ON tenant_app.subjects
    USING (tenant_id = current_setting('app.current_tenant', true));

-- subject_relations
ALTER TABLE tenant_app.subject_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.subject_relations FORCE ROW LEVEL SECURITY;
CREATE POLICY p_subject_relations_tenant_isolation ON tenant_app.subject_relations
    USING (tenant_id = current_setting('app.current_tenant', true));

-- asset_clues
ALTER TABLE tenant_app.asset_clues ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.asset_clues FORCE ROW LEVEL SECURITY;
CREATE POLICY p_asset_clues_tenant_isolation ON tenant_app.asset_clues
    USING (tenant_id = current_setting('app.current_tenant', true));

-- files
ALTER TABLE tenant_app.files ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.files FORCE ROW LEVEL SECURITY;
CREATE POLICY p_files_tenant_isolation ON tenant_app.files
    USING (tenant_id = current_setting('app.current_tenant', true));

-- audit_events
ALTER TABLE tenant_app.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.audit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY p_audit_events_tenant_isolation ON tenant_app.audit_events
    USING (tenant_id = current_setting('app.current_tenant', true));
