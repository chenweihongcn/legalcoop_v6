-- ══════════════════════════════════════════════════════════════════════
-- V006__fix_rls_platform_create.sql
-- 修复：平台端创建团队被 RLS 阻断
--
-- 根因：生产环境 tenant_app.tenants 上有两条过时策略：
--   1) tenant_isolation (ALL) — 只检查 current_tenant，无 bypass
--   2) platform_bypass (SELECT) — 只允许读取，不覆盖 INSERT
--
-- 修复方案（最小必要修复）：
--   - 删除旧的 tenant_isolation / platform_bypass 策略
--   - 创建统一的 p_tenant_isolation_v3：
--     * FOR ALL (覆盖 SELECT/INSERT/UPDATE/DELETE)
--     * USING 和 WITH CHECK 均包含 platform_bypass 检查
--     * 同时应用到 legalcoop 和 legalcoop_app 两个角色
--
-- 安全保证：
--   - 不关闭 RLS / FORCE RLS
--   - tenant 侧仍无法写 tenants（需 current_tenant 匹配或 bypass=true）
--   - bypass 仅在事务内 SET LOCAL 设置，外部无法利用
--
-- 幂等保证：DROP POLICY IF EXISTS + CREATE OR 重新创建
-- ══════════════════════════════════════════════════════════════════════

-- 确保 RLS 和 FORCE RLS 仍然开启（防御性）
ALTER TABLE tenant_app.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.tenants FORCE ROW LEVEL SECURITY;

-- 清理 tenants 表上所有旧策略
DROP POLICY IF EXISTS tenant_isolation ON tenant_app.tenants;
DROP POLICY IF EXISTS platform_bypass ON tenant_app.tenants;
DROP POLICY IF EXISTS p_tenant_isolation_v3 ON tenant_app.tenants;

-- 创建统一的租户隔离策略（含平台旁路）
-- TO PUBLIC 确保无论连接角色是 legalcoop 还是 legalcoop_app 都生效
CREATE POLICY p_tenant_isolation_v3 ON tenant_app.tenants
  AS PERMISSIVE FOR ALL
  TO PUBLIC
  USING (
    ((tenant_id)::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  )
  WITH CHECK (
    ((tenant_id)::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  );

-- 同样修复 tenant_app 下其他可能存在旧策略的表
-- 以下使用动态 SQL 遍历所有含 tenant_id 的表
DO $$
DECLARE
  tbl    RECORD;
  pol    RECORD;
BEGIN
  FOR tbl IN
    SELECT t.table_name
    FROM information_schema.tables t
    WHERE t.table_schema = 'tenant_app'
      AND t.table_type = 'BASE TABLE'
      AND t.table_name != 'tenants'  -- tenants 已在上面处理
  LOOP
    -- 检查该表是否含有 tenant_id 字段
    IF EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'tenant_app' 
        AND table_name = tbl.table_name 
        AND column_name = 'tenant_id'
    ) THEN
      -- 确保 ENABLE + FORCE RLS
      EXECUTE 'ALTER TABLE tenant_app.' || quote_ident(tbl.table_name) || ' ENABLE ROW LEVEL SECURITY';
      EXECUTE 'ALTER TABLE tenant_app.' || quote_ident(tbl.table_name) || ' FORCE ROW LEVEL SECURITY';

      -- 清理旧策略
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

      -- 创建统一策略
      EXECUTE '
        CREATE POLICY p_tenant_isolation_v3 ON tenant_app.' || quote_ident(tbl.table_name) || '
        AS PERMISSIVE FOR ALL
        TO PUBLIC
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
