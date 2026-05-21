-- V20260310_4300: Support notes table, seed data, and permissions

-- ── Table ──
CREATE TABLE IF NOT EXISTS platform_app.support_notes (
    id            VARCHAR(64) PRIMARY KEY,
    tenant_id     VARCHAR(64) NOT NULL,
    category      VARCHAR(32) NOT NULL DEFAULT 'GENERAL',
    content       TEXT NOT NULL,
    created_by    VARCHAR(64) NOT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_support_notes_tenant ON platform_app.support_notes (tenant_id, created_at DESC);

-- ── Seed notes ──
INSERT INTO platform_app.support_notes (id, tenant_id, category, content, created_by, created_at) VALUES
('SN-SEED-001', 'T-DEMO-001', 'ONBOARDING', '租户已完成首次登录与基本配置，初始化案件导入 2 条。', 'P-ADMIN-001', '2026-02-15 10:00:00'),
('SN-SEED-002', 'T-DEMO-001', 'ISSUE', '租户反馈时间线加载偶尔缓慢，已确认为大数据量分页问题，后续优化。', 'P-SUPPORT-001', '2026-03-01 14:30:00')
ON CONFLICT DO NOTHING;

-- ── Permissions ──
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code) VALUES
-- admin
('PRP-PA-6', 'ROLE-PA', 'platform.support.view'),
('PRP-PA-7', 'ROLE-PA', 'platform.support.note.create'),
-- support
('PRP-PS-5', 'ROLE-PS', 'platform.support.view'),
('PRP-PS-6', 'ROLE-PS', 'platform.support.note.create')
ON CONFLICT DO NOTHING;
