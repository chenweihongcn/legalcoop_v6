#!/bin/bash
# 用 legalcoop 用户列出所有可见表（包括 platform_app）
PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop << 'EOSQL'

-- 检查所有 schema 可见的表（legalcoop 用户视角）
SELECT table_schema, table_name 
FROM information_schema.tables 
WHERE table_schema IN ('platform_app','tenant_app')
ORDER BY table_schema, table_name;

-- 检查 platform_app.tenants 是否可访问
SELECT id, slug, name, status FROM platform_app.tenants LIMIT 5;

EOSQL
