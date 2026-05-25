# 新建案件流程第二阶段基线验收记录

日期：2026-05-19（2026-05-20 补记 Phase 3A / CONFIG step 回退基线；2026-05-21 补记 Phase 3B 民事二审最小扩展、Phase 3C 民事再审最小扩展、Phase 3D 全流程民事一审最小切片、Phase 4A ARBITRATION_ACTIVE 民商事仲裁最小切片、Phase 4B FULL_PROCESS + ARBITRATION_ACTIVE 民商事仲裁最小切片）
环境：本地 true-backend 验证链路（15432 DB 隧道 + 3000 backend + 5173 frontend）
范围：新建案件入口口径已从“代理范围下挂执行依据状态”调整为“代理范围 + 当前程序节点”；本阶段固化 currentProcedureNode 七节点基线、Phase 2B-2D 非诉 UI 基线、Phase 3A 的 LITIGATION_ACTIVE 民事一审最小基线、Phase 3B 的 LITIGATION_ACTIVE 民事二审最小扩展基线、Phase 3C 的 LITIGATION_ACTIVE 民事再审最小扩展基线、Phase 3D 的 FULL_PROCESS + LITIGATION_ACTIVE 民事一审最小切片基线、Phase 4A 的 STAGE_PROCESS + ARBITRATION_ACTIVE 民商事仲裁最小切片基线、Phase 4B 的 FULL_PROCESS + ARBITRATION_ACTIVE 民商事仲裁最小切片基线、CONFIG 阶段“第二步返回第一步修改建档通道”最小交互修复验收，以及 full-chain / UI smoke 分层保护线。其中 NONLITIGATION_ACTIVE 已形成“双代理范围最小基线”：STAGE_PROCESS 下四个 subtype 全部通过真实 UI smoke，FULL_PROCESS 下 PAYMENT_ORDER 代表场景通过真实 UI smoke；LITIGATION_ACTIVE 当前纳入四个已验证最小代表场景：STAGE_PROCESS + CIVIL_FIRST_INSTANCE、STAGE_PROCESS + CIVIL_SECOND_INSTANCE、STAGE_PROCESS + CIVIL_RETRIAL、FULL_PROCESS + CIVIL_FIRST_INSTANCE；ARBITRATION_ACTIVE 当前纳入两个已验证最小代表场景：STAGE_PROCESS + COMMERCIAL_ARBITRATION、FULL_PROCESS + COMMERCIAL_ARBITRATION；CONFIG step 可回退能力的 package 入口已独立执行并通过，自动化基线 v1 已完全闭环；不扩展后续节点与模型重构范围。
状态：currentProcedureNode 七节点基线、NONLITIGATION_ACTIVE 非诉双代理范围最小基线、Phase 3A 的 LITIGATION_ACTIVE 民事一审最小基线、Phase 3B 的 LITIGATION_ACTIVE 民事二审最小扩展基线、Phase 3C 的 LITIGATION_ACTIVE 民事再审最小扩展基线、Phase 3D 的 FULL_PROCESS + LITIGATION_ACTIVE 民事一审最小切片基线、Phase 4A 的 STAGE_PROCESS + ARBITRATION_ACTIVE 民商事仲裁最小切片基线、Phase 4B 的 FULL_PROCESS + ARBITRATION_ACTIVE 民商事仲裁最小切片基线，以及 CONFIG step 可回退能力自动化保护线 v1 已完成 package 入口独立执行与闭环验证，可作为下一轮扩展前保护线

## 本轮结论

- 新建案件主入口口径已切换为“代理范围 + 当前程序节点”。
- 当前 currentProcedureNode 已验证节点包括：FRONTEND_ACTIVE、NONLITIGATION_ACTIVE、LITIGATION_ACTIVE、ARBITRATION_ACTIVE、PRE_EXECUTION_READY、EXECUTION_ACTIVE、SPECIAL_SERVICE_ACTIVE。
- NONLITIGATION_ACTIVE 已开放真实 UI 的“非诉程序类型”选择入口，当前开放 4 个 subtype：PAYMENT_ORDER（支付令）、JUDICIAL_CONFIRMATION（司法确认 / 确认调解协议）、SECURITY_REALIZATION（实现担保物权）、NOTARIZED_DEBT_EXEC（公证赋强）。
- STAGE_PROCESS + NONLITIGATION_ACTIVE：四个 subtype 已全部通过真实 UI smoke。
- FULL_PROCESS + NONLITIGATION_ACTIVE：PAYMENT_ORDER 代表场景已通过真实 UI smoke；当前不声明 FULL_PROCESS 下四个 subtype 已全量覆盖。
- Phase 3A 已打通一个诉讼最小代表场景：STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE，并已通过真实 UI smoke。
- Phase 3B 已在不改模型、不改数据库的前提下，最小打通：STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_SECOND_INSTANCE，并已通过真实 UI smoke。
- Phase 3C 已在不改模型、不改数据库的前提下，最小打通：STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_RETRIAL，并已通过真实 UI smoke；其中“民事再审”仅指法院已经裁定或决定进入正式再审程序，不包括申请再审服务。
- Phase 3D 已在不改数据库结构、不新增 migration 的前提下，最小打通：FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE，并已通过真实 UI smoke。
- Phase 4A 已在不改数据库结构、不新增 migration 的前提下，最小打通：STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION，并已通过真实 UI smoke。
- Phase 4B 已在不改数据库结构、不新增 migration 的前提下，最小打通：FULL_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION，并已通过真实 UI smoke。
- LITIGATION_ACTIVE 已验证基线当前包括：STAGE_PROCESS + CIVIL_FIRST_INSTANCE、STAGE_PROCESS + CIVIL_SECOND_INSTANCE、STAGE_PROCESS + CIVIL_RETRIAL（正式民事再审程序）、FULL_PROCESS + CIVIL_FIRST_INSTANCE。
- ARBITRATION_ACTIVE 已验证基线当前包括：STAGE_PROCESS + COMMERCIAL_ARBITRATION、FULL_PROCESS + COMMERCIAL_ARBITRATION。
- baseStatus 已降级为兼容 / 派生字段，不再作为用户主选入口；当前 UI/提交主入口应以 agencyScope + currentProcedureNode 为准。
- preProcedureTypeCode 已贯通 UI 选择、payload、intakeSnapshot、detail DTO、current-status 五层链路；第五节点代表场景已验证 preProcedureTypeCode=PAYMENT_ORDER 正常回显。
- legalBasis 继续作为通用执行依据，不等同于法院文书；作出机构与执行法院继续保持分离。
- 当前仍不强制创建 nonlit proceeding；currentTrackCode 仍暂沿用 FRONTEND；legalBasis 仍默认不强制；executionCourt / executionCaseNo 在第五节点代表场景中继续保持为空。
- 当前仍不扩 FULL_PROCESS + CIVIL_SECOND_INSTANCE / CIVIL_RETRIAL、MATTER_PROCESS + ARBITRATION_ACTIVE、MATTER_PROCESS + LITIGATION_ACTIVE、申请再审服务、劳动仲裁、涉外 / 国际商事仲裁、网络仲裁 / 批量仲裁、仲裁转执行、行政诉讼、刑事诉讼，也不引入诉讼 / 仲裁程序角色 UI、proceeding 自动创建、原审信息强制录入、仲裁机构 / 仲裁案号强制录入、数据库 / migration、导入模块。
- 普通调解、谈判、发函、证据整理、债权确认仍不属于 NONLITIGATION_ACTIVE。
- 一旦形成可执行依据，应进入 PRE_EXECUTION_READY 或 EXECUTION_ACTIVE，而不再停留在 NONLITIGATION_ACTIVE。
- 已保留两条 smoke 分层：full-chain matrix 用于 currentProcedureNode 业务矩阵保护，UI smoke 用于 NONLITIGATION_ACTIVE 在 STAGE_PROCESS 下的四个 subtype、FULL_PROCESS 下 PAYMENT_ORDER 代表场景，以及 Phase 3A / Phase 3B / Phase 3C / Phase 3D / Phase 4A / Phase 4B 的 STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE / CIVIL_SECOND_INSTANCE / CIVIL_RETRIAL、FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE、STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION、FULL_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION，以及 PRE_EXECUTION_READY / EXECUTION_ACTIVE 保护线真实 UI 选择链路保护。

## Smoke 运行方式

- 执行目录：[legalcoop-api-node](../../legalcoop-api-node)
- 推荐顺序 1：npm.cmd run smoke:case:phase2:full-chain
- 推荐顺序 2：npm.cmd run smoke:case:phase2:nonlit-ui
- 聚合入口：npm.cmd run smoke:case:phase2:all
- Phase 3A 过滤场景：node smoke_phase2_nonlit_ui_create.mjs PHASE3A_LIT_STAGE_CIVIL_FIRST_INSTANCE
- Phase 3B 过滤场景：node smoke_phase2_nonlit_ui_create.mjs PHASE3B_LIT_STAGE_CIVIL_SECOND_INSTANCE
- Phase 3C 过滤场景：node smoke_phase2_nonlit_ui_create.mjs PHASE3C_LIT_STAGE_CIVIL_RETRIAL
- Phase 3D 过滤场景：node smoke_phase2_nonlit_ui_create.mjs PHASE3D_FULL_LIT_CIVIL_FIRST_INSTANCE
- Phase 4A 过滤场景：node smoke_phase2_nonlit_ui_create.mjs PHASE4A_STAGE_ARBITRATION_ACTIVE_COMMERCIAL_ARBITRATION
- Phase 4B 过滤场景：node smoke_phase2_nonlit_ui_create.mjs PHASE4B_FULL_ARBITRATION_ACTIVE_COMMERCIAL_ARBITRATION
- 执前保护线：node smoke_phase2_nonlit_ui_create.mjs STAGE_PROCESS_PRE_EXECUTION_READY
- 执行保护线：node smoke_phase2_nonlit_ui_create.mjs STAGE_PROCESS_EXECUTION_ACTIVE
- 五节点 matrix 脚本：[legalcoop-api-node/smoke_phase2_submit_matrix.mjs](../../legalcoop-api-node/smoke_phase2_submit_matrix.mjs)
- 非诉 / Phase 3A-4A UI 脚本：[legalcoop-api-node/smoke_phase2_nonlit_ui_create.mjs](../../legalcoop-api-node/smoke_phase2_nonlit_ui_create.mjs)
- package 入口：[legalcoop-api-node/package.json](../../legalcoop-api-node/package.json)

## 前置条件

- 15432 数据库隧道可用。
- 3000 backend 可用。
- 5173 frontend 可用。

## 本阶段已通过场景

- FULL_PROCESS + FRONTEND_ACTIVE
- STAGE_PROCESS + NONLITIGATION_ACTIVE + PAYMENT_ORDER
- STAGE_PROCESS + NONLITIGATION_ACTIVE + JUDICIAL_CONFIRMATION
- STAGE_PROCESS + NONLITIGATION_ACTIVE + SECURITY_REALIZATION
- STAGE_PROCESS + NONLITIGATION_ACTIVE + NOTARIZED_DEBT_EXEC
- FULL_PROCESS + NONLITIGATION_ACTIVE + PAYMENT_ORDER
- STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE
- STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_SECOND_INSTANCE
- STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_RETRIAL
- FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE
- STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION
- FULL_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION
- STAGE_PROCESS + PRE_EXECUTION_READY
- STAGE_PROCESS + EXECUTION_ACTIVE
- MATTER_PROCESS + SPECIAL_SERVICE_ACTIVE

## 本次实测生成案件

- 五节点 matrix：CASE-59S7HV7B / A2026050001
- 五节点 matrix：CASE-9JDHJFS5 / A2026050002
- 五节点 matrix：CASE-YMH85EKJ / A2026050003
- 五节点 matrix：CASE-QKUQM3AG / A2026050004
- 五节点 matrix：CASE-L6XKQUC6 / A2026050005
- Phase 2B UI smoke：CASE-KWK2VD38 / A2026050010
- Phase 2D FULL_PROCESS 代表场景：CASE-978S22A3 / A2026050021
- Phase 2D 聚合 smoke 中再次生成：CASE-L67V8DZZ / A2026050026
- Phase 3A STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-G5A5HYSX / A2026050016
- Phase 3B STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_SECOND_INSTANCE：CASE-GJB8Z7FR / A2026050029
- Phase 3A 回归复验 STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-YZZ5QJ36 / A2026050030
- Phase 3C STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_RETRIAL：CASE-4SG6LJBY / A2026050032
- Phase 3C 回归复验 STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-VSH4LT6T / A2026050033
- Phase 3C 回归复验 STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_SECOND_INSTANCE：CASE-HD8JCPXK / A2026050034
- Phase 3D FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-4ENX3B7U / A2026050035
- Phase 3D 回归复验 STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-MSKJU6GP / A2026050036
- Phase 3D 回归复验 STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_SECOND_INSTANCE：CASE-Q37SWFPC / A2026050037
- Phase 3D 回归复验 STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_RETRIAL：CASE-8X7M68JE / A2026050038
- Phase 4A 回归复验 STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-VCQSSGGR / A2026050043
- Phase 4A 回归复验 STAGE_PROCESS + NONLITIGATION_ACTIVE + PAYMENT_ORDER：CASE-FUXP3T2M / A2026050044
- Phase 4A 回归复验 STAGE_PROCESS + PRE_EXECUTION_READY：CASE-E2LXFAT2 / A2026050052
- Phase 4A 回归复验 STAGE_PROCESS + EXECUTION_ACTIVE：CASE-TFJTERTE / A2026050053
- Phase 4A STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION：CASE-GL66LXK7 / A2026050055
- Phase 4B FULL_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION：CASE-D283C6TM / A2026050056
- Phase 4B FULL_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION 复验：CASE-P4T6MPBP / A2026050057
- Phase 4B 回归样本 STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION：CASE-36GJRQYV / A2026050058
- Phase 4B 回归样本 FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-Q5HXAS7D / A2026050059
- Phase 4B 回归样本 STAGE_PROCESS + PRE_EXECUTION_READY：CASE-DNPRLT6R / A2026050060
- Phase 4B 回归样本 STAGE_PROCESS + EXECUTION_ACTIVE：CASE-SDK33WA4 / A2026050062
- Phase 4B safety rerun FULL_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION：CASE-RBTV3WUC / A2026050063
- Phase 4B safety rerun STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION：CASE-94PM8X7S / A2026050064
- Phase 4B safety rerun FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-5RWYL99Z / A2026050065
- CASE-KWK2VD38 的案号已按数据库实查核对为 A2026050010，不是文档笔误；该记录属于 tenant_slug=test，而本轮五节点 matrix 使用 tenant_slug=test1，案号差异来自不同租户 / 数据状态下的序列推进，不应强行改写为 A2026050110。

## Full-Chain Smoke 断言范围

- create 返回真实 caseId / caseNo。
- detail API 返回 200。
- current-status API 返回 200。
- detail DTO 回显 agencyScope、baseStatus、agencyStage、agencyMatter、autoCaseTrack。
- current-status 回显 mainStatusCode、lawyerEntryStageCode。
- legalBasis 与 executionCourt / executionCaseNo 符合场景预期。
- 详情页可打开。
- 不跳登录。
- 不进入错误页。
- 无 API 4xx / 5xx。
- 无明显 Vue warning。
- 页面不出现 [object Object]。

## STAGE_PROCESS 非诉代表场景实测断言结果

- create 成功。
- detail API 返回 200。
- current-status API 返回 200。
- detail.currentProcedureNode = NONLITIGATION_ACTIVE。
- detail.agencyScope = STAGE_PROCESS。
- detail.agencyStage = PRE_PROCEDURE_ONGOING。
- detail.caseCategory = NON_LITIGATION_EXECUTION。
- detail.preProcedureTypeCode = PAYMENT_ORDER。
- current-status.mainStatusCode = PRE_PROCEDURE_ONGOING。
- current-status.lawyerEntryStageCode = PRE_PROCEDURE_ONGOING_ENTRY。
- current-status.preProcedureTypeCode = PAYMENT_ORDER。
- legalBasis 不强制，代表场景中保持为空。
- executionCourt / executionCaseNo 为空。
- 详情页可打开，无错误页、无登录跳转、无 API 4xx / 5xx、无明显 Vue warning、无 [object Object]。

## Phase 2D FULL_PROCESS 代表场景补记

- 代表场景：FULL_PROCESS + NONLITIGATION_ACTIVE + PAYMENT_ORDER。
- 单场景真实 UI smoke：CASE-978S22A3 / A2026050021。
- 聚合 smoke 中再次生成：CASE-L67V8DZZ / A2026050026。
- detail.currentProcedureNode = NONLITIGATION_ACTIVE。
- detail.agencyScope = FULL_PROCESS。
- detail.baseStatus = NO_ENFORCEMENT_BASIS。
- detail.caseCategory = NON_LITIGATION_EXECUTION。
- detail.preProcedureTypeCode = PAYMENT_ORDER。
- current-status.mainStatusCode = PRE_PROCEDURE_ONGOING。
- current-status.lawyerEntryStageCode = PRE_PROCEDURE_ONGOING_ENTRY。
- current-status.preProcedureTypeCode = PAYMENT_ORDER。
- legalBasis 不强制，代表场景中保持为空。
- executionCourt / executionCaseNo 为空。
- 详情页可打开，无登录跳转、无错误卡、无 API 4xx / 5xx、无明显 Vue warning、无 [object Object]。

## Phase 3A LITIGATION_ACTIVE 民事一审最小基线补记

- 已打通的最小代表场景：STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE。
- 本轮真实 UI smoke 生成案件：CASE-G5A5HYSX / A2026050016。
- 2026-05-21 回归真实 UI smoke：CASE-YZZ5QJ36 / A2026050030。
- create 成功。
- detail API 返回 200。
- current-status API 返回 200。
- detail.currentProcedureNode = LITIGATION_ACTIVE。
- detail.agencyScope = STAGE_PROCESS。
- detail.agencyStage = PRE_PROCEDURE_ONGOING。
- detail.caseCategory = LITIGATION_EXECUTION。
- detail.procedureCategoryL1 = LITIGATION。
- detail.procedureCategoryL2 = CIVIL_FIRST_INSTANCE。
- current-status.mainStatusCode = PRE_PROCEDURE_ONGOING。
- current-status.lawyerEntryStageCode = PRE_PROCEDURE_ONGOING_ENTRY。
- legalBasis 不强制且为空。
- executionCourt / executionCaseNo 为空。
- 详情页可打开。
- 无登录跳转。
- 无错误卡。
- 无 API 4xx / 5xx。
- 无明显 Vue warning。
- 无 [object Object]。
- Phase 3A 可以作为 LITIGATION_ACTIVE 民事一审最小基线沉淀；且二审最小扩展未破坏一审基线。

## 2026-05-21 Phase 3B LITIGATION_ACTIVE 民事二审最小扩展补记

- 已打通的最小代表场景：STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_SECOND_INSTANCE。
- 本轮真实 UI smoke 生成案件：CASE-GJB8Z7FR / A2026050029。
- create 成功。
- detail API 返回 200。
- current-status API 返回 200。
- detail.currentProcedureNode = LITIGATION_ACTIVE。
- detail.agencyScope = STAGE_PROCESS。
- detail.agencyStage = PRE_PROCEDURE_ONGOING。
- detail.caseCategory = LITIGATION_EXECUTION。
- detail.procedureCategoryL1 = LITIGATION。
- detail.procedureCategoryL2 = CIVIL_SECOND_INSTANCE。
- current-status.mainStatusCode = PRE_PROCEDURE_ONGOING。
- current-status.lawyerEntryStageCode = PRE_PROCEDURE_ONGOING_ENTRY。
- legalBasis 不强制且为空。
- executionCourt / executionCaseNo 为空。
- 详情页可打开。
- 无登录跳转。
- 无错误卡。
- 无 API 4xx / 5xx。
- 无明显 Vue warning。
- 无 [object Object]。
- 本轮 Phase 3B 仅开放民事二审最小扩展；未扩 FULL_PROCESS + LITIGATION_ACTIVE、民事再审、行政诉讼、刑事诉讼、二审程序角色 UI、proceeding 自动创建、原审信息强制录入、数据库 / migration。

## 2026-05-21 Phase 3C LITIGATION_ACTIVE 民事再审最小扩展补记

- 本轮新增最小场景：STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_RETRIAL。
- 业务口径：民事再审只表示法院已经裁定或决定进入正式再审程序。
- 不包括申请再审服务。
- 再审申请材料准备、论证、起草、提交、审查跟进，不纳入本轮 LITIGATION_ACTIVE + CIVIL_RETRIAL。
- 本轮真实 UI smoke 生成案件：CASE-4SG6LJBY / A2026050032。
- 民事一审回归真实 UI smoke：CASE-VSH4LT6T / A2026050033。
- 民事二审回归真实 UI smoke：CASE-HD8JCPXK / A2026050034。
- 民事再审真实 UI smoke 通过。
- 民事一审回归通过。
- 民事二审回归通过。
- create 成功。
- detail API 返回 200。
- current-status API 返回 200。
- detail.currentProcedureNode = LITIGATION_ACTIVE。
- detail.agencyScope = STAGE_PROCESS。
- detail.agencyStage = PRE_PROCEDURE_ONGOING。
- detail.caseCategory = LITIGATION_EXECUTION。
- detail.procedureCategoryL1 = LITIGATION。
- detail.procedureCategoryL2 = CIVIL_RETRIAL。
- 详情展示中的程序类型可正确回显为“民事再审”。
- current-status.mainStatusCode = PRE_PROCEDURE_ONGOING。
- current-status.lawyerEntryStageCode = PRE_PROCEDURE_ONGOING_ENTRY。
- current-status 仍保持诉讼进行中的兼容状态。
- legalBasis 不强制且为空。
- executionCourt / executionCaseNo 为空。
- 详情页可打开。
- 无登录跳转。
- 无错误卡。
- 无 API 4xx / 5xx。
- 无明显 Vue warning。
- 无 [object Object]。
- 本轮修改范围仅涉及：CaseCreateEngineView.vue、CaseDetailIATabView.vue、smoke_phase2_nonlit_ui_create.mjs。
- 未改数据库结构。
- 未新增 migration。
- 未开放申请再审服务。
- 未开放再审申请人 / 被申请人角色 UI。
- 未强制原审法院 / 原审案号。
- 未强制 litigation proceeding 自动创建。
- 未改导入模块。
- Phase 3C 可以沉淀为 LITIGATION_ACTIVE 民事再审最小扩展基线。

## 2026-05-21 Phase 3D FULL_PROCESS + LITIGATION_ACTIVE 民事一审最小切片补记

- 本轮新增最小场景：FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE。
- 业务口径：案件当前已经进入正式法院审判程序。
- 业务口径：委托范围为全流程代理。
- 业务口径：后续可能覆盖执前准备、申请执行、执行推进和回款管理。
- 当前阶段仍不是已取得执行依据。
- 当前阶段不是执行申请中，也不是已进入执行程序。
- legalBasis 不强制。
- executionCourt / executionCaseNo 为空。
- 本轮真实 UI smoke 生成案件：CASE-4ENX3B7U / A2026050035。
- 阶段代理民事一审回归真实 UI smoke：CASE-MSKJU6GP / A2026050036。
- 阶段代理民事二审回归真实 UI smoke：CASE-Q37SWFPC / A2026050037。
- 阶段代理民事再审回归真实 UI smoke：CASE-8X7M68JE / A2026050038。
- 全流程诉讼中民事一审真实 UI smoke 通过。
- 阶段代理民事一审 / 民事二审 / 正式民事再审回归通过。
- create 成功。
- detail API 返回 200。
- current-status API 返回 200。
- detail.currentProcedureNode = LITIGATION_ACTIVE。
- detail.agencyScope = FULL_PROCESS。
- detail.baseStatus = NO_ENFORCEMENT_BASIS。
- detail.autoCaseTrack = PRE_TO_EXECUTION_FULL_PROCESS。
- detail.caseCategory = LITIGATION_EXECUTION。
- detail.procedureCategoryL1 = LITIGATION。
- detail.procedureCategoryL2 = CIVIL_FIRST_INSTANCE。
- current-status.mainStatusCode = PRE_PROCEDURE_ONGOING。
- current-status.lawyerEntryStageCode = PRE_PROCEDURE_ONGOING_ENTRY。
- current-status 仍保持诉讼进行中的兼容状态，不回退为 PRE_PROCEDURE_NOT_STARTED。
- legalBasis 不强制且为空。
- executionCourt / executionCaseNo 为空。
- 详情页可打开。
- 无登录跳转。
- 无错误卡。
- 无 API 4xx / 5xx。
- 无明显 Vue warning。
- 无 [object Object]。
- 本轮修改范围涉及：EngineConfigPanel.vue、CaseCreateEngineView.vue、vite-config-bundle.mjs、smoke_phase2_nonlit_ui_create.mjs。
- 这轮不是单纯前端放开；已同步修正后端 create 对 LITIGATION_ACTIVE 的 current-status 初始化，避免 FULL_PROCESS + LITIGATION_ACTIVE 回退成 PRE_PROCEDURE_NOT_STARTED。
- 未改数据库结构。
- 未新增 migration。
- 未开放 FULL_PROCESS + CIVIL_SECOND_INSTANCE。
- 未开放 FULL_PROCESS + CIVIL_RETRIAL。
- 未开放诉讼程序角色 UI。
- 未强制 litigation proceeding 自动创建。
- 未强制原审信息录入。
- 未改导入模块。
- Phase 3D 可以沉淀为 FULL_PROCESS + LITIGATION_ACTIVE 民事一审最小切片基线。

## 当前 LITIGATION_ACTIVE 已验证基线

- STAGE_PROCESS + CIVIL_FIRST_INSTANCE：已通过。
- STAGE_PROCESS + CIVIL_SECOND_INSTANCE：已通过。
- STAGE_PROCESS + CIVIL_RETRIAL：已通过，仅正式再审程序，不含申请再审服务。
- FULL_PROCESS + CIVIL_FIRST_INSTANCE：已通过。

## Phase 2B-2D 非诉 UI 补记

- NONLITIGATION_ACTIVE 下的“非诉程序类型”已经从脚本 payload 注入升级为新建页真实 UI 选择入口。
- 当前 UI 已开放四个 subtype：PAYMENT_ORDER、JUDICIAL_CONFIRMATION、SECURITY_REALIZATION、NOTARIZED_DEBT_EXEC。
- STAGE_PROCESS + NONLITIGATION_ACTIVE：四个 subtype 已全部通过真实 UI smoke。
- FULL_PROCESS + NONLITIGATION_ACTIVE：PAYMENT_ORDER 代表场景已通过真实 UI smoke。
- preProcedureTypeCode 已贯通：UI 选择、payload、intakeSnapshot、detail DTO、current-status。
- 本轮仍不强制创建 nonlit proceeding。
- currentTrackCode 仍暂沿用 FRONTEND。
- legalBasis 仍默认不强制。
- executionCourt / executionCaseNo 仍为空。
- 当前仍不声明 FULL_PROCESS 下四个 subtype 已全量覆盖。
- 普通调解、谈判、发函、证据整理、债权确认仍不属于 NONLITIGATION_ACTIVE。

## 阶段口径补记

- FULL_PROCESS + FRONTEND_ACTIVE：验证全流程且当前仍处前端准备阶段；baseStatus 在该路径下仅作为兼容派生结果保留。
- STAGE_PROCESS + NONLITIGATION_ACTIVE + PAYMENT_ORDER：验证阶段代理已进入正式非诉程序中，detail DTO / current-status / 详情页三层链路对 NONLITIGATION_ACTIVE 与 PAYMENT_ORDER 口径保持一致。
- STAGE_PROCESS + PRE_EXECUTION_READY：验证阶段案件进入执前准备，并要求 legalBasis 作为执行依据正常回显。
- STAGE_PROCESS + EXECUTION_ACTIVE：验证阶段案件已进入执行程序，legalBasis、执行法院、执行案号三者按场景保持一致，且执行法院不与作出机构混用。
- MATTER_PROCESS + SPECIAL_SERVICE_ACTIVE：验证单事项代理路径；agencyMatter 与 autoCaseTrack=MATTER_ONLY 按 detail DTO 回显。
- STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：验证阶段代理已进入正式诉讼程序，detail DTO / current-status / 详情页三层链路对 currentProcedureNode、agencyStage、caseCategory、procedureCategoryL1 / L2 口径保持一致。
- STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_SECOND_INSTANCE：验证阶段代理已进入正式诉讼程序，detail DTO / current-status / 详情页三层链路对 currentProcedureNode、agencyStage、caseCategory、procedureCategoryL1 / L2 口径保持一致。
- STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_RETRIAL：验证阶段代理已进入正式民事再审程序；该口径仅指法院已经裁定或决定进入正式再审程序，不包括申请再审服务，且 detail DTO / current-status / 详情页三层链路对 currentProcedureNode、agencyStage、caseCategory、procedureCategoryL1 / L2 口径保持一致。
- FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：验证全流程代理且当前已进入正式法院审判程序；后续可继续覆盖执前准备、申请执行、执行推进与回款管理，但当前仍处未取得执行依据阶段，detail DTO / current-status / 详情页三层链路对 currentProcedureNode、agencyScope、baseStatus、autoCaseTrack、procedureCategoryL1 / L2 口径保持一致。
- STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION：验证阶段代理案件已被仲裁机构正式受理并正在推进仲裁程序；不包括仲裁前谈判、律师函、证据整理、仲裁申请书准备、尚未提交仲裁申请、尚未被仲裁机构受理，也不等于已有执行依据；仅在仲裁裁决书 / 仲裁调解书生效且目标切换为申请法院强制执行准备时进入 PRE_EXECUTION_READY，已进入法院执行程序时进入 EXECUTION_ACTIVE；detail DTO / current-status / 详情页三层链路对 currentProcedureNode、caseCategory、procedureCategoryL1 / L2 口径保持一致。

## NONLITIGATION_ACTIVE 业务边界

- NONLITIGATION_ACTIVE 只表示正式非诉程序进行中。
- 不包括普通调解、谈判、发函、证据整理、债权确认。
- 一旦形成可执行依据，应进入 PRE_EXECUTION_READY 或 EXECUTION_ACTIVE，而不再停留在 NONLITIGATION_ACTIVE。

## 当前兼容债

- currentTrackCode 暂沿用 FRONTEND。
- 后续如报表、工作台、看板需要区分“前端处置”和“正式非诉程序中”，再单独扩展 CurrentTrackCode。

## 2026-05-21 Phase 4A ARBITRATION_ACTIVE 民商事仲裁最小切片补记

### 本轮新增最小场景

- 本轮新增最小场景：STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION。
- 仲裁中表示案件已被仲裁机构正式受理，并正在推进仲裁程序。
- 不包括仲裁前谈判、律师函、证据整理、仲裁申请书准备、尚未提交仲裁申请、尚未被仲裁机构受理。
- 不属于 NONLITIGATION_ACTIVE。
- 不属于 LITIGATION_ACTIVE。
- 仲裁中不等于已有执行依据。
- 仲裁裁决书 / 仲裁调解书生效，且当前目标切换为申请法院强制执行准备时，才进入 PRE_EXECUTION_READY。
- 已进入法院执行程序时，才进入 EXECUTION_ACTIVE。

### 本轮修改范围

- 本轮实际保留的业务改动文件：case-engine.ts、EngineConfigPanel.vue、CaseCreateEngineView.vue、case-display-semantics.ts、vite-config-bundle.mjs、smoke_phase2_nonlit_ui_create.mjs。
- 未新增 migration。
- 未新增数据库表。
- 未新增持久化结构。
- 未开放 FULL_PROCESS + ARBITRATION_ACTIVE。
- 未开放 MATTER_PROCESS + ARBITRATION_ACTIVE。
- 未开放劳动仲裁、涉外仲裁、网络仲裁、批量仲裁。
- 未强制 arbitration proceeding 自动创建。
- 未强制录入仲裁机构 / 仲裁案号。
- 未做仲裁转执行。
- 未改导入模块。

### 本轮生成案件

- 仲裁最小切片：CASE-GL66LXK7 / A2026050055。
- 回归样本 STAGE_PROCESS + PRE_EXECUTION_READY：CASE-E2LXFAT2 / A2026050052。
- 回归样本 STAGE_PROCESS + EXECUTION_ACTIVE：CASE-TFJTERTE / A2026050053。
- 回归样本 STAGE_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-VCQSSGGR / A2026050043。
- 回归样本 STAGE_PROCESS + NONLITIGATION_ACTIVE + PAYMENT_ORDER：CASE-FUXP3T2M / A2026050044。

### 验收结果

- 仲裁最小切片 UI smoke 通过。
- create 成功。
- detail API 返回 200。
- current-status API 返回 200。
- detail.currentProcedureNode = ARBITRATION_ACTIVE。
- detail.caseCategory = ARBITRATION_EXECUTION。
- detail.procedureCategoryL1 = ARBITRATION。
- detail.procedureCategoryL2 = COMMERCIAL_ARBITRATION。
- current-status 仍保持程序进行中的兼容状态。
- legalBasis 不强制。
- 执行法院 / 执行案号为空。
- 详情页可打开。
- 无登录跳转、错误卡、API 4xx / 5xx、Vue warning、[object Object]。

### 主体默认程序角色修正

- ARBITRATION_ACTIVE 已纳入前程序 / 前置程序链路。
- 主体默认程序角色不再误落到执行程序分支。
- 本轮仍未开放仲裁程序角色 UI。
- 仲裁角色精细化后续放到详情页或 proceeding 中处理。

### create 响应挂住伴随修复

- 修复了 PRE_EXECUTION_READY / EXECUTION_ACTIVE 创建后响应阶段卡住的问题。
- 根因是 create COMMIT 后同步回读 loadCaseDetailDto，导致部分执前 / 执行场景响应链挂住。
- 当前改为 COMMIT 后直接返回轻量 create 结果。
- 已通过执前和执行场景回归验证：CASE-E2LXFAT2 / A2026050052、CASE-TFJTERTE / A2026050053。

### 阶段结论

- Phase 4A 可以沉淀为 ARBITRATION_ACTIVE 民商事仲裁最小切片基线。

## 2026-05-21 Phase 4B FULL_PROCESS + ARBITRATION_ACTIVE 民商事仲裁最小切片补记

### 本轮新增最小场景

- 本轮新增最小场景：FULL_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION。
- 案件已经被仲裁机构正式受理，当前正在仲裁程序中。
- 委托范围为全流程代理，后续可能覆盖执前准备、申请执行、执行推进和回款管理。
- 当前不是已取得执行依据。
- 当前不是申请执行中。
- 当前不是已进入法院执行程序。
- legalBasis 不强制。
- 执行法院 / 执行案号为空。
- 仲裁机构不能混同为执行法院。
- 仲裁裁决书 / 仲裁调解书生效且当前目标切换为申请法院强制执行准备时，才进入 PRE_EXECUTION_READY；已进入法院执行程序时，才进入 EXECUTION_ACTIVE。

### 本轮生成案件

- Phase 4B 代表场景：CASE-D283C6TM / A2026050056。
- Phase 4B 代表场景复验：CASE-P4T6MPBP / A2026050057。
- Phase 4B safety rerun：CASE-RBTV3WUC / A2026050063。
- 回归样本 STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION：CASE-36GJRQYV / A2026050058。
- 回归样本 STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION safety rerun：CASE-94PM8X7S / A2026050064。
- 回归样本 FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE：CASE-Q5HXAS7D / A2026050059。
- 回归样本 FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE safety rerun：CASE-5RWYL99Z / A2026050065。
- 回归样本 STAGE_PROCESS + PRE_EXECUTION_READY：CASE-DNPRLT6R / A2026050060。
- 回归样本 STAGE_PROCESS + EXECUTION_ACTIVE：CASE-SDK33WA4 / A2026050062。

### 验收结果

- 全流程仲裁中民商事仲裁真实 UI smoke 通过。
- 阶段代理仲裁回归通过。
- 全流程诉讼民事一审回归通过。
- 待申请执行回归通过。
- 已进入执行程序回归通过。
- create 成功。
- detail API 返回 200。
- current-status API 返回 200。
- detail.currentProcedureNode = ARBITRATION_ACTIVE。
- detail.agencyScope = FULL_PROCESS。
- detail.baseStatus = NO_ENFORCEMENT_BASIS。
- detail.autoCaseTrack = PRE_TO_EXECUTION_FULL_PROCESS。
- current-status 没有回退成程序未启动。
- legalBasis 不强制。
- 执行法院 / 执行案号为空。
- 详情页可打开。
- 无登录跳转、错误卡、API 4xx / 5xx、Vue warning、[object Object]。

### 本轮修改范围

- 本轮涉及文件：vite-config-bundle.mjs、EngineConfigPanel.vue、CaseCreateEngineView.vue、smoke_phase2_nonlit_ui_create.mjs。
- 未新增数据库结构。
- 未新增 migration。
- 未开放劳动仲裁。
- 未开放涉外 / 国际商事仲裁。
- 未开放网络仲裁 / 批量仲裁。
- 未开放仲裁转执行。
- 未开放仲裁程序角色 UI。
- 未强制 arbitration proceeding 自动创建。
- 未强制录入仲裁机构 / 仲裁案号。
- 未改导入模块。

### current-status 初始化修正

- 本轮不是单纯前端放开。
- 已同步放开后端 FULL_PROCESS + ARBITRATION_ACTIVE guard。
- 已将 ARBITRATION_ACTIVE 纳入 create 时程序进行中状态初始化。
- 解决了 detail 看起来正确但 current-status 可能回退成程序未启动的风险。

### smoke 稳定性修复

- 本轮只改 smoke 修复了“案情摘要”定位脆弱点。
- 修复了金额输入框定位脆弱点。
- 修正了执行场景 detail.filingCourt 旧断言与当前兼容语义不一致的问题。
- 上述修复均属于 smoke 稳定性修复，不属于业务逻辑变更。

### 当前 ARBITRATION_ACTIVE 基线收口

- ARBITRATION_ACTIVE 已验证基线：STAGE_PROCESS + COMMERCIAL_ARBITRATION。
- ARBITRATION_ACTIVE 已验证基线：FULL_PROCESS + COMMERCIAL_ARBITRATION。
- 仍未纳入：LABOR_ARBITRATION。
- 仍未纳入：INTL_COMMERCIAL_ARBITRATION。
- 仍未纳入：网络仲裁 / 批量仲裁。
- 仍未纳入：仲裁转执行。
- 仍未纳入：仲裁程序角色 UI。
- 仍未纳入：arbitration proceeding 自动创建。
- 仍未纳入：仲裁机构 / 仲裁案号强制录入。
- 仍未纳入：详情页仲裁模块重构。
- 仍未纳入：数据库 / migration。
- 仍未纳入：导入模块。

### 阶段结论

- Phase 4B 可以沉淀为 FULL_PROCESS + ARBITRATION_ACTIVE 民商事仲裁最小切片基线。

## 暂不纳入本次基线

- FULL_PROCESS 下 JUDICIAL_CONFIRMATION 的真实 smoke 基线
- FULL_PROCESS 下 SECURITY_REALIZATION 的真实 smoke 基线
- FULL_PROCESS 下 NOTARIZED_DEBT_EXEC 的真实 smoke 基线
- 非诉 proceeding 自动创建
- nonlit_to_execution
- FULL_PROCESS + CIVIL_SECOND_INSTANCE
- FULL_PROCESS + CIVIL_RETRIAL
- MATTER_PROCESS + LITIGATION_ACTIVE
- MATTER_PROCESS + ARBITRATION_ACTIVE
- 申请再审服务
- 劳动仲裁
- 涉外 / 国际商事仲裁
- 网络仲裁 / 批量仲裁
- 仲裁转执行
- 行政诉讼
- 刑事诉讼
- 诉讼程序角色 UI
- 仲裁程序角色 UI
- 原审信息强制录入
- litigation proceeding 自动创建
- arbitration proceeding 自动创建
- 仲裁机构 / 仲裁案号强制录入
- TERMINATION_MANAGEMENT
- case-bulk-import.mjs 导入语义修正
- 详情页仲裁模块重构
- 详情页非诉模块重构
- 详情页诉讼模块重构
- 导入模块
- 数据库结构和 migration

## 当前 currentProcedureNode 基线收口

- 已验证节点包括：FRONTEND_ACTIVE、NONLITIGATION_ACTIVE、LITIGATION_ACTIVE、ARBITRATION_ACTIVE、PRE_EXECUTION_READY、EXECUTION_ACTIVE、SPECIAL_SERVICE_ACTIVE。
- ARBITRATION_ACTIVE 已验证基线：STAGE_PROCESS + COMMERCIAL_ARBITRATION、FULL_PROCESS + COMMERCIAL_ARBITRATION。
- ARBITRATION_ACTIVE 仍未纳入：LABOR_ARBITRATION、INTL_COMMERCIAL_ARBITRATION、网络仲裁 / 批量仲裁、仲裁转执行、仲裁程序角色 UI、arbitration proceeding 自动创建、仲裁机构 / 仲裁案号强制录入、详情页仲裁模块重构、数据库 / migration、导入模块。

## 后续独立项

- PRE_PROCEDURE_ONGOING 当前展示文案仍偏“诉前 / 前置程序进行中”，与 LITIGATION_ACTIVE 的“诉讼中”语义不完全一致。
- 后续应单独处理展示层文案优先级，避免用户看到“诉讼中”案件却显示“诉前程序进行中”。

## 2026-05-20 CONFIG Step 可回退能力补记

### 问题背景

CONFIG 阶段中，第一步“确定建档通道”和第二步“选择当前程序节点”原先主要被 `caseType / agencyScope` 字段显隐绑死，面板内部没有独立的 UI step 状态，见 [legalcoop-web/src/components/case-engine/EngineConfigPanel.vue](../../legalcoop-web/src/components/case-engine/EngineConfigPanel.vue#L159-L178)。用户进入第二步后，只能看到当前程序节点选择卡片，没有清晰入口返回第一步修改“全流程代理 / 阶段代理 / 单一事项”。左上角“返回我的案件”属于退出新建流程的路由动作，不是返回上一步，因此无法承载“修改建档通道”的语义。

### 修复内容

本次最小修复只改 [legalcoop-web/src/components/case-engine/EngineConfigPanel.vue](../../legalcoop-web/src/components/case-engine/EngineConfigPanel.vue#L42-L346)，未改其他业务面。

- 新增独立 UI step 状态 `ConfigUiStep`、`activeUiStep` 与 `showStep1 / showStep2 / showStep3`，把“当前显示第几步”从业务字段显隐中拆出来，见 [legalcoop-web/src/components/case-engine/EngineConfigPanel.vue](../../legalcoop-web/src/components/case-engine/EngineConfigPanel.vue#L42-L178)。
- 第二步新增面板内“修改建档通道”入口，点击后只回到第一步，不直接清空已有配置，见 [legalcoop-web/src/components/case-engine/EngineConfigPanel.vue](../../legalcoop-web/src/components/case-engine/EngineConfigPanel.vue#L200-L202) 和 [legalcoop-web/src/components/case-engine/EngineConfigPanel.vue](../../legalcoop-web/src/components/case-engine/EngineConfigPanel.vue#L314-L321)。
- 重新选择同一建档通道时，通过 `resolveResumeStep(...)` 保留 `currentProcedureNode`、`agencyMatter` 等已有配置，见 [legalcoop-web/src/components/case-engine/EngineConfigPanel.vue](../../legalcoop-web/src/components/case-engine/EngineConfigPanel.vue#L205-L217)。
- 只有真正切换建档通道时，才在 `selectCaseType(...)` 中清空不兼容字段；其中事项相关字段仅在进出 `MATTER_PROCESS` 时清空，见 [legalcoop-web/src/components/case-engine/EngineConfigPanel.vue](../../legalcoop-web/src/components/case-engine/EngineConfigPanel.vue#L211-L236)。
- 第二步选中合法节点后自动进入 WORKSPACE 的原行为保持不变，见 [legalcoop-web/src/components/case-engine/EngineConfigPanel.vue](../../legalcoop-web/src/components/case-engine/EngineConfigPanel.vue#L238-L267)。
- 未改 workspace 解锁 / 重新配置逻辑，未改后端、数据库、`currentProcedureNode` 模型、create / detail / current-status，也未改 proceedings。

### 自动化 smoke

- 新增脚本 [legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs](../../legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs#L1-L397)。
- 新增 package 入口 [legalcoop-web/package.json](../../legalcoop-web/package.json#L18)。
- 执行目录：[legalcoop-web](../../legalcoop-web)。
- 推荐入口：`npm.cmd run smoke:case:create:config-step`。
- package 入口已独立执行：`npm.cmd run smoke:case:create:config-step`。
- package 入口已成功启动并成功调用 [legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs](../../legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs#L1-L397)。
- 登录方式采用 API 登录获取 token，再注入 `lc_token`、`lc_refresh_token`、`lc_last_tenant` 到 localStorage；当前脚本按“原始 username + tenantSlug”优先发起登录，并保留 `username.tenantSlug` 作为兼容 fallback，见 [legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs](../../legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs#L40-L75)。
- 脚本输出摘要把登录方式显式标记为 `api-login-and-localStorage-injection`；本地 true-backend 下最终成功结果见 [2026-05-20-config-step-package-smoke-output-after-login-fix-v3.txt](2026-05-20-config-step-package-smoke-output-after-login-fix-v3.txt#L6-L64)。

### 登录契约问题补记

此前 package 入口失败不是 CONFIG step 功能问题，而是 smoke 脚本登录契约与当前本地 true-backend 不一致。

- 旧 smoke 优先构造 `username.tenantSlug`，再同时传入 `tenantSlug`。
- 当前本地 true-backend 接受的是原始 `username + tenantSlug`。
- `test.test` / `admin.test` 返回 401。
- `test + tenantSlug=test`、`admin + tenantSlug=test` 返回 200。
- 契约探针留档见 [2026-05-20-config-step-auth-contract-probe.txt](2026-05-20-config-step-auth-contract-probe.txt#L1-L4)。
- 本轮修复只修改 [legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs](../../legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs#L40-L75) 的登录参数构造；未改后端认证、登录页、数据库或业务逻辑。

### 已覆盖路径

- 路径 A：纯 CONFIG 内回退。阶段代理 -> 第二步 -> 修改建档通道 -> 回到第一步；阶段代理仍高亮；不退出页面；不弹 workspace 解锁确认；左上“返回我的案件”仍是退出新建流程。
- 路径 B：同通道不清空。阶段代理 -> 诉讼中 -> 自动进入 WORKSPACE；解锁回 CONFIG；修改建档通道 -> 再选阶段代理；`currentProcedureNode` 仍为 `LITIGATION_ACTIVE`；“诉讼中”仍保持选中。
- 路径 C：异通道清空不兼容字段。阶段代理 -> 诉讼中 -> WORKSPACE；解锁回 CONFIG；修改建档通道 -> 改选全流程代理；`currentProcedureNode`、`currentTrackCode`、`executionProcedureStatus`、`baseStatus`、`agencyStage`、`processEntryStage` 被清空；在当时的 2026-05-20 CONFIG 基线上，“诉讼中”在全流程代理下仍禁用或不可选。
- 路径 D：事项代理切换清空事项字段。单一事项 -> 选择节点和主事项 -> WORKSPACE；解锁回 CONFIG；修改建档通道 -> 改选阶段代理；`agencyMatter`、`mainItemCodes`、`mainItemCode`、`subItemCodes` 被清空；第三步事项区消失。
- 路径 E：自动进入 WORKSPACE 未破坏。选择合法 `currentProcedureNode` 后仍自动进入 WORKSPACE；CONFIG 第二步没有新增“下一步”按钮；“修改建档通道”不会出现在 WORKSPACE 中。

对应脚本路径分别见 [legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs](../../legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs#L194-L220)、[legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs](../../legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs#L221-L248)、[legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs](../../legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs#L249-L275)、[legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs](../../legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs#L276-L310)、[legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs](../../legalcoop-web/scripts/playwright-create-config-step-regression-smoke.mjs#L311-L340)。

- path1 通过。
- path2 通过。
- path3 通过。
- path4 通过。
- path5 通过。
- package 入口下五条路径全部跑完并通过，最终留档以 [2026-05-20-config-step-package-smoke-output-after-login-fix-v3.txt](2026-05-20-config-step-package-smoke-output-after-login-fix-v3.txt#L6-L64) 为准。

### 通用断言

- 不跳登录。
- 不进入错误页。
- 无 Vue warning。
- 无 pageerror。
- 无 API 4xx / 5xx。
- 不出现 `[object Object]`。
- `issues` 为空，见 [2026-05-20-config-step-package-smoke-output-after-login-fix-v3.txt](2026-05-20-config-step-package-smoke-output-after-login-fix-v3.txt#L57-L62)。

### 留档文件

- [2026-05-20-config-step-auth-contract-probe.txt](2026-05-20-config-step-auth-contract-probe.txt)
- [2026-05-20-config-step-package-smoke-output-test.txt](2026-05-20-config-step-package-smoke-output-test.txt)
- [2026-05-20-config-step-package-smoke-output-success.txt](2026-05-20-config-step-package-smoke-output-success.txt)
- [2026-05-20-config-step-package-smoke-output-after-login-fix-v3.txt](2026-05-20-config-step-package-smoke-output-after-login-fix-v3.txt)

其中最终通过结果以后者为准。

### 注意事项

- 本轮脚本和 package 入口已落地。
- 五条路径已完成真实浏览器验证，且 package 入口已独立执行并通过。
- 本轮 package 入口闭环只修 smoke 登录适配和补验证，不涉及业务逻辑变更。

### 范围声明

- 未改业务代码。
- 未改 [legalcoop-web/src/components/case-engine/EngineConfigPanel.vue](../../legalcoop-web/src/components/case-engine/EngineConfigPanel.vue)。
- 未改 [legalcoop-web/src/views/CaseCreateEngineView.vue](../../legalcoop-web/src/views/CaseCreateEngineView.vue)。
- 未改后端。
- 未改数据库。
- 未改 `currentProcedureNode` 模型。
- 未改 workspace 解锁逻辑。

### 阶段结论

package 入口已独立执行并通过；CONFIG step 可回退自动化基线 v1 已完全闭环。

该基线当前保护以下行为：

- 第二步返回第一步。
- 回看不清空。
- 同通道保留。
- 异通道清空。
- 自动 continue 不破坏。
- 顶部“返回我的案件”与面板内“修改建档通道”语义分离。

## 本轮文档化结论

- 本次只完成阶段基线文档同步与 package 入口补验证结果补记，不包含新的业务逻辑改动。
- 当前可以将“代理范围 + 当前程序节点”七节点基线、NONLITIGATION_ACTIVE 非诉双代理范围最小基线、STAGE_PROCESS 下 LITIGATION_ACTIVE 的 CIVIL_FIRST_INSTANCE / CIVIL_SECOND_INSTANCE / CIVIL_RETRIAL 基线、Phase 3D 的 FULL_PROCESS + LITIGATION_ACTIVE + CIVIL_FIRST_INSTANCE 最小切片基线、Phase 4A 的 STAGE_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION 最小切片基线，以及 Phase 4B 的 FULL_PROCESS + ARBITRATION_ACTIVE + COMMERCIAL_ARBITRATION 最小切片基线视为下一轮扩展前的保护线。
- Phase 3D 可以作为 FULL_PROCESS + LITIGATION_ACTIVE 民事一审最小切片基线沉淀。
- Phase 4A 可以作为 ARBITRATION_ACTIVE 民商事仲裁最小切片基线沉淀。
- Phase 4B 可以作为 FULL_PROCESS + ARBITRATION_ACTIVE 民商事仲裁最小切片基线沉淀。
- CONFIG step 可回退自动化基线 v1 已完成 package 入口独立执行与留档，可与五节点 / UI smoke 一起作为下一轮扩展前保护线。
- 下一步若继续推进，建议暂停仲裁扩展，进入 TERMINATION_MANAGEMENT 方案讨论；PRE_PROCEDURE_ONGOING 展示文案语义收口可作为独立小项另行处理。
- 后续若扩展新的 currentProcedureNode、补足 FULL_PROCESS 下其余 nonlit subtype 的真实 smoke、放开更多 litigation subtype、引入 litigation proceeding / nonlit_to_execution，或重构显示/导入/详情模块，必须先保持本记录中的 matrix 命令与 UI 命令持续通过。
