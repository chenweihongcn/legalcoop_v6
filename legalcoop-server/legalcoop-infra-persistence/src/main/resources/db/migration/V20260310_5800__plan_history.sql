-- V20260310_5800: Plan change history table, permissions, and seed data

-- 1. Create plan history table
CREATE TABLE IF NOT EXISTS platform_app.tenant_plan_history (
    id VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL,
    changed_by VARCHAR(64) NOT NULL,
    changed_at TIMESTAMP NOT NULL DEFAULT NOW(),
    previous_plan_code VARCHAR(32),
    current_plan_code VARCHAR(32),
    previous_seats_limit INTEGER,
    current_seats_limit INTEGER,
    previous_storage_quota_mb INTEGER,
    current_storage_quota_mb INTEGER,
    previous_case_quota INTEGER,
    current_case_quota INTEGER,
    reason VARCHAR(500)
);

CREATE INDEX IF NOT EXISTS idx_plan_history_tenant ON platform_app.tenant_plan_history(tenant_id, changed_at DESC);

-- 2. Add platform.plan.history.view permission
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code)
SELECT 'PRP-PH-1', 'ROLE-PA', 'platform.plan.history.view'
WHERE NOT EXISTS (SELECT 1 FROM platform_app.platform_role_permissions WHERE role_id='ROLE-PA' AND permission_code='platform.plan.history.view');

INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code)
SELECT 'PRP-PH-2', 'ROLE-PS', 'platform.plan.history.view'
WHERE NOT EXISTS (SELECT 1 FROM platform_app.platform_role_permissions WHERE role_id='ROLE-PS' AND permission_code='platform.plan.history.view');

-- 3. Seed 2 history records for T-DEMO-001
INSERT INTO platform_app.tenant_plan_history (id, tenant_id, changed_by, changed_at,
    previous_plan_code, current_plan_code,
    previous_seats_limit, current_seats_limit,
    previous_storage_quota_mb, current_storage_quota_mb,
    previous_case_quota, current_case_quota,
    reason)
VALUES
    ('PH-SEED-001', 'T-DEMO-001', 'SYSTEM', '2026-03-01 10:00:00',
     NULL, 'basic', NULL, 10, NULL, 5120, NULL, 100,
     '初始套餐分配'),
    ('PH-SEED-002', 'T-DEMO-001', 'P-ADMIN-001', '2026-03-05 15:30:00',
     'basic', 'basic', 10, 10, 5120, 5120, 100, 100,
     '确认配额无需调整');
