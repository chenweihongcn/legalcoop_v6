# 阶段代理 + 终本续管案件轻量预设创建 smoke 验收记录

日期：2026-05-21
环境：本地 true-backend 验证链路（15432 DB 隧道 + 3000 backend + 5173 frontend）
范围：只沉淀 STAGE_PROCESS + EXECUTION_ACTIVE 下“终本续管案件”轻量预设入口的 UI 创建、API 语义、execution / terminated 列表归属与详情页稳定性验收结果；本轮不改业务代码、不改 smoke 逻辑、不改数据库
状态：验收通过；文档基线已沉淀

## 本轮范围与边界

- 本轮只固化验收结果，不扩产品能力。
- 本轮没有新增 TERMINATION_MANAGEMENT 作为 currentProcedureNode。
- 终本续管仍属于执行程序内部状态，不是新的程序家族。
- 本轮不开放“恢复执行中”作为新建入口。
- 本轮不开放“终结执行后”作为新建入口。
- 本轮不开放 FULL_PROCESS + 终本续管。
- 本轮不开放 MATTER_PROCESS + 终本续管。

## 产品与技术结论

- 终本续管轻量预设底层仍保持：currentProcedureNode = EXECUTION_ACTIVE。
- 终本续管轻量预设底层仍保持：caseCategory = EXECUTION。
- 终本续管轻量预设底层兼容主状态为：mainStatusCode = POST_TERMINATION_THIS_TIME_MANAGING。
- 对应兼容律师介入阶段为：lawyerEntryStageCode = POST_TERMINATION_THIS_TIME_MANAGING_ENTRY。
- 终本续管案件应同时进入 execution 视图与 terminated 视图。
- 普通 FIRST_ENFORCEMENT 执行案件只进入 execution，不应误入 terminated。
- 终本续管新建入口只服务于外部新收的终本续管案件轻量建档。
- 已有执行案件在办理过程中进入终本，应通过详情页状态推进，不应另起一案。
- 当前方案没有把 TERMINATION_MANAGEMENT 抬升为新的 currentProcedureNode，也没有把终本续管做成 execution 之外的新类型。

## 本次 smoke 依据

- smoke 文件：[legalcoop-api-node/smoke_phase2_nonlit_ui_create.mjs](../../legalcoop-api-node/smoke_phase2_nonlit_ui_create.mjs)
- 过滤场景：STAGE_PROCESS_EXECUTION_ACTIVE_POST_TERMINATION_MANAGING_CREATE_SMOKE
- 本轮实际执行结果包含两个样本：
  - 终本续管目标样本：CASE-F8VBZEFN / A2026050070
  - 普通执行控制样本：CASE-TCT5AYNK / A2026050071

## 终本续管目标样本结果

- caseId：CASE-F8VBZEFN
- caseNo：A2026050070
- currentProcedureNode = EXECUTION_ACTIVE
- mainStatusCode = POST_TERMINATION_THIS_TIME_MANAGING
- lawyerEntryStageCode = POST_TERMINATION_THIS_TIME_MANAGING_ENTRY
- caseCategory = EXECUTION
- execution = true
- terminated = true
- 执行法院已保存：UI Smoke Post-Termination Court
- 原执行案号已保存：UI-SMOKE-POST-TERM-CASE-2026-001
- 未因缺少完整 legalBasis 阻断创建
- legalBasis.docNo 为空
- legalBasis.docName 为空

## 普通执行控制样本结果

- caseId：CASE-TCT5AYNK
- caseNo：A2026050071
- mainStatusCode = FIRST_ENFORCEMENT
- lawyerEntryStageCode = FIRST_ENFORCEMENT_ENTRY
- caseCategory = EXECUTION
- execution = true
- terminated = false

## 列表归属结论

- 终本续管目标样本已确认同时进入 execution 与 terminated。
- 普通 FIRST_ENFORCEMENT 控制样本已确认进入 execution，且未误入 terminated。
- 本轮明确不接受把 terminated 从 execution 中排除的实现方式。
- 本轮明确不接受把终本续管改造成 execution 之外新类型的实现方式。

## 详情页验收结果

- 详情页可正常打开。
- 未跳登录。
- 未白屏。
- 未出现错误卡。
- 无 Vue warning。
- 无 pageerror。
- 无 API 4xx / 5xx。
- 无 [object Object]。
- 能看到终本治理相关工作区文本。
- 能看到执行主程序上下文入口。

## 等价值字段说明

- 当前没有直接的 executionPhasePreset 字段。
- 本轮终本续管语义通过以下等价值字段完成验收：
  - intakeSnapshot.compatDerivedMainStatusCode = POST_TERMINATION_THIS_TIME_MANAGING
  - intakeSnapshot.compatDerivedAgencyStage = POST_TERMINATION_THIS_TIME_MANAGING
  - intakeSnapshot.config.agencyStage = POST_TERMINATION_THIS_TIME_MANAGING
- 这不是失败项，而是当前阶段的兼容表达。
- 后续是否新增 executionPhasePreset，应另行评估；不在本轮处理范围内。

## 已知限制

- 详情接口当前未返回 currentTrackCode，所以本轮 smoke 未对 currentTrackCode 做强断言。
- 本轮以 currentProcedureNode、caseCategory、mainStatusCode、列表归属和详情工作区文本作为等价验收锚点。
- 本轮没有把 smoke 绑定到整包 vue-tsc 全绿。
- [legalcoop-web/src/views/CaseDetailIATabView.vue](../../legalcoop-web/src/views/CaseDetailIATabView.vue) 当前未阻断本轮 smoke，且本轮未在该文件复现阻断性诊断问题。

## 后续建议

- 暂不继续扩“恢复执行中”新建入口。
- 暂不继续扩“终结执行后”新建入口。
- 如果后续要做恢复执行，应先区分两层语义：
  - 恢复执行准备：仍属于终本续管治理状态
  - 恢复执行中：法院已受理恢复执行，应切到 RESTORED_ENFORCEMENT
- 如果后续要正式引入 executionPhasePreset，应先补字段字典与兼容迁移，不要直接替换当前 compatDerived 字段。

## 文档化结论

- 本轮已形成“阶段代理 + 终本续管案件”轻量预设入口的可追溯验收基线。
- 本轮结论明确记录：未新增 TERMINATION_MANAGEMENT currentProcedureNode。
- 本轮结论明确记录：终本续管维持 execution + terminated 双归属。
- 本轮结论明确记录：普通 FIRST_ENFORCEMENT 控制样本未误入 terminated。

## 相关资料

- [reports/case-create-phase2/2026-05-19-stage-baseline-acceptance.md](2026-05-19-stage-baseline-acceptance.md)
- [reports/case-create-phase2/2026-05-21-currentProcedureNode-baseline-matrix.md](2026-05-21-currentProcedureNode-baseline-matrix.md)
- [reports/case-list-semantics/2026-05-20-execution-terminated-fixed-fixture-acceptance.md](../case-list-semantics/2026-05-20-execution-terminated-fixed-fixture-acceptance.md)
- [reports/case-list-semantics/2026-05-20-execution-terminated-limited-live-acceptance.md](../case-list-semantics/2026-05-20-execution-terminated-limited-live-acceptance.md)
- [legalcoop-api-node/smoke_phase2_nonlit_ui_create.mjs](../../legalcoop-api-node/smoke_phase2_nonlit_ui_create.mjs)