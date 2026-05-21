#!/bin/bash
PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop << 'EOSQL'
-- cases 表的实际列
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_schema='tenant_app' AND table_name='cases'
ORDER BY ordinal_position;
EOSQL
