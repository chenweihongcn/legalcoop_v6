#!/bin/bash
# 检查所有缺失的表
PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop << 'EOSQL'
-- 完整的 tenant_app 表列表
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'tenant_app' 
ORDER BY table_name;
EOSQL
