-- V20260310_5200: Create platform-level audit events table for login tracking
-- This table is in ops_app (no RLS) so login audit can be written regardless of tenant context

CREATE TABLE IF NOT EXISTS ops_app.platform_audit_events (
    id              VARCHAR(40)  PRIMARY KEY,
    actor_user_id   VARCHAR(40),
    actor_role      VARCHAR(64),
    action_code     VARCHAR(64)  NOT NULL,
    target_type     VARCHAR(64),
    target_id       VARCHAR(128),
    result_code     VARCHAR(32),
    reason          VARCHAR(512),
    request_id      VARCHAR(64),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pae_action_code ON ops_app.platform_audit_events(action_code);
CREATE INDEX IF NOT EXISTS idx_pae_created_at  ON ops_app.platform_audit_events(created_at);
