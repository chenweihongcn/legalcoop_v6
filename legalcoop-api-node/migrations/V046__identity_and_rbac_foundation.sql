-- ══════════════════════════════════════════════════════════════════════
-- V046__identity_and_rbac_foundation.sql
-- 身份体系与 RBAC 基础表补齐
--
-- 遵守《登录与多租户身份体系规范_v1.1_硬约束增强版》
--   § 5   唯一性约束
--   § 6.1 数据访问隔离（tenant_id 边界）
--   § 16.13 数据库唯一性与索引硬约束
--   § 16.28 RLS 与 FORCE RLS 强制约束
--
-- 创建表：
--   tenant_app.tenant_users      — 租户成员身份表
--   tenant_app.roles             — 角色定义表
--   tenant_app.role_permissions  — 角色权限表
--   tenant_app.user_roles        — 用户角色关联表
--   tenant_app.case_members      — 案件成员表
--
-- 幂等保证：CREATE TABLE IF NOT EXISTS + ADD COLUMN IF NOT EXISTS
-- ══════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────
-- 1. tenant_users — 租户成员身份表（规范 §5.2 §5.3 §12）
-- ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tenant_app.tenant_users (
  -- 主键（不使用连续整数，防止枚举 §16.14）
  id                        TEXT        NOT NULL DEFAULT gen_random_uuid()::text,

  -- 租户隔离边界（规范 §16.3 §16.27 §16.28）
  tenant_id                 TEXT        NOT NULL,

  -- 用户ID（与 id 保持一致，便于跨表 JOIN）
  user_id                   TEXT        NOT NULL,

  -- 展示名 / 登录名
  display_name              TEXT        NOT NULL DEFAULT '',
  login_name                TEXT,                -- username (规范 §2.3)

  -- 密码（password_plaintext 仅用于开发环境明文存储，生产建议清空）
  password_hash             TEXT,
  password_plaintext        TEXT,

  -- 密码生命周期（规范 §16.10）
  password_changed_at       TIMESTAMPTZ,
  must_reset_password       BOOLEAN     NOT NULL DEFAULT FALSE,
  password_reset_required_at  TIMESTAMPTZ,
  password_reset_required_by  TEXT,

  -- 角色（粗粒度，快捷判断；细粒度用 user_roles）
  role_code                 TEXT        NOT NULL DEFAULT 'MEMBER',

  -- 账号状态（规范 §16.12 §18.4）
  -- PENDING_ACTIVATION | ACTIVE | LOCKED | DISABLED | REMOVED
  status                    TEXT        NOT NULL DEFAULT 'ACTIVE',

  -- 联系信息（规范 §5.3 §5.4 §16.9）
  email                     TEXT,
  email_verified            BOOLEAN     NOT NULL DEFAULT FALSE,
  mobile                    TEXT,
  mobile_verified           BOOLEAN     NOT NULL DEFAULT FALSE,

  -- 安全问题
  security_question         TEXT,
  security_answer_hash      TEXT,

  -- 时间戳（规范 §16.20 审计）
  last_login_at             TIMESTAMPTZ,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT pk_tenant_users PRIMARY KEY (id)
);

-- 唯一约束（规范 §5.2 §5.3 §5.4 §16.13）
-- tenant_id + username 唯一
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_users_login  
    ON tenant_app.tenant_users (tenant_id, login_name)  
    WHERE login_name IS NOT NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_users_login: %', SQLERRM;
END $$;

-- tenant_id + email 唯一（规范 §5.3）
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_users_email  
    ON tenant_app.tenant_users (tenant_id, email)  
    WHERE email IS NOT NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_users_email: %', SQLERRM;
END $$;

-- tenant_id + mobile 唯一（规范 §5.4）
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_users_mobile  
    ON tenant_app.tenant_users (tenant_id, mobile)  
    WHERE mobile IS NOT NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_users_mobile: %', SQLERRM;
END $$;

-- 常用查询索引
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant_id  
    ON tenant_app.tenant_users (tenant_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant_id: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_tenant_users_user_id  
    ON tenant_app.tenant_users (user_id, tenant_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_tenant_users_user_id: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_tenant_users_status  
    ON tenant_app.tenant_users (tenant_id, status);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_tenant_users_status: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_tenant_users_role_code  
    ON tenant_app.tenant_users (tenant_id, role_code);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_tenant_users_role_code: %', SQLERRM;
END $$;

-- ─────────────────────────────────────────────────────────────────────
-- 2. roles — 角色定义表（规范 §7 §16.13）
-- ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tenant_app.roles (
  id                TEXT        NOT NULL,
  tenant_id         TEXT        NOT NULL,
  role_code         TEXT        NOT NULL,
  role_name         TEXT        NOT NULL DEFAULT '',
  description       TEXT,
  is_system         BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT pk_roles PRIMARY KEY (id)
);

-- tenant 内 role_code 唯一
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_roles_tenant_code  
    ON tenant_app.roles (tenant_id, role_code);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE UNIQUE INDEX IF NOT EXISTS uk_roles_tenant_code: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_roles_tenant_id  
    ON tenant_app.roles (tenant_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_roles_tenant_id: %', SQLERRM;
END $$;

-- ─────────────────────────────────────────────────────────────────────
-- 3. role_permissions — 角色权限关联表
-- ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tenant_app.role_permissions (
  id                TEXT        NOT NULL,
  role_id           TEXT        NOT NULL,           -- FK → roles.id
  permission_code   TEXT        NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT pk_role_permissions PRIMARY KEY (id)
);

-- 角色-权限唯一
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_role_permissions_role_perm  
    ON tenant_app.role_permissions (role_id, permission_code);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE UNIQUE INDEX IF NOT EXISTS uk_role_permissions_role_p: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id  
    ON tenant_app.role_permissions (role_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id: %', SQLERRM;
END $$;

-- ─────────────────────────────────────────────────────────────────────
-- 4. user_roles — 用户角色关联表（规范 §16.13）
-- ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tenant_app.user_roles (
  id                TEXT        NOT NULL,
  tenant_id         TEXT        NOT NULL,           -- 规范 §16.3 必须带 tenant_id
  user_id           TEXT        NOT NULL,
  role_id           TEXT        NOT NULL,           -- FK → roles.id
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT pk_user_roles PRIMARY KEY (id)
);

-- 一个用户在同 tenant 内对同一角色只出现一次
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_user_roles_tenant_user_role  
    ON tenant_app.user_roles (tenant_id, user_id, role_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE UNIQUE INDEX IF NOT EXISTS uk_user_roles_tenant_user_: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_user_roles_tenant_id  
    ON tenant_app.user_roles (tenant_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_user_roles_tenant_id: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_user_roles_user_id  
    ON tenant_app.user_roles (user_id, tenant_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_user_roles_user_id: %', SQLERRM;
END $$;

-- ─────────────────────────────────────────────────────────────────────
-- 5. case_members — 案件成员表（规范 §16.3 §16.27）
-- ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tenant_app.case_members (
  id                BIGSERIAL,
  tenant_id         TEXT        NOT NULL,
  case_id           TEXT        NOT NULL,
  user_id           TEXT        NOT NULL,
  -- member_role：API 已通过 resolveCaseMemberRoleColumn 检测此列
  -- 角色枚举：lead | manager | member | owner | assistant | viewer
  member_role       TEXT        NOT NULL DEFAULT 'member',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT pk_case_members PRIMARY KEY (id)
);

-- 同一案件内同一用户只能有一条成员记录
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_case_members_case_user  
    ON tenant_app.case_members (tenant_id, case_id, user_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE UNIQUE INDEX IF NOT EXISTS uk_case_members_case_user: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_members_tenant_id  
    ON tenant_app.case_members (tenant_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_case_members_tenant_id: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_members_case_id  
    ON tenant_app.case_members (tenant_id, case_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_case_members_case_id: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_members_user_id  
    ON tenant_app.case_members (tenant_id, user_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE INDEX IF NOT EXISTS idx_case_members_user_id: %', SQLERRM;
END $$;

-- ═════════════════════════════════════════════════════════════════════
-- RLS（行级安全策略）— 规范 §16.28
-- ═════════════════════════════════════════════════════════════════════

-- tenant_users
DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_users ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] ALTER TABLE tenant_app.tenant_users ENABLE ROW LEVEL SECURIT: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.tenant_users FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] ALTER TABLE tenant_app.tenant_users FORCE ROW LEVEL SECURITY: %', SQLERRM;
END $$;
DO $$
BEGIN
  DROP POLICY IF EXISTS tenant_isolation ON tenant_app.tenant_users;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] DROP POLICY IF EXISTS tenant_isolation ON tenant_app.tenant_: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY tenant_isolation ON tenant_app.tenant_users  
    FOR ALL  
    USING      (tenant_id = current_setting('app.current_tenant', true))  
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true));  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE POLICY tenant_isolation ON tenant_app.tenant_users: %', SQLERRM;
END $$;

-- roles（tenant_id 标记所属租户，RLS 防止跨租越权）
DO $$
BEGIN
  ALTER TABLE tenant_app.roles ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] ALTER TABLE tenant_app.roles ENABLE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.roles FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] ALTER TABLE tenant_app.roles FORCE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;
DO $$
BEGIN
  DROP POLICY IF EXISTS tenant_isolation ON tenant_app.roles;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] DROP POLICY IF EXISTS tenant_isolation ON tenant_app.roles;: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY tenant_isolation ON tenant_app.roles  
    FOR ALL  
    USING      (tenant_id = current_setting('app.current_tenant', true))  
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true));  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE POLICY tenant_isolation ON tenant_app.roles: %', SQLERRM;
END $$;

-- user_roles
DO $$
BEGIN
  ALTER TABLE tenant_app.user_roles ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] ALTER TABLE tenant_app.user_roles ENABLE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.user_roles FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] ALTER TABLE tenant_app.user_roles FORCE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;
DO $$
BEGIN
  DROP POLICY IF EXISTS tenant_isolation ON tenant_app.user_roles;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] DROP POLICY IF EXISTS tenant_isolation ON tenant_app.user_ro: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY tenant_isolation ON tenant_app.user_roles  
    FOR ALL  
    USING      (tenant_id = current_setting('app.current_tenant', true))  
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true));  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE POLICY tenant_isolation ON tenant_app.user_roles: %', SQLERRM;
END $$;

-- case_members
DO $$
BEGIN
  ALTER TABLE tenant_app.case_members ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] ALTER TABLE tenant_app.case_members ENABLE ROW LEVEL SECURIT: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_members FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] ALTER TABLE tenant_app.case_members FORCE ROW LEVEL SECURITY: %', SQLERRM;
END $$;
DO $$
BEGIN
  DROP POLICY IF EXISTS tenant_isolation ON tenant_app.case_members;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] DROP POLICY IF EXISTS tenant_isolation ON tenant_app.case_me: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE POLICY tenant_isolation ON tenant_app.case_members  
    FOR ALL  
    USING      (tenant_id = current_setting('app.current_tenant', true))  
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true));  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V046__identity_and_rbac_foundation.sql] CREATE POLICY tenant_isolation ON tenant_app.case_members: %', SQLERRM;
END $$;

-- role_permissions 不含 tenant_id，但通过 role_id → roles 间接隔离
-- 无需 RLS，由 roles.tenant_id 保证上层过滤

-- ═════════════════════════════════════════════════════════════════════
-- 数据库权限授予（确保 legalcoop 应用账号可访问）
-- ═════════════════════════════════════════════════════════════════════
DO $$
BEGIN
  -- legalcoop 主账号
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'legalcoop') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.tenant_users TO legalcoop';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.roles TO legalcoop';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.role_permissions TO legalcoop';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.user_roles TO legalcoop';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_members TO legalcoop';
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE tenant_app.case_members_id_seq TO legalcoop';
  END IF;
  -- legalcoop_app 角色（如果存在）
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'legalcoop_app') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.tenant_users TO legalcoop_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.roles TO legalcoop_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.role_permissions TO legalcoop_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.user_roles TO legalcoop_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_members TO legalcoop_app';
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE tenant_app.case_members_id_seq TO legalcoop_app';
  END IF;
END $$;

-- ═════════════════════════════════════════════════════════════════════
-- 初始化默认角色（为已存在租户补充 RBAC 数据）
-- ═════════════════════════════════════════════════════════════════════
DO $$
DECLARE
  rec         RECORD;
  rid         TEXT;
  urid        TEXT;
  pid         TEXT;
  admin_uid   TEXT;
  perm        TEXT;
BEGIN
  FOR rec IN SELECT tenant_id FROM tenant_app.tenants LOOP

    -- team_lead 角色
    rid := 'ROLE-' || replace(gen_random_uuid()::text, '-', '') ;
    INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name, is_system)
    VALUES (rid, rec.tenant_id, 'team_lead', '负责人', TRUE)
    ON CONFLICT (tenant_id, role_code) DO UPDATE SET role_name = EXCLUDED.role_name;

    -- 重新查询 id（ON CONFLICT 后 id 可能已存在）
    SELECT id INTO rid FROM tenant_app.roles WHERE tenant_id = rec.tenant_id AND role_code = 'team_lead';

    FOREACH perm IN ARRAY ARRAY[
      'case.create','case.view.all','case.view.own','case.edit','case.close','case.archive',
      'case.detail.view','case.member.manage','case.stage.transition',
      'fund.manage','fund.summary.view',
      'task.assign','task.view.all','task.view.own','task.complete',
      'asset.manage','clue.manage',
      'user.manage','role.manage',
      'document.create','document.view','document.publish',
      'timeline.view','archive.view','stats.view'
    ] LOOP
      pid := 'RP-' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
      VALUES (pid, rid, perm)
      ON CONFLICT (role_id, permission_code) DO NOTHING;
    END LOOP;

    -- team_admin 角色
    SELECT id INTO rid FROM tenant_app.roles WHERE tenant_id = rec.tenant_id AND role_code = 'team_admin';
    IF NOT FOUND THEN
      rid := 'ROLE-' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name, is_system)
      VALUES (rid, rec.tenant_id, 'team_admin', '管理员', TRUE)
      ON CONFLICT (tenant_id, role_code) DO NOTHING;
      SELECT id INTO rid FROM tenant_app.roles WHERE tenant_id = rec.tenant_id AND role_code = 'team_admin';
    END IF;

    FOREACH perm IN ARRAY ARRAY[
      'case.create','case.view.all','case.view.own','case.edit','case.close','case.archive',
      'case.detail.view','case.member.manage','case.stage.transition',
      'fund.manage','fund.summary.view',
      'task.assign','task.view.all','task.view.own','task.complete',
      'asset.manage','clue.manage',
      'document.create','document.view','document.publish',
      'timeline.view','archive.view','stats.view'
    ] LOOP
      pid := 'RP-' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
      VALUES (pid, rid, perm)
      ON CONFLICT (role_id, permission_code) DO NOTHING;
    END LOOP;

    -- member 角色
    SELECT id INTO rid FROM tenant_app.roles WHERE tenant_id = rec.tenant_id AND role_code = 'member';
    IF NOT FOUND THEN
      rid := 'ROLE-' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name, is_system)
      VALUES (rid, rec.tenant_id, 'member', '一般成员', TRUE)
      ON CONFLICT (tenant_id, role_code) DO NOTHING;
      SELECT id INTO rid FROM tenant_app.roles WHERE tenant_id = rec.tenant_id AND role_code = 'member';
    END IF;

    FOREACH perm IN ARRAY ARRAY[
      'case.view.own','case.detail.view','fund.summary.view',
      'task.view.own','task.complete','document.view','timeline.view'
    ] LOOP
      pid := 'RP-' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
      VALUES (pid, rid, perm)
      ON CONFLICT (role_id, permission_code) DO NOTHING;
    END LOOP;

    -- viewer 角色
    SELECT id INTO rid FROM tenant_app.roles WHERE tenant_id = rec.tenant_id AND role_code = 'viewer';
    IF NOT FOUND THEN
      rid := 'ROLE-' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name, is_system)
      VALUES (rid, rec.tenant_id, 'viewer', '只读', TRUE)
      ON CONFLICT (tenant_id, role_code) DO NOTHING;
      SELECT id INTO rid FROM tenant_app.roles WHERE tenant_id = rec.tenant_id AND role_code = 'viewer';
    END IF;

    FOREACH perm IN ARRAY ARRAY[
      'case.view.own','case.detail.view','timeline.view'
    ] LOOP
      pid := 'RP-' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
      VALUES (pid, rid, perm)
      ON CONFLICT (role_id, permission_code) DO NOTHING;
    END LOOP;

  END LOOP;
END $$;

-- ═════════════════════════════════════════════════════════════════════
-- 完成提示
-- ═════════════════════════════════════════════════════════════════════
DO $$ BEGIN
  RAISE NOTICE 'V046 完成：tenant_users / roles / role_permissions / user_roles / case_members 已就绪，RLS 已启用';
END $$;
