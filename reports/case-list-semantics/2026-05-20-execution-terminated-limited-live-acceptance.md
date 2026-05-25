# 执行 / 终本案件列表语义校正有限真实验收记录

日期：2026-05-20
环境：本地 5174 前端直连 test.legalcoop.cn API
范围：execution 视图、terminated 视图、桌面列表主要展示层、搜索、分页、状态筛选、reload 稳定性、console / pageerror / API 4xx/5xx 检查
状态：有限真实验收通过 + 样本 / DTO 缺口待补

## 阶段性结论

执行 / 终本列表语义校正已完成静态校验与有限 live UI 验收；页面稳定性与主要展示文案通过；但当前真实 test 数据样本覆盖不足，无法完成首次执行、恢复执行、终本执行、非执行四类样本的完整业务验收；同时 live DTO 根字段仍未完全齐套，因此本轮只能作为“有限真实验收通过 + 样本 / DTO 缺口待补”的阶段记录，不应写成“执行 / 终本列表完整验收通过”。

## 本轮验收范围

- execution 视图
- terminated 视图
- 桌面列表主要展示层
- 搜索
- 分页
- 状态筛选
- reload 稳定性
- console / pageerror / API 4xx/5xx 检查

## 已确认通过的内容

- execution 视图可正常加载，当前 live 数据下可见 9 条执行案件。
- terminated 视图可正常加载并展示空态，当前 live 数据下返回 0 条。
- reload 稳定性通过：execution 与 terminated 页面在实际 reload 后均可稳定返回，不出现额外异常。
- 页面无 Vue warning。
- 页面无 pageerror。
- 页面加载链路无 API 4xx / 5xx。
- 搜索 A2026050002 正常，返回 total=1。
- 搜索 A2525060001 正常，返回 total=1。
- 搜索 NO_MATCH 为空，返回 total=0。
- pageSize=2 的 execution 分页顺序正常，page1-page5 总数持续为 total=9，页内样本顺序未见异常。
- PROCESSING / CLOSURE_PENDING_ARCHIVE / ARCHIVED 状态筛选未发现异常，当前结果分别为 9 / 0 / 0。
- 主要 UI 文案已在代码和浏览器主要展示层落地，包括“标的金额 / 回款金额”“承办人员”“负责人 / 主办人 / 协办人”“执行程序类型”“执行法院”“执行案号”“执行立案时间”。

## 已确认的真实样本

- CASE-8ZZMUZV7 / A2525060001
- CASE-3JEQ6DH9 / A2026050002
- CASE-XAZYUYQ5 / A2026050003

当前 test 账号可见 execution 样本总量为 9 条，live 数据只覆盖 PRE_EXECUTION 与 EXECUTION_APPLICATION 两类主状态，尚未覆盖 FIRST_ENFORCEMENT、RESTORED_ENFORCEMENT、POST_TERMINATION_THIS_TIME_MANAGING、POST_TERMINATED_EXECUTION。

当前 all 视图总量同样为 9 条，caseCategory 仅出现 EXECUTION，未出现任何非执行样本。

## 未完全通过 / 未覆盖项

- 当前 test 账号没有首次执行可见样本。
- 当前 test 账号没有恢复执行可见样本。
- 当前 test 账号没有终本 / 终本续管可见样本。
- 当前 all 视图也没有非执行样本。
- terminated 视图当前为 0 条，本轮只验证到空态，未形成真实终本业务样本验收。
- live DTO 根字段仍不完整：assistantLawyerNames、relatedCaseNo、executionBasisNo、closedAt、archivedAt 未在抽查 JSON 根字段出现。
- 空态文案仍为通用文案“当前筛选范围暂无我的案件” / “当前筛选范围暂无案件数据”，不是终本专项空态文案。
- 本轮无法给出首次执行、恢复执行、终本执行、非执行四类样本的完整列表展示截图或字段摘要，因为当前真实 test 数据中没有对应可见样本。

## 对业务结论的准确表述

建议使用以下表述作为本轮阶段性结论：

“执行 / 终本列表语义校正已完成静态校验与有限 live UI 验收；页面稳定性与主要展示文案通过；完整业务验收依赖后续补齐固定样本数据与 live DTO 根字段。”

本轮应避免使用以下表述：

“执行 / 终本列表完整验收通过。”

## 后续补齐建议

下一阶段任务建议按以下范围补齐：

- 准备固定测试数据样本：普通首次执行案件 1 条。
- 准备固定测试数据样本：恢复执行案件 1 条。
- 准备固定测试数据样本：终本执行 / 终本续管案件 1 条。
- 准备固定测试数据样本：非执行案件 1 条。
- 准备固定测试数据样本：多承办人员案件 1 条。
- 修正或确认 live DTO 根字段：assistantLawyerNames。
- 修正或确认 live DTO 根字段：relatedCaseNo。
- 修正或确认 live DTO 根字段：executionBasisNo。
- 修正或确认 live DTO 根字段：closedAt。
- 修正或确认 live DTO 根字段：archivedAt。
- 在样本与 DTO 补齐后，再固化完整业务 smoke。

## Smoke 建议

后续可以拆成两类 smoke：

- 当前可立即固化的 UI 稳定性 smoke：execution / terminated 页面能加载，主要文案存在，搜索 / 分页 / 筛选基本可用，且无 Vue warning / pageerror / API 4xx/5xx。
- 待样本齐备后再固化的业务语义 smoke：执行列表包含终本，终本列表只聚焦终本 / 终本续管，首次执行 / 恢复执行 / 终本执行 / 非执行四类样本透镜归属正确，DTO 根字段完整。

## 本轮依据

- 浏览器层依据：本地 5174 页面以真实 test 登录态进行 execution / terminated 加载与 reload 检查，确认页面稳定、terminated 空态可见，且无 console warning、无 pageerror、无 4xx / 5xx。
- API 层依据：live 查询确认 execution total=9、terminated total=0、all total=9；搜索 A2026050002 命中 1 条，A2525060001 命中 1 条，NO_MATCH 命中 0 条；pageSize=2 的 execution 分页 page1-page5 顺序正常；PROCESSING / CLOSURE_PENDING_ARCHIVE / ARCHIVED 分别为 9 / 0 / 0。
- 代码锚点依据：execution / terminated 副标题见 [legalcoop-web/src/utils/case-management-lens.ts](../../legalcoop-web/src/utils/case-management-lens.ts#L109-L110)；主要列表文案与空态见 [legalcoop-web/src/views/CaseListView.vue](../../legalcoop-web/src/views/CaseListView.vue#L307-L320) 、 [legalcoop-web/src/views/CaseListView.vue](../../legalcoop-web/src/views/CaseListView.vue#L821) 、 [legalcoop-web/src/views/CaseListView.vue](../../legalcoop-web/src/views/CaseListView.vue#L1246) 、 [legalcoop-web/src/views/CaseListView.vue](../../legalcoop-web/src/views/CaseListView.vue#L1292) 、 [legalcoop-web/src/views/CaseListView.vue](../../legalcoop-web/src/views/CaseListView.vue#L1310)；前端 CaseListItemDTO 目标字段见 [legalcoop-web/src/types/cases.ts](../../legalcoop-web/src/types/cases.ts#L53-L68)；后端 execution / terminated 透镜与 DTO 映射见 [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs#L370-L390) 和 [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs#L31109-L31115)。

## 本轮文档化结论

- 本次只完成真实列表验收的文档沉淀，不包含新的业务逻辑改动。
- 当前结论已按“有限真实验收通过 + 样本 / DTO 缺口待补”表述，不应升级为完整业务验收通过。
- 若下一轮只能优先推进一项，建议先补固定测试样本数据，再立即收口 live DTO 根字段；原因是固定样本决定四类业务语义能否被真实验收，而 DTO 根字段则决定该验收能否最终闭环为契约级通过。