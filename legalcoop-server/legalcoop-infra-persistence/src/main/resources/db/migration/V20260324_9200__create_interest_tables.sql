-- V20260324_9200: Interest module tables (funds domain extension)
-- Mirror of Node migration V018__create_interest_tables.sql

-- 1. case_claim_items
CREATE TABLE IF NOT EXISTS tenant_app.case_claim_items (
    id                VARCHAR(64) PRIMARY KEY,
    tenant_id         VARCHAR(64) NOT NULL,
    case_id           VARCHAR(64) NOT NULL,
    category          VARCHAR(64) NOT NULL,
    label             VARCHAR(128) NOT NULL,
    amount            NUMERIC(18,2) NOT NULL,
    currency          VARCHAR(8)  NOT NULL DEFAULT 'CNY',
    rate_basis        VARCHAR(32),
    rate_value        NUMERIC(10,6),
    start_date        DATE,
    end_date          DATE,
    legal_ref         VARCHAR(256),
    note              TEXT,
    sort_order        INT NOT NULL DEFAULT 0,
    enabled           BOOLEAN NOT NULL DEFAULT TRUE,
    created_by        VARCHAR(64),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_claim_items_tenant_case ON tenant_app.case_claim_items(tenant_id, case_id);
ALTER TABLE tenant_app.case_claim_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_claim_items FORCE ROW LEVEL SECURITY;
CREATE POLICY p_claim_items_tenant ON tenant_app.case_claim_items
    USING (tenant_id = current_setting('app.current_tenant', true));

-- 2. case_interest_rule_sets
CREATE TABLE IF NOT EXISTS tenant_app.case_interest_rule_sets (
    id                          VARCHAR(64) PRIMARY KEY,
    tenant_id                   VARCHAR(64) NOT NULL,
    case_id                     VARCHAR(64) NOT NULL,
    name                        VARCHAR(128) NOT NULL,
    is_default                  BOOLEAN NOT NULL DEFAULT FALSE,
    enabled                     BOOLEAN NOT NULL DEFAULT TRUE,
    payment_order_json          JSONB NOT NULL DEFAULT '[]'::jsonb,
    general_interest_policy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    overdue_interest_policy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    rounding_policy_json        JSONB NOT NULL DEFAULT '{}'::jsonb,
    pause_policy_json           JSONB NOT NULL DEFAULT '{}'::jsonb,
    display_legal_refs_json     JSONB NOT NULL DEFAULT '[]'::jsonb,
    note                        TEXT,
    created_by                  VARCHAR(64),
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rule_sets_tenant_case ON tenant_app.case_interest_rule_sets(tenant_id, case_id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_rule_sets_default
    ON tenant_app.case_interest_rule_sets(tenant_id, case_id)
    WHERE is_default = TRUE AND enabled = TRUE;
ALTER TABLE tenant_app.case_interest_rule_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_interest_rule_sets FORCE ROW LEVEL SECURITY;
CREATE POLICY p_rule_sets_tenant ON tenant_app.case_interest_rule_sets
    USING (tenant_id = current_setting('app.current_tenant', true));

-- 3. interest_rate_index_entries (platform-level, NO RLS)
CREATE TABLE IF NOT EXISTS platform_app.interest_rate_index_entries (
    id              VARCHAR(64) PRIMARY KEY,
    index_code      VARCHAR(32) NOT NULL,
    effective_date  DATE NOT NULL,
    rate_value      NUMERIC(10,6) NOT NULL,
    source_label    VARCHAR(128),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_rate_index_code_date
    ON platform_app.interest_rate_index_entries(index_code, effective_date);

-- 4. case_interest_events
CREATE TABLE IF NOT EXISTS tenant_app.case_interest_events (
    id              VARCHAR(64) PRIMARY KEY,
    tenant_id       VARCHAR(64) NOT NULL,
    case_id         VARCHAR(64) NOT NULL,
    event_type      VARCHAR(64) NOT NULL,
    event_date      DATE NOT NULL,
    amount          NUMERIC(18,2),
    description     TEXT,
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order      INT NOT NULL DEFAULT 0,
    created_by      VARCHAR(64),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_interest_events_tenant_case ON tenant_app.case_interest_events(tenant_id, case_id);
ALTER TABLE tenant_app.case_interest_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_interest_events FORCE ROW LEVEL SECURITY;
CREATE POLICY p_interest_events_tenant ON tenant_app.case_interest_events
    USING (tenant_id = current_setting('app.current_tenant', true));

-- 5. case_payment_applications
CREATE TABLE IF NOT EXISTS tenant_app.case_payment_applications (
    id                  VARCHAR(64) PRIMARY KEY,
    tenant_id           VARCHAR(64) NOT NULL,
    case_id             VARCHAR(64) NOT NULL,
    source_txn_id       VARCHAR(64),
    effective_date      DATE NOT NULL,
    total_amount        NUMERIC(18,2) NOT NULL,
    applied_json        JSONB NOT NULL DEFAULT '[]'::jsonb,
    status              VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    note                TEXT,
    enabled             BOOLEAN NOT NULL DEFAULT TRUE,
    created_by          VARCHAR(64),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_apps_tenant_case ON tenant_app.case_payment_applications(tenant_id, case_id);
ALTER TABLE tenant_app.case_payment_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_payment_applications FORCE ROW LEVEL SECURITY;
CREATE POLICY p_payment_apps_tenant ON tenant_app.case_payment_applications
    USING (tenant_id = current_setting('app.current_tenant', true));

-- 6. case_interest_calc_runs
CREATE TABLE IF NOT EXISTS tenant_app.case_interest_calc_runs (
    id                VARCHAR(64) PRIMARY KEY,
    tenant_id         VARCHAR(64) NOT NULL,
    case_id           VARCHAR(64) NOT NULL,
    rule_set_id       VARCHAR(64),
    calc_date         DATE NOT NULL,
    status            VARCHAR(32) NOT NULL DEFAULT 'PREVIEW',
    total_principal   NUMERIC(18,2) NOT NULL DEFAULT 0,
    total_interest    NUMERIC(18,2) NOT NULL DEFAULT 0,
    total_overdue     NUMERIC(18,2) NOT NULL DEFAULT 0,
    total_fees        NUMERIC(18,2) NOT NULL DEFAULT 0,
    total_paid        NUMERIC(18,2) NOT NULL DEFAULT 0,
    grand_total       NUMERIC(18,2) NOT NULL DEFAULT 0,
    snapshot_json     JSONB,
    confirmed_by      VARCHAR(64),
    confirmed_at      TIMESTAMPTZ,
    note              TEXT,
    created_by        VARCHAR(64),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_calc_runs_tenant_case ON tenant_app.case_interest_calc_runs(tenant_id, case_id);
ALTER TABLE tenant_app.case_interest_calc_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_interest_calc_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY p_calc_runs_tenant ON tenant_app.case_interest_calc_runs
    USING (tenant_id = current_setting('app.current_tenant', true));

-- 7. case_interest_calc_run_lines
CREATE TABLE IF NOT EXISTS tenant_app.case_interest_calc_run_lines (
    id                VARCHAR(64) PRIMARY KEY,
    tenant_id         VARCHAR(64) NOT NULL,
    run_id            VARCHAR(64) NOT NULL,
    claim_item_id     VARCHAR(64),
    category          VARCHAR(64) NOT NULL,
    label             VARCHAR(128),
    base_amount       NUMERIC(18,2) NOT NULL DEFAULT 0,
    rate_applied      NUMERIC(10,6),
    days              INT,
    start_date        DATE,
    end_date          DATE,
    interest_amount   NUMERIC(18,2) NOT NULL DEFAULT 0,
    paid_amount       NUMERIC(18,2) NOT NULL DEFAULT 0,
    outstanding       NUMERIC(18,2) NOT NULL DEFAULT 0,
    sort_order        INT NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_calc_lines_run ON tenant_app.case_interest_calc_run_lines(run_id);
ALTER TABLE tenant_app.case_interest_calc_run_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_interest_calc_run_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY p_calc_lines_tenant ON tenant_app.case_interest_calc_run_lines
    USING (tenant_id = current_setting('app.current_tenant', true));

-- Seed LPR rates
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label)
VALUES
    ('LPR-2024-01', 'LPR_1Y', '2024-01-22', 0.0345, '2024年1月LPR'),
    ('LPR-2024-02', 'LPR_1Y', '2024-02-20', 0.0345, '2024年2月LPR'),
    ('LPR-2024-07', 'LPR_1Y', '2024-07-22', 0.0335, '2024年7月LPR'),
    ('LPR-2024-10', 'LPR_1Y', '2024-10-21', 0.0310, '2024年10月LPR'),
    ('LPR-2025-01', 'LPR_1Y', '2025-01-20', 0.0310, '2025年1月LPR'),
    ('LPR-2025-05', 'LPR_1Y', '2025-05-20', 0.0310, '2025年5月LPR'),
    ('LPR5-2024-01', 'LPR_5Y', '2024-01-22', 0.0395, '2024年1月LPR5Y'),
    ('LPR5-2024-02', 'LPR_5Y', '2024-02-20', 0.0395, '2024年2月LPR5Y'),
    ('LPR5-2024-07', 'LPR_5Y', '2024-07-22', 0.0380, '2024年7月LPR5Y'),
    ('LPR5-2024-10', 'LPR_5Y', '2024-10-21', 0.0360, '2024年10月LPR5Y'),
    ('LPR5-2025-01', 'LPR_5Y', '2025-01-20', 0.0360, '2025年1月LPR5Y'),
    ('LPR5-2025-05', 'LPR_5Y', '2025-05-20', 0.0360, '2025年5月LPR5Y')
ON CONFLICT DO NOTHING;
