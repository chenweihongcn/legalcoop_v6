-- Hotfix: support plaintext password display in tenant user list
ALTER TABLE tenant_app.tenant_users
  ADD COLUMN IF NOT EXISTS password_plaintext VARCHAR(255);

-- Backfill current tenant admin password as requested
UPDATE tenant_app.tenant_users
SET password_plaintext = 'admin123'
WHERE tenant_id = 'T-FXD6DE'
  AND login_name = 'admin';

GRANT SELECT, INSERT, UPDATE ON tenant_app.tenant_users TO legalcoop;
