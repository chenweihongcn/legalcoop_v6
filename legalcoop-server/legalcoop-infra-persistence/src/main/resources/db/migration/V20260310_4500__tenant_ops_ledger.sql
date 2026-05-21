-- V20260310_4500: Tenant ops ledger — profile fields, tenant_users, permissions

-- ── 1. Add profile/quota columns to tenants ──
ALTER TABLE tenant_app.tenants
    ADD COLUMN IF NOT EXISTS contact_name VARCHAR(100),
    ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(30),
    ADD COLUMN IF NOT EXISTS contact_email VARCHAR(200),
    ADD COLUMN IF NOT EXISTS plan_code VARCHAR(30) DEFAULT 'FREE',
    ADD COLUMN IF NOT EXISTS seats_limit INTEGER DEFAULT 5,
    ADD COLUMN IF NOT EXISTS storage_quota_mb INTEGER DEFAULT 1024;

-- Backfill seed tenants
UPDATE tenant_app.tenants SET
    contact_name = '张律师', contact_phone = '138-0001-0001',
    contact_email = 'zhang@demo.law', plan_code = 'STANDARD',
    seats_limit = 10, storage_quota_mb = 5120
WHERE tenant_id = 'T-DEMO-001' AND contact_name IS NULL;

UPDATE tenant_app.tenants SET
    contact_name = '李律师', contact_phone = '138-0002-0002',
    contact_email = 'li@other.law', plan_code = 'FREE',
    seats_limit = 5, storage_quota_mb = 1024
WHERE tenant_id = 'T-OTHER-001' AND contact_name IS NULL;

-- ── 2. Tenant users table ──
CREATE TABLE IF NOT EXISTS tenant_app.tenant_users (
    id            VARCHAR(64) PRIMARY KEY,
    tenant_id     VARCHAR(64) NOT NULL,
    user_id       VARCHAR(64) NOT NULL,
    display_name  VARCHAR(100) NOT NULL,
    role_code     VARCHAR(50) NOT NULL,
    status        VARCHAR(20) DEFAULT 'ACTIVE',
    last_login_at TIMESTAMPTZ,
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(tenant_id, user_id)
);

-- RLS policy for tenant_users
ALTER TABLE tenant_app.tenant_users ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_users_rls ON tenant_app.tenant_users
    USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
    );

-- ── 3. Seed tenant users ──
INSERT INTO tenant_app.tenant_users (id, tenant_id, user_id, display_name, role_code, status, last_login_at) VALUES
-- T-DEMO-001: 3 users
('TU-001', 'T-DEMO-001', 'U-1001', '张三 (主管)', 'case_manager', 'ACTIVE', '2026-03-10 09:00:00'),
('TU-002', 'T-DEMO-001', 'U-1002', '李四 (操作员)', 'case_operator', 'ACTIVE', '2026-03-09 14:30:00'),
('TU-003', 'T-DEMO-001', 'U-1003', '王五 (只读)', 'restricted_viewer', 'ACTIVE', '2026-03-01 10:00:00'),
-- T-OTHER-001: 2 users
('TU-004', 'T-OTHER-001', 'U-2001', '赵六 (主管)', 'case_manager', 'ACTIVE', '2026-03-08 11:00:00'),
('TU-005', 'T-OTHER-001', 'U-2002', '孙七 (操作员)', 'case_operator', 'ACTIVE', NULL)
ON CONFLICT DO NOTHING;

-- ── 4. Permissions ──
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code) VALUES
-- admin: all 4
('PRP-PA-10', 'ROLE-PA', 'platform.tenant.profile.view'),
('PRP-PA-11', 'ROLE-PA', 'platform.tenant.profile.update'),
('PRP-PA-12', 'ROLE-PA', 'platform.tenant.usage.view'),
('PRP-PA-13', 'ROLE-PA', 'platform.tenant.user.view'),
-- support: view only (no update)
('PRP-PS-8', 'ROLE-PS', 'platform.tenant.profile.view'),
('PRP-PS-9', 'ROLE-PS', 'platform.tenant.usage.view'),
('PRP-PS-10', 'ROLE-PS', 'platform.tenant.user.view')
ON CONFLICT DO NOTHING;
