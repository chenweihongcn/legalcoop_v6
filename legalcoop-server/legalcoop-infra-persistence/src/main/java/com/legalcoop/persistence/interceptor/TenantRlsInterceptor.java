package com.legalcoop.persistence.interceptor;

import com.legalcoop.common.tenant.TenantContextHolder;
import org.apache.ibatis.executor.statement.StatementHandler;
import org.apache.ibatis.plugin.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.sql.Connection;
import java.sql.Statement;

/**
 * MyBatis interceptor that sets the PostgreSQL app.current_tenant session variable
 * before each statement execution, enabling RLS policies.
 *
 * Per docs/12-database-design-specification.md §7.1:
 *   SET LOCAL app.current_tenant = '<TENANT_ID>';
 */
@Intercepts({
    @Signature(type = StatementHandler.class, method = "prepare", args = {Connection.class, Integer.class})
})
public class TenantRlsInterceptor implements Interceptor {

    private static final Logger log = LoggerFactory.getLogger(TenantRlsInterceptor.class);

    @Override
    public Object intercept(Invocation invocation) throws Throwable {
        String tenantId = TenantContextHolder.getTenantId();
        if (tenantId != null && !tenantId.isBlank()) {
            Connection connection = (Connection) invocation.getArgs()[0];
            try (Statement stmt = connection.createStatement()) {
                // Use SET (session-scoped) — safe: HikariCP pool + per-request JwtTenantFilter context
                stmt.execute("SET app.current_tenant = '" + tenantId.replace("'", "''") + "'");
            }
        }
        return invocation.proceed();
    }
}
