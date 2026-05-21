-- V055: Case-subject role taxonomy phase2
-- Scope:
--   1) Introduce base category (strongly constrained, nullable in this phase)
--   2) Expand procedure dictionaries: APPLICATION/FIRST_INSTANCE/SECOND_INSTANCE/EXECUTION
--   3) Add independent OUTSIDER role code and execution main/special split

CREATE SCHEMA IF NOT EXISTS tenant_app;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_subject_procedure_role') IS NOT NULL THEN
    ALTER TABLE tenant_app.case_subject_procedure_role
      ADD COLUMN IF NOT EXISTS base_category_code VARCHAR(64);

    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conname = 'ck_cspr_base_category_code'
        AND conrelid = 'tenant_app.case_subject_procedure_role'::regclass
    ) THEN
      ALTER TABLE tenant_app.case_subject_procedure_role
        ADD CONSTRAINT ck_cspr_base_category_code
        CHECK (
          base_category_code IS NULL
          OR base_category_code IN ('CREDITOR_SIDE', 'DEBTOR_SIDE', 'RELATED_PARTY', 'OTHER_PARTICIPANT')
        ) NOT VALID;
    END IF;

    CREATE INDEX IF NOT EXISTS idx_cspr_tenant_case_base_category
      ON tenant_app.case_subject_procedure_role (tenant_id, case_id, base_category_code)
      WHERE is_current = TRUE AND deleted_flag = FALSE;

    UPDATE tenant_app.case_subject_procedure_role
    SET base_category_code = CASE
      WHEN procedure_role_code IN ('APPLICANT_EXECUTION', 'APPLICANT', 'PLAINTIFF', 'APPELLANT', 'ARBITRATION_APPLICANT', 'PRESERVATION_APPLICANT', 'RETRIAL_APPLICANT', 'NON_LIT_APPLICANT') THEN 'CREDITOR_SIDE'
      WHEN procedure_role_code IN ('PERSON_SUBJECT_TO_EXECUTION', 'RESPONDENT', 'DEFENDANT', 'APPELLEE', 'ARBITRATION_RESPONDENT', 'PRESERVATION_RESPONDENT', 'RETRIAL_RESPONDENT', 'NON_LIT_RESPONDENT') THEN 'DEBTOR_SIDE'
      WHEN procedure_role_code = 'OUTSIDER' THEN 'OTHER_PARTICIPANT'
      ELSE 'RELATED_PARTY'
    END
    WHERE base_category_code IS NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_status_dict') IS NULL THEN
    RETURN;
  END IF;

  CREATE TEMP TABLE _v055_tenant_source (
    tenant_id VARCHAR(64) PRIMARY KEY
  ) ON COMMIT DROP;

  INSERT INTO _v055_tenant_source (tenant_id)
  SELECT DISTINCT t.tenant_id
  FROM tenant_app.tenants t
  WHERE t.tenant_id IS NOT NULL;

  IF to_regclass('tenant_app.tenant_users') IS NOT NULL THEN
    INSERT INTO _v055_tenant_source (tenant_id)
    SELECT DISTINCT tu.tenant_id
    FROM tenant_app.tenant_users tu
    WHERE tu.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  IF to_regclass('tenant_app.cases') IS NOT NULL THEN
    INSERT INTO _v055_tenant_source (tenant_id)
    SELECT DISTINCT c.tenant_id
    FROM tenant_app.cases c
    WHERE c.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  WITH dict_seed AS (
    SELECT * FROM (VALUES
      ('SUBJECT_BASE_CATEGORY', 'CREDITOR_SIDE', '申请方', '主体基础类别：债权主张侧', NULL, 10),
      ('SUBJECT_BASE_CATEGORY', 'DEBTOR_SIDE', '相对方', '主体基础类别：债务承担侧', NULL, 20),
      ('SUBJECT_BASE_CATEGORY', 'RELATED_PARTY', '关联方', '主体基础类别：案件关联方', NULL, 30),
      ('SUBJECT_BASE_CATEGORY', 'OTHER_PARTICIPANT', '其他参与方', '主体基础类别：其他参与方/案外主体', NULL, 40),

      ('MAIN_PROCEDURE_TYPE', 'APPLICATION', '申请类程序', '申请类主程序', NULL, 10),
      ('MAIN_PROCEDURE_TYPE', 'FIRST_INSTANCE', '一审程序', '民事一审主程序', NULL, 20),
      ('MAIN_PROCEDURE_TYPE', 'SECOND_INSTANCE', '二审程序', '民事二审主程序', NULL, 30),
      ('MAIN_PROCEDURE_TYPE', 'EXECUTION', '执行程序', '执行主程序', NULL, 40),

      ('SUB_PROCEDURE_TYPE', 'ARBITRATION', '仲裁申请', '申请类-仲裁', 'APPLICATION', 10),
      ('SUB_PROCEDURE_TYPE', 'PRESERVATION', '保全申请', '申请类-保全', 'APPLICATION', 20),
      ('SUB_PROCEDURE_TYPE', 'RETRIAL', '再审申请', '申请类-再审', 'APPLICATION', 30),
      ('SUB_PROCEDURE_TYPE', 'NON_LITIGATION', '非诉申请', '申请类-非诉', 'APPLICATION', 40),
      ('SUB_PROCEDURE_TYPE', 'OTHER_APPLICATION', '其他申请', '申请类-其他', 'APPLICATION', 50),

      ('SUB_PROCEDURE_TYPE', 'CIVIL_FIRST_INSTANCE', '民事一审', '一审-民事', 'FIRST_INSTANCE', 110),
      ('SUB_PROCEDURE_TYPE', 'CIVIL_SECOND_INSTANCE', '民事二审', '二审-民事', 'SECOND_INSTANCE', 210),

      ('SUB_PROCEDURE_TYPE', 'EXECUTION_MAIN', '执行主程序', '执行主程序基础角色', 'EXECUTION', 310),
      ('SUB_PROCEDURE_TYPE', 'EXECUTION_SPECIAL', '执行专项程序', '执行专项程序角色', 'EXECUTION', 320),

      -- Keep legacy execution sub-codes for compatibility.
      ('SUB_PROCEDURE_TYPE', 'APPLY_EXECUTION', '申请执行', '兼容旧执行子程序编码', 'EXECUTION', 901),
      ('SUB_PROCEDURE_TYPE', 'EXECUTION_IMPLEMENTATION', '执行实施', '兼容旧执行子程序编码', 'EXECUTION', 902),
      ('SUB_PROCEDURE_TYPE', 'PROPERTY_DISPOSAL', '财产处置', '兼容旧执行子程序编码', 'EXECUTION', 903),
      ('SUB_PROCEDURE_TYPE', 'DISTRIBUTION', '分配兑付', '兼容旧执行子程序编码', 'EXECUTION', 904),
      ('SUB_PROCEDURE_TYPE', 'POST_EXECUTION', '终本续管/恢复执行', '兼容旧执行子程序编码', 'EXECUTION', 905),

      ('CASE_PROCEDURE_ROLE', 'APPLICANT', '申请人', '申请类通用角色', 'OTHER_APPLICATION', 10),
      ('CASE_PROCEDURE_ROLE', 'RESPONDENT', '被申请人', '申请类通用角色', 'OTHER_APPLICATION', 20),

      ('CASE_PROCEDURE_ROLE', 'ARBITRATION_APPLICANT', '仲裁申请人', '申请类-仲裁', 'ARBITRATION', 110),
      ('CASE_PROCEDURE_ROLE', 'ARBITRATION_RESPONDENT', '仲裁被申请人', '申请类-仲裁', 'ARBITRATION', 120),
      ('CASE_PROCEDURE_ROLE', 'PRESERVATION_APPLICANT', '保全申请人', '申请类-保全', 'PRESERVATION', 130),
      ('CASE_PROCEDURE_ROLE', 'PRESERVATION_RESPONDENT', '保全被申请人', '申请类-保全', 'PRESERVATION', 140),
      ('CASE_PROCEDURE_ROLE', 'RETRIAL_APPLICANT', '再审申请人', '申请类-再审', 'RETRIAL', 150),
      ('CASE_PROCEDURE_ROLE', 'RETRIAL_RESPONDENT', '再审被申请人', '申请类-再审', 'RETRIAL', 160),
      ('CASE_PROCEDURE_ROLE', 'NON_LIT_APPLICANT', '非诉申请人', '申请类-非诉', 'NON_LITIGATION', 170),
      ('CASE_PROCEDURE_ROLE', 'NON_LIT_RESPONDENT', '非诉相对人', '申请类-非诉', 'NON_LITIGATION', 180),

      ('CASE_PROCEDURE_ROLE', 'PLAINTIFF', '原告', '一审角色', 'CIVIL_FIRST_INSTANCE', 210),
      ('CASE_PROCEDURE_ROLE', 'DEFENDANT', '被告', '一审角色', 'CIVIL_FIRST_INSTANCE', 220),
      ('CASE_PROCEDURE_ROLE', 'APPELLANT', '上诉人', '二审角色', 'CIVIL_SECOND_INSTANCE', 310),
      ('CASE_PROCEDURE_ROLE', 'APPELLEE', '被上诉人', '二审角色', 'CIVIL_SECOND_INSTANCE', 320),

      ('CASE_PROCEDURE_ROLE', 'APPLICANT_EXECUTION', '申请执行人', '执行主程序角色', 'EXECUTION_MAIN', 410),
      ('CASE_PROCEDURE_ROLE', 'PERSON_SUBJECT_TO_EXECUTION', '被执行人', '执行主程序角色', 'EXECUTION_MAIN', 420),
      ('CASE_PROCEDURE_ROLE', 'GUARANTOR', '保证人', '执行主程序角色', 'EXECUTION_MAIN', 430),
      ('CASE_PROCEDURE_ROLE', 'LEGAL_REPRESENTATIVE_IN_CASE', '法定代表人/负责人', '执行主程序角色', 'EXECUTION_MAIN', 440),
      ('CASE_PROCEDURE_ROLE', 'ACTUAL_CONTROLLER', '实际控制人', '执行主程序角色', 'EXECUTION_MAIN', 450),
      ('CASE_PROCEDURE_ROLE', 'RELATED_PERSON', '关联人', '执行主程序角色', 'EXECUTION_MAIN', 460),

      ('CASE_PROCEDURE_ROLE', 'THIRD_PARTY', '第三人', '执行专项程序角色', 'EXECUTION_SPECIAL', 510),
      ('CASE_PROCEDURE_ROLE', 'OUTSIDER', '案外人', '执行专项程序角色（独立）', 'EXECUTION_SPECIAL', 520)
    ) AS t(dict_type, code, name, description, mapping_code, sort_order)
  )
  INSERT INTO tenant_app.case_status_dict (tenant_id, dict_type, code, name, description, mapping_code, sort_order, status, built_in)
  SELECT ts.tenant_id, ds.dict_type, ds.code, ds.name, ds.description, ds.mapping_code, ds.sort_order, 'ENABLED', TRUE
  FROM _v055_tenant_source ts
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

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
