#!/usr/bin/env node
/**
 * test-documents-v2.mjs
 * Integration test for tenant document APIs:
 * - list / detail / create / update / status change / versions / soft delete
 *
 * Usage:
 *   node test-documents-v2.mjs [BASE_URL] [JWT_TOKEN] [CASE_ID]
 */

const BASE_URL = process.argv[2] || "http://localhost:3000";
const AUTH = process.argv[3] || process.env.TEST_JWT || "";
const CASE_ID = process.argv[4] || process.env.TEST_CASE_ID || "";

const headers = {
  "Content-Type": "application/json",
  Authorization: AUTH,
};

let passed = 0;
let failed = 0;
let testDocId = "";
let latestVersionCount = 0;

function assert(label, condition, details = "") {
  if (condition) {
    console.log(`  PASS ${label}`);
    passed++;
  } else {
    console.error(`  FAIL ${label}${details ? " - " + details : ""}`);
    failed++;
  }
}

async function request(method, path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body == null ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function testCreate() {
  console.log("\n[1] create document");
  const now = Date.now();
  const { status, data } = await request("POST", `/api/tenant/cases/${CASE_ID}/documents`, {
    title: `自动化文书-${now}`,
    documentType: "OTHER",
    source: "SELF_DRAFTED",
    category: "other",
    summary: "integration test",
  });
  assert("create status 200", status === 200, `got ${status}`);
  assert("create code OK", data.code === "OK", `got ${data.code}`);
  testDocId = data.data?.documentId || "";
  assert("documentId returned", !!testDocId);
}

async function testUpdate() {
  console.log("\n[2] update document metadata");
  const { status, data } = await request("PATCH", `/api/tenant/cases/${CASE_ID}/documents/${testDocId}`, {
    title: "自动化文书-已编辑",
    summary: "edited",
    category: "internal",
  });
  assert("update status 200", status === 200, `got ${status}`);
  assert("title updated", data.data?.title === "自动化文书-已编辑");
}

async function testVersions() {
  console.log("\n[3] list versions");
  const { status, data } = await request("GET", `/api/tenant/cases/${CASE_ID}/documents/${testDocId}/versions`);
  assert("versions status 200", status === 200, `got ${status}`);
  assert("versions array", Array.isArray(data.data));
  assert("versions includes doc", (data.data || []).some((v) => v.documentId === testDocId));
  latestVersionCount = Array.isArray(data.data) ? data.data.length : 0;
  assert("versions has at least 2 snapshots", latestVersionCount >= 2, `got ${latestVersionCount}`);

  const firstVersion = Array.isArray(data.data) && data.data.length ? data.data[0].version : null;
  if (firstVersion != null) {
    const vd = await request("GET", `/api/tenant/cases/${CASE_ID}/documents/${testDocId}/versions/${firstVersion}`);
    assert("version detail status 200", vd.status === 200, `got ${vd.status}`);
    assert("version detail matched", vd.data?.data?.version === firstVersion);
  }
}

async function testFiledReadonly() {
  console.log("\n[4] filed readonly guard");
  const s1 = await request("PATCH", `/api/tenant/cases/${CASE_ID}/documents/${testDocId}/status`, { status: "REVIEWING" });
  assert("status to REVIEWING", s1.status === 200, `got ${s1.status}`);
  const s2 = await request("PATCH", `/api/tenant/cases/${CASE_ID}/documents/${testDocId}/status`, { status: "FINALIZED" });
  assert("status to FINALIZED", s2.status === 200, `got ${s2.status}`);
  const s3 = await request("PATCH", `/api/tenant/cases/${CASE_ID}/documents/${testDocId}/status`, { status: "FILED" });
  assert("status to FILED", s3.status === 200, `got ${s3.status}`);
  assert("version returned on status update", typeof s3.data?.data?.version === "number");

  const editAfterFiled = await request("PATCH", `/api/tenant/cases/${CASE_ID}/documents/${testDocId}`, {
    title: "should fail",
  });
  assert("filed edit blocked", editAfterFiled.status === 403, `got ${editAfterFiled.status}`);

  const deleteAfterFiled = await request("DELETE", `/api/tenant/cases/${CASE_ID}/documents/${testDocId}`, {
    reason: "should fail",
  });
  assert("filed delete blocked", deleteAfterFiled.status === 403, `got ${deleteAfterFiled.status}`);
}

async function testSoftDelete() {
  console.log("\n[5] soft delete document before filed");
  const create = await request("POST", `/api/tenant/cases/${CASE_ID}/documents`, {
    title: `自动化文书-待作废-${Date.now()}`,
    documentType: "OTHER",
    source: "SELF_DRAFTED",
    category: "other",
  });
  const docId = create.data?.data?.documentId;
  assert("temp create status 200", create.status === 200, `got ${create.status}`);
  if (!docId) return;

  const del = await request("DELETE", `/api/tenant/cases/${CASE_ID}/documents/${docId}`, {
    reason: "integration cleanup",
  });
  assert("delete status 204", del.status === 204, `got ${del.status}`);

  const list = await request("GET", `/api/tenant/cases/${CASE_ID}/documents`);
  assert("list status 200", list.status === 200, `got ${list.status}`);
  assert(
    "deleted doc not in list",
    !(list.data?.data || []).some((d) => d.documentId === docId)
  );

  const detail = await request("GET", `/api/tenant/cases/${CASE_ID}/documents/${docId}`);
  assert("deleted detail 404", detail.status === 404, `got ${detail.status}`);
}

async function main() {
  console.log("=== Document API v2 integration tests ===");
  console.log(`Target: ${BASE_URL}`);
  if (!AUTH || !CASE_ID) {
    console.error("Missing JWT or CASE_ID.");
    console.error("Usage: node test-documents-v2.mjs http://localhost:3000 'Bearer ...' CASE-xxxx");
    process.exit(2);
  }

  await testCreate();
  if (testDocId) {
    await testUpdate();
    await testVersions();
    await testFiledReadonly();
    await testSoftDelete();
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal:", err.message);
  process.exit(2);
});
