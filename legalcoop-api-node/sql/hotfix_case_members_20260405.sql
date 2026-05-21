-- Hotfix: create tenant_app.case_members to satisfy middleware queries
CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.case_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(64) NOT NULL,
    case_id VARCHAR(64) NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    member_role VARCHAR(32) NOT NULL DEFAULT 'participant',
    role_code VARCHAR(32) NULL,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'uk_case_members_case_user'
      AND conrelid = 'tenant_app.case_members'::regclass
  ) THEN
    ALTER TABLE tenant_app.case_members
      ADD CONSTRAINT uk_case_members_case_user UNIQUE (case_id, user_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_case_members_tenant ON tenant_app.case_members (tenant_id);
CREATE INDEX IF NOT EXISTS idx_case_members_case ON tenant_app.case_members (case_id);
CREATE INDEX IF NOT EXISTS idx_case_members_user ON tenant_app.case_members (user_id);
CREATE INDEX IF NOT EXISTS idx_case_members_role ON tenant_app.case_members (member_role);

CREATE OR REPLACE FUNCTION tenant_app.trg_set_case_members_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_case_members_updated_at ON tenant_app.case_members;
CREATE TRIGGER set_case_members_updated_at
BEFORE UPDATE ON tenant_app.case_members
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_set_case_members_updated_at();

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_members TO legalcoop;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA tenant_app TO legalcoop;
