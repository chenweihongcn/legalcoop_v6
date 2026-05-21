BEGIN;

-- =====================================================================
-- V20260329_0100__create_case_participant_roles.sql
-- Create case_participant_roles table to track people involved in a case
-- Role options: manager (负责人), execution_lawyer (执行律师), co_organizer (协办), litigation_lawyer (诉讼律师)
-- =====================================================================

CREATE TABLE IF NOT EXISTS tenant_app.case_participant_roles (
  id            VARCHAR(32) PRIMARY KEY DEFAULT ('CPR-' || upper(substr(md5(random()::text), 1, 8))),
  tenant_id     VARCHAR(64) NOT NULL,
  case_id       VARCHAR(64) NOT NULL,
  user_id       VARCHAR(64) NOT NULL,
  role_code     VARCHAR(32) NOT NULL,
  created_by    VARCHAR(64) NOT NULL DEFAULT 'system',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indices for rapid querying
CREATE INDEX IF NOT EXISTS idx_case_participant_case 
  ON tenant_app.case_participant_roles (tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_case_participant_user 
  ON tenant_app.case_participant_roles (tenant_id, user_id, role_code);

-- Enable RLS
ALTER TABLE tenant_app.case_participant_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_participant_roles FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON tenant_app.case_participant_roles;
CREATE POLICY tenant_isolation
  ON tenant_app.case_participant_roles
  AS PERMISSIVE FOR ALL TO public
  USING (
    (tenant_id::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  );

COMMIT;
