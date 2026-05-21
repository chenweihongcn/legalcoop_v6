# V045 Migration - Post-Migration Verification Guide

**Purpose**: Comprehensive validation checklist after V045 migration deployment  
**Target Environment**: Staging → UAT → Production  
**Timeline**: Day 1-3 post-deployment

---

## 1. Schema Verification (30 min)

### 1.1 Table Existence & Structure

```bash
# Run these queries in production database

-- Check all 5 tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'tenant_app' 
  AND table_name IN ('files', 'case_evidence_files', 'case_documents', 'dossier_items', 'file_audit_log')
ORDER BY table_name;

# Expected output:
# case_documents
# case_evidence_files
# dossier_items
# file_audit_log
# files

-- Verify all column definitions
\d+ tenant_app.files
\d+ tenant_app.case_evidence_files
\d+ tenant_app.case_documents
\d+ tenant_app.dossier_items
\d+ tenant_app.file_audit_log

-- Check all indexes created
SELECT indexname FROM pg_indexes 
WHERE schemaname = 'tenant_app' 
  AND (tablename LIKE 'files' OR tablename LIKE 'case_evidence%' OR tablename LIKE 'case_documents' OR tablename LIKE 'dossier_items' OR tablename LIKE 'file_audit%')
ORDER BY tablename, indexname;

# Expected: 11 indexes total
#   uk_files_tenant_storage_key
#   idx_files_tenant_status
#   idx_files_tenant_type
#   idx_files_tenant_created
#   idx_files_verified_at
#   idx_files_hold_flag
#   uk_evidence_file + idx_case_evidence (2)
#   uk_document + idx_case_documents (2)
#   idx_dossier_items (1)
#   idx_audit_tenant_file + idx_audit_tenant_action + idx_audit_actor + idx_audit_result (4)
```

### 1.2 RLS Policy Verification

```sql
-- Verify all policies are active
SELECT tablename, policyname, cmd, qual, with_check 
FROM pg_policies 
WHERE schemaname = 'tenant_app'
ORDER BY tablename;

# Expected output (5 policies):
# files              | tenant_isolation_policy | ALL
# case_evidence_files| evidence_files_isolation| ALL
# case_documents     | documents_isolation     | ALL
# dossier_items      | dossier_items_isolation | ALL
# file_audit_log     | audit_log_isolation     | ALL

-- Verify FORCE ROW LEVEL SECURITY is enabled
SELECT tablename, 
       (pg_catalog.row_security_active(pg_catalog.format('%I.%I', schemaname, tablename)::regclass))::TEXT as rls_active
FROM information_schema.tables 
WHERE schemaname = 'tenant_app' 
  AND tablename IN ('files', 'case_evidence_files', 'case_documents', 'dossier_items', 'file_audit_log');

# Expected: All return 't' (true)
```

### 1.3 Helper Functions Verification

```sql
-- Check all functions compiled successfully
SELECT proname, nargs, pg_get_functiondef(oid) 
FROM pg_proc 
WHERE pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'tenant_app')
  AND proname IN ('set_tenant_context', 'verify_file_hash', 'cleanup_expired_pending_uploads', 'auto_archive_old_voided');

# Expected: 4 functions listed
```

---

## 2. RLS Isolation Testing (1 hour)

### 2.1 Cross-Tenant Access Prevention

```sql
-- Setup test data
INSERT INTO tenant(id, slug, name) VALUES 
  ('tenant-a-id', 'tenant-a', 'Tenant A'),
  ('tenant-b-id', 'tenant-b', 'Tenant B');

-- Set context to Tenant A
SELECT set_tenant_context('tenant-a-id'::UUID);

INSERT INTO tenant_app.files(id, tenant_id, file_type, filename, storage_key, file_size, status) 
VALUES ('file-1', 'tenant-a-id'::UUID, 'EVIDENCE', 'doc.pdf', 'tenants/.../files/file-1/doc.pdf', 1024, 'ACTIVE');

-- Verify Tenant A can see their file
SELECT COUNT(*) as file_count FROM tenant_app.files 
WHERE tenant_id = 'tenant-a-id'::UUID;
# Expected: 1

-- Switch to Tenant B context
SELECT set_tenant_context('tenant-b-id'::UUID);

-- Attempt to query files - should see ZERO due to RLS
SELECT COUNT(*) as file_count FROM tenant_app.files;
# Expected: 0 (RLS blocks Tenant A's files)

-- Attempt direct query by file ID - should fail RLS check
SELECT * FROM tenant_app.files WHERE id = 'file-1'::UUID;
# Expected: 0 rows (RLS silently blocks, no error)

-- Attempt to INSERT into Tenant A's file context - should fail
BEGIN;
SELECT set_tenant_context('tenant-b-id'::UUID);
INSERT INTO tenant_app.case_evidence_files(tenant_id, case_id, evidence_id, file_id)
VALUES ('tenant-a-id'::UUID, 'case-1', 'ev-1', 'file-1'::UUID);
# Expected: ERROR - RLS WITH CHECK violation
ROLLBACK;
```

### 2.2 Superuser Bypass Verification

```sql
-- Even as superuser, FORCE RLS must prevent bypass
\c postgres superuser

SELECT set_tenant_context('tenant-a-id'::UUID);
SELECT COUNT(*) as file_count FROM tenant_app.files 
WHERE tenant_id = 'tenant-a-id'::UUID;
# Expected: 1 (only sees Tenant A data despite RLS being enabled)

SELECT set_tenant_context('tenant-b-id'::UUID);
SELECT COUNT(*) as file_count FROM tenant_app.files;
# Expected: 0 (FORCE RLS prevents superuser bypass)
```

---

## 3. Data Integrity Testing (45 min)

### 3.1 Constraint Validation

```sql
-- Test UNIQUE constraint on storage_key
SELECT set_tenant_context('tenant-a-id'::UUID);

INSERT INTO tenant_app.files(..., storage_key, ...) VALUES (..., 'tenants/a/files/1/doc.pdf', ...);
INSERT INTO tenant_app.files(..., storage_key, ...) VALUES (..., 'tenants/a/files/1/doc.pdf', ...);
# Expected: Duplicate key violation on uk_files_tenant_storage_key

-- Test file_type CHECK constraint
INSERT INTO tenant_app.files(..., file_type, ...) VALUES (..., 'INVALID_TYPE', ...);
# Expected: CHECK constraint violation

-- Test status CHECK constraint
INSERT INTO tenant_app.files(..., status, ...) VALUES (..., 'INVALID_STATUS', ...);
# Expected: CHECK constraint violation

-- Test scan_status CHECK constraint
UPDATE tenant_app.files SET scan_status = 'INVALID' WHERE id = 'file-1';
# Expected: CHECK constraint violation
```

### 3.2 Foreign Key Validation

```sql
-- Test ON DELETE RESTRICT on case_evidence_files
BEGIN;
INSERT INTO tenant_app.case_evidence_files(tenant_id, case_id, evidence_id, file_id)
VALUES ('tenant-a-id'::UUID, 'case-1', 'ev-1', 'file-1'::UUID);

-- Try to delete the file
DELETE FROM tenant_app.files WHERE id = 'file-1'::UUID;
# Expected: RESTRICT violation (cannot delete file while evidence references it)
ROLLBACK;

-- Test ON DELETE CASCADE on tenant
-- (Files should be deleted when tenant is deleted)
DELETE FROM tenant WHERE id = 'tenant-a-id'::UUID;
SELECT COUNT(*) FROM tenant_app.files WHERE tenant_id = 'tenant-a-id'::UUID;
# Expected: 0 (cascaded deletion works)
```

---

## 4. Audit Log Functionality (30 min)

### 4.1 Append-Only Design Verification

```sql
SELECT set_tenant_context('tenant-a-id'::UUID);

-- Insert an audit record
INSERT INTO tenant_app.file_audit_log(tenant_id, file_id, action, actor_user_id, actor_role, result_code)
VALUES ('tenant-a-id'::UUID, 'file-1'::UUID, 'UPLOAD_INTENT', 'user-1'::UUID, 'LAWYER', 'SUCCESS');

-- Try to UPDATE the record - should fail
UPDATE tenant_app.file_audit_log 
SET result_reason = 'Updated reason'
WHERE action = 'UPLOAD_INTENT';
# Expected: Should not allow update (append-only)

-- Try to DELETE the record - should fail
DELETE FROM tenant_app.file_audit_log WHERE action = 'UPLOAD_INTENT';
# Expected: Should not allow delete (append-only)
```

### 4.2 Audit Context Preservation

```sql
-- Verify extra_json structure is stored correctly
INSERT INTO tenant_app.file_audit_log(
  tenant_id, file_id, action, actor_user_id, result_code,
  extra_json
) VALUES (
  'tenant-a-id'::UUID, 'file-1'::UUID, 'UPLOAD_COMPLETE', 'user-1'::UUID, 'SUCCESS',
  '{"filename": "doc.pdf", "size": 1024, "hash": "abc123", "case_id": "case-1"}'::JSONB
);

-- Verify retrieval
SELECT extra_json->>'filename' as filename, 
       (extra_json->>'size')::BIGINT as file_size,
       extra_json->>'case_id' as case_id
FROM tenant_app.file_audit_log 
WHERE action = 'UPLOAD_COMPLETE';
# Expected: filename='doc.pdf', file_size=1024, case_id='case-1'
```

---

## 5. Performance Baseline (1 hour)

### 5.1 Query Performance with RLS

```sql
SET app.current_tenant = 'tenant-a-id'::TEXT;

-- Create 1000 test files
WITH RECURSIVE gen(i) AS (
  SELECT 1 UNION ALL SELECT i+1 FROM gen WHERE i < 1000
)
INSERT INTO tenant_app.files(id, tenant_id, file_type, filename, storage_key, file_size, status)
SELECT 
  gen_random_uuid(),
  'tenant-a-id'::UUID,
  CASE WHEN (i % 5 = 0) THEN 'EVIDENCE' 
       WHEN (i % 5 = 1) THEN 'DOCUMENT'
       WHEN (i % 5 = 2) THEN 'ATTACHMENT'
       ELSE 'EXPORT' END,
  'file_' || i || '.pdf',
  'tenants/a/cases/case-' || (i % 10) || '/files/' || gen_random_uuid()::TEXT || '/file.pdf',
  1024 + i,
  CASE WHEN (i % 3 = 0) THEN 'ACTIVE' 
       WHEN (i % 3 = 1) THEN 'VOIDED'
       ELSE 'PENDING' END
FROM gen;

-- Benchmark: List files by type (should use index)
EXPLAIN ANALYZE
SELECT id, filename, status FROM tenant_app.files 
WHERE tenant_id = 'tenant-a-id'::UUID AND file_type = 'EVIDENCE'
LIMIT 20;
# Expected: Seq Scan on idx_files_tenant_type or Index Scan
#           Total runtime < 10ms

-- Benchmark: Recent files (should use created_at index)
EXPLAIN ANALYZE
SELECT id, filename, created_at FROM tenant_app.files 
WHERE tenant_id = 'tenant-a-id'::UUID 
ORDER BY created_at DESC 
LIMIT 20;
# Expected: Index Scan on idx_files_tenant_created
#           Total runtime < 5ms

-- Benchmark: Files by status
EXPLAIN ANALYZE
SELECT id, filename, status FROM tenant_app.files 
WHERE tenant_id = 'tenant-a-id'::UUID AND status = 'ACTIVE'
LIMIT 20;
# Expected: Index Scan on idx_files_tenant_status
#           Total runtime < 5ms
```

### 5.2 Concurrent Access Test

```bash
# Run from shell (e.g., using pgbench or custom script)
# Simulate 50 concurrent users from 5 tenants, each doing:
# - 1 upload intent
# - 1 query list
# - 1 download intent

# Expected results:
# - No deadlocks
# - No transactions abort
# - P99 latency < 200ms
# - CPU utilization stable
```

---

## 6. Backup & Recovery Validation (30 min)

### 6.1 Backup Consistency

```bash
# Trigger a backup (or use existing)
pg_dump -d legalcoop_db -Fc > backup_v045_$(date +%s).dump

# Verify backup contains new tables
pg_restore -l backup_v045_*.dump | grep -E '(files|case_evidence|case_documents|dossier_items|file_audit)'

# Expected: All 5 tables listed
```

### 6.2 Point-in-Time Recovery Test

```bash
# Create a test instance and restore from backup
pg_restore -d test_db -v backup_v045_*.dump

# Verify schema matches production
psql -d test_db -c "\dt tenant_app.*"

# Verify data integrity
SELECT COUNT(*) as files_count FROM tenant_app.files;
SELECT COUNT(*) as audit_count FROM tenant_app.file_audit_log;

# Expected: Restore succeeds, row counts match
```

---

## 7. Application Integration Testing (2 hours)

### 7.1 API Endpoint Verification

```bash
# Test 1: Upload Intent
curl -X POST http://localhost:3000/api/tenant/files/upload-intent \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "filename": "evidence.pdf",
    "mimeType": "application/pdf",
    "fileSize": 1048576,
    "fileType": "EVIDENCE",
    "caseId": "case-123"
  }'
# Expected: 201 Created with uploadId, uploadUrl, uploadExpireAt

# Test 2: Upload Complete
curl -X POST http://localhost:3000/api/tenant/files/upload-complete \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "uploadId": "$uploadId",
    "finalSha256": "abc123..."
  }'
# Expected: 200 OK with fileId, status='ACTIVE'

# Test 3: Download Intent
curl -X POST http://localhost:3000/api/tenant/files/download-intent \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -d '{"fileId": "$fileId"}'
# Expected: 200 OK with downloadUrl (5min expiry)

# Test 4: List Files
curl -X GET 'http://localhost:3000/api/tenant/files?fileType=EVIDENCE&status=ACTIVE' \
  -H "Authorization: Bearer $JWT_TOKEN"
# Expected: 200 OK with paginated file list

# Test 5: Get File Detail
curl -X GET http://localhost:3000/api/tenant/files/$fileId \
  -H "Authorization: Bearer $JWT_TOKEN"
# Expected: 200 OK with file metadata

# Test 6: Delete File
curl -X DELETE http://localhost:3000/api/tenant/files/$fileId \
  -H "Authorization: Bearer $JWT_TOKEN"
# Expected: 204 No Content (soft delete)
```

### 7.2 Multi-Tenant Isolation in API

```bash
# Create two JWT tokens with different tenant_id

# Test: Tenant A uploads file
export JWT_A="token_for_tenant_a"
export JWT_B="token_for_tenant_b"

FILE_ID=$(curl -X POST ... -H "Authorization: Bearer $JWT_A" ... | jq -r '.data.fileId')

# Test: Tenant B tries to access Tenant A's file
curl -X GET http://localhost:3000/api/tenant/files/$FILE_ID \
  -H "Authorization: Bearer $JWT_B"
# Expected: 403 TENANT_ACCESS_DENIED or 404 FILE_NOT_FOUND
```

---

## 8. Monitoring & Alerting Configuration (45 min)

### 8.1 Metrics to Track

- [ ] File table size (growth trend)
- [ ] Audit log table size (growth trend)
- [ ] API endpoint latency (p50, p95, p99)
- [ ] RLS query overhead (latency delta vs non-RLS)
- [ ] Failed upload intents (REJECTED files)
- [ ] Malware detections (QUARANTINED files)
- [ ] Failed authentication attempts (result_code='FAILED' in audit log)
- [ ] Cross-tenant access attempts (alert on TENANT_ACCESS_DENIED spikes)

### 8.2 Alerts to Configure

| Alert Name | Condition | Severity | Action |
|-----------|-----------|----------|--------|
| Files_Table_Growth_Rapid | Size increase > 10 GB/day | WARNING | Check for bulk uploads |
| RLS_Query_Overhead_High | Latency increase > 15% | WARNING | Investigate index effectiveness |
| Audit_Log_Insert_Slow | INSERT latency > 10ms | ERROR | Check disk I/O, WAL settings |
| Tenant_Isolation_Breach_Attempt | TENANT_ACCESS_DENIED spike | CRITICAL | Immediate investigation + notify security |
| Malware_Detection | QUARANTINED file count > 0 | ERROR | Quarantine file, notify user |
| Upload_Failure_Rate_High | REJECTED count > 10% of uploads | WARNING | Check storage quota, MIME validation |

---

## 9. Sign-Off Checklist

**Pre-Production Go/No-Go Decision**

| Check | Status | Owner | Date | Notes |
|-------|--------|-------|------|-------|
| ✅ Schema verified (all 5 tables created) | ☐ Pass | DBA | ____ | |
| ✅ RLS isolation tested (cross-tenant access blocked) | ☐ Pass | QA | ____ | |
| ✅ Data integrity (constraints working) | ☐ Pass | DBA | ____ | |
| ✅ Audit log append-only verified | ☐ Pass | QA | ____ | |
| ✅ Query performance acceptable (< 500ms p99) | ☐ Pass | DBA | ____ | |
| ✅ API endpoints functional (6/6 working) | ☐ Pass | Backend | ____ | |
| ✅ Multi-tenant isolation in API verified | ☐ Pass | QA | ____ | |
| ✅ Backup & restore tested | ☐ Pass | DevOps | ____ | |
| ✅ Monitoring alerts configured | ☐ Pass | DevOps | ____ | |
| ✅ No critical issues found | ☐ Pass | Tech Lead | ____ | |

**Final Approval**: _________ (Tech Lead)  **Date**: _______

---

## 10. Troubleshooting Guide

| Issue | RootCause | Solution |
|-------|-----------|----------|
| "RLS policy not enforced" | app.current_tenant not set | Verify setTenantContext() called in request handler |
| "Query returns 0 rows unexpectedly" | RLS filtering out own tenant data | Check app.current_tenant vs actual tenant_id in JWT |
| "Deadlock on concurrent inserts" | Missing indexes | Verify all indexes created, rerun CREATE INDEX |
| "Audit insert slow (> 100ms)" | WAL flush performance | Check disk I/O, consider battery-backed cache |
| "File storage_key duplicate error" | Concurrent upload attempts | Ensure upload-intent generates unique fileId |

---

**Verification Completed By**: ________________  
**Date**: ________________  
**Status**: ☐ Ready for Production ☐ Needs Fixes
