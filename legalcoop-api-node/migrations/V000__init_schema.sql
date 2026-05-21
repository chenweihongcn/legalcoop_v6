-- Initialize basic schema and tables for LegalCoop
CREATE SCHEMA IF NOT EXISTS tenant_app;
CREATE SCHEMA IF NOT EXISTS platform_app;

-- Create tenants table if not exists
CREATE TABLE IF NOT EXISTS public.tenants (
  id VARCHAR(64) PRIMARY KEY,
  slug VARCHAR(64) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Grant permissions
GRANT ALL ON SCHEMA tenant_app TO legalcoop;
GRANT ALL ON SCHEMA platform_app TO legalcoop;
GRANT ALL ON public.tenants TO legalcoop;
