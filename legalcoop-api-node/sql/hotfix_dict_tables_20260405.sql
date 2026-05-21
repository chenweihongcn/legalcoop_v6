-- Hotfix for dict-manage runtime errors: ensure required dict tables exist
CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.matter_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(64) NOT NULL,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(128) NOT NULL,
    parent_code VARCHAR(64),
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uk_matter_dict_tenant_code'
      AND conrelid = 'tenant_app.matter_dict'::regclass
  ) THEN
    ALTER TABLE tenant_app.matter_dict
      ADD CONSTRAINT uk_matter_dict_tenant_code UNIQUE (tenant_id, code);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_matter_dict_tenant_parent ON tenant_app.matter_dict(tenant_id, parent_code);
CREATE INDEX IF NOT EXISTS idx_matter_dict_tenant_sort ON tenant_app.matter_dict(tenant_id, sort_order);

CREATE TABLE IF NOT EXISTS tenant_app.stage_gate_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(64) NOT NULL,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    from_stage_code VARCHAR(64) NOT NULL,
    to_stage_code VARCHAR(64) NOT NULL,
    check_type VARCHAR(64) NOT NULL DEFAULT 'CUSTOM_EXPRESSION',
    gate_level VARCHAR(32) NOT NULL DEFAULT 'SOFT',
    check_target TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    built_in BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uk_stage_gate_dict_tenant_code'
      AND conrelid = 'tenant_app.stage_gate_dict'::regclass
  ) THEN
    ALTER TABLE tenant_app.stage_gate_dict
      ADD CONSTRAINT uk_stage_gate_dict_tenant_code UNIQUE (tenant_id, code);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_stage_gate_dict_tenant_from_to ON tenant_app.stage_gate_dict(tenant_id, from_stage_code, to_stage_code);
CREATE INDEX IF NOT EXISTS idx_stage_gate_dict_tenant_sort ON tenant_app.stage_gate_dict(tenant_id, sort_order);

CREATE OR REPLACE FUNCTION tenant_app.trg_set_matter_dict_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_matter_dict_updated_at ON tenant_app.matter_dict;
CREATE TRIGGER set_matter_dict_updated_at
BEFORE UPDATE ON tenant_app.matter_dict
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_set_matter_dict_updated_at();

CREATE OR REPLACE FUNCTION tenant_app.trg_set_stage_gate_dict_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_stage_gate_dict_updated_at ON tenant_app.stage_gate_dict;
CREATE TRIGGER set_stage_gate_dict_updated_at
BEFORE UPDATE ON tenant_app.stage_gate_dict
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_set_stage_gate_dict_updated_at();

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.matter_dict TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.stage_gate_dict TO legalcoop;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA tenant_app TO legalcoop;
