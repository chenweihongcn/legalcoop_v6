-- V053: Phase1 case-subject procedure role model
-- Scope:
--   1) Create tenant_app.case_subject_procedure_role
--   2) Seed built-in procedure dictionaries into tenant_app.case_status_dict
--   3) Backfill current procedure roles from legacy tables

CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.case_subject_procedure_role (
  id VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(40) NOT NULL,
  subject_id VARCHAR(40) NOT NULL,

  main_procedure_code VARCHAR(64) NOT NULL DEFAULT 'EXECUTION',
  sub_procedure_code VARCHAR(64),
  procedure_role_code VARCHAR(64) NOT NULL,

  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  effective_to TIMESTAMPTZ,
  is_current BOOLEAN NOT NULL DEFAULT TRUE,

  source_type VARCHAR(40) DEFAULT 'MIGRATION',
  source_record_id VARCHAR(40),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by VARCHAR(40),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by VARCHAR(40),
  deleted_flag BOOLEAN NOT NULL DEFAULT FALSE
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_cspr_tenant_case  
    ON tenant_app.case_subject_procedure_role (tenant_id, case_id, is_current, deleted_flag);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V053__case_subject_procedure_role_phase1.sql] CREATE INDEX IF NOT EXISTS idx_cspr_tenant_case: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_cspr_tenant_subject  
    ON tenant_app.case_subject_procedure_role (tenant_id, subject_id, is_current, deleted_flag);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V053__case_subject_procedure_role_phase1.sql] CREATE INDEX IF NOT EXISTS idx_cspr_tenant_subject: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_cspr_tenant_role  
    ON tenant_app.case_subject_procedure_role (tenant_id, main_procedure_code, sub_procedure_code, procedure_role_code);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V053__case_subject_procedure_role_phase1.sql] CREATE INDEX IF NOT EXISTS idx_cspr_tenant_role: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_cspr_one_current_per_case_subject  
    ON tenant_app.case_subject_procedure_role (tenant_id, case_id, subject_id)  
    WHERE is_current = TRUE AND deleted_flag = FALSE;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V053__case_subject_procedure_role_phase1.sql] CREATE UNIQUE INDEX IF NOT EXISTS uk_cspr_one_current_per_ca: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION tenant_app.trg_set_case_subject_procedure_role_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_case_subject_procedure_role_updated_at ON tenant_app.case_subject_procedure_role;
CREATE TRIGGER set_case_subject_procedure_role_updated_at
BEFORE UPDATE ON tenant_app.case_subject_procedure_role
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_set_case_subject_procedure_role_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.case_subject_procedure_role ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V053__case_subject_procedure_role_phase1.sql] ALTER TABLE tenant_app.case_subject_procedure_role ENABLE RO: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_subject_procedure_role FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V053__case_subject_procedure_role_phase1.sql] ALTER TABLE tenant_app.case_subject_procedure_role FORCE ROW: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'case_subject_procedure_role'
      AND policyname = 'p_case_subject_procedure_role_tenant_isolation'
  ) THEN
    CREATE POLICY p_case_subject_procedure_role_tenant_isolation
      ON tenant_app.case_subject_procedure_role
      USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      )
      WITH CHECK (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      );
  END IF;
END $$;

-- Seed dictionaries only when case_status_dict exists.
DO $$
BEGIN
  IF to_regclass('tenant_app.case_status_dict') IS NULL THEN
    RETURN;
  END IF;

  CREATE TEMP TABLE _v053_tenant_source (
    tenant_id VARCHAR(64) PRIMARY KEY
  ) ON COMMIT DROP;

  INSERT INTO _v053_tenant_source (tenant_id)
  SELECT DISTINCT t.tenant_id
  FROM tenant_app.tenants t
  WHERE t.tenant_id IS NOT NULL;

  IF to_regclass('tenant_app.tenant_users') IS NOT NULL THEN
    INSERT INTO _v053_tenant_source (tenant_id)
    SELECT DISTINCT tu.tenant_id
    FROM tenant_app.tenant_users tu
    WHERE tu.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  IF to_regclass('tenant_app.cases') IS NOT NULL THEN
    INSERT INTO _v053_tenant_source (tenant_id)
    SELECT DISTINCT c.tenant_id
    FROM tenant_app.cases c
    WHERE c.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  WITH dict_seed AS (
    SELECT * FROM (VALUES
      ('MAIN_PROCEDURE_TYPE', 'EXECUTION', '执行程序', '案件处于执行链路下的主程序', NULL, 10),

      ('SUB_PROCEDURE_TYPE', 'APPLY_EXECUTION', '申请执行', '立案申请执行相关阶段', 'EXECUTION', 10),
      ('SUB_PROCEDURE_TYPE', 'EXECUTION_IMPLEMENTATION', '执行实施', '法院执行实施过程', 'EXECUTION', 20),
      ('SUB_PROCEDURE_TYPE', 'PROPERTY_DISPOSAL', '财产处置', '查封扣押拍卖变卖等财产处置阶段', 'EXECUTION', 30),
      ('SUB_PROCEDURE_TYPE', 'DISTRIBUTION', '分配兑付', '执行款分配和兑付阶段', 'EXECUTION', 40),
      ('SUB_PROCEDURE_TYPE', 'POST_EXECUTION', '终本续管/恢复执行', '终本管理和恢复执行相关阶段', 'EXECUTION', 50),

      ('CASE_PROCEDURE_ROLE', 'APPLICANT_EXECUTION', '申请执行人', '执行程序角色', NULL, 10),
      ('CASE_PROCEDURE_ROLE', 'PERSON_SUBJECT_TO_EXECUTION', '被执行人', '执行程序角色', NULL, 20),
      ('CASE_PROCEDURE_ROLE', 'RESPONDENT', '被申请人', '执行程序角色', NULL, 30),
      ('CASE_PROCEDURE_ROLE', 'GUARANTOR', '保证人', '执行程序角色', NULL, 40),
      ('CASE_PROCEDURE_ROLE', 'THIRD_PARTY', '案外第三人', '执行程序角色', NULL, 50),
      ('CASE_PROCEDURE_ROLE', 'LEGAL_REPRESENTATIVE_IN_CASE', '法定代表人/负责人', '执行程序角色', NULL, 60),
      ('CASE_PROCEDURE_ROLE', 'ACTUAL_CONTROLLER', '实际控制人', '执行程序角色', NULL, 70),
      ('CASE_PROCEDURE_ROLE', 'RELATED_PERSON', '关联人', '执行程序角色', NULL, 80)
    ) AS t(dict_type, code, name, description, mapping_code, sort_order)
  )
  INSERT INTO tenant_app.case_status_dict (tenant_id, dict_type, code, name, description, mapping_code, sort_order, status, built_in)
  SELECT ts.tenant_id, ds.dict_type, ds.code, ds.name, ds.description, ds.mapping_code, ds.sort_order, 'ENABLED', TRUE
  FROM _v053_tenant_source ts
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

-- Backfill from case_subjects if table exists.
DO $$
BEGIN
  IF to_regclass('tenant_app.case_subjects') IS NOT NULL THEN
    EXECUTE $sql$
      INSERT INTO tenant_app.case_subject_procedure_role (
        id, tenant_id, case_id, subject_id,
        main_procedure_code, sub_procedure_code, procedure_role_code,
        effective_from, is_current, source_type, source_record_id, created_at, created_by
      )
      SELECT
        ('CSPR-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::varchar,
        cs.tenant_id,
        cs.case_id,
        cs.subject_id,
        'EXECUTION',
        CASE
          WHEN cs.role_in_case = 'APPLICANT' THEN 'APPLY_EXECUTION'
          ELSE 'EXECUTION_IMPLEMENTATION'
        END,
        CASE cs.role_in_case
          WHEN 'CLIENT' THEN 'APPLICANT_EXECUTION'
          WHEN 'APPLICANT' THEN 'APPLICANT_EXECUTION'
          WHEN 'RESPONDENT' THEN 'RESPONDENT'
          WHEN 'DEBTOR' THEN 'PERSON_SUBJECT_TO_EXECUTION'
          WHEN 'GUARANTOR' THEN 'GUARANTOR'
          WHEN 'THIRD_PARTY' THEN 'THIRD_PARTY'
          WHEN 'LEGAL_REP' THEN 'LEGAL_REPRESENTATIVE_IN_CASE'
          WHEN 'ACTUAL_CONTROLLER' THEN 'ACTUAL_CONTROLLER'
          ELSE 'RELATED_PERSON'
        END,
        COALESCE(cs.created_at, NOW()),
        TRUE,
        'MIGRATION_V053_CASE_SUBJECTS',
        cs.id,
        COALESCE(cs.created_at, NOW()),
        cs.added_by
      FROM tenant_app.case_subjects cs
      WHERE NOT EXISTS (
        SELECT 1
        FROM tenant_app.case_subject_procedure_role p
        WHERE p.tenant_id = cs.tenant_id
          AND p.case_id = cs.case_id
          AND p.subject_id = cs.subject_id
          AND p.is_current = TRUE
          AND p.deleted_flag = FALSE
      )
    $sql$;
  END IF;
END $$;

-- Backfill from case_subject_relation when available (only for rows not covered yet).
DO $$
BEGIN
  IF to_regclass('tenant_app.case_subject_relation') IS NOT NULL THEN
    EXECUTE $sql$
      INSERT INTO tenant_app.case_subject_procedure_role (
        id, tenant_id, case_id, subject_id,
        main_procedure_code, sub_procedure_code, procedure_role_code,
        effective_from, is_current, source_type, source_record_id, created_at, created_by
      )
      SELECT
        ('CSPR-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::varchar,
        csr.tenant_id,
        csr.case_id,
        csr.subject_id,
        'EXECUTION',
        CASE
          WHEN csr.case_role_code = 'APPLICANT_EXECUTION' THEN 'APPLY_EXECUTION'
          ELSE 'EXECUTION_IMPLEMENTATION'
        END,
        COALESCE(NULLIF(csr.case_role_code, ''), 'RELATED_PERSON'),
        COALESCE(csr.created_at, NOW()),
        TRUE,
        'MIGRATION_V053_CASE_SUBJECT_REL',
        csr.id,
        COALESCE(csr.created_at, NOW()),
        csr.created_by
      FROM tenant_app.case_subject_relation csr
      WHERE csr.deleted_flag = FALSE
        AND NOT EXISTS (
          SELECT 1
          FROM tenant_app.case_subject_procedure_role p
          WHERE p.tenant_id = csr.tenant_id
            AND p.case_id = csr.case_id
            AND p.subject_id = csr.subject_id
            AND p.is_current = TRUE
            AND p.deleted_flag = FALSE
        )
    $sql$;
  END IF;
END $$;

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_subject_procedure_role TO legalcoop;
