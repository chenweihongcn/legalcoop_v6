import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import {
  BASE_URL,
  BROWSER_REPORT_FILE,
  MAIN_CASE_ID,
  MAIN_SOURCE_ID,
  PLAYWRIGHT_HEADLESS,
  PLAYWRIGHT_SLOW_MO,
  ROLE_MATRIX_CASE_ID,
  assert,
  convertProceeding,
  countPrimaryIds,
  createRemoteDb,
  ensureRoleMatrixFixture,
  getCaseProceedingsDb,
  listProceedingsApi,
  mapProceedingKind,
  primaryProceeding,
  resolveSmokeContext,
  writeJson,
} from '../../legalcoop-api-node/scripts/proceedings-convert-phase1-lib.mjs'

function detectWorkspace(text) {
  if (text.includes('非诉工作区')) return 'nonlit'
  if (text.includes('审判工作区')) return 'litigation'
  if (text.includes('仲裁工作区')) return 'arbitration'
  if (text.includes('执行工作区')) return 'execution'
  return 'unknown'
}

function idSet(items) {
  return new Set((Array.isArray(items) ? items : []).map((item) => item.id).filter(Boolean))
}

function diffIds(beforeItems, afterItems) {
  const before = idSet(beforeItems)
  return (Array.isArray(afterItems) ? afterItems : []).map((item) => item.id).filter((id) => id && !before.has(id))
}

async function waitForWorkspaceText(page, expectedWorkspace, timeoutMs = 15000) {
  const workspaceText = {
    nonlit: '非诉工作区',
    litigation: '审判工作区',
    arbitration: '仲裁工作区',
    execution: '执行工作区',
  }[expectedWorkspace]
  const startedAt = Date.now()
  let latestText = ''
  while (Date.now() - startedAt < timeoutMs) {
    latestText = await page.locator('body').innerText()
    if (workspaceText && latestText.includes(workspaceText)) return latestText
    await page.waitForTimeout(400)
  }
  return latestText || page.locator('body').innerText()
}

async function openCasePage(browser, account, caseId) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(`${BASE_URL}/t/${account.tenantSlug}/login`, { waitUntil: 'domcontentloaded' })
  await page.locator('input[placeholder="请输入用户名 / 手机号 / 邮箱"]').fill(account.loginName)
  await page.locator('input[placeholder="请输入密码"]').fill(account.password)
  await page.locator('.btn-login').click()
  await page.waitForURL((url) => url.pathname.startsWith('/app/'), { timeout: 60000 })
  await page.goto(`${BASE_URL}/app/cases/${caseId}/detail?tab=workbench&workspace=workbench`, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle')
  return { context, page }
}

async function visibleButton(page, label) {
  return page.locator('button', { hasText: label }).first().isVisible().catch(() => false)
}

async function openPreview(page, actionLabel) {
  const action = page.locator('button', { hasText: actionLabel }).first()
  assert(await action.isVisible().catch(() => false), `action button not visible: ${actionLabel}`)
  await action.click({ timeout: 5000 })
  await page.locator('button', { hasText: '生成本页预览' }).first().click({ timeout: 5000 })
  await page.locator('button', { hasText: '正式保存' }).first().waitFor({ state: 'visible', timeout: 10000 })
  const bodyText = await page.locator('body').innerText()
  assert(bodyText.includes('UI-only 预览'), 'preview banner should be visible after generating preview')
}

async function savePreview(page) {
  const saveButton = page.locator('button', { hasText: '正式保存' }).first()
  assert(await saveButton.isVisible().catch(() => false), 'formal save button should be visible')
  await saveButton.click({ timeout: 5000 })
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(400)
}

async function verifyUiPermission(report, browser, accounts) {
  const checks = [
    { key: 'businessLead', expectTrial: true, expectArbitration: true, expectModal: true },
    { key: 'leadLawyer', expectTrial: true, expectArbitration: true, expectModal: true },
    { key: 'assistant', expectTrial: false, expectArbitration: false, expectModal: false },
    { key: 'systemAdminCandidate', expectTrial: false, expectArbitration: false, expectModal: false },
    { key: 'tenantFullView', expectTrial: false, expectArbitration: false, expectModal: false },
  ]

  report.permissionUi = {}

  for (const check of checks) {
    const { context, page } = await openCasePage(browser, accounts[check.key], ROLE_MATRIX_CASE_ID)
    try {
      const bodyText = await page.locator('body').innerText()
      const hasTurnTrial = await visibleButton(page, '转审判')
      const hasTurnArbitration = await visibleButton(page, '转仲裁')
      let modalOpened = false
      if (hasTurnTrial && check.expectModal) {
        await page.locator('button', { hasText: '转审判' }).first().click({ timeout: 5000 })
        await page.waitForTimeout(400)
        const modalText = await page.locator('body').innerText()
        modalOpened = modalText.includes('新增程序分支') && modalText.includes('生成本页预览')
        const cancel = page.locator('button', { hasText: '取消' }).first()
        if (await cancel.isVisible().catch(() => false)) {
          await cancel.click({ timeout: 5000 })
          await page.waitForTimeout(300)
        }
      }
      report.permissionUi[check.key] = {
        workspace: detectWorkspace(bodyText),
        hasTurnTrial,
        hasTurnArbitration,
        modalOpened,
      }
      assert(report.permissionUi[check.key].workspace === 'nonlit', `${check.key} should land on nonlit workspace`, report.permissionUi[check.key])
      assert(hasTurnTrial === check.expectTrial, `${check.key} turn-trial visibility mismatch`, report.permissionUi[check.key])
      assert(hasTurnArbitration === check.expectArbitration, `${check.key} turn-arbitration visibility mismatch`, report.permissionUi[check.key])
      assert(modalOpened === check.expectModal, `${check.key} modal-open ability mismatch`, report.permissionUi[check.key])
    } finally {
      await context.close()
    }
  }
}

async function runChainPhase(report, browser, token, account, config) {
  const { context, page } = await openCasePage(browser, account, MAIN_CASE_ID)
  try {
    const beforeItems = (await listProceedingsApi(token, MAIN_CASE_ID)).items
    const beforeText = await page.locator('body').innerText()
    report[config.phaseKey] = {
      initialWorkspace: detectWorkspace(beforeText),
      initialIds: beforeItems.map((item) => item.id),
    }
    assert(report[config.phaseKey].initialWorkspace === 'nonlit', `${config.phaseKey} should start from nonlit workspace`, report[config.phaseKey])

    await openPreview(page, config.firstAction)
    await savePreview(page)
    const afterFirstSave = await listProceedingsApi(token, MAIN_CASE_ID)
    const afterFirstText = await waitForWorkspaceText(page, config.expectedFirstWorkspace)
    const firstCreatedIds = diffIds(beforeItems, afterFirstSave.items)
    assert(firstCreatedIds.length === 1, `${config.phaseKey} first save should create one proceeding`, { beforeItems, afterFirstSave })
    const branchId = firstCreatedIds[0]
    report[config.phaseKey].afterFirstSave = {
      createdProceedingId: branchId,
      workspace: detectWorkspace(afterFirstText),
      primaryIds: countPrimaryIds(afterFirstSave.items),
    }
    assert(report[config.phaseKey].afterFirstSave.workspace === config.expectedFirstWorkspace, `${config.phaseKey} first save workspace mismatch`, report[config.phaseKey].afterFirstSave)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    const afterFirstReloadText = await page.locator('body').innerText()
    report[config.phaseKey].afterFirstReload = {
      workspace: detectWorkspace(afterFirstReloadText),
      hasCreatedBranch: afterFirstReloadText.includes(config.expectedFirstTitle),
    }
    assert(report[config.phaseKey].afterFirstReload.workspace === config.expectedFirstWorkspace, `${config.phaseKey} first reload workspace mismatch`, report[config.phaseKey].afterFirstReload)

    await openPreview(page, '转执行')
    await savePreview(page)
    const afterSecondSave = await listProceedingsApi(token, MAIN_CASE_ID)
    const afterSecondText = await waitForWorkspaceText(page, 'execution')
    const secondCreatedIds = diffIds(afterFirstSave.items, afterSecondSave.items)
    assert(secondCreatedIds.length === 1, `${config.phaseKey} second save should create one proceeding`, { afterFirstSave, afterSecondSave })
    const executionId = secondCreatedIds[0]
    report[config.phaseKey].afterSecondSave = {
      createdProceedingId: executionId,
      workspace: detectWorkspace(afterSecondText),
      primaryIds: countPrimaryIds(afterSecondSave.items),
      hasTimelineExecution: afterSecondText.includes('执行程序'),
      hasIntermediateBranch: afterSecondText.includes(config.expectedFirstTitle),
    }
    assert(report[config.phaseKey].afterSecondSave.workspace === 'execution', `${config.phaseKey} second save should switch to execution workspace`, report[config.phaseKey].afterSecondSave)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')
    const afterSecondReloadText = await page.locator('body').innerText()
    report[config.phaseKey].afterSecondReload = {
      workspace: detectWorkspace(afterSecondReloadText),
      hasExecutionBranch: afterSecondReloadText.includes('执行程序'),
      hasIntermediateBranch: afterSecondReloadText.includes(config.expectedFirstTitle),
    }
    assert(report[config.phaseKey].afterSecondReload.workspace === 'execution', `${config.phaseKey} second reload should stay on execution workspace`, report[config.phaseKey].afterSecondReload)
  } finally {
    await context.close()
  }
}

export async function runProceedingsConvertPhase1BrowserSmoke() {
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    status: 'running',
    failedStage: null,
  }

  let remoteDb = null
  let browser = null
  let context = null
  let mainBaselineRows = []
  let roleMatrixOriginalBaselineRows = []
  let currentStage = 'resolve-smoke-context'

  try {
    currentStage = 'resolve-smoke-context'
    context = await resolveSmokeContext()
    currentStage = 'create-remote-db'
    remoteDb = await createRemoteDb()
    currentStage = 'load-main-baseline'
    mainBaselineRows = await getCaseProceedingsDb(remoteDb, context.accounts.businessLead.tenantId, MAIN_CASE_ID)
    assert(primaryProceeding(mainBaselineRows)?.id === MAIN_SOURCE_ID, 'browser smoke main baseline primary mismatch', mainBaselineRows)
    assert(mapProceedingKind(primaryProceeding(mainBaselineRows)) === 'nonlit', 'browser smoke main baseline should be nonlit', mainBaselineRows)

    currentStage = 'ensure-role-matrix-fixture'
    const fixture = await ensureRoleMatrixFixture({
      remoteDb,
      account: context.accounts.businessLead,
      token: context.tokens.businessLead,
    })
    roleMatrixOriginalBaselineRows = fixture.baselineRows
    const roleMatrixWorkingBaselineRows = await getCaseProceedingsDb(remoteDb, context.accounts.businessLead.tenantId, ROLE_MATRIX_CASE_ID)
    assert(mapProceedingKind(primaryProceeding(roleMatrixWorkingBaselineRows)) === 'nonlit', 'browser smoke role-matrix baseline should be nonlit', roleMatrixWorkingBaselineRows)

    currentStage = 'launch-browser'
    browser = await chromium.launch({ headless: PLAYWRIGHT_HEADLESS, slowMo: PLAYWRIGHT_SLOW_MO })

    currentStage = 'permission-ui'
    await verifyUiPermission(report, browser, context.accounts)

    currentStage = 'chain-a'
    await runChainPhase(report, browser, context.tokens.businessLead, context.accounts.businessLead, {
      phaseKey: 'chainA',
      firstAction: '转审判',
      expectedFirstWorkspace: 'litigation',
      expectedFirstTitle: '审判程序',
    })
    currentStage = 'chain-a-cleanup'
    report.chainACleanup = await remoteDb.restoreCaseBaseline({
      tenantId: context.accounts.businessLead.tenantId,
      caseId: MAIN_CASE_ID,
      baselineRows: mainBaselineRows,
      updatedBy: context.accounts.businessLead.userId,
    })
    assert(primaryProceeding(report.chainACleanup.rows || [])?.id === MAIN_SOURCE_ID, 'chainA cleanup should restore main baseline', report.chainACleanup)

    currentStage = 'chain-b'
    await runChainPhase(report, browser, context.tokens.businessLead, context.accounts.businessLead, {
      phaseKey: 'chainB',
      firstAction: '转仲裁',
      expectedFirstWorkspace: 'arbitration',
      expectedFirstTitle: '仲裁程序',
    })
    currentStage = 'chain-b-cleanup'
    report.chainBCleanup = await remoteDb.restoreCaseBaseline({
      tenantId: context.accounts.businessLead.tenantId,
      caseId: MAIN_CASE_ID,
      baselineRows: mainBaselineRows,
      updatedBy: context.accounts.businessLead.userId,
    })
    assert(primaryProceeding(report.chainBCleanup.rows || [])?.id === MAIN_SOURCE_ID, 'chainB cleanup should restore main baseline', report.chainBCleanup)

    currentStage = 'final-cleanup'
    report.finalCleanup = {
      mainCase: await remoteDb.restoreCaseBaseline({
        tenantId: context.accounts.businessLead.tenantId,
        caseId: MAIN_CASE_ID,
        baselineRows: mainBaselineRows,
        updatedBy: context.accounts.businessLead.userId,
      }),
      roleMatrix: await remoteDb.restoreCaseBaseline({
        tenantId: context.accounts.businessLead.tenantId,
        caseId: ROLE_MATRIX_CASE_ID,
        baselineRows: roleMatrixOriginalBaselineRows,
        updatedBy: context.accounts.businessLead.userId,
      }),
    }
    assert(primaryProceeding(report.finalCleanup.mainCase.rows || [])?.id === MAIN_SOURCE_ID, 'browser final cleanup should restore main source primary', report.finalCleanup.mainCase)
    assert((report.finalCleanup.roleMatrix.rows || []).length === roleMatrixOriginalBaselineRows.length, 'browser final cleanup should restore role-matrix baseline', report.finalCleanup.roleMatrix)

    report.failedStage = null
    report.status = 'passed'
  } catch (error) {
    report.status = 'failed'
    report.failedStage = currentStage
    report.failure = {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack || null : null,
    }
    if (remoteDb && context) {
      report.finalCleanup = report.finalCleanup || {}
      try {
        report.finalCleanup.mainCase = await remoteDb.restoreCaseBaseline({
          tenantId: context.accounts.businessLead.tenantId,
          caseId: MAIN_CASE_ID,
          baselineRows: mainBaselineRows,
          updatedBy: context.accounts.businessLead.userId,
        })
      } catch (cleanupError) {
        report.finalCleanup.mainCase = {
          cleanupFailed: true,
          message: cleanupError instanceof Error ? cleanupError.message : String(cleanupError),
        }
      }
      try {
        report.finalCleanup.roleMatrix = await remoteDb.restoreCaseBaseline({
          tenantId: context.accounts.businessLead.tenantId,
          caseId: ROLE_MATRIX_CASE_ID,
          baselineRows: roleMatrixOriginalBaselineRows,
          updatedBy: context.accounts.businessLead.userId,
        })
      } catch (cleanupError) {
        report.finalCleanup.roleMatrix = {
          cleanupFailed: true,
          message: cleanupError instanceof Error ? cleanupError.message : String(cleanupError),
        }
      }
    }
  } finally {
    if (browser) await browser.close()
    if (remoteDb) remoteDb.dispose()
    await writeJson(BROWSER_REPORT_FILE, report)
  }

  return report
}

const isDirectExecution = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (isDirectExecution) {
  runProceedingsConvertPhase1BrowserSmoke()
    .then((report) => {
      console.log(JSON.stringify(report, null, 2))
      if (report.status !== 'passed') process.exitCode = 1
    })
    .catch((error) => {
      console.error(error)
      process.exitCode = 1
    })
}