-- V20260310_4900: Auth credentials — add login_name/password_hash to users

-- ── 1. Tenant users: add login credentials ──
ALTER TABLE tenant_app.tenant_users
    ADD COLUMN IF NOT EXISTS login_name VARCHAR(100) UNIQUE,
    ADD COLUMN IF NOT EXISTS password_hash VARCHAR(200);

-- ── 2. Platform users: add login_name alias + password_hash ──
ALTER TABLE platform_app.platform_users
    ADD COLUMN IF NOT EXISTS login_name VARCHAR(100) UNIQUE,
    ADD COLUMN IF NOT EXISTS password_hash VARCHAR(200);

-- Backfill platform_users login_name from username
UPDATE platform_app.platform_users SET login_name = 'admin' WHERE user_id = 'P-ADMIN-001' AND login_name IS NULL;
UPDATE platform_app.platform_users SET login_name = 'support' WHERE user_id = 'P-SUPPORT-001' AND login_name IS NULL;

-- ── 3. Seed passwords (SHA-256 hash, dev/alpha only — NOT production-ready) ──
-- Password hash = SHA-256("legalcoop_salt:" + plaintext)
-- zhang / demo123  → SHA-256("legalcoop_salt:demo123")
-- li    / demo123  → same hash
-- admin / platform123 → SHA-256("legalcoop_salt:platform123")
-- support / platform123 → same hash

-- Team accounts
UPDATE tenant_app.tenant_users SET
    login_name = 'zhang', password_hash = encode(sha256(convert_to('legalcoop_salt:demo123', 'UTF8')), 'hex')
WHERE user_id = 'U-1001' AND login_name IS NULL;

UPDATE tenant_app.tenant_users SET
    login_name = 'li', password_hash = encode(sha256(convert_to('legalcoop_salt:demo123', 'UTF8')), 'hex')
WHERE user_id = 'U-1002' AND login_name IS NULL;

-- Platform accounts
UPDATE platform_app.platform_users SET
    password_hash = encode(sha256(convert_to('legalcoop_salt:platform123', 'UTF8')), 'hex')
WHERE user_id = 'P-ADMIN-001' AND password_hash IS NULL;

UPDATE platform_app.platform_users SET
    password_hash = encode(sha256(convert_to('legalcoop_salt:platform123', 'UTF8')), 'hex')
WHERE user_id = 'P-SUPPORT-001' AND password_hash IS NULL;
