# LegalCoop Server (执联云)

## 技术栈
- Java 25 + Spring Boot 3
- MyBatis-Plus
- PostgreSQL 15 + Row-Level Security
- Flyway Migrations
- AWS SDK v2 (MinIO-compatible S3)

## 前置依赖

```bash
# 启动 PostgreSQL + MinIO
docker compose -f config/docker-compose.example.yml up -d
```

- Java 构建基线固定为 JDK 25。根模块 `maven-enforcer-plugin` 会拒绝非 JDK 25 的 Maven 构建。

## 构建

```powershell
$env:JAVA_HOME="C:\Users\admin\.jdk\jdk-25"
$env:Path="$env:JAVA_HOME\bin;$env:Path"
mvn -pl legalcoop-tenant-api -am -DskipTests compile
mvn package -DskipTests
```

如需使用类 Unix shell:

```bash
export JAVA_HOME="$HOME/.jdk/jdk-25"
export PATH="$JAVA_HOME/bin:$PATH"
mvn -pl legalcoop-tenant-api -am -DskipTests compile
```

## 运行

```bash
java -jar legalcoop-bootstrap/target/legalcoop-bootstrap-0.1.0-SNAPSHOT.jar \
  --spring.profiles.active=dev
```

健康检查: `GET http://localhost:8080/actuator/health/liveness`

## Java Cases 默认关闭

- `legalcoop.tenant-api.cases-endpoints-enabled` 未配置时默认等同于 `false`。
- Spring 环境变量写法为 `LEGALCOOP_TENANT_API_CASES_ENDPOINTS_ENABLED=false`。
- 测试站、生产环境不得隐式启用 Java `/api/tenant/cases` 与 `/api/tenant/cases/**`。
- Node 仍是案件列表、我的案件、`filter-options`、案件详情和案件级子资源的主链真源。
- 如需显式设为 `true`，必须先完成单独的 Java cases 权限语义验收；这不属于当前默认部署基线。
- 部署与运维要求详见 `DEPLOYMENT_BASELINE.md`。

## 生成 Dev Token

三种角色的开发令牌:

```bash
# case_operator (全权限)
curl -s -X POST http://localhost:8080/api/auth/dev-token \
  -H "Content-Type: application/json" \
  -d '{"userId":"U-1001","tenantId":"T-DEMO-001","roleCode":"case_operator"}'

# restricted_viewer (只读)
curl -s -X POST http://localhost:8080/api/auth/dev-token \
  -H "Content-Type: application/json" \
  -d '{"userId":"U-1003","tenantId":"T-DEMO-001","roleCode":"restricted_viewer"}'

# other_tenant (跨租户)
curl -s -X POST http://localhost:8080/api/auth/dev-token \
  -H "Content-Type: application/json" \
  -d '{"userId":"U-2001","tenantId":"T-OTHER-001","roleCode":"case_operator"}'
```

## Migration

Flyway 在启动时自动执行。当前 migration 版本:
- V20260310_0100 ~ V20260310_3400

如需手动执行:
```bash
mvn -pl legalcoop-infra-persistence flyway:migrate \
  -Dflyway.url=jdbc:postgresql://localhost:5432/legalcoop \
  -Dflyway.user=lc_migration -Dflyway.password=lc_migration_pass
```

## 跑 Smoke Test

```bash
bash scripts/smoke_test.sh
```

## 模块结构

```
legalcoop-bootstrap/    # Spring Boot 启动入口
legalcoop-common/       # DTO, 异常, 租户上下文
legalcoop-infra-persistence/ # Entity, Mapper, Migration
legalcoop-tenant-api/   # Controller, Service (团队端API)
```

## RLS / RBAC

- 所有业务表启用 RLS,通过 `app.current_tenant` session 变量隔离
- 应用使用 `lc_app` 用户(非 superuser, 无 bypassrls)
- RBAC 通过 `role_permissions` 表 + `PermissionService.requirePermission()` 实现
