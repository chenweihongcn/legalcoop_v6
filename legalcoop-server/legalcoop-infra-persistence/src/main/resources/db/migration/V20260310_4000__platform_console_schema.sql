-- V20260310_4000: Platform console schema and seed
-- Adds platform_app schema with roles, permissions, users for platform console

-- 0. Create tenants lookup table (never existed in original schema)
CREATE TABLE IF NOT EXISTS tenant_app.tenants (
    tenant_id VARCHAR(50) PRIMARY KEY,
    tenant_name VARCHAR(200) NOT NULL,
    status VARCHAR(20) DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed tenants matching existing seed data
INSERT INTO tenant_app.tenants (tenant_id, tenant_name, status) VALUES
('T-DEMO-001', '示例律师事务所', 'ACTIVE'),
('T-OTHER-001', '其他测试律所', 'ACTIVE')
ON CONFLICT DO NOTHING;

-- 1. Schema
CREATE SCHEMA IF NOT EXISTS platform_app;

-- 2. Platform roles
CREATE TABLE IF NOT EXISTS platform_app.platform_roles (
    id VARCHAR(50) PRIMARY KEY,
    role_code VARCHAR(50) NOT NULL UNIQUE,
    role_name VARCHAR(100) NOT NULL,
    description VARCHAR(500),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Platform role permissions
CREATE TABLE IF NOT EXISTS platform_app.platform_role_permissions (
    id VARCHAR(50) PRIMARY KEY,
    role_id VARCHAR(50) NOT NULL REFERENCES platform_app.platform_roles(id),
    permission_code VARCHAR(100) NOT NULL,
    UNIQUE(role_id, permission_code)
);

-- 4. Platform users (minimal — just userId + role mapping)
CREATE TABLE IF NOT EXISTS platform_app.platform_users (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL UNIQUE,
    username VARCHAR(100) NOT NULL,
    role_id VARCHAR(50) NOT NULL REFERENCES platform_app.platform_roles(id),
    status VARCHAR(20) DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Seed roles
INSERT INTO platform_app.platform_roles (id, role_code, role_name, description) VALUES
('ROLE-PA', 'platform_admin', '平台管理员', '全权限平台管理'),
('ROLE-PS', 'platform_support', '平台客服', '受限平台支持');

-- 6. Seed permissions for platform_admin (full access)
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code) VALUES
('PRP-PA-1', 'ROLE-PA', 'platform.tenant.view'),
('PRP-PA-2', 'ROLE-PA', 'platform.tenant.detail.view'),
('PRP-PA-3', 'ROLE-PA', 'platform.audit.view'),
('PRP-PA-4', 'ROLE-PA', 'platform.audit.view_sensitive'),
('PRP-PA-5', 'ROLE-PA', 'platform.health.view');

-- 7. Seed permissions for platform_support (limited)
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code) VALUES
('PRP-PS-1', 'ROLE-PS', 'platform.tenant.view'),
('PRP-PS-2', 'ROLE-PS', 'platform.tenant.detail.view'),
('PRP-PS-3', 'ROLE-PS', 'platform.health.view');
-- platform_support CANNOT: platform.audit.view, platform.audit.view_sensitive

-- 8. Seed platform users
INSERT INTO platform_app.platform_users (id, user_id, username, role_id) VALUES
('PU-001', 'P-ADMIN-001', '平台管理员', 'ROLE-PA'),
('PU-002', 'P-SUPPORT-001', '平台客服', 'ROLE-PS');
