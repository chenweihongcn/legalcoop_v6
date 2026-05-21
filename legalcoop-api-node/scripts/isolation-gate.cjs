#!/usr/bin/env node
/**
 * 🔴 律谷项目 — 全局隔离门禁脚本 (isolation-gate.cjs)
 *
 * 接入: package.json prestart / systemd ExecStartPre / CI
 * 扫描: legalcoop-api-node/ 全部 *.mjs *.cjs *.js（含 scripts/）
 * 白名单: 本脚本自身 + p0-gate-check.cjs（含检测模式字符串，不扫描）
 * 任何一项命中即 exit(1)
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MIGRATIONS_DIR = path.join(ROOT, 'migrations');
let failures = 0;
let passes = 0;

function fail(check, msg) {
  console.error(`❌ [${check}] ${msg}`);
  failures++;
}
function pass(check, msg) {
  console.log(`✅ [${check}] ${msg}`);
  passes++;
}

// ═══════════════════════════════════════════════════════
// 白名单 & 文件收集
// ═══════════════════════════════════════════════════════
const GATE_WHITELIST = new Set([
  path.resolve(__dirname, 'isolation-gate.cjs'),
  path.resolve(__dirname, 'p0-gate-check.cjs'),
  path.resolve(__dirname, 'frontend-scope-gate.cjs'),
  path.resolve(__dirname, 'backend-scope-gate.cjs'),
  path.resolve(__dirname, 'transform-bypass.cjs'),
]);

function collectFiles(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', 'migrations', '.git', 'dist', 'target'].includes(e.name)) continue;
      collectFiles(full, files);
    } else if (/\.(mjs|cjs|js)$/.test(e.name)) {
      files.push(full);
    }
  }
  return files;
}

const allFiles = collectFiles(ROOT);
const scanFiles = allFiles.filter(f => !GATE_WHITELIST.has(path.resolve(f)));
console.log(`\n🔍 扫描 ${scanFiles.length} 个运行时文件（白名单排除 ${allFiles.length - scanFiles.length} 个门禁脚本）\n`);

// ═══════════════════════════════════════════════════════
// Check A: 结构级 tenant/platform bypass 约束
//
// 策略: 文件级白名单制
// - BYPASS_ALLOWED_FILES: 允许包含 bypass 的文件（绝对路径 basename）
// - 任何不在白名单的文件出现 bypass 关键字 → FAIL
// - 白名单文件内的 bypass 输出审计清单
// ═══════════════════════════════════════════════════════

// 只有这些文件允许包含 bypass
const BYPASS_ALLOWED_FILES = new Set([
  'vite-config-bundle.mjs',  // production bundle (platform handlers + auth)
]);

const BYPASS_KEYWORDS = [
  'platform_bypass',
  'withBypass',
  "current_setting('app.platform_bypass",
  'current_setting("app.platform_bypass',
];

let checkAFails = 0;
let allowedBypassAudit = [];

for (const fp of scanFiles) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(ROOT, fp);
  const basename = path.basename(fp);
  const isAllowed = BYPASS_ALLOWED_FILES.has(basename);

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const kw of BYPASS_KEYWORDS) {
      if (line.includes(kw)) {
        if (!isAllowed) {
          fail('A:struct-bypass', `${rel}:${i + 1} 非白名单文件包含 bypass 关键字 "${kw}"`);
          checkAFails++;
        } else {
          allowedBypassAudit.push({ file: rel, line: i + 1, keyword: kw });
        }
        break; // one keyword per line is enough
      }
    }
  }
}

if (checkAFails === 0) {
  pass('A:struct-bypass', `非白名单文件中无 bypass 关键字`);
}
if (allowedBypassAudit.length > 0) {
  pass('A:bypass-audit', `白名单文件中 ${allowedBypassAudit.length} 处 bypass（审计清单见下方）`);
}

// ═══════════════════════════════════════════════════════
// Check B: runtime-ddl-check
// ═══════════════════════════════════════════════════════
const DDL_PATTERNS = [
  { re: /CREATE\s+TABLE/gi, label: 'CREATE TABLE' },
  { re: /ALTER\s+TABLE/gi, label: 'ALTER TABLE' },
  { re: /ADD\s+COLUMN/gi, label: 'ADD COLUMN' },
  { re: /CREATE\s+INDEX/gi, label: 'CREATE INDEX' },
  { re: /CREATE\s+POLICY/gi, label: 'CREATE POLICY' },
  { re: /DROP\s+POLICY/gi, label: 'DROP POLICY' },
  { re: /ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi, label: 'ENABLE RLS' },
  { re: /FORCE\s+ROW\s+LEVEL\s+SECURITY/gi, label: 'FORCE RLS' },
];

let ddlHits = 0;
for (const fp of scanFiles) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(ROOT, fp);
  for (const dp of DDL_PATTERNS) {
    dp.re.lastIndex = 0;
    const m = content.match(dp.re);
    if (m) { fail('B:runtime-ddl', `${rel} ${m.length}x ${dp.label}`); ddlHits += m.length; }
  }
}
if (ddlHits === 0) pass('B:runtime-ddl', '运行时文件中无 DDL');

// ═══════════════════════════════════════════════════════
// Check C: jwt-safety-check
// ═══════════════════════════════════════════════════════
const JWT_FORBIDDEN = [
  { re: /mock-signature/g, label: 'mock-signature' },
  { re: /mock-refresh/g, label: 'mock-refresh' },
  { re: /JWT_SECRET\s*\|\|\s*["'][^"']+["']/g, label: 'JWT_SECRET 默认值兜底' },
  { re: /\|\|\s*["']legalcoop-dev-secret/g, label: 'legalcoop-dev-secret' },
  { re: /\|\|\s*["']dev-secret/g, label: 'dev-secret' },
  { re: /\|\|\s*["']replace_me/g, label: 'replace_me' },
  { re: /\|\|\s*["']change-in-production/g, label: 'change-in-production' },
];

let jwtHits = 0;
for (const fp of scanFiles) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(ROOT, fp);
  for (const p of JWT_FORBIDDEN) {
    p.re.lastIndex = 0;
    if (p.re.test(content)) { fail('C:jwt-safety', `${rel}: ${p.label}`); jwtHits++; }
  }
}
if (jwtHits === 0) pass('C:jwt-safety', 'mock签名/默认密钥/占位密钥 = 0');

// ═══════════════════════════════════════════════════════
// Check D: session-level-bypass-check
// ═══════════════════════════════════════════════════════
const allBypassRe = /SET\s+(?:LOCAL\s+)?app\.platform_bypass/gi;
const localBypassRe = /SET\s+LOCAL\s+app\.platform_bypass/gi;
let totalBypass = 0, totalLocal = 0;

for (const fp of scanFiles) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(ROOT, fp);
  const ac = (content.match(allBypassRe) || []).length;
  const lc = (content.match(localBypassRe) || []).length;
  totalBypass += ac; totalLocal += lc;
  if (ac - lc > 0) fail('D:session-bypass', `${rel}: ${ac - lc} 处会话级 SET (必须 SET LOCAL)`);
}
if (totalLocal > 0 && totalBypass === totalLocal) pass('D:session-bypass', `所有 ${totalLocal} 处均为 SET LOCAL`);
else if (totalBypass === 0) pass('D:session-bypass', '无 bypass 调用');

// ═══════════════════════════════════════════════════════
// Check E: forbidden-files-check
// ═══════════════════════════════════════════════════════
const FORBIDDEN_FILES = [
  'ensure-schema.sql', 'fix-schema.sql', 'fix-missing-columns.sql',
  'vite-config-patched.mjs', 'check-users.sql', 'test_rls.sql',
];
let fh = 0;
for (const f of FORBIDDEN_FILES) { if (fs.existsSync(path.join(ROOT, f))) { fail('E:forbidden', `禁止文件仍存在: ${f}`); fh++; } }
if (fh === 0) pass('E:forbidden', `${FORBIDDEN_FILES.length} 个禁止文件均不存在`);

// ═══════════════════════════════════════════════════════
// Check F: unverified-payload-check
// ═══════════════════════════════════════════════════════
const payloadDecodeRe = /JSON\.parse\(Buffer\.from\(parts\[\d+\],\s*["']base64url["']\)/g;
for (const fp of scanFiles) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(ROOT, fp);
  const m = content.match(payloadDecodeRe) || [];
  if (m.length > 1) { fail('F:unverified-jwt', `${rel}: ${m.length} 处 payload 直读（仅 verifyJwt 内允许 1 处）`); }
  else if (m.length === 1) {
    const idx = content.indexOf(m[0]);
    if (!content.substring(Math.max(0, idx - 500), idx).includes('function verifyJwt'))
      fail('F:unverified-jwt', `${rel}: payload 直读不在 verifyJwt 内`);
    else pass('F:unverified-jwt', `${rel}: payload 直读仅在 verifyJwt 内`);
  }
}

// ═══════════════════════════════════════════════════════
// Check G: jwt-fail-fast-check
// ═══════════════════════════════════════════════════════
const bp = path.join(ROOT, 'vite-config-bundle.mjs');
if (fs.existsSync(bp)) {
  const bc = fs.readFileSync(bp, 'utf-8');
  if (bc.includes('process.exit(1)') && bc.includes('JWT_SECRET')) pass('G:jwt-failfast', '含 JWT_SECRET fail-fast');
  else fail('G:jwt-failfast', '缺少 JWT_SECRET fail-fast');
}

// ═══════════════════════════════════════════════════════
// Check H: migration-rls-check (6-point per-table)
//
// 对每个 CREATE TABLE tenant_app.xxx，检查（跨全部 migration）：
//   H1. tenant_id 字段存在
//   H2. tenant_id NOT NULL
//   H3. ENABLE ROW LEVEL SECURITY
//   H4. FORCE ROW LEVEL SECURITY
//   H5. USING policy (per table)
//   H6. WITH CHECK policy (per table)
// ═══════════════════════════════════════════════════════
if (fs.existsSync(MIGRATIONS_DIR)) {
  const migFiles = fs.readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith('.sql'));
  const allMig = migFiles.map(f => fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf-8')).join('\n');

  for (const mf of migFiles) {
    const mc = fs.readFileSync(path.join(MIGRATIONS_DIR, mf), 'utf-8');
    // Find explicit CREATE TABLE tenant_app.xxx statements
    const ctRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?tenant_app\.(\w+)\s*\(([^;]*)\)/gis;
    let match;
    while ((match = ctRe.exec(mc)) !== null) {
      const tbl = match[1];
      const body = match[2];

      const checks = [];

      // H1: tenant_id field exists in CREATE TABLE body
      const hasTenantIdField = /\btenant_id\b/i.test(body);
      if (!hasTenantIdField) checks.push('tenant_id 字段');

      // H2: tenant_id NOT NULL (in CREATE body or via ALTER)
      const notNullInBody = /tenant_id\s+\w+[^,]*\bNOT\s+NULL\b/i.test(body)
        || /tenant_id\s+\w+[^,]*\bPRIMARY\s+KEY\b/i.test(body)
        || /tenant_id\s+\w+[^,]*\bREFERENCES\b/i.test(body);
      const notNullViaAlter = new RegExp(
        `ALTER\\s+TABLE\\s+tenant_app\\.${tbl}\\s+ALTER\\s+COLUMN\\s+tenant_id\\s+SET\\s+NOT\\s+NULL`, 'i'
      ).test(allMig);
      if (!notNullInBody && !notNullViaAlter) checks.push('tenant_id NOT NULL');

      // H3: ENABLE ROW LEVEL SECURITY (explicit or via dynamic DO block)
      const explicitEnable = new RegExp(
        `ALTER\\s+TABLE\\s+tenant_app\\.${tbl}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i'
      ).test(allMig);
      // V001 uses dynamic DO block: EXECUTE 'ALTER TABLE tenant_app.' || tbl.table_name || ' ENABLE ROW LEVEL SECURITY'
      const dynamicEnable = /EXECUTE.*ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(allMig);
      if (!explicitEnable && !dynamicEnable) checks.push('ENABLE RLS');

      // H4: FORCE ROW LEVEL SECURITY
      const explicitForce = new RegExp(
        `ALTER\\s+TABLE\\s+tenant_app\\.${tbl}\\s+FORCE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i'
      ).test(allMig);
      const dynamicForce = /EXECUTE.*FORCE\s+ROW\s+LEVEL\s+SECURITY/i.test(allMig);
      if (!explicitForce && !dynamicForce) checks.push('FORCE RLS');

      // H5: USING policy for this table
      const explicitUsing = new RegExp(
        `CREATE\\s+POLICY\\s+\\w+\\s+ON\\s+tenant_app\\.${tbl}[^;]*USING\\s*\\(`, 'i'
      ).test(allMig);
      const dynamicUsing = /EXECUTE.*CREATE\s+POLICY.*USING\s*\(/i.test(allMig);
      if (!explicitUsing && !dynamicUsing) checks.push('USING policy');

      // H6: WITH CHECK policy for this table
      const explicitWithCheck = new RegExp(
        `CREATE\\s+POLICY\\s+\\w+\\s+ON\\s+tenant_app\\.${tbl}[^;]*WITH\\s+CHECK\\s*\\(`, 'i'
      ).test(allMig);
      const dynamicWithCheck = /EXECUTE.*CREATE\s+POLICY.*WITH\s+CHECK\s*\(/i.test(allMig);
      if (!explicitWithCheck && !dynamicWithCheck) checks.push('WITH CHECK policy');

      if (checks.length > 0) {
        fail('H:migration-rls', `${mf}: tenant_app.${tbl} 缺少 ${checks.join(', ')}`);
      } else {
        pass('H:migration-rls', `tenant_app.${tbl} ✓ tenant_id + NOT NULL + ENABLE + FORCE + USING + WITH CHECK`);
      }
    }
  }
}

// ═══════════════════════════════════════════════════════
// Check I: withPlatformBypass helper 存在性 & 结构检查
// ═══════════════════════════════════════════════════════
if (fs.existsSync(bp)) {
  const bc = fs.readFileSync(bp, 'utf-8');
  const hasHelper = bc.includes('async function withPlatformBypass') || bc.includes('function withPlatformBypass');
  if (!hasHelper) {
    fail('I:helper-exists', 'vite-config-bundle.mjs 缺少 withPlatformBypass helper');
  } else {
    // Extract the helper function body (search for BEGIN + SET LOCAL + COMMIT + ROLLBACK)
    const helperIdx = bc.indexOf('withPlatformBypass');
    const helperBlock = bc.substring(helperIdx, helperIdx + 600);
    const hasBegin = /BEGIN/i.test(helperBlock);
    const hasSetLocal = /SET LOCAL app\.platform_bypass/i.test(helperBlock);
    const hasCommit = /COMMIT/i.test(helperBlock);
    const hasRollback = /ROLLBACK/i.test(helperBlock);
    const hasRelease = /\.release\(\)/.test(helperBlock);

    if (hasBegin && hasSetLocal && hasCommit && hasRollback && hasRelease) {
      pass('I:helper-exists', 'withPlatformBypass helper 存在且包含完整事务生命周期 (BEGIN/SET LOCAL/COMMIT/ROLLBACK/release)');
    } else {
      const missing = [];
      if (!hasBegin) missing.push('BEGIN');
      if (!hasSetLocal) missing.push('SET LOCAL');
      if (!hasCommit) missing.push('COMMIT');
      if (!hasRollback) missing.push('ROLLBACK');
      if (!hasRelease) missing.push('release()');
      fail('I:helper-exists', `withPlatformBypass helper 缺少: ${missing.join(', ')}`);
    }
  }

  // Check J: SET LOCAL only inside withPlatformBypass (line-range check)
  const bcLines = bc.split(/\r?\n/);
  let helperStartLine = -1, helperEndLine = -1;
  for (let i = 0; i < bcLines.length; i++) {
    if (bcLines[i].includes('withPlatformBypass')) {
      if (helperStartLine === -1) helperStartLine = i;
    }
  }
  // Find function end by brace counting from helper start
  if (helperStartLine >= 0) {
    let braces = 0;
    let started = false;
    for (let i = helperStartLine; i < bcLines.length; i++) {
      for (const ch of bcLines[i]) {
        if (ch === '{') { braces++; started = true; }
        if (ch === '}') braces--;
      }
      if (started && braces === 0) { helperEndLine = i; break; }
    }
  }

  const setLocalRe = /SET\s+LOCAL\s+app\.platform_bypass/i;
  let outsideCount = 0;
  for (let i = 0; i < bcLines.length; i++) {
    if (setLocalRe.test(bcLines[i])) {
      const trimmed = bcLines[i].trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
      if (helperStartLine >= 0 && helperEndLine >= 0 && i >= helperStartLine && i <= helperEndLine) continue;
      fail('J:setlocal-only-helper', `vite-config-bundle.mjs:${i + 1} SET LOCAL 出现在 withPlatformBypass 函数范围外`);
      outsideCount++;
    }
  }
  if (outsideCount === 0) {
    pass('J:setlocal-only-helper', 'SET LOCAL 仅出现在 withPlatformBypass helper 内部');
  }

  // Check K: tenant handler must not call withPlatformBypass
  // Hard constraint: /api/tenant/* 路径附近不允许出现 withPlatformBypass 调用。
  const bcLinesK = bc.split(/\r?\n/);
  let kViolations = 0;
  for (let i = 0; i < bcLinesK.length; i++) {
    if (!/\/api\/tenant\//i.test(bcLinesK[i])) continue;
    const from = Math.max(0, i - 80);
    const to = Math.min(bcLinesK.length - 1, i + 80);
    for (let j = from; j <= to; j++) {
      const line = bcLinesK[j];
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) continue;
      if (/withPlatformBypass\s*\(/.test(line)) {
        fail('K:tenant-no-bypass', `vite-config-bundle.mjs:${j + 1} /api/tenant 路由附近存在 withPlatformBypass 调用`);
        kViolations++;
      }
    }
  }
  if (kViolations === 0) {
    pass('K:tenant-no-bypass', '/api/tenant 路由附近未发现 withPlatformBypass 调用');
  }
}

// ═══════════════════════════════════════════════════════
// Bypass Audit Log
// ═══════════════════════════════════════════════════════
if (allowedBypassAudit.length > 0) {
  console.log(`\n📋 白名单文件 bypass 审计清单 (${allowedBypassAudit.length} 处):`);
  const sample = allowedBypassAudit.slice(0, 10);
  for (const e of sample) console.log(`  🟢 ${e.file}:${e.line} — ${e.keyword}`);
  if (allowedBypassAudit.length > 10) console.log(`  ... 及其余 ${allowedBypassAudit.length - 10} 处`);
}

// ═══════════════════════════════════════════════════════
// Summary
// ═══════════════════════════════════════════════════════
console.log('\n' + '═'.repeat(60));
console.log(`扫描文件: ${scanFiles.length} | 通过: ${passes} | 失败: ${failures}`);
if (failures > 0) {
  console.error(`\n🔴 门禁未通过：${failures} 项阻断。禁止启动/部署。\n`);
  process.exit(1);
} else {
  console.log(`\n✅ 全部门禁通过（${passes} 项）。\n`);
  process.exit(0);
}
