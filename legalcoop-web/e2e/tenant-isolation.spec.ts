import { test, expect } from '@playwright/test'
import pg from 'pg'
import { generateToken, PLATFORM_ADMIN_TOKEN } from './helpers/auth'

const { Pool } = pg
const pool = new Pool({
  host: 'localhost',
  port: 5432,
  database: 'legalcoop',
  user: 'legalcoop',
  password: 'legalcoop',
})

const API_BASE = 'http://127.0.0.1:5173'

function genId(prefix: string, len = 6): string {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < len; i++) s += c[Math.floor(Math.random() * c.length)]
  return `${prefix}${s}`
}

function tokenFor(tenantId: string, userId: string, roleCode = 'team_lead') {
  return generateToken(tenantId, userId, roleCode)
}

async function createTenant(tenantId: string, name: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    await client.query(
      `INSERT INTO platform_app.tenants (id, slug, name, status, plan_code, created_at, updated_at)
       VALUES ($1, $2, $3, 'ACTIVE', 'FREE', NOW(), NOW())`,
      [tenantId, `slug-${tenantId.toLowerCase()}`, name]
    )
    await client.query(
      `INSERT INTO tenant_app.tenants (tenant_id, tenant_name, status, created_at, updated_at)
       VALUES ($1, $2, 'ACTIVE', NOW(), NOW())`,
      [tenantId, name]
    )
    await client.query('COMMIT')
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

async function createTenantUser(tenantId: string, userId: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    await client.query(
      `INSERT INTO tenant_app.tenant_users
         (id, tenant_id, user_id, display_name, login_name, password_hash, role_code, status, created_at)
       VALUES ($1, $2, $3, $4, $5, '$2a$10$fakehashinvalidplaceholder000000000000000000000', 'team_lead', 'ACTIVE', NOW())`,
      [genId('TU-'), tenantId, userId, `User-${userId}`, `login-${userId.toLowerCase()}`]
    )
    await client.query('COMMIT')
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

async function createCase(tenantId: string, ownerUserId: string, title: string) {
  const caseId = genId('CASE-')
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    await client.query(
      `INSERT INTO tenant_app.cases
         (id, tenant_id, case_no, case_title, stage_code, case_type, status, owner_user_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'FILING', 'EXECUTION', 'ACTIVE', $5, NOW(), NOW())`,
      [caseId, tenantId, `NO-${caseId.slice(-6)}`, title, ownerUserId]
    )
    await client.query('COMMIT')
    return caseId
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

async function cleanupTenant(tenantId: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    const { rows: taTables } = await client.query(
      "SELECT DISTINCT table_name FROM information_schema.columns WHERE table_schema='tenant_app' AND column_name='tenant_id' AND table_name NOT IN ('tenants','roles')"
    )
    for (const r of taTables) {
      await client.query(`DELETE FROM tenant_app.${r.table_name} WHERE tenant_id=$1`, [tenantId])
    }
    await client.query('DELETE FROM tenant_app.roles WHERE tenant_id=$1', [tenantId])
    await client.query('DELETE FROM tenant_app.tenants WHERE tenant_id=$1', [tenantId])

    const { rows: paTables } = await client.query(
      "SELECT DISTINCT table_name FROM information_schema.columns WHERE table_schema='platform_app' AND column_name='tenant_id' AND table_name <> 'tenants'"
    )
    for (const r of paTables) {
      await client.query(`DELETE FROM platform_app.${r.table_name} WHERE tenant_id=$1`, [tenantId])
    }
    await client.query('DELETE FROM platform_app.tenants WHERE id=$1', [tenantId])

    await client.query('COMMIT')
  } catch {
    await client.query('ROLLBACK').catch(() => {})
  } finally {
    client.release()
  }
}

test.describe('Tenant Isolation P0', () => {
  let tenantA = ''
  let tenantB = ''
  let userA = ''
  let userB = ''

  test.beforeEach(async () => {
    tenantA = genId('T-TA')
    tenantB = genId('T-TB')
    userA = genId('U-A')
    userB = genId('U-B')

    await createTenant(tenantA, `Tenant-A-${tenantA}`)
    await createTenant(tenantB, `Tenant-B-${tenantB}`)
    await createTenantUser(tenantA, userA)
    await createTenantUser(tenantB, userB)
  })

  test.afterEach(async () => {
    await cleanupTenant(tenantA)
    await cleanupTenant(tenantB)
  })

  test('new tenant sees 0 foreign cases and search returns empty', async ({ request }) => {
    await createCase(tenantA, userA, 'A-only-case')

    const tokenB = tokenFor(tenantB, userB)
    const listRes = await request.get(`${API_BASE}/api/tenant/cases`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(listRes.status()).toBe(200)
    const listBody = await listRes.json()
    expect(listBody.data.total).toBe(0)
    expect(listBody.data.items).toHaveLength(0)

    const searchRes = await request.get(`${API_BASE}/api/tenant/cases-search?keyword=A-only`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(searchRes.status()).toBe(200)
    const searchBody = await searchRes.json()
    expect(Array.isArray(searchBody.data || searchBody)).toBeTruthy()
    const arr = Array.isArray(searchBody.data) ? searchBody.data : searchBody
    expect(arr.length).toBe(0)
  })

  test('tenant B cannot access tenant A case detail/clues/tracks/evidences/documents', async ({ request }) => {
    const caseA = await createCase(tenantA, userA, 'A-secret-case')

    const tokenB = tokenFor(tenantB, userB)
    const detail = await request.get(`${API_BASE}/api/tenant/cases/${caseA}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect([403, 404]).toContain(detail.status())

    const clues = await request.get(`${API_BASE}/api/tenant/cases/${caseA}/clues`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect([403, 404]).toContain(clues.status())

    const tracks = await request.get(`${API_BASE}/api/tenant/cases/${caseA}/tracks`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect([403, 404]).toContain(tracks.status())

    const evidences = await request.get(`${API_BASE}/api/tenant/cases/${caseA}/evidences`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect([403, 404]).toContain(evidences.status())

    const docs = await request.get(`${API_BASE}/api/tenant/cases/${caseA}/documents`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect([403, 404]).toContain(docs.status())
  })

  test('new tenant task/notification stats are isolated', async ({ request }) => {
    await createCase(tenantA, userA, 'A-task-source')
    const tokenB = tokenFor(tenantB, userB)

    const myTasks = await request.get(`${API_BASE}/api/tenant/my-tasks`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(myTasks.status()).toBe(200)
    const tBody = await myTasks.json()
    expect(Array.isArray(tBody.data)).toBe(true)
    expect(tBody.data.length).toBe(0)

    const monitor = await request.get(`${API_BASE}/api/tenant/tasks-monitor`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(monitor.status()).toBe(200)
    const mBody = await monitor.json()
    expect(mBody.data.stats.total).toBe(0)

    const notif = await request.get(`${API_BASE}/api/tenant/notifications`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(notif.status()).toBe(200)
    const nBody = await notif.json()
    expect(nBody.data.unread).toBe(0)
    expect(nBody.data.items).toHaveLength(0)
  })

  test('platform tenant summary remains available after tenant isolation hardening', async ({ request }) => {
    await createCase(tenantA, userA, 'A-platform-visible')

    const r1 = await request.get(`${API_BASE}/api/platform/tenants/${tenantA}/usage-summary`, {
      headers: { Authorization: `Bearer ${PLATFORM_ADMIN_TOKEN}` },
    })
    expect(r1.status()).toBe(200)

    const r2 = await request.get(`${API_BASE}/api/platform/tenants/${tenantA}/activity-summary`, {
      headers: { Authorization: `Bearer ${PLATFORM_ADMIN_TOKEN}` },
    })
    expect(r2.status()).toBe(200)
  })
})

test.afterAll(async () => {
  await pool.end()
})
