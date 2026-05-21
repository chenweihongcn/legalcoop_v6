-- V058: Document versioning hard constraints and tenant isolation hardening
-- Goal:
-- 1) Ensure tenant_app.documents baseline schema exists and is hardened for soft delete and publish lock
-- 2) Introduce append-only tenant_app.document_versions for immutable history
-- 3) Enforce RLS + FORCE RLS on both tables

CREATE TABLE IF NOT EXISTS tenant_app.documents (
  id                 VARCHAR(64) PRIMARY KEY,
  tenant_id          VARCHAR(64) NOT NULL,
  case_id            VARCHAR(64) NOT NULL,
  title              VARCHAR(500) NOT NULL,
  document_type      VARCHAR(64) NOT NULL DEFAULT 'OTHER',
  source             VARCHAR(64) NOT NULL DEFAULT 'SELF_DRAFTED',
  category           VARCHAR(64) NOT NULL DEFAULT 'other',
  status             VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  summary            TEXT,
  file_id            VARCHAR(64),
  file_name          VARCHAR(500),
  file_content_type  VARCHAR(128),
  file_size          BIGINT DEFAULT 0,
  version            INT NOT NULL DEFAULT 1,
  is_published       BOOLEAN NOT NULL DEFAULT FALSE,
  published_at       TIMESTAMP,
  delete_reason      VARCHAR(255),
  deleted_at         TIMESTAMP,
  archive_section    VARCHAR(64),
  created_by         VARCHAR(64),
  created_at         TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMP NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_documents_tenant FOREIGN KEY (tenant_id)
    REFERENCES public.tenants(id) ON DELETE CASCADE
);

DO $$
BEGIN
  ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT FALSE;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS is: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS published_at TIMESTAMP;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS pu: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS delete_reason VARCHAR(255);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS de: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS de: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS archive_section VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS ar: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS ve: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS up: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_documents_tenant_case  
    ON tenant_app.documents(tenant_id, case_id, updated_at DESC);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] CREATE INDEX IF NOT EXISTS idx_documents_tenant_case: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_documents_tenant_status  
    ON tenant_app.documents(tenant_id, status, updated_at DESC)  
    WHERE deleted_at IS NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] CREATE INDEX IF NOT EXISTS idx_documents_tenant_status: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_documents_tenant_doc_type  
    ON tenant_app.documents(tenant_id, document_type, updated_at DESC)  
    WHERE deleted_at IS NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] CREATE INDEX IF NOT EXISTS idx_documents_tenant_doc_type: %', SQLERRM;
END $$;

CREATE TABLE IF NOT EXISTS tenant_app.document_versions (
  id                 VARCHAR(64) PRIMARY KEY,
  tenant_id          VARCHAR(64) NOT NULL,
  case_id            VARCHAR(64) NOT NULL,
  document_id        VARCHAR(64) NOT NULL,
  version_no         INT NOT NULL,
  title              VARCHAR(500) NOT NULL,
  document_type      VARCHAR(64) NOT NULL,
  source             VARCHAR(64) NOT NULL,
  category           VARCHAR(64) NOT NULL,
  status             VARCHAR(32) NOT NULL,
  summary            TEXT,
  file_id            VARCHAR(64),
  file_name          VARCHAR(500),
  file_content_type  VARCHAR(128),
  file_size          BIGINT DEFAULT 0,
  is_published       BOOLEAN NOT NULL DEFAULT FALSE,
  published_at       TIMESTAMP,
  created_by         VARCHAR(64),
  created_at         TIMESTAMP NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_doc_versions_tenant FOREIGN KEY (tenant_id)
    REFERENCES public.tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_doc_versions_doc FOREIGN KEY (document_id)
    REFERENCES tenant_app.documents(id) ON DELETE CASCADE,
  CONSTRAINT uk_doc_versions UNIQUE (tenant_id, document_id, version_no)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_doc_versions_tenant_case_doc  
    ON tenant_app.document_versions(tenant_id, case_id, document_id, version_no DESC);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] CREATE INDEX IF NOT EXISTS idx_doc_versions_tenant_case_doc: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_doc_versions_tenant_created  
    ON tenant_app.document_versions(tenant_id, created_at DESC);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] CREATE INDEX IF NOT EXISTS idx_doc_versions_tenant_created: %', SQLERRM;
END $$;

-- Backfill current documents into immutable versions table (idempotent)
INSERT INTO tenant_app.document_versions (
  id, tenant_id, case_id, document_id, version_no,
  title, document_type, source, category, status, summary,
  file_id, file_name, file_content_type, file_size,
  is_published, published_at, created_by, created_at
)
SELECT
  'DOCV-' || substr(md5(d.id || ':' || COALESCE(d.version::text, '1')), 1, 16) AS id,
  d.tenant_id,
  d.case_id,
  d.id AS document_id,
  COALESCE(d.version, 1) AS version_no,
  d.title,
  COALESCE(d.document_type, 'OTHER') AS document_type,
  COALESCE(d.source, 'SELF_DRAFTED') AS source,
  COALESCE(d.category, 'other') AS category,
  COALESCE(d.status, 'DRAFT') AS status,
  d.summary,
  d.file_id,
  d.file_name,
  d.file_content_type,
  COALESCE(d.file_size, 0),
  COALESCE(d.is_published, FALSE),
  d.published_at,
  d.created_by,
  COALESCE(d.updated_at, d.created_at, NOW())
FROM tenant_app.documents d
ON CONFLICT (tenant_id, document_id, version_no) DO NOTHING;

DO $$
BEGIN
  ALTER TABLE tenant_app.documents ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.documents ENABLE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.documents FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.documents FORCE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.document_versions ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.document_versions ENABLE ROW LEVEL SE: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.document_versions FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] ALTER TABLE tenant_app.document_versions FORCE ROW LEVEL SEC: %', SQLERRM;
END $$;

DO $$
BEGIN
  DROP POLICY IF EXISTS p_documents_tenant_isolation ON tenant_app.documents;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] DROP POLICY IF EXISTS p_documents_tenant_isolation ON tenant: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY p_documents_tenant_isolation ON tenant_app.documents  
    USING (tenant_id = current_setting('app.current_tenant', true))  
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true));  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] CREATE POLICY p_documents_tenant_isolation ON tenant_app.doc: %', SQLERRM;
END $$;

DO $$
BEGIN
  DROP POLICY IF EXISTS p_document_versions_tenant_isolation ON tenant_app.document_versions;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] DROP POLICY IF EXISTS p_document_versions_tenant_isolation O: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY p_document_versions_tenant_isolation ON tenant_app.document_versions  
    USING (tenant_id = current_setting('app.current_tenant', true))  
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true));  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V058__document_versioning_hard_constraints.sql] CREATE POLICY p_document_versions_tenant_isolation ON tenant: %', SQLERRM;
END $$;

-- Append-only protection: version history rows are immutable.
CREATE OR REPLACE FUNCTION tenant_app.fn_document_versions_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'tenant_app.document_versions is append-only';
END;
$$;

DROP TRIGGER IF EXISTS trg_document_versions_immutable ON tenant_app.document_versions;
CREATE TRIGGER trg_document_versions_immutable
BEFORE UPDATE OR DELETE ON tenant_app.document_versions
FOR EACH ROW EXECUTE FUNCTION tenant_app.fn_document_versions_immutable();

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.documents TO legalcoop;
GRANT SELECT, INSERT ON tenant_app.document_versions TO legalcoop;
