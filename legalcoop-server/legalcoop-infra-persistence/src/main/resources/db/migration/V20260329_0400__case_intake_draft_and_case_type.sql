-- V20260329_0400: case intake draft storage and case_type guard

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'case_type'
    ) THEN
        ALTER TABLE tenant_app.cases ADD COLUMN case_type VARCHAR(64);
    END IF;
END $$;

UPDATE tenant_app.cases
SET case_type = 'FULL_PROCESS_CASE'
WHERE case_type IS NULL OR btrim(case_type) = '';

CREATE TABLE IF NOT EXISTS tenant_app.case_intake_draft (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    user_id             VARCHAR(40) NOT NULL,
    intake_mode         VARCHAR(32) NOT NULL,
    case_type           VARCHAR(64) NOT NULL,
    draft_payload       JSONB NOT NULL DEFAULT '{}'::jsonb,
    status              VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
    submitted_case_id   VARCHAR(40),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_case_intake_draft_tenant_user_updated
    ON tenant_app.case_intake_draft(tenant_id, user_id, updated_at DESC);

ALTER TABLE tenant_app.case_intake_draft ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_intake_draft FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS case_intake_draft_tenant_isolation ON tenant_app.case_intake_draft;
CREATE POLICY case_intake_draft_tenant_isolation ON tenant_app.case_intake_draft
    USING (tenant_id = current_setting('app.current_tenant', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_intake_draft TO lc_app;
