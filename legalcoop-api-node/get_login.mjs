import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({ host: 'localhost', port: 5432, database: 'legalcoop', user: 'legalcoop', password: 'legalcoop' });
pool.query("SELECT login_name FROM tenant_app.tenant_users WHERE tenant_id = (SELECT id FROM platform_app.tenants WHERE slug='yanshituandui2' LIMIT 1) LIMIT 1")
  .then(res => console.log('LOGIN:', res.rows[0]?.login_name))
  .finally(() => pool.end());
