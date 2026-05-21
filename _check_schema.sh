#!/bin/bash
PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop << 'EOSQL'
\echo '=== 核心表存在状态 ==='
SELECT table_name FROM information_schema.tables 
WHERE table_schema='tenant_app' 
AND table_name IN ('tenant_users','case_members','user_roles','roles','role_permissions')
ORDER BY table_name;

\echo '=== tenant_users 列结构 (如果存在) ==='
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='tenant_app' AND table_name='tenant_users'
ORDER BY ordinal_position;

\echo '=== case_members 列结构 (如果存在) ==='
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='tenant_app' AND table_name='case_members'
ORDER BY ordinal_position;

\echo '=== roles 列结构 (如果存在) ==='
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema='tenant_app' AND table_name='roles'
ORDER BY ordinal_position;

\echo '=== user_roles 列结构 (如果存在) ==='
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema='tenant_app' AND table_name='user_roles'
ORDER BY ordinal_position;

\echo '=== role_permissions 列结构 (如果存在) ==='
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema='tenant_app' AND table_name='role_permissions'
ORDER BY ordinal_position;

\echo '=== 所有 tenant_app 表列表 ==='
SELECT table_name FROM information_schema.tables 
WHERE table_schema='tenant_app' 
ORDER BY table_name;
EOSQL
