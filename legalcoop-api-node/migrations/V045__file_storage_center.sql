-- V045: File Storage Center - Unified multi-tenant file asset model
-- Supports evidence, documents, attachments with WORM, retention, and audit trail

CREATE TABLE IF NOT EXISTS tenant_app.files (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  
  -- Object storage reference
  object_key            VARCHAR(512) NOT NULL,  -- e.g., tenants/{tenantId}/cases/{caseId}/files/{fileId}/{fileName}
  object_etag           VARCHAR(128),
  
  -- File metadata
  file_name             VARCHAR(255) NOT NULL,
  content_type          VARCHAR(128),
  file_size             BIGINT NOT NULL DEFAULT 0,
  
  -- Security and integrity
  sha256                VARCHAR(64),            -- SHA-256 hash for integrity verification
  
  -- File classification - EVIDENCE | DOCUMENT | ATTACHMENT | DOSSIER_ITEM
  file_type             VARCHAR(32) NOT NULL DEFAULT 'ATTACHMENT',
  
  -- Lifecycle status - PENDING | ACTIVE | SCANNED | REJECTED | QUARANTINED | VOIDED | ARCHIVED
  status                VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  
  -- Retention and destruction
  retention_until       TIMESTAMP,              -- Auto-delete before this date (if no holds)
  hold_flag             BOOLEAN DEFAULT FALSE,  -- Litigation hold / preservation flag
  
  -- Record keeping  
  created_by            VARCHAR(64),
  created_at            TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMP NOT NULL DEFAULT NOW(),
  deleted_at            TIMESTAMP,              -- Soft-delete timestamp
  
  -- Archiving (cold storage transition)
  archived_at           TIMESTAMP,
  archive_tier          VARCHAR(32),            -- HOT | COLD | ARCHIVE when transitioned
  
  -- Scanning and validation
  scan_status           VARCHAR(32) DEFAULT 'PENDING',  -- PENDING | SCANNING | CLEAN | INFECTED | FAILED
  scan_result           TEXT,                   -- Malware engine result/metadata
  scan_completed_at     TIMESTAMP,
  
  CONSTRAINT fk_files_tenant FOREIGN KEY (tenant_id)
    REFERENCES public.tenants(id) ON DELETE CASCADE
);

-- RLS: Tenant isolation
DO $$
BEGIN
  CREATE POLICY files_tenant_isolation ON tenant_app.files  
    USING (tenant_id = current_setting('app.current_tenant', true))  
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true));  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V045__file_storage_center.sql] CREATE POLICY files_tenant_isolation ON tenant_app.files: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.files ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V045__file_storage_center.sql] ALTER TABLE tenant_app.files ENABLE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;

-- Indexes for common queries
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_files_tenant_status  
    ON tenant_app.files (tenant_id, status, created_at DESC);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V045__file_storage_center.sql] CREATE INDEX IF NOT EXISTS idx_files_tenant_status: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_files_tenant_type_status    
    ON tenant_app.files (tenant_id, file_type, status);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V045__file_storage_center.sql] CREATE INDEX IF NOT EXISTS idx_files_tenant_type_status: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_files_object_key  
    ON tenant_app.files (object_key)  
    WHERE deleted_at IS NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V045__file_storage_center.sql] CREATE INDEX IF NOT EXISTS idx_files_object_key: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_files_sha256  
    ON tenant_app.files (tenant_id, sha256);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V045__file_storage_center.sql] CREATE INDEX IF NOT EXISTS idx_files_sha256: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_files_retention  
    ON tenant_app.files (tenant_id, retention_until)  
    WHERE hold_flag = FALSE AND deleted_at IS NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V045__file_storage_center.sql] CREATE INDEX IF NOT EXISTS idx_files_retention: %', SQLERRM;
END $$;

-- Audit trail table
CREATE TABLE IF NOT EXISTS tenant_app.file_audit_log (
  id                    VARCHAR(64) PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  file_id               VARCHAR(64) NOT NULL,
  action                VARCHAR(32),            -- UPLOAD_INTENT | UPLOAD_COMPLETE | DOWNLOAD | DELETE | ARCHIVE | SCAN
  actor_user_id         VARCHAR(64),
  actor_ip_addr         VARCHAR(45),
  result_code           VARCHAR(32),            -- SUCCESS | FAIL | REJECTED
  result_reason         TEXT,
  extra_json            JSONB,
  created_at            TIMESTAMP NOT NULL DEFAULT NOW(),
  
  CONSTRAINT fk_file_audit_tenant FOREIGN KEY (tenant_id)
    REFERENCES public.tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_file_audit_file FOREIGN KEY (file_id)
    REFERENCES tenant_app.files(id) ON DELETE SET NULL
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_file_audit_tenant_action  
    ON tenant_app.file_audit_log (tenant_id, action, created_at DESC);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V045__file_storage_center.sql] CREATE INDEX IF NOT EXISTS idx_file_audit_tenant_action: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_file_audit_file_id  
    ON tenant_app.file_audit_log (file_id, created_at DESC);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V045__file_storage_center.sql] CREATE INDEX IF NOT EXISTS idx_file_audit_file_id: %', SQLERRM;
END $$;

-- Permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.files TO legalcoop;
GRANT SELECT, INSERT ON tenant_app.file_audit_log TO legalcoop;
