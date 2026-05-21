BEGIN;

CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.case_methods (
  id                              TEXT PRIMARY KEY,
  tenant_id                       TEXT NOT NULL,
  title                           TEXT NOT NULL,
  summary                         TEXT NOT NULL DEFAULT '',
  method_kind                     TEXT NOT NULL DEFAULT 'BREAKTHROUGH',
  status                          TEXT NOT NULL DEFAULT 'EXTRACT_DRAFT',
  source_type                     TEXT NOT NULL DEFAULT 'MANUAL',
  source_case_id                  TEXT,
  source_method_id                TEXT,
  source_method_version           INTEGER,
  current_version                 INTEGER NOT NULL DEFAULT 1,
  primary_case_type_code          TEXT,
  case_type_codes                 JSONB NOT NULL DEFAULT '[]'::jsonb,
  primary_stage_code              TEXT,
  stage_codes                     JSONB NOT NULL DEFAULT '[]'::jsonb,
  primary_difficulty_code         TEXT,
  difficulty_codes                JSONB NOT NULL DEFAULT '[]'::jsonb,
  primary_breakthrough_code       TEXT,
  breakthrough_codes              JSONB NOT NULL DEFAULT '[]'::jsonb,
  primary_recovery_code           TEXT,
  recovery_codes                  JSONB NOT NULL DEFAULT '[]'::jsonb,
  applicable_cases                JSONB NOT NULL DEFAULT '{}'::jsonb,
  applicable_stages               JSONB NOT NULL DEFAULT '{}'::jsonb,
  core_difficulties               JSONB NOT NULL DEFAULT '{}'::jsonb,
  breakthrough_analysis           JSONB NOT NULL DEFAULT '{}'::jsonb,
  action_path                     JSONB NOT NULL DEFAULT '{"steps":[]}'::jsonb,
  key_clues                       JSONB NOT NULL DEFAULT '[]'::jsonb,
  risk_alerts                     JSONB NOT NULL DEFAULT '[]'::jsonb,
  recovery_path                   JSONB NOT NULL DEFAULT '{}'::jsonb,
  applicability_boundary          JSONB NOT NULL DEFAULT '{"fitConditions":[],"notApplicableSituations":[]}'::jsonb,
  source_case_effects             JSONB NOT NULL DEFAULT '{}'::jsonb,
  tags                            JSONB NOT NULL DEFAULT '[]'::jsonb,
  manual_priority                 INTEGER NOT NULL DEFAULT 0,
  adoption_count                  INTEGER NOT NULL DEFAULT 0,
  submit_note                     TEXT,
  review_note                     TEXT,
  withdraw_reason                 TEXT,
  withdraw_review_note_snapshot   TEXT,
  discard_reason                  TEXT,
  disable_reason                  TEXT,
  created_by                      TEXT,
  created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by                      TEXT,
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_by                    TEXT,
  submitted_at                    TIMESTAMPTZ,
  reviewer_id                     TEXT,
  reviewed_at                     TIMESTAMPTZ,
  published_at                    TIMESTAMPTZ,
  withdrawn_by                    TEXT,
  withdrawn_at                    TIMESTAMPTZ,
  discard_by                      TEXT,
  discarded_at                    TIMESTAMPTZ,
  disabled_by                     TEXT,
  disabled_at                     TIMESTAMPTZ,
  CONSTRAINT ck_case_methods_kind CHECK (method_kind IN ('TYPE', 'BREAKTHROUGH', 'RECOVERY')),
  CONSTRAINT ck_case_methods_status CHECK (status IN ('EXTRACT_DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'DISABLED', 'DISCARDED')),
  CONSTRAINT ck_case_methods_source_type CHECK (source_type IN ('MANUAL', 'ARCHIVE_EXTRACT', 'COPY_DRAFT', 'SYSTEM_IMPORT'))
);

CREATE INDEX IF NOT EXISTS idx_case_methods_tenant_status
  ON tenant_app.case_methods(tenant_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_case_methods_tenant_stage
  ON tenant_app.case_methods(tenant_id, primary_stage_code, status);

CREATE INDEX IF NOT EXISTS idx_case_methods_tenant_case_type
  ON tenant_app.case_methods(tenant_id, primary_case_type_code, status);

CREATE INDEX IF NOT EXISTS idx_case_methods_tenant_kind
  ON tenant_app.case_methods(tenant_id, method_kind, status);

CREATE INDEX IF NOT EXISTS idx_case_methods_source_case
  ON tenant_app.case_methods(tenant_id, source_case_id);

CREATE INDEX IF NOT EXISTS idx_case_methods_source_method
  ON tenant_app.case_methods(tenant_id, source_method_id, source_method_version);

CREATE TABLE IF NOT EXISTS tenant_app.case_method_flow_logs (
  id                        TEXT PRIMARY KEY,
  tenant_id                 TEXT NOT NULL,
  method_id                 TEXT NOT NULL,
  from_status               TEXT,
  to_status                 TEXT NOT NULL,
  action_code               TEXT NOT NULL,
  actor_user_id             TEXT,
  actor_role_code           TEXT,
  reason                    TEXT,
  review_note               TEXT,
  review_note_snapshot      TEXT,
  meta_json                 JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_case_method_flow_logs_method
    FOREIGN KEY (method_id) REFERENCES tenant_app.case_methods(id)
);

CREATE INDEX IF NOT EXISTS idx_case_method_flow_logs_tenant_method
  ON tenant_app.case_method_flow_logs(tenant_id, method_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_case_method_flow_logs_action
  ON tenant_app.case_method_flow_logs(tenant_id, action_code, created_at DESC);

DO $$
BEGIN
  ALTER TABLE tenant_app.case_methods ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V133__case_method_asset_and_flow.sql] ENABLE RLS case_methods: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_methods FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V133__case_method_asset_and_flow.sql] FORCE RLS case_methods: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_policies
     WHERE schemaname = 'tenant_app'
       AND tablename = 'case_methods'
       AND policyname = 'case_methods_tenant_isolation'
  ) THEN
    CREATE POLICY case_methods_tenant_isolation
      ON tenant_app.case_methods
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

DO $$
BEGIN
  ALTER TABLE tenant_app.case_method_flow_logs ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V133__case_method_asset_and_flow.sql] ENABLE RLS case_method_flow_logs: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_method_flow_logs FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V133__case_method_asset_and_flow.sql] FORCE RLS case_method_flow_logs: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_policies
     WHERE schemaname = 'tenant_app'
       AND tablename = 'case_method_flow_logs'
       AND policyname = 'case_method_flow_logs_tenant_isolation'
  ) THEN
    CREATE POLICY case_method_flow_logs_tenant_isolation
      ON tenant_app.case_method_flow_logs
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

DO $$
BEGIN
  IF to_regclass('tenant_app.case_playbooks') IS NOT NULL THEN
    EXECUTE $sql$
      INSERT INTO tenant_app.case_methods (
        id,
        tenant_id,
        title,
        summary,
        method_kind,
        status,
        source_type,
        source_case_id,
        current_version,
        primary_case_type_code,
        case_type_codes,
        primary_stage_code,
        stage_codes,
        action_path,
        key_clues,
        risk_alerts,
        applicability_boundary,
        source_case_effects,
        tags,
        adoption_count,
        created_by,
        created_at,
        updated_at,
        published_at
      )
      SELECT
        pb.id,
        pb.tenant_id,
        COALESCE(pb.title, ''),
        COALESCE(pb.description, ''),
        'BREAKTHROUGH',
        CASE
          WHEN UPPER(COALESCE(pb.status, '')) = 'PUBLISHED' THEN 'PUBLISHED'
          WHEN UPPER(COALESCE(pb.status, '')) = 'DISABLED' THEN 'DISABLED'
          ELSE 'EXTRACT_DRAFT'
        END,
        CASE
          WHEN jsonb_array_length(COALESCE(pb.source_case_ids, '[]'::jsonb)) > 0 THEN 'ARCHIVE_EXTRACT'
          ELSE 'SYSTEM_IMPORT'
        END,
        NULLIF(COALESCE(pb.source_case_ids, '[]'::jsonb)->>0, ''),
        1,
        NULLIF(pb.case_type, ''),
        CASE
          WHEN NULLIF(pb.case_type, '') IS NULL THEN '[]'::jsonb
          ELSE jsonb_build_array(pb.case_type)
        END,
        NULL,
        '[]'::jsonb,
        jsonb_build_object(
          'steps', COALESCE(pb.investigation_steps, '[]'::jsonb),
          'collaborationNodes', COALESCE(pb.collaboration_nodes, '[]'::jsonb),
          'documentChecklist', COALESCE(pb.document_checklist, '[]'::jsonb),
          'timelineMilestones', COALESCE(pb.timeline_milestones, '[]'::jsonb)
        ),
        COALESCE(pb.clue_checklist, '[]'::jsonb),
        COALESCE(pb.risk_warnings, '[]'::jsonb),
        jsonb_build_object(
          'fitConditions', CASE WHEN NULLIF(pb.applicable_range, '') IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(pb.applicable_range) END,
          'notApplicableSituations', '[]'::jsonb
        ),
        jsonb_build_object(
          'avgRecoveryRate', COALESCE(pb.avg_recovery_rate, 0),
          'avgDurationDays', COALESCE(pb.avg_duration_days, 0)
        ),
        COALESCE(pb.tags, '[]'::jsonb),
        COALESCE(pb.usage_count, 0),
        pb.created_by,
        COALESCE(pb.created_at, NOW()),
        COALESCE(pb.updated_at, NOW()),
        CASE WHEN UPPER(COALESCE(pb.status, '')) = 'PUBLISHED' THEN COALESCE(pb.updated_at, pb.created_at, NOW()) ELSE NULL END
      FROM tenant_app.case_playbooks pb
      ON CONFLICT (id) DO NOTHING
    $sql$;

    INSERT INTO tenant_app.case_method_flow_logs (
      id,
      tenant_id,
      method_id,
      from_status,
      to_status,
      action_code,
      actor_user_id,
      reason,
      meta_json,
      created_at
    )
    SELECT
      'CMFL-' || replace(gen_random_uuid()::text, '-', ''),
      cm.tenant_id,
      cm.id,
      NULL,
      cm.status,
      'IMPORT_LEGACY_PLAYBOOK',
      cm.created_by,
      'legacy_playbook_backfill',
      jsonb_build_object('sourceTable', 'tenant_app.case_playbooks'),
      COALESCE(cm.created_at, NOW())
    FROM tenant_app.case_methods cm
    WHERE NOT EXISTS (
      SELECT 1
        FROM tenant_app.case_method_flow_logs fl
       WHERE fl.method_id = cm.id
         AND fl.action_code = 'IMPORT_LEGACY_PLAYBOOK'
    );
  END IF;
END $$;

GRANT ALL ON tenant_app.case_methods TO legalcoop;
GRANT ALL ON tenant_app.case_method_flow_logs TO legalcoop;

COMMIT;