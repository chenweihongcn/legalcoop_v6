-- V20260310_4400: Tenant status management fields & permissions

-- ── Add status management columns to tenants ──
ALTER TABLE tenant_app.tenants
    ADD COLUMN IF NOT EXISTS status_reason VARCHAR(500),
    ADD COLUMN IF NOT EXISTS updated_by VARCHAR(64),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ── Permissions ──
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code) VALUES
-- admin: view + update
('PRP-PA-8', 'ROLE-PA', 'platform.tenant.status.view'),
('PRP-PA-9', 'ROLE-PA', 'platform.tenant.status.update'),
-- support: view only
('PRP-PS-7', 'ROLE-PS', 'platform.tenant.status.view')
ON CONFLICT DO NOTHING;
