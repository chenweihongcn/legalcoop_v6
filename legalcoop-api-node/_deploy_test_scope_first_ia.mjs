import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { NodeSSH } from 'node-ssh'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ssh = new NodeSSH()

const password = process.env.SSH_PASSWORD || ''
if (!password) {
  throw new Error('Missing SSH_PASSWORD')
}

const host = process.env.DEPLOY_HOST || 'legalcoop.cn'
const username = process.env.DEPLOY_USER || 'root'
const localBundle = path.join(__dirname, 'vite-config-bundle.mjs')
const localDist = path.join(__dirname, '..', 'legalcoop-web', 'dist')
const remoteRoot = '/opt/legalcoop-test'
const remoteBundle = `${remoteRoot}/legalcoop-api-node/vite-config-bundle.mjs`
const remoteWebDist = `${remoteRoot}/legalcoop-web/dist`
const pm2Name = 'legalcoop-api-test'
const localPostDeployAcceptanceScript = path.join(__dirname, 'scripts', 'run-test-post-deploy-acceptance.mjs')
const localPostDeployAcceptanceReport = path.resolve(__dirname, '..', 'temp', 'test-post-deploy-acceptance', 'report.json')
const localPostDeployAcceptanceSummary = path.resolve(__dirname, '..', 'temp', 'test-post-deploy-acceptance', 'summary.md')

function isTruthy(value) {
  return /^(1|true|yes|y|on)$/i.test(String(value || '').trim())
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch {
    return null
  }
}

async function runLocalNodeScript(scriptPath, label, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd: __dirname,
      env: { ...process.env, ...extraEnv },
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

function timestamp() {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const hh = String(now.getHours()).padStart(2, '0')
  const mi = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  return `${yyyy}${mm}${dd}-${hh}${mi}${ss}`
}

async function runRemote(command, label) {
  const result = await ssh.execCommand(command)
  if (result.stdout) console.log(result.stdout)
  if (result.stderr) console.error(result.stderr)
  if (result.code !== 0) {
    throw new Error(`${label} failed: exit=${result.code}`)
  }
  return result
}

async function runRemoteWithRetry(command, label, attempts = 6) {
  let lastError = null
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const result = await ssh.execCommand(command)
    if (result.stdout) console.log(result.stdout)
    if (result.stderr) console.error(result.stderr)
    if (result.code === 0) return result
    lastError = new Error(`${label} failed: exit=${result.code} (attempt ${attempt}/${attempts})`)
  }
  throw lastError || new Error(`${label} failed`)
}

async function main() {
  if (!fs.existsSync(localBundle)) {
    throw new Error(`Missing backend bundle: ${localBundle}`)
  }
  if (!fs.existsSync(path.join(localDist, 'index.html'))) {
    throw new Error(`Missing frontend dist: ${localDist}`)
  }

  await ssh.connect({ host, username, password })
  console.log(`SSH connected: ${username}@${host}`)

  const releaseId = `release-${timestamp()}`
  const remoteBackupDir = `${remoteRoot}/backups/${releaseId}`

  await runRemote(
    `bash -lc 'set -e; mkdir -p "${remoteBackupDir}/api" "${remoteBackupDir}/web-dist" "${remoteWebDist}"; ` +
    `if [ -f "${remoteBundle}" ]; then cp -a "${remoteBundle}" "${remoteBackupDir}/api/vite-config-bundle.mjs"; fi; ` +
    `if [ -d "${remoteWebDist}" ]; then cp -a "${remoteWebDist}/." "${remoteBackupDir}/web-dist/" 2>/dev/null || true; fi; ` +
    `echo "${remoteBackupDir}"'`,
    'remote backup'
  )

  await ssh.putFile(localBundle, remoteBundle)
  console.log('bundle uploaded')

  await runRemote(
    `bash -lc 'set -e; mkdir -p "${remoteWebDist}"; find "${remoteWebDist}" -mindepth 1 -maxdepth 1 -exec rm -rf {} +'`,
    'clean remote dist'
  )

  const uploaded = await ssh.putDirectory(localDist, remoteWebDist, {
    recursive: true,
    concurrency: 5,
    validate: (itemPath) => {
      const base = path.basename(itemPath)
      return !base.startsWith('.') && base !== 'node_modules'
    },
  })
  if (!uploaded) {
    throw new Error('frontend dist upload failed')
  }
  console.log('frontend dist uploaded')

  await runRemote(`node --check "${remoteBundle}"`, 'remote node --check')
  const reload = await runRemote(`pm2 reload ${pm2Name} --update-env`, 'pm2 reload')
  const pm2Status = await runRemote(`pm2 describe ${pm2Name}`, 'pm2 describe')
  const health = await runRemoteWithRetry(
    `bash -lc 'curl -sS -o /tmp/legalcoop-test-health.json -w "%{http_code}" "http://127.0.0.1:3100/api/public/tenants/check?slug=test"'`,
    '3100 health check'
  )
  const healthStatus = String(health.stdout || '').trim()
  if (healthStatus !== '200') {
    throw new Error(`3100 health check failed: http=${healthStatus || 'empty'}`)
  }

  let postDeployAcceptance = {
    requested: isTruthy(process.env.RUN_TEST_POST_DEPLOY_ACCEPTANCE) || isTruthy(process.env.RUN_TEST_POST_DEPLOY_PROCEEDINGS_GATE),
    executed: false,
    status: 'skipped',
    command: 'RUN_TEST_POST_DEPLOY_ACCEPTANCE=1 node legalcoop-api-node/_deploy_test_scope_first_ia.mjs',
    compatCommand: 'RUN_TEST_POST_DEPLOY_PROCEEDINGS_GATE=1 node legalcoop-api-node/_deploy_test_scope_first_ia.mjs',
    reportFile: localPostDeployAcceptanceReport,
    summaryFile: localPostDeployAcceptanceSummary,
  }

  if (postDeployAcceptance.requested) {
    console.log('running test post-deploy acceptance node...')
    try {
      await runLocalNodeScript(localPostDeployAcceptanceScript, 'test post-deploy acceptance', {
        TEST_BASE_URL: process.env.TEST_BASE_URL || 'https://test.legalcoop.cn',
        TEST_TENANT_SLUG: process.env.TEST_TENANT_SLUG || 'test',
        TEST_CROSS_TENANT_SLUG: process.env.TEST_CROSS_TENANT_SLUG || 'liangjian',
        TEST_PLATFORM_USER: process.env.TEST_PLATFORM_USER || process.env.PLATFORM_USER || 'admin',
        TEST_PLATFORM_PASSWORD: process.env.TEST_PLATFORM_PASSWORD || process.env.PLATFORM_PASSWORD || '',
        TEST_GATE_SYSTEM_ADMIN_LOGIN: process.env.TEST_GATE_SYSTEM_ADMIN_LOGIN || process.env.SYSTEM_ADMIN_LOGIN || 'admin',
        TEST_GATE_BUSINESS_LEAD_LOGIN: process.env.TEST_GATE_BUSINESS_LEAD_LOGIN || process.env.BUSINESS_LEAD_LOGIN || 'panxueliang',
        TEST_GATE_TENANT_FULL_VIEW_LOGIN: process.env.TEST_GATE_TENANT_FULL_VIEW_LOGIN || process.env.TENANT_FULL_VIEW_LOGIN || 'scopefullview',
        TEST_GATE_LEAD_LOGIN: process.env.TEST_GATE_LEAD_LOGIN || process.env.LEAD_LOGIN || 'zhangchunxi',
        TEST_GATE_ASSISTANT_LOGIN: process.env.TEST_GATE_ASSISTANT_LOGIN || process.env.ASSISTANT_LOGIN || 'zhaozhangjun',
        TEST_GATE_NON_MEMBER_LOGIN: process.env.TEST_GATE_NON_MEMBER_LOGIN || process.env.NON_MEMBER_LOGIN || 'luxiaoman',
        TEST_GATE_CROSS_TENANT_LOGIN: process.env.TEST_GATE_CROSS_TENANT_LOGIN || process.env.CROSS_TENANT_LOGIN || 'admin',
        TEST_GATE_REMOTE_HOST: process.env.TEST_GATE_REMOTE_HOST || host,
        TEST_GATE_REMOTE_USER: process.env.TEST_GATE_REMOTE_USER || username,
        TEST_GATE_REMOTE_API_DIR: process.env.TEST_GATE_REMOTE_API_DIR || `${remoteRoot}/legalcoop-api-node`,
        TEST_GATE_REMOTE_DB_HOST: process.env.TEST_GATE_REMOTE_DB_HOST || 'localhost',
        TEST_GATE_REMOTE_DB_PORT: process.env.TEST_GATE_REMOTE_DB_PORT || '5432',
        TEST_GATE_REMOTE_DB_NAME: process.env.TEST_GATE_REMOTE_DB_NAME || 'legalcoop',
        TEST_GATE_REMOTE_DB_USER: process.env.TEST_GATE_REMOTE_DB_USER || 'legalcoop',
        TEST_GATE_REMOTE_DB_PASSWORD: process.env.TEST_GATE_REMOTE_DB_PASSWORD || 'legalcoop',
        TEST_PLAYWRIGHT_HEADLESS: process.env.TEST_PLAYWRIGHT_HEADLESS || 'true',
        TEST_PLAYWRIGHT_SLOW_MO: process.env.TEST_PLAYWRIGHT_SLOW_MO || '0',
        SSH_PASSWORD: process.env.SSH_PASSWORD || password,
      })
      const acceptanceReport = readJsonIfExists(localPostDeployAcceptanceReport)
      const gateStep = acceptanceReport?.steps?.proceedingsConvertPhase1Gate || {}
      postDeployAcceptance = {
        ...postDeployAcceptance,
        executed: true,
        status: acceptanceReport?.status || 'passed',
        failedStage: acceptanceReport?.failedStage || null,
        testDomainHealth: acceptanceReport?.steps?.testDomainHealth?.status || null,
        liveRoleBoundarySmoke: acceptanceReport?.steps?.liveRoleBoundarySmoke?.status || null,
        liveRoleBoundaryReportFile: acceptanceReport?.artifacts?.liveRoleBoundaryReportFile || null,
        gateStatus: gateStep.status || null,
        manualCleanupRequired: gateStep.manualCleanupRequired === true,
        orphanProceedingIds: gateStep.orphanProceedingIds || [],
        gateReportFile: gateStep.reportFile || null,
        gateSummaryFile: gateStep.summaryFile || null,
      }
      if (postDeployAcceptance.status !== 'passed') {
        throw new Error(`failedStage=${postDeployAcceptance.failedStage || 'unknown'}`)
      }
    } catch (error) {
      const acceptanceReport = readJsonIfExists(localPostDeployAcceptanceReport)
      const gateStep = acceptanceReport?.steps?.proceedingsConvertPhase1Gate || {}
      const orphanProceedingIds = gateStep.orphanProceedingIds || []
      const manualCleanupRequired = gateStep.manualCleanupRequired === true
      const failedStage = acceptanceReport?.failedStage || 'unknown'
      const gateReportFile = gateStep.reportFile || 'temp/proceedings-convert-phase1/report.json'
      const gateSummaryFile = gateStep.summaryFile || 'temp/proceedings-convert-phase1/summary.md'
      throw new Error(
        `test post-deploy acceptance failed; failedStage=${failedStage}; manualCleanupRequired=${manualCleanupRequired ? 'yes' : 'no'}; orphanProceedingIds=${orphanProceedingIds.length ? orphanProceedingIds.join(',') : 'none'}; reportFile=${localPostDeployAcceptanceReport}; summaryFile=${localPostDeployAcceptanceSummary}; gateReportFile=${gateReportFile}; gateSummaryFile=${gateSummaryFile}; ${error.message || String(error)}`
      )
    }
  }

  console.log(JSON.stringify({
    ok: true,
    host,
    username,
    backupDir: remoteBackupDir,
    remoteBundle,
    remoteWebDist,
    pm2Name,
    reloadStdout: String(reload.stdout || '').trim(),
    pm2Describe: String(pm2Status.stdout || '').trim(),
    healthStatus,
    postDeployAcceptance,
  }, null, 2))

  ssh.dispose()
}

main().catch((error) => {
  console.error(error.message || String(error))
  process.exit(1)
})