-- ══════════════════════════════════════════════════════════════════════
-- V001__rls_full_coverage.sql
-- 租户隔离 RLS 全量补齐 — 幂等、可重复执行
-- 
-- 作用：对 tenant_app schema 下所有含 tenant_id 的业务表统一启用
--       ENABLE ROW LEVEL SECURITY + FORCE ROW LEVEL SECURITY
--       并创建统一的租户隔离策略
--
-- 策略逻辑：tenant_id = current_setting('app.current_tenant', true)
--   - true 参数确保未设置时返回空字符串（安全默认：不匹配任何行）
--
-- 幂等保证：DROP POLICY IF EXISTS + CREATE POLICY
-- ══════════════════════════════════════════════════════════════════════

-- ── Step 0: Ensure legalcoop_app role ──
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'legalcoop_app') THEN
    CREATE ROLE legalcoop_app LOGIN PASSWORD 'legalcoop_app_pass';
  END IF;
END $$;

GRANT USAGE ON SCHEMA tenant_app TO legalcoop_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tenant_app TO legalcoop_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA tenant_app
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO legalcoop_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA tenant_app TO legalcoop_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA tenant_app
  GRANT USAGE, SELECT ON SEQUENCES TO legalcoop_app;

-- Also grant on public/platform schemas
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'platform_app') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA platform_app TO legalcoop_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform_app TO legalcoop_app';
    EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA platform_app TO legalcoop_app';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'public') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA public TO legalcoop_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO legalcoop_app';
    EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO legalcoop_app';
  END IF;
END $$;

-- ══════════════════════════════════════════════════════════════════════
-- Step 1: RLS for every tenant_app table that has tenant_id
-- Uses a DO block to dynamically find all tables with tenant_id
-- and apply RLS + policy idempotently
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
    -- Enable RLS
    EXECUTE format('ALTER TABLE tenant_app.%I ENABLE ROW LEVEL SECURITY', tbl.table_name);
    -- Force RLS (even for table owner)
    EXECUTE format('ALTER TABLE tenant_app.%I FORCE ROW LEVEL SECURITY', tbl.table_name);
    -- Drop existing tenant isolation policy (idempotent)
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON tenant_app.%I', tbl.table_name);
    -- Create unified tenant isolation policy (ALL operations)
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON tenant_app.%I
         FOR ALL
         USING (tenant_id = current_setting(''app.current_tenant'', true))
         WITH CHECK (tenant_id = current_setting(''app.current_tenant'', true))',
      tbl.table_name
    );

    RAISE NOTICE 'RLS enforced on tenant_app.%', tbl.table_name;
  END LOOP;
END $$;

-- ══════════════════════════════════════════════════════════════════════
-- Step 2: Drop legacy per-table policies created by old Flyway V1200
-- (they used different naming: p_xxx_tenant_isolation)
-- Our new unified policy name is "tenant_isolation"
-- ══════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND policyname LIKE 'p_%_tenant_isolation'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I',
      pol.policyname, pol.schemaname, pol.tablename);
    RAISE NOTICE 'Dropped legacy policy % on %.%', pol.policyname, pol.schemaname, pol.tablename;
  END LOOP;
END $$;

-- ══════════════════════════════════════════════════════════════════════
-- VERIFICATION: List all tables and their RLS status
-- ══════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  tbl RECORD;
  missing_count INT := 0;
BEGIN
  FOR tbl IN
    SELECT t.tablename, t.rowsecurity,
           EXISTS (
             SELECT 1 FROM pg_policies p
             WHERE p.schemaname = 'tenant_app'
               AND p.tablename = t.tablename
               AND p.policyname = 'tenant_isolation'
           ) AS has_policy
    FROM pg_tables t
    WHERE t.schemaname = 'tenant_app'
    ORDER BY t.tablename
  LOOP
    IF NOT tbl.rowsecurity OR NOT tbl.has_policy THEN
      RAISE WARNING 'MISSING RLS: tenant_app.% (rls=%, policy=%)',
        tbl.tablename, tbl.rowsecurity, tbl.has_policy;
      missing_count := missing_count + 1;
    END IF;
  END LOOP;

  IF missing_count > 0 THEN
    RAISE WARNING '⚠️ % table(s) missing RLS coverage', missing_count;
  ELSE
    RAISE NOTICE '✅ All tenant_app tables have RLS + tenant_isolation policy';
  END IF;
END $$;
