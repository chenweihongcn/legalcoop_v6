import fs from 'node:fs'
import path from 'node:path'

const base = 'https://test.legalcoop.cn'
const fixturePrefix = 'LC LIST FIXTURE'
const outFile = path.resolve('I:/LegalCoop_v6/legalcoop-api-node/temp/case-list-semantics-fixtures/non-fixture-spot-check.json')

function parseObj(value) {
  if (!value) return {}
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch {
    return {}
  }
}

function pick(...values) {
  for (const value of values) {
    if (value === null || value === undefined) continue
    if (Array.isArray(value) && value.length === 0) continue
    const normalized = typeof value === 'string' ? value.trim() : value
    if (normalized === '') continue
    return value
  }
  return null
}

function pickText(...values) {
  const value = pick(...values)
  if (value === null || value === undefined) return null
  if (Array.isArray(value)) return value.length ? value.join('、') : null
  const text = String(value).trim()
  return text || null
}

function formatDate(value) {
  const text = pickText(value)
  if (!text) return null
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10)
  if (/^\d{4}\/\d{1,2}\/\d{1,2}/.test(text)) return text.replace(/\//g, '-').slice(0, 10)
  const date = new Date(text)
  if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10)
  return text.slice(0, 10)
}

function getContext(item) {
  const stageData = parseObj(item.stageData)
  const intakeSnapshot = parseObj(stageData.intakeSnapshot)
  return {
    stageData,
    intakeSnapshot,
    stageFields: parseObj(stageData.stageFields),
    intakeStageFields: parseObj(intakeSnapshot.stageFields),
    progressSummary: parseObj(stageData.progressSummary),
    importData: parseObj(intakeSnapshot.importData),
    legalBasis: parseObj(stageData.legalBasis),
    executionBasis: parseObj(stageData.executionBasis),
  }
}

function resolveExecutionCourt(item) {
  const { stageData, intakeSnapshot, stageFields, intakeStageFields, legalBasis, executionBasis, importData } = getContext(item)
  return pickText(
    stageFields.enforcementCourt,
    stageFields.executionCourt,
    stageData.enforcementCourt,
    stageData.executionCourt,
    stageData.executionCourtName,
    executionBasis.makingCourt,
    legalBasis.makingCourt,
    intakeStageFields.enforcementCourt,
    intakeStageFields.executionCourt,
    intakeSnapshot.executionCourt,
    intakeSnapshot.filingCourt,
    importData.executionBasisOrg,
    item.filingCourt,
  )
}

function resolveExecutionCaseNo(item) {
  const { stageData, intakeSnapshot, stageFields, intakeStageFields, importData } = getContext(item)
  return pickText(
    stageFields.enforcementCaseNo,
    stageFields.executionCaseNo,
    stageData.enforcementCaseNo,
    stageData.executionCaseNo,
    stageData.executionCaseNumber,
    stageData.relatedCaseNo,
    intakeStageFields.enforcementCaseNo,
    intakeStageFields.executionCaseNo,
    intakeSnapshot.executionCaseNo,
    item.relatedCaseNo,
    importData.externalCaseNo,
  )
}

function resolveExecutionFilingDate(item) {
  const { stageData, intakeSnapshot, stageFields, intakeStageFields, importData } = getContext(item)
  return formatDate(
    pickText(
      stageFields.enforcementFilingDate,
      stageFields.executionFilingDate,
      stageFields.executionFiledAt,
      stageFields.enforcementFiledAt,
      stageData.enforcementFilingDate,
      stageData.executionFilingDate,
      stageData.executionFiledAt,
      stageData.filingDate,
      intakeStageFields.enforcementFilingDate,
      intakeStageFields.executionFilingDate,
      intakeSnapshot.executionFilingDate,
      importData.executionFilingDate,
    ),
  )
}

function resolveTerminationDate(item) {
  const { stageData, stageFields, progressSummary } = getContext(item)
  return formatDate(
    pickText(
      stageFields.terminationDate,
      stageFields.terminatedAt,
      stageData.terminationDate,
      stageData.terminatedAt,
      stageData.terminationAt,
      progressSummary.terminationDate,
      item.closedAt,
      item.archivedAt,
    ),
  )
}

function classifyField(rootValue, fallbackValue) {
  const hasRoot = rootValue !== null && rootValue !== undefined && (Array.isArray(rootValue) ? rootValue.length > 0 : String(rootValue).trim() !== '')
  const hasFallback = fallbackValue !== null && fallbackValue !== undefined && String(fallbackValue).trim() !== ''
  if (hasRoot) return 'root_present'
  if (hasFallback) return 'dto_gap'
  return 'source_empty'
}

async function login() {
  const payloads = [
    { username: 'zhangchunxi', identifier: 'zhangchunxi', password: 'Legalcoop123', tenantSlug: 'test' },
    { username: 'zhangchunxi', password: 'Legalcoop123', tenantSlug: 'test' },
  ]
  for (const body of payloads) {
    const response = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const json = await response.json().catch(() => null)
    const authPayload = json?.data?.accessToken ? json.data : json
    if (response.ok && authPayload?.accessToken) return authPayload.accessToken
  }
  throw new Error('login failed')
}

async function fetchItems(pathname, params, token) {
  const url = new URL(`${base}${pathname}`)
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    url.searchParams.set(key, String(value))
  }
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  const json = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(`${pathname} ${response.status} ${JSON.stringify(json)}`)
  }
  return {
    total: json?.data?.total || 0,
    items: json?.data?.items || [],
  }
}

function sample(item) {
  const context = getContext(item)
  const executionCourt = resolveExecutionCourt(item)
  const executionCaseNo = resolveExecutionCaseNo(item)
  const executionFilingDate = resolveExecutionFilingDate(item)
  const terminationDate = resolveTerminationDate(item)
  return {
    caseId: item.id,
    caseNo: item.caseNo,
    caseName: item.caseName,
    isFixture: String(item.caseName || '').includes(fixturePrefix),
    caseCategory: item.caseCategory,
    mainStatusCode: item.mainStatusCode,
    lawyerEntryStageCode: item.lawyerEntryStageCode,
    executionProgressStatusCode: item.executionProgressStatusCode,
    executionCloseTypeCode: item.executionCloseTypeCode,
    closeType: item.closeType,
    lifecycleStatus: item.lifecycleStatus,
    assistantLawyerNames: item.assistantLawyerNames || null,
    relatedCaseNo: item.relatedCaseNo || null,
    executionBasisNo: item.executionBasisNo || null,
    closedAt: item.closedAt || null,
    archivedAt: item.archivedAt || null,
    executionCourt,
    executionCaseNo,
    executionFilingDate,
    terminationDate,
    fieldStatus: {
      assistantLawyerNames: classifyField(item.assistantLawyerNames, pickText(context.stageData.assistantLawyerNames, context.stageData.assistantNames, context.stageFields.assistantLawyerNames, context.intakeSnapshot.assistantLawyerNames, context.intakeSnapshot.assistantNames)),
      relatedCaseNo: classifyField(item.relatedCaseNo, pickText(context.stageData.relatedCaseNo, context.stageFields.relatedCaseNo, context.stageData.enforcementCaseNo, context.stageFields.enforcementCaseNo, context.intakeSnapshot.executionCaseNo, context.importData.externalCaseNo)),
      executionBasisNo: classifyField(item.executionBasisNo, pickText(context.stageData.executionBasisNo, context.legalBasis.doc_no, context.importData.executionBasisNo, context.stageData.triggerDocNo)),
      closedAt: classifyField(item.closedAt, terminationDate),
      archivedAt: classifyField(item.archivedAt, null),
      executionCourt: classifyField(item.filingCourt, executionCourt),
      executionCaseNo: classifyField(item.relatedCaseNo, executionCaseNo),
      executionFilingDate: classifyField(null, executionFilingDate),
      terminationDate: classifyField(item.closedAt || item.archivedAt, terminationDate),
    },
  }
}

async function main() {
  const token = await login()
  const execution = await fetchItems('/api/tenant/cases/my', { pageNo: 1, pageSize: 50, view: 'execution', scope: 'mine' }, token)
  const terminatedMine = await fetchItems('/api/tenant/cases/my', { pageNo: 1, pageSize: 50, view: 'terminated', scope: 'mine' }, token)
  const allMine = await fetchItems('/api/tenant/cases/my', { pageNo: 1, pageSize: 50, view: 'all', scope: 'mine' }, token)

  let terminatedTenant = { total: 0, items: [], error: null }
  let allTenant = { total: 0, items: [], error: null }
  try {
    terminatedTenant = { ...(await fetchItems('/api/tenant/cases', { pageNo: 1, pageSize: 100, view: 'terminated' }, token)), error: null }
  } catch (error) {
    terminatedTenant = { total: 0, items: [], error: error.message }
  }
  try {
    allTenant = { ...(await fetchItems('/api/tenant/cases', { pageNo: 1, pageSize: 100, view: 'all' }, token)), error: null }
  } catch (error) {
    allTenant = { total: 0, items: [], error: error.message }
  }

  const result = {
    generatedAt: new Date().toISOString(),
    counts: {
      executionMine: execution.total,
      terminatedMine: terminatedMine.total,
      allMine: allMine.total,
      terminatedTenant: terminatedTenant.total || 0,
      allTenant: allTenant.total || 0,
      terminatedTenantError: terminatedTenant.error,
      allTenantError: allTenant.error,
    },
    executionNonFixture: execution.items.filter((item) => !String(item.caseName || '').includes(fixturePrefix)).slice(0, 10).map(sample),
    terminatedNonFixtureMine: terminatedMine.items.filter((item) => !String(item.caseName || '').includes(fixturePrefix)).map(sample),
    terminatedNonFixtureTenant: (terminatedTenant.items || []).filter((item) => !String(item.caseName || '').includes(fixturePrefix)).slice(0, 10).map(sample),
    allMineNonExecNonFixture: allMine.items.filter((item) => !String(item.caseName || '').includes(fixturePrefix) && !String(item.caseCategory || '').includes('EXECUTION')).map(sample),
    allTenantNonExecNonFixture: (allTenant.items || []).filter((item) => !String(item.caseName || '').includes(fixturePrefix) && !String(item.caseCategory || '').includes('EXECUTION')).slice(0, 10).map(sample),
  }

  fs.writeFileSync(outFile, `${JSON.stringify(result, null, 2)}\n`, 'utf8')
  console.log(outFile)
}

main().catch((error) => {
  console.error(error.stack || error.message || String(error))
  process.exit(1)
})
