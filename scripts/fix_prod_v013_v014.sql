-- fix_prod_v013_v014.sql (round 3)
-- 完整 V012 + V013 补完

-- ═══════ V012: 完整迁移 ═══════

-- 1. case_number_seq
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
    ON tenant_app.case_number_seq AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
    WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)));

-- 2. next_case_no function
CREATE OR REPLACE FUNCTION tenant_app.next_case_no(p_tenant_id varchar, p_now timestamptz default now())
RETURNS varchar AS $$
DECLARE
    v_ym char(6);
    v_next integer;
    v_case_no varchar(64);
BEGIN
    v_ym := to_char(p_now, 'YYYYMM');
    INSERT INTO tenant_app.case_number_seq (tenant_id, year_month, next_val, created_at, updated_at)
    VALUES (p_tenant_id, v_ym, 2, p_now, p_now)
    ON CONFLICT (tenant_id, year_month) DO UPDATE
    SET next_val = case_number_seq.next_val + 1, updated_at = p_now
    RETURNING (CASE WHEN EXCLUDED.next_val = 2 THEN 1 ELSE case_number_seq.next_val END) INTO v_next;
    v_case_no := 'A' || v_ym || '-' || lpad(v_next::varchar, 4, '0');
    RETURN v_case_no;
END;
$$ LANGUAGE plpgsql;

-- 3. cases 表额外列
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

-- 4. subjects 表额外列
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

-- 5. case_legal_basis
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
    ON tenant_app.case_legal_basis AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
    WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)));

-- 6. case_amount_items
CREATE TABLE IF NOT EXISTS tenant_app.case_amount_items (
    id varchar(40) primary key default gen_random_uuid()::varchar,
    tenant_id varchar(40) not null,
    case_id varchar(40) not null,
    item_type varchar(64) not null,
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
    ON tenant_app.case_amount_items AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
    WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)));

-- 7. case_fee_agreements
CREATE TABLE IF NOT EXISTS tenant_app.case_fee_agreements (
    id varchar(40) primary key default gen_random_uuid()::varchar,
    tenant_id varchar(40) not null,
    case_id varchar(40) not null,
    fee_type varchar(64) not null,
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
    ON tenant_app.case_fee_agreements AS PERMISSIVE FOR ALL TO public
    USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
    WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)));

-- ═══════ V013 补完：lifecycle_status (幂等) ═══════

-- 1) 添加 lifecycle_status 列（幂等）
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='lifecycle_status'
  ) THEN
    ALTER TABLE tenant_app.cases ADD COLUMN lifecycle_status VARCHAR(32);
  END IF;
END $$;

-- 2) 回填已有数据
UPDATE tenant_app.cases SET lifecycle_status = CASE
  WHEN status = 'PENDING_REVIEW' THEN 'INTAKE_REVIEW'
  WHEN status = 'REJECTED' THEN 'MANDATE_TERMINATED'
  WHEN status = 'CLOSED' THEN 'ARCHIVED'
  WHEN process_stage = 'CLOSED' THEN 'ARCHIVED'
  WHEN stage_code IN ('PAUSED','SUSPENDED','HOLD') THEN 'PAUSED'
  WHEN stage_code IN ('WITHDRAWN','TERMINATED_MANDATE','CANCELLED_MANDATE') THEN 'MANDATE_TERMINATED'
  ELSE 'IN_PROGRESS'
END
WHERE lifecycle_status IS NULL;

-- 3) NOT NULL + default
ALTER TABLE tenant_app.cases ALTER COLUMN lifecycle_status SET NOT NULL;
ALTER TABLE tenant_app.cases ALTER COLUMN lifecycle_status SET DEFAULT 'IN_PROGRESS';

-- 4) CHECK 约束（幂等）
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.check_constraints
    WHERE constraint_schema='tenant_app' AND constraint_name='chk_lifecycle_status') THEN
    ALTER TABLE tenant_app.cases ADD CONSTRAINT chk_lifecycle_status
      CHECK (lifecycle_status IN ('INTAKE_REVIEW','IN_PROGRESS','PAUSED','MANDATE_TERMINATED','ARCHIVED'));
  END IF;
END $$;

-- 5) 索引
CREATE INDEX IF NOT EXISTS idx_cases_tenant_lifecycle ON tenant_app.cases (tenant_id, lifecycle_status);
