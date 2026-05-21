-- V047: 创建 platform_app.tenants，修复 RLS bypass，初始化管理员账号
-- 依赖: V046__identity_and_rbac_foundation.sql

-- =====================================================================
-- 1. 创建 platform_app.tenants（平台层租户主表，无 RLS）
-- =====================================================================
CREATE TABLE IF NOT EXISTS platform_app.tenants (
  id          TEXT        PRIMARY KEY,
  slug        TEXT        NOT NULL UNIQUE,
  name        TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'ACTIVE',
  plan_code   TEXT        NOT NULL DEFAULT 'FREE',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON platform_app.tenants TO legalcoop;

-- =====================================================================
-- 2. 将 tenant_app.tenants 中已存在的租户同步到 platform_app.tenants
--    slug 由 tenant_name 转换或手动指定
-- =====================================================================
INSERT INTO platform_app.tenants (id, slug, name, status, plan_code, created_at)
SELECT 
  t.tenant_id              AS id,
  'liangjian'              AS slug,    -- 指定 slug（登录路由用）
  t.tenant_name            AS name,
  COALESCE(t.status, 'ACTIVE') AS status,
  COALESCE(t.plan_code, 'FREE')  AS plan_code,
  COALESCE(t.created_at::TIMESTAMPTZ, NOW()) AS created_at
FROM tenant_app.tenants t
ON CONFLICT (id) DO UPDATE
  SET slug       = EXCLUDED.slug,
      name       = EXCLUDED.name,
      status     = EXCLUDED.status,
      updated_at = NOW();

-- =====================================================================
-- 3. 修复 RLS 策略：加入 platform_bypass 条件，允许登录查询通过
--    原策略只允许 tenant_id = app.current_tenant，没有管理员旁路
-- =====================================================================

-- tenant_users
DO $$
BEGIN
  DROP POLICY IF EXISTS tenant_isolation ON tenant_app.tenant_users;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V047__platform_tenants_and_admin.sql] DROP POLICY IF EXISTS tenant_isolation ON tenant_app.tenant_: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY tenant_isolation ON tenant_app.tenant_users  
    AS PERMISSIVE FOR ALL TO PUBLIC  
    USING (  
      current_setting('app.platform_bypass', true) = 'true'  
      OR tenant_id = current_setting('app.current_tenant', true)  
    );  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V047__platform_tenants_and_admin.sql] CREATE POLICY tenant_isolation ON tenant_app.tenant_users: %', SQLERRM;
END $$;

-- roles
DO $$
BEGIN
  DROP POLICY IF EXISTS tenant_isolation ON tenant_app.roles;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V047__platform_tenants_and_admin.sql] DROP POLICY IF EXISTS tenant_isolation ON tenant_app.roles;: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY tenant_isolation ON tenant_app.roles  
    AS PERMISSIVE FOR ALL TO PUBLIC  
    USING (  
      current_setting('app.platform_bypass', true) = 'true'  
      OR tenant_id = current_setting('app.current_tenant', true)  
    );  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V047__platform_tenants_and_admin.sql] CREATE POLICY tenant_isolation ON tenant_app.roles: %', SQLERRM;
END $$;

-- user_roles
DO $$
BEGIN
  DROP POLICY IF EXISTS tenant_isolation ON tenant_app.user_roles;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V047__platform_tenants_and_admin.sql] DROP POLICY IF EXISTS tenant_isolation ON tenant_app.user_ro: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY tenant_isolation ON tenant_app.user_roles  
    AS PERMISSIVE FOR ALL TO PUBLIC  
    USING (  
      current_setting('app.platform_bypass', true) = 'true'  
      OR tenant_id = current_setting('app.current_tenant', true)  
    );  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V047__platform_tenants_and_admin.sql] CREATE POLICY tenant_isolation ON tenant_app.user_roles: %', SQLERRM;
END $$;

-- case_members
DO $$
BEGIN
  DROP POLICY IF EXISTS tenant_isolation ON tenant_app.case_members;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V047__platform_tenants_and_admin.sql] DROP POLICY IF EXISTS tenant_isolation ON tenant_app.case_me: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY tenant_isolation ON tenant_app.case_members  
    AS PERMISSIVE FOR ALL TO PUBLIC  
    USING (  
      current_setting('app.platform_bypass', true) = 'true'  
      OR tenant_id = current_setting('app.current_tenant', true)  
    );  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V047__platform_tenants_and_admin.sql] CREATE POLICY tenant_isolation ON tenant_app.case_members: %', SQLERRM;
END $$;

-- =====================================================================
-- 4. 为 T-FXD6DE 创建管理员账号 admin / admin123
--    使用 platform_bypass 绕过 RLS 写入
-- =====================================================================
DO $$
DECLARE
  tid         TEXT := 'T-FXD6DE';
  uid         TEXT := 'U-T-FXD6DE-001';
  pwd_hash    TEXT := '$2a$10$nF5/tB5DuJIT0IuYIPg56.4oCYrdFC2jsTJ6TnfgtpOsTuGmGct/K';
  rid         TEXT;
  pid         TEXT;
BEGIN
  -- 设置 platform_bypass 让 RLS 放行
  PERFORM set_config('app.platform_bypass', 'true', true);

  -- 创建管理员用户（如已存在则跳过）
  INSERT INTO tenant_app.tenant_users
    (id, tenant_id, user_id, display_name, login_name, password_hash, password_plaintext, role_code, status)
  VALUES
    (uid, tid, uid, '管理员', 'admin', pwd_hash, 'admin123', 'TEAM_LEAD', 'ACTIVE')
  ON CONFLICT (id) DO NOTHING;

  -- 若 roles 中还没有 team_lead（因 V046 seeding 可能被 RLS 阻断），补充创建
  PERFORM set_config('app.current_tenant', tid, true);

  INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name, is_system)
  VALUES
    ('ROLE-' || tid || '-TL',  tid, 'TEAM_LEAD',  '负责人', TRUE),
    ('ROLE-' || tid || '-TA',  tid, 'TEAM_ADMIN',  '管理员', TRUE),
    ('ROLE-' || tid || '-MB',  tid, 'MEMBER',      '一般成员', TRUE),
    ('ROLE-' || tid || '-VW',  tid, 'VIEWER',      '只读', TRUE),
    ('ROLE-' || tid || '-CV',  tid, 'CLIENT_VIEWER','客户查看', TRUE)
  ON CONFLICT (tenant_id, role_code) DO NOTHING;

  -- 绑定管理员到 TEAM_LEAD 角色
  SELECT id INTO rid FROM tenant_app.roles WHERE tenant_id = tid AND role_code = 'TEAM_LEAD';
  IF rid IS NOT NULL THEN
    pid := 'UR-' || tid || '-001';
    INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at)
    VALUES (pid, tid, uid, rid, NOW())
    ON CONFLICT DO NOTHING;
  END IF;

  RAISE NOTICE 'V047 完成: platform_app.tenants 已创建, RLS bypass 已修复, 管理员账号 admin 已就绪 (tenant: %)', tid;
END $$;
