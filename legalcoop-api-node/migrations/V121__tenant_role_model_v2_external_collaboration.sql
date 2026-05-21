-- V121: Tenant role model V2 - external collaboration foundation
-- 目标：外部调查、外部执行支持不再伪装成团队内部角色，统一进入独立协作模型

BEGIN;

CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.external_collaborators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  collaborator_id VARCHAR(64) NOT NULL,
  org_name VARCHAR(128) NOT NULL,
  contact_name VARCHAR(128),
  contact_mobile VARCHAR(32),
  contact_email VARCHAR(128),
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  remark TEXT,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_external_collaborators_status CHECK (status IN ('ACTIVE', 'DISABLED', 'BLACKLISTED')),
  CONSTRAINT uk_external_collaborators UNIQUE (tenant_id, collaborator_id)
);

CREATE INDEX IF NOT EXISTS idx_external_collaborators_status
  ON tenant_app.external_collaborators (tenant_id, status, org_name);

COMMENT ON TABLE tenant_app.external_collaborators IS '租户外部协作主体名录';

DROP TRIGGER IF EXISTS trg_external_collaborators_touch ON tenant_app.external_collaborators;
CREATE TRIGGER trg_external_collaborators_touch
BEFORE UPDATE ON tenant_app.external_collaborators
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.external_collaborators ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V121__tenant_role_model_v2_external_collaboration.sql] ENABLE RLS external_collaborators: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.external_collaborators FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V121__tenant_role_model_v2_external_collaboration.sql] FORCE RLS external_collaborators: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'external_collaborators'
      AND policyname = 'p_external_collaborators_tenant_isolation'
  ) THEN
    CREATE POLICY p_external_collaborators_tenant_isolation
      ON tenant_app.external_collaborators
      USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      )
      WITH CHECK (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.external_collaborators TO legalcoop;

CREATE TABLE IF NOT EXISTS tenant_app.case_external_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(64) NOT NULL,
  collaborator_id VARCHAR(64) NOT NULL,
  collaboration_role_code VARCHAR(64) NOT NULL,
  visibility_scope_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  allowed_actions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  assigned_by VARCHAR(64),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expire_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_case_external_assignments_role CHECK (collaboration_role_code IN (
    'INVESTIGATION_VENDOR',
    'ASSET_CLUE_VENDOR',
    'SERVICE_VENDOR',
    'FILING_VENDOR',
    'READONLY_VENDOR'
  )),
  CONSTRAINT ck_case_external_assignments_status CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  CONSTRAINT fk_case_external_assignments_collaborator FOREIGN KEY (tenant_id, collaborator_id)
    REFERENCES tenant_app.external_collaborators (tenant_id, collaborator_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_case_external_assignments_active
  ON tenant_app.case_external_assignments (tenant_id, case_id, collaborator_id, collaboration_role_code)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_case_external_assignments_case
  ON tenant_app.case_external_assignments (tenant_id, case_id, status);

CREATE INDEX IF NOT EXISTS idx_case_external_assignments_collaborator
  ON tenant_app.case_external_assignments (tenant_id, collaborator_id, status);

COMMENT ON TABLE tenant_app.case_external_assignments IS '案件与外部协作主体的授权关系';

DROP TRIGGER IF EXISTS trg_case_external_assignments_touch ON tenant_app.case_external_assignments;
CREATE TRIGGER trg_case_external_assignments_touch
BEFORE UPDATE ON tenant_app.case_external_assignments
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.case_external_assignments ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V121__tenant_role_model_v2_external_collaboration.sql] ENABLE RLS case_external_assignments: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_external_assignments FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V121__tenant_role_model_v2_external_collaboration.sql] FORCE RLS case_external_assignments: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'case_external_assignments'
      AND policyname = 'p_case_external_assignments_tenant_isolation'
  ) THEN
    CREATE POLICY p_case_external_assignments_tenant_isolation
      ON tenant_app.case_external_assignments
      USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      )
      WITH CHECK (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_external_assignments TO legalcoop;

COMMIT;