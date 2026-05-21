-- V123: Tenant role model V2 - permission grants foundation
-- 目标：为权限聚合结果提供持久化/缓存基础，前端后续统一从权限快照接口消费最终权限集合

BEGIN;

CREATE TABLE IF NOT EXISTS tenant_app.permission_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  permission_code VARCHAR(128) NOT NULL,
  source_type VARCHAR(32) NOT NULL,
  source_code VARCHAR(64) NOT NULL,
  scope_type VARCHAR(32) NOT NULL DEFAULT 'TENANT',
  scope_key VARCHAR(128) NOT NULL DEFAULT '__TENANT__',
  granted BOOLEAN NOT NULL DEFAULT TRUE,
  grant_version BIGINT NOT NULL DEFAULT 1,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_permission_grants_source_type CHECK (source_type IN (
    'PROFESSIONAL_IDENTITY',
    'TEAM_GOVERNANCE',
    'CAPABILITY_TAG',
    'CASE_DUTY',
    'DIRECT_GRANT',
    'SYSTEM_POLICY'
  )),
  CONSTRAINT ck_permission_grants_scope_type CHECK (scope_type IN ('TENANT', 'TEAM', 'CASE', 'OBJECT', 'EXTERNAL'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_permission_grants_identity
  ON tenant_app.permission_grants (tenant_id, user_id, permission_code, source_type, source_code, scope_type, scope_key);

CREATE INDEX IF NOT EXISTS idx_permission_grants_user
  ON tenant_app.permission_grants (tenant_id, user_id, granted, permission_code);

CREATE INDEX IF NOT EXISTS idx_permission_grants_version
  ON tenant_app.permission_grants (tenant_id, user_id, grant_version DESC, computed_at DESC);

COMMENT ON TABLE tenant_app.permission_grants IS '权限聚合结果表，可作为权限快照缓存或持久化真源';

DROP TRIGGER IF EXISTS trg_permission_grants_touch ON tenant_app.permission_grants;
CREATE TRIGGER trg_permission_grants_touch
BEFORE UPDATE ON tenant_app.permission_grants
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.permission_grants ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V123__tenant_role_model_v2_permission_grants.sql] ENABLE RLS permission_grants: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.permission_grants FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V123__tenant_role_model_v2_permission_grants.sql] FORCE RLS permission_grants: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'permission_grants'
      AND policyname = 'p_permission_grants_tenant_isolation'
  ) THEN
    CREATE POLICY p_permission_grants_tenant_isolation
      ON tenant_app.permission_grants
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

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.permission_grants TO legalcoop;

CREATE TABLE IF NOT EXISTS tenant_app.permission_grant_versions (
  tenant_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  grant_version BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, user_id)
);

COMMENT ON TABLE tenant_app.permission_grant_versions IS '用户权限快照版本号，用于前端和服务端缓存失效';

DROP TRIGGER IF EXISTS trg_permission_grant_versions_touch ON tenant_app.permission_grant_versions;
CREATE TRIGGER trg_permission_grant_versions_touch
BEFORE UPDATE ON tenant_app.permission_grant_versions
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.permission_grant_versions ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V123__tenant_role_model_v2_permission_grants.sql] ENABLE RLS permission_grant_versions: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.permission_grant_versions FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V123__tenant_role_model_v2_permission_grants.sql] FORCE RLS permission_grant_versions: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'permission_grant_versions'
      AND policyname = 'p_permission_grant_versions_tenant_isolation'
  ) THEN
    CREATE POLICY p_permission_grant_versions_tenant_isolation
      ON tenant_app.permission_grant_versions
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

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.permission_grant_versions TO legalcoop;

COMMIT;