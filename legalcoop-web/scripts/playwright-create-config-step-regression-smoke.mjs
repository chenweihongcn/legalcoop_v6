import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

loadEnvFile(path.join(__dirname, '..', '.env'));
loadEnvFile(path.join(__dirname, '..', '..', 'legalcoop-api-node', '.env'));

const BASE_URL = String(process.env.PW_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:5173').trim();
const API_BASE_URL = String(process.env.PW_API_BASE_URL || process.env.API_BASE_URL || 'http://127.0.0.1:3000').trim();
const LOGIN_NAME = String(process.env.PW_LOGIN_NAME || process.env.LOGIN_USERNAME || 'test').trim();
const TENANT_SLUG = String(process.env.PW_TENANT_SLUG || process.env.LOGIN_TENANT_SLUG || 'test').trim();
const PASSWORD = String(process.env.PW_PASSWORD || process.env.LOGIN_PASSWORD || '123456').trim();
const CREATE_URL = new URL('/app/cases/create', BASE_URL).toString();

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

function buildLoginCandidates() {
  assert(LOGIN_NAME, 'PW_LOGIN_NAME / LOGIN_USERNAME is required');
  const candidates = [LOGIN_NAME];
  if (!TENANT_SLUG) return candidates;

  const tenantSuffix = `.${TENANT_SLUG}`;
  if (LOGIN_NAME.endsWith(tenantSuffix)) {
    const rawLoginName = LOGIN_NAME.slice(0, -tenantSuffix.length).trim();
    if (rawLoginName) {
      candidates.unshift(rawLoginName);
    }
  } else if (!LOGIN_NAME.includes('.')) {
    candidates.push(`${LOGIN_NAME}.${TENANT_SLUG}`);
  }

  return Array.from(new Set(candidates.filter(Boolean)));
}

function extractAccessToken(body) {
  return body?.accessToken || body?.data?.accessToken || body?.token || body?.data?.token || '';
}

function extractRefreshToken(body) {
  return body?.refreshToken || body?.data?.refreshToken || '';
}

async function loginByApi() {
  const loginCandidates = buildLoginCandidates();
  let lastFailure = null;

  for (const loginName of loginCandidates) {
    const response = await fetch(new URL('/api/auth/login', API_BASE_URL), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: loginName,
        identifier: loginName,
        password: PASSWORD,
        tenantSlug: TENANT_SLUG,
      }),
    });
    const body = await response.json().catch(() => null);
    const accessToken = String(extractAccessToken(body) || '').trim();
    const refreshToken = String(extractRefreshToken(body) || '').trim();

    if (response.ok && accessToken) {
      return {
        accessToken,
        refreshToken,
        loginName,
        tenantSlug: TENANT_SLUG,
        status: response.status,
      };
    }

    lastFailure = {
      loginName,
      status: response.status,
      body,
    };
  }

  assert(false, 'local API login failed', {
    loginCandidates,
    lastFailure,
  });
}

function buildLocalStorageEntries(auth) {
  const entries = [
    { name: 'lc_token', value: auth.accessToken },
    { name: 'lc_must_reset_password', value: '0' },
  ];
  if (auth.refreshToken) {
    entries.push({ name: 'lc_refresh_token', value: auth.refreshToken });
  }
  if (auth.tenantSlug) {
    entries.push({ name: 'lc_last_tenant', value: auth.tenantSlug });
  }
  return entries;
}

async function launchBrowser() {
  try {
    return {
      browser: await chromium.launch({ channel: 'msedge', headless: true }),
      browserMode: 'msedge',
    };
  } catch {
    return {
      browser: await chromium.launch({ headless: true }),
      browserMode: 'chromium',
    };
  }
}

function trackRuntime(page, issues) {
  const seenApiErrors = new Set();
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error') issues.consoleErrors.push(text);
    if (message.type() === 'warning' && /\[Vue warn\]/.test(text)) issues.vueWarnings.push(text);
  });
  page.on('pageerror', (error) => {
    issues.pageErrors.push(error.message);
  });
  page.on('response', (response) => {
    const url = response.url();
    const status = response.status();
    if (!url.includes('/api/') || status < 400) return;
    const key = `${status}:${url}`;
    if (seenApiErrors.has(key)) return;
    seenApiErrors.add(key);
    issues.apiErrors.push({ status, url });
  });
}

function card(page, title) {
  return page.locator('.engine-card').filter({ has: page.locator('.engine-card__title', { hasText: title }) }).first();
}

async function assertNoObjectObject(page, label) {
  const text = await page.locator('body').innerText();
  assert(!text.includes('[object Object]'), `[object Object] detected at ${label}`);
}

async function readCaseIntakeState(page) {
  return page.evaluate(async () => {
    const root = document.querySelector('#app');
    const app = root && root.__vue_app__;
    if (!app) return { ok: false, reason: 'missing-app' };
    const pinia = app.config?.globalProperties?.$pinia || app._context?.provides?.pinia || null;
    const mod = await import('/src/stores/caseIntake.ts');
    const store = pinia ? mod.useCaseIntakeStore(pinia) : mod.useCaseIntakeStore();
    return {
      ok: true,
      phase: store.phase,
      configLocked: !!store.configLocked,
      config: JSON.parse(JSON.stringify(store.config)),
    };
  });
}

async function openCreate(page) {
  await page.goto(CREATE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByRole('heading', { name: '新建案件' })).toBeVisible();
  await expect(page.getByRole('button', { name: /返回我的案件/ })).toBeVisible();
  assert(!page.url().includes('/login'), 'unexpected login redirect while opening create page', { url: page.url() });
  await assertNoObjectObject(page, 'openCreate');
}

async function waitForStep1(page) {
  await expect(page.getByRole('heading', { name: /确定建档通道/ })).toBeVisible();
  await assertNoObjectObject(page, 'step1');
}

async function waitForStep2(page) {
  await expect(page.getByRole('heading', { name: /选择当前程序节点/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '修改建档通道' })).toBeVisible();
  await assertNoObjectObject(page, 'step2');
}

async function waitForStep3(page) {
  await expect(page.getByRole('heading', { name: /选取可建档主事项/ })).toBeVisible();
  await assertNoObjectObject(page, 'step3');
}

async function waitForWorkspace(page) {
  await expect(page.getByRole('button', { name: '解锁重新配置' }).first()).toBeVisible();
  assert(!page.url().includes('/login'), 'unexpected login redirect while in workspace', { url: page.url() });
  await assertNoObjectObject(page, 'workspace');
}

async function unlockToConfig(page) {
  await page.getByRole('button', { name: '解锁重新配置' }).first().click();
  await expect(page.getByRole('button', { name: '确认解锁' })).toBeVisible();
  await page.getByRole('button', { name: '确认解锁' }).click();
  await waitForStep2(page);
}

async function runPath1(page) {
  await openCreate(page);
  await waitForStep1(page);
  await card(page, '阶段代理').click();
  await waitForStep2(page);

  const result = {
    stayedOnCreatePage: page.url().includes('/app/cases/create'),
    modifyChannelVisible: await page.getByRole('button', { name: '修改建档通道' }).isVisible(),
  };

  await page.getByRole('button', { name: '修改建档通道' }).click();
  await waitForStep1(page);

  result.stageStillHighlighted = (await card(page, '阶段代理').getAttribute('aria-selected')) === 'true';
  result.unlockDialogNotShown = (await page.getByRole('button', { name: '确认解锁' }).count()) === 0;
  result.backButtonVisible = await page.getByRole('button', { name: /返回我的案件/ }).isVisible();

  await page.getByRole('button', { name: /返回我的案件/ }).click();
  await page.waitForURL(/\/app\/cases(?:\?.*)?$/, { timeout: 10000 }).catch(() => {});
  result.backButtonExitedFlow = /\/app\/cases(?:\?.*)?$/.test(page.url());
  result.backButtonExitUrl = page.url();
  await assertNoObjectObject(page, 'path1-back-button');

  return result;
}

async function runPath2(page) {
  await openCreate(page);
  await card(page, '阶段代理').click();
  await waitForStep2(page);
  await card(page, '诉讼中').click();
  await waitForWorkspace(page);

  const workspaceState = await readCaseIntakeState(page);
  await unlockToConfig(page);
  await page.getByRole('button', { name: '修改建档通道' }).click();
  await waitForStep1(page);

  const stageCardStillSelected = (await card(page, '阶段代理').getAttribute('aria-selected')) === 'true';
  await card(page, '阶段代理').click();
  await waitForStep2(page);

  const finalState = await readCaseIntakeState(page);
  const litigationCardSelected = (await card(page, '诉讼中').getAttribute('aria-selected')) === 'true';

  return {
    autoEnteredWorkspace: workspaceState.ok && workspaceState.phase === 'WORKSPACE',
    currentProcedureNodeBeforeUnlock: workspaceState.ok ? workspaceState.config.currentProcedureNode || null : null,
    stageStillHighlightedAfterBack: stageCardStillSelected,
    currentProcedureNodeRetained: finalState.ok && finalState.config.currentProcedureNode === 'LITIGATION_ACTIVE',
    litigationCardStillSelected: litigationCardSelected,
  };
}

async function runPath3(page) {
  await openCreate(page);
  await card(page, '阶段代理').click();
  await waitForStep2(page);
  await card(page, '诉讼中').click();
  await waitForWorkspace(page);

  await unlockToConfig(page);
  await page.getByRole('button', { name: '修改建档通道' }).click();
  await waitForStep1(page);
  await card(page, '全流程代理').click();
  await waitForStep2(page);

  const state = await readCaseIntakeState(page);

  return {
    currentProcedureNodeCleared: state.ok && !state.config.currentProcedureNode,
    currentTrackCodeCleared: state.ok && !state.config.currentTrackCode,
    executionProcedureStatusCleared: state.ok && !state.config.executionProcedureStatus,
    baseStatusCleared: state.ok && !state.config.baseStatus,
    agencyStageCleared: state.ok && !state.config.agencyStage,
    processEntryStageCleared: state.ok && !state.config.processEntryStage,
    litigationDisabled: (await card(page, '诉讼中').getAttribute('aria-disabled')) === 'true',
    litigationNotSelected: (await card(page, '诉讼中').getAttribute('aria-selected')) !== 'true',
  };
}

async function runPath4(page) {
  await openCreate(page);
  await card(page, '单一事项').click();
  await waitForStep2(page);
  await card(page, '专项服务中 / 无独立程序节点').click();
  await waitForStep3(page);

  const matterSection = page.locator('section.config-section').filter({ has: page.getByRole('heading', { name: /选取可建档主事项/ }) }).first();
  const firstMatterCard = matterSection.locator('.engine-card').first();
  const selectedMatterTitle = (await firstMatterCard.locator('.engine-card__title').innerText()).trim();
  await firstMatterCard.click();
  await waitForWorkspace(page);

  const workspaceState = await readCaseIntakeState(page);
  await unlockToConfig(page);
  await page.getByRole('button', { name: '修改建档通道' }).click();
  await waitForStep1(page);
  await card(page, '阶段代理').click();
  await waitForStep2(page);
  await expect(page.getByRole('heading', { name: /选取可建档主事项/ })).toHaveCount(0, { timeout: 3000 });

  const finalState = await readCaseIntakeState(page);
  return {
    selectedMatterTitle,
    matterPresentBeforeChange: workspaceState.ok && Array.isArray(workspaceState.config.mainItemCodes) && workspaceState.config.mainItemCodes.length === 1,
    agencyMatterCleared: finalState.ok && !finalState.config.agencyMatter,
    mainItemCodesCleared: finalState.ok && Array.isArray(finalState.config.mainItemCodes) && finalState.config.mainItemCodes.length === 0,
    mainItemCodeCleared: finalState.ok && !finalState.config.mainItemCode,
    subItemCodesCleared: finalState.ok && Array.isArray(finalState.config.subItemCodes) && finalState.config.subItemCodes.length === 0,
    currentProcedureNodeCleared: finalState.ok && !finalState.config.currentProcedureNode,
    step3Disappeared: (await page.getByRole('heading', { name: /选取可建档主事项/ }).count()) === 0,
    backOnStageStep2: await page.getByRole('heading', { name: /选择当前程序节点/ }).isVisible(),
  };
}

async function runPath5(page) {
  await openCreate(page);
  await card(page, '全流程代理').click();
  await waitForStep2(page);
  await expect(page.locator('section.config-section button').filter({ hasText: '下一步' })).toHaveCount(0);
  await card(page, '前端处置 / 尚未立案').click();
  await waitForWorkspace(page);

  const workspaceState = await readCaseIntakeState(page);
  return {
    autoEnteredWorkspace: workspaceState.ok && workspaceState.phase === 'WORKSPACE',
    noConfigNextButton: true,
    modifyChannelHiddenInWorkspace: (await page.getByRole('button', { name: '修改建档通道' }).count()) === 0,
    backButtonStillVisible: await page.getByRole('button', { name: /返回我的案件/ }).isVisible(),
  };
}

function assertPathResult(name, result, requiredKeys) {
  for (const key of requiredKeys) {
    assert(result[key], `${name} failed at ${key}`, result);
  }
}

async function main() {
  const auth = await loginByApi();
  const { browser, browserMode } = await launchBrowser();
  const appOrigin = new URL(BASE_URL).origin;
  const localStorageEntries = buildLocalStorageEntries(auth);
  const issues = {
    consoleErrors: [],
    vueWarnings: [],
    pageErrors: [],
    apiErrors: [],
  };

  try {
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
    trackRuntime(page, issues);

    const path1 = await runPath1(page);
    const path2 = await runPath2(page);
    const path3 = await runPath3(page);
    const path4 = await runPath4(page);
    const path5 = await runPath5(page);

    assertPathResult('path1', path1, ['stayedOnCreatePage', 'modifyChannelVisible', 'stageStillHighlighted', 'unlockDialogNotShown', 'backButtonVisible', 'backButtonExitedFlow']);
    assertPathResult('path2', path2, ['autoEnteredWorkspace', 'stageStillHighlightedAfterBack', 'currentProcedureNodeRetained', 'litigationCardStillSelected']);
    assertPathResult('path3', path3, ['currentProcedureNodeCleared', 'currentTrackCodeCleared', 'executionProcedureStatusCleared', 'baseStatusCleared', 'agencyStageCleared', 'processEntryStageCleared', 'litigationDisabled', 'litigationNotSelected']);
    assertPathResult('path4', path4, ['matterPresentBeforeChange', 'agencyMatterCleared', 'mainItemCodesCleared', 'mainItemCodeCleared', 'subItemCodesCleared', 'currentProcedureNodeCleared', 'step3Disappeared', 'backOnStageStep2']);
    assertPathResult('path5', path5, ['autoEnteredWorkspace', 'noConfigNextButton', 'modifyChannelHiddenInWorkspace', 'backButtonStillVisible']);

    assert(issues.consoleErrors.length === 0, 'console errors detected during smoke', issues.consoleErrors);
    assert(issues.vueWarnings.length === 0, 'Vue warnings detected during smoke', issues.vueWarnings);
    assert(issues.pageErrors.length === 0, 'page errors detected during smoke', issues.pageErrors);
    assert(issues.apiErrors.length === 0, 'API 4xx/5xx detected during smoke', issues.apiErrors);

    const summary = {
      loginMode: 'api-login-and-localStorage-injection',
      browserMode,
      auth: {
        loginName: auth.loginName,
        tenantSlug: auth.tenantSlug,
        status: auth.status,
      },
      paths: {
        path1,
        path2,
        path3,
        path4,
        path5,
      },
      issues,
    };
    console.log(JSON.stringify(summary, null, 2));
    await context.close();
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error('[config-step-smoke] failed');
  console.error(error?.stack || error);
  process.exit(1);
});