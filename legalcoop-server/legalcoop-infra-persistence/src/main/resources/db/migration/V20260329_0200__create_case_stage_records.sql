BEGIN;

-- =====================================================================
-- V20260329_0200__create_case_stage_records.sql
-- Create case_stage_records table to maintain the historical log of stage transitions
-- =====================================================================

CREATE TABLE IF NOT EXISTS tenant_app.case_stage_records (
  id            VARCHAR(32) PRIMARY KEY DEFAULT ('CSR-' || upper(substr(md5(random()::text), 1, 8))),
  tenant_id     VARCHAR(64) NOT NULL,
  case_id       VARCHAR(64) NOT NULL,
  old_stage     VARCHAR(64),
  new_stage     VARCHAR(64) NOT NULL,
  changed_by    VARCHAR(64) NOT NULL,
  changed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  remarks       TEXT
);

-- Indices for rapid querying
CREATE INDEX IF NOT EXISTS idx_case_stage_records_case 
  ON tenant_app.case_stage_records (tenant_id, case_id);

-- Enable RLS
ALTER TABLE tenant_app.case_stage_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_stage_records FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON tenant_app.case_stage_records;
CREATE POLICY tenant_isolation
  ON tenant_app.case_stage_records
  AS PERMISSIVE FOR ALL TO public
  USING (
    (tenant_id::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  );

COMMIT;
