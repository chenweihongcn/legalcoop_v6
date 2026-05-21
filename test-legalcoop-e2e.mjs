#!/usr/bin/env node
/**
 * Playwright E2E 检测脚本 - LegalCoop 线上环境测试
 * 用途：验证 https://legalcoop.cn/ 基本功能和可用性
 * 执行：node test-legalcoop-e2e.mjs
 */

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const reportDir = path.join(__dirname, 'test-reports');
if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });

const baseUrl = 'https://legalcoop.cn';
const testResults = {
  timestamp: new Date().toISOString(),
  baseUrl,
  tests: [],
  summary: { passed: 0, failed: 0, skipped: 0 }
};

async function runTest(testName, testFn) {
  console.log(`\n📝 执行测试: ${testName}`);
  const result = { name: testName, status: 'pending', duration: 0, error: null };
  const startTime = Date.now();
  
  try {
    await testFn();
    result.status = 'passed';
    testResults.summary.passed++;
    console.log(`✅ ${testName} - 通过`);
  } catch (err) {
    result.status = 'failed';
    result.error = err.message;
    testResults.summary.failed++;
    console.error(`❌ ${testName} - 失败: ${err.message}`);
  } finally {
    result.duration = Date.now() - startTime;
    testResults.tests.push(result);
  }
}

(async () => {
  let browser;
  try {
    console.log('🚀 启动 Playwright 浏览器...');
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      viewport: { width: 1920, height: 1080 },
      ignoreHTTPSErrors: true
    });
    
    // 测试 1: 首页加载
    await runTest('首页加载测试', async () => {
      const page = await context.newPage();
      try {
        const response = await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle', timeout: 15000 });
        if (!response || response.status() >= 400) {
          throw new Error(`HTTP ${response?.status() || 'unknown'}`);
        }
        await page.waitForLoadState('domcontentloaded');
        console.log(`  └─ 状态码: ${response.status()}`);
        console.log(`  └─ 页面标题: ${await page.title()}`);
      } finally {
        await page.close();
      }
    });

    // 测试 2: 登录页面访问
    await runTest('登录页面测试', async () => {
      const page = await context.newPage();
      try {
        const response = await page.goto(`${baseUrl}/auth/login`, { waitUntil: 'domcontentloaded', timeout: 15000 });
        if (!response || response.status() >= 400) {
          throw new Error(`HTTP ${response?.status() || 'unknown'}`);
        }
        console.log(`  └─ 状态码: ${response.status()}`);
      } finally {
        await page.close();
      }
    });

    // 测试 3: 平台首页（需要登录）
    await runTest('平台路由可达性测试', async () => {
      const page = await context.newPage();
      try {
        // 不登录直接访问，应该重定向到登录
        const response = await page.goto(`${baseUrl}/app/workbench`, { waitUntil: 'domcontentloaded', timeout: 15000 });
        const finalUrl = page.url();
        console.log(`  └─ 最终 URL: ${finalUrl}`);
        console.log(`  └─ 状态码: ${response?.status() || 'unknown'}`);
        // 应该被重定向到登录
        if (!finalUrl.includes('/auth/') && !finalUrl.includes('/login')) {
          console.log(`  ⚠️  未重定向到登录, 继续访问测试...`);
        }
      } finally {
        await page.close();
      }
    });

    // 测试 4: 案件详情页面路由
    await runTest('案件详情页面路由可达性', async () => {
      const page = await context.newPage();
      try {
        const response = await page.goto(`${baseUrl}/app/cases/TEST-001`, { 
          waitUntil: 'domcontentloaded', 
          timeout: 15000 
        });
        const finalUrl = page.url();
        console.log(`  └─ 最终 URL: ${finalUrl}`);
        console.log(`  └─ 状态码: ${response?.status() || 'unknown'}`);
      } finally {
        await page.close();
      }
    });

    // 测试 5: 后端 API 健康检查 (通过浏览器）
    await runTest('后端 API 健康检查', async () => {
      const page = await context.newPage();
      try {
        // 通过浏览器发起 API 请求
        const response = await page.request.get(`${baseUrl}/api/health`, {
          timeout: 10000
        });
        const status = response.status();
        console.log(`  └─ API 状态码: ${status}`);
        
        if (status >= 400) {
          throw new Error(`API 返回 ${status}`);
        }
        
        const respText = await response.text();
        console.log(`  └─ 响应: ${respText.substring(0, 100)}`);
      } finally {
        await page.close();
      }
    });

    // 测试 6: 检查是否有关键 JavaScript 错误
    await runTest('JavaScript 错误检测', async () => {
      const page = await context.newPage();
      const errors = [];
      
      page.on('pageerror', error => {
        errors.push(error.message);
      });
      
      try {
        await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle', timeout: 15000 });
        await page.waitForTimeout(2000); // 等待异步脚本加载
        
        if (errors.length > 0) {
          console.log(`  └─ 检测到 ${errors.length} 个 JavaScript 错误:`);
          errors.slice(0, 3).forEach(e => console.log(`      - ${e}`));
          throw new Error(`${errors.length} 个 JavaScript 错误`);
        }
        console.log(`  └─ 无 JavaScript 错误`);
      } finally {
        await page.close();
      }
    });

    // 测试 7: 响应时间测试
    await runTest('首页响应时间测试', async () => {
      const page = await context.newPage();
      try {
        const startTime = Date.now();
        await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle', timeout: 15000 });
        const loadTime = Date.now() - startTime;
        console.log(`  └─ 加载时间: ${loadTime}ms`);
        
        if (loadTime > 10000) {
          console.log(`  ⚠️  警告: 加载时间过长`);
        }
      } finally {
        await page.close();
      }
    });

    // 测试 8: 检查关键资源（CSS、JS）加载
    await runTest('关键资源加载检测', async () => {
      const page = await context.newPage();
      const failedResources = [];
      
      page.on('response', response => {
        if (response.status() >= 400 && (response.url().endsWith('.js') || response.url().endsWith('.css'))) {
          failedResources.push(`${response.status()} ${response.url()}`);
        }
      });
      
      try {
        await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle', timeout: 15000 });
        
        if (failedResources.length > 0) {
          console.log(`  └─ ${failedResources.length} 个资源加载失败:`);
          failedResources.slice(0, 3).forEach(r => console.log(`      - ${r}`));
        } else {
          console.log(`  └─ 所有关键资源加载成功`);
        }
      } finally {
        await page.close();
      }
    });

    // 测试 9: 测试 /platform/tenants 路由（之前报错的页面）
    await runTest('平台租户管理页面测试', async () => {
      const page = await context.newPage();
      try {
        const response = await page.goto(`${baseUrl}/platform/tenants`, { 
          waitUntil: 'domcontentloaded', 
          timeout: 15000 
        });
        const status = response?.status() || 'unknown';
        console.log(`  └─ 状态码: ${status}`);
        
        if (status >= 500) {
          throw new Error(`500 错误`);
        }
      } finally {
        await page.close();
      }
    });

    // 测试 10: 网络连接稳定性
    await runTest('网络连接稳定性测试', async () => {
      const page = await context.newPage();
      const responseStatuses = [];
      
      page.on('response', response => {
        responseStatuses.push(response.status());
      });
      
      try {
        await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle', timeout: 15000 });
        
        const failedCount = responseStatuses.filter(s => s >= 400).length;
        const totalCount = responseStatuses.length;
        console.log(`  └─ 网络请求统计: 总计 ${totalCount} 个, 失败 ${failedCount} 个`);
        
        if (failedCount > totalCount * 0.1) {
          console.log(`  ⚠️  警告: 超过 10% 的请求失败`);
        }
      } finally {
        await page.close();
      }
    });

    await context.close();
  } catch (err) {
    console.error('🔥 严重错误:', err.message);
    testResults.summary.failed++;
  } finally {
    if (browser) await browser.close();
  }

  // 输出测试报告
  console.log('\n' + '='.repeat(60));
  console.log('📊 测试报告摘要');
  console.log('='.repeat(60));
  console.log(`✅ 通过: ${testResults.summary.passed}`);
  console.log(`❌ 失败: ${testResults.summary.failed}`);
  console.log(`⏭️  跳过: ${testResults.summary.skipped}`);
  console.log(`总计: ${testResults.tests.length} 个测试`);
  
  const passRate = testResults.tests.length > 0 
    ? ((testResults.summary.passed / testResults.tests.length) * 100).toFixed(1)
    : '0';
  console.log(`通过率: ${passRate}%`);
  
  // 保存详细报告
  const reportPath = path.join(reportDir, `test-report-${Date.now()}.json`);
  fs.writeFileSync(reportPath, JSON.stringify(testResults, null, 2));
  console.log(`\n📄 详细报告已保存: ${reportPath}`);
  
  // 生成 HTML 报告
  const htmlReport = generateHtmlReport(testResults);
  const htmlPath = path.join(reportDir, `test-report-${Date.now()}.html`);
  fs.writeFileSync(htmlPath, htmlReport);
  console.log(`📄 HTML 报告已保存: ${htmlPath}`);
  
  process.exit(testResults.summary.failed > 0 ? 1 : 0);
})();

function generateHtmlReport(results) {
  const passedTests = results.tests.filter(t => t.status === 'passed').map(t => t.name);
  const failedTests = results.tests.filter(t => t.status === 'failed');
  
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>LegalCoop E2E 测试报告</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f7fa; padding: 20px; }
    .container { max-width: 1000px; margin: 0 auto; background: white; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); overflow: hidden; }
    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; }
    .header h1 { font-size: 28px; margin-bottom: 10px; }
    .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin-top: 20px; }
    .stat { background: rgba(255,255,255,0.1); padding: 15px; border-radius: 6px; }
    .stat-num { font-size: 24px; font-weight: bold; }
    .stat-label { font-size: 12px; opacity: 0.8; margin-top: 5px; }
    .content { padding: 30px; }
    .test-item { padding: 15px; border-left: 4px solid #ddd; margin-bottom: 10px; border-radius: 4px; }
    .test-item.passed { border-left-color: #52c41a; background: #f6ffed; }
    .test-item.failed { border-left-color: #f5222d; background: #fff1f0; }
    .test-name { font-weight: 500; color: #333; }
    .test-duration { font-size: 12px; color: #999; margin-top: 5px; }
    .test-error { color: #f5222d; font-size: 12px; margin-top: 5px; }
    .pass-rate { font-size: 32px; font-weight: bold; color: #667eea; }
    .footer { background: #f5f7fa; padding: 20px 30px; text-align: center; font-size: 12px; color: #999; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🧪 LegalCoop E2E 测试报告</h1>
      <p>URL: ${results.baseUrl}</p>
      <p>时间: ${new Date(results.timestamp).toLocaleString('zh-CN')}</p>
      <div class="summary">
        <div class="stat">
          <div class="stat-num">${results.summary.passed}</div>
          <div class="stat-label">✅ 通过</div>
        </div>
        <div class="stat">
          <div class="stat-num">${results.summary.failed}</div>
          <div class="stat-label">❌ 失败</div>
        </div>
        <div class="stat">
          <div class="stat-num">${results.tests.length}</div>
          <div class="stat-label">总计</div>
        </div>
        <div class="stat">
          <div class="pass-rate">${((results.summary.passed / results.tests.length || 0) * 100).toFixed(0)}%</div>
          <div class="stat-label">通过率</div>
        </div>
      </div>
    </div>
    
    <div class="content">
      <h2 style="margin-bottom: 20px;">测试详情</h2>
      ${results.tests.map(test => `
        <div class="test-item ${test.status}">
          <div class="test-name">${test.status === 'passed' ? '✅' : '❌'} ${test.name}</div>
          <div class="test-duration">耗时: ${test.duration}ms</div>
          ${test.error ? `<div class="test-error">错误: ${test.error}</div>` : ''}
        </div>
      `).join('')}
    </div>
    
    <div class="footer">
      由 Playwright 自动生成 | ${new Date().toLocaleString('zh-CN')}
    </div>
  </div>
</body>
</html>`;
}
