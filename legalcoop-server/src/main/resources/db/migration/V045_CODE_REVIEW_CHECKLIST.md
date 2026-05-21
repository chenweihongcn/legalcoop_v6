# V045 Migration Code Review Checklist

**Created**: 2026-04-09  
**Status**: In Progress  
**Target Completion**: Week 2  
**Reviewers**: DBA, Backend Lead, Security Engineer

---

## 1. SQL DDL 逐表审核

### 1.1 tenant_app.files（主表）

- [ ] **Primary Key**: UUID with gen_random_uuid() ✅
- [ ] **Tenant Isolation**: tenant_id NOT NULL ✅
  - Foreign key to tenant(id) exists
  - ON DELETE CASCADE configured
  
- [ ] **File Type Constraints**: 
  - [x] CHECK constraint covers: EVIDENCE, DOCUMENT, ATTACHMENT, EXPORT, TEMP
  - [x] No uncovered types
  
- [ ] **State Machine**: 
  - [x] Status CHECK includes: PENDING → ACTIVE → SCANNED → VOIDED → ARCHIVED
  - [x] Also covers: REJECTED (validation failure), QUARANTINED (malware)
  - [x] No orphan states
  
- [ ] **Encryption Fields**:
  - [x] encryption_key_id VARCHAR(256) - sufficient for KMS ARN
  - [x] encryption_algorithm DEFAULT 'AES-256-GCM'
  - [ ] **Question**: Should we add encrypted_metadata BOOL flag to track which fields are encrypted?
  
- [ ] **Verification Fields**:
  - [x] verified_at TIMESTAMP - immutable once set (app layer enforces)
  - [x] sha256_hash VARCHAR(64) - correct for hex SHA-256
  - [ ] **Concern**: Database constraint cannot prevent hash modification. Recommend:
    ```sql
    ALTER TABLE tenant_app.files ADD CONSTRAINT chk_verified_hash
      CHECK (verified_at IS NULL OR sha256_hash IS NOT NULL);
    ```
  
- [ ] **Lifecycle Fields**:
  - [x] deleted_at for soft-delete tracking
  - [x] retention_days INT (days precision sufficient)
  - [x] hold_flag for litigation preservation
  - [ ] **Suggestion**: Add hold_reason VARCHAR(500) for audit clarity
  
- [ ] **Audit Trail**:
  - [x] uploaded_by_user_id, uploaded_by_ip_addr
  - [ ] **Missing**: updated_by_user_id, updated_by_ip_addr (for file metadata updates)
  
- [ ] **Indexes**:
  - [x] uk_files_tenant_storage_key - prevents duplicate storage keys per tenant
  - [x] idx_files_tenant_status - query by status (auto-cleanup, listing)
  - [x] idx_files_tenant_type - query by file type
  - [x] idx_files_tenant_created - recent files listing
  - [x] idx_files_verified_at - evidence reports
  - [x] idx_files_hold_flag - litigation hold reporting
  - [ ] **Missing**: Consider adding idx_files_deleted_at for soft-delete recovery

### 1.2 tenant_app.case_evidence_files（关联表）

- [ ] **Relationship**: M:M (Case ← Evidence ← File) ✅
- [ ] **Primary Key**: UUID ✅
- [ ] **Foreign Keys**:
  - [x] tenant_id → tenant(id) ON DELETE CASCADE
  - [x] file_id → files(id) ON DELETE RESTRICT (prevent accidental orphaning)
  - [ ] **Question**: Should evidence_id, case_id have explicit FK constraints to case/evidence tables?
  
- [ ] **Unique Constraint**: 
  - [x] uk_evidence_file(tenant_id, evidence_id, file_id)
  - [x] Prevents duplicate evidence-file bindings
  
- [ ] **Application-Level Check**:
  - [ ] **TODO**: Add CHECK constraint or trigger to ensure file_type = 'EVIDENCE'
    ```sql
    ALTER TABLE tenant_app.case_evidence_files ADD CONSTRAINT chk_evidence_file_type
      CHECK (
        (SELECT file_type FROM tenant_app.files WHERE id = file_id) = 'EVIDENCE'
      );
    ```

### 1.3 tenant_app.case_documents（版本管理表）

- [ ] **Relationship**: 1:M (Case ← Document ← File versions) ✅
- [ ] **Version Support**: 
  - [x] doc_version INT tracks versions
  - [x] file_id links to current version
  - [ ] **Missing**: Need document_history table or file_version table to track previous versions?
    - Current design: latest version overwrites, old versions lost
    - Recommendation: Add document_version_history table for complete audit trail
  
- [ ] **Publication State**:
  - [x] published BOOLEAN
  - [x] published_at TIMESTAMP
  - [x] Allows "draft vs published" state machine
  
- [ ] **Unique Constraint**:
  - [x] uk_document(tenant_id, case_id, document_code, doc_version)
  - [x] Prevents duplicate code-version pairs
  - [ ] **Question**: Should older versions be read-only? Add status field?

### 1.4 tenant_app.dossier_items（卷宗表）

- [ ] **Basic Structure**: ✅
  - [x] tenant_id, case_id, dossier_code for grouping
  - [x] item_name, file_id for content
  - [x] item_order for sequencing
  
- [ ] **File Type Constraint**:
  - [ ] **Missing**: Add CHECK/trigger to ensure file_type IN ('DOCUMENT', 'ATTACHMENT')

### 1.5 tenant_app.file_audit_log（审计表）

- [ ] **Append-Only Design**: ✅
  - [x] id UUID PRIMARY KEY (immutable)
  - [x] No UPDATE trigger (prevents modification)
  - [x] created_at DEFAULT NOW() (immutable timestamp)
  - [ ] **Recommendation**: Add `CREATED_AT` NOT NULL and consider `IMMUTABLE` tag on table
  
- [ ] **Action Enum**:
  - [x] Covers: UPLOAD_INTENT, UPLOAD_COMPLETE, DOWNLOAD, VOIDED, ARCHIVED, SCAN, HARD_DELETE, RECOVER
  - [ ] **Missing**: ADD_TO_CASE, REMOVE_FROM_CASE, PUBLISH, UNPUBLISH?
  
- [ ] **Actor Information**:
  - [x] actor_user_id, actor_role, actor_ip_addr, actor_user_agent
  - [ ] **Concern**: IP addr could be NULL for internal API calls. Add `ip_classification` field? (INTERNAL, EXTERNAL, UNKNOWN)
  
- [ ] **Result Tracking**:
  - [x] result_code (SUCCESS, FAILED, REJECTED)
  - [x] result_reason for detailed error messages
  - [ ] **Suggestion**: Add result_details JSONB for structured error info (error_code, error_message, stack_trace_hash)
  
- [ ] **Extra Context**:
  - [x] extra_json JSONB for flexibility
  - [ ] **Schema Recommendation**:
    ```json
    {
      "filename": "...",
      "size": 12345,
      "hash": "sha256:...",
      "case_id": "...",
      "retention_days": 2555,
      "scan_status": "CLEAN|INFECTED|FAILED",
      "event_correlation_id": "...",
      "api_version": "v1",
      "client_version": "...",
      "request_duration_ms": 123
    }
    ```
  
- [ ] **Indexes**:
  - [x] idx_audit_tenant_file - query by file
  - [x] idx_audit_tenant_action - query by action type
  - [x] idx_audit_actor - query by user
  - [x] idx_audit_result - query by result code
  - [ ] **Missing**: idx_audit_created_at for time-range queries (compliance export)

---

## 2. 关联表外键完整性

| From Table | FK Column | To Table | Status | Comment |
|-----------|-----------|----------|--------|---------|
| case_evidence_files | file_id | files | ✅ | ON DELETE RESTRICT |
| case_documents | file_id | files | ✅ | ON DELETE RESTRICT |
| dossier_items | file_id | files | ✅ | ON DELETE RESTRICT |
| file_audit_log | file_id | files | ✅ | ON DELETE CASCADE (audit trails follow) |
| ❌ | evidence_id | (need FK) | ❌ | **Missing**: No table reference |
| ❌ | case_id | (need FK) | ❌ | **Missing**: No table reference |

**Recommendation**: 
```sql
-- If case_evidence_files has real FK constraints:
ALTER TABLE tenant_app.case_evidence_files 
  ADD CONSTRAINT fk_evidence FOREIGN KEY (tenant_id, evidence_id) REFERENCES ... ON DELETE RESTRICT;
  
ALTER TABLE tenant_app.case_evidence_files 
  ADD CONSTRAINT fk_case FOREIGN KEY (tenant_id, case_id) REFERENCES ... ON DELETE RESTRICT;
```

---

## 3. 审计表防篡改验证

- [ ] **No UPDATE/DELETE Triggers**: 
  - [x] Append-only design (no modifcation triggers)
  - [ ] **Add Safety Trigger**:
    ```sql
    CREATE TRIGGER audit_log_immutable BEFORE UPDATE ON tenant_app.file_audit_log
    FOR EACH ROW RAISE EXCEPTION 'Audit logs are immutable';
    
    CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON tenant_app.file_audit_log
    FOR EACH ROW RAISE EXCEPTION 'Audit logs cannot be deleted';
    ```

- [ ] **Backup Strategy**:
  - [ ] **TODO**: Implement archival of audit logs > 1 year to cold storage
  - [ ] **TODO**: Add export function for compliance reports

- [ ] **Hash Chain Verification** (optional but recommended):
  - [ ] **TODO**: Add previous_entry_hash field to chain consecutive audit records?

---

## 4. RLS 策略完整性

| Table | Policy Name | Condition | Status | Notes |
|-------|------------|-----------|--------|-------|
| files | tenant_isolation_policy | tenant_id = current_tenant | ✅ | Both USING & WITH CHECK |
| case_evidence_files | evidence_files_isolation | tenant_id = current_tenant | ✅ | ✅ |
| case_documents | documents_isolation | tenant_id = current_tenant | ✅ | ✅ |
| dossier_items | dossier_items_isolation | tenant_id = current_tenant | ✅ | ✅ |
| file_audit_log | audit_log_isolation | tenant_id = current_tenant | ✅ | ✅ |

- [ ] **FORCE ROW LEVEL SECURITY**: ✅ Applied to all tables

- [ ] **Testing Required**:
  - [ ] Verify superuser cannot bypass RLS (FORCE applied)
  - [ ] Verify SELECT/INSERT/UPDATE/DELETE all respect RLS
  - [ ] Verify tenant context propagates through transactions

---

## 5. 数据迁移计划

### 5.1 Pre-Migration Checklist

- [ ] Backup production database (full + WAL)
- [ ] Enable logical replication for verification
- [ ] Disable application writes (maintenance window)
- [ ] Run migration on staging first (full validation)

### 5.2 Migration Steps

1. **Execute Forward Script** (V045__file_storage_system.sql)
   - [ ] All 5 tables created
   - [ ] All indexes created
   - [ ] All policies enabled
   - [ ] All helper functions compiled

2. **Verify Schema**
   - [ ] Run verification queries (see Part 8 of migration SQL)
   - [ ] Check RLS is FORCE enabled
   - [ ] Verify UNIQUE constraints are in place

3. **Data Population** (if migrating from old system)
   - [ ] Map old file records to new tenant_app.files
   - [ ] Update storage_key format to: tenants/{tenantId}/cases/{caseId}/files/{fileId}/{filename}
   - [ ] Verify sha256_hash migrated correctly
   - [ ] Populate audit log retroactively (if available)

4. **Post-Migration Validation**
   - [ ] Test RLS isolation (Tenant A cannot see Tenant B data)
   - [ ] Test new file uploads with complete flow
   - [ ] Test query performance with RLS + new indexes
   - [ ] Verify audit logging works

### 5.3 Rollback Plan

- [ ] Keep rollback script ready (V045__..._ROLLBACK.sql)
- [ ] If critical issues found, execute rollback within 5 min
- [ ] Restore from pre-migration backup
- [ ] Re-analyze and fix, then retry

---

## 6. 性能基准测试

### 6.1 Tests to Run

- [ ] **Index Effectiveness**:
  ```sql
  -- Query by tenant + status (common operation)
  EXPLAIN ANALYZE 
  SELECT * FROM tenant_app.files 
  WHERE tenant_id = '...' AND status = 'ACTIVE' 
  LIMIT 20;
  ```
  Expected: Index Scan on idx_files_tenant_status

- [ ] **RLS Overhead**:
  ```sql
  -- Measure latency difference with/without RLS
  -- With RLS: SELECT ... FROM files (should use RLS policy)
  -- Overhead should be < 5% for simple queries
  ```

- [ ] **Concurrent Access**:
  ```sql
  -- Simulate 10 tenants, 50 concurrent users each
  -- 500 simultaneous file upload intents
  -- Monitor: connection pool, transaction locks, CPU
  ```

- [ ] **Audit Log Write Performance**:
  ```sql
  -- Insert 10K audit records
  -- Monitor: INSERT latency, WAL throughput
  -- Should complete in < 5 seconds
  ```

### 6.2 Acceptance Criteria

- [ ] All queries execute within SLA (p99 < 500ms)
- [ ] RLS overhead ≤ 5% vs unencrypted queries
- [ ] Concurrent writes do not deadlock
- [ ] Audit log insertions < 1ms per record

---

## 7. Code Review Sign-Off

| Role | Name | Status | Date | Notes |
|------|------|--------|------|-------|
| DBA | _______ | ☐ Reviewed | _____ | ☐ Approved ☐ Needs Changes |
| Backend Lead | _______ | ☐ Reviewed | _____ | ☐ Approved ☐ Needs Changes |
| Security | _______ | ☐ Reviewed | _____ | ☐ Approved ☐ Needs Changes |
| QA | _______ | ☐ Reviewed | _____ | ☐ Approved ☐ Needs Changes |

---

## 8. Issues & Action Items

| Issue | Priority | Owner | Target Fix | Status |
|-------|----------|-------|-----------|--------|
| Missing encrypted_metadata flag | Medium | DBA | Week 1 | ☐ |
| Need document_version_history table | Medium | DBA | Week 1 | ☐ |
| Missing hash immutability constraint | High | Security | Week 1 | ☐ |
| Add audit log immutability trigger | High | DBA | Week 1 | ☐ |
| RLS bypass testing needed | High | QA | Week 2 | ☐ |

---

**Next Steps**: 
1. Assign reviewers(sign-off on each role)
2. Run staging migration
3. Execute performance tests
4. Address any "Needs Changes" items
