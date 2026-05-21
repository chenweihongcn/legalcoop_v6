#!/usr/bin/env node
/**
 * 🔴 律谷项目 — 前端 tenant/platform 视角一致性门禁
 *
 * 检查:
 *   F1. tenant 页面（views/ 非 platform/）禁止导入 platformApi / platform.ts
 *   F2. platform 页面（views/platform/）禁止导入 tenant-only API（cases.ts, tasks.ts 等）
 *   F3. tenant 页面禁止直接引用 lc_platform_token
 *   F4. 所有 API 模块不得混用 client/platform 实例
 *
 * 接入: package.json scripts / CI pipeline
 * 失败: exit(1)
 */

const fs = require('fs');
const path = require('path');

const WEB_SRC = path.resolve(__dirname, '..', '..', 'legalcoop-web', 'src');
const VIEWS_DIR = path.join(WEB_SRC, 'views');
const PLATFORM_DIR = path.join(VIEWS_DIR, 'platform');
const API_DIR = path.join(WEB_SRC, 'api');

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

function collectVueFiles(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      collectVueFiles(full, files);
    } else if (e.name.endsWith('.vue') || e.name.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files;
}

// ═══════════════════════════════════════════════════════
// F1: tenant 页面禁止导入 platform API
// ═══════════════════════════════════════════════════════
const PLATFORM_IMPORT_PATTERNS = [
  /from\s+['"][^'"]*\/platform['"]/,
  /from\s+['"][^'"]*platformApi['"]/,
  /import\s+.*platformApi/,
  /import\s+.*platformTenantApi/,
  /import\s+.*platformDashboardApi/,
  /import\s+.*platformAuthApi/,
  /import\s+.*platformAuditApi/,
  /import\s+.*platformTicketApi/,
  /import\s+.*platformSupportApi/,
  /import\s+.*platformHealthApi/,
];

const tenantViews = collectVueFiles(VIEWS_DIR).filter(f => !f.startsWith(PLATFORM_DIR));
let f1Fails = 0;
for (const fp of tenantViews) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(WEB_SRC, fp);
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    for (const pat of PLATFORM_IMPORT_PATTERNS) {
      if (pat.test(lines[i])) {
        fail('F1:tenant-no-platform', `${rel}:${i + 1} 团队端页面导入了平台 API: "${lines[i].trim()}"`);
        f1Fails++;
        break;
      }
    }
  }
}
if (f1Fails === 0) pass('F1:tenant-no-platform', `${tenantViews.length} 个团队端文件未导入平台 API`);

// ═══════════════════════════════════════════════════════
// F2: platform 页面禁止导入 tenant-only API
// ═══════════════════════════════════════════════════════
const TENANT_ONLY_IMPORTS = [
  /from\s+['"][^'"]*\/cases['"]/,
  /from\s+['"][^'"]*\/tasks['"]/,
  /from\s+['"][^'"]*\/graph['"]/,
  /from\s+['"][^'"]*\/funds['"]/,
  /from\s+['"][^'"]*\/evidence['"]/,
  /from\s+['"][^'"]*\/collaboration['"]/,
  /from\s+['"][^'"]*\/documents['"]/,
  /from\s+['"][^'"]*\/archive['"]/,
  /from\s+['"][^'"]*\/timeline['"]/,
  /from\s+['"][^'"]*\/notifications['"]/,
  /from\s+['"][^'"]*\/audit['"]/,
];

// Whitelist: platform views that legitimately use tenant types (display-only)
const PLATFORM_WHITELIST = new Set([
  // None currently — add here if specifically justified
]);

const platformViews = collectVueFiles(PLATFORM_DIR);
let f2Fails = 0;
for (const fp of platformViews) {
  const basename = path.basename(fp);
  if (PLATFORM_WHITELIST.has(basename)) continue;
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(WEB_SRC, fp);
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    for (const pat of TENANT_ONLY_IMPORTS) {
      if (pat.test(lines[i])) {
        fail('F2:platform-no-tenant', `${rel}:${i + 1} 平台页面导入了团队端 API: "${lines[i].trim()}"`);
        f2Fails++;
        break;
      }
    }
  }
}
if (f2Fails === 0) pass('F2:platform-no-tenant', `${platformViews.length} 个平台端文件未导入团队端 API`);

// ═══════════════════════════════════════════════════════
// F3: tenant 页面禁止引用 lc_platform_token
// ═══════════════════════════════════════════════════════
let f3Fails = 0;
for (const fp of tenantViews) {
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(WEB_SRC, fp);
  if (content.includes('lc_platform_token')) {
    fail('F3:tenant-no-platform-token', `${rel} 团队端文件引用了 lc_platform_token`);
    f3Fails++;
  }
}
if (f3Fails === 0) pass('F3:tenant-no-platform-token', `团队端文件无 lc_platform_token 引用`);

// ═══════════════════════════════════════════════════════
// F4: API 模块不得混用 client/platform 实例
// ═══════════════════════════════════════════════════════
const apiFiles = fs.existsSync(API_DIR)
  ? fs.readdirSync(API_DIR).filter(f => f.endsWith('.ts')).map(f => path.join(API_DIR, f))
  : [];

let f4Fails = 0;
for (const fp of apiFiles) {
  const basename = path.basename(fp);
  if (basename === 'index.ts' || basename === 'client.ts' || basename === 'platform.ts') continue;
  const content = fs.readFileSync(fp, 'utf-8');
  const rel = path.relative(WEB_SRC, fp);

  const usesTenantClient = /from\s+['"]\.\/client['"]/i.test(content) || /apiClient/i.test(content);
  const usesPlatformClient = /platformApi/i.test(content);

  if (usesTenantClient && usesPlatformClient) {
    fail('F4:api-no-cross', `${rel} 同时使用了 tenant client 和 platform client`);
    f4Fails++;
  }
}
if (f4Fails === 0) pass('F4:api-no-cross', `${apiFiles.length} 个 API 模块无混用`);

// ═══════════════════════════════════════════════════════
// Summary
// ═══════════════════════════════════════════════════════
console.log(`\n${'═'.repeat(50)}`);
console.log(`🏁 前端视角门禁: ${passes} 通过, ${failures} 失败`);
console.log(`${'═'.repeat(50)}\n`);

if (failures > 0) {
  console.error('🔴 前端 tenant/platform 视角一致性检查未通过，请修复上述问题。');
  process.exit(1);
} else {
  console.log('🟢 所有前端视角边界检查通过。');
}
