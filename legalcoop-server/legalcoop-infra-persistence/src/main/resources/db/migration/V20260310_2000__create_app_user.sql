-- V20260310_2000: Create non-superuser app account for runtime
-- Per docs/09-security-and-multitenancy.md: runtime must NOT use superuser/bypassrls
-- Flyway runs as 'legalcoop' (superuser); app runs as 'lc_app' (restricted)

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lc_app') THEN
    CREATE ROLE lc_app LOGIN PASSWORD 'lc_app_dev';
  END IF;
END
$$;

-- Schema usage
GRANT USAGE ON SCHEMA tenant_app TO lc_app;
GRANT USAGE ON SCHEMA platform_app TO lc_app;
GRANT USAGE ON SCHEMA ops_app TO lc_app;
GRANT USAGE ON SCHEMA public TO lc_app;

-- Table permissions (SELECT, INSERT, UPDATE, DELETE)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tenant_app TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform_app TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ops_app TO lc_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO lc_app;

-- Sequence permissions
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA tenant_app TO lc_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA platform_app TO lc_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA ops_app TO lc_app;

-- Default privileges for future tables created by legalcoop
ALTER DEFAULT PRIVILEGES IN SCHEMA tenant_app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lc_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA platform_app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lc_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA ops_app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lc_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA tenant_app GRANT USAGE, SELECT ON SEQUENCES TO lc_app;
