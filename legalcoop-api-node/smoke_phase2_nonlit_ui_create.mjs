import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import pg from 'pg';

const { Pool } = pg;
const WEB_REQUIRE = createRequire(new URL('../legalcoop-web/package.json', import.meta.url));

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';
const FRONTEND_BASE_URL = process.env.FRONTEND_BASE_URL || process.env.PW_BASE_URL || 'http://127.0.0.1:5173';
const JWT_SECRET = String(process.env.JWT_SECRET || '').trim();
const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 15432),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
};

function readEnvValue(names) {
  for (const name of names) {
    const value = process.env[name];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value).trim();
    }
  }
  return null;
}

function readBooleanEnv(names, fallback) {
  const raw = readEnvValue(names);
  if (raw === null) return fallback;
  return !['0', 'false', 'no', 'off'].includes(raw.toLowerCase());
}

function readNumberEnv(names, fallback) {
  const raw = readEnvValue(names);
  if (raw === null) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const PLAYWRIGHT_HEADLESS = readBooleanEnv(['PLAYWRIGHT_HEADLESS', 'PW_HEADLESS'], true);
const BROWSER_TIMEOUT_MS = readNumberEnv(['PLAYWRIGHT_TIMEOUT_MS', 'PW_TIMEOUT_MS'], 30000);
const PREFERRED_UI_LOGIN_NAME = String(readEnvValue(['SMOKE_UI_LOGIN_NAME']) || '').trim().toLowerCase();
const REQUESTED_FILTER = String(process.argv[2] || readEnvValue(['SMOKE_CASE_FLOW_SCENARIO', 'SMOKE_NONLIT_SUBTYPE', 'SMOKE_NONLIT_SCENARIO']) || '').trim().toUpperCase();

const NONLITIGATION_SUBTYPE_DEFS = [
  { code: 'PAYMENT_ORDER', label: '支付令' },
  { code: 'JUDICIAL_CONFIRMATION', label: '司法确认 / 确认调解协议' },
  { code: 'SECURITY_REALIZATION', label: '实现担保物权' },
  { code: 'NOTARIZED_DEBT_EXEC', label: '公证赋强' },
];

function buildScenario({ agencyScope, subtype, selectorKeys = [] }) {
  const scopePrefix = agencyScope === 'FULL_PROCESS' ? 'full' : 'stage';
  const expectedBaseStatus = agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : null;
  return {
    key: `${scopePrefix}_nonlit_active_${String(subtype.code || '').trim().toLowerCase()}`,
    label: `${agencyScope} + NONLITIGATION_ACTIVE + ${subtype.code}`,
    agencyScope,
    currentProcedureNode: 'NONLITIGATION_ACTIVE',
    procedureNodeCardTitle: '非诉程序中',
    caseCategory: 'NON_LITIGATION_EXECUTION',
    procedureCategoryL1: 'NON_LITIGATION',
    procedureCategoryL2: subtype.code,
    procedureTypeFieldLabel: '非诉程序类型',
    preProcedureTypeCode: subtype.code,
    preProcedureTypeLabel: subtype.label,
    expectedBaseStatus,
    mainStatusCode: 'PRE_PROCEDURE_ONGOING',
    lawyerEntryStageCode: 'PRE_PROCEDURE_ONGOING_ENTRY',
    agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_ONGOING' : null,
    expectedAutoCaseTrack: agencyScope === 'STAGE_PROCESS' ? 'STAGE_ONLY' : 'PRE_TO_EXECUTION_FULL_PROCESS',
    expectedLegalBasis: { mode: 'EMPTY' },
    expectedExecutionFields: { enforcementCourt: null, enforcementCaseNo: null },
    selectorKeys: [
      `${agencyScope}_${subtype.code}`,
      `${scopePrefix}_nonlit_${subtype.code}`,
      ...selectorKeys,
    ].map((item) => String(item || '').trim().toUpperCase()).filter(Boolean),
  };
}

function buildLitigationScenario({
  key,
  label,
  agencyScope = 'STAGE_PROCESS',
  procedureCategoryL2,
  preProcedureTypeLabel,
  selectorKeys = [],
}) {
  return {
    key,
    label,
    agencyScope,
    currentProcedureNode: 'LITIGATION_ACTIVE',
    procedureNodeCardTitle: '诉讼中',
    caseCategory: 'LITIGATION_EXECUTION',
    procedureCategoryL1: 'LITIGATION',
    procedureCategoryL2,
    procedureTypeFieldLabel: '诉讼程序类型',
    preProcedureTypeCode: null,
    preProcedureTypeLabel,
    expectedBaseStatus: agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : null,
    mainStatusCode: 'PRE_PROCEDURE_ONGOING',
    lawyerEntryStageCode: 'PRE_PROCEDURE_ONGOING_ENTRY',
    agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_ONGOING' : null,
    expectedAutoCaseTrack: agencyScope === 'FULL_PROCESS' ? 'PRE_TO_EXECUTION_FULL_PROCESS' : 'STAGE_ONLY',
    expectedLegalBasis: { mode: 'EMPTY' },
    expectedExecutionFields: { enforcementCourt: null, enforcementCaseNo: null },
    selectorKeys,
  };
}

function buildArbitrationScenario({ key, label, agencyScope = 'STAGE_PROCESS', selectorKeys = [] }) {
  return {
    key,
    label,
    agencyScope,
    currentProcedureNode: 'ARBITRATION_ACTIVE',
    procedureNodeCardTitle: '仲裁中',
    caseCategory: 'ARBITRATION_EXECUTION',
    procedureCategoryL1: 'ARBITRATION',
    procedureCategoryL2: 'COMMERCIAL_ARBITRATION',
    procedureTypeFieldLabel: '仲裁程序类型',
    preProcedureTypeCode: null,
    preProcedureTypeLabel: '民商事仲裁',
    expectedBaseStatus: agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : null,
    mainStatusCode: 'PRE_PROCEDURE_ONGOING',
    lawyerEntryStageCode: 'PRE_PROCEDURE_ONGOING_ENTRY',
    agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_ONGOING' : null,
    expectedAutoCaseTrack: agencyScope === 'FULL_PROCESS' ? 'PRE_TO_EXECUTION_FULL_PROCESS' : 'STAGE_ONLY',
    expectedLegalBasis: { mode: 'EMPTY' },
    expectedExecutionFields: { enforcementCourt: null, enforcementCaseNo: null },
    selectorKeys,
  };
}

function buildExecutionScenario({
  key,
  label,
  currentProcedureNode,
  selectorKeys = [],
  mainStatusCode,
  lawyerEntryStageCode,
  agencyStage,
  legalBasisInput,
  expectedLegalBasis,
  executionInput,
  expectedExecutionFields,
  expectedViews,
  executionStagePreset,
  detailPageTexts = [],
  expectedCurrentTrackCode,
}) {
  const isExecutionActive = currentProcedureNode === 'EXECUTION_ACTIVE';
  const legalBasisDocNo = isExecutionActive ? 'UI-SMOKE-EXEC-LEGAL-2026-001' : 'UI-SMOKE-PRE-EXEC-LEGAL-2026-001';
  const defaultExecutionFields = isExecutionActive
    ? {
        enforcementCourt: 'UI Smoke Enforcement Court',
        enforcementCaseNo: 'UI-SMOKE-EXEC-CASE-2026-001',
      }
    : { enforcementCourt: null, enforcementCaseNo: null };
  const defaultMainStatusCode = isExecutionActive ? 'FIRST_ENFORCEMENT' : 'PRE_EXECUTION';
  const defaultLawyerEntryStageCode = isExecutionActive ? 'FIRST_ENFORCEMENT_ENTRY' : 'PRE_EXECUTION_ENTRY';
  const defaultAgencyStage = isExecutionActive ? 'FIRST_ENFORCEMENT' : 'PRE_EXECUTION';
  const resolvedLegalBasisInput = legalBasisInput !== undefined
    ? legalBasisInput
    : {
        sourceType: 'COURT_EFFECTIVE_DOC',
        creditorDocType: 'JUDGMENT',
        docNo: legalBasisDocNo,
        issuingOrg: 'UI Smoke Court',
      };
  const resolvedExecutionInput = executionInput !== undefined
    ? executionInput
    : (isExecutionActive ? defaultExecutionFields : null);
  const resolvedExpectedExecutionFields = expectedExecutionFields !== undefined
    ? expectedExecutionFields
    : defaultExecutionFields;
  return {
    key,
    label,
    agencyScope: 'STAGE_PROCESS',
    currentProcedureNode,
    procedureNodeCardTitle: isExecutionActive ? '已进入执行程序' : '已具执行条件，待申请执行',
    caseCategory: 'EXECUTION',
    procedureCategoryL1: null,
    procedureCategoryL2: null,
    procedureTypeFieldLabel: null,
    preProcedureTypeCode: null,
    preProcedureTypeLabel: null,
    expectedBaseStatus: null,
    mainStatusCode: mainStatusCode || defaultMainStatusCode,
    lawyerEntryStageCode: lawyerEntryStageCode || defaultLawyerEntryStageCode,
    agencyStage: agencyStage !== undefined ? agencyStage : defaultAgencyStage,
    expectedAutoCaseTrack: 'STAGE_ONLY',
    expectedCurrentTrackCode,
    legalBasisInput: resolvedLegalBasisInput,
    expectedLegalBasis: expectedLegalBasis || { mode: 'PRESENT', docNo: legalBasisDocNo, expectDocName: true },
    executionInput: resolvedExecutionInput,
    expectedExecutionFields: resolvedExpectedExecutionFields,
    expectedViews: Array.isArray(expectedViews)
      ? expectedViews.map((item) => String(item || '').trim().toUpperCase()).filter(Boolean)
      : null,
    executionStagePreset: executionStagePreset || null,
    detailPageTexts,
    selectorKeys,
  };
}

function resolveScenarios() {
  const stageScenarios = NONLITIGATION_SUBTYPE_DEFS.map((subtype) => buildScenario({
    agencyScope: 'STAGE_PROCESS',
    subtype,
  }));
  const stagePaymentOrderScenario = stageScenarios.find((item) => item.preProcedureTypeCode === 'PAYMENT_ORDER');
  assert(stagePaymentOrderScenario, 'missing stage payment-order smoke scenario');
  const fullProcessRepresentative = buildScenario({
    agencyScope: 'FULL_PROCESS',
    subtype: NONLITIGATION_SUBTYPE_DEFS[0],
    selectorKeys: ['FULL_PROCESS_PAYMENT_ORDER', 'PHASE2D_FULL_PROCESS_PAYMENT_ORDER'],
  });
  const phase3aLitigationScenario = buildLitigationScenario({
    key: 'phase3a_lit_stage_civil_first_instance',
    label: 'STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE',
    procedureCategoryL2: 'CIVIL_FIRST_INSTANCE',
    preProcedureTypeLabel: '民事一审',
    selectorKeys: [
      'PHASE3A_LIT_STAGE_CIVIL_FIRST_INSTANCE',
      'STAGE_PROCESS_LITIGATION_ACTIVE_CIVIL_FIRST_INSTANCE',
      'LITIGATION_ACTIVE_CIVIL_FIRST_INSTANCE',
    ],
  });
  const phase3bLitigationScenario = buildLitigationScenario({
    key: 'phase3b_lit_stage_civil_second_instance',
    label: 'STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_SECOND_INSTANCE',
    procedureCategoryL2: 'CIVIL_SECOND_INSTANCE',
    preProcedureTypeLabel: '民事二审',
    selectorKeys: [
      'PHASE3B_LIT_STAGE_CIVIL_SECOND_INSTANCE',
      'STAGE_PROCESS_LITIGATION_ACTIVE_CIVIL_SECOND_INSTANCE',
      'LITIGATION_ACTIVE_CIVIL_SECOND_INSTANCE',
    ],
  });
  const phase3cLitigationScenario = buildLitigationScenario({
    key: 'phase3c_lit_stage_civil_retrial',
    label: 'STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_RETRIAL',
    procedureCategoryL2: 'CIVIL_RETRIAL',
    preProcedureTypeLabel: '民事再审',
    selectorKeys: [
      'PHASE3C_LIT_STAGE_CIVIL_RETRIAL',
      'STAGE_PROCESS_LITIGATION_ACTIVE_CIVIL_RETRIAL',
      'LITIGATION_ACTIVE_CIVIL_RETRIAL',
    ],
  });
  const phase4aArbitrationScenario = buildArbitrationScenario({
    key: 'phase4a_stage_arbitration_active_commercial_arbitration',
    label: 'STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION',
    agencyScope: 'STAGE_PROCESS',
    selectorKeys: [
      'PHASE4A_STAGE_ARBITRATION_ACTIVE_COMMERCIAL_ARBITRATION',
      'STAGE_PROCESS_ARBITRATION_ACTIVE_COMMERCIAL_ARBITRATION',
      'ARBITRATION_ACTIVE_COMMERCIAL_ARBITRATION',
      'COMMERCIAL_ARBITRATION',
    ],
  });
  const phase4bFullProcessArbitrationScenario = buildArbitrationScenario({
    key: 'phase4b_full_arbitration_active_commercial_arbitration',
    label: 'FULL_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION',
    agencyScope: 'FULL_PROCESS',
    selectorKeys: [
      'PHASE4B_FULL_ARBITRATION_ACTIVE_COMMERCIAL_ARBITRATION',
      'FULL_PROCESS_ARBITRATION_ACTIVE_COMMERCIAL_ARBITRATION',
      'FULL_ARBITRATION_ACTIVE_COMMERCIAL_ARBITRATION',
    ],
  });
  const stagePreExecutionScenario = buildExecutionScenario({
    key: 'stage_pre_execution_ready',
    label: 'STAGE_PROCESS + PRE_EXECUTION_READY',
    currentProcedureNode: 'PRE_EXECUTION_READY',
    selectorKeys: [
      'PRE_EXECUTION_READY',
      'STAGE_PROCESS_PRE_EXECUTION_READY',
      'PHASE4A_STAGE_PRE_EXECUTION_READY',
    ],
  });
  const stageExecutionActiveScenario = buildExecutionScenario({
    key: 'stage_execution_active',
    label: 'STAGE_PROCESS + EXECUTION_ACTIVE',
    currentProcedureNode: 'EXECUTION_ACTIVE',
    expectedViews: ['EXECUTION'],
    expectedCurrentTrackCode: 'EXECUTION',
    selectorKeys: [
      'EXECUTION_ACTIVE',
      'STAGE_PROCESS_EXECUTION_ACTIVE',
      'PHASE4A_STAGE_EXECUTION_ACTIVE',
    ],
  });
  const stageExecutionPostTerminationManagingScenario = buildExecutionScenario({
    key: 'stage_execution_active_post_termination_managing_create_smoke',
    label: 'STAGE_PROCESS + EXECUTION_ACTIVE + POST_TERMINATION_THIS_TIME_MANAGING',
    currentProcedureNode: 'EXECUTION_ACTIVE',
    mainStatusCode: 'POST_TERMINATION_THIS_TIME_MANAGING',
    lawyerEntryStageCode: 'POST_TERMINATION_THIS_TIME_MANAGING_ENTRY',
    agencyStage: 'POST_TERMINATION_THIS_TIME_MANAGING',
    legalBasisInput: null,
    expectedLegalBasis: { mode: 'EMPTY' },
    executionInput: {
      enforcementCourt: 'UI Smoke Post-Termination Court',
      enforcementCaseNo: 'UI-SMOKE-POST-TERM-CASE-2026-001',
    },
    expectedExecutionFields: {
      enforcementCourt: 'UI Smoke Post-Termination Court',
      enforcementCaseNo: 'UI-SMOKE-POST-TERM-CASE-2026-001',
    },
    expectedViews: ['EXECUTION', 'TERMINATED'],
    executionStagePreset: {
      sectionTitle: '执行阶段预设',
      title: '终本续管案件',
      expectedTexts: [
        '终本续管属于执行链内部状态，不会新增程序节点；这里只切换执行内部主状态。',
        '终本续管案件提交后仍会保持 EXECUTION_ACTIVE，并继续同时进入 execution 与 terminated 视图。',
      ],
    },
    detailPageTexts: ['终本续管', '执行主程序上下文', '终本续管仍属于执行链'],
    expectedCurrentTrackCode: 'EXECUTION',
    selectorKeys: [
      'STAGE_PROCESS_EXECUTION_ACTIVE_POST_TERMINATION_MANAGING_CREATE_SMOKE',
      'STAGE_EXECUTION_ACTIVE_POST_TERMINATION_MANAGING',
      'POST_TERMINATION_THIS_TIME_MANAGING',
    ],
  });
  const phase3dFullProcessLitigationScenario = buildLitigationScenario({
    key: 'phase3d_lit_full_civil_first_instance',
    label: 'FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE',
    agencyScope: 'FULL_PROCESS',
    procedureCategoryL2: 'CIVIL_FIRST_INSTANCE',
    preProcedureTypeLabel: '民事一审',
    selectorKeys: [
      'PHASE3D_FULL_LIT_CIVIL_FIRST_INSTANCE',
      'FULL_PROCESS_LITIGATION_ACTIVE_CIVIL_FIRST_INSTANCE',
      'FULL_LITIGATION_ACTIVE_CIVIL_FIRST_INSTANCE',
    ],
  });
  const defaultScenarios = [
    phase4bFullProcessArbitrationScenario,
    phase4aArbitrationScenario,
    phase3aLitigationScenario,
    stagePaymentOrderScenario,
    stagePreExecutionScenario,
    stageExecutionActiveScenario,
  ];
  const allScenarios = [
    ...stageScenarios,
    fullProcessRepresentative,
    phase3aLitigationScenario,
    phase3bLitigationScenario,
    phase3cLitigationScenario,
    phase3dFullProcessLitigationScenario,
    phase4aArbitrationScenario,
    phase4bFullProcessArbitrationScenario,
    stagePreExecutionScenario,
    stageExecutionPostTerminationManagingScenario,
    stageExecutionActiveScenario,
  ];

  if (!REQUESTED_FILTER) return defaultScenarios;

  const stageSubtypeMatch = stageScenarios.filter((item) => item.preProcedureTypeCode === REQUESTED_FILTER);
  if (stageSubtypeMatch.length > 0) {
    return stageSubtypeMatch;
  }

  const filtered = allScenarios.filter((item) => {
    const keys = [item.key, ...item.selectorKeys].map((entry) => String(entry || '').trim().toUpperCase());
    return keys.includes(REQUESTED_FILTER);
  });
  assert(filtered.length > 0, `unsupported case-flow smoke selector: ${REQUESTED_FILTER}`, {
    supportedSubtypeFilters: stageScenarios.map((item) => item.preProcedureTypeCode),
    supportedScenarioFilters: allScenarios.flatMap((item) => [item.key, ...item.selectorKeys]),
  });
  if (filtered.length === 1 && filtered[0].key === stageExecutionPostTerminationManagingScenario.key) {
    return [stageExecutionPostTerminationManagingScenario, stageExecutionActiveScenario];
  }
  return filtered;
}

function assert(condition, message, extra) {
  if (condition) return;
  if (extra !== undefined) {
    console.error('[phase2-nonlit-ui] assertion failed:', message, extra);
  } else {
    console.error('[phase2-nonlit-ui] assertion failed:', message);
  }
  throw new Error(message);
}

function normalizeNullableText(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function assertEqual(label, actual, expected, extra) {
  const normalizedActual = normalizeNullableText(actual);
  const normalizedExpected = normalizeNullableText(expected);
  assert(normalizedActual === normalizedExpected, label, {
    expected: normalizedExpected,
    actual: normalizedActual,
    ...(extra || {}),
  });
}

function parseJsonSafe(value, fallback = null) {
  if (value == null) return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(String(value));
  } catch {
    return fallback;
  }
}

function issueDirectAccessToken(identity) {
  assert(JWT_SECRET.length >= 32, 'JWT_SECRET is required for direct token auth');
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    sub: identity.userId,
    user_id: identity.userId,
    tenant_id: identity.tenantId,
    tenant_slug: identity.tenantSlug,
    role_code: identity.roleCode || null,
    display_name: identity.displayName || null,
    tenant_name: identity.tenantName || '',
    entry_type: 'TENANT',
    login_type: 'PASSWORD',
    must_reset_password: false,
    iat: nowSec,
    exp: nowSec + 86400,
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

function getCandidatePasswordsForIdentity(identity) {
  const loginName = String(identity?.loginName || '').trim();
  const base = ['admin123', '123456', 'admin', 'test'];
  const extra = loginName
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
  return Array.from(new Set([...base, ...extra]));
}

async function requestJson(pathname, { method = 'GET', token, body } = {}) {
  let response;
  try {
    response = await fetch(`${BASE_URL}${pathname}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    throw new Error(`request failed ${method} ${BASE_URL}${pathname}: ${error?.message || error}`);
  }
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { rawText: text };
  }
  return { status: response.status, data, text };
}

async function resolveIdentityCandidates(pool) {
  const sql = `
    SELECT
      tu.user_id,
      tu.tenant_id,
      tu.login_name,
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
    LIMIT 20
  `;
  const result = await pool.query(sql);
  assert(result.rows.length > 0, 'no active tenant identity found');
  return result.rows.map((row) => ({
    userId: String(row.user_id || '').trim(),
    tenantId: String(row.tenant_id || '').trim(),
    loginName: String(row.login_name || '').trim(),
    displayName: String(row.display_name || '').trim() || null,
    roleCode: String(row.role_code || '').trim() || null,
    tenantName: String(row.tenant_name || '').trim() || '',
    tenantSlug: String(row.tenant_slug || '').trim(),
  }));
}

async function resolveAccessToken(identity) {
  const username = `${identity.loginName}.${identity.tenantSlug}`;
  let lastFailure = null;
  for (const password of getCandidatePasswordsForIdentity(identity)) {
    const result = await requestJson('/api/auth/login', {
      method: 'POST',
      body: {
        username,
        password,
      },
    });
    const accessToken = result.data?.accessToken || result.data?.data?.accessToken || null;
    const refreshToken = result.data?.refreshToken || result.data?.data?.refreshToken || null;
    if (result.status === 200 && accessToken) {
      return {
        mode: 'login',
        accessToken,
        refreshToken,
        username,
      };
    }
    lastFailure = { status: result.status, data: result.data };
  }

  if (JWT_SECRET.length >= 32) {
    return {
      mode: 'direct-token',
      accessToken: issueDirectAccessToken(identity),
      refreshToken: null,
      username,
    };
  }

  assert(false, 'unable to login and JWT_SECRET fallback unavailable', lastFailure);
}

async function resolveUiIdentityAndAuth(pool) {
  const candidates = await resolveIdentityCandidates(pool);
  const orderedCandidates = PREFERRED_UI_LOGIN_NAME
    ? [...candidates].sort((left, right) => {
        const leftScore = String(left.loginName || '').trim().toLowerCase() === PREFERRED_UI_LOGIN_NAME ? 0 : 1;
        const rightScore = String(right.loginName || '').trim().toLowerCase() === PREFERRED_UI_LOGIN_NAME ? 0 : 1;
        return leftScore - rightScore;
      })
    : candidates;
  let lastFailure = null;

  for (const identity of orderedCandidates) {
    try {
      console.error(`[phase2-nonlit-ui] try ${identity.loginName}.${identity.tenantSlug}`);
      const auth = await resolveAccessToken(identity);
      const permissionResult = await requestJson(
        `/api/tenant/me/permissions?tenantId=${encodeURIComponent(identity.tenantId)}&userId=${encodeURIComponent(identity.userId)}`,
        { token: auth.accessToken },
      );
      const permissions = Array.isArray(permissionResult.data?.data?.permissions)
        ? permissionResult.data.data.permissions.map((item) => String(item || '').trim()).filter(Boolean)
        : [];
      if (permissionResult.status === 200 && permissions.includes('case.create')) {
        return { identity, auth, permissions };
      }
      lastFailure = {
        identity: `${identity.loginName}.${identity.tenantSlug}`,
        permissionStatus: permissionResult.status,
        permissionsPreview: permissions.slice(0, 20),
      };
    } catch (error) {
      lastFailure = {
        identity: `${identity.loginName}.${identity.tenantSlug}`,
        error: error?.message || String(error),
      };
    }
  }

  assert(false, 'no active tenant identity with case.create permission found', lastFailure);
}

function resolvePlaywrightChromium() {
  for (const moduleName of ['@playwright/test', 'playwright']) {
    try {
      const mod = WEB_REQUIRE(moduleName);
      const chromium = mod?.chromium || mod?.default?.chromium;
      if (chromium) return chromium;
    } catch {
    }
  }
  throw new Error('Playwright is unavailable. Install dependencies in legalcoop-web before running this smoke.');
}

async function expectVisibleText(page, text) {
  await page.getByText(text).first().waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });
}

function configCard(page, title) {
  return page.locator('.engine-card').filter({ has: page.locator('.engine-card__title', { hasText: title }) }).first();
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
    const navigationResult = await router.push(nextRoute);
    await router.isReady();
    return {
      currentRoute: {
        fullPath: router.currentRoute.value.fullPath,
        name: String(router.currentRoute.value.name || ''),
      },
      locationPath: window.location.pathname,
      navigationResult: navigationResult ? String(navigationResult) : null,
    };
  }, route);
}

async function hydrateAuthStore(page, auth, permissions) {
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
    }
    if (pinia) {
      try {
        const piniaStore = useAuthStore(pinia);
        if (piniaStore && !stores.includes(piniaStore)) stores.push(piniaStore);
      } catch {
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
      storeCount: stores.length,
    };
  }, {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken || '',
    smokePermissions: Array.isArray(permissions) ? permissions : [],
  });
}

async function detectCreateEntryPhase(page) {
  return Promise.race([
    page.getByRole('heading', { name: /确定建档通道/ }).first().waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS }).then(() => 'CONFIG'),
    page.locator('.wizard-stepper').first().waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS }).then(() => 'WORKSPACE'),
  ]);
}

async function waitForCreateEntry(page) {
  const capturePageState = () => page.evaluate(() => ({
    href: window.location.href,
    title: document.title,
    bodyTextPreview: (document.body?.innerText || '').slice(0, 800),
  })).catch(() => ({ href: '', title: '', bodyTextPreview: '' }));

  try {
    return await detectCreateEntryPhase(page);
  } catch (error) {
    const newCaseButton = page.getByRole('button', { name: /新建案件/ }).first();
    if (await newCaseButton.isVisible().catch(() => false)) {
      await newCaseButton.click();
      await page.waitForURL(/\/app\/cases\/create(?:\?.*)?$/, { timeout: BROWSER_TIMEOUT_MS }).catch(() => {});
      await page.waitForLoadState('networkidle').catch(() => {});
      try {
        return await detectCreateEntryPhase(page);
      } catch (retryError) {
        const retryPageState = await capturePageState();
        throw new Error(`create page entry not ready after dashboard new-case click: ${retryError?.message || retryError}; state=${JSON.stringify(retryPageState)}`);
      }
    }
    const pageState = await capturePageState();
    throw new Error(`create page entry not ready: ${error?.message || error}; state=${JSON.stringify(pageState)}`);
  }
}

async function selectCause(page) {
  const causeRoot = page.locator('.form-field').filter({ hasText: '初定案由' }).first();
  const causeInput = causeRoot.locator('input.form-input').first();
  await causeInput.click();
  const firstCauseOption = page.locator('.cause-combobox__option').first();
  await firstCauseOption.waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });
  await firstCauseOption.click();
}

async function ensureSourceLawyerSelected(page) {
  const root = page.locator('.form-field').filter({ hasText: '案源律师' }).first();
  const selected = root.locator('.selected-display').first();
  if (await selected.isVisible().catch(() => false)) return;
  await root.locator('.dropdown-trigger').click();
  const firstOption = root.locator('.dropdown-item').first();
  await firstOption.waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });
  await firstOption.click();
}

async function fillScenarioSpecificFields(page, scenario) {
  if (scenario.procedureTypeFieldLabel && scenario.procedureCategoryL2) {
    await page.locator('.form-field').filter({ hasText: scenario.procedureTypeFieldLabel }).locator('select').first().selectOption(scenario.procedureCategoryL2);
  }
  if (scenario.legalBasisInput) {
    await page.locator('.form-field').filter({ hasText: '执行依据来源' }).locator('select').first().selectOption(scenario.legalBasisInput.sourceType);
    await page.locator('.form-field').filter({ hasText: '执行依据类型' }).locator('select').first().selectOption(scenario.legalBasisInput.creditorDocType);
    await page.locator('.form-field').filter({ hasText: '文书案号' }).locator('input').first().fill(scenario.legalBasisInput.docNo);
    await page.locator('.form-field').filter({ hasText: '作出机构' }).locator('input').first().fill(scenario.legalBasisInput.issuingOrg);
  }
  if (scenario.executionInput?.enforcementCourt) {
    await page.locator('.form-field').filter({ hasText: '执行法院' }).locator('input').first().fill(scenario.executionInput.enforcementCourt);
  }
  if (scenario.executionInput?.enforcementCaseNo) {
    await page.locator('.form-field').filter({ hasText: '执行案号' }).locator('input').first().fill(scenario.executionInput.enforcementCaseNo);
  }
}

async function configureExecutionStagePreset(page, scenario) {
  if (!scenario.executionStagePreset) return;

  const unlockButton = page.getByRole('button', { name: /解锁重新配置/ }).first();
  await unlockButton.waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });
  await unlockButton.click();

  const confirmUnlockButton = page.getByRole('button', { name: '确认解锁' }).first();
  await confirmUnlockButton.waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });
  await confirmUnlockButton.click();

  await page.locator('.engine-config-shell').first().waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });
  await expectVisibleText(page, scenario.executionStagePreset.sectionTitle || '执行阶段预设');
  await configCard(page, scenario.executionStagePreset.title).waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });

  for (const text of scenario.executionStagePreset.expectedTexts || []) {
    await expectVisibleText(page, text);
  }

  await configCard(page, scenario.executionStagePreset.title).click();
  await page.locator('.wizard-stepper').first().waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });
}

async function fillFirstVisibleField(candidates, value) {
  for (const candidate of candidates) {
    const count = await candidate.count().catch(() => 0);
    for (let index = 0; index < count; index += 1) {
      const field = candidate.nth(index);
      const isVisible = await field.isVisible().catch(() => false);
      if (!isVisible) continue;
      await field.scrollIntoViewIfNeeded().catch(() => {});
      await field.fill(value);
      return true;
    }
  }
  return false;
}

async function fillOptionalCaseSummary(page, summaryText) {
  const candidates = [
    page.locator('.form-field--full').filter({
      has: page.locator('label.form-label', { hasText: /^案情摘要$/ }),
    }).locator('textarea.form-textarea'),
    page.locator('.form-field').filter({
      has: page.locator('label.form-label', { hasText: /^案情摘要$/ }),
    }).locator('textarea.form-textarea'),
    page.locator('textarea.form-textarea[placeholder="简要描述案件背景与核心诉求"]'),
  ];

  const filled = await fillFirstVisibleField(candidates, summaryText);
  if (filled) return true;
  console.error('[phase2-nonlit-ui] optional case summary not visible; skip fill');
  return false;
}

async function fillRequiredTargetAmount(page, amountText) {
  const candidates = [
    page.locator('.form-field').filter({
      has: page.locator('label.form-label', { hasText: /^标的本金$/ }),
    }).locator('input[type="number"]'),
    page.locator('.form-field').filter({
      has: page.locator('label.form-label', { hasText: /^本金$/ }),
    }).locator('input[type="number"]'),
    page.locator('.form-field').filter({
      has: page.locator('label.form-label', { hasText: /^标的额$/ }),
    }).locator('input[type="number"]'),
  ];

  const filled = await fillFirstVisibleField(candidates, amountText);
  if (filled) return true;
  throw new Error('target amount input not visible');
}

async function validateDetailPage(page, { caseId, caseNo, label, requiredTexts = [] }) {
  const consoleMessages = [];
  const pageErrors = [];
  const requestFailures = [];
  const apiFailures = [];
  const onConsole = (message) => {
    consoleMessages.push({ type: message.type(), text: message.text() });
  };
  const onPageError = (error) => {
    pageErrors.push(error?.message || String(error));
  };
  const onRequestFailed = (request) => {
    const url = request.url();
    const errorText = request.failure()?.errorText || 'unknown';
    if (String(errorText).includes('ERR_ABORTED')) return;
    if (url.includes('/api/') || url.includes('/app/cases/')) {
      requestFailures.push({ url, errorText });
    }
  };
  const onResponse = (response) => {
    const url = response.url();
    if (url.includes('/api/') && response.status() >= 400) {
      apiFailures.push({ url, status: response.status() });
    }
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('requestfailed', onRequestFailed);
  page.on('response', onResponse);

  let navigationError = null;
  try {
    await page.goto(`/app/cases/${encodeURIComponent(caseId)}/detail?tab=workbench`, {
      waitUntil: 'networkidle',
      timeout: BROWSER_TIMEOUT_MS,
    });
  } catch (error) {
    navigationError = error;
  }

  const bodyText = await page.locator('body').innerText().catch(() => '');
  const pageState = await page.evaluate(() => ({
    href: window.location.href,
    hasErrorCard: Boolean(document.querySelector('.cd-error-card')),
    bodyHasObjectObject: (document.body?.innerText || '').includes('[object Object]'),
  })).catch(() => ({ href: '', hasErrorCard: false, bodyHasObjectObject: false }));

  page.off('console', onConsole);
  page.off('pageerror', onPageError);
  page.off('requestfailed', onRequestFailed);
  page.off('response', onResponse);

  const vueWarnings = consoleMessages.filter((entry) => /vue warn|failed to resolve component|unhandled error during execution|invalid prop|extraneous non-props attributes|hydration/i.test(entry.text));
  const objectObjectConsole = consoleMessages.filter((entry) => entry.text.includes('[object Object]'));

  assert(!navigationError, `${label} detail page navigation failed`, {
    error: navigationError?.message || navigationError,
    frontendBaseUrl: FRONTEND_BASE_URL,
  });
  assert(!pageState.href.includes('/login'), `${label} detail page redirected to login`, {
    href: pageState.href,
    bodyTextPreview: bodyText.slice(0, 300),
  });
  assert(!pageState.hasErrorCard, `${label} detail page rendered error card`, {
    href: pageState.href,
    bodyTextPreview: bodyText.slice(0, 500),
  });
  assert(pageErrors.length === 0, `${label} detail page raised pageerror`, pageErrors);
  assert(requestFailures.length === 0, `${label} detail page has request failures`, requestFailures);
  assert(apiFailures.length === 0, `${label} detail page has API 4xx/5xx`, apiFailures);
  assert(vueWarnings.length === 0, `${label} detail page has Vue warnings`, vueWarnings);
  assert(!pageState.bodyHasObjectObject && objectObjectConsole.length === 0, `${label} detail page contains [object Object]`, {
    bodyTextPreview: bodyText.slice(0, 500),
    consoleMessages: objectObjectConsole,
  });
  assert(bodyText.includes(caseId) || (caseNo && bodyText.includes(caseNo)), `${label} detail page missing case identifier`, {
    caseId,
    caseNo,
    bodyTextPreview: bodyText.slice(0, 500),
  });
  for (const requiredText of requiredTexts) {
    assert(bodyText.includes(requiredText), `${label} detail page missing required text`, {
      requiredText,
      href: pageState.href,
      bodyTextPreview: bodyText.slice(0, 800),
    });
  }

  return {
    caseId,
    caseNo,
    url: pageState.href,
    pageAssertions: {
      notRedirectedToLogin: true,
      noErrorCard: true,
      noPageError: true,
      noRequestFailure: true,
      noApi4xx5xx: true,
      noVueWarning: true,
      noObjectObject: true,
      caseIdentifierVisible: true,
      requiredTexts: requiredTexts.length === 0 ? null : true,
    },
  };
}

async function createCaseViaUi(auth, identity, scenario, permissions) {
  const chromium = resolvePlaywrightChromium();
  let browser = null;
  try {
    try {
      browser = await chromium.launch({ channel: 'msedge', headless: PLAYWRIGHT_HEADLESS });
      console.error('[phase2-nonlit-ui] browser msedge');
    } catch {
      browser = await chromium.launch({ headless: PLAYWRIGHT_HEADLESS });
      console.error('[phase2-nonlit-ui] browser bundled');
    }

    const context = await browser.newContext({
      baseURL: FRONTEND_BASE_URL,
      viewport: { width: 1440, height: 960 },
    });
    await context.addInitScript(({ token, refresh, slug }) => {
      localStorage.setItem('lc_token', token);
      if (refresh) localStorage.setItem('lc_refresh_token', refresh);
      localStorage.setItem('lc_must_reset_password', '0');
      localStorage.setItem('lc_last_tenant', slug);
    }, {
      token: auth.accessToken,
      refresh: auth.refreshToken || '',
      slug: identity.tenantSlug,
    });
    const page = await context.newPage();

    await page.goto('/login', { waitUntil: 'domcontentloaded', timeout: BROWSER_TIMEOUT_MS });
    await hydrateAuthStore(page, auth, permissions).catch(() => null);

    let createRouteReached = false;
    try {
      const navigationDebug = await navigateWithVueRouter(page, '/app/cases/create');
      await page.waitForTimeout(1500);
      createRouteReached = navigationDebug?.currentRoute?.fullPath === '/app/cases/create'
        || navigationDebug?.locationPath === '/app/cases/create';
    } catch {
    }
    if (!createRouteReached) {
      await pushSpaRoute(page, '/app/cases/create');
      await page.waitForTimeout(1500);
      createRouteReached = page.url().includes('/app/cases/create');
    }
    if (!createRouteReached) {
      const pageState = await page.evaluate(() => ({
        href: window.location.href,
        title: document.title,
        bodyTextPreview: (document.body?.innerText || '').slice(0, 800),
      })).catch(() => ({ href: '', title: '', bodyTextPreview: '' }));
      throw new Error(`did not stay on case create route: state=${JSON.stringify(pageState)}`);
    }

    const entryPhase = await waitForCreateEntry(page);
    if (entryPhase === 'CONFIG') {
      const caseTypeCardTitle = scenario.agencyScope === 'FULL_PROCESS' ? '全流程代理' : '阶段代理';
      const procedureNodeCardTitle = scenario.procedureNodeCardTitle || scenario.currentProcedureNode;
      await configCard(page, caseTypeCardTitle).click();
      await configCard(page, procedureNodeCardTitle).click();
      await page.locator('.wizard-stepper').first().waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });
    }

    await configureExecutionStagePreset(page, scenario);

    await page.getByPlaceholder(/委托人(名称|姓名)/).first().fill('UI Smoke 委托人');
    await page.getByPlaceholder(/公民身份号码|身份证号码|身份证号|护照号/).first().fill('110101199001011234');
    await page.getByRole('button', { name: /下一步/ }).click();

    await page.getByPlaceholder(/对方当事人姓名|公司全称/).first().fill('UI Smoke 对方');
    await page.getByPlaceholder(/身份证号\s*\/\s*社会信用代码|公民身份号码|统一社会信用代码/).first().fill('110101199202021234');
    await page.getByRole('button', { name: /下一步/ }).click();

    await page.locator('.form-field').filter({ hasText: '案件类别' }).locator('select').first().selectOption(scenario.caseCategory);
    await selectCause(page);
    await fillScenarioSpecificFields(page, scenario);
    await ensureSourceLawyerSelected(page);

    const caseName = `UI Smoke ${scenario.procedureCategoryL2 || scenario.currentProcedureNode} ${Date.now()}`;
    await page.locator('.form-field--full').filter({ hasText: '案件名称' }).locator('input.form-input').first().fill(caseName);
    await fillOptionalCaseSummary(page, `UI smoke 通过真实页面选择 ${scenario.procedureCategoryL2 || scenario.currentProcedureNode} 并创建案件。`);
    await fillRequiredTargetAmount(page, '5000');

    const checkoutButton = page.getByRole('button', { name: '完成填报，预览并创建案件' });
    await checkoutButton.waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });
    await checkoutButton.click();
    await page.locator('aside[aria-label="终审确认"]').waitFor({ state: 'visible', timeout: BROWSER_TIMEOUT_MS });

    const createResponsePromise = page.waitForResponse(
      (response) => response.url().includes('/api/tenant/cases') && response.request().method() === 'POST',
      { timeout: BROWSER_TIMEOUT_MS },
    );
    await page.getByRole('button', { name: '创建案件', exact: true }).click();
    const createResponse = await createResponsePromise;
    const createBody = await createResponse.json().catch(() => null);
    const requestPayload = parseJsonSafe(createResponse.request().postData(), null);
    const intakeSnapshot = parseJsonSafe(requestPayload?.intakeSnapshot, null);
    assert(createResponse.ok(), 'UI create request failed', { status: createResponse.status(), createBody, requestPayload });

    const caseId = String(createBody?.data?.caseId || createBody?.caseId || '').trim();
    const caseNo = String(createBody?.data?.caseNo || createBody?.caseNo || '').trim() || null;
    assert(caseId, 'UI create response missing caseId', createBody);

    const pageResult = await validateDetailPage(page, {
      caseId,
      caseNo,
      label: scenario.label,
      requiredTexts: scenario.detailPageTexts || [],
    });

    await context.close().catch(() => {});

    return {
      caseId,
      caseNo,
      createStatus: createResponse.status(),
      requestPayload,
      intakeSnapshot,
      page: pageResult,
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

function extractExecutionStageFields(detail) {
  const stageData = detail?.stageData && typeof detail.stageData === 'object' && !Array.isArray(detail.stageData)
    ? detail.stageData
    : parseJsonSafe(detail?.stageData, {});
  const intakeSnapshot = stageData?.intakeSnapshot && typeof stageData.intakeSnapshot === 'object' && !Array.isArray(stageData.intakeSnapshot)
    ? stageData.intakeSnapshot
    : parseJsonSafe(stageData?.intakeSnapshot, {});
  const candidates = [
    detail?.stageFields,
    stageData?.stageFields,
    intakeSnapshot?.stageFields,
  ];
  const hit = candidates.find((item) => item && typeof item === 'object' && !Array.isArray(item)) || null;
  return {
    enforcementCourt: normalizeNullableText(hit?.enforcementCourt || hit?.executionCourt),
    enforcementCaseNo: normalizeNullableText(hit?.enforcementCaseNo || hit?.executionCaseNo),
  };
}

function extractLegalBasisSummary(detail) {
  const legalBasis = detail?.legalBasis && typeof detail.legalBasis === 'object' ? detail.legalBasis : null;
  return {
    docNo: normalizeNullableText(legalBasis?.docNo || detail?.executionBasisNo),
    docName: normalizeNullableText(legalBasis?.docName || detail?.executionBasisName || detail?.executionBasisTypeLabel),
  };
}

function summarizeCaseListItems(items) {
  return items.slice(0, 10).map((item) => ({
    id: normalizeNullableText(item?.id),
    caseNo: normalizeNullableText(item?.caseNo),
    mainStatusCode: normalizeNullableText(item?.mainStatusCode),
    lawyerEntryStageCode: normalizeNullableText(item?.lawyerEntryStageCode),
  }));
}

function findCaseListItem(items, { caseId, caseNo }) {
  return items.find((item) => {
    const listCaseId = normalizeNullableText(item?.id);
    const listCaseNo = normalizeNullableText(item?.caseNo);
    return listCaseId === normalizeNullableText(caseId)
      || (!!caseNo && listCaseNo === normalizeNullableText(caseNo));
  }) || null;
}

async function assertCaseLensMembership({ token, scenario, caseId, caseNo }) {
  const memberships = {};
  const expectedViews = new Set((scenario.expectedViews || []).map((item) => String(item || '').trim().toUpperCase()));

  for (const view of ['EXECUTION', 'TERMINATED']) {
    const params = new URLSearchParams({
      pageNo: '1',
      pageSize: caseNo ? '50' : '200',
      view,
    });
    if (caseNo) params.set('keyword', caseNo);

    const listResult = await requestJson(`/api/tenant/cases?${params.toString()}`, { token });
    assert(listResult.status === 200, `${scenario.label} ${view} list failed`, listResult.data || listResult.text);
    const items = Array.isArray(listResult.data?.data?.items) ? listResult.data.data.items : null;
    assert(Array.isArray(items), `${scenario.label} ${view} list missing items`, listResult.data || listResult.text);

    memberships[view] = Boolean(findCaseListItem(items, { caseId, caseNo }));
    assert(memberships[view] === expectedViews.has(view), `${scenario.label} ${view} list membership mismatch`, {
      expected: expectedViews.has(view),
      actual: memberships[view],
      caseId,
      caseNo,
      items: summarizeCaseListItems(items),
    });
  }

  return {
    execution: memberships.EXECUTION,
    terminated: memberships.TERMINATED,
  };
}

async function main() {
  const pool = new Pool(DB_CONFIG);
  try {
    console.error('[phase2-nonlit-ui] start');
    try {
      await pool.query('SELECT 1');
    } catch (error) {
      throw new Error(`database unavailable at ${DB_CONFIG.host}:${DB_CONFIG.port}; ensure the local DB tunnel is up before running smoke (${error?.message || error})`);
    }
    const { identity, auth, permissions } = await resolveUiIdentityAndAuth(pool);
    console.error(`[phase2-nonlit-ui] auth ${auth.mode} ${auth.username}`);
    const scenarios = resolveScenarios();
    const results = [];

    for (const scenario of scenarios) {
      console.error(`[phase2-nonlit-ui] run ${scenario.key}`);
      const uiResult = await createCaseViaUi(auth, identity, scenario, permissions);
      const payload = uiResult.requestPayload || {};
      const intakeSnapshot = uiResult.intakeSnapshot || {};

      assertEqual('payload currentProcedureNode mismatch', payload.currentProcedureNode, scenario.currentProcedureNode, { scenario, payload });
      assertEqual('payload preProcedureTypeCode mismatch', payload.preProcedureTypeCode, scenario.preProcedureTypeCode, { scenario, payload });
      assertEqual('payload caseCategory mismatch', payload.caseCategory, scenario.caseCategory, { scenario, payload });
      assertEqual('payload procedureCategoryL1 mismatch', payload.procedureCategoryL1, scenario.procedureCategoryL1, { scenario, payload });
      assertEqual('payload procedureCategoryL2 mismatch', payload.procedureCategoryL2, scenario.procedureCategoryL2, { scenario, payload });
      assertEqual('payload agencyScope mismatch', payload.agencyScope || payload.caseType, scenario.agencyScope, { scenario, payload });
      assertEqual('payload baseStatus mismatch', payload.baseStatus, scenario.expectedBaseStatus, { scenario, payload });
      assertEqual('payload agencyStage mismatch', payload.agencyStage, scenario.agencyStage, { scenario, payload });
      assertEqual('payload mainStatusCode mismatch', payload.mainStatusCode, scenario.mainStatusCode, { scenario, payload });
      assertEqual('payload lawyerEntryStageCode mismatch', payload.lawyerEntryStageCode, scenario.lawyerEntryStageCode, { scenario, payload });
      assertEqual('intakeSnapshot currentProcedureNode mismatch', intakeSnapshot.currentProcedureNode, scenario.currentProcedureNode, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot preProcedureTypeCode mismatch', intakeSnapshot.preProcedureTypeCode, scenario.preProcedureTypeCode, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot caseCategory mismatch', intakeSnapshot.caseCategory, scenario.caseCategory, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot procedureCategoryL1 mismatch', intakeSnapshot.procedureCategoryL1, scenario.procedureCategoryL1, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot procedureCategoryL2 mismatch', intakeSnapshot.procedureCategoryL2, scenario.procedureCategoryL2, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot config currentProcedureNode mismatch', intakeSnapshot?.config?.currentProcedureNode, scenario.currentProcedureNode, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot config agencyScope mismatch', intakeSnapshot?.config?.agencyScope || intakeSnapshot?.config?.caseType, scenario.agencyScope, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot config baseStatus mismatch', intakeSnapshot?.config?.baseStatus, scenario.expectedBaseStatus, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot config agencyStage mismatch', intakeSnapshot?.config?.agencyStage, scenario.agencyStage, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot config procedureCategoryL1 mismatch', intakeSnapshot?.config?.procedureCategoryL1, scenario.procedureCategoryL1, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot config procedureCategoryL2 mismatch', intakeSnapshot?.config?.procedureCategoryL2, scenario.procedureCategoryL2, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot compatDerivedAgencyStage mismatch', intakeSnapshot?.compatDerivedAgencyStage, scenario.agencyStage, { scenario, intakeSnapshot });
      assertEqual('intakeSnapshot compatDerivedMainStatusCode mismatch', intakeSnapshot?.compatDerivedMainStatusCode, scenario.mainStatusCode, { scenario, intakeSnapshot });

      const detailResult = await requestJson(`/api/tenant/cases/${encodeURIComponent(uiResult.caseId)}`, { token: auth.accessToken });
      const currentStatusResult = await requestJson(`/api/tenant/cases/${encodeURIComponent(uiResult.caseId)}/current-status`, { token: auth.accessToken });
      assert(detailResult.status === 200, `${scenario.label} detail failed`, detailResult.data || detailResult.text);
      assert(currentStatusResult.status === 200, `${scenario.label} current-status failed`, currentStatusResult.data || currentStatusResult.text);

      const detail = detailResult.data?.data || {};
      const current = currentStatusResult.data?.data || {};
      const legalBasis = extractLegalBasisSummary(detail);
      const executionFields = extractExecutionStageFields(detail);

      assertEqual('detail currentProcedureNode mismatch', detail.currentProcedureNode, scenario.currentProcedureNode, { scenario, detail });
      assertEqual('detail preProcedureTypeCode mismatch', detail.preProcedureTypeCode, scenario.preProcedureTypeCode, { scenario, detail });
      assertEqual('detail agencyScope mismatch', detail.agencyScope, scenario.agencyScope, { scenario, detail });
      assertEqual('detail baseStatus mismatch', detail.baseStatus, scenario.expectedBaseStatus, { scenario, detail });
      assertEqual('detail agencyStage mismatch', detail.agencyStage, scenario.agencyStage, { scenario, detail });
      assertEqual('detail mainStatusCode mismatch', detail.mainStatusCode, scenario.mainStatusCode, { scenario, detail });
      assertEqual('detail lawyerEntryStageCode mismatch', detail.lawyerEntryStageCode, scenario.lawyerEntryStageCode, { scenario, detail });
      assertEqual('detail caseCategory mismatch', detail.caseCategory, scenario.caseCategory, { scenario, detail });
      if (scenario.expectedAutoCaseTrack !== undefined) {
        assertEqual('detail autoCaseTrack mismatch', detail.autoCaseTrack, scenario.expectedAutoCaseTrack, { scenario, detail });
      }
      if (scenario.expectedCurrentTrackCode !== undefined && normalizeNullableText(detail.currentTrackCode) !== null) {
        assertEqual('detail currentTrackCode mismatch', detail.currentTrackCode, scenario.expectedCurrentTrackCode, { scenario, detail });
      }
      assertEqual('detail procedureCategoryL1 mismatch', detail.procedureCategoryL1, scenario.procedureCategoryL1, { scenario, detail });
      assertEqual('detail procedureCategoryL2 mismatch', detail.procedureCategoryL2, scenario.procedureCategoryL2, { scenario, detail });
      assertEqual('current mainStatusCode mismatch', current.mainStatusCode, scenario.mainStatusCode, { scenario, current });
      assertEqual('current lawyerEntryStageCode mismatch', current.lawyerEntryStageCode, scenario.lawyerEntryStageCode, { scenario, current });
      assertEqual('current preProcedureTypeCode mismatch', current.preProcedureTypeCode, scenario.preProcedureTypeCode, { scenario, current });
      if (scenario.expectedLegalBasis?.mode === 'EMPTY') {
        assert(!legalBasis.docNo && !legalBasis.docName, 'legalBasis should remain empty', { scenario, detail, legalBasis });
      }
      if (scenario.expectedLegalBasis?.mode === 'PRESENT') {
        assertEqual('detail legalBasis docNo mismatch', legalBasis.docNo, scenario.expectedLegalBasis.docNo, { scenario, detail, legalBasis });
        if (scenario.expectedLegalBasis.expectDocName) {
          assert(!!legalBasis.docName, 'detail legalBasis docName should exist', { scenario, detail, legalBasis });
        }
      }
      assertEqual('detail filingCourt mismatch', detail.filingCourt, scenario.expectedExecutionFields?.enforcementCourt ?? null, { scenario, detail });
      assertEqual('detail enforcementCourt mismatch', executionFields.enforcementCourt, scenario.expectedExecutionFields?.enforcementCourt ?? null, { scenario, detail, executionFields });
      assertEqual('detail enforcementCaseNo mismatch', executionFields.enforcementCaseNo, scenario.expectedExecutionFields?.enforcementCaseNo ?? null, { scenario, detail, executionFields });

      const listViews = scenario.expectedViews
        ? await assertCaseLensMembership({
            token: auth.accessToken,
            scenario,
            caseId: uiResult.caseId,
            caseNo: uiResult.caseNo,
          })
        : null;

      results.push({
        key: scenario.key,
        label: scenario.label,
        procedureCategoryL1: scenario.procedureCategoryL1,
        procedureCategoryL2: scenario.procedureCategoryL2,
        preProcedureTypeCode: scenario.preProcedureTypeCode,
        preProcedureTypeLabel: scenario.preProcedureTypeLabel,
        agencyScope: scenario.agencyScope,
        caseId: uiResult.caseId,
        caseNo: uiResult.caseNo,
        createStatus: uiResult.createStatus,
        payloadAssertions: {
          agencyScope: true,
          baseStatus: true,
          agencyStage: true,
          mainStatusCode: true,
          lawyerEntryStageCode: true,
          currentProcedureNode: true,
          procedureCategoryL1: true,
          procedureCategoryL2: true,
          preProcedureTypeCode: true,
          caseCategory: true,
        },
        intakeSnapshotAssertions: {
          agencyScope: true,
          baseStatus: true,
          agencyStage: true,
          compatDerivedAgencyStage: true,
          compatDerivedMainStatusCode: true,
          currentProcedureNode: true,
          procedureCategoryL1: true,
          procedureCategoryL2: true,
          preProcedureTypeCode: true,
          caseCategory: true,
        },
        detailStatus: detailResult.status,
        currentStatusHttp: currentStatusResult.status,
        detailAssertions: {
          currentProcedureNode: true,
          preProcedureTypeCode: true,
          agencyScope: true,
          baseStatus: true,
          agencyStage: true,
          mainStatusCode: true,
          lawyerEntryStageCode: true,
          currentTrackCode: scenario.expectedCurrentTrackCode === undefined
            ? null
            : (normalizeNullableText(detail.currentTrackCode) === null ? 'absent' : true),
          caseCategory: true,
          autoCaseTrack: scenario.expectedAutoCaseTrack === undefined ? null : true,
          procedureCategoryL1: true,
          procedureCategoryL2: true,
          legalBasis: true,
          executionFields: true,
        },
        currentAssertions: {
          mainStatusCode: true,
          lawyerEntryStageCode: true,
          preProcedureTypeCode: true,
        },
        listAssertions: listViews ? {
          execution: listViews.execution,
          terminated: listViews.terminated,
        } : null,
        detail: {
          currentProcedureNode: detail.currentProcedureNode || null,
          procedureCategoryL1: detail.procedureCategoryL1 || null,
          procedureCategoryL2: detail.procedureCategoryL2 || null,
          preProcedureTypeCode: detail.preProcedureTypeCode || null,
          agencyScope: detail.agencyScope || null,
          baseStatus: detail.baseStatus || null,
          agencyStage: detail.agencyStage || null,
          currentTrackCode: detail.currentTrackCode || null,
          mainStatusCode: detail.mainStatusCode || null,
          lawyerEntryStageCode: detail.lawyerEntryStageCode || null,
          autoCaseTrack: detail.autoCaseTrack || null,
          caseCategory: detail.caseCategory || null,
          legalBasis,
          filingCourt: normalizeNullableText(detail.filingCourt),
          executionFields,
        },
        current: {
          mainStatusCode: current.mainStatusCode || null,
          lawyerEntryStageCode: current.lawyerEntryStageCode || null,
          preProcedureTypeCode: current.preProcedureTypeCode || null,
        },
        intakeSnapshotDerived: {
          compatDerivedAgencyStage: intakeSnapshot?.compatDerivedAgencyStage || null,
          compatDerivedMainStatusCode: intakeSnapshot?.compatDerivedMainStatusCode || null,
          configAgencyStage: intakeSnapshot?.config?.agencyStage || null,
          configProcessEntryStage: intakeSnapshot?.config?.processEntryStage || null,
        },
        page: uiResult.page,
      });
    }

    console.log(JSON.stringify({
      ok: true,
      baseUrl: BASE_URL,
      frontendBaseUrl: FRONTEND_BASE_URL,
      login: `${identity.loginName}.${identity.tenantSlug}`,
      authMode: auth.mode,
      requestedFilter: REQUESTED_FILTER || null,
      scenarioCount: results.length,
      scenarios: results,
    }, null, 2));
  } finally {
    await pool.end().catch(() => {});
  }
}

await main().catch((error) => {
  console.error('[phase2-nonlit-ui] FAIL', error?.message || error);
  process.exit(1);
});