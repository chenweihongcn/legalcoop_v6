#!/usr/bin/env node
/**
 * 🔴 律谷项目 — 后端 tenant/platform 视角边界门禁
 *
 * 检查:
 *   B1. tenant handler/service/repo 中禁止 bypass 关键字
 *   B2. tenant 文件禁止 import platform-bypass helper
 *   B3. 平台 bypass 调用必须为 SET LOCAL（事务级）
 *   B4. 平台 bypass 使用审计清单输出
 *
 * 接入: package.json scripts / CI pipeline / prestart
 * 失败: exit(1)
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const JAVA_ROOT = path.resolve(__dirname, '..', '..', 'legalcoop-server');
const BUNDLE = path.join(ROOT, 'vite-config-bundle.mjs');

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
// B1: Node.js bundle 中 tenant handler 禁止 bypass
// ═══════════════════════════════════════════════════════
// 在 vite-config-bundle.mjs 中，检查 /api/tenant/ 路由匹配块
// 不得包含 platform_bypass

if (fs.existsSync(BUNDLE)) {
  const content = fs.readFileSync(BUNDLE, 'utf-8');
  const lines = content.split(/\r?\n/);

  let inTenantHandler = false;
  let braceDepth = 0;
  let tenantHandlerStart = 0;
  let b1Fails = 0;
  const bypassInTenant = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Detect tenant handler entry
    if (/\/api\/tenant\//.test(line) && /url\.match|method\s*===/.test(line)) {
      inTenantHandler = true;
      braceDepth = 0;
      tenantHandlerStart = i + 1;
    }

    // Track brace depth within handler
    if (inTenantHandler) {
      for (const ch of line) {
        if (ch === '{') braceDepth++;
        if (ch === '}') braceDepth--;
      }

      // Check for bypass in tenant context
      if (line.includes('platform_bypass')) {
        bypassInTenant.push({ line: i + 1, text: line.trim() });
        b1Fails++;
      }

      // Exit handler when braces balance
      if (braceDepth <= 0 && i > tenantHandlerStart) {
        inTenantHandler = false;
      }
    }
  }

  if (b1Fails > 0) {
    for (const hit of bypassInTenant) {
      fail('B1:tenant-no-bypass', `vite-config-bundle.mjs:${hit.line} tenant handler 包含 bypass: "${hit.text.substring(0, 80)}"`);
    }
  } else {
    pass('B1:tenant-no-bypass', 'tenant handler 中无 platform_bypass');
  }

  // ═══════════════════════════════════════════════
  // B3: 所有 bypass 必须是 SET LOCAL
  // ═══════════════════════════════════════════════
  const allBypassRe = /SET\s+(?:LOCAL\s+)?app\.platform_bypass/gi;
  const localBypassRe = /SET\s+LOCAL\s+app\.platform_bypass/gi;
  const allMatches = content.match(allBypassRe) || [];
  const localMatches = content.match(localBypassRe) || [];

  if (allMatches.length > localMatches.length) {
    fail('B3:local-bypass-only', `${allMatches.length - localMatches.length} 处会话级 bypass（必须全部使用 SET LOCAL）`);
  } else if (allMatches.length > 0) {
    pass('B3:local-bypass-only', `所有 ${localMatches.length} 处 bypass 均为 SET LOCAL`);
  } else {
    pass('B3:local-bypass-only', '无 bypass 调用');
  }

  // ═══════════════════════════════════════════════
  // B4: 平台 bypass 审计清单
  // ═══════════════════════════════════════════════
  const auditEntries = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes('platform_bypass')) {
      // Look backwards for route pattern
      let routePattern = '';
      for (let j = Math.max(0, i - 15); j <= i; j++) {
        const m = lines[j].match(/\/api\/(platform|tenant|auth|public)\/[^'")\s]*/);
        if (m) { routePattern = m[0]; break; }
      }
      auditEntries.push({
        line: i + 1,
        route: routePattern || '(unknown)',
        text: lines[i].trim().substring(0, 100),
      });
    }
  }

  if (auditEntries.length > 0) {
    console.log(`\n📋 Platform bypass 审计清单 (${auditEntries.length} 处):`);
    for (const e of auditEntries) {
      console.log(`   L${e.line} [${e.route}] ${e.text}`);
    }
    pass('B4:bypass-audit', `输出 ${auditEntries.length} 处 bypass 审计清单`);
  }
} else {
  console.log('⚠️  vite-config-bundle.mjs 不存在，跳过 Node.js 后端检查');
}

// ═══════════════════════════════════════════════════════
// B2: Java tenant 文件禁止 bypass 关键字
// ═══════════════════════════════════════════════════════
const JAVA_TENANT_DIR = path.join(JAVA_ROOT, 'legalcoop-tenant-api', 'src');
const BYPASS_JAVA_KEYWORDS = [
  'platform_bypass',
  'platformBypass',
  'PLATFORM_BYPASS',
  'bypassTenantIsolation',
  'SET LOCAL app.platform_bypass',
];

// Whitelist: tenant files that legitimately contain bypass for cross-cutting concerns
// These must be audited periodically and should be moved to platform module eventually
const JAVA_BYPASS_WHITELIST = new Set([
  'AuditService.java', // logPlatform() called from platform controllers, planned for extraction
]);

function collectJavaFiles(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['target', 'test', '.git', 'node_modules'].includes(e.name)) continue;
      collectJavaFiles(full, files);
    } else if (e.name.endsWith('.java')) {
      files.push(full);
    }
  }
  return files;
}

const javaFiles = collectJavaFiles(JAVA_TENANT_DIR);
let b2Fails = 0;

for (const fp of javaFiles) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(JAVA_ROOT, fp);
  const basename = path.basename(fp);
  if (JAVA_BYPASS_WHITELIST.has(basename)) {
    console.log(`⚠️  [B2:whitelist] ${rel} 在白名单中（需定期审计）`);
    continue;
  }
  for (const kw of BYPASS_JAVA_KEYWORDS) {
    if (content.includes(kw)) {
      fail('B2:java-tenant-no-bypass', `${rel} 包含 bypass 关键字: "${kw}"`);
      b2Fails++;
    }
  }
}

if (javaFiles.length > 0 && b2Fails === 0) {
  pass('B2:java-tenant-no-bypass', `${javaFiles.length} 个 Java tenant 文件无 bypass 关键字`);
} else if (javaFiles.length === 0) {
  console.log('⚠️  Java tenant 文件不存在，跳过 B2 检查');
}

// ═══════════════════════════════════════════════════════
// B5: 全目录扫描 session-level bypass（不限 bundle）
// ═══════════════════════════════════════════════════════
const SESSION_SET_RE = /SET\s+app\.platform_bypass/gi;
const LOCAL_SET_RE = /SET\s+LOCAL\s+app\.platform_bypass/gi;
const SCAN_EXTS = ['.mjs', '.cjs', '.js'];
const GATE_SCRIPTS = new Set(['backend-scope-gate.cjs', 'isolation-gate.cjs', 'frontend-scope-gate.cjs', 'p0-gate-check.cjs', 'transform-bypass.cjs']);

function walkDir(dir, exts, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', '.git', 'target'].includes(e.name)) continue;
      walkDir(full, exts, result);
    } else if (exts.some(ext => e.name.endsWith(ext))) {
      result.push(full);
    }
  }
  return result;
}

const allNodeFiles = walkDir(ROOT, SCAN_EXTS);
let b5SessionHits = 0;
const bypassAuditFull = [];

for (const fp of allNodeFiles) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(ROOT, fp);
  const basename = path.basename(fp);
  const lines = content.split(/\r?\n/);

  if (GATE_SCRIPTS.has(basename)) continue; // gate scripts contain detection strings

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const allHits = line.match(SESSION_SET_RE) || [];
    const localHits = line.match(LOCAL_SET_RE) || [];
    const sessionOnly = allHits.length - localHits.length;

    if (sessionOnly > 0) {
      // Skip comment lines
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
      fail('B5:no-session-bypass', `${rel}:${i + 1} 发现会话级 SET app.platform_bypass（必须 SET LOCAL）`);
      b5SessionHits++;
    }

    if (localHits.length > 0) {
      bypassAuditFull.push({
        file: rel,
        line: i + 1,
        type: 'SET LOCAL',
        text: line.trim().substring(0, 100),
      });
    }
  }
}

if (b5SessionHits === 0) {
  pass('B5:no-session-bypass', `全目录 ${allNodeFiles.length} 个文件扫描通过：0 处会话级 bypass`);
}

// ═══════════════════════════════════════════════════════
// B6: SET LOCAL 只允许出现在 withPlatformBypass helper 中
// ═══════════════════════════════════════════════════════
const HELPER_ALLOWLIST = new Set(['vite-config-bundle.mjs']);
let b6Fails = 0;

for (const entry of bypassAuditFull) {
  const basename = path.basename(entry.file);
  if (!HELPER_ALLOWLIST.has(basename)) {
    fail('B6:bypass-only-in-helper', `${entry.file}:${entry.line} SET LOCAL 出现在非 allowlist 文件中`);
    b6Fails++;
  }
}
if (b6Fails === 0 && bypassAuditFull.length > 0) {
  pass('B6:bypass-only-in-helper', `所有 ${bypassAuditFull.length} 处 SET LOCAL 均在 allowlist 文件中`);
}

// ═══════════════════════════════════════════════════════
// B7: Java 全目录扫描 session-level bypass
// ═══════════════════════════════════════════════════════
const allJavaFiles = collectJavaFiles(JAVA_ROOT);
let b7SessionHits = 0;
const javaBypassAudit = [];

for (const fp of allJavaFiles) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(JAVA_ROOT, fp);
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const allHits = line.match(SESSION_SET_RE) || [];
    const localHits = line.match(LOCAL_SET_RE) || [];
    const sessionOnly = allHits.length - localHits.length;

    if (sessionOnly > 0) {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
      fail('B7:java-no-session-bypass', `${rel}:${i + 1} Java 发现会话级 SET app.platform_bypass`);
      b7SessionHits++;
    }

    if (localHits.length > 0) {
      javaBypassAudit.push({ file: rel, line: i + 1, type: 'SET LOCAL', text: line.trim().substring(0, 100) });
    }
  }
}

if (b7SessionHits === 0 && allJavaFiles.length > 0) {
  pass('B7:java-no-session-bypass', `${allJavaFiles.length} 个 Java 文件扫描通过：0 处会话级 bypass`);
}

// ═══════════════════════════════════════════════════════
// 完整 bypass 审计清单输出
// ═══════════════════════════════════════════════════════
if (bypassAuditFull.length > 0 || javaBypassAudit.length > 0) {
  console.log(`\n📋 完整 bypass 审计清单:`);
  console.log(`  Node.js (${bypassAuditFull.length} 处 SET LOCAL):`);
  for (const e of bypassAuditFull) {
    console.log(`    ${e.file}:${e.line} [${e.type}]  ${e.text}`);
  }
  if (javaBypassAudit.length > 0) {
    console.log(`  Java (${javaBypassAudit.length} 处 SET LOCAL):`);
    for (const e of javaBypassAudit) {
      console.log(`    ${e.file}:${e.line} [${e.type}]  ${e.text}`);
    }
  }
}

// ═══════════════════════════════════════════════════════
// Summary
// ═══════════════════════════════════════════════════════
console.log(`\n${'═'.repeat(50)}`);
console.log(`🏁 后端视角门禁: ${passes} 通过, ${failures} 失败`);
console.log(`${'═'.repeat(50)}\n`);

if (failures > 0) {
  console.error('🔴 后端 tenant/platform 边界检查未通过。');
  process.exit(1);
} else {
  console.log('🟢 所有后端视角边界检查通过。');
}
