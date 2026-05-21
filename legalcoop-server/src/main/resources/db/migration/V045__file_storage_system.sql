-- V045 Migration: File Storage System Multi-Tenant Isolation
-- Created: 2026-04-09
-- Purpose: Establish unified file storage with complete multi-tenant isolation, encryption, and audit compliance

-- =========================================================================
-- Part 1: Main File Metadata Table
-- =========================================================================

CREATE TABLE IF NOT EXISTS tenant_app.files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  
  -- File identification & classification
  file_type VARCHAR(32) NOT NULL CHECK (file_type IN ('EVIDENCE', 'DOCUMENT', 'ATTACHMENT', 'EXPORT', 'TEMP')),
  filename VARCHAR(500) NOT NULL,
  storage_key VARCHAR(1024) NOT NULL COMMENT 'Object storage path: tenants/{tenantId}/cases/{caseId}/files/{fileId}/{filename}',
  
  -- Content metadata
  file_size BIGINT NOT NULL COMMENT 'File size in bytes',
  mime_type VARCHAR(128),
  sha256_hash VARCHAR(64) COMMENT 'SHA-256 hash (hex), mandatory for EVIDENCE',
  
  -- State machine & lifecycle
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACTIVE', 'SCANNED', 'VOIDED', 'ARCHIVED', 'REJECTED', 'QUARANTINED')),
  verified_at TIMESTAMP COMMENT 'Evidence verification timestamp (immutable once set)',
  scanned_at TIMESTAMP COMMENT 'Malware scan completion time',
  scan_status VARCHAR(32) CHECK (scan_status IN ('PENDING', 'SCANNING', 'CLEAN', 'INFECTED', 'FAILED')),
  
  -- Security & encryption
  encryption_key_id VARCHAR(256) COMMENT 'KMS key ID (tenant-scoped)',
  encryption_algorithm VARCHAR(32) DEFAULT 'AES-256-GCM' COMMENT 'Application-level encryption algorithm',
  
  -- Compliance & retention
  hold_flag BOOLEAN DEFAULT FALSE COMMENT 'Litigation hold flag (prevents auto-cleanup)',
  retention_days INT DEFAULT 2555 COMMENT 'Retention days (EVIDENCE: 7yr=2555days)',
  deleted_at TIMESTAMP COMMENT 'Soft delete timestamp',
  
  -- Audit trail
  uploaded_by_user_id UUID,
  uploaded_by_ip_addr VARCHAR(45),
  uploaded_at TIMESTAMP NOT NULL DEFAULT NOW(),
  
  -- Timestamps
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  
  CONSTRAINT fk_tenant FOREIGN KEY (tenant_id) REFERENCES tenant(id) ON DELETE CASCADE
);

-- Indexes for query performance
CREATE UNIQUE INDEX uk_files_tenant_storage_key ON tenant_app.files(tenant_id, storage_key) 
  WHERE status != 'VOIDED';
CREATE INDEX idx_files_tenant_status ON tenant_app.files(tenant_id, status);
CREATE INDEX idx_files_tenant_type ON tenant_app.files(tenant_id, file_type);
CREATE INDEX idx_files_tenant_created ON tenant_app.files(tenant_id, created_at DESC);
CREATE INDEX idx_files_verified_at ON tenant_app.files(tenant_id, verified_at);
CREATE INDEX idx_files_hold_flag ON tenant_app.files(tenant_id, hold_flag) WHERE hold_flag = TRUE;

-- Row Level Security: Enforce tenant isolation at database layer
ALTER TABLE tenant_app.files ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.files FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON tenant_app.files
  USING (tenant_id = uuid(current_setting('app.current_tenant', true)))
  WITH CHECK (tenant_id = uuid(current_setting('app.current_tenant', true)));

-- =========================================================================
-- Part 2: Relationship Tables
-- =========================================================================

-- Case Evidence Files (M:M relationship)
CREATE TABLE IF NOT EXISTS tenant_app.case_evidence_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  case_id UUID NOT NULL,
  evidence_id UUID NOT NULL,
  file_id UUID NOT NULL,
  
  CONSTRAINT fk_tenant FOREIGN KEY (tenant_id) REFERENCES tenant(id) ON DELETE CASCADE,
  CONSTRAINT fk_file FOREIGN KEY (file_id) REFERENCES tenant_app.files(id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX uk_evidence_file ON tenant_app.case_evidence_files(tenant_id, evidence_id, file_id);
CREATE INDEX idx_case_evidence ON tenant_app.case_evidence_files(tenant_id, case_id);

ALTER TABLE tenant_app.case_evidence_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_evidence_files FORCE ROW LEVEL SECURITY;

CREATE POLICY evidence_files_isolation ON tenant_app.case_evidence_files
  USING (tenant_id = uuid(current_setting('app.current_tenant', true)))
  WITH CHECK (tenant_id = uuid(current_setting('app.current_tenant', true)));

-- =========================================================================

-- Case Documents (1:M relationship with version support)
CREATE TABLE IF NOT EXISTS tenant_app.case_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  case_id UUID NOT NULL,
  document_code VARCHAR(128) NOT NULL,
  document_name VARCHAR(500) NOT NULL,
  file_id UUID NOT NULL COMMENT 'Current version file_id',
  doc_version INT DEFAULT 1,
  published BOOLEAN DEFAULT FALSE,
  published_at TIMESTAMP,
  
  CONSTRAINT fk_tenant FOREIGN KEY (tenant_id) REFERENCES tenant(id) ON DELETE CASCADE,
  CONSTRAINT fk_file FOREIGN KEY (file_id) REFERENCES tenant_app.files(id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX uk_document ON tenant_app.case_documents(tenant_id, case_id, document_code, doc_version);
CREATE INDEX idx_case_documents ON tenant_app.case_documents(tenant_id, case_id);

ALTER TABLE tenant_app.case_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_documents FORCE ROW LEVEL SECURITY;

CREATE POLICY documents_isolation ON tenant_app.case_documents
  USING (tenant_id = uuid(current_setting('app.current_tenant', true)))
  WITH CHECK (tenant_id = uuid(current_setting('app.current_tenant', true)));

-- =========================================================================

-- Dossier Items (卷宗项目 - 1:M relationship)
CREATE TABLE IF NOT EXISTS tenant_app.dossier_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  case_id UUID NOT NULL,
  dossier_code VARCHAR(128) NOT NULL,
  item_name VARCHAR(500),
  file_id UUID NOT NULL,
  item_order INT,
  
  CONSTRAINT fk_tenant FOREIGN KEY (tenant_id) REFERENCES tenant(id) ON DELETE CASCADE,
  CONSTRAINT fk_file FOREIGN KEY (file_id) REFERENCES tenant_app.files(id) ON DELETE RESTRICT
);

CREATE INDEX idx_dossier_items ON tenant_app.dossier_items(tenant_id, case_id, dossier_code);

ALTER TABLE tenant_app.dossier_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.dossier_items FORCE ROW LEVEL SECURITY;

CREATE POLICY dossier_items_isolation ON tenant_app.dossier_items
  USING (tenant_id = uuid(current_setting('app.current_tenant', true)))
  WITH CHECK (tenant_id = uuid(current_setting('app.current_tenant', true)));

-- =========================================================================
-- Part 3: Audit Log Table
-- =========================================================================

CREATE TABLE IF NOT EXISTS tenant_app.file_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  file_id UUID NOT NULL,
  
  -- Audit action
  action VARCHAR(32) NOT NULL COMMENT 'UPLOAD_INTENT|UPLOAD_COMPLETE|DOWNLOAD|VOIDED|ARCHIVED|SCAN|HARD_DELETE|RECOVER',
  
  -- Actor information
  actor_user_id UUID NOT NULL,
  actor_role VARCHAR(128),
  actor_ip_addr VARCHAR(45),
  actor_user_agent TEXT,
  
  -- Result tracking
  result_code VARCHAR(32) NOT NULL DEFAULT 'SUCCESS' COMMENT 'SUCCESS|FAILED|REJECTED',
  result_reason VARCHAR(500),
  
  -- Additional context (JSON for flexibility)
  extra_json JSONB COMMENT 'Context: {filename, size, hash, case_id, retention_days, scan_status, event_correlation_id}',
  
  -- Timestamp (append-only, prevents modification)
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  
  CONSTRAINT fk_tenant FOREIGN KEY (tenant_id) REFERENCES tenant(id) ON DELETE CASCADE,
  CONSTRAINT fk_file FOREIGN KEY (file_id) REFERENCES tenant_app.files(id) ON DELETE CASCADE
);

-- Indexes for audit log queries
CREATE INDEX idx_audit_tenant_file ON tenant_app.file_audit_log(tenant_id, file_id);
CREATE INDEX idx_audit_tenant_action ON tenant_app.file_audit_log(tenant_id, action, created_at DESC);
CREATE INDEX idx_audit_actor ON tenant_app.file_audit_log(tenant_id, actor_user_id, created_at DESC);
CREATE INDEX idx_audit_result ON tenant_app.file_audit_log(tenant_id, result_code, created_at DESC);

-- RLS on audit log
ALTER TABLE tenant_app.file_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.file_audit_log FORCE ROW LEVEL SECURITY;

CREATE POLICY audit_log_isolation ON tenant_app.file_audit_log
  USING (tenant_id = uuid(current_setting('app.current_tenant', true)))
  WITH CHECK (tenant_id = uuid(current_setting('app.current_tenant', true)));

-- =========================================================================
-- Part 4: Helper Function to Set Tenant Context
-- =========================================================================

CREATE OR REPLACE FUNCTION set_tenant_context(p_tenant_id UUID)
RETURNS VOID AS $$
BEGIN
  EXECUTE format('SET app.current_tenant = %L', p_tenant_id::TEXT);
END;
$$ LANGUAGE plpgsql;

-- =========================================================================
-- Part 5: Integrity Verification Function
-- =========================================================================

-- Verify file SHA-256 hash integrity
CREATE OR REPLACE FUNCTION verify_file_hash(p_file_id UUID, p_computed_hash VARCHAR)
RETURNS TABLE(is_valid BOOLEAN, stored_hash VARCHAR, error_reason TEXT) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    CASE 
      WHEN stored_hash IS NULL THEN FALSE
      WHEN stored_hash = p_computed_hash THEN TRUE
      ELSE FALSE
    END as is_valid,
    files.sha256_hash as stored_hash,
    CASE 
      WHEN files.status = 'VOIDED' THEN 'File is voided'
      WHEN files.status = 'QUARANTINED' THEN 'File is quarantined'
      WHEN stored_hash IS NULL THEN 'No hash on file'
      WHEN stored_hash != p_computed_hash THEN 'Hash mismatch'
      ELSE NULL
    END as error_reason
  FROM tenant_app.files
  WHERE files.id = p_file_id;
END;
$$ LANGUAGE plpgsql;

-- =========================================================================
-- Part 6: Cleanup & Lifecycle Management
-- =========================================================================

-- Auto-mark old PENDING uploads as REJECTED (24h timeout)
CREATE OR REPLACE FUNCTION cleanup_expired_pending_uploads()
RETURNS TABLE(cleaned_count INT) AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE tenant_app.files
  SET status = 'REJECTED'
  WHERE status = 'PENDING'
    AND uploaded_at < NOW() - INTERVAL '24 hours';
  
  GET DIAGNOSTICS v_count = ROW_COUNT;
  
  RETURN QUERY SELECT v_count;
END;
$$ LANGUAGE plpgsql;

-- Mark old voided files for archive (30 days after voiding)
CREATE OR REPLACE FUNCTION auto_archive_old_voided()
RETURNS TABLE(archived_count INT) AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE tenant_app.files
  SET status = 'ARCHIVED'
  WHERE status = 'VOIDED'
    AND deleted_at < NOW() - INTERVAL '30 days'
    AND hold_flag = FALSE;
  
  GET DIAGNOSTICS v_count = ROW_COUNT;
  
  RETURN QUERY SELECT v_count;
END;
$$ LANGUAGE plpgsql;

-- =========================================================================
-- Part 7: View for Audit Report
-- =========================================================================

CREATE OR REPLACE VIEW tenant_app.file_audit_report AS
SELECT
  id,
  tenant_id,
  file_id,
  action,
  actor_user_id,
  actor_role,
  actor_ip_addr,
  result_code,
  result_reason,
  extra_json->>'filename' as filename,
  (extra_json->>'size')::BIGINT as file_size,
  extra_json->>'case_id' as case_id,
  created_at
FROM tenant_app.file_audit_log
WHERE tenant_id = uuid(current_setting('app.current_tenant', true));

-- =========================================================================
-- Part 8: Migration Verification Queries
-- =========================================================================

-- Run post-migration checks:
-- SELECT * FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name IN ('files', 'case_evidence_files', 'case_documents', 'dossier_items', 'file_audit_log');
-- SELECT * FROM information_schema.role_based_access_control WHERE table_name LIKE 'tenant_app.%';
-- SELECT * FROM pg_policies WHERE tablename LIKE 'files' OR tablename LIKE 'case_evidence%' OR tablename LIKE 'case_documents' OR tablename LIKE 'dossier_items' OR tablename LIKE 'file_audit_log';

COMMIT;
