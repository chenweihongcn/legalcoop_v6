import pg from 'pg';

const { Client } = pg;

const client = new Client({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 15432),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
});

await client.connect();

try {
  const result = await client.query(`
    SELECT
      to_regclass('tenant_app.case_legal_basis') AS table_name,
      EXISTS (
        SELECT 1
        FROM pg_locks
        WHERE locktype = 'advisory'
          AND granted
          AND classid = 0
          AND objid = 810130
      ) AS advisory_lock_810130_held
  `);
  console.log(JSON.stringify(result.rows[0], null, 2));
} finally {
  await client.end();
}