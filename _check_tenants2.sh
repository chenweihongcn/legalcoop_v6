#!/bin/bash
PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop << 'EOSQL'
-- tenant_app.tenants 表结构
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_schema='tenant_app' AND table_name='tenants' 
ORDER BY ordinal_position;

-- 当前 tenants 数据
SELECT * FROM tenant_app.tenants;
EOSQL
