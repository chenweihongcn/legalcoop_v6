import { existsSync, readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

loadEnvFile(path.join(__dirname, '.env'));

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';
const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
};

const CURRENT_TEMPLATE_OMITTED_KEYS = new Set();
const LEGACY_TEMPLATE_OMITTED_KEYS = new Set([
  'interestAmountRaw',
  'penaltyAmountRaw',
  'delayInterestAmountRaw',
  'otherFeeAmountRaw',
  'executionTotalAmountRaw',
  'calculationBaseDate',
]);

const IMPORT_BATCH_CONFIG = {
  agencyScope: '阶段代理',
  agencyStage: '申请执行',
  defaultCaseCategory: '执行案件',
  defaultRiskLevel: '中',
};

const SCENARIOS = [
  {
    key: 'import-principal-only',
    title: '场景1 只有本金',
    templateProfile: 'current',
    row: {
      caseCategory: '执行案件',
      causeCode: '民间借贷纠纷',
      executionBasisType: '民事判决书',
      executionBasisOrg: '上海市浦东新区人民法院',
      executionBasisDate: '2026/05/01',
      performanceDueDays: '10',
      debtAmountRaw: '120000',
      calculationBaseDate: '2026/05/01',
      intakeDate: '2026/05/03',
      sourceLawyerName: 'admin',
      managerLawyerName: 'admin',
      leadLawyerName: 'v2strict0504',
    },
    expectedAmounts: {
      principalAmount: 120000,
      interestAmount: 0,
      penaltyAmount: 0,
      delayInterestAmount: 0,
      otherFeeAmount: 0,
    },
    expectedCalculationBaseDate: '2026-05-01',
  },
  {
    key: 'import-principal-interest',
    title: '场景2 本金+利息',
    templateProfile: 'current',
    row: {
      caseCategory: '执行案件',
      causeCode: '民间借贷纠纷',
      executionBasisType: '民事判决书',
      executionBasisOrg: '上海市浦东新区人民法院',
      executionBasisDate: '2026/05/02',
      performanceDueDays: '10',
      debtAmountRaw: '80000',
      interestAmountRaw: '15000',
      calculationBaseDate: '2026/05/02',
      intakeDate: '2026/05/04',
      sourceLawyerName: 'admin',
      managerLawyerName: 'admin',
      leadLawyerName: 'v2strict0504',
    },
    expectedAmounts: {
      principalAmount: 80000,
      interestAmount: 15000,
      penaltyAmount: 0,
      delayInterestAmount: 0,
      otherFeeAmount: 0,
    },
    expectedCalculationBaseDate: '2026-05-02',
    receiptAmount: 19000,
  },
  {
    key: 'import-all-five',
    title: '场景3 五项金额完整',
    templateProfile: 'current',
    row: {
      caseCategory: '执行案件',
      causeCode: '民间借贷纠纷',
      executionBasisType: '民事判决书',
      executionBasisOrg: '上海市浦东新区人民法院',
      executionBasisDate: '2026/05/03',
      performanceDueDays: '10',
      debtAmountRaw: '100000',
      interestAmountRaw: '20000',
      penaltyAmountRaw: '5000',
      delayInterestAmountRaw: '3000',
      otherFeeAmountRaw: '2000',
      executionTotalAmountRaw: '130000',
      calculationBaseDate: '2026/05/03',
      intakeDate: '2026/05/05',
      sourceLawyerName: 'admin',
      managerLawyerName: 'admin',
      leadLawyerName: 'v2strict0504',
    },
    expectedAmounts: {
      principalAmount: 100000,
      interestAmount: 20000,
      penaltyAmount: 5000,
      delayInterestAmount: 3000,
      otherFeeAmount: 2000,
    },
    expectedCalculationBaseDate: '2026-05-03',
  },
  {
    key: 'import-legacy-template',
    title: '场景4 历史旧模板兼容',
    templateProfile: 'legacy-principal-only',
    row: {
      caseCategory: '执行案件',
      causeCode: '民间借贷纠纷',
      executionBasisType: '民事判决书',
      executionBasisOrg: '上海市浦东新区人民法院',
      executionBasisDate: '2026/05/04',
      performanceDueDays: '10',
      debtAmountRaw: '98000',
      intakeDate: '2026/05/06',
      sourceLawyerName: 'admin',
      managerLawyerName: 'admin',
      leadLawyerName: 'v2strict0504',
    },
    expectedAmounts: {
      principalAmount: 98000,
      interestAmount: 0,
      penaltyAmount: 0,
      delayInterestAmount: 0,
      otherFeeAmount: 0,
    },
    expectedCalculationBaseDate: null,
  },
  {
    key: 'import-then-edit',
    title: '场景5 导入后编辑金额',
    templateProfile: 'current',
    row: {
      caseCategory: '执行案件',
      causeCode: '民间借贷纠纷',
      executionBasisType: '民事判决书',
      executionBasisOrg: '上海市浦东新区人民法院',
      executionBasisDate: '2026/05/05',
      performanceDueDays: '10',
      debtAmountRaw: '60000',
      interestAmountRaw: '5000',
      calculationBaseDate: '2026/05/05',
      intakeDate: '2026/05/07',
      sourceLawyerName: 'admin',
      managerLawyerName: 'admin',
      leadLawyerName: 'v2strict0504',
    },
    expectedAmounts: {
      principalAmount: 60000,
      interestAmount: 5000,
      penaltyAmount: 0,
      delayInterestAmount: 0,
      otherFeeAmount: 0,
    },
    expectedCalculationBaseDate: '2026-05-05',
    receiptAmount: 13000,
    updateAmounts: {
      principalAmount: 55000,
      interestAmount: 6500,
      penaltyAmount: 1500,
      delayInterestAmount: 800,
      otherFeeAmount: 400,
    },
    updateCalculationBaseDate: '2026-05-11',
  },
];

const CLAIM_ITEM_DEFS = [
  { field: 'principalAmount', category: 'PRINCIPAL', label: '本金' },
  { field: 'interestAmount', category: 'GENERAL_INTEREST_FIXED', label: '一般利息' },
  { field: 'penaltyAmount', category: 'PENALTY', label: '违约金' },
  { field: 'delayInterestAmount', category: 'DELAY_INTEREST', label: '迟延履行利息' },
  { field: 'otherFeeAmount', category: 'OTHER_MONEY', label: '其他费用' },
];

const CASE_LEVEL_PERMISSION_ENDPOINTS = [
  { key: 'detail', path: '' },
  { key: 'claimItems', path: '/claim-items' },
  { key: 'fundsSummary', path: '/funds/summary' },
  { key: 'fundTransactions', path: '/fund-transactions' },
  { key: 'evidences', path: '/evidences' },
  { key: 'clues', path: '/clues' },
  { key: 'assets', path: '/assets' },
];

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
    console.error('[smoke-import-amount-v137] assertion failed:', message, extra);
  } else {
    console.error('[smoke-import-amount-v137] assertion failed:', message);
  }
  throw new Error(message);
}

function parseJsonSafe(value, fallback = null) {
  if (value == null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function pickToken(payload) {
  return payload?.accessToken || payload?.data?.accessToken || payload?.token || payload?.data?.token || '';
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
  assert(identity?.userId && identity?.tenantId, 'direct token fallback requires resolved userId and tenantId', identity);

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

async function resolveLoginCandidates(pool) {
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
      CASE WHEN tu.tenant_id = 'T-LIANGJIAN-001' THEN 0 ELSE 1 END,
      tu.last_login_at DESC NULLS LAST,
      tu.created_at DESC NULLS LAST
    LIMIT 20
  `;
  const result = await pool.query(sql);
  assert(result.rows.length > 0, 'no active tenant user found for smoke login');

  return result.rows.map((row) => ({
    loginName: String(row.login_name || '').trim(),
    tenantSlug: String(row.tenant_slug || '').trim(),
    userId: String(row.user_id || '').trim() || null,
    tenantId: String(row.tenant_id || '').trim() || null,
    displayName: String(row.display_name || '').trim() || null,
    tenantName: String(row.tenant_name || '').trim() || null,
    roleCode: String(row.role_code || '').trim() || null,
    passwordHash: String(row.password_hash || '').trim() || null,
  })).filter((item) => item.loginName && item.tenantSlug);
}

async function tryLogin(loginCandidates, preferredTenantSlug = null) {
  let lastFailure = null;
  const orderedCandidates = preferredTenantSlug
    ? [...loginCandidates].sort((left, right) => {
        const leftScore = left.tenantSlug === preferredTenantSlug ? 0 : 1;
        const rightScore = right.tenantSlug === preferredTenantSlug ? 0 : 1;
        return leftScore - rightScore;
      })
    : loginCandidates;

  for (const identity of orderedCandidates) {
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
      const accessToken = pickToken(result.data);

      if (result.response.ok && accessToken) {
        return {
          accessToken,
          identity,
          password,
          authMode: 'login',
        };
      }

      lastFailure = {
        status: result.response.status,
        body: result.text,
        login: `${identity.loginName}.${identity.tenantSlug}`,
      };
    }
  }

  return { lastFailure };
}

function round2(value) {
  const numeric = Number(value || 0);
  return Math.round((numeric + Number.EPSILON) * 100) / 100;
}

function toDateOnly(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function normalizeNumber(value) {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? round2(parsed) : 0;
}

function expectedTotal(amounts) {
  return round2(
    normalizeNumber(amounts.principalAmount) +
    normalizeNumber(amounts.interestAmount) +
    normalizeNumber(amounts.penaltyAmount) +
    normalizeNumber(amounts.delayInterestAmount) +
    normalizeNumber(amounts.otherFeeAmount)
  );
}

function buildClaimItems(amounts) {
  return CLAIM_ITEM_DEFS
    .map((item) => {
      const amount = normalizeNumber(amounts[item.field]);
      if (!(amount > 0)) return null;
      return {
        category: item.category,
        label: item.label,
        amountMode: 'FIXED',
        amount: String(amount),
        note: '导入金额 smoke',
      };
    })
    .filter(Boolean);
}

function makeStamp() {
  return new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
}

async function resolveCurrentTeamContext(pool, identity) {
  if (!identity?.tenantId) {
    return { strictTeamMode: false, currentTeamId: null };
  }

  const { rows: teamCountRows } = await pool.query(
    `SELECT COUNT(*)::int AS cnt
       FROM tenant_app.tenant_teams
      WHERE tenant_id = $1
        AND COALESCE(status, 'ACTIVE') = 'ACTIVE'`,
    [identity.tenantId]
  ).catch(() => ({ rows: [{ cnt: 0 }] }));

  const strictTeamMode = Number(teamCountRows[0]?.cnt || 0) > 1;
  if (!identity?.userId) {
    return { strictTeamMode, currentTeamId: null };
  }

  const { rows } = await pool.query(
    `SELECT team_id
       FROM tenant_app.tenant_team_memberships
      WHERE tenant_id = $1
        AND user_id = $2
        AND COALESCE(status, 'ACTIVE') = 'ACTIVE'
      ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, team_id ASC
      LIMIT 1`,
    [identity.tenantId, identity.userId]
  ).catch(() => ({ rows: [] }));

  return {
    strictTeamMode,
    currentTeamId: String(rows[0]?.team_id || '').trim() || null,
  };
}

function buildTenantHeaders(accessToken, currentTeamId, hasBody = false) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (currentTeamId) {
    headers['x-current-team-id'] = currentTeamId;
  }
  if (hasBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

async function getTemplateMeta(accessToken, currentTeamId) {
  return requestJson('/api/tenant/cases/import/template-meta', {
    method: 'GET',
    headers: buildTenantHeaders(accessToken, currentTeamId),
  });
}

async function runPrecheck(accessToken, currentTeamId, body) {
  return requestJson('/api/tenant/cases/import/precheck', {
    method: 'POST',
    headers: buildTenantHeaders(accessToken, currentTeamId, true),
    body: JSON.stringify(body),
  });
}

async function runCommit(accessToken, currentTeamId, body) {
  return requestJson('/api/tenant/cases/import/commit', {
    method: 'POST',
    headers: buildTenantHeaders(accessToken, currentTeamId, true),
    body: JSON.stringify(body),
  });
}

async function getCaseDetail(accessToken, currentTeamId, caseId) {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}`, {
    method: 'GET',
    headers: buildTenantHeaders(accessToken, currentTeamId),
  });
}

async function getFundSummary(accessToken, currentTeamId, caseId) {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}/funds/summary`, {
    method: 'GET',
    headers: buildTenantHeaders(accessToken, currentTeamId),
  });
}

async function listClaimItems(accessToken, currentTeamId, caseId) {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}/claim-items`, {
    method: 'GET',
    headers: buildTenantHeaders(accessToken, currentTeamId),
  });
}

async function listCases(accessToken, currentTeamId, query = {}) {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query || {})) {
    if (value === null || value === undefined || value === '') continue;
    searchParams.set(key, String(value));
  }
  const suffix = searchParams.toString() ? `?${searchParams.toString()}` : '';
  return requestJson(`/api/tenant/cases${suffix}`, {
    method: 'GET',
    headers: buildTenantHeaders(accessToken, currentTeamId),
  });
}

async function getCaseLevelResource(accessToken, currentTeamId, caseId, pathSuffix = '') {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}${pathSuffix}`, {
    method: 'GET',
    headers: buildTenantHeaders(accessToken, currentTeamId),
  });
}

async function probeCaseLevelEndpoints(accessToken, currentTeamId, caseId) {
  const results = {};
  for (const endpoint of CASE_LEVEL_PERMISSION_ENDPOINTS) {
    const result = await getCaseLevelResource(accessToken, currentTeamId, caseId, endpoint.path);
    results[endpoint.key] = {
      status: result.response.status,
      code: result.data?.code || null,
      dataKind: Array.isArray(result.data?.data)
        ? `array:${result.data.data.length}`
        : (result.data?.data ? typeof result.data.data : null),
    };
  }
  return results;
}

async function updateCase(accessToken, currentTeamId, caseId, payload) {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}`, {
    method: 'PATCH',
    headers: buildTenantHeaders(accessToken, currentTeamId, true),
    body: JSON.stringify(payload),
  });
}

async function createFundTransaction(accessToken, currentTeamId, caseId, body) {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}/fund-transactions`, {
    method: 'POST',
    headers: buildTenantHeaders(accessToken, currentTeamId, true),
    body: JSON.stringify(body),
  });
}

function normalizeClaimShape(items) {
  return (Array.isArray(items) ? items : []).map((item) => ({
    category: String(item?.category || ''),
    label: String(item?.label || ''),
    amount: normalizeNumber(item?.amount),
  }));
}

function assertClaimItems(actualItems, amounts, label) {
  const actual = normalizeClaimShape(actualItems);
  const expected = normalizeClaimShape(buildClaimItems(amounts));
  assert(actual.length === expected.length, `${label} claim count mismatch`, { actual, expected });
  for (let index = 0; index < expected.length; index += 1) {
    assert(actual[index]?.category === expected[index]?.category, `${label} claim category mismatch`, { actual, expected, index });
    assert(actual[index]?.label === expected[index]?.label, `${label} claim label mismatch`, { actual, expected, index });
    assert(actual[index]?.amount === expected[index]?.amount, `${label} claim amount mismatch`, { actual, expected, index });
  }
}

function assertAmount(label, actual, expected) {
  const resolvedActual = normalizeNumber(actual);
  const resolvedExpected = normalizeNumber(expected);
  assert(resolvedActual === resolvedExpected, `${label} mismatch`, { actual: resolvedActual, expected: resolvedExpected });
}

function assertDate(label, actual, expected) {
  const resolvedActual = toDateOnly(actual);
  const resolvedExpected = toDateOnly(expected);
  assert(resolvedActual === resolvedExpected, `${label} mismatch`, { actual: resolvedActual, expected: resolvedExpected });
}

function assertAmountSet(label, source, amounts, calculationBaseDate) {
  const total = expectedTotal(amounts);
  assertAmount(`${label}.principalAmount`, source?.principalAmount, amounts.principalAmount);
  assertAmount(`${label}.interestAmount`, source?.interestAmount, amounts.interestAmount);
  assertAmount(`${label}.penaltyAmount`, source?.penaltyAmount, amounts.penaltyAmount);
  assertAmount(`${label}.delayInterestAmount`, source?.delayInterestAmount, amounts.delayInterestAmount);
  assertAmount(`${label}.otherFeeAmount`, source?.otherFeeAmount, amounts.otherFeeAmount);
  assertAmount(`${label}.executionTotalAmount`, source?.executionTotalAmount, total);
  assertDate(`${label}.calculationBaseDate`, source?.calculationBaseDate, calculationBaseDate);
}

function readDisplaySummary(snapshot) {
  const amountSummary = snapshot?.display && typeof snapshot.display === 'object'
    ? snapshot.display
    : snapshot;
  return amountSummary || {};
}

function readStageLedger(stageData) {
  const ledger = stageData?.amountLedger;
  if (!ledger || typeof ledger !== 'object') return {};
  return ledger.display && typeof ledger.display === 'object' ? ledger.display : ledger;
}

function detailTopLevelAmounts(detail) {
  return {
    principalAmount: detail?.principalAmount,
    interestAmount: detail?.interestAmount,
    penaltyAmount: detail?.penaltyAmount,
    delayInterestAmount: detail?.delayInterestAmount,
    otherFeeAmount: detail?.otherFeeAmount,
    executionTotalAmount: detail?.executionTotalAmount,
    calculationBaseDate: detail?.calculationBaseDate,
  };
}

function assertDetail(detail, amounts, calculationBaseDate, label) {
  assertAmountSet(`${label}.detailTopLevel`, detailTopLevelAmounts(detail), amounts, calculationBaseDate);
  assertAmountSet(`${label}.detailAmountSummary`, readDisplaySummary(detail?.amountSummary), amounts, calculationBaseDate);
  assertClaimItems(detail?.claimItems, amounts, `${label}.detail`);
}

async function queryCaseSnapshot(pool, tenantId, caseId) {
  const { rows: caseRows } = await pool.query(
    `SELECT id, tenant_id, case_no, principal_amount, interest_amount, penalty_amount,
            delay_interest_amount, other_fee_amount, execution_total_amount,
            calculation_base_date::text AS calculation_base_date, amount_source_type, amount_source_note,
            amount_summary_json, stage_data
       FROM tenant_app.cases
      WHERE id = $1 AND ($2::text IS NULL OR tenant_id = $2)
      LIMIT 1`,
    [caseId, tenantId]
  );
  assert(caseRows.length === 1, 'case row not found', { caseId, tenantId });

  const { rows: claimRows } = await pool.query(
    `SELECT category, label, amount, enabled
       FROM tenant_app.case_claim_items
      WHERE case_id = $1 AND ($2::text IS NULL OR tenant_id = $2)
      ORDER BY sort_order ASC, created_at ASC, id ASC`,
    [caseId, tenantId]
  );

  return {
    caseRow: caseRows[0],
    amountSummaryJson: parseJsonSafe(caseRows[0]?.amount_summary_json, {}),
    stageData: parseJsonSafe(caseRows[0]?.stage_data, {}),
    enabledClaimRows: claimRows.filter((item) => item.enabled !== false),
    disabledClaimRows: claimRows.filter((item) => item.enabled === false),
  };
}

function assertDatabase(snapshot, amounts, calculationBaseDate, label) {
  assertAmountSet(`${label}.caseRow`, {
    principalAmount: snapshot.caseRow?.principal_amount,
    interestAmount: snapshot.caseRow?.interest_amount,
    penaltyAmount: snapshot.caseRow?.penalty_amount,
    delayInterestAmount: snapshot.caseRow?.delay_interest_amount,
    otherFeeAmount: snapshot.caseRow?.other_fee_amount,
    executionTotalAmount: snapshot.caseRow?.execution_total_amount,
    calculationBaseDate: snapshot.caseRow?.calculation_base_date,
  }, amounts, calculationBaseDate);
  assertAmountSet(`${label}.amountSummaryJson`, readDisplaySummary(snapshot.amountSummaryJson), amounts, calculationBaseDate);
  assertAmountSet(`${label}.stageLedger`, readStageLedger(snapshot.stageData), amounts, calculationBaseDate);
  assertClaimItems(snapshot.enabledClaimRows, amounts, `${label}.database`);
  assert(String(snapshot.caseRow?.amount_source_type || '').trim(), `${label}.amountSourceType missing`, snapshot.caseRow);
}

function assertFundSummary(summary, amounts, expectedReceived, label) {
  const total = expectedTotal(amounts);
  const expectedRate = total > 0 ? Math.min(Math.round(expectedReceived / total * 1000) / 10, 100) : 0;
  assertAmount(`${label}.principalAmount`, summary?.principalAmount, amounts.principalAmount);
  assertAmount(`${label}.executionTotalAmount`, summary?.executionTotalAmount, total);
  assertAmount(`${label}.totalReceived`, summary?.totalReceived, expectedReceived);
  assertAmount(`${label}.recoveryRate`, summary?.recoveryRate, expectedRate);
}

function buildScenarioRowValues(scenario, identity) {
  const stamp = makeStamp();
  const externalCaseNo = `IMP-${scenario.key.toUpperCase()}-${stamp}`;
  const caseName = `导入金额Smoke ${scenario.title} ${stamp}`;
  const clientGroup = `${scenario.title}委托人${stamp}`;
  const respondentGroup = `${scenario.title}被执行人${stamp}`;
  const executionBasisNo = `(2026)导测${stamp}号`;
  const executionBasisText = `被执行人支付款项，导入场景 ${scenario.title}`;
  return {
    externalCaseNo,
    caseCategory: scenario.row.caseCategory || '执行案件',
    clientGroup,
    clientIdentityGroup: '',
    respondentGroup,
    respondentIdentityGroup: '',
    causeCode: scenario.row.causeCode,
    caseName,
    executionBasisType: scenario.row.executionBasisType,
    executionBasisNo,
    executionBasisOrg: scenario.row.executionBasisOrg,
    executionBasisDate: scenario.row.executionBasisDate,
    performanceDueDays: scenario.row.performanceDueDays,
    debtAmountRaw: scenario.row.debtAmountRaw || '',
    interestAmountRaw: scenario.row.interestAmountRaw || '',
    penaltyAmountRaw: scenario.row.penaltyAmountRaw || '',
    delayInterestAmountRaw: scenario.row.delayInterestAmountRaw || '',
    otherFeeAmountRaw: scenario.row.otherFeeAmountRaw || '',
    executionTotalAmountRaw: scenario.row.executionTotalAmountRaw || '',
    calculationBaseDate: scenario.row.calculationBaseDate || '',
    executionBasisText,
    intakeDate: scenario.row.intakeDate || '',
    sourceLawyerName: scenario.row.sourceLawyerName || identity.loginName,
    managerLawyerName: scenario.row.managerLawyerName || identity.loginName,
    leadLawyerName: scenario.row.leadLawyerName || identity.loginName,
  };
}

function buildImportRequestBody(templateMeta, scenario, identity) {
  const fieldMap = new Map((templateMeta?.fields || []).map((field) => [field.key, field]));
  const omittedKeys = scenario.templateProfile === 'legacy-principal-only'
    ? LEGACY_TEMPLATE_OMITTED_KEYS
    : CURRENT_TEMPLATE_OMITTED_KEYS;
  const selectedFields = (templateMeta?.fields || []).filter((field) => !omittedKeys.has(field.key));
  const rowValues = buildScenarioRowValues(scenario, identity);
  const row = {};
  for (const field of selectedFields) {
    row[field.label] = rowValues[field.key] || '';
  }
  return {
    fileMeta: {
      name: `${scenario.key}.xlsx`,
      size: 1024,
      ext: 'xlsx',
    },
    headers: selectedFields.map((field) => field.label),
    rows: [row],
    batchConfig: { ...IMPORT_BATCH_CONFIG },
    meta: {
      selectedFields,
      rowValues,
      fieldMap,
    },
  };
}

function normalizeLoginKey(value) {
  return String(value || '').trim().toLowerCase();
}

async function hasTable(pool, schema, table) {
  const { rows } = await pool.query('SELECT to_regclass($1) AS regclass', [`${schema}.${table}`]);
  return !!rows[0]?.regclass;
}

function extractCaseList(result) {
  const payload = result?.data?.data || {};
  return {
    total: Number(payload.total || 0),
    items: Array.isArray(payload.items) ? payload.items : [],
  };
}

async function resolveSameTenantNonMemberCandidates(pool, primaryIdentity, excludedLoginNames = []) {
  const normalizedExcluded = [...new Set((excludedLoginNames || []).map((item) => normalizeLoginKey(item)).filter(Boolean))];
  const sql = `
    SELECT
      tu.user_id,
      tu.tenant_id,
      tu.login_name,
      tu.password_hash,
      tu.display_name,
      tu.role_code,
      t.name AS tenant_name,
      t.slug AS tenant_slug,
      COUNT(DISTINCT tm.team_id)::int AS team_membership_count
    FROM tenant_app.tenant_users tu
    JOIN platform_app.tenants t ON t.id = tu.tenant_id
    LEFT JOIN tenant_app.tenant_team_memberships tm
      ON tm.tenant_id = tu.tenant_id
     AND tm.user_id = tu.user_id
     AND COALESCE(tm.status, 'ACTIVE') = 'ACTIVE'
    WHERE tu.tenant_id = $1
      AND tu.user_id <> $2
      AND COALESCE(tu.status, 'ACTIVE') = 'ACTIVE'
      AND COALESCE(t.status, 'ACTIVE') = 'ACTIVE'
      AND COALESCE(tu.login_name, '') <> ''
      AND ($3::text[] IS NULL OR NOT (LOWER(tu.login_name) = ANY($3::text[])))
    GROUP BY tu.user_id, tu.tenant_id, tu.login_name, tu.password_hash, tu.display_name, tu.role_code, t.name, t.slug
    ORDER BY
      CASE WHEN UPPER(COALESCE(tu.role_code, '')) IN ('TEAM_LEAD', 'TENANT_TEAM_LEAD', 'TENANT_TEAM_ADMIN') THEN 1 ELSE 0 END,
      COUNT(DISTINCT tm.team_id)::int ASC,
      MAX(tu.last_login_at) DESC NULLS LAST,
      MAX(tu.created_at) DESC NULLS LAST,
      tu.login_name ASC
    LIMIT 20
  `;
  const params = [primaryIdentity.tenantId, primaryIdentity.userId, normalizedExcluded.length ? normalizedExcluded : null];
  const result = await pool.query(sql, params);
  return result.rows.map((row) => ({
    loginName: String(row.login_name || '').trim(),
    tenantSlug: String(row.tenant_slug || '').trim(),
    userId: String(row.user_id || '').trim() || null,
    tenantId: String(row.tenant_id || '').trim() || null,
    displayName: String(row.display_name || '').trim() || null,
    tenantName: String(row.tenant_name || '').trim() || null,
    roleCode: String(row.role_code || '').trim() || null,
    passwordHash: String(row.password_hash || '').trim() || null,
    teamMembershipCount: Number(row.team_membership_count || 0),
  })).filter((item) => item.loginName && item.tenantSlug);
}

async function queryCasePermissionEvidence(pool, caseId, candidateIdentity) {
  const { rows: caseRows } = await pool.query(
    `SELECT c.id, c.case_no, c.case_title, c.owner_user_id, owner.login_name AS owner_login_name
       FROM tenant_app.cases c
       LEFT JOIN tenant_app.tenant_users owner
         ON owner.tenant_id = c.tenant_id
        AND owner.user_id = c.owner_user_id
      WHERE c.id = $1
      LIMIT 1`,
    [caseId]
  );
  assert(caseRows.length === 1, 'permission evidence case not found', { caseId });
  const caseRow = caseRows[0];
  const caseMembersTableExists = await hasTable(pool, 'tenant_app', 'case_members');
  let caseMemberRowCount = 0;
  if (caseMembersTableExists) {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS cnt
         FROM tenant_app.case_members
        WHERE tenant_id = $1 AND case_id = $2 AND user_id = $3`,
      [candidateIdentity.tenantId, caseId, candidateIdentity.userId]
    );
    caseMemberRowCount = Number(rows[0]?.cnt || 0);
  }
  return {
    caseNo: String(caseRow.case_no || '').trim(),
    caseTitle: String(caseRow.case_title || '').trim(),
    ownerUserId: String(caseRow.owner_user_id || '').trim(),
    ownerLoginName: String(caseRow.owner_login_name || '').trim(),
    caseMembersTableExists,
    caseMemberRowCount,
  };
}

function assertEndpointStatuses(endpointResults, expectedStatus, label) {
  for (const endpoint of CASE_LEVEL_PERMISSION_ENDPOINTS) {
    const status = Number(endpointResults?.[endpoint.key]?.status || 0);
    assert(status === expectedStatus, `${label}.${endpoint.key} status mismatch`, { endpointResults, expectedStatus });
  }
}

async function resolveCrossTenantIdentity(pool, primaryTenantId) {
  const { rows } = await pool.query(
    `SELECT tu.user_id, tu.tenant_id, tu.login_name, tu.display_name, tu.role_code, t.slug AS tenant_slug, t.name AS tenant_name
       FROM tenant_app.tenant_users tu
       JOIN platform_app.tenants t ON t.id = tu.tenant_id
      WHERE COALESCE(tu.status, 'ACTIVE') = 'ACTIVE'
        AND COALESCE(t.status, 'ACTIVE') = 'ACTIVE'
        AND tu.tenant_id <> $1
        AND COALESCE(tu.login_name, '') <> ''
      ORDER BY tu.tenant_id, tu.login_name
      LIMIT 1`,
    [primaryTenantId]
  );
  assert(rows.length > 0, 'cross-tenant identity not found');
  return {
    userId: String(rows[0].user_id || '').trim(),
    tenantId: String(rows[0].tenant_id || '').trim(),
    tenantSlug: String(rows[0].tenant_slug || '').trim(),
    tenantName: String(rows[0].tenant_name || '').trim(),
    loginName: String(rows[0].login_name || '').trim(),
    displayName: String(rows[0].display_name || '').trim(),
    roleCode: String(rows[0].role_code || '').trim(),
  };
}

async function runPermissionRegression(pool, permissionTarget, primaryIdentity, primaryAccessToken, primaryCurrentTeamId) {
  const targetScenario = permissionTarget?.scenario || {};
  const excludedLoginNames = [
    primaryIdentity.loginName,
    targetScenario?.row?.sourceLawyerName,
    targetScenario?.row?.managerLawyerName,
    targetScenario?.row?.leadLawyerName,
  ];

  const memberPositiveAccess = await probeCaseLevelEndpoints(primaryAccessToken, primaryCurrentTeamId, permissionTarget.caseId);
  assertEndpointStatuses(memberPositiveAccess, 200, 'memberPositiveAccess');

  const crossTenantIdentity = await resolveCrossTenantIdentity(pool, primaryIdentity.tenantId);
  const accessToken = issueDirectAccessToken(crossTenantIdentity);
  const crossTenantEndpoints = await probeCaseLevelEndpoints(accessToken, null, permissionTarget.caseId);
  for (const endpoint of CASE_LEVEL_PERMISSION_ENDPOINTS) {
    const status = Number(crossTenantEndpoints?.[endpoint.key]?.status || 0);
    assert(status === 404, 'cross-tenant permission regression failed', {
      caseId: permissionTarget.caseId,
      endpoint: endpoint.key,
      crossTenantIdentity,
      crossTenantEndpoints,
    });
  }

  const sameTenantCandidates = await resolveSameTenantNonMemberCandidates(pool, primaryIdentity, excludedLoginNames);
  assert(sameTenantCandidates.length > 0, 'same-tenant non-member candidate not found', {
    permissionTarget,
    excludedLoginNames,
  });

  let sameTenantResult = null;
  const failedCandidates = [];
  for (const candidate of sameTenantCandidates) {
    const loginResult = await tryLogin([candidate], primaryIdentity.tenantSlug);
    if (!loginResult?.accessToken) {
      failedCandidates.push({
        loginName: candidate.loginName,
        teamMembershipCount: candidate.teamMembershipCount,
        roleCode: candidate.roleCode,
        lastFailure: loginResult?.lastFailure || null,
      });
      continue;
    }

    const teamContext = await resolveCurrentTeamContext(pool, loginResult.identity);
    const listResult = await listCases(loginResult.accessToken, teamContext.currentTeamId, {
      keyword: permissionTarget.caseNo,
    });
    const listData = extractCaseList(listResult);
    const matchedItem = listData.items.find((item) => {
      const itemCaseId = String(item?.caseId || item?.id || '').trim();
      const itemCaseNo = String(item?.caseNo || '').trim();
      return itemCaseId === permissionTarget.caseId || itemCaseNo === permissionTarget.caseNo;
    }) || null;
    const caseEndpoints = await probeCaseLevelEndpoints(loginResult.accessToken, teamContext.currentTeamId, permissionTarget.caseId);
    const permissionEvidence = await queryCasePermissionEvidence(pool, permissionTarget.caseId, loginResult.identity);

    const visibilityOk = listResult.response.status === 200 && listData.total === 0 && !matchedItem;
    const endpointsOk = CASE_LEVEL_PERMISSION_ENDPOINTS.every((endpoint) => Number(caseEndpoints?.[endpoint.key]?.status || 0) === 404);
    const nonOwnerOk = loginResult.identity.userId !== permissionEvidence.ownerUserId;
    const notLeadLawyer = normalizeLoginKey(loginResult.identity.loginName) !== normalizeLoginKey(targetScenario?.row?.leadLawyerName);
    const noCaseMemberRelation = permissionEvidence.caseMembersTableExists ? permissionEvidence.caseMemberRowCount === 0 : true;

    if (visibilityOk && endpointsOk && nonOwnerOk && notLeadLawyer && noCaseMemberRelation) {
      sameTenantResult = {
        identity: {
          tenantId: loginResult.identity.tenantId,
          tenantSlug: loginResult.identity.tenantSlug,
          loginName: loginResult.identity.loginName,
          displayName: loginResult.identity.displayName,
          roleCode: loginResult.identity.roleCode,
        },
        currentTeamId: teamContext.currentTeamId,
        listVisibility: {
          status: listResult.response.status,
          total: listData.total,
          matched: !!matchedItem,
        },
        endpoints: caseEndpoints,
        membershipEvidence: {
          caseMembersTableExists: permissionEvidence.caseMembersTableExists,
          caseMemberRowCount: permissionEvidence.caseMemberRowCount,
          visibilityMode: permissionEvidence.caseMembersTableExists ? 'owner-or-case-members' : 'owner-only-fallback',
          ownerLoginName: permissionEvidence.ownerLoginName,
          ownerUserId: permissionEvidence.ownerUserId,
          notOwnerResponsible: nonOwnerOk,
          notLeadLawyer,
          notCollaboratorMember: noCaseMemberRelation,
          notReadonlyMember: noCaseMemberRelation,
          notInCaseMemberRelation: noCaseMemberRelation,
          assignedLawyers: {
            sourceLawyerName: targetScenario?.row?.sourceLawyerName || null,
            managerLawyerName: targetScenario?.row?.managerLawyerName || null,
            leadLawyerName: targetScenario?.row?.leadLawyerName || null,
          },
        },
      };
      break;
    }

    failedCandidates.push({
      loginName: loginResult.identity.loginName,
      teamMembershipCount: candidate.teamMembershipCount,
      roleCode: loginResult.identity.roleCode,
      currentTeamId: teamContext.currentTeamId,
      listStatus: listResult.response.status,
      listTotal: listData.total,
      matched: !!matchedItem,
      endpoints: caseEndpoints,
      membershipEvidence: permissionEvidence,
    });
  }

  assert(sameTenantResult, 'same-tenant non-member permission regression failed', {
    permissionTarget,
    failedCandidates,
  });

  return {
    targetCase: {
      caseId: permissionTarget.caseId,
      caseNo: permissionTarget.caseNo,
      scenario: targetScenario?.title || null,
    },
    crossTenant: {
      identity: {
        tenantId: crossTenantIdentity.tenantId,
        tenantSlug: crossTenantIdentity.tenantSlug,
        loginName: crossTenantIdentity.loginName,
        roleCode: crossTenantIdentity.roleCode,
      },
      endpoints: crossTenantEndpoints,
    },
    sameTenantNonMember: sameTenantResult,
    memberPositiveAccess,
  };
}

async function runScenario(accessToken, currentTeamId, pool, identity, templateMeta, scenario) {
  const importBody = buildImportRequestBody(templateMeta, scenario, identity);
  console.log(`[smoke-import-amount-v137] precheck ${scenario.title} ...`);
  const precheckResult = await runPrecheck(accessToken, currentTeamId, {
    fileMeta: importBody.fileMeta,
    headers: importBody.headers,
    rows: importBody.rows,
    batchConfig: importBody.batchConfig,
  });
  assert(precheckResult.response.status === 200, `${scenario.title} precheck failed`, precheckResult.data || precheckResult.text);
  const precheckData = precheckResult.data?.data || {};
  assert(precheckData.headerValidation?.valid === true, `${scenario.title} header validation failed`, precheckData.headerValidation);
  assert(precheckData.summary?.validCount === 1, `${scenario.title} validCount mismatch`, precheckData.summary);
  assert(precheckData.summary?.invalidCount === 0, `${scenario.title} invalidCount mismatch`, precheckData.summary);
  if (scenario.templateProfile === 'legacy-principal-only') {
    assert(precheckData.headerValidation?.matchedProfile === 'legacy-principal-only', `${scenario.title} legacy profile not matched`, precheckData.headerValidation);
  }

  console.log(`[smoke-import-amount-v137] commit ${scenario.title} ...`);
  const commitResult = await runCommit(accessToken, currentTeamId, {
    fileMeta: importBody.fileMeta,
    headers: importBody.headers,
    rows: importBody.rows,
    batchConfig: importBody.batchConfig,
  });
  assert(commitResult.response.status === 200, `${scenario.title} commit failed`, commitResult.data || commitResult.text);
  const commitData = commitResult.data?.data || {};
  assert(commitData.successCount === 1, `${scenario.title} successCount mismatch`, commitData);
  assert(commitData.failedCount === 0, `${scenario.title} failedCount mismatch`, commitData);
  const created = commitData.created?.[0] || {};
  const caseId = String(created.caseId || '').trim();
  assert(caseId, `${scenario.title} missing caseId`, created);

  const detailAfterImportResult = await getCaseDetail(accessToken, currentTeamId, caseId);
  assert(detailAfterImportResult.response.status === 200, `${scenario.title} detail failed`, detailAfterImportResult.data || detailAfterImportResult.text);
  const detailAfterImport = detailAfterImportResult.data?.data || {};
  assertDetail(detailAfterImport, scenario.expectedAmounts, scenario.expectedCalculationBaseDate, `${scenario.key}.import`);

  const claimItemsResult = await listClaimItems(accessToken, currentTeamId, caseId);
  assert(claimItemsResult.response.status === 200, `${scenario.title} claim-items failed`, claimItemsResult.data || claimItemsResult.text);
  assertClaimItems(claimItemsResult.data?.data, scenario.expectedAmounts, `${scenario.key}.claimItemsApi.import`);

  const snapshotAfterImport = await queryCaseSnapshot(pool, identity.tenantId, caseId);
  assertDatabase(snapshotAfterImport, scenario.expectedAmounts, scenario.expectedCalculationBaseDate, `${scenario.key}.import`);

  const fundSummaryAfterImportResult = await getFundSummary(accessToken, currentTeamId, caseId);
  assert(fundSummaryAfterImportResult.response.status === 200, `${scenario.title} funds summary failed`, fundSummaryAfterImportResult.data || fundSummaryAfterImportResult.text);
  const fundSummaryAfterImport = fundSummaryAfterImportResult.data?.data || {};
  assertFundSummary(fundSummaryAfterImport, scenario.expectedAmounts, 0, `${scenario.key}.funds.import`);

  let finalAmounts = scenario.expectedAmounts;
  let finalCalculationBaseDate = scenario.expectedCalculationBaseDate;
  let fundSummaryAfterReceipt = null;
  let detailAfterUpdate = null;

  if (scenario.receiptAmount) {
    console.log(`[smoke-import-amount-v137] receipt ${scenario.title} ...`);
    const receiptResult = await createFundTransaction(accessToken, currentTeamId, caseId, {
      type: 'debtor_payment',
      amount: scenario.receiptAmount,
      currency: 'CNY',
      payerName: 'Smoke Debtor',
      referenceNo: `REC-${created.caseNo || caseId}`,
      occurredAt: `${finalCalculationBaseDate || '2026-05-15'}T09:00:00.000Z`,
      note: `${scenario.title} receipt`,
      status: 'CONFIRMED',
    });
    assert([200, 201].includes(receiptResult.response.status), `${scenario.title} receipt failed`, receiptResult.data || receiptResult.text);

    const fundSummaryAfterReceiptResult = await getFundSummary(accessToken, currentTeamId, caseId);
    assert(fundSummaryAfterReceiptResult.response.status === 200, `${scenario.title} funds summary after receipt failed`, fundSummaryAfterReceiptResult.data || fundSummaryAfterReceiptResult.text);
    fundSummaryAfterReceipt = fundSummaryAfterReceiptResult.data?.data || {};
    assertFundSummary(fundSummaryAfterReceipt, finalAmounts, scenario.receiptAmount, `${scenario.key}.funds.receipt`);
  }

  if (scenario.updateAmounts) {
    console.log(`[smoke-import-amount-v137] edit ${scenario.title} ...`);
    const updatePayload = {
      principalAmount: String(scenario.updateAmounts.principalAmount),
      interestAmount: String(scenario.updateAmounts.interestAmount),
      penaltyAmount: String(scenario.updateAmounts.penaltyAmount),
      delayInterestAmount: String(scenario.updateAmounts.delayInterestAmount),
      otherFeeAmount: String(scenario.updateAmounts.otherFeeAmount),
      executionTotalAmount: String(expectedTotal(scenario.updateAmounts)),
      targetAmount: String(scenario.updateAmounts.principalAmount),
      calculationBaseDate: scenario.updateCalculationBaseDate,
      claimItems: buildClaimItems(scenario.updateAmounts),
      summary: `${scenario.title} update`,
    };
    const updateResult = await updateCase(accessToken, currentTeamId, caseId, updatePayload);
    assert(updateResult.response.status === 200, `${scenario.title} update failed`, updateResult.data || updateResult.text);

    const detailAfterUpdateResult = await getCaseDetail(accessToken, currentTeamId, caseId);
    assert(detailAfterUpdateResult.response.status === 200, `${scenario.title} detail after update failed`, detailAfterUpdateResult.data || detailAfterUpdateResult.text);
    detailAfterUpdate = detailAfterUpdateResult.data?.data || {};
    assertDetail(detailAfterUpdate, scenario.updateAmounts, scenario.updateCalculationBaseDate, `${scenario.key}.update`);

    const snapshotAfterUpdate = await queryCaseSnapshot(pool, identity.tenantId, caseId);
    assertDatabase(snapshotAfterUpdate, scenario.updateAmounts, scenario.updateCalculationBaseDate, `${scenario.key}.update`);
    assert(snapshotAfterUpdate.disabledClaimRows.length >= normalizeClaimShape(buildClaimItems(scenario.expectedAmounts)).length, `${scenario.title} disabled claim rows missing after rebuild`, snapshotAfterUpdate);

    const claimItemsAfterUpdateResult = await listClaimItems(accessToken, currentTeamId, caseId);
    assert(claimItemsAfterUpdateResult.response.status === 200, `${scenario.title} claim-items after update failed`, claimItemsAfterUpdateResult.data || claimItemsAfterUpdateResult.text);
    assertClaimItems(claimItemsAfterUpdateResult.data?.data, scenario.updateAmounts, `${scenario.key}.claimItemsApi.update`);

    const fundSummaryAfterUpdateResult = await getFundSummary(accessToken, currentTeamId, caseId);
    assert(fundSummaryAfterUpdateResult.response.status === 200, `${scenario.title} funds summary after update failed`, fundSummaryAfterUpdateResult.data || fundSummaryAfterUpdateResult.text);
    assertFundSummary(fundSummaryAfterUpdateResult.data?.data || {}, scenario.updateAmounts, scenario.receiptAmount || 0, `${scenario.key}.funds.update`);

    finalAmounts = scenario.updateAmounts;
    finalCalculationBaseDate = scenario.updateCalculationBaseDate;
  }

  return {
    scenario: scenario.title,
    templateProfile: scenario.templateProfile,
    headersUsed: importBody.headers,
    precheckSummary: precheckData.summary,
    precheckMatchedProfile: precheckData.headerValidation?.matchedProfile || 'current',
    commitResult: {
      successCount: commitData.successCount,
      failedCount: commitData.failedCount,
    },
    caseId,
    caseNo: created.caseNo || null,
    caseName: created.caseName || null,
    executionTotalAmount: expectedTotal(finalAmounts),
    calculationBaseDate: finalCalculationBaseDate,
    claimCount: normalizeClaimShape(buildClaimItems(finalAmounts)).length,
    receivedAmount: scenario.receiptAmount || 0,
    recoveryRate: scenario.receiptAmount ? Math.min(Math.round((scenario.receiptAmount / expectedTotal(finalAmounts)) * 1000) / 10, 100) : 0,
    detailAfterImport: {
      executionTotalAmount: normalizeNumber(detailAfterImport?.executionTotalAmount),
      calculationBaseDate: toDateOnly(detailAfterImport?.calculationBaseDate),
    },
    detailAfterUpdate: detailAfterUpdate ? {
      executionTotalAmount: normalizeNumber(detailAfterUpdate?.executionTotalAmount),
      calculationBaseDate: toDateOnly(detailAfterUpdate?.calculationBaseDate),
    } : null,
    fundsSummaryAfterImport: {
      executionTotalAmount: normalizeNumber(fundSummaryAfterImport?.executionTotalAmount),
      recoveryRate: normalizeNumber(fundSummaryAfterImport?.recoveryRate),
    },
    fundsSummaryAfterReceipt: fundSummaryAfterReceipt ? {
      executionTotalAmount: normalizeNumber(fundSummaryAfterReceipt?.executionTotalAmount),
      recoveryRate: normalizeNumber(fundSummaryAfterReceipt?.recoveryRate),
    } : null,
  };
}

async function main() {
  const pool = new pg.Pool(DB_CONFIG);
  try {
    console.log('[smoke-import-amount-v137] checking database connectivity...');
    await pool.query('SELECT 1');

    console.log('[smoke-import-amount-v137] resolving login candidates...');
    const loginCandidates = await resolveLoginCandidates(pool);
    const loginResult = await tryLogin(loginCandidates, 'liangjian');

    let accessToken = loginResult?.accessToken || '';
    let identity = loginResult?.identity || null;
    let authMode = loginResult?.authMode || '';
    if (!accessToken) {
      assert(hasValidJwtSecret(), 'unable to login and no valid JWT_SECRET direct fallback', loginResult?.lastFailure);
      identity = loginCandidates.find((item) => item.tenantSlug === 'liangjian') || loginCandidates[0];
      accessToken = issueDirectAccessToken(identity);
      authMode = 'direct-token';
      console.log(`[smoke-import-amount-v137] login unavailable, using direct token for ${identity.loginName}.${identity.tenantSlug}`);
    } else {
      console.log(`[smoke-import-amount-v137] logged in as ${identity.loginName}.${identity.tenantSlug}`);
    }

    const teamContext = await resolveCurrentTeamContext(pool, identity);
    assert(!teamContext.strictTeamMode || teamContext.currentTeamId, 'strict team mode requires currentTeamId', {
      tenantId: identity.tenantId,
      userId: identity.userId,
      strictTeamMode: teamContext.strictTeamMode,
      currentTeamId: teamContext.currentTeamId,
    });
    if (teamContext.currentTeamId) {
      console.log(`[smoke-import-amount-v137] using team context ${teamContext.currentTeamId}`);
    }

    const templateMetaResult = await getTemplateMeta(accessToken, teamContext.currentTeamId);
    assert(templateMetaResult.response.status === 200, 'template meta failed', templateMetaResult.data || templateMetaResult.text);
    const templateMeta = templateMetaResult.data?.data || {};
    const importAmountFields = (templateMeta.fields || [])
      .filter((field) => ['debtAmountRaw', 'interestAmountRaw', 'penaltyAmountRaw', 'delayInterestAmountRaw', 'otherFeeAmountRaw', 'executionTotalAmountRaw', 'calculationBaseDate'].includes(field.key))
      .map((field) => ({ key: field.key, label: field.label }));

    const scenarioResults = [];
    for (const scenario of SCENARIOS) {
      scenarioResults.push(await runScenario(accessToken, teamContext.currentTeamId, pool, identity, templateMeta, scenario));
    }

    const permissionTargetScenario = SCENARIOS.find((item) => item.key === 'import-then-edit') || SCENARIOS[SCENARIOS.length - 1];
    const permissionTargetResult = scenarioResults.find((item) => item.scenario === permissionTargetScenario?.title) || scenarioResults[scenarioResults.length - 1];
    const permissionRegression = await runPermissionRegression(pool, {
      caseId: permissionTargetResult.caseId,
      caseNo: permissionTargetResult.caseNo,
      scenario: permissionTargetScenario,
    }, identity, accessToken, teamContext.currentTeamId);

    console.log('[smoke-import-amount-v137] PASS');
    console.log(JSON.stringify({
      baseUrl: BASE_URL,
      tenantId: identity.tenantId,
      currentTeamId: teamContext.currentTeamId,
      login: `${identity.loginName}.${identity.tenantSlug}`,
      authMode,
      importAmountFields,
      scenarios: scenarioResults,
      permissionRegression,
    }, null, 2));
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error('[smoke-import-amount-v137] FAIL', error?.message || String(error));
  if (error?.stack) console.error(error.stack);
  process.exitCode = 1;
});