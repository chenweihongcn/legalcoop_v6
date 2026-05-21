import { test, expect, type Page } from '@playwright/test'

type LoopIssue = {
  stage: string
  detail: string
}

const BASE = process.env.E2E_BASE_URL || 'https://liangjian.legalcoop.cn'
const USERNAME = process.env.E2E_USERNAME || ''
const PASSWORD = process.env.E2E_PASSWORD || ''
const STRICT = process.env.E2E_STRICT === '1'

async function clickByText(page: Page, text: string) {
  const loc = page.locator(`button:has-text("${text}"), a:has-text("${text}"), [role="tab"]:has-text("${text}")`).first()
  if (!await loc.count()) return false
  await loc.click()
  return true
}

async function fillVisibleInputs(page: Page, prefix: string) {
  const inputs = page.locator('input:visible')
  const n = await inputs.count()
  for (let i = 0; i < n; i++) {
    const input = inputs.nth(i)
    if (await input.isDisabled()) continue
    const val = await input.inputValue()
    if (val) continue
    const type = ((await input.getAttribute('type')) || 'text').toLowerCase()

    if (type === 'hidden' || type === 'checkbox' || type === 'radio' || type === 'file') continue

    if (type === 'number') await input.fill('1000')
    else if (type === 'date') await input.fill('2026-04-20')
    else if (type === 'datetime-local') await input.fill('2026-04-20T10:30')
    else if (type === 'tel') await input.fill('13800138000')
    else await input.fill(`${prefix}测试内容`)
  }

  const textareas = page.locator('textarea:visible')
  const t = await textareas.count()
  for (let i = 0; i < t; i++) {
    const ta = textareas.nth(i)
    if (await ta.isDisabled()) continue
    if (await ta.inputValue()) continue
    await ta.fill(`${prefix}自动化说明`) 
  }

  const selects = page.locator('select:visible')
  const s = await selects.count()
  for (let i = 0; i < s; i++) {
    const sel = selects.nth(i)
    if (await sel.isDisabled()) continue
    const optionCount = await sel.locator('option').count()
    if (optionCount > 1) {
      await sel.selectOption({ index: 1 })
    }
  }
}

async function collectBlockingErrors(page: Page, stage: string, issues: LoopIssue[]) {
  const body = await page.locator('body').innerText()
  const patterns = [
    /数据库结构缺失/g,
    /CONFIG_ERROR/g,
    /服务端异常/g,
    /请求参数不合法/g,
    /当前状态不允许流转到目标状态/g,
    /失败，请重试/g,
  ]
  for (const p of patterns) {
    const hit = body.match(p)
    if (hit?.length) {
      issues.push({ stage, detail: `${p.source}: ${hit[0]}` })
    }
  }
}

async function login(page: Page) {
  await page.goto(`${BASE}/login`)
  await page.getByPlaceholder('请输入用户名').fill(USERNAME)
  await page.getByPlaceholder('请输入密码').fill(PASSWORD)
  await page.getByRole('button', { name: '登 录' }).click()
  await expect(page).toHaveURL(/\/app\//)
}

test.describe('案件执行业务闭环（有头）', () => {
  test('全标签全内容提交并推进到结案路径', async ({ page }, testInfo) => {
    test.skip(!USERNAME || !PASSWORD, '缺少 E2E_USERNAME / E2E_PASSWORD 环境变量')

    const issues: LoopIssue[] = []
    const checkedTabs: string[] = []

    await login(page)

    // 1) 新建案件
    await page.goto(`${BASE}/app/cases/create`)
    await clickByText(page, '全流程代理')
    await page.waitForTimeout(400)
    await clickByText(page, '首次执行中')
    await page.waitForTimeout(600)

    // 三个章节表单尽量全填
    await fillVisibleInputs(page, '新建案件')
    await clickByText(page, '下一步')
    await page.waitForTimeout(300)
    await fillVisibleInputs(page, '相对方')
    await clickByText(page, '下一步')
    await page.waitForTimeout(400)
    await fillVisibleInputs(page, '案件基本信息')

    // 律师选择（自定义选择器）
    const chooseLawyer = page.locator('text=请选择律师').first()
    if (await chooseLawyer.count()) {
      await chooseLawyer.click()
      await page.waitForTimeout(200)
      const option = page.locator('[role="option"], .dropdown-item, .el-select-dropdown__item, .n-base-select-option').first()
      if (await option.count()) await option.click()
      else {
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
      }
    }

    await clickByText(page, '完成填报，进行预览确认')
    await page.waitForTimeout(800)
    await clickByText(page, '正式创建案件')
    await page.waitForTimeout(1800)

    const caseUrl = page.url()
    const caseIdMatch = caseUrl.match(/CASE-[A-Z0-9]+/)
    const caseId = caseIdMatch?.[0] || ''
    expect(caseId).toBeTruthy()

    // 2) 全标签巡检 + 尝试新增提交
    const tabs = ['程序分支', '调查分支', '协作/对接', '证据中心', '资金流水', '归档/复盘']

    for (const tab of tabs) {
      const entered = await clickByText(page, tab)
      if (!entered) {
        issues.push({ stage: tab, detail: '标签未找到' })
        continue
      }
      checkedTabs.push(tab)
      await page.waitForTimeout(500)

      await collectBlockingErrors(page, `${tab}-加载`, issues)

      const addBtn = page.locator('button:has-text("新增"), button:has-text("添加"), button:has-text("新建"), button:has-text("上传"), button:has-text("录入")').first()
      if (await addBtn.count()) {
        await addBtn.click()
        await page.waitForTimeout(300)
        await fillVisibleInputs(page, tab)

        const submitBtn = page.locator('button:has-text("保存"), button:has-text("提交"), button:has-text("确认"), button:has-text("创建")').first()
        if (await submitBtn.count()) {
          await submitBtn.click()
          await page.waitForTimeout(700)
        }

        await collectBlockingErrors(page, `${tab}-提交`, issues)

        const closeBtn = page.locator('button:has-text("取消"), button:has-text("关闭"), button:has-text("×")').first()
        if (await closeBtn.count()) {
          await closeBtn.click()
          await page.waitForTimeout(200)
        }
      }
    }

    // 3) 状态流转 + 结案尝试
    await clickByText(page, '状态流转')
    await page.waitForTimeout(300)
    const transitionTarget = page.locator('.cd-modal:visible button:has-text("办结待归档")').first()
    if (await transitionTarget.count()) {
      await transitionTarget.click()
      const reason = page.locator('.cd-modal:visible textarea:visible').first()
      if (await reason.count()) await reason.fill('自动化测试流转到办结待归档')
      await clickByText(page, '确认流转')
      await page.waitForTimeout(700)
    }
    await collectBlockingErrors(page, '状态流转', issues)

    const closeCaseBtn = page.locator('button:has-text("结案")').first()
    if (await closeCaseBtn.count()) {
      await closeCaseBtn.click()
      await page.waitForTimeout(300)
      const ta = page.locator('.cd-modal:visible textarea:visible')
      if (await ta.count() > 0) await ta.nth(0).fill('自动化闭环测试结案原因')
      if (await ta.count() > 1) await ta.nth(1).fill('自动化闭环测试结案备注')
      const confirmClose = page.locator('.cd-modal:visible button:has-text("确认结案"), .cd-modal:visible button:has-text("确认")').first()
      if (await confirmClose.count()) {
        await confirmClose.click()
        await page.waitForTimeout(900)
      }
    }
    await collectBlockingErrors(page, '结案', issues)

    const report = {
      baseUrl: BASE,
      caseId,
      checkedTabs,
      issues,
      finalUrl: page.url(),
      strict: STRICT,
      timestamp: new Date().toISOString(),
    }

    await testInfo.attach('closure-loop-report', {
      body: JSON.stringify(report, null, 2),
      contentType: 'application/json',
    })

    await page.screenshot({ path: `artifacts/playwright/closure-loop-${Date.now()}.png`, fullPage: true })

    if (STRICT) {
      expect(issues, `发现阻断项: ${JSON.stringify(issues)}`).toEqual([])
    }
  })
})
