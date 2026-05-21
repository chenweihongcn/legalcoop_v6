#!/bin/bash
# 检查现有租户和管理员账号情况
PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop << 'EOSQL'

\echo '=== platform_app.tenants (不受 RLS 影响)'
SELECT id, slug, name, status, created_at 
FROM platform_app.tenants 
ORDER BY created_at;

\echo '=== tenant_app.tenants'
-- 先找到租户ID再设置context
SELECT tenant_id, tenant_name, status, created_at 
FROM tenant_app.tenants 
ORDER BY created_at;

\echo '=== platform_app 登录记录 (最近10条)'
SELECT user_id, tenant_id, login_name, login_at, ip_addr 
FROM platform_app.platform_login_logs 
ORDER BY login_at DESC LIMIT 10;

\echo '=== tenant_users 表行数 (superuser 重置 RLS)'

EOSQL

# 用 root 用户绕过 RLS 检查
PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop << 'EOSQL2'

-- 使用 postgres 超级用户查看 tenant_users 实际行数
-- 由于是 legalcoop 登录，需要先 SET app.current_tenant
-- 先获取所有租户 ID
SELECT 
  t.tenant_id,
  t.tenant_name,
  set_config('app.current_tenant', t.tenant_id, true) AS ctx_set
FROM tenant_app.tenants t;

EOSQL2
