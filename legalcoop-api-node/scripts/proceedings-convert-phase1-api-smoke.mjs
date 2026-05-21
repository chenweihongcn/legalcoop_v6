import { pathToFileURL } from 'node:url'
import {
  API_REPORT_FILE,
  BASE_URL,
  MAIN_CASE_ID,
  MAIN_SOURCE_ID,
  ROLE_MATRIX_CASE_ID,
  assert,
  convertProceeding,
  countPrimaryIds,
  createRemoteDb,
  ensureRoleMatrixFixture,
  errorSummary,
  findOtherCaseId,
  getCaseProceedingsDb,
  listProceedingsApi,
  mapProceedingKind,
  primaryProceeding,
  resolveSmokeContext,
  successSummary,
  writeJson,
} from './proceedings-convert-phase1-lib.mjs'

function assertionFlags(rows, options) {
  const sourceRow = rows.find((row) => row.id === options.sourceId) || null
  const branchRow = rows.find((row) => row.id === options.branchId) || null
  const executionRow = options.executionId
    ? rows.find((row) => row.id === options.executionId) || null
    : null
  const primaryIds = countPrimaryIds(rows)

  return {
    sourcePreserved: !!sourceRow,
    branchCreated: !!branchRow,
    branchSourceTypeWorkflow: branchRow?.source_type === 'WORKFLOW',
    branchSourceRecordMatches: branchRow?.source_record_id === options.sourceId,
    branchConversionStored: !!branchRow?.extra_data?.conversion,
    executionCreated: options.executionId ? !!executionRow : true,
    executionSourceTypeWorkflow: options.executionId ? executionRow?.source_type === 'WORKFLOW' : true,
    executionSourceRecordMatches: options.executionId ? executionRow?.source_record_id === options.branchId : true,
    executionConversionStored: options.executionId ? !!executionRow?.extra_data?.conversion : true,
    executionAnchorStored: options.executionId ? !!executionRow?.extra_data?.executionBasisAnchor : true,
    singlePrimary: primaryIds.length === 1,
    primaryIds,
  }
}

function assertFlags(flags, label) {
  const failed = Object.entries(flags)
    .filter(([key, value]) => key !== 'primaryIds' && value !== true)
    .map(([key]) => key)
  assert(failed.length === 0, `${label} assertions failed`, { failed, flags })
}

async function runPermissionMatrix(report, context, remoteDb, roleMatrixWorkingBaselineRows) {
  const { accounts, tokens } = context
  const fixtureSourceId = primaryProceeding(roleMatrixWorkingBaselineRows)?.id
  assert(fixtureSourceId, 'role-matrix fixture primary proceeding missing', roleMatrixWorkingBaselineRows)

  report.permissions = {}

  const blockedSpecs = [
    ['assistant', 403],
    ['tenantFullView', 403],
    ['systemAdminCandidate', 403],
    ['sameTenantNonMember', 404],
    ['crossTenantAdmin', 404],
  ]

  for (const [accountKey, expectedStatus] of blockedSpecs) {
    const resp = await convertProceeding(tokens[accountKey], ROLE_MATRIX_CASE_ID, {
      templateKey: 'nonlit_to_litigation',
      sourceProceedingId: fixtureSourceId,
      promoteToPrimary: true,
    })
    report.permissions[accountKey] = errorSummary(resp)
    assert(resp.status === expectedStatus, `${accountKey} expected blocked convert status`, report.permissions[accountKey])
  }

  const positiveSpecs = [
    ['businessLead', tokens.businessLead],
    ['leadLawyer', tokens.leadLawyer],
  ]

  for (const [accountKey, token] of positiveSpecs) {
    const resp = await convertProceeding(token, ROLE_MATRIX_CASE_ID, {
      templateKey: 'nonlit_to_litigation',
      sourceProceedingId: fixtureSourceId,
      promoteToPrimary: true,
    })
    const summary = successSummary(resp)
    report.permissions[accountKey] = summary
    assert(resp.status === 201 && summary.createdProceedingId, `${accountKey} should be able to convert`, summary)
    report.permissions[`${accountKey}Cleanup`] = await remoteDb.restoreCaseBaseline({
      tenantId: accounts.businessLead.tenantId,
      caseId: ROLE_MATRIX_CASE_ID,
      baselineRows: roleMatrixWorkingBaselineRows,
      updatedBy: accounts.businessLead.userId,
    })
    const afterRows = report.permissions[`${accountKey}Cleanup`].rows || []
    assert(afterRows.length === roleMatrixWorkingBaselineRows.length, `${accountKey} cleanup should restore fixture baseline`, afterRows)
    assert(primaryProceeding(afterRows)?.id === fixtureSourceId, `${accountKey} cleanup should restore fixture primary`, afterRows)
  }
}

async function runErrorBranches(report, context, otherCaseId) {
  const { tokens } = context
  report.errors = {}

  const templateMismatch = await convertProceeding(tokens.businessLead, MAIN_CASE_ID, {
    templateKey: 'litigation_to_execution',
    sourceProceedingId: MAIN_SOURCE_ID,
    promoteToPrimary: true,
    executionBasisAnchor: { summary: 'template mismatch probe' },
  })
  report.errors.templateMismatch = errorSummary(templateMismatch)
  assert(templateMismatch.status === 422, 'templateMismatch should return 422', report.errors.templateMismatch)

  const sourceNotFound = await convertProceeding(tokens.businessLead, MAIN_CASE_ID, {
    templateKey: 'nonlit_to_litigation',
    sourceProceedingId: 'PROC-NOT-EXIST',
    promoteToPrimary: true,
  })
  report.errors.sourceNotFound = errorSummary(sourceNotFound)
  assert(sourceNotFound.status === 404, 'sourceNotFound should return 404', report.errors.sourceNotFound)

  if (otherCaseId) {
    const sourceNotInCase = await convertProceeding(tokens.businessLead, otherCaseId, {
      templateKey: 'nonlit_to_litigation',
      sourceProceedingId: MAIN_SOURCE_ID,
      promoteToPrimary: true,
    })
    report.errors.sourceNotInCase = errorSummary(sourceNotInCase)
    assert(sourceNotInCase.status === 404, 'sourceNotInCase should return 404', report.errors.sourceNotInCase)
  }
}

async function runPositivePhases(report, context, remoteDb, mainBaselineRows) {
  const { accounts, tokens } = context
  report.phase1 = {}
  report.phase2 = {}

  const nonlitToLitigation = await convertProceeding(tokens.businessLead, MAIN_CASE_ID, {
    templateKey: 'nonlit_to_litigation',
    sourceProceedingId: MAIN_SOURCE_ID,
    promoteToPrimary: true,
  })
  report.phase1.nonlitToLitigation = successSummary(nonlitToLitigation)
  assert(nonlitToLitigation.status === 201, 'nonlit_to_litigation should return 201', report.phase1.nonlitToLitigation)
  const litigationId = report.phase1.nonlitToLitigation.createdProceedingId
  assert(litigationId, 'nonlit_to_litigation createdProceedingId missing', report.phase1.nonlitToLitigation)

  const sourceNotPrimary = await convertProceeding(tokens.businessLead, MAIN_CASE_ID, {
    templateKey: 'nonlit_to_arbitration',
    sourceProceedingId: MAIN_SOURCE_ID,
    promoteToPrimary: true,
  })
  report.errors.sourceNotPrimary = errorSummary(sourceNotPrimary)
  assert(sourceNotPrimary.status === 409, 'sourceNotPrimary should return 409', report.errors.sourceNotPrimary)

  const litigationToExecution = await convertProceeding(tokens.businessLead, MAIN_CASE_ID, {
    templateKey: 'litigation_to_execution',
    sourceProceedingId: litigationId,
    promoteToPrimary: true,
    executionBasisAnchor: {
      summary: 'API smoke execution anchor',
      docType: 'JUDGMENT',
      docNo: '(2026)测执字001号',
    },
  })
  report.phase1.litigationToExecution = successSummary(litigationToExecution)
  assert(litigationToExecution.status === 201, 'litigation_to_execution should return 201', report.phase1.litigationToExecution)
  const executionId = report.phase1.litigationToExecution.createdProceedingId
  assert(executionId, 'litigation_to_execution createdProceedingId missing', report.phase1.litigationToExecution)

  report.phase1.dbProceedings = await getCaseProceedingsDb(remoteDb, accounts.businessLead.tenantId, MAIN_CASE_ID)
  report.phase1.apiProceedings = await listProceedingsApi(tokens.businessLead, MAIN_CASE_ID)
  report.phase1.assertions = assertionFlags(report.phase1.dbProceedings, {
    sourceId: MAIN_SOURCE_ID,
    branchId: litigationId,
    executionId,
  })
  assertFlags(report.phase1.assertions, 'phase1')
  report.phase1.cleanup = await remoteDb.restoreCaseBaseline({
    tenantId: accounts.businessLead.tenantId,
    caseId: MAIN_CASE_ID,
    baselineRows: mainBaselineRows,
    updatedBy: accounts.businessLead.userId,
  })
  assert(primaryProceeding(report.phase1.cleanup.rows || [])?.id === MAIN_SOURCE_ID, 'phase1 cleanup should restore main source primary', report.phase1.cleanup)

  const nonlitToArbitration = await convertProceeding(tokens.businessLead, MAIN_CASE_ID, {
    templateKey: 'nonlit_to_arbitration',
    sourceProceedingId: MAIN_SOURCE_ID,
    promoteToPrimary: true,
  })
  report.phase2.nonlitToArbitration = successSummary(nonlitToArbitration)
  assert(nonlitToArbitration.status === 201, 'nonlit_to_arbitration should return 201', report.phase2.nonlitToArbitration)
  const arbitrationId = report.phase2.nonlitToArbitration.createdProceedingId
  assert(arbitrationId, 'nonlit_to_arbitration createdProceedingId missing', report.phase2.nonlitToArbitration)

  const arbitrationToExecution = await convertProceeding(tokens.businessLead, MAIN_CASE_ID, {
    templateKey: 'arbitration_to_execution',
    sourceProceedingId: arbitrationId,
    promoteToPrimary: true,
    executionBasisAnchor: {
      summary: 'API smoke arbitration anchor',
      docType: 'ARBITRATION_AWARD',
      docNo: '(2026)测仲执字002号',
    },
  })
  report.phase2.arbitrationToExecution = successSummary(arbitrationToExecution)
  assert(arbitrationToExecution.status === 201, 'arbitration_to_execution should return 201', report.phase2.arbitrationToExecution)
  const arbitrationExecutionId = report.phase2.arbitrationToExecution.createdProceedingId
  assert(arbitrationExecutionId, 'arbitration_to_execution createdProceedingId missing', report.phase2.arbitrationToExecution)

  report.phase2.dbProceedings = await getCaseProceedingsDb(remoteDb, accounts.businessLead.tenantId, MAIN_CASE_ID)
  report.phase2.apiProceedings = await listProceedingsApi(tokens.businessLead, MAIN_CASE_ID)
  report.phase2.assertions = assertionFlags(report.phase2.dbProceedings, {
    sourceId: MAIN_SOURCE_ID,
    branchId: arbitrationId,
    executionId: arbitrationExecutionId,
  })
  assertFlags(report.phase2.assertions, 'phase2')
  report.phase2.cleanup = await remoteDb.restoreCaseBaseline({
    tenantId: accounts.businessLead.tenantId,
    caseId: MAIN_CASE_ID,
    baselineRows: mainBaselineRows,
    updatedBy: accounts.businessLead.userId,
  })
  assert(primaryProceeding(report.phase2.cleanup.rows || [])?.id === MAIN_SOURCE_ID, 'phase2 cleanup should restore main source primary', report.phase2.cleanup)
}

export async function runProceedingsConvertPhase1ApiSmoke() {
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    status: 'running',
    failedStage: null,
    sampleCases: {},
  }

  let remoteDb = null
  let context = null
  let mainBaselineRows = []
  let roleMatrixOriginalBaselineRows = []
  let currentStage = 'resolve-smoke-context'

  try {
    currentStage = 'resolve-smoke-context'
    context = await resolveSmokeContext()
    report.accounts = Object.fromEntries(Object.entries(context.accounts).map(([key, value]) => [key, {
      tenantSlug: value.tenantSlug,
      tenantId: value.tenantId,
      userId: value.userId,
      roleCode: value.roleCode,
      displayName: value.displayName,
    }]))

    currentStage = 'create-remote-db'
    remoteDb = await createRemoteDb()
    currentStage = 'load-main-baseline'
    mainBaselineRows = await getCaseProceedingsDb(remoteDb, context.accounts.businessLead.tenantId, MAIN_CASE_ID)
    report.sampleCases.main = {
      caseId: MAIN_CASE_ID,
      baselineRows: mainBaselineRows,
    }
    assert(mainBaselineRows.length === 1, 'main sample case baseline should have exactly one proceeding', mainBaselineRows)
    assert(primaryProceeding(mainBaselineRows)?.id === MAIN_SOURCE_ID, 'main sample case baseline primary mismatch', mainBaselineRows)
    assert(mapProceedingKind(primaryProceeding(mainBaselineRows)) === 'nonlit', 'main sample case baseline must be nonlit', mainBaselineRows)

    currentStage = 'ensure-role-matrix-fixture'
    const fixture = await ensureRoleMatrixFixture({
      remoteDb,
      account: context.accounts.businessLead,
      token: context.tokens.businessLead,
    })
    roleMatrixOriginalBaselineRows = fixture.baselineRows
    const roleMatrixWorkingBaselineRows = await getCaseProceedingsDb(remoteDb, context.accounts.businessLead.tenantId, ROLE_MATRIX_CASE_ID)
    report.sampleCases.roleMatrix = {
      caseId: ROLE_MATRIX_CASE_ID,
      originalBaselineRows: roleMatrixOriginalBaselineRows,
      workingBaselineRows: roleMatrixWorkingBaselineRows,
      fixtureCreated: fixture.fixtureCreated,
      fixtureSourceProceedingId: fixture.sourceProceedingId,
    }
    assert(primaryProceeding(roleMatrixWorkingBaselineRows), 'role-matrix working baseline should have a primary proceeding', roleMatrixWorkingBaselineRows)
    assert(mapProceedingKind(primaryProceeding(roleMatrixWorkingBaselineRows)) === 'nonlit', 'role-matrix working baseline must be nonlit', roleMatrixWorkingBaselineRows)

    currentStage = 'find-other-case'
    report.otherCaseId = await findOtherCaseId(context.tokens.businessLead, MAIN_CASE_ID)

    currentStage = 'permission-matrix'
    await runPermissionMatrix(report, context, remoteDb, roleMatrixWorkingBaselineRows)
    currentStage = 'error-branches'
    await runErrorBranches(report, context, report.otherCaseId)
    currentStage = 'positive-phases'
    await runPositivePhases(report, context, remoteDb, mainBaselineRows)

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

    assert(primaryProceeding(report.finalCleanup.mainCase.rows || [])?.id === MAIN_SOURCE_ID, 'final cleanup should restore main case source primary', report.finalCleanup.mainCase)
    assert((report.finalCleanup.roleMatrix.rows || []).length === roleMatrixOriginalBaselineRows.length, 'final cleanup should restore role-matrix baseline', report.finalCleanup.roleMatrix)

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
    if (remoteDb) remoteDb.dispose()
    await writeJson(API_REPORT_FILE, report)
  }

  return report
}

const isDirectExecution = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (isDirectExecution) {
  runProceedingsConvertPhase1ApiSmoke()
    .then((report) => {
      console.log(JSON.stringify(report, null, 2))
      if (report.status !== 'passed') process.exitCode = 1
    })
    .catch((error) => {
      console.error(error)
      process.exitCode = 1
    })
}