import { test, expect, type Locator, type Page } from '@playwright/test'
import { login, OPERATOR_TOKEN } from './helpers/auth'

async function openCreatePageWithClaimSection(page: Page) {
  await login(page, OPERATOR_TOKEN)
  await page.goto('/app/cases/create')

  const typeChips = page.locator('.subtype-chip')
  await expect(typeChips.first()).toBeVisible({ timeout: 15_000 })

  const total = await typeChips.count()
  for (let i = 0; i < total; i++) {
    await typeChips.nth(i).click()
    const addInterestBtn = page.getByRole('button', { name: '+ 一般利息' })
    if (await addInterestBtn.count() > 0) {
      await expect(addInterestBtn).toBeVisible({ timeout: 5_000 })
      return
    }
  }

  throw new Error('未找到包含执行标的区的案件类型，无法执行加倍利息联动验收')
}

function findGeneralInterestCard(page: Page): Locator {
  return page.locator('.claim-card').filter({ has: page.locator('.claim-card-mode-tag.rate', { hasText: '一般利息' }) }).first()
}

function findDoubledInterestCard(page: Page): Locator {
  return page.locator('.claim-card').filter({ hasText: '加倍部分债务利息' }).first()
}

test.describe('加倍部分债务利息联动验收', () => {
  test('新增一般利息时自动生成加倍部分债务利息', async ({ page }) => {
    await openCreatePageWithClaimSection(page)

    await page.getByRole('button', { name: '+ 一般利息' }).click()

    const generalCard = findGeneralInterestCard(page)
    const doubledCard = findDoubledInterestCard(page)

    await expect(generalCard).toBeVisible({ timeout: 5_000 })
    await expect(doubledCard).toBeVisible({ timeout: 5_000 })

    const readonlyInputs = doubledCard.locator('input[readonly]')
    await expect(readonlyInputs.first()).toHaveValue('0.017500')
    await expect(readonlyInputs.nth(1)).toBeVisible()
  })

  test('将一般利息改类后自动移除对应加倍利息', async ({ page }) => {
    await openCreatePageWithClaimSection(page)

    await page.getByRole('button', { name: '+ 一般利息' }).click()

    const generalCard = findGeneralInterestCard(page)
    await expect(generalCard).toBeVisible({ timeout: 5_000 })

    const categorySelect = generalCard.locator('select.field-input').first()
    await categorySelect.selectOption('OTHER_MONEY')

    await expect(page.locator('.claim-card', { hasText: '加倍部分债务利息' })).toHaveCount(0)
  })

  test('删除一般利息时自动移除对应加倍利息，且保留本金项', async ({ page }) => {
    await openCreatePageWithClaimSection(page)

    await page.getByRole('button', { name: '+ 一般利息' }).click()

    const generalCard = findGeneralInterestCard(page)
    await expect(generalCard).toBeVisible({ timeout: 5_000 })

    await generalCard.locator('button.btn-x').click()

    await expect(page.locator('.claim-card', { hasText: '加倍部分债务利息' })).toHaveCount(0)
    await expect(page.locator('.claim-card').filter({ has: page.locator('.claim-card-mode-tag', { hasText: '债权本金' }) })).toHaveCount(1)
  })
})
