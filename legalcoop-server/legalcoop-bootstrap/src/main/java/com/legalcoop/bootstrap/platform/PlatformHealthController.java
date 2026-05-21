package com.legalcoop.bootstrap.platform;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.tenant.service.AuditService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import jakarta.servlet.http.HttpServletRequest;
import java.time.OffsetDateTime;
import java.util.*;

/**
 * Platform health summary controller.
 * GET /api/platform/health/summary
 */
@RestController
@RequestMapping("/api/platform/health")
public class PlatformHealthController {

    private final JdbcTemplate jdbcTemplate;
    private final PlatformPermissionService permService;
    private final AuditService auditService;

    public PlatformHealthController(JdbcTemplate jdbcTemplate,
                                     PlatformPermissionService permService,
                                     AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permService = permService;
        this.auditService = auditService;
    }

    @GetMapping("/summary")
    @Transactional
    public ApiResponse<Map<String, Object>> healthSummary(HttpServletRequest request) {
        permService.requirePermission("platform.health.view");
        String requestId = request.getHeader("X-Request-Id");

        // Enable platform bypass for cross-tenant queries (transaction-scoped)
        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        Integer tenantsCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(DISTINCT tenant_id) FROM tenant_app.tenants", Integer.class);
        Integer activeTenantsCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(DISTINCT tenant_id) FROM tenant_app.tenants WHERE status = 'ACTIVE'", Integer.class);
        Integer casesCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases", Integer.class);
        Integer recentAuditCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.audit_events WHERE created_at > NOW() - INTERVAL '24 hours'",
            Integer.class);

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("tenantsCount", tenantsCount != null ? tenantsCount : 0);
        summary.put("activeTenantsCount", activeTenantsCount != null ? activeTenantsCount : 0);
        summary.put("casesCount", casesCount != null ? casesCount : 0);
        summary.put("recentAuditCount", recentAuditCount != null ? recentAuditCount : 0);
        summary.put("generatedAt", OffsetDateTime.now().toString());

        auditService.logPlatform("PLATFORM_HEALTH_VIEW", "PLATFORM", null, "SUCCESS", null,
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(summary, requestId);
    }
}
