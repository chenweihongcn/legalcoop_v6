-- V117: 平台利率指数治理收口
-- 仅允许 LPR_1Y / LPR_5Y 作为动态维护序列写入；
-- PBOC_BENCH_* / PBOC_DEPOSIT_* 历史法定基准默认只读，除非显式设置 app.platform_bypass=true。

BEGIN;

CREATE OR REPLACE FUNCTION platform_app.guard_interest_rate_index_write()
RETURNS trigger AS $$
DECLARE
  old_code TEXT := UPPER(COALESCE(OLD.index_code, ''));
  new_code TEXT := UPPER(COALESCE(NEW.index_code, ''));
BEGIN
  IF current_setting('app.platform_bypass', true) = 'true' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF new_code NOT IN ('LPR_1Y', 'LPR_5Y') THEN
      RAISE EXCEPTION 'interest rate history is read-only without app.platform_bypass=true: %', new_code
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF old_code NOT IN ('LPR_1Y', 'LPR_5Y') OR new_code NOT IN ('LPR_1Y', 'LPR_5Y') THEN
      RAISE EXCEPTION 'interest rate history is read-only without app.platform_bypass=true: % -> %', old_code, new_code
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF old_code NOT IN ('LPR_1Y', 'LPR_5Y') THEN
    RAISE EXCEPTION 'interest rate history is read-only without app.platform_bypass=true: %', old_code
      USING ERRCODE = '42501';
  END IF;

  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_interest_rate_index_write ON platform_app.interest_rate_index_entries;
CREATE TRIGGER trg_guard_interest_rate_index_write
  BEFORE INSERT OR UPDATE OR DELETE ON platform_app.interest_rate_index_entries
  FOR EACH ROW
  EXECUTE FUNCTION platform_app.guard_interest_rate_index_write();

COMMIT;