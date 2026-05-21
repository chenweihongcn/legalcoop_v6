import axios from "axios";

const baseURL = process.env.ROLE_MODEL_API_BASE || process.env.API_BASE || "http://127.0.0.1:3000";
const token = process.env.ROLE_MODEL_API_TOKEN || process.env.API_TOKEN || "";
const userId = process.env.ROLE_MODEL_API_USER_ID || process.env.API_USER_ID || "";
const caseId = process.env.ROLE_MODEL_CASE_ID || process.env.API_CASE_ID || "";
const targetUserId = process.env.ROLE_MODEL_TARGET_USER_ID || process.env.API_TARGET_USER_ID || "";
const strict = String(process.env.STRICT || "0") === "1";

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}

function warn(msg) {
  console.warn(`WARN: ${msg}`);
}

function pass(msg) {
  console.log(`PASS: ${msg}`);
}

if (!token) {
  const msg = "Missing API token. Set ROLE_MODEL_API_TOKEN to execute live probes.";
  if (strict) fail(msg);
  warn(msg);
  console.log("Skip live probing (non-strict mode).");
  process.exit(0);
}

const http = axios.create({
  baseURL,
  timeout: 15000,
  headers: { Authorization: `Bearer ${token}` }
});

async function probeMePermissions() {
  const r = await http.get("/api/tenant/me/permissions");
  if (r.status !== 200 || r.data?.code !== "OK") throw new Error("/api/tenant/me/permissions not OK");
  const d = r.data?.data || {};
  if (!Array.isArray(d.permissions)) throw new Error("permissions field missing");
  pass("org permission endpoint is healthy");
}

async function probeCasePermissions() {
  if (!caseId) {
    warn("ROLE_MODEL_CASE_ID not set, skip case-context probe.");
    return;
  }
  const r = await http.get(`/api/tenant/me/permissions?caseId=${encodeURIComponent(caseId)}`);
  if (r.status !== 200 || r.data?.code !== "OK") throw new Error("case-context permission endpoint not OK");
  const d = r.data?.data || {};
  if (!Array.isArray(d.orgPermissions) || !Array.isArray(d.casePermissions) || !Array.isArray(d.permissions)) {
    throw new Error("case-context response missing org/case merged permissions");
  }
  pass("case-context merged permission endpoint is healthy");
}

async function probeUserCaseRoleSummary() {
  if (!userId) {
    warn("ROLE_MODEL_API_USER_ID not set, skip user case-role summary probe.");
    return;
  }
  const r = await http.get(`/api/tenant/users/${encodeURIComponent(userId)}/case-roles/summary`);
  if (r.status !== 200 || r.data?.code !== "OK") throw new Error("case-role summary endpoint not OK");
  const d = r.data?.data || {};
  if (!Array.isArray(d.roles) || typeof d.totalCases !== "number") {
    throw new Error("case-role summary schema invalid");
  }
  pass("user case-role summary endpoint is healthy");
}

async function probeMemberFallbackUpdate() {
  if (!caseId || !targetUserId) {
    warn("ROLE_MODEL_CASE_ID or ROLE_MODEL_TARGET_USER_ID not set, skip member fallback update probe.");
    return;
  }
  const payload = { userId: targetUserId, memberRole: "participant" };
  const r = await http.put(`/api/tenant/cases/${encodeURIComponent(caseId)}/members`, payload);
  if (r.status !== 200 || r.data?.code !== "OK") throw new Error("member fallback update failed");
  pass("member fallback update by userId is healthy");
}

(async () => {
  try {
    console.log(`Probing role-model APIs via ${baseURL}`);
    await probeMePermissions();
    await probeCasePermissions();
    await probeUserCaseRoleSummary();
    await probeMemberFallbackUpdate();
    console.log("role-model API probe completed.");
  } catch (err) {
    fail(err?.message || String(err));
  }
})();
