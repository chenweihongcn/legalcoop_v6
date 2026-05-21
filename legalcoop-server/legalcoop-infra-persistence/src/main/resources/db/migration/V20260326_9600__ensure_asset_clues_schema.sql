-- V20260326_9600__ensure_asset_clues_schema.sql
-- Ensure tenant_app.asset_clues exists and matches formal production schema.

BEGIN;

CREATE TABLE IF NOT EXISTS tenant_app.asset_clues (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    case_id             VARCHAR(40) NOT NULL,
    linked_subject_id   VARCHAR(40),
    clue_type           VARCHAR(64) NOT NULL,
    title               VARCHAR(256) NOT NULL,
    detail_json         JSONB NOT NULL DEFAULT '{}'::jsonb,
    verification_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    evidence_level      VARCHAR(8) NOT NULL DEFAULT 'E2',
    score_code          VARCHAR(8) NOT NULL DEFAULT 'B',
    source_type         VARCHAR(32) NOT NULL DEFAULT 'PARTY_REPORT',
    source_ref_id       VARCHAR(40),
    next_action_code    VARCHAR(64),
    created_by          VARCHAR(40),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    summary             TEXT,
    amount              NUMERIC(18,2),
    currency            VARCHAR(16) DEFAULT 'CNY',
    clue_no             TEXT,
    verified_by         VARCHAR(64),
    verified_at         TIMESTAMPTZ
);

ALTER TABLE IF EXISTS tenant_app.asset_clues
    ADD COLUMN IF NOT EXISTS linked_subject_id VARCHAR(40),
    ADD COLUMN IF NOT EXISTS detail_json JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS verification_status VARCHAR(32) DEFAULT 'PENDING',
    ADD COLUMN IF NOT EXISTS evidence_level VARCHAR(8) DEFAULT 'E2',
    ADD COLUMN IF NOT EXISTS score_code VARCHAR(8) DEFAULT 'B',
    ADD COLUMN IF NOT EXISTS source_type VARCHAR(32) DEFAULT 'PARTY_REPORT',
    ADD COLUMN IF NOT EXISTS source_ref_id VARCHAR(40),
    ADD COLUMN IF NOT EXISTS next_action_code VARCHAR(64),
    ADD COLUMN IF NOT EXISTS created_by VARCHAR(40),
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now(),
    ADD COLUMN IF NOT EXISTS summary TEXT,
    ADD COLUMN IF NOT EXISTS amount NUMERIC(18,2),
    ADD COLUMN IF NOT EXISTS currency VARCHAR(16) DEFAULT 'CNY',
    ADD COLUMN IF NOT EXISTS clue_no TEXT,
    ADD COLUMN IF NOT EXISTS verified_by VARCHAR(64),
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

UPDATE tenant_app.asset_clues
SET detail_json = '{}'::jsonb
WHERE detail_json IS NULL;

UPDATE tenant_app.asset_clues
SET verification_status = 'PENDING'
WHERE verification_status IS NULL;

UPDATE tenant_app.asset_clues
SET evidence_level = 'E2'
WHERE evidence_level IS NULL;

UPDATE tenant_app.asset_clues
SET score_code = 'B'
WHERE score_code IS NULL;

UPDATE tenant_app.asset_clues
SET source_type = 'PARTY_REPORT'
WHERE source_type IS NULL;

UPDATE tenant_app.asset_clues
SET currency = 'CNY'
WHERE currency IS NULL;

UPDATE tenant_app.asset_clues
SET created_at = now()
WHERE created_at IS NULL;

UPDATE tenant_app.asset_clues
SET updated_at = now()
WHERE updated_at IS NULL;

ALTER TABLE tenant_app.asset_clues
    ALTER COLUMN detail_json SET DEFAULT '{}'::jsonb,
    ALTER COLUMN verification_status SET DEFAULT 'PENDING',
    ALTER COLUMN evidence_level SET DEFAULT 'E2',
    ALTER COLUMN score_code SET DEFAULT 'B',
    ALTER COLUMN source_type SET DEFAULT 'PARTY_REPORT',
    ALTER COLUMN currency SET DEFAULT 'CNY',
    ALTER COLUMN created_at SET DEFAULT now(),
    ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE tenant_app.asset_clues
    ALTER COLUMN detail_json SET NOT NULL,
    ALTER COLUMN verification_status SET NOT NULL,
    ALTER COLUMN evidence_level SET NOT NULL,
    ALTER COLUMN score_code SET NOT NULL,
    ALTER COLUMN source_type SET NOT NULL,
    ALTER COLUMN created_at SET NOT NULL,
    ALTER COLUMN updated_at SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'tenant_app.asset_clues'::regclass
          AND contype = 'p'
    ) THEN
        ALTER TABLE tenant_app.asset_clues
            ADD CONSTRAINT asset_clues_pkey PRIMARY KEY (id);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_asset_clues_tenant_case ON tenant_app.asset_clues(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_asset_clues_tenant_status ON tenant_app.asset_clues(tenant_id, verification_status);
CREATE INDEX IF NOT EXISTS idx_asset_clues_tenant_linked_subject ON tenant_app.asset_clues(tenant_id, linked_subject_id);
CREATE INDEX IF NOT EXISTS idx_asset_clues_tenant_clue_type ON tenant_app.asset_clues(tenant_id, clue_type);

ALTER TABLE tenant_app.asset_clues ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.asset_clues FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_asset_clues_tenant_isolation ON tenant_app.asset_clues;
DROP POLICY IF EXISTS p_platform_bypass_clues ON tenant_app.asset_clues;
DROP POLICY IF EXISTS tenant_isolation ON tenant_app.asset_clues;

CREATE POLICY tenant_isolation ON tenant_app.asset_clues
    AS PERMISSIVE
    FOR ALL
    TO public
    USING (
        (tenant_id = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
    )
    WITH CHECK (
        (tenant_id = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
    );

DROP TRIGGER IF EXISTS set_asset_clues_updated_at ON tenant_app.asset_clues;
CREATE TRIGGER set_asset_clues_updated_at
    BEFORE UPDATE ON tenant_app.asset_clues
    FOR EACH ROW
    EXECUTE FUNCTION platform_app.update_modified_column();

COMMIT;
