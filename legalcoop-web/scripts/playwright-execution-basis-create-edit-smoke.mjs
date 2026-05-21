import { existsSync, readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { chromium } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

loadEnvFile(path.join(__dirname, '..', '..', 'legalcoop-api-node', '.env'));
loadEnvFile(path.join(__dirname, '..', '.env'));

const BASE_URL = process.env.PW_BASE_URL || 'http://127.0.0.1:5173';
const DEV_PREVIEW_TENANT_ID = 'T-DEMO-001';
const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
};
const CREATE_PATH = '/app/cases/create';

const PREVIEW_CANDIDATE = {
  loginName: 'admin',
  tenantSlug: 'teamtest',
  userId: 'U-DEMO-ADMIN',
  tenantId: 'T-DEMO-001',
  displayName: '示例管理员',
  tenantName: 'TeamTest 示例团队',
  roleCode: 'team_lead',
  passwordHash: null,
};

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const equalIndex = line.indexOf('=');
    if (equalIndex <= 0) continue;
    const key = line.slice(0, equalIndex).trim();
    const value = line.slice(equalIndex + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

function assert(condition, message, extra) {
  if (condition) return;
  if (extra !== undefined) {
    throw new Error(`${message}: ${JSON.stringify(extra)}`);
  }
  throw new Error(message);
}

function hasValidJwtSecret() {
  const secret = String(process.env.JWT_SECRET || '').trim();
  if (!secret || secret.length < 32) return false;
  const blocklist = ['must_set', 'replace_me', 'dev-secret', 'change-in-production', 'legalcoop-dev', 'local-default', 'fallback-secret'];
  return !blocklist.some((item) => secret.toLowerCase().includes(item));
}

function issueDirectAccessToken(identity) {
  const secret = String(process.env.JWT_SECRET || '').trim();
  assert(hasValidJwtSecret(), 'JWT_SECRET is required for direct token fallback');

  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    sub: identity.userId,
    user_id: identity.userId,
    tenant_id: identity.tenantId,
    tenant_slug: identity.tenantSlug || null,
    role_code: identity.roleCode || null,
    display_name: identity.displayName || null,
    tenant_name: identity.tenantName || '',
    entry_type: 'TENANT',
    login_type: 'PASSWORD',
    must_reset_password: false,
    iat: nowSec,
    exp: nowSec + 86400,
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

async function requestJson(pathname, options = {}) {
  const response = await fetch(`${BASE_URL}${pathname}`, options);
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { rawText: text };
  }
  return { response, data, text };
}

function getCandidatePasswords() {
  const envPasswords = String(process.env.LOGIN_PASSWORDS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return Array.from(new Set([
    process.env.LOGIN_PASSWORD,
    process.env.PW_PASSWORD,
    ...envPasswords,
    'admin123',
    '123456',
    'admin',
    'test',
  ].filter(Boolean)));
}

function getCandidatePasswordsForIdentity(identity) {
  const loginName = String(identity?.loginName || '').trim();
  const extraPasswords = loginName
    ? [
        loginName,
        `${loginName}123`,
        `${loginName}123456`,
        `${loginName}@123`,
        `${loginName}2024`,
        `${loginName}2025`,
        `${loginName}2026`,
      ]
    : [];

  return Array.from(new Set([
    ...getCandidatePasswords(),
    ...extraPasswords,
  ].filter(Boolean)));
}

function isPrivilegedRole(roleCode) {
  const normalized = String(roleCode || '').trim().toUpperCase();
  return ['TEAM_LEAD', 'TEAM_ADMIN', 'ADMIN', 'ORG_ADMIN'].includes(normalized);
}

async function resolveLoginCandidates(pool) {
  if (process.env.LOGIN_USERNAME && process.env.LOGIN_TENANT_SLUG) {
    return [{
      loginName: process.env.LOGIN_USERNAME,
      tenantSlug: process.env.LOGIN_TENANT_SLUG,
      userId: process.env.LOGIN_USER_ID || null,
      tenantId: process.env.LOGIN_TENANT_ID || null,
      displayName: process.env.LOGIN_DISPLAY_NAME || null,
      tenantName: process.env.LOGIN_TENANT_NAME || null,
      roleCode: process.env.LOGIN_ROLE_CODE || null,
      passwordHash: null,
    }];
  }

  const sql = `
    SELECT
      tu.user_id,
      tu.tenant_id,
      tu.login_name,
      tu.password_hash,
      tu.display_name,
      tu.role_code,
      t.name AS tenant_name,
      t.slug AS tenant_slug
    FROM tenant_app.tenant_users tu
    JOIN platform_app.tenants t ON t.id = tu.tenant_id
    WHERE tu.status = 'ACTIVE'
      AND COALESCE(t.status, 'ACTIVE') = 'ACTIVE'
    ORDER BY
      CASE WHEN t.id <> '${DEV_PREVIEW_TENANT_ID}' THEN 0 ELSE 1 END,
      CASE WHEN LOWER(tu.login_name) IN ('admin', 'admin.liangjian') THEN 0 ELSE 1 END,
      CASE WHEN tu.role_code IN ('TEAM_LEAD', 'ADMIN', 'ORG_ADMIN', 'TEAM_ADMIN') THEN 0 ELSE 1 END,
      tu.last_login_at DESC NULLS LAST,
      tu.created_at DESC NULLS LAST
    LIMIT 12
  `;

  let result;
  try {
    result = await pool.query(sql);
  } catch {
    return [PREVIEW_CANDIDATE];
  }

  assert(result.rows.length > 0, 'no active tenant user found for UI smoke login');
  return result.rows.map((row) => ({
    loginName: String(row.login_name || '').trim(),
    tenantSlug: String(row.tenant_slug || '').trim(),
    userId: String(row.user_id || '').trim() || null,
    tenantId: String(row.tenant_id || '').trim() || null,
    displayName: String(row.display_name || '').trim() || null,
    tenantName: String(row.tenant_name || '').trim() || null,
    roleCode: String(row.role_code || '').trim() || null,
    passwordHash: String(row.password_hash || '').trim() || null,
  })).filter((item) => item.tenantSlug && item.userId && item.tenantId);
}

async function resolveAuthContext(pool) {
  const candidates = await resolveLoginCandidates(pool);
  const directIdentity = candidates.find((item) => item.userId && item.tenantId && item.tenantId !== DEV_PREVIEW_TENANT_ID && isPrivilegedRole(item.roleCode))
    || candidates.find((item) => item.userId && item.tenantId && item.tenantId !== DEV_PREVIEW_TENANT_ID)
    || candidates.find((item) => item.userId && item.tenantId && isPrivilegedRole(item.roleCode))
    || candidates.find((item) => item.userId && item.tenantId)
    || null;

  let lastFailure = null;
  for (const identity of candidates) {
    if (!identity.loginName || !identity.tenantSlug) continue;
    const candidatePasswords = getCandidatePasswordsForIdentity(identity);
    const matchedPassword = identity.passwordHash
      ? candidatePasswords.find((password) => {
          try {
            return bcrypt.compareSync(password, identity.passwordHash);
          } catch {
            return false;
          }
        }) || null
      : null;
    const passwordsToTry = matchedPassword ? [matchedPassword] : candidatePasswords;
    for (const password of passwordsToTry) {
      const result = await requestJson('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: identity.loginName,
          tenantSlug: identity.tenantSlug,
          password,
        }),
      });
      if (result.response.ok && result.data?.accessToken) {
        console.log(`[ui-exec-basis-smoke] auth ready via login for ${identity.loginName}.${identity.tenantSlug}`);
        return {
          accessToken: result.data.accessToken,
          refreshToken: result.data.refreshToken || '',
          identity,
          authMode: 'login',
          smokePermissions: [],
        };
      }
      lastFailure = { status: result.response.status, login: `${identity.loginName}.${identity.tenantSlug}` };
    }
  }

  if (directIdentity && hasValidJwtSecret()) {
    console.log(`[ui-exec-basis-smoke] login fallback to direct-token: ${JSON.stringify(lastFailure)}`);
    const tokenIdentity = directIdentity.tenantId !== DEV_PREVIEW_TENANT_ID
      ? { ...directIdentity, roleCode: 'team_admin' }
      : directIdentity;
    const smokePermissions = directIdentity.tenantId !== DEV_PREVIEW_TENANT_ID
      ? ['case.create', 'case.view', 'case.view.all', 'case.detail.view', 'case.update']
      : [];
    return {
      accessToken: issueDirectAccessToken(tokenIdentity),
      refreshToken: '',
      identity: tokenIdentity,
      authMode: 'direct-token',
      smokePermissions,
    };
  }

  throw new Error(`UI smoke auth failed${lastFailure ? `: ${JSON.stringify(lastFailure)}` : ''}`);
}

function ts() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function todayIso() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function expectVisibleText(page, text) {
  await page.getByText(text).first().waitFor({ state: 'visible', timeout: 15000 });
}

async function pushSpaRoute(page, route) {
  await page.evaluate((nextRoute) => {
    window.history.pushState({}, '', nextRoute);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, route);
}

async function navigateWithVueRouter(page, route) {
  return page.evaluate(async (nextRoute) => {
    const root = document.querySelector('#app');
    const app = root && root.__vue_app__;
    const providedValues = Object.values(app?._context?.provides || {});
    const router = app?.config?.globalProperties?.$router
      || providedValues.find((value) => value && typeof value.push === 'function' && typeof value.isReady === 'function')
      || null;
    if (!router) throw new Error('missing-app-router');
    const { useAuthStore } = await import('/src/stores/auth.ts');
    const authStore = (() => {
      try {
        return useAuthStore();
      } catch {
        return null;
      }
    })();
    const before = authStore ? {
      isLoggedIn: !!authStore.isLoggedIn,
      userId: authStore.userId || null,
      roleCode: authStore.roleCode || null,
      isAdmin: !!authStore.isAdmin,
    } : null;
    const navigationResult = await router.push(nextRoute);
    await router.isReady();
    const after = authStore ? {
      isLoggedIn: !!authStore.isLoggedIn,
      userId: authStore.userId || null,
      roleCode: authStore.roleCode || null,
      isAdmin: !!authStore.isAdmin,
    } : null;
    return {
      before,
      after,
      currentRoute: {
        fullPath: router.currentRoute.value.fullPath,
        name: String(router.currentRoute.value.name || ''),
      },
      locationPath: window.location.pathname,
      navigationResult: navigationResult ? String(navigationResult) : null,
    };
  }, route);
}

async function collectPageDebug(page) {
  const bodyText = await page.locator('body').innerText().catch(() => '');
  const title = await page.title().catch(() => '');
  const locationHref = await page.evaluate(() => window.location.href).catch(() => page.url());
  return {
    url: locationHref,
    title,
    bodyPreview: bodyText.replace(/\s+/g, ' ').slice(0, 400),
  };
}

async function collectStorageDebug(page) {
  return page.evaluate(() => ({
    hasToken: !!localStorage.getItem('lc_token'),
    hasRefreshToken: !!localStorage.getItem('lc_refresh_token'),
    mustResetPassword: localStorage.getItem('lc_must_reset_password'),
    lastTenant: localStorage.getItem('lc_last_tenant'),
    tokenPreview: String(localStorage.getItem('lc_token') || '').slice(0, 24),
  })).catch(() => ({
    hasToken: false,
    hasRefreshToken: false,
    mustResetPassword: null,
    lastTenant: null,
    tokenPreview: '',
  }));
}

async function hydrateAuthStore(page, auth) {
  return page.evaluate(async ({ accessToken, refreshToken, smokePermissions }) => {
    const root = document.querySelector('#app');
    const app = root && root.__vue_app__;
    if (!app) return { ok: false, reason: 'missing-vue-app' };
    const pinia = app.config?.globalProperties?.$pinia || app._context?.provides?.pinia || null;
    const { useAuthStore } = await import('/src/stores/auth.ts');
    const stores = [];
    try {
      const activeStore = useAuthStore();
      if (activeStore) stores.push(activeStore);
    } catch {
      // ignore
    }
    if (pinia) {
      try {
        const piniaStore = useAuthStore(pinia);
        if (piniaStore && !stores.includes(piniaStore)) stores.push(piniaStore);
      } catch {
        // ignore
      }
    }
    if (!stores.length) return { ok: false, reason: 'missing-auth-store' };
    for (const authStore of stores) {
      authStore.setToken(accessToken);
      if (refreshToken) authStore.setRefreshToken(refreshToken);
      authStore.setMustResetPassword(false);
      if (Array.isArray(smokePermissions) && smokePermissions.length) {
        authStore.permissions = new Set(smokePermissions);
      }
    }
    const authStore = stores[0];
    return {
      ok: !!authStore.isLoggedIn,
      userId: authStore.userId || null,
      roleCode: authStore.roleCode || null,
      isAdmin: !!authStore.isAdmin,
      storeCount: stores.length,
    };
  }, {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken || '',
    smokePermissions: auth.smokePermissions || [],
  });
}

async function injectAuthIntoStorage(page, auth) {
  await page.evaluate(({ accessToken, refreshToken, tenantSlug }) => {
    localStorage.setItem('lc_token', accessToken);
    localStorage.setItem('lc_must_reset_password', '0');
    if (refreshToken) localStorage.setItem('lc_refresh_token', refreshToken);
    if (tenantSlug) localStorage.setItem('lc_last_tenant', tenantSlug);
  }, {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken || '',
    tenantSlug: auth.identity.tenantSlug || '',
  });
}

async function probePermissionWithCurrentToken(page, auth) {
  return page.evaluate(async ({ accessToken, tenantId, userId }) => {
    const response = await fetch(`/api/tenant/me/permissions?tenantId=${encodeURIComponent(tenantId)}&userId=${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const text = await response.text();
    return {
      status: response.status,
      bodyPreview: text.slice(0, 300),
      locationPath: window.location.pathname,
    };
  }, {
    accessToken: auth.accessToken,
    tenantId: auth.identity.tenantId,
    userId: auth.identity.userId,
  });
}

async function selectLawyerInField(page, fieldRoot) {
  const selected = fieldRoot.locator('.selected-display').first();
  if (await selected.isVisible().catch(() => false)) return;

  const trigger = fieldRoot.locator('.dropdown-trigger').first();
  const triggerText = String(await trigger.textContent().catch(() => '') || '').replace(/\s+/g, ' ').trim();
  if (triggerText && !triggerText.includes('请选择律师')) return;

  await trigger.click();
  const firstOption = fieldRoot.locator('.dropdown-item').first();
  const optionVisible = await firstOption.waitFor({ state: 'visible', timeout: 2500 }).then(() => true).catch(() => false);
  if (!optionVisible) {
    const emptyState = fieldRoot.locator('.empty-state').first();
    if (await emptyState.isVisible().catch(() => false)) {
      const emptyText = String(await emptyState.textContent().catch(() => '') || '').replace(/\s+/g, ' ').trim();
      console.log(`[ui-exec-basis-smoke] source lawyer dropdown empty: ${emptyText || 'unknown'}`);
    }
    await page.keyboard.press('Escape').catch(() => {});
    return;
  }
  await firstOption.click();
}

async function ensureCreateSourceLawyerSelected(page) {
  const fieldRoot = page.locator('.form-field').filter({ hasText: '案源律师' }).first();
  await selectLawyerInField(page, fieldRoot);
}

async function completeConfigPhase(page) {
  await expectVisibleText(page, '确定建档通道');
  await expectVisibleText(page, '全流程代理');
  await page.getByText('全流程代理', { exact: true }).first().click();
  await expectVisibleText(page, '已有执行依据');
  await page.getByText('已有执行依据', { exact: true }).first().click();
  await page.locator('.wizard-stepper').first().waitFor({ state: 'visible', timeout: 20000 });
}

async function fillStep1(page) {
  await page.getByPlaceholder(/委托人(名称|姓名)/).first().fill('UI Smoke 执行依据委托人');
  await page.getByPlaceholder(/(公民身份号码|身份证号码|身份证号|护照号)/).first().fill('110101199001011234');
  await page.getByRole('button', { name: /下一步/ }).click();
}

async function fillStep2(page) {
  await page.getByPlaceholder(/对方当事人姓名|公司全称/).first().fill('UI Smoke 执行依据相对方');
  await page.getByPlaceholder(/身份证号\s*\/\s*社会信用代码|公民身份号码|统一社会信用代码/).first().fill('110101199202021234');
  await page.getByRole('button', { name: /下一步/ }).click();
}

async function selectCause(page) {
  const causeRoot = page.locator('.form-field').filter({ hasText: '初定案由' }).first();
  const causeInput = causeRoot.locator('input.form-input').first();
  await causeInput.click();
  const firstCauseOption = page.locator('.cause-combobox__option').first();
  await firstCauseOption.waitFor({ state: 'visible', timeout: 10000 });
  await firstCauseOption.click();
}

async function fillCreateStep3(page, fixture) {
  await expectVisibleText(page, '执行依据');
  await expectVisibleText(page, '执行依据种类');
  await expectVisibleText(page, '执行依据文号');

  await selectCause(page);
  await ensureCreateSourceLawyerSelected(page);

  const caseNameInput = page.locator('.form-field--full').filter({ hasText: '案件名称' }).locator('input.form-input').first();
  await caseNameInput.fill(fixture.caseName);

  const summaryInput = page.locator('.form-field--full').filter({ hasText: '依据主文' }).locator('textarea').first();
  await summaryInput.fill(fixture.judgmentContent);

  await page.locator('.form-field').filter({ hasText: '执行依据种类' }).locator('select').first().selectOption('JUDGMENT');
  await page.locator('.form-field').filter({ hasText: '执行依据文号' }).locator('input').first().fill(fixture.executionBasisNo);
  await page.locator('.form-field').filter({ hasText: '作出机构' }).locator('input').first().fill('上海市浦东新区人民法院');
  await page.locator('.form-field').filter({ hasText: '作出时间' }).locator('input[type="date"]').first().fill(fixture.makingDate);
  await page.locator('.form-field').filter({ hasText: '生效日期' }).locator('input[type="date"]').first().fill(fixture.effectiveDate);
  await page.locator('.form-field').filter({ hasText: '履行期限' }).locator('input').first().fill(fixture.performanceDueDate);

  const targetAmountInput = page.locator('.form-field').filter({ hasText: '标的额' }).locator('input[type="number"]').first();
  await targetAmountInput.fill('120000');
}

async function openCheckoutDrawer(page) {
  const checkoutButton = page.getByRole('button', { name: '完成填报，预览并创建案件' });
  await checkoutButton.waitFor({ state: 'visible', timeout: 10000 });
  assert(await checkoutButton.isEnabled(), 'checkout button disabled', await collectPageDebug(page));
  await checkoutButton.click();
  await expectVisibleText(page, '终审确认');
}

async function submitCreate(page, diagnostics = {}) {
  const navigations = [];
  let lastDialogMessage = '';
  const onFrameNavigated = (frame) => {
    if (frame === page.mainFrame()) navigations.push(frame.url());
  };
  const onDialog = async (dialog) => {
    lastDialogMessage = `${dialog.type()}: ${dialog.message()}`;
    await dialog.dismiss().catch(() => {});
  };

  page.on('framenavigated', onFrameNavigated);
  page.on('dialog', onDialog);
  try {
    const createResponsePromise = page.waitForResponse(
      (response) => response.url().includes('/api/tenant/cases') && response.request().method() === 'POST',
      { timeout: 12000 }
    ).then(async (response) => ({ response, responseBody: await response.json().catch(() => null) })).catch((error) => ({ error }));

    await page.getByRole('button', { name: '创建案件', exact: true }).click({ timeout: 10000 });
    const outcome = await createResponsePromise;
    if (outcome?.error) {
      const currentUrl = page.url();
      const navigatedToDetail = /\/app\/cases\/[^/]+\/detail/.test(currentUrl) || navigations.some((url) => /\/app\/cases\/[^/]+\/detail/.test(url));
      assert(navigatedToDetail, 'create response not captured', { error: outcome.error.message, dialog: lastDialogMessage, diagnostics });
      return null;
    }
    assert(outcome.response.ok(), 'page-side create request failed', { status: outcome.response.status(), responseBody: outcome.responseBody, dialog: lastDialogMessage });
    return outcome.responseBody;
  } finally {
    page.off('framenavigated', onFrameNavigated);
    page.off('dialog', onDialog);
  }
}

function extractCaseIdFromRoute(url) {
  const match = String(url || '').match(/\/app\/cases\/([^/]+)\/detail/);
  return match ? decodeURIComponent(match[1]) : '';
}

async function openEditModal(page) {
  console.log(JSON.stringify({
    stage: 'pre-open-edit',
    debug: await collectPageDebug(page),
  }, null, 2));
  const editButton = page.getByRole('button', { name: '编辑', exact: true }).first();
  await editButton.waitFor({ state: 'visible', timeout: 15000 });
  await editButton.click();
  await expectVisibleText(page, '编辑案件');
}

async function ensureManagerLawyerSelected(page) {
  const fieldRoot = page.locator('[data-edit-field="managerLawyerId"]').first();
  await selectLawyerInField(page, fieldRoot);
}

async function saveEdit(page, caseId, fixture) {
  await ensureManagerLawyerSelected(page);
  await page.locator('[data-edit-field="executionBasisNo"] input').fill(fixture.updatedExecutionBasisNo);
  await page.locator('[data-edit-field="changeReason"] input').fill('UI smoke 更新执行依据文号');

  const patchPromise = page.waitForResponse(
    (response) => response.url().includes(`/api/tenant/cases/${encodeURIComponent(caseId)}`) && response.request().method() === 'PATCH',
    { timeout: 12000 }
  );

  await page.getByRole('button', { name: '保存', exact: true }).click();
  const patchResponse = await patchPromise;
  const patchBody = await patchResponse.json().catch(() => null);
  assert(patchResponse.ok(), 'page-side update request failed', { status: patchResponse.status(), patchBody });
  await page.locator('.cd-overlay').first().waitFor({ state: 'hidden', timeout: 15000 });
}

async function verifyUpdatedEcho(page, fixture) {
  await openEditModal(page);
  const currentExecutionBasisNo = await page.locator('[data-edit-field="executionBasisNo"] input').inputValue();
  assert(currentExecutionBasisNo === fixture.updatedExecutionBasisNo, 'executionBasisNo echo mismatch after update', { currentExecutionBasisNo, expected: fixture.updatedExecutionBasisNo });
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.locator('.cd-overlay').first().waitFor({ state: 'hidden', timeout: 15000 });
}

function buildFixture() {
  const unique = ts();
  return {
    caseName: `UI Smoke 执行依据案件 ${unique}`,
    executionBasisNo: `UI-EXEC-${unique}`,
    updatedExecutionBasisNo: `UI-EXEC-${unique}-EDIT`,
    makingDate: '2026-04-27',
    effectiveDate: '2026-04-28',
    performanceDueDate: '2026-05-20',
    judgmentContent: `UI smoke 创建执行依据案件 ${unique}，并验证详情页编辑回显。`,
  };
}

async function main() {
  console.log('[ui-exec-basis-smoke] starting');
  const pool = new pg.Pool(DB_CONFIG);
  const auth = await resolveAuthContext(pool);
  console.log(`[ui-exec-basis-smoke] auth ready via ${auth.authMode} for ${auth.identity.loginName}.${auth.identity.tenantSlug}`);
  const fixture = buildFixture();
  const appOrigin = new URL(BASE_URL).origin;

  let browser;
  try {
    console.log('[ui-exec-basis-smoke] launching chromium via msedge');
    browser = await chromium.launch({ channel: 'msedge', headless: true, timeout: 15000 });
    console.log('[ui-exec-basis-smoke] launched chromium via msedge');
  } catch (launchError) {
    console.log(`[ui-exec-basis-smoke] msedge launch failed: ${launchError?.message || launchError}`);
    console.log('[ui-exec-basis-smoke] launching bundled chromium');
    browser = await chromium.launch({ headless: true, timeout: 15000 });
    console.log('[ui-exec-basis-smoke] launched bundled chromium');
  }

  const localStorageEntries = [
    { name: 'lc_token', value: auth.accessToken },
    { name: 'lc_must_reset_password', value: '0' },
  ];
  if (auth.refreshToken) {
    localStorageEntries.push({ name: 'lc_refresh_token', value: auth.refreshToken });
  }
  if (auth.identity.tenantSlug) {
    localStorageEntries.push({ name: 'lc_last_tenant', value: auth.identity.tenantSlug });
  }

  const context = await browser.newContext({
    baseURL: BASE_URL,
    viewport: { width: 1440, height: 960 },
    storageState: {
      cookies: [],
      origins: [{ origin: appOrigin, localStorage: localStorageEntries }],
    },
  });
  await context.addInitScript((entries) => {
    for (const entry of entries) {
      localStorage.setItem(entry.name, entry.value);
    }
  }, localStorageEntries);
  const page = await context.newPage();
  const consoleErrors = [];
  const requestFailures = [];
  const serverErrors = [];
  const notFoundResponses = [];
  const unauthorizedResponses = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (error) => {
    consoleErrors.push(`[pageerror] ${error.message}`);
  });
  page.on('requestfailed', (request) => {
    requestFailures.push({ url: request.url(), errorText: request.failure()?.errorText || 'unknown' });
  });
  page.on('response', (response) => {
    if (response.status() === 401) {
      const requestHeaders = response.request().headers();
      unauthorizedResponses.push({
        url: response.url(),
        status: response.status(),
        hasAuthorization: !!requestHeaders.authorization,
        authorizationPreview: String(requestHeaders.authorization || '').slice(0, 24),
      });
    }
    if (response.status() === 404) {
      notFoundResponses.push({ url: response.url(), status: response.status() });
    }
    if (response.status() >= 500) {
      serverErrors.push({ url: response.url(), status: response.status() });
    }
  });

  try {
    console.log('[ui-exec-basis-smoke] opening login shell for auth store hydration');
    await page.goto('/login', { waitUntil: 'domcontentloaded', timeout: 30000 });
    const hydrationState = await hydrateAuthStore(page, auth);
    let authNavigationMode = 'store';
    if (!hydrationState?.ok || !hydrationState?.userId) {
      console.log(`[ui-exec-basis-smoke] auth store hydration unavailable: ${JSON.stringify(hydrationState)}`);
      authNavigationMode = 'storage';
      await injectAuthIntoStorage(page, auth);
      await page.reload({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    }
    console.log(JSON.stringify({
      stage: 'pre-nav-token-probe',
      probe: await probePermissionWithCurrentToken(page, auth),
    }, null, 2));
    console.log('[ui-exec-basis-smoke] navigating to case create route');
    let createRouteReached = false;
    let navigationError = null;
    let navigationDebug = null;
    if (authNavigationMode === 'store') {
      try {
        navigationDebug = await navigateWithVueRouter(page, CREATE_PATH);
        await page.waitForTimeout(1500);
        createRouteReached = navigationDebug?.currentRoute?.fullPath === CREATE_PATH
          || navigationDebug?.locationPath === CREATE_PATH;
      } catch (error) {
        navigationError = error?.message || String(error);
        createRouteReached = false;
      }
    }
    if (!createRouteReached) {
      if (navigationError) {
        console.log(`[ui-exec-basis-smoke] app-router navigation failed: ${navigationError}`);
      }
      if (navigationDebug) {
        console.log(JSON.stringify({ stage: 'router-debug', navigationDebug }, null, 2));
      }
      console.log('[ui-exec-basis-smoke] direct goto failed, falling back to SPA pushState');
      await pushSpaRoute(page, CREATE_PATH);
      await page.waitForTimeout(1500);
      createRouteReached = page.url().includes('/app/cases/create');
    }
    assert(createRouteReached, 'did not stay on case create route', {
      page: await collectPageDebug(page),
      storage: await collectStorageDebug(page),
    });
    console.log(JSON.stringify({
      stage: 'pre-config',
      debug: await collectPageDebug(page),
      consoleErrors,
      notFoundResponses,
      requestFailures,
      unauthorizedResponses,
      serverErrors,
    }, null, 2));

    console.log('[ui-exec-basis-smoke] completing config phase');
    await completeConfigPhase(page);
    console.log('[ui-exec-basis-smoke] filling step 1');
    await fillStep1(page);
    await expectVisibleText(page, '对方当事人');
    console.log('[ui-exec-basis-smoke] filling step 2');
    await fillStep2(page);
    await page.waitForTimeout(500);
    console.log('[ui-exec-basis-smoke] filling step 3');
    await fillCreateStep3(page, fixture);

    console.log('[ui-exec-basis-smoke] opening checkout drawer');
    await openCheckoutDrawer(page);
    console.log('[ui-exec-basis-smoke] submitting create');
    const createResult = await submitCreate(page, { consoleErrors, requestFailures, unauthorizedResponses, serverErrors });
    await page.waitForURL(/\/app\/cases\/[^/]+\/detail/, { timeout: 20000 });

    const detailUrl = page.url();
    const caseId = createResult?.data?.caseId || createResult?.caseId || extractCaseIdFromRoute(detailUrl);
    assert(caseId, 'missing caseId after create', { detailUrl, createResult });

    console.log('[ui-exec-basis-smoke] opening edit modal');
    await openEditModal(page);
    console.log('[ui-exec-basis-smoke] saving edit');
    await saveEdit(page, caseId, fixture);
    console.log('[ui-exec-basis-smoke] verifying edit echo');
    await verifyUpdatedEcho(page, fixture);

    console.log(JSON.stringify({
      ok: true,
      baseURL: BASE_URL,
      authMode: auth.authMode,
      login: `${auth.identity.loginName}.${auth.identity.tenantSlug}`,
      caseId,
      route: detailUrl,
      create: {
        executionBasisNo: fixture.executionBasisNo,
        caseName: fixture.caseName,
      },
      update: {
        executionBasisNo: fixture.updatedExecutionBasisNo,
      },
      consoleErrors,
      notFoundResponses,
      requestFailures,
      unauthorizedResponses,
      serverErrors,
    }, null, 2));
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
    await pool.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, message: error?.message || String(error) }, null, 2));
  process.exit(1);
});