-- V20260325_9500__fix_bank_statement_schema.sql
-- Description: Patch to align bank statement tables created in V018 with the formal project schema.
-- This replaces the original V018 tables which were missing tenant_app schema, had incorrect RLS context, and wrong foreign keys/types.

-- 1. Drop existing mismatched tables
-- Dropping these tables is safe because the previous V018 created them in the wrong schema (or with wrong types)
-- and no production data has been successfully ingested into them yet due to the backend defects.
DROP TABLE IF EXISTS case_statement_entries CASCADE;
DROP TABLE IF EXISTS case_statement_batches CASCADE;
DROP TABLE IF EXISTS case_statement_accounts CASCADE;
DROP TABLE IF EXISTS tenant_app.case_statement_entries CASCADE;
DROP TABLE IF EXISTS tenant_app.case_statement_batches CASCADE;
DROP TABLE IF EXISTS tenant_app.case_statement_accounts CASCADE;

CREATE OR REPLACE FUNCTION platform_app.update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 2. Recreate tables in the formal `tenant_app` schema

-- tenant_app.case_statement_accounts: Bank Accounts
CREATE TABLE tenant_app.case_statement_accounts (
    id VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
    tenant_id VARCHAR(40) NOT NULL,
    case_id VARCHAR(40) NOT NULL REFERENCES tenant_app.cases(id),
    subject_id VARCHAR(40) REFERENCES tenant_app.subjects(id), -- Formal subjects table mapping
    account_name VARCHAR(255) NOT NULL,
    bank_name VARCHAR(255),
    account_no_suffix VARCHAR(50),
    account_type VARCHAR(50), 
    source VARCHAR(50),       
    is_key_focus BOOLEAN DEFAULT false,
    remark TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_case_stmt_acct_tenant ON tenant_app.case_statement_accounts(tenant_id);
CREATE INDEX idx_case_stmt_acct_case ON tenant_app.case_statement_accounts(case_id);
CREATE TRIGGER set_case_stmt_acct_updated_at BEFORE UPDATE ON tenant_app.case_statement_accounts FOR EACH ROW EXECUTE FUNCTION platform_app.update_modified_column();

ALTER TABLE tenant_app.case_statement_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_statement_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON tenant_app.case_statement_accounts 
    FOR ALL 
    USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
    );


-- tenant_app.case_statement_batches: Import Batches
CREATE TABLE tenant_app.case_statement_batches (
    id VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
    tenant_id VARCHAR(40) NOT NULL,
    case_id VARCHAR(40) NOT NULL REFERENCES tenant_app.cases(id),
    account_id VARCHAR(40) NOT NULL REFERENCES tenant_app.case_statement_accounts(id) ON DELETE CASCADE,
    batch_name VARCHAR(255) NOT NULL,
    date_from DATE,
    date_to DATE,
    source_type VARCHAR(50),
    source_file_id VARCHAR(255), 
    total_rows INTEGER DEFAULT 0,
    total_in_amount NUMERIC(15, 2) DEFAULT 0,
    total_out_amount NUMERIC(15, 2) DEFAULT 0,
    parse_status VARCHAR(50) DEFAULT 'COMPLETED',
    review_status VARCHAR(50) DEFAULT 'UNREVIEWED',
    remark TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_case_stmt_batch_tenant ON tenant_app.case_statement_batches(tenant_id);
CREATE INDEX idx_case_stmt_batch_case ON tenant_app.case_statement_batches(case_id);
CREATE INDEX idx_case_stmt_batch_account ON tenant_app.case_statement_batches(account_id);
CREATE TRIGGER set_case_stmt_batch_updated_at BEFORE UPDATE ON tenant_app.case_statement_batches FOR EACH ROW EXECUTE FUNCTION platform_app.update_modified_column();

ALTER TABLE tenant_app.case_statement_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_statement_batches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON tenant_app.case_statement_batches 
    FOR ALL 
    USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
    );


-- tenant_app.case_statement_entries: Line-by-line Structured Entries
CREATE TABLE tenant_app.case_statement_entries (
    id VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
    tenant_id VARCHAR(40) NOT NULL,
    case_id VARCHAR(40) NOT NULL REFERENCES tenant_app.cases(id),
    batch_id VARCHAR(40) NOT NULL REFERENCES tenant_app.case_statement_batches(id) ON DELETE CASCADE,
    account_id VARCHAR(40) NOT NULL REFERENCES tenant_app.case_statement_accounts(id) ON DELETE CASCADE,
    txn_date DATE NOT NULL,
    txn_time TIME,
    direction VARCHAR(10) NOT NULL, 
    amount NUMERIC(15, 2) NOT NULL,
    balance NUMERIC(15, 2),
    counterpart_name VARCHAR(255),
    counterpart_account VARCHAR(255),
    counterpart_bank VARCHAR(255),
    summary TEXT,
    channel VARCHAR(100),
    reference_no VARCHAR(100),
    purpose_tag VARCHAR(100),
    
    is_suspicious BOOLEAN DEFAULT false,
    linked_clue_id VARCHAR(40), 
    linked_evidence_extract_id VARCHAR(40), 
    annotation_text TEXT, 
    
    remark TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_case_stmt_entry_tenant ON tenant_app.case_statement_entries(tenant_id);
CREATE INDEX idx_case_stmt_entry_case ON tenant_app.case_statement_entries(case_id);
CREATE INDEX idx_case_stmt_entry_batch ON tenant_app.case_statement_entries(batch_id);
CREATE INDEX idx_case_stmt_entry_account ON tenant_app.case_statement_entries(account_id);
CREATE INDEX idx_case_stmt_entry_counterpart ON tenant_app.case_statement_entries(counterpart_name);
CREATE TRIGGER set_case_stmt_entry_updated_at BEFORE UPDATE ON tenant_app.case_statement_entries FOR EACH ROW EXECUTE FUNCTION platform_app.update_modified_column();

ALTER TABLE tenant_app.case_statement_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_statement_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON tenant_app.case_statement_entries 
    FOR ALL 
    USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
    );
