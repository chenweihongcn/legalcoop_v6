#!/bin/bash
# 验证各表数据（绕过 RLS 用超级用户视角）
PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop << 'EOSQL'

-- 临时关闭 RLS 查验总数（superuser bypass）
\echo '=== 各表行数 ==='
SELECT 'tenant_users' AS tbl, COUNT(*) FROM tenant_app.tenant_users
UNION ALL
SELECT 'roles', COUNT(*) FROM tenant_app.roles
UNION ALL
SELECT 'role_permissions', COUNT(*) FROM tenant_app.role_permissions
UNION ALL
SELECT 'user_roles', COUNT(*) FROM tenant_app.user_roles
UNION ALL
SELECT 'case_members', COUNT(*) FROM tenant_app.case_members;

\echo '=== 各租户角色分布 ==='
SELECT r.tenant_id, r.role_code, COUNT(rp.id) AS perm_count
FROM tenant_app.roles r
LEFT JOIN tenant_app.role_permissions rp ON rp.role_id = r.id
GROUP BY r.tenant_id, r.role_code
ORDER BY r.tenant_id, r.role_code;

\echo '=== tenant_users 表结构确认 ==='
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='tenant_app' AND table_name='tenant_users'
ORDER BY ordinal_position;

\echo '=== case_members 表结构确认 ==='
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema='tenant_app' AND table_name='case_members'
ORDER BY ordinal_position;

\echo '=== RLS 策略确认 ==='
SELECT tablename, policyname, cmd, qual
FROM pg_policies
WHERE schemaname = 'tenant_app'
AND tablename IN ('tenant_users','roles','user_roles','case_members')
ORDER BY tablename;

EOSQL
