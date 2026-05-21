-- V20260311_7000: Add case.close permission for case closing
-- Same pattern as V20260311_6000__case_update_permission.sql

-- Grant case.close to team_admin (ROLE-DEMO-ADMIN)
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CC-ADMIN', 'ROLE-DEMO-ADMIN', 'case.close'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id = 'ROLE-DEMO-ADMIN' AND permission_code = 'case.close');

-- Grant case.close to case_operator (ROLE-DEMO-OPS) — case_manager users inherit this
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CC-OPS', 'ROLE-DEMO-OPS', 'case.close'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id = 'ROLE-DEMO-OPS' AND permission_code = 'case.close');

-- restricted_viewer (ROLE-DEMO-VIEW) does NOT get case.close
-- client_viewer (ROLE-CV-DEMO) does NOT get case.close
