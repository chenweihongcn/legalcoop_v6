BEGIN;

-- 1. Create case_number_seq table
CREATE TABLE IF NOT EXISTS tenant_app.case_number_seq (
    tenant_id varchar(40) not null,
    year_month char(6) not null,
    next_val integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (tenant_id, year_month),
    constraint chk_next_val check (next_val >= 1)
);

ALTER TABLE tenant_app.case_number_seq ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_number_seq;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_number_seq
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
    WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)));

-- 2. Create next_case_no function
CREATE OR REPLACE FUNCTION tenant_app.next_case_no(p_tenant_id varchar, p_now timestamptz default now())
RETURNS varchar AS $$
DECLARE
    v_ym char(6);
    v_next integer;
    v_case_no varchar(64);
BEGIN
    v_ym := to_char(p_now, 'YYYYMM');
    INSERT INTO tenant_app.case_number_seq (tenant_id, year_month, next_val, created_at, updated_at)
    VALUES (p_tenant_id, v_ym, 1, p_now, p_now)
    ON CONFLICT (tenant_id, year_month) DO UPDATE
    SET next_val = tenant_app.case_number_seq.next_val + 1, updated_at = p_now
    RETURNING next_val INTO v_next;

    v_case_no := 'A' || v_ym || '-' || lpad(v_next::varchar, 4, '0');
    RETURN v_case_no;
END;
$$ LANGUAGE plpgsql;

-- 3. Alter existing 'cases' table to add persistence columns
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='cause_of_action') THEN
        ALTER TABLE tenant_app.cases ADD COLUMN cause_of_action varchar(255);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='intake_date') THEN
        ALTER TABLE tenant_app.cases ADD COLUMN intake_date date;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='case_developer') THEN
        ALTER TABLE tenant_app.cases ADD COLUMN case_developer varchar(255);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='special_goals') THEN
        ALTER TABLE tenant_app.cases ADD COLUMN special_goals text;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='related_case_no') THEN
        ALTER TABLE tenant_app.cases ADD COLUMN related_case_no varchar(255);
    END IF;
END $$;

-- 4. Alter existing 'subjects' table to add persistence columns
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='subjects' AND column_name='id_number') THEN
        ALTER TABLE tenant_app.subjects ADD COLUMN id_number varchar(128);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='subjects' AND column_name='address') THEN
        ALTER TABLE tenant_app.subjects ADD COLUMN address varchar(512);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='subjects' AND column_name='service_address') THEN
        ALTER TABLE tenant_app.subjects ADD COLUMN service_address varchar(512);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='subjects' AND column_name='phone') THEN
        ALTER TABLE tenant_app.subjects ADD COLUMN phone varchar(64);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='subjects' AND column_name='email') THEN
        ALTER TABLE tenant_app.subjects ADD COLUMN email varchar(128);
    END IF;
END $$;

-- 5. Create case_legal_basis table
CREATE TABLE IF NOT EXISTS tenant_app.case_legal_basis (
    id varchar(40) primary key default gen_random_uuid()::varchar,
    tenant_id varchar(40) not null,
    case_id varchar(40) not null,
    doc_name varchar(255) not null,
    doc_no varchar(128),
    making_court varchar(255),
    making_date date,
    effective_date date,
    performance_due_date date,
    judgment_content text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS idx_case_legal_basis_case_id ON tenant_app.case_legal_basis(case_id);

ALTER TABLE tenant_app.case_legal_basis ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_legal_basis;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_legal_basis
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
    WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)));

-- 6. Create case_amount_items table
CREATE TABLE IF NOT EXISTS tenant_app.case_amount_items (
    id varchar(40) primary key default gen_random_uuid()::varchar,
    tenant_id varchar(40) not null,
    case_id varchar(40) not null,
    item_type varchar(64) not null, -- PRINCIPAL, INTEREST, PENALTY, DEFAULT_INTEREST, OTHER
    amount numeric(19,4) not null default 0,
    calculation_formula text,
    remark text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS idx_case_amount_items_case_id ON tenant_app.case_amount_items(case_id);

ALTER TABLE tenant_app.case_amount_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_amount_items;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_amount_items
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
    WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)));

-- 7. Create case_fee_agreements table
CREATE TABLE IF NOT EXISTS tenant_app.case_fee_agreements (
    id varchar(40) primary key default gen_random_uuid()::varchar,
    tenant_id varchar(40) not null,
    case_id varchar(40) not null,
    fee_type varchar(64) not null, -- FIXED, RISK, HYBRID, HOURLY
    fixed_amount numeric(19,4),
    risk_ratio varchar(255),
    expenses_assumption text,
    remark text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS idx_case_fee_agreements_case_id ON tenant_app.case_fee_agreements(case_id);

ALTER TABLE tenant_app.case_fee_agreements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_fee_agreements;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_fee_agreements
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
    WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)));

COMMIT;
