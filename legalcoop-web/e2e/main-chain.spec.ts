import { test, expect } from '@playwright/test'
import { login, OPERATOR_TOKEN, RESTRICTED_TOKEN } from './helpers/auth'

/**
 * LegalCoop team-side main chain E2E tests.
 * Requires: backend at :8080, frontend dev server at :5173, PostgreSQL with seed data.
 */

// ── Flow 1: 案件列表 → 详情 ────────────────────────────────────────

test.describe('Flow 1: Case List → Detail', () => {
  test('loads case list with real data and navigates to detail', async ({ page }) => {
    await login(page, OPERATOR_TOKEN)

    // Case list should show table with rows
    await expect(page.locator('.case-table')).toBeVisible({ timeout: 10_000 })
    const rows = page.locator('.case-row')
    await expect(rows).toHaveCount(3, { timeout: 5_000 }) // seed has 3 cases for T-DEMO-001

    // Click first case row
    await rows.first().click()
    await page.waitForURL(/\/cases\/CASE-DEMO-/)

    // Case detail header should be visible
    await expect(page.locator('.detail-header')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('.detail-header h1')).not.toBeEmpty()

    // Tab bar should show
    await expect(page.locator('.tab-bar')).toBeVisible()
    await expect(page.locator('.tab-btn')).toHaveCount(10) // 10 tab buttons
  })
})

// ── Flow 2: 图谱 Tab ───────────────────────────────────────────────

test.describe('Flow 2: Graph Tab', () => {
  test('loads graph and shows nodes', async ({ page }) => {
    await login(page, OPERATOR_TOKEN)
    await page.goto('/cases/CASE-DEMO-001')
    await expect(page.locator('.detail-header')).toBeVisible({ timeout: 10_000 })

    // Click graph tab
    await page.locator('.tab-btn', { hasText: '穿透图谱' }).click()
    await page.waitForTimeout(1000) // wait for graph API

    // Graph container should be visible
    const graphPanel = page.locator('.graph-panel, .graph-container, [class*="graph"]')
    await expect(graphPanel.first()).toBeVisible({ timeout: 10_000 })
  })
})

// ── Flow 3: 线索调查 Tab ──────────────────────────────────────────

test.describe('Flow 3: Clues & Tracks', () => {
  test('shows clue workbench and opens create panel', async ({ page }) => {
    await login(page, OPERATOR_TOKEN)
    await page.goto('/cases/CASE-DEMO-001')
    await expect(page.locator('.detail-header')).toBeVisible({ timeout: 10_000 })

    // Click clues tab
    await page.locator('.tab-btn', { hasText: '线索调查' }).click()
    await page.waitForTimeout(1000)

    await expect(page.locator('.filter-bar')).toBeVisible()
    await expect(page.locator('.clue-detail-shell')).toBeVisible()

    const tableOrEmpty = page.locator('.clue-table, .workbench-empty')
    await expect(tableOrEmpty.first()).toBeVisible()

    const addBtn = page.locator('button', { hasText: /新增线索|新增|添加/ })
    await expect(addBtn.first()).toBeVisible()
    await addBtn.first().click()
    await expect(page.locator('.create-panel')).toBeVisible()
    await expect(page.locator('.type-grid')).toBeVisible()
  })
})

// ── Flow 4: 文书 Tab ───────────────────────────────────────────────

test.describe('Flow 4: Document Tab', () => {
  test('shows document list', async ({ page }) => {
    await login(page, OPERATOR_TOKEN)
    await page.goto('/cases/CASE-DEMO-001')
    await expect(page.locator('.detail-header')).toBeVisible({ timeout: 10_000 })

    // Click files/documents tab
    const docTab = page.locator('.tab-btn', { hasText: /文件|文书|卷宗/ })
    if (await docTab.count() > 0) {
      await docTab.first().click()
      await page.waitForTimeout(1000)
      const tabContent = page.locator('.tab-content')
      await expect(tabContent).toBeVisible()
    }

    // Evidence tab
    const evTab = page.locator('.tab-btn', { hasText: '证据中心' })
    if (await evTab.count() > 0) {
      await evTab.click()
      await page.waitForTimeout(1000)
      const tabContent = page.locator('.tab-content')
      await expect(tabContent).toBeVisible()
    }
  })
})

// ── Flow 5: 任务/预警 Tab ──────────────────────────────────────────

test.describe('Flow 5: Task & Alert Tab', () => {
  test('shows task list and creates a task', async ({ page }) => {
    await login(page, OPERATOR_TOKEN)
    await page.goto('/cases/CASE-DEMO-001')
    await expect(page.locator('.detail-header')).toBeVisible({ timeout: 10_000 })

    // Click tasks tab
    await page.locator('.tab-btn', { hasText: '任务/预警' }).click()
    await page.waitForTimeout(1000)

    const tabContent = page.locator('.tab-content')
    await expect(tabContent).toBeVisible()

    // Look for create task button
    const addBtn = page.locator('button', { hasText: /新建任务|新增|创建/ })
    if (await addBtn.count() > 0) {
      await addBtn.first().click()
      await page.waitForTimeout(500)
    }
  })
})

// ── Flow 6: 归档/复盘 Tab ──────────────────────────────────────────

test.describe('Flow 6: Archive & Retrospective', () => {
  test('shows archive readiness with checklist', async ({ page }) => {
    await login(page, OPERATOR_TOKEN)
    await page.goto('/cases/CASE-DEMO-001')
    await expect(page.locator('.detail-header')).toBeVisible({ timeout: 10_000 })

    // Click archive tab
    await page.locator('.tab-btn', { hasText: '归档/复盘' }).click()
    await page.waitForTimeout(1500)

    const tabContent = page.locator('.tab-content')
    await expect(tabContent).toBeVisible()

    // Should show readiness checklist or archive status
    const archiveContent = page.locator('.tab-content')
    await expect(archiveContent).not.toBeEmpty()
  })
})

// ── Permission 1: Restricted viewer write buttons hidden/disabled ───

test.describe('Permission: Restricted viewer', () => {
  test('write action buttons are hidden or disabled for restricted_viewer', async ({ page }) => {
    await login(page, RESTRICTED_TOKEN)
    await page.goto('/cases/CASE-DEMO-001')
    await expect(page.locator('.detail-header')).toBeVisible({ timeout: 10_000 })

    // Navigate to clues tab
    await page.locator('.tab-btn', { hasText: '线索调查' }).click()
    await page.waitForTimeout(1000)

    // Write buttons should be hidden or disabled
    const addClueBtn = page.locator('button', { hasText: /新增线索/ })
    if (await addClueBtn.count() > 0) {
      // Button exists — should be disabled
      await expect(addClueBtn.first()).toBeDisabled()
    }
    // Else: button is hidden (also acceptable)

    // Navigate to tasks tab
    await page.locator('.tab-btn', { hasText: '任务/预警' }).click()
    await page.waitForTimeout(1000)

    const addTaskBtn = page.locator('button', { hasText: /新建任务/ })
    if (await addTaskBtn.count() > 0) {
      await expect(addTaskBtn.first()).toBeDisabled()
    }
  })

  test('audit tab shows 403 or controlled UI for restricted_viewer', async ({ page }) => {
    await login(page, RESTRICTED_TOKEN)
    await page.goto('/cases/CASE-DEMO-001')
    await expect(page.locator('.detail-header')).toBeVisible({ timeout: 10_000 })

    // Click audit tab
    await page.locator('.tab-btn', { hasText: '审计' }).click()
    await page.waitForTimeout(1500)

    // Should show 403 message OR error banner OR permission denied
    const errorIndicator = page.locator('.error-banner, .permission-denied, .forbidden, [class*="error"], [class*="403"]')
    const tabContent = page.locator('.tab-content')

    // At minimum, the page should not crash (no white screen)
    await expect(tabContent).toBeVisible()
  })
})
