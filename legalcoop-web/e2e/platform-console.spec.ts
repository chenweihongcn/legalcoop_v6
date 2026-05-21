import { test, expect } from '@playwright/test'
import { PLATFORM_ADMIN_TOKEN, platformLogin } from './helpers/auth'

/**
 * Platform Console E2E — minimal critical path tests.
 *
 * Assumes:
 * - Backend running at localhost:8080
 * - Frontend dev server at localhost:5173
 * - DB seeded (Flyway V4000-V4400)
 */

test.describe('Platform Console', () => {

  test.beforeEach(async ({ page }) => {
    await platformLogin(page, PLATFORM_ADMIN_TOKEN)
  })

  test('tenant detail page loads with basic info', async ({ page }) => {
    await page.goto('/platform/tenants/T-DEMO-001')
    // Wait for detail to load
    await page.waitForSelector('.platform-tenant-detail', { timeout: 10_000 })
    // Should show tenant ID
    await expect(page.locator('h1')).toContainText('T-DEMO-001')
    // Should have basic info card
    await expect(page.locator('.detail-card')).toHaveCount(2)
  })

  test('support note can be created', async ({ page }) => {
    await page.goto('/platform/tenants/T-DEMO-001')
    await page.waitForSelector('.note-form', { timeout: 10_000 })

    // Type content
    const input = page.locator('.note-form .form-input')
    await input.fill('E2E test note — automated')

    // Click create
    await page.locator('.btn-create').click()

    // Expect success message
    await expect(page.locator('.create-msg.ok')).toBeVisible({ timeout: 5_000 })
  })

  test('status management section loads for admin', async ({ page }) => {
    await page.goto('/platform/tenants/T-DEMO-001')
    await page.waitForSelector('.status-badge-lg', { timeout: 10_000 })

    // Should see status badge (ACTIVE or SUSPENDED)
    const badge = page.locator('.status-badge-lg')
    await expect(badge).toBeVisible()

    // Admin should see the toggle button
    const toggleBtn = page.locator('.btn-status')
    await expect(toggleBtn).toBeVisible()
  })
})
