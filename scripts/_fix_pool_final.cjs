/**
 * Final cleanup script: fix all hardcoded DB config and per-request Pools
 * in vite-config-bundle.mjs
 */
const fs = require('fs');
const path = require('path');

const bundlePath = path.join(__dirname, '..', 'legalcoop-api-node', 'vite-config-bundle.mjs');
let src = fs.readFileSync(bundlePath, 'utf8');
const origLen = src.length;

// ─── 1. Fix global dbPool definition (env vars) ───
const oldDbPool = `var dbPool = new PgPool({
  host: "localhost",
  port: 5432,
  database: "legalcoop",
  user: "legalcoop",
  password: "legalcoop"
});`;
const newDbPool = `var dbPool = new PgPool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "legalcoop",
  user: process.env.DB_USER || "legalcoop",
  password: process.env.DB_PASSWORD || "legalcoop"
});`;

if (src.includes(oldDbPool)) {
  src = src.replace(oldDbPool, newDbPool);
  console.log('[OK] dbPool → env vars');
} else {
  console.log('[SKIP] dbPool already fixed or not found');
}

// ─── 2. Fix global pool definition (env vars) ───
const oldPool = `var pool = new Pool({
  host: "localhost",
  port: 5432,
  database: "legalcoop",
  user: "legalcoop",
  password: "legalcoop"
});`;
const newPool = `var pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "legalcoop",
  user: process.env.DB_USER || "legalcoop",
  password: process.env.DB_PASSWORD || "legalcoop"
});`;

if (src.includes(oldPool)) {
  src = src.replace(oldPool, newPool);
  console.log('[OK] pool → env vars');
} else {
  console.log('[SKIP] pool already fixed or not found');
}

// ─── 3. Eliminate all per-request Pool blocks (pattern with `c`) ───
// Pattern: const pg3 = await import("pg");
//          const p = new pg3.default.Pool({...});
//          const c = await p.connect();
// → const c = await dbPool.connect();
const perReqPatternC = /        const pg3 = await import\("pg"\);\n        const p = new pg3\.default\.Pool\(\{ host: "localhost", port: 5432, database: "legalcoop", user: "legalcoop", password: "legalcoop" \}\);\n        const c = await p\.connect\(\);/g;
let countC = (src.match(perReqPatternC) || []).length;
src = src.replace(perReqPatternC, '        const c = await dbPool.connect();');
console.log(`[OK] Replaced ${countC} per-request Pool blocks (var c)`);

// ─── 4. Eliminate all per-request Pool blocks (pattern with `cc`) ───
const perReqPatternCC = /        const pg3 = await import\("pg"\);\n        const p = new pg3\.default\.Pool\(\{ host: "localhost", port: 5432, database: "legalcoop", user: "legalcoop", password: "legalcoop" \}\);\n        const cc = await p\.connect\(\);/g;
let countCC = (src.match(perReqPatternCC) || []).length;
src = src.replace(perReqPatternCC, '        const cc = await dbPool.connect();');
console.log(`[OK] Replaced ${countCC} per-request Pool blocks (var cc)`);

// ─── 5. Remove all p.end() calls (both 8-space and 10-space indented) ───
const pEndPattern = /\n[ ]+p\.end\(\);/g;
let countPEnd = (src.match(pEndPattern) || []).length;
src = src.replace(pEndPattern, '');
console.log(`[OK] Removed ${countPEnd} p.end() calls`);

// ─── 6. Fix hardcoded 'admin' in per-request handler write ops ───
// milestones handler: operator_id, 'admin'
src = src.replace(
  `VALUES ($1, $2, $3, 'MILESTONE', $4, $5, 'MILESTONE', $6, 'admin', NOW())`,
  `VALUES ($1, $2, $3, 'MILESTONE', $4, $5, 'MILESTONE', $6, $7, NOW())`
);
// Need to also fix the corresponding parameter array
src = src.replace(
  `[genId("TL"), tenantId, caseId, body.title || "\u91CC\u7A0B\u7891", body.content || "", milestoneId]`,
  `[genId("TL"), tenantId, caseId, body.title || "\u91CC\u7A0B\u7891", body.content || "", milestoneId, extractActor(req)]`
);
console.log('[OK] milestones: operator_id → extractActor(req)');

// playbooks POST: created_by = "admin"
src = src.replace(
  `body.avgRecoveryRate || 0, body.avgDurationDays || 0, body.status || "PUBLISHED", "admin"]`,
  `body.avgRecoveryRate || 0, body.avgDurationDays || 0, body.status || "PUBLISHED", extractActor(req)]`
);
console.log('[OK] playbooks POST: created_by → extractActor(req)');

// fund-transactions POST: created_by = "admin"
src = src.replace(
  `body.referenceNo || null, body.note || null, "admin"]`,
  `body.referenceNo || null, body.note || null, extractActor(req)]`
);
console.log('[OK] fund-transactions POST: created_by → extractActor(req)');

// fund-allocations POST: created_by = "admin"  
src = src.replace(
  `body.receiverName || "", body.note || null, "PENDING", "admin"]`,
  `body.receiverName || "", body.note || null, "PENDING", extractActor(req)]`
);
console.log('[OK] fund-allocations POST: created_by → extractActor(req)');

// tasks POST: created_by = "admin"
src = src.replace(
  `body.note || null, body.source || "manual", "admin"]`,
  `body.note || null, body.source || "manual", extractActor(req)]`
);
console.log('[OK] tasks POST: created_by → extractActor(req)');

// alerts PATCH: dismissed_by='admin'
src = src.replace(
  `UPDATE tenant_app.case_alerts SET status='DISMISSED', dismissed_by='admin', dismissed_at=NOW() WHERE id=$1`,
  `UPDATE tenant_app.case_alerts SET status='DISMISSED', dismissed_by=$2, dismissed_at=NOW() WHERE id=$1`
);
src = src.replace(
  /await cc\.query\(`UPDATE tenant_app\.case_alerts SET status='DISMISSED', dismissed_by=\$2, dismissed_at=NOW\(\) WHERE id=\$1`, \[alertId\]\)/,
  `await cc.query(\`UPDATE tenant_app.case_alerts SET status='DISMISSED', dismissed_by=$2, dismissed_at=NOW() WHERE id=$1\`, [alertId, extractActor(req)])`
);
console.log('[OK] alerts PATCH: dismissed_by → extractActor(req)');

// collaboration-notes in-memory: createdBy: "admin"
// Line 1093 area
src = src.replace(
  `noteType: body.noteType || "INTERNAL",\n          content: body.content || "",\n          nextAction: body.nextAction || null,\n          nextActionDueAt: body.nextActionDueAt || null,\n          createdBy: "admin",`,
  `noteType: body.noteType || "INTERNAL",\n          content: body.content || "",\n          nextAction: body.nextAction || null,\n          nextActionDueAt: body.nextActionDueAt || null,\n          createdBy: extractActor(req),`
);
console.log('[OK] collaboration-notes: createdBy → extractActor(req)');

// court-contacts in-memory: createdBy: "admin"
// Line 1114 area
src = src.replace(
  `contactedAt: body.contactedAt || now(),\n          createdBy: "admin",`,
  `contactedAt: body.contactedAt || now(),\n          createdBy: extractActor(req),`
);
console.log('[OK] court-contacts: createdBy → extractActor(req)');

// ─── 7. Final validation ───
const remainingPoolNew = (src.match(/new pg3\.default\.Pool\(/g) || []).length;
const remainingPwdLc = (src.match(/password: "legalcoop"/g) || []).length;
const remainingPEnd = (src.match(/p\.end\(\)/g) || []).length;

console.log('\n=== FINAL SCAN ===');
console.log(`new pg3.default.Pool(: ${remainingPoolNew} (expect 0)`);
console.log(`password: "legalcoop": ${remainingPwdLc} (expect 0)`);
console.log(`p.end(): ${remainingPEnd} (expect 0)`);

// Check remaining hardcoded "admin" in SQL/write contexts
const adminMatches = [];
src.split('\n').forEach((line, i) => {
  if (/"admin"/.test(line) || /'admin'/.test(line)) {
    adminMatches.push(`  Line ${i+1}: ${line.trim().substring(0, 120)}`);
  }
});
console.log(`Remaining "admin"/"'admin'" occurrences: ${adminMatches.length}`);
adminMatches.forEach(m => console.log(m));

if (remainingPoolNew === 0 && remainingPwdLc === 0 && remainingPEnd === 0) {
  fs.writeFileSync(bundlePath, src, 'utf8');
  console.log(`\n[SAVED] ${bundlePath} (${origLen} → ${src.length} bytes)`);
} else {
  console.log('\n[ABORT] Issues remain, NOT saved. Review above.');
}
