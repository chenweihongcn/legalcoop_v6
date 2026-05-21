-- V20260324_8300: Platform login logs + tenant must_reset_password flow

CREATE TABLE IF NOT EXISTS platform_app.login_logs (
    id                           VARCHAR(40) PRIMARY KEY,
    entry_type                   VARCHAR(16) NOT NULL,
    user_id                      VARCHAR(64),
    username                     VARCHAR(128),
    login_method                 VARCHAR(32) NOT NULL,
    result                       VARCHAR(16) NOT NULL,
    fail_reason                  VARCHAR(512),
    ip_address                   VARCHAR(64),
    user_agent                   VARCHAR(512),
    tenant_id                    VARCHAR(40),
    tenant_name                  VARCHAR(255),
    created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_login_logs_created_at
    ON platform_app.login_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_platform_login_logs_entry_result
    ON platform_app.login_logs(entry_type, result, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_platform_login_logs_tenant
    ON platform_app.login_logs(tenant_id, created_at DESC);

ALTER TABLE tenant_app.tenant_users
    ADD COLUMN IF NOT EXISTS must_reset_password BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE tenant_app.tenant_users
    ADD COLUMN IF NOT EXISTS password_reset_required_at TIMESTAMPTZ;

ALTER TABLE tenant_app.tenant_users
    ADD COLUMN IF NOT EXISTS password_reset_required_by VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_tenant_users_must_reset_password
    ON tenant_app.tenant_users(tenant_id, must_reset_password);
