-- V20260311_6000: Add case.update permission for case editing
-- role_permissions has columns: id, role_id, permission_code

-- Grant case.update to team_admin (ROLE-DEMO-ADMIN)
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-ADMIN', 'ROLE-DEMO-ADMIN', 'case.update'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id = 'ROLE-DEMO-ADMIN' AND permission_code = 'case.update');

-- Grant case.update to case_operator (ROLE-DEMO-OPS) — case_manager users inherit this
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-OPS', 'ROLE-DEMO-OPS', 'case.update'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id = 'ROLE-DEMO-OPS' AND permission_code = 'case.update');

-- restricted_viewer (ROLE-DEMO-VIEW) does NOT get case.update
-- client_viewer (ROLE-CV-DEMO) does NOT get case.update
