-- V20260310_3100: Fund tables + RLS

CREATE TABLE IF NOT EXISTS tenant_app.case_fund_transactions (
    id              VARCHAR(40) PRIMARY KEY,
    tenant_id       VARCHAR(40) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,
    type            VARCHAR(32) NOT NULL,
    status          VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    amount          NUMERIC(18,2) NOT NULL,
    currency        VARCHAR(8) NOT NULL DEFAULT 'CNY',
    payer_name      VARCHAR(128),
    reference_no    VARCHAR(128),
    occurred_at     TIMESTAMPTZ,
    note            TEXT,
    created_by      VARCHAR(40),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fund_txn_tenant_case ON tenant_app.case_fund_transactions(tenant_id, case_id);

ALTER TABLE tenant_app.case_fund_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_fund_transactions FORCE ROW LEVEL SECURITY;
CREATE POLICY p_fund_txn_tenant ON tenant_app.case_fund_transactions
    USING (tenant_id = current_setting('app.current_tenant', true));
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_fund_transactions TO lc_app;

CREATE TABLE IF NOT EXISTS tenant_app.case_fund_allocations (
    id                      VARCHAR(40) PRIMARY KEY,
    tenant_id               VARCHAR(40) NOT NULL,
    case_id                 VARCHAR(40) NOT NULL,
    source_transaction_id   VARCHAR(40) NOT NULL,
    allocation_type         VARCHAR(32) NOT NULL,
    amount                  NUMERIC(18,2) NOT NULL,
    currency                VARCHAR(8) NOT NULL DEFAULT 'CNY',
    receiver_type           VARCHAR(64),
    receiver_name           VARCHAR(128),
    note                    TEXT,
    created_by              VARCHAR(40),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fund_alloc_tenant_case ON tenant_app.case_fund_allocations(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_fund_alloc_source ON tenant_app.case_fund_allocations(source_transaction_id);

ALTER TABLE tenant_app.case_fund_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_fund_allocations FORCE ROW LEVEL SECURITY;
CREATE POLICY p_fund_alloc_tenant ON tenant_app.case_fund_allocations
    USING (tenant_id = current_setting('app.current_tenant', true));
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_fund_allocations TO lc_app;
