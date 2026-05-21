BEGIN;

CREATE TABLE IF NOT EXISTS tenant_app.case_preservations (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL,
    case_id VARCHAR(64) NOT NULL REFERENCES tenant_app.cases(id) ON DELETE CASCADE,
    property_desc VARCHAR(255),
    method VARCHAR(64),
    priority VARCHAR(64),
    court VARCHAR(128),
    doc_no VARCHAR(128),
    start_date DATE,
    end_date DATE,
    is_planned BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_case_preservations_tenant_id ON tenant_app.case_preservations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_case_preservations_case_id ON tenant_app.case_preservations(case_id);

ALTER TABLE tenant_app.case_preservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_preservations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_preservations;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_preservations
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

COMMIT;
