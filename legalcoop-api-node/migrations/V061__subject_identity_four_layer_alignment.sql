-- V061: Subject identity four-layer alignment
-- Scope:
--   1) Align SUBJECT_BASE_CATEGORY display names with confirmed business wording
--   2) Seed SUBJECT_RELATION_TAG dictionary entries (tenant + platform)

CREATE SCHEMA IF NOT EXISTS tenant_app;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_status_dict') IS NULL THEN
    RETURN;
  END IF;

  UPDATE tenant_app.case_status_dict
  SET name = '债权人侧',
      description = '主体归属：债权主张侧',
      updated_at = NOW()
  WHERE dict_type = 'SUBJECT_BASE_CATEGORY' AND code = 'CREDITOR_SIDE';

  UPDATE tenant_app.case_status_dict
  SET name = '债务人侧',
      description = '主体归属：债务承担侧',
      updated_at = NOW()
  WHERE dict_type = 'SUBJECT_BASE_CATEGORY' AND code = 'DEBTOR_SIDE';

  UPDATE tenant_app.case_status_dict
  SET name = '关联人',
      description = '主体归属：关联主体',
      updated_at = NOW()
  WHERE dict_type = 'SUBJECT_BASE_CATEGORY' AND code = 'RELATED_PARTY';

  UPDATE tenant_app.case_status_dict
  SET name = '其他参与人',
      description = '主体归属：其他参与角色',
      updated_at = NOW()
  WHERE dict_type = 'SUBJECT_BASE_CATEGORY' AND code = 'OTHER_PARTICIPANT';

  CREATE TEMP TABLE _v061_tenant_source (
    tenant_id VARCHAR(64) PRIMARY KEY
  ) ON COMMIT DROP;

  INSERT INTO _v061_tenant_source (tenant_id)
  SELECT DISTINCT t.tenant_id
  FROM tenant_app.tenants t
  WHERE t.tenant_id IS NOT NULL;

  IF to_regclass('tenant_app.tenant_users') IS NOT NULL THEN
    INSERT INTO _v061_tenant_source (tenant_id)
    SELECT DISTINCT tu.tenant_id
    FROM tenant_app.tenant_users tu
    WHERE tu.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  IF to_regclass('tenant_app.cases') IS NOT NULL THEN
    INSERT INTO _v061_tenant_source (tenant_id)
    SELECT DISTINCT c.tenant_id
    FROM tenant_app.cases c
    WHERE c.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  WITH dict_seed AS (
    SELECT * FROM (VALUES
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
    ) AS t(code, name, description, mapping_code, sort_order)
  )
  INSERT INTO tenant_app.case_status_dict (tenant_id, dict_type, code, name, description, mapping_code, sort_order, status, built_in)
  SELECT ts.tenant_id, 'SUBJECT_RELATION_TAG', ds.code, ds.name, ds.description, ds.mapping_code, ds.sort_order, 'ENABLED', TRUE
  FROM _v061_tenant_source ts
  CROSS JOIN dict_seed ds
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
  IF to_regclass('platform_app.case_status_dict') IS NULL THEN
    RETURN;
  END IF;

  UPDATE platform_app.case_status_dict
  SET name = '债权人侧',
      description = '主体归属：债权主张侧',
      updated_at = NOW()
  WHERE dict_type = 'SUBJECT_BASE_CATEGORY' AND code = 'CREDITOR_SIDE';

  UPDATE platform_app.case_status_dict
  SET name = '债务人侧',
      description = '主体归属：债务承担侧',
      updated_at = NOW()
  WHERE dict_type = 'SUBJECT_BASE_CATEGORY' AND code = 'DEBTOR_SIDE';

  UPDATE platform_app.case_status_dict
  SET name = '关联人',
      description = '主体归属：关联主体',
      updated_at = NOW()
  WHERE dict_type = 'SUBJECT_BASE_CATEGORY' AND code = 'RELATED_PARTY';

  UPDATE platform_app.case_status_dict
  SET name = '其他参与人',
      description = '主体归属：其他参与角色',
      updated_at = NOW()
  WHERE dict_type = 'SUBJECT_BASE_CATEGORY' AND code = 'OTHER_PARTICIPANT';

  CREATE TEMP TABLE _v061_platform_relation_seed (
    code VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    mapping_code VARCHAR(128),
    sort_order INTEGER NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO _v061_platform_relation_seed (code, name, description, mapping_code, sort_order)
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
  FROM _v061_platform_relation_seed s
  WHERE NOT EXISTS (
    SELECT 1
    FROM platform_app.case_status_dict p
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
  FROM _v061_platform_relation_seed s
  WHERE p.dict_type = 'SUBJECT_RELATION_TAG'
    AND p.code = s.code;
END $$;

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
