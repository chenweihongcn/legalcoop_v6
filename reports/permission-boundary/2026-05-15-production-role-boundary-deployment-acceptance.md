# 生产环境权限边界正式部署验收记录

日期：2026-05-15
环境：production
域名：https://legalcoop.cn
状态：正式上线验收通过
范围：Node 主链权限收口正式发布；Java cases 默认关闭边界复核

## 发布基本信息

- 发布环境：production
- 发布域名：https://legalcoop.cn
- 发布时间：2026-05-15 09:34（北京时间；按回滚备份目录时间戳 release-20260515-093435、PM2 created at 与 prod dist 产物更新时间取证）
- 发布方式：[legalcoop-api-node/auto_deploy.mjs](../../legalcoop-api-node/auto_deploy.mjs)
- 是否跳过迁移：是，SKIP_MIGRATIONS=1
- 是否使用已构建前端产物：是，SKIP_FRONTEND_BUILD=1
- 回滚备份目录：/opt/legalcoop/backups/release-20260515-093435
- legalcoop-api reload 后 pid：1857682
- 服务 created at：2026-05-15T01:34:42.860Z（PM2 独立探针读数）
- https://legalcoop.cn 探针结果：200
- prod dist 产物更新时间：
  - /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs -> 2026-05-15 09:34:35 +0800
  - /opt/legalcoop/legalcoop-web/dist/index.html -> 2026-05-15 09:34:43 +0800

## 发布证据来源

- 本轮 production 发布执行控制台输出
- 远端独立探针结果：prod dist 时间戳、PM2 当前 pid/uptime、https://legalcoop.cn 返回码
- production live smoke 报告：[legalcoop-web/temp/live-role-boundary-smoke/report.json](../../legalcoop-web/temp/live-role-boundary-smoke/report.json)
- 测试站已验收基线：[2026-05-15-test-node-stage-acceptance.md](2026-05-15-test-node-stage-acceptance.md)
- Git 证据链缺口复核：当前 workspace 与各子目录未检出 .git 元数据

## 发布前门禁

- Node bundle 语法检查通过：
  - [legalcoop-api-node/server.mjs](../../legalcoop-api-node/server.mjs)
  - [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs)
  - [legalcoop-api-node/case-bulk-import.mjs](../../legalcoop-api-node/case-bulk-import.mjs)
  - [legalcoop-api-node/case-amount-ledger.mjs](../../legalcoop-api-node/case-amount-ledger.mjs)
  - 以上文件 node --check 结果均为 exit 0
- smoke 脚本语法检查通过：
  - [legalcoop-web/scripts/live-role-boundary-smoke.mjs](../../legalcoop-web/scripts/live-role-boundary-smoke.mjs)
  - node --check 结果为 exit 0
- 前端生产构建通过：
  - legalcoop-web 执行 npm.cmd run build，结果 exit 0
  - 构建存在 Vite chunk size warning，但不构成失败项
- JDK 25 下 Java 窄编译通过：
  - legalcoop-server 执行 mvn -q -pl legalcoop-tenant-api -am -DskipTests compile，结果 exit 0
- 失败项：无

## 发布后 smoke 结果

- smoke 脚本：[legalcoop-web/scripts/live-role-boundary-smoke.mjs](../../legalcoop-web/scripts/live-role-boundary-smoke.mjs)
- 执行目标：production / https://legalcoop.cn
- 退出码：0
- 报告文件：[legalcoop-web/temp/live-role-boundary-smoke/report.json](../../legalcoop-web/temp/live-role-boundary-smoke/report.json)
- smoke 报告生成时间：2026-05-15T01:35:32.541Z
- 是否与测试站验收基线一致：是
- 参考基线：[2026-05-15-test-node-stage-acceptance.md](2026-05-15-test-node-stage-acceptance.md)
- 口径修订说明：本记录原“治理菜单”表述已按当前产品口径拆分为“团队业务治理菜单”和“平台系统治理菜单”；后续重跑 smoke 时，应读取 `teamBusinessGovernanceMenuVisible`、`platformSystemGovernanceMenuVisible`、`teamBusinessGovernanceRouteAccess`，不再使用旧 `*HasGovernanceMenu` 字段判断团队负责人失败。
- smoke 样例案件：
  - roleMatrixCaseId = CASE-XAZYUYQ5
  - nonMemberBoundaryCaseId = CASE-2SDG2VT7

## 权限验收结果

- 口径修订：租户侧应将“团队业务治理”与“平台系统治理”分开判断，团队负责人不再按“看到治理菜单即越权”处理。
- 租户系统管理员与团队负责人应共享本团队业务治理入口：成员治理、客户账号、角色权限、字典体系、LPR利率、任务审批流。
- 团队负责人不等同于平台系统管理员；租户侧菜单和路由不应下放平台底座或跨租户系统治理能力。
- 主办律师、协办成员、同租户非成员不应看到团队业务治理菜单。
- 普通成员不显示高层级案件入口；ordinaryMembersSeeAllCasesMenu 对 leadLawyer、assistant、sameTenantNonMember 均为 false。
- “我的案件”三桶可见；myCasesRoleBucketsVisible 对 systemAdminCandidate、businessLead、leadLawyer、assistant、sameTenantNonMember 均为 true。
- filter-options.roles 返回正常；filterOptionsExposeRoles 对上述测试账号均为 true。
- 同租户非案件成员访问边界案件被挡住；nonMemberCaseAccessBlocked = true。
- 跨租户账号访问边界案件被挡住；crossTenantCaseAccessBlocked = true。
- 系统管理员非案件成员访问边界案件被挡住；systemAdminCandidateCaseAccessBlocked = true。
- owner / lead / member 样例案件桶位正确：
  - businessLead：owner = true
  - leadLawyer：lead = true
  - assistant：member = true
  - sameTenantNonMember：all / owner / lead / member 均为 false
- 正向访问未被打坏；production live smoke 全量通过，未观察到案件可见性与成员边界口径回退。

## Java cases 风险边界

- 生产未发现 cases-endpoints-enabled 显式开启。
- 常见 prod 配置位置未发现 legalcoop.tenant-api.cases-endpoints-enabled=true：
  - /opt/legalcoop/application-prod.yml
  - /opt/legalcoop/legalcoop-server/application-prod.yml
- 监听仍只有 Node 相关端口 3000 和 3100。
- 未发现 8080 Java 监听。
- Java cases 仍保持默认关闭策略；本次仅确认默认关闭风险边界未漂移。
- 本次不能写成“Java cases 权限已与 Node 完全对齐”；当前只能写成“Java cases 默认关闭风险边界未漂移”。

## Git 证据链缺口

- Git branch：无法确认
- Git commit：无法确认
- worktree cleanliness：无法确认
- 原因：当前部署 workspace 和各子目录没有 .git 元数据，因此本次无法确认 branch、commit 和 worktree cleanliness。
- 影响：不影响本次 production live smoke 结论，但影响发布溯源完整性。
- 后续建议：
  - 后续部署包或发布目录应保留 commit 标识文件；或
  - 在构建产物或 build-info 中写入 commit；或
  - 在部署记录中显式写入构建时 commit。

## 最终结论

本次 production 发布已完成。发布后 production live smoke 通过，案件可见性、成员边界与测试站已验收基线一致；本记录中的治理菜单语义已按当前产品口径修订为“团队业务治理”和“平台系统治理”两类，Java cases 默认关闭边界未漂移。

但本次部署工作区缺少 Git 元数据，branch、commit、worktree cleanliness 无法确认，应作为发布溯源缺口记录。