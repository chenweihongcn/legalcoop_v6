-- V059: Stage-Matter rule dictionary foundation
-- 目标：将“阶段 -> 业务事项约束”显式建模，避免仅靠隐式重算推断

CREATE TABLE IF NOT EXISTS tenant_app.stage_matter_rule_dict (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  main_status_code VARCHAR(64) NOT NULL,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  required_main_item_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_any_of_main_item_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  block_mode VARCHAR(16) NOT NULL DEFAULT 'NONE',
  message_template TEXT,
  sort_no INT NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  built_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_stage_matter_rule_block_mode CHECK (block_mode IN ('NONE','SOFT','HARD')),
  CONSTRAINT uk_stage_matter_rule_tenant_stage_code UNIQUE (tenant_id, main_status_code, code)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_stage_matter_rule_tenant_stage_sort  
    ON tenant_app.stage_matter_rule_dict (tenant_id, main_status_code, enabled, sort_no, code);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V059__stage_matter_rule_dictionary_foundation.sql] CREATE INDEX IF NOT EXISTS idx_stage_matter_rule_tenant_stag: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION tenant_app.trg_set_stage_matter_rule_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_stage_matter_rule_updated_at ON tenant_app.stage_matter_rule_dict;
CREATE TRIGGER set_stage_matter_rule_updated_at
BEFORE UPDATE ON tenant_app.stage_matter_rule_dict
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_set_stage_matter_rule_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.stage_matter_rule_dict ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V059__stage_matter_rule_dictionary_foundation.sql] ALTER TABLE tenant_app.stage_matter_rule_dict ENABLE ROW LEV: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.stage_matter_rule_dict FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V059__stage_matter_rule_dictionary_foundation.sql] ALTER TABLE tenant_app.stage_matter_rule_dict FORCE ROW LEVE: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'stage_matter_rule_dict'
      AND policyname = 'p_stage_matter_rule_tenant_isolation'
  ) THEN
    CREATE POLICY p_stage_matter_rule_tenant_isolation
      ON tenant_app.stage_matter_rule_dict
      USING (
        (tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
      )
      WITH CHECK (
        (tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.stage_matter_rule_dict TO legalcoop;
