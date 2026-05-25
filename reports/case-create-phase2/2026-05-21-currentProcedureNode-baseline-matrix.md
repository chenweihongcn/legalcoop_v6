# currentProcedureNode 总体基线矩阵

日期：2026-05-21
环境：基于现有本地 true-backend 验收记录、生产展示热修记录、execution / terminated 列表验收记录整理
目的：把当前已经验证的 currentProcedureNode、代理范围、程序类型、兼容状态、代表 smoke、代表 caseId、未覆盖边界收口成一张保护线矩阵，供后续扩展前对照
状态：文档整理完成；不改模型，不改业务代码，不新增 migration 或数据库结构

## 适用说明

- 本矩阵只整理当前已经被验收记录覆盖的基线，不重新设计 currentProcedureNode 模型。
- 矩阵中的兼容 mainStatusCode / lawyerEntryStageCode / caseCategory，指当前 create -> detail -> current-status 链路中已经被验证的兼容映射口径。
- FRONTEND_ACTIVE 与 SPECIAL_SERVICE_ACTIVE 的代表 caseId，沿用五节点 matrix 首轮执行顺序，对应 [legalcoop-api-node/smoke_phase2_submit_matrix.mjs](../../legalcoop-api-node/smoke_phase2_submit_matrix.mjs) 的场景顺序和 [2026-05-19-stage-baseline-acceptance.md](2026-05-19-stage-baseline-acceptance.md) 中的生成案件顺序。
- PRE_EXECUTION_READY / EXECUTION_ACTIVE 除了新建案件链路 matrix，还补充参考了 currentProcedureNode 展示优先级生产热修记录和 execution / terminated 列表固定样本验收记录，用于说明列表 / 展示层的稳定边界。

## 总体基线矩阵

| currentProcedureNode | 中文业务名称 | 已验证 agencyScope | 已验证程序类型 / subtype | 兼容 mainStatusCode | 兼容 lawyerEntryStageCode | caseCategory | legalBasis 是否必填 | 执行法院 / 执行案号是否出现 | 代表 smoke 或验收方式 | 代表 caseId / caseNo | 当前基线结论 | 明确未覆盖边界 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| FRONTEND_ACTIVE | 前端处置 / 尚未立案 | FULL_PROCESS | 无独立 subtype；当前仍处前端准备阶段，尚未进入正式非诉 / 诉讼 / 仲裁 / 执行程序 | PRE_PROCEDURE_NOT_STARTED | PRE_PROCEDURE_NOT_STARTED_ENTRY | LITIGATION_EXECUTION | 否 | 不出现 | phase2 submit matrix：full_frontend_active；生产展示热修中的 legacy fallback 复验 | CASE-59S7HV7B / A2026050001（五节点 matrix 顺序样本）<br>CASE-KP2C89UQ / A2026050004（生产 fallback 样本） | 前端兼容节点基线已形成；可作为所有正式程序节点之前的保底入口与展示 fallback 保护线 | STAGE_PROCESS / MATTER_PROCESS 的 FRONTEND_ACTIVE 未单列验收；不等于诉讼中、非诉中、仲裁中、待申请执行或已进入执行程序 |
| NONLITIGATION_ACTIVE | 非诉程序中 | STAGE_PROCESS；FULL_PROCESS（代表场景） | STAGE_PROCESS：PAYMENT_ORDER、JUDICIAL_CONFIRMATION、SECURITY_REALIZATION、NOTARIZED_DEBT_EXEC<br>FULL_PROCESS：PAYMENT_ORDER 代表场景 | PRE_PROCEDURE_ONGOING | PRE_PROCEDURE_ONGOING_ENTRY | NON_LITIGATION_EXECUTION | 否 | 不出现 | Phase 2B-2D 真实 UI smoke；Phase 2D FULL_PROCESS 代表场景；currentProcedureNode 展示优先级生产热修复验 | CASE-FUXP3T2M / A2026050044（阶段代理支付令回归）<br>CASE-978S22A3 / A2026050021（全流程支付令代表场景）<br>CASE-QVWPUW5G / A2026050108（生产展示样本） | 已形成 NONLITIGATION_ACTIVE 双代理范围基线：STAGE_PROCESS 四个 subtype 全通过，FULL_PROCESS 下 PAYMENT_ORDER 代表场景通过；列表 / 详情展示优先级已生产复验通过 | FULL_PROCESS 下 JUDICIAL_CONFIRMATION / SECURITY_REALIZATION / NOTARIZED_DEBT_EXEC 未覆盖；nonlit proceeding 自动创建未覆盖；nonlit_to_execution 未覆盖 |
| LITIGATION_ACTIVE | 诉讼中 | STAGE_PROCESS；FULL_PROCESS（代表场景） | STAGE_PROCESS：CIVIL_FIRST_INSTANCE、CIVIL_SECOND_INSTANCE、CIVIL_RETRIAL（正式民事再审）<br>FULL_PROCESS：CIVIL_FIRST_INSTANCE | PRE_PROCEDURE_ONGOING | PRE_PROCEDURE_ONGOING_ENTRY | LITIGATION_EXECUTION | 否 | 不出现 | Phase 3A-3D 真实 UI smoke 与回归复验 | CASE-VCQSSGGR / A2026050043（阶段代理民事一审回归）<br>CASE-GJB8Z7FR / A2026050029（阶段代理民事二审）<br>CASE-4SG6LJBY / A2026050032（阶段代理正式民事再审）<br>CASE-4ENX3B7U / A2026050035（全流程民事一审） | 已形成四个已验证组合的诉讼基线，但仍属于按 subtype 逐步扩展后的阶段性收口，不等于 litigation 全量覆盖 | FULL_PROCESS + CIVIL_SECOND_INSTANCE / CIVIL_RETRIAL 未覆盖；行政诉讼未覆盖；刑事诉讼未覆盖；诉讼程序角色 UI 未覆盖；litigation proceeding 自动创建未覆盖；原审信息强制录入未覆盖；申请再审服务未覆盖 |
| ARBITRATION_ACTIVE | 仲裁中 | STAGE_PROCESS | COMMERCIAL_ARBITRATION | PRE_PROCEDURE_ONGOING | PRE_PROCEDURE_ONGOING_ENTRY | ARBITRATION_EXECUTION | 否 | 不出现 | Phase 4A 真实 UI smoke | CASE-GL66LXK7 / A2026050055 | 当前仅形成 Phase 4A 民商事仲裁最小切片基线；已验证 create、detail、current-status、详情页打开与无异常展示 | FULL_PROCESS + ARBITRATION_ACTIVE 未覆盖；MATTER_PROCESS + ARBITRATION_ACTIVE 未覆盖；劳动仲裁未覆盖；涉外 / 国际商事仲裁未覆盖；网络仲裁 / 批量仲裁未覆盖；仲裁转执行未覆盖；arbitration proceeding 自动创建未覆盖；仲裁机构 / 仲裁案号强制录入未覆盖 |
| PRE_EXECUTION_READY | 待申请执行 / 执行准备 | STAGE_PROCESS | 无独立 subtype；已有执行依据，当前目标为申请法院强制执行准备，尚未进入法院执行程序 | PRE_EXECUTION | PRE_EXECUTION_ENTRY | EXECUTION | 是 | 不出现；执行法院 / 执行案号应为空 | phase2 submit matrix + 浏览器回归；currentProcedureNode 展示优先级生产热修复验 | CASE-E2LXFAT2 / A2026050052（create 基线回归）<br>CASE-5LLB5S9S / A2026050066（生产展示样本） | 执前准备基线已稳定；legalBasis 为必填执行依据；执行法院 / 执行案号保持为空；Phase 4A 伴随修复中 create 响应挂住问题已回归通过 | FULL_PROCESS + PRE_EXECUTION_READY 未单列 create 基线验收；TERMINATION_MANAGEMENT 未作为独立节点纳入；执行申请后续更细分状态未作为新建页独立节点展开 |
| EXECUTION_ACTIVE | 已进入执行程序 | STAGE_PROCESS（create 基线）；execution / terminated 列表固定样本补充验证 | create 基线：首次执行入口；终本续管轻量预设入口<br>列表固定样本补充：RESTORED_ENFORCEMENT、POST_TERMINATION_THIS_TIME_MANAGING、POST_TERMINATED_EXECUTION | FIRST_ENFORCEMENT（create 基线）<br>POST_TERMINATION_THIS_TIME_MANAGING（终本续管轻量预设）<br>列表固定样本已补充覆盖 RESTORED_ENFORCEMENT、POST_TERMINATION_THIS_TIME_MANAGING、POST_TERMINATED_EXECUTION 的 execution / terminated 透镜语义 | FIRST_ENFORCEMENT_ENTRY（create 基线）<br>POST_TERMINATION_THIS_TIME_MANAGING_ENTRY（终本续管轻量预设） | EXECUTION | create 基线：是<br>终本续管轻量预设：否 | 出现；执行法院 / 执行案号应与执行阶段保持一致 | phase2 submit matrix + 浏览器回归；execution / terminated 固定样本重验收；currentProcedureNode 展示优先级生产热修复验；终本续管轻量预设创建 smoke | CASE-TFJTERTE / A2026050053（create 基线回归）<br>CASE-F8VBZEFN / A2026050070（终本续管轻量预设）<br>CASE-XFEQ8RV9 / A2026050010、CASE-FV65WTYM / A2026050011、CASE-L3NBE2V4 / A2026050012、CASE-N3JJN7TM / A2026050013（execution / terminated 固定样本）<br>CASE-P9SWEMTT / A2026050063（生产展示样本） | 执行程序入口基线已稳定；2026-05-21 已补充 STAGE_PROCESS + EXECUTION_ACTIVE 下的终本续管轻量预设验收，保持 currentProcedureNode=EXECUTION_ACTIVE、caseCategory=EXECUTION，并通过 POST_TERMINATION_THIS_TIME_MANAGING / POST_TERMINATION_THIS_TIME_MANAGING_ENTRY 表达终本续管语义；execution / terminated 双归属已验收通过 | FULL_PROCESS + EXECUTION_ACTIVE 未单列 create 基线验收；TERMINATION_MANAGEMENT 仍未作为独立节点纳入；当前只开放 FIRST_ENFORCEMENT 与终本续管轻量预设，不开放恢复执行中 / 终结执行后为新建入口 |
| SPECIAL_SERVICE_ACTIVE | 专项服务中 | MATTER_PROCESS | 单一事项代理；无独立程序 subtype，依赖 agencyMatter | PRE_PROCEDURE_NOT_STARTED | PRE_PROCEDURE_NOT_STARTED_ENTRY | LITIGATION_EXECUTION | 否 | 不出现 | phase2 submit matrix：matter_special_service_active | CASE-L6XKQUC6 / A2026050005（五节点 matrix 顺序样本） | 单一事项 / 无独立程序节点基线已形成；用于 matter-only 路径，不应伪造诉讼、仲裁或执行状态 | 不应被扩写为诉讼中、仲裁中、待申请执行或已进入执行程序；事项精细化角色 / 事项级专门 UI 未在本轮矩阵内展开 |

## 节点专项说明

### NONLITIGATION_ACTIVE

- 当前已验证：STAGE_PROCESS 下四个 subtype 全部通过真实 UI smoke；FULL_PROCESS 下 PAYMENT_ORDER 代表场景通过真实 UI smoke。
- 当前未覆盖：FULL_PROCESS 下其他 subtype、nonlit proceeding 自动创建、nonlit_to_execution。
- 生产展示侧已额外复验：NONLITIGATION_ACTIVE 案件列表、详情头部和非诉 IA 不再残留“前置程序进行中介入”旧兼容文案，样本为 CASE-QVWPUW5G / A2026050108。

### LITIGATION_ACTIVE

- 当前已验证：STAGE_PROCESS + CIVIL_FIRST_INSTANCE、STAGE_PROCESS + CIVIL_SECOND_INSTANCE、STAGE_PROCESS + CIVIL_RETRIAL、FULL_PROCESS + CIVIL_FIRST_INSTANCE。
- 当前未覆盖：FULL_PROCESS + CIVIL_SECOND_INSTANCE / CIVIL_RETRIAL、行政诉讼、刑事诉讼、诉讼程序角色 UI、litigation proceeding 自动创建、原审信息强制录入。
- 其中 CIVIL_RETRIAL 当前只表示法院已经裁定或决定进入正式再审程序，不包括申请再审服务。

### ARBITRATION_ACTIVE

- 当前已验证：STAGE_PROCESS + COMMERCIAL_ARBITRATION。
- 当前未覆盖：FULL_PROCESS + 仲裁中、MATTER_PROCESS + 仲裁中、劳动仲裁、涉外 / 国际商事仲裁、网络仲裁 / 批量仲裁、仲裁转执行、arbitration proceeding 自动创建、仲裁机构 / 仲裁案号强制录入。
- 当前结论只代表 Phase 4A 民商事仲裁最小切片，不应外推为“仲裁节点整体已覆盖”。

### PRE_EXECUTION_READY / EXECUTION_ACTIVE

- PRE_EXECUTION_READY：legalBasis 为必填执行依据；执行法院 / 执行案号应为空；生产展示样本 A2026050066 已保持“待申请执行 / 执行准备”。
- EXECUTION_ACTIVE：legalBasis 为必填执行依据；执行法院 / 执行案号应出现并与执行阶段一致；生产展示样本 A2026050063 仍保持“已进入执行程序”。
- 2026-05-21 已补充 STAGE_PROCESS + EXECUTION_ACTIVE 下的“终本续管案件”轻量预设入口验收；该入口仍属于 EXECUTION_ACTIVE 内部状态，不新增 TERMINATION_MANAGEMENT currentProcedureNode，不脱离 EXECUTION caseCategory。
- 终本续管轻量预设的兼容表达为 POST_TERMINATION_THIS_TIME_MANAGING / POST_TERMINATION_THIS_TIME_MANAGING_ENTRY；新建后应同时进入 execution 与 terminated 视图。
- Phase 4A 伴随修复已确认：PRE_EXECUTION_READY / EXECUTION_ACTIVE 在 create COMMIT 后不再同步回读 loadCaseDetailDto，因此创建后响应阶段卡住的问题已通过 CASE-E2LXFAT2 / A2026050052 与 CASE-TFJTERTE / A2026050053 回归验证。
- execution / terminated 列表固定样本已补充验证 execution 透镜对 FIRST_ENFORCEMENT、RESTORED_ENFORCEMENT、POST_TERMINATION_THIS_TIME_MANAGING、POST_TERMINATED_EXECUTION 的归属；这部分是列表 / 透镜语义补充，不等于新建页已开放这些后续状态为独立建档入口。

### SPECIAL_SERVICE_ACTIVE

- 用于单一事项 / 无独立程序节点。
- 其存在价值是承载 MATTER_PROCESS 的 matter-only 路径，不应伪造诉讼、仲裁、执行状态。
- 当前未把 SPECIAL_SERVICE_ACTIVE 扩展为诉讼程序角色、仲裁程序角色或执行程序角色入口。

## 当前保护线判断

### 已形成相对稳定基线的节点

- FRONTEND_ACTIVE：作为前端准备 / fallback 入口，兼容状态与展示 fallback 已稳定。
- NONLITIGATION_ACTIVE：在当前已验证边界内，已形成 STAGE_PROCESS 四 subtype + FULL_PROCESS PAYMENT_ORDER 代表场景的双代理范围基线。
- PRE_EXECUTION_READY：执前准备链路、legalBasis 规则、执行字段为空边界、create 回应稳定性已经形成基线。
- EXECUTION_ACTIVE：执行入口链路、legalBasis 与执行字段边界、列表固定样本语义已形成基线。
- SPECIAL_SERVICE_ACTIVE：matter-only 路径基线已形成。

### 仍属于最小切片或渐进扩展基线的节点

- LITIGATION_ACTIVE：虽然已覆盖 4 个已验证组合，但整体仍属于逐 subtype 渐进扩展后的阶段性基线，不应视为 litigation 全量覆盖。
- ARBITRATION_ACTIVE：当前仍只是 Phase 4A 的民商事仲裁最小切片。

## 是否建议下一步暂停节点扩展

建议先暂停继续增加新节点，先评估以下两个方向，再决定下一轮业务实现顺序：

1. FULL_PROCESS + ARBITRATION_ACTIVE
2. EXECUTION_ACTIVE 下后段状态的兼容表达与验收沉淀（非新 currentProcedureNode）

原因：

- 当前七节点里，真正还处于“最小切片”状态的核心缺口是仲裁在 FULL_PROCESS 下的承接方式，以及执行后段兼容状态是否需要更清晰的字段化表达。
- 2026-05-21 的终本续管轻量预设验收已经确认：当前不需要新增 TERMINATION_MANAGEMENT 节点，也不应把终本续管从 EXECUTION_ACTIVE 家族中拆出去。
- 在这两个方向没有先完成方案与字段边界评估前，继续横向增加新节点，容易让 currentProcedureNode 的兼容矩阵继续膨胀，而保护线文档先失去判定力。
- 现在更适合先用本矩阵作为冻结面，审查 FULL_PROCESS + ARBITRATION_ACTIVE 与 execution 后段 compat 字段的业务口径、列表展示语义与 smoke 入口，再进入下一轮代码实现。

## 参考资料

- [reports/case-create-phase2/2026-05-19-stage-baseline-acceptance.md](2026-05-19-stage-baseline-acceptance.md)
- [reports/case-create-phase2/2026-05-21-post-termination-create-smoke.md](2026-05-21-post-termination-create-smoke.md)
- [reports/case-list-semantics/2026-05-20-current-procedure-display-priority-production-hotfix-release.md](../case-list-semantics/2026-05-20-current-procedure-display-priority-production-hotfix-release.md)
- [reports/case-list-semantics/2026-05-20-execution-terminated-fixed-fixture-acceptance.md](../case-list-semantics/2026-05-20-execution-terminated-fixed-fixture-acceptance.md)
- [reports/case-list-semantics/2026-05-20-execution-terminated-test-live-version-check-and-reacceptance.md](../case-list-semantics/2026-05-20-execution-terminated-test-live-version-check-and-reacceptance.md)
- [reports/case-list-semantics/2026-05-20-execution-terminated-limited-live-acceptance.md](../case-list-semantics/2026-05-20-execution-terminated-limited-live-acceptance.md)
- [legalcoop-api-node/smoke_phase2_submit_matrix.mjs](../../legalcoop-api-node/smoke_phase2_submit_matrix.mjs)
- [legalcoop-api-node/smoke_phase2_nonlit_ui_create.mjs](../../legalcoop-api-node/smoke_phase2_nonlit_ui_create.mjs)
- [legalcoop-web/src/utils/case-display-semantics.ts](../../legalcoop-web/src/utils/case-display-semantics.ts)
