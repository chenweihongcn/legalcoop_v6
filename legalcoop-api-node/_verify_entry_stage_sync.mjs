#!/usr/bin/env node

/**
 * Verify create-case entry-stage sync:
 * FULL_PROCESS + STANDARD + POST_TERMINATION_THIS_TIME_MANAGING
 * then check detail/mainStatus/lawyerEntryStage consistency.
 */

const BASE_URL = process.env.BASE_URL || "https://liangjian.legalcoop.cn";
const USERNAME = process.env.USERNAME || "admin";
const PASSWORD = process.env.PASSWORD || "admin123";
const TENANT_SLUG = process.env.TENANT_SLUG || "liangjian";

const EXPECTED_MAIN = "POST_TERMINATION_THIS_TIME_MANAGING";
const EXPECTED_ENTRY = "POST_TERMINATION_THIS_TIME_MANAGING_ENTRY";

function nowTag() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function postJson(url, body, token) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

async function getJson(url, token) {
  const res = await fetch(url, {
    method: "GET",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

async function main() {
  console.log("== Verify Entry Stage Sync ==");
  console.log(`BASE_URL=${BASE_URL}`);

  const loginBody = {
    username: USERNAME,
    password: PASSWORD,
    tenantSlug: TENANT_SLUG,
  };
  const login = await postJson(`${BASE_URL}/api/auth/login`, loginBody);
  if (!login.ok) {
    console.error("[FAIL] login failed", login.status, login.data);
    process.exit(1);
  }

  const token = login.data?.data?.accessToken || login.data?.accessToken;
  if (!token) {
    console.error("[FAIL] login success but no accessToken", login.data);
    process.exit(1);
  }

  const suffix = nowTag();
  const caseName = `自动核验-终本续管中-${suffix}`;
  const createBody = {
    caseName,
    clientName: "自动化核验委托人",
    caseType: "FULL_PROCESS",
    intakeMode: "STANDARD",
    processEntryStage: EXPECTED_MAIN,
    stageCode: EXPECTED_MAIN,
    mainStatusCode: EXPECTED_MAIN,
    riskLevel: "MEDIUM",
    status: "ACTIVE",
    causeCode: "OTHER",
    causeRemark: "终本续管中起点同步核验",
    subjects: [
      { type: "client", name: "自动化核验委托人", role: "CLIENT" },
      { type: "respondent", name: "自动化核验被执行人", role: "RESPONDENT" },
    ],
    intakeSnapshot: JSON.stringify({
      config: {
        caseType: "FULL_PROCESS",
        processEntryStage: EXPECTED_MAIN,
      },
    }),
    fullProcessProfile: {
      entryStage: EXPECTED_MAIN,
    },
    baseInfo: {
      caseName,
      causeCode: "OTHER",
      causeRemark: "终本续管中起点同步核验",
      amount: 10000,
    },
    clientInfo: { clientName: "自动化核验委托人" },
    roleAssignments: { principalId: "system" },
  };

  const created = await postJson(`${BASE_URL}/api/tenant/cases`, createBody, token);
  if (!created.ok) {
    console.error("[FAIL] create case failed", created.status, created.data);
    process.exit(1);
  }

  const createdData = created.data?.data || created.data || {};
  const caseId = createdData.caseId || createdData.id;
  if (!caseId) {
    console.error("[FAIL] create success but no caseId", created.data);
    process.exit(1);
  }
  console.log(`Created caseId=${caseId}`);

  const detailRes = await getJson(`${BASE_URL}/api/tenant/cases/${encodeURIComponent(caseId)}`, token);
  const currentRes = await getJson(`${BASE_URL}/api/tenant/cases/${encodeURIComponent(caseId)}/current-status`, token);

  if (!detailRes.ok) {
    console.error("[FAIL] get detail failed", detailRes.status, detailRes.data);
    process.exit(1);
  }
  if (!currentRes.ok) {
    console.error("[FAIL] get current-status failed", currentRes.status, currentRes.data);
    process.exit(1);
  }

  const detail = detailRes.data?.data || detailRes.data || {};
  const current = currentRes.data?.data || currentRes.data || {};

  const actual = {
    detailMainStatusCode: String(detail.mainStatusCode || "").trim().toUpperCase(),
    detailLawyerEntryStageCode: String(detail.lawyerEntryStageCode || "").trim().toUpperCase(),
    detailProcessStage: String(detail.processStage || "").trim().toUpperCase(),
    detailStageCode: String(detail.stageCode || "").trim().toUpperCase(),
    currentMainStatusCode: String(current.mainStatusCode || "").trim().toUpperCase(),
    currentLawyerEntryStageCode: String(current.lawyerEntryStageCode || "").trim().toUpperCase(),
  };

  const checks = [
    { name: "current.mainStatusCode", pass: actual.currentMainStatusCode === EXPECTED_MAIN, expected: EXPECTED_MAIN, actual: actual.currentMainStatusCode },
    { name: "current.lawyerEntryStageCode", pass: actual.currentLawyerEntryStageCode === EXPECTED_ENTRY, expected: EXPECTED_ENTRY, actual: actual.currentLawyerEntryStageCode },
    { name: "detail.mainStatusCode", pass: actual.detailMainStatusCode === EXPECTED_MAIN, expected: EXPECTED_MAIN, actual: actual.detailMainStatusCode },
    { name: "detail.processStage", pass: actual.detailProcessStage === EXPECTED_MAIN, expected: EXPECTED_MAIN, actual: actual.detailProcessStage },
  ];

  console.log("\n== Sync Check ==");
  for (const c of checks) {
    console.log(`${c.pass ? "PASS" : "FAIL"} ${c.name} | expected=${c.expected} actual=${c.actual || "(empty)"}`);
  }

  const allPass = checks.every((c) => c.pass);
  if (allPass) {
    console.log("\n[PASS] 起点介入阶段与案件客观阶段已同步");
    process.exit(0);
  }

  console.log("\n[FAIL] 存在不同步项，请依据 above check 定位");
  process.exit(2);
}

main().catch((err) => {
  console.error("[FATAL]", err?.message || err);
  process.exit(1);
});
