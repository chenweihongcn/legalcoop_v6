import bcrypt from 'bcryptjs';
import pg from 'pg';

const client = new pg.Client({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
});

const tenantId = String(process.env.LOGIN_TENANT_ID || 'T-LIANGJIAN-001').trim();
const userId = String(process.env.LOGIN_USER_ID || 'U-LIANGJIAN-ADMIN').trim();
const newPassword = String(process.env.RESET_PASSWORD || process.env.LOGIN_PASSWORD || 'admin123');

async function main() {
  await client.connect();
  try {
    const passwordHash = bcrypt.hashSync(newPassword, 10);
    const result = await client.query(
      `UPDATE tenant_app.tenant_users
          SET password_hash = $1,
              must_reset_password = FALSE
        WHERE tenant_id = $2
          AND user_id = $3
        RETURNING user_id, tenant_id, login_name, must_reset_password`,
      [passwordHash, tenantId, userId],
    );

    if (!result.rows.length) {
      throw new Error(`tenant user not found: ${tenantId}/${userId}`);
    }

    console.log(JSON.stringify({
      ok: true,
      tenantId,
      userId,
      loginName: result.rows[0].login_name,
      mustResetPassword: result.rows[0].must_reset_password,
    }, null, 2));
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, message: error?.message || String(error) }, null, 2));
  process.exit(1);
});