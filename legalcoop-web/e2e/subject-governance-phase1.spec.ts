import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { test, expect, type Page } from '@playwright/test'

type LoginResponse = {
  data?: {
    accessToken?: string
    token?: string
  }
  accessToken?: string
  token?: string
}

type TeamOption = {
  teamId: string
  teamName: string
  status?: string | null
}

type SubjectRecord = {
  subjectId: string
  name: string
  anchorId: string
}

type SessionState = {
  token: string
  userId: string
  tenantId: string
  teams: TeamOption[]
}

type FixtureState = {
  runId: string
  teamA: TeamOption
  teamB: TeamOption
  referenceTeam: TeamOption
  deleteTeam: TeamOption
  referenceCaseId: string
  teamAOnly: SubjectRecord
  teamBOnly: SubjectRecord
  governed: SubjectRecord
  deletable: SubjectRecord
  statsByTeamId: Record<string, { total: number; persons: number; entities: number; unincorporated: number; multiCase: number }>
}

type SubjectStats = {
  total: number
  persons: number
  entities: number
  unincorporated: number
  multiCase: number
}

type ApiResult<T = any> = {
  status: number
  payload: T
}

const WEB_BASE = process.env.SUBJECT_GOV_WEB_BASE_URL || 'http://127.0.0.1:4173'
const API_BASE = process.env.SUBJECT_GOV_API_BASE_URL || 'http://127.0.0.1:3000'
const LOGIN_USERNAME = process.env.SUBJECT_GOV_LOGIN_USERNAME || 'admin'
const LOGIN_PASSWORD = process.env.SUBJECT_GOV_LOGIN_PASSWORD || 'admin123'
const TENANT_SLUG = process.env.SUBJECT_GOV_TENANT_SLUG || 'liangjian'
const CURRENT_TEAM_STORAGE_KEY = 'lc_current_team_id'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const cleanupScriptPath = path.resolve(__dirname, '../scripts/cleanup-subject-governance-fixtures.mjs')
const cleanupScriptCwd = path.resolve(__dirname, '..')

let sessionState: SessionState
let fixtureState: FixtureState

function decodeJwtPayload(token: string) {
  const payloadPart = String(token || '').split('.')[1] || ''
  const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/')
  return JSON.parse(Buffer.from(normalized, 'base64').toString('utf8')) as Record<string, any>
}

function normalizeLoginToken(payload: LoginResponse) {
  return String(
    payload?.data?.accessToken ||
    payload?.data?.token ||
    payload?.accessToken ||
    payload?.token ||
    '',
  )
}

function normalizeItems(payload: any) {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.items)) return payload.items
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.data?.items)) return payload.data.items
  return []
}

function normalizeSubjectRecord(payload: any, fallback: Partial<SubjectRecord> = {}): SubjectRecord {
  const data = payload?.data || payload || {}
  return {
    subjectId: String(data.subjectId || data.id || fallback.subjectId || '').trim(),
    name: String(data.name || fallback.name || '').trim(),
    anchorId: String(
      data.anchorId ||
      data.idNumber ||
      data.id_number ||
      data.unifiedSocialCreditCode ||
      data.unified_social_credit_code ||
      fallback.anchorId ||
      '',
    ).trim(),
  }
}

function includesSubject(items: any[], subjectId: string) {
  return items.some((item) => String(item?.subjectId || item?.id || '').trim() === String(subjectId).trim())
}

function parseJson(text: string) {
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { raw: text }
  }
}

async function apiRequest<T = any>(
  method: string,
  pathname: string,
  options: {
    token?: string
    teamId?: string
    body?: unknown
    okStatuses?: number[]
  } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {}
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  if (options.teamId) headers['x-current-team-id'] = options.teamId
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  const response = await fetch(`${API_BASE}${pathname}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const payload = parseJson(await response.text()) as T
  const okStatuses = options.okStatuses || [200, 201]
  if (!okStatuses.includes(response.status)) {
    throw new Error(`${method} ${pathname} -> ${response.status} ${JSON.stringify(payload).slice(0, 320)}`)
  }
  return { status: response.status, payload }
}

async function loginSession(): Promise<SessionState> {
  const response = await apiRequest<LoginResponse>('POST', '/api/auth/login', {
    body: {
      username: LOGIN_USERNAME,
      password: LOGIN_PASSWORD,
      tenantSlug: TENANT_SLUG,
    },
  })
  const token = normalizeLoginToken(response.payload)
  expect(token).toBeTruthy()

  const decoded = decodeJwtPayload(token)
  const userId = String(decoded.user_id || decoded.userId || decoded.sub || '').trim()
  const tenantId = String(decoded.tenant_id || decoded.tenantId || '').trim()
  expect(userId).toBeTruthy()
  expect(tenantId).toBeTruthy()

  const profile = await apiRequest<any>('GET', `/api/tenant/users/${encodeURIComponent(userId)}/profile`, {
    token,
  })
  const teams = Array.isArray(profile.payload?.data?.teams)
    ? profile.payload.data.teams
        .filter((team: any) => String(team?.status || 'ACTIVE').toUpperCase() === 'ACTIVE')
        .map((team: any) => ({ teamId: String(team.teamId), teamName: String(team.teamName), status: team.status || 'ACTIVE' }))
    : []

  expect(teams.length).toBeGreaterThanOrEqual(2)

  return {
    token,
    userId,
    tenantId,
    teams,
  }
}

function chooseTeams(teams: TeamOption[]) {
  const preferredA = teams.find((team) => team.teamName.includes('0504A'))
  const preferredB = teams.find((team) => team.teamName.includes('严格路径验证组'))
  const teamA = preferredA || teams[0]
  const teamB = preferredB && preferredB.teamId !== teamA.teamId
    ? preferredB
    : teams.find((team) => team.teamId !== teamA.teamId) || teams[1]
  return { teamA, teamB }
}

async function findVisibleCaseId(token: string, teamId: string) {
  const result = await apiRequest<any>('GET', '/api/tenant/cases?page=1&pageSize=20', {
    token,
    teamId,
  })
  const items = normalizeItems(result.payload?.data || result.payload)
  const first = items[0] || {}
  const caseId = String(first.caseId || first.id || '').trim()
  return caseId
}

async function createSubject(token: string, teamId: string, name: string, anchorId: string) {
  const result = await apiRequest<any>('POST', '/api/subjects', {
    token,
    teamId,
    body: {
      name,
      subjectType: 'NATURAL_PERSON',
      anchorId,
    },
  })
  return normalizeSubjectRecord(result.payload, { name, anchorId })
}

function normalizeStats(stats: any): SubjectStats {
  return {
    total: Number(stats?.total || 0),
    persons: Number(stats?.persons || 0),
    entities: Number(stats?.entities || 0),
    unincorporated: Number(stats?.unincorporated || 0),
    multiCase: Number(stats?.multiCase || 0),
  }
}

function makeNaturalPersonAnchor(runId: string, offset: number) {
  const numericSeed = Number((runId.replace(/\D/g, '') || '0').slice(-3) || '0')
  const serial = String((numericSeed + offset) % 1000).padStart(3, '0')
  const checksum = String((numericSeed + offset * 7) % 10)
  return `11010119900101${serial}${checksum}`
}

async function searchSubjects(token: string, teamId: string, keyword = '') {
  const query = new URLSearchParams({ pageNo: '1', pageSize: '50' })
  if (keyword) query.set('keyword', keyword)
  const result = await apiRequest<any>('GET', `/api/subjects?${query.toString()}`, {
    token,
    teamId,
  })
  return result.payload?.data || {}
}

function runCleanupFixtures() {
  execFileSync(process.execPath, [cleanupScriptPath, '--execute'], {
    cwd: cleanupScriptCwd,
    stdio: 'inherit',
    env: process.env,
  })
}

async function createFixtures(session: SessionState): Promise<FixtureState> {
  const { teamA, teamB } = chooseTeams(session.teams)
  const teamACaseId = await findVisibleCaseId(session.token, teamA.teamId)
  const teamBCaseId = await findVisibleCaseId(session.token, teamB.teamId)
  const referenceTeam = teamACaseId ? teamA : teamB
  const deleteTeam = referenceTeam.teamId === teamA.teamId ? teamB : teamA
  const referenceCaseId = teamACaseId || teamBCaseId
  expect(referenceCaseId).toBeTruthy()

  const runId = `${Date.now().toString().slice(-6)}${Math.random().toString(36).slice(2, 6).toUpperCase()}`
  const prefix = `主体治理回归-${runId}`

  const teamAOnly = await createSubject(session.token, teamA.teamId, `${prefix}-A`, makeNaturalPersonAnchor(runId, 11))
  const teamBOnly = await createSubject(session.token, teamB.teamId, `${prefix}-B`, makeNaturalPersonAnchor(runId, 22))
  const governed = await createSubject(session.token, referenceTeam.teamId, `${prefix}-引用停用恢复`, makeNaturalPersonAnchor(runId, 33))
  const deletable = await createSubject(session.token, deleteTeam.teamId, `${prefix}-可删除`, makeNaturalPersonAnchor(runId, 44))

  await apiRequest('POST', `/api/cases/${encodeURIComponent(referenceCaseId)}/subjects`, {
    token: session.token,
    teamId: referenceTeam.teamId,
    body: {
      subjectId: governed.subjectId,
      name: governed.name,
      subjectType: 'NATURAL_PERSON',
      caseRoleCode: 'RELATED_PERSON',
    },
  })

  const statsA = await searchSubjects(session.token, teamA.teamId)
  const statsB = await searchSubjects(session.token, teamB.teamId)

  return {
    runId,
    teamA,
    teamB,
    referenceTeam,
    deleteTeam,
    referenceCaseId,
    teamAOnly,
    teamBOnly,
    governed,
    deletable,
    statsByTeamId: {
      [teamA.teamId]: normalizeStats(statsA.stats),
      [teamB.teamId]: normalizeStats(statsB.stats),
    },
  }
}

async function bootstrapBrowserSession(page: Page, token: string, teamId: string) {
  await page.goto(`${WEB_BASE}/login`)
  await page.evaluate(({ loginToken, currentTeamId, tenantSlug }) => {
    localStorage.setItem('lc_token', loginToken)
    localStorage.setItem('lc_last_tenant', tenantSlug)
    localStorage.setItem('lc_current_team_id', currentTeamId)
  }, { loginToken: token, currentTeamId: teamId, tenantSlug: TENANT_SLUG })
}

async function waitForSubjectListResponse(page: Page) {
  await page.waitForResponse((response) => response.url().includes('/api/subjects') && response.request().method() === 'GET' && response.status() === 200)
}

async function waitForSubjectMatchResponse(page: Page, anchorId: string) {
  const encodedAnchorId = encodeURIComponent(anchorId)
  await page.waitForResponse((response) => {
    return response.url().includes('/api/subjects/match') &&
      response.url().includes(`anchorId=${encodedAnchorId}`) &&
      response.request().method() === 'GET' &&
      response.status() === 200
  })
}

async function setCurrentTeam(page: Page, team: TeamOption) {
  const responsePromise = waitForSubjectListResponse(page)
  await page.locator('.team-select').selectOption(team.teamId)
  await responsePromise
  await expect(page.locator('.head-text p')).toContainText(team.teamName)
}

async function openCaseCreateRespondentStep(page: Page) {
  await page.goto(`${WEB_BASE}/app/cases/create`)
  await expect(page.getByText('确定建档通道')).toBeVisible()
  await page.getByRole('option', { name: /全流程代理/ }).click()
  await page.getByRole('option', { name: /已有执行依据/ }).click()
  await page.getByPlaceholder('请输入委托人姓名').first().fill('收案页回归委托人')
  await page.getByPlaceholder('请输入公民身份号码').first().fill('110101199001018877')
  await expect(page.locator('.btn-wizard-next')).toBeVisible()
  await page.locator('.btn-wizard-next').click()
  await expect(page.getByText('对方当事人主体建档')).toBeVisible()
}

async function fillRespondentAnchor(page: Page, anchorId: string) {
  const input = page.getByPlaceholder('身份证号 / 社会信用代码').first()
  await input.fill('')
  const responsePromise = waitForSubjectMatchResponse(page, anchorId)
  await input.fill(anchorId)
  await responsePromise
}

async function searchKeyword(page: Page, keyword: string) {
  const input = page.locator('.search-input')
  const currentValue = await input.inputValue()
  if (currentValue === keyword) return
  const responsePromise = waitForSubjectListResponse(page)
  await input.fill(keyword)
  await responsePromise
}

async function clearSearchKeyword(page: Page) {
  const input = page.locator('.search-input')
  const currentValue = await input.inputValue()
  if (!currentValue) return
  const responsePromise = waitForSubjectListResponse(page)
  await input.fill('')
  await responsePromise
}

async function readStatsFromPage(page: Page) {
  const read = async (label: string) => {
    const value = await page.locator('.stat-card').filter({ hasText: label }).locator('b').first().textContent()
    return Number(String(value || '0').trim())
  }
  return {
    total: await read('主体总数'),
    persons: await read('自然人'),
    entities: await read('法人'),
    unincorporated: await read('非法人组织'),
    multiCase: await read('跨案件共享'),
  } satisfies SubjectStats
}

async function assertNoGarbageText(page: Page) {
  const body = await page.locator('body').innerText()
  expect(body).not.toContain('undefined')
  expect(body).not.toContain('[object Object]')
  expect(body).not.toMatch(/(^|\s)null(\s|$)/)
}

test.describe.serial('主体治理 Phase 1 回归', () => {
  test.beforeAll(async () => {
    runCleanupFixtures()
    sessionState = await loginSession()
    fixtureState = await createFixtures(sessionState)
  })

  test.afterAll(async () => {
    runCleanupFixtures()
  })

  test('API 安全边界与治理链路保持闭环', async () => {
    const teamASearch = await searchSubjects(sessionState.token, fixtureState.teamA.teamId, fixtureState.teamAOnly.name)
    const teamAItems = normalizeItems(teamASearch.items)
    expect(includesSubject(teamAItems, fixtureState.teamAOnly.subjectId)).toBeTruthy()
    expect(includesSubject(teamAItems, fixtureState.teamBOnly.subjectId)).toBeFalsy()

    const teamBSearchAgainstA = await searchSubjects(sessionState.token, fixtureState.teamB.teamId, fixtureState.teamAOnly.name)
    expect(includesSubject(normalizeItems(teamBSearchAgainstA.items), fixtureState.teamAOnly.subjectId)).toBeFalsy()

    const wrongTeamDetail = await apiRequest('GET', `/api/subjects/${encodeURIComponent(fixtureState.teamAOnly.subjectId)}`, {
      token: sessionState.token,
      teamId: fixtureState.teamB.teamId,
      okStatuses: [403, 404],
    })
    expect([403, 404]).toContain(wrongTeamDetail.status)

    const bypassDelete = await apiRequest('DELETE', `/api/subjects/${encodeURIComponent(fixtureState.deletable.subjectId)}`, {
      token: sessionState.token,
      teamId: fixtureState.deleteTeam.teamId,
      body: { reason: '绕过预检校验' },
      okStatuses: [400, 409],
    })
    expect([400, 409]).toContain(bypassDelete.status)

    const precheck = await apiRequest<any>('POST', `/api/subjects/${encodeURIComponent(fixtureState.governed.subjectId)}/delete-precheck`, {
      token: sessionState.token,
      teamId: fixtureState.referenceTeam.teamId,
      body: { reason: '引用主体阻断回归' },
    })
    expect(precheck.payload?.data?.allowHardDelete).toBe(false)

    const referencedDelete = await apiRequest('DELETE', `/api/subjects/${encodeURIComponent(fixtureState.governed.subjectId)}`, {
      token: sessionState.token,
      teamId: fixtureState.referenceTeam.teamId,
      body: {
        precheckToken: precheck.payload?.data?.precheckToken,
        reason: '引用主体阻断回归',
      },
      okStatuses: [409],
    })
    expect(referencedDelete.status).toBe(409)

    const deactivated = await apiRequest<any>('POST', `/api/subjects/${encodeURIComponent(fixtureState.governed.subjectId)}/deactivate`, {
      token: sessionState.token,
      teamId: fixtureState.referenceTeam.teamId,
      body: { reason: '停用主体回归' },
    })
    expect(deactivated.payload?.data?.activeFlag).toBe(false)

    const historyCases = await apiRequest<any>('GET', `/api/subjects/${encodeURIComponent(fixtureState.governed.subjectId)}/cases`, {
      token: sessionState.token,
      teamId: fixtureState.referenceTeam.teamId,
    })
    const relatedCases = normalizeItems(historyCases.payload?.data)
    expect(relatedCases.some((item) => String(item?.caseId || '').trim() === fixtureState.referenceCaseId)).toBeTruthy()

    const suggestAfterDeactivate = await apiRequest<any>('GET', `/api/subjects/suggest?name=${encodeURIComponent(fixtureState.governed.name)}`, {
      token: sessionState.token,
      teamId: fixtureState.referenceTeam.teamId,
    })
    expect(includesSubject(normalizeItems(suggestAfterDeactivate.payload?.data || suggestAfterDeactivate.payload), fixtureState.governed.subjectId)).toBeFalsy()

    const restored = await apiRequest<any>('POST', `/api/subjects/${encodeURIComponent(fixtureState.governed.subjectId)}/restore`, {
      token: sessionState.token,
      teamId: fixtureState.referenceTeam.teamId,
      body: { reason: '恢复主体回归' },
    })
    expect(restored.payload?.data?.activeFlag).toBe(true)

    const suggestAfterRestore = await apiRequest<any>('GET', `/api/subjects/suggest?name=${encodeURIComponent(fixtureState.governed.name)}`, {
      token: sessionState.token,
      teamId: fixtureState.referenceTeam.teamId,
    })
    expect(includesSubject(normalizeItems(suggestAfterRestore.payload?.data || suggestAfterRestore.payload), fixtureState.governed.subjectId)).toBeTruthy()
  })

  test('浏览器主体页渲染干净，删除预检与删除流可回归', async ({ page }) => {
    const consoleIssues: string[] = []
    const apiIssues: string[] = []

    page.on('console', (message) => {
      const text = message.text()
      const shouldTrack =
        message.type() === 'error' ||
        /\[Vue warn\]|Vue warn|Unhandled|TypeError|ReferenceError/i.test(text)
      if (shouldTrack) {
        consoleIssues.push(`${message.type()}: ${text}`)
      }
    })
    page.on('pageerror', (error) => {
      consoleIssues.push(`pageerror: ${error.message}`)
    })
    page.on('response', (response) => {
      if (!response.url().includes('/api/')) return
      if ([500, 401, 403].includes(response.status())) {
        apiIssues.push(`${response.status()} ${response.request().method()} ${response.url()}`)
      }
    })

    await bootstrapBrowserSession(page, sessionState.token, fixtureState.teamA.teamId)
    await page.goto(`${WEB_BASE}/app/subjects`)
    await waitForSubjectListResponse(page)
    await expect(page.locator('h1')).toContainText('主体主档')

    await setCurrentTeam(page, fixtureState.teamA)
    await clearSearchKeyword(page)
    expect(await readStatsFromPage(page)).toEqual(fixtureState.statsByTeamId[fixtureState.teamA.teamId])

    await searchKeyword(page, fixtureState.teamAOnly.name)
    await expect(page.locator('.subject-card').filter({ hasText: fixtureState.teamAOnly.name })).toHaveCount(1)
    await expect(page.locator('.subject-card').filter({ hasText: fixtureState.teamBOnly.name })).toHaveCount(0)

    await setCurrentTeam(page, fixtureState.teamB)
    await clearSearchKeyword(page)
    expect(await readStatsFromPage(page)).toEqual(fixtureState.statsByTeamId[fixtureState.teamB.teamId])

    await searchKeyword(page, fixtureState.teamAOnly.name)
    await expect(page.locator('.subject-card').filter({ hasText: fixtureState.teamAOnly.name })).toHaveCount(0)

    await searchKeyword(page, fixtureState.deletable.name)
    await page.locator('.subject-card').filter({ hasText: fixtureState.deletable.name }).click()
    await page.waitForURL(new RegExp(`${fixtureState.deletable.subjectId}$`))
    await assertNoGarbageText(page)

    await page.locator('.btn-more').click()
    await page.locator('.more-menu button').filter({ hasText: '删除预检与删除' }).click()
    await expect(page.getByRole('heading', { name: '删除主体' })).toBeVisible()
    await page.getByRole('button', { name: '执行删除预检' }).click()
    await expect(page.getByText('预检通过，可删除')).toBeVisible()
    await page.getByRole('button', { name: '确认删除' }).click()
    await expect(page).toHaveURL(/\/app\/subjects$/)

    await searchKeyword(page, fixtureState.deletable.name)
    await expect(page.locator('.subject-card').filter({ hasText: fixtureState.deletable.name })).toHaveCount(0)
    await assertNoGarbageText(page)

    expect(consoleIssues).toEqual([])
    expect(apiIssues).toEqual([])
  })

  test('收案页主体复用候选遵守停用与恢复状态', async ({ page }) => {
    const deactivateResult = await apiRequest<any>('POST', `/api/subjects/${encodeURIComponent(fixtureState.governed.subjectId)}/deactivate`, {
      token: sessionState.token,
      teamId: fixtureState.referenceTeam.teamId,
      body: { reason: '收案页候选停用回归' },
    })
    expect(deactivateResult.payload?.data?.activeFlag).toBe(false)

    await bootstrapBrowserSession(page, sessionState.token, fixtureState.referenceTeam.teamId)
    await openCaseCreateRespondentStep(page)
    await fillRespondentAnchor(page, fixtureState.governed.anchorId)

    await expect(page.getByText('命中团队已有主体')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '引用此主体 — 带入已有信息' })).toHaveCount(0)

    const restoreResult = await apiRequest<any>('POST', `/api/subjects/${encodeURIComponent(fixtureState.governed.subjectId)}/restore`, {
      token: sessionState.token,
      teamId: fixtureState.referenceTeam.teamId,
      body: { reason: '收案页候选恢复回归' },
    })
    expect(restoreResult.payload?.data?.activeFlag).toBe(true)

    await fillRespondentAnchor(page, fixtureState.governed.anchorId)
    await expect(page.getByText('命中团队已有主体')).toBeVisible()

    const importButton = page.getByRole('button', { name: '引用此主体 — 带入已有信息' })
    await expect(importButton).toBeVisible()
    await importButton.click()

    await expect(page.locator('.party-card-list__item').first().locator('.rl-input').first()).toHaveValue(fixtureState.governed.name)
    await expect(page.getByPlaceholder('身份证号 / 社会信用代码').first()).toHaveValue(fixtureState.governed.anchorId)
  })
})