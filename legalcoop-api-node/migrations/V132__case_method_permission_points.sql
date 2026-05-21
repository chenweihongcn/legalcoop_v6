BEGIN;

CREATE SCHEMA IF NOT EXISTS tenant_app;

INSERT INTO tenant_app.permission_points (id, permission_code, permission_name, module, description)
VALUES
  ('PP-031', 'case_method:view', '查看办案方法库', 'case_method', '查看办案方法库列表、详情与推荐投影'),
  ('PP-032', 'case_method:extract', '提炼办案方法', 'case_method', '从案件归档或经验项中提炼办案方法草稿'),
  ('PP-033', 'case_method:review', '审核办案方法', 'case_method', '审核办案方法，确认是否进入发布流程'),
  ('PP-034', 'case_method:publish', '发布办案方法', 'case_method', '发布办案方法，使其可被团队消费'),
  ('PP-035', 'case_method:govern', '治理办案方法', 'case_method', '治理办案方法状态、权限与规则'),
  ('PP-036', 'case_method:adopt', '采纳办案方法', 'case_method', '在案件中采纳办案方法消费投影')
ON CONFLICT (permission_code) DO UPDATE
SET permission_name = EXCLUDED.permission_name,
    module = EXCLUDED.module,
    description = EXCLUDED.description,
    updated_at = NOW();

DO $$
DECLARE
  mapping JSONB;
  role_row RECORD;
  perm_code TEXT;
  permission_role_mappings JSONB := jsonb_build_array(
    jsonb_build_object(
      'role_codes', jsonb_build_array('TENANT_TEAM_LEAD', 'team_lead', 'team_admin', 'TEAM_LEAD', 'TEAM_ADMIN'),
      'perms', jsonb_build_array('case_method:view', 'case_method:extract', 'case_method:review', 'case_method:publish', 'case_method:govern', 'case_method:adopt')
    ),
    jsonb_build_object(
      'role_codes', jsonb_build_array('TENANT_EXEC_LAWYER', 'lead_lawyer', 'LEAD_LAWYER', 'associate_lawyer', 'ASSOCIATE_LAWYER', 'lawyer', 'case_manager', 'case_operator', 'SENIOR_LAWYER', 'CASE_MANAGER', 'CASE_OPERATOR'),
      'perms', jsonb_build_array('case_method:view', 'case_method:extract', 'case_method:adopt')
    ),
    jsonb_build_object(
      'role_codes', jsonb_build_array('TENANT_LAWYER_ASSISTANT', 'paralegal', 'PARALEGAL', 'assistant', 'ASSISTANT', 'restricted_viewer', 'RESTRICTED_VIEWER'),
      'perms', jsonb_build_array('case_method:view', 'case_method:extract', 'case_method:adopt')
    ),
    jsonb_build_object(
      'role_codes', jsonb_build_array('TENANT_FINANCE_SPECIALIST', 'finance_officer', 'FINANCE_OFFICER', 'TENANT_INVESTIGATOR', 'investigator', 'INVESTIGATOR'),
      'perms', jsonb_build_array('case_method:view')
    )
  );
BEGIN
  IF to_regclass('tenant_app.roles') IS NULL OR to_regclass('tenant_app.role_permissions') IS NULL THEN
    RETURN;
  END IF;

  FOR mapping IN SELECT * FROM jsonb_array_elements(permission_role_mappings) LOOP
    FOR role_row IN
      SELECT id, role_code
        FROM tenant_app.roles
       WHERE role_code IN (
         SELECT jsonb_array_elements_text(mapping->'role_codes')
       )
    LOOP
      FOR perm_code IN SELECT jsonb_array_elements_text(mapping->'perms') LOOP
        INSERT INTO tenant_app.role_permissions (id, role_id, permission_code, created_at)
        VALUES ('RP-' || replace(gen_random_uuid()::text, '-', ''), role_row.id, perm_code, NOW())
        ON CONFLICT (role_id, permission_code) DO NOTHING;
      END LOOP;
    END LOOP;
  END LOOP;
END $$;

COMMIT;