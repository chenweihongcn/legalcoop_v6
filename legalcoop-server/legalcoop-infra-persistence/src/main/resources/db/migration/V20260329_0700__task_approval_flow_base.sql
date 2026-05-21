-- V20260329_0700: Base task approval flow tables

CREATE TABLE IF NOT EXISTS tenant_app.approval_instance (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,
    task_id         VARCHAR(40) NOT NULL,
    action_type     VARCHAR(64) NOT NULL,
    title           VARCHAR(256) NOT NULL,
    status          VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    submitter_id    VARCHAR(40) NOT NULL,
    approver_id     VARCHAR(40),
    approver_name   VARCHAR(100),
    submit_reason   TEXT,
    approve_comment TEXT,
    reject_reason   TEXT,
    approved_at     TIMESTAMPTZ,
    rejected_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_app.approval_action_log (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    approval_id     VARCHAR(40) NOT NULL,
    action          VARCHAR(32) NOT NULL,
    operator_id     VARCHAR(40),
    comment         TEXT,
    snapshot_json   TEXT NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_app.task_approval_relation (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    task_id         VARCHAR(40) NOT NULL,
    approval_id     VARCHAR(40) NOT NULL,
    relation_type   VARCHAR(32) NOT NULL DEFAULT 'PRIMARY',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, task_id, approval_id, relation_type)
);

CREATE INDEX IF NOT EXISTS idx_approval_instance_tenant_case ON tenant_app.approval_instance(tenant_id, case_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_instance_tenant_task ON tenant_app.approval_instance(tenant_id, task_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_instance_tenant_status ON tenant_app.approval_instance(tenant_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_action_log_tenant_approval ON tenant_app.approval_action_log(tenant_id, approval_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_approval_relation_tenant_task ON tenant_app.task_approval_relation(tenant_id, task_id, approval_id);

ALTER TABLE tenant_app.approval_instance ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.approval_instance FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS approval_instance_tenant_isolation ON tenant_app.approval_instance;
CREATE POLICY approval_instance_tenant_isolation ON tenant_app.approval_instance
  USING (tenant_id = current_setting('app.current_tenant', true));

ALTER TABLE tenant_app.approval_action_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.approval_action_log FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS approval_action_log_tenant_isolation ON tenant_app.approval_action_log;
CREATE POLICY approval_action_log_tenant_isolation ON tenant_app.approval_action_log
  USING (tenant_id = current_setting('app.current_tenant', true));

ALTER TABLE tenant_app.task_approval_relation ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.task_approval_relation FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_approval_relation_tenant_isolation ON tenant_app.task_approval_relation;
CREATE POLICY task_approval_relation_tenant_isolation ON tenant_app.task_approval_relation
  USING (tenant_id = current_setting('app.current_tenant', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.approval_instance TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.approval_action_log TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.task_approval_relation TO lc_app;
