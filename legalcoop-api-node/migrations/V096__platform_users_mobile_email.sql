-- V096: Add mobile + email columns to platform_users for OTP login support
-- Guarded with IF NOT EXISTS for idempotency

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'platform_app' AND table_name = 'platform_users' AND column_name = 'mobile'
  ) THEN
    ALTER TABLE platform_app.platform_users ADD COLUMN mobile VARCHAR(30);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'platform_app' AND table_name = 'platform_users' AND column_name = 'email'
  ) THEN
    ALTER TABLE platform_app.platform_users ADD COLUMN email VARCHAR(255);
  END IF;
END $$;

-- Backfill email from login_name for existing accounts (login_name is typically the email)
UPDATE platform_app.platform_users
SET email = login_name
WHERE email IS NULL AND login_name IS NOT NULL AND login_name LIKE '%@%';

COMMENT ON COLUMN platform_app.platform_users.mobile IS 'Phone number for SMS OTP login';
COMMENT ON COLUMN platform_app.platform_users.email IS 'Email for email OTP login';
