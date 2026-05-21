-- V119: Tenant role model V2 - identity and team foundation
-- 目标：在租户边界内拆分稳定业务身份与团队治理身份，不再继续扩展单一 role_code

BEGIN;

CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE OR REPLACE FUNCTION tenant_app.trg_touch_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS tenant_app.tenant_user_profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  professional_identity VARCHAR(64) NOT NULL,
  team_rank VARCHAR(32) NOT NULL DEFAULT 'MEMBER',
  is_team_lead BOOLEAN NOT NULL DEFAULT FALSE,
  employment_type VARCHAR(32) NOT NULL DEFAULT 'INTERNAL',
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_tenant_user_profile_identity CHECK (professional_identity IN (
    'PRACTICING_LAWYER',
    'INTERN_LAWYER',
    'LAWYER_ASSISTANT',
    'SUPPORT_STAFF'
  )),
  CONSTRAINT ck_tenant_user_profile_team_rank CHECK (team_rank IN ('PARTNER', 'MEMBER')),
  CONSTRAINT ck_tenant_user_profile_employment_type CHECK (employment_type IN ('INTERNAL', 'EXTERNAL')),
  CONSTRAINT ck_tenant_user_profile_status CHECK (status IN ('ACTIVE', 'DISABLED', 'LEFT')),
  CONSTRAINT uk_tenant_user_profile_tenant_user UNIQUE (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_user_profile_identity
  ON tenant_app.tenant_user_profile (tenant_id, professional_identity, status);

CREATE INDEX IF NOT EXISTS idx_tenant_user_profile_team
  ON tenant_app.tenant_user_profile (tenant_id, team_rank, is_team_lead, status);

COMMENT ON TABLE tenant_app.tenant_user_profile IS '租户内稳定人员身份档案：业务身份 + 团队治理身份基础字段';
COMMENT ON COLUMN tenant_app.tenant_user_profile.professional_identity IS '业务身份：PRACTICING_LAWYER / INTERN_LAWYER / LAWYER_ASSISTANT / SUPPORT_STAFF';
COMMENT ON COLUMN tenant_app.tenant_user_profile.team_rank IS '团队治理级别：PARTNER / MEMBER';
COMMENT ON COLUMN tenant_app.tenant_user_profile.is_team_lead IS '是否团队负责人';

DROP TRIGGER IF EXISTS trg_tenant_user_profile_touch ON tenant_app.tenant_user_profile;
CREATE TRIGGER trg_tenant_user_profile_touch
BEFORE UPDATE ON tenant_app.tenant_user_profile
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_user_profile ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V119__tenant_role_model_v2_identity_and_team.sql] ENABLE RLS tenant_user_profile: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_user_profile FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V119__tenant_role_model_v2_identity_and_team.sql] FORCE RLS tenant_user_profile: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'tenant_user_profile'
      AND policyname = 'p_tenant_user_profile_tenant_isolation'
  ) THEN
    CREATE POLICY p_tenant_user_profile_tenant_isolation
      ON tenant_app.tenant_user_profile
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

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.tenant_user_profile TO legalcoop;

CREATE TABLE IF NOT EXISTS tenant_app.tenant_teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  team_id VARCHAR(64) NOT NULL,
  team_code VARCHAR(64),
  team_name VARCHAR(128) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_tenant_teams_status CHECK (status IN ('ACTIVE', 'DISABLED', 'ARCHIVED')),
  CONSTRAINT uk_tenant_teams_tenant_team UNIQUE (tenant_id, team_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_teams_tenant_code
  ON tenant_app.tenant_teams (tenant_id, team_code)
  WHERE team_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tenant_teams_status
  ON tenant_app.tenant_teams (tenant_id, status, team_name);

COMMENT ON TABLE tenant_app.tenant_teams IS '租户内团队主表';

DROP TRIGGER IF EXISTS trg_tenant_teams_touch ON tenant_app.tenant_teams;
CREATE TRIGGER trg_tenant_teams_touch
BEFORE UPDATE ON tenant_app.tenant_teams
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_teams ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V119__tenant_role_model_v2_identity_and_team.sql] ENABLE RLS tenant_teams: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_teams FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V119__tenant_role_model_v2_identity_and_team.sql] FORCE RLS tenant_teams: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'tenant_teams'
      AND policyname = 'p_tenant_teams_tenant_isolation'
  ) THEN
    CREATE POLICY p_tenant_teams_tenant_isolation
      ON tenant_app.tenant_teams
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

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.tenant_teams TO legalcoop;

CREATE TABLE IF NOT EXISTS tenant_app.tenant_team_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  team_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  team_rank VARCHAR(32) NOT NULL DEFAULT 'MEMBER',
  is_team_lead BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at TIMESTAMPTZ,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_tenant_team_memberships_rank CHECK (team_rank IN ('PARTNER', 'MEMBER')),
  CONSTRAINT ck_tenant_team_memberships_status CHECK (status IN ('ACTIVE', 'LEFT', 'DISABLED')),
  CONSTRAINT uk_tenant_team_memberships_tenant_team_user UNIQUE (tenant_id, team_id, user_id),
  CONSTRAINT fk_tenant_team_memberships_team FOREIGN KEY (tenant_id, team_id)
    REFERENCES tenant_app.tenant_teams (tenant_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_team_memberships_team
  ON tenant_app.tenant_team_memberships (tenant_id, team_id, status);

CREATE INDEX IF NOT EXISTS idx_tenant_team_memberships_user
  ON tenant_app.tenant_team_memberships (tenant_id, user_id, status);

COMMENT ON TABLE tenant_app.tenant_team_memberships IS '用户与团队的治理关系';

DROP TRIGGER IF EXISTS trg_tenant_team_memberships_touch ON tenant_app.tenant_team_memberships;
CREATE TRIGGER trg_tenant_team_memberships_touch
BEFORE UPDATE ON tenant_app.tenant_team_memberships
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_team_memberships ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V119__tenant_role_model_v2_identity_and_team.sql] ENABLE RLS tenant_team_memberships: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_team_memberships FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V119__tenant_role_model_v2_identity_and_team.sql] FORCE RLS tenant_team_memberships: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'tenant_team_memberships'
      AND policyname = 'p_tenant_team_memberships_tenant_isolation'
  ) THEN
    CREATE POLICY p_tenant_team_memberships_tenant_isolation
      ON tenant_app.tenant_team_memberships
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

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.tenant_team_memberships TO legalcoop;

COMMIT;