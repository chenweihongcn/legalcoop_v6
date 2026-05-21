-- V20260310_4800: Dashboard permission seed

-- Add dashboard permission for admin and support
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code) VALUES
('PRP-PA-17', 'ROLE-PA', 'platform.dashboard.view'),
('PRP-PS-14', 'ROLE-PS', 'platform.dashboard.view')
ON CONFLICT DO NOTHING;
