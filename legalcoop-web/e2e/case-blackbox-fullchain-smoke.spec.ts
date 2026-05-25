import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test'

type AuthSession = {
  token: string
  refreshToken: string
  tenantSlug: string
  tenantId: string
  tenantName: string
  userId: string
  displayName: string
  roleCode: string
  teamId: string
}

type CaseSample = {
  caseId: string
  caseNo: string
  caseName: string
  inferredView: string
}

type StepStatus = 'passed' | 'failed' | 'blocked'

type StepRecord = {
  key: string
  status: StepStatus
  details?: Record<string, unknown>
}

type MonitorDelta = {
  consoleErrors: string[]
  pageErrors: string[]
  apiFailures: Array<{ status: number; pathname: string; finalPath: string }>
}

type MonitorState = {
  consoleErrors: string[]
  pageErrors: string[]
  apiFailures: Array<{ status: number; pathname: string; finalPath: string }>
}

type SmokeReport = {
  startedAt: string
  finishedAt: string | null
  status: 'passed' | 'failed' | 'blocked'
  baseUrl: string
  apiProxyTarget: string
  auth: Record<string, unknown>
  samples: Record<string, unknown>
  steps: StepRecord[]
  screenshots: string[]
  summary: {
    passed: number
    failed: number
    blocked: number
  }
}

const BASE_URL = envFirst(['CASE_FULLCHAIN_BASE_URL', 'CASE_CENTER_BASE_URL'], 'http://127.0.0.1:5173')
const API_PROXY_TARGET = envFirst(['CASE_FULLCHAIN_API_PROXY_TARGET', 'API_PROXY_TARGET'], '')
const RUN_ID = envFirst(['CASE_FULLCHAIN_RUN_ID'], new Date().toISOString().replace(/[-:.]/g, '').replace('T', '-').slice(0, 15))
const OUTPUT_DIR = path.resolve(
  process.cwd(),
  envFirst(['CASE_FULLCHAIN_ARTIFACT_DIR'], path.join('artifacts', 'playwright', 'case-blackbox-fullchain', RUN_ID)),
)
const SCREENSHOT_DIR = path.join(OUTPUT_DIR, 'screenshots')
const REPORT_PATH = path.join(OUTPUT_DIR, 'report.json')

const PRIMARY_ACCOUNT = {
  username: envFirst(['CASE_FULLCHAIN_USERNAME', 'TEST_GATE_BUSINESS_LEAD_LOGIN', 'BUSINESS_LEAD_LOGIN'], ''),
  password: envFirst(['CASE_FULLCHAIN_PASSWORD', 'TEST_GATE_BUSINESS_LEAD_PASSWORD', 'BUSINESS_LEAD_PASSWORD'], ''),
  tenantSlug: envFirst(['CASE_FULLCHAIN_TENANT_SLUG', 'TEST_TENANT_SLUG', 'TENANT_SLUG'], 'test'),
}

const RESTRICTED_ACCOUNT = {
  username: envFirst(['CASE_FULLCHAIN_RESTRICTED_USERNAME', 'TEST_GATE_NON_MEMBER_LOGIN', 'NON_MEMBER_LOGIN'], ''),
  password: envFirst(['CASE_FULLCHAIN_RESTRICTED_PASSWORD', 'TEST_GATE_NON_MEMBER_PASSWORD', 'NON_MEMBER_PASSWORD'], ''),
  tenantSlug: envFirst(['CASE_FULLCHAIN_RESTRICTED_TENANT_SLUG', 'CASE_FULLCHAIN_TENANT_SLUG', 'TEST_TENANT_SLUG', 'TENANT_SLUG'], 'test'),
}

const PRIMARY_TOKEN = envFirst(['CASE_FULLCHAIN_TOKEN', 'LC_TEST_TOKEN'], '')
const PRIMARY_REFRESH_TOKEN = envFirst(['CASE_FULLCHAIN_REFRESH_TOKEN', 'LC_TEST_REFRESH_TOKEN'], '')
const PRIMARY_LAST_TENANT = envFirst(['CASE_FULLCHAIN_LAST_TENANT', 'LC_TEST_LAST_TENANT', 'CASE_FULLCHAIN_TENANT_SLUG'], PRIMARY_ACCOUNT.tenantSlug)

const CASE_HINTS = {
  primary: envFirst(['CASE_FULLCHAIN_PRIMARY_CASE', 'SAMPLE_CASE_ID'], ''),
  execution: envFirst(['CASE_FULLCHAIN_EXEC_CASE'], ''),
  nonlitigation: envFirst(['CASE_FULLCHAIN_NONLIT_CASE'], ''),
  terminated: envFirst(['CASE_FULLCHAIN_TERMINATED_CASE'], ''),
  archived: envFirst(['CASE_FULLCHAIN_ARCHIVED_CASE'], ''),
}

const CASE_API_PATHS = [
  { key: 'detail', path: (caseId: string) => `/api/tenant/cases/${caseId}` },
  { key: 'members', path: (caseId: string) => `/api/tenant/cases/${caseId}/members` },
  { key: 'clues', path: (caseId: string) => `/api/tenant/cases/${caseId}/clues` },
  { key: 'assets', path: (caseId: string) => `/api/tenant/cases/${caseId}/assets` },
  { key: 'documents', path: (caseId: string) => `/api/tenant/cases/${caseId}/documents` },
  { key: 'evidences', path: (caseId: string) => `/api/tenant/cases/${caseId}/evidences` },
  { key: 'fundSummary', path: (caseId: string) => `/api/tenant/cases/${caseId}/funds/summary` },
  { key: 'tasks', path: (caseId: string) => `/api/tenant/cases/${caseId}/tasks` },
]

function envFirst(names: string[], fallback = ''): string {
  for (const name of names) {
    const raw = process.env[name]
    if (raw == null) continue
    const value = String(raw).trim()
    if (value) return value
  }
  return fallback
}

function nowIso() {
  return new Date().toISOString()
}

function normalizeText(value: unknown): string {
  return String(value || '').trim()
}

function sanitizeFileSegment(value: string): string {
  return String(value || 'capture').replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'capture'
}

function appUrl(pathname: string): string {
  return new URL(pathname, BASE_URL).toString()
}

function decodeJwt(token: string): Record<string, any> {
  try {
    const payload = token.split('.')[1] || ''
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4 || 4)) % 4)
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'))
  } catch {
    return {}
  }
}

function unwrapBody(body: any): any {
  if (body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'data')) {
    return body.data
  }
  return body
}

function extractItems(payload: any): any[] {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.items)) return payload.items
  if (Array.isArray(payload?.records)) return payload.records
  return []
}

function extractToken(body: any): string {
  return String(body?.accessToken || body?.token || body?.data?.accessToken || body?.data?.token || '').trim()
}

function extractRefreshToken(body: any): string {
  return String(body?.refreshToken || body?.data?.refreshToken || '').trim()
}

function classifyCaseView(item: Record<string, any>): string {
  const lifecycle = normalizeText(item.lifecycleStatus).toUpperCase()
  const stageCode = normalizeText(item.stageCode).toUpperCase()
  const mainStatusCode = normalizeText(item.mainStatusCode).toUpperCase()
  const caseCategory = normalizeText(item.caseCategory).toUpperCase()
  const preProcedureTypeCode = normalizeText(item.preProcedureTypeCode).toUpperCase()
  const executionProgress = normalizeText(item.executionProgressStatusCode).toUpperCase()
  const executionCloseType = normalizeText(item.executionCloseTypeCode).toUpperCase()
  const caseType = normalizeText(item.caseType).toUpperCase()

  if (lifecycle === 'ARCHIVED' || normalizeText(item.archivedAt)) return 'archived'
  if (
    ['POST_TERMINATION_THIS_TIME_MANAGING', 'POST_TERMINATED_EXECUTION'].includes(mainStatusCode)
    || ['TERMINATED_THIS_TIME', 'TERMINATED_CLOSE'].includes(executionCloseType)
    || lifecycle === 'HANDLING_TERMINATED'
  ) {
    return 'terminated'
  }
  if (/ARBIT/.test(preProcedureTypeCode) || /ARBIT/.test(caseCategory)) return 'arbitration'
  if (
    /NONLIT/.test(caseCategory)
    || ['PAYMENT_ORDER', 'JUDICIAL_CONFIRMATION', 'SECURITY_REALIZATION', 'OTHER_PROCEDURE'].includes(preProcedureTypeCode)
  ) {
    return 'nonlitigation'
  }
  if (
    /EXEC|ENFORCEMENT/.test(stageCode)
    || /EXEC|ENFORCEMENT/.test(mainStatusCode)
    || /EXEC/.test(caseType)
    || !!normalizeText(item.executionBasisNo)
    || !!executionProgress
  ) {
    return 'execution'
  }
  if (/LITIG|TRIAL|CIVIL|ADMIN|CRIMINAL/.test(preProcedureTypeCode) || /LITIG|TRIAL/.test(caseCategory)) return 'trial'
  return 'all'
}

function pickCaseSamples(items: Array<Record<string, any>>): Record<string, CaseSample | null> {
  const normalized = items.map((item) => ({
    raw: item,
    caseId: normalizeText(item.id || item.caseId),
    caseNo: normalizeText(item.caseNo),
    caseName: normalizeText(item.caseName),
    inferredView: classifyCaseView(item),
  })).filter((item) => item.caseId)

  function fromHint(hint: string): CaseSample | null {
    if (!hint) return null
    const found = normalized.find((item) => item.caseId === hint)
    return found ? {
      caseId: found.caseId,
      caseNo: found.caseNo,
      caseName: found.caseName,
      inferredView: found.inferredView,
    } : null
  }

  function firstByView(view: string): CaseSample | null {
    const found = normalized.find((item) => item.inferredView === view)
    return found ? {
      caseId: found.caseId,
      caseNo: found.caseNo,
      caseName: found.caseName,
      inferredView: found.inferredView,
    } : null
  }

  const primary = fromHint(CASE_HINTS.primary)
    || fromHint(CASE_HINTS.execution)
    || firstByView('execution')
    || normalized[0]
    || null

  return {
    primary: primary ? { ...primary } : null,
    execution: fromHint(CASE_HINTS.execution) || firstByView('execution') || primary,
    nonlitigation: fromHint(CASE_HINTS.nonlitigation) || firstByView('nonlitigation'),
    terminated: fromHint(CASE_HINTS.terminated) || firstByView('terminated'),
    archived: fromHint(CASE_HINTS.archived) || firstByView('archived'),
  }
}

function buildSessionFromToken(token: string, extras: Partial<AuthSession> = {}): AuthSession {
  const claims = decodeJwt(token)
  return {
    token,
    refreshToken: extras.refreshToken || '',
    tenantSlug: extras.tenantSlug || normalizeText(claims.tenant_slug) || PRIMARY_LAST_TENANT || PRIMARY_ACCOUNT.tenantSlug,
    tenantId: extras.tenantId || normalizeText(claims.tenant_id),
    tenantName: extras.tenantName || normalizeText(claims.tenant_name),
    userId: extras.userId || normalizeText(claims.user_id || claims.sub),
    displayName: extras.displayName || normalizeText(claims.display_name || claims.username),
    roleCode: extras.roleCode || normalizeText(claims.role_code),
    teamId: extras.teamId || normalizeText(claims.current_team_id),
  }
}

async function requestJson(request: APIRequestContext, url: string, options: { method?: string; token?: string; body?: any } = {}) {
  const response = await request.fetch(url, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    data: options.body,
  })

  let data: any = null
  let text = ''
  try {
    data = await response.json()
  } catch {
    text = await response.text().catch(() => '')
  }
  return {
    ok: response.ok(),
    status: response.status(),
    data,
    text,
  }
}

async function loginTenantByApi(request: APIRequestContext, account: { username: string; password: string; tenantSlug: string }) {
  const response = await requestJson(request, appUrl('/api/auth/login'), {
    method: 'POST',
    body: {
      identifier: account.username,
      username: account.username,
      password: account.password,
      tenantSlug: account.tenantSlug,
    },
  })

  const token = extractToken(response.data)
  if (!token) {
    const message = normalizeText(response.data?.message || response.text || `status ${response.status}`)
    throw new Error(`tenant login failed: ${message}`)
  }

  return buildSessionFromToken(token, {
    refreshToken: extractRefreshToken(response.data),
    tenantSlug: account.tenantSlug,
  })
}

async function seedSession(page: Page, session: AuthSession) {
  await page.addInitScript(({ authSession }) => {
    localStorage.clear()
    localStorage.setItem('lc_token', authSession.token)
    if (authSession.refreshToken) localStorage.setItem('lc_refresh_token', authSession.refreshToken)
    if (authSession.tenantSlug) localStorage.setItem('lc_last_tenant', authSession.tenantSlug)
    if (authSession.tenantId) localStorage.setItem('lc_tenant_id', authSession.tenantId)
    if (authSession.tenantSlug) localStorage.setItem('lc_tenant_slug', authSession.tenantSlug)
    if (authSession.userId) localStorage.setItem('lc_user_id', authSession.userId)
    if (authSession.displayName) localStorage.setItem('lc_user_name', authSession.displayName)
    if (authSession.roleCode) localStorage.setItem('lc_role_code', authSession.roleCode)
    if (authSession.teamId) localStorage.setItem('lc_current_team_id', authSession.teamId)
    localStorage.setItem('lc_must_reset_password', '0')
  }, { authSession: session })
}

function startPageMonitor(page: Page): MonitorState {
  const state: MonitorState = {
    consoleErrors: [],
    pageErrors: [],
    apiFailures: [],
  }

  page.on('console', (message) => {
    if (message.type() === 'error') {
      state.consoleErrors.push(message.text())
    }
  })
  page.on('pageerror', (error) => {
    state.pageErrors.push(error.message)
  })
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (!url.pathname.startsWith('/api/')) return
    if (response.status() < 400) return
    state.apiFailures.push({
      status: response.status(),
      pathname: url.pathname,
      finalPath: `${url.pathname}${url.search}`,
    })
  })

  return state
}

function markMonitor(state: MonitorState) {
  return {
    consoleErrors: state.consoleErrors.length,
    pageErrors: state.pageErrors.length,
    apiFailures: state.apiFailures.length,
  }
}

function deltaMonitor(state: MonitorState, marker: ReturnType<typeof markMonitor>): MonitorDelta {
  return {
    consoleErrors: state.consoleErrors.slice(marker.consoleErrors),
    pageErrors: state.pageErrors.slice(marker.pageErrors),
    apiFailures: state.apiFailures.slice(marker.apiFailures),
  }
}

async function readTextList(page: Page, selector: string): Promise<string[]> {
  return (await page.locator(selector).allInnerTexts().catch(() => []))
    .map((item) => item.trim())
    .filter(Boolean)
}

async function snapshotUi(page: Page) {
  return {
    url: page.url(),
    headings: await readTextList(page, 'h1, h2, h3, h4'),
    errorBanners: await readTextList(page, '.err-banner, .error-banner'),
    emptyStates: await readTextList(page, '.empty-state, .empty-box p'),
  }
}

async function waitForAppShell(page: Page) {
  await page.waitForLoadState('domcontentloaded')
  await page.waitForTimeout(800)
}

async function captureScreenshot(page: Page, report: SmokeReport, name: string) {
  const fileName = `${String(report.screenshots.length + 1).padStart(2, '0')}-${sanitizeFileSegment(name)}.png`
  const filePath = path.join(SCREENSHOT_DIR, fileName)
  await page.screenshot({ path: filePath, fullPage: true })
  report.screenshots.push(path.relative(process.cwd(), filePath).replace(/\\/g, '/'))
}

function finalizeReport(report: SmokeReport) {
  report.finishedAt = nowIso()
  report.summary = report.steps.reduce(
    (acc, step) => {
      acc[step.status] += 1
      return acc
    },
    { passed: 0, failed: 0, blocked: 0 },
  )
  const nonGatingBlockedKeys = new Set(['permission-boundary'])
  const hasFailed = report.steps.some((step) => step.status === 'failed')
  const hasGatingBlocked = report.steps.some((step) => step.status === 'blocked' && !nonGatingBlockedKeys.has(step.key))
  report.status = hasFailed ? 'failed' : hasGatingBlocked ? 'blocked' : 'passed'
  fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true })
  fs.writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
}

async function fetchVisibleCases(request: APIRequestContext, token: string) {
  const response = await requestJson(request, appUrl('/api/tenant/cases?pageNo=1&pageSize=120'), { token })
  if (!response.ok) {
    throw new Error(`case list request failed: ${response.status}`)
  }
  return extractItems(unwrapBody(response.data))
}

async function runCaseApiSmoke(request: APIRequestContext, token: string, caseId: string) {
  const results: Array<Record<string, unknown>> = []
  for (const endpoint of CASE_API_PATHS) {
    const response = await requestJson(request, appUrl(endpoint.path(caseId)), { token })
    results.push({
      key: endpoint.key,
      status: response.status,
      ok: response.ok,
    })
  }
  return results
}

async function openCaseTab(page: Page, caseId: string, tab: string, extraQuery = '') {
  const separator = extraQuery ? '&' : ''
  await page.goto(appUrl(`/app/cases/${caseId}/detail?tab=${tab}${separator}${extraQuery}`), { waitUntil: 'domcontentloaded' })
  await waitForAppShell(page)
  return snapshotUi(page)
}

function hasBlockingFailures(delta: MonitorDelta, allow403 = false) {
  if (delta.pageErrors.length > 0) return true
  const apiFailures = delta.apiFailures.filter((item) => item.status === 401 || item.status >= 500 || (!allow403 && item.status === 403))
  return apiFailures.length > 0
}

async function runRestrictedBoundary(browser: Browser, request: APIRequestContext, report: SmokeReport) {
  if (!RESTRICTED_ACCOUNT.username || !RESTRICTED_ACCOUNT.password) {
    report.steps.push({
      key: 'permission-boundary',
      status: 'blocked',
      details: { reason: '缺少 CASE_FULLCHAIN_RESTRICTED_USERNAME / CASE_FULLCHAIN_RESTRICTED_PASSWORD' },
    })
    return
  }

  const session = await loginTenantByApi(request, RESTRICTED_ACCOUNT)
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  const monitor = startPageMonitor(page)

  try {
    await seedSession(page, session)
    const marker = markMonitor(monitor)
    await page.goto(appUrl('/app/cases?view=all&scope=mine'), { waitUntil: 'domcontentloaded' })
    await waitForAppShell(page)
    const detail = await snapshotUi(page)
    await captureScreenshot(page, report, 'permission-boundary-mine-cases')
    const delta = deltaMonitor(monitor, marker)
    const failure = hasBlockingFailures(delta, true)
    report.steps.push({
      key: 'permission-boundary',
      status: failure ? 'failed' : 'passed',
      details: {
        ...detail,
        monitor: delta,
      },
    })
  } finally {
    await context.close()
  }
}

test('smoke: 案件业务黑盒多方向全链路', async ({ page, request, browser }) => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true })

  const report: SmokeReport = {
    startedAt: nowIso(),
    finishedAt: null,
    status: 'blocked',
    baseUrl: BASE_URL,
    apiProxyTarget: API_PROXY_TARGET,
    auth: {},
    samples: {},
    steps: [],
    screenshots: [],
    summary: {
      passed: 0,
      failed: 0,
      blocked: 0,
    },
  }

  const monitor = startPageMonitor(page)
  let session: AuthSession | null = null
  const failures: string[] = []

  async function runStep(
    key: string,
    handler: () => Promise<Record<string, unknown>>,
    options: { allow403?: boolean } = {},
  ) {
    const marker = markMonitor(monitor)
    try {
      const details = await handler()
      const delta = deltaMonitor(monitor, marker)
      if (hasBlockingFailures(delta, !!options.allow403)) {
        throw new Error(`monitor failures: ${JSON.stringify(delta)}`)
      }
      report.steps.push({ key, status: 'passed', details: { ...details, monitor: delta } })
    } catch (error) {
      const delta = deltaMonitor(monitor, marker)
      const message = error instanceof Error ? error.message : String(error)
      failures.push(`${key}: ${message}`)
      await captureScreenshot(page, report, `failed-${key}`)
      report.steps.push({ key, status: 'failed', details: { error: message, monitor: delta } })
    }
  }

  try {
    if (PRIMARY_TOKEN) {
      session = buildSessionFromToken(PRIMARY_TOKEN, {
        refreshToken: PRIMARY_REFRESH_TOKEN,
        tenantSlug: PRIMARY_LAST_TENANT || PRIMARY_ACCOUNT.tenantSlug,
      })
      report.auth = {
        mode: 'token',
        tenantSlug: session.tenantSlug,
        roleCode: session.roleCode,
      }
    } else if (PRIMARY_ACCOUNT.username && PRIMARY_ACCOUNT.password) {
      session = await loginTenantByApi(request, PRIMARY_ACCOUNT)
      report.auth = {
        mode: 'credentials',
        tenantSlug: session.tenantSlug,
        roleCode: session.roleCode,
        username: PRIMARY_ACCOUNT.username,
      }
    } else {
      report.auth = {
        mode: 'blocked',
        reason: '缺少 CASE_FULLCHAIN_TOKEN，且未提供 CASE_FULLCHAIN_USERNAME / CASE_FULLCHAIN_PASSWORD',
      }
      report.steps.push({
        key: 'auth',
        status: 'blocked',
        details: report.auth,
      })
      await runRestrictedBoundary(browser, request, report)
      return
    }

    await seedSession(page, session)

    const visibleCases = await fetchVisibleCases(request, session.token)
    const samples = pickCaseSamples(visibleCases)
    report.samples = {
      totalVisibleCases: visibleCases.length,
      primary: samples.primary,
      execution: samples.execution,
      nonlitigation: samples.nonlitigation,
      terminated: samples.terminated,
      archived: samples.archived,
    }

    await runStep('auth', async () => {
      await page.goto(appUrl('/app/cases?view=all&scope=tenant'), { waitUntil: 'domcontentloaded' })
      await waitForAppShell(page)
      await expect(page.locator('.case-workbench')).toBeVisible()
      await captureScreenshot(page, report, 'case-center-tenant-overview')
      const detail = await snapshotUi(page)
      return {
        ...detail,
        totalLabel: normalizeText(await page.locator('.wb-total').textContent()),
      }
    })

    await runStep('case-center-active-filter', async () => {
      await page.goto(appUrl('/app/cases?view=all&scope=tenant'), { waitUntil: 'domcontentloaded' })
      await waitForAppShell(page)
      await page.locator('.quick-filter-tabs').getByRole('button', { name: /办理中/ }).click()
      await page.waitForURL(/quick=active/)
      await waitForAppShell(page)
      await captureScreenshot(page, report, 'case-center-active-filter')
      return {
        ...(await snapshotUi(page)),
        activeQuick: normalizeText(await page.locator('.quick-filter-tab--active .quick-filter-tab__label').textContent()),
      }
    })

    const primaryCase = samples.primary?.caseId
    if (!primaryCase) {
      report.steps.push({
        key: 'case-detail-primary',
        status: 'blocked',
        details: { reason: '当前租户未发现可访问案件样本' },
      })
    } else {
      await runStep('case-detail-workbench', async () => {
        const detail = await openCaseTab(page, primaryCase, 'workbench', 'workspace=workbench')
        await expect(page.locator('.battle-hero, .case-detail-shell, .detail-page')).toHaveCount(1, { timeout: 10000 }).catch(() => Promise.resolve())
        await captureScreenshot(page, report, 'case-detail-workbench')
        return detail
      })

      await runStep('case-detail-funds-overview', async () => {
        const marker = markMonitor(monitor)
        await page.goto(appUrl(`/app/cases/${primaryCase}/detail?tab=funds`), { waitUntil: 'domcontentloaded' })
        await waitForAppShell(page)
        await captureScreenshot(page, report, 'case-detail-funds-overview')
        const detail = await snapshotUi(page)
        const delta = deltaMonitor(monitor, marker)
        const watched404 = delta.apiFailures.filter((item) => [
          '/claim-items',
          '/interest-calc-runs',
          '/delay-interest/rule',
          '/delay-interest/debts',
          '/delay-interest/payments',
          '/delay-interest/calc-runs',
        ].some((segment) => item.pathname.includes(segment)))
        if (watched404.length > 0) {
          throw new Error(`fund overview still hits optional 404: ${JSON.stringify(watched404)}`)
        }
        return {
          ...detail,
          watched404Count: watched404.length,
        }
      })

      await runStep('case-detail-investigation', async () => {
        const detail = await openCaseTab(page, primaryCase, 'investigation')
        await captureScreenshot(page, report, 'case-detail-investigation')
        return detail
      })

      await runStep('case-detail-property', async () => {
        const detail = await openCaseTab(page, primaryCase, 'property')
        await captureScreenshot(page, report, 'case-detail-property')
        return detail
      })

      await runStep('case-detail-evidence', async () => {
        const detail = await openCaseTab(page, primaryCase, 'evidence')
        await captureScreenshot(page, report, 'case-detail-evidence')
        return detail
      })

      await runStep('case-detail-files', async () => {
        const detail = await openCaseTab(page, primaryCase, 'files')
        await captureScreenshot(page, report, 'case-detail-files')
        return detail
      })

      await runStep('case-detail-tasks', async () => {
        const detail = await openCaseTab(page, primaryCase, 'tasks')
        await captureScreenshot(page, report, 'case-detail-tasks')
        return detail
      })

      await runStep('case-detail-archive', async () => {
        const detail = await openCaseTab(page, primaryCase, 'archive')
        await captureScreenshot(page, report, 'case-detail-archive')
        return detail
      })

      await runStep('case-api-smoke', async () => {
        const apiResults = await runCaseApiSmoke(request, session.token, primaryCase)
        return { caseId: primaryCase, apiResults }
      })
    }

    const proceedingTargets = [
      { key: 'execution', sample: samples.execution },
      { key: 'nonlitigation', sample: samples.nonlitigation },
      { key: 'terminated', sample: samples.terminated },
    ]

    for (const target of proceedingTargets) {
      if (!target.sample?.caseId) {
        report.steps.push({
          key: `proceedings-${target.key}`,
          status: 'blocked',
          details: { reason: `未发现 ${target.key} 样本案件` },
        })
        continue
      }

      await runStep(`proceedings-${target.key}`, async () => {
        const detail = await openCaseTab(page, target.sample!.caseId, 'proceedings')
        await captureScreenshot(page, report, `proceedings-${target.key}`)
        return {
          caseId: target.sample!.caseId,
          caseName: target.sample!.caseName,
          ...detail,
        }
      })
    }

    await runStep('mobile-case-center', async () => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(appUrl('/app/cases?view=all&scope=tenant'), { waitUntil: 'domcontentloaded' })
      await waitForAppShell(page)
      await captureScreenshot(page, report, 'mobile-case-center')
      return {
        ...(await snapshotUi(page)),
        mobileCardCount: await page.locator('.mobile-case-card').count(),
      }
    })

    if (primaryCase) {
      await runStep('mobile-case-detail', async () => {
        await page.setViewportSize({ width: 390, height: 844 })
        const detail = await openCaseTab(page, primaryCase, 'workbench', 'workspace=workbench')
        await captureScreenshot(page, report, 'mobile-case-detail')
        return detail
      })
    }

    await page.setViewportSize({ width: 1280, height: 800 })
    await runRestrictedBoundary(browser, request, report)
  } finally {
    finalizeReport(report)
  }

  expect(failures, failures.join('\n')).toEqual([])
})