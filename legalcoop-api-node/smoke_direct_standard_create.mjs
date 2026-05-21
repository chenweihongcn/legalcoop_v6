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
    console.error('[smoke] assertion failed:', message, extra);
  } else {
    console.error('[smoke] assertion failed:', message);
  }
  throw new Error(message);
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
    .map(item => item.trim())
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
  })).filter(item => item.loginName && item.tenantSlug);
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

      if (result.response.ok && result.data?.accessToken) {
        return {
          accessToken: result.data.accessToken,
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

async function detectSchemaFeatures(pool) {
  const result = await pool.query(`
    SELECT
      to_regclass('tenant_app.case_current_status') IS NOT NULL AS has_case_current_status,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'process_stage'
      ) AS has_case_process_stage,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'stage_data'
      ) AS has_case_stage_data
  `);
  return {
    hasCaseCurrentStatus: !!result.rows[0]?.has_case_current_status,
    hasCaseProcessStage: !!result.rows[0]?.has_case_process_stage,
    hasCaseStageData: !!result.rows[0]?.has_case_stage_data,
  };
}

function buildCreatePayload(identity, manualCaseNo) {
  const summary = `smoke-direct-standard-create ${manualCaseNo}`;
  const caseName = `Smoke Direct Standard ${manualCaseNo}`;

  return {
    intakeMode: 'STANDARD',
    caseType: 'FULL_PROCESS',
    caseNo: manualCaseNo,
    caseName,
    clientName: 'Smoke Client',
    clientInfo: {
      clientName: 'Smoke Client',
    },
    baseInfo: {
      caseName,
      caseNo: manualCaseNo,
      intakeDate: '2026-04-21',
      summary,
    },
    causeCode: 'SMOKE_CAUSE',
    causeRemark: 'manual-case-no-and-no-stage-current-status',
    summary,
    riskLevel: 'MEDIUM',
    principalAmount: '5000',
    targetAmount: '5000',
    targetAmountType: 'CNY',
    applicantSameAsClient: true,
    status: 'ACTIVE',
    sourceLawyerId: identity.userId || undefined,
    subjects: [
      {
        type: 'client',
        name: 'Smoke Client',
        phone: '13800000001',
        address: 'Smoke Address A',
      },
      {
        type: 'respondent',
        name: 'Smoke Respondent',
        phone: '13800000002',
        address: 'Smoke Address B',
      },
    ],
    intakeSnapshot: JSON.stringify({
      config: { caseType: 'FULL_PROCESS', intakeMode: 'STANDARD' },
      source: 'SMOKE_DIRECT_STANDARD_CREATE',
    }),
    submitIntent: 'RETURN_LIST',
  };
}

async function createCase(accessToken, payload) {
  const { response, data, text } = await requestJson('/api/tenant/cases', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  return { status: response.status, data, text };
}

async function queryCreatedCase(pool, identity, caseId, features) {
  const statusJoin = features.hasCaseCurrentStatus
    ? `
      LEFT JOIN (
        SELECT case_id, COUNT(*)::int AS current_status_count
        FROM tenant_app.case_current_status
        WHERE case_id = $1
        GROUP BY case_id
      ) ccs ON ccs.case_id = c.id
    `
    : '';
  const statusSelect = features.hasCaseCurrentStatus
    ? 'COALESCE(ccs.current_status_count, 0) AS current_status_count'
    : '0::int AS current_status_count';
  const processStageSelect = features.hasCaseProcessStage
    ? 'c.process_stage'
    : 'NULL::text AS process_stage';
  const stageDataSelect = features.hasCaseStageData
    ? 'c.stage_data'
    : 'NULL::jsonb AS stage_data';

  const result = await pool.query(
    `
      SELECT
        c.id,
        c.tenant_id,
        c.case_no,
        c.stage_code,
        ${processStageSelect},
        c.lifecycle_status,
        ${stageDataSelect},
        ${statusSelect}
      FROM tenant_app.cases c
      ${statusJoin}
      WHERE c.id = $1 AND ($2::text IS NULL OR c.tenant_id = $2)
      LIMIT 1
    `,
    [caseId, identity.tenantId]
  );

  assert(result.rows.length === 1, 'created case not found in database', { caseId, tenantId: identity.tenantId });
  return result.rows[0];
}

async function main() {
  const pool = new pg.Pool(DB_CONFIG);
  try {
    console.log('[smoke] checking database connectivity...');
    await pool.query('SELECT 1');

    const features = await detectSchemaFeatures(pool);

    console.log('[smoke] resolving login candidates from database...');
    const loginCandidates = await resolveLoginCandidates(pool);
    assert(loginCandidates.length > 0, 'no login candidates resolved from database');

    console.log(`[smoke] trying login with ${loginCandidates.length} candidate user(s)...`);
    const loginResult = await tryLogin(loginCandidates);
    let accessToken;
    let identity;
    let password;
    let authMode;

    if (loginResult?.accessToken) {
      ({ accessToken, identity, password, authMode } = loginResult);
      console.log(`[smoke] using login ${identity.loginName}.${identity.tenantSlug} with detected password profile ${password === process.env.LOGIN_PASSWORD ? 'env' : 'default'}`);
    } else if (hasValidJwtSecret()) {
      identity = loginCandidates[0];
      accessToken = issueDirectAccessToken(identity);
      password = null;
      authMode = 'direct-token';
      console.log(`[smoke] login unavailable, falling back to direct token for ${identity.loginName}.${identity.tenantSlug}`);
    } else {
      assert(false, 'unable to login with detected users and candidate passwords; provide LOGIN_USERNAME/LOGIN_TENANT_SLUG/LOGIN_PASSWORD or valid JWT_SECRET', loginResult?.lastFailure);
    }

    const manualCaseNo = `SMOKE-${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}`;
    const payload = buildCreatePayload(identity, manualCaseNo);

    console.log(`[smoke] creating case with manual caseNo ${manualCaseNo} ...`);
    const createResult = await createCase(accessToken, payload);
    assert(createResult.status === 200, 'create case request failed', createResult);

    const created = createResult.data?.data || {};
    const caseId = created.caseId;
    assert(caseId, 'create response missing caseId', createResult.data);
    assert(created.caseNo === manualCaseNo, 'create response caseNo mismatch', created);
    assert(created.stageCode === 'INTAKE', 'create response stageCode should remain INTAKE', created);

    const caseRow = await queryCreatedCase(pool, identity, caseId, features);
    const stageData = typeof caseRow.stage_data === 'string'
      ? JSON.parse(caseRow.stage_data)
      : caseRow.stage_data || {};

    assert(caseRow.case_no === manualCaseNo, 'database case_no mismatch', caseRow);
    assert(caseRow.stage_code === 'INTAKE', 'database stage_code should be INTAKE', caseRow);
    if (features.hasCaseProcessStage) {
      assert(caseRow.process_stage == null, 'database process_stage should be null when no stage is supplied', caseRow);
    }
    if (features.hasCaseCurrentStatus) {
      assert(Number(caseRow.current_status_count || 0) === 0, 'case_current_status should not be initialized without explicit stage', caseRow);
    }
    if (features.hasCaseStageData) {
      assert(stageData.summary === payload.summary, 'stage_data.summary should persist intake summary', stageData);
      assert(stageData.processEntryStage == null, 'stage_data.processEntryStage should remain null', stageData);
    }

    console.log('[smoke] creating duplicate case with same manual caseNo ...');
    const duplicateResult = await createCase(accessToken, payload);
    assert(duplicateResult.status === 409, 'duplicate manual caseNo should return 409', duplicateResult);
    assert(duplicateResult.data?.message === '案件编号已存在，请更换', 'duplicate response message mismatch', duplicateResult.data);

    console.log('[smoke] PASS');
    console.log(JSON.stringify({
      caseId,
      caseNo: manualCaseNo,
      tenantId: identity.tenantId,
      login: `${identity.loginName}.${identity.tenantSlug}`,
      authMode,
      hasCaseCurrentStatus: features.hasCaseCurrentStatus,
      currentStatusCount: Number(caseRow.current_status_count || 0),
      processStage: caseRow.process_stage,
      stageCode: caseRow.stage_code,
      duplicateStatus: duplicateResult.status,
    }, null, 2));
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((error) => {
  const message = error?.message || String(error);
  console.error('[smoke] FAIL', message);
  if (error?.stack) {
    console.error(error.stack);
  }
  process.exitCode = 1;
});