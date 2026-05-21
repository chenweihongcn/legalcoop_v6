-- Repair migration for environments with historical duplicate seed data risks.
-- Safe to run multiple times.

-- Ensure team admin user exists with expected logical identity.
INSERT INTO tenant_app.tenant_users (
  id, tenant_id, user_id, display_name, role_code, status, created_at, login_name, password_hash
)
SELECT
  'TU-006', 'T-DEMO-001', 'U-1004', '赵七 (管理员)', 'team_admin', 'ACTIVE', NOW(), 'zhao',
  '$2a$10$CGypioaduqEBYvBgVurztun3Ym19/TC/v58r8Wg8ZygUTWNyMBfdK'
WHERE NOT EXISTS (
  SELECT 1 FROM tenant_app.tenant_users
  WHERE tenant_id = 'T-DEMO-001' AND user_id = 'U-1004'
);

-- Ensure role mapping exists.
INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at)
SELECT 'UR-ADMIN-1', 'T-DEMO-001', 'U-1004', 'ROLE-DEMO-ADMIN', NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM tenant_app.user_roles
  WHERE tenant_id = 'T-DEMO-001' AND user_id = 'U-1004' AND role_id = 'ROLE-DEMO-ADMIN'
);
