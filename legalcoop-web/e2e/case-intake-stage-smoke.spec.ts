import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

test('smoke: 全流程建档起始阶段驱动表单', async ({ page }) => {
  const screenshotDir = path.resolve(process.cwd(), 'artifacts', 'playwright')
  fs.mkdirSync(screenshotDir, { recursive: true })

  await page.goto('/t/demo-law-firm/login')
  await page.getByPlaceholder('请输入用户名').fill('zhao')
  await page.getByPlaceholder('请输入密码').fill('demo123')
  await page.getByRole('button', { name: '登 录' }).click()
  await expect(page).toHaveURL(/\/app\//)

  await page.goto('/app/cases/create')
  await expect(page.getByRole('heading', { name: '新建案件' })).toBeVisible()

  await page.getByRole('button', { name: '全流程案件' }).click()
  await page.locator('.cat-chip').first().click()
  await page.locator('.subtype-chip').first().click()

  const stageSelect = page
    .locator('.field-group')
    .filter({ has: page.getByText('起始阶段') })
    .locator('select')
    .first()
  await expect(stageSelect).toBeVisible()
  await expect.poll(async () => await stageSelect.locator('option').count()).toBeGreaterThan(0)

  const stageValues = await stageSelect.locator('option').evaluateAll((nodes) =>
    nodes.map((n) => (n as HTMLOptionElement).value)
  )
  expect(stageValues.length).toBe(8)
  const expectedStageCodes = [
    'CONSULTATION_ASSESSMENT',
    'PRE_LITIGATION',
    'IN_LITIGATION_ARBITRATION',
    'EFFECTIVE_INSTRUMENT',
    'BEFORE_ENFORCEMENT_FILING',
    'IN_ENFORCEMENT',
    'POST_TERMINATION',
    'RESUME_ENFORCEMENT',
  ]
  for (const code of expectedStageCodes) {
    expect(stageValues.includes(code)).toBeTruthy()
  }

  await expect(page.locator('.stage-desc')).toBeVisible()
  await page.screenshot({ path: path.join(screenshotDir, 'intake-stage-01-default.png'), fullPage: true })

  await stageSelect.selectOption('CONSULTATION_ASSESSMENT')
  await expect(page.locator('.stage-desc')).toBeVisible()
  await expect(page.getByRole('heading', { name: '📜 执行依据' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '💰 执行标的' })).toHaveCount(0)

  await stageSelect.selectOption('IN_LITIGATION_ARBITRATION')
  await expect(page.getByRole('heading', { name: '📜 执行依据' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '💰 执行标的' })).toBeVisible()

  await page.screenshot({ path: path.join(screenshotDir, 'intake-stage-02-switch.png'), fullPage: true })
})
