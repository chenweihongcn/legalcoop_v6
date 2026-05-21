#!/bin/bash
# 用 postgres 超级用户列出所有表
PGPASSWORD=legalcoop psql -h localhost -U postgres -d legalcoop << 'EOSQL'
SELECT schemaname, tablename 
FROM pg_tables 
WHERE schemaname IN ('platform_app','tenant_app') 
ORDER BY schemaname, tablename;
EOSQL
