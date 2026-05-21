import { spawn } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  ACCEPTANCE_FILE,
  API_REPORT_FILE,
  API_ROOT,
  BASE_URL,
  BROWSER_REPORT_FILE,
  COMBINED_REPORT_FILE,
  SUMMARY_FILE,
  WEB_ROOT,
  assert,
  describeGateEnvironment,
  mapProceedingKind,
  primaryProceeding,
  writeJson,
  writeText,
} from './proceedings-convert-phase1-lib.mjs'
import { runProceedingsConvertPhase1ApiSmoke } from './proceedings-convert-phase1-api-smoke.mjs'
import { runProceedingsConvertPhase1BrowserSmoke } from '../../legalcoop-web/scripts/playwright-proceedings-convert-phase1-smoke.mjs'

const GATE_COMMAND = 'npm run gate:test:proceedings-convert-phase1'
const GATE_COMPAT_COMMAND = 'npm run smoke:proceedings:phase1:test'
const GATE_ENTRY = 'node scripts/run-proceedings-convert-phase1-regression.mjs'
const GATE_POSITION = 'test 前后端部署完成 -> legalcoop-api-test reload 成功 -> 3100 health 通过 -> live-role-boundary-smoke 之后或同级 -> proceedings convert phase-1 gate -> 标记 test 验收通过'

function runCommand(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const useShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(command)
    const child = spawn(command, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: useShell,
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => {
      stdout += String(chunk)
    })
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk)
    })
    child.on('error', reject)
    child.on('close', (code) => {
      const result = {
        command: [command, ...args].join(' '),
        cwd,
        exitCode: code ?? 1,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      }
      if (code === 0) {
        resolve(result)
        return
      }
      const error = new Error(`command failed: ${result.command}`)
      error.result = result
      reject(error)
    })
  })
}

function workspaceRelative(filePath) {
  return path.relative(path.resolve(API_ROOT, '..'), filePath).replace(/\\/g, '/')
}

function uniqueStrings(values) {
  return [...new Set((Array.isArray(values) ? values : []).map((value) => String(value || '').trim()).filter(Boolean))]
}

function collectFieldValues(node, fieldName, collector = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectFieldValues(item, fieldName, collector)
    return collector
  }
  if (!node || typeof node !== 'object') return collector
  for (const [key, value] of Object.entries(node)) {
    if (key === fieldName) {
      if (Array.isArray(value)) collector.push(...value)
      else collector.push(value)
    }
    collectFieldValues(value, fieldName, collector)
  }
  return collector
}

function collectCleanupFailures(node, prefix = '', collector = []) {
  if (Array.isArray(node)) {
    node.forEach((item, index) => collectCleanupFailures(item, `${prefix}[${index}]`, collector))
    return collector
  }
  if (!node || typeof node !== 'object') return collector
  if (node.cleanupFailed === true) {
    collector.push({
      path: prefix || 'root',
      message: node.message || null,
    })
  }
  for (const [key, value] of Object.entries(node)) {
    const nextPrefix = prefix ? `${prefix}.${key}` : key
    collectCleanupFailures(value, nextPrefix, collector)
  }
  return collector
}

function summarizeCleanupBucket(cleanup) {
  const rows = Array.isArray(cleanup?.rows) ? cleanup.rows : []
  const primary = primaryProceeding(rows)
  return {
    cleanupFailed: cleanup?.cleanupFailed === true,
    message: cleanup?.message || null,
    deleteIds: uniqueStrings(cleanup?.deleteIds || []),
    rowCount: rows.length,
    primaryId: primary?.id || null,
    primaryKind: primary ? mapProceedingKind(primary) : null,
  }
}

function buildCleanupSummary(report) {
  const createdProceedingIds = uniqueStrings([
    ...collectFieldValues(report.apiSmoke, 'createdProceedingId'),
    ...collectFieldValues(report.browserSmoke, 'createdProceedingId'),
  ])
  const cleanupDeleteIds = uniqueStrings([
    ...collectFieldValues(report.apiSmoke, 'deleteIds'),
    ...collectFieldValues(report.browserSmoke, 'deleteIds'),
  ])
  const cleanupFailures = collectCleanupFailures({
    api: report.apiSmoke,
    browser: report.browserSmoke,
  })
  const orphanProceedingIds = createdProceedingIds.filter((id) => !cleanupDeleteIds.includes(id))
  const finalBaselines = {
    apiMainCase: summarizeCleanupBucket(report.apiSmoke?.finalCleanup?.mainCase),
    apiRoleMatrix: summarizeCleanupBucket(report.apiSmoke?.finalCleanup?.roleMatrix),
    browserMainCase: summarizeCleanupBucket(report.browserSmoke?.finalCleanup?.mainCase),
    browserRoleMatrix: summarizeCleanupBucket(report.browserSmoke?.finalCleanup?.roleMatrix),
  }
  return {
    createdProceedingIds,
    cleanupDeleteIds,
    orphanProceedingIds,
    cleanupFailures,
    finalBaselines,
    manualCleanupRequired: cleanupFailures.length > 0 || orphanProceedingIds.length > 0,
  }
}

function renderResultLine(label, result) {
  const status = result?.passed ? '通过' : '失败'
  return `- ${label}：${status}`
}

function renderSubreportLine(label, report) {
  const status = report?.status === 'passed' ? '通过' : (report?.status === 'failed' ? '失败' : '未执行')
  const failedStage = report?.failedStage ? `；failedStage=${report.failedStage}` : ''
  return `- ${label}：${status}${failedStage}`
}

function renderCleanupLine(label, cleanup) {
  if (cleanup.cleanupFailed) {
    return `- ${label}：失败；${cleanup.message || 'cleanup failed'}`
  }
  return `- ${label}：通过；rows=${cleanup.rowCount}，primary=${cleanup.primaryId || '—'}，kind=${cleanup.primaryKind || '—'}`
}

function renderSummaryMarkdown(report) {
  const cleanup = report.cleanupSummary || buildCleanupSummary(report)
  return [
    '# Proceedings Convert Phase-1 Test Gate Summary',
    '',
    `生成时间：${report.generatedAt}`,
    `环境：${report.baseUrl}`,
    `状态：${report.status === 'passed' ? '通过' : '失败'}`,
    `失败阶段：${report.failedStage || '—'}`,
    `是否需要人工 cleanup：${cleanup.manualCleanupRequired ? '是' : '否'}`,
    `孤儿 proceedingId：${cleanup.orphanProceedingIds.length ? cleanup.orphanProceedingIds.join(', ') : '无'}`,
    '',
    '## 子结果',
    '',
    renderSubreportLine('API smoke', report.apiSmoke),
    renderSubreportLine('Browser smoke', report.browserSmoke),
    '',
    '## Cleanup',
    '',
    renderCleanupLine('API main case', cleanup.finalBaselines.apiMainCase),
    renderCleanupLine('API role-matrix', cleanup.finalBaselines.apiRoleMatrix),
    renderCleanupLine('Browser main case', cleanup.finalBaselines.browserMainCase),
    renderCleanupLine('Browser role-matrix', cleanup.finalBaselines.browserRoleMatrix),
    '',
    '## 产物',
    '',
    `- report.json：${workspaceRelative(COMBINED_REPORT_FILE)}`,
    `- summary.md：${workspaceRelative(SUMMARY_FILE)}`,
    `- api-report.json：${workspaceRelative(API_REPORT_FILE)}`,
    `- browser-report.json：${workspaceRelative(BROWSER_REPORT_FILE)}`,
    `- acceptance.md：${workspaceRelative(ACCEPTANCE_FILE)}`,
    '',
  ].join('\n')
}

function renderAcceptanceMarkdown(report) {
  const api = report.apiSmoke || {}
  const browser = report.browserSmoke || {}
  const apiPhase1 = api.phase1 || {}
  const apiPhase2 = api.phase2 || {}
  const permissions = api.permissions || {}
  const errors = api.errors || {}
  const cleanup = report.cleanupSummary || buildCleanupSummary(report)
  const env = report.environment || describeGateEnvironment()

  return [
    '# Proceedings Convert Phase-1 测试站回归验收记录',
    '',
    `日期：${report.generatedAt.slice(0, 10)}`,
    `环境：${report.baseUrl}`,
    '范围：phase-1 仅覆盖 nonlit_to_litigation、nonlit_to_arbitration、litigation_to_execution、arbitration_to_execution 四条转换链路的 smoke 与验收记录固化',
    `状态：${report.status === 'passed' ? '通过' : '失败'}`,
    '',
    '## 本轮结论',
    '',
    report.status === 'passed'
      ? 'Proceedings convert phase-1 已在 test 真实环境通过，并已纳入 test 发布 gate。当前结论只代表 phase-1 四条转换链路、对应写库断言、权限边界、浏览器保存刷新链路和 cleanup 已闭环；这不代表 proceedings 已完成全量一等对象化。'
      : `本轮 gate 未完全通过；failedStage=${report.failedStage || 'unknown'}，请结合 report.json、summary.md 和 cleanup 结果继续处理。当前不得将本次 test 发布标记为 phase-1 验收通过。`,
    '',
    '## Test Gate 接入',
    '',
    `- 正式 gate 命令：${GATE_COMMAND}`,
    `- 兼容 smoke 命令：${GATE_COMPAT_COMMAND}`,
    `- 直接入口：${GATE_ENTRY}`,
    `- 推荐挂载位置：${GATE_POSITION}`,
    '- 可选自动挂载：运行 _deploy_test_scope_first_ia.mjs 前设置 RUN_TEST_POST_DEPLOY_PROCEEDINGS_GATE=1。',
    '- gate 失败即中止：失败阶段、孤儿 proceedingId、manual cleanup 提示会写入 report.json 和 summary.md。',
    '',
    '## 一键复跑',
    '',
    `- 在 legalcoop-api-node 目录执行：${GATE_COMMAND}`,
    '- 该入口会顺序执行：vue-tsc -b、node --check vite-config-bundle.mjs、API smoke、浏览器 smoke，并更新 report.json、summary.md 与本 markdown。',
    '',
    '## 静态检查',
    '',
    renderResultLine('vue-tsc -b', report.staticChecks?.vueTsc),
    renderResultLine('node --check vite-config-bundle.mjs', report.staticChecks?.nodeCheck),
    '',
    '## API 正向链路',
    '',
    `- nonlit_to_litigation：${apiPhase1.nonlitToLitigation?.status || '未执行'}，createdProceedingId=${apiPhase1.nonlitToLitigation?.createdProceedingId || '—'}`,
    `- litigation_to_execution：${apiPhase1.litigationToExecution?.status || '未执行'}，createdProceedingId=${apiPhase1.litigationToExecution?.createdProceedingId || '—'}`,
    `- nonlit_to_arbitration：${apiPhase2.nonlitToArbitration?.status || '未执行'}，createdProceedingId=${apiPhase2.nonlitToArbitration?.createdProceedingId || '—'}`,
    `- arbitration_to_execution：${apiPhase2.arbitrationToExecution?.status || '未执行'}，createdProceedingId=${apiPhase2.arbitrationToExecution?.createdProceedingId || '—'}`,
    '',
    '## 写库断言',
    '',
    `- phase1 branch/source_type/source_record_id/conversion/single-primary：${apiPhase1.assertions ? '通过' : '未执行'}`,
    `- phase2 branch/source_type/source_record_id/conversion/single-primary：${apiPhase2.assertions ? '通过' : '未执行'}`,
    `- executionBasisAnchor（审判转执行）：${apiPhase1.assertions?.executionAnchorStored === true ? '通过' : '未通过'}`,
    `- executionBasisAnchor（仲裁转执行）：${apiPhase2.assertions?.executionAnchorStored === true ? '通过' : '未通过'}`,
    '',
    '## 错误分支',
    '',
    `- templateMismatch：${errors.templateMismatch?.status || '未执行'}`,
    `- sourceNotFound：${errors.sourceNotFound?.status || '未执行'}`,
    `- sourceNotInCase：${errors.sourceNotInCase?.status || '未执行'}`,
    `- source 非当前 primary：${errors.sourceNotPrimary?.status || '未执行'}`,
    `- 无权限（assistant）：${permissions.assistant?.status || '未执行'}`,
    '',
    '## 权限边界',
    '',
    `- 案件负责人可转换：${permissions.businessLead?.status === 201 ? '通过' : '未通过'}`,
    `- 主办可转换：${permissions.leadLawyer?.status === 201 ? '通过' : '未通过'}`,
    `- assistant 默认不可转换：${permissions.assistant?.status === 403 ? '通过' : '未通过'}`,
    `- systemAdmin 不因系统身份可转换：${permissions.systemAdminCandidate?.status === 403 ? '通过' : '未通过'}`,
    `- case.view.all 只查看不转换：${permissions.tenantFullView?.status === 403 ? '通过' : '未通过'}`,
    `- sameTenantNonMember 不可转换：${[403, 404].includes(permissions.sameTenantNonMember?.status || 0) ? '通过' : '未通过'}`,
    `- crossTenant 不可转换：${[403, 404].includes(permissions.crossTenantAdmin?.status || 0) ? '通过' : '未通过'}`,
    '',
    '## 浏览器链路',
    '',
    `- 入口权限矩阵：${browser.permissionUi ? '已执行' : '未执行'}`,
    `- nonlit→litigation→execution：${browser.chainA?.afterSecondReload?.workspace === 'execution' ? '通过' : '未通过'}`,
    `- nonlit→arbitration→execution：${browser.chainB?.afterSecondReload?.workspace === 'execution' ? '通过' : '未通过'}`,
    `- 刷新后保持真实分支：${browser.chainA?.afterSecondReload?.hasExecutionBranch && browser.chainB?.afterSecondReload?.hasExecutionBranch ? '通过' : '未通过'}`,
    '',
    '## Cleanup',
    '',
    renderCleanupLine('API main case cleanup', cleanup.finalBaselines.apiMainCase),
    renderCleanupLine('API role-matrix cleanup', cleanup.finalBaselines.apiRoleMatrix),
    renderCleanupLine('浏览器 main case cleanup', cleanup.finalBaselines.browserMainCase),
    renderCleanupLine('浏览器 role-matrix cleanup', cleanup.finalBaselines.browserRoleMatrix),
    `- 是否需要人工 cleanup：${cleanup.manualCleanupRequired ? '是' : '否'}`,
    `- 孤儿 proceedingId：${cleanup.orphanProceedingIds.length ? cleanup.orphanProceedingIds.join(', ') : '无'}`,
    '',
    '## 环境变量',
    '',
    '- TEST_BASE_URL',
    '- TEST_TENANT_SLUG',
    '- TEST_PLATFORM_USER / TEST_PLATFORM_PASSWORD',
    '- TEST_GATE_BUSINESS_LEAD_LOGIN / TEST_GATE_LEAD_LOGIN / TEST_GATE_ASSISTANT_LOGIN',
    '- TEST_GATE_TENANT_FULL_VIEW_LOGIN / TEST_GATE_SYSTEM_ADMIN_LOGIN / TEST_GATE_NON_MEMBER_LOGIN / TEST_GATE_CROSS_TENANT_LOGIN',
    '- TEST_GATE_REMOTE_HOST / TEST_GATE_REMOTE_USER / TEST_GATE_REMOTE_API_DIR',
    '- TEST_GATE_REMOTE_DB_HOST / TEST_GATE_REMOTE_DB_PORT / TEST_GATE_REMOTE_DB_NAME / TEST_GATE_REMOTE_DB_USER / TEST_GATE_REMOTE_DB_PASSWORD',
    '- SSH_PASSWORD 或 askpass.bat',
    '- TEST_PLAYWRIGHT_HEADLESS / TEST_PLAYWRIGHT_SLOW_MO',
    `- 当前 gate 解析值：baseUrl=${env.baseUrl}，tenantSlug=${env.tenantSlug}，remoteHost=${env.remote.host}，playwrightHeadless=${env.playwright.headless}`,
    '',
    '## 排除范围',
    '',
    '- 不扩模板。',
    '- 不接非诉转执行。',
    '- 不接终本恢复执行。',
    '- 不接执行异议 / 复议。',
    '- 不做执行依据完整建模。',
    '- 不改 caseCategory / caseType / 列表 view resolver / 导出 / 详情路由 / 数据库结构。',
    '',
    '## 证据文件',
    '',
    `- 汇总报告：${workspaceRelative(COMBINED_REPORT_FILE)}`,
    `- gate 摘要：${workspaceRelative(SUMMARY_FILE)}`,
    `- API 报告：${workspaceRelative(API_REPORT_FILE)}`,
    `- 浏览器报告：${workspaceRelative(BROWSER_REPORT_FILE)}`,
    '',
    '## 本轮收口表述',
    '',
    '可以写成：“proceedings convert phase-1 已在 test 真实环境通过，并已纳入 test 发布 gate；但这不是 proceedings 全量一等对象化完成。”',
    '',
  ].join('\n')
}

export async function runProceedingsConvertPhase1Regression() {
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    status: 'running',
    failedStage: null,
    staticChecks: {},
    environment: describeGateEnvironment(),
    gate: {
      command: GATE_COMMAND,
      compatCommand: GATE_COMPAT_COMMAND,
      entry: GATE_ENTRY,
      recommendedPosition: GATE_POSITION,
    },
    artifacts: {
      combinedReport: COMBINED_REPORT_FILE,
      summaryFile: SUMMARY_FILE,
      acceptanceFile: ACCEPTANCE_FILE,
      apiReport: API_REPORT_FILE,
      browserReport: BROWSER_REPORT_FILE,
    },
  }

  let currentStage = 'static-check:vue-tsc'

  try {
    report.staticChecks.vueTsc = { passed: false }
    report.staticChecks.nodeCheck = { passed: false }

    const vueTscCli = path.join(WEB_ROOT, 'node_modules', 'vue-tsc', 'bin', 'vue-tsc.js')
    const vueTscResult = await runCommand(process.execPath, [vueTscCli, '-b'], WEB_ROOT)
    report.staticChecks.vueTsc = { passed: true, command: vueTscResult.command, cwd: vueTscResult.cwd }

    currentStage = 'static-check:node-check'
    const nodeCheckResult = await runCommand(process.execPath, ['--check', path.join(API_ROOT, 'vite-config-bundle.mjs')], API_ROOT)
    report.staticChecks.nodeCheck = { passed: true, command: nodeCheckResult.command, cwd: nodeCheckResult.cwd }

    currentStage = 'api-smoke'
    report.apiSmoke = await runProceedingsConvertPhase1ApiSmoke()
    assert(report.apiSmoke.status === 'passed', 'API smoke failed', report.apiSmoke.failure || report.apiSmoke)

    currentStage = 'browser-smoke'
    report.browserSmoke = await runProceedingsConvertPhase1BrowserSmoke()
    assert(report.browserSmoke.status === 'passed', 'browser smoke failed', report.browserSmoke.failure || report.browserSmoke)

    currentStage = 'cleanup-review'
    report.cleanupSummary = buildCleanupSummary(report)
    report.createdProceedingIds = report.cleanupSummary.createdProceedingIds
    report.cleanupDeleteIds = report.cleanupSummary.cleanupDeleteIds
    report.orphanProceedingIds = report.cleanupSummary.orphanProceedingIds
    report.cleanupFailures = report.cleanupSummary.cleanupFailures
    report.manualCleanupRequired = report.cleanupSummary.manualCleanupRequired
    report.finalBaselines = report.cleanupSummary.finalBaselines
    assert(!report.manualCleanupRequired, 'cleanup review failed', {
      orphanProceedingIds: report.orphanProceedingIds,
      cleanupFailures: report.cleanupFailures,
    })

    report.failedStage = null
    report.status = 'passed'
  } catch (error) {
    report.status = 'failed'
    report.failedStage = currentStage
    report.cleanupSummary = report.cleanupSummary || buildCleanupSummary(report)
    report.createdProceedingIds = report.cleanupSummary.createdProceedingIds
    report.cleanupDeleteIds = report.cleanupSummary.cleanupDeleteIds
    report.orphanProceedingIds = report.cleanupSummary.orphanProceedingIds
    report.cleanupFailures = report.cleanupSummary.cleanupFailures
    report.manualCleanupRequired = report.cleanupSummary.manualCleanupRequired
    report.finalBaselines = report.cleanupSummary.finalBaselines
    if (!report.failure) {
      report.failure = {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack || null : null,
        commandResult: error?.result || null,
      }
    }
  } finally {
    const acceptance = renderAcceptanceMarkdown(report)
    const summary = renderSummaryMarkdown(report)
    await writeJson(COMBINED_REPORT_FILE, report)
    await writeText(SUMMARY_FILE, summary)
    await writeText(ACCEPTANCE_FILE, acceptance)
  }

  return report
}

const isDirectExecution = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (isDirectExecution) {
  runProceedingsConvertPhase1Regression()
    .then((report) => {
      console.log(JSON.stringify({
        status: report.status,
        failedStage: report.failedStage,
        manualCleanupRequired: report.manualCleanupRequired === true,
        orphanProceedingIds: report.orphanProceedingIds || [],
        summaryFile: SUMMARY_FILE,
        combinedReport: COMBINED_REPORT_FILE,
        acceptanceFile: ACCEPTANCE_FILE,
      }, null, 2))
      if (report.status !== 'passed') process.exitCode = 1
    })
    .catch((error) => {
      console.error(error)
      process.exitCode = 1
    })
}