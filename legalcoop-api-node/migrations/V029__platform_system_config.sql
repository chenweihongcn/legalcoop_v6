-- V029: 平台系统配置表 (KV store for API tokens, feature flags, etc.)
BEGIN;

CREATE TABLE IF NOT EXISTS platform_app.system_config (
    config_key   VARCHAR(128) PRIMARY KEY,
    config_value TEXT NOT NULL,
    description  VARCHAR(256),
    updated_by   VARCHAR(64),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE platform_app.system_config IS '平台级 KV 配置（API密钥、功能开关等）';

COMMIT;
