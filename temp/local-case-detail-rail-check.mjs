import playwright from '../legalcoop-web/node_modules/playwright/index.js'

const { chromium } = playwright
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 1 })

await page.goto('http://127.0.0.1:5173/login', { waitUntil: 'domcontentloaded' })
await page.evaluate(() => {
  localStorage.setItem('lc_token', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJVLVQtUVlDTFhCLTAwMSIsInVzZXJfaWQiOiJVLVQtUVlDTFhCLTAwMSIsInRlbmFudF9pZCI6IlQtUVlDTFhCIiwidGVuYW50X3NsdWciOiJ0ZXN0Iiwicm9sZV9jb2RlIjoiVEVBTV9BRE1JTiIsImRpc3BsYXlfbmFtZSI6IueuoeeQhuWRmCIsInRlbmFudF9uYW1lIjoidGVzdCIsImVudHJ5X3R5cGUiOiJURU5BTlQiLCJsb2dpbl90eXBlIjoiUEFTU1dPUkQiLCJtdXN0X3Jlc2V0X3Bhc3N3b3JkIjpmYWxzZSwiaWF0IjoxNzc5NDM3ODQ1LCJleHAiOjE3Nzk1MjQyNDV9.tvNBnAzmbGp31j9vt3wYjZGwFmOWu4Gj2IXZdw28SnU')
  localStorage.setItem('lc_refresh_token', 'RT-T8X2BRJ26CGFS86UCUVHW7MDW6RZZ7AS')
  localStorage.setItem('lc_last_tenant', 'test')
})
await page.goto('http://127.0.0.1:5173/app/cases/CASE-XFEQ8RV9/detail?tab=workbench', { waitUntil: 'domcontentloaded' })
await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
await page.locator('.cd-rail').waitFor({ state: 'visible', timeout: 20000 })
await page.screenshot({ path: 'i:/LegalCoop_v6/temp/rail-check-local.png', fullPage: false })

const result = await page.evaluate(() => {
  const shell = document.querySelector('.cd-shell')
  const rail = document.querySelector('.cd-rail')
  const stage = document.querySelector('.cd-stage')
  const content = document.querySelector('.cd-stage-content')
  const firstItem = document.querySelector('.cd-rail-item')
  const railStyle = rail ? getComputedStyle(rail) : null
  const itemStyle = firstItem ? getComputedStyle(firstItem) : null
  const shellRect = shell?.getBoundingClientRect()
  const railRect = rail?.getBoundingClientRect()
  const stageRect = stage?.getBoundingClientRect()
  const contentRect = content?.getBoundingClientRect()
  return {
    innerWidth: window.innerWidth,
    shellDirection: shell ? getComputedStyle(shell).flexDirection : '',
    shellWidth: shellRect ? Math.round(shellRect.width) : null,
    railWidth: railRect ? Math.round(railRect.width) : null,
    stageWidth: stageRect ? Math.round(stageRect.width) : null,
    contentWidth: contentRect ? Math.round(contentRect.width) : null,
    railBackground: railStyle?.backgroundColor || '',
    railBorderRightColor: railStyle?.borderRightColor || '',
    railPaddingRight: railStyle?.paddingRight || '',
    itemHeight: itemStyle?.height || '',
    itemFontSize: itemStyle?.fontSize || '',
    itemPaddingLeft: itemStyle?.paddingLeft || '',
    activeLabel: document.querySelector('.cd-rail-item--active .cd-rail-item-label')?.textContent?.trim() || '',
  }
})

console.log(JSON.stringify(result, null, 2))
await browser.close()
