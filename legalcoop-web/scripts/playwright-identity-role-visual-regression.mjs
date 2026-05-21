#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const BASE_URL = process.env.BASE_URL || 'https://liangjian.legalcoop.cn';
const USERNAME = process.env.LOGIN_USERNAME || 'admin';
const PASSWORD = process.env.LOGIN_PASSWORD || 'admin123';

const EXPECTED_APPLICABLE_TEXT = {
  SPOUSE: '自然人',
  SHAREHOLDER: '法人 / 非法人组织',
  NOMINAL_HOLDER: '自然人 / 法人 / 非法人组织',
};

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function pass(msg) {
  console.log(`PASS: ${msg}`);
}

function fail(msg) {
  console.error(`FAIL: ${msg}`);
}

function normalizeText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

async function fillLoginForm(page) {
  await page.waitForSelector('input[placeholder="请输入用户名"], input[type="password"]', { timeout: 15000 });

  const directUser = page.locator('input[placeholder="请输入用户名"]').first();
  if (await directUser.isVisible().catch(() => false)) {
    await directUser.fill(USERNAME);
  }

  const directPwd = page.locator('input[type="password"]').first();
  if (await directPwd.isVisible().catch(() => false)) {
    await directPwd.fill(PASSWORD);
  }

  const directReady =
    (await directUser.inputValue().catch(() => '')) === USERNAME &&
    (await directPwd.inputValue().catch(() => '')) === PASSWORD;
  if (directReady) return;

  const userCandidates = [
    page.getByLabel('用户名'),
    page.getByPlaceholder('请输入用户名'),
    page.locator('input[name="username"]'),
  ];
  const pwdCandidates = [
    page.getByLabel('密码'),
    page.getByPlaceholder('请输入密码'),
    page.locator('input[type="password"]'),
  ];

  let userFilled = false;
  for (const c of userCandidates) {
    if (await c.first().isVisible().catch(() => false)) {
      await c.first().fill(USERNAME);
      userFilled = true;
      break;
    }
  }

  let pwdFilled = false;
  for (const c of pwdCandidates) {
    if (await c.first().isVisible().catch(() => false)) {
      await c.first().fill(PASSWORD);
      pwdFilled = true;
      break;
    }
  }

  if (!userFilled || !pwdFilled) {
    throw new Error('未找到登录输入框');
  }
}

async function clickFirstVisible(locatorList) {
  for (const locator of locatorList) {
    if (await locator.first().isVisible().catch(() => false)) {
      await locator.first().click();
      return true;
    }
  }
  return false;
}

async function getApplicableTypeText(page, code) {
  const rowKey = `identity-cs-SUBJECT_RELATION_TAG-${code}`;
  const row = page.locator(`[data-row-key="${rowKey}"]`);
  await row.waitFor({ timeout: 15000 });
  const cellText = await row.locator('td').nth(3).innerText();
  return normalizeText(cellText);
}

async function run() {
  const outDir = path.resolve(REPO_ROOT, 'artifacts', 'identity-role-visual-regression', timestamp());
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1600, height: 1100 } });
  const page = await context.newPage();

  const checks = [];

  try {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await fillLoginForm(page);

    const loginClicked = await clickFirstVisible([
      page.getByRole('button', { name: '登 录' }),
      page.getByRole('button', { name: '登录' }),
      page.locator('.btn-login'),
    ]);
    if (!loginClicked) throw new Error('未找到登录按钮');

    await page.waitForURL('**/app/**', { timeout: 30000 });
    pass('登录成功');

    await page.goto(`${BASE_URL}/app/dict-manage`, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForSelector('.dict-manage', { timeout: 20000 });

    const switched = await clickFirstVisible([
      page.getByRole('button', { name: /身份与角色/ }),
      page.getByText('身份与角色', { exact: false }),
    ]);
    if (!switched) throw new Error('未找到身份与角色 TAB');

    await page.waitForSelector('th:has-text("适用主体类型")', { timeout: 15000 });
    await page.waitForSelector('[data-row-key="identity-cs-SUBJECT_RELATION_TAG-SPOUSE"]', { timeout: 15000 });

    for (const [code, expected] of Object.entries(EXPECTED_APPLICABLE_TEXT)) {
      const actual = await getApplicableTypeText(page, code);
      const ok = actual === expected;
      checks.push({ code, expected, actual, ok });
      if (!ok) {
        throw new Error(`关系标签 ${code} 展示不符，期望: ${expected}，实际: ${actual}`);
      }
      pass(`关系标签 ${code} 适用主体类型正确: ${actual}`);
    }

    const relationSection = page.locator('.dm-sub-section', { has: page.getByRole('heading', { name: '主体关系标签（增强层）' }) }).first();

    await relationSection.screenshot({ path: path.join(outDir, 'relation-tag-section.png') });
    await page.screenshot({ path: path.join(outDir, 'dict-manage-full.png'), fullPage: true });

    const report = {
      ok: true,
      baseUrl: BASE_URL,
      generatedAt: new Date().toISOString(),
      outputDir: outDir,
      checks,
      screenshots: [
        path.join(outDir, 'relation-tag-section.png'),
        path.join(outDir, 'dict-manage-full.png'),
      ],
    };
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

    console.log(`REPORT_DIR: ${outDir}`);
    console.log('SUMMARY: PASS identity-role visual regression');

    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
    process.exit(0);
  } catch (err) {
    const report = {
      ok: false,
      baseUrl: BASE_URL,
      generatedAt: new Date().toISOString(),
      outputDir: outDir,
      error: err instanceof Error ? err.message : String(err),
      checks,
    };
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

    fail(report.error);
    console.log(`REPORT_DIR: ${outDir}`);
    console.log('SUMMARY: FAIL identity-role visual regression');

    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
    process.exit(1);
  }
}

run();
