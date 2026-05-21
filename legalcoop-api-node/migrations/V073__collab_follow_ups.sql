-- V073: Create collab_follow_ups table for follow-up chain tracking
-- Enables "never forget" workflow for collaboration items

CREATE TABLE IF NOT EXISTS tenant_app.collab_follow_ups (
  follow_up_id      TEXT        PRIMARY KEY DEFAULT 'FU-' || upper(substring(md5(random()::text||clock_timestamp()::text) for 8)),
  tenant_id         TEXT        NOT NULL,
  case_id           TEXT        NOT NULL,
  parent_collab_id  TEXT        NOT NULL,  -- FK to case_collaborations.id
  action_required   TEXT        NOT NULL,  -- what needs to be done
  due_date          DATE,                  -- when it's due
  assigned_to       TEXT,                  -- user_id of assignee
  assigned_to_name  TEXT,                  -- display name for convenience
  status            TEXT        NOT NULL DEFAULT 'PENDING',  -- PENDING/DONE/OVERDUE/CANCELLED
  priority          TEXT        NOT NULL DEFAULT 'NORMAL',   -- LOW/NORMAL/HIGH/URGENT
  completed_at      TIMESTAMPTZ,
  result_note       TEXT,                  -- completion notes
  result_collab_id  TEXT,                  -- FK to follow-up collab record (if created)
  created_by        TEXT,
  updated_by        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE tenant_app.collab_follow_ups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS follow_ups_tenant_isolation ON tenant_app.collab_follow_ups;
CREATE POLICY follow_ups_tenant_isolation ON tenant_app.collab_follow_ups
  USING (tenant_id = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true));

-- Constraints
ALTER TABLE tenant_app.collab_follow_ups
  ADD CONSTRAINT chk_follow_up_status
  CHECK (status IN ('PENDING','DONE','OVERDUE','CANCELLED'));

ALTER TABLE tenant_app.collab_follow_ups
  ADD CONSTRAINT chk_follow_up_priority
  CHECK (priority IN ('LOW','NORMAL','HIGH','URGENT'));

-- Indexes
CREATE INDEX IF NOT EXISTS idx_follow_ups_collab ON tenant_app.collab_follow_ups(tenant_id, parent_collab_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_case ON tenant_app.collab_follow_ups(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_assignee ON tenant_app.collab_follow_ups(tenant_id, assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_follow_ups_due ON tenant_app.collab_follow_ups(due_date) WHERE status = 'PENDING';

COMMENT ON TABLE tenant_app.collab_follow_ups IS '协作跟进链 — 待办/超期/完成追踪';
