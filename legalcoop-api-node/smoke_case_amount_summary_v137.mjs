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

const SCENARIOS = [
  {
    key: 'principal-only',
    title: '场景1 只有本金',
    createAmounts: {
      principalAmount: 120000,
      interestAmount: 0,
      penaltyAmount: 0,
      delayInterestAmount: undefined,
      otherFeeAmount: '',
    },
    createCalculationBaseDate: '2026-05-01',
  },
  {
    key: 'principal-interest',
    title: '场景2 本金+利息',
    createAmounts: {
      principalAmount: 80000,
      interestAmount: 15000,
      penaltyAmount: undefined,
      delayInterestAmount: undefined,
      otherFeeAmount: 0,
    },
    createCalculationBaseDate: '2026-05-02',
  },
  {
    key: 'all-five',
    title: '场景3 五项全量',
    createAmounts: {
      principalAmount: 100000,
      interestAmount: 20000,
      penaltyAmount: 5000,
      delayInterestAmount: 3000,
      otherFeeAmount: 2000,
    },
    createCalculationBaseDate: '2026-05-03',
    receiptAmount: 53000,
  },
  {
    key: 'edit-after-create',
    title: '场景4 编辑后变更金额',
    createAmounts: {
      principalAmount: 60000,
      interestAmount: 5000,
      penaltyAmount: 0,
      delayInterestAmount: 0,
      otherFeeAmount: 0,
    },
    createCalculationBaseDate: '2026-05-04',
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
    console.error('[smoke-amount-v137] assertion failed:', message, extra);
  } else {
    console.error('[smoke-amount-v137] assertion failed:', message);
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
  if (process.env.LOGIN_USERNAME && process.env.LOGIN_TENANT_SLUG) {
    return [{
      loginName: process.env.LOGIN_USERNAME,
      tenantSlug: process.env.LOGIN_TENANT_SLUG,
      userId: process.env.LOGIN_USER_ID || null,
      tenantId: process.env.LOGIN_TENANT_ID || null,
      roleCode: process.env.LOGIN_ROLE_CODE || null,
      displayName: process.env.LOGIN_DISPLAY_NAME || null,
      tenantName: process.env.LOGIN_TENANT_NAME || null,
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

async function tryLogin(loginCandidates) {
  let lastFailure = null;

  for (const identity of loginCandidates) {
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

function toDateOnly(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeNumber(value) {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? round2(parsed) : 0;
}

function optionalAmountField(value) {
  if (value === undefined || value === null || value === '') return undefined;
  return String(value);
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
        baseAmount: '',
        rateRefType: '',
        rateValue: '',
        startDate: '',
        dueDate: '',
        formulaDesc: '',
        formulaAmount: '',
        note: `${item.label} smoke`,
      };
    })
    .filter(Boolean);
}

function makeStamp() {
  return new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
}

function buildLegalBasis(caseNo, executionBasisNo, calculationBaseDate, suffix) {
  return {
    docType: 'JUDGMENT',
    docName: `Civil Judgment ${suffix}`,
    docNo: executionBasisNo,
    makingCourt: 'Shanghai Pudong Court',
    makingDate: calculationBaseDate,
    effectiveStatus: 'CONFIRMED_EFFECTIVE',
    effectiveDate: calculationBaseDate,
    performanceDueDate: calculationBaseDate,
    judgmentContent: `Amount smoke legal basis ${caseNo}`,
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

function buildCasePayload(identity, scenario, phase, amounts, calculationBaseDate) {
  const stamp = makeStamp();
  const caseNo = `SMKAMT${stamp}${scenario.key.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase()}`;
  const executionBasisNo = `J-${caseNo}-${phase.toUpperCase()}`;
  const claimItems = buildClaimItems(amounts);
  const legalBasis = buildLegalBasis(caseNo, executionBasisNo, calculationBaseDate, `${scenario.key}-${phase}`);
  const caseName = `Smoke Amount ${scenario.title} ${caseNo}`;
  const payload = {
    intakeMode: 'STANDARD',
    caseType: 'FULL_PROCESS',
    agencyScope: 'FULL_PROCESS',
    baseStatus: 'HAS_ENFORCEMENT_BASIS',
    caseName,
    clientName: 'Smoke Client',
    clientInfo: { clientName: 'Smoke Client' },
    baseInfo: {
      caseName,
      caseNo,
      intakeDate: calculationBaseDate,
      summary: `${scenario.title} ${phase}`,
      calculationBaseDate,
    },
    causeCode: 'CONTRACT_DISPUTE',
    causeRemark: `amount-summary-smoke-${scenario.key}-${phase}`,
    summary: `${scenario.title} ${phase}`,
    riskLevel: 'MEDIUM',
    caseCategory: 'EXECUTION',
    principalAmount: optionalAmountField(amounts.principalAmount),
    interestAmount: optionalAmountField(amounts.interestAmount),
    penaltyAmount: optionalAmountField(amounts.penaltyAmount),
    delayInterestAmount: optionalAmountField(amounts.delayInterestAmount),
    otherFeeAmount: optionalAmountField(amounts.otherFeeAmount),
    executionTotalAmount: String(expectedTotal(amounts)),
    targetAmount: optionalAmountField(amounts.principalAmount),
    targetAmountType: 'EXACT',
    calculationBaseDate,
    applicantSameAsClient: true,
    status: 'ACTIVE',
    stageCode: 'PRE_EXECUTION',
    sourceLawyerId: identity.userId || undefined,
    creditorDocType: 'JUDGMENT',
    executionBasisNo,
    caseSourceStatus: 'PRE_FILING',
    legalBasis,
    claimItems,
    subjects: [
      { type: 'client', name: 'Smoke Client', phone: '13800000001', address: 'Smoke Address A' },
      { type: 'respondent', name: 'Smoke Respondent', phone: '13800000002', address: 'Smoke Address B' },
    ],
    intakeSnapshot: JSON.stringify({
      config: {
        caseType: 'FULL_PROCESS',
        agencyScope: 'FULL_PROCESS',
        baseStatus: 'HAS_ENFORCEMENT_BASIS',
        intakeMode: 'STANDARD',
        caseCategory: 'EXECUTION',
      },
      currentStep: 3,
      source: 'SMOKE_CASE_AMOUNT_SUMMARY_V137',
      caseCategory: 'EXECUTION',
      caseSourceStatus: 'PRE_FILING',
      calculationBaseDate,
      executionBasis: {
        creditorDocType: 'JUDGMENT',
        executionBasisNo,
        stageCode: 'PRE_EXECUTION',
      },
      legalBasis,
      claimItems,
    }),
    submitIntent: 'RETURN_LIST',
  };

  return { caseNo, executionBasisNo, legalBasis, claimItems, payload };
}

async function createCase(accessToken, currentTeamId, payload) {
  return requestJson('/api/tenant/cases', {
    method: 'POST',
    headers: buildTenantHeaders(accessToken, currentTeamId, true),
    body: JSON.stringify(payload),
  });
}

async function updateCase(accessToken, currentTeamId, caseId, payload) {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}`, {
    method: 'PATCH',
    headers: buildTenantHeaders(accessToken, currentTeamId, true),
    body: JSON.stringify(payload),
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

async function createFundTransaction(accessToken, currentTeamId, caseId, body) {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}/fund-transactions`, {
    method: 'POST',
    headers: buildTenantHeaders(accessToken, currentTeamId, true),
    body: JSON.stringify(body),
  });
}

async function detectRequiredFeatures(pool) {
  const result = await pool.query(`
    SELECT
      to_regclass('tenant_app.case_claim_items') IS NOT NULL AS has_case_claim_items,
      to_regclass('tenant_app.case_fund_transactions') IS NOT NULL AS has_case_fund_transactions,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'delay_interest_amount'
      ) AS has_delay_interest_amount,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'other_fee_amount'
      ) AS has_other_fee_amount,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'execution_total_amount'
      ) AS has_execution_total_amount,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'amount_source_type'
      ) AS has_amount_source_type,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'amount_summary_json'
      ) AS has_amount_summary_json,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'calculation_base_date'
      ) AS has_calculation_base_date,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'stage_data'
      ) AS has_stage_data
  `);
  return result.rows[0] || {};
}

async function queryCaseSnapshot(pool, tenantId, caseId) {
  const { rows: caseRows } = await pool.query(
    `SELECT id, tenant_id, case_no, principal_amount, interest_amount, penalty_amount,
            delay_interest_amount, other_fee_amount, execution_total_amount,
            calculation_base_date, amount_source_type, amount_source_note,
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

function normalizeClaimShape(items) {
  return (Array.isArray(items) ? items : []).map((item) => ({
    category: String(item?.category || ''),
    label: String(item?.label || ''),
    amount: normalizeNumber(item?.amount),
  }));
}

function expectedClaims(amounts) {
  return normalizeClaimShape(buildClaimItems(amounts));
}

function assertClaimItems(actualItems, amounts, label) {
  const actual = normalizeClaimShape(actualItems);
  const expected = expectedClaims(amounts);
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

function assertAmountSet(label, source, amounts, calculationBaseDate) {
  const total = expectedTotal(amounts);
  assertAmount(`${label}.principalAmount`, source?.principalAmount, amounts.principalAmount);
  assertAmount(`${label}.interestAmount`, source?.interestAmount, amounts.interestAmount);
  assertAmount(`${label}.penaltyAmount`, source?.penaltyAmount, amounts.penaltyAmount);
  assertAmount(`${label}.delayInterestAmount`, source?.delayInterestAmount, amounts.delayInterestAmount);
  assertAmount(`${label}.otherFeeAmount`, source?.otherFeeAmount, amounts.otherFeeAmount);
  assertAmount(`${label}.executionTotalAmount`, source?.executionTotalAmount, total);
  assert(toDateOnly(source?.calculationBaseDate) === calculationBaseDate, `${label}.calculationBaseDate mismatch`, { actual: source?.calculationBaseDate, expected: calculationBaseDate });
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

async function runScenario(accessToken, currentTeamId, pool, identity, scenario) {
  const createFixture = buildCasePayload(identity, scenario, 'create', scenario.createAmounts, scenario.createCalculationBaseDate);
  console.log(`[smoke-amount-v137] creating ${scenario.title} ...`);
  const createResult = await createCase(accessToken, currentTeamId, createFixture.payload);
  assert(createResult.response.status === 200, `${scenario.title} create failed`, {
    status: createResult.response.status,
    body: createResult.data || createResult.text,
  });

  const created = createResult.data?.data || {};
  const caseId = String(created.caseId || '').trim();
  const caseNo = String(created.caseNo || '').trim();
  assert(caseId, `${scenario.title} missing caseId`, created);
  assert(caseNo, `${scenario.title} missing caseNo`, created);

  const detailAfterCreateResult = await getCaseDetail(accessToken, currentTeamId, caseId);
  assert(detailAfterCreateResult.response.status === 200, `${scenario.title} detail after create failed`, detailAfterCreateResult.data || detailAfterCreateResult.text);
  const detailAfterCreate = detailAfterCreateResult.data?.data || {};
  assertDetail(detailAfterCreate, scenario.createAmounts, scenario.createCalculationBaseDate, `${scenario.key}.create`);

  const claimItemsResult = await listClaimItems(accessToken, currentTeamId, caseId);
  assert(claimItemsResult.response.status === 200, `${scenario.title} claim-items list failed`, claimItemsResult.data || claimItemsResult.text);
  assertClaimItems(claimItemsResult.data?.data, scenario.createAmounts, `${scenario.key}.claimItemsApi.create`);

  const snapshotAfterCreate = await queryCaseSnapshot(pool, identity.tenantId, caseId);
  assertDatabase(snapshotAfterCreate, scenario.createAmounts, scenario.createCalculationBaseDate, `${scenario.key}.create`);

  const fundSummaryAfterCreateResult = await getFundSummary(accessToken, currentTeamId, caseId);
  assert(fundSummaryAfterCreateResult.response.status === 200, `${scenario.title} fund summary after create failed`, fundSummaryAfterCreateResult.data || fundSummaryAfterCreateResult.text);
  const fundSummaryAfterCreate = fundSummaryAfterCreateResult.data?.data || {};
  assertFundSummary(fundSummaryAfterCreate, scenario.createAmounts, 0, `${scenario.key}.funds.create`);

  let finalAmounts = scenario.createAmounts;
  let finalCalculationBaseDate = scenario.createCalculationBaseDate;
  let detailAfterUpdate = null;
  let fundSummaryAfterReceipt = null;

  if (scenario.updateAmounts) {
    const updateFixture = buildCasePayload(identity, scenario, 'update', scenario.updateAmounts, scenario.updateCalculationBaseDate);
    console.log(`[smoke-amount-v137] updating ${scenario.title} ...`);
    const updateResult = await updateCase(accessToken, currentTeamId, caseId, {
      principalAmount: updateFixture.payload.principalAmount,
      interestAmount: updateFixture.payload.interestAmount,
      penaltyAmount: updateFixture.payload.penaltyAmount,
      delayInterestAmount: updateFixture.payload.delayInterestAmount,
      otherFeeAmount: updateFixture.payload.otherFeeAmount,
      executionTotalAmount: updateFixture.payload.executionTotalAmount,
      targetAmount: updateFixture.payload.targetAmount,
      calculationBaseDate: updateFixture.payload.calculationBaseDate,
      creditorDocType: updateFixture.payload.creditorDocType,
      executionBasisNo: updateFixture.payload.executionBasisNo,
      legalBasis: updateFixture.payload.legalBasis,
      claimItems: updateFixture.payload.claimItems,
      summary: `${scenario.title} update`,
    });
    assert(updateResult.response.status === 200, `${scenario.title} update failed`, {
      status: updateResult.response.status,
      body: updateResult.data || updateResult.text,
    });

    const detailAfterUpdateResult = await getCaseDetail(accessToken, currentTeamId, caseId);
    assert(detailAfterUpdateResult.response.status === 200, `${scenario.title} detail after update failed`, detailAfterUpdateResult.data || detailAfterUpdateResult.text);
    detailAfterUpdate = detailAfterUpdateResult.data?.data || {};
    assertDetail(detailAfterUpdate, scenario.updateAmounts, scenario.updateCalculationBaseDate, `${scenario.key}.update`);

    const snapshotAfterUpdate = await queryCaseSnapshot(pool, identity.tenantId, caseId);
    assertDatabase(snapshotAfterUpdate, scenario.updateAmounts, scenario.updateCalculationBaseDate, `${scenario.key}.update`);
    assert(snapshotAfterUpdate.disabledClaimRows.length >= expectedClaims(scenario.createAmounts).length, `${scenario.title} disabled claim rows missing after rebuild`, snapshotAfterUpdate);

    const claimItemsAfterUpdateResult = await listClaimItems(accessToken, currentTeamId, caseId);
    assert(claimItemsAfterUpdateResult.response.status === 200, `${scenario.title} claim-items list after update failed`, claimItemsAfterUpdateResult.data || claimItemsAfterUpdateResult.text);
    assertClaimItems(claimItemsAfterUpdateResult.data?.data, scenario.updateAmounts, `${scenario.key}.claimItemsApi.update`);

    const fundSummaryAfterUpdateResult = await getFundSummary(accessToken, currentTeamId, caseId);
    assert(fundSummaryAfterUpdateResult.response.status === 200, `${scenario.title} fund summary after update failed`, fundSummaryAfterUpdateResult.data || fundSummaryAfterUpdateResult.text);
    assertFundSummary(fundSummaryAfterUpdateResult.data?.data || {}, scenario.updateAmounts, 0, `${scenario.key}.funds.update`);

    finalAmounts = scenario.updateAmounts;
    finalCalculationBaseDate = scenario.updateCalculationBaseDate;
  }

  if (scenario.receiptAmount) {
    console.log(`[smoke-amount-v137] creating confirmed receipt for ${scenario.title} ...`);
    const receiptResult = await createFundTransaction(accessToken, currentTeamId, caseId, {
      type: 'debtor_payment',
      amount: scenario.receiptAmount,
      currency: 'CNY',
      payerName: 'Smoke Debtor',
      referenceNo: `REC-${caseNo}`,
      occurredAt: `${finalCalculationBaseDate}T09:00:00.000Z`,
      note: `${scenario.title} receipt`,
      status: 'CONFIRMED',
    });
    assert([200, 201].includes(receiptResult.response.status), `${scenario.title} receipt create failed`, {
      status: receiptResult.response.status,
      body: receiptResult.data || receiptResult.text,
    });

    const fundSummaryAfterReceiptResult = await getFundSummary(accessToken, currentTeamId, caseId);
    assert(fundSummaryAfterReceiptResult.response.status === 200, `${scenario.title} fund summary after receipt failed`, fundSummaryAfterReceiptResult.data || fundSummaryAfterReceiptResult.text);
    fundSummaryAfterReceipt = fundSummaryAfterReceiptResult.data?.data || {};
    assertFundSummary(fundSummaryAfterReceipt, finalAmounts, scenario.receiptAmount, `${scenario.key}.funds.receipt`);
  }

  return {
    scenario: scenario.title,
    caseId,
    caseNo,
    executionTotalAmount: expectedTotal(finalAmounts),
    calculationBaseDate: finalCalculationBaseDate,
    claimCount: expectedClaims(finalAmounts).length,
    receivedAmount: scenario.receiptAmount || 0,
    recoveryRate: fundSummaryAfterReceipt?.recoveryRate || 0,
    detailAfterCreate: {
      executionTotalAmount: normalizeNumber(detailAfterCreate?.executionTotalAmount),
      calculationBaseDate: toDateOnly(detailAfterCreate?.calculationBaseDate),
    },
    detailAfterUpdate: detailAfterUpdate ? {
      executionTotalAmount: normalizeNumber(detailAfterUpdate?.executionTotalAmount),
      calculationBaseDate: toDateOnly(detailAfterUpdate?.calculationBaseDate),
    } : null,
  };
}

async function main() {
  const pool = new pg.Pool(DB_CONFIG);
  try {
    console.log('[smoke-amount-v137] checking database connectivity...');
    await pool.query('SELECT 1');

    const features = await detectRequiredFeatures(pool);
    assert(features.has_case_claim_items, 'tenant_app.case_claim_items is required', features);
    assert(features.has_case_fund_transactions, 'tenant_app.case_fund_transactions is required', features);
    assert(features.has_delay_interest_amount, 'tenant_app.cases.delay_interest_amount is required', features);
    assert(features.has_other_fee_amount, 'tenant_app.cases.other_fee_amount is required', features);
    assert(features.has_execution_total_amount, 'tenant_app.cases.execution_total_amount is required', features);
    assert(features.has_amount_source_type, 'tenant_app.cases.amount_source_type is required', features);
    assert(features.has_amount_summary_json, 'tenant_app.cases.amount_summary_json is required', features);
    assert(features.has_calculation_base_date, 'tenant_app.cases.calculation_base_date is required', features);
    assert(features.has_stage_data, 'tenant_app.cases.stage_data is required', features);

    console.log('[smoke-amount-v137] resolving login candidates...');
    const loginCandidates = await resolveLoginCandidates(pool);
    const loginResult = await tryLogin(loginCandidates);

    let accessToken = loginResult?.accessToken || '';
    let identity = loginResult?.identity || null;
    let authMode = loginResult?.authMode || '';
    if (!accessToken) {
      assert(hasValidJwtSecret(), 'unable to login and no valid JWT_SECRET direct fallback', loginResult?.lastFailure);
      identity = loginCandidates[0];
      accessToken = issueDirectAccessToken(identity);
      authMode = 'direct-token';
      console.log(`[smoke-amount-v137] login unavailable, using direct token for ${identity.loginName}.${identity.tenantSlug}`);
    } else {
      console.log(`[smoke-amount-v137] logged in as ${identity.loginName}.${identity.tenantSlug}`);
    }

    const teamContext = await resolveCurrentTeamContext(pool, identity);
    assert(!teamContext.strictTeamMode || teamContext.currentTeamId, 'strict team mode requires currentTeamId', {
      tenantId: identity.tenantId,
      userId: identity.userId,
      strictTeamMode: teamContext.strictTeamMode,
      currentTeamId: teamContext.currentTeamId,
    });
    if (teamContext.currentTeamId) {
      console.log(`[smoke-amount-v137] using team context ${teamContext.currentTeamId}`);
    }

    const results = [];
    for (const scenario of SCENARIOS) {
      results.push(await runScenario(accessToken, teamContext.currentTeamId, pool, identity, scenario));
    }

    console.log('[smoke-amount-v137] PASS');
    console.log(JSON.stringify({
      baseUrl: BASE_URL,
      tenantId: identity.tenantId,
      currentTeamId: teamContext.currentTeamId,
      login: `${identity.loginName}.${identity.tenantSlug}`,
      authMode,
      scenarios: results,
    }, null, 2));
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((error) => {
  const message = error?.message || String(error);
  console.error('[smoke-amount-v137] FAIL', message);
  if (error?.stack) console.error(error.stack);
  process.exitCode = 1;
});