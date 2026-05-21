BEGIN;

-- 1) Unified case number function: A + YYYYMM + 4-digit sequence
CREATE OR REPLACE FUNCTION tenant_app.next_case_no(p_tenant_id varchar, p_now timestamptz default now())
RETURNS varchar AS $$
DECLARE
    v_ym char(6);
    v_next integer;
    v_case_no varchar(64);
BEGIN
    v_ym := to_char(COALESCE(p_now, now()), 'YYYYMM');

    INSERT INTO tenant_app.case_number_seq (tenant_id, year_month, next_val, created_at, updated_at)
    VALUES (p_tenant_id, v_ym, 1, COALESCE(p_now, now()), COALESCE(p_now, now()))
    ON CONFLICT (tenant_id, year_month) DO UPDATE
    SET next_val = tenant_app.case_number_seq.next_val + 1,
        updated_at = COALESCE(p_now, now())
    RETURNING next_val INTO v_next;

    v_case_no := 'A' || v_ym || lpad(v_next::varchar, 4, '0');
    RETURN v_case_no;
END;
$$ LANGUAGE plpgsql;

-- 2) Backfill all historical case_no to unified format by tenant + intake month
WITH ranked AS (
    SELECT
        c.id,
        c.tenant_id,
        to_char(COALESCE(c.intake_date, c.created_at::date, CURRENT_DATE), 'YYYYMM') AS ym,
        row_number() OVER (
            PARTITION BY c.tenant_id, to_char(COALESCE(c.intake_date, c.created_at::date, CURRENT_DATE), 'YYYYMM')
            ORDER BY COALESCE(c.intake_date, c.created_at::date, CURRENT_DATE), c.created_at, c.id
        ) AS seq
    FROM tenant_app.cases c
)
UPDATE tenant_app.cases c
SET case_no = 'A' || r.ym || lpad(r.seq::varchar, 4, '0')
FROM ranked r
WHERE c.id = r.id;

-- 3) Rebuild case_number_seq from backfilled cases to keep next sequence consistent
DELETE FROM tenant_app.case_number_seq;

INSERT INTO tenant_app.case_number_seq (tenant_id, year_month, next_val, created_at, updated_at)
SELECT
    c.tenant_id,
    substring(c.case_no from 2 for 6) AS year_month,
    COALESCE(MAX(RIGHT(c.case_no, 4)::int), 0) + 1 AS next_val,
    now(),
    now()
FROM tenant_app.cases c
WHERE c.case_no ~ '^A\d{10}$'
GROUP BY c.tenant_id, substring(c.case_no from 2 for 6);

COMMIT;
