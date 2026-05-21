import { test, expect } from '@playwright/test'

test('verify stage tasks modal appears when clicking objective stage node', async ({ page, context }) => {
  // Reuse auth if available
  const cookies = await context.cookies()
  if (!cookies.length) {
    // Navigate to login
    await page.goto('https://liangjian.legalcoop.cn')
    await page.fill('input[name="phoneNumber"]', 'test@example.com')
    await page.fill('input[name="password"]', 'testpass')
    await page.click('button:has-text("登录")')
    await page.waitForNavigation()
  }

  // Navigate to a case detail page
  await page.goto('https://liangjian.legalcoop.cn/app/cases?view=all&scope=mine')
  
  // Wait for case list to load
  await page.waitForSelector('[class*="case-item"]', { timeout: 5000 })
  
  // Click first case to open detail view
  await page.click('[class*="case-item"]')
  
  // Wait for CaseDetailView to load
  await page.waitForSelector('[class*="objective-stage-nodes"]', { timeout: 5000 })
  
  // Count objective stage nodes
  const stageNodes = await page.locator('[class*="status-node"][class*="clickable"]')
  const count = await stageNodes.count()
  console.log(`Found ${count} clickable stage nodes`)
  expect(count).toBeGreaterThan(0)
  
  // Click first objective stage node that is not completed
  const firstClickableNode = stageNodes.nth(Math.min(1, count - 1))
  await firstClickableNode.click()
  
  // Verify modal overlay appears
  const overlay = page.locator('.stage-tasks-overlay')
  await expect(overlay).toBeVisible({ timeout: 1000 })
  
  // Verify modal popover appears
  const popover = page.locator('.stage-tasks-popover')
  await expect(popover).toBeVisible()
  
  // Verify tasks list is not empty
  const tasks = page.locator('.stage-tasks-item')
  const taskCount = await tasks.count()
  console.log(`Modal shows ${taskCount} tasks`)
  expect(taskCount).toBeGreaterThan(0)
  
  // Verify close button exists
  const closeButton = page.locator('.stage-tasks-close')
  await expect(closeButton).toBeVisible()
  
  // Click close button
  await closeButton.click()
  
  // Verify modal disappears
  await expect(overlay).not.toBeVisible()
  
  console.log('✅ Stage tasks modal test passed')
})
