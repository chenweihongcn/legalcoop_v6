#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const REPORT_ROOT = path.join(WEB_ROOT, 'artifacts', 'playwright', 'case-create-fullchain-blackbox')
const DEFAULT_PREFIXES = ['SMOKE-FULLCHAIN-', 'SMOKE-CREATE-FULLCHAIN-', 'SMOKE-CASE-CREATE-']
const DEFAULT_PAGE_SIZE = 120
const DEFAULT_MAX_PAGES = 20
const SUPPORTED_MUTATION_MODES = new Set(['archive'])
const UNSUPPORTED_MUTATION_MODES = new Set(['void', 'soft-delete'])
const WARNING_SEVERITIES = ['info', 'warning', 'error']
const WARNING_CATEGORIES = [
  'optional-api-404',
  'core-api-error',
  'permission-denied',
  'unauthorized',
  'backend-500',
  'known-environment-issue',
  'empty-or-no-data',
  'unknown-warning',
]
const OPTIONAL_WARNING_ENDPOINTS = new Set([
  'claim-items',
  'interest-rule-sets',
  'interest-events',
  'delay-interest-rule',
  'delay-interest-debts',
  'delay-interest-payments',
  'delay-interest-calc-runs',
])
const REQUIRED_LINKED_SCAN_ENDPOINTS = new Set([
  'case-subjects',
  'documents',
  'evidences',
  'clues',
  'assets',
  'tasks',
  'alerts',
  'timeline',
  'proceedings',
  'funds-summary',
  'fund-transactions',
  'fund-allocations',
])
const CORE_CASE_ENDPOINTS = new Set([
  'case-summary',
  'archive-readiness',
  'archive-statistics',
  'archive-snapshots',
])
const LINKED_SCAN_KNOWN_ISSUES = Object.freeze([
  {
    code: 'STATEMENT_ACCOUNTS_SCHEMA_GAP',
    severity: 'warning',
    scope: 'environment',
    message: 'statement-accounts 缺表问题是当前环境已知问题；本轮 cleanup-report 只读治理扫描不会访问该接口，也不会将其混入可清理判断。',
  },
])

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const baseUrl = normalizeBaseUrl(
    options.baseUrl
      || envFirst(['CASE_CREATE_CLEANUP_BASE_URL', 'CASE_CREATE_FULLCHAIN_API_PROXY_TARGET', 'CASE_FULLCHAIN_API_PROXY_TARGET', 'API_PROXY_TARGET', 'TEST_BASE_URL'], 'https://test.legalcoop.cn'),
  )
  const prefixes = options.prefixes.length ? options.prefixes : DEFAULT_PREFIXES
  const filters = {
    before: parseDateBoundary(options.before, 'before'),
    after: parseDateBoundary(options.after, 'after'),
  }

  const reportPath = resolveReportPath(options.report)
  const sourceReport = reportPath ? readJsonFile(reportPath) : null
  const token = await resolveTenantToken(baseUrl)

  const reportTargets = sourceReport
    ? normalizeReportTargets(sourceReport, reportPath, prefixes)
    : []

  const historyScan = await fetchHistoricalSmokeCases(baseUrl, token, prefixes, filters, {
    pageSize: options.pageSize,
    maxPages: options.maxPages,
  })

  const targetMap = new Map()
  const sourceScope = reportTargets.length ? 'report' : 'prefix-query'
  const seedTargets = sourceScope === 'report' ? reportTargets : historyScan.items
  for (const target of seedTargets) {
    if (!target?.caseId) continue
    targetMap.set(target.caseId, target)
  }

  const items = []
  for (const target of targetMap.values()) {
    items.push(await inspectTargetCase(baseUrl, token, target, prefixes, filters, { scanLinked: options.scanLinked }))
  }

  const mutationResults = []
  if (options.mode !== 'dry-run') {
    for (const item of items) {
      mutationResults.push(await mutateCaseIfRequested(baseUrl, token, options.mode, item, reportPath))
    }
  }

  const finalItems = items.map((item) => {
    const mutation = mutationResults.find((entry) => entry.caseId === item.caseId)
    return mutation ? { ...item, mutation } : item
  })

  const cleanupReport = buildCleanupReport({
    options,
    baseUrl,
    prefixes,
    reportPath,
    sourceReport,
    sourceScope,
    filters,
    historyScan,
    suggestionSeedItems: sourceScope === 'report' ? finalItems : historyScan.items,
    items: finalItems,
  })

  const outputPath = resolveCleanupReportPath(options.output, reportPath)
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, `${JSON.stringify(cleanupReport, null, 2)}\n`, 'utf8')

  console.log(JSON.stringify({
    mode: cleanupReport.mode,
    status: cleanupReport.status,
    sourceReport: cleanupReport.sourceReport,
    casesFound: cleanupReport.casesFound,
    casesEligibleForCleanup: cleanupReport.casesEligibleForCleanup,
    willModify: cleanupReport.willModify,
    scanLinked: cleanupReport.linkedObjectScan.enabled,
    linkedScanWarnings: cleanupReport.linkedObjectScan.summary?.warningsCount || 0,
    warningSummary: cleanupReport.warningSummary,
    ciDecision: cleanupReport.ciDecision,
    cleanupReportPath: path.relative(WEB_ROOT, outputPath).replace(/\\/g, '/'),
    items: cleanupReport.items.map((item) => ({
      caseId: item.caseId,
      caseNo: item.caseNo,
      caseName: item.caseName,
      pathType: item.pathKey,
      action: item.action,
    })),
  }, null, 2))

  if (cleanupReport.ciDecision?.shouldFail) {
    process.exitCode = cleanupReport.ciDecision.exitCode || 1
  }
}

function parseArgs(argv) {
  const options = {
    mode: 'dry-run',
    report: '',
    prefixes: [],
    before: '',
    after: '',
    output: '',
    baseUrl: '',
    pageSize: DEFAULT_PAGE_SIZE,
    maxPages: DEFAULT_MAX_PAGES,
    scanLinked: false,
  }

  for (const arg of argv) {
    if (arg === '--dry-run') {
      options.mode = 'dry-run'
      continue
    }
    if (arg.startsWith('--mode=')) {
      options.mode = normalizeText(arg.slice('--mode='.length)).toLowerCase() || 'dry-run'
      continue
    }
    if (arg.startsWith('--report=')) {
      options.report = arg.slice('--report='.length)
      continue
    }
    if (arg.startsWith('--prefix=')) {
      options.prefixes.push(...splitList(arg.slice('--prefix='.length)))
      continue
    }
    if (arg.startsWith('--before=')) {
      options.before = arg.slice('--before='.length)
      continue
    }
    if (arg.startsWith('--after=')) {
      options.after = arg.slice('--after='.length)
      continue
    }
    if (arg.startsWith('--output=')) {
      options.output = arg.slice('--output='.length)
      continue
    }
    if (arg.startsWith('--base-url=')) {
      options.baseUrl = arg.slice('--base-url='.length)
      continue
    }
    if (arg.startsWith('--page-size=')) {
      options.pageSize = clampPositiveInteger(arg.slice('--page-size='.length), DEFAULT_PAGE_SIZE)
      continue
    }
    if (arg.startsWith('--max-pages=')) {
      options.maxPages = clampPositiveInteger(arg.slice('--max-pages='.length), DEFAULT_MAX_PAGES)
      continue
    }
    if (arg === '--scan-linked') {
      options.scanLinked = true
      continue
    }
    if (arg.startsWith('--scan-linked=')) {
      options.scanLinked = parseBooleanFlag(arg.slice('--scan-linked='.length), true)
      continue
    }
  }

  if (!options.mode) options.mode = 'dry-run'
  return options
}

function splitList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function clampPositiveInteger(value, fallback) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

function parseBooleanFlag(value, fallback) {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return fallback
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false
  return fallback
}

function envFirst(names, fallback = '') {
  for (const name of names) {
    const raw = process.env[name]
    if (raw == null) continue
    const value = String(raw).trim()
    if (value) return value
  }
  return fallback
}

function normalizeText(value) {
  return String(value || '').trim()
}

function normalizeBaseUrl(value) {
  const text = normalizeText(value)
  return text ? text.replace(/\/+$/, '') : 'https://test.legalcoop.cn'
}

function parseDateBoundary(value, mode) {
  const text = normalizeText(value)
  if (!text) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new Error(`invalid ${mode} date, expected YYYY-MM-DD: ${text}`)
  }
  const stamp = `${text}T00:00:00.000Z`
  const date = new Date(stamp)
  if (Number.isNaN(date.getTime())) {
    throw new Error(`invalid ${mode} date: ${text}`)
  }
  return date.toISOString()
}

function resolveReportPath(input) {
  const raw = normalizeText(input)
  if (!raw) {
    return findLatestReport(REPORT_ROOT)
  }

  const directCandidates = [
    path.resolve(process.cwd(), raw),
    path.resolve(WEB_ROOT, raw),
  ]
  for (const candidate of directCandidates) {
    if (isFile(candidate)) return candidate
  }

  const byBasename = findReportsByBasename(REPORT_ROOT, path.basename(raw))
  if (byBasename.length) return byBasename[0]
  throw new Error(`report not found: ${raw}`)
}

function resolveCleanupReportPath(output, reportPath) {
  const explicit = normalizeText(output)
  if (explicit) return path.resolve(process.cwd(), explicit)
  if (reportPath) return path.join(path.dirname(reportPath), 'cleanup-report.json')
  const stamp = new Date().toISOString().replace(/[-:.]/g, '').replace('T', '-').slice(0, 15)
  return path.join(REPORT_ROOT, 'cleanup', stamp, 'cleanup-report.json')
}

function findLatestReport(rootPath) {
  const reports = findReportsByBasename(rootPath, 'report.json')
  return reports[0] || null
}

function findReportsByBasename(rootPath, basename) {
  const matches = []
  walkFiles(rootPath, (filePath) => {
    if (path.basename(filePath) !== basename) return
    const stat = fs.statSync(filePath)
    matches.push({ filePath, mtimeMs: stat.mtimeMs })
  })
  return matches.sort((left, right) => right.mtimeMs - left.mtimeMs).map((item) => item.filePath)
}

function walkFiles(rootPath, visit) {
  if (!fs.existsSync(rootPath)) return
  const entries = fs.readdirSync(rootPath, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(rootPath, entry.name)
    if (entry.isDirectory()) {
      walkFiles(fullPath, visit)
      continue
    }
    if (entry.isFile()) visit(fullPath)
  }
}

function isFile(filePath) {
  try {
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function unwrapBody(body) {
  if (body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'data')) {
    return body.data
  }
  return body
}

function extractItems(payload) {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.items)) return payload.items
  if (Array.isArray(payload?.records)) return payload.records
  return []
}

function toIsoString(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function matchesPrefixes(caseName, prefixes) {
  const name = normalizeText(caseName)
  return prefixes.filter((prefix) => name.startsWith(prefix))
}

function isExplicitSmokeCase(caseName, prefixes) {
  return matchesPrefixes(caseName, prefixes).length > 0
}

function inferPathKey(entry) {
  const direct = normalizeText(entry?.pathKey || entry?.key)
  if (direct) return direct
  const caseName = normalizeText(entry?.caseName)
  for (const key of ['frontend-empty', 'nonlitigation', 'trial', 'arbitration', 'execution', 'terminated', 'matter-service']) {
    if (caseName.includes(`-${key}`)) return key
  }
  return 'unknown'
}

function normalizeReportTargets(report, reportPath, prefixes) {
  const reportBaseUrl = normalizeBaseUrl(report?.baseUrl || 'https://test.legalcoop.cn')
  const screenshotMap = new Map()
  for (const screenshot of Array.isArray(report?.screenshots) ? report.screenshots : []) {
    const normalized = normalizeText(screenshot)
    if (!normalized) continue
    for (const key of ['frontend-empty', 'nonlitigation', 'trial', 'arbitration', 'execution', 'terminated', 'matter-service']) {
      if (!normalized.includes(key)) continue
      const list = screenshotMap.get(key) || []
      list.push(normalized)
      screenshotMap.set(key, list)
    }
  }

  return (Array.isArray(report?.createdCases) ? report.createdCases : [])
    .map((entry) => {
      const caseId = normalizeText(entry?.caseId)
      const caseName = normalizeText(entry?.caseName)
      const pathKey = inferPathKey(entry)
      return {
        caseId,
        caseNo: normalizeText(entry?.caseNo),
        caseName,
        pathKey,
        createdAt: toIsoString(entry?.createdAt || report?.finishedAt || report?.startedAt),
        detailUrl: normalizeText(entry?.detailUrl) || `${reportBaseUrl}/app/cases/${caseId}/detail?tab=workbench&workspace=workbench`,
        cleanupEligible: entry?.cleanupEligible !== false && isExplicitSmokeCase(caseName, prefixes),
        source: 'report',
        sourceReport: reportPath,
        screenshots: screenshotMap.get(pathKey) || [],
      }
    })
    .filter((item) => item.caseId)
}

async function resolveTenantToken(baseUrl) {
  const existingToken = envFirst(['CASE_CREATE_CLEANUP_TOKEN', 'CASE_CREATE_FULLCHAIN_TOKEN', 'CASE_FULLCHAIN_TOKEN', 'LC_TEST_TOKEN'], '')
  if (existingToken) return existingToken

  const username = envFirst(['CASE_CREATE_CLEANUP_USERNAME', 'CASE_CREATE_FULLCHAIN_USERNAME', 'CASE_FULLCHAIN_USERNAME', 'TEST_GATE_BUSINESS_LEAD_LOGIN', 'BUSINESS_LEAD_LOGIN'], 'panxueliang')
  const password = envFirst(['CASE_CREATE_CLEANUP_PASSWORD', 'CASE_CREATE_FULLCHAIN_PASSWORD', 'CASE_FULLCHAIN_PASSWORD', 'TEST_GATE_BUSINESS_LEAD_PASSWORD', 'BUSINESS_LEAD_PASSWORD'], '')
  const tenantSlug = envFirst(['CASE_CREATE_CLEANUP_TENANT_SLUG', 'CASE_CREATE_FULLCHAIN_TENANT_SLUG', 'CASE_FULLCHAIN_TENANT_SLUG', 'TEST_TENANT_SLUG', 'TENANT_SLUG'], 'test')
  if (!username || !password) {
    throw new Error('missing cleanup auth: provide CASE_CREATE_CLEANUP_TOKEN or CASE_CREATE_CLEANUP_USERNAME / CASE_CREATE_CLEANUP_PASSWORD')
  }

  const response = await requestJson(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    body: {
      identifier: username,
      username,
      password,
      tenantSlug,
    },
  })
  const token = normalizeText(response.data?.accessToken || response.data?.token || response.data?.data?.accessToken || response.data?.data?.token)
  if (!token) {
    throw new Error(`cleanup login failed: ${normalizeText(response.data?.message || response.text || response.status)}`)
  }
  return token
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })

  let data = null
  let text = ''
  try {
    data = await response.json()
  } catch {
    text = await response.text().catch(() => '')
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
    text,
  }
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function cloneSignalEntries(entries) {
  return entries.map((entry) => ({ ...entry }))
}

function createCountMap(keys, initialValue = 0) {
  return Object.fromEntries(keys.map((key) => [key, initialValue]))
}

function findReportStep(report, key) {
  return (Array.isArray(report?.steps) ? report.steps : []).find((step) => step?.key === key) || null
}

function isOptionalWarningEndpoint(endpoint, pathName) {
  const endpointName = normalizeText(endpoint)
  const pathText = normalizeText(pathName)
  if (OPTIONAL_WARNING_ENDPOINTS.has(endpointName)) return true
  return /claim-items|interest-rule-sets|interest-events|delay-interest/.test(pathText)
}

function isCoreWarningEndpoint(endpoint) {
  return CORE_CASE_ENDPOINTS.has(normalizeText(endpoint))
}

function isDecisionRequiredEndpoint(endpoint) {
  const endpointName = normalizeText(endpoint)
  return isCoreWarningEndpoint(endpointName) || REQUIRED_LINKED_SCAN_ENDPOINTS.has(endpointName)
}

function buildSignalMessage(entry) {
  return normalizeText(entry?.message || entry?.reason || entry?.detail || entry?.text || '')
}

function buildCaseInspectionWarnings(caseId, responses) {
  return responses
    .filter((entry) => !entry.response.ok)
    .map((entry) => ({
      code: 'CORE_ENDPOINT_UNAVAILABLE',
      endpoint: entry.endpoint,
      path: entry.path,
      status: entry.response.status,
      message: normalizeText(entry.response.data?.message || entry.response.text || `status ${entry.response.status}`),
      fallbackApplied: false,
      caseId,
    }))
}

function normalizeWarningEntry(entry) {
  const status = Number.isFinite(Number(entry?.status)) ? Number(entry.status) : null
  const endpointName = normalizeText(entry?.endpoint)
  const endpointPath = normalizeText(entry?.path || entry?.endpoint)
  const message = buildSignalMessage(entry)
  const optionalEndpoint = isOptionalWarningEndpoint(endpointName, endpointPath)
  const decisionRequiredEndpoint = isDecisionRequiredEndpoint(endpointName)
  const fallbackApplied = Boolean(entry?.fallbackApplied)
  const requestFailed = normalizeText(entry?.code).toUpperCase() === 'LINKED_SCAN_REQUEST_FAILED'

  let category = 'unknown-warning'
  let severity = 'warning'
  let recommendation = 'manual-review'
  let affectsCleanupDecision = false
  let isBlocking = false
  let requiresBackendGovernance = false
  let canIgnoreForCurrentConclusion = false

  if (status === 401) {
    category = 'unauthorized'
    severity = 'error'
    recommendation = 'refresh-or-inject-valid-token'
    affectsCleanupDecision = true
    isBlocking = true
  } else if (status === 403) {
    category = 'permission-denied'
    severity = 'warning'
    recommendation = 'verify-current-token-scope'
    affectsCleanupDecision = true
  } else if (status === 404 && optionalEndpoint) {
    category = 'optional-api-404'
    severity = 'info'
    recommendation = 'treat-as-empty-for-cleanup-scan'
    canIgnoreForCurrentConclusion = true
  } else if (status != null && status >= 500) {
    category = 'backend-500'
    severity = 'error'
    recommendation = 'investigate-backend-or-environment'
    affectsCleanupDecision = decisionRequiredEndpoint
    isBlocking = decisionRequiredEndpoint
    requiresBackendGovernance = true
    canIgnoreForCurrentConclusion = !decisionRequiredEndpoint
  } else if (status === 404 && decisionRequiredEndpoint) {
    category = 'core-api-error'
    severity = 'error'
    recommendation = 'block-cleanup-decision-for-this-case'
    affectsCleanupDecision = true
    isBlocking = true
  } else if (requestFailed && decisionRequiredEndpoint) {
    category = 'core-api-error'
    severity = 'error'
    recommendation = 'block-cleanup-decision-for-this-case'
    affectsCleanupDecision = true
    isBlocking = true
  } else if (requestFailed && optionalEndpoint) {
    category = 'unknown-warning'
    severity = 'warning'
    recommendation = 'manual-review'
  } else if (decisionRequiredEndpoint && status != null && status >= 400) {
    category = 'core-api-error'
    severity = 'error'
    recommendation = 'block-cleanup-decision-for-this-case'
    affectsCleanupDecision = true
    isBlocking = true
  } else if (normalizeText(entry?.code).toUpperCase() === 'EMPTY_OR_NO_DATA') {
    category = 'empty-or-no-data'
    severity = 'info'
    recommendation = 'no-action'
    canIgnoreForCurrentConclusion = true
  }

  return {
    caseId: normalizeText(entry?.caseId),
    caseNo: normalizeText(entry?.caseNo),
    caseName: normalizeText(entry?.caseName),
    pathKey: normalizeText(entry?.pathKey),
    code: normalizeText(entry?.code) || 'WARNING',
    category,
    severity,
    endpoint: endpointPath,
    endpointName,
    status,
    message,
    fallbackApplied,
    affectsCleanupDecision,
    isBlocking,
    recommendation,
    requiresBackendGovernance,
    canIgnoreForCurrentConclusion,
  }
}

function normalizeKnownIssueEntry(entry) {
  return {
    code: normalizeText(entry?.code) || 'KNOWN_ISSUE',
    category: 'known-environment-issue',
    severity: normalizeText(entry?.severity) || 'warning',
    scope: normalizeText(entry?.scope) || 'environment',
    message: buildSignalMessage(entry),
    affectsCleanupDecision: false,
    isBlocking: false,
    recommendation: 'track-separately-do-not-mix-with-cleanup',
    requiresBackendGovernance: true,
    canIgnoreForCurrentConclusion: true,
  }
}

function buildWarningSummary(warnings) {
  const bySeverity = createCountMap(WARNING_SEVERITIES)
  const byCategory = createCountMap(WARNING_CATEGORIES)

  for (const warning of warnings) {
    if (Object.prototype.hasOwnProperty.call(bySeverity, warning.severity)) {
      bySeverity[warning.severity] += 1
    }
    if (Object.prototype.hasOwnProperty.call(byCategory, warning.category)) {
      byCategory[warning.category] += 1
    }
  }

  return {
    total: warnings.length,
    bySeverity,
    byCategory,
    affectsCleanupDecision: warnings.some((warning) => warning.affectsCleanupDecision),
    hasBlockingWarnings: warnings.some((warning) => warning.isBlocking),
    blockingCount: warnings.filter((warning) => warning.isBlocking).length,
    unknownWarningCount: warnings.filter((warning) => warning.category === 'unknown-warning').length,
    requiresBackendGovernanceCount: warnings.filter((warning) => warning.requiresBackendGovernance).length,
    ignorableCount: warnings.filter((warning) => warning.canIgnoreForCurrentConclusion).length,
  }
}

function buildKnownIssueSummary(knownIssues) {
  const bySeverity = createCountMap(WARNING_SEVERITIES)
  const byCategory = createCountMap(WARNING_CATEGORIES)

  for (const issue of knownIssues) {
    if (Object.prototype.hasOwnProperty.call(bySeverity, issue.severity)) {
      bySeverity[issue.severity] += 1
    }
    if (Object.prototype.hasOwnProperty.call(byCategory, issue.category)) {
      byCategory[issue.category] += 1
    }
  }

  return {
    total: knownIssues.length,
    bySeverity,
    byCategory,
    affectsCleanupDecision: knownIssues.some((issue) => issue.affectsCleanupDecision),
  }
}

function buildThreeLayerPositioning(sourceReport) {
  const passed = Number(sourceReport?.summary?.passed)
  const failed = Number(sourceReport?.summary?.failed)
  const blocked = Number(sourceReport?.summary?.blocked)
  const permissionBoundary = findReportStep(sourceReport, 'permission-boundary')

  return {
    frontendCandidate: Number.isFinite(passed) && Number.isFinite(failed) && Number.isFinite(blocked)
      ? `创建型 fullchain 复用模式已通过，${passed} passed / ${failed} failed / ${blocked} blocked。`
      : '创建型 fullchain 主链状态请以 source report 为准。',
    permissionBoundary: permissionBoundary?.status === 'passed'
      ? '同租户非成员 mine scope 已验证通过，但不是全权限矩阵完整覆盖。'
      : '权限边界验证请继续以 source report 为准，不要把本轮 cleanup warning 结论扩写成全权限矩阵覆盖。',
    backendEnvironment: 'statement accounts 缺表仍未修复；证据页只是解除首屏硬依赖，不代表银行流水能力恢复。',
  }
}

function buildGovernanceRecommendation({ warningSummary, knownIssueSummary, sourceReport }) {
  const onlyOptional404Warnings = warningSummary.total > 0
    && warningSummary.byCategory['optional-api-404'] === warningSummary.total
  const noWarnings = warningSummary.total === 0
  const overall = warningSummary.hasBlockingWarnings
    ? 'do-not-use-for-cleanup-decision'
    : warningSummary.affectsCleanupDecision
      ? 'review-warning-summary-before-cleanup-decision'
      : 'safe-to-use-report-for-dry-run-only'

  const warnings = warningSummary.hasBlockingWarnings
    ? 'blocking-warnings-detected'
    : onlyOptional404Warnings
      ? 'non-blocking-optional-api-404-only'
      : noWarnings
        ? 'no-warning-detected'
        : 'non-blocking-warning-review-required'

  const nextStep = warningSummary.hasBlockingWarnings
    ? 'investigate-blocking-warning-before-any-cleanup-decision'
    : onlyOptional404Warnings
      ? 'continue-reuse-mode-and-monitor-warning-trend'
      : warningSummary.unknownWarningCount > 0
        ? 'manual-review-unknown-warning-and-monitor-next-run'
        : 'continue-dry-run-and-monitor-warning-summary'

  return {
    overall,
    ...(warningSummary.hasBlockingWarnings ? { reason: 'blocking warnings detected' } : {}),
    cleanupAction: 'no-real-cleanup',
    caseLevel: 'archive-only-when-ready',
    linkedObjects: 'read-only-review-first',
    warnings,
    knownIssues: knownIssueSummary.total > 0 ? 'track-separately-do-not-mix-with-cleanup' : 'no-known-environment-issue-detected',
    nextStep,
    threeLayers: buildThreeLayerPositioning(sourceReport),
  }
}

function buildCiDecision(warningSummary) {
  const shouldFail = warningSummary.hasBlockingWarnings
  return {
    shouldFail,
    exitCode: shouldFail ? 2 : 0,
    reason: shouldFail
      ? 'blocking warnings detected'
      : 'no blocking warning detected',
    rule: 'fail only on blocking core-api-error, unauthorized, or blocking backend-500; optional-api-404 and known environment issues stay non-fatal',
  }
}

function cloneEmptyValue(value) {
  if (Array.isArray(value)) return [...value]
  if (value && typeof value === 'object') return { ...value }
  return value
}

function takeSamples(items, mapFn, limit = 3) {
  return (Array.isArray(items) ? items : []).slice(0, limit).map(mapFn)
}

function isClosedLikeStatus(status) {
  return ['DONE', 'CLOSED', 'COMPLETED', 'RESOLVED', 'VOIDED', 'ARCHIVED', 'FINISHED'].includes(normalizeText(status).toUpperCase())
}

function isTaskTimelineEntry(entry) {
  const actionCode = normalizeText(entry?.actionCode || entry?.action || entry?.eventCode).toUpperCase()
  const relatedType = normalizeText(entry?.relatedType || entry?.entityType || entry?.targetType).toUpperCase()
  const summary = normalizeText(entry?.title || entry?.content || entry?.description).toUpperCase()
  return actionCode.includes('TASK') || relatedType === 'TASK' || summary.includes('任务')
}

function createEmptyLinkedObjects() {
  return {
    subjects: {
      count: 0,
      applicantCount: 0,
      respondentCount: 0,
      relatedCount: 0,
      samples: [],
    },
    assets: {
      count: 0,
      totalEstimatedValue: 0,
      currency: 'CNY',
      samples: [],
    },
    clues: {
      count: 0,
      linkedSubjectCount: 0,
      samples: [],
    },
    evidence: {
      documentsCount: 0,
      evidencesCount: 0,
      totalCount: 0,
      documentSamples: [],
      evidenceSamples: [],
    },
    tasks: {
      tasksCount: 0,
      openTasksCount: 0,
      alertsCount: 0,
      openAlertsCount: 0,
      timelineTaskEventsCount: 0,
      taskSamples: [],
      alertSamples: [],
    },
    files: {
      documentsCount: 0,
      fileBackedEvidenceCount: 0,
      totalCount: 0,
      samples: [],
    },
    funds: {
      summary: {
        totalReceived: 0,
        totalAllocated: 0,
        totalPending: 0,
        totalReturned: 0,
        totalExpenses: 0,
        principalAmount: 0,
        executionTotalAmount: 0,
        interestReceivable: 0,
        recoveryRate: 0,
        currency: 'CNY',
        lastTransactionAt: null,
        lastAllocationAt: null,
      },
      transactionCount: 0,
      allocationCount: 0,
      claimItemCount: 0,
      interestRuleSetCount: 0,
      interestEventCount: 0,
      delayInterest: {
        ruleCount: 0,
        debtCount: 0,
        paymentCount: 0,
        calcRunCount: 0,
      },
      totalRecordCount: 0,
      transactionSamples: [],
    },
    proceedings: {
      count: 0,
      samples: [],
    },
  }
}

function createSkippedLinkedObjectScan(reason) {
  return {
    status: 'skipped',
    reason,
    api: {},
    warnings: [],
    knownIssues: [],
    linkedObjects: createEmptyLinkedObjects(),
    cleanupRecommendation: {
      overall: 'case-not-visible-no-linked-scan',
      subjectPolicy: 'do-not-auto-delete',
      assetPolicy: 'manual-review-only',
      evidencePolicy: 'retain-or-manual-review-before-delete',
      taskPolicy: 'case-level-governance-only',
      filePolicy: 'retain-or-manual-review-before-delete',
      fundPolicy: 'do-not-auto-clean-without-ledger-policy',
      proceedingPolicy: 'case-level-governance-only',
      reuseStrategy: 'prefer-reuse-existing-smoke-case',
      reasons: [reason],
    },
  }
}

async function readLinkedScanEndpoint(baseUrl, token, descriptor) {
  const emptyValue = cloneEmptyValue(descriptor.emptyValue)
  try {
    const response = await requestJson(`${baseUrl}${descriptor.path}`, { token })
    const payload = unwrapBody(response.data)
    if (!response.ok) {
      return {
        key: descriptor.key,
        endpoint: descriptor.endpoint,
        ok: false,
        status: response.status,
        value: emptyValue,
        payload: null,
        warning: {
          code: 'LINKED_SCAN_ENDPOINT_UNAVAILABLE',
          endpoint: descriptor.endpoint,
          path: descriptor.path,
          status: response.status,
          severity: response.status >= 500 ? 'warning' : 'info',
          fallbackApplied: true,
          message: normalizeText(response.data?.message || response.text || `status ${response.status}`),
        },
      }
    }

    return {
      key: descriptor.key,
      endpoint: descriptor.endpoint,
      ok: true,
      status: response.status,
      value: descriptor.select ? descriptor.select(payload) : payload,
      payload,
      warning: null,
    }
  } catch (error) {
    return {
      key: descriptor.key,
      endpoint: descriptor.endpoint,
      ok: false,
      status: 0,
      value: emptyValue,
      payload: null,
      warning: {
        code: 'LINKED_SCAN_REQUEST_FAILED',
        endpoint: descriptor.endpoint,
        path: descriptor.path,
        status: 0,
        severity: 'warning',
        fallbackApplied: true,
        message: normalizeText(error?.message || String(error)),
      },
    }
  }
}

function buildLinkedObjectRecommendations(linkedObjects) {
  const reasons = []
  if (linkedObjects.subjects.count > 0) reasons.push('subjects-linked')
  if (linkedObjects.assets.count > 0 || linkedObjects.clues.count > 0) reasons.push('assets-or-clues-linked')
  if (linkedObjects.evidence.totalCount > 0 || linkedObjects.files.totalCount > 0) reasons.push('evidence-or-files-linked')
  if (linkedObjects.tasks.tasksCount > 0 || linkedObjects.tasks.alertsCount > 0 || linkedObjects.tasks.timelineTaskEventsCount > 0) reasons.push('task-trace-present')
  if (linkedObjects.funds.totalRecordCount > 0 || linkedObjects.funds.summary.totalReceived > 0 || linkedObjects.funds.summary.totalAllocated > 0) reasons.push('fund-ledger-present')
  if (linkedObjects.proceedings.count > 0) reasons.push('proceedings-present')

  return {
    overall: reasons.length ? 'linked-objects-present-manual-governance-required' : 'no-linked-objects-visible-case-level-governance-only',
    subjectPolicy: 'do-not-auto-delete',
    assetPolicy: linkedObjects.assets.count > 0 || linkedObjects.clues.count > 0 ? 'manual-review-only-no-asset-or-clue-delete' : 'manual-review-only',
    evidencePolicy: linkedObjects.evidence.totalCount > 0 ? 'retain-or-manual-review-before-delete' : 'retain-or-manual-review-before-delete',
    taskPolicy: linkedObjects.tasks.tasksCount > 0 || linkedObjects.tasks.alertsCount > 0 ? 'close-or-resolve-manually-before-case-level-governance' : 'case-level-governance-only',
    filePolicy: linkedObjects.files.totalCount > 0 ? 'retain-or-manual-review-before-delete' : 'retain-or-manual-review-before-delete',
    fundPolicy: linkedObjects.funds.totalRecordCount > 0 || linkedObjects.funds.summary.totalReceived > 0 || linkedObjects.funds.summary.totalAllocated > 0
      ? 'do-not-auto-clean-without-ledger-policy'
      : 'do-not-auto-clean-without-ledger-policy',
    proceedingPolicy: linkedObjects.proceedings.count > 0 ? 'case-level-governance-only' : 'case-level-governance-only',
    reuseStrategy: 'prefer-reuse-existing-smoke-case',
    reasons,
  }
}

async function scanLinkedObjectsForCase(baseUrl, token, caseId) {
  const encodedCaseId = encodeURIComponent(caseId)
  const descriptors = [
    { key: 'subjects', endpoint: 'case-subjects', path: `/api/cases/${encodedCaseId}/subjects`, emptyValue: [], select: extractItems },
    { key: 'documents', endpoint: 'documents', path: `/api/tenant/cases/${encodedCaseId}/documents`, emptyValue: [], select: extractItems },
    { key: 'evidences', endpoint: 'evidences', path: `/api/tenant/cases/${encodedCaseId}/evidences`, emptyValue: [], select: extractItems },
    { key: 'clues', endpoint: 'clues', path: `/api/tenant/cases/${encodedCaseId}/clues`, emptyValue: [], select: extractItems },
    { key: 'assets', endpoint: 'assets', path: `/api/tenant/cases/${encodedCaseId}/assets`, emptyValue: { items: [], summary: {} }, select: (payload) => ({ items: extractItems(payload), summary: payload?.summary || {} }) },
    { key: 'tasks', endpoint: 'tasks', path: `/api/tenant/cases/${encodedCaseId}/tasks`, emptyValue: [], select: extractItems },
    { key: 'alerts', endpoint: 'alerts', path: `/api/tenant/cases/${encodedCaseId}/alerts`, emptyValue: [], select: extractItems },
    { key: 'timeline', endpoint: 'timeline', path: `/api/tenant/cases/${encodedCaseId}/timeline`, emptyValue: [], select: extractItems },
    { key: 'proceedings', endpoint: 'proceedings', path: `/api/tenant/cases/${encodedCaseId}/proceedings`, emptyValue: [], select: extractItems },
    { key: 'fundSummary', endpoint: 'funds-summary', path: `/api/tenant/cases/${encodedCaseId}/funds/summary`, emptyValue: {}, select: (payload) => (payload && typeof payload === 'object' ? payload : {}) },
    { key: 'fundTransactions', endpoint: 'fund-transactions', path: `/api/tenant/cases/${encodedCaseId}/fund-transactions`, emptyValue: [], select: extractItems },
    { key: 'fundAllocations', endpoint: 'fund-allocations', path: `/api/tenant/cases/${encodedCaseId}/fund-allocations`, emptyValue: [], select: extractItems },
    { key: 'claimItems', endpoint: 'claim-items', path: `/api/tenant/cases/${encodedCaseId}/claim-items`, emptyValue: [], select: extractItems },
    { key: 'interestRuleSets', endpoint: 'interest-rule-sets', path: `/api/tenant/cases/${encodedCaseId}/interest-rule-sets`, emptyValue: [], select: extractItems },
    { key: 'interestEvents', endpoint: 'interest-events', path: `/api/tenant/cases/${encodedCaseId}/interest-events`, emptyValue: [], select: extractItems },
    { key: 'delayInterestRule', endpoint: 'delay-interest-rule', path: `/api/tenant/cases/${encodedCaseId}/delay-interest/rule`, emptyValue: null, select: (payload) => (payload && typeof payload === 'object' && Object.keys(payload).length ? payload : null) },
    { key: 'delayInterestDebts', endpoint: 'delay-interest-debts', path: `/api/tenant/cases/${encodedCaseId}/delay-interest/debts`, emptyValue: [], select: extractItems },
    { key: 'delayInterestPayments', endpoint: 'delay-interest-payments', path: `/api/tenant/cases/${encodedCaseId}/delay-interest/payments`, emptyValue: [], select: extractItems },
    { key: 'delayInterestCalcRuns', endpoint: 'delay-interest-calc-runs', path: `/api/tenant/cases/${encodedCaseId}/delay-interest/calc-runs`, emptyValue: [], select: extractItems },
  ]

  const responses = await Promise.all(descriptors.map((descriptor) => readLinkedScanEndpoint(baseUrl, token, descriptor)))
  const responseMap = new Map(responses.map((entry) => [entry.key, entry]))
  const warnings = responses.filter((entry) => entry.warning).map((entry) => entry.warning)

  const subjects = responseMap.get('subjects')?.value || []
  const documents = responseMap.get('documents')?.value || []
  const evidences = responseMap.get('evidences')?.value || []
  const clues = responseMap.get('clues')?.value || []
  const assetPayload = responseMap.get('assets')?.value || { items: [], summary: {} }
  const assets = Array.isArray(assetPayload.items) ? assetPayload.items : []
  const tasks = responseMap.get('tasks')?.value || []
  const alerts = responseMap.get('alerts')?.value || []
  const timeline = responseMap.get('timeline')?.value || []
  const proceedings = responseMap.get('proceedings')?.value || []
  const fundSummary = responseMap.get('fundSummary')?.value || {}
  const fundTransactions = responseMap.get('fundTransactions')?.value || []
  const fundAllocations = responseMap.get('fundAllocations')?.value || []
  const claimItems = responseMap.get('claimItems')?.value || []
  const interestRuleSets = responseMap.get('interestRuleSets')?.value || []
  const interestEvents = responseMap.get('interestEvents')?.value || []
  const delayInterestRule = responseMap.get('delayInterestRule')?.value || null
  const delayInterestDebts = responseMap.get('delayInterestDebts')?.value || []
  const delayInterestPayments = responseMap.get('delayInterestPayments')?.value || []
  const delayInterestCalcRuns = responseMap.get('delayInterestCalcRuns')?.value || []

  const applicantCount = subjects.filter((subject) => ['APPLICANT', 'CREDITOR', 'PLAINTIFF'].includes(normalizeText(subject.caseRoleCode || subject.roleInCase).toUpperCase())).length
  const respondentCount = subjects.filter((subject) => ['RESPONDENT', 'DEBTOR', 'DEFENDANT'].includes(normalizeText(subject.caseRoleCode || subject.roleInCase).toUpperCase())).length
  const relatedCount = Math.max(0, subjects.length - applicantCount - respondentCount)
  const openTasksCount = tasks.filter((task) => !isClosedLikeStatus(task.status)).length
  const openAlertsCount = alerts.filter((alert) => !isClosedLikeStatus(alert.status)).length
  const timelineTaskEventsCount = timeline.filter(isTaskTimelineEntry).length
  const fileBackedEvidenceCount = evidences.filter((entry) => entry?.fileId || entry?.fileName).length
  const filesTotalCount = documents.length + fileBackedEvidenceCount
  const delayInterestRuleCount = delayInterestRule ? 1 : 0
  const fundRecordCount = fundTransactions.length
    + fundAllocations.length
    + claimItems.length
    + interestRuleSets.length
    + interestEvents.length
    + delayInterestRuleCount
    + delayInterestDebts.length
    + delayInterestPayments.length
    + delayInterestCalcRuns.length

  const linkedObjects = {
    subjects: {
      count: subjects.length,
      applicantCount,
      respondentCount,
      relatedCount,
      samples: takeSamples(subjects, (subject) => ({
        subjectId: normalizeText(subject.subjectId),
        subjectName: normalizeText(subject.subjectName || subject.name),
        caseRoleCode: normalizeText(subject.caseRoleCode || subject.roleInCase),
        relationStatus: normalizeText(subject.relationStatus),
      })),
    },
    assets: {
      count: assets.length,
      totalEstimatedValue: toNumber(assetPayload.summary?.totalAmount),
      currency: normalizeText(assetPayload.summary?.totalCurrency) || 'CNY',
      samples: takeSamples(assets, (asset) => ({
        assetId: normalizeText(asset.assetId || asset.id),
        assetName: normalizeText(asset.assetName || asset.name),
        level1Code: normalizeText(asset.level1Code),
        sourceClueId: normalizeText(asset.sourceClueId),
        estimatedValue: toNumber(asset.estimatedValue, null),
      })),
    },
    clues: {
      count: clues.length,
      linkedSubjectCount: clues.filter((clue) => normalizeText(clue.linkedSubjectId)).length,
      samples: takeSamples(clues, (clue) => ({
        clueId: normalizeText(clue.clueId || clue.id),
        clueType: normalizeText(clue.clueType),
        title: normalizeText(clue.title),
        linkedSubjectId: normalizeText(clue.linkedSubjectId),
        status: normalizeText(clue.status),
      })),
    },
    evidence: {
      documentsCount: documents.length,
      evidencesCount: evidences.length,
      totalCount: documents.length + evidences.length,
      documentSamples: takeSamples(documents, (document) => ({
        documentId: normalizeText(document.documentId || document.id),
        title: normalizeText(document.title),
        category: normalizeText(document.category),
        status: normalizeText(document.status),
      })),
      evidenceSamples: takeSamples(evidences, (evidence) => ({
        evidenceId: normalizeText(evidence.evidenceId || evidence.id),
        title: normalizeText(evidence.title),
        evidenceType: normalizeText(evidence.evidenceType),
        status: normalizeText(evidence.status),
      })),
    },
    tasks: {
      tasksCount: tasks.length,
      openTasksCount,
      alertsCount: alerts.length,
      openAlertsCount,
      timelineTaskEventsCount,
      taskSamples: takeSamples(tasks, (task) => ({
        taskId: normalizeText(task.taskId || task.id),
        title: normalizeText(task.title),
        status: normalizeText(task.status),
        assigneeName: normalizeText(task.assigneeName),
      })),
      alertSamples: takeSamples(alerts, (alert) => ({
        alertId: normalizeText(alert.alertId || alert.id),
        title: normalizeText(alert.title || alert.name || alert.message),
        status: normalizeText(alert.status),
        level: normalizeText(alert.level || alert.severity),
      })),
    },
    files: {
      documentsCount: documents.length,
      fileBackedEvidenceCount,
      totalCount: filesTotalCount,
      samples: [
        ...takeSamples(documents, (document) => ({
          source: 'document',
          id: normalizeText(document.documentId || document.id),
          name: normalizeText(document.fileName || document.title),
        }), 2),
        ...takeSamples(evidences.filter((entry) => entry?.fileId || entry?.fileName), (evidence) => ({
          source: 'evidence',
          id: normalizeText(evidence.evidenceId || evidence.id),
          name: normalizeText(evidence.fileName || evidence.title),
        }), 2),
      ].slice(0, 4),
    },
    funds: {
      summary: {
        totalReceived: toNumber(fundSummary.totalReceived),
        totalAllocated: toNumber(fundSummary.totalAllocated),
        totalPending: toNumber(fundSummary.totalPending),
        totalReturned: toNumber(fundSummary.totalReturned),
        totalExpenses: toNumber(fundSummary.totalExpenses),
        principalAmount: toNumber(fundSummary.principalAmount),
        executionTotalAmount: toNumber(fundSummary.executionTotalAmount),
        interestReceivable: toNumber(fundSummary.interestReceivable),
        recoveryRate: toNumber(fundSummary.recoveryRate),
        currency: normalizeText(fundSummary.currency) || 'CNY',
        lastTransactionAt: toIsoString(fundSummary.lastTransactionAt),
        lastAllocationAt: toIsoString(fundSummary.lastAllocationAt),
      },
      transactionCount: fundTransactions.length,
      allocationCount: fundAllocations.length,
      claimItemCount: claimItems.length,
      interestRuleSetCount: interestRuleSets.length,
      interestEventCount: interestEvents.length,
      delayInterest: {
        ruleCount: delayInterestRuleCount,
        debtCount: delayInterestDebts.length,
        paymentCount: delayInterestPayments.length,
        calcRunCount: delayInterestCalcRuns.length,
      },
      totalRecordCount: fundRecordCount,
      transactionSamples: takeSamples(fundTransactions, (transaction) => ({
        transactionId: normalizeText(transaction.transactionId || transaction.id),
        type: normalizeText(transaction.type),
        status: normalizeText(transaction.status),
        amount: toNumber(transaction.amount, null),
        occurredAt: toIsoString(transaction.occurredAt),
      })),
    },
    proceedings: {
      count: proceedings.length,
      samples: takeSamples(proceedings, (proceeding) => ({
        proceedingId: normalizeText(proceeding.proceedingId || proceeding.id),
        proceedingType: normalizeText(proceeding.proceedingType || proceeding.type || proceeding.stageCode),
        status: normalizeText(proceeding.status),
        startedAt: toIsoString(proceeding.startedAt || proceeding.createdAt),
      })),
    },
  }

  return {
    status: warnings.length ? 'warning' : 'passed',
    reason: warnings.length ? 'partial-fallback-applied' : 'read-only-linked-scan-complete',
    api: Object.fromEntries(responses.map((entry) => [entry.endpoint, { status: entry.status, ok: entry.ok }])),
    warnings,
    knownIssues: [],
    linkedObjects,
    cleanupRecommendation: buildLinkedObjectRecommendations(linkedObjects),
  }
}

function stripLinkedObjectScan(item) {
  if (!item || !Object.prototype.hasOwnProperty.call(item, 'linkedObjectScan')) return item
  const { linkedObjectScan, inspectionWarnings, ...rest } = item
  return rest
}

function aggregateSignals(items) {
  const warnings = []
  const knownIssues = cloneSignalEntries(LINKED_SCAN_KNOWN_ISSUES)

  for (const item of items) {
    for (const warning of item.inspectionWarnings || []) {
      warnings.push({
        caseId: item.caseId,
        caseNo: item.caseNo,
        caseName: item.caseName,
        pathKey: item.pathKey,
        ...warning,
      })
    }
    const linkedObjectScan = item.linkedObjectScan
    if (!linkedObjectScan) continue
    for (const warning of linkedObjectScan.warnings || []) {
      warnings.push({
        caseId: item.caseId,
        caseNo: item.caseNo,
        caseName: item.caseName,
        pathKey: item.pathKey,
        ...warning,
      })
    }
    for (const issue of linkedObjectScan.knownIssues || []) {
      knownIssues.push({
        caseId: item.caseId,
        caseNo: item.caseNo,
        caseName: item.caseName,
        pathKey: item.pathKey,
        ...issue,
      })
    }
  }

  return {
    warnings: dedupeSignals(warnings),
    knownIssues: dedupeSignals(knownIssues),
  }
}

function dedupeSignals(entries) {
  const seen = new Set()
  const result = []
  for (const entry of entries) {
    const key = [
      normalizeText(entry.caseId),
      normalizeText(entry.code),
      normalizeText(entry.endpoint),
      String(entry.status ?? ''),
      normalizeText(entry.message),
    ].join('|')
    if (seen.has(key)) continue
    seen.add(key)
    result.push(entry)
  }
  return result
}

function buildLinkedObjectScanReport(items, enabled, warnings, knownIssues) {
  if (!enabled) {
    return {
      enabled: false,
      summary: {
        casesScanned: 0,
        casesWithWarnings: 0,
        warningsCount: 0,
        knownIssuesCount: LINKED_SCAN_KNOWN_ISSUES.length,
        subjects: 0,
        assets: 0,
        clues: 0,
        evidence: 0,
        tasks: 0,
        files: 0,
        fundRecords: 0,
        proceedings: 0,
      },
      cases: [],
    }
  }

  const warningMap = new Map()
  const knownIssueMap = new Map()
  for (const warning of warnings) {
    const list = warningMap.get(warning.caseId) || []
    list.push(warning)
    warningMap.set(warning.caseId, list)
  }
  for (const issue of knownIssues) {
    if (!issue.caseId) continue
    const list = knownIssueMap.get(issue.caseId) || []
    list.push(issue)
    knownIssueMap.set(issue.caseId, list)
  }

  const cases = items.map((item) => ({
    caseId: item.caseId,
    caseNo: item.caseNo,
    caseName: item.caseName,
    pathKey: item.pathKey,
    status: item.linkedObjectScan?.status || 'skipped',
    reason: item.linkedObjectScan?.reason || 'not-scanned',
    api: item.linkedObjectScan?.api || {},
    linkedObjects: item.linkedObjectScan?.linkedObjects || createEmptyLinkedObjects(),
    cleanupRecommendation: item.linkedObjectScan?.cleanupRecommendation || buildLinkedObjectRecommendations(createEmptyLinkedObjects()),
    warnings: warningMap.get(item.caseId) || [],
    knownIssues: knownIssueMap.get(item.caseId) || [],
  }))

  const summary = cases.reduce(
    (acc, item) => {
      acc.casesScanned += 1
      if ((item.warnings || []).length > 0) acc.casesWithWarnings += 1
      acc.warningsCount += (item.warnings || []).length
      acc.knownIssuesCount += (item.knownIssues || []).length
      acc.subjects += toNumber(item.linkedObjects.subjects?.count)
      acc.assets += toNumber(item.linkedObjects.assets?.count)
      acc.clues += toNumber(item.linkedObjects.clues?.count)
      acc.evidence += toNumber(item.linkedObjects.evidence?.totalCount)
      acc.tasks += toNumber(item.linkedObjects.tasks?.tasksCount)
      acc.files += toNumber(item.linkedObjects.files?.totalCount)
      acc.fundRecords += toNumber(item.linkedObjects.funds?.totalRecordCount)
      acc.proceedings += toNumber(item.linkedObjects.proceedings?.count)
      return acc
    },
    {
      casesScanned: 0,
      casesWithWarnings: 0,
      warningsCount: 0,
      knownIssuesCount: LINKED_SCAN_KNOWN_ISSUES.length,
      subjects: 0,
      assets: 0,
      clues: 0,
      evidence: 0,
      tasks: 0,
      files: 0,
      fundRecords: 0,
      proceedings: 0,
    },
  )

  return {
    enabled: true,
    summary,
    cases,
  }
}

async function fetchHistoricalSmokeCases(baseUrl, token, prefixes, filters, paging) {
  const items = []
  const seenCaseIds = new Set()
  const pageStatuses = []

  for (let pageNo = 1; pageNo <= paging.maxPages; pageNo += 1) {
    const response = await requestJson(
      `${baseUrl}/api/tenant/cases?pageNo=${pageNo}&pageSize=${paging.pageSize}&scope=tenant&view=all`,
      { token },
    )
    pageStatuses.push({ pageNo, status: response.status, ok: response.ok })
    if (!response.ok) {
      throw new Error(`case list query failed at page ${pageNo}: status ${response.status}`)
    }

    const pageItems = extractItems(unwrapBody(response.data))
    if (!pageItems.length) break

    for (const raw of pageItems) {
      const normalized = normalizeCaseListItem(raw, 'prefix-query')
      if (!normalized.caseId || seenCaseIds.has(normalized.caseId)) continue
      if (!isExplicitSmokeCase(normalized.caseName, prefixes)) continue
      if (!matchesDateWindow(normalized.createdAt, filters)) continue
      seenCaseIds.add(normalized.caseId)
      items.push(normalized)
    }

    if (pageItems.length < paging.pageSize) break
  }

  return {
    items,
    totalMatched: items.length,
    pageStatuses,
  }
}

function normalizeCaseListItem(raw, source) {
  return {
    caseId: normalizeText(raw?.id || raw?.caseId),
    caseNo: normalizeText(raw?.caseNo),
    caseName: normalizeText(raw?.caseName),
    pathKey: inferPathKey(raw),
    createdAt: toIsoString(raw?.createdAt),
    updatedAt: toIsoString(raw?.updatedAt),
    archiveStatus: normalizeText(raw?.archiveStatus),
    archivedAt: toIsoString(raw?.archivedAt),
    lifecycleStatus: normalizeText(raw?.lifecycleStatus),
    cleanupEligible: true,
    source,
  }
}

function matchesDateWindow(createdAt, filters) {
  if (!filters.before && !filters.after) return true
  const stamp = toIsoString(createdAt)
  if (!stamp) return false
  if (filters.after && stamp < filters.after) return false
  if (filters.before && stamp >= filters.before) return false
  return true
}

async function inspectTargetCase(baseUrl, token, target, prefixes, filters, scanOptions = {}) {
  const encodedCaseId = encodeURIComponent(target.caseId)
  const summaryPath = `/api/tenant/cases/${encodedCaseId}/summary`
  const readinessPath = `/api/tenant/cases/${encodedCaseId}/archive-readiness`
  const statsPath = `/api/tenant/cases/${encodedCaseId}/archive-statistics`
  const snapshotsPath = `/api/tenant/cases/${encodedCaseId}/archive-snapshots`
  const summaryResponse = await requestJson(`${baseUrl}${summaryPath}`, { token })
  const readinessResponse = await requestJson(`${baseUrl}${readinessPath}`, { token })
  const statsResponse = await requestJson(`${baseUrl}${statsPath}`, { token })
  const snapshotsResponse = await requestJson(`${baseUrl}${snapshotsPath}`, { token })

  const summary = unwrapBody(summaryResponse.data) || {}
  const readiness = unwrapBody(readinessResponse.data) || {}
  const stats = unwrapBody(statsResponse.data) || {}
  const snapshots = unwrapBody(snapshotsResponse.data) || {}

  const caseName = normalizeText(target.caseName || summary.caseTitle)
  const createdAt = toIsoString(target.createdAt || summary.createdAt)
  const archiveStatus = normalizeText(target.archiveStatus || summary.archiveStatus)
  const archivedAt = toIsoString(target.archivedAt || summary.archivedAt)
  const lifecycleStatus = normalizeText(target.lifecycleStatus || summary.lifecycleStatus)
  const smokePrefixes = matchesPrefixes(caseName, prefixes)
  const explicitSmoke = smokePrefixes.length > 0
  const withinDateWindow = matchesDateWindow(createdAt, filters)
  const exists = summaryResponse.ok
  const archiveReady = Boolean(readiness.canArchive ?? readiness.isReady)
  const alreadyArchived = Boolean(archivedAt || archiveStatus.toUpperCase() === 'ARCHIVED' || lifecycleStatus.toUpperCase() === 'ARCHIVED')
  const cleanupEligible = Boolean(target.cleanupEligible) && explicitSmoke && withinDateWindow
  const inspectionWarnings = buildCaseInspectionWarnings(target.caseId, [
    { endpoint: 'case-summary', path: summaryPath, response: summaryResponse },
    { endpoint: 'archive-readiness', path: readinessPath, response: readinessResponse },
    { endpoint: 'archive-statistics', path: statsPath, response: statsResponse },
    { endpoint: 'archive-snapshots', path: snapshotsPath, response: snapshotsResponse },
  ])
  const linkedObjectScan = scanOptions.scanLinked
    ? (exists ? await scanLinkedObjectsForCase(baseUrl, token, target.caseId) : createSkippedLinkedObjectScan('case-not-visible-or-not-found'))
    : null

  return {
    caseId: target.caseId,
    caseNo: normalizeText(target.caseNo || summary.caseNo),
    caseName,
    pathKey: target.pathKey || inferPathKey(target),
    createdAt,
    detailUrl: normalizeText(target.detailUrl) || `${baseUrl}/app/cases/${target.caseId}/detail?tab=workbench&workspace=workbench`,
    cleanupEligible,
    explicitSmoke,
    matchedPrefixes: smokePrefixes,
    withinDateWindow,
    exists,
    archiveReady,
    archiveStatus,
    archivedAt,
    lifecycleStatus,
    source: target.source,
    sourceReport: target.sourceReport || null,
    screenshots: Array.isArray(target.screenshots) ? target.screenshots : [],
    relatedCounts: {
      subjectCount: Number(summary.subjectCount || 0),
      taskCount: Number(summary.taskCount || 0),
      clueCount: Number(summary.clueCount || stats.cluesCount || 0),
      snapshotCount: Number(stats.snapshotCount || extractItems(snapshots).length || snapshots.total || 0),
      documentsCount: Number(stats.documentsCount || 0),
      evidencesCount: Number(stats.evidencesCount || 0),
    },
    readiness,
    api: {
      summaryStatus: summaryResponse.status,
      readinessStatus: readinessResponse.status,
      statsStatus: statsResponse.status,
      snapshotsStatus: snapshotsResponse.status,
    },
    inspectionWarnings,
    linkedObjectScan,
    action: derivePreviewAction({
      exists,
      cleanupEligible,
      explicitSmoke,
      archiveReady,
      alreadyArchived,
    }),
  }
}

function derivePreviewAction(item) {
  if (!item.exists) return 'not-found'
  if (!item.explicitSmoke) return 'skip-non-smoke'
  if (!item.cleanupEligible) return 'skip-filtered-out'
  if (item.alreadyArchived) return 'already-archived'
  if (item.archiveReady) return 'would-archive'
  return 'would-skip-not-archive-ready'
}

async function mutateCaseIfRequested(baseUrl, token, mode, item, reportPath) {
  if (mode === 'dry-run') {
    return {
      caseId: item.caseId,
      mode,
      executed: false,
      status: 'skipped',
      action: item.action,
      reason: 'dry-run',
    }
  }

  if (UNSUPPORTED_MUTATION_MODES.has(mode)) {
    return {
      caseId: item.caseId,
      mode,
      executed: false,
      status: 'skipped',
      action: 'unsupported-mode',
      reason: 'no safe case-level API found for this mode',
    }
  }

  if (!SUPPORTED_MUTATION_MODES.has(mode)) {
    return {
      caseId: item.caseId,
      mode,
      executed: false,
      status: 'skipped',
      action: 'unsupported-mode',
      reason: `unsupported mode: ${mode}`,
    }
  }

  if (!item.exists) {
    return {
      caseId: item.caseId,
      mode,
      executed: false,
      status: 'skipped',
      action: 'not-found',
      reason: 'case no longer exists or is not visible in current tenant scope',
    }
  }

  if (!item.cleanupEligible || !item.explicitSmoke) {
    return {
      caseId: item.caseId,
      mode,
      executed: false,
      status: 'skipped',
      action: 'skip-non-smoke',
      reason: 'target is not an explicit smoke case or is filtered out by date window',
    }
  }

  if (item.archivedAt || item.archiveStatus.toUpperCase() === 'ARCHIVED' || item.lifecycleStatus.toUpperCase() === 'ARCHIVED') {
    return {
      caseId: item.caseId,
      mode,
      executed: false,
      status: 'skipped',
      action: 'already-archived',
      reason: 'case is already archived',
    }
  }

  if (!item.archiveReady) {
    return {
      caseId: item.caseId,
      mode,
      executed: false,
      status: 'skipped',
      action: 'skip-not-archive-ready',
      reason: normalizeText(item.readiness?.checks?.[0]?.hint || 'case is not archive-ready'),
    }
  }

  const response = await requestJson(`${baseUrl}/api/tenant/cases/${encodeURIComponent(item.caseId)}/archive/finalize`, {
    method: 'POST',
    token,
    body: {
      summary: `smoke cleanup from ${path.basename(reportPath || 'report.json')}`,
      resultNote: `archive requested by cleanup-case-create-fullchain-smoke.mjs at ${new Date().toISOString()}`,
    },
  })

  return {
    caseId: item.caseId,
    mode,
    executed: true,
    status: response.ok ? 'passed' : 'failed',
    action: response.ok ? 'archived' : 'archive-failed',
    responseStatus: response.status,
    responseBody: response.data || response.text || null,
  }
}

function buildCleanupReport({ options, baseUrl, prefixes, reportPath, sourceReport, sourceScope, filters, historyScan, suggestionSeedItems, items }) {
  const eligibleItems = items.filter((item) => item.cleanupEligible)
  const signals = aggregateSignals(items)
  const warnings = signals.warnings.map(normalizeWarningEntry)
  const knownIssues = signals.knownIssues.map(normalizeKnownIssueEntry)
  const warningSummary = buildWarningSummary(warnings)
  const knownIssueSummary = buildKnownIssueSummary(knownIssues)
  const linkedObjectScan = buildLinkedObjectScanReport(items, options.scanLinked, warnings, knownIssues)
  const governanceRecommendation = buildGovernanceRecommendation({ warningSummary, knownIssueSummary, sourceReport })
  const ciDecision = buildCiDecision(warningSummary)
  const threeLayerPositioning = buildThreeLayerPositioning(sourceReport)
  const mutationSummary = items.reduce(
    (acc, item) => {
      const mutation = item.mutation
      if (!mutation) return acc
      if (mutation.status === 'passed') acc.modified += 1
      if (mutation.status === 'failed') acc.failed += 1
      if (mutation.status === 'skipped') acc.skipped += 1
      return acc
    },
    { modified: 0, failed: 0, skipped: 0 },
  )

  const status = mutationSummary.failed > 0 || ciDecision.shouldFail ? 'failed' : 'passed'

  return {
    mode: options.mode,
    status,
    generatedAt: new Date().toISOString(),
    baseUrl,
    sourceScope,
    sourceReport: reportPath ? path.relative(WEB_ROOT, reportPath).replace(/\\/g, '/') : null,
    reportSmokeTag: normalizeText(sourceReport?.smokeTag) || null,
    filters: {
      prefixes,
      before: filters.before,
      after: filters.after,
      pageSize: options.pageSize,
      maxPages: options.maxPages,
    },
    capabilities: {
      dryRun: true,
      reportPreciseRead: true,
      prefixQuery: true,
      dateFilter: true,
      archive: true,
      void: false,
      softDelete: false,
      cleanupReport: true,
      scanLinkedReadOnly: true,
      statementAccountsExcludedFromDecision: true,
    },
    willModify: options.mode !== 'dry-run' && eligibleItems.some((item) => item.archiveReady),
    historyMatches: historyScan.totalMatched,
    casesFound: items.length,
    casesEligibleForCleanup: eligibleItems.length,
    nonSmokeSkipped: items.filter((item) => !item.explicitSmoke).length,
    notReadyCount: items.filter((item) => item.action === 'would-skip-not-archive-ready').length,
    modifiedCount: mutationSummary.modified,
    failedMutationCount: mutationSummary.failed,
    skippedMutationCount: mutationSummary.skipped,
    warnings,
    warningSummary,
    knownIssues,
    knownIssueSummary,
    governanceRecommendation,
    ciDecision,
    threeLayerPositioning,
    linkedObjectScan,
    reuseSuggestions: buildReuseSuggestions(suggestionSeedItems),
    items: items.map(stripLinkedObjectScan),
  }
}

function buildReuseSuggestions(items) {
  const suggestions = {}
  const freshItems = items
    .filter((item) => item.createdAt)
    .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))

  for (const key of ['frontend-empty', 'nonlitigation', 'trial', 'arbitration', 'execution', 'terminated', 'matter-service']) {
    const match = freshItems.find((item) => item.pathKey === key && !item.archivedAt && String(item.archiveStatus || '').toUpperCase() !== 'ARCHIVED')
    suggestions[key] = match
      ? {
          caseId: match.caseId,
          caseNo: match.caseNo,
          caseName: match.caseName,
          createdAt: match.createdAt,
          action: 'candidate-for-reuse',
        }
      : null
  }

  return {
    strategy: 'prefer most recent explicit smoke case per pathKey before creating new fixtures',
    suggestions,
  }
}

main().catch((error) => {
  console.error('[cleanup-case-create-fullchain-smoke] failed')
  console.error(error?.stack || error?.message || String(error))
  process.exitCode = 1
})