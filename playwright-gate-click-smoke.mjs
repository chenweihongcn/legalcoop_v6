#!/usr/bin/env node
/**
 * Playwright smoke test: 验证 StageGuidancePanel 中硬控/软控点击→确认对话框→跳转协作标签
 * 以及任务项点击→popover 操作面板
 */
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'https://liangjian.legalcoop.cn';
const USERNAME = process.env.LOGIN_USERNAME || 'admin';
const PASSWORD = process.env.LOGIN_PASSWORD || 'admin123';

let passed = 0, failed = 0;
function pass(msg) { passed++; console.log(`  ✅ PASS: ${msg}`); }
function fail(msg) { failed++; console.error(`  ❌ FAIL: ${msg}`); }

async function fillLoginForm(page) {
  await page.waitForSelector('input[placeholder="请输入用户名"], input[type="password"]', { timeout: 15000 });
  const directUser = page.locator('input[placeholder="请输入用户名"]').first();
  if (await directUser.isVisible().catch(() => false)) await directUser.fill(USERNAME);
  const directPwd = page.locator('input[type="password"]').first();
  if (await directPwd.isVisible().catch(() => false)) await directPwd.fill(PASSWORD);
}

async function clickFirstVisible(locatorList) {
  for (const loc of locatorList) {
    if (await loc.first().isVisible().catch(() => false)) {
      await loc.first().click();
      return true;
    }
  }
  return false;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Collect console errors
  const consoleErrors = [];
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });

  try {
    console.log('\n🔐 Step 1: 登录...');
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await fillLoginForm(page);
    await clickFirstVisible([
      page.getByRole('button', { name: '登 录' }),
      page.getByRole('button', { name: '登录' }),
      page.locator('.btn-login'),
    ]);
    await page.waitForURL('**/app/**', { timeout: 30000 });
    pass('登录成功');

    // ─── Step 2: 找到一个有 stage-guidance 的案件 ───
    console.log('\n📂 Step 2: 遍历案件，找有任务/门禁的案件...');

    // 获取 token (key 为 lc_token)
    const token = await page.evaluate(() => localStorage.getItem('lc_token') || '');

    // 遍历案件列表，API 检查 stage-guidance 直到找到有 tasks/gates 的
    const bestCase = await page.evaluate(async (tok) => {
      const casesRes = await fetch('/api/tenant/cases?page=1&size=50', {
        headers: { 'Authorization': `Bearer ${tok}` }
      });
      if (!casesRes.ok) return { error: `cases API ${casesRes.status}` };
      const casesData = await casesRes.json();
      const items = casesData?.data?.items || casesData?.data || [];
      console.log(`[evaluate] 案件总数: ${items.length}`);

      let bestMatch = null;
      for (const c of items) {
        const caseId = c.caseId || c.id;
        try {
          const sgRes = await fetch(`/api/tenant/cases/${caseId}/stage-guidance`, {
            headers: { 'Authorization': `Bearer ${tok}` }
          });
          if (!sgRes.ok) continue;
          const sgData = await sgRes.json();
          const d = sgData?.data || {};
          const taskCount = d.taskProgress?.items?.length || 0;
          const gateCount = d.collabGateProgress?.items?.length || 0;
          if (taskCount > 0 || gateCount > 0) {
            return { caseId, taskCount, gateCount, hasTaskId: !!(d.taskProgress?.items?.[0]?.taskId) };
          }
          if (!bestMatch) bestMatch = { caseId, taskCount: 0, gateCount: 0, hasTaskId: false };
        } catch (e) { continue; }
      }
      return bestMatch || { error: 'no cases' };
    }, token);

    console.log(`   搜索结果:`, JSON.stringify(bestCase));

    if (bestCase.error) {
      fail(`无法获取案件: ${bestCase.error}`);
      throw new Error(bestCase.error);
    }

    const targetCaseId = bestCase.caseId;
    console.log(`   目标案件: ${targetCaseId}, 任务: ${bestCase.taskCount}, 门禁: ${bestCase.gateCount}`);

    if (bestCase.taskCount > 0) pass(`找到 ${bestCase.taskCount} 个任务, ${bestCase.gateCount} 个门禁`);
    else console.log('   ⚠️  所有案件均无活跃任务/门禁');

    if (bestCase.hasTaskId) pass('taskId 字段已正确返回');

    await page.goto(`${BASE_URL}/app/cases/${targetCaseId}`, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForURL('**/app/cases/**', { timeout: 15000 });
    pass('进入案件详情页');

    // ─── Step 3: 确保 workbench tab 激活，stage guidance 面板展开 ───
    console.log('\n📋 Step 3: 展开 Stage Guidance 面板...');
    await page.waitForTimeout(2000);

    // 点击工作台 tab（如果不是默认）
    const wbTab = page.locator('button.cd-rail-item').first();
    if (await wbTab.isVisible().catch(() => false)) {
      await wbTab.click();
      await page.waitForTimeout(1000);
    }

    // 找到 sg-panel，展开它
    const sgBar = page.locator('.sg-bar').first();
    if (await sgBar.isVisible().catch(() => false)) {
      // 检查是否 collapsed
      const panel = page.locator('.sg-panel');
      const isCollapsed = await panel.evaluate(el => el.classList.contains('collapsed')).catch(() => true);
      if (isCollapsed) {
        await sgBar.click();
        await page.waitForTimeout(500);
      }
      pass('Stage Guidance 面板可见');
    } else {
      fail('未找到 Stage Guidance 面板');
    }

    // ─── Step 4: 测试任务项点击 → popover ───
    console.log('\n🔧 Step 4: 测试任务项点击 → popover...');
    const taskItems = page.locator('.task-item.clickable');
    const taskCount = await taskItems.count();
    console.log(`   找到 ${taskCount} 个可点击任务项`);

    if (taskCount > 0) {
      // 点击第一个任务项
      await taskItems.first().click();
      await page.waitForTimeout(500);

      // 检查 popover 是否出现
      const popover = page.locator('.task-popover');
      if (await popover.isVisible().catch(() => false)) {
        pass('任务 popover 弹出成功');

        // 检查 popover 内容
        const statusSelect = popover.locator('.popover-select');
        const textarea = popover.locator('.popover-textarea');
        const saveBtn = popover.locator('.popover-btn.save');
        const cancelBtn = popover.locator('.popover-btn.cancel');

        if (await statusSelect.isVisible().catch(() => false)) pass('状态选择器可见');
        else fail('状态选择器不可见');

        if (await textarea.isVisible().catch(() => false)) pass('备注输入框可见');
        else fail('备注输入框不可见');

        if (await saveBtn.isVisible().catch(() => false)) pass('保存按钮可见');
        else fail('保存按钮不可见');

        // 点击取消关闭 popover
        if (await cancelBtn.isVisible().catch(() => false)) {
          await cancelBtn.click();
          await page.waitForTimeout(300);
          const popoverGone = !(await popover.isVisible().catch(() => false));
          if (popoverGone) pass('取消按钮关闭 popover');
          else fail('取消按钮未关闭 popover');
        }

        // ─── Step 4b: 测试"前往 →"跳转按钮 ───
        console.log('\n🔗 Step 4b: 测试 popover "前往 →" 跳转按钮...');
        // 重新打开 popover
        await taskItems.first().click();
        await page.waitForTimeout(500);
        const gotoBtn = page.locator('.popover-btn.goto');
        if (await gotoBtn.isVisible().catch(() => false)) {
          pass('"前往 →" 按钮可见');
          const btnText = await gotoBtn.textContent();
          console.log(`   按钮文本: "${btnText}"`);
          // 点击"前往 →"
          await gotoBtn.click();
          await page.waitForTimeout(1000);
          // popover 应该关闭
          const popoverGone2 = !(await popover.isVisible().catch(() => false));
          if (popoverGone2) pass('"前往 →" 关闭了 popover');
          else fail('"前往 →" 未关闭 popover');
          // 检查 tab 是否切换（左侧导航项高亮变化）
          const activeTab = await page.locator('.cd-rail-item--active').textContent().catch(() => '');
          console.log(`   当前激活 tab: "${activeTab.trim()}"`);
          if (activeTab.trim() !== '工作台') pass(`已跳转到 tab: "${activeTab.trim()}"`);
          else console.log('   ⚠️  仍在工作台（任务可能映射到 workbench）');
        } else {
          console.log('   ⚠️  当前任务无"前往 →"按钮（taskCode 无映射）');
          // 关闭 popover
          await page.locator('.popover-btn.cancel').click().catch(() => {});
        }
      } else {
        fail('任务 popover 未弹出');
      }
    } else {
      console.log('   ⚠️  当前阶段无可点击任务项，跳过 popover 测试');
    }

    // ─── Step 5: 测试硬控/软控点击 → 确认对话框 ───
    console.log('\n🚧 Step 5: 测试硬控/软控点击 → 确认对话框...');
    const gateItems = page.locator('.collab-gate-item.clickable');
    const gateCount = await gateItems.count();
    console.log(`   找到 ${gateCount} 个可点击门禁项`);

    if (gateCount > 0) {
      // 检查硬控项
      const hardGates = page.locator('.collab-gate-item.clickable.hard');
      const softGates = page.locator('.collab-gate-item.clickable:not(.hard)');
      const hardCount = await hardGates.count();
      const softCount = await softGates.count();
      console.log(`   硬控: ${hardCount}, 软控: ${softCount}`);

      // 点击第一个门禁项（不管硬控/软控）
      await gateItems.first().click();
      await page.waitForTimeout(500);

      // 检查确认对话框
      const dialog = page.locator('.gate-confirm-dialog');
      if (await dialog.isVisible().catch(() => false)) {
        pass('门禁确认对话框弹出成功');

        // 检查对话框标题
        const title = await dialog.locator('h4').textContent().catch(() => '');
        if (title.includes('协作前置条件')) pass(`对话框标题正确: "${title}"`);
        else fail(`对话框标题异常: "${title}"`);

        // 检查"前往协作"按钮
        const goBtn = dialog.locator('.btn-submit');
        if (await goBtn.isVisible().catch(() => false)) {
          pass('"前往协作" 按钮可见');

          // 点击前往协作
          await goBtn.click();
          await page.waitForTimeout(1000);

          // 验证对话框关闭
          const dialogGone = !(await dialog.isVisible().catch(() => false));
          if (dialogGone) pass('确认对话框已关闭');
          else fail('确认对话框未关闭');

          // 验证跳转到协作标签 (URL 中应出现 tab=collaboration)
          const currentUrl = page.url();
          if (currentUrl.includes('tab=collaboration')) {
            pass('已跳转到协作标签页 ✓');
          } else {
            // 也检查 DOM
            const collabActive = await page.locator('.cd-rail-item--active').textContent().catch(() => '');
            if (collabActive.includes('协作')) {
              pass('协作标签页已激活（DOM 确认）');
            } else {
              fail(`未跳转到协作标签页, 当前URL: ${currentUrl}`);
            }
          }
        } else {
          fail('"前往协作" 按钮不可见');
        }
      } else {
        fail('门禁确认对话框未弹出');
      }

      // ─── Step 5b: 测试第二个门禁项（如果存在） ───
      if (gateCount > 1) {
        console.log('\n🚧 Step 5b: 测试第二个门禁项...');
        // 先回到 workbench
        const wbBtn = page.locator('button.cd-rail-item').first();
        if (await wbBtn.isVisible().catch(() => false)) {
          await wbBtn.click();
          await page.waitForTimeout(1500);
        }
        // 展开面板
        const sgBar2 = page.locator('.sg-bar').first();
        const panel2 = page.locator('.sg-panel');
        const isCollapsed2 = await panel2.evaluate(el => el.classList.contains('collapsed')).catch(() => true);
        if (isCollapsed2 && await sgBar2.isVisible().catch(() => false)) {
          await sgBar2.click();
          await page.waitForTimeout(500);
        }

        const gateItems2 = page.locator('.collab-gate-item.clickable');
        const gateCount2 = await gateItems2.count();
        if (gateCount2 > 1) {
          await gateItems2.nth(1).click();
          await page.waitForTimeout(500);
          const dialog2 = page.locator('.gate-confirm-dialog');
          if (await dialog2.isVisible().catch(() => false)) {
            pass('第二个门禁项确认对话框弹出');
            // 点击取消关闭
            const cancelDialog = dialog2.locator('button:not(.btn-submit)');
            if (await cancelDialog.isVisible().catch(() => false)) {
              await cancelDialog.click();
              await page.waitForTimeout(300);
              pass('取消按钮关闭确认对话框');
            }
          } else {
            fail('第二个门禁项确认对话框未弹出');
          }
        }
      }
    } else {
      console.log('   ⚠️  当前阶段无协作门禁项，跳过门禁测试');
    }

    // ─── Step 6: 测试角标 (badges) ───
    console.log('\n🔴 Step 6: 测试导航角标...');
    // 回 workbench
    const wbBtn3 = page.locator('button.cd-rail-item').first();
    if (await wbBtn3.isVisible().catch(() => false)) {
      await wbBtn3.click();
      await page.waitForTimeout(1500);
    }
    const badges = page.locator('.cd-rail-badge');
    const badgeCount = await badges.count();
    if (badgeCount > 0) {
      const badgeTexts = [];
      for (let i = 0; i < badgeCount; i++) {
        badgeTexts.push(await badges.nth(i).textContent().catch(() => '?'));
      }
      pass(`找到 ${badgeCount} 个角标: [${badgeTexts.join(', ')}]`);
    } else {
      console.log('   ⚠️  未找到角标（KPI 值可能为 0）');
    }

  } catch (err) {
    fail(`异常: ${err.message}`);
  } finally {
    // 截图
    await page.screenshot({ path: 'playwright-gate-click-result.png', fullPage: false }).catch(() => {});

    await browser.close();

    console.log(`\n${'═'.repeat(50)}`);
    console.log(`📊 结果: ${passed} passed, ${failed} failed`);
    if (consoleErrors.length) {
      console.log(`⚠️  Console errors: ${consoleErrors.length}`);
      consoleErrors.slice(0, 5).forEach(e => console.log(`   ${e.slice(0, 120)}`));
    }
    console.log(`${'═'.repeat(50)}\n`);
    process.exit(failed > 0 ? 1 : 0);
  }
})();
