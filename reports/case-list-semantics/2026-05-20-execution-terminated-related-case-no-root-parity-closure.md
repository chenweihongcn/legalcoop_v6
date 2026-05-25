# 执行 / 终本案件列表 relatedCaseNo root parity 收口记录

日期：2026-05-20
环境：test.legalcoop.cn / 本地 5174 前端直连 test API
范围：只修 relatedCaseNo 的 list/detail DTO 映射兼容兜底，不改透镜、不改 UI、不改 migration、不改导入逻辑
状态：已完成并通过复验

## 根因

本轮定位到的缺口不是 execution / terminated 透镜问题，也不是前端列表 fallback 问题，而是后端 DTO root parity 问题。

在 [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs) 中：

- execution 列表的 mine 端点原先只返回 cases.related_case_no。
- execution 列表的 tenant 端点原先只返回 cases.related_case_no。
- case detail DTO 原先也只返回 cases.related_case_no。

对于两条历史 EXECUTION_APPLICATION import 样本：

- CASE-XAZYUYQ5 / A2026050003
- CASE-3JEQ6DH9 / A2026050002

源数据中存在 intakeSnapshot.importData.externalCaseNo，但 cases.related_case_no 为空。因此：

- 前端 executionCaseNo 还能继续从 fallback 显示出来；
- 但 DTO root 字段 relatedCaseNo 为空，形成 root parity 缺口。

## 修改范围

本轮只修改了一个业务文件：

- [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs)

做法：

- 新增 relatedCaseNo 专用 helper：优先 root related_case_no，其次 stageData / intakeSnapshot / importData 中已有 relatedCaseNo，最后才回退到 intakeSnapshot.importData.externalCaseNo。
- 将 my-cases 列表 DTO 映射切到该 helper。
- 将 tenant cases 列表 DTO 映射切到该 helper。
- 将 case detail DTO 映射切到该 helper。

本轮没有修改：

- 数据库结构
- migration
- execution / terminated 透镜规则
- 前端 UI
- assistantLawyerNames / closedAt / archivedAt / executionBasisNo 的映射策略

## test 最小部署

本轮对 test backend 做了最小 bundle-only 部署：

- 远端路径：/opt/legalcoop-test/legalcoop-api-node/vite-config-bundle.mjs
- PM2 进程：legalcoop-api-test
- reload 后 pid：2104268
- reload 后远端 bundle SHA256：a037dc87968bee9bc298d218b34ab71f7c6bc39e5397b414f75f992aa9326d61

重启后健康探针恢复：

- http://127.0.0.1:3100/api/public/tenants/check?slug=test -> 200
- https://test.legalcoop.cn/api/public/tenants/check?slug=test -> 200

## 两条历史样本修复结果

目标核对结果见 [legalcoop-api-node/temp/case-list-semantics-fixtures/related-case-no-target-check.json](../../legalcoop-api-node/temp/case-list-semantics-fixtures/related-case-no-target-check.json)。

修复后：

- CASE-XAZYUYQ5 / A2026050003
  - list.relatedCaseNo = NEW-ASSIST-20260512-02
  - detail.relatedCaseNo = NEW-ASSIST-20260512-02
- CASE-3JEQ6DH9 / A2026050002
  - list.relatedCaseNo = SMOKE-TEAM-20260512-01
  - detail.relatedCaseNo = SMOKE-TEAM-20260512-01

因此，本轮 relatedCaseNo root parity 缺口已经收口。

## fixture 验收

重跑 [legalcoop-api-node/scripts/run-case-list-semantics-fixture-acceptance.mjs](../../legalcoop-api-node/scripts/run-case-list-semantics-fixture-acceptance.mjs) 后，结果见 [legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json](../../legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json)。

关键结果：

- Prepared fixtures: 5
- Execution fixtures found: 4
- Terminated fixtures found: 2
- API acceptance failures: 0
- DTO root field gaps: 0
- Browser acceptance: passed

页面稳定性结果：

- vueWarnings = []
- pageErrors = []
- apiFailures = []
- consoleErrors = []
- failures = []

因此，本轮未引入 Vue warning、pageerror、API 4xx/5xx 或 [object Object] 页面问题。

## 历史非 fixture spot-check

重跑 [legalcoop-api-node/temp/case-list-semantics-fixtures/non-fixture-spot-check.mjs](../../legalcoop-api-node/temp/case-list-semantics-fixtures/non-fixture-spot-check.mjs) 后，结果见 [legalcoop-api-node/temp/case-list-semantics-fixtures/non-fixture-spot-check.json](../../legalcoop-api-node/temp/case-list-semantics-fixtures/non-fixture-spot-check.json)。

结论：

- execution 非 fixture 历史样本仍为 9 条，可见归属未回退。
- terminated 非 fixture 历史样本仍为空。
- 非执行非 fixture 历史样本仍为空。
- 两条历史 EXECUTION_APPLICATION import 样本的 relatedCaseNo 已从 dto_gap 变为 root_present。
- 其余历史样本中 assistantLawyerNames / closedAt / archivedAt 的空值仍属 source_empty，不存在本轮误伤。

## 本轮结论

可以将当前 test 验收结论升级为：

“固定样本通过 + 当前可见历史 execution 抽查通过 + relatedCaseNo root parity 已收口。”

同时保留边界说明：

- terminated 非 fixture 历史样本当前为空；
- 非执行非 fixture 历史样本当前为空；
- 因此本轮不是“全部历史类型样本全面抽查通过”，而是“当前可见历史 execution 数据抽查通过且 relatedCaseNo root parity 已收口”。