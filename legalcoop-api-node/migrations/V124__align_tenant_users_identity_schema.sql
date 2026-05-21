-- V124: Align tenant_app.tenant_users to the V046/V007/V054 target schema.
-- Reason: older local databases may already have tenant_users before V046,
-- causing CREATE TABLE IF NOT EXISTS to skip newer identity columns.

BEGIN;

ALTER TABLE tenant_app.tenant_users
  ADD COLUMN IF NOT EXISTS password_plaintext TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS mobile_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS security_question TEXT,
  ADD COLUMN IF NOT EXISTS security_answer_hash TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

UPDATE tenant_app.tenant_users
SET updated_at = COALESCE(updated_at, created_at, NOW())
WHERE updated_at IS NULL;

ALTER TABLE tenant_app.tenant_users
  ALTER COLUMN updated_at SET DEFAULT NOW(),
  ALTER COLUMN updated_at SET NOT NULL,
  ALTER COLUMN email_verified SET DEFAULT FALSE,
  ALTER COLUMN email_verified SET NOT NULL,
  ALTER COLUMN mobile_verified SET DEFAULT FALSE,
  ALTER COLUMN mobile_verified SET NOT NULL;

DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_users_login
    ON tenant_app.tenant_users (tenant_id, login_name)
    WHERE login_name IS NOT NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V124] uk_tenant_users_login: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_users_email
    ON tenant_app.tenant_users (tenant_id, email)
    WHERE email IS NOT NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V124] uk_tenant_users_email: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_users_mobile
    ON tenant_app.tenant_users (tenant_id, mobile)
    WHERE mobile IS NOT NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V124] uk_tenant_users_mobile: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant_id
    ON tenant_app.tenant_users (tenant_id);
  CREATE INDEX IF NOT EXISTS idx_tenant_users_user_id
    ON tenant_app.tenant_users (user_id, tenant_id);
  CREATE INDEX IF NOT EXISTS idx_tenant_users_status
    ON tenant_app.tenant_users (tenant_id, status);
  CREATE INDEX IF NOT EXISTS idx_tenant_users_role_code
    ON tenant_app.tenant_users (tenant_id, role_code);
  CREATE INDEX IF NOT EXISTS idx_tenant_users_must_reset_password
    ON tenant_app.tenant_users (tenant_id, must_reset_password);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V124] tenant_users core indexes: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION tenant_app.trg_normalize_tenant_user_identity()
RETURNS trigger AS $$
BEGIN
  IF NEW.login_name IS NOT NULL THEN
    NEW.login_name := lower(trim(NEW.login_name));
  END IF;
  IF NEW.email IS NOT NULL THEN
    NEW.email := lower(trim(NEW.email));
  END IF;
  IF NEW.mobile IS NOT NULL THEN
    NEW.mobile := trim(NEW.mobile);
  END IF;
  IF NEW.updated_at IS NULL THEN
    NEW.updated_at := NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  UPDATE tenant_app.tenant_users
  SET login_name = lower(trim(login_name))
  WHERE login_name IS NOT NULL
    AND login_name <> lower(trim(login_name));

  UPDATE tenant_app.tenant_users
  SET email = lower(trim(email))
  WHERE email IS NOT NULL
    AND email <> lower(trim(email));

  UPDATE tenant_app.tenant_users
  SET mobile = trim(mobile)
  WHERE mobile IS NOT NULL
    AND mobile <> trim(mobile);

  DROP TRIGGER IF EXISTS trg_normalize_tenant_user_identity ON tenant_app.tenant_users;
  CREATE TRIGGER trg_normalize_tenant_user_identity
  BEFORE INSERT OR UPDATE OF login_name, email, mobile ON tenant_app.tenant_users
  FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_normalize_tenant_user_identity();

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ck_tenant_users_login_name_format'
      AND conrelid = 'tenant_app.tenant_users'::regclass
  ) THEN
    ALTER TABLE tenant_app.tenant_users
    ADD CONSTRAINT ck_tenant_users_login_name_format
    CHECK (
      login_name IS NULL
      OR login_name ~ '^[a-z0-9](?:[a-z0-9._-]{1,30}[a-z0-9])?$'
    ) NOT VALID;
  END IF;

  CREATE INDEX IF NOT EXISTS idx_tenant_users_login_name_ci
    ON tenant_app.tenant_users (tenant_id, lower(login_name))
    WHERE login_name IS NOT NULL;

  CREATE INDEX IF NOT EXISTS idx_tenant_users_email_ci
    ON tenant_app.tenant_users (tenant_id, lower(email))
    WHERE email IS NOT NULL;
END $$;

COMMIT;