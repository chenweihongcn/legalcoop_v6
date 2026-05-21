/**
 * 生产验收 UI 截图 — 案件生命周期闭环
 * 产出 3 张截图: 列表页、详情页进度条、流转记录
 */
import { test, expect } from '@playwright/test'
import { generateToken } from './helpers/auth'

const TOKEN = generateToken('T-DEMO-001', 'U-1001', 'team_lead')
const BASE = 'http://localhost:5176'
const SCREENSHOT_DIR = 'e2e/screenshots'

let caseId = ''

async function injectToken(page: import('@playwright/test').Page) {
  await page.goto(`${BASE}/login`)
  await page.evaluate((t) => { localStorage.setItem('lc_token', t) }, TOKEN)
}

test.describe.serial('生产验收截图', () => {

  test.afterAll(async () => {
    if (caseId) {
      await fetch(`${BASE}/api/tenant/cases/${caseId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${TOKEN}` },
      })
    }
  })

  test('准备: 创建案件并推进到 PROCESSING', async () => {
    // 创建案件
    const createResp = await fetch(`${BASE}/api/tenant/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ caseName: 'ACCEPT-SCREENSHOT', clientName: '截图验收客户', caseType: 'exec_full', status: 'PENDING_REVIEW' }),
    })
    const createBody = await createResp.json()
    caseId = createBody.data.caseId
    expect(caseId).toBeTruthy()

    // INTAKE_REVIEWING → PENDING_SIGN_OR_ACCEPT
    const t1 = await fetch(`${BASE}/api/tenant/cases/${caseId}/lifecycle-transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ toStatus: 'PENDING_SIGN_OR_ACCEPT' }),
    })
    expect(t1.status).toBe(200)

    // PENDING_SIGN_OR_ACCEPT → PROCESSING
    const t2 = await fetch(`${BASE}/api/tenant/cases/${caseId}/lifecycle-transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ toStatus: 'PROCESSING' }),
    })
    expect(t2.status).toBe(200)
  })

  test('截图1: 案件列表页', async ({ page }) => {
    await injectToken(page)
    await page.goto(`${BASE}/app/cases`)
    await page.waitForSelector('table, .case-list, [class*="case"]', { timeout: 10000 })
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${SCREENSHOT_DIR}/01-case-list.png`, fullPage: true })
    // 验证列表里有截图验收客户案件（rendered text）
    const bodyText = await page.locator('body').textContent()
    expect(bodyText).toContain('截图验收客户')
  })

  test('截图2: 案件详情页 + 进度条', async ({ page }) => {
    await injectToken(page)
    await page.goto(`${BASE}/app/cases/${caseId}`)
    await page.waitForSelector('[class*="progress"], [class*="lifecycle"], [class*="stage"]', { timeout: 10000 })
    await page.waitForTimeout(1000)
    await page.screenshot({ path: `${SCREENSHOT_DIR}/02-case-detail-progress.png`, fullPage: true })
    // 验证进度条存在
    const progressBar = await page.locator('[class*="progress"], [class*="lifecycle"], [class*="stage"]').count()
    expect(progressBar).toBeGreaterThan(0)
  })

  test('截图3: 流转记录', async ({ page }) => {
    await injectToken(page)
    await page.goto(`${BASE}/app/cases/${caseId}`)
    // 等待详情加载
    await page.waitForSelector('[class*="progress"], [class*="lifecycle"], [class*="stage"]', { timeout: 10000 })
    // 滚动到流转记录区域
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${SCREENSHOT_DIR}/03-transition-history.png`, fullPage: true })
  })
})
