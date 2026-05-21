import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.PW_BASE_URL || 'https://liangjian.legalcoop.cn';
const USERNAME = process.env.PW_USERNAME || 'admin';
const PASSWORD = process.env.PW_PASSWORD || 'admin123';

const outDir = path.resolve(process.cwd(), 'artifacts', 'playwright');
fs.mkdirSync(outDir, { recursive: true });

async function main() {
  const browser = await chromium.launch({
    headless: false,
    slowMo: 120,
  });

  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  try {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('请输入用户名').fill(USERNAME);
    await page.getByPlaceholder('请输入密码').fill(PASSWORD);
    await page.getByRole('button', { name: '登 录' }).click();
    await page.waitForURL(/\/app\//, { timeout: 20000 });

    await page.goto('/app/cases/create', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: '新建案件' }).waitFor({ timeout: 20000 });
    await page.screenshot({ path: path.join(outDir, 'headed-smoke-case-create.png'), fullPage: true });

    await page.goto('/app/cases?view=all&scope=mine', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(outDir, 'headed-smoke-cases-mine.png'), fullPage: true });

    console.log(JSON.stringify({
      ok: true,
      base: BASE,
      screenshots: [
        path.join('artifacts', 'playwright', 'headed-smoke-case-create.png'),
        path.join('artifacts', 'playwright', 'headed-smoke-cases-mine.png'),
      ],
      timestamp: new Date().toISOString(),
    }, null, 2));
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, message: e?.message || String(e) }, null, 2));
  process.exit(1);
});
