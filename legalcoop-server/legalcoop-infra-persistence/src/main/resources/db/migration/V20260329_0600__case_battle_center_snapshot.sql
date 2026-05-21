-- V20260329_0600: optional case battle center snapshot cache table

CREATE TABLE IF NOT EXISTS tenant_app.case_dashboard_snapshot (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,
    snapshot_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
    snapshot_ver    INTEGER NOT NULL DEFAULT 1,
    generated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    generated_by    VARCHAR(40)
);

CREATE INDEX IF NOT EXISTS idx_case_dashboard_snapshot_case
    ON tenant_app.case_dashboard_snapshot(tenant_id, case_id, generated_at DESC);

ALTER TABLE tenant_app.case_dashboard_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_dashboard_snapshot FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS case_dashboard_snapshot_tenant_isolation ON tenant_app.case_dashboard_snapshot;
CREATE POLICY case_dashboard_snapshot_tenant_isolation ON tenant_app.case_dashboard_snapshot
    USING (
      (tenant_id::text = current_setting('app.current_tenant', true))
      OR (current_setting('app.platform_bypass', true) = 'true')
    );

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_dashboard_snapshot TO lc_app;
