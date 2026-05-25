# 执行 / 终本案件列表固定样本真实验收记录

日期：2026-05-20
环境：本地 5174 前端直连 test.legalcoop.cn API
租户：test
样本准备方式：纯 API 幂等 upsert，不依赖本地 DB 隧道
状态：固定样本已补齐；页面稳定性通过；完整业务语义验收未通过

## 阶段性结论

本轮已通过纯 API 路径补齐 5 条固定样本，覆盖普通首次执行、恢复执行、终本续管、终结执行、非执行对照样本，并完成 execution / terminated 真实列表验收。

验收结果说明两件事：

- 页面稳定性通过。execution / terminated 页面均可正常加载，未出现 Vue warning、pageerror、API 4xx/5xx，也未出现 `[object Object]`。
- 完整业务语义验收未通过。实际 live 结果中，`POST_TERMINATION_THIS_TIME_MANAGING` 与 `POST_TERMINATED_EXECUTION` 两条样本只进入 terminated 视图，未进入 execution 视图；同时 live DTO 根字段 `assistantLawyerNames`、`relatedCaseNo`、`executionBasisNo`、`closedAt` 仍未在固定样本上回填到位。

因此，本轮结论不能写成“execution / terminated 完整业务验收通过”，应准确表述为：“固定样本准备完成，但 live 透镜语义与 DTO 根字段仍存在待收口问题。”

## 本轮样本清单

- `first_enforcement_multi`：CASE-XFEQ8RV9 / A2026050010 / FIRST_ENFORCEMENT / 预期 execution / 实际 execution
- `restored_enforcement`：CASE-FV65WTYM / A2026050011 / RESTORED_ENFORCEMENT / 预期 execution / 实际 execution
- `post_termination_managing`：CASE-L3NBE2V4 / A2026050012 / POST_TERMINATION_THIS_TIME_MANAGING / 预期 execution + terminated / 实际 terminated
- `post_terminated_execution`：CASE-N3JJN7TM / A2026050013 / POST_TERMINATED_EXECUTION / 预期 execution + terminated / 实际 terminated
- `non_execution_nonlit`：CASE-MX3ACG3S / A2026050014 / PRE_PROCEDURE_ONGOING / 预期不进入 execution 或 terminated / 实际均未进入

## 已确认通过的内容

- 固定样本已成功 upsert 5 条，且脚本重复执行不会继续新建脏样本。
- 普通首次执行样本进入 execution 视图。
- 恢复执行样本进入 execution 视图。
- 终本续管样本进入 terminated 视图。
- 终结执行样本进入 terminated 视图。
- 非执行对照样本未混入 execution 或 terminated。
- 浏览器层未出现 Vue warning。
- 浏览器层未出现 pageerror。
- 浏览器层未出现 API 4xx / 5xx。
- 浏览器层未出现 `[object Object]`。
- 首执多承办样本的桌面列表行未触发“负责人 / 主办人 / 协办人”展示异常。

## 已确认的问题

- execution 视图缺少终本续管样本 CASE-L3NBE2V4。
- execution 视图缺少终结执行样本 CASE-N3JJN7TM。
- 首执多承办样本的 live DTO 根字段 `assistantLawyerNames` 仍为 null。
- 全部 5 条固定样本的 live DTO 根字段 `relatedCaseNo` 仍为 null。
- 全部 5 条固定样本的 live DTO 根字段 `executionBasisNo` 仍为 null。
- 两条终本样本的 live DTO 根字段 `closedAt` 仍为 null。

## 对当前结果的技术判断

当前工作区源码对 execution 透镜的定义，明确把 `POST_TERMINATION_THIS_TIME_MANAGING` 与 `POST_TERMINATED_EXECUTION` 纳入 execution 主状态集合，且 active 条件仅排除 `ARCHIVED`，见 [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs#L370-L383)。

但本轮真实 API 与浏览器结果一致表明：test live 环境里的 execution 视图没有把这两条终本样本展示出来。因此需要把这个结果判断为“live 透镜行为与当前源码预期不一致”。在当前证据下，优先怀疑两类原因：

- test live 运行代码未对齐当前工作区源码，存在部署漂移或 bundle 版本未更新。
- live 透镜 SQL / 运行分支与本地阅读到的源码还有额外条件差异，导致 `CLOSURE_PENDING_ARCHIVE` 终本样本被 execution 视图排除。

另一方面，当前工作区源码的列表 DTO 映射已经显式选择 `related_case_no`、`execution_basis_no`、`closed_at`，并通过 `resolveCaseListAssistantLawyerNames(...)` 组装 `assistantLawyerNames`，见 [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs#L31001-L31120)。但本轮固定样本真实返回值仍全部为 null，说明 live DTO 根字段问题依旧存在，尚不能按“契约齐套”验收通过。

## 对业务结论的准确表述

建议本轮使用如下结论：

“execution / terminated 固定样本已补齐，页面稳定性通过；但 live 验收显示 execution 视图未纳入终本续管 / 终结执行样本，且 DTO 根字段仍缺失，因此完整业务语义验收暂不通过。”

本轮应避免使用如下表述：

“execution / terminated 固定样本验收通过。”

“execution 列表已包含终本案件，DTO 根字段已齐套。”

## 固化产物

- 样本准备与验收脚本：[legalcoop-api-node/scripts/run-case-list-semantics-fixture-acceptance.mjs](../../legalcoop-api-node/scripts/run-case-list-semantics-fixture-acceptance.mjs)
- 本轮脚本输出报告：[legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json](../../legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json)

## 后续建议

- 先确认 test live 是否已部署当前 execution 透镜代码；若未部署，先完成部署再重跑本脚本。
- 若 test live 已部署当前代码，则应把“execution 视图未纳入终本样本”作为明确逻辑缺陷进入修复。
- 在 execution 透镜问题确认后，再继续收口 live DTO 根字段：`assistantLawyerNames`、`relatedCaseNo`、`executionBasisNo`、`closedAt`。
- DTO 根字段收口完成后，再执行一次完整固定样本 smoke，确认 execution / terminated 两个视图的透镜归属和字段契约同时通过。

## 本轮依据

- 样本准备依据：纯 API create / case patch / current-status patch / close 组合链路，最终生成 5 条稳定 fixture。
- API 验收依据：脚本输出显示 execution 视图仅命中 2 条固定样本，terminated 视图命中 2 条终本样本，非执行样本被正确排除；详见 [legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json](../../legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json)。
- 浏览器验收依据：本地 5174 页面在 zhangchunxi test 登录态下，execution / terminated 页面均可正常加载；无 Vue warning、无 pageerror、无 API 4xx / 5xx、无 `[object Object]`；但 execution 页面未展示两条终本样本。
- 源码锚点依据：execution / terminated 透镜条件见 [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs#L370-L383)；列表 DTO 根字段映射见 [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs#L31001-L31120)；前端桌面列表“负责人 / 主办人 / 协办人”展示位见 [legalcoop-web/src/views/CaseListView.vue](../../legalcoop-web/src/views/CaseListView.vue#L1184-L1191)。