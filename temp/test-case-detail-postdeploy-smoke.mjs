import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const playwright = require('../legalcoop-web/node_modules/playwright')
const { chromium } = playwright

const BASE = 'https://test.legalcoop.cn'
const USERNAME = 'zhangchunxi'
const PASSWORD = 'Legalcoop123'
const TENANT_SLUG = 'test'
const OUTPUT_DIR = 'i:/LegalCoop_v6/temp/test-case-detail-postdeploy'

const CASES = [
  { key: 'execution', caseId: 'CASE-XFEQ8RV9', titleHint: '执行', desktopScreenshot: 'execution-desktop.png' },
  { key: 'terminated', caseId: 'CASE-L3NBE2V4', titleHint: '终本续管', desktopScreenshot: 'terminated-desktop.png' },
  { key: 'nonlit', caseId: 'CASE-MX3ACG3S', titleHint: '非诉', desktopScreenshot: 'nonlit-desktop.png' },
]

fs.mkdirSync(OUTPUT_DIR, { recursive: true })

async function login() {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USERNAME, identifier: USERNAME, password: PASSWORD, tenantSlug: TENANT_SLUG }),
  })
  const body = await response.json().catch(() => ({}))
  const accessToken = body?.accessToken || body?.data?.accessToken || body?.token || body?.data?.token || ''
  const refreshToken = body?.refreshToken || body?.data?.refreshToken || ''
  if (!accessToken) {
    throw new Error(`login failed: status=${response.status} body=${JSON.stringify(body).slice(0, 300)}`)
  }
  return { accessToken, refreshToken }
}

function wirePage(page, collector) {
  page.on('console', (msg) => {
    const type = msg.type()
    const text = msg.text()
    if (type === 'warning' || type === 'error' || /Vue warn|\[object Object\]/i.test(text)) {
      collector.consoleEvents.push({ type, text: text.slice(0, 400) })
    }
  })
  page.on('pageerror', (error) => {
    collector.pageErrors.push(String(error?.message || error).slice(0, 400))
  })
  page.on('response', (response) => {
    const status = response.status()
    if ([401, 403, 500].includes(status)) {
      collector.badResponses.push({ status, url: response.url() })
    }
  })
}

async function prepareContext(viewport, auth) {
  const context = await browser.newContext({
    baseURL: BASE,
    ignoreHTTPSErrors: true,
    viewport,
    deviceScaleFactor: 1,
  })
  await context.addInitScript(({ accessToken, refreshToken, tenantSlug }) => {
    localStorage.setItem('lc_token', accessToken)
    if (refreshToken) localStorage.setItem('lc_refresh_token', refreshToken)
    localStorage.setItem('lc_last_tenant', tenantSlug)
  }, {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    tenantSlug: TENANT_SLUG,
  })
  return context
}

async function openDetailPage(context, caseId) {
  const page = await context.newPage()
  const collector = { consoleEvents: [], pageErrors: [], badResponses: [] }
  wirePage(page, collector)
  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await page.goto(`/app/cases/${caseId}/detail?tab=workbench`, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
  await page.locator('.ia-card--case-head').waitFor({ state: 'visible', timeout: 20000 })
  await page.waitForTimeout(700)
  return { page, collector }
}

async function collectDesktopCase(context, spec) {
  const { page, collector } = await openDetailPage(context, spec.caseId)
  const detailUrl = `/app/cases/${spec.caseId}/detail?tab=workbench`

  const metrics = await page.evaluate(() => {
    const text = document.body.innerText || ''
    const title = document.querySelector('.ia-case-head__title')?.textContent?.trim() || ''
    const headingOrder = Array.from(document.querySelectorAll('h1, h2')).slice(0, 5).map((node) => (node.textContent || '').trim()).filter(Boolean)
    const head = document.querySelector('.ia-card--case-head')
    const headRect = head?.getBoundingClientRect()
    return {
      title,
      headingOrder,
      headHeight: headRect ? Math.round(headRect.height) : null,
      hasLightHeader: !!head,
      headerBadgeTexts: Array.from(document.querySelectorAll('.ia-case-head__badges .ia-badge')).map((node) => (node.textContent || '').trim()).filter(Boolean),
      quickActionTexts: Array.from(document.querySelectorAll('.ia-card--case-head .ia-action')).map((node) => (node.textContent || '').trim()).filter(Boolean),
      hasProgramBranch: text.includes('程序分支'),
      hasProgramProgress: text.includes('程序推进'),
      hasBaseInfo: text.includes('案件基础信息'),
      hasNonlitWorkspace: text.includes('非诉工作区'),
      hasTerminatedWorkspace: text.includes('终本续管'),
      hasWorkbenchToolbar: !!document.querySelector('.wb-toolbar-btn'),
      hasWorkbenchDashboard: !!document.querySelector('.wb-dashboard'),
      hasObjectObject: text.includes('[object Object]'),
      topButtonsText: Array.from(document.querySelectorAll('.ia-card--case-head .ia-action')).map((node) => (node.textContent || '').trim()),
    }
  })

  const clicks = []
  const clickLabels = spec.key === 'execution' ? ['程序分支', '财产线索', '标的与回款'] : ['程序分支']
  for (const label of clickLabels) {
    await page.goto(detailUrl, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
    await page.locator('.ia-card--case-head').waitFor({ state: 'visible', timeout: 20000 })
    await page.locator('.ia-card--case-head .ia-action', { hasText: label }).first().click()
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
    clicks.push({ label, url: page.url(), ok: label === '程序分支' ? page.url().includes('tab=proceedings') : label === '财产线索' ? page.url().includes('tab=property') : page.url().includes('tab=funds') })
  }

  const screenshotPath = path.join(OUTPUT_DIR, spec.desktopScreenshot)
  await page.goto(detailUrl, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
  await page.screenshot({ path: screenshotPath, fullPage: false })
  await page.close()

  return {
    ...spec,
    metrics,
    clicks,
    screenshotPath,
    consoleEvents: collector.consoleEvents,
    pageErrors: collector.pageErrors,
    badResponses: collector.badResponses,
  }
}

async function collectMobileExecution(auth) {
  const context = await browser.newContext({
    baseURL: BASE,
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  })
  await context.addInitScript(({ accessToken, refreshToken, tenantSlug }) => {
    localStorage.setItem('lc_token', accessToken)
    if (refreshToken) localStorage.setItem('lc_refresh_token', refreshToken)
    localStorage.setItem('lc_last_tenant', tenantSlug)
  }, {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    tenantSlug: TENANT_SLUG,
  })

  const { page, collector } = await openDetailPage(context, 'CASE-XFEQ8RV9')
  const metrics = await page.evaluate(() => {
    const factCards = Array.from(document.querySelectorAll('.ia-case-head__fact')).slice(0, 4).map((node) => {
      const rect = node.getBoundingClientRect()
      return { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width) }
    })
    const shell = document.querySelector('.cd-shell')
    const head = document.querySelector('.ia-card--case-head')
    return {
      innerWidth: window.innerWidth,
      shellDirection: shell ? getComputedStyle(shell).flexDirection : '',
      headHeight: head ? Math.round(head.getBoundingClientRect().height) : null,
      factCards,
      uniqueCardLefts: Array.from(new Set(factCards.map((item) => item.left))),
      quickActionTexts: Array.from(document.querySelectorAll('.ia-card--case-head .ia-action')).map((node) => (node.textContent || '').trim()).filter(Boolean),
      hasBaseInfo: (document.body.innerText || '').includes('案件基础信息'),
    }
  })
  const screenshotPath = path.join(OUTPUT_DIR, 'execution-mobile.png')
  await page.screenshot({ path: screenshotPath, fullPage: false })
  await page.close()
  await context.close()
  return {
    screenshotPath,
    metrics,
    consoleEvents: collector.consoleEvents,
    pageErrors: collector.pageErrors,
    badResponses: collector.badResponses,
  }
}

const auth = await login()
const browser = await chromium.launch({ headless: true })

try {
  const desktopContext = await prepareContext({ width: 1440, height: 1400 }, auth)
  const desktopResults = []
  for (const spec of CASES) {
    desktopResults.push(await collectDesktopCase(desktopContext, spec))
  }
  await desktopContext.close()

  const mobileExecution = await collectMobileExecution(auth)

  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    authUser: `${USERNAME}.${TENANT_SLUG}`,
    desktopResults,
    mobileExecution,
  }

  const reportPath = path.join(OUTPUT_DIR, 'report.json')
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8')
  console.log(JSON.stringify({ reportPath, ...report }, null, 2))
} finally {
  await browser.close()
}
