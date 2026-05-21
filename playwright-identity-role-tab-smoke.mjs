#!/usr/bin/env node
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'https://liangjian.legalcoop.cn';
const USERNAME = process.env.LOGIN_USERNAME || 'admin';
const PASSWORD = process.env.LOGIN_PASSWORD || 'admin123';

function pass(msg) {
  console.log(`PASS: ${msg}`);
}

function fail(msg) {
  console.error(`FAIL: ${msg}`);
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

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  try {
    // 1) 进入登录并登录
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (page.url().includes('/auth/login')) {
      pass('已自动跳转到 /auth/login');
    }

    await fillLoginForm(page);

    const loginClicked = await clickFirstVisible([
      page.getByRole('button', { name: '登 录' }),
      page.getByRole('button', { name: '登录' }),
      page.locator('.btn-login'),
    ]);
    if (!loginClicked) throw new Error('未找到登录按钮');

    await page.waitForURL('**/app/**', { timeout: 30000 });
    pass('登录成功并进入应用');

    // 2) 进入字典体系页
    await page.goto(`${BASE_URL}/app/dict-manage`, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForSelector('.dict-manage', { timeout: 20000 });
    pass('已进入字典体系页面');

    // 3) 切换到 身份与角色 TAB
    const switched = await clickFirstVisible([
      page.getByRole('button', { name: /身份与角色/ }),
      page.getByText('身份与角色', { exact: false }),
    ]);
    if (!switched) throw new Error('未找到身份与角色 TAB');

    await page.waitForSelector('text=身份与角色字典', { timeout: 10000 });
    await page.waitForSelector('text=程序角色必须映射到有效子程序', { timeout: 10000 });
    pass('身份与角色 TAB 治理规则文案可见');

    // 4) 程序角色新增弹窗校验
    const openRoleModal = await clickFirstVisible([
      page.getByRole('button', { name: '+ 新增程序角色' }),
      page.getByText('+ 新增程序角色', { exact: false }),
    ]);
    if (!openRoleModal) throw new Error('未找到新增程序角色按钮');

    await page.waitForSelector('text=映射子程序', { timeout: 10000 });
    pass('程序角色弹窗显示映射子程序必填控件');

    const closeRoleModal = await clickFirstVisible([
      page.getByRole('button', { name: '取消' }),
      page.locator('.dm-modal-actions .dm-btn').first(),
    ]);
    if (!closeRoleModal) throw new Error('程序角色弹窗无法关闭');

    // 5) 关系标签新增弹窗校验
    const openTagModal = await clickFirstVisible([
      page.getByRole('button', { name: '+ 新增关系标签' }),
      page.getByText('+ 新增关系标签', { exact: false }),
    ]);
    if (!openTagModal) throw new Error('未找到新增关系标签按钮');

    await page.waitForSelector('text=适用主体类型', { timeout: 10000 });
    pass('关系标签弹窗显示适用主体类型多选控件');

    await page.waitForSelector('th:has-text("适用主体类型")', { timeout: 10000 });
    pass('关系标签列表展示适用主体类型列');

    console.log('\nSUMMARY: PASS identity-role TAB smoke');
    await context.close();
    await browser.close();
    process.exit(0);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
    console.log('\nSUMMARY: FAIL identity-role TAB smoke');
    await context.close();
    await browser.close();
    process.exit(1);
  }
})();
