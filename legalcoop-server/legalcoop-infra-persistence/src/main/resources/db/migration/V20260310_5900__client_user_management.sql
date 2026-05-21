-- V20260310_5900: Client user management permissions + case binding fields + seed

-- 1. Add client user management permissions to team_admin role
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-1', r.id, 'client.user.view'
FROM tenant_app.roles r WHERE r.role_code='team_admin' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='client.user.view');

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-2', r.id, 'client.user.create'
FROM tenant_app.roles r WHERE r.role_code='team_admin' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='client.user.create');

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-3', r.id, 'client.user.update'
FROM tenant_app.roles r WHERE r.role_code='team_admin' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='client.user.update');

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-4', r.id, 'case.client_binding.view'
FROM tenant_app.roles r WHERE r.role_code='team_admin' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='case.client_binding.view');

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-5', r.id, 'case.client_binding.update'
FROM tenant_app.roles r WHERE r.role_code='team_admin' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='case.client_binding.update');

-- 2. case_manager: view + binding.update
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-6', r.id, 'client.user.view'
FROM tenant_app.roles r WHERE r.role_code='case_manager' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='client.user.view');

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-7', r.id, 'case.client_binding.view'
FROM tenant_app.roles r WHERE r.role_code='case_manager' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='case.client_binding.view');

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-8', r.id, 'case.client_binding.update'
FROM tenant_app.roles r WHERE r.role_code='case_manager' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='case.client_binding.update');

-- 3. case_operator: view only
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-9', r.id, 'client.user.view'
FROM tenant_app.roles r WHERE r.role_code='case_operator' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='client.user.view');

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CU-10', r.id, 'case.client_binding.view'
FROM tenant_app.roles r WHERE r.role_code='case_operator' AND r.tenant_id='T-DEMO-001'
AND NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id=r.id AND permission_code='case.client_binding.view');

-- 4. Add binding metadata columns to cases
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS client_bound_at TIMESTAMP;
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS client_bound_by VARCHAR(64);

-- 5. Seed: second client user
INSERT INTO tenant_app.tenant_users (id, user_id, tenant_id, display_name, role_code, status, login_name, password_hash)
SELECT 'U-CLIENT-002', 'U-CLIENT-002', 'T-DEMO-001', '李委托人', 'client_viewer', 'ACTIVE',
  'client2', '$2a$10$CGypioaduqEBYvBgVurztun3Ym19/TC/v58r8Wg8ZygUTWNyMBfdK'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.tenant_users WHERE id='U-CLIENT-002');

INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at)
SELECT 'UR-CV-002', 'T-DEMO-001', 'U-CLIENT-002', 'ROLE-CV-DEMO', NOW()
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.user_roles WHERE user_id='U-CLIENT-002' AND role_id='ROLE-CV-DEMO');

-- 6. Update existing bindings with metadata (from V5700)
UPDATE tenant_app.cases SET client_bound_at = '2026-03-06 14:40:30', client_bound_by = 'SYSTEM'
WHERE client_user_id = 'U-CLIENT-001' AND client_bound_at IS NULL;
