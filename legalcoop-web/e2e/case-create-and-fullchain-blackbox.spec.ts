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

type StepStatus = 'passed' | 'failed' | 'blocked'

type StepRecord = {
  key: string
  status: StepStatus
  details?: Record<string, unknown>
}

type MonitorDelta = {
  consoleErrors: string[]
  consoleWarnings: string[]
  pageErrors: string[]
  dialogs: string[]
  apiFailures: Array<{ status: number; pathname: string; finalPath: string }>
}

type MonitorState = {
  consoleErrors: string[]
  consoleWarnings: string[]
  pageErrors: string[]
  dialogs: string[]
  apiFailures: Array<{ status: number; pathname: string; finalPath: string }>
}

type CaseSample = {
  caseId: string
  caseNo: string
  caseName: string
  inferredView: string
}

type CreatedCase = {
  key: string
  pathKey: string
  label: string
  caseId: string
  caseName: string
  caseNo: string
  intendedView: string
  createdAt: string
  detailUrl: string
  cleanupEligible: boolean
  source: 'ui-created' | 'reused-existing'
}

type SmokeReport = {
  startedAt: string
  finishedAt: string | null
  status: 'passed' | 'failed' | 'blocked'
  baseUrl: string
  apiProxyTarget: string
  smokeTag: string
  auth: Record<string, unknown>
  createdCases: CreatedCase[]
  createdSubjects: Array<Record<string, unknown>>
  createdAssets: Array<Record<string, unknown>>
  createdEvidence: Array<Record<string, unknown>>
  createdTasks: Array<Record<string, unknown>>
  samples: Record<string, unknown>
  steps: StepRecord[]
  screenshots: string[]
  summary: {
    passed: number
    failed: number
    blocked: number
  }
  releaseRecommendation: {
    recommended: boolean
    scope: string | null
  }
}

type CreateAttempt = {
  key: string
  label: string
  caseTypeTitle: string
  procedureTitle: string
  intendedView: string
  executionPresetTitle?: string
  matterMode?: boolean
}

const BASE_URL = envFirst(['CASE_CREATE_FULLCHAIN_BASE_URL', 'CASE_FULLCHAIN_BASE_URL', 'CASE_CENTER_BASE_URL'], 'http://127.0.0.1:5173')
const API_PROXY_TARGET = envFirst(['CASE_CREATE_FULLCHAIN_API_PROXY_TARGET', 'CASE_FULLCHAIN_API_PROXY_TARGET', 'API_PROXY_TARGET'], '')
const RUN_ID = envFirst(['CASE_CREATE_FULLCHAIN_RUN_ID'], new Date().toISOString().replace(/[-:.]/g, '').replace('T', '-').slice(0, 15))
const OUTPUT_DIR = path.resolve(
  process.cwd(),
  envFirst(['CASE_CREATE_FULLCHAIN_ARTIFACT_DIR'], path.join('artifacts', 'playwright', 'case-create-fullchain-blackbox', RUN_ID)),
)
const REPORT_ROOT = path.resolve(process.cwd(), 'artifacts', 'playwright', 'case-create-fullchain-blackbox')
const SCREENSHOT_DIR = path.join(OUTPUT_DIR, 'screenshots')
const REPORT_PATH = path.join(OUTPUT_DIR, 'report.json')
const MODIFIED_FILES = envFirst(['CASE_CREATE_FULLCHAIN_MODIFIED_FILES'], '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)
const SMOKE_PREFIXES = ['SMOKE-FULLCHAIN-', 'SMOKE-CREATE-FULLCHAIN-', 'SMOKE-CASE-CREATE-']
const REUSE_EXISTING = envBoolean(['CASE_CREATE_FULLCHAIN_REUSE_EXISTING', 'CASE_FULLCHAIN_REUSE_EXISTING'], false)
const MAX_AGE_DAYS = envNumber(['CASE_CREATE_FULLCHAIN_MAX_AGE_DAYS', 'CASE_FULLCHAIN_MAX_AGE_DAYS'], 7)

const PRIMARY_ACCOUNT = {
  username: envFirst(['CASE_CREATE_FULLCHAIN_USERNAME', 'CASE_FULLCHAIN_USERNAME', 'TEST_GATE_BUSINESS_LEAD_LOGIN', 'BUSINESS_LEAD_LOGIN'], ''),
  password: envFirst(['CASE_CREATE_FULLCHAIN_PASSWORD', 'CASE_FULLCHAIN_PASSWORD', 'TEST_GATE_BUSINESS_LEAD_PASSWORD', 'BUSINESS_LEAD_PASSWORD'], ''),
  tenantSlug: envFirst(['CASE_CREATE_FULLCHAIN_TENANT_SLUG', 'CASE_FULLCHAIN_TENANT_SLUG', 'TEST_TENANT_SLUG', 'TENANT_SLUG'], 'test'),
}

const RESTRICTED_ACCOUNT = {
  username: envFirst(['CASE_CREATE_FULLCHAIN_RESTRICTED_USERNAME', 'CASE_FULLCHAIN_RESTRICTED_USERNAME', 'TEST_GATE_NON_MEMBER_LOGIN', 'NON_MEMBER_LOGIN'], ''),
  password: envFirst(['CASE_CREATE_FULLCHAIN_RESTRICTED_PASSWORD', 'CASE_FULLCHAIN_RESTRICTED_PASSWORD', 'TEST_GATE_NON_MEMBER_PASSWORD', 'NON_MEMBER_PASSWORD'], ''),
  tenantSlug: envFirst(['CASE_CREATE_FULLCHAIN_RESTRICTED_TENANT_SLUG', 'CASE_FULLCHAIN_RESTRICTED_TENANT_SLUG', 'CASE_CREATE_FULLCHAIN_TENANT_SLUG', 'CASE_FULLCHAIN_TENANT_SLUG', 'TEST_TENANT_SLUG', 'TENANT_SLUG'], 'test'),
}

const PRIMARY_TOKEN = envFirst(['CASE_CREATE_FULLCHAIN_TOKEN', 'CASE_FULLCHAIN_TOKEN', 'LC_TEST_TOKEN'], '')
const PRIMARY_REFRESH_TOKEN = envFirst(['CASE_CREATE_FULLCHAIN_REFRESH_TOKEN', 'CASE_FULLCHAIN_REFRESH_TOKEN', 'LC_TEST_REFRESH_TOKEN'], '')
const PRIMARY_LAST_TENANT = envFirst(['CASE_CREATE_FULLCHAIN_LAST_TENANT', 'CASE_FULLCHAIN_LAST_TENANT', 'LC_TEST_LAST_TENANT', 'CASE_CREATE_FULLCHAIN_TENANT_SLUG'], PRIMARY_ACCOUNT.tenantSlug)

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

const CREATE_MATRIX: CreateAttempt[] = [
  {
    key: 'frontend-empty',
    label: '前端处置空态案件',
    caseTypeTitle: '全流程代理',
    procedureTitle: '前端处置 / 尚未立案',
    intendedView: 'all',
  },
  {
    key: 'nonlitigation',
    label: '非诉程序案件',
    caseTypeTitle: '阶段代理',
    procedureTitle: '非诉程序中',
    intendedView: 'nonlitigation',
  },
  {
    key: 'trial',
    label: '诉讼程序案件',
    caseTypeTitle: '阶段代理',
    procedureTitle: '诉讼中',
    intendedView: 'trial',
  },
  {
    key: 'arbitration',
    label: '仲裁程序案件',
    caseTypeTitle: '阶段代理',
    procedureTitle: '仲裁中',
    intendedView: 'arbitration',
  },
  {
    key: 'execution',
    label: '执行程序案件',
    caseTypeTitle: '全流程代理',
    procedureTitle: '已进入执行程序',
    intendedView: 'execution',
  },
  {
    key: 'terminated',
    label: '终本续管案件',
    caseTypeTitle: '阶段代理',
    procedureTitle: '已进入执行程序',
    executionPresetTitle: '终本续管案件',
    intendedView: 'terminated',
  },
  {
    key: 'matter-service',
    label: '专项服务事项案件',
    caseTypeTitle: '单一事项',
    procedureTitle: '专项服务中 / 无独立程序节点',
    intendedView: 'all',
    matterMode: true,
  },
]

test.setTimeout(15 * 60 * 1000)

function envFirst(names: string[], fallback = ''): string {
  for (const name of names) {
    const raw = process.env[name]
    if (raw == null) continue
    const value = String(raw).trim()
    if (value) return value
  }
  return fallback
}

function envBoolean(names: string[], fallback: boolean): boolean {
  const value = envFirst(names, '')
  if (!value) return fallback
  const normalized = value.trim().toLowerCase()
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false
  return fallback
}

function envNumber(names: string[], fallback: number): number {
  const value = envFirst(names, '')
  if (!value) return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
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

function toIsoString(value: unknown): string | null {
  if (!value) return null
  const date = new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function isExplicitSmokeCaseName(caseName: string): boolean {
  return SMOKE_PREFIXES.some((prefix) => caseName.startsWith(prefix))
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

  function firstByView(view: string): CaseSample | null {
    const found = normalized.find((item) => item.inferredView === view)
    return found ? {
      caseId: found.caseId,
      caseNo: found.caseNo,
      caseName: found.caseName,
      inferredView: found.inferredView,
    } : null
  }

  const primary = firstByView('execution') || normalized[0] || null

  return {
    primary: primary ? { ...primary } : null,
    execution: firstByView('execution') || primary,
    nonlitigation: firstByView('nonlitigation'),
    trial: firstByView('trial'),
    arbitration: firstByView('arbitration'),
    terminated: firstByView('terminated'),
    archived: firstByView('archived'),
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

function isArchivedCaseItem(item: Record<string, any>): boolean {
  const archiveStatus = normalizeText(item.archiveStatus).toUpperCase()
  const lifecycleStatus = normalizeText(item.lifecycleStatus).toUpperCase()
  return Boolean(normalizeText(item.archivedAt) || archiveStatus === 'ARCHIVED' || lifecycleStatus === 'ARCHIVED' || classifyCaseView(item) === 'archived')
}

function listReportFiles(rootPath: string): Array<{ filePath: string; mtimeMs: number }> {
  if (!fs.existsSync(rootPath)) return []
  const entries = fs.readdirSync(rootPath, { withFileTypes: true })
  const files: Array<{ filePath: string; mtimeMs: number }> = []
  for (const entry of entries) {
    const fullPath = path.join(rootPath, entry.name)
    if (entry.isDirectory()) {
      files.push(...listReportFiles(fullPath))
      continue
    }
    if (!entry.isFile() || entry.name !== 'report.json') continue
    const stat = fs.statSync(fullPath)
    files.push({ filePath: fullPath, mtimeMs: stat.mtimeMs })
  }
  return files
}

function loadReusableCasesFromLatestReport(): CreatedCase[] {
  const latestReport = listReportFiles(REPORT_ROOT)
    .filter((item) => path.resolve(item.filePath) !== path.resolve(REPORT_PATH))
    .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]

  if (!latestReport) return []

  try {
    const report = JSON.parse(fs.readFileSync(latestReport.filePath, 'utf8'))
    return Array.isArray(report?.createdCases)
      ? report.createdCases
        .map((entry: any) => ({
          key: normalizeText(entry?.key || entry?.pathKey),
          pathKey: normalizeText(entry?.pathKey || entry?.key),
          label: normalizeText(entry?.label),
          caseId: normalizeText(entry?.caseId),
          caseName: normalizeText(entry?.caseName),
          caseNo: normalizeText(entry?.caseNo),
          intendedView: normalizeText(entry?.intendedView) || 'all',
          createdAt: toIsoString(entry?.createdAt || report?.finishedAt || report?.startedAt) || nowIso(),
          detailUrl: normalizeText(entry?.detailUrl),
          cleanupEligible: entry?.cleanupEligible !== false,
          source: normalizeText(entry?.source) === 'reused-existing' ? 'reused-existing' : 'ui-created',
        }))
        .filter((entry: CreatedCase) => entry.caseId && entry.pathKey)
      : []
  } catch {
    return []
  }
}

function pickReusableCase(reportCases: CreatedCase[], visibleCases: Array<Record<string, any>>, attempt: CreateAttempt): CreatedCase | null {
  const now = Date.now()
  const maxAgeMs = Math.max(0, MAX_AGE_DAYS) * 24 * 60 * 60 * 1000

  const visibleById = new Map(visibleCases.map((item) => [normalizeText(item.id || item.caseId), item]))
  const matches = reportCases
    .filter((item) => item.pathKey === attempt.key || item.key === attempt.key)
    .filter((item) => {
      const visible = visibleById.get(item.caseId)
      if (!visible) return false
      if (!item.cleanupEligible) return false
      if (!isExplicitSmokeCaseName(item.caseName)) return false
      if (isArchivedCaseItem(visible)) return false
      const createdAt = toIsoString(item.createdAt || visible.createdAt)
      if (!createdAt) return false
      if (maxAgeMs > 0 && (now - Date.parse(createdAt)) > maxAgeMs) return false
      return true
    })
    .sort((left, right) => {
      const leftVisible = visibleById.get(left.caseId) || {}
      const rightVisible = visibleById.get(right.caseId) || {}
      const leftStamp = Date.parse(toIsoString(leftVisible.updatedAt || leftVisible.createdAt || left.createdAt) || '') || 0
      const rightStamp = Date.parse(toIsoString(rightVisible.updatedAt || rightVisible.createdAt || right.createdAt) || '') || 0
      return rightStamp - leftStamp
    })

  return matches[0] || null
}

async function reuseExistingCase(page: Page, attempt: CreateAttempt, report: SmokeReport, item: Record<string, any>): Promise<CreatedCase> {
  const caseId = normalizeText(item.id || item.caseId)
  const detailUrl = appUrl(`/app/cases/${caseId}/detail?tab=workbench&workspace=workbench`)
  await page.goto(detailUrl, { waitUntil: 'domcontentloaded' })
  await waitForAppShell(page)
  await captureScreenshot(page, report, `reused-${attempt.key}`)
  return {
    key: attempt.key,
    pathKey: attempt.key,
    label: attempt.label,
    caseId,
    caseName: normalizeText(item.caseName),
    caseNo: normalizeText(item.caseNo),
    intendedView: attempt.intendedView,
    createdAt: toIsoString(item.createdAt) || nowIso(),
    detailUrl,
    cleanupEligible: true,
    source: 'reused-existing',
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
    consoleWarnings: [],
    pageErrors: [],
    dialogs: [],
    apiFailures: [],
  }

  page.on('console', (message) => {
    if (message.type() === 'error') {
      state.consoleErrors.push(message.text())
    }
    if (message.type() === 'warning') {
      state.consoleWarnings.push(message.text())
    }
  })
  page.on('pageerror', (error) => {
    state.pageErrors.push(error.message)
  })
  page.on('dialog', async (dialog) => {
    state.dialogs.push(`${dialog.type()}: ${dialog.message()}`)
    await dialog.dismiss().catch(() => undefined)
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
    consoleWarnings: state.consoleWarnings.length,
    pageErrors: state.pageErrors.length,
    dialogs: state.dialogs.length,
    apiFailures: state.apiFailures.length,
  }
}

function deltaMonitor(state: MonitorState, marker: ReturnType<typeof markMonitor>): MonitorDelta {
  return {
    consoleErrors: state.consoleErrors.slice(marker.consoleErrors),
    consoleWarnings: state.consoleWarnings.slice(marker.consoleWarnings),
    pageErrors: state.pageErrors.slice(marker.pageErrors),
    dialogs: state.dialogs.slice(marker.dialogs),
    apiFailures: state.apiFailures.slice(marker.apiFailures),
  }
}

async function readTextList(page: Page, selector: string): Promise<string[]> {
  return (await page.locator(selector).allInnerTexts().catch(() => []))
    .map((item) => item.trim())
    .filter(Boolean)
}

async function snapshotUi(page: Page) {
  const bodyText = normalizeText(await page.locator('body').innerText().catch(() => ''))
  return {
    url: page.url(),
    headings: await readTextList(page, 'h1, h2, h3, h4'),
    errorBanners: await readTextList(page, '.err-banner, .error-banner'),
    emptyStates: await readTextList(page, '.empty-state, .empty-box p'),
    hasObjectObject: bodyText.includes('[object Object]'),
  }
}

async function waitForAppShell(page: Page) {
  await page.waitForLoadState('domcontentloaded')
  await page.waitForTimeout(900)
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
  report.releaseRecommendation = {
    recommended: false,
    scope: null,
  }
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

function hasBlockingFailures(delta: MonitorDelta, options: { allow403?: boolean; allow404?: string[] } = {}) {
  if (delta.pageErrors.length > 0) return true
  const allowed404 = options.allow404 || []
  const apiFailures = delta.apiFailures.filter((item) => {
    if (item.status === 401) return true
    if (item.status >= 500) return true
    if (item.status === 403 && !options.allow403) return true
    if (item.status === 404) {
      return !allowed404.some((segment) => item.pathname.includes(segment))
    }
    return false
  })
  return apiFailures.length > 0
}

function buildAttemptSeed(attempt: CreateAttempt) {
  const suffix = sanitizeFileSegment(`${RUN_ID}-${attempt.key}`).slice(-12).toUpperCase() || 'SMOKE'
  const caseName = `${envFirst(['CASE_CREATE_FULLCHAIN_SMOKE_TAG'], `SMOKE-FULLCHAIN-${RUN_ID}`)}-${attempt.key}`
  return {
    caseName,
    clientName: `${caseName}-委托人`,
    respondentName: `${caseName}-对方`,
    summary: `${caseName} 自动化黑盒样本`,
    courtName: attempt.intendedView === 'arbitration' ? '上海仲裁委员会' : '上海市浦东新区人民法院',
    docNo: `(2026)沪0101民初${suffix}号`,
    enforcementCaseNo: `(2026)沪0115执${suffix}号`,
    amount: '1000',
  }
}

function engineCard(page: Page, title: string) {
  return page.locator('.engine-card').filter({ has: page.locator('.engine-card__title', { hasText: title }) }).first()
}

async function openCreatePage(page: Page) {
  await page.goto(appUrl('/app/cases/create'), { waitUntil: 'domcontentloaded' })
  await waitForAppShell(page)
  await expect(page.getByRole('heading', { name: '新建案件' })).toBeVisible()
}

async function waitForCreateStep2(page: Page) {
  await expect(page.getByRole('heading', { name: /选择当前程序节点/ })).toBeVisible()
}

async function waitForMatterStep3(page: Page) {
  await expect(page.getByRole('heading', { name: /选取可建档主事项/ })).toBeVisible()
}

async function waitForWorkspace(page: Page) {
  await expect(page.getByRole('button', { name: /解锁重新配置|返回配置/ }).first()).toBeVisible()
}

async function unlockConfigForPreset(page: Page) {
  const unlockButton = page.getByRole('button', { name: /解锁重新配置|返回配置/ }).first()
  if (!await unlockButton.count()) return false
  await unlockButton.click()
  const confirmButton = page.getByRole('button', { name: '确认解锁' }).first()
  if (await confirmButton.count()) {
    await confirmButton.click()
  }
  await expect(page.getByRole('heading', { name: /选择当前程序节点|选取可建档主事项/ }).first()).toBeVisible({ timeout: 10000 })
  return true
}

async function ensureAddButtonClicked(page: Page, buttonRegex: RegExp) {
  const visibleInputs = await page.locator('input:visible').count()
  if (visibleInputs > 0) return
  const button = page.getByRole('button', { name: buttonRegex }).first()
  if (await button.count()) {
    await button.click()
  }
}

async function fillVisibleDateSegments(page: Page) {
  const wraps = page.locator('.dsi-wrap:visible')
  const count = await wraps.count()
  for (let i = 0; i < count; i += 1) {
    const wrap = wraps.nth(i)
    const year = wrap.locator('input.dsi-year').first()
    const month = wrap.locator('input.dsi-month').first()
    const day = wrap.locator('input.dsi-day').first()
    if (!await year.count()) continue
    if (normalizeText(await year.inputValue().catch(() => ''))) continue
    await year.fill('2026')
    if (await month.count()) await month.fill('05')
    if (await day.count()) await day.fill('24')
  }
}

async function chooseCause(page: Page) {
  const field = page.locator('.form-field--cause').first()
  if (!await field.count()) return
  const input = field.locator('input.cause-combobox__input').first()
  if (!await input.count()) return
  await input.fill('合同')
  await page.waitForTimeout(250)
  const option = field.locator('.cause-combobox__option').first()
  if (await option.count()) {
    await option.click()
    return
  }
  await input.press('ArrowDown').catch(() => undefined)
  await input.press('Enter').catch(() => undefined)
}

async function chooseLawyer(page: Page, fieldLabel: string) {
  const field = page.locator('.form-field').filter({ has: page.locator('.form-label', { hasText: fieldLabel }) }).first()
  if (!await field.count()) return
  const trigger = field.locator('.dropdown-trigger').first()
  if (!await trigger.count()) return
  await trigger.click()
  const option = field.locator('.dropdown-menu .dropdown-item').first()
  if (await option.count()) {
    await option.click()
  }
}

async function selectVisibleOptions(page: Page, attempt: CreateAttempt) {
  const selects = page.locator('select:visible')
  const count = await selects.count()
  for (let i = 0; i < count; i += 1) {
    const select = selects.nth(i)
    const meta = await select.evaluate((node) => {
      const element = node as HTMLSelectElement
      const field = element.closest('.form-field')
      return {
        value: element.value,
        disabled: element.disabled,
        label: (
          field?.querySelector('.form-label, .cpc-label, .rl-label')?.textContent
          || element.getAttribute('aria-label')
          || ''
        ).trim(),
      }
    })
    if (meta.disabled) continue
    const options = await select.locator('option').evaluateAll((nodes) => nodes.map((node) => ({
      value: (node as HTMLOptionElement).value,
      text: (node.textContent || '').trim(),
      disabled: (node as HTMLOptionElement).disabled,
    })))
    const candidates = options.filter((item) => item.value && !item.disabled)
    if (candidates.length === 0) continue
    let target = candidates[0]
    if (meta.label.includes('案件类别')) {
      if (attempt.intendedView === 'nonlitigation') {
        target = candidates.find((item) => item.text.includes('非诉')) || target
      } else if (attempt.intendedView === 'trial') {
        target = candidates.find((item) => item.text.includes('诉讼')) || target
      } else if (attempt.intendedView === 'arbitration') {
        target = candidates.find((item) => item.text.includes('仲裁')) || target
      } else {
        target = candidates.find((item) => item.text.includes('执行')) || target
      }
    }
    if (meta.value === target.value) continue
    await select.selectOption(target.value)
  }
}

async function fillVisibleInputs(page: Page, prefix: string, attempt: CreateAttempt) {
  const seed = buildAttemptSeed(attempt)
  const inputs = page.locator('input:visible')
  const count = await inputs.count()
  for (let i = 0; i < count; i += 1) {
    const input = inputs.nth(i)
    const meta = await input.evaluate((node) => {
      const element = node as HTMLInputElement
      const field = element.closest('.form-field')
      return {
        value: element.value || '',
        type: (element.getAttribute('type') || 'text').toLowerCase(),
        placeholder: element.getAttribute('placeholder') || '',
        label: (
          field?.querySelector('.form-label, .cpc-label, .rl-label')?.textContent
          || element.getAttribute('aria-label')
          || ''
        ).trim(),
        className: element.className || '',
        readOnly: element.readOnly,
        disabled: element.disabled,
      }
    })
    if (meta.disabled || meta.readOnly) continue
    if (meta.value) continue
    if (meta.type === 'hidden' || meta.type === 'checkbox' || meta.type === 'radio' || meta.type === 'file') continue
    if (meta.className.includes('dsi-seg')) continue
    if (meta.className.includes('search-input')) continue
    if (meta.label.includes('初定案由') || meta.placeholder.includes('关键字筛选')) continue
    if (meta.placeholder.includes('搜索律师')) continue

    let value = `${prefix}-填写`
    if (meta.type === 'number' || /金额|本金|利息|费用/u.test(meta.label)) {
      value = seed.amount
    } else if (meta.type === 'date') {
      value = '2026-05-24'
    } else if (meta.type === 'tel' || /手机号|电话/u.test(meta.label)) {
      value = '13800138000'
    } else if (/案件名称/u.test(meta.label)) {
      value = seed.caseName
    } else if (/执行案号/u.test(meta.label)) {
      value = seed.enforcementCaseNo
    } else if (/文书案号/u.test(meta.label)) {
      value = seed.docNo
    } else if (/执行法院|法院|作出机构/u.test(meta.label)) {
      value = seed.courtName
    } else if (/证件号码|身份证|证件号|公民身份号码/u.test(meta.label) || /身份证号码|公民身份号码/u.test(meta.placeholder)) {
      value = '11010519491231002X'
    } else if (/统一社会信用代码/u.test(meta.label)) {
      value = '91350211M000100Y43'
    } else if (/姓名|名称|户名/u.test(meta.label)) {
      value = prefix
    } else if (/履行期限/u.test(meta.label)) {
      value = '2026-05-31'
    } else if (/摘要|备注/u.test(meta.label)) {
      value = seed.summary
    }
    await input.fill(value)
  }
}

async function fillVisibleTextareas(page: Page, prefix: string) {
  const textareas = page.locator('textarea:visible')
  const count = await textareas.count()
  for (let i = 0; i < count; i += 1) {
    const textarea = textareas.nth(i)
    const meta = await textarea.evaluate((node) => {
      const element = node as HTMLTextAreaElement
      return {
        value: element.value || '',
        disabled: element.disabled,
      }
    })
    if (meta.disabled || meta.value) continue
    await textarea.fill(`${prefix} 自动化补录说明`)
  }
}

async function collectFieldErrors(page: Page) {
  return readTextList(page, '.field-error-msg, .validation-list li, .validation-item, .toast, .err-banner, .error-banner')
}

async function fillStep1(page: Page, prefix: string, attempt: CreateAttempt) {
  await ensureAddButtonClicked(page, /新增委托人/)
  await fillVisibleDateSegments(page)
  await selectVisibleOptions(page, attempt)
  await fillVisibleInputs(page, `${prefix}-委托人`, attempt)
  await selectVisibleOptions(page, attempt)
  await fillVisibleTextareas(page, `${prefix}-委托人`)
  await page.getByRole('button', { name: /下一步/ }).click()
  const target = page.getByRole('button', { name: /新增对方当事人/ }).first()
  if (!await target.count()) {
    const errors = await collectFieldErrors(page)
    throw new Error(`step1 blocked: ${errors.join(' | ') || 'unknown validation error'}`)
  }
  await expect(target).toBeVisible({ timeout: 10000 })
}

async function fillStep2(page: Page, prefix: string, attempt: CreateAttempt) {
  await ensureAddButtonClicked(page, /新增对方当事人/)
  await fillVisibleDateSegments(page)
  await selectVisibleOptions(page, attempt)
  await fillVisibleInputs(page, `${prefix}-对方`, attempt)
  await selectVisibleOptions(page, attempt)
  await fillVisibleTextareas(page, `${prefix}-对方`)
  await page.getByRole('button', { name: /下一步/ }).click()
  const target = page.locator('.form-field').filter({ has: page.locator('.form-label', { hasText: '案件类别' }) }).first()
  if (!await target.count()) {
    const errors = await collectFieldErrors(page)
    throw new Error(`step2 blocked: ${errors.join(' | ') || 'unknown validation error'}`)
  }
  await expect(target).toBeVisible({ timeout: 10000 })
}

async function prepareStep3(page: Page, prefix: string, attempt: CreateAttempt) {
  await fillVisibleDateSegments(page)
  await selectVisibleOptions(page, attempt)
  await chooseCause(page)
  await fillVisibleInputs(page, prefix, attempt)
  await fillVisibleTextareas(page, prefix)
  await selectVisibleOptions(page, attempt)
  await chooseLawyer(page, '案源律师')
}

async function submitCreate(page: Page, prefix: string, attempt: CreateAttempt) {
  for (let pass = 0; pass < 2; pass += 1) {
    await prepareStep3(page, prefix, attempt)
    await page.getByRole('button', { name: /完成填报，(?:进行预览确认|预览并创建案件)/ }).click()
    const drawer = page.locator('.checkout-drawer').first()
    await expect(drawer).toBeVisible({ timeout: 10000 })
    const submitButton = drawer.getByRole('button', { name: /^(正式创建案件|提交收案审核|创建案件)$/ }).first()
    if (await submitButton.count()) {
      await submitButton.click()
      await page.waitForURL(/\/app\/cases\/CASE-[A-Z0-9]+\/detail/, { timeout: 30000 })
      await waitForAppShell(page)
      return
    }
  }
  const errors = await collectFieldErrors(page)
  throw new Error(`step3 blocked: ${errors.join(' | ') || 'preview did not open checkout'}`)
}

async function configureCreatePath(page: Page, attempt: CreateAttempt) {
  await openCreatePage(page)
  const caseTypeCard = engineCard(page, attempt.caseTypeTitle)
  if (!await caseTypeCard.count()) {
    throw new Error(`blocked: missing case type card ${attempt.caseTypeTitle}`)
  }
  if (normalizeText(await caseTypeCard.getAttribute('aria-disabled')) === 'true') {
    throw new Error(`blocked: case type disabled ${attempt.caseTypeTitle}`)
  }
  await caseTypeCard.click()
  await waitForCreateStep2(page)

  const procedureCard = engineCard(page, attempt.procedureTitle)
  if (!await procedureCard.count()) {
    throw new Error(`blocked: missing procedure card ${attempt.procedureTitle}`)
  }
  if (normalizeText(await procedureCard.getAttribute('aria-disabled')) === 'true') {
    throw new Error(`blocked: procedure card disabled ${attempt.procedureTitle}`)
  }
  await procedureCard.click()

  if (attempt.matterMode) {
    await waitForMatterStep3(page)
    const matterSection = page.locator('section.config-section').filter({ has: page.getByRole('heading', { name: /选取可建档主事项/ }) }).first()
    await expect(matterSection).toBeVisible({ timeout: 10000 })
    const matterCard = matterSection.locator('.engine-card').filter({ has: page.locator('.engine-card__title') }).first()
    if (!await matterCard.count()) {
      throw new Error('blocked: no matter card available for 单一事项')
    }
    await matterCard.click()
  }

  if (attempt.executionPresetTitle) {
    const presetSection = page.locator('.config-section__preset').filter({ has: page.locator('.config-section__preset-title', { hasText: '执行阶段预设' }) }).first()
    if (!await presetSection.isVisible().catch(() => false)) {
      await unlockConfigForPreset(page)
    }
    await expect(presetSection).toBeVisible({ timeout: 10000 })
    const presetCard = presetSection.locator('.engine-card').filter({ has: page.locator('.engine-card__title', { hasText: attempt.executionPresetTitle }) }).first()
    if (!await presetCard.count()) {
      throw new Error(`blocked: missing execution preset ${attempt.executionPresetTitle}`)
    }
    await presetCard.click()
  }

  await waitForWorkspace(page)
}

async function createCaseViaUi(page: Page, attempt: CreateAttempt, report: SmokeReport): Promise<CreatedCase> {
  const seed = buildAttemptSeed(attempt)
  await configureCreatePath(page, attempt)
  await fillStep1(page, seed.clientName, attempt)
  await fillStep2(page, seed.respondentName, attempt)
  await submitCreate(page, seed.caseName, attempt)

  const url = page.url()
  const caseId = normalizeText(url.match(/CASE-[A-Z0-9]+/)?.[0])
  if (!caseId) {
    throw new Error(`create succeeded but case id missing from url: ${url}`)
  }

  await captureScreenshot(page, report, `created-${attempt.key}`)
  return {
    key: attempt.key,
    pathKey: attempt.key,
    label: attempt.label,
    caseId,
    caseName: seed.caseName,
    caseNo: normalizeText(await page.locator('body').innerText().then((text) => text.match(/[（(]\d{4}[)）][^\n]{0,20}号/)?.[0] || '').catch(() => '')),
    intendedView: attempt.intendedView,
    createdAt: nowIso(),
    detailUrl: url,
    cleanupEligible: true,
    source: 'ui-created',
  }
}

async function runRequiredValidationProbe(page: Page) {
  await configureCreatePath(page, CREATE_MATRIX[0])
  await page.getByRole('button', { name: /下一步/ }).click()
  await page.waitForTimeout(500)
  const errors = await collectFieldErrors(page)
  const stillOnStep1 = await page.getByRole('button', { name: /新增委托人/ }).first().isVisible().catch(() => false)
  return {
    stillOnStep1,
    errors,
  }
}

function buildCreatedSampleMap(createdCases: CreatedCase[]): Record<string, CaseSample | null> {
  const byKey = (key: string): CaseSample | null => {
    const found = createdCases.find((item) => item.key === key)
    return found ? {
      caseId: found.caseId,
      caseNo: found.caseNo,
      caseName: found.caseName,
      inferredView: found.intendedView,
    } : null
  }
  return {
    primary: byKey('execution') || byKey('trial') || createdCases[0] ? {
      caseId: createdCases[0]?.caseId || '',
      caseNo: createdCases[0]?.caseNo || '',
      caseName: createdCases[0]?.caseName || '',
      inferredView: createdCases[0]?.intendedView || 'all',
    } : null,
    execution: byKey('execution'),
    nonlitigation: byKey('nonlitigation'),
    trial: byKey('trial'),
    arbitration: byKey('arbitration'),
    terminated: byKey('terminated'),
    archived: null,
  }
}

function mergeSamples(createdCases: CreatedCase[], discovered: Record<string, CaseSample | null>) {
  const created = buildCreatedSampleMap(createdCases)
  return {
    primary: created.execution || created.trial || created.primary || discovered.primary,
    execution: created.execution || discovered.execution,
    nonlitigation: created.nonlitigation || discovered.nonlitigation,
    trial: created.trial || discovered.trial,
    arbitration: created.arbitration || discovered.arbitration,
    terminated: created.terminated || discovered.terminated,
    archived: discovered.archived,
  }
}

async function openCaseTab(page: Page, caseId: string, tab: string, extraQuery = '') {
  const separator = extraQuery ? '&' : ''
  await page.goto(appUrl(`/app/cases/${caseId}/detail?tab=${tab}${separator}${extraQuery}`), { waitUntil: 'domcontentloaded' })
  await waitForAppShell(page)
  return snapshotUi(page)
}

async function runRestrictedBoundary(browser: Browser, request: APIRequestContext, report: SmokeReport) {
  if (!RESTRICTED_ACCOUNT.username || !RESTRICTED_ACCOUNT.password) {
    report.steps.push({
      key: 'permission-boundary',
      status: 'blocked',
      details: { reason: '缺少 CASE_CREATE_FULLCHAIN_RESTRICTED_USERNAME / CASE_CREATE_FULLCHAIN_RESTRICTED_PASSWORD' },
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
    await captureScreenshot(page, report, 'permission-boundary-mine-cases')
    const detail = await snapshotUi(page)
    const delta = deltaMonitor(monitor, marker)
    report.steps.push({
      key: 'permission-boundary',
      status: hasBlockingFailures(delta, { allow403: true }) ? 'failed' : 'passed',
      details: { ...detail, monitor: delta },
    })
  } finally {
    await context.close()
  }
}

test('smoke: 从新建案件开始的多类型案件全链路', async ({ page, request, browser }) => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true })

  const report: SmokeReport = {
    startedAt: nowIso(),
    finishedAt: null,
    status: 'blocked',
    baseUrl: BASE_URL,
    apiProxyTarget: API_PROXY_TARGET,
    smokeTag: envFirst(['CASE_CREATE_FULLCHAIN_SMOKE_TAG'], `SMOKE-FULLCHAIN-${RUN_ID}`),
    auth: {},
    createdCases: [],
    createdSubjects: [],
    createdAssets: [],
    createdEvidence: [],
    createdTasks: [],
    samples: { modifiedFiles: MODIFIED_FILES },
    steps: [],
    screenshots: [],
    summary: { passed: 0, failed: 0, blocked: 0 },
    releaseRecommendation: { recommended: false, scope: null },
  }

  const monitor = startPageMonitor(page)
  const failures: string[] = []
  let session: AuthSession | null = null

  async function runStep(key: string, handler: () => Promise<Record<string, unknown>>, options: { allow403?: boolean; allow404?: string[] } = {}) {
    const marker = markMonitor(monitor)
    try {
      const details = await handler()
      const delta = deltaMonitor(monitor, marker)
      if (hasBlockingFailures(delta, options)) {
        throw new Error(`monitor failures: ${JSON.stringify(delta)}`)
      }
      report.steps.push({ key, status: 'passed', details: { ...details, monitor: delta } })
    } catch (error) {
      const delta = deltaMonitor(monitor, marker)
      const message = error instanceof Error ? error.message : String(error)
      if (message.startsWith('blocked:')) {
        report.steps.push({ key, status: 'blocked', details: { reason: message.slice('blocked:'.length).trim(), monitor: delta } })
        return
      }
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
        reason: '缺少 CASE_CREATE_FULLCHAIN_TOKEN，且未提供 CASE_CREATE_FULLCHAIN_USERNAME / CASE_CREATE_FULLCHAIN_PASSWORD',
      }
      report.steps.push({ key: 'auth', status: 'blocked', details: report.auth })
      await runRestrictedBoundary(browser, request, report)
      return
    }

    await seedSession(page, session)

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

    await runStep('case-create-required-validation', async () => {
      const detail = await runRequiredValidationProbe(page)
      return {
        ...detail,
        errorCount: detail.errors.length,
      }
    })

    const reusePool = REUSE_EXISTING ? await fetchVisibleCases(request, session.token) : []
    const recentReusableCases = REUSE_EXISTING ? loadReusableCasesFromLatestReport() : []

    for (const attempt of CREATE_MATRIX) {
      await runStep(`create-${attempt.key}`, async () => {
        const reusable = REUSE_EXISTING ? pickReusableCase(recentReusableCases, reusePool, attempt) : null
        const created = reusable
          ? await reuseExistingCase(page, attempt, report, reusable)
          : await createCaseViaUi(page, attempt, report)
        report.createdCases.push(created)
        return created
      })
    }

    const visibleCases = await fetchVisibleCases(request, session.token)
    const discoveredSamples = pickCaseSamples(visibleCases)
    const samples = mergeSamples(report.createdCases, discoveredSamples)
    report.samples = {
      ...report.samples,
      totalVisibleCases: visibleCases.length,
      primary: samples.primary,
      execution: samples.execution,
      nonlitigation: samples.nonlitigation,
      trial: samples.trial,
      arbitration: samples.arbitration,
      terminated: samples.terminated,
      archived: samples.archived,
    }

    if (report.createdCases.length > 0) {
      await runStep('case-center-created-cases-visible', async () => {
        await page.goto(appUrl('/app/cases?view=all&scope=tenant'), { waitUntil: 'domcontentloaded' })
        await waitForAppShell(page)
        const bodyText = normalizeText(await page.locator('body').innerText())
        const visibleNames = report.createdCases.filter((item) => bodyText.includes(item.caseName)).map((item) => item.caseName)
        await captureScreenshot(page, report, 'case-center-created-cases')
        if (visibleNames.length === 0) {
          throw new Error('none of the created smoke cases are visible in case center')
        }
        return {
          visibleNames,
          createdCaseCount: report.createdCases.length,
        }
      })
    }

    const primaryCase = samples.execution?.caseId || samples.primary?.caseId
    if (!primaryCase) {
      report.steps.push({
        key: 'created-case-primary',
        status: 'blocked',
        details: { reason: '未创建且未发现可访问的主链案件样本' },
      })
    } else {
      await runStep('created-case-workbench', async () => {
        const detail = await openCaseTab(page, primaryCase, 'workbench', 'workspace=workbench')
        await captureScreenshot(page, report, 'created-case-workbench')
        return detail
      })

      await runStep('created-case-funds-overview', async () => {
        const marker = markMonitor(monitor)
        await page.goto(appUrl(`/app/cases/${primaryCase}/detail?tab=funds&view=overview`), { waitUntil: 'domcontentloaded' })
        await waitForAppShell(page)
        await captureScreenshot(page, report, 'created-case-funds-overview')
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

      await runStep('created-case-investigation', async () => {
        const detail = await openCaseTab(page, primaryCase, 'investigation')
        await captureScreenshot(page, report, 'created-case-investigation')
        return detail
      })

      await runStep('created-case-property', async () => {
        const detail = await openCaseTab(page, primaryCase, 'property')
        await captureScreenshot(page, report, 'created-case-property')
        return detail
      })

      await runStep('created-case-evidence', async () => {
        const detail = await openCaseTab(page, primaryCase, 'evidence')
        await captureScreenshot(page, report, 'created-case-evidence')
        return detail
      })

      await runStep('created-case-files', async () => {
        const detail = await openCaseTab(page, primaryCase, 'files')
        await captureScreenshot(page, report, 'created-case-files')
        return detail
      })

      await runStep('created-case-tasks', async () => {
        const detail = await openCaseTab(page, primaryCase, 'tasks')
        await captureScreenshot(page, report, 'created-case-tasks')
        return detail
      })

      await runStep('created-case-archive', async () => {
        const detail = await openCaseTab(page, primaryCase, 'archive')
        await captureScreenshot(page, report, 'created-case-archive')
        return detail
      })

      await runStep('created-case-api-smoke', async () => {
        const apiResults = await runCaseApiSmoke(request, session.token, primaryCase)
        return { caseId: primaryCase, apiResults }
      })
    }

    const proceedingTargets = [
      { key: 'execution', sample: samples.execution },
      { key: 'nonlitigation', sample: samples.nonlitigation },
      { key: 'trial', sample: samples.trial },
      { key: 'arbitration', sample: samples.arbitration },
      { key: 'terminated', sample: samples.terminated },
    ]

    for (const target of proceedingTargets) {
      if (!target.sample?.caseId) {
        report.steps.push({
          key: `proceedings-${target.key}`,
          status: 'blocked',
          details: { reason: `未创建且未发现 ${target.key} 样本案件` },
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
      await runStep('mobile-created-case-detail', async () => {
        await page.setViewportSize({ width: 390, height: 844 })
        const detail = await openCaseTab(page, primaryCase, 'workbench', 'workspace=workbench')
        await captureScreenshot(page, report, 'mobile-created-case-detail')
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