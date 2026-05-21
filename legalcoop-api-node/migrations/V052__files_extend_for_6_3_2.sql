-- V052: Extend files table for 6.3.2 File Storage API
-- Adds columns required by canonical API endpoints

-- 1. case_id: links file to a specific case (nullable, ATTACHMENT-level association)
DO $$
BEGIN
  ALTER TABLE tenant_app.files  
    ADD COLUMN IF NOT EXISTS case_id VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V052__files_extend_for_6_3_2.sql] ALTER TABLE tenant_app.files: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_files_case_id  
    ON tenant_app.files (tenant_id, case_id)  
    WHERE case_id IS NOT NULL AND deleted_at IS NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V052__files_extend_for_6_3_2.sql] CREATE INDEX IF NOT EXISTS idx_files_case_id: %', SQLERRM;
END $$;

-- 2. deleted_by: who performed the soft delete
DO $$
BEGIN
  ALTER TABLE tenant_app.files  
    ADD COLUMN IF NOT EXISTS deleted_by VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V052__files_extend_for_6_3_2.sql] ALTER TABLE tenant_app.files: %', SQLERRM;
END $$;

-- 3. delete_reason: operator-supplied reason for voiding
DO $$
BEGIN
  ALTER TABLE tenant_app.files  
    ADD COLUMN IF NOT EXISTS delete_reason TEXT;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V052__files_extend_for_6_3_2.sql] ALTER TABLE tenant_app.files: %', SQLERRM;
END $$;

-- 4. Ensure FORCE ROW LEVEL SECURITY is set on files (safe to re-run)
--    file_audit_log intentionally uses ENABLE (not FORCE) RLS because
--    audit inserts happen via pool without tenant context; SELECT isolation
--    is provided by the policy below.
DO $$
BEGIN
  ALTER TABLE tenant_app.files FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V052__files_extend_for_6_3_2.sql] ALTER TABLE tenant_app.files FORCE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.file_audit_log ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V052__files_extend_for_6_3_2.sql] ALTER TABLE tenant_app.file_audit_log ENABLE ROW LEVEL SECUR: %', SQLERRM;
END $$;

-- Audit log: SELECT-only tenant isolation (INSERT allowed from any app code
-- since tenant_id is always provided explicitly by the application)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename  = 'file_audit_log'
      AND policyname = 'audit_log_tenant_isolation'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY audit_log_tenant_isolation ON tenant_app.file_audit_log
        FOR SELECT
        USING (tenant_id = current_setting('app.current_tenant', true))
    $policy$;
  END IF;
END
$$;

-- 5. Immutability trigger: prevent UPDATE/DELETE on audit rows
CREATE OR REPLACE FUNCTION tenant_app.fn_audit_log_immutable()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'file_audit_log rows are append-only and cannot be modified';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_immutable ON tenant_app.file_audit_log;
CREATE TRIGGER trg_audit_log_immutable
  BEFORE UPDATE OR DELETE ON tenant_app.file_audit_log
  FOR EACH ROW EXECUTE FUNCTION tenant_app.fn_audit_log_immutable();

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.files TO legalcoop;
GRANT SELECT, INSERT ON tenant_app.file_audit_log TO legalcoop;
