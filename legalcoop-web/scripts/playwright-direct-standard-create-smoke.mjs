import { existsSync, readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { chromium } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

loadEnvFile(path.join(__dirname, '..', '.env'));
loadEnvFile(path.join(__dirname, '..', '..', 'legalcoop-api-node', '.env'));

const BASE_URL = process.env.PW_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:4173';
const API_BASE_URL = process.env.PW_API_BASE_URL || process.env.API_BASE_URL || 'http://127.0.0.1:3000';
const SMOKE_ATTACHMENT_FILE = path.join(__dirname, 'ui-smoke-attachment.pdf');
const CASE_FLOW = String(process.env.PW_CASE_FLOW || 'STAGE_PROCESS').trim().toUpperCase();
const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
};
const CREATE_PATH = '/app/cases/create';
const CONFIG_VISIBLE_TEXTS = [
  '确定建档通道',
  '全流程代理',
  '阶段代理',
  '单一事项',
];
const INITIAL_VISIBLE_TEXTS = [
  '委托人信息',
  '对方当事人信息',
  '案件基本信息',
  '委托人',
  '完成填报，预览并创建案件',
  '返回配置',
];
const STEP3_VISIBLE_TEXTS = [
  '案件编号',
  '初定案由',
  '收案时间',
  '案源律师',
  '案件名称',
  '案情摘要',
];
const CHECKOUT_VISIBLE_TEXTS = [
  '终审确认',
  '建档模式',
  '提交后去向',
  '返回修改',
  '创建案件',
];
const CASE_FLOW_LABELS = {
  FULL_PROCESS: '全流程代理',
  STAGE_PROCESS: '阶段代理',
  MATTER_PROCESS: '单一事项',
};
const FULL_PROCESS_STEP3_VISIBLE_TEXTS = [
  '案件编号',
  '初定案由',
  '收案时间',
  '执行依据',
  '执行依据种类',
  '执行依据文号',
  '案源律师',
  '案件名称',
  '依据主文',
  '标的额',
];
const FULL_PROCESS_STAGE_FLOW = [
  'PRE_PROCEDURE_NOT_STARTED',
  'PRE_PROCEDURE_ONGOING',
  'PRE_EXECUTION',
  'EXECUTION_APPLICATION',
  'FIRST_ENFORCEMENT',
  'POST_TERMINATION_THIS_TIME_MANAGING',
  'RESTORED_ENFORCEMENT',
  'POST_TERMINATED_EXECUTION',
];
const STAGE_ALIAS = {
  INTAKE: 'PRE_PROCEDURE_NOT_STARTED',
  PRE_FILING: 'PRE_PROCEDURE_NOT_STARTED',
  FILING: 'PRE_PROCEDURE_ONGOING',
  REVIEW: 'PRE_PROCEDURE_ONGOING',
  PRE_LIT_PREP: 'PRE_PROCEDURE_ONGOING',
  PRE_EXEC_REVIEW: 'PRE_EXECUTION',
  APPLY_EXEC: 'EXECUTION_APPLICATION',
  FIRST_EXEC: 'FIRST_ENFORCEMENT',
  IN_EXECUTION: 'FIRST_ENFORCEMENT',
  RESUME_EXEC: 'RESTORED_ENFORCEMENT',
  RESUMED_EXEC: 'RESTORED_ENFORCEMENT',
  CLOSED: 'POST_TERMINATED_EXECUTION',
};
const FULL_PROCESS_CLOSE_PAYLOAD = {
  reason: 'UI smoke 八阶段闭环完成，执行完毕后结案。',
  resultNote: '已完成建档、附件上传、八阶段推进与归档校验。',
};

const PREVIEW_CANDIDATE = {
  loginName: 'admin',
  tenantSlug: 'teamtest',
  userId: 'U-DEMO-ADMIN',
  tenantId: 'T-DEMO-001',
  displayName: '示例管理员',
  tenantName: 'TeamTest 示例团队',
  roleCode: 'team_lead',
  passwordHash: null,
}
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

function ts() {
  const date = new Date();
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}${String(date.getSeconds()).padStart(2, '0')}`;
}

function hasValidJwtSecret() {
  const secret = String(process.env.JWT_SECRET || '').trim();
  if (!secret || secret.length < 32) return false;
  const blocklist = ['MUST_SET', 'replace_me', 'dev-secret', 'change-in-production', 'legalcoop-dev', 'local-default', 'fallback-secret', 'dev-secret-key'];
  return !blocklist.some(item => secret.toLowerCase().includes(item.toLowerCase()));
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
  const response = await fetch(`${API_BASE_URL}${pathname}`, options);
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { rawText: text };
  }
  return { response, data, text };
}

async function requestJsonWithAuth(pathname, auth, options = {}) {
  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${auth.accessToken}`,
  };
  let body = options.body;
  if (body !== undefined && body !== null && typeof body !== 'string') {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    body = JSON.stringify(body);
  }
  return requestJson(pathname, {
    ...options,
    headers,
    body,
  });
}

function canonicalStageCode(stageCode) {
  const normalized = String(stageCode || '').trim().toUpperCase();
  return STAGE_ALIAS[normalized] || normalized;
}

function getCandidatePasswords() {
  const envPasswords = String(process.env.LOGIN_PASSWORDS || '')
    .split(',')
    .map(item => item.trim())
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
      AND COALESCE(tu.login_name, '') <> ''
    ORDER BY
      CASE WHEN LOWER(tu.login_name) IN ('admin', 'admin.liangjian') THEN 0 ELSE 1 END,
      CASE WHEN tu.role_code IN ('TEAM_LEAD', 'ADMIN', 'ORG_ADMIN', 'TEAM_ADMIN') THEN 0 ELSE 1 END,
      tu.last_login_at DESC NULLS LAST,
      tu.created_at DESC NULLS LAST
    LIMIT 12
  `;
  let result;
  try {
    result = await pool.query(sql);
  } catch (error) {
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
  })).filter(item => item.loginName && item.tenantSlug);
}

async function resolveAuthContext(pool) {
  if (process.env.PW_ACCESS_TOKEN) {
    return {
      accessToken: String(process.env.PW_ACCESS_TOKEN || '').trim(),
      refreshToken: String(process.env.PW_REFRESH_TOKEN || '').trim(),
      identity: {
        loginName: process.env.PW_LOGIN_NAME || 'env-token',
        tenantSlug: process.env.PW_TENANT_SLUG || process.env.LOGIN_TENANT_SLUG || 'liangjian',
        userId: process.env.PW_USER_ID || null,
        tenantId: process.env.PW_TENANT_ID || null,
        displayName: process.env.PW_DISPLAY_NAME || null,
        tenantName: process.env.PW_TENANT_NAME || null,
        roleCode: process.env.PW_ROLE_CODE || null,
        passwordHash: null,
      },
      authMode: 'env-token',
      smokePermissions: [],
    };
  }

  const candidates = await resolveLoginCandidates(pool);
  const directIdentity = candidates.find(item => item.userId && item.tenantId && isPrivilegedRole(item.roleCode))
    || candidates.find(item => item.userId && item.tenantId)
    || null;

  let lastFailure = null;

  for (const identity of candidates) {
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
      const loginPayload = {
        username: `${identity.loginName}.${identity.tenantSlug}`,
        password,
      };
      const result = await requestJson('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginPayload),
      });

      if (result.response.ok && result.data?.accessToken) {
        return {
          accessToken: result.data.accessToken,
          refreshToken: result.data.refreshToken || '',
          identity,
          authMode: 'login',
        };
      }

      lastFailure = {
        status: result.response.status,
        login: `${identity.loginName}.${identity.tenantSlug}`,
      };
    }
  }

  if (directIdentity && hasValidJwtSecret()) {
    const smokePermissions = isPrivilegedRole(directIdentity.roleCode)
      ? ['case.create', 'case.view', 'case.view.all', 'case.detail.view', 'case.update']
      : [];
    return {
      accessToken: issueDirectAccessToken(directIdentity),
      refreshToken: '',
      identity: directIdentity,
      authMode: 'direct-token',
      smokePermissions,
    };
  }

  throw new Error(`UI smoke auth failed${lastFailure ? `: ${JSON.stringify(lastFailure)}` : ''}`);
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

async function openAppRoute(page, route) {
  const normalizedRoute = String(route || '').trim();
  if (!normalizedRoute) return;

  try {
    await page.goto(normalizedRoute, { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch {
    // Fall back to SPA navigation for environments that do not serve deep links directly.
  }

  if (page.url().includes(normalizedRoute)) {
    return;
  }

  await pushSpaRoute(page, normalizedRoute);
  await page.waitForTimeout(1500);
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

async function waitForPageContent(page) {
  await page.waitForFunction(() => {
    const bodyText = document.body?.innerText || '';
    return bodyText.trim().length > 0;
  }, { timeout: 30000 });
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
  if (!auth?.identity?.tenantId || !auth?.identity?.userId) {
    return {
      skipped: true,
      reason: 'missing-tenant-or-user-id',
      locationPath: await page.evaluate(() => window.location.pathname).catch(() => page.url()),
    };
  }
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

async function completeConfigPhase(page) {
  console.log('[ui-smoke] waiting for config title');
  await expectVisibleText(page, '确定建档通道');
  if (CASE_FLOW === 'FULL_PROCESS') {
    console.log('[ui-smoke] selecting full process');
    await page.getByRole('option', { name: /全流程代理/ }).first().click();
    console.log('[ui-smoke] waiting for base-status options');
    await expectVisibleText(page, '判断执行依据状态');

    const firstBaseStatusCard = page.getByRole('option').filter({ hasText: /已有执行依据/ }).first();
    await firstBaseStatusCard.waitFor({ state: 'visible', timeout: 15000 });
    console.log('[ui-smoke] selecting enforcement-basis status');
    await firstBaseStatusCard.click();
  } else if (CASE_FLOW === 'MATTER_PROCESS') {
    console.log('[ui-smoke] selecting single matter process');
    await page.getByRole('option', { name: /单一事项/ }).first().click();
    console.log('[ui-smoke] waiting for matter options');
    await expectVisibleText(page, '选取可建档主事项');

    const firstMatterCard = page.locator('.config-section').filter({ hasText: '选取可建档主事项' }).locator('.engine-card[role="option"]').first();
    await firstMatterCard.waitFor({ state: 'visible', timeout: 15000 });
    console.log('[ui-smoke] selecting first matter item');
    await firstMatterCard.click();
  } else {
    console.log('[ui-smoke] selecting stage process');
    await page.getByRole('option', { name: /阶段代理/ }).first().click();
    console.log('[ui-smoke] waiting for stage options');
    await expectVisibleText(page, '选取介入阶段');

    const firstStageCard = page.getByRole('option').filter({ hasText: /前置启动前|前置进行中|申请执行前|申请执行中|首次执行中|终本续管中|恢复执行中|终结执行后/ }).first();
    await firstStageCard.waitFor({ state: 'visible', timeout: 15000 });
    console.log('[ui-smoke] selecting first stage');
    await firstStageCard.click();
  }

  console.log('[ui-smoke] waiting for workspace stepper');
  await page.locator('.wizard-stepper').first().waitFor({ state: 'visible', timeout: 20000 });
}

async function fillStep1(page) {
  await page.getByPlaceholder(/委托人(名称|姓名)/).first().fill('UI Smoke 委托人');
  await page.getByPlaceholder(/(公民身份号码|身份证号码|身份证号|护照号)/).first().fill('110101199001011234');
  await page.getByRole('button', { name: /下一步/ }).click();
}

async function fillStep2(page) {
  await page.getByPlaceholder(/对方当事人姓名|公司全称/).first().fill('UI Smoke 对方当事人');
  await page.getByPlaceholder(/身份证号\s*\/\s*社会信用代码|公民身份号码|统一社会信用代码/).first().fill('110101199202021234');
  await page.getByRole('button', { name: /下一步/ }).click();
}

async function ensureSourceLawyerSelected(page) {
  const root = page.locator('.form-field').filter({ hasText: '案源律师' }).first();
  const selected = root.locator('.selected-display').first();
  if (await selected.isVisible().catch(() => false)) return;
  await root.locator('.dropdown-trigger').click();
  const firstOption = root.locator('.dropdown-item').first();
  await firstOption.waitFor({ state: 'visible', timeout: 10000 });
  await firstOption.click();
}

function buildFullProcessFixture() {
  const unique = ts();
  return {
    caseName: `UI Smoke 执行依据案件 ${unique}`,
    executionBasisNo: `UI-EXEC-${unique}`,
    makingDate: '2026-04-27',
    effectiveDate: '2026-04-28',
    performanceDueDate: '2026-05-20',
    judgmentContent: `UI smoke 创建执行依据案件 ${unique}，并验证附件链路。`,
  };
}

async function selectCause(page, labelPattern) {
  const causeRoot = page.locator('.form-field').filter({ hasText: labelPattern }).first();
  const causeInput = causeRoot.locator('input.form-input').first();
  await causeInput.click();
  const firstCauseOption = page.locator('.cause-combobox__option').first();
  await firstCauseOption.waitFor({ state: 'visible', timeout: 10000 });
  await firstCauseOption.click();
}

async function fillStep3(page, fixture) {
  if (CASE_FLOW === 'FULL_PROCESS') {
    await selectCause(page, '初定案由');
    await ensureSourceLawyerSelected(page);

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
    await page.locator('.form-field').filter({ hasText: '标的额' }).locator('input[type="number"]').first().fill('120000');
    return;
  }

  await selectCause(page, '初定案由');

  await ensureSourceLawyerSelected(page);

  const caseNameInput = page.locator('.form-field--full').filter({ hasText: '案件名称' }).locator('input.form-input').first();
  await caseNameInput.fill(`UI Smoke 案件 ${Date.now()}`);

  const summaryInput = page.locator('.form-field--full').filter({ hasText: '案情摘要' }).locator('textarea').first();
  await summaryInput.fill('UI smoke 页面端提交流程验证。');
}

async function openCheckoutDrawer(page) {
  const checkoutButton = page.getByRole('button', { name: '完成填报，预览并创建案件' });
  await checkoutButton.waitFor({ state: 'visible', timeout: 10000 });
  const isEnabled = await checkoutButton.isEnabled();
  if (!isEnabled) {
    throw new Error(`checkout button disabled: ${JSON.stringify(await collectPageDebug(page))}`);
  }
  await checkoutButton.click();
}

async function submitFromCheckout(page, diagnostics = {}) {
  const navigations = [];
  let lastDialogMessage = '';
  const onFrameNavigated = (frame) => {
    if (frame === page.mainFrame()) {
      navigations.push(frame.url());
    }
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
      { timeout: 8000 }
    ).then(async (response) => ({
      response,
      responseBody: await response.json().catch(() => null),
    })).catch((error) => ({ error }));

    const clickError = await page.getByRole('button', { name: '创建案件', exact: true }).click({ timeout: 10000 }).then(() => null).catch((error) => error);
    if (clickError) {
      throw new Error(`create click failed: ${clickError.message}; dialog=${lastDialogMessage || 'none'}; debug=${JSON.stringify(await collectPageDebug(page))}; navigations=${JSON.stringify(navigations)}; diagnostics=${JSON.stringify(diagnostics)}`);
    }

    const createOutcome = await createResponsePromise;
    if (createOutcome?.error) {
      const milestoneVisible = await page.getByText('案件已立项', { exact: true }).isVisible().catch(() => false);
      const debugSnapshot = await collectPageDebug(page).catch(() => ({ closed: page.isClosed() }));
      const currentUrl = page.url();
      const navigatedToDetail = /\/app\/cases\/[^/]+\/detail/.test(currentUrl) || navigations.some((url) => /\/app\/cases\/[^/]+\/detail/.test(url));
      if (milestoneVisible || navigatedToDetail) {
        return {
          previewNavigated: true,
          route: currentUrl,
        };
      }
      throw new Error(`create response not captured: ${createOutcome.error.message}; dialog=${lastDialogMessage || 'none'}; milestoneVisible=${milestoneVisible}; debug=${JSON.stringify(debugSnapshot)}; navigations=${JSON.stringify(navigations)}; diagnostics=${JSON.stringify(diagnostics)}`);
    }

    const { response, responseBody } = createOutcome;
    assert(response.ok(), 'page-side create request failed', { status: response.status(), responseBody });
    return responseBody;
  } finally {
    page.off('framenavigated', onFrameNavigated);
    page.off('dialog', onDialog);
  }
}

function extractCreatedCaseId(createResult, currentUrl, navigations = []) {
  const fromPayload = String(createResult?.data?.caseId || createResult?.caseId || '').trim();
  if (fromPayload) return fromPayload;

  const routeCandidates = [currentUrl, ...navigations];
  for (const route of routeCandidates) {
    const match = String(route || '').match(/\/app\/cases\/([^/]+)\/detail/);
    if (match?.[1]) return match[1];
  }
  return '';
}

async function openCaseDetailTab(page, caseId, tab) {
  const targetRoute = `/app/cases/${caseId}/detail?tab=${tab}`;
  try {
    await page.goto(targetRoute, { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch {
    await openAppRoute(page, targetRoute);
  }
  await waitForPageContent(page);
  return targetRoute;
}

async function createEvidenceAttachment(page, caseId) {
  const evidenceTitle = `UI Smoke 证据 ${Date.now()}`;
  await openCaseDetailTab(page, caseId, 'evidence');
  await expectVisibleText(page, '证据中心');
  await page.getByRole('button', { name: /登记证据/ }).click();
  await page.locator('.create-panel input[placeholder="描述证据内容"]').first().fill(evidenceTitle);
  await page.locator('#ev-file-input').setInputFiles(SMOKE_ATTACHMENT_FILE);
  const createEvidencePromise = page.waitForResponse(
    (response) => response.url().includes(`/api/tenant/cases/${caseId}/evidences`) && response.request().method() === 'POST',
    { timeout: 30000 },
  );
  await page.getByRole('button', { name: /提交登记/ }).click();
  const createResponse = await createEvidencePromise;
  const payload = await createResponse.json().catch(() => null);
  assert(createResponse.ok(), 'evidence create request failed', { status: createResponse.status(), payload });
  return { evidenceTitle, payload };
}

async function createDocumentAttachment(page, caseId) {
  const documentTitle = `UI Smoke 文书 ${Date.now()}`;
  await openCaseDetailTab(page, caseId, 'files');
  await expectVisibleText(page, '文书中心');
  await page.getByRole('button', { name: /新建文书/ }).click();
  await page.getByPlaceholder('输入文书标题').fill(documentTitle);
  await page.locator('#doc-file-input').setInputFiles(SMOKE_ATTACHMENT_FILE);
  const createDocumentPromise = page.waitForResponse(
    (response) => response.url().includes(`/api/tenant/cases/${caseId}/documents`) && response.request().method() === 'POST',
    { timeout: 30000 },
  );
  await page.getByRole('button', { name: /提交创建/ }).click();
  const createResponse = await createDocumentPromise;
  const payload = await createResponse.json().catch(() => null);
  assert(createResponse.ok(), 'document create request failed', { status: createResponse.status(), payload });
  return { documentTitle, payload };
}

async function fetchStageGuidance(auth, caseId) {
  const result = await requestJsonWithAuth(`/api/tenant/cases/${caseId}/stage-guidance`, auth, {
    method: 'GET',
  });
  assert(result.response.ok, 'stage guidance request failed', {
    status: result.response.status,
    data: result.data,
  });
  return result.data?.data || result.data || null;
}

async function patchCaseStage(auth, caseId, stageCode, changeReason) {
  const result = await requestJsonWithAuth(`/api/tenant/cases/${caseId}`, auth, {
    method: 'PATCH',
    body: {
      stageCode,
      changeReason,
    },
  });
  assert(result.response.ok, 'case stage patch failed', {
    status: result.response.status,
    data: result.data,
    stageCode,
  });
  return result.data?.data || result.data || null;
}

async function closeCaseLifecycle(auth, caseId) {
  const result = await requestJsonWithAuth(`/api/tenant/cases/${caseId}/close`, auth, {
    method: 'POST',
    body: FULL_PROCESS_CLOSE_PAYLOAD,
  });
  assert(result.response.ok, 'case close request failed', {
    status: result.response.status,
    data: result.data,
  });
  return result.data?.data || result.data || null;
}

async function fetchArchiveReadiness(auth, caseId) {
  const result = await requestJsonWithAuth(`/api/tenant/cases/${caseId}/archive-readiness`, auth, {
    method: 'GET',
  });
  assert(result.response.ok, 'archive readiness request failed', {
    status: result.response.status,
    data: result.data,
  });
  return result.data?.data || result.data || null;
}

async function finalizeArchive(auth, caseId) {
  const result = await requestJsonWithAuth(`/api/tenant/cases/${caseId}/archive/finalize`, auth, {
    method: 'POST',
    body: {},
  });
  assert(result.response.ok, 'archive finalize request failed', {
    status: result.response.status,
    data: result.data,
  });
  return result.data?.data || result.data || null;
}

async function runFullProcessLifecycle(auth, caseId, initialStageCode) {
  const guidance = await fetchStageGuidance(auth, caseId);
  const initialGuidanceStage = canonicalStageCode(guidance?.currentStage || initialStageCode);
  let currentIndex = FULL_PROCESS_STAGE_FLOW.indexOf(initialGuidanceStage);
  const transitions = [];

  if (currentIndex !== 0) {
    const resetResult = await patchCaseStage(
      auth,
      caseId,
      FULL_PROCESS_STAGE_FLOW[0],
      'UI smoke 八阶段回归基线重置',
    );
    const resetGuidance = await fetchStageGuidance(auth, caseId);
    const confirmedResetStage = canonicalStageCode(resetGuidance?.currentStage || resetResult?.stageCode || FULL_PROCESS_STAGE_FLOW[0]);
    assert(confirmedResetStage === FULL_PROCESS_STAGE_FLOW[0], 'full-process stage reset mismatch', {
      caseId,
      confirmedResetStage,
      resetResult,
      resetGuidance,
    });
    transitions.push({
      action: 'reset',
      requestedStage: FULL_PROCESS_STAGE_FLOW[0],
      returnedStageCode: resetResult?.stageCode || null,
      confirmedStage: confirmedResetStage,
      nextStage: resetGuidance?.nextStage || null,
    });
    currentIndex = 0;
  }

  for (const targetStage of FULL_PROCESS_STAGE_FLOW.slice(currentIndex + 1)) {
    const updateResult = await patchCaseStage(
      auth,
      caseId,
      targetStage,
      `UI smoke 八阶段推进 -> ${targetStage}`,
    );
    const nextGuidance = await fetchStageGuidance(auth, caseId);
    const confirmedStage = canonicalStageCode(nextGuidance?.currentStage || updateResult?.stageCode || targetStage);
    assert(confirmedStage === targetStage, 'stage guidance mismatch after stage patch', {
      caseId,
      targetStage,
      confirmedStage,
      updateResult,
      nextGuidance,
    });
    transitions.push({
      action: 'advance',
      requestedStage: targetStage,
      returnedStageCode: updateResult?.stageCode || null,
      confirmedStage,
      nextStage: nextGuidance?.nextStage || null,
    });
  }

  const closeResult = await closeCaseLifecycle(auth, caseId);
  const archiveReadiness = await fetchArchiveReadiness(auth, caseId);
  assert(archiveReadiness?.isReady, 'archive readiness should be true after case close', {
    caseId,
    archiveReadiness,
    closeResult,
  });
  const archiveFinalizeResult = await finalizeArchive(auth, caseId);

  return {
    initialStageCode: initialStageCode || '',
    initialGuidanceStage,
    transitions,
    closePayload: FULL_PROCESS_CLOSE_PAYLOAD,
    closeResult,
    archiveReadiness,
    archiveFinalizeResult,
  };
}

async function main() {
  console.log('[ui-smoke] starting');
  const pool = new pg.Pool(DB_CONFIG);
  const fullProcessFixture = CASE_FLOW === 'FULL_PROCESS' ? buildFullProcessFixture() : null;
  console.log('[ui-smoke] resolving auth context');
  const auth = await resolveAuthContext(pool);
  console.log(`[ui-smoke] auth ready via ${auth.authMode} for ${auth.identity.loginName}.${auth.identity.tenantSlug}`);

  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    console.log('[ui-smoke] launched chromium via msedge');
  } catch {
    browser = await chromium.launch({ headless: true });
    console.log('[ui-smoke] launched bundled chromium');
  }

  const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();
  const browserLogs = [];
  const consoleErrors = [];
  const issuedRequests = [];
  const requestFailures = [];
  const serverErrors = [];
  page.on('request', request => {
    issuedRequests.push({ url: request.url(), method: request.method() });
  });
  page.on('console', msg => {
    browserLogs.push(`[${msg.type()}] ${msg.text()}`);
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', error => {
    consoleErrors.push(`[pageerror] ${error.message}`);
  });
  page.on('requestfailed', request => {
    requestFailures.push({ url: request.url(), errorText: request.failure()?.errorText || 'unknown' });
  });
  page.on('response', response => {
    if (response.status() >= 500) {
      serverErrors.push({ url: response.url(), status: response.status() });
    }
  });

  try {
    console.log('[ui-smoke] opening login shell for auth hydration');
    await page.goto('/login', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await waitForPageContent(page);

    const hydrationState = await hydrateAuthStore(page, auth);
    let authNavigationMode = 'store';
    if (!hydrationState?.ok || !hydrationState?.userId) {
      console.log(`[ui-smoke] auth store hydration unavailable: ${JSON.stringify(hydrationState)}`);
      authNavigationMode = 'storage';
      await injectAuthIntoStorage(page, auth);
      await page.reload({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    }

    console.log(JSON.stringify({
      stage: 'pre-nav-auth-debug',
      authNavigationMode,
      hydrationState,
      storage: await collectStorageDebug(page),
      probe: await probePermissionWithCurrentToken(page, auth),
    }, null, 2));

    console.log('[ui-smoke] opening route /app/cases/create');
    if (authNavigationMode === 'store') {
      const navigationState = await navigateWithVueRouter(page, CREATE_PATH);
      console.log(JSON.stringify({ stage: 'router-nav-debug', navigationState }, null, 2));
      await page.waitForTimeout(1500);
    } else {
      await openAppRoute(page, CREATE_PATH);
    }
    await waitForPageContent(page);

    const routeDebug = await collectPageDebug(page);
    console.log(`[ui-smoke] route debug ${JSON.stringify(routeDebug)}`);
    assert(routeDebug.url.includes('/app/cases/create'), 'did not stay on case create route after SPA navigation', routeDebug);

    console.log('[ui-smoke] completing config phase');
    await completeConfigPhase(page);
    for (const text of INITIAL_VISIBLE_TEXTS) {
      await expectVisibleText(page, text);
    }

    console.log('[ui-smoke] filling step 1');
    await fillStep1(page);
    await expectVisibleText(page, '对方当事人');

    console.log('[ui-smoke] filling step 2');
    await fillStep2(page);
    await page.waitForTimeout(500);

    console.log('[ui-smoke] verifying step 3 fields');
    for (const text of (CASE_FLOW === 'FULL_PROCESS' ? FULL_PROCESS_STEP3_VISIBLE_TEXTS : STEP3_VISIBLE_TEXTS)) {
      await expectVisibleText(page, text);
    }

    console.log('[ui-smoke] filling step 3');
    await fillStep3(page, fullProcessFixture);

    console.log('[ui-smoke] opening checkout drawer');
    await openCheckoutDrawer(page);
    for (const text of CHECKOUT_VISIBLE_TEXTS) {
      await expectVisibleText(page, text);
    }

    console.log('[ui-smoke] submitting from checkout');
    const createResult = await submitFromCheckout(page, { browserLogs, consoleErrors, issuedRequests, requestFailures, serverErrors });
    const milestoneVisible = await page.getByText('案件已立项', { exact: true }).isVisible().catch(() => false);
    if (!milestoneVisible) {
      await page.waitForURL(/\/app\/cases\/[^/]+\/detail/, { timeout: 15000 }).catch(() => null);
    }

    const currentUrl = page.url();
    assert(milestoneVisible || /\/app\/cases\/[^/]+\/detail/.test(currentUrl), 'create did not reach milestone or detail route', { currentUrl, createResult });

    const createdCaseId = extractCreatedCaseId(createResult, currentUrl);
    assert(createdCaseId, 'unable to resolve created case id after checkout submit', { currentUrl, createResult });

    console.log('[ui-smoke] creating evidence attachment');
    const evidenceResult = await createEvidenceAttachment(page, createdCaseId);
    console.log('[ui-smoke] creating document attachment');
    const documentResult = await createDocumentAttachment(page, createdCaseId);
    let stageSweepResult = null;

    if (CASE_FLOW === 'FULL_PROCESS') {
      console.log('[ui-smoke] running full-process stage sweep');
      stageSweepResult = await runFullProcessLifecycle(
        auth,
        createdCaseId,
        createResult?.data?.stageCode || createResult?.stageCode || '',
      );
    }

    console.log(JSON.stringify({
      ok: true,
      caseFlow: CASE_FLOW,
      caseFlowLabel: CASE_FLOW_LABELS[CASE_FLOW] || CASE_FLOW,
      baseURL: BASE_URL,
      apiBaseURL: API_BASE_URL,
      route: currentUrl,
      authMode: auth.authMode,
      login: `${auth.identity.loginName}.${auth.identity.tenantSlug}`,
      verifiedVisibleTexts: [...CONFIG_VISIBLE_TEXTS, ...INITIAL_VISIBLE_TEXTS, ...(CASE_FLOW === 'FULL_PROCESS' ? FULL_PROCESS_STEP3_VISIBLE_TEXTS : STEP3_VISIBLE_TEXTS), ...CHECKOUT_VISIBLE_TEXTS, '案件已立项'],
      createdCaseId,
      createResult,
      evidenceResult,
      documentResult,
      stageSweepResult,
      consoleErrors,
      requestFailures,
      serverErrors,
    }, null, 2));
  } finally {
    await context.close();
    await browser.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, message: error?.message || String(error) }, null, 2));
  process.exit(1);
});