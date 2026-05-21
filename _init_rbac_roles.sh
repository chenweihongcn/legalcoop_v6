#!/bin/bash
# 为已存在租户初始化默认 RBAC 角色
# 使用 set_config 在每个租户循环内注入 app.current_tenant 上下文

PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop << 'EOSQL'

DO $$
DECLARE
  rec         RECORD;
  rid         TEXT;
  pid         TEXT;
  perm        TEXT;
  default_roles JSONB := '[
    {
      "code": "team_lead",
      "name": "负责人",
      "perms": [
        "case.create","case.view.all","case.view.own","case.edit","case.close","case.archive",
        "case.detail.view","case.member.manage","case.stage.transition",
        "fund.manage","fund.summary.view",
        "task.assign","task.view.all","task.view.own","task.complete",
        "asset.manage","clue.manage",
        "user.manage","role.manage",
        "document.create","document.view","document.publish",
        "timeline.view","archive.view","stats.view"
      ]
    },
    {
      "code": "team_admin",
      "name": "管理员",
      "perms": [
        "case.create","case.view.all","case.view.own","case.edit","case.close","case.archive",
        "case.detail.view","case.member.manage","case.stage.transition",
        "fund.manage","fund.summary.view",
        "task.assign","task.view.all","task.view.own","task.complete",
        "asset.manage","clue.manage",
        "document.create","document.view","document.publish",
        "timeline.view","archive.view","stats.view"
      ]
    },
    {
      "code": "member",
      "name": "一般成员",
      "perms": [
        "case.view.own","case.detail.view","fund.summary.view",
        "task.view.own","task.complete","document.view","timeline.view"
      ]
    },
    {
      "code": "viewer",
      "name": "只读",
      "perms": ["case.view.own","case.detail.view","timeline.view"]
    },
    {
      "code": "client_viewer",
      "name": "客户查看",
      "perms": ["case.view.own","case.detail.view","fund.summary.view","timeline.view"]
    }
  ]';
  role_def    JSONB;
BEGIN
  -- 遍历所有已存在租户
  FOR rec IN SELECT tenant_id FROM tenant_app.tenants LOOP

    -- 关键：在 RLS 检查前设置当前租户上下文
    PERFORM set_config('app.current_tenant', rec.tenant_id, true);

    FOR role_def IN SELECT value FROM jsonb_array_elements(default_roles) LOOP

      -- 创建角色（如已存在跳过）
      rid := 'ROLE-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
      INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name, is_system)
      VALUES (
        rid,
        rec.tenant_id,
        role_def->>'code',
        role_def->>'name',
        TRUE
      )
      ON CONFLICT (tenant_id, role_code) DO NOTHING;

      -- 取真实 id（可能是已存在的）
      SELECT id INTO rid FROM tenant_app.roles
      WHERE tenant_id = rec.tenant_id AND role_code = role_def->>'code';

      -- 写入权限
      FOR perm IN SELECT value::text FROM jsonb_array_elements_text(role_def->'perms') LOOP
        pid := 'RP-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
        INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
        VALUES (pid, rid, perm)
        ON CONFLICT (role_id, permission_code) DO NOTHING;
      END LOOP;

    END LOOP;

    RAISE NOTICE 'RBAC 角色初始化完成: tenant_id=%', rec.tenant_id;
  END LOOP;
END $$;

-- 验证结果
SELECT 
  r.tenant_id,
  r.role_code,
  r.role_name,
  COUNT(rp.id) AS perm_count
FROM tenant_app.roles r
LEFT JOIN tenant_app.role_permissions rp ON rp.role_id = r.id
GROUP BY r.tenant_id, r.role_code, r.role_name
ORDER BY r.tenant_id, r.role_code;

EOSQL
