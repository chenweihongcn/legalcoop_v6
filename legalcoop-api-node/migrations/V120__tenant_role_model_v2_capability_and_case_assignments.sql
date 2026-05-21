-- V120: Tenant role model V2 - capability tags and case assignments
-- 目标：建立能力标签与案件职责真源，替代继续扩展单一组织角色

BEGIN;

CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.tenant_user_capability_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  capability_tag_code VARCHAR(64) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  granted_by VARCHAR(64),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_tenant_user_capability_tags_code CHECK (capability_tag_code IN (
    'INVESTIGATION_SUPPORT',
    'FINANCIAL_PROCESSING',
    'DOCUMENT_SUPPORT',
    'ARCHIVE_SUPPORT',
    'CLIENT_COMMUNICATION',
    'RISK_SUPPORT'
  )),
  CONSTRAINT uk_tenant_user_capability_tags UNIQUE (tenant_id, user_id, capability_tag_code)
);

CREATE INDEX IF NOT EXISTS idx_tenant_user_capability_tags_user
  ON tenant_app.tenant_user_capability_tags (tenant_id, user_id, enabled);

COMMENT ON TABLE tenant_app.tenant_user_capability_tags IS '租户用户能力标签，多选，不提升法律责任等级';

DROP TRIGGER IF EXISTS trg_tenant_user_capability_tags_touch ON tenant_app.tenant_user_capability_tags;
CREATE TRIGGER trg_tenant_user_capability_tags_touch
BEFORE UPDATE ON tenant_app.tenant_user_capability_tags
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_user_capability_tags ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V120__tenant_role_model_v2_capability_and_case_assignments.sql] ENABLE RLS tenant_user_capability_tags: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_user_capability_tags FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V120__tenant_role_model_v2_capability_and_case_assignments.sql] FORCE RLS tenant_user_capability_tags: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'tenant_user_capability_tags'
      AND policyname = 'p_tenant_user_capability_tags_tenant_isolation'
  ) THEN
    CREATE POLICY p_tenant_user_capability_tags_tenant_isolation
      ON tenant_app.tenant_user_capability_tags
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

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.tenant_user_capability_tags TO legalcoop;

CREATE TABLE IF NOT EXISTS tenant_app.case_user_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  case_duty_code VARCHAR(64) NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  assignment_source VARCHAR(32) NOT NULL DEFAULT 'MANUAL',
  assigned_by VARCHAR(64),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_case_user_assignments_duty CHECK (case_duty_code IN (
    'CASE_OWNER',
    'LEAD_LAWYER',
    'HANDLING_LAWYER',
    'SUPPORT_COORDINATOR',
    'FINANCE_SUPPORT',
    'EXTERNAL_COLLABORATOR',
    'READONLY_VIEWER'
  )),
  CONSTRAINT ck_case_user_assignments_source CHECK (assignment_source IN ('MANUAL', 'AUTO', 'RULE'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_case_user_assignments_active
  ON tenant_app.case_user_assignments (tenant_id, case_id, user_id, case_duty_code)
  WHERE revoked_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uk_case_user_assignments_single_owner
  ON tenant_app.case_user_assignments (tenant_id, case_id)
  WHERE case_duty_code = 'CASE_OWNER' AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_case_user_assignments_case
  ON tenant_app.case_user_assignments (tenant_id, case_id, revoked_at);

CREATE INDEX IF NOT EXISTS idx_case_user_assignments_user
  ON tenant_app.case_user_assignments (tenant_id, user_id, revoked_at);

COMMENT ON TABLE tenant_app.case_user_assignments IS '用户在具体案件中的职责分配';

DROP TRIGGER IF EXISTS trg_case_user_assignments_touch ON tenant_app.case_user_assignments;
CREATE TRIGGER trg_case_user_assignments_touch
BEFORE UPDATE ON tenant_app.case_user_assignments
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.case_user_assignments ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V120__tenant_role_model_v2_capability_and_case_assignments.sql] ENABLE RLS case_user_assignments: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_user_assignments FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V120__tenant_role_model_v2_capability_and_case_assignments.sql] FORCE RLS case_user_assignments: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'case_user_assignments'
      AND policyname = 'p_case_user_assignments_tenant_isolation'
  ) THEN
    CREATE POLICY p_case_user_assignments_tenant_isolation
      ON tenant_app.case_user_assignments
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

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_user_assignments TO legalcoop;

COMMIT;