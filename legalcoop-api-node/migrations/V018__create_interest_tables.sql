-- V018: 执行利息模块 — 7 new tables (funds domain extension)
-- Tables: case_claim_items, case_interest_rule_sets, interest_rate_index_entries (platform_app),
--         case_interest_events, case_payment_applications, case_interest_calc_runs, case_interest_calc_run_lines
BEGIN;

-- ═══════════════════════════════════════════════════════════════
-- 1. case_claim_items — 债权明细项
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.case_claim_items (
    id                VARCHAR(64) PRIMARY KEY,
    tenant_id         VARCHAR(64) NOT NULL,
    case_id           VARCHAR(64) NOT NULL,
    category          VARCHAR(64) NOT NULL,
    -- PRINCIPAL | GENERAL_INTEREST_FIXED | GENERAL_INTEREST_FLOATING
    -- CASE_FEE | PRESERVATION_FEE | APPRAISAL_FEE | AUCTION_FEE
    -- ANNOUNCEMENT_FEE | EXECUTION_FEE_ADVANCE | OTHER_MONEY
    label             VARCHAR(128) NOT NULL,
    amount            NUMERIC(18,2) NOT NULL,
    currency          VARCHAR(8)  NOT NULL DEFAULT 'CNY',
    rate_basis        VARCHAR(32),          -- FIXED | LPR_PLUS | CUSTOM
    rate_value        NUMERIC(10,6),        -- 固定利率 or 加点基点数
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
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_claim_items;
CREATE POLICY "tenant_isolation" ON tenant_app.case_claim_items
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 2. case_interest_rule_sets — 利息计算规则包
-- ═══════════════════════════════════════════════════════════════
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
-- Partial unique index: at most one default rule per case
CREATE UNIQUE INDEX IF NOT EXISTS ux_rule_sets_default
    ON tenant_app.case_interest_rule_sets(tenant_id, case_id)
    WHERE is_default = TRUE AND enabled = TRUE;

ALTER TABLE tenant_app.case_interest_rule_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_interest_rule_sets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_rule_sets;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_rule_sets
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 3. interest_rate_index_entries — 官方利率指数表 (PLATFORM level)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS platform_app.interest_rate_index_entries (
    id              VARCHAR(64) PRIMARY KEY,
    index_code      VARCHAR(32) NOT NULL,   -- LPR_1Y | LPR_5Y | PBOC_BENCHMARK
    effective_date  DATE NOT NULL,
    rate_value      NUMERIC(10,6) NOT NULL,  -- 年利率，如 0.0385 = 3.85%
    source_label    VARCHAR(128),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_rate_index_code_date
    ON platform_app.interest_rate_index_entries(index_code, effective_date);
CREATE INDEX IF NOT EXISTS idx_rate_index_code ON platform_app.interest_rate_index_entries(index_code);

-- Platform-level table: NO RLS (platform_app bypass)

-- ═══════════════════════════════════════════════════════════════
-- 4. case_interest_events — 利息事件时间线
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.case_interest_events (
    id              VARCHAR(64) PRIMARY KEY,
    tenant_id       VARCHAR(64) NOT NULL,
    case_id         VARCHAR(64) NOT NULL,
    event_type      VARCHAR(64) NOT NULL,
    -- TITLE_EFFECTIVE | DUE_DATE | PAYMENT | SUSPEND | RESUME
    -- OFFSET_COMPLETED | FX_LOCK | MANUAL_ADJUST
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
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_events;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_events
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 5. case_payment_applications — 付款抵充/冲销
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.case_payment_applications (
    id                  VARCHAR(64) PRIMARY KEY,
    tenant_id           VARCHAR(64) NOT NULL,
    case_id             VARCHAR(64) NOT NULL,
    source_txn_id       VARCHAR(64),
    effective_date      DATE NOT NULL,
    total_amount        NUMERIC(18,2) NOT NULL,
    applied_json        JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- [ { claimItemId, category, appliedAmount } ... ]
    status              VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    -- DRAFT | APPLIED | REVOKED
    note                TEXT,
    enabled             BOOLEAN NOT NULL DEFAULT TRUE,
    created_by          VARCHAR(64),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_apps_tenant_case ON tenant_app.case_payment_applications(tenant_id, case_id);

ALTER TABLE tenant_app.case_payment_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_payment_applications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_payment_applications;
CREATE POLICY "tenant_isolation" ON tenant_app.case_payment_applications
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 6. case_interest_calc_runs — 利息计算快照
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.case_interest_calc_runs (
    id                VARCHAR(64) PRIMARY KEY,
    tenant_id         VARCHAR(64) NOT NULL,
    case_id           VARCHAR(64) NOT NULL,
    rule_set_id       VARCHAR(64),
    calc_date         DATE NOT NULL,               -- 计算截止日
    status            VARCHAR(32) NOT NULL DEFAULT 'PREVIEW',
    -- PREVIEW | CONFIRMED | COURT_EXPORT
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
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_calc_runs;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_calc_runs
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- 7. case_interest_calc_run_lines — 计算明细行
-- ═══════════════════════════════════════════════════════════════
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
CREATE INDEX IF NOT EXISTS idx_calc_lines_tenant ON tenant_app.case_interest_calc_run_lines(tenant_id);

ALTER TABLE tenant_app.case_interest_calc_run_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_interest_calc_run_lines FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_interest_calc_run_lines;
CREATE POLICY "tenant_isolation" ON tenant_app.case_interest_calc_run_lines
    AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true'));

-- ═══════════════════════════════════════════════════════════════
-- Seed: 预填 LPR利率 for interest_rate_index_entries
-- ═══════════════════════════════════════════════════════════════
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
ON CONFLICT (index_code, effective_date) DO NOTHING;

COMMIT;
