-- =====================================================================
-- V20260310_1400__add_case_events_and_rls.sql
-- Add case_events table per docs/12-database-design-specification.md §5.6
-- Enable RLS consistent with other tenant tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS tenant_app.case_events (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    case_id             VARCHAR(40) NOT NULL,
    event_code          VARCHAR(64) NOT NULL,
    related_subject_id  VARCHAR(40),
    related_asset_id    VARCHAR(40),
    title               VARCHAR(256) NOT NULL,
    status              VARCHAR(32) NOT NULL DEFAULT 'DONE',
    happened_at         TIMESTAMPTZ NOT NULL,
    payload_json        JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by          VARCHAR(40),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_case_events_tenant_case_time
    ON tenant_app.case_events(tenant_id, case_id, happened_at DESC);

ALTER TABLE tenant_app.case_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_events FORCE ROW LEVEL SECURITY;
CREATE POLICY p_case_events_tenant_isolation ON tenant_app.case_events
    USING (tenant_id = current_setting('app.current_tenant', true));
