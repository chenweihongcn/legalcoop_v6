BEGIN;

CREATE SCHEMA IF NOT EXISTS tenant_app;

ALTER TABLE IF EXISTS tenant_app.subjects
  ADD COLUMN IF NOT EXISTS anchor_id VARCHAR(128),
  ADD COLUMN IF NOT EXISTS unified_social_credit_code VARCHAR(40),
  ADD COLUMN IF NOT EXISTS subject_identity_hash VARCHAR(128),
  ADD COLUMN IF NOT EXISTS subject_no VARCHAR(32),
  ADD COLUMN IF NOT EXISTS created_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS updated_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS deleted_flag BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS delete_reason VARCHAR(500),
  ADD COLUMN IF NOT EXISTS merge_status VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN IF NOT EXISTS merged_into_subject_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS merged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS merged_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS deactivation_reason VARCHAR(500),
  ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deactivated_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS restored_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS restored_by VARCHAR(64);

ALTER TABLE IF EXISTS tenant_app.subject_profile
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS delete_reason VARCHAR(500),
  ADD COLUMN IF NOT EXISTS merged_into_subject_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS merged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS merged_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS deactivation_reason VARCHAR(500),
  ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deactivated_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS restored_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS restored_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS tags_json JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS tenant_app.subject_team_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  subject_id VARCHAR(64) NOT NULL,
  team_id VARCHAR(64) NOT NULL,
  source_type VARCHAR(32) NOT NULL DEFAULT 'MANUAL',
  source_case_id VARCHAR(64),
  active_flag BOOLEAN NOT NULL DEFAULT TRUE,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_subject_team_scopes UNIQUE (tenant_id, subject_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_subject_team_scopes_tenant_team
  ON tenant_app.subject_team_scopes (tenant_id, team_id, active_flag);

CREATE INDEX IF NOT EXISTS idx_subject_team_scopes_tenant_subject
  ON tenant_app.subject_team_scopes (tenant_id, subject_id, active_flag);

CREATE TABLE IF NOT EXISTS tenant_app.subject_delete_precheck_snapshots (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  team_id VARCHAR(64),
  subject_id VARCHAR(64) NOT NULL,
  actor_user_id VARCHAR(64) NOT NULL,
  allow_hard_delete BOOLEAN NOT NULL DEFAULT FALSE,
  requires_manual_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
  blocking_ref_count INTEGER NOT NULL DEFAULT 0,
  weak_ref_count INTEGER NOT NULL DEFAULT 0,
  recommended_action VARCHAR(32) NOT NULL DEFAULT 'DEACTIVATE',
  decision_status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by VARCHAR(64),
  result_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_subject_delete_precheck_status CHECK (decision_status IN ('ACTIVE', 'USED', 'EXPIRED', 'REVOKED'))
);

CREATE INDEX IF NOT EXISTS idx_subject_delete_precheck_subject
  ON tenant_app.subject_delete_precheck_snapshots (tenant_id, subject_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_subject_delete_precheck_actor
  ON tenant_app.subject_delete_precheck_snapshots (tenant_id, actor_user_id, created_at DESC);

DO $$
BEGIN
  IF to_regclass('tenant_app.subject_team_scopes') IS NOT NULL THEN
    ALTER TABLE tenant_app.subject_team_scopes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE tenant_app.subject_team_scopes FORCE ROW LEVEL SECURITY;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname='tenant_app' AND tablename='subject_team_scopes' AND policyname='p_subject_team_scopes_tenant_isolation'
    ) THEN
      CREATE POLICY p_subject_team_scopes_tenant_isolation
        ON tenant_app.subject_team_scopes
        USING (
          tenant_id = current_setting('app.current_tenant', true)
          OR current_setting('app.platform_bypass', true) = 'true'
        )
        WITH CHECK (
          tenant_id = current_setting('app.current_tenant', true)
          OR current_setting('app.platform_bypass', true) = 'true'
        );
    END IF;
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('tenant_app.subject_delete_precheck_snapshots') IS NOT NULL THEN
    ALTER TABLE tenant_app.subject_delete_precheck_snapshots ENABLE ROW LEVEL SECURITY;
    ALTER TABLE tenant_app.subject_delete_precheck_snapshots FORCE ROW LEVEL SECURITY;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname='tenant_app' AND tablename='subject_delete_precheck_snapshots' AND policyname='p_subject_delete_prechecks_tenant_isolation'
    ) THEN
      CREATE POLICY p_subject_delete_prechecks_tenant_isolation
        ON tenant_app.subject_delete_precheck_snapshots
        USING (
          tenant_id = current_setting('app.current_tenant', true)
          OR current_setting('app.platform_bypass', true) = 'true'
        )
        WITH CHECK (
          tenant_id = current_setting('app.current_tenant', true)
          OR current_setting('app.platform_bypass', true) = 'true'
        );
    END IF;
  END IF;
END $$;

COMMIT;
