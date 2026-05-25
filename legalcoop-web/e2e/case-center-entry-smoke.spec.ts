import crypto from 'node:crypto'
import { expect, test } from '@playwright/test'

const CASE_CENTER_BASE_URL = process.env.CASE_CENTER_BASE_URL || 'http://127.0.0.1:5173'
const JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef'
const SUMMARY_FALLBACK_NOTE = '统计口径：独立总览接口不可用时，自动回退为当前可见案件范围汇总，不随下方列表筛选变化。'

const PREVIEW_ADMIN = {
  userId: 'U-DEMO-ADMIN',
  tenantId: 'T-DEMO-001',
  tenantSlug: 'teamtest',
  teamId: 'TEAM-DEMO-001',
  displayName: '示例管理员',
  tenantName: 'TeamTest 示例团队',
  roleCode: 'TEAM_ADMIN',
}

function appUrl(pathname: string) {
  return new URL(pathname, CASE_CENTER_BASE_URL).toString()
}

function encodeBase64UrlJson(value: Record<string, unknown>) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function issuePreviewAccessToken() {
  const nowSec = Math.floor(Date.now() / 1000)
  const header = encodeBase64UrlJson({ alg: 'HS256', typ: 'JWT' })
  const payload = encodeBase64UrlJson({
    sub: PREVIEW_ADMIN.userId,
    user_id: PREVIEW_ADMIN.userId,
    tenant_id: PREVIEW_ADMIN.tenantId,
    tenant_slug: PREVIEW_ADMIN.tenantSlug,
    tenant_name: PREVIEW_ADMIN.tenantName,
    role_code: PREVIEW_ADMIN.roleCode,
    display_name: PREVIEW_ADMIN.displayName,
    current_team_id: PREVIEW_ADMIN.teamId,
    entry_type: 'TENANT',
    login_type: 'PASSWORD',
    must_reset_password: false,
    iat: nowSec,
    exp: nowSec + 86400,
  })
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url')
  return `${header}.${payload}.${signature}`
}

async function seedPreviewAdmin(page: Parameters<typeof test>[0]['page']) {
  const accessToken = issuePreviewAccessToken()
  await page.addInitScript(({ token, previewAdmin }) => {
    localStorage.clear()
    localStorage.setItem('lc_token', token)
    localStorage.setItem('lc_must_reset_password', '0')
    localStorage.setItem('lc_last_tenant', previewAdmin.tenantSlug)
    localStorage.setItem('lc_tenant_id', previewAdmin.tenantId)
    localStorage.setItem('lc_tenant_slug', previewAdmin.tenantSlug)
    localStorage.setItem('lc_user_id', previewAdmin.userId)
    localStorage.setItem('lc_user_name', previewAdmin.displayName)
    localStorage.setItem('lc_role_code', previewAdmin.roleCode)
    localStorage.setItem('lc_current_team_id', previewAdmin.teamId)
  }, {
    token: accessToken,
    previewAdmin: PREVIEW_ADMIN,
  })
}

function currentResultTitle(page: Parameters<typeof test>[0]['page']) {
  return page.locator('.dashboard-section__title').nth(1)
}

async function expectNoUserVisibleErrors(page: Parameters<typeof test>[0]['page']) {
  await expect(page.locator('.err-banner')).toHaveCount(0)
  await expect(page.getByText('Request failed with status code 500')).toHaveCount(0)
}

test('smoke: 案件中心保持单入口并在总览接口异常时回退汇总', async ({ page }) => {
  const consoleMessages: string[] = []
  const pageErrors: string[] = []
  const unauthorizedResponses: string[] = []

  page.on('console', (message) => {
    consoleMessages.push(`${message.type()}: ${message.text()}`)
  })
  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
  })
  page.on('response', (response) => {
    if (response.status() === 401) {
      unauthorizedResponses.push(response.url())
    }
  })

  await seedPreviewAdmin(page)
  await page.goto(appUrl('/app/cases?view=all&scope=tenant'), { waitUntil: 'domcontentloaded' })

  const sidebar = page.locator('.team-sidebar')

  await expect(page.getByRole('heading', { name: '案件总览' })).toBeVisible()
  await expect(sidebar.locator('.nav-label').filter({ hasText: '案件中心' })).toHaveCount(1)
  await expect(sidebar.locator('.nav-item--active .nav-label')).toHaveText('案件中心')
  await expect(sidebar.locator('.nav-label').filter({ hasText: '智能总览' })).toHaveCount(0)
  await expect(sidebar.locator('.nav-label').filter({ hasText: '所有案件' })).toHaveCount(0)
  await expect(sidebar.locator('.nav-label').filter({ hasText: '我的案件' })).toHaveCount(0)

  await expect(page.getByRole('button', { name: /新建案件/ })).toBeVisible()
  await expect(page.getByRole('button', { name: '批量导入案件' })).toBeVisible()
  await expect(page.getByRole('button', { name: '导出筛选结果' })).toBeVisible()

  const overviewSection = page.locator('.dashboard-section').first()
  await expect(overviewSection.locator('.dashboard-section__eyebrow')).toHaveText('全局概况')
  await expect(overviewSection.locator('.dashboard-section__note')).toHaveText(SUMMARY_FALLBACK_NOTE)
  await expect(page.locator('.overview-dashboard')).toBeVisible()
  await expect(page.locator('.scope-tab--active .scope-tab__label')).toHaveText('全部案件')
  await expect(page).toHaveURL(/\/app\/cases\?(?:.*&)?scope=tenant(?:&.*)?view=all|\/app\/cases\?(?:.*&)?view=all(?:&.*)?scope=tenant/)
  await expect(currentResultTitle(page)).toHaveText('全部案件')
  await expect(page.locator('.case-row').first()).toContainText('刘某与星川贸易执行案件')
  await expectNoUserVisibleErrors(page)

  await page.locator('.scope-tabs button').filter({ hasText: '我的案件' }).first().click()
  await expect(page).toHaveURL(/\/app\/cases\?(?:.*&)?scope=mine(?:&.*)?view=all|\/app\/cases\?(?:.*&)?view=all(?:&.*)?scope=mine/)
  await expect(page.locator('.scope-tab--active .scope-tab__label')).toHaveText('我的案件')
  await expect(currentResultTitle(page)).toHaveText('我的案件')
  await expect(page.locator('.case-row').first()).toContainText('刘某与星川贸易执行案件')
  await expectNoUserVisibleErrors(page)

  await page.locator('.quick-filter-tabs button').filter({ hasText: '进行中' }).first().click()
  await expect(page).toHaveURL(/scope=mine/)
  await expect(page.locator('.quick-filter-tab--active .quick-filter-tab__label')).toHaveText('进行中')
  await expect(currentResultTitle(page)).toHaveText('我的案件 / 进行中')
  await expect(page.locator('.case-row').first()).toContainText('刘某与星川贸易执行案件')
  await expectNoUserVisibleErrors(page)

  await page.getByPlaceholder('搜索案件标题 / 案号 / 当事人...').fill('刘某')
  await page.getByRole('button', { name: '搜索' }).click()
  await expect(page).toHaveURL(/scope=mine/)
  await expect(currentResultTitle(page)).toHaveText('我的案件 / 进行中')
  await expect(page.locator('.case-row').first()).toContainText('刘某与星川贸易执行案件')
  await expectNoUserVisibleErrors(page)

  await page.locator('.quick-filter-tabs button').filter({ hasText: '高风险案件' }).first().click()
  await expect(page).toHaveURL(/scope=mine/)
  await expect(page.locator('.quick-filter-tab--active .quick-filter-tab__label')).toHaveText('高风险案件')
  await expect(currentResultTitle(page)).toHaveText('我的案件 / 高风险案件')
  await expect(page.locator('.empty-box p').first()).toHaveText('当前筛选范围暂无我的案件')
  await expect(page.locator('.case-row')).toHaveCount(0)
  await expectNoUserVisibleErrors(page)

  const vueWarnings = consoleMessages.filter((message) => message.includes('[Vue warn]'))
  expect(unauthorizedResponses, `unexpected 401 responses: ${unauthorizedResponses.join('\n')}`).toEqual([])
  expect(vueWarnings, `unexpected Vue warnings: ${vueWarnings.join('\n')}`).toEqual([])
  expect(pageErrors, `unexpected page errors: ${pageErrors.join('\n')}`).toEqual([])
})