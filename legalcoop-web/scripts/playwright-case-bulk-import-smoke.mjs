import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';
import XLSX from 'xlsx';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BASE_URL = process.env.PW_BASE_URL || 'http://127.0.0.1:5173';
const API_BASE_URL = process.env.PW_API_BASE_URL || 'http://127.0.0.1:3000';
const JWT_SECRET = String(process.env.JWT_SECRET || 'LocalSmokeJwtSecret_20260508_1234567890abcd').trim();
const IMPORT_USERNAME = String(process.env.PW_IMPORT_USERNAME || '').trim();
const IMPORT_PASSWORD = String(process.env.PW_IMPORT_PASSWORD || '').trim();
const NO_PERMISSION_USERNAME = String(process.env.PW_NO_PERMISSION_USERNAME || '').trim();
const NO_PERMISSION_PASSWORD = String(process.env.PW_NO_PERMISSION_PASSWORD || '').trim();
const OTHER_TENANT_USERNAME = String(process.env.PW_OTHER_TENANT_USERNAME || '').trim();
const OTHER_TENANT_PASSWORD = String(process.env.PW_OTHER_TENANT_PASSWORD || '').trim();
const OUTPUT_DIR = path.join(__dirname, '.smoke-artifacts', 'case-bulk-import');
const SUMMARY_PATH = path.join(OUTPUT_DIR, 'latest-summary.json');
const ERROR_PATH = path.join(OUTPUT_DIR, 'latest-error.json');
const IMPORT_TENANT_HINT = { tenantId: 'T-LIANGJIAN-001', tenantSlug: 'liangjian', preferredLogins: ['admin'] };
const OTHER_TENANT_HINT = { tenantId: 'T-XZHXKR', tenantSlug: 'test1', preferredLogins: ['admin'] };

const IMPORT_IDENTITY = {
  userId: 'U-1004',
  tenantId: 'T-DEMO-001',
  tenantSlug: 'demo-law-firm',
  loginName: 'zhao',
  displayName: '赵七 (管理员)',
  tenantName: '示例律师事务所',
  roleCode: 'team_admin',
};

const NO_PERMISSION_IDENTITY = {
  userId: 'U-1002',
  tenantId: 'T-DEMO-001',
  tenantSlug: 'demo-law-firm',
  loginName: 'li',
  displayName: '李四 (操作员)',
  tenantName: '示例律师事务所',
  roleCode: 'case_operator',
};

const OTHER_TENANT_IDENTITY = {
  userId: 'U-T-XZHXKR-001',
  tenantId: 'T-XZHXKR',
  tenantSlug: 'test1',
  loginName: 'admin',
  displayName: '管理员',
  tenantName: 'test1',
  roleCode: 'TENANT_TEAM_LEAD',
};

function assert(condition, message, extra) {
  if (condition) return;
  if (extra !== undefined) {
    throw new Error(`${message}: ${JSON.stringify(extra)}`);
  }
  throw new Error(message);
}

function timestamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
}

function decodeJwtPayload(token) {
  const [, payload = ''] = String(token || '').split('.');
  if (!payload) return {};
  const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  try {
    return JSON.parse(Buffer.from(`${normalized}${padding}`, 'base64').toString('utf8'));
  } catch {
    return {};
  }
}

async function loginWithPassword(username, password) {
  const tenantSlug = username.includes('.') ? username.slice(username.indexOf('.') + 1) : '';
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, ...(tenantSlug ? { tenantSlug } : {}) }),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { rawText: text };
  }
  const accessToken = data?.accessToken || data?.data?.accessToken || '';
  assert(response.ok && accessToken, 'credential login failed', { username, status: response.status, body: text.slice(0, 300) });
  return { response, data, accessToken };
}

async function resolveAuth({ username, password, fallbackIdentity, smokePermissions = [] }) {
  if (!username || !password) {
    return buildAuth(fallbackIdentity, smokePermissions);
  }
  const login = await loginWithPassword(username, password);
  const jwtPayload = decodeJwtPayload(login.accessToken);
  const loginName = username.includes('.') ? username.slice(0, username.indexOf('.')) : username;
  const tenantSlug = username.includes('.') ? username.slice(username.indexOf('.') + 1) : '';
  return {
    accessToken: login.accessToken,
    refreshToken: login.data?.refreshToken || login.data?.data?.refreshToken || '',
    identity: {
      userId: String(jwtPayload.sub || jwtPayload.user_id || fallbackIdentity?.userId || '').trim(),
      tenantId: String(jwtPayload.tenant_id || fallbackIdentity?.tenantId || '').trim(),
      tenantSlug: String(jwtPayload.tenant_slug || tenantSlug || fallbackIdentity?.tenantSlug || '').trim(),
      loginName: String(jwtPayload.login_name || loginName || fallbackIdentity?.loginName || '').trim(),
      displayName: String(jwtPayload.display_name || fallbackIdentity?.displayName || loginName || '').trim(),
      tenantName: String(jwtPayload.tenant_name || fallbackIdentity?.tenantName || '').trim(),
      roleCode: String(jwtPayload.role_code || fallbackIdentity?.roleCode || '').trim(),
    },
    smokePermissions,
  };
}

function issueDirectAccessToken(identity) {
  assert(JWT_SECRET.length >= 32, 'JWT_SECRET is required for direct token smoke');
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    sub: identity.userId,
    user_id: identity.userId,
    tenant_id: identity.tenantId,
    tenant_slug: identity.tenantSlug,
    role_code: identity.roleCode,
    display_name: identity.displayName,
    tenant_name: identity.tenantName,
    entry_type: 'TENANT',
    login_type: 'PASSWORD',
    must_reset_password: false,
    iat: nowSec,
    exp: nowSec + 86400,
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

function buildAuth(identity, smokePermissions = []) {
  return {
    accessToken: issueDirectAccessToken(identity),
    refreshToken: '',
    identity,
    smokePermissions,
  };
}

async function apiJson(pathname, options = {}) {
  const params = new URLSearchParams(options.params || {}).toString();
  const url = `${API_BASE_URL}${pathname}${params ? `?${params}` : ''}`;
  const headers = { ...(options.headers || {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body = options.body;
  if (body !== undefined && body !== null && typeof body !== 'string') {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body,
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { rawText: text };
  }
  return { response, data, text };
}

function unwrapListPayload(payload) {
  const source = payload?.data ?? payload;
  if (Array.isArray(source?.records)) return source.records;
  if (Array.isArray(source?.items)) return source.items;
  if (Array.isArray(source?.list)) return source.list;
  if (Array.isArray(source?.content)) return source.content;
  if (Array.isArray(source)) return source;
  return [];
}

async function fetchPermissions(auth) {
  const result = await apiJson('/api/tenant/me/permissions', {
    token: auth.accessToken,
    params: {
      tenantId: auth.identity.tenantId,
      userId: auth.identity.userId,
    },
  });
  const permissionSource = result.data?.data;
  const permissions = Array.isArray(permissionSource)
    ? permissionSource
    : Array.isArray(permissionSource?.permissions)
      ? permissionSource.permissions
      : [];
  return {
    status: result.response.status,
    permissions,
  };
}

async function fetchPermissionSnapshot(auth) {
  const result = await apiJson('/api/tenant/me/permission-snapshot', {
    token: auth.accessToken,
  });
  assert(result.response.ok, 'failed to load permission snapshot', { status: result.response.status, body: result.text.slice(0, 200) });
  return result.data?.data || result.data || {};
}

async function attachCurrentTeam(auth) {
  const snapshot = auth.permissionSnapshot || await fetchPermissionSnapshot(auth);
  const teamIds = Array.isArray(snapshot?.teamIds) ? snapshot.teamIds.map((teamId) => String(teamId || '').trim()).filter(Boolean) : [];
  assert(teamIds.length > 0, 'permission snapshot missing teamIds', snapshot);
  return {
    ...auth,
    currentTeamId: teamIds[0],
    permissionSnapshot: snapshot,
  };
}

async function fetchPlatformTenants() {
  const result = await apiJson('/api/platform/tenants');
  assert(result.response.ok, 'failed to load platform tenant list', { status: result.response.status, body: result.text.slice(0, 200) });
  return unwrapListPayload(result.data).map((item) => ({
    tenantId: String(item?.tenantId || item?.id || '').trim(),
    tenantSlug: String(item?.slug || '').trim(),
    tenantName: String(item?.tenantName || item?.name || '').trim(),
  })).filter((item) => item.tenantId && item.tenantSlug);
}

async function fetchTenantUsersForBootstrap(tenantId) {
  const result = await apiJson(`/api/platform/tenants/${encodeURIComponent(tenantId)}/users`);
  assert(result.response.ok, 'failed to load tenant users for bootstrap', { tenantId, status: result.response.status, body: result.text.slice(0, 200) });
  return unwrapListPayload(result.data).map((item) => ({
    userId: String(item?.userId || '').trim(),
    loginName: String(item?.loginName || '').trim(),
    displayName: String(item?.displayName || '').trim(),
    plainPassword: String(item?.plainPassword || '').trim(),
    roleCode: String(item?.roleCode || '').trim(),
  })).filter((item) => item.userId && item.loginName);
}

async function ensureBootstrapPassword(tenantId, user) {
  if (user.plainPassword) return user.plainPassword;
  const nextPassword = `Smoke${String(tenantId).replace(/[^A-Za-z0-9]/g, '').slice(-6)}${String(user.userId).replace(/[^A-Za-z0-9]/g, '').slice(-6)}!`;
  const result = await apiJson(`/api/platform/tenants/${encodeURIComponent(tenantId)}/users/${encodeURIComponent(user.userId)}/reset-password`, {
    method: 'POST',
    body: {
      newPassword: nextPassword,
      mustResetAfterChange: false,
    },
  });
  assert(result.response.ok, 'failed to reset bootstrap password', { tenantId, userId: user.userId, status: result.response.status, body: result.text.slice(0, 200) });
  return nextPassword;
}

function orderBootstrapUsers(users, preferredLogins = [], excludeUserIds = []) {
  const preferredOrder = new Map(preferredLogins.map((loginName, index) => [loginName, index]));
  const excluded = new Set(excludeUserIds.filter(Boolean));
  return [...users]
    .filter((user) => user.loginName && !excluded.has(user.userId))
    .sort((left, right) => {
      const leftRank = preferredOrder.has(left.loginName) ? preferredOrder.get(left.loginName) : Number.MAX_SAFE_INTEGER;
      const rightRank = preferredOrder.has(right.loginName) ? preferredOrder.get(right.loginName) : Number.MAX_SAFE_INTEGER;
      if (leftRank !== rightRank) return leftRank - rightRank;
      return left.loginName.localeCompare(right.loginName, 'zh-CN');
    });
}

async function bootstrapTenantAuth({ tenantHint, requiredPermission, forbiddenPermission, excludeUserIds = [], requireTeamContext = false }) {
  const platformTenants = await fetchPlatformTenants();
  const tenant = platformTenants.find((item) => item.tenantId === tenantHint.tenantId) || tenantHint;
  assert(tenant.tenantId && tenant.tenantSlug, 'bootstrap tenant hint is invalid', tenantHint);
  const orderedUsers = orderBootstrapUsers(await fetchTenantUsersForBootstrap(tenant.tenantId), tenantHint.preferredLogins || [], excludeUserIds);
  for (const user of orderedUsers) {
    const password = await ensureBootstrapPassword(tenant.tenantId, user);
    const auth = await resolveAuth({
      username: `${user.loginName}.${tenant.tenantSlug}`,
      password,
      fallbackIdentity: {
        userId: user.userId,
        tenantId: tenant.tenantId,
        tenantSlug: tenant.tenantSlug,
        loginName: user.loginName,
        displayName: user.displayName || user.loginName,
        tenantName: tenant.tenantName || tenant.tenantSlug,
        roleCode: user.roleCode,
      },
    });
    const permissions = await fetchPermissions(auth);
    if (permissions.status !== 200) continue;
    if (requiredPermission && !permissions.permissions.includes(requiredPermission)) continue;
    if (forbiddenPermission && permissions.permissions.includes(forbiddenPermission)) continue;
    const permissionSnapshot = requireTeamContext ? await fetchPermissionSnapshot(auth) : null;
    const teamIds = Array.isArray(permissionSnapshot?.teamIds)
      ? permissionSnapshot.teamIds.map((teamId) => String(teamId || '').trim()).filter(Boolean)
      : [];
    if (requireTeamContext && teamIds.length === 0) continue;
    return {
      ...auth,
      smokePermissions: permissions.permissions,
      permissionSnapshot,
      currentTeamId: teamIds[0] || auth.currentTeamId || '',
      identity: {
        ...auth.identity,
        userId: user.userId,
        tenantId: tenant.tenantId,
        tenantSlug: tenant.tenantSlug,
        loginName: user.loginName,
        displayName: user.displayName || auth.identity.displayName || user.loginName,
        tenantName: tenant.tenantName || auth.identity.tenantName,
        roleCode: user.roleCode || auth.identity.roleCode,
      },
      bootstrap: {
        tenantId: tenant.tenantId,
        tenantSlug: tenant.tenantSlug,
        tenantName: tenant.tenantName || '',
        userId: user.userId,
        loginName: user.loginName,
        displayName: user.displayName || user.loginName,
        permissions: permissions.permissions,
      },
    };
  }
  throw new Error(`bootstrap auth not found for tenant ${tenant.tenantId}`);
}

async function fetchStandardMatterNames(auth) {
  const result = await apiJson('/api/tenant/dicts/standard-matters', {
    token: auth.accessToken,
    params: { intakeOnly: 'true' },
  });
  assert(result.response.ok, 'failed to load standard matter catalog', { status: result.response.status, body: result.text.slice(0, 200) });
  const items = Array.isArray(result.data?.data) ? result.data.data : [];
  const names = items.map((item) => String(item?.nameZh || item?.name || '').trim()).filter(Boolean);
  assert(names.length > 0, 'standard matter catalog is empty');
  return names;
}

async function createAuthedPage(browser, auth) {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    acceptDownloads: true,
    viewport: { width: 1440, height: 960 },
  });
  await context.addInitScript(({ accessToken, refreshToken, tenantSlug, currentTeamId }) => {
    localStorage.setItem('lc_token', accessToken);
    localStorage.setItem('lc_must_reset_password', '0');
    if (refreshToken) localStorage.setItem('lc_refresh_token', refreshToken);
    if (tenantSlug) localStorage.setItem('lc_last_tenant', tenantSlug);
    if (currentTeamId) localStorage.setItem('lc_current_team_id', currentTeamId);
  }, {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken || '',
    tenantSlug: auth.identity.tenantSlug || '',
    currentTeamId: auth.currentTeamId || '',
  });
  const page = await context.newPage();
  return { context, page };
}

async function ensurePageTenantContext(page, auth) {
  const state = await page.evaluate(({ accessToken, refreshToken, tenantSlug, currentTeamId }) => {
    localStorage.setItem('lc_token', accessToken);
    localStorage.setItem('lc_must_reset_password', '0');
    if (refreshToken) localStorage.setItem('lc_refresh_token', refreshToken);
    if (tenantSlug) localStorage.setItem('lc_last_tenant', tenantSlug);
    if (currentTeamId) localStorage.setItem('lc_current_team_id', currentTeamId);
    return {
      token: localStorage.getItem('lc_token') || '',
      currentTeamId: localStorage.getItem('lc_current_team_id') || '',
    };
  }, {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken || '',
    tenantSlug: auth.identity.tenantSlug || '',
    currentTeamId: auth.currentTeamId || '',
  });
  assert(state.token === auth.accessToken, 'page localStorage missing access token', state);
  if (auth.currentTeamId) {
    assert(state.currentTeamId === auth.currentTeamId, 'page localStorage missing current team context', state);
  }
}

async function openRoute(page, route) {
  await page.goto('/login', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  await page.goto(route, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  if (!page.url().includes(route)) {
    await page.evaluate((nextRoute) => {
      window.history.pushState({}, '', nextRoute);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, route);
    await page.waitForTimeout(1500);
  }
}

function buildRow(headers, values) {
  return headers.map((header) => String(values[header] ?? '').trim());
}

function replaceFirstSheetRows(templatePath, outputPath, rowMaps, options = {}) {
  const workbook = XLSX.readFile(templatePath, { cellDates: true, raw: false });
  const firstSheetName = workbook.SheetNames[0];
  assert(firstSheetName, 'template workbook missing first sheet');
  const original = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName], { header: 1, raw: false, defval: '' });
  const headerRow = Array.isArray(original[0]) ? original[0].map((value) => String(value || '').trim()) : [];
  assert(headerRow.length > 0, 'template workbook missing header row');
  const nextRows = [headerRow, ...rowMaps.map((row) => buildRow(headerRow, row))];
  workbook.Sheets[firstSheetName] = XLSX.utils.aoa_to_sheet(nextRows);
  XLSX.writeFile(workbook, outputPath, options);
  return headerRow;
}

function createReorderedWorkbook(templatePath, outputPath, rowMaps) {
  const workbook = XLSX.readFile(templatePath, { cellDates: true, raw: false });
  const firstSheetName = workbook.SheetNames[0];
  assert(firstSheetName, 'template workbook missing first sheet');
  const original = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName], { header: 1, raw: false, defval: '' });
  const headerRow = Array.isArray(original[0]) ? original[0].map((value) => String(value || '').trim()) : [];
  assert(headerRow.length > 1, 'template workbook missing enough headers to reorder');
  const reorderedHeaders = [...headerRow];
  [reorderedHeaders[0], reorderedHeaders[1]] = [reorderedHeaders[1], reorderedHeaders[0]];
  const nextRows = [reorderedHeaders, ...rowMaps.map((row) => buildRow(reorderedHeaders, row))];
  workbook.Sheets[firstSheetName] = XLSX.utils.aoa_to_sheet(nextRows);
  XLSX.writeFile(workbook, outputPath);
}

async function uploadWorkbook(page, filePath) {
  await page.locator('input[type="file"]').setInputFiles(filePath);
  await page.getByText(path.basename(filePath)).first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);
}

async function setBatchConfig(page, config) {
  for (const [field, value] of Object.entries(config)) {
    if (!String(value || '').trim()) continue;
    const select = page.locator(`[data-batch-field="${field}"]`);
    await select.waitFor({ state: 'visible', timeout: 15000 });
    await select.selectOption({ label: value }).catch(async () => {
      await select.selectOption(value);
    });
  }
  await page.waitForTimeout(300);
}

async function runCaseListSearch(page, keyword) {
  const input = page.getByPlaceholder('搜索案件标题 / 案号 / 当事人...');
  await input.fill('');
  await input.fill(keyword);
  await page.getByRole('button', { name: '搜索' }).click();
  await page.waitForTimeout(1200);
}

async function extractCreatedRows(page) {
  const rows = await page.locator('.result-card--commit .table-card').first().locator('tbody tr').evaluateAll((elements) => {
    return elements.map((element) => {
      const cells = Array.from(element.querySelectorAll('td')).map((cell) => (cell.textContent || '').trim());
      return {
        rowNo: Number(cells[0] || 0),
        caseNo: cells[1] || '',
        caseName: cells[2] || '',
      };
    });
  });
  assert(rows.length > 0, 'commit result does not contain created rows');
  return rows;
}

async function findCaseByKeyword(auth, keyword) {
  const result = await apiJson('/api/tenant/cases', {
    token: auth.accessToken,
    params: { pageNo: '1', pageSize: '20', keyword },
  });
  assert(result.response.ok, 'case list request failed', { keyword, status: result.response.status, body: result.text.slice(0, 200) });
  const records = unwrapListPayload(result.data);
  return records.find((record) => {
    const values = [record?.caseNo, record?.caseName, record?.title, record?.clientName, record?.applicantName].map((item) => String(item || '').trim());
    return values.some((value) => value === keyword);
  }) || records[0] || null;
}

async function openCaseDetail(page, caseId) {
  const route = `/app/cases/${encodeURIComponent(caseId)}/detail?tab=workbench`;
  await page.goto(route, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  if (!page.url().includes(`/app/cases/${encodeURIComponent(caseId)}/detail`)) {
    await page.evaluate((nextRoute) => {
      window.history.pushState({}, '', nextRoute);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, route);
    await page.waitForTimeout(1500);
  }
}

async function main() {
  const smokeTag = timestamp();
  const batchConfigPayload = {
    agencyScope: '阶段代理',
    baseStatus: '',
    agencyStage: '申请执行',
    agencyMatter: '',
    defaultCaseCategory: '执行案件',
    defaultRiskLevel: '中',
  };
  const positiveAuthBase = IMPORT_USERNAME && IMPORT_PASSWORD
    ? await resolveAuth({
        username: IMPORT_USERNAME,
        password: IMPORT_PASSWORD,
        fallbackIdentity: IMPORT_IDENTITY,
      })
    : await bootstrapTenantAuth({
        tenantHint: IMPORT_TENANT_HINT,
        requiredPermission: 'case.import',
        requireTeamContext: true,
      });
  const positiveAuth = await attachCurrentTeam(positiveAuthBase);
  const noPermissionAuthBase = NO_PERMISSION_USERNAME && NO_PERMISSION_PASSWORD
    ? await resolveAuth({
        username: NO_PERMISSION_USERNAME,
        password: NO_PERMISSION_PASSWORD,
        fallbackIdentity: NO_PERMISSION_IDENTITY,
      })
    : await bootstrapTenantAuth({
        tenantHint: {
          tenantId: positiveAuth.identity.tenantId,
          tenantSlug: positiveAuth.identity.tenantSlug,
          preferredLogins: [],
        },
        forbiddenPermission: 'case.import',
        excludeUserIds: [positiveAuth.identity.userId],
      });
  const noPermissionAuth = noPermissionAuthBase.currentTeamId ? noPermissionAuthBase : await attachCurrentTeam(noPermissionAuthBase).catch(() => noPermissionAuthBase);
  const otherTenantAuthBase = OTHER_TENANT_USERNAME && OTHER_TENANT_PASSWORD
    ? await resolveAuth({
        username: OTHER_TENANT_USERNAME,
        password: OTHER_TENANT_PASSWORD,
        fallbackIdentity: OTHER_TENANT_IDENTITY,
      })
    : await bootstrapTenantAuth({
        tenantHint: OTHER_TENANT_HINT,
        excludeUserIds: [positiveAuth.identity.userId, noPermissionAuth.identity.userId],
      });
  const otherTenantAuth = otherTenantAuthBase.currentTeamId ? otherTenantAuthBase : await attachCurrentTeam(otherTenantAuthBase).catch(() => otherTenantAuthBase);

  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  const summary = {
    smokeTag,
    auth: {},
    files: {},
    permissions: {},
    precheck: {},
    commit: {},
    export: {},
    xls: {},
    isolation: {},
    ui: {},
  };

  summary.auth.positive = positiveAuth.bootstrap || positiveAuth.identity;
  summary.auth.negative = noPermissionAuth.bootstrap || noPermissionAuth.identity;
  summary.auth.otherTenant = otherTenantAuth.bootstrap || otherTenantAuth.identity;

  const positivePermissions = await fetchPermissions(positiveAuth);
  const negativePermissions = await fetchPermissions(noPermissionAuth);
  summary.permissions.positive = positivePermissions;
  summary.permissions.negative = negativePermissions;
  assert(positivePermissions.status === 200 && positivePermissions.permissions.includes('case.import'), 'positive user missing case.import', positivePermissions);
  assert(negativePermissions.status === 200 && !negativePermissions.permissions.includes('case.import'), 'negative user unexpectedly has case.import', negativePermissions);

  const lawyerDisplayName = positiveAuth.identity.displayName || positiveAuth.identity.loginName || positiveAuth.identity.userId || '管理员';
  const lawyerLoginName = positiveAuth.identity.loginName || positiveAuth.identity.displayName || positiveAuth.identity.userId || 'admin';
  const lawyerUserId = positiveAuth.identity.userId || positiveAuth.identity.loginName || positiveAuth.identity.displayName || 'U-SMOKE';

  const rowBlankNameClient = `Smoke委托人A-${smokeTag}`;
  const validRows = [
    {
      '案件编号': `SMOKE-${smokeTag}-001`,
      '案件类别': '执行案件',
      '委托人姓名或名称': rowBlankNameClient,
      '委托人公民身份号码或社会统一信用代码': '91310000MA1K123456',
      '对方当事人姓名或名称': `Smoke被执行人A-${smokeTag}`,
      '对方当事人公民身份号码或社会统一信用代码': '110101199001011234',
      '案由': '借款合同纠纷',
      '案件名称': '',
      '执行依据种类': '民事判决书',
      '执行依据文号': `(2026)京0105执${smokeTag}号`,
      '执行依据作出机构': '北京市朝阳区人民法院',
      '执行依据作出时间': '2026/05/08',
      '执行依据确定的履行期限（单位：日）': '10',
      '执行依据确定的债权金额（本金部分）': '128000.50',
      '执行依据主文': `判令被执行人于十日内清偿借款本金 128000.50 元，smoke ${smokeTag}`,
      '收案时间': '2026/05/08',
      '案源律师': lawyerDisplayName,
      '主管律师': lawyerLoginName,
      '主办律师': lawyerUserId,
    },
    {
      '案件编号': `SMOKE-${smokeTag}-002`,
      '案件类别': '执行案件',
      '委托人姓名或名称': `Smoke委托人B1-${smokeTag}；Smoke委托人B2-${smokeTag}`,
      '委托人公民身份号码或社会统一信用代码': '91310000MA1K654321；91310000MA1K654322',
      '对方当事人姓名或名称': `Smoke被执行人B1-${smokeTag}；Smoke被执行人B2-${smokeTag}`,
      '对方当事人公民身份号码或社会统一信用代码': '110101199102021234；110101199103031234',
      '案由': '借款合同纠纷',
      '案件名称': `批量导入-阶段代理-${smokeTag}`,
      '执行依据种类': '民事调解书',
      '执行依据文号': `(2026)沪0115执${smokeTag}号`,
      '执行依据作出机构': '上海市浦东新区人民法院',
      '执行依据作出时间': '2026/05/09',
      '执行依据确定的履行期限（单位：日）': '30',
      '执行依据确定的债权金额（本金部分）': '56000',
      '执行依据主文': `被执行人应于三十日内履行付款义务，smoke ${smokeTag}`,
      '收案时间': '2026/05/09',
      '案源律师': lawyerLoginName,
      '主管律师': lawyerDisplayName,
      '主办律师': lawyerUserId,
    },
    {
      '案件编号': `SMOKE-${smokeTag}-003`,
      '案件类别': '执行案件',
      '委托人姓名或名称': `Smoke委托人C-${smokeTag}`,
      '委托人公民身份号码或社会统一信用代码': '91440300MA5K123456',
      '对方当事人姓名或名称': `Smoke被执行人C-${smokeTag}`,
      '对方当事人公民身份号码或社会统一信用代码': '91440101MA59ABCDEFG',
      '案由': '借款合同纠纷',
      '案件名称': `批量导入-阶段代理C-${smokeTag}`,
      '执行依据种类': '仲裁裁决书',
      '执行依据文号': `(2026)深仲字${smokeTag}号`,
      '执行依据作出机构': '深圳仲裁委员会',
      '执行依据作出时间': '2026/05/10',
      '执行依据确定的履行期限（单位：日）': '15',
      '执行依据确定的债权金额（本金部分）': '98000',
      '执行依据主文': `被执行人应于十五日内支付服务费本金 98000 元，smoke ${smokeTag}`,
      '收案时间': '2026/05/10',
      '案源律师': lawyerDisplayName,
      '主管律师': lawyerLoginName,
      '主办律师': lawyerUserId,
    },
    {
      '案件编号': `SMOKE-${smokeTag}-004`,
      '案件类别': '执行案件',
      '委托人姓名或名称': `Smoke委托人D-${smokeTag}`,
      '委托人公民身份号码或社会统一信用代码': '91310000MA1K777777',
      '对方当事人姓名或名称': '',
      '对方当事人公民身份号码或社会统一信用代码': '',
      '案由': '借款合同纠纷',
      '案件名称': `批量导入-异常-${smokeTag}`,
      '执行依据种类': '民事判决书',
      '执行依据文号': `(2026)京0105执${smokeTag}补号`,
      '执行依据作出机构': '北京市朝阳区人民法院',
      '执行依据作出时间': '2026/05/11',
      '执行依据确定的履行期限（单位：日）': '10',
      '执行依据确定的债权金额（本金部分）': '50000',
      '执行依据主文': `异常行用于验证缺少对方主体时会被拦截，smoke ${smokeTag}`,
      '收案时间': '2026/05/11',
      '案源律师': lawyerLoginName,
      '主管律师': lawyerDisplayName,
      '主办律师': lawyerUserId,
    },
  ];

  const fixedRows = validRows.map((row) => ({ ...row }));
  fixedRows[3]['对方当事人姓名或名称'] = `Smoke被执行人D-${smokeTag}`;
  fixedRows[3]['对方当事人公民身份号码或社会统一信用代码'] = '110101199104041234';
  fixedRows[3]['案件名称'] = `批量导入-修复后-${smokeTag}`;

  const xlsRows = [
    {
      '案件编号': `SMOKE-${smokeTag}-XLS`,
      '案件类别': '执行案件',
      '委托人姓名或名称': `Smoke委托人XLS-${smokeTag}`,
      '委托人公民身份号码或社会统一信用代码': '91310000MA1K888888',
      '对方当事人姓名或名称': `Smoke被执行人XLS-${smokeTag}`,
      '对方当事人公民身份号码或社会统一信用代码': '110101199105051234',
      '案由': '借款合同纠纷',
      '案件名称': `批量导入-XLS-${smokeTag}`,
      '执行依据种类': '民事判决书',
      '执行依据文号': `(2026)京0105执XLS${smokeTag}号`,
      '执行依据作出机构': '北京市朝阳区人民法院',
      '执行依据作出时间': '2026/05/12',
      '执行依据确定的履行期限（单位：日）': '20',
      '执行依据确定的债权金额（本金部分）': '66000',
      '执行依据主文': `XLS smoke ${smokeTag}`,
      '收案时间': '2026/05/12',
      '案源律师': lawyerLoginName,
      '主管律师': lawyerDisplayName,
      '主办律师': lawyerUserId,
    },
  ];

  let browser;
  try {
    browser = await chromium.launch({ headless: true });

    const { context, page } = await createAuthedPage(browser, positiveAuth);
    try {
      await openRoute(page, '/app/cases');
      await ensurePageTenantContext(page, positiveAuth);
      await page.getByRole('button', { name: '批量导入案件' }).waitFor({ state: 'visible', timeout: 20000 });
      summary.ui.importButtonVisible = true;

      await page.getByRole('button', { name: '批量导入案件' }).click();
      await page.getByText('先预检，再正式建档').waitFor({ state: 'visible', timeout: 15000 });
      await setBatchConfig(page, batchConfigPayload);

      const templatePath = path.join(OUTPUT_DIR, `案件批量导入模板_${smokeTag}.xlsx`);
      const [templateDownload] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: '下载模板' }).click(),
      ]);
      await templateDownload.saveAs(templatePath);
      summary.files.templatePath = templatePath;

      const invalidHeaderPath = path.join(OUTPUT_DIR, `案件导入_表头错序_${smokeTag}.xlsx`);
      createReorderedWorkbook(templatePath, invalidHeaderPath, validRows.slice(0, 1));
      summary.files.invalidHeaderPath = invalidHeaderPath;
      await uploadWorkbook(page, invalidHeaderPath);
      await page.getByText('待修正').first().waitFor({ state: 'visible', timeout: 15000 });
      summary.precheck.headerMismatchDetected = true;

      const mixedXlsxPath = path.join(OUTPUT_DIR, `案件导入_预检混合_${smokeTag}.xlsx`);
      const headers = replaceFirstSheetRows(templatePath, mixedXlsxPath, validRows);
      summary.files.mixedXlsxPath = mixedXlsxPath;
      summary.files.headers = headers;
      await uploadWorkbook(page, mixedXlsxPath);

      await page.getByRole('button', { name: '开始预检' }).click();
      await page.getByText('预检结果').waitFor({ state: 'visible', timeout: 20000 });
      await page.getByText('通过 3 行，待修正 1 行').waitFor({ state: 'visible', timeout: 20000 });
      summary.precheck.mixed = { validCount: 3, invalidCount: 1 };

      const failureReportPath = path.join(OUTPUT_DIR, `案件导入预检失败明细_${smokeTag}.xlsx`);
      const [failureDownload] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: '下载失败明细' }).first().click(),
      ]);
      await failureDownload.saveAs(failureReportPath);
      summary.files.precheckFailureReportPath = failureReportPath;

      const fixedXlsxPath = path.join(OUTPUT_DIR, `案件导入_修复后_${smokeTag}.xlsx`);
      replaceFirstSheetRows(templatePath, fixedXlsxPath, fixedRows);
      summary.files.fixedXlsxPath = fixedXlsxPath;
      await uploadWorkbook(page, fixedXlsxPath);

      await page.getByRole('button', { name: '开始预检' }).click();
      await page.getByText('通过 4 行，待修正 0 行').waitFor({ state: 'visible', timeout: 20000 });
      summary.precheck.fixed = { validCount: 4, invalidCount: 0 };

      await page.getByRole('button', { name: '确认导入' }).click();
      await page.getByText('导入结果').waitFor({ state: 'visible', timeout: 30000 });
      await page.locator('.result-card--commit .table-card tbody tr').first().waitFor({ state: 'visible', timeout: 30000 });
      const createdRows = await extractCreatedRows(page);
      assert(createdRows.length === 4, 'xlsx commit did not create 4 rows', createdRows);
      summary.commit.xlsxCreated = createdRows;
      const stageCreatedRow = createdRows.find((row) => row.rowNo === 3) || createdRows[1] || createdRows[0];

      const xlsPath = path.join(OUTPUT_DIR, `案件导入_XLS_${smokeTag}.xls`);
      replaceFirstSheetRows(templatePath, xlsPath, xlsRows, { bookType: 'biff8' });
      summary.files.xlsPath = xlsPath;
      await uploadWorkbook(page, xlsPath);

      await page.getByRole('button', { name: '开始预检' }).click();
      await page.getByText('通过 1 行，待修正 0 行').waitFor({ state: 'visible', timeout: 20000 });
      summary.xls.precheck = { validCount: 1, invalidCount: 0 };

      await page.getByRole('button', { name: '确认导入' }).click();
      await page.locator('.result-card--commit .table-card tbody tr').first().waitFor({ state: 'visible', timeout: 30000 });
      summary.xls.commit = await extractCreatedRows(page);
      assert(summary.xls.commit.length === 1, 'xls commit did not create 1 row', summary.xls.commit);

      await page.getByRole('button', { name: '关闭' }).click();
      await page.getByRole('button', { name: '批量导入案件' }).waitFor({ state: 'visible', timeout: 15000 });

      await runCaseListSearch(page, stageCreatedRow.caseNo || `批量导入-阶段代理-${smokeTag}`);
      const listStageRecord = await findCaseByKeyword(positiveAuth, stageCreatedRow.caseNo || `批量导入-阶段代理-${smokeTag}`);
      assert(listStageRecord, 'failed to find imported stage case via list API');
      summary.ui.listSearchVisible = true;
      summary.commit.stageCaseRecord = {
        caseId: String(listStageRecord.caseId || listStageRecord.id || ''),
        caseNo: String(listStageRecord.caseNo || ''),
        caseName: String(listStageRecord.caseName || listStageRecord.title || ''),
      };

      const blankNameRow = createdRows.find((row) => row.rowNo === 2) || createdRows[0];
      assert(blankNameRow.caseNo, 'blank-name created row missing caseNo', blankNameRow);
      assert(blankNameRow.caseName, 'blank-name created row missing generated caseName', blankNameRow);
      summary.commit.blankNameResolved = blankNameRow;

      const blankCaseRecord = await findCaseByKeyword(positiveAuth, blankNameRow.caseNo);
      assert(blankCaseRecord, 'failed to find imported blank-name case by caseNo', blankNameRow);
      const blankCaseId = String(blankCaseRecord.caseId || blankCaseRecord.id || '').trim();
      assert(blankCaseId, 'blank-name case record missing caseId', blankCaseRecord);
      summary.commit.blankCaseRecord = {
        caseId: blankCaseId,
        caseNo: String(blankCaseRecord.caseNo || ''),
        caseName: String(blankCaseRecord.caseName || blankCaseRecord.title || ''),
      };

      const blankCaseDetailResult = await apiJson(`/api/tenant/cases/${encodeURIComponent(blankCaseId)}`, {
        token: positiveAuth.accessToken,
      });
      assert(blankCaseDetailResult.response.ok, 'failed to load imported blank-name case detail', { status: blankCaseDetailResult.response.status, body: blankCaseDetailResult.text.slice(0, 200) });
      const blankCaseDetail = blankCaseDetailResult.data?.data || blankCaseDetailResult.data || {};
      summary.commit.blankCaseDetail = {
        caseNo: String(blankCaseDetail.caseNo || ''),
        caseName: String(blankCaseDetail.caseName || blankCaseDetail.caseTitle || ''),
      };
      assert(summary.commit.blankCaseDetail.caseNo, 'blank-name case detail missing caseNo');
      assert(summary.commit.blankCaseDetail.caseName, 'blank-name case detail missing caseName');

      await runCaseListSearch(page, smokeTag);
      const exportPath = path.join(OUTPUT_DIR, `案件导出_${smokeTag}.xlsx`);
      const [exportDownload] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: '导出筛选结果' }).click(),
      ]);
      await exportDownload.saveAs(exportPath);
      const exportWorkbook = XLSX.readFile(exportPath, { cellDates: true, raw: false });
      const exportSheetName = exportWorkbook.SheetNames[0];
      const exportRows = XLSX.utils.sheet_to_json(exportWorkbook.Sheets[exportSheetName], { defval: '' });
      const exportHeader = Object.keys(exportRows[0] || {});
      const expectedMultiApplicant = String(fixedRows[1]?.['委托人姓名或名称'] || '');
      const expectedMultiRespondent = String(fixedRows[1]?.['对方当事人姓名或名称'] || '');
      const multiSubjectRow = exportRows.find((row) => {
        const applicant = String(row['委托人姓名或名称'] || '');
        const respondent = String(row['对方当事人姓名或名称'] || '');
        const caseName = String(row['案件名称'] || '');
        return applicant === expectedMultiApplicant
          || respondent === expectedMultiRespondent
          || (
            applicant.includes(`Smoke委托人B1-${smokeTag}`)
            && applicant.includes(`Smoke委托人B2-${smokeTag}`)
            && respondent.includes(`Smoke被执行人B1-${smokeTag}`)
            && respondent.includes(`Smoke被执行人B2-${smokeTag}`)
          )
          || caseName.includes(`Smoke委托人B1-${smokeTag}`);
      });
      summary.files.exportPath = exportPath;
      summary.export = {
        sheetName: exportSheetName,
        rowCount: exportRows.length,
        header: exportHeader,
        multiSubjectApplicant: String(multiSubjectRow?.['委托人姓名或名称'] || ''),
        multiSubjectRespondent: String(multiSubjectRow?.['对方当事人姓名或名称'] || ''),
      };
      assert(JSON.stringify(exportHeader) === JSON.stringify(headers), 'export header mismatch', summary.export);
      assert(exportRows.length >= 5, 'export did not cover imported smoke cases', summary.export);
      assert(multiSubjectRow, 'failed to locate exported multi-subject row', summary.export);
      assert(summary.export.multiSubjectApplicant.includes('；'), 'export did not preserve multi-applicant semicolon join', summary.export);
      assert(summary.export.multiSubjectRespondent.includes('；'), 'export did not preserve multi-respondent semicolon join', summary.export);

      await openCaseDetail(page, blankCaseId);
      await page.getByText(summary.commit.blankCaseDetail.caseNo).first().waitFor({ state: 'visible', timeout: 20000 });
      summary.ui.detailVisible = true;

      const noPermissionPayload = {
        fileMeta: { name: path.basename(fixedXlsxPath), size: (await fs.stat(fixedXlsxPath)).size, ext: 'xlsx' },
        headers,
        rows: [fixedRows[0]],
        batchConfig: batchConfigPayload,
      };
      const forbiddenResult = await apiJson('/api/tenant/cases/import/precheck', {
        method: 'POST',
        token: noPermissionAuth.accessToken,
        body: noPermissionPayload,
      });
      summary.isolation.noPermissionPrecheck = { status: forbiddenResult.response.status, bodyPreview: forbiddenResult.text.slice(0, 200) };
      assert(forbiddenResult.response.status === 403, 'no-permission user did not receive 403 on import precheck', summary.isolation.noPermissionPrecheck);

      const otherTenantLookup = await apiJson('/api/tenant/cases', {
        token: otherTenantAuth.accessToken,
        params: { pageNo: '1', pageSize: '20', keyword: blankNameRow.caseNo },
      });
      const otherTenantRecords = unwrapListPayload(otherTenantLookup.data);
      summary.isolation.otherTenantLookup = {
        status: otherTenantLookup.response.status,
        count: otherTenantRecords.length,
      };
      assert(otherTenantLookup.response.ok && otherTenantRecords.length === 0, 'other tenant can see imported case', summary.isolation.otherTenantLookup);
    } finally {
      await context.close();
    }

    if (noPermissionAuth.currentTeamId) {
      const { context: noPermContext, page: noPermPage } = await createAuthedPage(browser, noPermissionAuth);
      try {
        await openRoute(noPermPage, '/app/cases');
        await ensurePageTenantContext(noPermPage, noPermissionAuth);
        await noPermPage.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        await noPermPage.waitForTimeout(1200);
        summary.ui.noPermissionPageUrl = noPermPage.url();
        assert(!/\/login(?:\?|$)/.test(noPermPage.url()), 'no-permission user was redirected to login unexpectedly', { url: noPermPage.url() });
        const importButtonCount = await noPermPage.getByRole('button', { name: '批量导入案件' }).count();
        summary.ui.noPermissionImportButtonCount = importButtonCount;
        assert(importButtonCount === 0, 'no-permission user still sees import button', { importButtonCount });
      } finally {
        await noPermContext.close();
      }
    } else {
      summary.ui.noPermissionPageSkipped = 'missing current team context for negative auth'
    }

    await fs.rm(ERROR_PATH, { force: true }).catch(() => {});
    await fs.writeFile(SUMMARY_PATH, JSON.stringify({ ok: true, summary }, null, 2), 'utf8');
    console.log(JSON.stringify({ ok: true, summary }, null, 2));
  } finally {
    await browser?.close().catch(() => {});
  }
}

main().catch(async (error) => {
  const payload = { ok: false, message: error.message, stack: error.stack };
  await fs.mkdir(OUTPUT_DIR, { recursive: true }).catch(() => {});
  await fs.writeFile(ERROR_PATH, JSON.stringify(payload, null, 2), 'utf8').catch(() => {});
  console.error(JSON.stringify(payload, null, 2));
  process.exitCode = 1;
});