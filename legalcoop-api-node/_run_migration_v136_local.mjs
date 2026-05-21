import fs from 'node:fs'
import pg from 'pg'

const { Pool } = pg
const sql = fs.readFileSync(new URL('./migrations/V136__case_import_permission_points.sql', import.meta.url), 'utf8')

const pool = new Pool({
  host: 'localhost',
  port: 5432,
  database: 'legalcoop',
  user: 'legalcoop',
  password: 'legalcoop',
})

;(async () => {
  const client = await pool.connect()
  try {
    await client.query(sql)
    console.log('OK: V136 migration applied')
  } finally {
    client.release()
    await pool.end()
  }
})().catch((err) => {
  console.error('FAILED:', err.message || err)
  process.exitCode = 1
})
