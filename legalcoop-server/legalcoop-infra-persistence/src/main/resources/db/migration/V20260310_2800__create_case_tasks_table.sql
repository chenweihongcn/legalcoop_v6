-- V20260310_2800: case_tasks table + RLS

CREATE TABLE IF NOT EXISTS tenant_app.case_tasks (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,
    title           VARCHAR(256) NOT NULL,
    task_type       VARCHAR(64) NOT NULL,
    status          VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    priority        VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    assignee_id     VARCHAR(40),
    assignee_name   VARCHAR(128),
    due_at          TIMESTAMPTZ,
    related_type    VARCHAR(40),
    related_id      VARCHAR(40),
    note            TEXT,
    created_by      VARCHAR(40),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_case_tasks_tenant_case ON tenant_app.case_tasks(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_case_tasks_assignee ON tenant_app.case_tasks(tenant_id, assignee_id);

-- RLS
ALTER TABLE tenant_app.case_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_tasks FORCE ROW LEVEL SECURITY;
CREATE POLICY p_case_tasks_tenant_isolation ON tenant_app.case_tasks
    USING (tenant_id = current_setting('app.current_tenant', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_tasks TO lc_app;
