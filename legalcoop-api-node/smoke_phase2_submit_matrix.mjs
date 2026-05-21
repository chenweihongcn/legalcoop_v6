import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import pg from 'pg';

const { Pool } = pg;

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
const WEB_REQUIRE = createRequire(new URL('../legalcoop-web/package.json', import.meta.url));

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

const RUN_BROWSER_VALIDATION = !readBooleanEnv(['SMOKE_SKIP_BROWSER'], false);
const PLAYWRIGHT_HEADLESS = readBooleanEnv(['PLAYWRIGHT_HEADLESS', 'PW_HEADLESS'], true);
const BROWSER_TIMEOUT_MS = readNumberEnv(['PLAYWRIGHT_TIMEOUT_MS', 'PW_TIMEOUT_MS'], 30000);

function assert(condition, message, extra) {
  if (condition) return;
  if (extra !== undefined) {
    console.error('[phase2-matrix] assertion failed:', message, extra);
  } else {
    console.error('[phase2-matrix] assertion failed:', message);
  }
  throw new Error(message);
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
        password,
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
      password: null,
    };
  }

  assert(false, 'unable to login and JWT_SECRET fallback unavailable', lastFailure);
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

async function resolveIdentity(pool) {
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
    LIMIT 1
  `;
  const result = await pool.query(sql);
  assert(result.rows.length > 0, 'no active tenant identity found');
  const row = result.rows[0];
  return {
    userId: String(row.user_id || '').trim(),
    tenantId: String(row.tenant_id || '').trim(),
    loginName: String(row.login_name || '').trim(),
    displayName: String(row.display_name || '').trim() || null,
    roleCode: String(row.role_code || '').trim() || null,
    tenantName: String(row.tenant_name || '').trim() || '',
    tenantSlug: String(row.tenant_slug || '').trim(),
  };
}

function deriveCompat({ agencyScope, currentProcedureNode, agencyMatter }) {
  const base = {
    currentTrackCode: 'FRONTEND',
    executionProcedureStatus: undefined,
    caseCategory: 'LITIGATION_EXECUTION',
    mainStatusCode: 'PRE_PROCEDURE_NOT_STARTED',
    lawyerEntryStageCode: 'PRE_PROCEDURE_NOT_STARTED_ENTRY',
    stageCode: 'PRE_LIT_PREP',
    baseStatus: agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : undefined,
    agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_NOT_STARTED' : undefined,
    agencyMatter: agencyScope === 'MATTER_PROCESS' ? agencyMatter : undefined,
    requireLegalBasis: false,
    includeExecutionFields: false,
  };

  if (currentProcedureNode === 'NONLITIGATION_ACTIVE') {
    return {
      ...base,
      caseCategory: 'NON_LITIGATION_EXECUTION',
      mainStatusCode: 'PRE_PROCEDURE_ONGOING',
      lawyerEntryStageCode: 'PRE_PROCEDURE_ONGOING_ENTRY',
      stageCode: 'PRE_LIT_PREP',
      baseStatus: agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : undefined,
      agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_ONGOING' : undefined,
    };
  }

  if (currentProcedureNode === 'PRE_EXECUTION_READY') {
    return {
      ...base,
      currentTrackCode: 'EXECUTION_PREP',
      executionProcedureStatus: 'READY_TO_APPLY',
      caseCategory: 'EXECUTION',
      mainStatusCode: 'PRE_EXECUTION',
      lawyerEntryStageCode: 'PRE_EXECUTION_ENTRY',
      stageCode: 'PRE_EXEC_REVIEW',
      baseStatus: agencyScope === 'FULL_PROCESS' ? 'HAS_ENFORCEMENT_BASIS' : undefined,
      agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_EXECUTION' : undefined,
      requireLegalBasis: true,
    };
  }

  if (currentProcedureNode === 'EXECUTION_ACTIVE') {
    return {
      ...base,
      currentTrackCode: 'EXECUTION',
      executionProcedureStatus: 'ACTIVE_FIRST',
      caseCategory: 'EXECUTION',
      mainStatusCode: 'FIRST_ENFORCEMENT',
      lawyerEntryStageCode: 'FIRST_ENFORCEMENT_ENTRY',
      stageCode: 'FIRST_EXEC',
      baseStatus: agencyScope === 'FULL_PROCESS' ? 'HAS_ENFORCEMENT_BASIS' : undefined,
      agencyStage: agencyScope === 'STAGE_PROCESS' ? 'FIRST_ENFORCEMENT' : undefined,
      requireLegalBasis: true,
      includeExecutionFields: true,
    };
  }

  if (currentProcedureNode === 'SPECIAL_SERVICE_ACTIVE') {
    return {
      ...base,
      currentTrackCode: 'SPECIAL_SERVICE',
      executionProcedureStatus: 'SPECIAL_SERVICE',
      caseCategory: 'LITIGATION_EXECUTION',
      baseStatus: undefined,
      agencyStage: undefined,
      agencyMatter,
    };
  }

  return base;
}

function normalizeNullableText(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function deriveExpectedAutoCaseTrack({ agencyScope, baseStatus, agencyStage, agencyMatter }) {
  if (agencyScope === 'FULL_PROCESS') {
    if (baseStatus === 'HAS_ENFORCEMENT_BASIS') return 'EXECUTION_FULL_PROCESS';
    if (baseStatus === 'NO_ENFORCEMENT_BASIS') return 'PRE_TO_EXECUTION_FULL_PROCESS';
    return null;
  }
  if (agencyScope === 'STAGE_PROCESS') {
    return agencyStage ? 'STAGE_ONLY' : null;
  }
  if (agencyScope === 'MATTER_PROCESS') {
    return agencyMatter ? 'MATTER_ONLY' : null;
  }
  return null;
}

function extractLegalBasisSummary(detail) {
  const legalBasis = detail?.legalBasis && typeof detail.legalBasis === 'object' ? detail.legalBasis : null;
  return {
    docNo: normalizeNullableText(legalBasis?.docNo || detail?.executionBasisNo),
    docName: normalizeNullableText(legalBasis?.docName || detail?.executionBasisName || detail?.executionBasisTypeLabel),
  };
}

function extractExecutionStageFields(detail) {
  const candidates = [
    detail?.stageData?.stageFields,
    detail?.stageData?.intakeSnapshot?.stageFields,
    detail?.stageFields,
    detail?.intakeSnapshot?.stageFields,
  ];
  const hit = candidates.find((item) => item && typeof item === 'object' && !Array.isArray(item)) || null;
  return {
    enforcementCourt: normalizeNullableText(hit?.enforcementCourt || hit?.executionCourt),
    enforcementCaseNo: normalizeNullableText(hit?.enforcementCaseNo || hit?.executionCaseNo),
  };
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

function verifyScenarioApiOutcome({ scenario, payload, detail, current }) {
  const legalBasis = extractLegalBasisSummary(detail);
  const executionFields = extractExecutionStageFields(detail);

  assertEqual(`${scenario.label} detail caseCategory mismatch`, detail.caseCategory, payload.expected.caseCategory, { detail });
  assertEqual(`${scenario.label} detail currentProcedureNode mismatch`, detail.currentProcedureNode, payload.expected.currentProcedureNode, { detail });
  assertEqual(`${scenario.label} detail agencyScope mismatch`, detail.agencyScope, payload.expected.agencyScope, { detail });
  assertEqual(`${scenario.label} detail baseStatus mismatch`, detail.baseStatus, payload.expected.baseStatus, { detail });
  assertEqual(`${scenario.label} detail agencyStage mismatch`, detail.agencyStage, payload.expected.agencyStage, { detail });
  assertEqual(`${scenario.label} detail agencyMatter mismatch`, detail.agencyMatter, payload.expected.agencyMatter, { detail });
  assertEqual(`${scenario.label} detail autoCaseTrack mismatch`, detail.autoCaseTrack, payload.expected.autoCaseTrack, { detail });
  assertEqual(`${scenario.label} detail mainStatusCode mismatch`, detail.mainStatusCode, payload.expected.mainStatusCode, { detail });
  assertEqual(`${scenario.label} detail preProcedureTypeCode mismatch`, detail.preProcedureTypeCode, payload.expected.preProcedureTypeCode, { detail });
  assertEqual(`${scenario.label} detail lawyerEntryStageCode mismatch`, detail.lawyerEntryStageCode, payload.expected.lawyerEntryStageCode, { detail });
  assertEqual(`${scenario.label} detail processStage mismatch`, detail.processStage, payload.expected.processStage, { detail });
  assertEqual(`${scenario.label} current mainStatusCode mismatch`, current.mainStatusCode, payload.expected.mainStatusCode, { current });
  assertEqual(`${scenario.label} current preProcedureTypeCode mismatch`, current.preProcedureTypeCode, payload.expected.preProcedureTypeCode, { current });
  assertEqual(`${scenario.label} current lawyerEntryStageCode mismatch`, current.lawyerEntryStageCode, payload.expected.lawyerEntryStageCode, { current });

  if (payload.expected.legalBasis) {
    assertEqual(`${scenario.label} legalBasis docNo mismatch`, legalBasis.docNo, payload.expected.legalBasis.docNo, { detail });
    assertEqual(`${scenario.label} legalBasis docName mismatch`, legalBasis.docName, payload.expected.legalBasis.docName, { detail });
  } else {
    assert(!legalBasis.docNo && !legalBasis.docName, `${scenario.label} legalBasis should be empty`, { detail, legalBasis });
  }

  if (payload.expected.stageFields) {
    assertEqual(`${scenario.label} detail filingCourt mismatch`, detail.filingCourt, payload.expected.filingCourt, { detail });
    assertEqual(`${scenario.label} detail enforcementCourt mismatch`, executionFields.enforcementCourt, payload.expected.stageFields.enforcementCourt, { detail, executionFields });
    assertEqual(`${scenario.label} detail enforcementCaseNo mismatch`, executionFields.enforcementCaseNo, payload.expected.stageFields.enforcementCaseNo, { detail, executionFields });
  } else {
    assert(!normalizeNullableText(detail.filingCourt), `${scenario.label} filingCourt should be empty`, { detail });
    assert(!executionFields.enforcementCourt && !executionFields.enforcementCaseNo, `${scenario.label} execution fields should be empty`, { detail, executionFields });
  }

  return {
    detailAssertions: {
      caseCategory: true,
      currentProcedureNode: true,
      agencyScope: true,
      baseStatus: true,
      agencyStage: true,
      agencyMatter: true,
      autoCaseTrack: true,
      mainStatusCode: true,
      preProcedureTypeCode: true,
      lawyerEntryStageCode: true,
      processStage: true,
      legalBasis: true,
      executionFields: true,
    },
    currentAssertions: {
      mainStatusCode: true,
      preProcedureTypeCode: true,
      lawyerEntryStageCode: true,
    },
    legalBasis,
    executionFields,
  };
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

async function validateDetailPagesInBrowser({ accessToken, refreshToken, tenantSlug, scenarios }) {
  const chromium = resolvePlaywrightChromium();
  let browser = null;
  try {
    try {
      browser = await chromium.launch({ channel: 'msedge', headless: PLAYWRIGHT_HEADLESS });
      console.error('[phase2-matrix] browser msedge');
    } catch {
      browser = await chromium.launch({ headless: PLAYWRIGHT_HEADLESS });
      console.error('[phase2-matrix] browser bundled');
    }

    const context = await browser.newContext({
      baseURL: FRONTEND_BASE_URL,
      viewport: { width: 1440, height: 960 },
    });
    const page = await context.newPage();

    try {
      await page.goto('/login', { waitUntil: 'domcontentloaded', timeout: BROWSER_TIMEOUT_MS });
    } catch (error) {
      throw new Error(`frontend unavailable at ${FRONTEND_BASE_URL}: ${error?.message || error}`);
    }

    await page.evaluate(({ token, refresh, slug }) => {
      localStorage.setItem('lc_token', token);
      if (refresh) localStorage.setItem('lc_refresh_token', refresh);
      localStorage.setItem('lc_last_tenant', slug);
    }, {
      token: accessToken,
      refresh: refreshToken || '',
      slug: tenantSlug,
    });

    const results = [];
    for (const scenario of scenarios) {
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
        if (String(errorText).includes('ERR_ABORTED')) {
          return;
        }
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
        await page.goto(`/app/cases/${encodeURIComponent(scenario.caseId)}/detail?tab=workbench`, {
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

      assert(!navigationError, `${scenario.label} detail page navigation failed`, {
        error: navigationError?.message || navigationError,
        frontendBaseUrl: FRONTEND_BASE_URL,
      });
      assert(!pageState.href.includes('/login'), `${scenario.label} detail page redirected to login`, {
        href: pageState.href,
        bodyTextPreview: bodyText.slice(0, 300),
      });
      assert(!pageState.hasErrorCard, `${scenario.label} detail page rendered error card`, {
        href: pageState.href,
        bodyTextPreview: bodyText.slice(0, 500),
      });
      assert(pageErrors.length === 0, `${scenario.label} detail page raised pageerror`, pageErrors);
      assert(requestFailures.length === 0, `${scenario.label} detail page has request failures`, requestFailures);
      assert(apiFailures.length === 0, `${scenario.label} detail page has API 4xx/5xx`, apiFailures);
      assert(vueWarnings.length === 0, `${scenario.label} detail page has Vue warnings`, vueWarnings);
      assert(!pageState.bodyHasObjectObject && objectObjectConsole.length === 0, `${scenario.label} detail page contains [object Object]`, {
        bodyTextPreview: bodyText.slice(0, 500),
        consoleMessages: objectObjectConsole,
      });
      assert(bodyText.includes(scenario.caseId) || (scenario.caseNo && bodyText.includes(scenario.caseNo)), `${scenario.label} detail page missing case identifier`, {
        caseId: scenario.caseId,
        caseNo: scenario.caseNo,
        bodyTextPreview: bodyText.slice(0, 500),
      });

      results.push({
        caseId: scenario.caseId,
        caseNo: scenario.caseNo,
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
        },
        consoleMessages,
      });
    }

    await context.close().catch(() => {});
    return results;
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

function buildLegalBasis(suffix) {
  const docNo = `J-${suffix}`;
  return {
    docType: 'JUDGMENT',
    docName: `Phase2 Judgment ${suffix}`,
    docNo,
    makingCourt: 'Shanghai Pudong Court Enforcement Division',
    issuingOrg: 'Shanghai Pudong Court Enforcement Division',
    makingDate: '2026-05-18',
    effectiveStatus: 'CONFIRMED_EFFECTIVE',
    effectiveDate: '2026-05-20',
    performanceDueDate: '2026-06-10',
    judgmentContent: `phase2 legal basis ${suffix}`,
  };
}

function buildScenarioPayload(identity, scenario, sequence) {
  const compat = deriveCompat(scenario);
  const suffix = `${scenario.key}-${Date.now()}-${sequence}`;
  const caseName = `P2 ${scenario.key} ${suffix}`;
  const caseNo = `P2-${sequence}-${Date.now()}`;
  const summary = `phase2 ${scenario.label} ${suffix}`;
  const legalBasis = compat.requireLegalBasis ? buildLegalBasis(suffix) : undefined;
  const executionBasisNo = legalBasis?.docNo;
  const filingCourt = compat.includeExecutionFields ? '上海市浦东新区人民法院' : undefined;
  const stageFields = compat.includeExecutionFields
    ? {
        enforcementCourt: filingCourt,
        enforcementCaseNo: `（2026）沪0115执${String(Date.now()).slice(-6)}号`,
      }
    : undefined;
  const intakeSnapshot = {
    config: {
      caseType: scenario.agencyScope,
      agencyScope: scenario.agencyScope,
      currentProcedureNode: scenario.currentProcedureNode,
      currentTrackCode: compat.currentTrackCode,
      executionProcedureStatus: compat.executionProcedureStatus,
      baseStatus: compat.baseStatus,
      agencyStage: compat.agencyStage,
      agencyMatter: compat.agencyMatter,
      intakeMode: 'STANDARD',
      caseCategory: compat.caseCategory,
    },
    currentProcedureNode: scenario.currentProcedureNode,
    currentTrackCode: compat.currentTrackCode,
    executionProcedureStatus: compat.executionProcedureStatus,
    source: 'SMOKE_PHASE2_SUBMIT_MATRIX',
    caseCategory: compat.caseCategory,
    legalBasis,
    stageFields,
  };

  return {
    label: scenario.label,
    expected: {
      caseCategory: compat.caseCategory,
      currentProcedureNode: scenario.currentProcedureNode,
      mainStatusCode: compat.mainStatusCode,
      lawyerEntryStageCode: compat.lawyerEntryStageCode,
      processStage: compat.stageCode,
      agencyScope: scenario.agencyScope,
      baseStatus: compat.baseStatus || null,
      agencyStage: compat.agencyStage || null,
      agencyMatter: compat.agencyMatter || null,
      preProcedureTypeCode: scenario.preProcedureTypeCode || null,
      autoCaseTrack: deriveExpectedAutoCaseTrack({
        agencyScope: scenario.agencyScope,
        baseStatus: compat.baseStatus,
        agencyStage: compat.agencyStage,
        agencyMatter: compat.agencyMatter,
      }),
      filingCourt: filingCourt || null,
      legalBasis: legalBasis
        ? {
            docNo: legalBasis.docNo,
            docName: legalBasis.docName,
          }
        : null,
      stageFields: stageFields
        ? {
            enforcementCourt: stageFields.enforcementCourt,
            enforcementCaseNo: stageFields.enforcementCaseNo,
          }
        : null,
    },
    body: {
      intakeMode: 'STANDARD',
      caseType: scenario.agencyScope,
      agencyScope: scenario.agencyScope,
      currentProcedureNode: scenario.currentProcedureNode,
      currentTrackCode: compat.currentTrackCode,
      executionProcedureStatus: compat.executionProcedureStatus,
      baseStatus: compat.baseStatus,
      agencyStage: compat.agencyStage,
      agencyMatter: compat.agencyMatter,
      mainStatusCode: compat.mainStatusCode,
      lawyerEntryStageCode: compat.lawyerEntryStageCode,
      preProcedureTypeCode: scenario.preProcedureTypeCode || undefined,
      caseName,
      clientName: 'Phase2 Smoke Client',
      clientInfo: { clientName: 'Phase2 Smoke Client' },
      baseInfo: {
        caseName,
        caseNo,
        intakeDate: '2026-05-18',
        calculationBaseDate: '2026-05-18',
        summary,
      },
      causeCode: 'CONTRACT_DISPUTE',
      causeRemark: scenario.key,
      caseCategory: compat.caseCategory,
      procedureCategoryL1: scenario.preProcedureTypeCode ? 'NON_LITIGATION' : undefined,
      procedureCategoryL2: scenario.preProcedureTypeCode || undefined,
      summary,
      riskLevel: 'MEDIUM',
      principalAmount: '5000',
      targetAmount: '5000',
      targetAmountType: 'CNY',
      calculationBaseDate: '2026-05-18',
      creditorDocType: legalBasis ? legalBasis.docType : undefined,
      executionBasisNo,
      filingCourt,
      legalBasis,
      stageFields,
      applicantSameAsClient: true,
      status: 'ACTIVE',
      stageCode: compat.stageCode,
      sourceLawyerId: identity.userId || undefined,
      subjects: [
        {
          type: 'client',
          name: 'Phase2 Smoke Client',
          phone: '13800000001',
          address: 'Smoke Address A',
        },
        {
          type: 'respondent',
          name: 'Phase2 Smoke Respondent',
          phone: '13800000002',
          address: 'Smoke Address B',
        },
      ],
      intakeSnapshot: JSON.stringify(intakeSnapshot),
      submitIntent: 'RETURN_LIST',
    },
  };
}

async function resolveMatterCode(token) {
  const direct = await requestJson('/api/tenant/dicts/standard-matters?intakeOnly=true', { token });
  if (direct.status === 200 && Array.isArray(direct.data?.data) && direct.data.data.length > 0) {
    const hit = direct.data.data.find((item) => String(item?.status || 'ENABLED').toUpperCase() !== 'DISABLED') || direct.data.data[0];
    const code = String(hit?.matterCode || hit?.code || '').trim();
    if (code) return code;
  }

  const fallback = await requestJson('/api/tenant/dicts/matters/main?caseType=MATTER_PROCESS', { token });
  if (fallback.status === 200 && Array.isArray(fallback.data?.data) && fallback.data.data.length > 0) {
    const hit = fallback.data.data.find((item) => String(item?.status || 'ENABLED').toUpperCase() !== 'DISABLED') || fallback.data.data[0];
    const code = String(hit?.matterCode || hit?.code || '').trim();
    if (code) return code;
  }

  return 'SMC_SPECIAL';
}

async function main() {
  const pool = new Pool(DB_CONFIG);
  try {
    console.error('[phase2-matrix] start');
    try {
      await pool.query('SELECT 1');
    } catch (error) {
      throw new Error(`database unavailable at ${DB_CONFIG.host}:${DB_CONFIG.port}; ensure the local DB tunnel is up before running smoke (${error?.message || error})`);
    }
    console.error('[phase2-matrix] db ok');
    const identity = await resolveIdentity(pool);
    console.error(`[phase2-matrix] identity ${identity.loginName}.${identity.tenantSlug}`);
    const auth = await resolveAccessToken(identity);
    console.error(`[phase2-matrix] auth ${auth.mode} ${auth.username}`);
    const token = auth.accessToken;
    const matterCode = await resolveMatterCode(token);
    console.error(`[phase2-matrix] matterCode ${matterCode}`);
    const scenarioFilter = String(process.env.SCENARIO_KEY || process.argv[2] || '').trim().toLowerCase();

    const allScenarios = [
      {
        key: 'full_frontend_active',
        label: 'FULL_PROCESS + FRONTEND_ACTIVE',
        agencyScope: 'FULL_PROCESS',
        currentProcedureNode: 'FRONTEND_ACTIVE',
      },
      {
        key: 'stage_nonlit_active_payment_order',
        label: 'STAGE_PROCESS + NONLITIGATION_ACTIVE + PAYMENT_ORDER',
        agencyScope: 'STAGE_PROCESS',
        currentProcedureNode: 'NONLITIGATION_ACTIVE',
        preProcedureTypeCode: 'PAYMENT_ORDER',
      },
      {
        key: 'stage_pre_execution_ready',
        label: 'STAGE_PROCESS + PRE_EXECUTION_READY',
        agencyScope: 'STAGE_PROCESS',
        currentProcedureNode: 'PRE_EXECUTION_READY',
      },
      {
        key: 'stage_execution_active',
        label: 'STAGE_PROCESS + EXECUTION_ACTIVE',
        agencyScope: 'STAGE_PROCESS',
        currentProcedureNode: 'EXECUTION_ACTIVE',
      },
      {
        key: 'matter_special_service_active',
        label: 'MATTER_PROCESS + SPECIAL_SERVICE_ACTIVE',
        agencyScope: 'MATTER_PROCESS',
        currentProcedureNode: 'SPECIAL_SERVICE_ACTIVE',
        agencyMatter: matterCode,
      },
    ];

    const scenarios = scenarioFilter
      ? allScenarios.filter((item) => item.key === scenarioFilter)
      : allScenarios;
    assert(scenarios.length > 0, 'no scenarios selected');

    const results = [];
    let index = 0;
    for (const scenario of scenarios) {
      index += 1;
      console.error(`[phase2-matrix] run ${scenario.key}`);
      const payload = buildScenarioPayload(identity, scenario, index);
      const createResult = await requestJson('/api/tenant/cases', {
        method: 'POST',
        token,
        body: payload.body,
      });
      console.error(`[phase2-matrix] create ${scenario.key} -> ${createResult.status}`);
      assert(createResult.status === 200, `${scenario.label} create failed`, createResult.data || createResult.text);
      const caseId = createResult.data?.data?.caseId;
      assert(caseId, `${scenario.label} response missing caseId`, createResult.data);

      const detailResult = await requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}`, { token });
      console.error(`[phase2-matrix] detail ${scenario.key} -> ${detailResult.status}`);
      assert(detailResult.status === 200, `${scenario.label} detail failed`, detailResult.data || detailResult.text);

      const currentStatusResult = await requestJson(`/api/tenant/cases/${encodeURIComponent(caseId)}/current-status`, { token });
      console.error(`[phase2-matrix] current ${scenario.key} -> ${currentStatusResult.status}`);
      assert(currentStatusResult.status === 200, `${scenario.label} current-status failed`, currentStatusResult.data || currentStatusResult.text);

      const detail = detailResult.data?.data || {};
      const current = currentStatusResult.data?.data || {};
      const apiAssertionResult = verifyScenarioApiOutcome({ scenario, payload, detail, current });
      results.push({
        key: scenario.key,
        label: scenario.label,
        agencyMatter: scenario.agencyMatter || null,
        caseId,
        caseNo: createResult.data?.data?.caseNo || detail.caseNo || null,
        createStatus: createResult.status,
        detailStatus: detailResult.status,
        currentStatusHttp: currentStatusResult.status,
        expected: payload.expected,
        assertions: {
          detail: apiAssertionResult.detailAssertions,
          current: apiAssertionResult.currentAssertions,
        },
        detail: {
          stageCode: detail.stageCode || null,
          processStage: detail.processStage || null,
          mainStatusCode: detail.mainStatusCode || null,
          lawyerEntryStageCode: detail.lawyerEntryStageCode || null,
          agencyScope: detail.agencyScope || null,
          baseStatus: detail.baseStatus || null,
          agencyStage: detail.agencyStage || null,
          agencyMatter: detail.agencyMatter || null,
          autoCaseTrack: detail.autoCaseTrack || null,
          legalBasis: apiAssertionResult.legalBasis,
          filingCourt: normalizeNullableText(detail.filingCourt),
          executionFields: apiAssertionResult.executionFields,
        },
        current: {
          mainStatusCode: current.mainStatusCode || null,
          lawyerEntryStageCode: current.lawyerEntryStageCode || null,
        },
      });
    }

    if (RUN_BROWSER_VALIDATION) {
      const pageResults = await validateDetailPagesInBrowser({
        accessToken: token,
        refreshToken: auth.refreshToken,
        tenantSlug: identity.tenantSlug,
        scenarios: results,
      });
      const pageResultsByCaseId = new Map(pageResults.map((item) => [item.caseId, item]));
      for (const result of results) {
        result.page = pageResultsByCaseId.get(result.caseId) || null;
      }
    }

    console.log(JSON.stringify({
      ok: true,
      baseUrl: BASE_URL,
      frontendBaseUrl: FRONTEND_BASE_URL,
      login: `${identity.loginName}.${identity.tenantSlug}`,
      authMode: auth.mode,
      browserValidated: RUN_BROWSER_VALIDATION,
      matterCode,
      scenarios: results,
    }, null, 2));
  } finally {
    await pool.end().catch(() => {});
  }
}

await main().catch((error) => {
  console.error('[phase2-matrix] FAIL', error?.message || error);
  process.exit(1);
});