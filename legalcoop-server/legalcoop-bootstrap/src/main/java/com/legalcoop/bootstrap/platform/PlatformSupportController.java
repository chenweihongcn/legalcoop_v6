package com.legalcoop.bootstrap.platform;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.tenant.service.AuditService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import jakarta.servlet.http.HttpServletRequest;
import java.util.*;

/**
 * Platform tenant support controller.
 *
 * Provides support note management and activity summary per tenant.
 * Both platform_admin and platform_support have full access.
 * Tenant tokens are rejected at the filter level (403).
 */
@RestController
@RequestMapping("/api/platform/tenants/{tenantId}")
public class PlatformSupportController {

    private final JdbcTemplate jdbcTemplate;
    private final PlatformPermissionService permService;
    private final AuditService auditService;

    public PlatformSupportController(JdbcTemplate jdbcTemplate,
                                      PlatformPermissionService permService,
                                      AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permService = permService;
        this.auditService = auditService;
    }

    // ──────── Support Notes List ────────

    /**
     * GET /api/platform/tenants/{tenantId}/support-notes
     * Permission: platform.support.view
     */
    @GetMapping("/support-notes")
    @Transactional
    public ApiResponse<Map<String, Object>> listSupportNotes(
            @PathVariable String tenantId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            HttpServletRequest request) {

        permService.requirePermission("platform.support.view");
        String requestId = request.getHeader("X-Request-Id");

        // No RLS bypass needed — support_notes is in platform_app schema (no RLS)
        Integer total = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM platform_app.support_notes WHERE tenant_id = ?",
            Integer.class, tenantId);

        int offset = (page - 1) * size;
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, tenant_id, category, content, created_by, created_at " +
            "FROM platform_app.support_notes WHERE tenant_id = ? " +
            "ORDER BY created_at DESC LIMIT ? OFFSET ?",
            tenantId, size, offset);

        List<Map<String, Object>> items = rows.stream().map(row -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("noteId", row.get("id"));
            item.put("tenantId", row.get("tenant_id"));
            item.put("category", row.get("category"));
            item.put("content", row.get("content"));
            item.put("createdBy", row.get("created_by"));
            item.put("createdAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
            return item;
        }).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", total != null ? total : 0);

        auditService.logPlatform(
            "PLATFORM_SUPPORT_NOTE_LIST_VIEW", "TENANT", tenantId,
            "SUCCESS", "{}",
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Support Notes Create ────────

    /**
     * POST /api/platform/tenants/{tenantId}/support-notes
     * Permission: platform.support.note.create
     */
    @PostMapping("/support-notes")
    @Transactional
    public ApiResponse<Map<String, Object>> createSupportNote(
            @PathVariable String tenantId,
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {

        permService.requirePermission("platform.support.note.create");
        String requestId = request.getHeader("X-Request-Id");

        String category = body.getOrDefault("category", "GENERAL");
        String content = body.get("content");
        if (content == null || content.isBlank()) {
            return ApiResponse.error("BAD_REQUEST", "content is required", requestId);
        }

        String noteId = "SN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String createdBy = PlatformContextHolder.getUserId();

        jdbcTemplate.update(
            "INSERT INTO platform_app.support_notes (id, tenant_id, category, content, created_by, created_at) " +
            "VALUES (?, ?, ?, ?, ?, NOW())",
            noteId, tenantId, category, content, createdBy);

        Map<String, Object> created = new LinkedHashMap<>();
        created.put("noteId", noteId);
        created.put("tenantId", tenantId);
        created.put("category", category);
        created.put("content", content);
        created.put("createdBy", createdBy);

        auditService.logPlatform(
            "PLATFORM_SUPPORT_NOTE_CREATE", "SUPPORT_NOTE", noteId,
            "SUCCESS", "{}",
            createdBy, PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(created, requestId);
    }

    // ──────── Activity Summary ────────

    /**
     * GET /api/platform/tenants/{tenantId}/activity-summary
     * Permission: platform.support.view
     *
     * Aggregates recent activity from audit_events for this tenant.
     */
    @GetMapping("/activity-summary")
    @Transactional
    public ApiResponse<Map<String, Object>> activitySummary(
            @PathVariable String tenantId,
            HttpServletRequest request) {

        permService.requirePermission("platform.support.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        // Recent case count (last 30 days)
        Integer recentCaseCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE tenant_id = ? AND created_at >= NOW() - INTERVAL '30 days'",
            Integer.class, tenantId);

        // Recent audit count (last 7 days)
        Integer recentAuditCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.audit_events WHERE tenant_id = ? AND created_at >= NOW() - INTERVAL '7 days'",
            Integer.class, tenantId);

        // Last activity
        String lastActivityAt = jdbcTemplate.queryForObject(
            "SELECT MAX(created_at)::text FROM tenant_app.audit_events WHERE tenant_id = ?",
            String.class, tenantId);

        // Highlights: recent 5 audit events as highlights
        List<Map<String, Object>> highlightRows = jdbcTemplate.queryForList(
            "SELECT action_code, actor_user_id, target_type, target_id, created_at " +
            "FROM tenant_app.audit_events WHERE tenant_id = ? " +
            "ORDER BY created_at DESC LIMIT 5",
            tenantId);

        List<Map<String, Object>> highlights = highlightRows.stream().map(row -> {
            Map<String, Object> h = new LinkedHashMap<>();
            h.put("actionCode", row.get("action_code"));
            h.put("actor", row.get("actor_user_id"));
            h.put("targetType", row.get("target_type"));
            h.put("targetId", row.get("target_id"));
            h.put("createdAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
            return h;
        }).toList();

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("tenantId", tenantId);
        summary.put("recentCaseCount", recentCaseCount != null ? recentCaseCount : 0);
        summary.put("recentAuditCount", recentAuditCount != null ? recentAuditCount : 0);
        summary.put("lastActivityAt", lastActivityAt);
        summary.put("highlights", highlights);

        auditService.logPlatform(
            "PLATFORM_TENANT_ACTIVITY_VIEW", "TENANT", tenantId,
            "SUCCESS", "{}",
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(summary, requestId);
    }
}
