import pg from 'pg'

const { Client } = pg

const client = new Client({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
})

async function main() {
  await client.connect()

  const permissionPoint = await client.query(`
    SELECT permission_code, permission_name, module
      FROM tenant_app.permission_points
     WHERE permission_code = 'case.import'
  `)

  const roleGrants = await client.query(`
    SELECT r.tenant_id, r.role_code, r.role_name, rp.permission_code
      FROM tenant_app.roles r
      JOIN tenant_app.role_permissions rp ON rp.role_id = r.id
     WHERE rp.permission_code = 'case.import'
     ORDER BY r.tenant_id, r.role_code
  `)

  const activeUsers = await client.query(`
    SELECT tu.tenant_id,
           t.slug,
           tu.user_id,
           tu.login_name,
           tu.display_name,
           tu.role_code,
           COALESCE(array_agg(DISTINCT rp.permission_code) FILTER (WHERE rp.permission_code = 'case.import'), ARRAY[]::text[]) AS import_permissions
      FROM tenant_app.tenant_users tu
         LEFT JOIN platform_app.tenants t ON t.id = tu.tenant_id
      LEFT JOIN tenant_app.user_roles ur ON ur.tenant_id = tu.tenant_id AND ur.user_id = tu.user_id
      LEFT JOIN tenant_app.roles r ON r.id = ur.role_id
      LEFT JOIN tenant_app.role_permissions rp ON rp.role_id = r.id
     WHERE COALESCE(tu.status, 'ACTIVE') = 'ACTIVE'
     GROUP BY tu.tenant_id, t.slug, tu.user_id, tu.login_name, tu.display_name, tu.role_code
     ORDER BY tu.tenant_id, tu.login_name
     LIMIT 200
  `)

  const tenants = await client.query(`
    SELECT id AS tenant_id, slug, name AS tenant_name, status
      FROM platform_app.tenants
     ORDER BY tenant_id
  `)

  let matterCatalog = []
  try {
    const result = await client.query(`
      SELECT COUNT(*) AS matter_count,
             (array_agg(name_zh ORDER BY category_code, sort_order, matter_code) FILTER (WHERE name_zh IS NOT NULL))[1:10] AS sample_matter_names
        FROM platform_app.standard_matter_item_dict
       WHERE COALESCE(status, 'ENABLED') = 'ENABLED'
         AND COALESCE(intake_enabled, TRUE) = TRUE
    `)
    matterCatalog = result.rows
  } catch {
    try {
      const result = await client.query(`
        SELECT tenant_id,
               COUNT(*) AS matter_count,
               (array_agg(name ORDER BY sort_order NULLS LAST, code) FILTER (WHERE name IS NOT NULL))[1:5] AS sample_matter_names
          FROM tenant_app.matter_dict
         WHERE COALESCE(status, 'ENABLED') = 'ENABLED'
           AND parent_code IS NULL
         GROUP BY tenant_id
         ORDER BY tenant_id
      `)
      matterCatalog = result.rows
    } catch {
      matterCatalog = []
    }
  }

  console.log(JSON.stringify({
    permissionPoint: permissionPoint.rows,
    roleGrants: roleGrants.rows,
    activeUsers: activeUsers.rows,
    tenants: tenants.rows,
    matterCatalog,
  }, null, 2))
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await client.end().catch(() => {})
  })
