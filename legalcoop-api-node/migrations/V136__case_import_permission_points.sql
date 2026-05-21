BEGIN;

CREATE SCHEMA IF NOT EXISTS tenant_app;

INSERT INTO tenant_app.permission_points (id, permission_code, permission_name, module, description)
VALUES
  ('PP-037', 'case.import', '批量导入案件', 'case', '上传 xls / xlsx 批量导入案件并生成正式案件记录')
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
      'perms', jsonb_build_array('case.import')
    ),
    jsonb_build_object(
      'role_codes', jsonb_build_array('TENANT_EXEC_LAWYER', 'lead_lawyer', 'LEAD_LAWYER', 'associate_lawyer', 'ASSOCIATE_LAWYER', 'lawyer', 'case_manager', 'case_operator', 'SENIOR_LAWYER', 'CASE_MANAGER', 'CASE_OPERATOR'),
      'perms', jsonb_build_array('case.import')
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