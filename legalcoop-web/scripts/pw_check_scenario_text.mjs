import { chromium } from '@playwright/test';

const BASE = process.env.PW_BASE_URL || 'https://liangjian.legalcoop.cn';
const USERNAME = process.env.PW_USERNAME || 'admin';
const PASSWORD = process.env.PW_PASSWORD || 'admin123';
const TENANT_SLUG = process.env.PW_TENANT_SLUG || 'liangjian';

async function loginToken() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: USERNAME, password: PASSWORD, tenantSlug: TENANT_SLUG }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    const token = data?.accessToken || data?.data?.accessToken || '';
    const refresh = data?.refreshToken || data?.data?.refreshToken || '';
    if (!token) throw new Error(`login failed: ${res.status}`);
    return { token, refresh };
  } finally {
    clearTimeout(timer);
  }
}

const { token, refresh } = await loginToken();
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

await page.goto('/login', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.evaluate(({ t, r, slug }) => {
  localStorage.setItem('lc_token', t);
  if (r) localStorage.setItem('lc_refresh_token', r);
  localStorage.setItem('lc_last_tenant', slug);
}, { t: token, r: refresh, slug: TENANT_SLUG });

await page.goto('/app/cases/create', { waitUntil: 'domcontentloaded', timeout: 40000 });
await page.waitForTimeout(2500);

const bodyText = await page.locator('body').innerText();
const clientName = page.locator('input[placeholder="请输入委托人姓名"], input[placeholder="请输入委托人名称"]').first();
const clientId = page.locator('input[placeholder="请输入公民身份号码"], input[placeholder="18位统一社会信用代码"]').first();
await clientName.fill('探针-委托人').catch(() => {});
await clientId.fill('110101199001011234').catch(() => {});
await page.getByRole('button', { name: /下一步/ }).click().catch(() => {});
await page.waitForTimeout(600);
const step2BodyText = await page.locator('body').innerText();

const probes = {
  hasScenarioPanel: bodyText.includes('业务场景'),
  hasScenario1: bodyText.includes('委托人 = 当事人'),
  hasScenario3: bodyText.includes('多层转委托，仅对接最终委托人'),
  hasBatchClient: bodyText.includes('批量新增') && bodyText.includes('确认新增'),
  hasBatchRespondent: step2BodyText.includes('对方当事人主体建档') && step2BodyText.includes('批量新增') && step2BodyText.includes('确认新增'),
};

console.log(JSON.stringify({ ok: true, base: BASE, probes }, null, 2));

await context.close();
await browser.close();
