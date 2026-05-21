-- V066: Create audit_events table (referenced by backend but never created)
CREATE TABLE IF NOT EXISTS tenant_app.audit_events (
    id              TEXT PRIMARY KEY,
    tenant_id       TEXT NOT NULL,
    actor_user_id   TEXT,
    actor_role_code TEXT,
    action_code     TEXT NOT NULL,
    target_type     TEXT,
    target_id       TEXT,
    result_code     TEXT DEFAULT 'SUCCESS',
    reason          TEXT,
    request_id      TEXT,
    extra_json      JSONB DEFAULT '{}',
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE tenant_app.audit_events ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'audit_events_tenant_isolation') THEN
        CREATE POLICY audit_events_tenant_isolation ON tenant_app.audit_events
            USING (tenant_id = current_setting('app.current_tenant', true));
    END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_audit_events_tenant ON tenant_app.audit_events(tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_action_target ON tenant_app.audit_events(action_code, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_created ON tenant_app.audit_events(created_at DESC);

-- Grant permissions
GRANT ALL ON tenant_app.audit_events TO legalcoop;
