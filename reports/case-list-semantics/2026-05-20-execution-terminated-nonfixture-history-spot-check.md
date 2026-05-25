# 执行 / 终本案件列表非 fixture 历史数据 spot-check 记录

日期：2026-05-20
环境：test.legalcoop.cn / 本地 5174 前端直连 test API
范围：不改业务代码，仅对非 fixture 历史真实数据做 execution / terminated / all 三个视图 spot-check
状态：固定样本通过；可见历史执行数据抽查通过；历史终本 / 非执行非 fixture 样本不足

## 本轮结论

本轮未修改业务代码、未新增 migration、未改透镜逻辑、未改 UI，仅对 test 环境当前可见的非 fixture 历史数据做了只读抽查。

结论分三层：

- 固定样本仍保持通过，沿用上一轮重验收结论。
- 非 fixture 历史真实数据中，当前 zhangchunxi 可见 execution 视图共有 9 条可抽查样本，抽查结果未见 execution / terminated 语义回退。
- test 环境当前没有非 fixture 的 terminated 历史样本，也没有非 fixture 的非执行历史对照样本，因此这两部分只能记录为“当前数据为空”，不能写成“历史终本 / 历史非执行样本也已充分抽查通过”。

## 样本划分

### fixture 基线样本

- CASE-XFEQ8RV9 / A2026050010 / 首执多承办 / fixture
- CASE-FV65WTYM / A2026050011 / 恢复执行 / fixture
- CASE-L3NBE2V4 / A2026050012 / 终本续管 / fixture
- CASE-N3JJN7TM / A2026050013 / 终结执行 / fixture
- CASE-MX3ACG3S / A2026050014 / 非执行排除 / fixture

### 本轮非 fixture 历史 execution 抽查样本

- CASE-2SDG2VT7 / A2025060008 / 林锋民间借贷纠纷执行案
- CASE-FJVL8ULR / A2025070005 / 陈秀龙与丽水市拉美五金制品有限公司买卖合同纠纷执行案
- CASE-GWDR37UQ / A2025060007 / 王林聪与朱学聪等民间借贷纠纷执行案
- CASE-HBRKP84X / A2025070003 / 拉美公司货款债权清收项目
- CASE-XAZYUYQ5 / A2026050003 / 协办模板回归案-20260512-02
- CASE-3JEQ6DH9 / A2026050002 / 团队承办摘要导入验证案-20260512-01
- CASE-8ZZMUZV7 / A2525060001 / 林锋与张成棋民间借贷纠纷执行案
- CASE-J2GR69NB / A2025070002 / 陈秀龙与丽水市拉美五金制品有限公司买卖合同纠纷执行案
- CASE-WVZ5KS87 / A2025060003 / 王林聪与朱学聪等民间借贷纠纷执行案

## execution 视图 spot-check 结果

上述 9 条非 fixture 历史样本全部出现在 execution 视图，且 mainStatusCode 与 execution 语义一致：

- PRE_EXECUTION：7 条
- EXECUTION_APPLICATION：2 条

未发现以下回退：

- 非执行案件误入 execution
- terminated 语义案件被错误排除出 execution
- execution 视图中出现明显不符合执行阶段的 mainStatusCode

字段层面抽查结果如下：

- caseCategory：9 条均为 EXECUTION。
- lawyerEntryStageCode：与 mainStatusCode 一一对应，PRE_EXECUTION 样本均为 PRE_EXECUTION_ENTRY，EXECUTION_APPLICATION 样本均为 EXECUTION_APPLICATION_ENTRY。
- executionProgressStatusCode：当前 9 条历史样本均为空，其中 7 条为 PRE_EXECUTION、2 条为 EXECUTION_APPLICATION，属于业务阶段尚未进入更细执行进度，不构成 DTO 缺口。
- executionCourt：9 条均可解析出来，且都直接来自 root 字段 filingCourt，不存在回显缺口。
- executionBasisNo：9 条均有值，均已出现在 root 字段。
- closedAt / archivedAt / terminationDate：9 条样本都为空，且 mainStatusCode 全部是 PRE_EXECUTION 或 EXECUTION_APPLICATION，属于业务上尚未终本、未归档，不构成 DTO 缺口。

## terminated 视图 spot-check 结果

当前 terminated 视图只有 2 条数据，且全部是 fixture：

- CASE-L3NBE2V4 / A2026050012
- CASE-N3JJN7TM / A2026050013

本轮额外用 panxueliang 的 tenant 视角读取了 tenant 级列表：

- tenant 级 terminated 总数仍为 2
- 这 2 条仍全部是 fixture
- 当前 test 环境不存在非 fixture 的历史 terminated 样本可供 spot-check

因此，本轮可以确认的是：terminated 仍只聚焦终本 / 终本续管；但对“历史非 fixture 终本样本”无法给出更多结论，因为当前环境没有此类数据。

## all 视图非执行对照结果

本轮先检查了 zhangchunxi 可见范围，再用 panxueliang 做 tenant 级全集对比：

- tenant 级 all 总量：116
- tenant 级 execution 总量：115
- tenant 级 terminated 总量：2
- all 与 execution / terminated 的 ID 差集只有 1 条：CASE-MX3ACG3S / A2026050014

这条差集样本就是 fixture 非执行排除样本。也就是说：

- 当前 test 环境没有任何非 fixture 历史非执行案件可用于对照抽查。
- 本轮只能确认 fixture 非执行样本未混入 execution / terminated。
- 不能把“历史非执行对照通过”写成已被充分抽查验证的结论。

## DTO 根字段在非 fixture 历史数据中的状态

### 已确认不是 DTO 问题的字段

- assistantLawyerNames：本轮抽查的 9 条历史 execution 样本均返回空数组；进一步检查 stageData、assignment、intakeAssignment 后，未发现任何协办人来源数据，因此应判定为“业务数据本来为空”，不是 DTO 漏回显。
- closedAt / archivedAt：9 条样本都是执行中案件，源数据本来为空，不是 DTO 漏回显。
- executionFilingDate：9 条样本都没有来源值，属于业务数据未录入，不是 DTO 漏回显。
- relatedCaseNo / executionCaseNo：其中 7 条 PRE_EXECUTION 样本源数据本来就为空，不是 DTO 漏回显。

### 仍存在的窄口 DTO 根字段问题

在 2 条 EXECUTION_APPLICATION 历史样本中，发现了同一类 root parity 缺口：

- CASE-XAZYUYQ5 / A2026050003
- CASE-3JEQ6DH9 / A2026050002

这两条样本的现象一致：

- root 字段 relatedCaseNo 为空
- 但前端可用于展示 executionCaseNo 的值并不为空，来源于 intakeSnapshot.importData.externalCaseNo

对应值分别为：

- A2026050003 -> NEW-ASSIST-20260512-02
- A2026050002 -> SMOKE-TEAM-20260512-01

因此，这两条样本应判定为：

- executionCaseNo 展示语义没有坏
- 但 root 字段 relatedCaseNo 与 fallback 数据之间仍存在小范围 DTO 契约缺口

除此之外，本轮未发现 assistantLawyerNames、executionBasisNo、closedAt、archivedAt 在非 fixture 历史样本上的普遍性 root 回显缺口。

## 对验收结论的准确表述

建议把当前 test 环境的结论写成：

“执行 / 终本列表在 test 环境已完成固定样本验收通过；当前可见历史执行数据 spot-check 未见 execution / terminated 语义回退；历史 terminated 非 fixture 样本与历史非执行对照样本当前仍缺，另存在少量 import 型 execution_application 样本 relatedCaseNo root parity 缺口待单独收口。”

本轮不建议写成：

“test 环境执行 / 终本列表历史数据已全面验收通过。”

## 是否需要再修 DTO

需要，但应收敛为单点小修，而不是重新打开大范围 DTO 整改。

当前最明确、最可复现的非 fixture 历史数据 DTO 问题只有一类：

- import 型 EXECUTION_APPLICATION 样本，executionCaseNo 已能从 intakeSnapshot.importData.externalCaseNo 展示
- 但 root 字段 relatedCaseNo 未同步回显

如果下一轮进入 DTO 收口，建议只针对这类 relatedCaseNo root parity 做最小修复，避免把本轮已排除的 assistantLawyerNames / closedAt / archivedAt / executionBasisNo 一并重开。

## 本轮依据

- 固定样本基线：沿用 [reports/case-list-semantics/2026-05-20-execution-terminated-test-live-version-check-and-reacceptance.md](2026-05-20-execution-terminated-test-live-version-check-and-reacceptance.md) 结论。
- execution / terminated / all 视图前端字段解析规则：见 [legalcoop-web/src/views/CaseListView.vue](../../legalcoop-web/src/views/CaseListView.vue#L664-L734)。
- 本轮非 fixture spot-check 原始结果：见 [legalcoop-api-node/temp/case-list-semantics-fixtures/non-fixture-spot-check.json](../../legalcoop-api-node/temp/case-list-semantics-fixtures/non-fixture-spot-check.json)。
