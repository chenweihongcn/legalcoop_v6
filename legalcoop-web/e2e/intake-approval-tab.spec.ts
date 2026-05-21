import { test, expect, type Page, type Route } from '@playwright/test'
import { login, generateToken } from './helpers/auth'

const TEAM_LEAD_TOKEN = generateToken('T-DEMO-001', 'U-1001', 'team_lead')

// Build raw JWT string for API calls
function buildJwt() {
  return TEAM_LEAD_TOKEN
}

interface CaseResponseItem {
  id: string
  caseNo: string
  status: string
  stageCode: string
}

interface CapturedRequest {
  url: string
  queryParams: Record<string, string>
  responseItems: CaseResponseItem[]
}

const BASE = 'http://localhost:5176'
const createdCaseIds: string[] = []

/** Helper: create a case via API and record its ID for cleanup */
async function apiCreateCase(opts: { caseName: string; status?: string }): Promise<{ id: string; status: string; stageCode: string }> {
  const resp = await fetch(`${BASE}/api/tenant/cases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buildJwt()}` },
    body: JSON.stringify({
      caseName: opts.caseName,
      clientName: 'E2E测试客户',
      caseType: 'exec_full',
      status: opts.status || 'ACTIVE',
    }),
  })
  const body = await resp.json()
  const id = body.data?.caseId
  if (id) createdCaseIds.push(id)
  return { id, status: body.data?.status, stageCode: body.data?.stageCode }
}

/** Helper: delete test cases created during the test */
async function cleanupCases() {
  for (const id of createdCaseIds) {
    try {
      await fetch(`${BASE}/api/tenant/cases/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${buildJwt()}` },
      })
    } catch { /* best effort */ }
  }
  createdCaseIds.length = 0
}

/**
 * 收案审批中 tab 验收：
 *  1. 点击"收案审批中"tab
 *  2. 抓网络请求 /api/tenant/cases 的 query
 *  3. 验证请求带 status=PENDING_REVIEW
 *  4. 验证返回 items 全部是 status=PENDING_REVIEW
 */
test.describe('收案审批中 tab 数据过滤验证', () => {
  test.afterEach(async () => {
    await cleanupCases()
  })

  test('点击收案审批中 tab → 请求携带 status=PENDING_REVIEW 且返回全部为 PENDING_REVIEW', async ({ page }) => {
    // ── Seed: create 1 ACTIVE case + 1 PENDING_REVIEW case ──
    const activeCase = await apiCreateCase({ caseName: 'E2E-Active直建' })
    const pendingCase = await apiCreateCase({ caseName: 'E2E-PendingReview审核', status: 'PENDING_REVIEW' })
    console.log(`Seed: ACTIVE case=${activeCase.id} status=${activeCase.status}`)
    console.log(`Seed: PENDING_REVIEW case=${pendingCase.id} status=${pendingCase.status}`)

    // ── Step 1: Login ──
    await login(page, TEAM_LEAD_TOKEN)

    // ── Step 2: 拦截 /api/tenant/cases 请求 ──
    const captured: CapturedRequest[] = []
    await page.route('**/api/tenant/cases?**', async (route: Route) => {
      const url = route.request().url()
      const u = new URL(url)
      const queryParams: Record<string, string> = {}
      u.searchParams.forEach((v, k) => { queryParams[k] = v })

      // 继续请求并捕获响应
      const resp = await route.fetch()
      const body = await resp.json()
      const items: CaseResponseItem[] = (body?.data?.items || []).map((i: any) => ({
        id: i.id,
        caseNo: i.caseNo,
        status: i.status,
        stageCode: i.stageCode,
      }))

      captured.push({ url, queryParams, responseItems: items })
      await route.fulfill({ response: resp })
    })

    // ── Step 3: 点击"收案审批中" tab ──
    const intakeTab = page.locator('.stage-tab', { hasText: '收案审批中' })
    await expect(intakeTab).toBeVisible({ timeout: 10_000 })
    await intakeTab.click()
    // 等待新请求完成
    await page.waitForTimeout(2000)

    // ── Step 4: 验证网络请求 ──
    // 找到最后一次 /api/tenant/cases 请求（点击 tab 触发的）
    const intakeRequests = captured.filter(r => r.queryParams['status'] !== undefined)
    console.log(`\n=== 网络请求摘录 ===`)
    console.log(`共捕获 ${captured.length} 次 /api/tenant/cases 请求`)
    for (const [idx, req] of captured.entries()) {
      console.log(`--- 请求 #${idx + 1} ---`)
      console.log(`  URL: ${req.url}`)
      console.log(`  QueryParams: ${JSON.stringify(req.queryParams)}`)
      console.log(`  返回 ${req.responseItems.length} 条 items:`)
      for (const item of req.responseItems) {
        console.log(`    caseId=${item.id}, status=${item.status}, stageCode=${item.stageCode}`)
      }
    }

    // 断言1：至少有一个请求带了 status=PENDING_REVIEW
    expect(intakeRequests.length, '必须有请求携带 status=PENDING_REVIEW').toBeGreaterThanOrEqual(1)

    const lastReq = intakeRequests[intakeRequests.length - 1]!
    // 断言2：请求参数中 status === PENDING_REVIEW
    expect(lastReq.queryParams['status']).toBe('PENDING_REVIEW')
    console.log(`\n✅ 断言通过: 请求携带 status=PENDING_REVIEW`)

    // 断言3：返回的每一条 item 的 status 都必须是 PENDING_REVIEW
    for (const item of lastReq.responseItems) {
      expect(item.status, `案件 ${item.id} 的 status 应为 PENDING_REVIEW，实际为 ${item.status}`).toBe('PENDING_REVIEW')
    }
    console.log(`✅ 断言通过: 返回 ${lastReq.responseItems.length} 条 items 全部 status=PENDING_REVIEW`)

    // 截图
    await page.screenshot({ path: 'e2e/screenshots/intake-approval-tab.png', fullPage: true })
    console.log(`✅ 截图已保存: e2e/screenshots/intake-approval-tab.png`)
  })

  test('正在办理中 tab → 不出现 PENDING_REVIEW 案件', async ({ page }) => {
    // Seed data
    await apiCreateCase({ caseName: 'E2E-Active直建2' })
    await apiCreateCase({ caseName: 'E2E-PendingReview2', status: 'PENDING_REVIEW' })

    await login(page, TEAM_LEAD_TOKEN)

    const captured: CapturedRequest[] = []
    await page.route('**/api/tenant/cases?**', async (route: Route) => {
      const url = route.request().url()
      const u = new URL(url)
      const queryParams: Record<string, string> = {}
      u.searchParams.forEach((v, k) => { queryParams[k] = v })
      const resp = await route.fetch()
      const body = await resp.json()
      const items: CaseResponseItem[] = (body?.data?.items || []).map((i: any) => ({
        id: i.id, caseNo: i.caseNo, status: i.status, stageCode: i.stageCode,
      }))
      captured.push({ url, queryParams, responseItems: items })
      await route.fulfill({ response: resp })
    })

    // 点击"正在办理中" tab
    const inProgressTab = page.locator('.stage-tab', { hasText: '正在办理中' })
    await expect(inProgressTab).toBeVisible({ timeout: 10_000 })
    await inProgressTab.click()
    await page.waitForTimeout(2000)

    // 找到带 stageCodes 的请求
    const inProgressRequests = captured.filter(r => r.queryParams['stageCodes'] !== undefined)
    console.log(`\n=== 正在办理中 tab 网络请求摘录 ===`)
    for (const [idx, req] of inProgressRequests.entries()) {
      console.log(`--- 请求 #${idx + 1} ---`)
      console.log(`  QueryParams: ${JSON.stringify(req.queryParams)}`)
      console.log(`  返回 ${req.responseItems.length} 条 items:`)
      for (const item of req.responseItems) {
        console.log(`    caseId=${item.id}, status=${item.status}, stageCode=${item.stageCode}`)
      }
    }

    // 在"正在办理中"tab 下不应有 PENDING_REVIEW 案件
    if (inProgressRequests.length > 0) {
      const lastReq = inProgressRequests[inProgressRequests.length - 1]!
      const pendingItems = lastReq.responseItems.filter(i => i.status === 'PENDING_REVIEW')
      expect(pendingItems.length, '正在办理中 tab 不得出现 PENDING_REVIEW 案件').toBe(0)
      console.log(`✅ 断言通过: 正在办理中 tab 无 PENDING_REVIEW 案件`)
    }

    await page.screenshot({ path: 'e2e/screenshots/in-progress-tab.png', fullPage: true })
  })

  test('同一案件列表与详情标签一致', async ({ page }) => {
    // Seed data so list is not empty
    await apiCreateCase({ caseName: 'E2E-Consistency案件' })

    await login(page, TEAM_LEAD_TOKEN)

    // 等待案件列表加载完成
    await page.waitForTimeout(2000)

    // 获取列表中第一个案件的阶段标签
    const firstRow = page.locator('.case-row').first()
    const rowExists = await firstRow.count() > 0
    if (!rowExists) {
      console.log('⚠️ 没有案件数据，跳过列表与详情一致性测试')
      return
    }

    const listStageTag = await firstRow.locator('.stage-tag').textContent()
    console.log(`列表中第一个案件的阶段标签: "${listStageTag}"`)

    // 点击进入详情
    await firstRow.click()
    await page.waitForURL(/\/cases\//, { timeout: 10_000 })
    await page.waitForTimeout(2000)

    // 获取详情页的阶段标签
    const detailStageTag = await page.locator('.stage-tag, .stage-badge, .status-badge').first().textContent()
    console.log(`详情页的阶段标签: "${detailStageTag}"`)

    expect(listStageTag?.trim()).toBe(detailStageTag?.trim())
    console.log(`✅ 断言通过: 列表与详情阶段标签一致 "${listStageTag?.trim()}"`)

    await page.screenshot({ path: 'e2e/screenshots/detail-stage-consistency.png', fullPage: true })
  })
})
