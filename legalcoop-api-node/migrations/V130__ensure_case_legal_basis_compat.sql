CREATE TABLE IF NOT EXISTS tenant_app.case_legal_basis (
    id varchar(40) primary key default gen_random_uuid()::varchar,
    tenant_id varchar(40) not null,
    case_id varchar(40) not null,
    doc_name varchar(255),
    doc_no varchar(128),
    making_court varchar(255),
    making_date date,
    effective_date date,
    performance_due_date date,
    judgment_content text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS tenant_id varchar(40);
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS case_id varchar(40);
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS doc_name varchar(255);
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS doc_no varchar(128);
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS making_court varchar(255);
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS making_date date;
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS effective_date date;
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS performance_due_date date;
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS judgment_content text;
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS created_at timestamptz not null default now();
ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS updated_at timestamptz not null default now();

ALTER TABLE tenant_app.case_legal_basis ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE tenant_app.case_legal_basis ALTER COLUMN updated_at SET DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_case_legal_basis_case_id ON tenant_app.case_legal_basis(case_id);

ALTER TABLE tenant_app.case_legal_basis ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_legal_basis;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_legal_basis
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
    WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text));