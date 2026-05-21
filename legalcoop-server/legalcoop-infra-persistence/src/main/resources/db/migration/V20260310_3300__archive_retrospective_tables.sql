-- V20260310_3300: Archive/retrospective tables + cases archive columns

-- Add archive columns to cases
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS archive_status VARCHAR(32) NOT NULL DEFAULT 'NOT_READY';
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS archived_by VARCHAR(40);

-- Retrospectives table
CREATE TABLE IF NOT EXISTS tenant_app.case_retrospectives (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    case_id         VARCHAR(40) NOT NULL UNIQUE,
    outcome         TEXT,
    lessons_learned TEXT,
    next_actions    TEXT,
    updated_by      VARCHAR(40),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_retro_tenant_case ON tenant_app.case_retrospectives(tenant_id, case_id);

ALTER TABLE tenant_app.case_retrospectives ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_retrospectives FORCE ROW LEVEL SECURITY;
CREATE POLICY p_retro_tenant ON tenant_app.case_retrospectives
    USING (tenant_id = current_setting('app.current_tenant', true));
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_retrospectives TO lc_app;
