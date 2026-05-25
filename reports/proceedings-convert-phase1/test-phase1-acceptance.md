# Proceedings Convert Phase-1 测试站回归验收记录

日期：2026-05-18
环境：https://test.legalcoop.cn
范围：phase-1 仅覆盖 nonlit_to_litigation、nonlit_to_arbitration、litigation_to_execution、arbitration_to_execution 四条转换链路的 smoke 与验收记录固化
状态：失败

## 本轮结论

本轮 gate 未完全通过；failedStage=browser-smoke，请结合 report.json、summary.md 和 cleanup 结果继续处理。当前不得将本次 test 发布标记为 phase-1 验收通过。

## Test Gate 接入

- 正式 gate 命令：npm run gate:test:proceedings-convert-phase1
- 兼容 smoke 命令：npm run smoke:proceedings:phase1:test
- 直接入口：node scripts/run-proceedings-convert-phase1-regression.mjs
- 推荐挂载位置：test 前后端部署完成 -> legalcoop-api-test reload 成功 -> 3100 health 通过 -> live-role-boundary-smoke 之后或同级 -> proceedings convert phase-1 gate -> 标记 test 验收通过
- 可选自动挂载：运行 _deploy_test_scope_first_ia.mjs 前设置 RUN_TEST_POST_DEPLOY_PROCEEDINGS_GATE=1。
- gate 失败即中止：失败阶段、孤儿 proceedingId、manual cleanup 提示会写入 report.json 和 summary.md。

## 一键复跑

- 在 legalcoop-api-node 目录执行：npm run gate:test:proceedings-convert-phase1
- 该入口会顺序执行：vue-tsc -b、node --check vite-config-bundle.mjs、API smoke、浏览器 smoke，并更新 report.json、summary.md 与本 markdown。

## 静态检查

- vue-tsc -b：通过
- node --check vite-config-bundle.mjs：通过

## API 正向链路

- nonlit_to_litigation：201，createdProceedingId=9637726f-8266-4d33-bd06-c65a4f1db733
- litigation_to_execution：201，createdProceedingId=4e55ebb6-90a2-45b2-bb07-2749454eccbf
- nonlit_to_arbitration：201，createdProceedingId=eafa2bb0-3b49-4355-8b35-25cc65d91ae5
- arbitration_to_execution：201，createdProceedingId=ccae2784-e781-44b1-8b3d-52c356554c4e

## 写库断言

- phase1 branch/source_type/source_record_id/conversion/single-primary：通过
- phase2 branch/source_type/source_record_id/conversion/single-primary：通过
- executionBasisAnchor（审判转执行）：通过
- executionBasisAnchor（仲裁转执行）：通过

## 错误分支

- templateMismatch：422
- sourceNotFound：404
- sourceNotInCase：404
- source 非当前 primary：409
- 无权限（assistant）：403

## 权限边界

- 案件负责人可转换：通过
- 主办可转换：通过
- assistant 默认不可转换：通过
- systemAdmin 不因系统身份可转换：通过
- case.view.all 只查看不转换：通过
- sameTenantNonMember 不可转换：通过
- crossTenant 不可转换：通过

## 浏览器链路

- 入口权限矩阵：已执行
- nonlit→litigation→execution：未通过
- nonlit→arbitration→execution：未通过
- 刷新后保持真实分支：未通过

## Cleanup

- API main case cleanup：通过；rows=1，primary=680e1062-e4e9-4abe-852a-8948cacf3de5，kind=nonlit
- API role-matrix cleanup：通过；rows=0，primary=—，kind=—
- 浏览器 main case cleanup：通过；rows=1，primary=680e1062-e4e9-4abe-852a-8948cacf3de5，kind=nonlit
- 浏览器 role-matrix cleanup：通过；rows=0，primary=—，kind=—
- 是否需要人工 cleanup：否
- 孤儿 proceedingId：无

## 环境变量

- TEST_BASE_URL
- TEST_TENANT_SLUG
- TEST_PLATFORM_USER / TEST_PLATFORM_PASSWORD
- TEST_GATE_BUSINESS_LEAD_LOGIN / TEST_GATE_LEAD_LOGIN / TEST_GATE_ASSISTANT_LOGIN
- TEST_GATE_TENANT_FULL_VIEW_LOGIN / TEST_GATE_SYSTEM_ADMIN_LOGIN / TEST_GATE_NON_MEMBER_LOGIN / TEST_GATE_CROSS_TENANT_LOGIN
- TEST_GATE_REMOTE_HOST / TEST_GATE_REMOTE_USER / TEST_GATE_REMOTE_API_DIR
- TEST_GATE_REMOTE_DB_HOST / TEST_GATE_REMOTE_DB_PORT / TEST_GATE_REMOTE_DB_NAME / TEST_GATE_REMOTE_DB_USER / TEST_GATE_REMOTE_DB_PASSWORD
- SSH_PASSWORD 或 askpass.bat
- TEST_PLAYWRIGHT_HEADLESS / TEST_PLAYWRIGHT_SLOW_MO
- 当前 gate 解析值：baseUrl=https://test.legalcoop.cn，tenantSlug=test，remoteHost=legalcoop.cn，playwrightHeadless=true

## 排除范围

- 不扩模板。
- 不接非诉转执行。
- 不接终本恢复执行。
- 不接执行异议 / 复议。
- 不做执行依据完整建模。
- 不改 caseCategory / caseType / 列表 view resolver / 导出 / 详情路由 / 数据库结构。

## 证据文件

- 汇总报告：temp/proceedings-convert-phase1/report.json
- gate 摘要：temp/proceedings-convert-phase1/summary.md
- API 报告：temp/proceedings-convert-phase1/api-report.json
- 浏览器报告：temp/proceedings-convert-phase1/browser-report.json

## 本轮收口表述

可以写成：“proceedings convert phase-1 已在 test 真实环境通过，并已纳入 test 发布 gate；但这不是 proceedings 全量一等对象化完成。”
