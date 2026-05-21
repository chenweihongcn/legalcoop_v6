# LegalCoop Server Deployment Baseline

日期：2026-05-15
范围：legalcoop-server Java 模块构建与部署基线
状态：生效

## 当前主链结论

- test.legalcoop.cn 当前代理到 Node 3100。
- legalcoop.cn 与当前生产 nginx 通配入口当前代理到 Node 3000。
- 当前生产主机未发现 Java 8080 监听，Java systemd 服务为 inactive。
- Node 是案件列表、我的案件、filter-options、案件详情和案件级子资源的主链真源。

## Java Cases 暴露基线

- 配置项：legalcoop.tenant-api.cases-endpoints-enabled=false
- Spring 环境变量写法：LEGALCOOP_TENANT_API_CASES_ENDPOINTS_ENABLED=false
- 代码默认值：未配置时等同于 false，由 legalcoop-tenant-api 的 CaseApiExposureConfig 默认拦截 /api/tenant/cases 与 /api/tenant/cases/**。
- 测试站、生产环境不得隐式启用 Java cases。
- Java 不再作为 /api/tenant/cases、/api/tenant/cases/my、/api/tenant/cases/filter-options 的默认候选入口。
- 如需显式设置为 true，必须先完成单独的 Java cases 权限语义验收；未验收前不得在 test/prod 打开。

## 运维要求

- 任何 nginx 或网关调整都不得把 /api/tenant/cases 或 /api/tenant/cases/** 重新代理到 8080。
- Java 侧如需保留，只允许承接经过单独批准的非 cases 专用路径；当前脚本仅允许 delay-interest 这类定向路由。
- Java application-prod.yml 应显式写入 legalcoop.tenant-api.cases-endpoints-enabled: false；即使漏配，运行时默认值仍为 false。
- 对 test/prod 的 Java 服务启停、systemd 改写、Nginx 改写，必须保留 Node 对 cases 主链的所有权。

## JDK 25 构建基线

- legalcoop-server 根模块 Maven enforcer 要求 JDK 25，版本区间为 [25,26)。
- 本地或 CI 构建必须先设置 JAVA_HOME 指向 JDK 25，再执行 Maven。
- 推荐本地命令：

```powershell
$env:JAVA_HOME="C:\Users\admin\.jdk\jdk-25"
$env:Path="$env:JAVA_HOME\bin;$env:Path"
mvn -pl legalcoop-tenant-api -am -DskipTests compile
```

## 本轮验证说明

- 已在本机 JDK 25 下执行 mvn -pl legalcoop-tenant-api -am -DskipTests compile，并进入 release 25 编译链且产出 tenant-api 目标 class。
- 这次验证等同于 JDK 25 窄编译通过，不等同于 Java 全量测试通过。
- 本轮未做 live Java 启动或运行态 /api/tenant/cases 阻断验证。
- 本轮未把 Java cases 权限语义补齐到 Node，也不应把本文件解读为“Java cases 已与 Node 完全对齐”。

## 启用前提

只有同时满足以下条件，才允许把 legalcoop.tenant-api.cases-endpoints-enabled 显式设为 true：

1. 已完成单独的 Java cases 权限语义验收。
2. 已确认 TEAM_ADMIN、TENANT_TEAM_LEAD、系统管理员、普通成员的可见性语义与 Node 主链一致。
3. 已确认 /cases、/cases/my、/cases/filter-options、详情和案件级子资源通过独立 smoke 或接口验收。
4. 已补做 live Java 启动与运行态 /api/tenant/cases 阻断验证，确认默认关闭在目标环境实际生效。
5. 已明确记录此次启用的环境、目的、回滚方式和责任人。
