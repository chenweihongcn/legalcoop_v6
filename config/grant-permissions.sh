#!/bin/bash
set -e

echo "=== Granting permissions to lc_app ==="

docker exec legalcoop-postgres psql -U legalcoop -d legalcoop << 'SQL'
-- Grant usage on all schemas
GRANT USAGE ON SCHEMA tenant_app TO lc_app;
GRANT USAGE ON SCHEMA platform_app TO lc_app;
GRANT USAGE ON SCHEMA audit_app TO lc_app;
GRANT USAGE ON SCHEMA public TO lc_app;

-- Grant SELECT/INSERT/UPDATE/DELETE on all tables in each schema
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tenant_app TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform_app TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA audit_app TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lc_app;

-- Grant usage on all sequences
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA tenant_app TO lc_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA platform_app TO lc_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA audit_app TO lc_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO lc_app;

-- Set default privileges for future tables
ALTER DEFAULT PRIVILEGES IN SCHEMA tenant_app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lc_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA platform_app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lc_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA audit_app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lc_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA tenant_app GRANT USAGE, SELECT ON SEQUENCES TO lc_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA platform_app GRANT USAGE, SELECT ON SEQUENCES TO lc_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA audit_app GRANT USAGE, SELECT ON SEQUENCES TO lc_app;

-- Grant SET on app.current_tenant_id for RLS
GRANT ALL ON SCHEMA tenant_app TO lc_app;

SELECT 'PERMISSIONS GRANTED' as result;
SQL

echo "=== Restarting backend to pick up fresh connections ==="
systemctl restart legalcoop-api

echo "Waiting for backend..."
for i in $(seq 1 30); do
  if curl -sf http://localhost:8080/actuator/health/liveness > /dev/null 2>&1; then
    echo "Backend is UP!"
    break
  fi
  sleep 1
done

echo "=== Testing login API ==="
curl -s -X POST http://localhost:8080/api/platform/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"platform123"}' | head -c 200
echo ""
echo "=== DONE ==="
