-- V20260310_4200: Grant platform.audit.view to platform_support
-- Support can list audit events but cannot view sensitive details
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code) VALUES
('PRP-PS-4', 'ROLE-PS', 'platform.audit.view')
ON CONFLICT DO NOTHING;
