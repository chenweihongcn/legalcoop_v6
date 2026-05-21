import pg from 'pg';
const pool = new pg.Pool({
  user: 'legalcoop',
  host: 'localhost',
  database: 'legalcoop',
  password: 'legalcoop',
  port: 5432,
});

async function run() {
  try {
    const tableRes = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_schema = 'tenant_app' AND table_name = 'tenant_users' ORDER BY ordinal_position;");
    console.log('--- Columns in tenant_app.tenant_users ---');
    console.log(tableRes.rows.map(r => r.column_name).join(', '));

    const userRes = await pool.query("SELECT u.login_name, u.role_code, u.tenant_id, t.slug FROM tenant_app.tenant_users u JOIN platform_app.tenants t ON u.tenant_id = t.id WHERE u.status = 'ACTIVE' LIMIT 10;");
    console.log('\n--- First 10 ACTIVE Users ---');
    console.table(userRes.rows);
  } catch (err) {
    console.error('Error executing query:', err.message);
  } finally {
    await pool.end();
  }
}

run();
