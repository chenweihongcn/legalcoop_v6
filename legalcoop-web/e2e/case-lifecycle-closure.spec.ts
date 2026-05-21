import { test, expect } from '@playwright/test'
import { generateToken } from './helpers/auth'

const TEAM_LEAD_TOKEN = generateToken('T-DEMO-001', 'U-1001', 'team_lead')
const TEAM_ADMIN_TOKEN = generateToken('T-DEMO-001', 'U-1999', 'team_admin')
const MEMBER_TOKEN = generateToken('T-DEMO-001', 'U-1002', 'case_operator')
const OTHER_TENANT_TOKEN = generateToken('T-OTHER-001', 'U-9001', 'team_lead')
const BASE = 'http://localhost:5176'

const createdCaseIds: string[] = []

async function apiCreateCase(opts: { caseName: string; status?: string }): Promise<{ id: string; status: string; lifecycleStatus: string }> {
  const resp = await fetch(`${BASE}/api/tenant/cases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TEAM_LEAD_TOKEN}` },
    body: JSON.stringify({
      caseName: opts.caseName,
      clientName: 'E2E-lifecycle客户',
      caseType: 'exec_full',
      status: opts.status || 'ACTIVE',
    }),
  })
  const body = await resp.json()
  const id = body.data?.caseId
  if (id) createdCaseIds.push(id)
  return { id, status: body.data?.status, lifecycleStatus: body.data?.lifecycleStatus }
}

async function apiTransition(caseId: string, toStatus: string, reason?: string, token?: string) {
  return fetch(`${BASE}/api/tenant/cases/${caseId}/lifecycle-transition`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token || TEAM_LEAD_TOKEN}` },
    body: JSON.stringify({ toStatus, reason }),
  })
}

async function apiGetDetail(caseId: string) {
  const resp = await fetch(`${BASE}/api/tenant/cases/${caseId}`, {
    headers: { Authorization: `Bearer ${TEAM_LEAD_TOKEN}` },
  })
  return resp.json()
}

async function apiGetTransitions(caseId: string) {
  const resp = await fetch(`${BASE}/api/tenant/cases/${caseId}/lifecycle-transitions`, {
    headers: { Authorization: `Bearer ${TEAM_LEAD_TOKEN}` },
  })
  return resp.json()
}

async function cleanupCases() {
  for (const id of createdCaseIds) {
    try {
      await fetch(`${BASE}/api/tenant/cases/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${TEAM_LEAD_TOKEN}` },
      })
    } catch { /* best effort */ }
  }
  createdCaseIds.length = 0
}

test.describe('案件生命周期闭环验证 (lifecycle_status)', () => {
  test.afterEach(async () => { await cleanupCases() })

  // TC1: 新建案件 → lifecycleStatus=PROCESSING
  test('TC1: 新建 ACTIVE 案件 → lifecycleStatus 为 PROCESSING', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC1-active' })
    expect(c.lifecycleStatus).toBe('PROCESSING')
  })

  // TC2: 新建 PENDING_REVIEW 案件 → lifecycleStatus=INTAKE_REVIEWING
  test('TC2: 新建 PENDING_REVIEW 案件 → lifecycleStatus 为 INTAKE_REVIEWING', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC2-pending', status: 'PENDING_REVIEW' })
    expect(c.lifecycleStatus).toBe('INTAKE_REVIEWING')
  })

  // TC3: INTAKE_REVIEWING → PENDING_SIGN_OR_ACCEPT (合法流转)
  test('TC3: INTAKE_REVIEWING → PENDING_SIGN_OR_ACCEPT 合法流转', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC3-flow', status: 'PENDING_REVIEW' })
    const resp = await apiTransition(c.id, 'PENDING_SIGN_OR_ACCEPT')
    expect(resp.status).toBe(200)
    const body = await resp.json()
    expect(body.data.fromStatus).toBe('INTAKE_REVIEWING')
    expect(body.data.toStatus).toBe('PENDING_SIGN_OR_ACCEPT')
    // verify detail
    const detail = await apiGetDetail(c.id)
    expect(detail.data.lifecycleStatus).toBe('PENDING_SIGN_OR_ACCEPT')
  })

  // TC4: PROCESSING → INTAKE_REVIEWING（回退）需要 reason
  test('TC4: PROCESSING → INTAKE_REVIEWING 回退需要 reason', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC4-pause' })
    // without reason → 400
    const r1 = await apiTransition(c.id, 'INTAKE_REVIEWING')
    expect(r1.status).toBe(400)
    const b1 = await r1.json()
    expect(b1.code).toBe('AUDIT_REASON_REQUIRED')
    // with reason → 200
    const r2 = await apiTransition(c.id, 'INTAKE_REVIEWING', '回退重做研判')
    expect(r2.status).toBe(200)
    const detail = await apiGetDetail(c.id)
    expect(detail.data.lifecycleStatus).toBe('INTAKE_REVIEWING')
  })

  // TC5: 同态流转 PROCESSING → PROCESSING 被拒绝
  test('TC5: 同态流转 PROCESSING → PROCESSING 被拒绝', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC5-self' })
    const r = await apiTransition(c.id, 'PROCESSING', '无效流转')
    expect(r.status).toBe(422)
    const b = await r.json()
    expect(b.code).toBe('SELF_TRANSITION_NOT_ALLOWED')
  })

  // TC6: ARCHIVED 回退需高权限（team_lead 应被拒绝）
  test('TC6: ARCHIVED 回退需高权限', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC6-terminal' })
    await apiTransition(c.id, 'ARCHIVED', '归档测试')
    const r = await apiTransition(c.id, 'PROCESSING', '尝试归档后回退')
    expect(r.status).toBe(403)
    const b = await r.json()
    expect(b.code).toBe('INSUFFICIENT_PRIVILEGE')
  })

  // TC6B: ARCHIVED 回退在 team_admin 下允许
  test('TC6B: TEAM_ADMIN 可执行 ARCHIVED 回退', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC6B-admin-rollback' })
    const toArchived = await apiTransition(c.id, 'ARCHIVED', '先归档')
    expect(toArchived.status).toBe(200)

    const rollback = await apiTransition(c.id, 'PROCESSING', '管理员回退归档', TEAM_ADMIN_TOKEN)
    expect(rollback.status).toBe(200)
    const rb = await rollback.json()
    expect(rb.data.fromStatus).toBe('ARCHIVED')
    expect(rb.data.toStatus).toBe('PROCESSING')
    expect(rb.data.isRollback).toBe(true)

    const detail = await apiGetDetail(c.id)
    expect(detail.data.lifecycleStatus).toBe('PROCESSING')
  })

  // TC7: 普通成员无权流转 → 403
  test('TC7: 普通成员无权执行生命周期流转 → 403', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC7-perm' })
    const r = await apiTransition(c.id, 'PENDING_SIGN_OR_ACCEPT', '成员尝试', MEMBER_TOKEN)
    expect(r.status).toBe(403)
    const b = await r.json()
    expect(b.code).toBe('FORBIDDEN')
  })

  // TC8: 完整生命周期链 INTAKE_REVIEWING → PENDING_SIGN_OR_ACCEPT → PROCESSING → CLOSURE_PENDING_ARCHIVE → ARCHIVED
  test('TC8: 完整生命周期链路', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC8-fullchain', status: 'PENDING_REVIEW' })
    expect(c.lifecycleStatus).toBe('INTAKE_REVIEWING')

    await apiTransition(c.id, 'PENDING_SIGN_OR_ACCEPT')
    await apiTransition(c.id, 'PROCESSING')
    await apiTransition(c.id, 'CLOSURE_PENDING_ARCHIVE')
    await apiTransition(c.id, 'ARCHIVED', '全流程归档')

    const detail = await apiGetDetail(c.id)
    expect(detail.data.lifecycleStatus).toBe('ARCHIVED')

    // check transition history
    const hist = await apiGetTransitions(c.id)
    expect(hist.data.items.length).toBe(4)
    expect(hist.data.items[0].fromStatus).toBe('INTAKE_REVIEWING')
    expect(hist.data.items[0].toStatus).toBe('PENDING_SIGN_OR_ACCEPT')
    expect(hist.data.items[3].toStatus).toBe('ARCHIVED')
  })

  // TC9: PROCESSING → CLOSURE_PENDING_ARCHIVE 前进可不填 reason
  test('TC9: PROCESSING → CLOSURE_PENDING_ARCHIVE 前进可不填 reason', async () => {
    const c = await apiCreateCase({ caseName: 'LC-TC9-closure' })
    const r = await apiTransition(c.id, 'CLOSURE_PENDING_ARCHIVE')
    expect(r.status).toBe(200)
    const detail = await apiGetDetail(c.id)
    expect(detail.data.lifecycleStatus).toBe('CLOSURE_PENDING_ARCHIVE')
  })

  // TC10: 列表过滤 lifecycle_status=PROCESSING
  test('TC10: 列表过滤 lifecycle_status=PROCESSING 只返回办理中案件', async () => {
    const c1 = await apiCreateCase({ caseName: 'LC-TC10-active' })
    await apiTransition(c1.id, 'ARCHIVED', '过滤用归档')
    const c2 = await apiCreateCase({ caseName: 'LC-TC10-processing', status: 'PENDING_REVIEW' })
    await apiTransition(c2.id, 'PROCESSING')

    const resp = await fetch(`${BASE}/api/tenant/cases?status=PROCESSING&pageNo=1&pageSize=100`, {
      headers: { Authorization: `Bearer ${TEAM_LEAD_TOKEN}` },
    })
    const body = await resp.json()
    const items = body.data.items
    const foundProcessing = items.some((i: any) => i.id === c2.id)
    const foundActive = items.some((i: any) => i.id === c1.id)
    expect(foundProcessing).toBe(true)
    expect(foundActive).toBe(false)
  })

  // TC11: UI — 案件详情页显示生命周期进度条
  test('TC11: 案件详情页显示生命周期进度条', async ({ page }) => {
    const c = await apiCreateCase({ caseName: 'LC-TC11-ui' })
    await page.goto(`${BASE}/login`)
    await page.evaluate((t) => { localStorage.setItem('lc_token', t) }, TEAM_LEAD_TOKEN)
    await page.goto(`${BASE}/cases/${c.id}`)
    await page.waitForSelector('#lifecycle-progress-bar', { timeout: 15_000 })
    const bar = page.locator('#lifecycle-progress-bar')
    await expect(bar).toBeVisible()
    const steps = bar.locator('.lc-step')
    await expect(steps).toHaveCount(5)
  })

  // TC12: UI — 团队主管可见流转按钮
  test('TC12: 团队主管可见生命周期流转按钮', async ({ page }) => {
    const c = await apiCreateCase({ caseName: 'LC-TC12-btn' })
    await page.goto(`${BASE}/login`)
    await page.evaluate((t) => { localStorage.setItem('lc_token', t) }, TEAM_LEAD_TOKEN)
    await page.goto(`${BASE}/cases/${c.id}`)
    await page.waitForSelector('.lifecycle-actions', { timeout: 15_000 })
    const btns = page.locator('.btn-transition')
    // PROCESSING has 4 targets in full matrix (exclude self)
    await expect(btns).toHaveCount(4)
  })

  // TC13: 跨租户读取 lifecycle-transitions 必须返回空结果
  test('TC13: 跨租户读取 lifecycle-transitions 返回空结果', async () => {
    // 用 T-DEMO-001 创建案件并做一次流转，产生历史记录
    const c = await apiCreateCase({ caseName: 'LC-TC13-isolation', status: 'PENDING_REVIEW' })
    const tr = await apiTransition(c.id, 'PROCESSING')
    expect(tr.status).toBe(200)

    // 用同租户读取 — 应该有 1 条记录
    const same = await apiGetTransitions(c.id)
    expect(same.data.items.length).toBe(1)

    // 用 T-OTHER-001 的 token 读取同一 caseId 的 transitions
    const crossResp = await fetch(`${BASE}/api/tenant/cases/${c.id}/lifecycle-transitions`, {
      headers: { Authorization: `Bearer ${OTHER_TENANT_TOKEN}` },
    })
    // 应该返回 200 + 空列表，或 404（取决于实现）
    if (crossResp.status === 200) {
      const crossBody = await crossResp.json()
      expect(crossBody.data.items.length).toBe(0)
    } else {
      expect([403, 404]).toContain(crossResp.status)
    }
  })
})
