#!/usr/bin/env node
/**
 * 🔴 P0 安全门禁脚本 — prestart / CI 阶段必须通过
 *
 * 扫描运行时代码中是否仍存在以下禁止项：
 *  1. DDL 关键字（CREATE TABLE / ALTER TABLE / ADD COLUMN）在 Node 运行时文件中
 *  2. mock-signature 残留
 *  3. 默认 JWT_SECRET（|| "xxx" 兜底模式）
 *  4. Buffer.from(parts[1], 'base64url') 后直接信任 payload（无验签 extractTenantId）
 *  5. ensure-schema / fix-schema / fix-missing-columns 文件存在
 *
 * 任何一项命中，退出码 1（阻断）
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
let failures = 0;

function fail(msg) {
  console.error(`❌ BLOCKED: ${msg}`);
  failures++;
}

function pass(msg) {
  console.log(`✅ ${msg}`);
}

// ── Check 1: Forbidden DDL files must not exist ──
const forbiddenFiles = [
  'ensure-schema.sql',
  'fix-schema.sql',
  'fix-missing-columns.sql',
  'vite-config-patched.mjs',
];
for (const f of forbiddenFiles) {
  const fp = path.join(ROOT, f);
  if (fs.existsSync(fp)) {
    fail(`禁止文件仍然存在: ${f}`);
  } else {
    pass(`${f} 已删除`);
  }
}

// ── Check 2: Scan runtime files for forbidden patterns ──
const runtimeFiles = [
  'vite-config-bundle.mjs',
  'server.mjs',
];

const patterns = [
  { re: /mock-signature/g, label: 'mock-signature 签名残留' },
  { re: /mock-refresh/g, label: 'mock-refresh 签名残留' },
  { re: /JWT_SECRET\s*\|\|\s*["'][^"']+["']/g, label: '默认 JWT_SECRET 兜底' },
  { re: /\|\|\s*["']legalcoop-dev-secret/g, label: 'dev-secret 兜底' },
];

for (const rf of runtimeFiles) {
  const fp = path.join(ROOT, rf);
  if (!fs.existsSync(fp)) {
    pass(`${rf} 不存在或已处理`);
    continue;
  }
  const content = fs.readFileSync(fp, 'utf-8');
  for (const p of patterns) {
    if (p.re.test(content)) {
      fail(`${rf} 中发现 ${p.label}`);
    }
    p.re.lastIndex = 0; // reset regex
  }
}

// ── Check 3: Verify JWT_SECRET fail-fast exists in bundle ──
const bundlePath = path.join(ROOT, 'vite-config-bundle.mjs');
if (fs.existsSync(bundlePath)) {
  const bundleContent = fs.readFileSync(bundlePath, 'utf-8');
  if (bundleContent.includes('process.exit(1)') && bundleContent.includes('JWT_SECRET')) {
    pass('vite-config-bundle.mjs 包含 JWT_SECRET fail-fast');
  } else {
    fail('vite-config-bundle.mjs 缺少 JWT_SECRET fail-fast');
  }
}

// ── Check 4: No DDL keywords in Node runtime files ──
const ddlPatterns = [
  /CREATE\s+TABLE/gi,
  /ALTER\s+TABLE/gi,
  /ADD\s+COLUMN/gi,
  /CREATE\s+INDEX/gi,
  /CREATE\s+POLICY/gi,
  /DROP\s+POLICY/gi,
  /ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi,
];

for (const rf of runtimeFiles) {
  const fp = path.join(ROOT, rf);
  if (!fs.existsSync(fp)) continue;
  const content = fs.readFileSync(fp, 'utf-8');
  for (const dp of ddlPatterns) {
    dp.lastIndex = 0;
    if (dp.test(content)) {
      fail(`${rf} 中发现运行时 DDL: ${dp.source}`);
    }
  }
}

// ── Check 5: No unverified JWT payload decode outside verifyJwt ──
const unverifiedDecodeRe = /JSON\.parse\(Buffer\.from\(parts\[\d+\],\s*["']base64url["']\)/g;
for (const rf of runtimeFiles) {
  const fp = path.join(ROOT, rf);
  if (!fs.existsSync(fp)) continue;
  const content = fs.readFileSync(fp, 'utf-8');
  const matches = content.match(unverifiedDecodeRe) || [];
  // Only 1 occurrence is allowed: inside the verifyJwt function definition
  if (matches.length > 1) {
    fail(`${rf} 中发现 ${matches.length} 处 JWT payload 直读（仅 verifyJwt 内部允许 1 处）`);
  } else if (matches.length === 1) {
    // Verify the single match is inside verifyJwt
    const idx = content.indexOf(matches[0]);
    const before = content.substring(Math.max(0, idx - 500), idx);
    if (!before.includes('function verifyJwt')) {
      fail(`${rf} 中 JWT payload 直读不在 verifyJwt 函数内`);
    } else {
      pass(`${rf} JWT payload 直读仅在 verifyJwt 函数内（安全）`);
    }
  } else {
    pass(`${rf} 无 JWT payload 直读`);
  }
}

// ── Check 6: No session-level SET app.platform_bypass (must use SET LOCAL) ──
const sessionBypassRe = /SET\s+app\.platform_bypass/g;
const localBypassRe = /SET\s+LOCAL\s+app\.platform_bypass/g;
for (const rf of runtimeFiles) {
  const fp = path.join(ROOT, rf);
  if (!fs.existsSync(fp)) continue;
  const content = fs.readFileSync(fp, 'utf-8');
  const allMatches = (content.match(sessionBypassRe) || []).length;
  const localMatches = (content.match(localBypassRe) || []).length;
  const sessionOnly = allMatches - localMatches;
  if (sessionOnly > 0) {
    fail(`${rf} 中发现 ${sessionOnly} 处会话级 SET app.platform_bypass（必须改为 SET LOCAL）`);
  } else if (localMatches > 0) {
    pass(`${rf} 所有 ${localMatches} 处 bypass 均为 SET LOCAL（事务级，安全）`);
  }
}

// ── Summary ──
console.log('\n' + '='.repeat(50));
if (failures > 0) {
  console.error(`\n🔴 P0 门禁未通过：${failures} 项阻断。禁止启动/部署。\n`);
  process.exit(1);
} else {
  console.log('\n✅ P0 门禁全部通过。\n');
  process.exit(0);
}
