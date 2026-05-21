package com.legalcoop.bootstrap.platform;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.tenant.service.AuditService;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/**
 * Platform tenant management controller.
 * GET /api/platform/tenants — tenant list
 * GET /api/platform/tenants/{tenantId} — tenant detail
 */
@RestController
@RequestMapping("/api/platform/tenants")
public class PlatformTenantController {

    private final JdbcTemplate jdbcTemplate;
    private final PlatformPermissionService permService;
    private final AuditService auditService;
    private static final BCryptPasswordEncoder BCRYPT = new BCryptPasswordEncoder();

    public PlatformTenantController(JdbcTemplate jdbcTemplate,
                                     PlatformPermissionService permService,
                                     AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permService = permService;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional
    public ApiResponse<Map<String, Object>> listTenants(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            HttpServletRequest request) {
        permService.requirePermission("platform.tenant.view");
        String requestId = request.getHeader("X-Request-Id");

        // Enable platform bypass for cross-tenant queries (transaction-scoped)
        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        StringBuilder sql = new StringBuilder(
            "SELECT t.tenant_id, t.tenant_name, t.status, t.created_at, " +
            "(SELECT COUNT(*) FROM tenant_app.cases c WHERE c.tenant_id = t.tenant_id) as cases_count " +
            "FROM tenant_app.tenants t WHERE 1=1 ");
        List<Object> params = new ArrayList<>();

        if (keyword != null && !keyword.isBlank()) {
            sql.append("AND (t.tenant_name ILIKE ? OR t.tenant_id ILIKE ?) ");
            params.add("%" + keyword + "%");
            params.add("%" + keyword + "%");
        }
        if (status != null && !status.isBlank()) {
            sql.append("AND t.status = ? ");
            params.add(status);
        }
        sql.append("ORDER BY t.created_at DESC");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql.toString(), params.toArray());

        List<Map<String, Object>> items = rows.stream().map(row -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("tenantId", row.get("tenant_id"));
            item.put("tenantName", row.get("tenant_name"));
            item.put("status", row.get("status"));
            item.put("createdAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
            item.put("casesCount", row.get("cases_count"));
            item.put("usersCount", 0); // No real users table yet — explicit minimal value
            return item;
        }).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", items.size());

        auditService.logPlatform("PLATFORM_TENANT_LIST_VIEW", "PLATFORM", null, "SUCCESS", null,
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    @GetMapping("/{tenantId}")
    @Transactional
    public ApiResponse<Map<String, Object>> getTenantDetail(@PathVariable String tenantId,
                                                            HttpServletRequest request) {
        permService.requirePermission("platform.tenant.detail.view");
        String requestId = request.getHeader("X-Request-Id");

        // Enable platform bypass for cross-tenant queries (transaction-scoped)
        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT tenant_id, tenant_name, status, created_at FROM tenant_app.tenants WHERE tenant_id = ?",
            tenantId
        );

        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Tenant not found: " + tenantId);
        }

        Map<String, Object> row = rows.get(0);

        Integer casesCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE tenant_id = ?", Integer.class, tenantId);
        Integer cluesCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.asset_clues WHERE tenant_id = ?", Integer.class, tenantId);
        Integer evidencesCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.evidences WHERE tenant_id = ?", Integer.class, tenantId);
        Integer documentsCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.documents WHERE tenant_id = ?", Integer.class, tenantId);

        // Last activity: most recent audit event for this tenant
        List<Map<String, Object>> lastActivity = jdbcTemplate.queryForList(
            "SELECT created_at FROM tenant_app.audit_events WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 1",
            tenantId
        );

        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("tenantId", row.get("tenant_id"));
        detail.put("tenantName", row.get("tenant_name"));
        detail.put("status", row.get("status"));
        detail.put("createdAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
        detail.put("updatedAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
        detail.put("casesCount", casesCount != null ? casesCount : 0);
        detail.put("cluesCount", cluesCount != null ? cluesCount : 0);
        detail.put("evidencesCount", evidencesCount != null ? evidencesCount : 0);
        detail.put("documentsCount", documentsCount != null ? documentsCount : 0);
        detail.put("lastActivityAt", lastActivity.isEmpty() ? null : lastActivity.get(0).get("created_at").toString());

        auditService.logPlatform("PLATFORM_TENANT_DETAIL_VIEW", "TENANT", tenantId, "SUCCESS", null,
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(detail, requestId);
    }

    // ──────── Create Tenant ────────

    @PostMapping
    @Transactional
    public ApiResponse<Map<String, Object>> createTenant(
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {

        permService.requirePermission("platform.tenant.profile.update");
        String requestId = request.getHeader("X-Request-Id");

        String tenantName = body.getOrDefault("tenantName", "").trim();
        String slug = body.getOrDefault("slug", "").trim();
        String adminLoginName = body.getOrDefault("adminLoginName", "").trim();
        String adminPassword = body.getOrDefault("adminPassword", "").trim();
        String adminDisplayName = body.getOrDefault("adminDisplayName", "管理员").trim();

        if (tenantName.isBlank() || slug.isBlank()) {
            return ApiResponse.error("BAD_REQUEST", "tenantName 和 slug 不能为空", requestId);
        }

        // Validate slug format
        if (!slug.matches("^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$")) {
            return ApiResponse.error("BAD_REQUEST", "slug 格式无效 (仅小写字母、数字、连字符, 3-64字符)", requestId);
        }

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        // Check slug uniqueness
        Integer existing = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM platform_app.tenants WHERE slug = ?", Integer.class, slug);
        if (existing != null && existing > 0) {
            return ApiResponse.error("CONFLICT", "slug '" + slug + "' 已存在", requestId);
        }

        // Generate tenant ID: T-{6 random alphanumeric uppercase}
        String tenantId = "T-" + generateId(6);

        // Insert into platform_app.tenants
        jdbcTemplate.update(
            "INSERT INTO platform_app.tenants (id, slug, name, status, plan_code) VALUES (?, ?, ?, 'ACTIVE', 'FREE')",
            tenantId, slug, tenantName);

        // Insert into tenant_app.tenants. Some environments may still have the old minimal schema.
        try {
            jdbcTemplate.update(
                "INSERT INTO tenant_app.tenants (tenant_id, tenant_name, status, plan_code, seats_limit, storage_quota_mb) " +
                "VALUES (?, ?, 'ACTIVE', 'FREE', 5, 1024)",
                tenantId, tenantName);
        } catch (DataAccessException e) {
            // Fallback for old schema (before V20260310_4500): insert only guaranteed columns.
            jdbcTemplate.update(
                "INSERT INTO tenant_app.tenants (tenant_id, tenant_name, status) VALUES (?, ?, 'ACTIVE')",
                tenantId, tenantName);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tenantId", tenantId);
        result.put("slug", slug);
        result.put("tenantName", tenantName);
        result.put("status", "ACTIVE");

        // Optionally create admin user
        if (!adminLoginName.isBlank() && !adminPassword.isBlank()) {
            String userId = "U-" + tenantId + "-001";
            String hash = BCRYPT.encode(adminPassword);
            try {
                jdbcTemplate.update(
                    "INSERT INTO tenant_app.tenant_users (id, tenant_id, user_id, display_name, login_name, password_hash, role_code, status) " +
                    "VALUES (?, ?, ?, ?, ?, ?, 'TEAM_LEAD', 'ACTIVE')",
                    userId, tenantId, userId, adminDisplayName, adminLoginName, hash);
            } catch (BadSqlGrammarException ex) {
                return ApiResponse.error("MIGRATION_REQUIRED",
                    "当前数据库缺少登录字段，请先执行迁移 V20260310_4900 / V20260310_5100 / V20260317_7300，或留空管理员密码后先创建团队",
                    requestId);
            } catch (DataIntegrityViolationException ex) {
                return ApiResponse.error("CONFLICT",
                    "管理员登录名已存在，请更换后重试（若为旧库，请先执行 V20260317_7300 迁移）", requestId);
            }
            result.put("adminUserId", userId);
            result.put("adminLoginName", adminLoginName);
        }

        auditService.logPlatform("PLATFORM_TENANT_CREATED", "TENANT", tenantId,
            "SUCCESS", "{\"slug\":\"" + slug + "\",\"name\":\"" + tenantName + "\"}",
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Delete Tenant ────────

    @DeleteMapping("/{tenantId}")
    @Transactional
    public ApiResponse<Map<String, Object>> deleteTenant(
            @PathVariable String tenantId,
            @RequestParam(name = "hard", defaultValue = "false") boolean hardDelete,
            HttpServletRequest request) {

        permService.requirePermission("platform.tenant.profile.update");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        // Verify tenant exists
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT tenant_id, tenant_name FROM tenant_app.tenants WHERE tenant_id = ?", tenantId);
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Tenant not found: " + tenantId);
        }
        String tenantName = (String) rows.get(0).get("tenant_name");

        Map<String, Object> result = new LinkedHashMap<>();
        if (hardDelete) {
            // Child tables that do not carry tenant_id but depend on tenant scoped rows.
            jdbcTemplate.update(
                "DELETE FROM platform_app.support_ticket_updates WHERE ticket_id IN (SELECT ticket_id FROM platform_app.support_tickets WHERE tenant_id = ?)",
                tenantId);

            // RBAC dependency chain: role_permissions/user_roles -> roles.
            jdbcTemplate.update(
                "DELETE FROM tenant_app.role_permissions WHERE role_id IN (SELECT id FROM tenant_app.roles WHERE tenant_id = ?)",
                tenantId);
            jdbcTemplate.update("DELETE FROM tenant_app.user_roles WHERE tenant_id = ?", tenantId);

            // Remove all tenant-scoped data in tenant_app (except roles/tenants handled separately).
            List<String> tenantScopedTables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.columns " +
                "WHERE table_schema = 'tenant_app' AND column_name = 'tenant_id' " +
                "AND table_name NOT IN ('tenants', 'roles')",
                String.class
            );
            for (String tableName : tenantScopedTables) {
                jdbcTemplate.update("DELETE FROM tenant_app." + tableName + " WHERE tenant_id = ?", tenantId);
            }

            // roles must be deleted after role_permissions/user_roles.
            jdbcTemplate.update("DELETE FROM tenant_app.roles WHERE tenant_id = ?", tenantId);

            // Remove platform-side tenant scoped records and then root tenant records.
            List<String> platformScopedTables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.columns " +
                "WHERE table_schema = 'platform_app' AND column_name = 'tenant_id' " +
                "AND table_name <> 'tenants'",
                String.class
            );
            for (String tableName : platformScopedTables) {
                jdbcTemplate.update("DELETE FROM platform_app." + tableName + " WHERE tenant_id = ?", tenantId);
            }

            jdbcTemplate.update("DELETE FROM tenant_app.tenants WHERE tenant_id = ?", tenantId);
            jdbcTemplate.update("DELETE FROM platform_app.tenants WHERE id = ?", tenantId);

            result.put("tenantId", tenantId);
            result.put("tenantName", tenantName);
            result.put("status", "PURGED");
            result.put("message", "租户已彻底删除");

            auditService.logPlatform("PLATFORM_TENANT_PURGED", "TENANT", tenantId,
                "SUCCESS", "{\"name\":\"" + tenantName + "\"}",
                PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());
        } else {
            // Soft-delete: set status = DELETED
            jdbcTemplate.update(
                "UPDATE tenant_app.tenants SET status = 'DELETED', updated_at = NOW() WHERE tenant_id = ?",
                tenantId);
            jdbcTemplate.update(
                "UPDATE platform_app.tenants SET status = 'DELETED', updated_at = NOW() WHERE id = ?",
                tenantId);

            // Deactivate all users in this tenant
            jdbcTemplate.update(
                "UPDATE tenant_app.tenant_users SET status = 'DISABLED' WHERE tenant_id = ?",
                tenantId);

            result.put("tenantId", tenantId);
            result.put("tenantName", tenantName);
            result.put("status", "DELETED");
            result.put("message", "租户已删除");

            auditService.logPlatform("PLATFORM_TENANT_DELETED", "TENANT", tenantId,
                "SUCCESS", "{\"name\":\"" + tenantName + "\"}",
                PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());
        }

        return ApiResponse.ok(result, requestId);
    }

    private static String generateId(int length) {
        String chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        StringBuilder sb = new StringBuilder();
        java.util.Random rnd = new java.security.SecureRandom();
        for (int i = 0; i < length; i++) {
            sb.append(chars.charAt(rnd.nextInt(chars.length())));
        }
        return sb.toString();
    }
}
