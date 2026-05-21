import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workspaceRoot = path.resolve(__dirname, '..', '..');
const reportDir = path.resolve(__dirname, '..', 'temp', 'case-list-semantics-fixtures');
const reportFile = path.join(reportDir, 'latest-report.json');

const maybeWebRequire = (() => {
  try {
    return createRequire(path.join(workspaceRoot, 'legalcoop-web', 'package.json'));
  } catch {
    return null;
  }
})();

const FIXTURE_PREFIX = readEnv([
  'CASE_LIST_FIXTURE_PREFIX',
], 'LC LIST FIXTURE');

const FIXTURES = [
  {
    key: 'first_enforcement_multi',
    caseName: `${FIXTURE_PREFIX} 首执多承办`,
    summary: '执行列表固定样本：普通首次执行，含负责人、主办人与两位协办人。',
    currentProcedureNode: 'EXECUTION_ACTIVE',
    desiredMainStatusCode: 'FIRST_ENFORCEMENT',
    caseCategory: 'EXECUTION',
    stageCode: 'FIRST_EXEC',
    executionProgressStatusCode: 'EXECUTE',
    filingCourt: '上海市浦东新区人民法院',
    relatedCaseNo: '（2026）沪0115执1001号',
    executionBasisNo: 'LC-LIST-BASIS-001',
    principalAmount: '128000',
    executionTotalAmount: '128000',
    recoveredAmount: '18888',
    expectedViews: ['execution'],
    latestProgress: '已完成首次网络查控并推进法院沟通。',
    stageFields: {
      enforcementCourt: '上海市浦东新区人民法院',
      enforcementCaseNo: '（2026）沪0115执1001号',
      enforcementFilingDate: '2026-05-20',
      executionProcedureType: 'FIRST_ENFORCEMENT',
    },
    assistantCount: 2,
  },
  {
    key: 'restored_enforcement',
    caseName: `${FIXTURE_PREFIX} 恢复执行`,
    summary: '执行列表固定样本：恢复执行案件，应进入 execution，不进入 terminated。',
    currentProcedureNode: 'EXECUTION_ACTIVE',
    desiredMainStatusCode: 'RESTORED_ENFORCEMENT',
    caseCategory: 'EXECUTION',
    stageCode: 'RESUME_EXEC',
    executionProgressStatusCode: 'RESUMED_EXEC',
    filingCourt: '上海市浦东新区人民法院',
    relatedCaseNo: '（2026）沪0115执恢1002号',
    executionBasisNo: 'LC-LIST-BASIS-002',
    principalAmount: '98000',
    executionTotalAmount: '102500',
    recoveredAmount: '0',
    expectedViews: ['execution'],
    latestProgress: '已恢复执行，正在补充最新财产线索。',
    stageFields: {
      enforcementCourt: '上海市浦东新区人民法院',
      enforcementCaseNo: '（2026）沪0115执恢1002号',
      enforcementFilingDate: '2026-05-18',
      executionProcedureType: 'RESTORED_ENFORCEMENT',
      restoreApplicationDate: '2026-05-21',
    },
  },
  {
    key: 'post_termination_managing',
    caseName: `${FIXTURE_PREFIX} 终本续管`,
    summary: '终本列表固定样本：终本续管，应同时进入 execution 与 terminated。',
    currentProcedureNode: 'EXECUTION_ACTIVE',
    desiredMainStatusCode: 'POST_TERMINATION_THIS_TIME_MANAGING',
    caseCategory: 'EXECUTION',
    stageCode: 'FIRST_EXEC',
    closeType: 'TERMINATED_CLOSE',
    filingCourt: '上海市浦东新区人民法院',
    relatedCaseNo: '（2026）沪0115执终1003号',
    executionBasisNo: 'LC-LIST-BASIS-003',
    principalAmount: '86000',
    executionTotalAmount: '86000',
    recoveredAmount: '1200',
    expectedViews: ['execution', 'terminated'],
    latestProgress: '已终本，持续跟进可恢复执行线索。',
    isRecoverable: true,
    stageFields: {
      enforcementCourt: '上海市浦东新区人民法院',
      enforcementCaseNo: '（2026）沪0115执终1003号',
      enforcementFilingDate: '2026-04-28',
      terminationDate: '2026-05-12',
      executionProcedureType: 'POST_TERMINATION_THIS_TIME_MANAGING',
    },
  },
  {
    key: 'post_terminated_execution',
    caseName: `${FIXTURE_PREFIX} 终结执行`,
    summary: '终本列表固定样本：终结执行，应同时进入 execution 与 terminated。',
    currentProcedureNode: 'EXECUTION_ACTIVE',
    desiredMainStatusCode: 'POST_TERMINATED_EXECUTION',
    caseCategory: 'EXECUTION',
    stageCode: 'FIRST_EXEC',
    closeType: 'END_EXEC_CLOSE',
    filingCourt: '上海市浦东新区人民法院',
    relatedCaseNo: '（2026）沪0115执结1004号',
    executionBasisNo: 'LC-LIST-BASIS-004',
    principalAmount: '76000',
    executionTotalAmount: '76000',
    recoveredAmount: '76000',
    expectedViews: ['execution', 'terminated'],
    latestProgress: '已终结执行，待归档。',
    stageFields: {
      enforcementCourt: '上海市浦东新区人民法院',
      enforcementCaseNo: '（2026）沪0115执结1004号',
      enforcementFilingDate: '2026-03-12',
      terminationDate: '2026-05-10',
      executionProcedureType: 'POST_TERMINATED_EXECUTION',
    },
  },
  {
    key: 'non_execution_nonlit',
    caseName: `${FIXTURE_PREFIX} 非执行排除`,
    summary: '对照样本：非诉阶段案件，不应进入 execution 或 terminated。',
    currentProcedureNode: 'NONLITIGATION_ACTIVE',
    desiredMainStatusCode: 'PRE_PROCEDURE_ONGOING',
    caseCategory: 'NON_LITIGATION_EXECUTION',
    stageCode: 'PRE_LIT_PREP',
    preProcedureTypeCode: 'PAYMENT_ORDER',
    filingCourt: '上海市浦东新区人民法院',
    relatedCaseNo: 'LC-NONEXEC-2026-0005',
    executionBasisNo: 'LC-LIST-BASIS-005',
    principalAmount: '45000',
    executionTotalAmount: '45000',
    recoveredAmount: '0',
    expectedViews: [],
    latestProgress: '非诉程序推进中，尚未进入执行。',
    stageFields: {
      preProcedureTypeCode: 'PAYMENT_ORDER',
      filingCourt: '上海市浦东新区人民法院',
      acceptanceDate: '2026-05-16',
    },
  },
];

function readEnv(names, fallback = '') {
  for (const name of names) {
    const value = process.env[name];
    if (value !== undefined && String(value).trim()) return String(value).trim();
  }
  return fallback;
}

function requireEnv(names) {
  const value = readEnv(names);
  if (value) return value;
  throw new Error(`Missing required env: ${names.join(' / ')}`);
}

function toJson(value) {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assert(condition, message, detail) {
  if (condition) return;
  const error = new Error(detail ? `${message}\n${toJson(detail)}` : message);
  error.detail = detail;
  throw error;
}

function buildExecutionCompat(fixture) {
  if (fixture.currentProcedureNode === 'NONLITIGATION_ACTIVE') {
    return {
      currentTrackCode: 'NONLITIGATION',
      executionProcedureStatus: null,
      baseStatus: 'ACTIVE',
      agencyStage: 'PRE_LIT_PREP',
      agencyMatter: 'NON_LITIGATION',
      mainStatusCode: 'PRE_PROCEDURE_ONGOING',
      lawyerEntryStageCode: 'PRE_PROCEDURE_ONGOING_ENTRY',
      stageCode: 'PRE_LIT_PREP',
      caseCategory: fixture.caseCategory,
    };
  }
  return {
    currentTrackCode: 'EXECUTION',
    executionProcedureStatus: 'EXECUTE',
    baseStatus: 'ACTIVE',
    agencyStage: 'FIRST_EXEC',
    agencyMatter: 'EXECUTION',
    mainStatusCode: 'FIRST_ENFORCEMENT',
    lawyerEntryStageCode: 'FIRST_ENFORCEMENT_ENTRY',
    stageCode: 'FIRST_EXEC',
    caseCategory: fixture.caseCategory,
  };
}

function normalizeApiBaseUrl(value) {
  return String(value || '').trim().replace(/\/$/, '');
}

function parseBodyText(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function requestJson(baseUrl, requestPath, options = {}) {
  const url = `${baseUrl}${requestPath}`;
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body = undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body,
  });
  const text = await response.text();
  return {
    url,
    status: response.status,
    ok: response.ok,
    text,
    data: parseBodyText(text),
  };
}

function assertOk(response, context) {
  assert(response.ok, `${context} failed (${response.status})`, response.data || response.text);
  return response;
}

async function login(baseUrl, username, password, tenantSlug) {
  const payloads = [
    { username, identifier: username, password, tenantSlug },
    { username, password, tenantSlug },
  ];
  let lastResponse = null;
  for (const payload of payloads) {
    const response = await requestJson(baseUrl, '/api/auth/login', { method: 'POST', body: payload });
    const authPayload = response.data?.data && typeof response.data.data === 'object' && response.data.data?.accessToken
      ? response.data.data
      : response.data;
    if (response.ok && authPayload?.accessToken) {
      return {
        username,
        accessToken: authPayload.accessToken,
        refreshToken: authPayload.refreshToken || null,
        raw: authPayload,
      };
    }
    lastResponse = response;
  }
  assert(false, `Login failed for ${username}`, lastResponse?.data || lastResponse?.text);
}

async function fetchTeamMembers(baseUrl, token) {
  const response = assertOk(
    await requestJson(baseUrl, '/api/tenant/team-members?pageNo=1&pageSize=200', { token }),
    'Fetch team members'
  );
  const items = Array.isArray(response.data?.data?.items)
    ? response.data.data.items
    : Array.isArray(response.data?.data)
      ? response.data.data
      : [];
  return items.map((item) => ({
    userId: String(item.userId || item.id || '').trim(),
    displayName: String(item.displayName || item.name || '').trim(),
    roleCode: String(item.roleCode || item.role || '').trim(),
  })).filter((item) => item.userId && item.displayName);
}

function findMember(teamMembers, displayName) {
  const normalized = String(displayName || '').trim();
  if (!normalized) return null;
  return teamMembers.find((item) => item.displayName === normalized)
    || teamMembers.find((item) => item.displayName.includes(normalized) || normalized.includes(item.displayName))
    || null;
}

function pickAssistants(teamMembers, requestedCount = 1) {
  const assistantNames = readEnv(['CASE_LIST_FIXTURE_ASSISTANTS'], '赵章军,卢晓曼')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const picked = [];
  for (const name of assistantNames) {
    const hit = findMember(teamMembers, name);
    if (hit && !picked.some((item) => item.userId === hit.userId)) picked.push(hit);
    if (picked.length >= requestedCount) break;
  }
  if (picked.length >= requestedCount) return picked;
  for (const member of teamMembers) {
    if (picked.some((item) => item.userId === member.userId)) continue;
    picked.push(member);
    if (picked.length >= requestedCount) break;
  }
  return picked;
}

function buildParticipants(teamMembers) {
  const manager = findMember(teamMembers, readEnv(['CASE_LIST_FIXTURE_MANAGER_NAME'], '潘雪亮'));
  const lead = findMember(teamMembers, readEnv(['CASE_LIST_FIXTURE_LEAD_NAME'], '张纯熙'));
  const source = findMember(teamMembers, readEnv(['CASE_LIST_FIXTURE_SOURCE_NAME'], '潘雪亮')) || manager || lead;
  assert(manager, 'Unable to resolve manager team member');
  assert(lead, 'Unable to resolve lead team member');
  assert(source, 'Unable to resolve source team member');
  return { manager, lead, source };
}

function buildAssignmentBundle(fixture, participants, assistants) {
  return {
    sourceLawyerId: participants.source.userId,
    sourceLawyerName: participants.source.displayName,
    supervisingLawyerId: participants.manager.userId,
    supervisingLawyerName: participants.manager.displayName,
    leadLawyerId: participants.lead.userId,
    leadLawyerName: participants.lead.displayName,
    assistantIds: assistants.map((item) => item.userId),
    assistantLawyerNames: assistants.map((item) => item.displayName),
    assistantNames: assistants.map((item) => item.displayName),
    principalId: participants.manager.userId,
    fixtureKey: fixture.key,
  };
}

function buildAmountSummary(fixture) {
  const principalAmount = Number(fixture.principalAmount || 0);
  const executionTotalAmount = Number(fixture.executionTotalAmount || principalAmount || 0);
  return {
    sourceType: 'FIXTURE',
    sourceNote: fixture.key,
    display: {
      principalAmount,
      executionTotalAmount,
      calculationBaseDate: '2026-05-20',
    },
  };
}

function buildStageData(fixture, assignment) {
  const intakeSnapshot = {
    currentProcedureNode: fixture.currentProcedureNode,
    currentTrackCode: fixture.currentProcedureNode === 'NONLITIGATION_ACTIVE' ? 'NONLITIGATION' : 'EXECUTION',
    caseCategory: fixture.caseCategory,
    summary: fixture.summary,
    latestProgress: fixture.latestProgress,
    sourceLawyerId: assignment.sourceLawyerId,
    sourceLawyerName: assignment.sourceLawyerName,
    supervisingLawyerId: assignment.supervisingLawyerId,
    supervisingLawyerName: assignment.supervisingLawyerName,
    leadLawyerId: assignment.leadLawyerId,
    leadLawyerName: assignment.leadLawyerName,
    assistantIds: assignment.assistantIds,
    assistantLawyerNames: assignment.assistantLawyerNames,
    assistantNames: assignment.assistantNames,
    assignment,
    stageFields: fixture.stageFields,
    importData: {
      fixtureKey: fixture.key,
      executionBasisNo: fixture.executionBasisNo,
      relatedCaseNo: fixture.relatedCaseNo,
      enforcementCaseNo: fixture.stageFields.enforcementCaseNo || fixture.relatedCaseNo,
      enforcementCourt: fixture.stageFields.enforcementCourt || fixture.filingCourt,
      executionFilingDate: fixture.stageFields.enforcementFilingDate || null,
    },
    batchConfig: {
      fixtureTag: 'case-list-semantics',
      caseName: fixture.caseName,
      fixtureKey: fixture.key,
    },
    amountSummary: buildAmountSummary(fixture),
    executionTotalAmount: Number(fixture.executionTotalAmount || fixture.principalAmount || 0),
    totalReceived: Number(fixture.recoveredAmount || 0),
  };

  return {
    fixtureKey: fixture.key,
    currentProcedureNode: fixture.currentProcedureNode,
    caseCategory: fixture.caseCategory,
    summary: fixture.summary,
    latestProgress: fixture.latestProgress,
    currentProgress: fixture.latestProgress,
    sourceLawyerId: assignment.sourceLawyerId,
    sourceLawyerName: assignment.sourceLawyerName,
    supervisingLawyerId: assignment.supervisingLawyerId,
    supervisingLawyerName: assignment.supervisingLawyerName,
    leadLawyerId: assignment.leadLawyerId,
    leadLawyerName: assignment.leadLawyerName,
    assistantIds: assignment.assistantIds,
    assistantLawyerNames: assignment.assistantLawyerNames,
    assistantNames: assignment.assistantNames,
    assignment,
    stageFields: fixture.stageFields,
    financialSummary: {
      totalReceived: Number(fixture.recoveredAmount || 0),
      totalRecovered: Number(fixture.recoveredAmount || 0),
    },
    progressSummary: {
      latestProgress: fixture.latestProgress,
      totalReceived: Number(fixture.recoveredAmount || 0),
      totalRecovered: Number(fixture.recoveredAmount || 0),
    },
    executionTotalAmount: Number(fixture.executionTotalAmount || fixture.principalAmount || 0),
    recoveredAmount: Number(fixture.recoveredAmount || 0),
    amountSummary: buildAmountSummary(fixture),
    intakeSnapshot,
  };
}

function buildCreateBody(fixture, assignment) {
  const compat = buildExecutionCompat(fixture);
  const stageData = buildStageData(fixture, assignment);
  return {
    intakeMode: 'STANDARD',
    caseType: 'STAGE_PROCESS',
    agencyScope: 'STAGE_PROCESS',
    currentProcedureNode: fixture.currentProcedureNode,
    currentTrackCode: compat.currentTrackCode,
    executionProcedureStatus: compat.executionProcedureStatus,
    agencyStage: compat.agencyStage,
    mainStatusCode: compat.mainStatusCode,
    lawyerEntryStageCode: compat.lawyerEntryStageCode,
    preProcedureTypeCode: fixture.preProcedureTypeCode || undefined,
    caseName: fixture.caseName,
    clientName: 'Case List Fixture Client',
    clientInfo: { clientName: 'Case List Fixture Client' },
    baseInfo: {
      caseName: fixture.caseName,
      caseNo: `FIXTURE-${fixture.key.toUpperCase()}`,
      intakeDate: '2026-05-20',
      calculationBaseDate: '2026-05-20',
      summary: fixture.summary,
    },
    causeCode: 'CONTRACT_DISPUTE',
    causeRemark: fixture.key,
    caseCategory: compat.caseCategory,
    procedureCategoryL1: fixture.preProcedureTypeCode ? 'NON_LITIGATION' : undefined,
    procedureCategoryL2: fixture.preProcedureTypeCode || undefined,
    summary: fixture.summary,
    riskLevel: 'MEDIUM',
    principalAmount: fixture.principalAmount,
    targetAmount: fixture.executionTotalAmount || fixture.principalAmount,
    targetAmountType: 'CNY',
    calculationBaseDate: '2026-05-20',
    executionBasisNo: fixture.executionBasisNo,
    filingCourt: fixture.filingCourt,
    relatedCaseNo: fixture.relatedCaseNo,
    status: 'ACTIVE',
    stageCode: compat.stageCode,
    sourceLawyerId: assignment.sourceLawyerId,
    supervisingLawyerId: assignment.supervisingLawyerId,
    managerLawyerId: assignment.supervisingLawyerId,
    leadLawyerId: assignment.leadLawyerId,
    roleAssignments: {
      principalId: assignment.principalId,
      assistantIds: assignment.assistantIds,
    },
    members: [
      { userId: assignment.supervisingLawyerId, role: 'MANAGER' },
      { userId: assignment.leadLawyerId, role: 'LEAD' },
      ...assignment.assistantIds.map((userId) => ({ userId, role: 'ASSISTANT' })),
    ],
    stageFields: fixture.stageFields,
    subjects: [
      {
        type: 'client',
        name: `${fixture.caseName} 申请人`,
        phone: '13800000001',
        address: 'Fixture Address A',
      },
      {
        type: 'respondent',
        name: `${fixture.caseName} 被执行人`,
        phone: '13800000002',
        address: 'Fixture Address B',
      },
    ],
    intakeSnapshot: JSON.stringify(stageData.intakeSnapshot),
    submitIntent: 'RETURN_LIST',
  };
}

function buildPatchBody(fixture, stageData, assignment) {
  return {
    filingCourt: fixture.filingCourt,
    relatedCaseNo: fixture.relatedCaseNo,
    executionBasisNo: fixture.executionBasisNo,
    sourceLawyerId: assignment.sourceLawyerId,
    supervisingLawyerId: assignment.supervisingLawyerId,
    leadLawyerId: assignment.leadLawyerId,
    principalAmount: fixture.principalAmount,
    targetAmount: fixture.executionTotalAmount || fixture.principalAmount,
    summary: fixture.summary,
    causeRemark: fixture.key,
    stageCode: fixture.stageCode,
    intakeSnapshot: JSON.stringify(stageData),
  };
}

async function listMyCases(baseUrl, token, params = {}) {
  const search = new URLSearchParams({ pageNo: '1', pageSize: '100' });
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const response = assertOk(
    await requestJson(baseUrl, `/api/tenant/cases/my?${search.toString()}`, { token }),
    'List my cases'
  );
  return Array.isArray(response.data?.data?.items) ? response.data.data.items : [];
}

async function findCaseByName(baseUrl, token, caseName) {
  const items = await listMyCases(baseUrl, token, { view: 'all', keyword: caseName, sortBy: 'updatedAt', sortDir: 'desc' });
  return items.find((item) => String(item.caseName || '').trim() === caseName) || null;
}

async function waitForCaseByName(baseUrl, token, caseName) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const item = await findCaseByName(baseUrl, token, caseName);
    if (item) return item;
    await sleep(1200);
  }
  return null;
}

async function ensureFixtureCase(baseUrl, token, fixture, assignment) {
  let existing = await findCaseByName(baseUrl, token, fixture.caseName);
  if (!existing) {
    const createBody = buildCreateBody(fixture, assignment);
    assertOk(
      await requestJson(baseUrl, '/api/tenant/cases', { method: 'POST', token, body: createBody }),
      `Create fixture ${fixture.key}`
    );
    existing = await waitForCaseByName(baseUrl, token, fixture.caseName);
    assert(existing, `Unable to locate created fixture case ${fixture.caseName}`);
  }
  const stageData = buildStageData(fixture, assignment);
  assertOk(
    await requestJson(baseUrl, `/api/tenant/cases/${encodeURIComponent(existing.id)}`, {
      method: 'PATCH',
      token,
      body: buildPatchBody(fixture, stageData, assignment),
    }),
    `Patch fixture ${fixture.key}`
  );

  if (fixture.closeType) {
    assertOk(
      await requestJson(baseUrl, `/api/tenant/cases/${encodeURIComponent(existing.id)}/close`, {
        method: 'POST',
        token,
        body: { closeType: fixture.closeType, reason: fixture.summary },
      }),
      `Close fixture ${fixture.key}`
    );
  } else {
    const currentStatusBody = {
      mainStatusCode: fixture.desiredMainStatusCode,
      preProcedureTypeCode: fixture.preProcedureTypeCode || null,
      executionProgressStatusCode: fixture.executionProgressStatusCode || null,
      executionCloseTypeCode: fixture.executionCloseTypeCode || null,
      terminationReasonCode: fixture.terminationReasonCode || null,
      isRecoverable: fixture.isRecoverable === true,
      forceTransition: true,
    };
    assertOk(
      await requestJson(baseUrl, `/api/tenant/cases/${encodeURIComponent(existing.id)}/current-status`, {
        method: 'PATCH',
        token,
        body: currentStatusBody,
      }),
      `Update current status for fixture ${fixture.key}`
    );
  }

  const refreshed = await waitForCaseByName(baseUrl, token, fixture.caseName);
  assert(refreshed, `Unable to reload fixture ${fixture.caseName} after update`);
  return refreshed;
}

function getExpectedRootFields(fixture) {
  return {
    assistantLawyerNames: fixture.currentProcedureNode === 'EXECUTION_ACTIVE',
    relatedCaseNo: true,
    executionBasisNo: true,
    closedAt: Boolean(fixture.closeType),
    archivedAt: false,
  };
}

function extractRootFieldSnapshot(item) {
  return {
    mainStatusCode: item?.mainStatusCode || null,
    executionCloseTypeCode: item?.executionCloseTypeCode || null,
    closeType: item?.closeType || null,
    lifecycleStatus: item?.lifecycleStatus || null,
    relatedCaseNo: item?.relatedCaseNo || null,
    executionBasisNo: item?.executionBasisNo || null,
    assistantLawyerNames: Array.isArray(item?.assistantLawyerNames)
      ? item.assistantLawyerNames
      : item?.assistantLawyerNames || null,
    closedAt: item?.closedAt || null,
    archivedAt: item?.archivedAt || null,
    supervisingLawyerName: item?.supervisingLawyerName || null,
    leadLawyerName: item?.leadLawyerName || null,
  };
}

function normalizeViewSet(item) {
  return Array.from(new Set(Array.isArray(item) ? item : [])).sort();
}

async function runApiAcceptance(baseUrl, token, fixturesById) {
  const executionItems = await listMyCases(baseUrl, token, { view: 'execution', scope: 'mine', sortBy: 'updatedAt', sortDir: 'desc' });
  const terminatedItems = await listMyCases(baseUrl, token, { view: 'terminated', scope: 'mine', sortBy: 'updatedAt', sortDir: 'desc' });
  const allItems = await listMyCases(baseUrl, token, { view: 'all', scope: 'mine', keyword: FIXTURE_PREFIX, sortBy: 'updatedAt', sortDir: 'desc' });
  const executionMap = new Map(executionItems.map((item) => [String(item.id), item]));
  const terminatedMap = new Map(terminatedItems.map((item) => [String(item.id), item]));
  const allMap = new Map(allItems.map((item) => [String(item.id), item]));

  const fixtureResults = [];
  const failures = [];
  const dtoRootFieldGaps = [];

  for (const fixture of FIXTURES) {
    const prepared = fixturesById.get(fixture.key);
    assert(prepared, `Missing prepared fixture for ${fixture.key}`);
    const caseId = String(prepared.id);
    const actualViews = [];
    if (executionMap.has(caseId)) actualViews.push('execution');
    if (terminatedMap.has(caseId)) actualViews.push('terminated');
    const allItem = allMap.get(caseId) || executionMap.get(caseId) || terminatedMap.get(caseId) || null;
    const rootFields = extractRootFieldSnapshot(allItem);
    const expectedRootFields = getExpectedRootFields(fixture);
    const missingFields = [];
    for (const [field, expected] of Object.entries(expectedRootFields)) {
      if (!expected) continue;
      const value = rootFields[field];
      if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length < 1)) {
        missingFields.push(field);
      }
    }
    if (missingFields.length) {
      dtoRootFieldGaps.push({ fixtureKey: fixture.key, caseId, fields: missingFields, rootFields });
    }
    const expectedViews = normalizeViewSet(fixture.expectedViews);
    const normalizedActualViews = normalizeViewSet(actualViews);
    if (toJson(expectedViews) !== toJson(normalizedActualViews)) {
      failures.push({
        fixtureKey: fixture.key,
        caseId,
        caseName: fixture.caseName,
        type: 'view-membership',
        expectedViews,
        actualViews: normalizedActualViews,
      });
    }
    if (fixture.key === 'first_enforcement_multi') {
      const assistantNames = Array.isArray(rootFields.assistantLawyerNames)
        ? rootFields.assistantLawyerNames
        : String(rootFields.assistantLawyerNames || '').split(/[、,，]/).map((item) => item.trim()).filter(Boolean);
      const requiredAssistants = ['赵章军', '卢晓曼'];
      const missingAssistants = requiredAssistants.filter((name) => !assistantNames.includes(name));
      if (missingAssistants.length) {
        failures.push({
          fixtureKey: fixture.key,
          caseId,
          caseName: fixture.caseName,
          type: 'assistant-lawyers',
          missingAssistants,
          actualAssistantLawyerNames: rootFields.assistantLawyerNames,
        });
      }
    }
    fixtureResults.push({
      fixtureKey: fixture.key,
      caseId,
      caseNo: prepared.caseNo || null,
      caseName: fixture.caseName,
      expectedViews,
      actualViews: normalizedActualViews,
      rootFields,
    });
  }

  return {
    executionTotal: executionItems.length,
    terminatedTotal: terminatedItems.length,
    fixtureResults,
    failures,
    dtoRootFieldGaps,
  };
}

async function runBrowserAcceptance(config, auth, fixturesById) {
  if (config.skipBrowser) {
    return { status: 'skipped', reason: 'CASE_LIST_FIXTURE_SKIP_BROWSER=1' };
  }
  if (!config.frontendUrl) {
    return { status: 'skipped', reason: 'Missing frontend URL' };
  }
  if (!maybeWebRequire) {
    return { status: 'skipped', reason: 'Unable to resolve legalcoop-web package.json' };
  }
  let chromium;
  try {
    ({ chromium } = maybeWebRequire('playwright'));
  } catch (error) {
    return { status: 'skipped', reason: `Playwright not available: ${error.message}` };
  }

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
  const vueWarnings = [];
  const pageErrors = [];
  const apiFailures = [];
  const consoleErrors = [];

  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'warning' && /\[Vue warn\]/i.test(text)) {
      vueWarnings.push(text);
      return;
    }
    if (message.type() === 'error') {
      consoleErrors.push(text);
    }
  });
  page.on('pageerror', (error) => {
    pageErrors.push(error.message || String(error));
  });
  page.on('response', (response) => {
    const status = response.status();
    const url = response.url();
    if (status >= 400 && /\/api\//.test(url)) {
      apiFailures.push({ url, status });
    }
  });

  await page.addInitScript(({ accessToken, refreshToken, tenantSlug }) => {
    localStorage.setItem('lc_token', accessToken);
    if (refreshToken) localStorage.setItem('lc_refresh_token', refreshToken);
    if (tenantSlug) localStorage.setItem('lc_last_tenant', tenantSlug);
  }, {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    tenantSlug: config.tenantSlug,
  });

  const viewChecks = [];
  try {
    for (const view of ['execution', 'terminated']) {
      const url = `${config.frontendUrl.replace(/\/$/, '')}/app/cases?view=${view}&scope=mine`;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('tr.case-row, .empty-cell', { timeout: 60000 });
      const bodyText = await page.locator('body').innerText();
      const objectObjectFound = bodyText.includes('[object Object]');
      if (objectObjectFound) {
        viewChecks.push({ view, type: 'body-text', ok: false, reason: '[object Object] found' });
      }
      for (const fixture of FIXTURES) {
        const expectedVisible = fixture.expectedViews.includes(view);
        const rowLocator = page.locator('tr.case-row').filter({ hasText: fixture.caseName }).first();
        const rowCount = await rowLocator.count();
        const visible = rowCount > 0 ? await rowLocator.isVisible().catch(() => false) : false;
        viewChecks.push({
          view,
          fixtureKey: fixture.key,
          caseId: String(fixturesById.get(fixture.key)?.id || ''),
          expectedVisible,
          visible,
        });
        if (expectedVisible !== visible) {
          continue;
        }
        if (visible && fixture.key === 'first_enforcement_multi') {
          const rowText = await rowLocator.innerText();
          const requiredTexts = ['负责人：潘雪亮', '主办人：张纯熙', '协办人：赵章军、卢晓曼'];
          for (const requiredText of requiredTexts) {
            if (!rowText.includes(requiredText)) {
              viewChecks.push({
                view,
                fixtureKey: fixture.key,
                type: 'row-text',
                ok: false,
                missingText: requiredText,
                rowText,
              });
            }
          }
        }
      }
    }
  } finally {
    await page.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const failures = [];
  for (const check of viewChecks) {
    if (check.type === 'body-text' && check.ok === false) failures.push(check);
    if (Object.prototype.hasOwnProperty.call(check, 'expectedVisible') && check.expectedVisible !== check.visible) failures.push(check);
    if (check.type === 'row-text' && check.ok === false) failures.push(check);
  }
  if (vueWarnings.length) failures.push({ type: 'vue-warning', items: vueWarnings });
  if (pageErrors.length) failures.push({ type: 'page-error', items: pageErrors });
  if (apiFailures.length) failures.push({ type: 'api-failure', items: apiFailures });
  if (consoleErrors.length) failures.push({ type: 'console-error', items: consoleErrors });

  return {
    status: failures.length ? 'failed' : 'passed',
    frontendUrl: config.frontendUrl,
    viewChecks,
    vueWarnings,
    pageErrors,
    apiFailures,
    consoleErrors,
    failures,
  };
}

function summarizeReport(report) {
  const lines = [];
  lines.push(`Tenant: ${report.environment.tenantSlug}`);
  lines.push(`Prepared fixtures: ${report.fixtures.length}`);
  lines.push(`Execution fixtures found: ${report.apiAcceptance.fixtureResults.filter((item) => item.actualViews.includes('execution')).length}`);
  lines.push(`Terminated fixtures found: ${report.apiAcceptance.fixtureResults.filter((item) => item.actualViews.includes('terminated')).length}`);
  lines.push(`API acceptance failures: ${report.apiAcceptance.failures.length}`);
  lines.push(`DTO root field gaps: ${report.apiAcceptance.dtoRootFieldGaps.length}`);
  lines.push(`Browser acceptance: ${report.browserAcceptance?.status || 'skipped'}`);
  return lines.join('\n');
}

async function writeReport(report) {
  await fs.mkdir(reportDir, { recursive: true });
  await fs.writeFile(reportFile, `${toJson(report)}\n`, 'utf8');
}

async function main() {
  const config = {
    baseUrl: normalizeApiBaseUrl(readEnv(['CASE_LIST_FIXTURE_BASE_URL'], 'https://test.legalcoop.cn')),
    frontendUrl: readEnv(['CASE_LIST_FIXTURE_FRONTEND_URL'], 'http://127.0.0.1:5174'),
    tenantSlug: readEnv(['CASE_LIST_FIXTURE_TENANT_SLUG'], 'test'),
    creatorUsername: readEnv(['CASE_LIST_FIXTURE_CREATOR_USERNAME'], 'panxueliang'),
    creatorPassword: requireEnv(['CASE_LIST_FIXTURE_CREATOR_PASSWORD']),
    viewerUsername: readEnv(['CASE_LIST_FIXTURE_VIEWER_USERNAME'], 'zhangchunxi'),
    viewerPassword: requireEnv(['CASE_LIST_FIXTURE_VIEWER_PASSWORD']),
    skipBrowser: readEnv(['CASE_LIST_FIXTURE_SKIP_BROWSER'], '') === '1',
  };

  const creatorAuth = await login(config.baseUrl, config.creatorUsername, config.creatorPassword, config.tenantSlug);
  const viewerAuth = config.viewerUsername === config.creatorUsername
    ? creatorAuth
    : await login(config.baseUrl, config.viewerUsername, config.viewerPassword, config.tenantSlug);

  const teamMembers = await fetchTeamMembers(config.baseUrl, creatorAuth.accessToken);
  const participants = buildParticipants(teamMembers);
  const fixturesById = new Map();
  const fixtureSummaries = [];

  for (const fixture of FIXTURES) {
    const assistants = pickAssistants(teamMembers, fixture.assistantCount || 1);
    const assignment = buildAssignmentBundle(fixture, participants, assistants);
    const prepared = await ensureFixtureCase(config.baseUrl, creatorAuth.accessToken, fixture, assignment);
    fixturesById.set(fixture.key, prepared);
    fixtureSummaries.push({
      fixtureKey: fixture.key,
      caseId: String(prepared.id),
      caseNo: prepared.caseNo || null,
      caseName: fixture.caseName,
      mainStatusCode: prepared.mainStatusCode || fixture.desiredMainStatusCode,
      expectedViews: fixture.expectedViews,
    });
  }

  const apiAcceptance = await runApiAcceptance(config.baseUrl, viewerAuth.accessToken, fixturesById);
  const browserAcceptance = await runBrowserAcceptance(config, viewerAuth, fixturesById);
  const lensLogicError = apiAcceptance.failures.some((item) => item.type === 'view-membership');

  const report = {
    generatedAt: new Date().toISOString(),
    environment: {
      baseUrl: config.baseUrl,
      frontendUrl: config.frontendUrl,
      tenantSlug: config.tenantSlug,
      creatorUsername: config.creatorUsername,
      viewerUsername: config.viewerUsername,
    },
    fixtures: fixtureSummaries,
    apiAcceptance,
    browserAcceptance,
    conclusion: {
      lensLogicError,
      dtoRootFieldGapCount: apiAcceptance.dtoRootFieldGaps.length,
      shouldContinueDtoRootGapClosure: apiAcceptance.dtoRootFieldGaps.length > 0,
    },
  };

  await writeReport(report);
  console.log(summarizeReport(report));
  console.log(`Report: ${reportFile}`);
}

main().catch(async (error) => {
  const failureReport = {
    generatedAt: new Date().toISOString(),
    error: {
      message: error.message,
      stack: error.stack,
      detail: error.detail || null,
    },
  };
  try {
    await writeReport(failureReport);
  } catch {
  }
  console.error(error.stack || error.message || String(error));
  console.error(`Report: ${reportFile}`);
  process.exitCode = 1;
});