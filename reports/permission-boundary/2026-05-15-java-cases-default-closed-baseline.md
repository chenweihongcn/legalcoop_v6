# Java 并行 Cases 默认关闭补记

日期：2026-05-15
范围：Java 并行 tenant cases 风险收口
状态：阶段性认可

## 本轮结论

本轮不继续维护 Java 第二套 cases 权限真源，而是采用默认关闭、显式启用、启用前单独验收的风险控制策略。

当前可以确认：

- 现网 test / prod 主链均走 Node。
- Node 是当前案件主链真源。
- Java tenant cases 接口不是当前现网入口。
- Java /api/tenant/cases 与 /api/tenant/cases/** 已在代码层默认关闭。
- 除非未来显式设置 legalcoop.tenant-api.cases-endpoints-enabled=true，否则 Java cases 不再参与案件权限主链验收。

## 已确认事实

- test.legalcoop.cn 当前代理到 Node 3100。
- legalcoop.cn 与当前生产 nginx 通配入口当前代理到 Node 3000。
- 当前生产主机未发现 Java 8080 监听。
- Java systemd 服务当前为 inactive。
- Java tenant-api 已通过 CaseApiExposureConfig 默认拦截 /api/tenant/cases 与 /api/tenant/cases/**。
- Java cases 显式启用配置项为 legalcoop.tenant-api.cases-endpoints-enabled=true。
- 测试站、生产环境的默认部署基线要求 legalcoop.tenant-api.cases-endpoints-enabled=false，或不配置并依赖代码默认 false。

## 为什么采用默认关闭而不是继续补第二套权限

Java 侧当前仍保留多处和 Node 主链不一致的旧语义，包括但不限于：

- 整租户列案逻辑仍是旧口径。
- 我的案件桶仍是旧实现。
- filter-options 仍返回旧角色码。
- TEAM_LEAD / TEAM_ADMIN 归一化仍存在混淆。

继续补第二套 Java cases 权限，会形成两个真源并提高未来回退风险；当前更合理的收口方式是默认阻断。

## JDK 25 构建基线补记

- legalcoop-server 根 pom 已要求 JDK 25。
- 本轮已在本机切换到 JDK 25，并执行 mvn -pl legalcoop-tenant-api -am -DskipTests compile。
- 本轮结果可视为“JDK 25 下 Java 窄编译通过”。
- 本轮未宣称 Java 全量测试或全量启动校验通过。

## 本轮未做事项

- 本轮未做 live Java 启动验证。
- 本轮未做运行态 /api/tenant/cases 阻断验证。
- 当前完成的是代码层默认拦截、配置基线和 JDK 25 窄编译，不等同于目标环境已完成 live 阻断验证。
- 如果未来要启用 Java 服务，需先补做运行态阻断验证与 Java cases 权限验收。

## 明确保留边界

以下表述仍然不能写：

- Java cases 权限已经和 Node 完全对齐。

因为本轮策略是默认阻断，不是同步维护第二套权限实现。

## 当前阶段性验收口径

可以使用以下表述：

“Node 主链权限边界已阶段性闭环；Java tenant cases 并行风险已通过默认关闭策略收口。除非未来显式启用 Java cases 并完成单独验收，否则 Java 不再作为案件权限验收主链。”
