BEGIN;

-- Repair environments where V012/V103 were recorded as applied but the runtime
-- structure still comes from V108 restore tables.
CREATE TABLE IF NOT EXISTS tenant_app.case_number_seq (
    tenant_id varchar(40) not null,
    year_month char(6) not null,
    next_val integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (tenant_id, year_month),
    constraint chk_next_val check (next_val >= 1)
);

ALTER TABLE IF EXISTS tenant_app.case_number_seq
    ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE IF EXISTS tenant_app.case_number_seq
    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'tenant_app'
          AND table_name = 'case_number_seq'
          AND column_name = 'year_month'
    ) AND EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'tenant_app'
          AND table_name = 'case_number_seq'
          AND column_name = 'next_val'
    ) THEN
        EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uk_case_number_seq_tenant_year_month ON tenant_app.case_number_seq (tenant_id, year_month)';
    END IF;
END $$;

ALTER TABLE IF EXISTS tenant_app.case_number_seq ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS tenant_app.case_number_seq FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_number_seq;
CREATE POLICY "tenant_isolation"
    ON tenant_app.case_number_seq
    AS PERMISSIVE
    FOR ALL
    TO public
    USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));

CREATE OR REPLACE FUNCTION tenant_app.next_case_no(p_tenant_id varchar, p_now timestamptz default now())
RETURNS varchar AS $$
DECLARE
    v_now timestamptz := COALESCE(p_now, now());
    v_ym char(6) := to_char(COALESCE(p_now, now()), 'YYYYMM');
    v_month_start date := date_trunc('month', COALESCE(p_now, now()))::date;
    v_next bigint;
    v_has_modern boolean;
    v_has_legacy boolean;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'tenant_app'
          AND table_name = 'case_number_seq'
          AND column_name = 'year_month'
    ) AND EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'tenant_app'
          AND table_name = 'case_number_seq'
          AND column_name = 'next_val'
    ) INTO v_has_modern;

    SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'tenant_app'
          AND table_name = 'case_number_seq'
          AND column_name = 'seq_date'
    ) AND EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'tenant_app'
          AND table_name = 'case_number_seq'
          AND column_name = 'current_no'
    ) INTO v_has_legacy;

    IF v_has_modern THEN
        EXECUTE $sql$
            UPDATE tenant_app.case_number_seq
               SET next_val = next_val + 1,
                   updated_at = $3
             WHERE tenant_id = $1
               AND year_month = $2
         RETURNING next_val
        $sql$
        INTO v_next
        USING p_tenant_id, v_ym, v_now;

        IF v_next IS NULL THEN
            EXECUTE $sql$
                INSERT INTO tenant_app.case_number_seq (tenant_id, year_month, next_val, created_at, updated_at)
                VALUES ($1, $2, 1, $3, $3)
                ON CONFLICT (tenant_id, year_month) DO UPDATE
                SET next_val = tenant_app.case_number_seq.next_val + 1,
                    updated_at = EXCLUDED.updated_at
                RETURNING next_val
            $sql$
            INTO v_next
            USING p_tenant_id, v_ym, v_now;
        END IF;
    ELSIF v_has_legacy THEN
        EXECUTE $sql$
            SELECT COALESCE(MAX(current_no), 0)
              FROM tenant_app.case_number_seq
             WHERE tenant_id = $1
               AND seq_date >= $2
               AND seq_date < ($2 + INTERVAL '1 month')::date
        $sql$
        INTO v_next
        USING p_tenant_id, v_month_start;

        EXECUTE $sql$
            INSERT INTO tenant_app.case_number_seq (tenant_id, seq_date, current_no, updated_at)
            VALUES ($1, $2, $3 + 1, $4)
            ON CONFLICT (tenant_id, seq_date) DO UPDATE
            SET current_no = GREATEST(tenant_app.case_number_seq.current_no, EXCLUDED.current_no - 1) + 1,
                updated_at = EXCLUDED.updated_at
            RETURNING current_no
        $sql$
        INTO v_next
        USING p_tenant_id, v_month_start, COALESCE(v_next, 0), v_now;
    ELSE
        RAISE EXCEPTION 'CONFIG_ERROR: tenant_app.case_number_seq schema is incompatible';
    END IF;

    RETURN 'A' || v_ym || lpad(v_next::varchar, 4, '0');
END;
$$ LANGUAGE plpgsql;

COMMIT;