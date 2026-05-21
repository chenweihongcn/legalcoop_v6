-- Platform-level built-in dictionary baseline.
-- Creates platform_app.* baseline tables and backfills them from existing tenant built-in rows.

CREATE SCHEMA IF NOT EXISTS platform_app;

CREATE TABLE IF NOT EXISTS platform_app.stage_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    color VARCHAR(32),
    built_in BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS platform_app.matter_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    parent_code VARCHAR(64),
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    icon VARCHAR(16) DEFAULT '📋',
    group_code VARCHAR(64) DEFAULT 'OTHER',
    group_label VARCHAR(64) DEFAULT '其他',
    default_sub_codes TEXT[] NOT NULL DEFAULT '{}'::text[],
    applicable_case_types VARCHAR(256) NOT NULL DEFAULT '*',
    built_in BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_app.property_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    parent_code VARCHAR(64),
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    built_in BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_app.clue_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    clue_category VARCHAR(64),
    icon VARCHAR(32) DEFAULT '',
    source_category VARCHAR(64) DEFAULT 'OTHER',
    convert_target VARCHAR(64),
    is_common BOOLEAN NOT NULL DEFAULT FALSE,
    property_code VARCHAR(64),
    detail_schema_json JSONB,
    built_in BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_app.stage_gate_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(128) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    from_stage_code VARCHAR(64) NOT NULL,
    to_stage_code VARCHAR(64) NOT NULL,
    check_type VARCHAR(64) NOT NULL DEFAULT 'FIELD_FILLED',
    gate_level VARCHAR(32) NOT NULL DEFAULT 'SOFT',
    check_target VARCHAR(255),
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    built_in BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO platform_app.stage_dict (code, name, sort_order, status, description, color, built_in)
SELECT DISTINCT ON (code)
    code, name, sort_order, status, description, color, COALESCE(built_in, TRUE)
FROM tenant_app.stage_dict
WHERE COALESCE(built_in, TRUE) = TRUE
ORDER BY code, sort_order
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    description = EXCLUDED.description,
    color = EXCLUDED.color,
    built_in = EXCLUDED.built_in,
    updated_at = NOW();

  INSERT INTO platform_app.case_status_dict (dict_type, code, name, description, mapping_code, sort_order, status, built_in)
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
  ON CONFLICT (dict_type, code) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    mapping_code = EXCLUDED.mapping_code,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    built_in = TRUE,
    updated_at = NOW();

UPDATE platform_app.case_status_dict
SET mapping_code = CASE
  WHEN dict_type = 'SUBJECT_RELATION_TAG' AND code IN ('SPOUSE','PARENT','CHILD','SIBLING') THEN 'NATURAL_PERSON'
  WHEN dict_type = 'SUBJECT_RELATION_TAG' AND code IN ('SHAREHOLDER','CONTROLLING_SHAREHOLDER','ACTUAL_CONTROLLER','LEGAL_REPRESENTATIVE','DIRECTOR_SUPERVISOR_EXECUTIVE','AFFILIATED_ENTERPRISE','PARTNER') THEN 'LEGAL_PERSON,UNINCORPORATED_ORG'
  WHEN dict_type = 'SUBJECT_RELATION_TAG' AND code IN ('NOMINAL_HOLDER','BENEFICIAL_OWNER','TRANSFEREE','LIQUIDATION_OBLIGOR','OTHER_RELATION') THEN 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG'
  ELSE mapping_code
END,
    updated_at = NOW()
WHERE dict_type = 'SUBJECT_RELATION_TAG';

INSERT INTO platform_app.property_dict (code, name, parent_code, sort_order, status, description, built_in)
SELECT DISTINCT ON (code)
    code, name, parent_code, sort_order, status, description, COALESCE(built_in, TRUE)
FROM tenant_app.property_dict
WHERE COALESCE(built_in, TRUE) = TRUE
ORDER BY code, sort_order
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    parent_code = EXCLUDED.parent_code,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    description = EXCLUDED.description,
    built_in = EXCLUDED.built_in,
    updated_at = NOW();

INSERT INTO platform_app.stage_gate_dict (
    code, name, description, from_stage_code, to_stage_code,
    check_type, gate_level, check_target, sort_order, status, built_in
)
SELECT DISTINCT ON (code)
    code, name, description, from_stage_code, to_stage_code,
    check_type, gate_level, check_target, sort_order, status, COALESCE(built_in, TRUE)
FROM tenant_app.stage_gate_dict
WHERE COALESCE(built_in, TRUE) = TRUE
ORDER BY code, sort_order
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    from_stage_code = EXCLUDED.from_stage_code,
    to_stage_code = EXCLUDED.to_stage_code,
    check_type = EXCLUDED.check_type,
    gate_level = EXCLUDED.gate_level,
    check_target = EXCLUDED.check_target,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    built_in = EXCLUDED.built_in,
    updated_at = NOW();

DO $$
DECLARE
  has_icon BOOLEAN;
  has_group_code BOOLEAN;
  has_group_label BOOLEAN;
  has_default_sub_codes BOOLEAN;
  has_applicable_case_types BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'matter_dict' AND column_name = 'icon'
  ) INTO has_icon;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'matter_dict' AND column_name = 'group_code'
  ) INTO has_group_code;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'matter_dict' AND column_name = 'group_label'
  ) INTO has_group_label;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'matter_dict' AND column_name = 'default_sub_codes'
  ) INTO has_default_sub_codes;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'matter_dict' AND column_name = 'applicable_case_types'
  ) INTO has_applicable_case_types;

  EXECUTE format($sql$
    INSERT INTO platform_app.matter_dict (
      code, name, parent_code, sort_order, status, description,
      icon, group_code, group_label, default_sub_codes, applicable_case_types, built_in
    )
    SELECT DISTINCT ON (code)
      code,
      name,
      parent_code,
      sort_order,
      status,
      description,
      %s AS icon,
      %s AS group_code,
      %s AS group_label,
      %s AS default_sub_codes,
      %s AS applicable_case_types,
      COALESCE(built_in, TRUE) AS built_in
    FROM tenant_app.matter_dict
    WHERE COALESCE(built_in, TRUE) = TRUE
    ORDER BY code, sort_order
    ON CONFLICT (code) DO UPDATE SET
      name = EXCLUDED.name,
      parent_code = EXCLUDED.parent_code,
      sort_order = EXCLUDED.sort_order,
      status = EXCLUDED.status,
      description = EXCLUDED.description,
      icon = EXCLUDED.icon,
      group_code = EXCLUDED.group_code,
      group_label = EXCLUDED.group_label,
      default_sub_codes = EXCLUDED.default_sub_codes,
      applicable_case_types = EXCLUDED.applicable_case_types,
      built_in = EXCLUDED.built_in,
      updated_at = NOW()
  $sql$,
    CASE WHEN has_icon THEN 'icon' ELSE '''📋''::varchar(16)' END,
    CASE WHEN has_group_code THEN 'group_code' ELSE '''OTHER''::varchar(64)' END,
    CASE WHEN has_group_label THEN 'group_label' ELSE '''其他''::varchar(64)' END,
    CASE WHEN has_default_sub_codes THEN 'default_sub_codes' ELSE '''{}''::text[]' END,
    CASE WHEN has_applicable_case_types THEN 'applicable_case_types' ELSE '''*''::varchar(256)' END
  );
END $$;

DO $$
DECLARE
  has_clue_category BOOLEAN;
  has_icon BOOLEAN;
  has_source_category BOOLEAN;
  has_convert_target BOOLEAN;
  has_is_common BOOLEAN;
  has_property_code BOOLEAN;
  has_detail_schema_json BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'clue_dict' AND column_name = 'clue_category'
  ) INTO has_clue_category;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'clue_dict' AND column_name = 'icon'
  ) INTO has_icon;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'clue_dict' AND column_name = 'source_category'
  ) INTO has_source_category;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'clue_dict' AND column_name = 'convert_target'
  ) INTO has_convert_target;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'clue_dict' AND column_name = 'is_common'
  ) INTO has_is_common;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'clue_dict' AND column_name = 'property_code'
  ) INTO has_property_code;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'clue_dict' AND column_name = 'detail_schema_json'
  ) INTO has_detail_schema_json;

  EXECUTE format($sql$
    INSERT INTO platform_app.clue_dict (
      code, name, sort_order, status, description, clue_category,
      icon, source_category, convert_target, is_common, property_code, detail_schema_json, built_in
    )
    SELECT DISTINCT ON (code)
      code,
      name,
      sort_order,
      status,
      description,
      %s AS clue_category,
      %s AS icon,
      %s AS source_category,
      %s AS convert_target,
      %s AS is_common,
      %s AS property_code,
      %s AS detail_schema_json,
      COALESCE(built_in, TRUE) AS built_in
    FROM tenant_app.clue_dict
    WHERE COALESCE(built_in, TRUE) = TRUE
    ORDER BY code, sort_order
    ON CONFLICT (code) DO UPDATE SET
      name = EXCLUDED.name,
      sort_order = EXCLUDED.sort_order,
      status = EXCLUDED.status,
      description = EXCLUDED.description,
      clue_category = EXCLUDED.clue_category,
      icon = EXCLUDED.icon,
      source_category = EXCLUDED.source_category,
      convert_target = EXCLUDED.convert_target,
      is_common = EXCLUDED.is_common,
      property_code = EXCLUDED.property_code,
      detail_schema_json = EXCLUDED.detail_schema_json,
      built_in = EXCLUDED.built_in,
      updated_at = NOW()
  $sql$,
    CASE WHEN has_clue_category THEN 'clue_category' ELSE 'NULL::varchar(64)' END,
    CASE WHEN has_icon THEN 'icon' ELSE quote_literal('') || '::varchar(32)' END,
    CASE WHEN has_source_category THEN 'source_category' ELSE '''OTHER''::varchar(64)' END,
    CASE WHEN has_convert_target THEN 'convert_target' ELSE 'NULL::varchar(64)' END,
    CASE WHEN has_is_common THEN 'is_common' ELSE 'false::boolean' END,
    CASE WHEN has_property_code THEN 'property_code' ELSE 'NULL::varchar(64)' END,
    CASE WHEN has_detail_schema_json THEN 'detail_schema_json' ELSE 'NULL::jsonb' END
  );
END $$;

GRANT USAGE ON SCHEMA platform_app TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform_app TO legalcoop;
