-- ══════════════════════════════════════════════════════════════════════
-- check-rls-integrity.sql
-- RLS 完整性检查脚本 — CI/手动验证用
-- 
-- 用法: psql -d legalcoop -f check-rls-integrity.sql
-- 退出码: 非零 = 存在未覆盖的表
-- ══════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  tbl RECORD;
  fail_count INT := 0;
  total_count INT := 0;
BEGIN
  RAISE NOTICE '═══ RLS Integrity Check ═══';
  RAISE NOTICE '';

  -- Check 1: All tables with tenant_id must have RLS enabled
  FOR tbl IN
    SELECT c.table_name,
           pg.rowsecurity,
           (SELECT count(*) FROM pg_policies p 
            WHERE p.schemaname='tenant_app' AND p.tablename=c.table_name 
            AND p.policyname='tenant_isolation') AS has_tenant_policy,
           (SELECT count(*) FROM pg_policies p 
            WHERE p.schemaname='tenant_app' AND p.tablename=c.table_name 
            AND p.policyname='platform_bypass') AS has_bypass_policy
    FROM information_schema.columns c
    JOIN pg_tables pg ON pg.schemaname='tenant_app' AND pg.tablename=c.table_name
    WHERE c.table_schema='tenant_app' AND c.column_name='tenant_id'
    ORDER BY c.table_name
  LOOP
    total_count := total_count + 1;
    
    IF NOT tbl.rowsecurity THEN
      RAISE WARNING '❌ FAIL: tenant_app.% — RLS not enabled', tbl.table_name;
      fail_count := fail_count + 1;
    ELSIF tbl.has_tenant_policy = 0 THEN
      RAISE WARNING '❌ FAIL: tenant_app.% — missing tenant_isolation policy', tbl.table_name;
      fail_count := fail_count + 1;
    ELSIF tbl.has_bypass_policy = 0 THEN
      RAISE WARNING '⚠️ WARN: tenant_app.% — missing platform_bypass policy', tbl.table_name;
    ELSE
      RAISE NOTICE '  ✅ tenant_app.% — RLS + tenant_isolation + platform_bypass', tbl.table_name;
    END IF;
  END LOOP;

  RAISE NOTICE '';
  
  -- Check 2: No tables with tenant_id should be missing NOT NULL
  FOR tbl IN
    SELECT c.table_name, c.is_nullable
    FROM information_schema.columns c
    WHERE c.table_schema='tenant_app' AND c.column_name='tenant_id' AND c.is_nullable='YES'
  LOOP
    RAISE WARNING '⚠️ WARN: tenant_app.%.tenant_id is NULLABLE (should be NOT NULL)', tbl.table_name;
  END LOOP;

  -- Check 3: Unique constraints should include tenant_id
  -- (informational — not enforced as failure)
  
  RAISE NOTICE '';
  RAISE NOTICE '═══ Result: %/% tables passed ═══', total_count - fail_count, total_count;
  
  IF fail_count > 0 THEN
    RAISE EXCEPTION '🔴 RLS INTEGRITY CHECK FAILED: % table(s) missing coverage', fail_count;
  END IF;
END $$;
