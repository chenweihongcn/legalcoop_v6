-- Hotfix 20260412: enforce platform-level built-in applicable subject types
-- Scope: SUBJECT_RELATION_TAG mapping_code in platform_app + tenant_app

DO $$
BEGIN
  IF to_regclass('platform_app.case_status_dict') IS NULL THEN
    RETURN;
  END IF;

  CREATE TEMP TABLE _v20260412_relation_seed_platform (
    code VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    mapping_code VARCHAR(128) NOT NULL,
    sort_order INTEGER NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO _v20260412_relation_seed_platform (code, name, description, mapping_code, sort_order)
  VALUES
    ('SPOUSE', '配偶', '自然人关系标签', 'NATURAL_PERSON', 10),
    ('PARENT', '父母', '自然人关系标签', 'NATURAL_PERSON', 20),
    ('CHILD', '子女', '自然人关系标签', 'NATURAL_PERSON', 30),
    ('SIBLING', '兄弟姐妹', '自然人关系标签', 'NATURAL_PERSON', 40),
    ('SHAREHOLDER', '股东', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 110),
    ('CONTROLLING_SHAREHOLDER', '控股股东', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 120),
    ('ACTUAL_CONTROLLER', '实际控制人', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 130),
    ('LEGAL_REPRESENTATIVE', '法定代表人', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 140),
    ('DIRECTOR_SUPERVISOR_EXECUTIVE', '董监高', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 150),
    ('AFFILIATED_ENTERPRISE', '关联企业', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 160),
    ('PARTNER', '合伙人', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 170),
    ('NOMINAL_HOLDER', '名义持有人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 210),
    ('BENEFICIAL_OWNER', '实际受益人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 220),
    ('TRANSFEREE', '受让人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 230),
    ('LIQUIDATION_OBLIGOR', '清算义务人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 240),
    ('OTHER_RELATION', '其他关系人', '其他关系标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 990)
  ON CONFLICT (code) DO NOTHING;

  INSERT INTO platform_app.case_status_dict (dict_type, code, name, description, mapping_code, sort_order, status, built_in)
  SELECT 'SUBJECT_RELATION_TAG', s.code, s.name, s.description, s.mapping_code, s.sort_order, 'ENABLED', TRUE
  FROM _v20260412_relation_seed_platform s
  WHERE NOT EXISTS (
    SELECT 1 FROM platform_app.case_status_dict p
    WHERE p.dict_type = 'SUBJECT_RELATION_TAG' AND p.code = s.code
  );

  UPDATE platform_app.case_status_dict p
  SET name = s.name,
      description = s.description,
      mapping_code = s.mapping_code,
      sort_order = s.sort_order,
      status = 'ENABLED',
      built_in = TRUE,
      updated_at = NOW()
  FROM _v20260412_relation_seed_platform s
  WHERE p.dict_type = 'SUBJECT_RELATION_TAG'
    AND p.code = s.code;
END $$;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_status_dict') IS NULL THEN
    RETURN;
  END IF;

  CREATE TEMP TABLE _v20260412_tenant_source (
    tenant_id VARCHAR(64) PRIMARY KEY
  ) ON COMMIT DROP;

  INSERT INTO _v20260412_tenant_source (tenant_id)
  SELECT DISTINCT t.tenant_id
  FROM tenant_app.tenants t
  WHERE t.tenant_id IS NOT NULL;

  IF to_regclass('tenant_app.tenant_users') IS NOT NULL THEN
    INSERT INTO _v20260412_tenant_source (tenant_id)
    SELECT DISTINCT tu.tenant_id
    FROM tenant_app.tenant_users tu
    WHERE tu.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  IF to_regclass('tenant_app.cases') IS NOT NULL THEN
    INSERT INTO _v20260412_tenant_source (tenant_id)
    SELECT DISTINCT c.tenant_id
    FROM tenant_app.cases c
    WHERE c.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  CREATE TEMP TABLE _v20260412_relation_seed_tenant (
    code VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    mapping_code VARCHAR(128) NOT NULL,
    sort_order INTEGER NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO _v20260412_relation_seed_tenant (code, name, description, mapping_code, sort_order)
  VALUES
    ('SPOUSE', '配偶', '自然人关系标签', 'NATURAL_PERSON', 10),
    ('PARENT', '父母', '自然人关系标签', 'NATURAL_PERSON', 20),
    ('CHILD', '子女', '自然人关系标签', 'NATURAL_PERSON', 30),
    ('SIBLING', '兄弟姐妹', '自然人关系标签', 'NATURAL_PERSON', 40),
    ('SHAREHOLDER', '股东', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 110),
    ('CONTROLLING_SHAREHOLDER', '控股股东', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 120),
    ('ACTUAL_CONTROLLER', '实际控制人', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 130),
    ('LEGAL_REPRESENTATIVE', '法定代表人', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 140),
    ('DIRECTOR_SUPERVISOR_EXECUTIVE', '董监高', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 150),
    ('AFFILIATED_ENTERPRISE', '关联企业', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 160),
    ('PARTNER', '合伙人', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 170),
    ('NOMINAL_HOLDER', '名义持有人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 210),
    ('BENEFICIAL_OWNER', '实际受益人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 220),
    ('TRANSFEREE', '受让人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 230),
    ('LIQUIDATION_OBLIGOR', '清算义务人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 240),
    ('OTHER_RELATION', '其他关系人', '其他关系标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 990)
  ON CONFLICT (code) DO NOTHING;

  INSERT INTO tenant_app.case_status_dict (tenant_id, dict_type, code, name, description, mapping_code, sort_order, status, built_in)
  SELECT ts.tenant_id, 'SUBJECT_RELATION_TAG', s.code, s.name, s.description, s.mapping_code, s.sort_order, 'ENABLED', TRUE
  FROM _v20260412_tenant_source ts
  CROSS JOIN _v20260412_relation_seed_tenant s
  ON CONFLICT (tenant_id, dict_type, code) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      mapping_code = EXCLUDED.mapping_code,
      sort_order = EXCLUDED.sort_order,
      status = 'ENABLED',
      built_in = TRUE,
      updated_at = NOW();
END $$;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_status_dict') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_status_dict TO legalcoop';
  END IF;
  IF to_regclass('platform_app.case_status_dict') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON platform_app.case_status_dict TO legalcoop';
  END IF;
END $$;
