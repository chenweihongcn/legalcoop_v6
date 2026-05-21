BEGIN;

CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.case_intake_draft (
  id                 VARCHAR(64) PRIMARY KEY,
  draft_no           VARCHAR(64),
  tenant_id          VARCHAR(64) NOT NULL,
  user_id            VARCHAR(64) NOT NULL,
  case_type          VARCHAR(32) NOT NULL DEFAULT 'FULL_PROCESS',
  intake_mode        VARCHAR(32) NOT NULL DEFAULT 'QUICK',
  stage_or_main_item VARCHAR(128),
  draft_payload      JSONB NOT NULL DEFAULT '{}'::jsonb,
  status             VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  version            INTEGER NOT NULL DEFAULT 1,
  last_edited_by     VARCHAR(64),
  last_edited_at     TIMESTAMPTZ,
  deleted            BOOLEAN NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE tenant_app.case_intake_draft
  ADD COLUMN IF NOT EXISTS draft_no VARCHAR(64),
  ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS user_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS case_type VARCHAR(32),
  ADD COLUMN IF NOT EXISTS intake_mode VARCHAR(32),
  ADD COLUMN IF NOT EXISTS stage_or_main_item VARCHAR(128),
  ADD COLUMN IF NOT EXISTS draft_payload JSONB,
  ADD COLUMN IF NOT EXISTS status VARCHAR(32),
  ADD COLUMN IF NOT EXISTS version INTEGER,
  ADD COLUMN IF NOT EXISTS last_edited_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS last_edited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted BOOLEAN,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

ALTER TABLE tenant_app.case_intake_draft
  ALTER COLUMN case_type SET DEFAULT 'FULL_PROCESS',
  ALTER COLUMN intake_mode SET DEFAULT 'QUICK',
  ALTER COLUMN draft_payload SET DEFAULT '{}'::jsonb,
  ALTER COLUMN status SET DEFAULT 'DRAFT',
  ALTER COLUMN version SET DEFAULT 1,
  ALTER COLUMN deleted SET DEFAULT FALSE,
  ALTER COLUMN created_at SET DEFAULT NOW(),
  ALTER COLUMN updated_at SET DEFAULT NOW();

UPDATE tenant_app.case_intake_draft
   SET draft_no = COALESCE(NULLIF(draft_no, ''), id),
       case_type = COALESCE(NULLIF(case_type, ''), 'FULL_PROCESS'),
       intake_mode = COALESCE(NULLIF(intake_mode, ''), 'QUICK'),
       draft_payload = COALESCE(draft_payload, '{}'::jsonb),
       status = COALESCE(NULLIF(status, ''), 'DRAFT'),
       version = COALESCE(version, 1),
       last_edited_by = COALESCE(NULLIF(last_edited_by, ''), NULLIF(user_id, '')),
       last_edited_at = COALESCE(last_edited_at, updated_at, created_at, NOW()),
       deleted = COALESCE(deleted, FALSE),
       created_at = COALESCE(created_at, NOW()),
       updated_at = COALESCE(updated_at, NOW())
 WHERE draft_no IS NULL
    OR draft_no = ''
    OR case_type IS NULL
    OR case_type = ''
    OR intake_mode IS NULL
    OR intake_mode = ''
    OR draft_payload IS NULL
    OR status IS NULL
    OR status = ''
    OR version IS NULL
    OR last_edited_at IS NULL
    OR deleted IS NULL
    OR created_at IS NULL
    OR updated_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uk_case_intake_draft_tenant_draft_no
  ON tenant_app.case_intake_draft (tenant_id, draft_no)
  WHERE draft_no IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_case_intake_draft_tenant_editor
  ON tenant_app.case_intake_draft (tenant_id, last_edited_by, deleted, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_case_intake_draft_tenant_user
  ON tenant_app.case_intake_draft (tenant_id, user_id, updated_at DESC);

ALTER TABLE tenant_app.case_intake_draft ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_intake_draft FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON tenant_app.case_intake_draft;
CREATE POLICY tenant_isolation
  ON tenant_app.case_intake_draft
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (
    (tenant_id::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  )
  WITH CHECK (
    (tenant_id::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  );

COMMIT;