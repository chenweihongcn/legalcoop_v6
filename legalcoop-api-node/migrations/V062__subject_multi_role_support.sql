-- V062: Subject multi-role support
-- Scope:
--   1) Keep case-subject relation as anchor relation, add relation tags JSON carrier
--   2) Relax procedure-role uniqueness to allow one subject holding multiple current roles in one case

CREATE SCHEMA IF NOT EXISTS tenant_app;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_subject_relation') IS NOT NULL THEN
    ALTER TABLE tenant_app.case_subject_relation
      ADD COLUMN IF NOT EXISTS relation_tags_json JSONB NOT NULL DEFAULT '[]'::jsonb;

    CREATE INDEX IF NOT EXISTS idx_csr_relation_tags_gin
      ON tenant_app.case_subject_relation USING GIN (relation_tags_json);
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_subject_procedure_role') IS NULL THEN
    RETURN;
  END IF;

  DROP INDEX IF EXISTS tenant_app.uk_cspr_one_current_per_case_subject;
  DROP INDEX IF EXISTS uk_cspr_one_current_per_case_subject;

  CREATE UNIQUE INDEX IF NOT EXISTS uk_cspr_one_current_per_case_subject_role
    ON tenant_app.case_subject_procedure_role (
      tenant_id,
      case_id,
      subject_id,
      main_procedure_code,
      COALESCE(sub_procedure_code, ''),
      procedure_role_code
    )
    WHERE is_current = TRUE AND deleted_flag = FALSE;
END $$;

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_subject_relation TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_subject_procedure_role TO legalcoop;
