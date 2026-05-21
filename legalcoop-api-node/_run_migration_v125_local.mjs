import fs from 'node:fs'
import pg from 'pg'

async function main() {
  const sql = fs.readFileSync(new URL('./migrations/V125__backfill_member_archives_single_team.sql', import.meta.url), 'utf8')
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
    const profileRes = await client.query('SELECT COUNT(*)::int AS count FROM tenant_app.tenant_user_profile')
    const capabilityRes = await client.query('SELECT COUNT(*)::int AS count FROM tenant_app.tenant_user_capability_tags WHERE enabled = TRUE')
    console.log(JSON.stringify({
      ok: true,
      profileCount: profileRes.rows[0]?.count || 0,
      enabledCapabilityCount: capabilityRes.rows[0]?.count || 0,
    }))
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})