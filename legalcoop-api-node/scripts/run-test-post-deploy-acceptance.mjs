import fs from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..')
const API_ROOT = path.resolve(WORKSPACE_ROOT, 'legalcoop-api-node')
const WEB_ROOT = path.resolve(WORKSPACE_ROOT, 'legalcoop-web')

const OUTPUT_DIR = path.resolve(WORKSPACE_ROOT, 'temp', 'test-post-deploy-acceptance')
const REPORT_FILE = path.join(OUTPUT_DIR, 'report.json')
const SUMMARY_FILE = path.join(OUTPUT_DIR, 'summary.md')

const ROLE_BOUNDARY_SCRIPT = path.join(WEB_ROOT, 'scripts', 'live-role-boundary-smoke.mjs')
const ROLE_BOUNDARY_REPORT_FILE = path.join(WEB_ROOT, 'temp', 'live-role-boundary-smoke', 'report.json')

const PROCEEDINGS_GATE_SCRIPT = path.join(API_ROOT, 'scripts', 'run-proceedings-convert-phase1-regression.mjs')
const PROCEEDINGS_REPORT_FILE = path.resolve(WORKSPACE_ROOT, 'temp', 'proceedings-convert-phase1', 'report.json')
const PROCEEDINGS_SUMMARY_FILE = path.resolve(WORKSPACE_ROOT, 'temp', 'proceedings-convert-phase1', 'summary.md')
const PROCEEDINGS_API_REPORT_FILE = path.resolve(WORKSPACE_ROOT, 'temp', 'proceedings-convert-phase1', 'api-report.json')
const PROCEEDINGS_BROWSER_REPORT_FILE = path.resolve(WORKSPACE_ROOT, 'temp', 'proceedings-convert-phase1', 'browser-report.json')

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

function workspaceRelative(filePath) {
  return path.relative(WORKSPACE_ROOT, filePath).replace(/\\/g, '/')
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true })
}

async function writeJson(filePath, value) {
  await ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

async function writeText(filePath, value) {
  await ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, value, 'utf8')
}

function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return null
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'))
  } catch {
    return null
  }
}

function buildResolvedEnvironment() {
  const baseUrl = envFirst(['TEST_BASE_URL'], 'https://test.legalcoop.cn')
  const tenantSlug = envFirst(['TEST_TENANT_SLUG'], 'test')
  const crossTenantSlug = envFirst(['TEST_CROSS_TENANT_SLUG'], 'liangjian')
  const platformUser = envFirst(['TEST_PLATFORM_USER'], 'admin')
  const platformPassword = envFirst(['TEST_PLATFORM_PASSWORD'], '')
  const sshPassword = envFirst(['SSH_PASSWORD'], '')
  const askpassPath = path.resolve(WORKSPACE_ROOT, 'askpass.bat')

  const resolved = {
    baseUrl,
    tenantSlug,
    crossTenantSlug,
    platformUser,
    platformPasswordPresent: !!platformPassword,
    playwrightHeadless: envBoolean(['TEST_PLAYWRIGHT_HEADLESS'], true),
    playwrightSlowMo: envFirst(['TEST_PLAYWRIGHT_SLOW_MO'], '0'),
    gateAccounts: {
      systemAdminCandidate: envFirst(['TEST_GATE_SYSTEM_ADMIN_LOGIN'], 'admin'),
      businessLead: envFirst(['TEST_GATE_BUSINESS_LEAD_LOGIN'], 'panxueliang'),
      tenantFullView: envFirst(['TEST_GATE_TENANT_FULL_VIEW_LOGIN'], 'scopefullview'),
      leadLawyer: envFirst(['TEST_GATE_LEAD_LOGIN'], 'zhangchunxi'),
      assistant: envFirst(['TEST_GATE_ASSISTANT_LOGIN'], 'zhaozhangjun'),
      sameTenantNonMember: envFirst(['TEST_GATE_NON_MEMBER_LOGIN'], 'luxiaoman'),
      crossTenantAdmin: envFirst(['TEST_GATE_CROSS_TENANT_LOGIN'], 'admin'),
    },
    remote: {
      host: envFirst(['TEST_GATE_REMOTE_HOST'], 'legalcoop.cn'),
      user: envFirst(['TEST_GATE_REMOTE_USER'], 'root'),
      apiDir: envFirst(['TEST_GATE_REMOTE_API_DIR'], '/opt/legalcoop-test/legalcoop-api-node'),
      dbHost: envFirst(['TEST_GATE_REMOTE_DB_HOST'], 'localhost'),
      dbPort: envFirst(['TEST_GATE_REMOTE_DB_PORT'], '5432'),
      dbName: envFirst(['TEST_GATE_REMOTE_DB_NAME'], 'legalcoop'),
      dbUser: envFirst(['TEST_GATE_REMOTE_DB_USER'], 'legalcoop'),
      dbPasswordPresent: !!envFirst(['TEST_GATE_REMOTE_DB_PASSWORD'], 'legalcoop'),
      sshPasswordSource: sshPassword ? 'env:SSH_PASSWORD' : (existsSync(askpassPath) ? 'askpass.bat' : 'missing'),
    },
  }

  const childEnv = {
    ...process.env,
    TEST_BASE_URL: baseUrl,
    LIVE_BASE_URL: baseUrl,
    TEST_TENANT_SLUG: tenantSlug,
    TENANT_SLUG: tenantSlug,
    TEST_CROSS_TENANT_SLUG: crossTenantSlug,
    CROSS_TENANT_SLUG: crossTenantSlug,
    TEST_PLATFORM_USER: platformUser,
    PLATFORM_USER: platformUser,
    TEST_PLATFORM_PASSWORD: platformPassword,
    PLATFORM_PASSWORD: platformPassword,
    TEST_GATE_SYSTEM_ADMIN_LOGIN: resolved.gateAccounts.systemAdminCandidate,
    SYSTEM_ADMIN_LOGIN: resolved.gateAccounts.systemAdminCandidate,
    TEST_GATE_BUSINESS_LEAD_LOGIN: resolved.gateAccounts.businessLead,
    BUSINESS_LEAD_LOGIN: resolved.gateAccounts.businessLead,
    TEST_GATE_TENANT_FULL_VIEW_LOGIN: resolved.gateAccounts.tenantFullView,
    TENANT_FULL_VIEW_LOGIN: resolved.gateAccounts.tenantFullView,
    TEST_GATE_LEAD_LOGIN: resolved.gateAccounts.leadLawyer,
    LEAD_LOGIN: resolved.gateAccounts.leadLawyer,
    TEST_GATE_ASSISTANT_LOGIN: resolved.gateAccounts.assistant,
    ASSISTANT_LOGIN: resolved.gateAccounts.assistant,
    TEST_GATE_NON_MEMBER_LOGIN: resolved.gateAccounts.sameTenantNonMember,
    NON_MEMBER_LOGIN: resolved.gateAccounts.sameTenantNonMember,
    TEST_GATE_CROSS_TENANT_LOGIN: resolved.gateAccounts.crossTenantAdmin,
    CROSS_TENANT_LOGIN: resolved.gateAccounts.crossTenantAdmin,
    TEST_GATE_REMOTE_HOST: resolved.remote.host,
    TEST_GATE_REMOTE_USER: resolved.remote.user,
    TEST_GATE_REMOTE_API_DIR: resolved.remote.apiDir,
    TEST_GATE_REMOTE_DB_HOST: resolved.remote.dbHost,
    TEST_GATE_REMOTE_DB_PORT: resolved.remote.dbPort,
    TEST_GATE_REMOTE_DB_NAME: resolved.remote.dbName,
    TEST_GATE_REMOTE_DB_USER: resolved.remote.dbUser,
    TEST_GATE_REMOTE_DB_PASSWORD: envFirst(['TEST_GATE_REMOTE_DB_PASSWORD'], 'legalcoop'),
    TEST_PLAYWRIGHT_HEADLESS: String(resolved.playwrightHeadless),
    TEST_PLAYWRIGHT_SLOW_MO: String(resolved.playwrightSlowMo),
  }

  if (sshPassword) childEnv.SSH_PASSWORD = sshPassword

  return { resolved, childEnv }
}

function validateResolvedEnvironment(environment) {
  const missing = []
  if (!environment.baseUrl) missing.push('TEST_BASE_URL')
  if (!environment.tenantSlug) missing.push('TEST_TENANT_SLUG')
  if (!environment.platformUser) missing.push('TEST_PLATFORM_USER')
  if (!environment.platformPasswordPresent) missing.push('TEST_PLATFORM_PASSWORD')
  if (!environment.remote.host) missing.push('TEST_GATE_REMOTE_HOST')
  if (!environment.remote.user) missing.push('TEST_GATE_REMOTE_USER')
  if (!environment.remote.apiDir) missing.push('TEST_GATE_REMOTE_API_DIR')
  if (!environment.remote.dbHost) missing.push('TEST_GATE_REMOTE_DB_HOST')
  if (!environment.remote.dbPort) missing.push('TEST_GATE_REMOTE_DB_PORT')
  if (!environment.remote.dbName) missing.push('TEST_GATE_REMOTE_DB_NAME')
  if (!environment.remote.dbUser) missing.push('TEST_GATE_REMOTE_DB_USER')
  if (!environment.remote.dbPasswordPresent) missing.push('TEST_GATE_REMOTE_DB_PASSWORD')
  if (environment.remote.sshPasswordSource === 'missing') missing.push('SSH_PASSWORD_or_askpass.bat')
  return missing
}

function summarizeRoleBoundaryReport(report) {
  const summary = report?.summary || {}
  return {
    generatedAt: report?.generatedAt || null,
    reportFile: workspaceRelative(ROLE_BOUNDARY_REPORT_FILE),
    sampleCases: report?.sampleCases ? {
      roleMatrixCaseId: report.sampleCases.roleMatrixCase?.caseId || null,
      nonMemberBoundaryCaseId: report.sampleCases.nonMemberBoundaryCase?.caseId || null,
    } : null,
    summaryChecks: {
      nonMemberCaseAccessBlocked: summary.nonMemberCaseAccessBlocked === true,
      crossTenantCaseAccessBlocked: summary.crossTenantCaseAccessBlocked === true,
      systemAdminCandidateCaseAccessBlocked: summary.systemAdminCandidateCaseAccessBlocked === true,
      businessLeadCaseAccess200: summary.positiveCaseAccess200?.businessLead === true,
      leadLawyerCaseAccess200: summary.positiveCaseAccess200?.leadLawyer === true,
      assistantCaseAccess200: summary.positiveCaseAccess200?.assistant === true,
    },
  }
}

function summarizeGateReport(report) {
  return {
    status: report?.status || 'unknown',
    failedStage: report?.failedStage || null,
    manualCleanupRequired: report?.manualCleanupRequired === true,
    orphanProceedingIds: Array.isArray(report?.orphanProceedingIds) ? report.orphanProceedingIds : [],
    reportFile: workspaceRelative(PROCEEDINGS_REPORT_FILE),
    summaryFile: workspaceRelative(PROCEEDINGS_SUMMARY_FILE),
    apiReportFile: workspaceRelative(PROCEEDINGS_API_REPORT_FILE),
    browserReportFile: workspaceRelative(PROCEEDINGS_BROWSER_REPORT_FILE),
  }
}

async function runNodeScript(scriptPath, cwd, label, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => {
      const text = String(chunk)
      stdout += text
      process.stdout.write(text)
    })
    child.stderr.on('data', (chunk) => {
      const text = String(chunk)
      stderr += text
      process.stderr.write(text)
    })
    child.on('error', reject)
    child.on('close', (code) => {
      const result = {
        label,
        command: `${process.execPath} ${scriptPath}`,
        cwd,
        exitCode: code ?? 1,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      }
      if (code === 0) {
        resolve(result)
        return
      }
      const error = new Error(`${label} failed: exit=${result.exitCode}`)
      error.result = result
      reject(error)
    })
  })
}

async function runHealthCheck(url, attempts = 6) {
  let lastFailure = null
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { method: 'GET' })
      const text = await response.text()
      if (response.status === 200) {
        return {
          url,
          status: response.status,
          ok: true,
          bodyPreview: text.slice(0, 300),
        }
      }
      lastFailure = new Error(`http=${response.status}`)
    } catch (error) {
      lastFailure = error instanceof Error ? error : new Error(String(error))
    }
  }
  throw lastFailure || new Error(`health check failed: ${url}`)
}

function renderSummaryMarkdown(report) {
  const gate = report.steps?.proceedingsConvertPhase1Gate || {}
  return [
    '# Test Post-Deploy Acceptance Summary',
    '',
    `生成时间：${report.generatedAt}`,
    `环境：${report.baseUrl}`,
    `状态：${report.status === 'passed' ? '通过' : '失败'}`,
    `失败阶段：${report.failedStage || '—'}`,
    '',
    '## 步骤',
    '',
    `- test 域名 health：${report.steps?.testDomainHealth?.status === 'passed' ? '通过' : '失败'}`,
    `- live-role-boundary-smoke：${report.steps?.liveRoleBoundarySmoke?.status === 'passed' ? '通过' : '失败'}`,
    `- proceedings convert phase-1 gate：${gate.status === 'passed' ? '通过' : '失败'}`,
    `- gate failedStage：${gate.failedStage || '—'}`,
    `- gate manualCleanupRequired：${gate.manualCleanupRequired === true ? '是' : '否'}`,
    `- gate orphanProceedingIds：${gate.orphanProceedingIds?.length ? gate.orphanProceedingIds.join(', ') : '无'}`,
    '',
    '## 产物',
    '',
    `- post-deploy report：${workspaceRelative(REPORT_FILE)}`,
    `- post-deploy summary：${workspaceRelative(SUMMARY_FILE)}`,
    `- live-role-boundary report：${workspaceRelative(ROLE_BOUNDARY_REPORT_FILE)}`,
    `- proceedings gate report：${workspaceRelative(PROCEEDINGS_REPORT_FILE)}`,
    `- proceedings gate summary：${workspaceRelative(PROCEEDINGS_SUMMARY_FILE)}`,
    '',
  ].join('\n')
}

export async function runTestPostDeployAcceptance() {
  const { resolved, childEnv } = buildResolvedEnvironment()
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: resolved.baseUrl,
    tenantSlug: resolved.tenantSlug,
    status: 'running',
    failedStage: null,
    environment: resolved,
    artifacts: {
      reportFile: REPORT_FILE,
      summaryFile: SUMMARY_FILE,
      liveRoleBoundaryReportFile: ROLE_BOUNDARY_REPORT_FILE,
      proceedingsGateReportFile: PROCEEDINGS_REPORT_FILE,
      proceedingsGateSummaryFile: PROCEEDINGS_SUMMARY_FILE,
      proceedingsApiReportFile: PROCEEDINGS_API_REPORT_FILE,
      proceedingsBrowserReportFile: PROCEEDINGS_BROWSER_REPORT_FILE,
    },
    steps: {},
  }

  let currentStage = 'validate-environment'

  try {
    const missing = validateResolvedEnvironment(resolved)
    report.environment.missing = missing
    if (missing.length) {
      throw new Error(`missing required post-deploy env: ${missing.join(', ')}`)
    }

    currentStage = 'test-domain-health'
    const domainHealthUrl = `${resolved.baseUrl}/api/public/tenants/check?slug=${encodeURIComponent(resolved.tenantSlug)}`
    const domainHealth = await runHealthCheck(domainHealthUrl)
    report.steps.testDomainHealth = {
      status: 'passed',
      httpStatus: domainHealth.status,
      ...domainHealth,
    }

    currentStage = 'live-role-boundary-smoke'
    await runNodeScript(ROLE_BOUNDARY_SCRIPT, WEB_ROOT, 'live-role-boundary-smoke', childEnv)
    const roleBoundaryReport = readJsonIfExists(ROLE_BOUNDARY_REPORT_FILE)
    report.steps.liveRoleBoundarySmoke = {
      status: 'passed',
      ...summarizeRoleBoundaryReport(roleBoundaryReport),
    }

    currentStage = 'proceedings-convert-phase1-gate'
    await runNodeScript(PROCEEDINGS_GATE_SCRIPT, API_ROOT, 'proceedings convert phase-1 gate', childEnv)
    const gateReport = readJsonIfExists(PROCEEDINGS_REPORT_FILE)
    report.steps.proceedingsConvertPhase1Gate = summarizeGateReport(gateReport)
    if (report.steps.proceedingsConvertPhase1Gate.status !== 'passed') {
      throw new Error(`gate failedStage=${report.steps.proceedingsConvertPhase1Gate.failedStage || 'unknown'}`)
    }

    report.status = 'passed'
    report.failedStage = null
  } catch (error) {
    report.status = 'failed'
    report.failedStage = currentStage

    if (!report.steps.liveRoleBoundarySmoke && currentStage === 'live-role-boundary-smoke' && existsSync(ROLE_BOUNDARY_REPORT_FILE)) {
      report.steps.liveRoleBoundarySmoke = {
        status: 'failed',
        ...summarizeRoleBoundaryReport(readJsonIfExists(ROLE_BOUNDARY_REPORT_FILE)),
      }
    }

    if (!report.steps.proceedingsConvertPhase1Gate && currentStage === 'proceedings-convert-phase1-gate' && existsSync(PROCEEDINGS_REPORT_FILE)) {
      report.steps.proceedingsConvertPhase1Gate = summarizeGateReport(readJsonIfExists(PROCEEDINGS_REPORT_FILE))
    }

    report.failure = {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack || null : null,
      commandResult: error?.result || null,
    }
  } finally {
    const summary = renderSummaryMarkdown(report)
    await writeJson(REPORT_FILE, report)
    await writeText(SUMMARY_FILE, summary)
  }

  return report
}

const isDirectExecution = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (isDirectExecution) {
  runTestPostDeployAcceptance()
    .then((report) => {
      const gate = report.steps?.proceedingsConvertPhase1Gate || {}
      console.log(JSON.stringify({
        status: report.status,
        failedStage: report.failedStage,
        manualCleanupRequired: gate.manualCleanupRequired === true,
        orphanProceedingIds: gate.orphanProceedingIds || [],
        reportFile: REPORT_FILE,
        summaryFile: SUMMARY_FILE,
        gateReportFile: PROCEEDINGS_REPORT_FILE,
        gateSummaryFile: PROCEEDINGS_SUMMARY_FILE,
      }, null, 2))
      if (report.status !== 'passed') process.exitCode = 1
    })
    .catch((error) => {
      console.error(error)
      process.exitCode = 1
    })
}