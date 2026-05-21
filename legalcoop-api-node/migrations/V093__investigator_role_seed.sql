-- V093: 为所有现有租户种入 INVESTIGATOR（调查员）角色
-- 调查员专职财产线索的核实与调查，权限范围：线索查看/创建/核验 + 调查轨迹 + 任务

DO $$
DECLARE
  r RECORD;
  new_role_id TEXT;
  new_perm_id TEXT;
  perms TEXT[] := ARRAY[
    'case.view.own',
    'case.detail.view',
    'clue.view',
    'clue.create',
    'clue.update',
    'clue.verify',
    'graph.view',
    'graph.expand',
    'track.view',
    'track.create',
    'task.view.own',
    'task.create',
    'task.complete',
    'timeline.view'
  ];
  p TEXT;
BEGIN
  FOR r IN SELECT tenant_id FROM tenant_app.tenants WHERE status NOT IN ('DELETED','PURGED') LOOP
    -- 跳过已存在
    IF EXISTS (
      SELECT 1 FROM tenant_app.roles
      WHERE tenant_id = r.tenant_id AND LOWER(role_code) = 'investigator'
    ) THEN
      CONTINUE;
    END IF;

    new_role_id := 'ROLE-INV-' || SUBSTRING(r.tenant_id FROM 1 FOR 8);
    INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name, is_system, description)
    VALUES (
      new_role_id,
      r.tenant_id,
      'investigator',
      '调查员',
      true,
      '专职财产线索核实与调查，可查看案件、创建核实线索与调查轨迹'
    )
    ON CONFLICT DO NOTHING;

    FOREACH p IN ARRAY perms LOOP
      new_perm_id := 'RP-INV-' || SUBSTRING(r.tenant_id FROM 1 FOR 6) || '-' || SUBSTRING(p FROM 1 FOR 8);
      INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
      VALUES (new_perm_id, new_role_id, p)
      ON CONFLICT DO NOTHING;
    END LOOP;

  END LOOP;

  RAISE NOTICE 'V093: investigator role seeded for all active tenants';
END $$;
