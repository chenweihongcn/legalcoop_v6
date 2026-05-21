import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.PW_BASE_URL || 'https://liangjian.legalcoop.cn';
const USERNAME = process.env.PW_USERNAME || 'admin';
const PASSWORD = process.env.PW_PASSWORD || 'admin123';
const TENANT_SLUG = process.env.PW_TENANT_SLUG || 'liangjian';
const CASE_ID = process.env.PW_CASE_ID || 'CASE-4Q2BRXW7';

function ts() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function loginToken() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD, tenantSlug: TENANT_SLUG })
  });
  const data = await res.json().catch(() => ({}));
  const token = data?.accessToken || data?.data?.accessToken || '';
  const refreshToken = data?.refreshToken || data?.data?.refreshToken || '';
  if (!token) throw new Error(`login failed: ${res.status}`);
  return { token, refreshToken };
}

async function main() {
  const runId = ts();
  const outDir = path.resolve(process.cwd(), 'artifacts', 'playwright');
  fs.mkdirSync(outDir, { recursive: true });

  const { token, refreshToken } = await loginToken();

  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
  } catch {
    browser = await chromium.launch({ headless: true });
  }

  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1600, height: 980 } });
  const page = await context.newPage();

  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(({ accessToken, refresh }) => {
    localStorage.setItem('lc_token', accessToken);
    if (refresh) localStorage.setItem('lc_refresh_token', refresh);
    localStorage.setItem('lc_last_tenant', 'liangjian');
  }, { accessToken: token, refresh: refreshToken });

  await page.goto(`/app/cases/${CASE_ID}/detail?tab=workbench`, { waitUntil: 'networkidle' });
  await page.locator('#objective-stage-progress-bar').waitFor({ state: 'visible', timeout: 20000 });

  const fullPath = path.join(outDir, `case-detail-full-${CASE_ID}-${runId}.png`);
  const progressPath = path.join(outDir, `case-detail-progress-${CASE_ID}-${runId}.png`);

  await page.screenshot({ path: fullPath, fullPage: true });
  await page.locator('#objective-stage-progress-bar').screenshot({ path: progressPath });

  const title = await page.locator('.status-block-title').first().innerText().catch(() => '');
  const percent = await page.locator('.status-block-percent').first().innerText().catch(() => '');

  console.log(JSON.stringify({
    ok: true,
    base: BASE,
    caseId: CASE_ID,
    title,
    percent,
    fullScreenshot: path.join('artifacts', 'playwright', path.basename(fullPath)),
    progressScreenshot: path.join('artifacts', 'playwright', path.basename(progressPath))
  }, null, 2));

  await context.close();
  await browser.close();
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, message: err?.message || String(err) }, null, 2));
  process.exit(1);
});
