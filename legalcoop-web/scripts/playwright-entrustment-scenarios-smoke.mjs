import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.PW_BASE_URL || 'https://liangjian.legalcoop.cn';
const USERNAME = process.env.PW_USERNAME || 'admin';
const PASSWORD = process.env.PW_PASSWORD || 'admin123';
const TENANT_SLUG = process.env.PW_TENANT_SLUG || 'liangjian';

function assert(condition, message, extra) {
  if (condition) return;
  if (extra !== undefined) throw new Error(`${message}: ${JSON.stringify(extra)}`);
  throw new Error(message);
}

async function withTimeout(promise, ms, label) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function loginToken() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD, tenantSlug: TENANT_SLUG }),
    signal: controller.signal,
  });
  clearTimeout(timeout);
  const data = await res.json().catch(() => ({}));
  const accessToken = data?.accessToken || data?.data?.accessToken || '';
  const refreshToken = data?.refreshToken || data?.data?.refreshToken || '';
  if (!accessToken) {
    throw new Error(`login failed: ${res.status}`);
  }
  return { accessToken, refreshToken };
}

async function clickScenario(page, title) {
  const btn = page.locator('.wz-scenario-item').filter({ hasText: title }).first();
  await btn.waitFor({ state: 'visible', timeout: 15000 });
  await btn.click({ timeout: 10000, noWaitAfter: true });
}

async function activeScenarioTitle(page) {
  return page.locator('.wz-scenario-item--active .wz-scenario-item__title').first().innerText();
}

async function fillClientRequired(page) {
  const nameInput = page.locator('input[placeholder="请输入委托人姓名"], input[placeholder="请输入委托人名称"]').first();
  await nameInput.fill('场景验收-委托人A');
  const idInput = page.locator('input[placeholder="请输入公民身份号码"], input[placeholder="18位统一社会信用代码"]').first();
  await idInput.fill('110101199001011234');
}

async function ensureSingleClientRow(page) {
  const list = page.locator('.party-card-list__item');
  let count = await list.count();
  while (count > 1) {
    const removeBtn = page.locator('.cpc-remove-link, .party-card-list__remove').first();
    await removeBtn.click();
    await page.waitForTimeout(200);
    count = await list.count();
  }
}

async function main() {
  console.log('[entrustment-smoke] start');
  const outDir = path.resolve(process.cwd(), 'artifacts', 'playwright');
  fs.mkdirSync(outDir, { recursive: true });

  console.log('[entrustment-smoke] login api');
  const { accessToken, refreshToken } = await loginToken();

  let browser;
  try {
    console.log('[entrustment-smoke] launch edge');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
  } catch {
    console.log('[entrustment-smoke] fallback launch chromium');
    browser = await chromium.launch({ headless: true });
  }

  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1600, height: 960 } });
  const page = await context.newPage();

  const checks = {
    scenario1: false,
    scenario2: false,
    scenario3: false,
    scenario4ClientsBatch: false,
    scenario4RespondentsBatch: false,
  };

  try {
    page.setDefaultTimeout(20000);
    console.log('[entrustment-smoke] open login');
    await page.goto('/login', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.evaluate(({ token, refresh, tenantSlug }) => {
      localStorage.setItem('lc_token', token);
      if (refresh) localStorage.setItem('lc_refresh_token', refresh);
      localStorage.setItem('lc_last_tenant', tenantSlug);
    }, { token: accessToken, refresh: refreshToken, tenantSlug: TENANT_SLUG });

    console.log('[entrustment-smoke] open create page');
    await page.goto('/app/cases/create', { waitUntil: 'networkidle', timeout: 40000 });
    await page.locator('.wizard-stepper').first().waitFor({ state: 'visible', timeout: 20000 });

    console.log('[entrustment-smoke] scenario 1');
    console.log('[entrustment-smoke] scenario 1 click');
    await clickScenario(page, '委托人 = 当事人');
    console.log('[entrustment-smoke] scenario 1 active title');
    const s1 = await activeScenarioTitle(page);
    console.log('[entrustment-smoke] scenario 1 role note');
    const roleNote = await page.locator('.wz-role-note').innerText();
    checks.scenario1 = s1.includes('委托人 = 当事人') && roleNote.includes('自动同步委托人');

    console.log('[entrustment-smoke] scenario 2');
    await clickScenario(page, '当事人→单层委托人对接');
    const s2 = await activeScenarioTitle(page);
    checks.scenario2 = s2.includes('当事人→单层委托人对接');

    console.log('[entrustment-smoke] scenario 3');
    await clickScenario(page, '多层转委托，仅对接最终委托人');
    await page.locator('.wz-reentrust-box textarea').fill('甲委托乙，乙再委托丙，仅与丙指定联系人对接。');

    const clientsBeforeS3 = await page.locator('.party-card-list__item').count();
    await page.getByRole('button', { name: /新增委托人/ }).click();
    await page.waitForTimeout(300);
    const clientsAfterS3 = await page.locator('.party-card-list__item').count();

    const contactNameInputs = page.locator('input[placeholder="请输入联系人姓名"]');
    await contactNameInputs.first().fill('最终联系人');
    const secondDisabled = await contactNameInputs.nth(1).isDisabled();
    checks.scenario3 = clientsAfterS3 === clientsBeforeS3 + 1 && secondDisabled;

    await ensureSingleClientRow(page);

    console.log('[entrustment-smoke] scenario 4 clients batch');
    await clickScenario(page, '多委托人 + 多当事人');
    const clientsBeforeBatch = await page.locator('.party-card-list__item').count();
    const clientBatchRow = page.locator('.party-batch-row').first();
    await clientBatchRow.locator('.party-batch-row__input').fill('2');
    await clientBatchRow.getByRole('button', { name: /批量新增|确认新增/ }).click();
    await page.waitForTimeout(400);
    const clientsAfterBatch = await page.locator('.party-card-list__item').count();
    checks.scenario4ClientsBatch = clientsAfterBatch >= clientsBeforeBatch + 2;

    await ensureSingleClientRow(page);
    await fillClientRequired(page);

    console.log('[entrustment-smoke] scenario 4 respondents batch');
    await page.getByRole('button', { name: /下一步/ }).click();
    await page.locator('.wz-section-header').filter({ hasText: '对方当事人' }).first().waitFor({ state: 'visible', timeout: 12000 });

    const respondentsBefore = await page.locator('.party-card-list__item').count();
    const respondentBatchRow = page.locator('.party-batch-row').first();
    await respondentBatchRow.locator('.party-batch-row__input').fill('2');
    await respondentBatchRow.getByRole('button', { name: /批量新增|确认新增/ }).click();
    await page.waitForTimeout(400);
    const respondentsAfter = await page.locator('.party-card-list__item').count();
    checks.scenario4RespondentsBatch = respondentsAfter >= respondentsBefore + 2;

    console.log('[entrustment-smoke] finalize');
    const screenshotPath = path.join(outDir, 'entrustment-scenarios-smoke.png');
    await page.screenshot({ path: screenshotPath, fullPage: true });

    const allPass = Object.values(checks).every(Boolean);
    assert(allPass, 'entrustment scenario smoke failed', checks);

    console.log(JSON.stringify({
      ok: true,
      base: BASE,
      checks,
      screenshot: path.join('artifacts', 'playwright', path.basename(screenshotPath)),
      timestamp: new Date().toISOString(),
    }, null, 2));
  } finally {
    await withTimeout(context.close(), 5000, 'context.close').catch(() => {});
    await withTimeout(browser.close(), 5000, 'browser.close').catch(() => {});
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, message: error?.message || String(error) }, null, 2));
  process.exit(1);
});
