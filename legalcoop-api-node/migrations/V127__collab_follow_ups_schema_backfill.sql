-- V127: Backfill collab follow-up schema for environments that missed earlier migration
-- Ensures collaboration follow-up chain endpoints can run on drifted databases.

CREATE TABLE IF NOT EXISTS tenant_app.collab_follow_ups (
  follow_up_id      TEXT PRIMARY KEY DEFAULT 'FU-' || upper(substring(md5(random()::text || clock_timestamp()::text) for 8)),
  tenant_id         TEXT NOT NULL,
  case_id           TEXT NOT NULL,
  parent_collab_id  TEXT NOT NULL,
  action_required   TEXT NOT NULL,
  due_date          DATE,
  assigned_to       TEXT,
  assigned_to_name  TEXT,
  status            TEXT NOT NULL DEFAULT 'PENDING',
  priority          TEXT NOT NULL DEFAULT 'NORMAL',
  completed_at      TIMESTAMPTZ,
  result_note       TEXT,
  result_collab_id  TEXT,
  created_by        TEXT,
  updated_by        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE tenant_app.collab_follow_ups
  ADD COLUMN IF NOT EXISTS follow_up_id TEXT,
  ADD COLUMN IF NOT EXISTS tenant_id TEXT,
  ADD COLUMN IF NOT EXISTS case_id TEXT,
  ADD COLUMN IF NOT EXISTS parent_collab_id TEXT,
  ADD COLUMN IF NOT EXISTS action_required TEXT,
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS assigned_to TEXT,
  ADD COLUMN IF NOT EXISTS assigned_to_name TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT,
  ADD COLUMN IF NOT EXISTS priority TEXT,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS result_note TEXT,
  ADD COLUMN IF NOT EXISTS result_collab_id TEXT,
  ADD COLUMN IF NOT EXISTS created_by TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

UPDATE tenant_app.collab_follow_ups
SET
  status = COALESCE(NULLIF(status, ''), 'PENDING'),
  priority = COALESCE(NULLIF(priority, ''), 'NORMAL'),
  created_at = COALESCE(created_at, now()),
  updated_at = COALESCE(updated_at, now())
WHERE
  status IS NULL OR status = '' OR
  priority IS NULL OR priority = '' OR
  created_at IS NULL OR updated_at IS NULL;

ALTER TABLE tenant_app.collab_follow_ups
  ALTER COLUMN follow_up_id SET DEFAULT 'FU-' || upper(substring(md5(random()::text || clock_timestamp()::text) for 8)),
  ALTER COLUMN status SET DEFAULT 'PENDING',
  ALTER COLUMN priority SET DEFAULT 'NORMAL',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at SET DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'collab_follow_ups_pkey'
      AND conrelid = 'tenant_app.collab_follow_ups'::regclass
  ) THEN
    ALTER TABLE tenant_app.collab_follow_ups
      ADD CONSTRAINT collab_follow_ups_pkey PRIMARY KEY (follow_up_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_follow_up_status'
      AND conrelid = 'tenant_app.collab_follow_ups'::regclass
  ) THEN
    ALTER TABLE tenant_app.collab_follow_ups
      ADD CONSTRAINT chk_follow_up_status
      CHECK (status IN ('PENDING', 'DONE', 'OVERDUE', 'CANCELLED'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_follow_up_priority'
      AND conrelid = 'tenant_app.collab_follow_ups'::regclass
  ) THEN
    ALTER TABLE tenant_app.collab_follow_ups
      ADD CONSTRAINT chk_follow_up_priority
      CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT'));
  END IF;
END $$;

ALTER TABLE tenant_app.collab_follow_ups ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename = 'collab_follow_ups'
      AND policyname = 'follow_ups_tenant_isolation'
  ) THEN
    CREATE POLICY follow_ups_tenant_isolation ON tenant_app.collab_follow_ups
      USING (tenant_id = current_setting('app.current_tenant', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_follow_ups_collab
  ON tenant_app.collab_follow_ups(tenant_id, parent_collab_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_case
  ON tenant_app.collab_follow_ups(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_assignee
  ON tenant_app.collab_follow_ups(tenant_id, assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_follow_ups_due
  ON tenant_app.collab_follow_ups(due_date)
  WHERE status = 'PENDING';

COMMENT ON TABLE tenant_app.collab_follow_ups IS '协作跟进链 - 待办/超期/完成追踪';
