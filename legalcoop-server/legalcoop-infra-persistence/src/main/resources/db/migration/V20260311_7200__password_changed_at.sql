-- V20260311_7200: Add password_changed_at for refresh token invalidation after password change
-- When user changes password, password_changed_at is set to NOW().
-- On refresh, if token iat < password_changed_at, the refresh is rejected.

-- Team users
ALTER TABLE tenant_app.tenant_users
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

-- Platform users
ALTER TABLE platform_app.platform_users
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
