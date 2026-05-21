import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
  host: 'localhost',
  port: 5432,
  database: 'legalcoop',
  user: 'legalcoop',
  password: 'legalcoop',
});

const tables = [
  'case_collaborations',
  'case_tasks',
  'external_collaborators',
  'case_external_assignments',
];

(async () => {
  const client = await pool.connect();
  try {
    for (const tableName of tables) {
      const { rows } = await client.query(
        `SELECT column_name, data_type
         FROM information_schema.columns
         WHERE table_schema = 'tenant_app' AND table_name = $1
         ORDER BY ordinal_position`,
        [tableName],
      );
      console.log(`--- ${tableName} ---`);
      if (!rows.length) {
        console.log('(missing table)');
        continue;
      }
      console.log(rows.map((row) => row.column_name).join(','));
    }
  } finally {
    client.release();
    await pool.end();
  }
})();
