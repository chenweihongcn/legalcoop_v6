-- V20260324_8400: Create case_subjects table for case-subject graph relationships
-- Idempotent SQL — safe to re-run

CREATE TABLE IF NOT EXISTS tenant_app.case_subjects (
  id           VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
  tenant_id    VARCHAR(40) NOT NULL,
  case_id      VARCHAR(40) NOT NULL,
  subject_id   VARCHAR(40) NOT NULL,
  role_in_case VARCHAR(64) NOT NULL DEFAULT 'RELATED',
  added_by     VARCHAR(40),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (case_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_case_subjects_case
  ON tenant_app.case_subjects(case_id);

CREATE INDEX IF NOT EXISTS idx_case_subjects_subject
  ON tenant_app.case_subjects(subject_id);

ALTER TABLE tenant_app.case_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_subjects FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname='tenant_app'
      AND tablename='case_subjects'
      AND policyname='p_case_subjects_tenant_isolation'
  ) THEN
    CREATE POLICY p_case_subjects_tenant_isolation
      ON tenant_app.case_subjects
      USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      );
  END IF;
END $$;
