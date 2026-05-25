# 测试站权限边界阶段性验收记录

日期：2026-05-15
环境：test.legalcoop.cn
范围：测试站当前 Node 主链权限边界
状态：测试站通过（Node 主链）；Java 并行 cases 风险待下一轮单独收口

## 阶段性结论

测试站 Node 主链下，管理员、业务负责人、普通成员的菜单入口、路由访问、案件列表、我的案件三桶、案件级接口可见性已经通过本轮 live smoke 验收。租户系统管理员与团队负责人共享本团队业务治理入口，但团队负责人不等同于平台系统管理员；平台底座和跨租户系统治理能力仅平台管理员可见可达；普通成员只看自己参与的案件。

本结论仅覆盖测试站当前 Node 主链，不代表 Node 与 Java 两条实现面已全部闭环。Java 并行 tenant cases API 风险仍保留，不能写成“全系统所有入口均已闭环”。

## 本轮已确认事实

- 测试站旧入口问题已定位并修复：nginx test vhost 已修正并 reload，test.legalcoop.cn 当前进入 Node 主链。
- TEAM_ADMIN 与 TENANT_TEAM_LEAD 已拆开，不再混用管理员与业务负责人语义。
- 系统管理员候选账号不再天然拥有案件内容查看权；若不是案件成员，边界案件 detail、battle-center、members、documents、evidences、clues、assets、funds、claimItems、interest、delay、tasks、collaboration-notes、court-contacts 均被挡住。
- 团队负责人可进入成员治理、客户账号、角色权限、字典体系、LPR利率、任务审批流等本团队业务治理入口；但不应获得平台底座和跨租户系统治理能力。
- 普通成员不再看到“所有案件”“案件总监”等高层级入口。
- “我的案件” owner、lead、member 三桶已真实出现。
- /api/tenant/cases/filter-options 已真实返回 roles。
- 同租户非案件成员、跨租户账号、系统管理员非成员访问边界案件均被挡住。
- /api/tenant/cases/:caseId/tasks 已补案件可见性校验，与其它案件级子资源一致返回 404。
- 当前测试站 Node 主链可以按本轮 smoke 结果判断为测试站通过；production 仍不在本轮范围内。

## 本轮证据

- 真实 smoke 报告：legalcoop-web/temp/live-role-boundary-smoke/report.json
- smoke 报告生成时间：2026-05-15T00:48:41.536Z
- 本轮 smoke 结果摘要应按新口径改读：
  - teamBusinessGovernanceMenuVisible.systemAdminCandidate = true
  - teamBusinessGovernanceMenuVisible.businessLead = true
  - teamBusinessGovernanceMenuVisible.leadLawyer = false
  - teamBusinessGovernanceMenuVisible.assistant = false
  - teamBusinessGovernanceMenuVisible.sameTenantNonMember = false
  - platformSystemGovernanceMenuVisible.platformAdmin = true
  - platformSystemGovernanceMenuVisible.systemAdminCandidate = false
  - platformSystemGovernanceMenuVisible.businessLead = false
  - platformSystemGovernanceMenuVisible.leadLawyer = false
  - platformSystemGovernanceMenuVisible.assistant = false
  - platformSystemGovernanceMenuVisible.sameTenantNonMember = false
  - platformSystemGovernanceRouteAccess.platformAdmin = true
  - teamBusinessGovernanceRouteAccess.systemAdminCandidate = true
  - teamBusinessGovernanceRouteAccess.businessLead = true
  - teamBusinessGovernanceRouteAccess.leadLawyer = false
  - teamBusinessGovernanceRouteAccess.assistant = false
  - teamBusinessGovernanceRouteAccess.sameTenantNonMember = false
  - nonMemberCaseAccessBlocked = true
  - crossTenantCaseAccessBlocked = true
  - systemAdminCandidateCaseAccessBlocked = true
  - ordinaryMembersSeeAllCasesMenu.leadLawyer = false
  - ordinaryMembersSeeAllCasesMenu.assistant = false
  - ordinaryMembersSeeAllCasesMenu.sameTenantNonMember = false
  - filterOptionsExposeRoles 各测试账号均为 true
  - myCasesRoleBucketsVisible 各测试账号均为 true
  - sampleCaseInExpectedBuckets.businessLead.owner = true
  - sampleCaseInExpectedBuckets.leadLawyer.lead = true
  - sampleCaseInExpectedBuckets.assistant.member = true
  - sampleCaseInExpectedBuckets.sameTenantNonMember.all = false

## 明确保留边界

以下风险本轮未处理完，需在下一轮单独收口：

- legalcoop-server 仍保留 Java 并行 tenant cases 接口面：
  - /api/tenant/cases
  - /api/tenant/cases/my
  - /api/tenant/cases/filter-options
- 对应实现面仍存在于：
  - legalcoop-server/legalcoop-tenant-api/src/main/java/com/legalcoop/tenant/controller/CaseController.java
  - legalcoop-server/legalcoop-tenant-api/src/main/java/com/legalcoop/tenant/service/CaseService.java
- 虽然测试站当前确认走 Node 主链，但只要 Java 并行入口仍存在，未来若某个环境或代理入口切换到 Java，实现语义仍可能回退。

## 下一轮目标

下一轮只处理 Java 并行 cases 接口风险，不混入 UI 优化，不动已闭环的 Node 主链。

需完成的目标：

- 排查 Java tenant cases 接口是否仍会被任何环境路由到。
- 如果 Java 入口已废弃，明确标记、下线或阻断。
- 如果 Java 入口仍可能启用，则同步 Node 当前权限语义。
- 保证 Java 的案件列表、我的案件、filter-options、详情、子资源权限与 Node 一致。
- 避免未来入口切换后再次出现以下问题：
  - 管理员和团队负责人混淆。
  - 普通成员看到全所入口。
  - 非案件成员接口 200。
  - filter-options.roles 缺失。
  - 我的案件三桶缺失。

## 下一轮验收标准

- 明确当前各环境是否仍可能走 Java tenant cases。
- 若测试站不走 Java，给出可验证证据。
- 若 Java 保留，则权限语义与 Node 对齐。
- Java /cases/filter-options 返回 roles。
- Java /cases/my 支持 owner、lead、member 三桶。
- Java 不把系统管理员默认视为业务全案查看者。
- Java 不把团队负责人视为系统治理角色。
- 非案件成员访问案件详情和案件级子资源返回 404。
- 跨租户访问返回 404。
- 正向 owner、lead、member 访问保持正常。

## 下一轮暂不处理范围

以下内容继续排除在下一轮之外：

- Dashboard UI
- 工作台卡片
- 金额链路
- 文书归档
- 其他类型债
- 菜单样式优化

## 下一轮反馈格式

下一轮完成后，反馈必须覆盖以下问题：

- Java cases 接口是否仍被环境使用。
- 测试站是否完全走 Node。
- 是否存在其他环境可能走 Java。
- Java 接口是否下线、阻断或对齐。
- Java /cases、/cases/my、/cases/filter-options 的处理结果。
- 是否同步了管理员、团队负责人、普通成员权限语义。
- 是否同步了案件可见性校验。
- 是否重跑权限 smoke。
- 当前是否可以认为权限边界在 Node 与 Java 两条实现面都阶段性闭环。

## 本阶段收口表述

可以使用以下表述作为当前阶段性结论：

“测试站 Node 主链权限边界可以阶段性认可；下一轮单独收口 Java 并行 cases 接口风险，避免未来入口切换导致语义回退。”
