import playwright from '../../legalcoop-web/node_modules/playwright/index.js'

const { chromium } = playwright

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJVLVQtUVlDTFhCLTAwMSIsInVzZXJfaWQiOiJVLVQtUVlDTFhCLTAwMSIsInRlbmFudF9pZCI6IlQtUVlDTFhCIiwidGVuYW50X3NsdWciOiJ0ZXN0Iiwicm9sZV9jb2RlIjoiVEVBTV9BRE1JTiIsImRpc3BsYXlfbmFtZSI6IueuoeeQhuWRmCIsInRlbmFudF9uYW1lIjoidGVzdCIsImVudHJ5X3R5cGUiOiJURU5BTlQiLCJsb2dpbl90eXBlIjoiUEFTU1dPUkQiLCJtdXN0X3Jlc2V0X3Bhc3N3b3JkIjpmYWxzZSwiaWF0IjoxNzc5NDM3ODQ1LCJleHAiOjE3Nzk1MjQyNDV9.tvNBnAzmbGp31j9vt3wYjZGwFmOWu4Gj2IXZdw28SnU'
const refreshToken = 'RT-T8X2BRJ26CGFS86UCUVHW7MDW6RZZ7AS'
const detailUrl = 'http://127.0.0.1:5173/app/cases/CASE-XFEQ8RV9/detail?tab=workbench'
const screenshotPath = 'i:/LegalCoop_v6/temp/case-detail-smoke/execution-mobile-headless.png'

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
const consoleEvents = []
const pageErrors = []
const badResponses = []
page.on('console', msg => {
  const type = msg.type()
  const text = msg.text()
  if (type === 'warning' || type === 'error' || /Vue warn|\[object Object\]/i.test(text)) {
    consoleEvents.push({ type, text: text.slice(0, 300) })
  }
})
page.on('pageerror', err => pageErrors.push(String(err?.message || err).slice(0, 300)))
page.on('response', response => {
  const status = response.status()
  const url = response.url()
  if ([401, 403, 500].includes(status) && /127\.0\.0\.1:5173|test\.legalcoop\.cn/.test(url)) {
    badResponses.push({ status, url })
  }
})

await page.goto('http://127.0.0.1:5173/login', { waitUntil: 'domcontentloaded' })
await page.evaluate(({ token, refreshToken }) => {
  localStorage.setItem('lc_token', token)
  localStorage.setItem('lc_refresh_token', refreshToken)
  localStorage.setItem('lc_last_tenant', 'test')
}, { token, refreshToken })
await page.goto(detailUrl, { waitUntil: 'domcontentloaded' })
await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
await page.waitForTimeout(1000)
await page.screenshot({ path: screenshotPath, fullPage: false })

const result = await page.evaluate(() => {
  const factCards = Array.from(document.querySelectorAll('.ia-case-head__fact')).slice(0, 4).map(el => {
    const rect = el.getBoundingClientRect()
    return { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width) }
  })
  const actionButtons = Array.from(document.querySelectorAll('.ia-card--case-head .ia-action')).map(el => {
    const rect = el.getBoundingClientRect()
    return { text: (el.textContent || '').trim(), left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width) }
  })
  const uniqueCardLefts = Array.from(new Set(factCards.map(item => item.left)))
  const shell = document.querySelector('.cd-shell')
  const rail = document.querySelector('.cd-rail')
  const stage = document.querySelector('.cd-stage')
  const head = document.querySelector('.ia-card--case-head')
  return {
    innerWidth: window.innerWidth,
    shellDirection: shell ? getComputedStyle(shell).flexDirection : '',
    railWidth: rail ? Math.round(rail.getBoundingClientRect().width) : null,
    stageTop: stage ? Math.round(stage.getBoundingClientRect().top) : null,
    headHeight: head ? Math.round(head.getBoundingClientRect().height) : null,
    factCards,
    uniqueCardLefts,
    actionButtons,
    hasBaseInfo: (document.body.innerText || '').includes('案件基础信息'),
  }
})

console.log(JSON.stringify({ screenshotPath, result, consoleEvents, pageErrors, badResponses }, null, 2))
await browser.close()
