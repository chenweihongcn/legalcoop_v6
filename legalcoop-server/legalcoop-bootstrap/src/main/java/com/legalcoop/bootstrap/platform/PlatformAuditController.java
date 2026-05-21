package com.legalcoop.bootstrap.platform;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.exception.ResourceNotFoundException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import jakarta.servlet.http.HttpServletRequest;
import java.util.*;

/**
 * Platform audit ledger controller.
 *
 * GET /api/platform/audit-events         — list (requires platform.audit.view)
 * GET /api/platform/audit-events/{id}    — detail (requires platform.audit.view_sensitive)
 *
 * Anti-recursion: these endpoints do NOT call auditService.logPlatform(),
 * preventing infinite audit-of-audit expansion. The audit actions
 * PLATFORM_AUDIT_LIST_VIEW / PLATFORM_AUDIT_DETAIL_VIEW are recorded
 * as lightweight entries via direct jdbcTemplate insert with a flag
 * to distinguish them from business audit events.
 */
@RestController
@RequestMapping("/api/platform/audit-events")
public class PlatformAuditController {

    private final JdbcTemplate jdbcTemplate;
    private final PlatformPermissionService permService;

    public PlatformAuditController(JdbcTemplate jdbcTemplate,
                                    PlatformPermissionService permService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permService = permService;
    }

    /** Self-audit action codes excluded by default to prevent list self-pollution. */
    private static final String SELF_AUDIT_EXCLUSION =
        "AND action_code NOT IN ('PLATFORM_AUDIT_LIST_VIEW', 'PLATFORM_AUDIT_DETAIL_VIEW') ";

    /**
     * List platform audit events with pagination and filters.
     * Requires: platform.audit.view
     * RBAC: admin ✅, support ✅ (both have platform.audit.view)
     *
     * @param includeSelfAudit if true, include PLATFORM_AUDIT_LIST/DETAIL_VIEW events.
     *                         Default false — prevents list self-pollution.
     */
    @GetMapping
    @Transactional
    public ApiResponse<Map<String, Object>> listAuditEvents(
            @RequestParam(required = false) String actionCode,
            @RequestParam(required = false) String operatorId,
            @RequestParam(required = false) String resultCode,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(defaultValue = "false") boolean includeSelfAudit,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            HttpServletRequest request) {

        permService.requirePermission("platform.audit.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        // Count query
        StringBuilder countSql = new StringBuilder(
            "SELECT COUNT(*) FROM tenant_app.audit_events WHERE tenant_id = 'PLATFORM' ");
        List<Object> countParams = new ArrayList<>();
        if (!includeSelfAudit) countSql.append(SELF_AUDIT_EXCLUSION);
        appendFilters(countSql, countParams, actionCode, operatorId, resultCode, from, to);

        Integer total = jdbcTemplate.queryForObject(countSql.toString(), Integer.class, countParams.toArray());

        // Data query with pagination
        StringBuilder dataSql = new StringBuilder(
            "SELECT id, action_code, target_type, target_id, actor_user_id, actor_role_code, " +
            "result_code, request_id, created_at " +
            "FROM tenant_app.audit_events WHERE tenant_id = 'PLATFORM' ");
        List<Object> dataParams = new ArrayList<>();
        if (!includeSelfAudit) dataSql.append(SELF_AUDIT_EXCLUSION);
        appendFilters(dataSql, dataParams, actionCode, operatorId, resultCode, from, to);

        int offset = (page - 1) * size;
        dataSql.append("ORDER BY created_at DESC LIMIT ? OFFSET ?");
        dataParams.add(size);
        dataParams.add(offset);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(dataSql.toString(), dataParams.toArray());

        List<Map<String, Object>> items = rows.stream().map(row -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("auditId", row.get("id"));
            item.put("actionCode", row.get("action_code"));
            item.put("targetType", row.get("target_type"));
            item.put("targetId", row.get("target_id"));
            item.put("operatorId", row.get("actor_user_id"));
            item.put("operatorRole", row.get("actor_role_code"));
            item.put("resultCode", row.get("result_code"));
            item.put("requestId", row.get("request_id"));
            item.put("createdAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
            item.put("summary", buildSummary(
                (String) row.get("action_code"),
                (String) row.get("actor_user_id"),
                (String) row.get("target_type"),
                (String) row.get("target_id")));
            return item;
        }).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", total != null ? total : 0);
        result.put("page", page);
        result.put("size", size);

        // Anti-recursion: lightweight audit record via direct SQL, not via auditService
        logAuditAccess("PLATFORM_AUDIT_LIST_VIEW");

        return ApiResponse.ok(result, requestId);
    }

    /**
     * Get audit event detail.
     * Requires: platform.audit.view_sensitive
     * RBAC: admin ✅, support ✗ (403)
     */
    @GetMapping("/{auditId}")
    @Transactional
    public ApiResponse<Map<String, Object>> getAuditDetail(
            @PathVariable String auditId,
            HttpServletRequest request) {

        permService.requirePermission("platform.audit.view_sensitive");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, tenant_id, action_code, target_type, target_id, actor_user_id, " +
            "actor_role_code, result_code, request_id, extra_json, created_at " +
            "FROM tenant_app.audit_events WHERE id = ?", auditId);

        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Audit event not found: " + auditId);
        }

        Map<String, Object> row = rows.get(0);
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("auditId", row.get("id"));
        detail.put("actionCode", row.get("action_code"));
        detail.put("targetType", row.get("target_type"));
        detail.put("targetId", row.get("target_id"));
        detail.put("operatorId", row.get("actor_user_id"));
        detail.put("operatorRole", row.get("actor_role_code"));
        detail.put("resultCode", row.get("result_code"));
        detail.put("requestId", row.get("request_id"));
        detail.put("detailJson", row.get("extra_json"));
        detail.put("createdAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
        detail.put("summary", buildSummary(
            (String) row.get("action_code"),
            (String) row.get("actor_user_id"),
            (String) row.get("target_type"),
            (String) row.get("target_id")));

        // Anti-recursion: lightweight audit record
        logAuditAccess("PLATFORM_AUDIT_DETAIL_VIEW");

        return ApiResponse.ok(detail, requestId);
    }

    // ── helpers ──

    private void appendFilters(StringBuilder sql, List<Object> params,
                                String actionCode, String operatorId, String resultCode,
                                String from, String to) {
        if (actionCode != null && !actionCode.isBlank()) {
            sql.append("AND action_code = ? ");
            params.add(actionCode);
        }
        if (operatorId != null && !operatorId.isBlank()) {
            sql.append("AND actor_user_id = ? ");
            params.add(operatorId);
        }
        if (resultCode != null && !resultCode.isBlank()) {
            sql.append("AND result_code = ? ");
            params.add(resultCode);
        }
        if (from != null && !from.isBlank()) {
            sql.append("AND created_at >= ?::timestamptz ");
            params.add(from);
        }
        if (to != null && !to.isBlank()) {
            sql.append("AND created_at <= ?::timestamptz ");
            params.add(to);
        }
    }

    private String buildSummary(String actionCode, String actorUserId,
                                 String targetType, String targetId) {
        if (actionCode == null) return "";
        String actor = actorUserId != null ? actorUserId : "unknown";
        String target = targetId != null ? (targetType + ":" + targetId) : (targetType != null ? targetType : "");
        return switch (actionCode) {
            case "PLATFORM_HEALTH_VIEW" -> actor + " 查看平台健康概览";
            case "PLATFORM_TENANT_LIST_VIEW" -> actor + " 查看租户列表";
            case "PLATFORM_TENANT_DETAIL_VIEW" -> actor + " 查看租户详情 " + target;
            case "PLATFORM_AUDIT_LIST_VIEW" -> actor + " 查看审计列表";
            case "PLATFORM_AUDIT_DETAIL_VIEW" -> actor + " 查看审计详情 " + target;
            default -> actor + " " + actionCode + " " + target;
        };
    }

    /**
     * Anti-recursion: log audit access via direct SQL insert.
     * Does NOT use auditService.logPlatform() to avoid recursive audit-of-audit.
     * These rows have action_code starting with PLATFORM_AUDIT_ and can be
     * filtered/excluded in future queries if needed.
     */
    private void logAuditAccess(String actionCode) {
        String userId = PlatformContextHolder.getUserId();
        String role = PlatformContextHolder.getPlatformRole();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.audit_events " +
            "(id, tenant_id, actor_user_id, actor_role_code, action_code, target_type, " +
            "result_code, request_id, extra_json, created_at) " +
            "VALUES (?, 'PLATFORM', ?, ?, ?, 'AUDIT', 'SUCCESS', ?, '{}', NOW())",
            UUID.randomUUID().toString(), userId, role, actionCode,
            UUID.randomUUID().toString()
        );
    }
}
