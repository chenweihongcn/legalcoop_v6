-- V20260310_2300: Files alter + evidences table + RLS
-- Per docs/12-database-design-specification.md

-- 1. Alter files: add status, biz_type, etag
ALTER TABLE tenant_app.files
  ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS biz_type VARCHAR(64),
  ADD COLUMN IF NOT EXISTS etag VARCHAR(128);

-- 2. Evidences table
CREATE TABLE IF NOT EXISTS tenant_app.evidences (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    case_id             VARCHAR(40) NOT NULL,
    title               VARCHAR(256) NOT NULL,
    evidence_type       VARCHAR(64) NOT NULL,
    subject_id          VARCHAR(40),
    clue_id             VARCHAR(40),
    file_id             VARCHAR(40),
    summary             TEXT,
    status              VARCHAR(32) NOT NULL DEFAULT 'REGISTERED',
    sensitivity_level   VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    created_by          VARCHAR(40),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_evidences_tenant_case ON tenant_app.evidences(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_evidences_file ON tenant_app.evidences(file_id);

-- 3. RLS for evidences
ALTER TABLE tenant_app.evidences ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.evidences FORCE ROW LEVEL SECURITY;
CREATE POLICY p_evidences_tenant_isolation ON tenant_app.evidences
    USING (tenant_id = current_setting('app.current_tenant', true));

-- 4. Grant to lc_app
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.evidences TO lc_app;
