-- V080: Create case_alerts and evidences tables
-- case_alerts: referenced by task/alert UI and platform-api-middleware
-- evidences: referenced by graph node detail lookups

-- ============ 1. case_alerts ============
CREATE TABLE IF NOT EXISTS tenant_app.case_alerts (
    id              TEXT PRIMARY KEY DEFAULT ('AL-' || substr(md5(random()::text), 1, 8)),
    tenant_id       TEXT NOT NULL,
    case_id         TEXT NOT NULL,
    alert_type      TEXT DEFAULT 'INFO',
    severity        TEXT DEFAULT 'LOW',
    title           TEXT NOT NULL,
    message         TEXT,
    source_type     TEXT,
    source_id       TEXT,
    triggered_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status          TEXT NOT NULL DEFAULT 'ACTIVE',
    dismissed_by    TEXT,
    dismissed_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE tenant_app.case_alerts ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'case_alerts_tenant_isolation') THEN
        CREATE POLICY case_alerts_tenant_isolation ON tenant_app.case_alerts
            USING (tenant_id = current_setting('app.current_tenant', true));
    END IF;
END $$;

-- Platform bypass
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'case_alerts_platform_bypass') THEN
        CREATE POLICY case_alerts_platform_bypass ON tenant_app.case_alerts
            FOR ALL TO legalcoop
            USING (current_setting('app.current_tenant', true) = '');
    END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_case_alerts_tenant_case ON tenant_app.case_alerts(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_case_alerts_status ON tenant_app.case_alerts(status, severity);

-- Grant
GRANT ALL ON tenant_app.case_alerts TO legalcoop;

-- ============ 2. evidences ============
CREATE TABLE IF NOT EXISTS tenant_app.evidences (
    id                  TEXT PRIMARY KEY DEFAULT ('EV-' || substr(md5(random()::text), 1, 8)),
    tenant_id           TEXT NOT NULL,
    case_id             TEXT NOT NULL,
    title               TEXT NOT NULL,
    evidence_type       TEXT NOT NULL DEFAULT 'OTHER',
    category            TEXT DEFAULT 'written',
    evidence_no         TEXT,
    subject_id          TEXT,
    clue_id             TEXT,
    file_id             TEXT,
    file_name           TEXT,
    file_content_type   TEXT,
    file_size           BIGINT,
    summary             TEXT,
    source              TEXT DEFAULT 'LAWYER_COLLECTED',
    status              TEXT NOT NULL DEFAULT 'REGISTERED',
    sensitivity_level   TEXT NOT NULL DEFAULT 'NORMAL',
    version             INTEGER DEFAULT 1,
    verified_by         TEXT,
    verified_at         TIMESTAMPTZ,
    created_by          TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS
ALTER TABLE tenant_app.evidences ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'evidences_tenant_isolation') THEN
        CREATE POLICY evidences_tenant_isolation ON tenant_app.evidences
            USING (tenant_id = current_setting('app.current_tenant', true));
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'evidences_platform_bypass') THEN
        CREATE POLICY evidences_platform_bypass ON tenant_app.evidences
            FOR ALL TO legalcoop
            USING (current_setting('app.current_tenant', true) = '');
    END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_evidences_tenant_case ON tenant_app.evidences(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_evidences_type ON tenant_app.evidences(evidence_type);

-- Grant
GRANT ALL ON tenant_app.evidences TO legalcoop;
