-- Platform baseline for case status dictionary.
-- Goal:
-- 1) Keep built-in dictionary definitions in platform scope
-- 2) Preserve tenant customizations as tenant overrides

CREATE SCHEMA IF NOT EXISTS platform_app;

CREATE TABLE IF NOT EXISTS platform_app.case_status_dict (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dict_type VARCHAR(64) NOT NULL,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  description TEXT,
  mapping_code VARCHAR(64),
  sort_order INT NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_platform_case_status_dict_type_code UNIQUE (dict_type, code)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_platform_case_status_dict_type_sort  
    ON platform_app.case_status_dict (dict_type, sort_order, code);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V057__platform_case_status_dict_baseline.sql] CREATE INDEX IF NOT EXISTS idx_platform_case_status_dict_typ: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_status_dict') IS NOT NULL THEN
    INSERT INTO platform_app.case_status_dict (
      dict_type, code, name, description, mapping_code, sort_order, status, built_in
    )
    SELECT DISTINCT ON (dict_type, code)
      dict_type,
      code,
      name,
      description,
      mapping_code,
      sort_order,
      status,
      TRUE
    FROM tenant_app.case_status_dict
    WHERE COALESCE(built_in, TRUE) = TRUE
    ORDER BY dict_type, code, sort_order
    ON CONFLICT (dict_type, code) DO UPDATE
    SET name = EXCLUDED.name,
        description = EXCLUDED.description,
        mapping_code = EXCLUDED.mapping_code,
        sort_order = EXCLUDED.sort_order,
        status = EXCLUDED.status,
        built_in = TRUE,
        updated_at = NOW();
  END IF;
END $$;

GRANT USAGE ON SCHEMA platform_app TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE platform_app.case_status_dict TO legalcoop;
