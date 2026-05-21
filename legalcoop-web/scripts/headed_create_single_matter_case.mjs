import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.PW_BASE_URL || 'https://liangjian.legalcoop.cn';
const USERNAME = process.env.PW_USERNAME || 'admin';
const PASSWORD = process.env.PW_PASSWORD || 'admin123';

const outDir = path.resolve(process.cwd(), 'artifacts', 'playwright');
fs.mkdirSync(outDir, { recursive: true });

function ts() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
}

async function fillIfExists(page, placeholder, value) {
  const el = page.getByPlaceholder(placeholder).first();
  if (await el.count()) {
    await el.fill(value);
    return true;
  }
  return false;
}

async function clickByText(page, text) {
  const btn = page.getByText(text).first();
  await btn.waitFor({ state: 'visible', timeout: 15000 });
  await btn.click();
}

async function main() {
  const runId = ts();
  const browser = await chromium.launch({ headless: false, slowMo: 120 });
  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1500, height: 900 } });
  const page = await context.newPage();

  let caseNo = null;

  try {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('请输入用户名').fill(USERNAME);
    await page.getByPlaceholder('请输入密码').fill(PASSWORD);
    await page.getByRole('button', { name: '登 录' }).click();
    await page.waitForURL(/\/app\//, { timeout: 20000 });

    await page.goto('/app/cases/create', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: '新建案件' }).waitFor({ timeout: 20000 });

    // Step 1: 单一事项
    await clickByText(page, '单一事项案件');

    // Step 2: 选取事项（选择第一张卡）
    const itemCards = page.locator('.config-section').filter({ hasText: '选取事项' }).locator('.engine-card');
    if (await itemCards.count()) {
      await itemCards.first().click();
    } else {
      const fallbackItems = ['财产调查', '法律文书起草', '法律咨询', '财产保全申请', '执行立案代理'];
      let selected = false;
      for (const name of fallbackItems) {
        const el = page.getByText(name, { exact: true }).first();
        if (await el.count()) {
          await el.click();
          selected = true;
          break;
        }
      }
      if (!selected) {
        throw new Error('未找到可点击的事项卡片');
      }
    }

    // Step 3: 极速模式
    await clickByText(page, '极速模式');

    // Continue to workspace
    const continueBtn = page.getByRole('button', { name: /确认配置.*进入工作台/ }).first();
    if (await continueBtn.count()) {
      await continueBtn.click();
    } else {
      await clickByText(page, '确认配置，进入工作台');
    }

    // 基础信息：案由 + 简要情况
    await page.getByPlaceholder('如：民间借贷纠纷').fill('民间借贷纠纷');
    const summary = page.locator('textarea.form-input.form-textarea').first();
    await summary.fill('Playwright 自动化创建单一事项案件。');

    // 单一事项业务信息：专项目标（必填）
    const objective = page.getByPlaceholder('描述本次专项委托要达成的具体目标').first();
    if (await objective.count()) {
      await objective.fill('完成财产调查专项并形成交付报告。');
    }

    // 主体信息：至少填写委托人/申请执行人之一，为稳妥再填被执行人
    const uid = Date.now().toString().slice(-6);
    const genericPartyInputs = page.locator('input.form-input[placeholder="请输入"]');
    const genericCount = await genericPartyInputs.count();
    if (genericCount > 0) {
      const names = [`委托人${uid}`, `申请执行人${uid}`, `被执行人${uid}`];
      for (let i = 0; i < Math.min(genericCount, names.length); i++) {
        await genericPartyInputs.nth(i).fill(names[i]);
      }
    }
    await fillIfExists(page, '委托人', `委托人${uid}`);
    await fillIfExists(page, '申请执行人', `申请执行人${uid}`);
    await fillIfExists(page, '被执行人', `被执行人${uid}`);

    // 进入终审
    await clickByText(page, '完成填报，进行预览确认');
    await page.getByText('终审确认').waitFor({ state: 'visible', timeout: 15000 });

    // 正式创建
    const submitBtn = page.getByRole('button', { name: '正式创建案件' });
    await submitBtn.waitFor({ state: 'visible', timeout: 15000 });
    await submitBtn.click();

    // 期望出现立项弹层，读取案件编号
    const milestoneTitle = page.getByText('案件已立项');
    await milestoneTitle.waitFor({ state: 'visible', timeout: 30000 });

    const caseNoText = await page.locator('.milestone-no').first().innerText().catch(() => '');
    const match = caseNoText.match(/A\d{6}-\d{4}/);
    if (match) caseNo = match[0];

    await page.screenshot({ path: path.join(outDir, `single-matter-created-${runId}.png`), fullPage: true });

    // 点击立即前往，验证跳转可用
    const goNow = page.getByRole('button', { name: '立即前往' });
    await goNow.waitFor({ state: 'visible', timeout: 10000 });
    await goNow.click();

    await page.waitForTimeout(1800);
    const url = page.url();
    const jumped = /\/app\/cases(?:\/|\?|$)/.test(url);

    await page.screenshot({ path: path.join(outDir, `single-matter-after-jump-${runId}.png`), fullPage: true });

    // 进一步验证：进入案件工作台，确认新案号可见
    let listedInWorkbench = false;
    if (caseNo) {
      await page.goto('/app/cases', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1800);
      await page.getByRole('textbox').first().fill(caseNo);
      await page.getByRole('button', { name: '搜索' }).first().click();
      await page.waitForTimeout(1500);
      listedInWorkbench = await page.getByText(caseNo).first().isVisible().catch(() => false);
      await page.screenshot({ path: path.join(outDir, `single-matter-workbench-${runId}.png`), fullPage: true });
    }

    console.log(JSON.stringify({
      ok: jumped,
      base: BASE,
      caseNo,
      currentUrl: url,
      listedInWorkbench,
      screenshots: [
        path.join('artifacts', 'playwright', `single-matter-created-${runId}.png`),
        path.join('artifacts', 'playwright', `single-matter-after-jump-${runId}.png`),
        path.join('artifacts', 'playwright', `single-matter-workbench-${runId}.png`),
      ],
      timestamp: new Date().toISOString(),
    }, null, 2));

    if (!jumped || (caseNo && !listedInWorkbench)) process.exit(2);
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, message: e?.message || String(e) }, null, 2));
  process.exit(1);
});
