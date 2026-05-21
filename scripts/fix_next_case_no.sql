-- fix_next_case_no.sql
-- 修复 PG17 不兼容: EXCLUDED 不能在 RETURNING 中使用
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
    SET next_val = case_number_seq.next_val + 1, updated_at = p_now
    RETURNING next_val INTO v_next;

    v_case_no := 'A' || v_ym || '-' || lpad(v_next::varchar, 4, '0');
    RETURN v_case_no;
END;
$$ LANGUAGE plpgsql;
