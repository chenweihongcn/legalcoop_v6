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
 * Platform dashboard controller — minimal ops dashboard.
 *
 * Endpoints:
 *   GET /api/platform/dashboard/summary
 *   GET /api/platform/dashboard/attention-tenants
 *   GET /api/platform/dashboard/recent-tickets
 */
@RestController
@RequestMapping("/api/platform/dashboard")
public class PlatformDashboardController {

    private final JdbcTemplate jdbcTemplate;
    private final PlatformPermissionService permService;
    private final AuditService auditService;

    public PlatformDashboardController(JdbcTemplate jdbcTemplate,
                                        PlatformPermissionService permService,
                                        AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permService = permService;
        this.auditService = auditService;
    }

    // ──────── Summary ────────

    @GetMapping("/summary")
    @Transactional
    public ApiResponse<Map<String, Object>> summary(HttpServletRequest request) {
        permService.requirePermission("platform.dashboard.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        Integer tenantsCount = q("SELECT COUNT(*) FROM tenant_app.tenants");
        Integer activeCount = q("SELECT COUNT(*) FROM tenant_app.tenants WHERE status = 'ACTIVE'");
        Integer suspendedCount = q("SELECT COUNT(*) FROM tenant_app.tenants WHERE status = 'SUSPENDED'");

        Integer ticketsOpen = q("SELECT COUNT(*) FROM platform_app.support_tickets WHERE status = 'OPEN'");
        Integer ticketsInProgress = q("SELECT COUNT(*) FROM platform_app.support_tickets WHERE status = 'IN_PROGRESS'");
        Integer ticketsResolved = q("SELECT COUNT(*) FROM platform_app.support_tickets WHERE status = 'RESOLVED'");

        // Storage usage: sum of file_size from tenant_app.files, convert bytes to MB
        Long storageBytes = jdbcTemplate.queryForObject(
            "SELECT COALESCE(SUM(file_size), 0) FROM tenant_app.files", Long.class);
        long storageMb = (storageBytes != null ? storageBytes : 0) / (1024 * 1024);

        // Cases count
        Integer casesCount = q("SELECT COUNT(*) FROM tenant_app.cases");

        // Recent audit (24h)
        Integer recentAudit = q("SELECT COUNT(*) FROM tenant_app.audit_events WHERE created_at > NOW() - INTERVAL '24 hours'");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tenantsCount", val(tenantsCount));
        result.put("activeTenantsCount", val(activeCount));
        result.put("suspendedTenantsCount", val(suspendedCount));
        result.put("ticketsOpenCount", val(ticketsOpen));
        result.put("ticketsInProgressCount", val(ticketsInProgress));
        result.put("ticketsResolvedCount", val(ticketsResolved));
        result.put("casesCount", val(casesCount));
        result.put("storageUsageMb", storageMb);
        result.put("recentAuditCount", val(recentAudit));
        result.put("generatedAt", OffsetDateTime.now().toString());

        auditService.logPlatform("PLATFORM_DASHBOARD_VIEW", "PLATFORM", null,
            "SUCCESS", "{}", PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Attention Tenants ────────

    @GetMapping("/attention-tenants")
    @Transactional
    public ApiResponse<Map<String, Object>> attentionTenants(HttpServletRequest request) {
        permService.requirePermission("platform.dashboard.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        // Rule 1: SUSPENDED tenants
        List<Map<String, Object>> suspended = jdbcTemplate.queryForList(
            "SELECT t.tenant_id, t.tenant_name, t.status, t.storage_quota_mb, " +
            "COALESCE((SELECT SUM(f.file_size) FROM tenant_app.files f WHERE f.tenant_id = t.tenant_id), 0) / (1024*1024) AS storage_usage_mb, " +
            "COALESCE((SELECT COUNT(*) FROM platform_app.support_tickets tk WHERE tk.tenant_id = t.tenant_id AND tk.status IN ('OPEN','IN_PROGRESS')), 0) AS open_tickets, " +
            "t.updated_at " +
            "FROM tenant_app.tenants t WHERE t.status = 'SUSPENDED' ORDER BY t.updated_at DESC LIMIT 10");

        // Rule 2: Tenants with 2+ open/in_progress tickets
        List<Map<String, Object>> highTickets = jdbcTemplate.queryForList(
            "SELECT t.tenant_id, t.tenant_name, t.status, t.storage_quota_mb, " +
            "COALESCE((SELECT SUM(f.file_size) FROM tenant_app.files f WHERE f.tenant_id = t.tenant_id), 0) / (1024*1024) AS storage_usage_mb, " +
            "(SELECT COUNT(*) FROM platform_app.support_tickets tk WHERE tk.tenant_id = t.tenant_id AND tk.status IN ('OPEN','IN_PROGRESS')) AS open_tickets, " +
            "t.updated_at " +
            "FROM tenant_app.tenants t WHERE t.status = 'ACTIVE' " +
            "AND (SELECT COUNT(*) FROM platform_app.support_tickets tk WHERE tk.tenant_id = t.tenant_id AND tk.status IN ('OPEN','IN_PROGRESS')) >= 2 " +
            "ORDER BY open_tickets DESC LIMIT 10");

        // Rule 3: Storage usage >= 80% of quota
        List<Map<String, Object>> highStorage = jdbcTemplate.queryForList(
            "SELECT t.tenant_id, t.tenant_name, t.status, t.storage_quota_mb, " +
            "COALESCE((SELECT SUM(f.file_size) FROM tenant_app.files f WHERE f.tenant_id = t.tenant_id), 0) / (1024*1024) AS storage_usage_mb, " +
            "COALESCE((SELECT COUNT(*) FROM platform_app.support_tickets tk WHERE tk.tenant_id = t.tenant_id AND tk.status IN ('OPEN','IN_PROGRESS')), 0) AS open_tickets, " +
            "t.updated_at " +
            "FROM tenant_app.tenants t WHERE t.status = 'ACTIVE' AND t.storage_quota_mb > 0 " +
            "AND COALESCE((SELECT SUM(f.file_size) FROM tenant_app.files f WHERE f.tenant_id = t.tenant_id), 0) / (1024*1024) >= t.storage_quota_mb * 0.8 " +
            "ORDER BY storage_usage_mb DESC LIMIT 10");

        // Deduplicate and merge
        Map<String, Map<String, Object>> merged = new LinkedHashMap<>();
        for (Map<String, Object> row : suspended) {
            String tid = (String) row.get("tenant_id");
            if (!merged.containsKey(tid)) merged.put(tid, mapAttention(row, "SUSPENDED", "Tenant is suspended"));
        }
        for (Map<String, Object> row : highTickets) {
            String tid = (String) row.get("tenant_id");
            if (!merged.containsKey(tid)) merged.put(tid, mapAttention(row, "HIGH_TICKETS", "2+ open tickets"));
        }
        for (Map<String, Object> row : highStorage) {
            String tid = (String) row.get("tenant_id");
            if (!merged.containsKey(tid)) merged.put(tid, mapAttention(row, "STORAGE_HIGH", "Storage usage >= 80%"));
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", new ArrayList<>(merged.values()));
        result.put("total", merged.size());

        auditService.logPlatform("PLATFORM_ATTENTION_TENANTS_VIEW", "PLATFORM", null,
            "SUCCESS", "{}", PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Recent Tickets ────────

    @GetMapping("/recent-tickets")
    @Transactional
    public ApiResponse<Map<String, Object>> recentTickets(HttpServletRequest request) {
        permService.requirePermission("platform.dashboard.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT t.ticket_id, t.tenant_id, tn.tenant_name, t.title, t.status, " +
            "t.priority, t.assignee_id, t.updated_at " +
            "FROM platform_app.support_tickets t " +
            "LEFT JOIN tenant_app.tenants tn ON tn.tenant_id = t.tenant_id " +
            "ORDER BY t.updated_at DESC LIMIT 10");

        List<Map<String, Object>> items = rows.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ticketId", r.get("ticket_id"));
            m.put("tenantId", r.get("tenant_id"));
            m.put("tenantName", r.get("tenant_name"));
            m.put("title", r.get("title"));
            m.put("status", r.get("status"));
            m.put("priority", r.get("priority"));
            m.put("assigneeName", resolveAssigneeName(str(r.get("assignee_id"))));
            m.put("updatedAt", str(r.get("updated_at")));
            return m;
        }).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", items.size());

        auditService.logPlatform("PLATFORM_RECENT_TICKETS_VIEW", "PLATFORM", null,
            "SUCCESS", "{}", PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ── helpers ──

    private Map<String, Object> mapAttention(Map<String, Object> row, String reasonCode, String reasonMsg) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("tenantId", row.get("tenant_id"));
        m.put("tenantName", row.get("tenant_name"));
        m.put("status", row.get("status"));
        m.put("reasonCode", reasonCode);
        m.put("reasonMessage", reasonMsg);
        m.put("openTickets", row.get("open_tickets"));
        m.put("storageUsageMb", row.get("storage_usage_mb"));
        m.put("storageQuotaMb", row.get("storage_quota_mb"));
        m.put("lastActivityAt", str(row.get("updated_at")));
        return m;
    }

    private String resolveAssigneeName(String id) {
        if (id == null || id.isBlank()) return null;
        if (id.contains("ADMIN")) return "\u5e73\u53f0\u7ba1\u7406\u5458";
        if (id.contains("SUPPORT")) return "\u5e73\u53f0\u652f\u6301";
        return id;
    }

    private Integer q(String sql) { return jdbcTemplate.queryForObject(sql, Integer.class); }
    private int val(Integer v) { return v != null ? v : 0; }
    private static String str(Object o) { return o != null ? o.toString() : null; }
}
