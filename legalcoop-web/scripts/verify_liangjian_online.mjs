import { chromium } from '@playwright/test'

const BASE = 'https://liangjian.legalcoop.cn'
const CASE_ID = 'CASE-DEMO-003'
const USERNAME = 'admin'
const PASSWORD = process.env.PROD_ADMIN_PASSWORD
if (!PASSWORD) { console.error('FATAL: 必须设置环境变量 PROD_ADMIN_PASSWORD'); process.exit(1); }

async function login() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  })
  const data = await res.json().catch(() => ({}))
  const token = data?.accessToken || data?.data?.accessToken || null
  return { status: res.status, data, token }
}

async function callApi(path, token) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  const data = await res.json().catch(() => ({}))
  return { path, status: res.status, data }
}

async function checkPages(token) {
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({ baseURL: BASE })
  const page = await context.newPage()

  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await page.evaluate((t) => {
    localStorage.setItem('lc_token', t)
  }, token)

  await page.goto(`/app/cases/${CASE_ID}`, { waitUntil: 'networkidle' })

  const tabs = ['线索/调查', '证据中心', '文件/卷宗']
  const pageResults = []

  for (const tab of tabs) {
    const tabBtn = page.locator('.tab-btn', { hasText: tab }).first()
    await tabBtn.click({ timeout: 10000 })
    await page.waitForTimeout(1500)

    const banner = page.locator('.error-banner, .el-alert__content, .alert, [class*="error"]')
    const texts = await banner.allInnerTexts().catch(() => [])
    const merged = texts.join(' | ')
    const has500 = /status code 500|\b500\b/i.test(merged)

    pageResults.push({ tab, has500, bannerText: merged || '' })
  }

  await browser.close()
  return pageResults
}

async function main() {
  const result = {
    base: BASE,
    caseId: CASE_ID,
    login: null,
    apis: [],
    pages: [],
    timestamp: new Date().toISOString(),
  }

  const lg = await login()
  result.login = { status: lg.status, ok: !!lg.token }

  if (!lg.token) {
    result.error = 'login failed, cannot continue api/page verification'
    console.log(JSON.stringify(result, null, 2))
    process.exit(1)
  }

  const apiPaths = [
    `/api/tenant/cases/${CASE_ID}/clues`,
    `/api/tenant/cases/${CASE_ID}/tracks`,
    `/api/tenant/cases/${CASE_ID}/evidences`,
    `/api/tenant/cases/${CASE_ID}/documents`,
  ]

  for (const path of apiPaths) {
    const r = await callApi(path, lg.token)
    result.apis.push({
      path: r.path,
      status: r.status,
      ok: r.status === 200,
      code: r.data?.code || null,
      message: r.data?.message || null,
    })
  }

  result.pages = await checkPages(lg.token)

  const allApiOk = result.apis.every((x) => x.ok)
  const anyPage500 = result.pages.some((x) => x.has500)
  result.summary = {
    allApiOk,
    anyPage500,
    verdict: allApiOk && !anyPage500 ? 'PASS' : 'FAIL',
  }

  console.log(JSON.stringify(result, null, 2))
  process.exit(result.summary.verdict === 'PASS' ? 0 : 2)
}

main().catch((e) => {
  console.error(JSON.stringify({ fatal: true, message: e?.message || String(e) }, null, 2))
  process.exit(9)
})
