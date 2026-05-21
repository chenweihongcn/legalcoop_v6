package com.legalcoop.bootstrap.platform;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.tenant.service.AuditService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import jakarta.servlet.http.HttpServletRequest;
import java.util.*;

/**
 * Tenant status management controller.
 *
 * GET  /api/platform/tenants/{tenantId}/status — view status (admin + support)
 * PATCH /api/platform/tenants/{tenantId}/status — update status (admin only)
 *
 * Allowed statuses: ACTIVE, SUSPENDED
 * Suspended tenants are blocked at JwtTenantFilter level (403).
 */
@RestController
@RequestMapping("/api/platform/tenants/{tenantId}/status")
public class PlatformTenantStatusController {

    private static final Set<String> ALLOWED_STATUSES = Set.of("ACTIVE", "SUSPENDED");

    private final JdbcTemplate jdbcTemplate;
    private final PlatformPermissionService permService;
    private final AuditService auditService;

    public PlatformTenantStatusController(JdbcTemplate jdbcTemplate,
                                           PlatformPermissionService permService,
                                           AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permService = permService;
        this.auditService = auditService;
    }

    /**
     * GET — view tenant status.
     * Permission: platform.tenant.status.view (admin + support)
     */
    @GetMapping
    @Transactional
    public ApiResponse<Map<String, Object>> getStatus(
            @PathVariable String tenantId,
            HttpServletRequest request) {

        permService.requirePermission("platform.tenant.status.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT tenant_id, tenant_name, status, status_reason, updated_by, updated_at " +
            "FROM tenant_app.tenants WHERE tenant_id = ?", tenantId);

        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Tenant not found: " + tenantId);
        }

        Map<String, Object> row = rows.get(0);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tenantId", row.get("tenant_id"));
        result.put("tenantName", row.get("tenant_name"));
        result.put("currentStatus", row.get("status"));
        result.put("reason", row.get("status_reason"));
        result.put("updatedBy", row.get("updated_by"));
        result.put("updatedAt", row.get("updated_at") != null ? row.get("updated_at").toString() : null);

        auditService.logPlatform(
            "PLATFORM_TENANT_STATUS_VIEW", "TENANT", tenantId,
            "SUCCESS", "{}",
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    /**
     * PATCH — update tenant status.
     * Permission: platform.tenant.status.update (admin only)
     * Only ACTIVE ↔ SUSPENDED transitions allowed.
     */
    @PatchMapping
    @Transactional
    public ApiResponse<Map<String, Object>> updateStatus(
            @PathVariable String tenantId,
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {

        permService.requirePermission("platform.tenant.status.update");
        String requestId = request.getHeader("X-Request-Id");

        String newStatus = body.get("status");
        String reason = body.getOrDefault("reason", "");

        if (newStatus == null || !ALLOWED_STATUSES.contains(newStatus)) {
            return ApiResponse.error("BAD_REQUEST",
                "status must be one of: " + ALLOWED_STATUSES, requestId);
        }

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        // Verify tenant exists
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT tenant_id, status FROM tenant_app.tenants WHERE tenant_id = ?", tenantId);

        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Tenant not found: " + tenantId);
        }

        String oldStatus = (String) rows.get(0).get("status");
        String updatedBy = PlatformContextHolder.getUserId();

        // Update
        jdbcTemplate.update(
            "UPDATE tenant_app.tenants SET status = ?, status_reason = ?, " +
            "updated_by = ?, updated_at = NOW() WHERE tenant_id = ?",
            newStatus, reason, updatedBy, tenantId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tenantId", tenantId);
        result.put("previousStatus", oldStatus);
        result.put("currentStatus", newStatus);
        result.put("reason", reason);
        result.put("updatedBy", updatedBy);

        // Audit with detail
        String detailJson = String.format(
            "{\"oldStatus\":\"%s\",\"newStatus\":\"%s\",\"reason\":\"%s\"}",
            oldStatus, newStatus, reason.replace("\"", "\\\""));

        auditService.logPlatform(
            "PLATFORM_TENANT_STATUS_UPDATE", "TENANT", tenantId,
            "SUCCESS", detailJson,
            updatedBy, PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }
}
