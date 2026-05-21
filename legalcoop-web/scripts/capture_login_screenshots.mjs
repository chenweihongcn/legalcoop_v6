import { chromium } from 'playwright';
import fs from 'fs/promises';
import path from 'path';

const outDir = path.resolve('artifacts', 'screenshots', 'login');

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function shotPage(page, url, tabText, fileName) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1500);

  if (tabText) {
    const tab = page.getByRole('button', { name: tabText });
    if (await tab.count()) {
      await tab.first().click();
      await page.waitForTimeout(800);
      const mobileInput = page.locator('input[placeholder*="手机号"]');
      if (await mobileInput.count()) {
        await mobileInput.first().waitFor({ state: 'visible', timeout: 5000 });
      }
    }
  }

  await page.setViewportSize({ width: 1440, height: 920 });
  await page.screenshot({ path: path.join(outDir, fileName), fullPage: true });
}

async function main() {
  await ensureDir(outDir);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 920 } });
  const page = await context.newPage();

  await shotPage(page, 'https://legalcoop.cn/platform/login', '手机验证码', 'platform-login-mobile.png');
  await shotPage(page, 'https://legalcoop.cn/t/liangjian/login', '手机验证码', 'tenant-login-mobile.png');

  await browser.close();

  console.log('screenshots saved to', outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
