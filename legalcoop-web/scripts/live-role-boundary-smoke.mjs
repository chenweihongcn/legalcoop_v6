import { chromium } from 'playwright'
import fs from 'fs/promises'
import path from 'path'

function envFirst(names, fallback = '') {
  const list = Array.isArray(names) ? names : [names]
  for (const name of list) {
    const raw = process.env[name]
    if (raw == null) continue
    const value = String(raw).trim()
    if (value) return value
  }
  return fallback
}

function envBoolean(names, fallback) {
  const value = envFirst(names, '')
  if (!value) return fallback
  const normalized = value.toLowerCase()
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false
  return fallback
}

function envNumber(names, fallback) {
  const value = envFirst(names, '')
  if (!value) return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const BASE_URL = envFirst(['TEST_BASE_URL', 'LIVE_BASE_URL'], 'https://test.legalcoop.cn')
const PLATFORM_USER = envFirst(['TEST_PLATFORM_USER', 'PLATFORM_USER'], '')
const PLATFORM_PASSWORD = envFirst(['TEST_PLATFORM_PASSWORD', 'PLATFORM_PASSWORD'], '')
const TEST_TENANT_SLUG = envFirst(['TEST_TENANT_SLUG', 'TENANT_SLUG'], 'test')
const CROSS_TENANT_SLUG = envFirst(['TEST_CROSS_TENANT_SLUG', 'CROSS_TENANT_SLUG'], 'liangjian')
const ROLE_MATRIX_CASE_ID_HINT = envFirst(['TEST_ROLE_MATRIX_CASE_ID', 'ROLE_MATRIX_CASE_ID', 'SAMPLE_CASE_ID'], 'CASE-XAZYUYQ5')
const NON_MEMBER_BOUNDARY_CASE_ID_HINT = envFirst(['TEST_NON_MEMBER_BOUNDARY_CASE_ID', 'NON_MEMBER_BOUNDARY_CASE_ID'], 'CASE-2SDG2VT7')
const PLAYWRIGHT_HEADLESS = envBoolean(['TEST_PLAYWRIGHT_HEADLESS', 'PLAYWRIGHT_HEADLESS'], true)
const PLAYWRIGHT_SLOW_MO = envNumber(['TEST_PLAYWRIGHT_SLOW_MO', 'PLAYWRIGHT_SLOW_MO'], 0)
const OUTPUT_DIR = path.resolve('temp', 'live-role-boundary-smoke')
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'report.json')

const TENANT_SYSTEM_GOVERNANCE_LABELS = new Set([
  '成员治理',
  '客户账号',
  '角色权限',
])

const TEAM_BUSINESS_GOVERNANCE_LABELS = new Set([
  '字典体系',
  'LPR利率',
  '任务审批流',
])

const PLATFORM_SYSTEM_GOVERNANCE_LABELS = new Set([
  '健康概览',
  '租户管理',
  '审计台账',
  '工单工作台',
  '安全管理',
  'LPR利率维护',
  '工作流模板中心',
  '发布与审计中心',
  '字典与分类中心',
  '规则治理与运维',
])

const TENANT_SYSTEM_GOVERNANCE_ROUTE_TARGETS = [
  '/app/users',
  '/app/client-users',
  '/app/roles',
]

const TEAM_BUSINESS_GOVERNANCE_ROUTE_TARGETS = [
  '/app/dict-manage',
  '/app/lpr-manage',
  '/app/workflow-manage',
]

const ROUTES_TO_CHECK = [
  '/app/personal-dashboard',
  '/app/dashboard',
  '/app/cases',
  '/app/users',
  '/app/client-users',
  '/app/roles',
  '/app/dict-manage',
  '/app/lpr-manage',
  '/app/workflow-manage',
]

const PLATFORM_ROUTES_TO_CHECK = [
  '/platform',
  '/platform/tenants',
  '/platform/audit',
  '/platform/tickets',
  '/platform/security',
  '/platform/rate-index',
  '/platform/config/workflows',
  '/platform/config/releases',
  '/platform/config/dicts',
  '/platform/config/rule-ops',
]

const CASE_ENDPOINTS = [
  { key: 'detail', path: (caseId) => `/api/tenant/cases/${caseId}` },
  { key: 'battleCenter', path: (caseId) => `/api/cases/${caseId}/battle-center` },
  { key: 'members', path: (caseId) => `/api/tenant/cases/${caseId}/members` },
  { key: 'documents', path: (caseId) => `/api/tenant/cases/${caseId}/documents` },
  { key: 'evidences', path: (caseId) => `/api/tenant/cases/${caseId}/evidences` },
  { key: 'clues', path: (caseId) => `/api/tenant/cases/${caseId}/clues` },
  { key: 'assets', path: (caseId) => `/api/tenant/cases/${caseId}/assets` },
  { key: 'fundSummary', path: (caseId) => `/api/tenant/cases/${caseId}/funds/summary` },
  { key: 'fundTransactions', path: (caseId) => `/api/tenant/cases/${caseId}/fund-transactions` },
  { key: 'claimItems', path: (caseId) => `/api/tenant/cases/${caseId}/claim-items` },
  { key: 'delayRule', path: (caseId) => `/api/tenant/cases/${caseId}/delay-interest/rule` },
  { key: 'interestRuleSets', path: (caseId) => `/api/tenant/cases/${caseId}/interest-rule-sets` },
  { key: 'interestEvents', path: (caseId) => `/api/tenant/cases/${caseId}/interest-events` },
  { key: 'tasks', path: (caseId) => `/api/tenant/cases/${caseId}/tasks` },
  { key: 'collaborationNotes', path: (caseId) => `/api/tenant/cases/${caseId}/collaboration-notes` },
  { key: 'courtContacts', path: (caseId) => `/api/tenant/cases/${caseId}/court-contacts` },
]

const ACCOUNT_SPECS = [
  { key: 'systemAdminCandidate', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_SYSTEM_ADMIN_LOGIN', 'SYSTEM_ADMIN_LOGIN'], 'admin'), ui: true },
  { key: 'businessLead', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_BUSINESS_LEAD_LOGIN', 'BUSINESS_LEAD_LOGIN'], 'panxueliang'), ui: true },
  { key: 'tenantFullView', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_TENANT_FULL_VIEW_LOGIN', 'TENANT_FULL_VIEW_LOGIN'], 'scopefullview'), ui: true },
  { key: 'leadLawyer', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_LEAD_LOGIN', 'LEAD_LOGIN'], 'zhangchunxi'), ui: true },
  { key: 'assistant', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_ASSISTANT_LOGIN', 'ASSISTANT_LOGIN'], 'zhaozhangjun'), ui: true },
  { key: 'sameTenantNonMember', tenantSlug: TEST_TENANT_SLUG, loginName: envFirst(['TEST_GATE_NON_MEMBER_LOGIN', 'NON_MEMBER_LOGIN'], 'luxiaoman'), ui: true },
  { key: 'crossTenantAdmin', tenantSlug: CROSS_TENANT_SLUG, loginName: envFirst(['TEST_GATE_CROSS_TENANT_LOGIN', 'CROSS_TENANT_LOGIN'], 'admin'), ui: false },
]

const CASE_SCOPE_LABELS = {
  mine: '我的案件',
  team: '团队案件',
  tenant: '所有案件',
}

const CASE_VIEW_TABS = [
  { label: '全部', view: 'all' },
  { label: '审判', view: 'trial' },
  { label: '仲裁', view: 'arbitration' },
  { label: '非诉', view: 'nonlitigation' },
  { label: '执行', view: 'execution' },
  { label: '终本', view: 'terminated' },
  { label: '归档', view: 'archived' },
]

const REQUIRED_CANONICAL_MINE_CASE_BUCKETS = [
  '我的全部案件',
  '我主管的案件',
  '我主办的案件',
  '我协办的案件',
]

function requireEnv(name, value) {
  if (!value) throw new Error(`missing env ${name}`)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function logStep(message) {
  console.error(`[smoke] ${message}`)
}

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4 || 4)) % 4)
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'))
  } catch {
    return null
  }
}

function unwrapBody(body) {
  if (!body || typeof body !== 'object') return body
  if (Object.prototype.hasOwnProperty.call(body, 'data')) return body.data
  return body
}

function extractToken(body) {
  return body?.accessToken || body?.data?.accessToken || body?.data?.token || body?.token || null
}

function extractItems(payload) {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.items)) return payload.items
  if (Array.isArray(payload?.records)) return payload.records
  return []
}

function extractTotal(payload) {
  if (typeof payload?.total === 'number') return payload.total
  if (typeof payload?.count === 'number') return payload.count
  return extractItems(payload).length
}

function normalizeError(body) {
  return {
    code: body?.code || body?.error?.code || null,
    message: body?.message || body?.error?.message || body?.rawText || null,
  }
}

function normalizeRoleCode(value) {
  return String(value || '').trim().toUpperCase()
}

function memberIdentity(item) {
  return {
    userId: item?.userId || item?.memberUserId || item?.id || null,
    loginName: item?.loginName || item?.username || null,
    roleCode: item?.roleCode || item?.memberRoleCode || item?.role || null,
    raw: item,
  }
}

function extractMenuLabels(navItems, labelSet) {
  return navItems.filter((label) => labelSet.has(label))
}

function hasExpectedFilterRoles(roleOptions) {
  const codes = new Set((Array.isArray(roleOptions) ? roleOptions : [])
    .map((item) => String(item?.code || '').trim().toLowerCase())
    .filter(Boolean))
  return ['owner', 'lead', 'member'].every((code) => codes.has(code))
}

function hasExpectedCanonicalMineRoleBuckets(roleBuckets) {
  const labels = new Set((Array.isArray(roleBuckets) ? roleBuckets : [])
    .map((item) => String(item || '').trim())
    .filter(Boolean))
  return REQUIRED_CANONICAL_MINE_CASE_BUCKETS.every((label) => labels.has(label))
}

function toFinalPath(rawUrl) {
  try {
    const url = new URL(rawUrl, BASE_URL)
    return `${url.pathname}${url.search}`
  } catch {
    return String(rawUrl || '')
  }
}

function parseScopeView(finalPath) {
  try {
    const url = new URL(finalPath, BASE_URL)
    return {
      scope: String(url.searchParams.get('scope') || '').trim().toLowerCase(),
      view: String(url.searchParams.get('view') || '').trim().toLowerCase(),
    }
  } catch {
    return { scope: '', view: '' }
  }
}

function normalizeTrackedRequests(requests) {
  return (Array.isArray(requests) ? requests : []).map((item) => {
    const url = new URL(item.url)
    return {
      method: item.method,
      pathname: url.pathname,
      finalPath: `${url.pathname}${url.search}`,
      params: Object.fromEntries(url.searchParams.entries()),
    }
  })
}

function latestTrackedRequest(requests, predicate) {
  const normalized = normalizeTrackedRequests(requests)
  for (let index = normalized.length - 1; index >= 0; index -= 1) {
    if (predicate(normalized[index])) return normalized[index]
  }
  return null
}

function latestCaseListRequest(requests) {
  return latestTrackedRequest(requests, (item) => item.pathname === '/api/tenant/cases' || item.pathname === '/api/tenant/cases/my')
}

function latestCaseExportRequest(requests) {
  return latestTrackedRequest(requests, (item) => item.pathname === '/api/tenant/cases/export/liangjian.xlsx')
}

async function readTextList(page, selector) {
  return (await page.locator(selector).allInnerTexts().catch(() => []))
    .map((item) => item.trim())
    .filter(Boolean)
}

async function readHeadline(page) {
  return (await readTextList(page, 'h1'))[0] || null
}

async function readBanners(page) {
  return readTextList(page, '.err-banner, .error-banner, .pd-error, .empty-state, [class*="error"], .el-alert__content')
}

async function waitUiSettled(page) {
  await page.waitForLoadState('domcontentloaded').catch(() => {})
  await sleep(900)
}

async function gotoReportPath(page, finalPath) {
  const targetUrl = new URL(finalPath, BASE_URL).toString()
  try {
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 60000 })
  } catch (error) {
    if (!String(error?.message || '').includes('ERR_NAME_NOT_RESOLVED')) throw error
    await sleep(1200)
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 60000 })
  }
}

async function collectCaseListUiState(page, trackedRequests, startIndex = 0) {
  const finalPath = toFinalPath(page.url())
  const requests = trackedRequests.slice(startIndex)
  return {
    finalPath,
    scopeView: parseScopeView(finalPath),
    headline: await readHeadline(page),
    roleBuckets: await readTextList(page, '.role-bucket__label'),
    lensTabs: await readTextList(page, '.lens-tab__label'),
    rowCount: await page.locator('.case-row').count().catch(() => 0),
    listRequest: latestCaseListRequest(requests),
  }
}

async function collectScopeInteractionDetails(page, trackedRequests) {
  const baseState = await collectCaseListUiState(page, trackedRequests, trackedRequests.length)
  const viewTabs = {}

  for (const tab of CASE_VIEW_TABS) {
    const tabLocator = page.locator('.lens-tabs .lens-tab', { hasText: tab.label }).first()
    if ((await tabLocator.count().catch(() => 0)) < 1) {
      viewTabs[tab.view] = { label: tab.label, available: false }
      continue
    }
    const startIndex = trackedRequests.length
    await tabLocator.click()
    await waitUiSettled(page)
    const tabState = await collectCaseListUiState(page, trackedRequests, startIndex)
    viewTabs[tab.view] = {
      label: tab.label,
      available: true,
      finalPath: tabState.finalPath,
      rowCount: tabState.rowCount,
      listRequest: tabState.listRequest,
      scopePreserved: tabState.scopeView.scope === baseState.scopeView.scope,
      viewMatched: tabState.scopeView.view === tab.view,
    }
  }

  const preferredRoundTripView = ['trial', 'execution', 'terminated', 'archived', 'all']
    .find((key) => viewTabs[key]?.available && Number(viewTabs[key]?.rowCount || 0) > 0)
  const roundTripPath = preferredRoundTripView
    ? viewTabs[preferredRoundTripView].finalPath
    : baseState.finalPath

  await gotoReportPath(page, roundTripPath)
  await waitUiSettled(page)

  const refreshBefore = toFinalPath(page.url())
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 })
  await waitUiSettled(page)
  const refreshAfter = toFinalPath(page.url())

  const pagination = {
    available: false,
    enabled: false,
    finalPath: refreshAfter,
    listRequest: null,
    scopePreserved: true,
    viewPreserved: true,
  }
  const pagerButtons = page.locator('.pager button')
  if ((await pagerButtons.count().catch(() => 0)) >= 2) {
    pagination.available = true
    const nextButton = pagerButtons.nth(1)
    pagination.enabled = !(await nextButton.isDisabled().catch(() => true))
    if (pagination.enabled) {
      const startIndex = trackedRequests.length
      await nextButton.click()
      await waitUiSettled(page)
      const state = await collectCaseListUiState(page, trackedRequests, startIndex)
      pagination.finalPath = state.finalPath
      pagination.listRequest = state.listRequest
      pagination.scopePreserved = state.scopeView.scope === parseScopeView(refreshBefore).scope
      pagination.viewPreserved = state.scopeView.view === parseScopeView(refreshBefore).view
    }
  }

  let detailRoundTrip = {
    available: false,
    before: toFinalPath(page.url()),
    detailPath: null,
    backPath: null,
    preserved: false,
  }
  if ((await page.locator('.case-row').count().catch(() => 0)) > 0) {
    const before = toFinalPath(page.url())
    await page.locator('.case-row').first().click()
    await page.waitForURL((url) => url.pathname.includes('/app/cases/') && url.pathname.includes('/detail'), { timeout: 60000 }).catch(() => {})
    await waitUiSettled(page)
    const detailPath = toFinalPath(page.url())
    const breadcrumb = page.locator('.breadcrumb-link').first()
    let backPath = null
    if ((await breadcrumb.count().catch(() => 0)) > 0) {
      await breadcrumb.click()
      await page.waitForURL((url) => url.pathname === '/app/cases', { timeout: 60000 }).catch(() => {})
      await waitUiSettled(page)
      backPath = toFinalPath(page.url())
    }
    detailRoundTrip = {
      available: true,
      before,
      detailPath,
      backPath,
      preserved: backPath === before,
    }
  }

  await gotoReportPath(page, roundTripPath)
  await waitUiSettled(page)

  let exportProbe = {
    visible: false,
    enabled: false,
    request: null,
    filename: null,
  }
  const exportButton = page.getByRole('button', { name: /导出筛选结果|导出中/ }).first()
  if ((await exportButton.count().catch(() => 0)) > 0) {
    exportProbe.visible = true
    exportProbe.enabled = !(await exportButton.isDisabled().catch(() => true))
    if (exportProbe.enabled) {
      const startIndex = trackedRequests.length
      const downloadPromise = page.waitForEvent('download', { timeout: 30000 }).catch(() => null)
      await exportButton.click()
      const download = await downloadPromise
      await waitUiSettled(page)
      exportProbe.request = latestCaseExportRequest(trackedRequests.slice(startIndex))
      exportProbe.filename = download ? download.suggestedFilename() : null
    }
  }

  return {
    baseState,
    viewTabs,
    refresh: {
      before: refreshBefore,
      after: refreshAfter,
      preserved: refreshBefore === refreshAfter,
    },
    pagination,
    detailRoundTrip,
    exportProbe,
  }
}

async function summarizeScopedList(response) {
  if (!response.ok) {
    return {
      status: response.status,
      ok: false,
      ...normalizeError(response.data),
    }
  }
  return {
    status: response.status,
    ok: true,
    ...summarizePage(unwrapBody(response.data)),
  }
}

function summarizeRouteReachability(routes, routeTargets) {
  return Object.fromEntries(routeTargets.map((target) => {
    const matchedRoute = routes.find((route) => route.target === target)
    const finalPath = matchedRoute?.finalPath || ''
    return [target, finalPath === target || finalPath.startsWith(`${target}?`)]
  }))
}

async function requestJson(url, options = {}) {
  const timeoutMs = options.timeoutMs || 60000
  const method = options.method || 'GET'
  const headers = {
    Accept: 'application/json, text/plain, */*',
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...(options.headers || {}),
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(url, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      })
      const text = await response.text()
      let data = null
      try {
        data = text ? JSON.parse(text) : null
      } catch {
        data = { rawText: text }
      }
      return {
        ok: response.ok,
        status: response.status,
        data,
        headers: Object.fromEntries(response.headers.entries()),
      }
    } catch (error) {
      if (attempt === 1) {
        return {
          ok: false,
          status: 0,
          data: {
            code: 'FETCH_FAILED',
            message: `${method} ${url} failed: ${error?.message || String(error)}`,
          },
          headers: {},
        }
      }
    } finally {
      clearTimeout(timer)
    }
  }
}

async function platformLogin() {
  const response = await requestJson(`${BASE_URL}/api/platform/auth/login`, {
    method: 'POST',
    body: { username: PLATFORM_USER, password: PLATFORM_PASSWORD },
  })
  const token = extractToken(response.data)
  if (!token) {
    const err = normalizeError(response.data)
    throw new Error(`platform login failed: ${response.status} ${err.code || ''} ${err.message || ''}`.trim())
  }
  return { token, response }
}

async function fetchTenantList(platformToken) {
  const response = await requestJson(`${BASE_URL}/api/platform/tenants?pageNo=1&pageSize=100`, {
    token: platformToken,
  })
  const payload = unwrapBody(response.data)
  const tenants = extractItems(payload)
  return { response, tenants }
}

async function fetchTenantUsers(platformToken, tenantId) {
  const response = await requestJson(`${BASE_URL}/api/platform/tenants/${tenantId}/users?pageNo=1&pageSize=100`, {
    token: platformToken,
  })
  const payload = unwrapBody(response.data)
  const users = extractItems(payload)
  return { response, users }
}

async function tenantLogin(account) {
  const response = await requestJson(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    body: {
      identifier: account.loginName,
      username: account.loginName,
      password: account.password,
      tenantSlug: account.tenantSlug,
    },
  })
  const token = extractToken(response.data)
  if (!token) {
    const err = normalizeError(response.data)
    throw new Error(`tenant login failed for ${account.key}: ${response.status} ${err.code || ''} ${err.message || ''}`.trim())
  }
  return { token, claims: decodeJwt(token), response }
}

async function getCaseMembers(token, caseId) {
  const response = await requestJson(`${BASE_URL}/api/tenant/cases/${caseId}/members`, { token })
  return { response, members: extractItems(unwrapBody(response.data)).map(memberIdentity) }
}

async function resolveSampleCases(accounts, loginResults) {
  const preferredToken = loginResults.businessLead?.token || loginResults.systemAdminCandidate?.token
  if (!preferredToken) throw new Error('cannot resolve sample case without member token')

  const hintCheck = await getCaseMembers(preferredToken, ROLE_MATRIX_CASE_ID_HINT)
  let roleMatrixCase = null
  if (hintCheck.response.ok && isRoleMatrixCase(hintCheck.members, accounts)) {
    roleMatrixCase = { caseId: ROLE_MATRIX_CASE_ID_HINT, members: hintCheck.members, source: 'hint' }
  }

  const boundaryHintCheck = await getCaseMembers(preferredToken, NON_MEMBER_BOUNDARY_CASE_ID_HINT)
  let nonMemberBoundaryCase = null
  if (boundaryHintCheck.response.ok && isNonMemberBoundaryCase(boundaryHintCheck.members, accounts)) {
    nonMemberBoundaryCase = { caseId: NON_MEMBER_BOUNDARY_CASE_ID_HINT, members: boundaryHintCheck.members, source: 'hint' }
  }

  if (roleMatrixCase && nonMemberBoundaryCase) {
    return { roleMatrixCase, nonMemberBoundaryCase }
  }

  const caseListResponse = await requestJson(`${BASE_URL}/api/tenant/cases?pageNo=1&pageSize=120`, {
    token: preferredToken,
  })
  const caseList = extractItems(unwrapBody(caseListResponse.data))

  for (const item of caseList) {
    const caseId = item?.id || item?.caseId
    if (!caseId) continue
    const memberCheck = await getCaseMembers(preferredToken, caseId)
    if (!memberCheck.response.ok) continue
    if (!roleMatrixCase && isRoleMatrixCase(memberCheck.members, accounts)) {
      roleMatrixCase = { caseId, members: memberCheck.members, source: 'search' }
    }
    if (!nonMemberBoundaryCase && isNonMemberBoundaryCase(memberCheck.members, accounts)) {
      nonMemberBoundaryCase = { caseId, members: memberCheck.members, source: 'search' }
    }
    if (roleMatrixCase && nonMemberBoundaryCase) {
      return { roleMatrixCase, nonMemberBoundaryCase }
    }
  }

  if (!roleMatrixCase) {
    throw new Error('failed to find a role-matrix sample case')
  }
  if (!nonMemberBoundaryCase) {
    throw new Error('failed to find a non-member boundary sample case')
  }
  return { roleMatrixCase, nonMemberBoundaryCase }
}

function isRoleMatrixCase(members, accounts) {
  const idSet = new Set(members.map((item) => String(item.userId || '')))
  const roleByUser = new Map(members.map((item) => [String(item.userId || ''), normalizeRoleCode(item.roleCode)]))
  return (
    idSet.has(accounts.businessLead.userId) &&
    idSet.has(accounts.leadLawyer.userId) &&
    idSet.has(accounts.assistant.userId) &&
    !idSet.has(accounts.sameTenantNonMember.userId) &&
    /MANAGER/.test(roleByUser.get(accounts.businessLead.userId) || '') &&
    /LEAD/.test(roleByUser.get(accounts.leadLawyer.userId) || '') &&
    /ASSISTANT|MEMBER/.test(roleByUser.get(accounts.assistant.userId) || '')
  )
}

function isNonMemberBoundaryCase(members, accounts) {
  const loginSet = new Set(members.map((item) => String(item.loginName || '')))
  const idSet = new Set(members.map((item) => String(item.userId || '')))
  return (
    !idSet.has(accounts.systemAdminCandidate.userId) &&
    !idSet.has(accounts.sameTenantNonMember.userId) &&
    !loginSet.has(accounts.systemAdminCandidate.loginName) &&
    !loginSet.has(accounts.sameTenantNonMember.loginName) &&
    (idSet.has(accounts.businessLead.userId) || idSet.has(accounts.leadLawyer.userId) || idSet.has(accounts.assistant.userId))
  )
}

async function fetchJsonPath(pathname, token) {
  return requestJson(`${BASE_URL}${pathname}`, { token })
}

async function fetchPermissions(account, token) {
  const tenantId = account.tokenClaims?.tenant_id || account.tenantId
  const userId = account.tokenClaims?.user_id || account.userId
  const response = await requestJson(`${BASE_URL}/api/tenant/me/permissions?tenantId=${encodeURIComponent(tenantId)}&userId=${encodeURIComponent(userId)}`, {
    token,
  })
  const payload = unwrapBody(response.data)
  const permissions = Array.isArray(payload?.permissions)
    ? payload.permissions
    : Array.isArray(payload)
      ? payload
      : []
  return { response, permissions }
}

function summarizePage(payload) {
  const items = extractItems(payload)
  return {
    total: extractTotal(payload),
    itemCount: items.length,
    ids: items.map((item) => item?.id || item?.caseId || null).filter(Boolean),
    fields: items[0] ? Object.keys(items[0]).sort() : [],
  }
}

function intersection(left, right) {
  const rightSet = new Set(right)
  return left.filter((item) => rightSet.has(item))
}

function resolveCaseTargetForAccount(accountKey, sampleCases) {
  if (accountKey === 'systemAdminCandidate' || accountKey === 'tenantFullView' || accountKey === 'sameTenantNonMember' || accountKey === 'crossTenantAdmin') {
    return sampleCases.nonMemberBoundaryCase.caseId
  }
  return sampleCases.roleMatrixCase.caseId
}

async function runApiSmoke(account, token, sampleCases) {
  const sampleCaseId = resolveCaseTargetForAccount(account.key, sampleCases)
  logStep(`${account.key}: api smoke on ${sampleCaseId}`)
  const permissionsResult = await fetchPermissions(account, token)
  const filterOptionsResponse = await fetchJsonPath('/api/tenant/cases/filter-options', token)
  const allCasesResponse = await fetchJsonPath('/api/tenant/cases?pageNo=1&pageSize=100', token)
  const scopeMineResponse = await fetchJsonPath('/api/tenant/cases?pageNo=1&pageSize=20&scope=mine&view=all', token)
  const scopeTeamResponse = await fetchJsonPath('/api/tenant/cases?pageNo=1&pageSize=20&scope=team&view=all', token)
  const scopeTenantResponse = await fetchJsonPath('/api/tenant/cases?pageNo=1&pageSize=20&scope=tenant&view=all', token)
  const myAllResponse = await fetchJsonPath('/api/tenant/cases/my?pageNo=1&pageSize=100', token)
  const myOwnerResponse = await fetchJsonPath('/api/tenant/cases/my?pageNo=1&pageSize=100&myRole=owner', token)
  const myLeadResponse = await fetchJsonPath('/api/tenant/cases/my?pageNo=1&pageSize=100&myRole=lead', token)
  const myMemberResponse = await fetchJsonPath('/api/tenant/cases/my?pageNo=1&pageSize=100&myRole=member', token)

  const filterOptions = unwrapBody(filterOptionsResponse.data)
  const pageAll = summarizePage(unwrapBody(allCasesResponse.data))
  const pageMyAll = summarizePage(unwrapBody(myAllResponse.data))
  const pageOwner = summarizePage(unwrapBody(myOwnerResponse.data))
  const pageLead = summarizePage(unwrapBody(myLeadResponse.data))
  const pageMember = summarizePage(unwrapBody(myMemberResponse.data))

  const caseEndpoints = {}
  for (const endpoint of CASE_ENDPOINTS) {
    const response = await fetchJsonPath(endpoint.path(sampleCaseId), token)
    caseEndpoints[endpoint.key] = {
      status: response.status,
      ok: response.ok,
      ...normalizeError(response.data),
    }
  }

  return {
    caseTargetId: sampleCaseId,
    tokenClaims: decodeJwt(token),
    permissions: permissionsResult.permissions,
    filterOptions: {
      status: filterOptionsResponse.status,
      keys: filterOptions && typeof filterOptions === 'object' ? Object.keys(filterOptions).sort() : [],
      roles: Array.isArray(filterOptions?.roles) ? filterOptions.roles : [],
    },
    listAllCases: {
      status: allCasesResponse.status,
      ...pageAll,
    },
    scopedLists: {
      mine: await summarizeScopedList(scopeMineResponse),
      team: await summarizeScopedList(scopeTeamResponse),
      tenant: await summarizeScopedList(scopeTenantResponse),
    },
    myCases: {
      all: { status: myAllResponse.status, ...pageMyAll },
      owner: { status: myOwnerResponse.status, ...pageOwner },
      lead: { status: myLeadResponse.status, ...pageLead },
      member: { status: myMemberResponse.status, ...pageMember },
      overlaps: {
        ownerLead: intersection(pageOwner.ids, pageLead.ids),
        ownerMember: intersection(pageOwner.ids, pageMember.ids),
        leadMember: intersection(pageLead.ids, pageMember.ids),
      },
      sampleCasePresence: {
        all: pageMyAll.ids.includes(sampleCaseId),
        owner: pageOwner.ids.includes(sampleCaseId),
        lead: pageLead.ids.includes(sampleCaseId),
        member: pageMember.ids.includes(sampleCaseId),
      },
    },
    caseEndpoints,
  }
}

async function collectUiSmoke(account, sampleCases) {
  const sampleCaseId = resolveCaseTargetForAccount(account.key, sampleCases)
  logStep(`${account.key}: ui login start`)
  const browser = await chromium.launch({ headless: PLAYWRIGHT_HEADLESS, slowMo: PLAYWRIGHT_SLOW_MO })
  const context = await browser.newContext({
    baseURL: BASE_URL,
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 920 },
  })
  const page = await context.newPage()
  const trackedRequests = []
  page.on('request', (request) => {
    try {
      const pathname = new URL(request.url()).pathname
      if (!['/api/tenant/cases', '/api/tenant/cases/my', '/api/tenant/cases/export/liangjian.xlsx'].includes(pathname)) return
      trackedRequests.push({
        method: request.method(),
        url: request.url(),
      })
    } catch {
      // ignore malformed request urls
    }
  })
  try {
    await page.goto(`/t/${account.tenantSlug}/login`, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.locator('input[placeholder="请输入用户名 / 手机号 / 邮箱"]').fill(account.loginName)
    await page.locator('input[placeholder="请输入密码"]').fill(account.password)
    await page.locator('.btn-login').click()
    await page.waitForURL((url) => url.pathname.startsWith('/app/'), { timeout: 60000 })
    await page.locator('.team-sidebar').waitFor({ state: 'visible', timeout: 30000 })
    await sleep(800)

    const navItems = (await page.locator('.team-sidebar .nav-label').allInnerTexts()).map((item) => item.trim()).filter(Boolean)
    const navLinks = await page.locator('.team-sidebar .nav-item').evaluateAll((nodes) => nodes.map((node) => ({
      label: node.querySelector('.nav-label')?.textContent?.trim() || '',
      href: node.getAttribute('href') || '',
    })).filter((item) => item.label))
    const roleLabel = (await page.locator('.user-trigger-role').allInnerTexts().catch(() => [])).join(' | ').trim() || null
    const tenantSystemGovernanceMenus = extractMenuLabels(navItems, TENANT_SYSTEM_GOVERNANCE_LABELS)
    const teamBusinessGovernanceMenus = extractMenuLabels(navItems, TEAM_BUSINESS_GOVERNANCE_LABELS)
    const platformSystemGovernanceMenus = extractMenuLabels(navItems, PLATFORM_SYSTEM_GOVERNANCE_LABELS)
    const caseDetailTarget = `/app/cases/${sampleCaseId}/detail?tab=overview`
    logStep(`${account.key}: ui route checks on ${sampleCaseId}`)

    const routes = []
    for (const routePath of [...ROUTES_TO_CHECK, caseDetailTarget]) {
      await page.goto(routePath, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await sleep(900)
      const url = new URL(page.url())
      const headline = (await page.locator('h1').allInnerTexts().catch(() => [])).map((item) => item.trim()).filter(Boolean)[0] || null
      const banners = (await page.locator('.err-banner, .error-banner, .pd-error, .empty-state, [class*="error"], .el-alert__content').allInnerTexts().catch(() => []))
        .map((item) => item.trim())
        .filter(Boolean)
      routes.push({
        target: routePath,
        finalPath: `${url.pathname}${url.search}`,
        headline,
        banners,
      })
    }

  const tenantSystemGovernanceRoutes = summarizeRouteReachability(routes, TENANT_SYSTEM_GOVERNANCE_ROUTE_TARGETS)
  const teamBusinessGovernanceRoutes = summarizeRouteReachability(routes, TEAM_BUSINESS_GOVERNANCE_ROUTE_TARGETS)

    await page.goto('/app/my-cases', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await waitUiSettled(page)
    const legacyMyCasesFinalPath = toFinalPath(page.url())
    const legacyMyCasesRedirect = {
      target: '/app/my-cases',
      finalPath: legacyMyCasesFinalPath,
      redirectedToCanonical: legacyMyCasesFinalPath.startsWith('/app/cases?'),
      scopeView: parseScopeView(legacyMyCasesFinalPath),
    }

    const caseListScopes = {}
    for (const [scope, label] of Object.entries(CASE_SCOPE_LABELS)) {
      const navLink = navLinks.find((item) => item.label === label) || null
      let navClick = null
      if (navLink) {
        const startIndex = trackedRequests.length
        await page.locator('.team-sidebar .nav-item', { hasText: label }).first().click()
        await waitUiSettled(page)
        navClick = {
          label,
          href: navLink.href,
          ...(await collectCaseListUiState(page, trackedRequests, startIndex)),
        }
      }

      const startIndex = trackedRequests.length
      await page.goto(`/app/cases?scope=${scope}&view=all`, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await waitUiSettled(page)
      const directAccess = await collectCaseListUiState(page, trackedRequests, startIndex)
      const scopeGranted = directAccess.scopeView.scope === scope

      caseListScopes[scope] = {
        label,
        navVisible: !!navLink,
        navLink,
        navClick,
        directAccess,
        scopeGranted,
        interactions: scopeGranted ? await collectScopeInteractionDetails(page, trackedRequests) : null,
      }
    }

    return {
      navItems,
      navLinks,
      roleLabel,
      tenantSystemGovernanceMenus,
      teamBusinessGovernanceMenus,
      platformSystemGovernanceMenus,
      tenantSystemGovernanceMenuVisible: tenantSystemGovernanceMenus.length > 0,
      teamBusinessGovernanceMenuVisible: teamBusinessGovernanceMenus.length > 0,
      platformSystemGovernanceMenuVisible: platformSystemGovernanceMenus.length > 0,
      routes,
      tenantSystemGovernanceRoutes,
      teamBusinessGovernanceRoutes,
      legacyMyCasesRedirect,
      caseListScopes,
    }
  } finally {
    await context.close()
    await browser.close()
  }
}

async function collectPlatformUiSmoke() {
  logStep('platform admin: ui login start')
  const browser = await chromium.launch({ headless: PLAYWRIGHT_HEADLESS, slowMo: PLAYWRIGHT_SLOW_MO })
  const context = await browser.newContext({
    baseURL: BASE_URL,
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 920 },
  })
  const page = await context.newPage()
  try {
    await page.goto('/platform/login', { waitUntil: 'domcontentloaded', timeout: 60000 })
    logStep('platform admin: ui login page ready')
    await page.locator('input[placeholder="请输入 用户名.slug；平台管理员请输入管理员账号"]').fill(PLATFORM_USER)
    await page.locator('input[placeholder="请输入密码"]').fill(PLATFORM_PASSWORD)
    await page.locator('.btn-login').click()
    await page.waitForURL((url) => url.pathname.startsWith('/platform'), { timeout: 60000 })
    await page.locator('.platform-sidebar').waitFor({ state: 'visible', timeout: 30000 })
    logStep('platform admin: ui login ok')
    await sleep(800)

    const navItems = (await page.locator('.platform-sidebar .nav-label').allInnerTexts()).map((item) => item.trim()).filter(Boolean)
    const platformSystemGovernanceMenus = extractMenuLabels(navItems, PLATFORM_SYSTEM_GOVERNANCE_LABELS)

    const routes = []
    for (const routePath of PLATFORM_ROUTES_TO_CHECK) {
      logStep(`platform admin: ui route ${routePath} start`)
      await page.goto(routePath, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await sleep(900)
      const url = new URL(page.url())
      const headline = (await page.locator('h1').allInnerTexts().catch(() => [])).map((item) => item.trim()).filter(Boolean)[0] || null
      const banners = (await page.locator('.err-banner, .error-banner, .empty-state, [class*="error"], .el-alert__content').allInnerTexts().catch(() => []))
        .map((item) => item.trim())
        .filter(Boolean)
      routes.push({
        target: routePath,
        finalPath: `${url.pathname}${url.search}`,
        headline,
        banners,
      })
      logStep(`platform admin: ui route ${routePath} ok -> ${url.pathname}${url.search}`)
    }

    return {
      navItems,
      platformSystemGovernanceMenus,
      platformSystemGovernanceMenuVisible: platformSystemGovernanceMenus.length > 0,
      platformSystemGovernanceRouteAccess: summarizeRouteReachability(routes, PLATFORM_ROUTES_TO_CHECK),
      routes,
    }
  } finally {
    await context.close()
    await browser.close()
  }
}

function buildBoundarySummary(report) {
  const accounts = report.accounts
  const sameTenantNonMember = accounts.sameTenantNonMember
  const crossTenantAdmin = accounts.crossTenantAdmin
  const systemAdminCandidate = accounts.systemAdminCandidate
  const businessLead = accounts.businessLead
  const leadLawyer = accounts.leadLawyer
  const assistant = accounts.assistant
  const platformAdminUi = report.platformAdminUi || null

  const hasExactCaseEndpointStatus = (account, expectedStatus) => Object.values(account.api.caseEndpoints).every((item) => item.status === expectedStatus)
  const hasNoBucketOverlap = (account) => Object.values(account.api.myCases.overlaps || {}).every((items) => Array.isArray(items) && items.length === 0)
  const canReachAllRoutes = (routes) => {
    return Object.values(routes).length > 0 && Object.values(routes).every((value) => !!value)
  }
  const canReachAllPlatformGovernanceRoutes = () => {
    const routes = platformAdminUi?.platformSystemGovernanceRouteAccess || {}
    return Object.values(routes).length > 0 && Object.values(routes).every((value) => !!value)
  }
  const canonicalMineRoleBucketsVisible = {
    systemAdminCandidate: hasExpectedCanonicalMineRoleBuckets(systemAdminCandidate.ui?.caseListScopes?.mine?.directAccess?.roleBuckets || []),
    businessLead: hasExpectedCanonicalMineRoleBuckets(businessLead.ui?.caseListScopes?.mine?.directAccess?.roleBuckets || []),
    leadLawyer: hasExpectedCanonicalMineRoleBuckets(leadLawyer.ui?.caseListScopes?.mine?.directAccess?.roleBuckets || []),
    assistant: hasExpectedCanonicalMineRoleBuckets(assistant.ui?.caseListScopes?.mine?.directAccess?.roleBuckets || []),
    sameTenantNonMember: hasExpectedCanonicalMineRoleBuckets(sameTenantNonMember.ui?.caseListScopes?.mine?.directAccess?.roleBuckets || []),
  }

  return {
    legacyMyCasesRedirectedToCanonical: {
      systemAdminCandidate: !!systemAdminCandidate.ui?.legacyMyCasesRedirect?.redirectedToCanonical
        && systemAdminCandidate.ui?.legacyMyCasesRedirect?.scopeView?.scope === 'mine'
        && systemAdminCandidate.ui?.legacyMyCasesRedirect?.scopeView?.view === 'all',
      businessLead: !!businessLead.ui?.legacyMyCasesRedirect?.redirectedToCanonical
        && businessLead.ui?.legacyMyCasesRedirect?.scopeView?.scope === 'mine'
        && businessLead.ui?.legacyMyCasesRedirect?.scopeView?.view === 'all',
      leadLawyer: !!leadLawyer.ui?.legacyMyCasesRedirect?.redirectedToCanonical
        && leadLawyer.ui?.legacyMyCasesRedirect?.scopeView?.scope === 'mine'
        && leadLawyer.ui?.legacyMyCasesRedirect?.scopeView?.view === 'all',
      assistant: !!assistant.ui?.legacyMyCasesRedirect?.redirectedToCanonical
        && assistant.ui?.legacyMyCasesRedirect?.scopeView?.scope === 'mine'
        && assistant.ui?.legacyMyCasesRedirect?.scopeView?.view === 'all',
      sameTenantNonMember: !!sameTenantNonMember.ui?.legacyMyCasesRedirect?.redirectedToCanonical
        && sameTenantNonMember.ui?.legacyMyCasesRedirect?.scopeView?.scope === 'mine'
        && sameTenantNonMember.ui?.legacyMyCasesRedirect?.scopeView?.view === 'all',
    },
    tenantSystemGovernanceMenuVisible: {
      systemAdminCandidate: !!systemAdminCandidate.ui?.tenantSystemGovernanceMenuVisible,
      businessLead: !!businessLead.ui?.tenantSystemGovernanceMenuVisible,
      leadLawyer: !!leadLawyer.ui?.tenantSystemGovernanceMenuVisible,
      assistant: !!assistant.ui?.tenantSystemGovernanceMenuVisible,
      sameTenantNonMember: !!sameTenantNonMember.ui?.tenantSystemGovernanceMenuVisible,
    },
    teamBusinessGovernanceMenuVisible: {
      systemAdminCandidate: !!systemAdminCandidate.ui?.teamBusinessGovernanceMenuVisible,
      businessLead: !!businessLead.ui?.teamBusinessGovernanceMenuVisible,
      leadLawyer: !!leadLawyer.ui?.teamBusinessGovernanceMenuVisible,
      assistant: !!assistant.ui?.teamBusinessGovernanceMenuVisible,
      sameTenantNonMember: !!sameTenantNonMember.ui?.teamBusinessGovernanceMenuVisible,
    },
    platformSystemGovernanceMenuVisible: {
      platformAdmin: !!platformAdminUi?.platformSystemGovernanceMenuVisible,
      systemAdminCandidate: !!systemAdminCandidate.ui?.platformSystemGovernanceMenuVisible,
      businessLead: !!businessLead.ui?.platformSystemGovernanceMenuVisible,
      leadLawyer: !!leadLawyer.ui?.platformSystemGovernanceMenuVisible,
      assistant: !!assistant.ui?.platformSystemGovernanceMenuVisible,
      sameTenantNonMember: !!sameTenantNonMember.ui?.platformSystemGovernanceMenuVisible,
    },
    platformSystemGovernanceRouteAccess: {
      platformAdmin: canReachAllPlatformGovernanceRoutes(),
    },
    tenantSystemGovernanceRouteAccess: {
      systemAdminCandidate: canReachAllRoutes(systemAdminCandidate.ui?.tenantSystemGovernanceRoutes || {}),
      businessLead: canReachAllRoutes(businessLead.ui?.tenantSystemGovernanceRoutes || {}),
      leadLawyer: canReachAllRoutes(leadLawyer.ui?.tenantSystemGovernanceRoutes || {}),
      assistant: canReachAllRoutes(assistant.ui?.tenantSystemGovernanceRoutes || {}),
      sameTenantNonMember: canReachAllRoutes(sameTenantNonMember.ui?.tenantSystemGovernanceRoutes || {}),
    },
    teamBusinessGovernanceRouteAccess: {
      systemAdminCandidate: canReachAllRoutes(systemAdminCandidate.ui?.teamBusinessGovernanceRoutes || {}),
      businessLead: canReachAllRoutes(businessLead.ui?.teamBusinessGovernanceRoutes || {}),
      leadLawyer: canReachAllRoutes(leadLawyer.ui?.teamBusinessGovernanceRoutes || {}),
      assistant: canReachAllRoutes(assistant.ui?.teamBusinessGovernanceRoutes || {}),
      sameTenantNonMember: canReachAllRoutes(sameTenantNonMember.ui?.teamBusinessGovernanceRoutes || {}),
    },
    ordinaryMembersSeeAllCasesMenu: {
      leadLawyer: leadLawyer.ui?.navItems?.includes('所有案件') || false,
      assistant: assistant.ui?.navItems?.includes('所有案件') || false,
      sameTenantNonMember: sameTenantNonMember.ui?.navItems?.includes('所有案件') || false,
    },
    ordinaryMembersSeeDashboardMenu: {
      leadLawyer: leadLawyer.ui?.navItems?.includes('智能总览') || false,
      assistant: assistant.ui?.navItems?.includes('智能总览') || false,
      sameTenantNonMember: sameTenantNonMember.ui?.navItems?.includes('智能总览') || false,
    },
    canonicalMineRoleBucketsVisible,
    // Preserve the historical summary key for existing report consumers.
    myCasesRoleBucketsVisible: canonicalMineRoleBucketsVisible,
    filterOptionsExposeRoles: {
      systemAdminCandidate: hasExpectedFilterRoles(systemAdminCandidate.api.filterOptions.roles || []),
      businessLead: hasExpectedFilterRoles(businessLead.api.filterOptions.roles || []),
      leadLawyer: hasExpectedFilterRoles(leadLawyer.api.filterOptions.roles || []),
      assistant: hasExpectedFilterRoles(assistant.api.filterOptions.roles || []),
      sameTenantNonMember: hasExpectedFilterRoles(sameTenantNonMember.api.filterOptions.roles || []),
    },
    nonMemberCaseAccessBlocked: hasExactCaseEndpointStatus(sameTenantNonMember, 404),
    crossTenantCaseAccessBlocked: hasExactCaseEndpointStatus(crossTenantAdmin, 404),
    systemAdminCandidateCaseAccessBlocked: hasExactCaseEndpointStatus(systemAdminCandidate, 404),
    positiveCaseAccess200: {
      businessLead: hasExactCaseEndpointStatus(businessLead, 200),
      leadLawyer: hasExactCaseEndpointStatus(leadLawyer, 200),
      assistant: hasExactCaseEndpointStatus(assistant, 200),
    },
    sampleCaseInExpectedBuckets: {
      businessLead: businessLead.api.myCases.sampleCasePresence,
      leadLawyer: leadLawyer.api.myCases.sampleCasePresence,
      assistant: assistant.api.myCases.sampleCasePresence,
      sameTenantNonMember: sameTenantNonMember.api.myCases.sampleCasePresence,
    },
    sampleCaseBucketOverlapsEmpty: {
      businessLead: hasNoBucketOverlap(businessLead),
      leadLawyer: hasNoBucketOverlap(leadLawyer),
      assistant: hasNoBucketOverlap(assistant),
    },
  }
}

function buildChainEvidence(report) {
  const systemAdminCandidate = report.accounts.systemAdminCandidate
  const summary = report.summary || {}
  const missingFilterRoles = Object.values(summary.filterOptionsExposeRoles || {}).some((value) => !value)
  const missingCanonicalMineRoleBuckets = Object.values(summary.canonicalMineRoleBucketsVisible || summary.myCasesRoleBucketsVisible || {}).some((value) => !value)
  const notLatestNodeFixReasons = []

  if (missingFilterRoles) {
    notLatestNodeFixReasons.push('live /api/tenant/cases/filter-options does not expose roles for at least one tested account')
  }
  if (missingCanonicalMineRoleBuckets) {
    notLatestNodeFixReasons.push('live canonical mine cases UI does not render role bucket buttons for at least one tested account')
  }

  return {
    testEnvLikelyNode: {
      reason: [
        'platform tenant users payload exposes plainPassword, which matches the Node bundle platform users implementation and is not present in the Java tenant API tree',
        'live /api/tenant/cases list item fields include executionTotalAmount, amountSummary, applicantName, respondentName, mainStatusCode and lawyerEntryStageCode, which exceed the Java CaseService DTO surface currently in legalcoop-tenant-api',
      ],
      liveCaseListFields: systemAdminCandidate.api.listAllCases.fields,
    },
    testEnvNotLatestLocalNodeFix: {
      reason: notLatestNodeFixReasons,
    },
    javaRiskStillOpen: {
      reason: [
        'legalcoop-server/legalcoop-tenant-api still contains its own /api/tenant/cases, /api/tenant/cases/my and /api/tenant/cases/filter-options code path',
        'CaseService listCases/getCaseDetail remain a separate implementation surface and were not modified in this run',
      ],
    },
  }
}

async function main() {
  requireEnv('PLATFORM_USER', PLATFORM_USER)
  requireEnv('PLATFORM_PASSWORD', PLATFORM_PASSWORD)
  await fs.mkdir(OUTPUT_DIR, { recursive: true })
  logStep('platform login start')

  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    outputFile: OUTPUT_FILE,
    tenants: {},
    sampleCases: null,
    accounts: {},
    platformAdminUi: null,
    summary: null,
    chainEvidence: null,
  }

  const platform = await platformLogin()
  logStep('platform login ok')
  const tenantList = await fetchTenantList(platform.token)
  const tenantBySlug = new Map(tenantList.tenants.map((item) => [String(item.slug), item]))

  const selectedTenants = [TEST_TENANT_SLUG, CROSS_TENANT_SLUG]
  const tenantUsersBySlug = {}
  for (const slug of selectedTenants) {
    const tenant = tenantBySlug.get(slug)
    if (!tenant) throw new Error(`tenant slug not found on platform: ${slug}`)
    const tenantId = tenant.tenantId || tenant.id
    if (!tenantId) throw new Error(`tenant id missing for slug: ${slug}`)
    report.tenants[slug] = { ...tenant, tenantId }
    const users = await fetchTenantUsers(platform.token, tenantId)
    tenantUsersBySlug[slug] = users.users
  }

  const resolvedAccounts = {}
  for (const spec of ACCOUNT_SPECS) {
    const tenant = tenantBySlug.get(spec.tenantSlug)
    const tenantId = tenant?.tenantId || tenant?.id
    const users = tenantUsersBySlug[spec.tenantSlug] || []
    const user = users.find((item) => String(item.loginName).trim() === spec.loginName)
    if (!user) throw new Error(`user not found: ${spec.tenantSlug}/${spec.loginName}`)
    if (!user.plainPassword) throw new Error(`plainPassword missing for ${spec.tenantSlug}/${spec.loginName}`)
    resolvedAccounts[spec.key] = {
      ...spec,
      tenantId,
      tenantName: tenant.tenantName || tenant.name || tenant.slug,
      userId: String(user.userId),
      displayName: user.displayName || null,
      roleCode: user.roleCode || null,
      password: String(user.plainPassword),
    }
  }
  logStep('tenant accounts resolved')

  const loginResults = {}
  for (const account of Object.values(resolvedAccounts)) {
    logStep(`${account.key}: tenant login start`)
    const login = await tenantLogin(account)
    account.tokenClaims = login.claims
    loginResults[account.key] = login
  }
  logStep('tenant logins ok')

  report.platformAdminUi = await collectPlatformUiSmoke()
  logStep('platform admin ui smoke ok')

  const sampleCases = await resolveSampleCases(resolvedAccounts, loginResults)
  report.sampleCases = sampleCases
  logStep(`sample cases: role=${sampleCases.roleMatrixCase.caseId}, boundary=${sampleCases.nonMemberBoundaryCase.caseId}`)

  for (const account of Object.values(resolvedAccounts)) {
    const login = loginResults[account.key]
    const accountReport = {
      tenantSlug: account.tenantSlug,
      tenantId: account.tenantId,
      userId: account.userId,
      displayName: account.displayName,
      roleCode: account.roleCode,
      tokenClaims: login.claims,
      api: await runApiSmoke(account, login.token, sampleCases),
    }
    if (account.ui) {
      accountReport.ui = await collectUiSmoke(account, sampleCases)
    }
    report.accounts[account.key] = accountReport
  }

  report.summary = buildBoundarySummary(report)
  report.chainEvidence = buildChainEvidence(report)

  await fs.writeFile(OUTPUT_FILE, JSON.stringify(report, null, 2), 'utf8')
  console.log(JSON.stringify({
    ok: true,
    outputFile: OUTPUT_FILE,
    roleMatrixCaseId: sampleCases.roleMatrixCase.caseId,
    nonMemberBoundaryCaseId: sampleCases.nonMemberBoundaryCase.caseId,
  }, null, 2))
  process.exit(0)
}

main().catch(async (error) => {
  const failure = {
    ok: false,
    message: error?.message || String(error),
    stack: error?.stack || null,
    generatedAt: new Date().toISOString(),
  }
  try {
    await fs.mkdir(OUTPUT_DIR, { recursive: true })
    await fs.writeFile(OUTPUT_FILE, JSON.stringify(failure, null, 2), 'utf8')
  } catch {
    // ignore secondary failure
  }
  console.error(JSON.stringify(failure, null, 2))
  process.exit(1)
})
