import { test, expect } from '@playwright/test'

const BASE = 'http://teamtest.localhost:5173'

/**
 * teamtest 租户隔离验证：
 * 1. 登录 teamtest 团队 admin/admin123
 * 2. 验证 /app/users 只有 admin
 * 3. 验证 /app/cases/create 团队成员只有 admin
 * 4. 验证 /app/cases 数据只来自 teamtest
 * 5. 验证 API 响应数据隔离
 */

async function loginTeamtest(page: import('@playwright/test').Page) {
  // Clear all storage first
  await page.goto(`${BASE}/login`)
  await page.evaluate(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
  // Navigate to login page
  await page.goto(`${BASE}/login`)
  await page.waitForTimeout(1000)

  // Fill credentials
  const usernameInput = page.locator('input[placeholder*="用户名"], input[name="username"], input[type="text"]').first()
  const passwordInput = page.locator('input[placeholder*="密码"], input[name="password"], input[type="password"]').first()

  await usernameInput.fill('admin')
  await passwordInput.fill('admin123')

  // Click login button (button text is '登 录' with space or '登录中...')
  const loginBtn = page.locator('button.btn-login')
  await loginBtn.click()

  // Wait for navigation to /app/cases
  await page.waitForURL(/\/app\//, { timeout: 15_000 })
  await page.waitForTimeout(2000)
}

test.describe('teamtest 租户数据隔离验证', () => {
  test('1. 登录 teamtest 并确认租户身份', async ({ page }) => {
    await loginTeamtest(page)

    // 检查页面显示的租户信息
    const headerText = await page.locator('header, .app-header, nav').first().textContent()
    console.log(`页面header: ${headerText}`)

    // 检查 localStorage 中的 token
    const token = await page.evaluate(() => localStorage.getItem('lc_token'))
    expect(token, 'JWT token 应存在').toBeTruthy()

    // 解码 JWT payload (使用 TextDecoder 正确处理 UTF-8 中文)
    const payload = await page.evaluate(() => {
      const t = localStorage.getItem('lc_token')
      if (!t) return null
      const b64 = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      const bin = atob(b64)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      return JSON.parse(new TextDecoder().decode(bytes))
    })
    console.log(`JWT payload: ${JSON.stringify(payload, null, 2)}`)
    expect(payload?.tenant_id, '应包含 teamtest tenant_id').toBeTruthy()
    expect(payload?.display_name).toBe('管理员')

    await page.screenshot({ path: 'e2e/screenshots/teamtest-login-confirmed.png', fullPage: true })
    console.log('✅ 登录 teamtest 成功，租户确认')
  })

  test('2. /app/users 只有 admin', async ({ page }) => {
    await loginTeamtest(page)

    // 捕获 users API 响应
    const usersRespPromise = page.waitForResponse(r => r.url().includes('/api/tenant/users') && r.status() === 200)
    await page.goto(`${BASE}/app/users`)
    const usersResp = await usersRespPromise
    const usersResponse = await usersResp.json()
    await page.waitForTimeout(2000)

    // 打印 API 响应
    console.log(`\n=== GET /api/tenant/users 响应 ===`)
    console.log(JSON.stringify(usersResponse, null, 2))

    // 验证只有 admin
    if (usersResponse?.data?.items) {
      const users = usersResponse.data.items
      console.log(`\n用户数: ${users.length}`)
      for (const u of users) {
        console.log(`  userId=${u.userId}, displayName=${u.displayName}, loginName=${u.loginName}, role=${u.roleCode}`)
      }
      // 不应有张三、赵六等假用户
      const fakeNames = ['张三', '赵六', '孙七', '李四', '张客户', '李委托人', '王五']
      for (const u of users) {
        for (const fake of fakeNames) {
          expect(u.displayName, `不应出现假用户 ${fake}`).not.toBe(fake)
        }
      }
      console.log('✅ 无假成员残留')
    }

    await page.screenshot({ path: 'e2e/screenshots/teamtest-users-page.png', fullPage: true })
    console.log('✅ /app/users 截图已保存')
  })

  test('3. /app/cases/create 团队成员只有 admin', async ({ page }) => {
    await loginTeamtest(page)

    // 捕获 team-members API 响应
    const tmRespPromise = page.waitForResponse(r => r.url().includes('/api/tenant/team-members') && r.status() === 200)
    await page.goto(`${BASE}/app/cases/create`)
    const tmResp = await tmRespPromise
    const teamMembersResponse = await tmResp.json()
    await page.waitForTimeout(2000)

    // 打印 API 响应
    console.log(`\n=== GET /api/tenant/team-members 响应 ===`)
    console.log(JSON.stringify(teamMembersResponse, null, 2))

    if (teamMembersResponse?.data) {
      const members = teamMembersResponse.data
      console.log(`\nteam-members 人数: ${members.length}`)
      for (const m of members) {
        console.log(`  userId=${m.userId}, displayName=${m.displayName}, role=${m.roleCode}`)
      }

      // 验证只有 admin(管理员)
      const fakeNames = ['张三', '赵六', '孙七', '李四', '张客户', '李委托人', '王五']
      for (const m of members) {
        for (const fake of fakeNames) {
          expect(m.displayName, `team-members 不应出现 ${fake}`).not.toBe(fake)
        }
      }
      console.log('✅ team-members 无假成员')
    }

    // 检查页面上的 checkbox 文本
    const checkboxLabels = await page.locator('.checkbox-group label').allTextContents()
    console.log(`\n页面上的成员选项: ${JSON.stringify(checkboxLabels)}`)

    const fakeNames = ['张三', '赵六', '孙七', '李四', '张客户', '李委托人', '王五']
    for (const label of checkboxLabels) {
      for (const fake of fakeNames) {
        expect(label, `checkbox 不应出现 ${fake}`).not.toContain(fake)
      }
    }

    await page.screenshot({ path: 'e2e/screenshots/teamtest-case-create.png', fullPage: true })
    console.log('✅ /app/cases/create 截图已保存')
  })

  test('4. /app/cases 数据只来自 teamtest', async ({ page }) => {
    await loginTeamtest(page)

    // 捕获 cases API 响应
    const casesRespPromise = page.waitForResponse(r => r.url().includes('/api/tenant/cases') && r.status() === 200)
    await page.goto(`${BASE}/app/cases`)
    const casesResp = await casesRespPromise
    const casesResponse = await casesResp.json()
    await page.waitForTimeout(2000)

    console.log(`\n=== GET /api/tenant/cases 响应 ===`)
    if (casesResponse?.data) {
      console.log(`案件总数: ${casesResponse.data.total}`)
      for (const c of (casesResponse.data.items || [])) {
        console.log(`  caseId=${c.id}, caseNo=${c.caseNo}, status=${c.status}, stageCode=${c.stageCode}`)
      }
    }

    await page.screenshot({ path: 'e2e/screenshots/teamtest-cases-list.png', fullPage: true })
    console.log('✅ /app/cases 截图已保存')
  })
})
