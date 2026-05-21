import { test, expect } from '@playwright/test'
import pg from 'pg'

/**
 * Regression tests: 平台控制台 → 租户管理 → 软删除 / 彻底删除
 *
 * 覆盖 3 核心风险:
 *   1. 租户边界 — 删除 A 租户绝不影响 B 租户 (§6 数据绝对隔离)
 *   2. 硬删除有效性 — hard=true 时所有可清除业务表均被清理，文件审计历史保留
 *   3. 不误删 — 用 information_schema 动态枚举（无静态表列表回归）
 *
 * 前置条件:
 *   - Vite dev server running at :5173
 *   - PostgreSQL at localhost:5432 (user=legalcoop, db=legalcoop)
 */

const { Pool } = pg
const pool = new Pool({
  host: 'localhost',
  port: 5432,
  database: 'legalcoop',
  user: 'legalcoop',
  password: 'legalcoop',
})

const API_BASE = 'http://127.0.0.1:5173'
const RETAINED_HISTORY_TABLES = new Set(['tenant_app.files', 'tenant_app.file_audit_log'])

// ── helpers ──────────────────────────────────────────────────────────

function testTenantId() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let id = ''
  for (let i = 0; i < 6; i++) id += c[Math.floor(Math.random() * c.length)]
  return `T-XTEST${id}`
}

/** Create a minimal test tenant with seed data in both schemas */
async function seedTestTenant(tid: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    // platform_app.tenants
    await client.query(
      `INSERT INTO platform_app.tenants (id, slug, name, status, created_at, updated_at)
       VALUES ($1, $2, $3, 'ACTIVE', NOW(), NOW())`,
      [tid, `slug-${tid.toLowerCase()}`, `测试团队-${tid}`]
    )

    // tenant_app.tenants
    await client.query(
      `INSERT INTO tenant_app.tenants (tenant_id, tenant_name, status, created_at, updated_at)
       VALUES ($1, $2, 'ACTIVE', NOW(), NOW())`,
      [tid, `测试团队-${tid}`]
    )

    // tenant_app.roles
    const roleId = `ROLE-${tid}-OP`
    await client.query(
      `INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name, created_at)
       VALUES ($1, $2, 'case_operator', '操作员', NOW())`,
      [roleId, tid]
    )

    // tenant_app.role_permissions
    await client.query(
      `INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
       VALUES ($1, $2, 'case.view')`,
      [`RP-${tid}-1`, roleId]
    )

    // tenant_app.tenant_users
    const userId = `U-${tid}-001`
    await client.query(
      `INSERT INTO tenant_app.tenant_users
         (id, tenant_id, user_id, display_name, login_name, password_hash, role_code, status, created_at)
       VALUES ($1, $2, $3, '测试用户', $4, '$2a$10$fakehashinvalidplaceholder000000000000000000000', 'case_operator', 'ACTIVE', NOW())`,
      [`TU-${tid}-1`, tid, userId, `test-${tid.toLowerCase()}`]
    )

    // tenant_app.user_roles
    await client.query(
      `INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at)
       VALUES ($1, $2, $3, $4, NOW())`,
      [`UR-${tid}-1`, tid, userId, roleId]
    )

    // tenant_app.cases (core business table)
    const caseId = `CASE-${tid}-001`
    await client.query(
      `INSERT INTO tenant_app.cases
         (id, tenant_id, case_no, case_title, stage_code, case_type, status, owner_user_id, created_at, updated_at)
       VALUES ($1, $2, $3, '测试案件', 'FILING', 'EXECUTION', 'ACTIVE', $4, NOW(), NOW())`,
      [caseId, tid, `NO-${tid}-001`, userId]
    )

    await client.query('COMMIT')
    return { roleId, userId, caseId }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

/** Force-cleanup a test tenant (used in afterEach as safety net) */
async function forceCleanup(tid: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    // Dynamic cleanup — same pattern as production handler
    const { rows: taTables } = await client.query(
      "SELECT DISTINCT table_name FROM information_schema.columns " +
        "WHERE table_schema='tenant_app' AND column_name='tenant_id' " +
        "AND table_name NOT IN ('tenants','roles')"
    )
    for (const r of taTables) {
      if (RETAINED_HISTORY_TABLES.has(`tenant_app.${r.table_name}`)) continue
      await client.query(`DELETE FROM tenant_app.${r.table_name} WHERE tenant_id=$1`, [tid])
    }
    const { rows: fileTableRows } = await client.query(`SELECT to_regclass('tenant_app.files') IS NOT NULL AS ok`)
    if (fileTableRows[0]?.ok) {
      await client.query(
        `UPDATE tenant_app.files
            SET status='VOIDED',
                deleted_at=COALESCE(deleted_at, NOW()),
                deleted_by=COALESCE(deleted_by, 'playwright'),
                delete_reason=COALESCE(delete_reason, 'TEST_FORCE_CLEANUP'),
                updated_at=NOW()
          WHERE tenant_id=$1 AND deleted_at IS NULL`,
        [tid]
      )
    }
    await client.query('DELETE FROM tenant_app.roles WHERE tenant_id=$1', [tid])
    await client.query('DELETE FROM tenant_app.tenants WHERE tenant_id=$1', [tid])

    // platform_app cleanup
    await client.query(
      'DELETE FROM platform_app.support_ticket_updates WHERE ticket_id IN ' +
        '(SELECT ticket_id FROM platform_app.support_tickets WHERE tenant_id=$1)',
      [tid]
    )
    const { rows: paTables } = await client.query(
      "SELECT DISTINCT table_name FROM information_schema.columns " +
        "WHERE table_schema='platform_app' AND column_name='tenant_id' " +
        "AND table_name <> 'tenants'"
    )
    for (const r of paTables) {
      await client.query(`DELETE FROM platform_app.${r.table_name} WHERE tenant_id=$1`, [tid])
    }
    await client.query('DELETE FROM platform_app.tenants WHERE id=$1', [tid])

    await client.query('COMMIT')
  } catch {
    await client.query('ROLLBACK').catch(() => {})
  } finally {
    client.release()
  }
}

/** Count rows for a tenant across all purgeable tenant_id-bearing tables */
async function countAllTenantRows(tid: string): Promise<number> {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    let total = 0

    // tenant_app
    const { rows: taTables } = await client.query(
      "SELECT DISTINCT table_name FROM information_schema.columns " +
        "WHERE table_schema='tenant_app' AND column_name='tenant_id'"
    )
    for (const r of taTables) {
      if (RETAINED_HISTORY_TABLES.has(`tenant_app.${r.table_name}`)) continue
      const { rows } = await client.query(
        `SELECT COUNT(*)::int AS n FROM tenant_app.${r.table_name} WHERE tenant_id=$1`,
        [tid]
      )
      total += rows[0].n
    }

    // platform_app
    const { rows: paTables } = await client.query(
      "SELECT DISTINCT table_name FROM information_schema.columns " +
        "WHERE table_schema='platform_app' AND column_name='tenant_id'"
    )
    for (const r of paTables) {
      const { rows } = await client.query(
        `SELECT COUNT(*)::int AS n FROM platform_app.${r.table_name} WHERE tenant_id=$1`,
        [tid]
      )
      total += rows[0].n
    }

    return total
  } finally {
    client.release()
  }
}

// ── tests ────────────────────────────────────────────────────────────

test.describe('Platform Tenant Delete — Regression', () => {
  let tenantA: string
  let tenantB: string

  test.beforeEach(async () => {
    tenantA = testTenantId()
    tenantB = testTenantId()
  })

  test.afterEach(async () => {
    // Safety net — ensure test tenants never leak
    await forceCleanup(tenantA)
    await forceCleanup(tenantB)
  })

  // ────────────────────────────────────────────────────────────────────
  // 1. Soft delete: status=DELETED, records still exist, users disabled
  // ────────────────────────────────────────────────────────────────────
  test('soft delete sets status=DELETED and disables users, records persist', async ({ request }) => {
    const { userId } = await seedTestTenant(tenantA)

    const resp = await request.delete(`${API_BASE}/api/platform/tenants/${tenantA}`)
    expect(resp.status()).toBe(200)
    const body = await resp.json()
    expect(body.data.status).toBe('DELETED')

    // DB: both tenant tables should still have the record with status=DELETED
    const client = await pool.connect()
    try {
      await client.query("SET LOCAL app.platform_bypass = 'true'")
      const { rows: pa } = await client.query(
        'SELECT status FROM platform_app.tenants WHERE id=$1', [tenantA]
      )
      expect(pa).toHaveLength(1)
      expect(pa[0].status).toBe('DELETED')

      const { rows: ta } = await client.query(
        'SELECT status FROM tenant_app.tenants WHERE tenant_id=$1', [tenantA]
      )
      expect(ta).toHaveLength(1)
      expect(ta[0].status).toBe('DELETED')

      // Users should be disabled
      const { rows: users } = await client.query(
        'SELECT status FROM tenant_app.tenant_users WHERE tenant_id=$1', [tenantA]
      )
      expect(users.length).toBeGreaterThan(0)
      for (const u of users) {
        expect(u.status).toBe('DISABLED')
      }

      // Business data should still exist
      const { rows: cases } = await client.query(
        'SELECT id FROM tenant_app.cases WHERE tenant_id=$1', [tenantA]
      )
      expect(cases.length).toBeGreaterThan(0)
    } finally {
      client.release()
    }
  })

  // ────────────────────────────────────────────────────────────────────
  // 2. Hard delete: all purgeable records removed, no "relation does not exist"
  // ────────────────────────────────────────────────────────────────────
  test('hard delete purges all tenant business records from every purgeable table', async ({ request }) => {
    await seedTestTenant(tenantA)

    // Verify data exists before delete
    const countBefore = await countAllTenantRows(tenantA)
    expect(countBefore).toBeGreaterThan(0)

    const resp = await request.delete(`${API_BASE}/api/platform/tenants/${tenantA}?hard=true`)
    expect(resp.status()).toBe(200)
    const body = await resp.json()
    expect(body.data.status).toBe('PURGED')

    // DB: zero records in any purgeable tenant_id-bearing table
    const countAfter = await countAllTenantRows(tenantA)
    expect(countAfter).toBe(0)

    // Root tenant record should also be gone
    const client = await pool.connect()
    try {
      await client.query("SET LOCAL app.platform_bypass = 'true'")
      const { rows: pa } = await client.query(
        'SELECT 1 FROM platform_app.tenants WHERE id=$1', [tenantA]
      )
      expect(pa).toHaveLength(0)
    } finally {
      client.release()
    }
  })

  // ────────────────────────────────────────────────────────────────────
  // 3. Cross-tenant safety: deleting A must not touch B (§6 绝对隔离)
  // ────────────────────────────────────────────────────────────────────
  test('hard delete of tenant A does not affect tenant B data', async ({ request }) => {
    await seedTestTenant(tenantA)
    await seedTestTenant(tenantB)

    const countB_before = await countAllTenantRows(tenantB)
    expect(countB_before).toBeGreaterThan(0)

    // Hard-delete A
    const resp = await request.delete(`${API_BASE}/api/platform/tenants/${tenantA}?hard=true`)
    expect(resp.status()).toBe(200)

    // A is gone
    const countA = await countAllTenantRows(tenantA)
    expect(countA).toBe(0)

    // B is untouched — row count unchanged
    const countB_after = await countAllTenantRows(tenantB)
    expect(countB_after).toBe(countB_before)

    // Spot-check B's case still exists
    const client = await pool.connect()
    try {
      await client.query("SET LOCAL app.platform_bypass = 'true'")
      const { rows } = await client.query(
        'SELECT id FROM tenant_app.cases WHERE tenant_id=$1', [tenantB]
      )
      expect(rows.length).toBeGreaterThan(0)
    } finally {
      client.release()
    }
  })

  // ────────────────────────────────────────────────────────────────────
  // 4. 404 for non-existent tenant
  // ────────────────────────────────────────────────────────────────────
  test('delete returns 404 for non-existent tenant', async ({ request }) => {
    const resp = await request.delete(`${API_BASE}/api/platform/tenants/T-NONEXIST99?hard=true`)
    expect(resp.status()).toBe(404)
    const body = await resp.json()
    expect(body.code).toBe('NOT_FOUND')
  })

  // ────────────────────────────────────────────────────────────────────
  // 5. Dynamic schema: handler uses information_schema, not a static
  //    table list. Verified by ensuring ALL purgeable tenant_id-bearing
  //    tables are cleaned without explicit mention.
  // ────────────────────────────────────────────────────────────────────
  test('hard delete cleans dynamically-discovered tables (no static list regression)', async ({ request }) => {
    await seedTestTenant(tenantA)

    // Query information_schema to get ALL tables with tenant_id
    const client = await pool.connect()
    let allTables: string[]
    try {
      await client.query("SET LOCAL app.platform_bypass = 'true'")
      const { rows: ta } = await client.query(
        "SELECT DISTINCT table_schema || '.' || table_name AS fqn " +
          "FROM information_schema.columns " +
          "WHERE column_name='tenant_id' AND table_schema IN ('tenant_app','platform_app')"
      )
      allTables = ta
        .map((r: { fqn: string }) => r.fqn)
        .filter((fqn: string) => !RETAINED_HISTORY_TABLES.has(fqn))
    } finally {
      client.release()
    }
    expect(allTables.length).toBeGreaterThan(10)

    // Hard-delete
    const resp = await request.delete(`${API_BASE}/api/platform/tenants/${tenantA}?hard=true`)
    expect(resp.status()).toBe(200)

    // Verify EVERY table is clean (schema drift resilience)
    const client2 = await pool.connect()
    try {
      await client2.query("SET LOCAL app.platform_bypass = 'true'")
      for (const fqn of allTables) {
        const { rows } = await client2.query(
          `SELECT COUNT(*)::int AS n FROM ${fqn} WHERE tenant_id=$1`,
          [tenantA]
        )
        expect(rows[0].n, `Residual rows in ${fqn}`).toBe(0)
      }
    } finally {
      client2.release()
    }
  })

  // ────────────────────────────────────────────────────────────────────
  // 6. Soft delete then hard delete: both operations succeed in sequence
  // ────────────────────────────────────────────────────────────────────
  test('soft delete followed by hard delete both succeed', async ({ request }) => {
    await seedTestTenant(tenantA)

    // Step 1: soft delete
    const r1 = await request.delete(`${API_BASE}/api/platform/tenants/${tenantA}`)
    expect(r1.status()).toBe(200)
    expect((await r1.json()).data.status).toBe('DELETED')

    // Step 2: hard delete on already-soft-deleted tenant
    const r2 = await request.delete(`${API_BASE}/api/platform/tenants/${tenantA}?hard=true`)
    expect(r2.status()).toBe(200)
    expect((await r2.json()).data.status).toBe('PURGED')

    // Verify complete removal
    const count = await countAllTenantRows(tenantA)
    expect(count).toBe(0)
  })

  // ────────────────────────────────────────────────────────────────────
  // 7. Hard=false branch explicitly taken (not accidentally hard)
  // ────────────────────────────────────────────────────────────────────
  test('explicit hard=false triggers soft delete, not hard delete', async ({ request }) => {
    await seedTestTenant(tenantA)

    const resp = await request.delete(`${API_BASE}/api/platform/tenants/${tenantA}?hard=false`)
    expect(resp.status()).toBe(200)
    const body = await resp.json()
    expect(body.data.status).toBe('DELETED')

    // Records should still exist (not purged)
    const count = await countAllTenantRows(tenantA)
    expect(count).toBeGreaterThan(0)
  })
})

// Close pool after all tests
test.afterAll(async () => {
  await pool.end()
})
