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
      pid,
      usename,
      application_name,
      state,
      wait_event_type,
      wait_event,
      xact_start,
      query_start,
      LEFT(REGEXP_REPLACE(query, '\\s+', ' ', 'g'), 500) AS query
    FROM pg_stat_activity
    WHERE datname = current_database()
      AND pid <> pg_backend_pid()
      AND state <> 'idle'
    ORDER BY query_start ASC
  `);
  console.log(JSON.stringify(result.rows, null, 2));
} finally {
  await client.end();
}