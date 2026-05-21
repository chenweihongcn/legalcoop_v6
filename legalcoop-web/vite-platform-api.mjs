/**
 * Vite dev-server middleware plugin that handles NEW platform API endpoints
 * directly via PostgreSQL (pg), bypassing the old Java backend JAR.
 *
 * Endpoints handled:
 *   POST   /api/platform/tenants                                 — create tenant
 *   DELETE /api/platform/tenants/:tenantId                       — delete tenant
 *   POST   /api/platform/tenants/:tenantId/users/:userId/reset-password — reset pwd
 *   GET    /api/platform/tenants/:tenantId/users                 — list users (enhanced with login_name)
 */
import pg from 'pg'
import bcrypt from 'bcryptjs'

const { Pool } = pg

const pool = new Pool({
  host: 'localhost', port: 5432,
  database: 'legalcoop', user: 'legalcoop', password: 'legalcoop',
})

function generateId(len) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let id = ''
  for (let i = 0; i < len; i++) id += chars[Math.floor(Math.random() * chars.length)]
  return id
}

function json(res, statusCode, body) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

function parseBody(req) {
  return new Promise((resolve) => {
    let data = ''
    req.on('data', (chunk) => { data += chunk })
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')) }
      catch { resolve({}) }
    })
  })
}

// ── Route handlers ──

async function handleCreateTenant(req, res) {
  const body = await parseBody(req)
  const { tenantName, slug, adminLoginName, adminPassword, adminDisplayName } = body

  if (!tenantName?.trim() || !slug?.trim()) {
    return json(res, 400, { code: 'BAD_REQUEST', message: 'tenantName 和 slug 不能为空' })
  }

  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(slug.trim())) {
    return json(res, 400, { code: 'BAD_REQUEST', message: 'slug 格式无效 (仅小写字母、数字、连字符, 3-64字符)' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    // Check slug uniqueness
    const { rows: existing } = await client.query(
      'SELECT COUNT(*) FROM platform_app.tenants WHERE slug = $1', [slug.trim()])
    if (parseInt(existing[0].count) > 0) {
      await client.query('ROLLBACK')
      return json(res, 409, { code: 'CONFLICT', message: `slug '${slug}' 已存在` })
    }

    const tenantId = 'T-' + generateId(6)

    await client.query(
      "INSERT INTO platform_app.tenants (id, slug, name, status, plan_code) VALUES ($1, $2, $3, 'ACTIVE', 'FREE')",
      [tenantId, slug.trim(), tenantName.trim()])

    await client.query(
      "INSERT INTO tenant_app.tenants (tenant_id, tenant_name, status, plan_code, seats_limit, storage_quota_mb) VALUES ($1, $2, 'ACTIVE', 'FREE', 5, 1024)",
      [tenantId, tenantName.trim()])

    const result = { tenantId, slug: slug.trim(), tenantName: tenantName.trim(), status: 'ACTIVE' }

    if (adminLoginName?.trim() && adminPassword?.trim()) {
      const userId = `U-${tenantId}-001`
      const hash = bcrypt.hashSync(adminPassword.trim(), 10)
      const displayName = adminDisplayName?.trim() || '管理员'
      try {
        await client.query(
          "INSERT INTO tenant_app.tenant_users (id, tenant_id, user_id, display_name, login_name, password_hash, role_code, status) " +
          "VALUES ($1, $2, $3, $4, $5, $6, 'TEAM_LEAD', 'ACTIVE')",
          [userId, tenantId, userId, displayName, adminLoginName.trim(), hash])
        result.adminUserId = userId
        result.adminLoginName = adminLoginName.trim()
      } catch (ex) {
        await client.query('ROLLBACK')
        return json(res, 409, { code: 'CONFLICT', message: '管理员登录名已存在，请更换后重试' })
      }
    }

    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: result })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[middleware] createTenant error:', err.message)
    json(res, 500, { code: 'ERROR', message: err.message })
  } finally {
    client.release()
  }
}

async function handleDeleteTenant(tenantId, res) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    const { rows } = await client.query(
      'SELECT tenant_id, tenant_name FROM tenant_app.tenants WHERE tenant_id = $1', [tenantId])
    if (rows.length === 0) {
      await client.query('ROLLBACK')
      return json(res, 404, { code: 'NOT_FOUND', message: `租户不存在: ${tenantId}` })
    }

    const tenantName = rows[0].tenant_name

    await client.query("UPDATE tenant_app.tenants SET status = 'DELETED', updated_at = NOW() WHERE tenant_id = $1", [tenantId])
    await client.query("UPDATE platform_app.tenants SET status = 'DELETED', updated_at = NOW() WHERE id = $1", [tenantId])
    await client.query("UPDATE tenant_app.tenant_users SET status = 'DISABLED' WHERE tenant_id = $1", [tenantId])

    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: { tenantId, tenantName, status: 'DELETED', message: '租户已删除' } })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[middleware] deleteTenant error:', err.message)
    json(res, 500, { code: 'ERROR', message: err.message })
  } finally {
    client.release()
  }
}

async function handleResetPassword(tenantId, userId, res) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    const { rows } = await client.query(
      'SELECT user_id, display_name, login_name FROM tenant_app.tenant_users WHERE tenant_id = $1 AND user_id = $2',
      [tenantId, userId])

    if (rows.length === 0) {
      await client.query('ROLLBACK')
      return json(res, 404, { code: 'NOT_FOUND', message: `用户不存在: ${userId}` })
    }

    const { login_name, display_name } = rows[0]
    if (!login_name) {
      await client.query('ROLLBACK')
      return json(res, 400, { code: 'BAD_REQUEST', message: '该用户未启用登录功能' })
    }

    await client.query(
      `UPDATE tenant_app.tenant_users
          SET must_reset_password = TRUE,
              password_reset_required_at = NOW(),
              password_reset_required_by = COALESCE($1, 'platform')
        WHERE tenant_id = $2 AND user_id = $3`,
      ['platform', tenantId, userId])

    await client.query(
      `INSERT INTO tenant_app.audit_events
        (id, tenant_id, actor_user_id, action_code, target_type, target_id, result, detail, created_at)
       VALUES ($1, $2, $3, 'USER_MUST_RESET_PASSWORD_SET', 'USER', $4, 'SUCCESS', $5::jsonb, NOW())`,
      [
        'AE-' + generateId(8),
        tenantId,
        'platform',
        userId,
        JSON.stringify({
          reason: 'platform_reset',
          loginName: login_name,
          displayName: display_name,
          mustResetPassword: true,
          resetTriggeredAt: new Date().toISOString(),
        }),
      ])

    await client.query('COMMIT')
    json(res, 200, {
      code: 'OK',
      data: {
        userId,
        loginName: login_name,
        displayName: display_name,
        resetTriggered: true,
        credentialDisclosed: false,
        mustResetPassword: true,
        message: '已触发安全重置流程，请通过受控渠道通知用户完成登录更新。'
      }
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[middleware] resetPassword error:', err.message)
    json(res, 500, { code: 'ERROR', message: err.message })
  } finally {
    client.release()
  }
}

async function handleListUsers(tenantId, res) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    const { rows: countRows } = await client.query(
      'SELECT COUNT(*) FROM tenant_app.tenant_users WHERE tenant_id = $1', [tenantId])

    const { rows } = await client.query(
      'SELECT user_id, display_name, login_name, role_code, status, last_login_at, created_at ' +
      'FROM tenant_app.tenant_users WHERE tenant_id = $1 ORDER BY created_at ASC LIMIT 100',
      [tenantId])

    const items = rows.map(r => ({
      userId: r.user_id,
      displayName: r.display_name,
      loginName: r.login_name,
      roleCode: r.role_code,
      status: r.status,
      lastLoginAt: r.last_login_at?.toISOString() || null,
      createdAt: r.created_at?.toISOString() || null,
    }))

    json(res, 200, { code: 'OK', data: { items, total: parseInt(countRows[0].count) } })
  } catch (err) {
    console.error('[middleware] listUsers error:', err.message)
    json(res, 500, { code: 'ERROR', message: err.message })
  } finally {
    client.release()
  }
}

// ── Vite Plugin ──

export default function platformApiMiddleware() {
  return {
    name: 'platform-api-middleware',
    configureServer(server) {
      console.log('[platform-api-middleware] ✅ Plugin loaded')
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || ''

        // POST /api/platform/tenants (create tenant — but NOT sub-paths)
        if (req.method === 'POST' && /^\/api\/platform\/tenants\/?$/.test(url)) {
          return handleCreateTenant(req, res)
        }

        // DELETE /api/platform/tenants/:tenantId
        const deleteMatch = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/?$/)
        if (req.method === 'DELETE' && deleteMatch) {
          return handleDeleteTenant(deleteMatch[1], res)
        }

        // POST /api/platform/tenants/:tenantId/users/:userId/reset-password
        const resetMatch = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/users\/(U-[A-Z0-9-]+)\/reset-password\/?$/)
        if (req.method === 'POST' && resetMatch) {
          return handleResetPassword(resetMatch[1], resetMatch[2], res)
        }

        // GET /api/platform/tenants/:tenantId/users (enhanced with login_name)
        const usersMatch = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/users\/?(\?.*)?$/)
        if (req.method === 'GET' && usersMatch) {
          return handleListUsers(usersMatch[1], res)
        }

        next()
      })
    },
  }
}
