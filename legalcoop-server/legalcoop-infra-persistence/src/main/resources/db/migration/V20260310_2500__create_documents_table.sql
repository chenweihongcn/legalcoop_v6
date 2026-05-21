-- V20260310_2500: Documents table + RLS

CREATE TABLE IF NOT EXISTS tenant_app.documents (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    case_id             VARCHAR(40) NOT NULL,
    title               VARCHAR(256) NOT NULL,
    document_type       VARCHAR(64) NOT NULL,
    status              VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    related_subject_id  VARCHAR(40),
    related_clue_id     VARCHAR(40),
    file_id             VARCHAR(40),
    summary             TEXT,
    sensitivity_level   VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    created_by          VARCHAR(40),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_documents_tenant_case ON tenant_app.documents(tenant_id, case_id);

-- RLS
ALTER TABLE tenant_app.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.documents FORCE ROW LEVEL SECURITY;
CREATE POLICY p_documents_tenant_isolation ON tenant_app.documents
    USING (tenant_id = current_setting('app.current_tenant', true));

-- Grant to lc_app
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.documents TO lc_app;
