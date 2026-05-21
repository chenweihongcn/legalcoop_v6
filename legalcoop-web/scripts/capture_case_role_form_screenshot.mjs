import { chromium } from 'playwright';
import fs from 'fs/promises';
import path from 'path';

const outDir = path.resolve('artifacts', 'screenshots', 'case-procedure-roles');
const targetUrl = 'https://legalcoop.cn/t/liangjian/login';

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function login(page) {
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.fill('input[placeholder="请输入用户名"]', 'admin');
  await page.fill('input[placeholder="请输入密码"]', 'admin123');
  await page.getByRole('button', { name: '登 录' }).click();
  await page.waitForURL(/\/app\//, { timeout: 90000 });
}

async function setPartyRoleAndName(page, cardIndex, role, name) {
  const card = page.locator('.party-card-engine').nth(cardIndex);
  await card.locator('select.party-role-select').selectOption(role);
  await card.locator('input.form-input').first().fill(name);
}

async function clickEngineCardByTitle(page, titleText) {
  const card = page.locator('.engine-card', {
    has: page.locator('.engine-card__title', { hasText: titleText }),
  }).first();
  await card.waitFor({ state: 'visible', timeout: 90000 });
  await card.click();
}

async function main() {
  console.log('[shot] start');
  await ensureDir(outDir);
  console.log('[shot] outDir ready:', outDir);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1100 } });
  const page = await context.newPage();
  console.log('[shot] browser launched');

  await login(page);
  console.log('[shot] logged in, url=', page.url());

  const newCaseBtn = page.getByText('新建案件').last();
  await newCaseBtn.click();
  await page.waitForURL(/\/app\/cases\/create/, { timeout: 90000 });
  await page.getByText('新建案件').first().waitFor({ state: 'visible', timeout: 90000 });
  console.log('[shot] create page loaded via button');

  // 向导 step1 -> step2 -> step3，完成后自动进入主体录入工作区。
  await clickEngineCardByTitle(page, '全流程代理');
  console.log('[shot] selected caseType = 全流程代理');

  const stageSection = page.locator('.config-section', { hasText: '选取接入阶段' }).first();
  await stageSection.waitFor({ state: 'visible', timeout: 90000 });
  await stageSection.locator('.engine-card').first().click();
  console.log('[shot] selected first stage option');

  await clickEngineCardByTitle(page, '标准模式');
  console.log('[shot] selected intakeMode = 标准模式');

  console.log('[shot] waiting party cards visible ...');
  await page.waitForSelector('.party-card-engine', { timeout: 90000 });
  console.log('[shot] party cards visible:', await page.locator('.party-card-engine').count());

  // 现网页面默认有三行：委托人、申请执行人、被执行人；将第一行改为“关联主体”用于案外人展示。
  await setPartyRoleAndName(page, 0, 'RELATED_ENTITY', '案外人-赵某');
  await setPartyRoleAndName(page, 1, 'APPLICANT', '申请执行人-张某');
  await setPartyRoleAndName(page, 2, 'RESPONDENT', '被执行人-李某');

  await page.getByText('+ 第三人').first().click();
  await page.waitForTimeout(400);
  await setPartyRoleAndName(page, 3, 'THIRD_PARTY', '第三人-王某');

  // 滚动到主体区中部，确保四行主体都在可视区域。
  const thirdCard = page.locator('.party-card-engine').nth(3);
  await thirdCard.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);

  const shot = path.join(outDir, 'case-create-role-visualization.png');
  await page.screenshot({ path: shot, fullPage: true });
  console.log('[shot] full screenshot saved');

  // 额外截一个主体局部，方便快速核验
  const section = page.locator('.parties-add-row').locator('..');
  const shotCrop = path.join(outDir, 'case-create-role-visualization-parties.png');
  await section.screenshot({ path: shotCrop });
  console.log('[shot] parties screenshot saved');

  await browser.close();

  console.log(JSON.stringify({ ok: true, screenshot: shot, screenshotParties: shotCrop }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
