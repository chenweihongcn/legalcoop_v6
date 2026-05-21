-- V054: Identity hard constraints phase1 (non-breaking)
-- Scope:
--   1) Normalize tenant slug and tenant login_name to lowercase on write
--   2) Add slug/login_name format constraints as NOT VALID (safe rollout)
--   3) Add case-insensitive lookup indexes

CREATE SCHEMA IF NOT EXISTS platform_app;
CREATE SCHEMA IF NOT EXISTS tenant_app;

-- ---------------------------------------------------------------------
-- 1) Normalize tenant slug
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION platform_app.trg_normalize_tenant_slug()
RETURNS trigger AS $$
BEGIN
  IF NEW.slug IS NOT NULL THEN
    NEW.slug := lower(trim(NEW.slug));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF to_regclass('platform_app.tenants') IS NOT NULL THEN
    UPDATE platform_app.tenants
    SET slug = lower(trim(slug))
    WHERE slug IS NOT NULL
      AND slug <> lower(trim(slug));

    DROP TRIGGER IF EXISTS trg_normalize_tenant_slug ON platform_app.tenants;
    CREATE TRIGGER trg_normalize_tenant_slug
    BEFORE INSERT OR UPDATE OF slug ON platform_app.tenants
    FOR EACH ROW EXECUTE FUNCTION platform_app.trg_normalize_tenant_slug();

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'ck_platform_tenants_slug_format'
        AND conrelid = 'platform_app.tenants'::regclass
    ) THEN
      ALTER TABLE platform_app.tenants
      ADD CONSTRAINT ck_platform_tenants_slug_format
      CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{2,30}[a-z0-9])?$') NOT VALID;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'ck_platform_tenants_slug_no_double_dash'
        AND conrelid = 'platform_app.tenants'::regclass
    ) THEN
      ALTER TABLE platform_app.tenants
      ADD CONSTRAINT ck_platform_tenants_slug_no_double_dash
      CHECK (position('--' in slug) = 0) NOT VALID;
    END IF;

    CREATE UNIQUE INDEX IF NOT EXISTS uk_platform_tenants_slug_ci
      ON platform_app.tenants (lower(slug));
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 2) Normalize tenant_users login/email/mobile
-- ---------------------------------------------------------------------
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
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF to_regclass('tenant_app.tenant_users') IS NOT NULL THEN
    UPDATE tenant_app.tenant_users
    SET login_name = lower(trim(login_name))
    WHERE login_name IS NOT NULL
      AND login_name <> lower(trim(login_name));

    UPDATE tenant_app.tenant_users
    SET email = lower(trim(email))
    WHERE email IS NOT NULL
      AND email <> lower(trim(email));

    DROP TRIGGER IF EXISTS trg_normalize_tenant_user_identity ON tenant_app.tenant_users;
    CREATE TRIGGER trg_normalize_tenant_user_identity
    BEFORE INSERT OR UPDATE OF login_name, email, mobile ON tenant_app.tenant_users
    FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_normalize_tenant_user_identity();

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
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
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION platform_app.trg_normalize_tenant_slug() TO legalcoop;
GRANT EXECUTE ON FUNCTION tenant_app.trg_normalize_tenant_user_identity() TO legalcoop;
