-- ══════════════════════════════════════════════════════════════════════
-- V003__rls_gap_remediation.sql
-- 租户隔离 RLS 第二轮全量补齐 — 解决 ENABLE、FORCE、WITH CHECK 缺失问题
-- 
-- 作用：对 tenant_app schema 下所有含 tenant_id 的业务表统一启用
--       ENABLE ROW LEVEL SECURITY + FORCE ROW LEVEL SECURITY
--       并创建包含 USING 和 WITH CHECK 的完整隔离策略
--
-- 幂等保证：基于动态查询，循环处理，重复执行安全
-- ══════════════════════════════════════════════════════════════════════

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'legalcoop_app') THEN
    CREATE ROLE legalcoop_app LOGIN PASSWORD 'legalcoop_app_pass';
  END IF;
END $$;

DO $$
DECLARE
  tbl    RECORD;
  pol    RECORD;
  has_tid BOOLEAN;
BEGIN
  -- 遍历 tenant_app 中所有的表
  FOR tbl IN
    SELECT t.table_name
    FROM information_schema.tables t
    WHERE t.table_schema = 'tenant_app'
      AND t.table_type = 'BASE TABLE'
  LOOP
    -- 检查该表是否含有 tenant_id 字段
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'tenant_app' 
        AND table_name = tbl.table_name 
        AND column_name = 'tenant_id'
    ) INTO has_tid;

    IF has_tid THEN
      -- 1. 确保 ENABLE RLS
      EXECUTE 'ALTER TABLE tenant_app.' || quote_ident(tbl.table_name) || ' ENABLE ROW LEVEL SECURITY';
      
      -- 2. 确保 FORCE RLS
      EXECUTE 'ALTER TABLE tenant_app.' || quote_ident(tbl.table_name) || ' FORCE ROW LEVEL SECURITY';

      -- 3. 谨慎清理旧的隔离/绕行策略 (防止名称不一导致堆积)
      -- 我们这里清理包含了 'tenant_isolation', 'platform_bypass', 'tenant_policy', 'tenant_iso', 'rls', 'p_roles_tenant', 'tenant' 等我们知道的名字
      FOR pol IN
        SELECT policyname 
        FROM pg_policies 
        WHERE schemaname = 'tenant_app' 
          AND tablename = tbl.table_name
          AND (
            policyname ILIKE '%tenant%' OR 
            policyname ILIKE '%bypass%' OR 
            policyname ILIKE '%iso%' OR 
            policyname ILIKE '%rls%' OR
            policyname ILIKE '%policy%'
          )
      LOOP
        EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(pol.policyname) || ' ON tenant_app.' || quote_ident(tbl.table_name);
      END LOOP;

      -- 4. 创建统一完整的策略：同时提供 USING 和 WITH CHECK
      -- PERMISSIVE 策略意味着它与其他 permissive 策略是 OR 关系
      EXECUTE '
        CREATE POLICY p_tenant_isolation_v3 ON tenant_app.' || quote_ident(tbl.table_name) || '
        AS PERMISSIVE FOR ALL
        TO legalcoop_app
        USING (
          ((tenant_id)::text = current_setting(''app.current_tenant'', true))
          OR (current_setting(''app.platform_bypass'', true) = ''true'')
        )
        WITH CHECK (
          ((tenant_id)::text = current_setting(''app.current_tenant'', true))
          OR (current_setting(''app.platform_bypass'', true) = ''true'')
        )';
    END IF;
  END LOOP;
END $$;
