-- ══════════════════════════════════════════════════════════════════════
-- V002__platform_bypass_full.sql
-- 平台管理端受控 bypass 策略 — 全表补齐
--
-- 作用：允许平台管理端（/api/platform/*）在设置
--       SET app.platform_bypass = 'true' 后跨租户读取数据
--
-- 安全约束：
--   1. 仅 SELECT 权限（除 audit_events 需要 ALL 写审计）
--   2. 必须显式 SET app.platform_bypass = 'true'
--   3. 请求结束后 RESET ALL 清除
--   4. bypass 策略是 OR 关系：满足 tenant_isolation 或 platform_bypass 即可
--
-- 幂等保证：DROP POLICY IF EXISTS + CREATE POLICY
-- ══════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  tbl RECORD;
BEGIN
  FOR tbl IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'tenant_app'
      AND c.column_name = 'tenant_id'
      AND t.table_type = 'BASE TABLE'
    ORDER BY c.table_name
  LOOP
    -- Drop existing platform bypass policy (idempotent)
    EXECUTE format('DROP POLICY IF EXISTS platform_bypass ON tenant_app.%I', tbl.table_name);
    -- Also drop legacy naming
    EXECUTE format('DROP POLICY IF EXISTS p_platform_bypass_%I ON tenant_app.%I', tbl.table_name, tbl.table_name);

    -- Create platform bypass (SELECT only for most tables)
    IF tbl.table_name = 'audit_events' THEN
      -- audit_events needs ALL (platform writes audit entries)
      EXECUTE format(
        'CREATE POLICY platform_bypass ON tenant_app.%I
           FOR ALL
           USING (current_setting(''app.platform_bypass'', true) = ''true'')',
        tbl.table_name
      );
    ELSE
      -- All other tables: SELECT only
      EXECUTE format(
        'CREATE POLICY platform_bypass ON tenant_app.%I
           FOR SELECT
           USING (current_setting(''app.platform_bypass'', true) = ''true'')',
        tbl.table_name
      );
    END IF;

    RAISE NOTICE 'Platform bypass policy on tenant_app.%', tbl.table_name;
  END LOOP;
END $$;

-- Drop legacy V4100 policies
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname, tablename
    FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND policyname LIKE 'p_platform_bypass_%'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON tenant_app.%I', pol.policyname, pol.tablename);
    RAISE NOTICE 'Dropped legacy bypass policy: %', pol.policyname;
  END LOOP;
END $$;
