import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { test, expect } from '@playwright/test'

import { normalizeSubjectMatchResult } from '../src/api/subjects'
import type { SubjectProfile } from '../src/types/subjects'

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

type SessionState = {
  token: string
  userId: string
  tenantId: string
  team: TeamOption
}

type SubjectRecord = {
  subjectId: string
  name: string
  anchorId: string
}

type ApiResult<T = any> = {
  status: number
  payload: T
}

const API_BASE = process.env.SUBJECT_GOV_API_BASE_URL || 'http://127.0.0.1:3000'
const LOGIN_USERNAME = process.env.SUBJECT_GOV_LOGIN_USERNAME || 'admin'
const LOGIN_PASSWORD = process.env.SUBJECT_GOV_LOGIN_PASSWORD || 'admin123'
const TENANT_SLUG = process.env.SUBJECT_GOV_TENANT_SLUG || 'liangjian'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const cleanupScriptPath = path.resolve(__dirname, '../scripts/cleanup-subject-governance-fixtures.mjs')
const cleanupScriptCwd = path.resolve(__dirname, '..')

let sessionState: SessionState
let subjectFixture: SubjectRecord

function parseJson(text: string) {
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { raw: text }
  }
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

function decodeJwtPayload(token: string) {
  const payloadPart = String(token || '').split('.')[1] || ''
  const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/')
  return JSON.parse(Buffer.from(normalized, 'base64').toString('utf8')) as Record<string, any>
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

  expect(teams.length).toBeGreaterThan(0)

  return {
    token,
    userId,
    tenantId,
    team: teams[0],
  }
}

function makeNaturalPersonAnchor(runId: string, offset: number) {
  const numericSeed = Number((runId.replace(/\D/g, '') || '0').slice(-3) || '0')
  const serial = String((numericSeed + offset) % 1000).padStart(3, '0')
  const checksum = String((numericSeed + offset * 7) % 10)
  return `11010119900101${serial}${checksum}`
}

function normalizeSubjectRecord(payload: any, fallback: Partial<SubjectRecord> = {}): SubjectRecord {
  const data = payload?.data || payload || {}
  return {
    subjectId: String(data.subjectId || data.id || fallback.subjectId || '').trim(),
    name: String(data.name || fallback.name || '').trim(),
    anchorId: String(data.anchorId || data.idNumber || data.id_number || fallback.anchorId || '').trim(),
  }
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

async function matchSubject(token: string, teamId: string, anchorId: string) {
  const result = await apiRequest<any>('GET', `/api/subjects/match?anchorId=${encodeURIComponent(anchorId)}`, {
    token,
    teamId,
  })
  return result.payload?.data || {}
}

async function loadSubjectProfile(token: string, teamId: string, subjectId: string) {
  const result = await apiRequest<any>('GET', `/api/subjects/${encodeURIComponent(subjectId)}`, {
    token,
    teamId,
  })
  return result.payload?.data as SubjectProfile
}

function runCleanupFixtures() {
  execFileSync(process.execPath, [cleanupScriptPath, '--execute'], {
    cwd: cleanupScriptCwd,
    stdio: 'inherit',
    env: process.env,
  })
}

function expectSupportedMatchPayload(payload: any, expected: SubjectRecord) {
  expect(payload?.matched).toBe(true)
  if (payload?.profile) {
    expect(String(payload.profile.subjectId || '').trim()).toBe(expected.subjectId)
    expect(String(payload.profile.name || '').trim()).toBe(expected.name)
    expect(String(payload.profile.anchorId || '').trim()).toBe(expected.anchorId)
    return
  }

  expect(String(payload?.subjectId || '').trim()).toBe(expected.subjectId)
  expect(String(payload?.name || '').trim()).toBe(expected.name)
  expect(String(payload?.anchorId || '').trim()).toBe(expected.anchorId)
}

test.describe.serial('主体 match 契约回归', () => {
  test.beforeAll(async () => {
    runCleanupFixtures()
    sessionState = await loginSession()
    const runId = `${Date.now().toString().slice(-6)}${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    const name = `主体治理回归-${runId}-契约命中主体`
    const anchorId = makeNaturalPersonAnchor(runId, 55)
    subjectFixture = await createSubject(sessionState.token, sessionState.team.teamId, name, anchorId)
  })

  test.afterAll(async () => {
    runCleanupFixtures()
  })

  test('后端 /api/subjects/match 在停用与恢复间保持受支持结构', async () => {
    const activeMatch = await matchSubject(sessionState.token, sessionState.team.teamId, subjectFixture.anchorId)
    expectSupportedMatchPayload(activeMatch, subjectFixture)

    const deactivated = await apiRequest<any>('POST', `/api/subjects/${encodeURIComponent(subjectFixture.subjectId)}/deactivate`, {
      token: sessionState.token,
      teamId: sessionState.team.teamId,
      body: { reason: 'contract 停用验证' },
    })
    expect(deactivated.payload?.data?.activeFlag).toBe(false)

    const inactiveMatch = await matchSubject(sessionState.token, sessionState.team.teamId, subjectFixture.anchorId)
    expect(inactiveMatch?.matched).toBe(false)
    expect(inactiveMatch?.profile).toBeUndefined()

    const restored = await apiRequest<any>('POST', `/api/subjects/${encodeURIComponent(subjectFixture.subjectId)}/restore`, {
      token: sessionState.token,
      teamId: sessionState.team.teamId,
      body: { reason: 'contract 恢复验证' },
    })
    expect(restored.payload?.data?.activeFlag).toBe(true)

    const restoredMatch = await matchSubject(sessionState.token, sessionState.team.teamId, subjectFixture.anchorId)
    expectSupportedMatchPayload(restoredMatch, subjectFixture)
  })

  test('subjects.ts 归一化兼容扁平对象、旧结构对象与无命中结果', async () => {
    const activeMatch = await matchSubject(sessionState.token, sessionState.team.teamId, subjectFixture.anchorId)
    const renderableProfile = await loadSubjectProfile(sessionState.token, sessionState.team.teamId, subjectFixture.subjectId)

    const normalizedFlat = await normalizeSubjectMatchResult(activeMatch, async (subjectId) => {
      expect(subjectId).toBe(subjectFixture.subjectId)
      return renderableProfile
    })
    expect(normalizedFlat.matched).toBe(true)
    expect(normalizedFlat.matchType).toBe('EXACT_ANCHOR')
    expect(normalizedFlat.profile).toEqual(renderableProfile)

    const normalizedFlatFallback = await normalizeSubjectMatchResult(activeMatch, async () => {
      throw new Error('detail temporarily unavailable')
    })
    expect(normalizedFlatFallback.matched).toBe(true)
    expect(normalizedFlatFallback.profile?.subjectId).toBe(subjectFixture.subjectId)
    expect(normalizedFlatFallback.profile?.name).toBe(subjectFixture.name)
    expect(normalizedFlatFallback.profile?.anchorId).toBe(subjectFixture.anchorId)

    const normalizedLegacy = await normalizeSubjectMatchResult({
      matched: true,
      matchType: 'EXACT_ANCHOR',
      profile: renderableProfile,
    })
    expect(normalizedLegacy.matched).toBe(true)
    expect(normalizedLegacy.profile).toEqual(renderableProfile)

    const normalizedNoMatch = await normalizeSubjectMatchResult({
      matched: false,
      matchType: 'NONE',
    })
    expect(normalizedNoMatch).toEqual({
      matched: false,
      matchType: 'NONE',
      weakCandidates: [],
    })
  })
})