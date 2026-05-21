import crypto from 'node:crypto';
import pg from 'pg';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';
const CASE_ID = String(process.env.SMOKE_CASE_ID || '').trim();
const AS_OF_DATE = String(process.env.SMOKE_AS_OF_DATE || '2026-05-20').trim();
const JWT_SECRET = String(process.env.JWT_SECRET || 'legalcoop-local-smoke-secret-20260513-abcdef').trim();

if (!CASE_ID) {
  throw new Error('SMOKE_CASE_ID is required');
}
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET is required and must be at least 32 characters');
}

const pool = new pg.Pool({
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT || 5432),
  database: process.env.PGDATABASE || 'legalcoop',
  user: process.env.PGUSER || 'legalcoop',
  password: process.env.PGPASSWORD || 'legalcoop',
});

function assert(condition, message, extra) {
  if (condition) return;
  if (extra !== undefined) {
    console.error('[smoke-interest-delay-v138] assertion failed:', message, extra);
  } else {
    console.error('[smoke-interest-delay-v138] assertion failed:', message);
  }
  throw new Error(message);
}

function signToken(identity) {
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
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

async function requestJson(path, { token, teamId = null, method = 'GET', body = null, role = null } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  if (teamId) headers['x-current-team-id'] = teamId;
  if (role) headers['x-user-role'] = role;
  if (body !== null) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data, text };
}

function parseNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function extractDetail(response) {
  const data = response?.data?.data || {};
  return {
    principalAmount: parseNumber(data.principalAmount),
    interestAmount: parseNumber(data.interestAmount),
    delayInterestAmount: parseNumber(data.delayInterestAmount),
    executionTotalAmount: parseNumber(data.executionTotalAmount),
    calculationBaseDate: String(data.calculationBaseDate || '').trim() || null,
    amountSummary: data.amountSummary?.display || null,
  };
}

function extractClaims(response) {
  const rows = Array.isArray(response?.data?.data) ? response.data.data : [];
  return rows.map((item) => ({
    category: String(item.category || '').trim(),
    label: String(item.label || '').trim(),
    amount: parseNumber(item.amount),
  }));
}

function extractFunds(response) {
  const data = response?.data?.data || {};
  return {
    executionTotalAmount: parseNumber(data.executionTotalAmount),
    totalReceived: parseNumber(data.totalReceived),
    recoveryRate: parseNumber(data.recoveryRate),
    delayInterestAmount: parseNumber(data.delayInterestAmount),
  };
}

async function resolveOwnerIdentity(caseId) {
  const { rows } = await pool.query(
    `SELECT c.case_no,
            c.tenant_id,
            c.owner_user_id AS user_id,
            tu.login_name,
            tu.display_name,
            tu.role_code,
            t.slug AS tenant_slug,
            t.name AS tenant_name
       FROM tenant_app.cases c
       JOIN tenant_app.tenant_users tu
         ON tu.tenant_id = c.tenant_id
        AND tu.user_id = c.owner_user_id
       JOIN platform_app.tenants t
         ON t.id = c.tenant_id
      WHERE c.id = $1
      LIMIT 1`,
    [caseId]
  );
  assert(rows.length === 1, 'owner identity not found', { caseId });
  return {
    caseNo: String(rows[0].case_no || '').trim(),
    tenantId: String(rows[0].tenant_id || '').trim(),
    userId: String(rows[0].user_id || '').trim(),
    tenantSlug: String(rows[0].tenant_slug || '').trim(),
    tenantName: String(rows[0].tenant_name || '').trim(),
    loginName: String(rows[0].login_name || '').trim(),
    displayName: String(rows[0].display_name || '').trim(),
    roleCode: String(rows[0].role_code || '').trim() || 'admin',
  };
}

async function resolveTeamId(identity) {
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
  return String(rows[0]?.team_id || '').trim() || null;
}

async function resolveCrossTenantIdentity(primaryTenantId) {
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
  assert(rows.length === 1, 'cross-tenant identity not found', { primaryTenantId });
  return {
    tenantId: String(rows[0].tenant_id || '').trim(),
    userId: String(rows[0].user_id || '').trim(),
    tenantSlug: String(rows[0].tenant_slug || '').trim(),
    tenantName: String(rows[0].tenant_name || '').trim(),
    loginName: String(rows[0].login_name || '').trim(),
    displayName: String(rows[0].display_name || '').trim(),
    roleCode: String(rows[0].role_code || '').trim() || null,
  };
}

async function resolveSameTenantCandidates(primaryIdentity) {
  const { rows } = await pool.query(
    `SELECT tu.user_id, tu.tenant_id, tu.login_name, tu.display_name, tu.role_code, t.slug AS tenant_slug, t.name AS tenant_name,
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
      GROUP BY tu.user_id, tu.tenant_id, tu.login_name, tu.display_name, tu.role_code, t.slug, t.name
      ORDER BY
        CASE WHEN UPPER(COALESCE(tu.role_code, '')) IN ('TEAM_LEAD', 'TENANT_TEAM_LEAD', 'TENANT_TEAM_ADMIN') THEN 1 ELSE 0 END,
        COUNT(DISTINCT tm.team_id)::int ASC,
        tu.login_name ASC
      LIMIT 20`,
    [primaryIdentity.tenantId, primaryIdentity.userId]
  );
  return rows.map((row) => ({
    tenantId: String(row.tenant_id || '').trim(),
    userId: String(row.user_id || '').trim(),
    tenantSlug: String(row.tenant_slug || '').trim(),
    tenantName: String(row.tenant_name || '').trim(),
    loginName: String(row.login_name || '').trim(),
    displayName: String(row.display_name || '').trim(),
    roleCode: String(row.role_code || '').trim() || null,
    teamMembershipCount: Number(row.team_membership_count || 0),
  }));
}

async function runOwnerFlow(caseId) {
  const owner = await resolveOwnerIdentity(caseId);
  const ownerTeamId = await resolveTeamId(owner);
  const ownerToken = signToken(owner);

  const baselineDetailResp = await requestJson(`/api/tenant/cases/${caseId}`, { token: ownerToken, teamId: ownerTeamId });
  const baselineClaimsResp = await requestJson(`/api/tenant/cases/${caseId}/claim-items`, { token: ownerToken, teamId: ownerTeamId });
  const baselineFundsResp = await requestJson(`/api/tenant/cases/${caseId}/funds/summary`, { token: ownerToken, teamId: ownerTeamId });
  assert(baselineDetailResp.status === 200, 'baseline detail failed', baselineDetailResp);
  assert(baselineClaimsResp.status === 200, 'baseline claims failed', baselineClaimsResp);
  assert(baselineFundsResp.status === 200, 'baseline funds failed', baselineFundsResp);

  const baselineDetail = extractDetail(baselineDetailResp);
  const baselineClaims = extractClaims(baselineClaimsResp);
  const baselineFunds = extractFunds(baselineFundsResp);
  const nonDelayClaims = baselineClaims.filter((item) => item.category !== 'DELAY_INTEREST' && item.category !== 'DOUBLED_DELAY_INTEREST');
  assert(nonDelayClaims.length > 0, 'non-delay claim items are required', { baselineClaims });

  const ruleGet = await requestJson(`/api/tenant/cases/${caseId}/delay-interest/rule`, { token: ownerToken, teamId: ownerTeamId });
  const rulePut = await requestJson(`/api/tenant/cases/${caseId}/delay-interest/rule`, {
    token: ownerToken,
    teamId: ownerTeamId,
    role: 'admin',
    method: 'PUT',
    body: {
      ruleVersion: 'CN_EXEC_DELAY_V1',
      dailyRate: 0.000175,
      paymentAllocationMode: 'FIFO',
      calcRoundingMode: 'HALF_UP_2',
      lockAfterConfirm: true,
      ruleVersionMode: 'CURRENT_SIMULATION'
    }
  });
  const debtsGet = await requestJson(`/api/tenant/cases/${caseId}/delay-interest/debts`, { token: ownerToken, teamId: ownerTeamId });
  const paymentsGet = await requestJson(`/api/tenant/cases/${caseId}/delay-interest/payments`, { token: ownerToken, teamId: ownerTeamId });
  assert(ruleGet.status === 200, 'delay rule GET failed', ruleGet);
  assert(rulePut.status === 200, 'delay rule PUT failed', rulePut);
  assert(debtsGet.status === 200, 'delay debts GET failed', debtsGet);
  assert(paymentsGet.status === 200, 'delay payments GET failed', paymentsGet);

  const interestPreview = await requestJson(`/api/tenant/cases/${caseId}/interest-calc-unified`, {
    token: ownerToken,
    teamId: ownerTeamId,
    method: 'POST',
    body: {
      asOfDate: AS_OF_DATE,
      mode: 'QUICK',
      persist: true,
      amountLines: nonDelayClaims.map((item) => ({ category: item.category, label: item.label, amount: item.amount })),
      delayStartConfig: { delayStartDate: '2026-05-03' },
      delayRateConfig: { scheme: 'FIXED_DAILY', dailyRate: 0.000175 },
      repayments: []
    }
  });
  assert(interestPreview.status === 200, 'interest preview failed', interestPreview);
  const interestRunId = interestPreview.data?.data?.runId || interestPreview.data?.runId || null;
  assert(interestRunId, 'interest preview runId missing', interestPreview);

  const detailAfterInterestPreviewResp = await requestJson(`/api/tenant/cases/${caseId}`, { token: ownerToken, teamId: ownerTeamId });
  assert(detailAfterInterestPreviewResp.status === 200, 'detail after interest preview failed', detailAfterInterestPreviewResp);
  const detailAfterInterestPreview = extractDetail(detailAfterInterestPreviewResp);
  assert(
    detailAfterInterestPreview.executionTotalAmount === baselineDetail.executionTotalAmount &&
    detailAfterInterestPreview.delayInterestAmount === baselineDetail.delayInterestAmount,
    'unconfirmed interest preview should not change formal amounts',
    { baselineDetail, detailAfterInterestPreview }
  );

  const interestConfirm = await requestJson(`/api/tenant/cases/${caseId}/interest-calc-runs/${interestRunId}/confirm`, {
    token: ownerToken,
    teamId: ownerTeamId,
    role: 'admin',
    method: 'PATCH'
  });
  assert(interestConfirm.status === 200, 'interest confirm failed', interestConfirm);

  const detailAfterInterestConfirmResp = await requestJson(`/api/tenant/cases/${caseId}`, { token: ownerToken, teamId: ownerTeamId });
  assert(detailAfterInterestConfirmResp.status === 200, 'detail after interest confirm failed', detailAfterInterestConfirmResp);
  const detailAfterInterestConfirm = extractDetail(detailAfterInterestConfirmResp);
  assert(detailAfterInterestConfirm.calculationBaseDate === AS_OF_DATE, 'interest confirm should refresh calculation base date', { detailAfterInterestConfirm, AS_OF_DATE });

  const delayPreview = await requestJson(`/api/tenant/cases/${caseId}/delay-interest/calc-runs`, {
    token: ownerToken,
    teamId: ownerTeamId,
    role: 'admin',
    method: 'POST',
    body: { asOfDate: AS_OF_DATE, isTrial: false }
  });
  assert(delayPreview.status === 200, 'delay preview failed', delayPreview);
  const delayRunId = delayPreview.data?.data?.id || delayPreview.data?.id || null;
  assert(delayRunId, 'delay preview runId missing', delayPreview);

  const detailAfterDelayPreviewResp = await requestJson(`/api/tenant/cases/${caseId}`, { token: ownerToken, teamId: ownerTeamId });
  assert(detailAfterDelayPreviewResp.status === 200, 'detail after delay preview failed', detailAfterDelayPreviewResp);
  const detailAfterDelayPreview = extractDetail(detailAfterDelayPreviewResp);
  assert(
    detailAfterDelayPreview.executionTotalAmount === detailAfterInterestConfirm.executionTotalAmount &&
    detailAfterDelayPreview.delayInterestAmount === detailAfterInterestConfirm.delayInterestAmount,
    'unconfirmed delay preview should not change formal amounts',
    { detailAfterInterestConfirm, detailAfterDelayPreview }
  );

  const delayLock = await requestJson(`/api/tenant/cases/${caseId}/delay-interest/calc-runs/${delayRunId}/lock`, {
    token: ownerToken,
    teamId: ownerTeamId,
    role: 'admin',
    method: 'PATCH'
  });
  assert(delayLock.status === 200, 'delay lock failed', delayLock);

  const detailAfterDelayLockResp = await requestJson(`/api/tenant/cases/${caseId}`, { token: ownerToken, teamId: ownerTeamId });
  const claimsAfterDelayLockResp = await requestJson(`/api/tenant/cases/${caseId}/claim-items`, { token: ownerToken, teamId: ownerTeamId });
  const fundsAfterDelayLockResp = await requestJson(`/api/tenant/cases/${caseId}/funds/summary`, { token: ownerToken, teamId: ownerTeamId });
  assert(detailAfterDelayLockResp.status === 200, 'detail after delay lock failed', detailAfterDelayLockResp);
  assert(claimsAfterDelayLockResp.status === 200, 'claims after delay lock failed', claimsAfterDelayLockResp);
  assert(fundsAfterDelayLockResp.status === 200, 'funds after delay lock failed', fundsAfterDelayLockResp);

  const detailAfterDelayLock = extractDetail(detailAfterDelayLockResp);
  const claimsAfterDelayLock = extractClaims(claimsAfterDelayLockResp);
  const fundsAfterDelayLock = extractFunds(fundsAfterDelayLockResp);
  const lockedDelayClaims = claimsAfterDelayLock.filter((item) => item.category === 'DELAY_INTEREST' || item.category === 'DOUBLED_DELAY_INTEREST');
  assert(detailAfterDelayLock.delayInterestAmount > 0, 'delay lock should populate detail delay interest', { detailAfterDelayLock });
  assert(
    detailAfterDelayLock.executionTotalAmount >= detailAfterInterestConfirm.executionTotalAmount,
    'delay lock should not decrease execution total',
    { detailAfterInterestConfirm, detailAfterDelayLock }
  );
  if (detailAfterInterestConfirm.delayInterestAmount === 0) {
    assert(
      detailAfterDelayLock.executionTotalAmount > detailAfterInterestConfirm.executionTotalAmount,
      'first delay lock should increase execution total',
      { detailAfterInterestConfirm, detailAfterDelayLock }
    );
  }
  assert(detailAfterDelayLock.calculationBaseDate === AS_OF_DATE, 'delay lock should keep calculation base date aligned', { detailAfterDelayLock, AS_OF_DATE });
  assert(lockedDelayClaims.length >= 1, 'delay lock should materialize delay claim items', { claimsAfterDelayLock });
  if (baselineFunds.totalReceived > 0) {
    assert(fundsAfterDelayLock.recoveryRate <= baselineFunds.recoveryRate, 'delay lock should recalculate recovery rate when receipts exist', { baselineFunds, fundsAfterDelayLock });
  }

  const manualEdit = await requestJson(`/api/tenant/cases/${caseId}`, {
    token: ownerToken,
    teamId: ownerTeamId,
    method: 'PATCH',
    body: {
      claimItems: nonDelayClaims.map((item) => ({
        category: item.category,
        label: item.label,
        amountMode: 'FIXED',
        amount: String(item.amount)
      })),
      performPeriod: AS_OF_DATE,
      interestAsOfDate: AS_OF_DATE,
      amountSourceNote: 'smoke-interest-delay-v138'
    }
  });
  assert(manualEdit.status === 200, 'manual edit failed', manualEdit);

  const detailAfterManualEditResp = await requestJson(`/api/tenant/cases/${caseId}`, { token: ownerToken, teamId: ownerTeamId });
  const claimsAfterManualEditResp = await requestJson(`/api/tenant/cases/${caseId}/claim-items`, { token: ownerToken, teamId: ownerTeamId });
  const fundsAfterManualEditResp = await requestJson(`/api/tenant/cases/${caseId}/funds/summary`, { token: ownerToken, teamId: ownerTeamId });
  assert(detailAfterManualEditResp.status === 200, 'detail after manual edit failed', detailAfterManualEditResp);
  assert(claimsAfterManualEditResp.status === 200, 'claims after manual edit failed', claimsAfterManualEditResp);
  assert(fundsAfterManualEditResp.status === 200, 'funds after manual edit failed', fundsAfterManualEditResp);

  const detailAfterManualEdit = extractDetail(detailAfterManualEditResp);
  const claimsAfterManualEdit = extractClaims(claimsAfterManualEditResp);
  const fundsAfterManualEdit = extractFunds(fundsAfterManualEditResp);
  const manualDelayClaims = claimsAfterManualEdit.filter((item) => item.category === 'DELAY_INTEREST' || item.category === 'DOUBLED_DELAY_INTEREST');
  assert(detailAfterManualEdit.delayInterestAmount === detailAfterDelayLock.delayInterestAmount, 'manual edit should preserve locked delay interest amount', { detailAfterDelayLock, detailAfterManualEdit });
  assert(detailAfterManualEdit.executionTotalAmount === detailAfterDelayLock.executionTotalAmount, 'manual edit should not wipe locked delay from execution total', { detailAfterDelayLock, detailAfterManualEdit });
  assert(detailAfterManualEdit.calculationBaseDate === AS_OF_DATE, 'manual edit should preserve calculation base date', { detailAfterManualEdit, AS_OF_DATE });
  assert(manualDelayClaims.length === lockedDelayClaims.length, 'manual edit should preserve delay claim items', { claimsAfterDelayLock, claimsAfterManualEdit });
  assert(fundsAfterManualEdit.executionTotalAmount === fundsAfterDelayLock.executionTotalAmount, 'manual edit should preserve funds summary total', { fundsAfterDelayLock, fundsAfterManualEdit });

  return {
    owner: {
      identity: {
        loginName: owner.loginName,
        userId: owner.userId,
        teamId: ownerTeamId,
        caseNo: owner.caseNo,
      },
      runIds: {
        interestRunId,
        delayRunId,
      },
      baseline: {
        detail: baselineDetail,
        funds: baselineFunds,
      },
      afterInterestConfirm: detailAfterInterestConfirm,
      afterDelayLock: {
        detail: detailAfterDelayLock,
        claims: claimsAfterDelayLock,
        funds: fundsAfterDelayLock,
      },
      afterManualEdit: {
        detail: detailAfterManualEdit,
        claims: claimsAfterManualEdit,
        funds: fundsAfterManualEdit,
      },
    },
    permissionSeed: {
      owner,
      ownerTeamId,
      interestRunId,
      delayRunId,
      interestAmountLines: nonDelayClaims.map((item) => ({ category: item.category, label: item.label, amount: item.amount })),
    },
  };
}

async function probePermissionEndpoints(caseId, seed, identity, teamId, role = null) {
  const token = signToken(identity);
  return {
    delayRuleGet: await requestJson(`/api/tenant/cases/${caseId}/delay-interest/rule`, { token, teamId }),
    delayRulePut: await requestJson(`/api/tenant/cases/${caseId}/delay-interest/rule`, {
      token,
      teamId,
      role,
      method: 'PUT',
      body: {
        ruleVersion: 'CN_EXEC_DELAY_V1',
        dailyRate: 0.000175,
        paymentAllocationMode: 'FIFO',
        calcRoundingMode: 'HALF_UP_2',
        lockAfterConfirm: true,
        ruleVersionMode: 'CURRENT_SIMULATION'
      }
    }),
    delayDebtsGet: await requestJson(`/api/tenant/cases/${caseId}/delay-interest/debts`, { token, teamId }),
    delayPaymentsGet: await requestJson(`/api/tenant/cases/${caseId}/delay-interest/payments`, { token, teamId }),
    interestPreview: await requestJson(`/api/tenant/cases/${caseId}/interest-calc-unified`, {
      token,
      teamId,
      role,
      method: 'POST',
      body: {
        asOfDate: AS_OF_DATE,
        mode: 'QUICK',
        persist: true,
        amountLines: seed.interestAmountLines,
        delayStartConfig: { delayStartDate: '2026-05-03' },
        delayRateConfig: { scheme: 'FIXED_DAILY', dailyRate: 0.000175 },
        repayments: []
      }
    }),
    interestConfirm: await requestJson(`/api/tenant/cases/${caseId}/interest-calc-runs/${seed.interestRunId}/confirm`, {
      token,
      teamId,
      role,
      method: 'PATCH'
    }),
    delayPreview: await requestJson(`/api/tenant/cases/${caseId}/delay-interest/calc-runs`, {
      token,
      teamId,
      role,
      method: 'POST',
      body: { asOfDate: AS_OF_DATE, isTrial: false }
    }),
    delayLock: await requestJson(`/api/tenant/cases/${caseId}/delay-interest/calc-runs/${seed.delayRunId}/lock`, {
      token,
      teamId,
      role,
      method: 'PATCH'
    }),
  };
}

function compactStatuses(results) {
  return Object.fromEntries(Object.entries(results).map(([key, value]) => [key, Number(value.status || 0)]));
}

async function runPermissionRegression(caseId, seed) {
  const ownerPositiveResults = await probePermissionEndpoints(caseId, seed, seed.owner, seed.ownerTeamId, 'admin');
  const ownerStatuses = compactStatuses(ownerPositiveResults);
  const ownerOk =
    ownerStatuses.delayRuleGet === 200 &&
    ownerStatuses.delayRulePut === 200 &&
    ownerStatuses.delayDebtsGet === 200 &&
    ownerStatuses.delayPaymentsGet === 200 &&
    ownerStatuses.interestPreview === 200 &&
    ownerStatuses.interestConfirm === 200 &&
    ownerStatuses.delayPreview === 200 &&
    [200, 409].includes(ownerStatuses.delayLock);
  assert(ownerOk, 'owner permission regression failed', ownerStatuses);

  const crossTenantIdentity = await resolveCrossTenantIdentity(seed.owner.tenantId);
  const crossTenantTeamId = await resolveTeamId(crossTenantIdentity);
  const crossTenantStatuses = compactStatuses(await probePermissionEndpoints(caseId, seed, crossTenantIdentity, crossTenantTeamId));
  assert(Object.values(crossTenantStatuses).every((status) => status === 404), 'cross-tenant permission regression failed', crossTenantStatuses);

  const sameTenantCandidates = await resolveSameTenantCandidates(seed.owner);
  let sameTenantMatch = null;
  for (const candidate of sameTenantCandidates) {
    const teamId = await resolveTeamId(candidate);
    const statuses = compactStatuses(await probePermissionEndpoints(caseId, seed, candidate, teamId));
    if (Object.values(statuses).every((status) => status === 404)) {
      sameTenantMatch = {
        identity: {
          loginName: candidate.loginName,
          userId: candidate.userId,
          roleCode: candidate.roleCode,
          teamId,
        },
        statuses,
      };
      break;
    }
  }
  assert(sameTenantMatch, 'same-tenant non-member permission regression failed', { sameTenantCandidatesCount: sameTenantCandidates.length });

  return {
    owner: {
      identity: {
        loginName: seed.owner.loginName,
        userId: seed.owner.userId,
        teamId: seed.ownerTeamId,
      },
      statuses: ownerStatuses,
    },
    crossTenant: {
      identity: {
        loginName: crossTenantIdentity.loginName,
        tenantId: crossTenantIdentity.tenantId,
        teamId: crossTenantTeamId,
      },
      statuses: crossTenantStatuses,
    },
    sameTenantNonMember: sameTenantMatch,
  };
}

async function main() {
  try {
    const ownerFlow = await runOwnerFlow(CASE_ID);
    const permissions = await runPermissionRegression(CASE_ID, ownerFlow.permissionSeed);
    const report = {
      caseId: CASE_ID,
      asOfDate: AS_OF_DATE,
      ownerFlow: ownerFlow.owner,
      permissions,
    };
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await pool.end();
  }
}

await main();