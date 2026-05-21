-- V20260310_5400: Revoke user management write permissions from case_operator
-- Only team_admin should have user.create / user.update / user.reset_password
-- case_operator keeps only user.view

DELETE FROM tenant_app.role_permissions
WHERE role_id IN ('ROLE-DEMO-OPS', 'ROLE-OTHER-OPS')
  AND permission_code IN ('user.create', 'user.update', 'user.reset_password');
