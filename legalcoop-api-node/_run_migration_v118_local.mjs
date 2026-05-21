import fs from 'node:fs'
import pg from 'pg'

async function main() {
  const sql = fs.readFileSync(new URL('./migrations/V118__create_lpr_rate_effective_history.sql', import.meta.url), 'utf8')
  const client = new pg.Client({
    host: process.env.PGHOST || process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.PGPORT || process.env.DB_PORT || '5432', 10),
    user: process.env.PGUSER || process.env.DB_USER || 'legalcoop',
    password: process.env.PGPASSWORD || process.env.DB_PASSWORD || 'legalcoop',
    database: process.env.PGDATABASE || process.env.DB_NAME || 'legalcoop',
  })

  await client.connect()
  try {
    await client.query(sql)
    const tableRes = await client.query(`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'platform_app'
          AND table_name = 'lpr_rate_effective_history'
      ) AS exists
    `)
    const indexRes = await client.query(`
      SELECT COUNT(*)::int AS count
      FROM pg_indexes
      WHERE schemaname = 'platform_app'
        AND tablename = 'lpr_rate_effective_history'
    `)
    console.log(JSON.stringify({
      ok: true,
      tableExists: !!tableRes.rows[0]?.exists,
      indexCount: indexRes.rows[0]?.count || 0,
    }))
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})