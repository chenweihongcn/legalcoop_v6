import fs from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeSSH } from 'node-ssh'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..')
export const API_ROOT = path.resolve(WORKSPACE_ROOT, 'legalcoop-api-node')
export const WEB_ROOT = path.resolve(WORKSPACE_ROOT, 'legalcoop-web')

function requireText(filePath) {
  return existsSync(filePath) ? readFileSync(filePath, 'utf8') : ''
}

export function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return
  const content = requireText(filePath)
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const equalIndex = line.indexOf('=')
    if (equalIndex <= 0) continue
    const key = line.slice(0, equalIndex).trim()
    const value = line.slice(equalIndex + 1).trim().replace(/^(['"])(.*)\1$/, '$2')
    if (!(key in process.env)) process.env[key] = value
  }
}

export function envFirst(names, fallback = '') {
  const list = Array.isArray(names) ? names : [names]
  for (const name of list) {
    const raw = process.env[name]
    if (raw == null) continue
    const value = String(raw).trim()
    if (value) return value
  }
  return fallback
}

export function envNumber(names, fallback) {
  const value = envFirst(names, '')
  if (!value) return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function envBoolean(names, fallback) {
  const value = envFirst(names, '')
  if (!value) return fallback
  const normalized = value.toLowerCase()
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false
  return fallback
}

loadEnvFile(path.join(WORKSPACE_ROOT, '.env'))
loadEnvFile(path.join(API_ROOT, '.env'))
loadEnvFile(path.join(WEB_ROOT, '.env'))

export const REPORT_DIR = path.resolve(WORKSPACE_ROOT, 'temp', 'proceedings-convert-phase1')
export const API_REPORT_FILE = path.join(REPORT_DIR, 'api-report.json')
export const BROWSER_REPORT_FILE = path.join(REPORT_DIR, 'browser-report.json')
export const COMBINED_REPORT_FILE = path.join(REPORT_DIR, 'report.json')
export const SUMMARY_FILE = path.join(REPORT_DIR, 'summary.md')
export const ACCEPTANCE_FILE = path.resolve(WORKSPACE_ROOT, 'reports', 'proceedings-convert-phase1', 'test-phase1-acceptance.md')

export const BASE_URL = envFirst(['TEST_BASE_URL', 'LIVE_BASE_URL'], 'https://test.legalcoop.cn')
export const PLATFORM_USER = envFirst(['TEST_PLATFORM_USER', 'PLATFORM_USER'], 'admin')
export const PLATFORM_PASSWORD = envFirst(['TEST_PLATFORM_PASSWORD', 'PLATFORM_PASSWORD'], 'platform123')
export const TEST_TENANT_SLUG = envFirst(['TEST_TENANT_SLUG', 'TENANT_SLUG'], 'test')
export const CROSS_TENANT_SLUG = envFirst(['TEST_CROSS_TENANT_SLUG', 'CROSS_TENANT_SLUG'], 'liangjian')
export const PLAYWRIGHT_HEADLESS = envBoolean(['TEST_PLAYWRIGHT_HEADLESS', 'PLAYWRIGHT_HEADLESS', 'PROCEEDING_CONVERT_PLAYWRIGHT_HEADLESS'], true)
export const PLAYWRIGHT_SLOW_MO = envNumber(['TEST_PLAYWRIGHT_SLOW_MO', 'PLAYWRIGHT_SLOW_MO', 'PROCEEDING_CONVERT_PLAYWRIGHT_SLOW_MO'], 0)

export const MAIN_CASE_ID = envFirst(['TEST_PROCEEDINGS_MAIN_CASE_ID', 'PROCEEDING_CONVERT_MAIN_CASE_ID'], 'CASE-A3K6J2N6')
export const MAIN_SOURCE_ID = envFirst(['TEST_PROCEEDINGS_MAIN_SOURCE_ID', 'PROCEEDING_CONVERT_MAIN_SOURCE_ID'], '680e1062-e4e9-4abe-852a-8948cacf3de5')
export const ROLE_MATRIX_CASE_ID = envFirst(['TEST_PROCEEDINGS_ROLE_MATRIX_CASE_ID', 'PROCEEDING_CONVERT_ROLE_MATRIX_CASE_ID'], 'CASE-XAZYUYQ5')
export const ROLE_MATRIX_FIXTURE_TITLE = envFirst(['TEST_PROCEEDINGS_FIXTURE_TITLE', 'PROCEEDING_CONVERT_FIXTURE_TITLE'], 'Proceedings Convert Phase1 Fixture')

export const REMOTE_HOST = envFirst(['TEST_GATE_REMOTE_HOST', 'PROCEEDING_CONVERT_REMOTE_HOST'], 'legalcoop.cn')
export const REMOTE_USER = envFirst(['TEST_GATE_REMOTE_USER', 'PROCEEDING_CONVERT_REMOTE_USER'], 'root')
export const REMOTE_API_DIR = envFirst(['TEST_GATE_REMOTE_API_DIR', 'PROCEEDING_CONVERT_REMOTE_API_DIR'], '/opt/legalcoop-test/legalcoop-api-node')
export const REMOTE_DB_CONFIG = {
  host: envFirst(['TEST_GATE_REMOTE_DB_HOST', 'PROCEEDING_CONVERT_REMOTE_DB_HOST'], 'localhost'),
  port: envNumber(['TEST_GATE_REMOTE_DB_PORT', 'PROCEEDING_CONVERT_REMOTE_DB_PORT'], 5432),
  database: envFirst(['TEST_GATE_REMOTE_DB_NAME', 'PROCEEDING_CONVERT_REMOTE_DB_NAME'], 'legalcoop'),
  user: envFirst(['TEST_GATE_REMOTE_DB_USER', 'PROCEEDING_CONVERT_REMOTE_DB_USER'], 'legalcoop'),
  password: envFirst(['TEST_GATE_REMOTE_DB_PASSWORD', 'PROCEEDING_CONVERT_REMOTE_DB_PASSWORD'], 'legalcoop'),
}

export const ACCOUNT_SPECS = [
  { key: 'systemAdminCandidate', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_SYSTEM_ADMIN_LOGIN', 'SYSTEM_ADMIN_LOGIN'], 'admin') },
  { key: 'businessLead', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_BUSINESS_LEAD_LOGIN', 'BUSINESS_LEAD_LOGIN'], 'panxueliang') },
  { key: 'tenantFullView', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_TENANT_FULL_VIEW_LOGIN', 'TENANT_FULL_VIEW_LOGIN'], 'scopefullview') },
  { key: 'leadLawyer', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_LEAD_LOGIN', 'LEAD_LOGIN'], 'zhangchunxi') },
  { key: 'assistant', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_ASSISTANT_LOGIN', 'ASSISTANT_LOGIN'], 'zhaozhangjun') },
  { key: 'sameTenantNonMember', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_NON_MEMBER_LOGIN', 'NON_MEMBER_LOGIN'], 'luxiaoman') },
  { key: 'crossTenantAdmin', tenantSlug: CROSS_TENANT_SLUG, loginName: envFirst(['TEST_GATE_CROSS_TENANT_LOGIN', 'CROSS_TENANT_LOGIN'], 'admin') },
]

export function describeGateEnvironment() {
  return {
    baseUrl: BASE_URL,
    tenantSlug: TEST_TENANT_SLUG,
    crossTenantSlug: CROSS_TENANT_SLUG,
    platformUser: PLATFORM_USER,
    playwright: {
      headless: PLAYWRIGHT_HEADLESS,
      slowMo: PLAYWRIGHT_SLOW_MO,
    },
    samples: {
      mainCaseId: MAIN_CASE_ID,
      mainSourceId: MAIN_SOURCE_ID,
      roleMatrixCaseId: ROLE_MATRIX_CASE_ID,
      roleMatrixFixtureTitle: ROLE_MATRIX_FIXTURE_TITLE,
    },
    remote: {
      host: REMOTE_HOST,
      user: REMOTE_USER,
      apiDir: REMOTE_API_DIR,
      dbHost: REMOTE_DB_CONFIG.host,
      dbPort: REMOTE_DB_CONFIG.port,
      dbName: REMOTE_DB_CONFIG.database,
      dbUser: REMOTE_DB_CONFIG.user,
      sshPasswordSource: envFirst('SSH_PASSWORD', '') ? 'env:SSH_PASSWORD' : (existsSync(path.resolve(WORKSPACE_ROOT, 'askpass.bat')) ? 'askpass.bat' : 'missing'),
    },
    accounts: Object.fromEntries(ACCOUNT_SPECS.map((spec) => [spec.key, {
      tenantSlug: spec.tenantSlug,
      loginName: spec.loginName,
    }])),
  }
}

export function assert(condition, message, extra) {
  if (condition) return
  if (extra !== undefined) {
    throw new Error(`${message}: ${JSON.stringify(extra)}`)
  }
  throw new Error(message)
}

export function parseJsonSafe(value, fallback = null) {
  if (value == null || value === '') return fallback
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

export function extractToken(body) {
  return body?.accessToken || body?.data?.accessToken || body?.token || body?.data?.token || null
}

export function unwrapBody(body) {
  if (!body || typeof body !== 'object') return body
  if (Object.prototype.hasOwnProperty.call(body, 'data')) return body.data
  return body
}

export function extractItems(payload) {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.items)) return payload.items
  if (Array.isArray(payload?.records)) return payload.records
  return []
}

export function errorSummary(resp) {
  return {
    status: resp.status,
    code: resp.data?.code || resp.data?.error?.code || null,
    message: resp.data?.message || resp.data?.error?.message || resp.data?.rawText || null,
  }
}

export function successSummary(resp) {
  return {
    status: resp.status,
    ok: resp.ok,
    createdProceedingId: resp.data?.data?.createdProceedingId || resp.data?.createdProceedingId || null,
    promotedToPrimary: resp.data?.data?.promotedToPrimary ?? resp.data?.promotedToPrimary ?? null,
    warnings: resp.data?.data?.warnings || resp.data?.warnings || [],
  }
}

export async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true })
}

export async function writeJson(filePath, value) {
  await ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

export async function writeText(filePath, value) {
  await ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, value, 'utf8')
}

export async function requestJson(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) }
  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { rawText: text }
  }
  return { ok: response.ok, status: response.status, data, text }
}

export async function requestApi(pathname, options = {}) {
  return requestJson(`${BASE_URL}${pathname}`, options)
}

export async function platformSetup() {
  const login = await requestApi('/api/platform/auth/login', {
    method: 'POST',
    body: { username: PLATFORM_USER, password: PLATFORM_PASSWORD },
  })
  const platformToken = extractToken(login.data)
  assert(platformToken, 'platform token missing', login.data)

  const tenantsResp = await requestApi('/api/platform/tenants?pageNo=1&pageSize=200', {
    headers: { Authorization: `Bearer ${platformToken}` },
  })
  const tenants = extractItems(unwrapBody(tenantsResp.data))
  const tenantBySlug = new Map(tenants.map((item) => [String(item.slug || '').trim(), item]))
  const accounts = {}

  for (const spec of ACCOUNT_SPECS) {
    const tenant = tenantBySlug.get(spec.tenantSlug)
    assert(tenant, 'tenant not found', spec)
    const tenantId = String(tenant.tenantId || tenant.id || '').trim()
    const usersResp = await requestApi(`/api/platform/tenants/${tenantId}/users?pageNo=1&pageSize=200`, {
      headers: { Authorization: `Bearer ${platformToken}` },
    })
    const users = extractItems(unwrapBody(usersResp.data))
    const user = users.find((item) => String(item.loginName || '').trim() === spec.loginName)
    assert(user?.plainPassword, 'plainPassword missing', spec)
    accounts[spec.key] = {
      ...spec,
      tenantId,
      userId: String(user.userId || '').trim(),
      roleCode: String(user.roleCode || '').trim(),
      displayName: String(user.displayName || user.userName || '').trim(),
      password: String(user.plainPassword),
      tenantName: String(tenant.name || tenant.slug || '').trim(),
    }
  }

  return { platformToken, accounts, tenantBySlug }
}

export async function tenantLogin(account) {
  const loginResp = await requestApi('/api/auth/login', {
    method: 'POST',
    body: {
      identifier: account.loginName,
      username: account.loginName,
      password: account.password,
      tenantSlug: account.tenantSlug,
    },
  })
  const token = extractToken(loginResp.data)
  assert(token, 'tenant token missing', { account: account.key, body: loginResp.data })
  return token
}

export async function resolveSmokeContext() {
  const { accounts } = await platformSetup()
  const tokens = {}
  for (const account of Object.values(accounts)) {
    tokens[account.key] = await tenantLogin(account)
  }
  return { accounts, tokens }
}

export async function listCases(token) {
  const resp = await requestApi('/api/tenant/cases?pageNo=1&pageSize=100', {
    headers: { Authorization: `Bearer ${token}` },
  })
  return extractItems(unwrapBody(resp.data))
}

export async function findOtherCaseId(token, excludeCaseId) {
  const items = await listCases(token)
  return items.map((item) => item.id || item.caseId).find((id) => id && id !== excludeCaseId) || null
}

export async function listProceedingsApi(token, caseId) {
  const resp = await requestApi(`/api/tenant/cases/${caseId}/proceedings`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return {
    status: resp.status,
    items: extractItems(unwrapBody(resp.data)),
  }
}

export async function createProceeding(token, caseId, body) {
  return requestApi(`/api/tenant/cases/${caseId}/proceedings`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  })
}

export async function convertProceeding(token, caseId, body) {
  return requestApi(`/api/tenant/cases/${caseId}/proceedings/convert`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  })
}

export async function deleteProceeding(token, caseId, proceedingId) {
  return requestApi(`/api/tenant/cases/${caseId}/proceedings/${proceedingId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
}

export function mapProceedingKind(row) {
  const l1 = String(row?.procedure_category_l1 || row?.procedureCategoryL1 || '').trim().toUpperCase()
  const l2 = String(row?.procedure_category_l2 || row?.procedureCategoryL2 || '').trim().toUpperCase()
  const stageCode = String(row?.stage_code || row?.stageCode || '').trim().toUpperCase()
  const title = `${row?.title || ''} ${row?.proceeding_no || row?.proceedingNo || ''}`

  if (l1.includes('ARBITRATION') || l2.includes('ARBITRATION')) return 'arbitration'
  if (l1.includes('NON_LITIGATION')) return 'nonlit'
  if (l1.includes('LITIGATION') || l2.includes('LITIGATION')) return 'litigation'
  if (/(EXEC|ENFORCEMENT)/.test(l2) || /(EXEC|ENFORCEMENT)/.test(stageCode) || /执行/.test(title)) return 'execution'
  return 'unknown'
}

export function primaryProceeding(rows) {
  return (Array.isArray(rows) ? rows : []).find((item) => item.is_primary === true || item.isPrimary === true) || null
}

export async function resolveSshPassword() {
  const envValue = String(process.env.SSH_PASSWORD || '').trim()
  if (envValue) return envValue
  const askpassFile = process.env.ASKPASS_FILE || path.resolve(WORKSPACE_ROOT, 'askpass.bat')
  if (!existsSync(askpassFile)) return ''
  const raw = await fs.readFile(askpassFile, 'utf8')
  return raw.replace(/^@echo\s*/i, '').trim()
}

export async function createRemoteDb() {
  const password = await resolveSshPassword()
  assert(password, 'SSH_PASSWORD missing and askpass.bat not found')
  const ssh = new NodeSSH()
  await ssh.connect({ host: REMOTE_HOST, username: REMOTE_USER, password })
  let tempCounter = 0

  async function runRemoteJs(js) {
    tempCounter += 1
    const remoteFile = `.copilot-tmp-proceedings-convert-${Date.now()}-${tempCounter}.mjs`
    const command = `cd ${REMOTE_API_DIR} && cat > ${remoteFile} <<'NODE'\n${js}\nNODE\nnode ${remoteFile}; status=$?; rm -f ${remoteFile}; exit $status`
    const result = await ssh.execCommand(command)
    if (result.code !== 0) {
      throw new Error(result.stderr || `remote run failed: ${result.code}`)
    }
    return result.stdout || ''
  }

  async function query(sql, params = []) {
    const js = `import pg from 'pg'\nconst pool = new pg.Pool(${JSON.stringify(REMOTE_DB_CONFIG)})\nconst client = await pool.connect()\ntry {\n  const { rows } = await client.query(${JSON.stringify(sql)}, ${JSON.stringify(params)})\n  console.log(JSON.stringify(rows))\n} finally { client.release(); await pool.end() }\n`
    return JSON.parse(await runRemoteJs(js) || '[]')
  }

  async function restoreCaseBaseline({ tenantId, caseId, baselineRows, updatedBy }) {
    const primaryId = baselineRows.find((row) => row.is_primary)?.id || null
    const baselineIds = baselineRows.map((row) => row.id)
    const js = `import pg from 'pg'\nconst pool = new pg.Pool(${JSON.stringify(REMOTE_DB_CONFIG)})\nconst client = await pool.connect()\nconst tenantId = ${JSON.stringify(tenantId)}\nconst caseId = ${JSON.stringify(caseId)}\nconst baselineIds = ${JSON.stringify(baselineIds)}\nconst primaryId = ${JSON.stringify(primaryId)}\nconst updatedBy = ${JSON.stringify(updatedBy || null)}\ntry {\n  const { rows: existing } = await client.query(\"SELECT id FROM tenant_app.proceedings WHERE tenant_id = $1 AND case_id = $2 ORDER BY created_at ASC\", [tenantId, caseId])\n  const deleteIds = existing.map((row) => String(row.id)).filter((id) => !baselineIds.includes(id))\n  await client.query('BEGIN')\n  if (deleteIds.length) {\n    await client.query(\"DELETE FROM tenant_app.proceeding_node_instances WHERE workflow_instance_id IN (SELECT id FROM tenant_app.proceeding_workflow_instances WHERE proceeding_id = ANY($1) AND tenant_id = $2)\", [deleteIds, tenantId])\n    await client.query(\"DELETE FROM tenant_app.proceeding_workflow_instances WHERE proceeding_id = ANY($1) AND tenant_id = $2\", [deleteIds, tenantId])\n    await client.query(\"DELETE FROM tenant_app.proceedings WHERE id = ANY($1) AND tenant_id = $2 AND case_id = $3\", [deleteIds, tenantId, caseId])\n  }\n  await client.query(\"UPDATE tenant_app.proceedings SET is_primary = false, updated_at = NOW(), updated_by = COALESCE($3, updated_by) WHERE tenant_id = $1 AND case_id = $2\", [tenantId, caseId, updatedBy])\n  if (primaryId) {\n    await client.query(\"UPDATE tenant_app.proceedings SET is_primary = true, updated_at = NOW(), updated_by = COALESCE($3, updated_by) WHERE id = $1 AND tenant_id = $2\", [primaryId, tenantId, updatedBy])\n  }\n  await client.query('COMMIT')\n  const { rows } = await client.query(\"SELECT id, case_id, procedure_category_l1, procedure_category_l2, title, is_primary, source_type, source_record_id, extra_data, created_at FROM tenant_app.proceedings WHERE tenant_id = $1 AND case_id = $2 ORDER BY created_at ASC\", [tenantId, caseId])\n  console.log(JSON.stringify({ deleteIds, rows }))\n} catch (error) {\n  await client.query('ROLLBACK').catch(() => {})\n  throw error\n} finally { client.release(); await pool.end() }\n`
    return JSON.parse(await runRemoteJs(js) || '{}')
  }

  return {
    runRemoteJs,
    query,
    restoreCaseBaseline,
    dispose() {
      ssh.dispose()
    },
  }
}

export async function getCaseProceedingsDb(remoteDb, tenantId, caseId) {
  return remoteDb.query(
    `SELECT id, case_id, procedure_category_l1, procedure_category_l2, title, is_primary, source_type, source_record_id, extra_data, created_at
     FROM tenant_app.proceedings
     WHERE tenant_id = $1 AND case_id = $2
     ORDER BY created_at ASC`,
    [tenantId, caseId],
  )
}

export async function ensureRoleMatrixFixture({ remoteDb, account, token }) {
  const baselineRows = await getCaseProceedingsDb(remoteDb, account.tenantId, ROLE_MATRIX_CASE_ID)
  const currentPrimary = primaryProceeding(baselineRows)
  if (currentPrimary && mapProceedingKind(currentPrimary) === 'nonlit') {
    return {
      baselineRows,
      fixtureCreated: false,
      sourceProceedingId: currentPrimary.id,
      createdProceedingId: null,
    }
  }
  assert(baselineRows.length === 0, 'role-matrix case already has unsupported proceedings baseline', baselineRows)
  const createResp = await createProceeding(token, ROLE_MATRIX_CASE_ID, {
    title: ROLE_MATRIX_FIXTURE_TITLE,
    procedureCategoryL1: 'NON_LITIGATION',
    procedureCategoryL2: 'PAYMENT_ORDER',
    isPrimary: true,
    status: 'ACTIVE',
  })
  const createdProceedingId = createResp.data?.data?.id || createResp.data?.id || null
  assert(createResp.status === 200 || createResp.status === 201, 'failed to create role-matrix fixture', createResp.data)
  assert(createdProceedingId, 'role-matrix fixture proceeding id missing', createResp.data)
  return {
    baselineRows,
    fixtureCreated: true,
    sourceProceedingId: createdProceedingId,
    createdProceedingId,
  }
}

export function countPrimaryIds(rows) {
  return (Array.isArray(rows) ? rows : []).filter((row) => row.is_primary === true || row.isPrimary === true).map((row) => row.id)
}