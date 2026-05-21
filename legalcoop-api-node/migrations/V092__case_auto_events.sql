-- V092: 系统自动联动事件日志表
-- 记录8类业务触发事件的完整日志，供时间线和审计使用

CREATE TABLE IF NOT EXISTS tenant_app.case_auto_events (
    id              VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
    tenant_id       VARCHAR(64) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,
    event_code      VARCHAR(40) NOT NULL,
    payload_json    JSONB,
    triggered_by    VARCHAR(64),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_auto_events_tenant_case
    ON tenant_app.case_auto_events(tenant_id, case_id);

CREATE INDEX IF NOT EXISTS idx_case_auto_events_code
    ON tenant_app.case_auto_events(event_code);

CREATE INDEX IF NOT EXISTS idx_case_auto_events_created
    ON tenant_app.case_auto_events(created_at DESC);

-- RLS
DO $$ BEGIN
    ALTER TABLE tenant_app.case_auto_events ENABLE ROW LEVEL SECURITY;
    ALTER TABLE tenant_app.case_auto_events FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'case_auto_events_tenant_isolation'
                   AND tablename = 'case_auto_events' AND schemaname = 'tenant_app') THEN
        CREATE POLICY case_auto_events_tenant_isolation ON tenant_app.case_auto_events
            AS PERMISSIVE FOR ALL TO public
            USING ((tenant_id::text = current_setting('app.current_tenant', true))
                OR (current_setting('app.platform_bypass', true) = 'true'));
    END IF;
END $$;
