import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({
  host: 'localhost', port: 5432,
  database: 'legalcoop', user: 'legalcoop', password: 'legalcoop'
});
pool.query('SELECT u.phone, u.name, t.slug, u.password_hash FROM tenant_app.users u JOIN public.tenants t ON u.tenant_id = t.id').then(res => {
  console.log(res.rows);
  return pool.query("UPDATE tenant_app.users SET password_hash = '$2a$10$KD9ZE5uyeSdu9mLzjrFTp.Tq.qJhjPEcyP4Pfvhx2eIFqJfTvgfgO'");
}).then(() => console.log('Updated passwords to 123456!')).finally(() => pool.end());
