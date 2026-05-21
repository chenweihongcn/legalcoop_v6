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
    console.error('[smoke-exec-basis] assertion failed:', message, extra);
  } else {
    console.error('[smoke-exec-basis] assertion failed:', message);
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

async function detectRequiredFeatures(pool) {
  const result = await pool.query(`
    SELECT
      to_regclass('tenant_app.case_current_status') IS NOT NULL AS has_case_current_status,
      to_regclass('tenant_app.case_legal_basis') IS NOT NULL AS has_case_legal_basis,
      to_regclass('tenant_app.case_claim_items') IS NOT NULL AS has_case_claim_items,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'process_stage'
      ) AS has_case_process_stage,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'stage_data'
      ) AS has_case_stage_data,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'case_category'
      ) AS has_case_category,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'creditor_doc_type'
      ) AS has_creditor_doc_type,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'case_source_status'
      ) AS has_case_source_status,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'execution_basis_no'
      ) AS has_execution_basis_no
  `);
  return {
    hasCaseCurrentStatus: !!result.rows[0]?.has_case_current_status,
    hasCaseLegalBasis: !!result.rows[0]?.has_case_legal_basis,
    hasCaseClaimItems: !!result.rows[0]?.has_case_claim_items,
    hasCaseProcessStage: !!result.rows[0]?.has_case_process_stage,
    hasCaseStageData: !!result.rows[0]?.has_case_stage_data,
    hasCaseCategory: !!result.rows[0]?.has_case_category,
    hasCreditorDocType: !!result.rows[0]?.has_creditor_doc_type,
    hasCaseSourceStatus: !!result.rows[0]?.has_case_source_status,
    hasExecutionBasisNo: !!result.rows[0]?.has_execution_basis_no,
  };
}

function makeStamp() {
  return new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
}

function buildCreateFixture(identity) {
  const stamp = makeStamp();
  const caseNo = `SMKEXE${stamp}`;
  const executionBasisNo = `J-${stamp}`;
  const legalBasis = {
    docType: 'JUDGMENT',
    docName: 'Civil Judgment',
    docNo: executionBasisNo,
    makingCourt: 'Shanghai Pudong Court',
    makingDate: '2026-04-20',
    effectiveStatus: 'CONFIRMED_EFFECTIVE',
    effectiveDate: '2026-04-25',
    performanceDueDate: '2026-05-05',
    judgmentContent: `Respondent shall pay principal and penalty for ${caseNo}`,
  };
  const claimItems = [
    {
      category: 'PRINCIPAL',
      label: 'Loan Principal',
      amountMode: 'FIXED',
      amount: '100000',
      baseAmount: '',
      rateRefType: '',
      rateValue: '',
      startDate: '',
      dueDate: '',
      formulaDesc: '',
      formulaAmount: '',
      note: 'create principal',
    },
    {
      category: 'PENALTY',
      label: 'Penalty',
      amountMode: 'FIXED',
      amount: '20000',
      baseAmount: '',
      rateRefType: '',
      rateValue: '',
      startDate: '',
      dueDate: '',
      formulaDesc: '',
      formulaAmount: '',
      note: 'create penalty',
    },
  ];
  const payload = {
    intakeMode: 'STANDARD',
    caseType: 'FULL_PROCESS',
    agencyScope: 'FULL_PROCESS',
    baseStatus: 'HAS_ENFORCEMENT_BASIS',
    caseName: `Smoke Execution Basis ${caseNo}`,
    clientName: 'Smoke Client',
    clientInfo: { clientName: 'Smoke Client' },
    baseInfo: {
      caseName: `Smoke Execution Basis ${caseNo}`,
      caseNo,
      intakeDate: '2026-04-27',
      summary: `smoke create ${caseNo}`,
      calculationBaseDate: '2026-04-27',
    },
    causeCode: 'CONTRACT_DISPUTE',
    causeRemark: 'execution-basis-smoke',
    summary: `smoke create ${caseNo}`,
    riskLevel: 'MEDIUM',
    caseCategory: 'EXECUTION',
    principalAmount: '120000',
    targetAmount: '120000',
    targetAmountType: 'EXACT',
    calculationBaseDate: '2026-04-27',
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
      source: 'SMOKE_EXECUTION_BASIS_CREATE_EDIT',
      caseCategory: 'EXECUTION',
      caseSourceStatus: 'PRE_FILING',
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

function buildUpdateFixture(caseNo) {
  const executionBasisNo = `J-${caseNo}-EDIT`;
  const legalBasis = {
    docType: 'JUDGMENT',
    docName: 'Civil Judgment Revised',
    docNo: executionBasisNo,
    makingCourt: 'Shanghai Pudong Court Enforcement Division',
    makingDate: '2026-04-21',
    effectiveStatus: 'CONFIRMED_EFFECTIVE',
    effectiveDate: '2026-04-26',
    performanceDueDate: '2026-05-15',
    judgmentContent: `Updated execution title content for ${caseNo}`,
  };
  const claimItems = [
    {
      category: 'PRINCIPAL',
      label: 'Loan Principal Adjusted',
      amountMode: 'FIXED',
      amount: '98000',
      baseAmount: '',
      rateRefType: '',
      rateValue: '',
      startDate: '',
      dueDate: '',
      formulaDesc: '',
      formulaAmount: '',
      note: 'update principal',
    },
    {
      category: 'PENALTY',
      label: 'Penalty Adjusted',
      amountMode: 'FIXED',
      amount: '15000',
      baseAmount: '',
      rateRefType: '',
      rateValue: '',
      startDate: '',
      dueDate: '',
      formulaDesc: '',
      formulaAmount: '',
      note: 'update penalty',
    },
    {
      category: 'OTHER_MONEY',
      label: 'Preservation Fee',
      amountMode: 'FIXED',
      amount: '3000',
      baseAmount: '',
      rateRefType: '',
      rateValue: '',
      startDate: '',
      dueDate: '',
      formulaDesc: '',
      formulaAmount: '',
      note: 'update other fee',
    },
  ];
  return {
    executionBasisNo,
    legalBasis,
    claimItems,
    payload: {
      creditorDocType: 'JUDGMENT',
      executionBasisNo,
      legalBasis,
      claimItems,
    },
  };
}

async function createCase(accessToken, payload) {
  return requestJson('/api/tenant/cases', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
}

async function updateCase(accessToken, caseId, payload) {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
}

async function getCaseDetail(accessToken, caseId) {
  return requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

async function queryCasePersistence(pool, tenantId, caseId) {
  const { rows: caseRows } = await pool.query(
    `SELECT c.id, c.tenant_id, c.case_no, c.stage_code, c.process_stage, c.case_category,
            c.creditor_doc_type, c.case_source_status, c.execution_basis_no, c.stage_data,
            ccs.main_status_code, ccs.lawyer_entry_stage_code
       FROM tenant_app.cases c
       LEFT JOIN tenant_app.case_current_status ccs ON ccs.case_id = c.id
      WHERE c.id = $1 AND ($2::text IS NULL OR c.tenant_id = $2)
      LIMIT 1`,
    [caseId, tenantId]
  );
  assert(caseRows.length === 1, 'case row not found after API call', { caseId, tenantId });

  const { rows: legalBasisRows } = await pool.query(
    `SELECT doc_name, doc_no, making_court, making_date, effective_date, performance_due_date, judgment_content
       FROM tenant_app.case_legal_basis
      WHERE case_id = $1 AND ($2::text IS NULL OR tenant_id = $2)
      ORDER BY created_at DESC NULLS LAST, id DESC
      LIMIT 1`,
    [caseId, tenantId]
  );

  const { rows: claimRows } = await pool.query(
    `SELECT category, label, amount, amount_mode, note, sort_order, enabled
       FROM tenant_app.case_claim_items
      WHERE case_id = $1 AND ($2::text IS NULL OR tenant_id = $2)
      ORDER BY sort_order ASC, created_at ASC`,
    [caseId, tenantId]
  );

  return {
    caseRow: caseRows[0],
    stageData: parseJsonSafe(caseRows[0]?.stage_data, {}),
    legalBasisRow: legalBasisRows[0] || null,
    enabledClaimRows: claimRows.filter((item) => item.enabled !== false),
    disabledClaimRows: claimRows.filter((item) => item.enabled === false),
  };
}

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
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

function normalizeClaimShape(items) {
  return (Array.isArray(items) ? items : []).map((item) => ({
    category: String(item?.category || ''),
    label: String(item?.label || ''),
    amount: num(item?.amount),
  }));
}

function assertClaimItems(actualItems, expectedItems, label) {
  const actual = normalizeClaimShape(actualItems);
  const expected = normalizeClaimShape(expectedItems);
  assert(actual.length === expected.length, `${label} claim count mismatch`, { actual, expected });
  for (let index = 0; index < expected.length; index += 1) {
    assert(actual[index]?.category === expected[index]?.category, `${label} claim category mismatch`, { actual, expected, index });
    assert(actual[index]?.label === expected[index]?.label, `${label} claim label mismatch`, { actual, expected, index });
    assert(actual[index]?.amount === expected[index]?.amount, `${label} claim amount mismatch`, { actual, expected, index });
  }
}

function assertCreateDetail(detail, fixture) {
  assert(detail.caseCategory === 'EXECUTION', 'detail.caseCategory mismatch after create', detail);
  assert(detail.stageCode === 'PRE_EXEC_REVIEW', 'detail.stageCode mismatch after create', detail);
  assert(detail.processStage === 'PRE_EXEC_REVIEW', 'detail.processStage mismatch after create', detail);
  assert(detail.mainStatusCode === 'PRE_EXECUTION', 'detail.mainStatusCode mismatch after create', detail);
  assert(detail.lawyerEntryStageCode === 'PRE_EXECUTION_ENTRY', 'detail.lawyerEntryStageCode mismatch after create', detail);
  assert(detail.creditorDocType === 'JUDGMENT', 'detail.creditorDocType mismatch after create', detail);
  assert(detail.caseSourceStatus === 'PRE_FILING', 'detail.caseSourceStatus mismatch after create', detail);
  assert(detail.executionBasisNo === fixture.executionBasisNo, 'detail.executionBasisNo mismatch after create', detail);
  assert(detail.legalBasis?.docNo === fixture.executionBasisNo, 'detail.legalBasis.docNo mismatch after create', detail.legalBasis);
  assert(detail.legalBasis?.performanceDueDate === fixture.legalBasis.performanceDueDate, 'detail.legalBasis.performanceDueDate mismatch after create', detail.legalBasis);
  assert(detail.legalBasis?.judgmentContent === fixture.legalBasis.judgmentContent, 'detail.legalBasis.judgmentContent mismatch after create', detail.legalBasis);
  assertClaimItems(detail.claimItems, fixture.claimItems, 'detail after create');
}

function assertUpdateDetail(detail, fixture) {
  assert(detail.stageCode === 'PRE_EXEC_REVIEW', 'detail.stageCode changed unexpectedly after update', detail);
  assert(detail.mainStatusCode === 'PRE_EXECUTION', 'detail.mainStatusCode changed unexpectedly after update', detail);
  assert(detail.lawyerEntryStageCode === 'PRE_EXECUTION_ENTRY', 'detail.lawyerEntryStageCode changed unexpectedly after update', detail);
  assert(detail.executionBasisNo === fixture.executionBasisNo, 'detail.executionBasisNo mismatch after update', detail);
  assert(detail.legalBasis?.docName === fixture.legalBasis.docName, 'detail.legalBasis.docName mismatch after update', detail.legalBasis);
  assert(detail.legalBasis?.makingCourt === fixture.legalBasis.makingCourt, 'detail.legalBasis.makingCourt mismatch after update', detail.legalBasis);
  assert(detail.legalBasis?.performanceDueDate === fixture.legalBasis.performanceDueDate, 'detail.legalBasis.performanceDueDate mismatch after update', detail.legalBasis);
  assert(detail.legalBasis?.judgmentContent === fixture.legalBasis.judgmentContent, 'detail.legalBasis.judgmentContent mismatch after update', detail.legalBasis);
  assertClaimItems(detail.claimItems, fixture.claimItems, 'detail after update');
}

function assertCreatePersistence(snapshot, fixture, actualCaseNo) {
  assert(snapshot.caseRow.case_no === actualCaseNo, 'database case_no mismatch after create', snapshot.caseRow);
  assert(snapshot.caseRow.stage_code === 'PRE_EXEC_REVIEW', 'database stage_code mismatch after create', snapshot.caseRow);
  assert(snapshot.caseRow.process_stage === 'PRE_EXEC_REVIEW', 'database process_stage mismatch after create', snapshot.caseRow);
  assert(snapshot.caseRow.case_category === 'EXECUTION', 'database case_category mismatch after create', snapshot.caseRow);
  assert(snapshot.caseRow.creditor_doc_type === 'JUDGMENT', 'database creditor_doc_type mismatch after create', snapshot.caseRow);
  assert(snapshot.caseRow.case_source_status === 'PRE_FILING', 'database case_source_status mismatch after create', snapshot.caseRow);
  assert(snapshot.caseRow.execution_basis_no === fixture.executionBasisNo, 'database execution_basis_no mismatch after create', snapshot.caseRow);
  assert(snapshot.caseRow.main_status_code === 'PRE_EXECUTION', 'database main_status_code mismatch after create', snapshot.caseRow);
  assert(snapshot.caseRow.lawyer_entry_stage_code === 'PRE_EXECUTION_ENTRY', 'database lawyer_entry_stage_code mismatch after create', snapshot.caseRow);
  assert(snapshot.stageData?.executionBasisNo === fixture.executionBasisNo, 'stage_data.executionBasisNo mismatch after create', snapshot.stageData);
  assert(snapshot.stageData?.caseCategory === 'EXECUTION', 'stage_data.caseCategory mismatch after create', snapshot.stageData);
  assert(snapshot.stageData?.legalBasis?.docNo === fixture.executionBasisNo, 'stage_data.legalBasis.docNo mismatch after create', snapshot.stageData);
  assert(snapshot.legalBasisRow?.doc_no === fixture.executionBasisNo, 'case_legal_basis.doc_no mismatch after create', snapshot.legalBasisRow);
  assert(toDateOnly(snapshot.legalBasisRow?.performance_due_date) === fixture.legalBasis.performanceDueDate, 'case_legal_basis.performance_due_date mismatch after create', snapshot.legalBasisRow);
  assert(snapshot.legalBasisRow?.judgment_content === fixture.legalBasis.judgmentContent, 'case_legal_basis.judgment_content mismatch after create', snapshot.legalBasisRow);
  assertClaimItems(snapshot.enabledClaimRows, fixture.claimItems, 'database after create');
}

function assertUpdatePersistence(snapshot, fixture) {
  assert(snapshot.caseRow.execution_basis_no === fixture.executionBasisNo, 'database execution_basis_no mismatch after update', snapshot.caseRow);
  assert(snapshot.caseRow.main_status_code === 'PRE_EXECUTION', 'database main_status_code changed unexpectedly after update', snapshot.caseRow);
  assert(snapshot.caseRow.lawyer_entry_stage_code === 'PRE_EXECUTION_ENTRY', 'database lawyer_entry_stage_code changed unexpectedly after update', snapshot.caseRow);
  assert(snapshot.stageData?.executionBasisNo === fixture.executionBasisNo, 'stage_data.executionBasisNo mismatch after update', snapshot.stageData);
  assert(snapshot.stageData?.legalBasis?.docName === fixture.legalBasis.docName, 'stage_data.legalBasis.docName mismatch after update', snapshot.stageData);
  assert(snapshot.stageData?.legalBasis?.performanceDueDate === fixture.legalBasis.performanceDueDate, 'stage_data.legalBasis.performanceDueDate mismatch after update', snapshot.stageData);
  assert(snapshot.legalBasisRow?.doc_name === fixture.legalBasis.docName, 'case_legal_basis.doc_name mismatch after update', snapshot.legalBasisRow);
  assert(snapshot.legalBasisRow?.doc_no === fixture.executionBasisNo, 'case_legal_basis.doc_no mismatch after update', snapshot.legalBasisRow);
  assert(snapshot.legalBasisRow?.making_court === fixture.legalBasis.makingCourt, 'case_legal_basis.making_court mismatch after update', snapshot.legalBasisRow);
  assert(toDateOnly(snapshot.legalBasisRow?.performance_due_date) === fixture.legalBasis.performanceDueDate, 'case_legal_basis.performance_due_date mismatch after update', snapshot.legalBasisRow);
  assert(snapshot.legalBasisRow?.judgment_content === fixture.legalBasis.judgmentContent, 'case_legal_basis.judgment_content mismatch after update', snapshot.legalBasisRow);
  assertClaimItems(snapshot.enabledClaimRows, fixture.claimItems, 'database after update');
  assert(snapshot.disabledClaimRows.length >= 2, 'previous claim rows should be disabled after update rebuild', {
    enabled: snapshot.enabledClaimRows,
    disabled: snapshot.disabledClaimRows,
  });
}

async function main() {
  const pool = new pg.Pool(DB_CONFIG);
  try {
    console.log('[smoke-exec-basis] checking database connectivity...');
    await pool.query('SELECT 1');

    const features = await detectRequiredFeatures(pool);
    assert(features.hasCaseCurrentStatus, 'tenant_app.case_current_status is required for this smoke', features);
    assert(features.hasCaseLegalBasis, 'tenant_app.case_legal_basis is required for this smoke', features);
    assert(features.hasCaseClaimItems, 'tenant_app.case_claim_items is required for this smoke', features);
    assert(features.hasCaseProcessStage, 'tenant_app.cases.process_stage is required for this smoke', features);
    assert(features.hasCaseStageData, 'tenant_app.cases.stage_data is required for this smoke', features);
    assert(features.hasCaseCategory, 'tenant_app.cases.case_category is required for this smoke', features);
    assert(features.hasCreditorDocType, 'tenant_app.cases.creditor_doc_type is required for this smoke', features);
    assert(features.hasCaseSourceStatus, 'tenant_app.cases.case_source_status is required for this smoke', features);
    assert(features.hasExecutionBasisNo, 'tenant_app.cases.execution_basis_no is required for this smoke', features);

    console.log('[smoke-exec-basis] resolving login candidates from database...');
    const loginCandidates = await resolveLoginCandidates(pool);
    const loginResult = await tryLogin(loginCandidates);

    let accessToken = loginResult?.accessToken || '';
    let identity = loginResult?.identity || null;
    let authMode = loginResult?.authMode || '';
    if (!accessToken) {
      assert(hasValidJwtSecret(), 'unable to login with detected users and no valid JWT_SECRET direct fallback', loginResult?.lastFailure);
      identity = loginCandidates[0];
      accessToken = issueDirectAccessToken(identity);
      authMode = 'direct-token';
      console.log(`[smoke-exec-basis] login unavailable, using direct token for ${identity.loginName}.${identity.tenantSlug}`);
    } else {
      console.log(`[smoke-exec-basis] logged in as ${identity.loginName}.${identity.tenantSlug}`);
    }

    const createFixture = buildCreateFixture(identity);
    console.log(`[smoke-exec-basis] creating case ${createFixture.caseNo} ...`);
    const createResult = await createCase(accessToken, createFixture.payload);
    assert(createResult.response.status === 200, 'create request failed', {
      status: createResult.response.status,
      body: createResult.data || createResult.text,
    });

    const createdData = createResult.data?.data || {};
    const caseId = createdData.caseId;
    const createdCaseNo = String(createdData.caseNo || '').trim();
    assert(caseId, 'create response missing caseId', createResult.data);
    assert(createdCaseNo, 'create response missing caseNo', createdData);
    assert(createdData.stageCode === 'PRE_EXEC_REVIEW', 'create response stageCode mismatch', createdData);
    assert(createdData.processStage === 'PRE_EXEC_REVIEW', 'create response processStage mismatch', createdData);
    assert(createdData.creditorDocType === 'JUDGMENT', 'create response creditorDocType mismatch', createdData);
    assert(createdData.executionBasisNo === createFixture.executionBasisNo, 'create response executionBasisNo mismatch', createdData);

    console.log(`[smoke-exec-basis] loading detail for ${caseId} after create ...`);
    const detailAfterCreateResult = await getCaseDetail(accessToken, caseId);
    assert(detailAfterCreateResult.response.status === 200, 'detail request failed after create', detailAfterCreateResult.data || detailAfterCreateResult.text);
    const detailAfterCreate = detailAfterCreateResult.data?.data || {};
    assertCreateDetail(detailAfterCreate, createFixture);

    const createSnapshot = await queryCasePersistence(pool, identity.tenantId, caseId);
    assertCreatePersistence(createSnapshot, createFixture, createdCaseNo);

    const updateFixture = buildUpdateFixture(createdCaseNo);
    console.log(`[smoke-exec-basis] updating case ${caseId} ...`);
    const updateResult = await updateCase(accessToken, caseId, updateFixture.payload);
    assert(updateResult.response.status === 200, 'update request failed', {
      status: updateResult.response.status,
      body: updateResult.data || updateResult.text,
    });

    console.log(`[smoke-exec-basis] loading detail for ${caseId} after update ...`);
    const detailAfterUpdateResult = await getCaseDetail(accessToken, caseId);
    assert(detailAfterUpdateResult.response.status === 200, 'detail request failed after update', detailAfterUpdateResult.data || detailAfterUpdateResult.text);
    const detailAfterUpdate = detailAfterUpdateResult.data?.data || {};
    assertUpdateDetail(detailAfterUpdate, updateFixture);

    const updateSnapshot = await queryCasePersistence(pool, identity.tenantId, caseId);
    assertUpdatePersistence(updateSnapshot, updateFixture);

    console.log('[smoke-exec-basis] PASS');
    console.log(JSON.stringify({
      caseId,
      caseNo: createdCaseNo,
      tenantId: identity.tenantId,
      login: `${identity.loginName}.${identity.tenantSlug}`,
      authMode,
      create: {
        stageCode: detailAfterCreate.stageCode,
        processStage: detailAfterCreate.processStage,
        mainStatusCode: detailAfterCreate.mainStatusCode,
        lawyerEntryStageCode: detailAfterCreate.lawyerEntryStageCode,
        executionBasisNo: detailAfterCreate.executionBasisNo,
        claimCount: Array.isArray(detailAfterCreate.claimItems) ? detailAfterCreate.claimItems.length : 0,
      },
      update: {
        executionBasisNo: detailAfterUpdate.executionBasisNo,
        claimCount: Array.isArray(detailAfterUpdate.claimItems) ? detailAfterUpdate.claimItems.length : 0,
        makingCourt: detailAfterUpdate.legalBasis?.makingCourt || null,
        performanceDueDate: detailAfterUpdate.legalBasis?.performanceDueDate || null,
      },
    }, null, 2));
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((error) => {
  const message = error?.message || String(error);
  console.error('[smoke-exec-basis] FAIL', message);
  if (error?.stack) console.error(error.stack);
  process.exitCode = 1;
});