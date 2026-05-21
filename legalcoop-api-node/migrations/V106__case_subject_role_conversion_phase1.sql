-- V106: Case subject role conversion phase1
-- Scope:
--   1) Add relation status fields to tenant_app.case_subject_relation
--   2) Add conversion log table for role switch audit trail
--   3) Add indexes and grants (idempotent)

CREATE SCHEMA IF NOT EXISTS tenant_app;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_subject_relation') IS NULL THEN
    RETURN;
  END IF;

  ALTER TABLE tenant_app.case_subject_relation
    ADD COLUMN IF NOT EXISTS relation_status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS converted_from_relation_id VARCHAR(40),
    ADD COLUMN IF NOT EXISTS relation_remark TEXT;

  -- Backfill historical nulls.
  UPDATE tenant_app.case_subject_relation
     SET relation_status = 'ACTIVE'
   WHERE relation_status IS NULL;

  CREATE INDEX IF NOT EXISTS idx_csr_case_subject_status
    ON tenant_app.case_subject_relation (tenant_id, case_id, subject_id, relation_status)
    WHERE deleted_flag = FALSE;

  CREATE INDEX IF NOT EXISTS idx_csr_converted_from
    ON tenant_app.case_subject_relation (tenant_id, converted_from_relation_id)
    WHERE converted_from_relation_id IS NOT NULL;
END $$;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_subject_relation') IS NULL THEN
    RETURN;
  END IF;

  BEGIN
    CREATE UNIQUE INDEX IF NOT EXISTS uk_csr_active_role_per_case_subject
      ON tenant_app.case_subject_relation (tenant_id, case_id, subject_id, case_role_code)
      WHERE deleted_flag = FALSE
        AND COALESCE(relation_status, 'ACTIVE') = 'ACTIVE';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'SKIP [V106] uk_csr_active_role_per_case_subject: %', SQLERRM;
  END;
END $$;

CREATE TABLE IF NOT EXISTS tenant_app.case_subject_role_conversion_log (
  id VARCHAR(48) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(40) NOT NULL,
  subject_id VARCHAR(40) NOT NULL,
  subject_no VARCHAR(40),
  source_relation_id VARCHAR(40),
  source_role_code VARCHAR(64),
  target_relation_id VARCHAR(40) NOT NULL,
  target_role_code VARCHAR(64) NOT NULL,
  relation_status_before VARCHAR(24),
  relation_status_after VARCHAR(24),
  remark TEXT,
  operator_id VARCHAR(64),
  extra_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_csrc_tenant_case
  ON tenant_app.case_subject_role_conversion_log (tenant_id, case_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_csrc_subject
  ON tenant_app.case_subject_role_conversion_log (tenant_id, subject_id, created_at DESC);

DO $$
BEGIN
  ALTER TABLE tenant_app.case_subject_role_conversion_log ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V106] enable RLS on case_subject_role_conversion_log: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_subject_role_conversion_log FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V106] force RLS on case_subject_role_conversion_log: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_policies
     WHERE schemaname = 'tenant_app'
       AND tablename = 'case_subject_role_conversion_log'
       AND policyname = 'p_case_subject_role_conversion_log_tenant_isolation'
  ) THEN
    CREATE POLICY p_case_subject_role_conversion_log_tenant_isolation
      ON tenant_app.case_subject_role_conversion_log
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

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_subject_relation TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_subject_role_conversion_log TO legalcoop;
