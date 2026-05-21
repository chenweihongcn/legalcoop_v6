-- V20260310_5100: Upgrade password storage from SHA-256 to bcrypt
-- Passwords are now bcrypt($2a, cost=10) encoded

-- Team accounts: zhang/demo123, li/demo123
UPDATE tenant_app.tenant_users SET password_hash = '$2a$10$CGypioaduqEBYvBgVurztun3Ym19/TC/v58r8Wg8ZygUTWNyMBfdK'
WHERE login_name = 'zhang';

UPDATE tenant_app.tenant_users SET password_hash = '$2a$10$CGypioaduqEBYvBgVurztun3Ym19/TC/v58r8Wg8ZygUTWNyMBfdK'
WHERE login_name = 'li';

-- Platform accounts: admin/platform123, support/platform123
UPDATE platform_app.platform_users SET password_hash = '$2a$10$60iMhy/9hn8bgjINg29tCuFzpZ4T5yaiCpDR3ylV1/4OmkVtFS4zC'
WHERE login_name = 'admin';

UPDATE platform_app.platform_users SET password_hash = '$2a$10$60iMhy/9hn8bgjINg29tCuFzpZ4T5yaiCpDR3ylV1/4OmkVtFS4zC'
WHERE login_name = 'support';
