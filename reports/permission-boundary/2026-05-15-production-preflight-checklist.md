# Production 发布前检查单

日期：2026-05-15
环境：production / https://legalcoop.cn
状态：仅用于发布审批与确认；production 尚未发布
范围：本轮“平台系统治理 / 团队业务治理 / 个人办案”新权限口径的 production 发布前检查

## 使用前提

- 本文档只整理发布前检查项，不代表 production 已发布，更不代表 production 已通过。
- 本文档以测试站已通过结果为基线，但测试站通过不能直接等同于 production 通过。
- production 发布后必须重跑新版 live smoke，并以新版字段验收，不得沿用旧 `*HasGovernanceMenu` 口径。

## 基线证据

- 测试站 live smoke 报告：legalcoop-web/temp/live-role-boundary-smoke/report.json
- 测试站验收记录：reports/permission-boundary/2026-05-15-test-node-stage-acceptance.md
- 生产现有正式发布记录：reports/permission-boundary/2026-05-15-production-role-boundary-deployment-acceptance.md
- 新版 smoke 真源：legalcoop-web/scripts/live-role-boundary-smoke.mjs
- 本轮涉及的权限/菜单/路由/成员治理改动真源：
  - legalcoop-api-node/vite-config-bundle.mjs
  - legalcoop-web/src/stores/auth.ts
  - legalcoop-web/src/layouts/TeamLayout.vue
  - legalcoop-web/src/router/index.ts
  - legalcoop-web/src/views/UserManagementView.vue

## 测试站已通过基线

- teamBusinessGovernanceMenuVisible：仅 systemAdminCandidate、businessLead 为 true。
- platformSystemGovernanceMenuVisible：仅 platformAdmin 为 true。
- teamBusinessGovernanceRouteAccess：仅 systemAdminCandidate、businessLead 为 true。
- platformSystemGovernanceRouteAccess：platformAdmin 为 true。
- 普通主办、普通协办、同租户非成员没有治理入口。
- ordinaryMembersSeeAllCasesMenu 对 leadLawyer、assistant、sameTenantNonMember 均为 false。
- myCasesRoleBucketsVisible 对 systemAdminCandidate、businessLead、leadLawyer、assistant、sameTenantNonMember 均为 true。
- filterOptionsExposeRoles 对 systemAdminCandidate、businessLead、leadLawyer、assistant、sameTenantNonMember 均为 true。
- nonMemberCaseAccessBlocked = true。
- crossTenantCaseAccessBlocked = true。
- systemAdminCandidateCaseAccessBlocked = true。
- sampleCaseInExpectedBuckets.businessLead.owner = true。
- sampleCaseInExpectedBuckets.leadLawyer.lead = true。
- sampleCaseInExpectedBuckets.assistant.member = true。

## 当前 production 与待发布版本差异

- 当前 production 运行包仍以最近一次正式发布为准；本轮尚未执行 production 发布，也未重跑新版 smoke。
- 待发布版本相对当前 production 的目标差异，按文件责任面归纳如下：
  - legalcoop-api-node/vite-config-bundle.mjs：将 TENANT_TEAM_LEAD 补齐为“团队业务治理”所需内置权限，并在 getEffectiveOrgPermissions() 读取权限时并入 builtin role defs，避免数据库角色权限同步滞后时团队负责人能力缺失。
  - legalcoop-web/src/stores/auth.ts：把 isSystemAdmin 与 isBusinessLead 从“权限反推”改为“角色真源判定”，新增 canManageTeamGovernance = isSystemAdmin || isBusinessLead。
  - legalcoop-web/src/layouts/TeamLayout.vue：成员治理、客户账号、角色权限、字典体系、LPR 利率、任务审批流统一切到 team_governance 可见性判断。
  - legalcoop-web/src/router/index.ts：上述治理路由统一切到 requiredRole = team_governance，未具备 canManageTeamGovernance 的账号回落到 personal-dashboard。
  - legalcoop-web/src/views/UserManagementView.vue：成员治理页内创建、更新、重置等操作统一使用 canManageTeamGovernance。
  - legalcoop-web/scripts/live-role-boundary-smoke.mjs：验收字段切到 teamBusinessGovernanceMenuVisible、platformSystemGovernanceMenuVisible、teamBusinessGovernanceRouteAccess、platformSystemGovernanceRouteAccess，并新增 platform UI 采集、网络重试与分步日志。
- 本轮待发布差异不包含以下范围：
  - UI 样式改造
  - 金额链路
  - 工作台
  - 文书归档
  - Java cases 启用
  - 数据库迁移
- 溯源限制：当前 workspace 无法提供可核对的 branch / commit / worktree cleanliness 证据，因此上述差异为“文件面待发布清单”，不是可审计的 git diff。

## 发布前必须全部为绿的门禁

- [ ] 前端生产构建通过。
  - 目标：legalcoop-web
  - 说明：必须提供真实且长度不少于 32 的 JWT_SECRET；缺失或占位值不允许进入 production 构建。
- [ ] Node bundle 语法检查通过。
  - 最低要求：legalcoop-api-node/vite-config-bundle.mjs
  - 建议同时检查：legalcoop-api-node/server.mjs
- [ ] live-role-boundary-smoke.mjs 语法检查通过。
  - 目标：legalcoop-web/scripts/live-role-boundary-smoke.mjs
- [ ] JDK 25 下 Java 窄编译保持通过。
  - 目标：legalcoop-server
  - 基线：pom.xml 强制 [25,26)
  - 建议命令：mvn -q -pl legalcoop-tenant-api -am -DskipTests compile
- [ ] 不启用 Java cases。
  - Java 侧 legalcoop.tenant-api.cases-endpoints-enabled 必须为 false，或依赖默认 false。
  - 不能把 /api/tenant/cases* 代理到 :8080。
- [ ] 不执行数据库迁移，除非本次发布清单明确新增“需要迁移”的独立项。
- [ ] production 发布前必须创建回滚备份。
  - 至少备份 /opt/legalcoop/legalcoop-api-node 与 /opt/legalcoop/legalcoop-web/dist。
  - 若走全量后端覆盖，同步保留 full-backend 备份。
- [ ] production 发布后必须重跑新版 live smoke。
  - 不得以测试站 report.json 替代 production smoke。
- [ ] 生产入口仍指向 Node 主链。
  - 预期：legalcoop.cn -> :3000
  - 预期：无 :8080 Java cases 监听参与租户案件流量
- [ ] 发布溯源缺口已处理或被显式接受。
  - 当前无法确认 branch / commit / worktree cleanliness。
  - 若继续审批，必须把该缺口作为显式风险写入审批结论。

## Java cases 默认关闭边界

- legalcoop-server/DEPLOYMENT_BASELINE.md 已明确 legalcoop.tenant-api.cases-endpoints-enabled=false 为部署基线。
- legalcoop-server/legalcoop-tenant-api/src/main/java/com/legalcoop/tenant/config/CaseApiExposureConfig.java 的默认值为 @Value("${legalcoop.tenant-api.cases-endpoints-enabled:false}")。
- production 发布前检查只允许确认“Java cases 默认关闭边界未漂移”，不允许把 Java cases 视为本次发布范围。
- 若发现任何配置、代理、监听或发布脚本企图让 /api/tenant/cases* 落到 Java，必须中止本次 production 发布审批。

## Production smoke 验收重点

- 只能使用以下新版字段作为发布后验收依据：
  - teamBusinessGovernanceMenuVisible
  - platformSystemGovernanceMenuVisible
  - teamBusinessGovernanceRouteAccess
  - platformSystemGovernanceRouteAccess
- 发布后 smoke 必须同时满足：
  - platformAdmin 可以访问平台系统治理。
  - systemAdminCandidate 可以访问团队业务治理。
  - businessLead 可以访问团队业务治理。
  - businessLead 不能访问平台系统治理。
  - leadLawyer、assistant、sameTenantNonMember 不能看到治理入口。
  - 普通成员不能看到“所有案件 / 案件总监 / 全所案件”。
  - myCasesRoleBucketsVisible 保持为 true。
  - filterOptionsExposeRoles 保持为 true。
  - nonMemberCaseAccessBlocked 保持为 true。
  - crossTenantCaseAccessBlocked 保持为 true。
  - systemAdminCandidateCaseAccessBlocked 保持为 true。
  - owner / lead / member 正向访问保持正常。

## 回滚方案

- 发布前创建 release-时间戳 备份目录。
- 若发布后任一门禁或新版 smoke 失败：
  - 立即停止继续放量或补改。
  - 用最新 release-时间戳 备份恢复 /opt/legalcoop/legalcoop-api-node。
  - 用最新 release-时间戳 备份恢复 /opt/legalcoop/legalcoop-web/dist。
  - reload production PM2 进程 legalcoop-api。
  - 恢复后重测 https://legalcoop.cn 基础探针。
  - 恢复后再次确认 production 不启用 Java cases。
- 若本次走 FULL_BACKEND_SYNC=1，全量后端目录回滚优先使用 full-backend 备份。

## 未提交或无法溯源变更

- 当前无法确认是否存在未提交变更。
- 当前无法确认 branch。
- 当前无法确认 commit。
- 当前无法确认 worktree cleanliness。
- 原因：
  - 当前 workspace 未提供可用的 .git 元数据证据链。
  - 当前 shell 也不可用 git 命令，无法做最低限度 rev-parse / status 复核。
- 结论：该项属于显式发布溯源缺口；可以进入 production 发布审批讨论，但不能假装该缺口不存在。

## 禁止事项

- 不要直接发布。
- 不要改 UI。
- 不要改金额链路。
- 不要改工作台。
- 不要改文书归档。
- 不要启用 Java cases。
- 不要用旧 `*HasGovernanceMenu` 字段作为验收依据。
- 不要把测试站通过直接等同于 production 已通过。

## 审批结论模板

- 当前结论：测试站新权限口径已通过；production 尚未发布。
- 可以进入的环节：production 发布审批 / 确认环节。
- 不可以直接做的事：跳过门禁直接发布 production。
- 审批前必须明确记录的约束：
  - 发布前完成上述全部绿灯门禁。
  - Java cases 保持默认关闭。
  - 不执行数据库迁移，除非另有明确批准。
  - 发布后重跑新版 live smoke。
  - 以新版字段完成验收。
  - 接受或补齐 Git / commit / worktree 溯源缺口。