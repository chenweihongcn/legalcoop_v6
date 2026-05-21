-- V20260310_5600: Add case_quota + updated_by to tenants, platform plan permissions, seed defaults

-- 1. Add missing columns
ALTER TABLE tenant_app.tenants ADD COLUMN IF NOT EXISTS case_quota INTEGER DEFAULT 100;
ALTER TABLE tenant_app.tenants ADD COLUMN IF NOT EXISTS updated_by VARCHAR(64);

-- 2. Set seed defaults for existing tenants
UPDATE tenant_app.tenants SET
  plan_code = COALESCE(plan_code, 'basic'),
  seats_limit = COALESCE(seats_limit, 10),
  storage_quota_mb = COALESCE(storage_quota_mb, 5120),
  case_quota = COALESCE(case_quota, 100)
WHERE plan_code IS NULL OR case_quota IS NULL;

-- 3. Platform permissions for plan management
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code)
SELECT 'PRP-PA-plan-v', 'ROLE-PA', 'platform.plan.view' WHERE NOT EXISTS (SELECT 1 FROM platform_app.platform_role_permissions WHERE permission_code='platform.plan.view' AND role_id='ROLE-PA');
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code)
SELECT 'PRP-PA-plan-u', 'ROLE-PA', 'platform.plan.update' WHERE NOT EXISTS (SELECT 1 FROM platform_app.platform_role_permissions WHERE permission_code='platform.plan.update' AND role_id='ROLE-PA');
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code)
SELECT 'PRP-PS-plan-v', 'ROLE-PS', 'platform.plan.view' WHERE NOT EXISTS (SELECT 1 FROM platform_app.platform_role_permissions WHERE permission_code='platform.plan.view' AND role_id='ROLE-PS');
