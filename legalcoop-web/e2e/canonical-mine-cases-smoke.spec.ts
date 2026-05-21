import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const APP_BASE_URL = process.env.CANONICAL_MINE_BASE_URL || 'http://127.0.0.1:4173'
const LIVE_BASE_URL = process.env.CANONICAL_MINE_LIVE_BASE_URL || 'https://test.legalcoop.cn'
const TENANT_SLUG = process.env.CANONICAL_MINE_TENANT_SLUG || 'test'
const LOGIN_NAME = process.env.CANONICAL_MINE_LOGIN || 'zhangchunxi'
const PASSWORD = process.env.CANONICAL_MINE_PASSWORD || 'Legalcoop123'
const REQUIRED_ROLE_BUCKETS = ['我的全部案件', '我主管的案件', '我主办的案件', '我协办的案件']
const REQUIRED_LENS_TABS = ['全部案件', '审判案件', '仲裁案件', '非诉案件', '执行案件', '终本案件', '归档案件']

function appUrl(finalPath: string): string {
  return new URL(finalPath, APP_BASE_URL).toString()
}

async function loginByApi() {
  const response = await fetch(new URL('/api/auth/login', LIVE_BASE_URL), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: LOGIN_NAME,
      identifier: LOGIN_NAME,
      password: PASSWORD,
      tenantSlug: TENANT_SLUG,
    }),
  })

  const body = await response.json().catch(() => null)
  const accessToken = body?.accessToken || body?.data?.accessToken || body?.token || body?.data?.token || null
  const refreshToken = body?.refreshToken || body?.data?.refreshToken || null

  expect(response.ok, `tenant login failed: ${JSON.stringify(body)}`).toBeTruthy()
  expect(accessToken, 'tenant login did not return access token').toBeTruthy()

  return {
    accessToken: String(accessToken),
    refreshToken: refreshToken ? String(refreshToken) : '',
  }
}

async function injectAuth(page, accessToken: string, refreshToken = '') {
  await page.goto(appUrl('/'), { waitUntil: 'domcontentloaded' })
  await page.evaluate(({ accessToken: token, refreshToken: refresh }) => {
    localStorage.clear()
    localStorage.setItem('lc_token', token)
    localStorage.setItem('lc_must_reset_password', '0')
    if (refresh) localStorage.setItem('lc_refresh_token', refresh)
    localStorage.setItem('lc_last_tenant', 'test')
  }, { accessToken, refreshToken })
}

async function expectCanonicalMine(page, view: string) {
  await expect(page).toHaveURL(new RegExp(`/app/cases\\?(?:.*&)?scope=mine(?:&.*)?view=${view}|/app/cases\\?(?:.*&)?view=${view}(?:&.*)?scope=mine`))
}

test('smoke: canonical mine cases preserves buckets, tabs, dynamic labels and round-trip state', async ({ page }) => {
  const screenshotDir = path.resolve(process.cwd(), 'artifacts', 'playwright')
  fs.mkdirSync(screenshotDir, { recursive: true })

  const auth = await loginByApi()
  await injectAuth(page, auth.accessToken, auth.refreshToken)

  await page.goto(appUrl('/app/cases?scope=mine&view=all'), { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle').catch(() => {})

  await expect(page.getByRole('heading', { name: '我的案件' })).toBeVisible()
  await expect(page.locator('.team-sidebar .nav-item', { hasText: '我的案件' }).first()).toBeVisible()

  const roleBuckets = page.locator('.role-bucket__label')
  await expect(roleBuckets).toHaveText(REQUIRED_ROLE_BUCKETS)
  const lensTabs = page.locator('.lens-tab__label')
  await expect(lensTabs).toHaveText(REQUIRED_LENS_TABS)

  await expect(page.locator('.view-emphasis')).toBeVisible()
  await expect(page.locator('.table-wrap, .empty-box').first()).toBeVisible()
  await expect(page.locator('.case-pill--identity').first()).toBeVisible()
  await expect(page.locator('.case-pill--execution-track').first()).toBeVisible()
  await expect(page.locator('button', { hasText: '导出筛选结果' }).first()).toBeVisible()
  await page.screenshot({ path: path.join(screenshotDir, 'cases-mine-01-list.png'), fullPage: true })

  await page.locator('.lens-tabs .lens-tab', { hasText: '执行案件' }).first().click()
  await page.waitForLoadState('networkidle').catch(() => {})
  await expectCanonicalMine(page, 'execution')
  await expect(page.locator('.view-emphasis__badge')).toHaveText('执行')
  await expect(page.locator('.case-tbl thead th').nth(6)).toContainText('执行推进')
  await expect(page.locator('.case-tbl thead th').nth(7)).toContainText('机构 / 恢复')
  await expect(page.locator('.case-pill--execution-track').first()).toContainText(/执行|终本/)
  await page.screenshot({ path: path.join(screenshotDir, 'cases-mine-02-execution.png'), fullPage: true })

  const beforeRefresh = page.url()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle').catch(() => {})
  expect(page.url()).toBe(beforeRefresh)

  const firstRow = page.locator('.case-row').first()
  await expect(firstRow).toBeVisible()
  await firstRow.click()
  await page.waitForURL(/\/app\/cases\/.*\/detail/)
  const detailUrl = page.url()
  expect(detailUrl).toContain('/detail')

  const breadcrumb = page.locator('.breadcrumb-link').first()
  await expect(breadcrumb).toBeVisible()
  await breadcrumb.click()
  await page.waitForLoadState('networkidle').catch(() => {})
  await expectCanonicalMine(page, 'execution')

  const pagerButtons = page.locator('.pager button')
  if (await pagerButtons.count()) {
    const nextButton = pagerButtons.last()
    if (!(await nextButton.isDisabled())) {
      await nextButton.click()
      await page.waitForLoadState('networkidle').catch(() => {})
      await expectCanonicalMine(page, 'execution')
    }
  }
})