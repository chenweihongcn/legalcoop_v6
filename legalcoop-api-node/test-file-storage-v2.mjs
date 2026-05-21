#!/usr/bin/env node
/**
 * test-file-storage-v2.mjs
 * Integration test for all 6 File Storage API endpoints (6.3.2)
 *
 * Usage:
 *   node test-file-storage-v2.mjs [BASE_URL] [JWT_TOKEN]
 *
 * Example:
 *   node test-file-storage-v2.mjs http://localhost:3000 "Bearer eyJ..."
 *
 * Prerequisites:
 *   - V045 + V052 migrations applied
 *   - Server running (pm2 start or node server.mjs)
 *   - Valid JWT token with tenant context
 */

import crypto from "node:crypto";

const BASE_URL = process.argv[2] || "http://localhost:3000";
const AUTH = process.argv[3] || process.env.TEST_JWT || "";

const headers = {
  "Content-Type": "application/json",
  "Authorization": AUTH
};

let testFileId = null;
let passed = 0;
let failed = 0;

async function request(method, path, body) {
  const url = `${BASE_URL}${path}`;
  const opts = { method, headers };
  if (body != null) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function assert(label, condition, details = "") {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}${details ? " — " + details : ""}`);
    failed++;
  }
}

// ─── Test 1: upload-intent (missing fileName) → 400 ───────────────────────
async function testUploadIntentMissingFields() {
  console.log("\n[1] upload-intent — validation (missing fileName)");
  const { status, data } = await request("POST", "/api/tenant/files/upload-intent", {
    fileType: "EVIDENCE"
  });
  assert("status 400", status === 400, `got ${status}`);
  assert("code INVALID_REQUEST", data.code === "INVALID_REQUEST");
}

// ─── Test 2: upload-intent — invalid fileType → 400 ───────────────────────
async function testUploadIntentBadFileType() {
  console.log("\n[2] upload-intent — invalid fileType");
  const { status, data } = await request("POST", "/api/tenant/files/upload-intent", {
    fileName: "test.pdf",
    fileType: "INVALID_TYPE"
  });
  assert("status 400", status === 400, `got ${status}`);
  assert("code INVALID_FILE_TYPE", data.code === "INVALID_FILE_TYPE");
}

// ─── Test 3: upload-intent — success ──────────────────────────────────────
async function testUploadIntentSuccess() {
  console.log("\n[3] upload-intent — success");
  const { status, data } = await request("POST", "/api/tenant/files/upload-intent", {
    fileName: "contract-2026.pdf",
    fileType: "DOCUMENT",
    contentType: "application/pdf",
    fileSize: 204800
  });
  assert("status 200", status === 200, `got ${status}`);
  assert("code OK", data.code === "OK");
  assert("has fileId", !!data.data?.fileId);
  assert("has uploadUrl", !!data.data?.uploadUrl);
  assert("has expireAt", !!data.data?.expireAt);
  testFileId = data.data?.fileId;
  console.log(`  → fileId: ${testFileId}`);
}

// ─── Test 4: list files (should include PENDING file) ─────────────────────
async function testListFilesPending() {
  console.log("\n[4] GET /api/tenant/files — list (status=PENDING)");
  const { status, data } = await request("GET", "/api/tenant/files?status=PENDING");
  assert("status 200", status === 200, `got ${status}`);
  assert("code OK", data.code === "OK");
  assert("has items array", Array.isArray(data.data?.items));
  assert("has total", typeof data.data?.total === "number");
  if (testFileId) {
    const found = data.data?.items?.some(f => f.fileId === testFileId);
    assert("newly created file in list", found);
  }
}

// ─── Test 5: upload-complete — success ────────────────────────────────────
async function testUploadComplete() {
  console.log("\n[5] upload-complete — success");
  if (!testFileId) return console.error("  ⚠️  Skipped (no testFileId from step 3)");
  const sha256 = crypto.createHash("sha256").update("mock-file-content").digest("hex");
  const { status, data } = await request("POST", "/api/tenant/files/upload-complete", {
    fileId: testFileId,
    fileSize: 18,
    sha256
  });
  assert("status 200", status === 200, `got ${status}`);
  assert("code OK", data.code === "OK");
  assert("status=ACTIVE", data.data?.status === "ACTIVE");
  assert("scanStatus=PENDING", data.data?.scanStatus === "PENDING");
}

// ─── Test 6: file detail ──────────────────────────────────────────────────
async function testFileDetail() {
  console.log("\n[6] GET /api/tenant/files/:fileId — detail");
  if (!testFileId) return console.error("  ⚠️  Skipped (no testFileId)");
  const { status, data } = await request("GET", `/api/tenant/files/${testFileId}`);
  assert("status 200", status === 200, `got ${status}`);
  assert("code OK", data.code === "OK");
  assert("fileId matches", data.data?.fileId === testFileId);
  assert("status=ACTIVE", data.data?.status === "ACTIVE");
}

// ─── Test 7: download-intent — success ────────────────────────────────────
async function testDownloadIntent() {
  console.log("\n[7] download-intent — success");
  if (!testFileId) return console.error("  ⚠️  Skipped (no testFileId)");
  const { status, data } = await request("POST", "/api/tenant/files/download-intent", {
    fileId: testFileId
  });
  assert("status 200", status === 200, `got ${status}`);
  assert("code OK", data.code === "OK");
  assert("has downloadUrl", !!data.data?.downloadUrl);
  assert("has expireAt", !!data.data?.expireAt);
}

// ─── Test 8: list files (ACTIVE) ──────────────────────────────────────────
async function testListFilesActive() {
  console.log("\n[8] GET /api/tenant/files — list (status=ACTIVE, default)");
  const { status, data } = await request("GET", "/api/tenant/files");
  assert("status 200", status === 200, `got ${status}`);
  assert("code OK", data.code === "OK");
  assert("has items array", Array.isArray(data.data?.items));
  if (testFileId) {
    const found = data.data?.items?.some(f => f.fileId === testFileId);
    assert("active file in list", found);
  }
}

// ─── Test 9: delete file ──────────────────────────────────────────────────
async function testDeleteFile() {
  console.log("\n[9] DELETE /api/tenant/files/:fileId — soft delete");
  if (!testFileId) return console.error("  ⚠️  Skipped (no testFileId)");
  const { status, data } = await request("DELETE", `/api/tenant/files/${testFileId}`, {
    reason: "integration-test cleanup",
    retentionDays: 7
  });
  assert("status 200", status === 200, `got ${status}`);
  assert("code OK", data.code === "OK");
  assert("status=VOIDED", data.data?.status === "VOIDED");
  assert("has deletedAt", !!data.data?.deletedAt);
}

// ─── Test 10: download-intent on voided file → 410 ────────────────────────
async function testDownloadVoided() {
  console.log("\n[10] download-intent on VOIDED file → 410");
  if (!testFileId) return console.error("  ⚠️  Skipped (no testFileId)");
  const { status, data } = await request("POST", "/api/tenant/files/download-intent", {
    fileId: testFileId
  });
  assert("status 410", status === 410, `got ${status}`);
  assert("code FILE_VOIDED", data.code === "FILE_VOIDED");
}

// ─── Test 11: cross-tenant isolation — missing auth → 401 ─────────────────
async function testNoAuthReturns401() {
  console.log("\n[11] security — no Authorization header → 401");
  const res = await fetch(`${BASE_URL}/api/tenant/files`, {
    headers: { "Content-Type": "application/json" }
  });
  const data = await res.json().catch(() => ({}));
  assert("status 401", res.status === 401, `got ${res.status}`);
  assert("code UNAUTHORIZED", data.code === "UNAUTHORIZED");
}

// ─── Test 12: file size limit → 400 ───────────────────────────────────────
async function testFileSizeLimit() {
  console.log("\n[12] upload-intent — file too large → 400");
  const { status, data } = await request("POST", "/api/tenant/files/upload-intent", {
    fileName: "huge.zip",
    fileType: "ATTACHMENT",
    fileSize: 600 * 1024 * 1024 // 600 MB, over 512 MB limit
  });
  assert("status 400", status === 400, `got ${status}`);
  assert("code FILE_TOO_LARGE", data.code === "FILE_TOO_LARGE");
}

// ─── Main ──────────────────────────────────────────────────────────────────
async function main() {
  console.log(`\n=== File Storage API v2 Integration Tests ===`);
  console.log(`Target: ${BASE_URL}`);
  console.log(`Auth: ${AUTH ? AUTH.substring(0, 30) + "..." : "(none — some tests will 401)"}`);

  if (!AUTH) {
    console.warn("\n⚠️  No JWT token provided. Tests 3-12 will likely fail with 401.");
    console.warn("Usage: node test-file-storage-v2.mjs http://localhost:3000 'Bearer eyJ...'");
  }

  await testUploadIntentMissingFields();
  await testUploadIntentBadFileType();
  await testFileSizeLimit();
  await testNoAuthReturns401();

  if (AUTH) {
    await testUploadIntentSuccess();
    await testListFilesPending();
    await testUploadComplete();
    await testFileDetail();
    await testDownloadIntent();
    await testListFilesActive();
    await testDeleteFile();
    await testDownloadVoided();
  }

  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error("Fatal:", err.message);
  process.exit(2);
});
