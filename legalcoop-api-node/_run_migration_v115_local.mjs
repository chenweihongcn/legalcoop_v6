import fs from 'node:fs'
import pg from 'pg'

async function main() {
  const sql = fs.readFileSync(new URL('./migrations/V115__platform_standard_matter_catalog.sql', import.meta.url), 'utf8')
  const client = new pg.Client({
    host: process.env.PGHOST || 'localhost',
    user: process.env.PGUSER || 'legalcoop',
    password: process.env.PGPASSWORD || 'legalcoop',
    database: process.env.PGDATABASE || 'legalcoop',
  })

  await client.connect()
  try {
    await client.query(sql)
    const categoryRes = await client.query('SELECT COUNT(*)::int AS count FROM platform_app.standard_matter_category_dict')
    const itemRes = await client.query('SELECT COUNT(*)::int AS count FROM platform_app.standard_matter_item_dict')
    console.log(JSON.stringify({ categories: categoryRes.rows[0].count, items: itemRes.rows[0].count }))
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})