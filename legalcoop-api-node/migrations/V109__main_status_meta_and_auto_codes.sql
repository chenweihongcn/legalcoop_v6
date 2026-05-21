-- V109: MAIN_STATUS presentation meta and safer auto-code governance

CREATE TABLE IF NOT EXISTS tenant_app.main_status_meta (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  main_status_code VARCHAR(64) NOT NULL,
  display_label VARCHAR(128),
  help_text TEXT,
  icon_name VARCHAR(64),
  accent_color VARCHAR(32),
  visible_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_main_status_meta_tenant_code UNIQUE (tenant_id, main_status_code)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_main_status_meta_tenant_code
    ON tenant_app.main_status_meta (tenant_id, main_status_code, visible_enabled);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V109__main_status_meta_and_auto_codes.sql] idx_main_status_meta_tenant_code: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION tenant_app.trg_set_main_status_meta_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_main_status_meta_updated_at ON tenant_app.main_status_meta;
CREATE TRIGGER set_main_status_meta_updated_at
BEFORE UPDATE ON tenant_app.main_status_meta
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_set_main_status_meta_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.main_status_meta ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V109__main_status_meta_and_auto_codes.sql] enable rls: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.main_status_meta FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V109__main_status_meta_and_auto_codes.sql] force rls: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'main_status_meta'
      AND policyname = 'p_main_status_meta_tenant_isolation'
  ) THEN
    CREATE POLICY p_main_status_meta_tenant_isolation
      ON tenant_app.main_status_meta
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

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.main_status_meta TO legalcoop;

INSERT INTO tenant_app.main_status_meta
  (tenant_id, main_status_code, display_label, help_text, icon_name, accent_color, visible_enabled, created_by, updated_by)
SELECT
  cs.tenant_id,
  cs.code,
  COALESCE(NULLIF(sd.name, ''), NULLIF(cs.name, ''), cs.code) AS display_label,
  COALESCE(NULLIF(sd.description, ''), NULLIF(cs.description, ''), '') AS help_text,
  CASE cs.code
    WHEN 'PRE_PROCEDURE_NOT_STARTED' THEN 'compass'
    WHEN 'PRE_PROCEDURE_ONGOING' THEN 'scale'
    WHEN 'PRE_EXECUTION' THEN 'folder-search'
    WHEN 'EXECUTION_APPLICATION' THEN 'file-pen'
    WHEN 'FIRST_ENFORCEMENT' THEN 'hammer'
    WHEN 'POST_TERMINATION_THIS_TIME_MANAGING' THEN 'pause-circle'
    WHEN 'RESTORED_ENFORCEMENT' THEN 'rotate-cw'
    WHEN 'POST_TERMINATED_EXECUTION' THEN 'archive'
    ELSE NULL
  END AS icon_name,
  COALESCE(NULLIF(sd.color, ''),
    CASE cs.code
      WHEN 'PRE_PROCEDURE_NOT_STARTED' THEN '#6b7280'
      WHEN 'PRE_PROCEDURE_ONGOING' THEN '#2563eb'
      WHEN 'PRE_EXECUTION' THEN '#0f766e'
      WHEN 'EXECUTION_APPLICATION' THEN '#f59e0b'
      WHEN 'FIRST_ENFORCEMENT' THEN '#dc2626'
      WHEN 'POST_TERMINATION_THIS_TIME_MANAGING' THEN '#7c3aed'
      WHEN 'RESTORED_ENFORCEMENT' THEN '#0891b2'
      WHEN 'POST_TERMINATED_EXECUTION' THEN '#4b5563'
      ELSE NULL
    END
  ) AS accent_color,
  CASE WHEN COALESCE(cs.status, 'ENABLED') = 'DISABLED' THEN FALSE ELSE TRUE END AS visible_enabled,
  'system',
  'system'
FROM tenant_app.case_status_dict cs
LEFT JOIN tenant_app.stage_dict sd
  ON sd.tenant_id = cs.tenant_id
 AND sd.code = cs.code
WHERE cs.dict_type = 'MAIN_STATUS'
ON CONFLICT (tenant_id, main_status_code) DO NOTHING;