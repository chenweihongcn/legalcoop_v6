-- V20260329_0300: Task center tables for personal task hub

CREATE TABLE IF NOT EXISTS tenant_app.task_main (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,
    title           VARCHAR(256) NOT NULL,
    task_type       VARCHAR(64) NOT NULL,
    status          VARCHAR(32) NOT NULL DEFAULT 'ASSIGNED',
    priority        VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    related_type    VARCHAR(40),
    related_id      VARCHAR(40),
    due_at          TIMESTAMPTZ,
    note            TEXT,
    created_by      VARCHAR(40),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

  ALTER TABLE tenant_app.task_main ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS tenant_app.task_assignee (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    task_id         VARCHAR(40) NOT NULL,
    user_id         VARCHAR(40) NOT NULL,
    role_in_task    VARCHAR(32) NOT NULL DEFAULT 'ASSIGNEE',
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted_at     TIMESTAMPTZ,
    UNIQUE (tenant_id, task_id, user_id)
);

CREATE TABLE IF NOT EXISTS tenant_app.task_status_log (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    task_id         VARCHAR(40) NOT NULL,
    from_status     VARCHAR(32),
    to_status       VARCHAR(32) NOT NULL,
    operator_id     VARCHAR(40),
    comment         TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_app.task_comment (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    task_id         VARCHAR(40) NOT NULL,
    user_id         VARCHAR(40) NOT NULL,
    content         TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_task_main_tenant_case ON tenant_app.task_main(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_task_main_tenant_status_due ON tenant_app.task_main(tenant_id, status, due_at);
CREATE INDEX IF NOT EXISTS idx_task_assignee_tenant_user ON tenant_app.task_assignee(tenant_id, user_id, task_id);
CREATE INDEX IF NOT EXISTS idx_task_status_log_tenant_task ON tenant_app.task_status_log(tenant_id, task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_comment_tenant_task ON tenant_app.task_comment(tenant_id, task_id, created_at DESC);

ALTER TABLE tenant_app.task_main ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.task_main FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_main_tenant_isolation ON tenant_app.task_main;
CREATE POLICY task_main_tenant_isolation ON tenant_app.task_main
  USING (tenant_id = current_setting('app.current_tenant', true));

ALTER TABLE tenant_app.task_assignee ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.task_assignee FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_assignee_tenant_isolation ON tenant_app.task_assignee;
CREATE POLICY task_assignee_tenant_isolation ON tenant_app.task_assignee
  USING (tenant_id = current_setting('app.current_tenant', true));

ALTER TABLE tenant_app.task_status_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.task_status_log FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_status_log_tenant_isolation ON tenant_app.task_status_log;
CREATE POLICY task_status_log_tenant_isolation ON tenant_app.task_status_log
  USING (tenant_id = current_setting('app.current_tenant', true));

ALTER TABLE tenant_app.task_comment ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.task_comment FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_comment_tenant_isolation ON tenant_app.task_comment;
CREATE POLICY task_comment_tenant_isolation ON tenant_app.task_comment
  USING (tenant_id = current_setting('app.current_tenant', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.task_main TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.task_assignee TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.task_status_log TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.task_comment TO lc_app;

-- Backfill from legacy case_tasks table for compatibility
INSERT INTO tenant_app.task_main (id, tenant_id, case_id, title, task_type, status, priority, related_type, related_id, note, created_by, created_at, updated_at)
SELECT ct.id, ct.tenant_id, ct.case_id, ct.title, ct.task_type, ct.status, ct.priority, ct.related_type, ct.related_id, ct.note, ct.created_by, ct.created_at, ct.updated_at
FROM tenant_app.case_tasks ct
WHERE NOT EXISTS (
    SELECT 1 FROM tenant_app.task_main tm WHERE tm.id = ct.id
);

INSERT INTO tenant_app.task_assignee (id, tenant_id, task_id, user_id, role_in_task, assigned_at, accepted_at)
SELECT
    'TA-' || SUBSTRING(md5(ct.id || '-' || ct.assignee_id) FROM 1 FOR 8),
    ct.tenant_id,
    ct.id,
    ct.assignee_id,
    'ASSIGNEE',
    COALESCE(ct.created_at, now()),
    CASE WHEN ct.status IN ('WORKING','IN_PROGRESS','SUBMITTED','REVIEW','DONE','REJECTED') THEN ct.updated_at ELSE NULL END
FROM tenant_app.case_tasks ct
WHERE ct.assignee_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM tenant_app.task_assignee ta WHERE ta.tenant_id = ct.tenant_id AND ta.task_id = ct.id AND ta.user_id = ct.assignee_id
  );

INSERT INTO tenant_app.task_status_log (id, tenant_id, task_id, from_status, to_status, operator_id, comment, created_at)
SELECT
    'TSL-' || SUBSTRING(md5(tm.id || '-INIT') FROM 1 FOR 8),
    tm.tenant_id,
    tm.id,
    NULL,
    tm.status,
    tm.created_by,
    'INIT_BACKFILL',
    COALESCE(tm.created_at, now())
FROM tenant_app.task_main tm
WHERE NOT EXISTS (
    SELECT 1 FROM tenant_app.task_status_log tsl WHERE tsl.tenant_id = tm.tenant_id AND tsl.task_id = tm.id
);
