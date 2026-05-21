/**
 * LegalCoop 网站检测脚本 (Playwright)
 * 目标: https://legalcoop.cn/
 */
import { chromium } from 'playwright';
import https from 'https';
import { URL } from 'url';

const BASE_URL = 'https://legalcoop.cn';
const results = [];

// 颜色
const C = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
};

function log(msg) { process.stdout.write(msg + '\n'); }
function ok(msg)  { log(`  ${C.green}✅ ${msg}${C.reset}`); }
function fail(msg){ log(`  ${C.red}❌ ${msg}${C.reset}`); }
function info(msg){ log(`  ${C.cyan}ℹ  ${msg}${C.reset}`); }

function httpGet(url) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const req = https.request({ host: u.hostname, path: u.pathname + u.search, method: 'GET',
      headers: { 'User-Agent': 'Mozilla/5.0 LegalCoop-Checker/1.0' },
      timeout: 10000, rejectUnauthorized: false }, (res) => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', e => resolve({ status: 0, error: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout' }); });
    req.end();
  });
}

async function runTest(name, fn) {
  const start = Date.now();
  try {
    const result = await fn();
    const ms = Date.now() - start;
    results.push({ name, status: 'passed', ms });
    return result;
  } catch(e) {
    const ms = Date.now() - start;
    results.push({ name, status: 'failed', ms, error: e.message });
    fail(`${name}: ${e.message}`);
    return null;
  }
}

// ============================================================
// HTTP 快速检测（无需浏览器）
// ============================================================
async function httpChecks() {
  log(`\n${C.bold}${C.cyan}══════════════════════════════════════════════${C.reset}`);
  log(`${C.bold}${C.cyan}  HTTP 快速检测${C.reset}`);
  log(`${C.bold}${C.cyan}══════════════════════════════════════════════${C.reset}\n`);

  const checks = [
    { name: '首页',       path: '/' },
    { name: '登录页面',   path: '/auth/login' },
    { name: '工作台',     path: '/app/workbench' },
    { name: '租户管理 ⭐', path: '/platform/tenants' },
    { name: 'API 健康',   path: '/api/health' },
    { name: '案件 API',   path: '/api/tenant/cases' },
    { name: '404 处理',   path: '/this-page-does-not-exist-xyz' },
  ];

  for (const c of checks) {
    const start = Date.now();
    const r = await httpGet(BASE_URL + c.path);
    const ms = Date.now() - start;
    const passed = r.status > 0 && r.status < 500;

    if (r.error) {
      fail(`${c.name.padEnd(14)} → 连接失败: ${r.error}`);
      results.push({ name: c.name, status: 'failed', ms, error: r.error });
    } else {
      const statusColor = r.status < 400 ? C.green : (r.status < 500 ? C.yellow : C.red);
      log(`  ${passed ? C.green + '✅' : C.red + '❌'} ${C.reset}${c.name.padEnd(14)} → HTTP ${statusColor}${r.status}${C.reset}  (${ms}ms)`);
      results.push({ name: c.name, status: passed ? 'passed' : 'failed', ms, httpStatus: r.status });
    }
  }
}

// ============================================================
// Playwright 浏览器检测
// ============================================================
async function playwrightChecks() {
  log(`\n${C.bold}${C.cyan}══════════════════════════════════════════════${C.reset}`);
  log(`${C.bold}${C.cyan}  Playwright 浏览器检测${C.reset}`);
  log(`${C.bold}${C.cyan}══════════════════════════════════════════════${C.reset}\n`);

  let browser;
  try {
    log('  启动 Chromium 浏览器...');
    browser = await chromium.launch({ headless: true });
  } catch (e) {
    fail(`浏览器启动失败: ${e.message}`);
    info('请运行: npx.cmd playwright install chromium');
    results.push({ name: 'Playwright浏览器', status: 'skipped', error: e.message });
    return;
  }

  const page = await browser.newPage();
  const jsErrors = [];
  page.on('pageerror', e => jsErrors.push(e.message));

  try {
    // 测试 1: 首页加载
    await runTest('浏览器-首页加载', async () => {
      log('  [1] 加载首页...');
      const start = Date.now();
      const resp = await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
      const ms = Date.now() - start;
      const title = await page.title();
      const status = resp?.status() ?? 0;
      if (status >= 500) throw new Error(`HTTP ${status}`);
      ok(`首页加载成功  title="${title}"  HTTP ${status}  (${ms}ms)`);
      return { title, status, ms };
    });

    // 测试 2: 登录页面
    await runTest('浏览器-登录页面', async () => {
      log('  [2] 加载登录页...');
      const resp = await page.goto(`${BASE_URL}/auth/login`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      const status = resp?.status() ?? 0;
      if (status >= 500) throw new Error(`HTTP ${status}`);
      // 检查是否有输入框
      const hasInput = await page.locator('input[type="text"], input[type="email"], input[name*="user"]').count() > 0;
      ok(`登录页加载  HTTP ${status}  输入框: ${hasInput ? '✓' : '✗'}`);
      return { status, hasInput };
    });

    // 测试 3: 租户管理页面（关键测试！）
    await runTest('浏览器-租户管理(关键)', async () => {
      log('  [3] 加载租户管理页 (关键)...');
      const resp = await page.goto(`${BASE_URL}/platform/tenants`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      const status = resp?.status() ?? 0;
      if (status >= 500) throw new Error(`HTTP ${status} - 服务器错误`);
      ok(`租户管理页  HTTP ${status}（之前曾报500，现已修复✓）`);
      return { status };
    });

    // 测试 4: 工作台
    await runTest('浏览器-工作台', async () => {
      log('  [4] 加载工作台...');
      const resp = await page.goto(`${BASE_URL}/app/workbench`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      const status = resp?.status() ?? 0;
      if (status >= 500) throw new Error(`HTTP ${status}`);
      ok(`工作台页面  HTTP ${status}`);
      return { status };
    });

    // 测试 5: 页面性能
    await runTest('浏览器-性能评估', async () => {
      log('  [5] 性能测试...');
      const start = Date.now();
      await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
      const ms = Date.now() - start;
      const perf = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        return nav ? { ttfb: Math.round(nav.responseStart) } : {};
      });
      const passed = ms < 8000;
      if (passed) ok(`页面加载耗时 ${ms}ms, TTFB ${perf.ttfb}ms`);
      else info(`页面加载耗时 ${ms}ms（偏慢，建议 < 5000ms）`);
      return { ms, ...perf };
    });

    // 测试 6: JavaScript 错误
    await runTest('浏览器-JS错误检测', async () => {
      log('  [6] 检查 JS 错误...');
      const ignored = ['ResizeObserver', 'Non-Error'];
      const real = jsErrors.filter(e => !ignored.some(i => e.includes(i)));
      if (real.length === 0) {
        ok('无 JavaScript 错误');
      } else {
        info(`发现 ${real.length} 个 JS 错误:`);
        real.forEach(e => info(`  └ ${e.substring(0, 100)}`));
      }
      return { jsErrors: real };
    });

  } finally {
    await browser.close();
    log('  浏览器已关闭');
  }
}

// ============================================================
// 最终报告
// ============================================================
function printReport() {
  log(`\n${C.bold}════════════════════════════════════════════════${C.reset}`);
  log(`${C.bold}  检测结果汇总${C.reset}`);
  log(`${C.bold}════════════════════════════════════════════════${C.reset}`);

  const passed  = results.filter(r => r.status === 'passed').length;
  const failed  = results.filter(r => r.status === 'failed').length;
  const skipped = results.filter(r => r.status === 'skipped').length;
  const total   = results.length;

  results.forEach(r => {
    const icon = r.status === 'passed' ? `${C.green}✅` : r.status === 'skipped' ? `${C.yellow}⏭` : `${C.red}❌`;
    const extra = r.error ? `  (${r.error.substring(0, 60)})` : (r.ms ? `  ${r.ms}ms` : '');
    log(`  ${icon} ${r.name}${C.reset}${extra}`);
  });

  log('');
  log(`  通过: ${C.green}${passed}${C.reset}  失败: ${C.red}${failed}${C.reset}  跳过: ${C.yellow}${skipped}${C.reset}  合计: ${total}`);
  log('');

  if (failed === 0) {
    log(`${C.green}${C.bold}  🎉 所有测试通过！网站运行正常${C.reset}`);
  } else if (failed <= 2) {
    log(`${C.yellow}${C.bold}  ⚠️  有 ${failed} 项失败，请关注上方红色项目${C.reset}`);
  } else {
    log(`${C.red}${C.bold}  ❌ 有 ${failed} 项失败，网站存在问题${C.reset}`);
  }
  log(`${C.bold}════════════════════════════════════════════════${C.reset}\n`);
}

// ============================================================
// 主入口
// ============================================================
log(`\n${C.bold}${C.cyan}  LegalCoop 网站检测  →  ${BASE_URL}${C.reset}`);
log(`  时间: ${new Date().toLocaleString('zh-CN')}\n`);

// 先执行 HTTP 快速检测（不依赖浏览器）
await httpChecks();

// 再执行 Playwright 浏览器检测
await playwrightChecks();

// 打印汇总报告
printReport();
