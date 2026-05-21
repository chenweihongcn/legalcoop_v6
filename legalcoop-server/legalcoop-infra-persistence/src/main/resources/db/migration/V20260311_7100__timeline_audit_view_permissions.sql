-- V20260311_7100: Add timeline.view + audit.view permissions to team_admin and case_operator
-- These were missing — team_admin could create/edit/close cases but not see timeline/audit

-- timeline.view for team_admin
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-TLV-ADMIN', 'ROLE-DEMO-ADMIN', 'timeline.view'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id = 'ROLE-DEMO-ADMIN' AND permission_code = 'timeline.view');

-- audit.view for team_admin
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-AV-ADMIN', 'ROLE-DEMO-ADMIN', 'audit.view'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id = 'ROLE-DEMO-ADMIN' AND permission_code = 'audit.view');

-- timeline.view for case_operator
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-TLV-OPS', 'ROLE-DEMO-OPS', 'timeline.view'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id = 'ROLE-DEMO-OPS' AND permission_code = 'timeline.view');

-- audit.view for case_operator
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-AV-OPS', 'ROLE-DEMO-OPS', 'audit.view'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id = 'ROLE-DEMO-OPS' AND permission_code = 'audit.view');
