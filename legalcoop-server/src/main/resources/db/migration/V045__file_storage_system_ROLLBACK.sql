-- V045 Migration Rollback Script
-- Purpose: Safely rollback file storage system if deployment fails
-- WARNING: This script will DROP all file storage tables. Use only in emergency.

BEGIN;

-- Step 1: Drop dependent views
DROP VIEW IF EXISTS tenant_app.file_audit_report CASCADE;

-- Step 2: Drop tables in dependency order (reverse of creation)
ALTER TABLE tenant_app.dossier_items DISABLE ROW LEVEL SECURITY;
DROP TABLE IF EXISTS tenant_app.dossier_items CASCADE;

ALTER TABLE tenant_app.case_documents DISABLE ROW LEVEL SECURITY;
DROP TABLE IF EXISTS tenant_app.case_documents CASCADE;

ALTER TABLE tenant_app.case_evidence_files DISABLE ROW LEVEL SECURITY;
DROP TABLE IF EXISTS tenant_app.case_evidence_files CASCADE;

ALTER TABLE tenant_app.file_audit_log DISABLE ROW LEVEL SECURITY;
DROP TABLE IF EXISTS tenant_app.file_audit_log CASCADE;

ALTER TABLE tenant_app.files DISABLE ROW LEVEL SECURITY;
DROP TABLE IF EXISTS tenant_app.files CASCADE;

-- Step 3: Drop helper functions
DROP FUNCTION IF EXISTS set_tenant_context(UUID) CASCADE;
DROP FUNCTION IF EXISTS verify_file_hash(UUID, VARCHAR) CASCADE;
DROP FUNCTION IF EXISTS cleanup_expired_pending_uploads() CASCADE;
DROP FUNCTION IF EXISTS auto_archive_old_voided() CASCADE;

-- Step 4: Verify all objects are removed
SELECT 'Rollback complete. Verify:' as message;
SELECT COUNT(*) as remaining_file_tables 
FROM information_schema.tables 
WHERE table_schema = 'tenant_app' 
  AND table_name IN ('files', 'case_evidence_files', 'case_documents', 'dossier_items', 'file_audit_log');

COMMIT;
