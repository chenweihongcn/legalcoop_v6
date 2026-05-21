-- V20260310_5300: Team user management permissions + team_admin role + seed users

-- 1. Create team_admin role
INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name)
SELECT 'ROLE-DEMO-ADMIN', 'T-DEMO-001', 'team_admin', '团队管理员'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.roles WHERE id = 'ROLE-DEMO-ADMIN');

INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name)
SELECT 'ROLE-OTHER-ADMIN', 'T-OTHER-001', 'team_admin', '团队管理员'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.roles WHERE id = 'ROLE-OTHER-ADMIN');

-- 2. user.* permissions for team_admin
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DA-uv', 'ROLE-DEMO-ADMIN', 'user.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='user.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DA-uc', 'ROLE-DEMO-ADMIN', 'user.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='user.create');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DA-uu', 'ROLE-DEMO-ADMIN', 'user.update' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='user.update');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DA-ur', 'ROLE-DEMO-ADMIN', 'user.reset_password' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='user.reset_password');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OA-uv', 'ROLE-OTHER-ADMIN', 'user.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-ADMIN' AND permission_code='user.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OA-uc', 'ROLE-OTHER-ADMIN', 'user.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-ADMIN' AND permission_code='user.create');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OA-uu', 'ROLE-OTHER-ADMIN', 'user.update' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-ADMIN' AND permission_code='user.update');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OA-ur', 'ROLE-OTHER-ADMIN', 'user.reset_password' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-ADMIN' AND permission_code='user.reset_password');

-- 3. user.* permissions for case_operator (case_manager users map here via user_roles)
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DO-uv', 'ROLE-DEMO-OPS', 'user.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-OPS' AND permission_code='user.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DO-uc', 'ROLE-DEMO-OPS', 'user.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-OPS' AND permission_code='user.create');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DO-uu', 'ROLE-DEMO-OPS', 'user.update' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-OPS' AND permission_code='user.update');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DO-ur', 'ROLE-DEMO-OPS', 'user.reset_password' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-OPS' AND permission_code='user.reset_password');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OO-uv', 'ROLE-OTHER-OPS', 'user.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-OPS' AND permission_code='user.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OO-uc', 'ROLE-OTHER-OPS', 'user.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-OPS' AND permission_code='user.create');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OO-uu', 'ROLE-OTHER-OPS', 'user.update' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-OPS' AND permission_code='user.update');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OO-ur', 'ROLE-OTHER-OPS', 'user.reset_password' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-OPS' AND permission_code='user.reset_password');

-- 4. user.view for restricted_viewer
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DV-uv', 'ROLE-DEMO-VIEW', 'user.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-VIEW' AND permission_code='user.view');

-- 5. Basic case permissions for team_admin
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DA-cv', 'ROLE-DEMO-ADMIN', 'case.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='case.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DA-cdv', 'ROLE-DEMO-ADMIN', 'case.detail.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='case.detail.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DA-cc', 'ROLE-DEMO-ADMIN', 'case.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='case.create');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DA-clv', 'ROLE-DEMO-ADMIN', 'clue.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='clue.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-DA-gv', 'ROLE-DEMO-ADMIN', 'graph.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='graph.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OA-cv', 'ROLE-OTHER-ADMIN', 'case.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-ADMIN' AND permission_code='case.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OA-cdv', 'ROLE-OTHER-ADMIN', 'case.detail.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-ADMIN' AND permission_code='case.detail.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OA-cc', 'ROLE-OTHER-ADMIN', 'case.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-ADMIN' AND permission_code='case.create');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OA-clv', 'ROLE-OTHER-ADMIN', 'clue.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-ADMIN' AND permission_code='clue.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) SELECT 'RP-OA-gv', 'ROLE-OTHER-ADMIN', 'graph.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-OTHER-ADMIN' AND permission_code='graph.view');

-- 6. Seed team_admin user wang/demo123
INSERT INTO tenant_app.tenant_users (id, tenant_id, user_id, display_name, role_code, status, created_at, login_name, password_hash)
SELECT 'TU-006', 'T-DEMO-001', 'U-1004', '赵七 (管理员)', 'team_admin', 'ACTIVE', NOW(), 'zhao', '$2a$10$CGypioaduqEBYvBgVurztun3Ym19/TC/v58r8Wg8ZygUTWNyMBfdK'
WHERE NOT EXISTS (
	SELECT 1 FROM tenant_app.tenant_users
	WHERE tenant_id = 'T-DEMO-001' AND user_id = 'U-1004'
);

-- Map zhao to team_admin role
INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at)
SELECT 'UR-ADMIN-1', 'T-DEMO-001', 'U-1004', 'ROLE-DEMO-ADMIN', NOW()
WHERE NOT EXISTS (
	SELECT 1 FROM tenant_app.user_roles
	WHERE tenant_id = 'T-DEMO-001' AND user_id = 'U-1004' AND role_id = 'ROLE-DEMO-ADMIN'
);
