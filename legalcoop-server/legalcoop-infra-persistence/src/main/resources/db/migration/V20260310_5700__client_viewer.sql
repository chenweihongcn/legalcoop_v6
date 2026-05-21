-- V20260310_5700: Client viewer role, permissions, and seed data

-- 1. Add client_viewer role for each tenant
INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name)
SELECT 'ROLE-CV-DEMO', 'T-DEMO-001', 'client_viewer', '客户查看'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.roles WHERE role_code='client_viewer' AND tenant_id='T-DEMO-001');

INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name)
SELECT 'ROLE-CV-OTHER', 'T-OTHER-001', 'client_viewer', '客户查看'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.roles WHERE role_code='client_viewer' AND tenant_id='T-OTHER-001');

-- 2. Client viewer permissions
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CV-1', 'ROLE-CV-DEMO', 'client.case.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-CV-DEMO' AND permission_code='client.case.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CV-2', 'ROLE-CV-DEMO', 'client.timeline.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-CV-DEMO' AND permission_code='client.timeline.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-CV-3', 'ROLE-CV-DEMO', 'client.document.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-CV-DEMO' AND permission_code='client.document.view');

-- 3. Add client_id column to cases (links case to a client user)
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS client_user_id VARCHAR(64);

-- 4. Seed: create a demo client user  (login: client1 / demo123)
INSERT INTO tenant_app.tenant_users (id, user_id, tenant_id, display_name, role_code, status, login_name, password_hash)
SELECT 'U-CLIENT-001', 'U-CLIENT-001', 'T-DEMO-001', '张客户', 'client_viewer', 'ACTIVE',
  'client1', '$2a$10$CGypioaduqEBYvBgVurztun3Ym19/TC/v58r8Wg8ZygUTWNyMBfdK'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.tenant_users WHERE id='U-CLIENT-001');

-- 5. Assign client_viewer role to the seed user
INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at)
SELECT 'UR-CV-001', 'T-DEMO-001', 'U-CLIENT-001', 'ROLE-CV-DEMO', NOW()
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.user_roles WHERE user_id='U-CLIENT-001' AND role_id='ROLE-CV-DEMO');

-- 6. Link demo cases to the client user
UPDATE tenant_app.cases SET client_user_id = 'U-CLIENT-001' WHERE id IN ('CASE-DEMO-001', 'CASE-DEMO-002') AND client_user_id IS NULL;
