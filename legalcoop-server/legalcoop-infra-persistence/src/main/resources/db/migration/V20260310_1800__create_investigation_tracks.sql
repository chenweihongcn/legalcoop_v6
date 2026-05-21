-- V20260310_1800: Investigation tracks table + clue enhancements
-- Per docs/11-detailed-business-rules.md §5 (Track rules)

-- 1. investigation_tracks table
CREATE TABLE tenant_app.investigation_tracks (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,
    related_clue_id VARCHAR(40),
    type            VARCHAR(64) NOT NULL,
    title           VARCHAR(256) NOT NULL,
    note            TEXT,
    status          VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    operator        VARCHAR(40),
    created_by      VARCHAR(40),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tracks_tenant_case ON tenant_app.investigation_tracks(tenant_id, case_id);
CREATE INDEX idx_tracks_tenant_clue ON tenant_app.investigation_tracks(tenant_id, related_clue_id);

-- 2. Add summary and created_by to asset_clues (if missing)
ALTER TABLE tenant_app.asset_clues
  ADD COLUMN IF NOT EXISTS summary TEXT,
  ADD COLUMN IF NOT EXISTS created_by VARCHAR(40),
  ADD COLUMN IF NOT EXISTS currency VARCHAR(16) DEFAULT 'CNY';

-- 3. RLS policy for investigation_tracks
ALTER TABLE tenant_app.investigation_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.investigation_tracks FORCE ROW LEVEL SECURITY;
CREATE POLICY p_tracks_tenant_isolation ON tenant_app.investigation_tracks
    USING (tenant_id = current_setting('app.current_tenant', true));
