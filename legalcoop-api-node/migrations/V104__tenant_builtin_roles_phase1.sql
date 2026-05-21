-- V104: 租户内置角色体系（第一阶段）
-- 目标：固定内置5角色 + 权限点 + 数据范围 + 多角色绑定基础

CREATE SCHEMA IF NOT EXISTS tenant_app;

-- 1) 扩展 roles 表（兼容旧字段 is_system）
DO $$
BEGIN
  IF to_regclass('tenant_app.roles') IS NOT NULL THEN
    ALTER TABLE tenant_app.roles ADD COLUMN IF NOT EXISTS role_type TEXT;
    ALTER TABLE tenant_app.roles ADD COLUMN IF NOT EXISTS is_builtin BOOLEAN;
    ALTER TABLE tenant_app.roles ADD COLUMN IF NOT EXISTS is_enabled BOOLEAN;
    ALTER TABLE tenant_app.roles ADD COLUMN IF NOT EXISTS sort_order INTEGER;

    UPDATE tenant_app.roles
       SET role_type = CASE WHEN COALESCE(is_system, false) THEN 'builtin' ELSE 'custom' END
     WHERE role_type IS NULL;

    UPDATE tenant_app.roles
       SET is_builtin = COALESCE(is_system, false)
     WHERE is_builtin IS NULL;

    UPDATE tenant_app.roles
       SET is_enabled = TRUE
     WHERE is_enabled IS NULL;

    UPDATE tenant_app.roles
       SET sort_order = 999
     WHERE sort_order IS NULL;

    ALTER TABLE tenant_app.roles ALTER COLUMN role_type SET DEFAULT 'custom';
    ALTER TABLE tenant_app.roles ALTER COLUMN is_builtin SET DEFAULT FALSE;
    ALTER TABLE tenant_app.roles ALTER COLUMN is_enabled SET DEFAULT TRUE;
    ALTER TABLE tenant_app.roles ALTER COLUMN sort_order SET DEFAULT 999;
  END IF;
END $$;

-- 2) 权限点字典（租户通用）
CREATE TABLE IF NOT EXISTS tenant_app.permission_points (
  id              TEXT PRIMARY KEY,
  permission_code TEXT NOT NULL,
  permission_name TEXT NOT NULL,
  module          TEXT NOT NULL,
  description     TEXT,
  is_enabled      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_permission_points_code
  ON tenant_app.permission_points(permission_code);

-- 3) 角色数据范围
CREATE TABLE IF NOT EXISTS tenant_app.data_boundaries (
  id             TEXT PRIMARY KEY,
  tenant_id      TEXT NOT NULL,
  role_code      TEXT NOT NULL,
  boundary_level TEXT NOT NULL DEFAULT 'OWN',
  filters        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_data_boundaries_tenant_role
  ON tenant_app.data_boundaries(tenant_id, role_code);

CREATE INDEX IF NOT EXISTS idx_data_boundaries_tenant
  ON tenant_app.data_boundaries(tenant_id);

-- 4) 用户权限覆盖（当前后端已使用）
CREATE TABLE IF NOT EXISTS tenant_app.user_permission_overrides (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL,
  user_id         TEXT NOT NULL,
  permission_code TEXT NOT NULL,
  override_type   TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_user_permission_override_type CHECK (override_type IN ('GRANT', 'DENY'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_user_permission_overrides_key
  ON tenant_app.user_permission_overrides(tenant_id, user_id, permission_code);

CREATE INDEX IF NOT EXISTS idx_user_permission_overrides_tenant_user
  ON tenant_app.user_permission_overrides(tenant_id, user_id);

-- 5) 种子版本（防止重复补种）
CREATE TABLE IF NOT EXISTS tenant_app.role_seed_versions (
  tenant_id   TEXT NOT NULL,
  seed_key    TEXT NOT NULL,
  seeded_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, seed_key)
);

-- 6) 权限点入库
INSERT INTO tenant_app.permission_points (id, permission_code, permission_name, module, description)
VALUES
  ('PP-001', 'case.view.team', '查看团队案件', 'case', '查看团队范围案件'),
  ('PP-002', 'case.view.assigned', '查看分配案件', 'case', '查看本人负责/参与/分配案件'),
  ('PP-003', 'case.create', '创建案件', 'case', '创建案件'),
  ('PP-004', 'case.edit', '编辑案件', 'case', '编辑案件基础与业务信息'),
  ('PP-005', 'case.assign.owner', '分配负责人', 'case', '分配案件负责人'),
  ('PP-006', 'case.assign.member', '配置协作成员', 'case', '配置案件协作成员'),
  ('PP-007', 'case.approval.submit', '发起审批', 'case', '发起流程审批'),
  ('PP-008', 'case.approval.review', '审批关键事项', 'case', '审批关键事项'),
  ('PP-009', 'case.close', '案件终结', 'case', '执行案件终结动作'),
  ('PP-010', 'subject.view', '查看主体', 'subject', '查看主体主档和关联信息'),
  ('PP-011', 'subject.edit', '维护主体', 'subject', '维护主体资料'),
  ('PP-012', 'task.view', '查看任务', 'task', '查看任务与进展'),
  ('PP-013', 'task.edit', '维护任务', 'task', '维护任务与进展'),
  ('PP-014', 'task.assign', '分配任务', 'task', '分配任务给成员'),
  ('PP-015', 'timeline.view', '查看时间线', 'timeline', '查看案件时间线'),
  ('PP-016', 'timeline.edit', '维护时间线', 'timeline', '维护案件时间线'),
  ('PP-017', 'finance.view', '查看财务', 'finance', '查看财务数据'),
  ('PP-018', 'finance.edit', '维护财务', 'finance', '维护回款和费用'),
  ('PP-019', 'finance.reconcile', '财务对账', 'finance', '执行财务对账'),
  ('PP-020', 'finance.report.view', '查看财务报表', 'finance', '查看财务报表'),
  ('PP-021', 'investigation.view', '查看调查信息', 'investigation', '查看调查任务与线索'),
  ('PP-022', 'investigation.edit', '维护调查记录', 'investigation', '维护调查记录与线索'),
  ('PP-023', 'investigation.verify', '核验调查线索', 'investigation', '核验线索真实性'),
  ('PP-024', 'investigation.material.upload', '上传调查材料', 'investigation', '上传调查材料'),
  ('PP-025', 'document.view', '查看文档', 'document', '查看文档资料'),
  ('PP-026', 'document.edit', '维护文档', 'document', '草拟与维护文档'),
  ('PP-027', 'audit.view', '查看审计日志', 'audit', '查看权限和操作审计日志'),
  ('PP-028', 'role.view', '查看角色', 'rbac', '查看角色权限'),
  ('PP-029', 'role.permission.edit', '调整角色权限', 'rbac', '调整角色权限映射'),
  ('PP-030', 'user.role.assign', '分配用户角色', 'rbac', '为用户分配角色')
ON CONFLICT (permission_code) DO UPDATE
SET permission_name = EXCLUDED.permission_name,
    module = EXCLUDED.module,
    description = EXCLUDED.description,
    updated_at = NOW();

-- 7) 内置角色与默认权限补种
DO $$
DECLARE
  rec RECORD;
  role_rec RECORD;
  rid TEXT;
  role_defs JSONB := jsonb_build_array(
    jsonb_build_object('code','TENANT_TEAM_LEAD','name','团队主管','sort',10,
      'perms',jsonb_build_array(
        'case.view.team','case.assign.owner','case.assign.member','case.approval.review','subject.view','task.view','task.assign','timeline.view','finance.view','finance.report.view','investigation.view','audit.view','role.view','role.permission.edit','user.role.assign'
      ),
      'boundary',jsonb_build_object('boundaryLevel','TEAM','filters',jsonb_build_object('caseScope','TEAM','subjectScope','CASE_RELATED_TEAM','taskScope','TEAM','financeScope','TEAM','investigationScope','TEAM'))
    ),
    jsonb_build_object('code','TENANT_EXEC_LAWYER','name','执行律师','sort',20,
      'perms',jsonb_build_array(
        'case.view.assigned','case.create','case.edit','case.approval.submit','subject.view','subject.edit','task.view','task.edit','task.assign','timeline.view','timeline.edit','document.view','document.edit','investigation.view'
      ),
      'boundary',jsonb_build_object('boundaryLevel','ASSIGNED','filters',jsonb_build_object('caseScope','OWNED_OR_PARTICIPATING','subjectScope','OWN_CASE_RELATED','taskScope','OWNED_OR_ASSIGNED','financeScope','VIEW_RELATED_CASE_ONLY','investigationScope','OWNED_OR_ASSIGNED'))
    ),
    jsonb_build_object('code','TENANT_LAWYER_ASSISTANT','name','律师助理','sort',30,
      'perms',jsonb_build_array(
        'case.view.assigned','subject.view','subject.edit','task.view','task.edit','timeline.view','timeline.edit','document.view','document.edit','investigation.view','investigation.material.upload'
      ),
      'boundary',jsonb_build_object('boundaryLevel','ASSIGNED','filters',jsonb_build_object('caseScope','PARTICIPATING_OR_ASSIGNED','subjectScope','ASSIGNED_CASE_RELATED','taskScope','ASSIGNED_ONLY','financeScope','NONE','investigationScope','ASSIGNED_ONLY'))
    ),
    jsonb_build_object('code','TENANT_FINANCE_SPECIALIST','name','财务专员','sort',40,
      'perms',jsonb_build_array(
        'case.view.assigned','finance.view','finance.edit','finance.reconcile','finance.report.view','task.view','timeline.view'
      ),
      'boundary',jsonb_build_object('boundaryLevel','FINANCE','filters',jsonb_build_object('caseScope','FINANCE_RELATED_CASES','subjectScope','FINANCE_RELATED_SUBJECTS','taskScope','FINANCE_TASKS','financeScope','TEAM_OR_ASSIGNED','investigationScope','VIEW_ONLY_RELATED'))
    ),
    jsonb_build_object('code','TENANT_INVESTIGATOR','name','调查员','sort',50,
      'perms',jsonb_build_array(
        'case.view.assigned','investigation.view','investigation.edit','investigation.verify','investigation.material.upload','subject.view','task.view','task.edit','timeline.view'
      ),
      'boundary',jsonb_build_object('boundaryLevel','INVESTIGATION','filters',jsonb_build_object('caseScope','INVESTIGATION_ASSIGNED_CASES','subjectScope','INVESTIGATION_RELATED_SUBJECTS','taskScope','INVESTIGATION_TASKS','financeScope','NONE','investigationScope','ASSIGNED_ONLY'))
    )
  );
  role_json JSONB;
  perm_code TEXT;
  seeded_role_id TEXT;
  admin_user_id TEXT;
BEGIN
  FOR rec IN SELECT tenant_id FROM tenant_app.tenants WHERE COALESCE(status,'ACTIVE') NOT IN ('DELETED','PURGED') LOOP
    IF EXISTS (SELECT 1 FROM tenant_app.role_seed_versions WHERE tenant_id = rec.tenant_id AND seed_key = 'builtin_roles_v1') THEN
      CONTINUE;
    END IF;

    FOR role_json IN SELECT * FROM jsonb_array_elements(role_defs) LOOP
      seeded_role_id := 'ROLE-' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name, description, is_system, role_type, is_builtin, is_enabled, sort_order, created_at, updated_at)
      VALUES (
        seeded_role_id,
        rec.tenant_id,
        role_json->>'code',
        role_json->>'name',
        '租户内置固定岗位角色（第一阶段）',
        TRUE,
        'builtin',
        TRUE,
        TRUE,
        (role_json->>'sort')::int,
        NOW(),
        NOW()
      )
      ON CONFLICT (tenant_id, role_code) DO UPDATE
      SET role_name = EXCLUDED.role_name,
          is_system = TRUE,
          role_type = 'builtin',
          is_builtin = TRUE,
          is_enabled = TRUE,
          sort_order = EXCLUDED.sort_order,
          updated_at = NOW();

      SELECT id INTO seeded_role_id FROM tenant_app.roles WHERE tenant_id = rec.tenant_id AND role_code = role_json->>'code' LIMIT 1;

      IF seeded_role_id IS NOT NULL THEN
        DELETE FROM tenant_app.role_permissions WHERE role_id = seeded_role_id;
        FOR perm_code IN SELECT jsonb_array_elements_text(role_json->'perms') LOOP
          INSERT INTO tenant_app.role_permissions (id, role_id, permission_code, created_at)
          VALUES ('RP-' || replace(gen_random_uuid()::text, '-', ''), seeded_role_id, perm_code, NOW())
          ON CONFLICT (role_id, permission_code) DO NOTHING;
        END LOOP;

        INSERT INTO tenant_app.data_boundaries (id, tenant_id, role_code, boundary_level, filters, created_at, updated_at)
        VALUES (
          'DB-' || replace(gen_random_uuid()::text, '-', ''),
          rec.tenant_id,
          role_json->>'code',
          COALESCE(role_json->'boundary'->>'boundaryLevel', 'OWN'),
          COALESCE(role_json->'boundary'->'filters', '{}'::jsonb),
          NOW(),
          NOW()
        )
        ON CONFLICT (tenant_id, role_code) DO UPDATE
        SET boundary_level = EXCLUDED.boundary_level,
            filters = EXCLUDED.filters,
            updated_at = NOW();
      END IF;
    END LOOP;

    -- 至少给每个租户一个团队主管绑定
    SELECT user_id INTO admin_user_id
      FROM tenant_app.tenant_users
     WHERE tenant_id = rec.tenant_id
       AND COALESCE(status, 'ACTIVE') = 'ACTIVE'
       AND LOWER(COALESCE(role_code, '')) IN ('team_lead', 'team_admin', 'tenant_team_lead')
     ORDER BY created_at ASC
     LIMIT 1;

    IF admin_user_id IS NULL THEN
      SELECT user_id INTO admin_user_id
        FROM tenant_app.tenant_users
       WHERE tenant_id = rec.tenant_id
         AND COALESCE(status, 'ACTIVE') = 'ACTIVE'
       ORDER BY created_at ASC
       LIMIT 1;
    END IF;

    IF admin_user_id IS NOT NULL THEN
      SELECT id INTO rid
        FROM tenant_app.roles
       WHERE tenant_id = rec.tenant_id AND role_code = 'TENANT_TEAM_LEAD'
       LIMIT 1;

      IF rid IS NOT NULL THEN
        INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at)
        VALUES ('UR-' || replace(gen_random_uuid()::text, '-', ''), rec.tenant_id, admin_user_id, rid, NOW())
        ON CONFLICT (tenant_id, user_id, role_id) DO NOTHING;
      END IF;
    END IF;

    INSERT INTO tenant_app.role_seed_versions (tenant_id, seed_key, seeded_at)
    VALUES (rec.tenant_id, 'builtin_roles_v1', NOW())
    ON CONFLICT (tenant_id, seed_key) DO NOTHING;
  END LOOP;
END $$;
