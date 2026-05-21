-- V20260326_9700__clue_asset_conversion_links.sql
-- 线索-财产多对多关联与转化事件

BEGIN;

CREATE TABLE IF NOT EXISTS tenant_app.clue_asset_links (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        VARCHAR(40) NOT NULL,
    case_id          VARCHAR(40) NOT NULL,
    clue_id          VARCHAR(40) NOT NULL,
    asset_id         UUID NOT NULL,
    link_type        VARCHAR(32) NOT NULL DEFAULT 'DERIVED',
    confidence_score NUMERIC(5,2),
    relation_note    TEXT,
    created_by       VARCHAR(64),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_clue_asset_link UNIQUE (tenant_id, clue_id, asset_id)
);

CREATE INDEX IF NOT EXISTS idx_clue_asset_links_tenant_case
    ON tenant_app.clue_asset_links(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_clue_asset_links_tenant_clue
    ON tenant_app.clue_asset_links(tenant_id, clue_id);
CREATE INDEX IF NOT EXISTS idx_clue_asset_links_tenant_asset
    ON tenant_app.clue_asset_links(tenant_id, asset_id);

ALTER TABLE tenant_app.clue_asset_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.clue_asset_links FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON tenant_app.clue_asset_links;
CREATE POLICY tenant_isolation ON tenant_app.clue_asset_links
    AS PERMISSIVE
    FOR ALL
    TO public
    USING (
        (tenant_id = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
    )
    WITH CHECK (
        (tenant_id = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
    );

CREATE TABLE IF NOT EXISTS tenant_app.clue_conversion_events (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id         VARCHAR(40) NOT NULL,
    case_id           VARCHAR(40) NOT NULL,
    conversion_no     VARCHAR(64) NOT NULL,
    source_clue_ids   JSONB NOT NULL,
    target_asset_ids  JSONB NOT NULL,
    mode              VARCHAR(32) NOT NULL,
    reason            TEXT,
    evidence_snapshot JSONB,
    operator_id       VARCHAR(64),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_clue_conversion_no UNIQUE (tenant_id, conversion_no)
);

CREATE INDEX IF NOT EXISTS idx_clue_conversion_events_tenant_case
    ON tenant_app.clue_conversion_events(tenant_id, case_id);

ALTER TABLE tenant_app.clue_conversion_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.clue_conversion_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON tenant_app.clue_conversion_events;
CREATE POLICY tenant_isolation ON tenant_app.clue_conversion_events
    AS PERMISSIVE
    FOR ALL
    TO public
    USING (
        (tenant_id = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
    )
    WITH CHECK (
        (tenant_id = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
    );

COMMIT;
