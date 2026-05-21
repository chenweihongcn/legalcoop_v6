-- V20260401_0100: Archive snapshots for document archive (文档归档) subsystem

-- ═══ archive_snapshots: 文档快照归档记录 ═══
CREATE TABLE IF NOT EXISTS tenant_app.archive_snapshots (
    id                  VARCHAR(40)  PRIMARY KEY,
    tenant_id           VARCHAR(40)  NOT NULL,
    case_id             VARCHAR(40)  NOT NULL,
    archive_name        VARCHAR(200) NOT NULL,
    archive_type        VARCHAR(32)  NOT NULL DEFAULT 'STAGE',
    -- STAGE = 阶段归档, FINAL = 终局归档
    process_stage       VARCHAR(64),
    -- e.g. INVESTIGATION, LITIGATION, EXECUTION, SETTLEMENT
    status              VARCHAR(32)  NOT NULL DEFAULT 'PENDING',
    -- PENDING → BUILDING → COMPLETED → SEALED; or FAILED
    file_manifest       JSONB        NOT NULL DEFAULT '[]'::jsonb,
    -- [{docId, title, docType, section, fileId, sha256, size, snapshotAt}]
    completeness        JSONB        NOT NULL DEFAULT '{}'::jsonb,
    -- {total, included, missing[], score}
    compiled_pdf_file_id VARCHAR(40),
    total_size_bytes    BIGINT       NOT NULL DEFAULT 0,
    manifest_sha256     VARCHAR(64),
    retention_years     INT          NOT NULL DEFAULT 10,
    retention_expires   TIMESTAMPTZ,
    sealed              BOOLEAN      NOT NULL DEFAULT FALSE,
    sealed_at           TIMESTAMPTZ,
    sealed_by           VARCHAR(40),
    remark              TEXT,
    created_by          VARCHAR(40)  NOT NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_asnap_tenant_case
    ON tenant_app.archive_snapshots(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_asnap_type_status
    ON tenant_app.archive_snapshots(archive_type, status);
CREATE INDEX IF NOT EXISTS idx_asnap_created
    ON tenant_app.archive_snapshots(created_at DESC);

-- RLS
ALTER TABLE tenant_app.archive_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.archive_snapshots FORCE ROW LEVEL SECURITY;
CREATE POLICY p_asnap_tenant ON tenant_app.archive_snapshots
    USING (tenant_id = current_setting('app.current_tenant', true));
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.archive_snapshots TO lc_app;

-- ═══ documents: add archive_section column for dossier structure ═══
ALTER TABLE tenant_app.documents
    ADD COLUMN IF NOT EXISTS archive_section VARCHAR(64);
-- Values: LITIGATION, EVIDENCE, EXECUTION, FINANCIAL, CORRESPONDENCE, MISC
