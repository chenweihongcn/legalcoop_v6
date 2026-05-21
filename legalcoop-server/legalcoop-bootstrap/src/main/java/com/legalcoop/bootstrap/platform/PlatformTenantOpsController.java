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
 * Platform tenant operations ledger controller.
 *
 * Provides:
 * - GET/PATCH  profile   (admin: view+update, support: view)
 * - GET        usage-summary (admin+support)
 * - GET        users     (admin+support)
 * - POST       users/{userId}/reset-password  (admin only)
 */
@RestController
@RequestMapping("/api/platform/tenants/{tenantId}")
public class PlatformTenantOpsController {

    private final JdbcTemplate jdbcTemplate;
    private final PlatformPermissionService permService;
    private final AuditService auditService;

    public PlatformTenantOpsController(JdbcTemplate jdbcTemplate,
                                        PlatformPermissionService permService,
                                        AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permService = permService;
        this.auditService = auditService;
    }

    // ──────── Profile View ────────

    @GetMapping("/profile")
    @Transactional
    public ApiResponse<Map<String, Object>> getProfile(
            @PathVariable String tenantId, HttpServletRequest request) {

        permService.requirePermission("platform.tenant.profile.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT tenant_id, tenant_name, status, contact_name, contact_phone, contact_email, " +
            "plan_code, seats_limit, storage_quota_mb, created_at, updated_at " +
            "FROM tenant_app.tenants WHERE tenant_id = ?", tenantId);

        if (rows.isEmpty()) throw new ResourceNotFoundException("Tenant not found: " + tenantId);

        Map<String, Object> row = rows.get(0);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tenantId", row.get("tenant_id"));
        result.put("tenantName", row.get("tenant_name"));
        result.put("status", row.get("status"));
        result.put("contactName", row.get("contact_name"));
        result.put("contactPhone", row.get("contact_phone"));
        result.put("contactEmail", row.get("contact_email"));
        result.put("planCode", row.get("plan_code"));
        result.put("seatsLimit", row.get("seats_limit"));
        result.put("storageQuotaMb", row.get("storage_quota_mb"));
        result.put("createdAt", str(row.get("created_at")));
        result.put("updatedAt", str(row.get("updated_at")));

        auditService.logPlatform("PLATFORM_TENANT_PROFILE_VIEW", "TENANT", tenantId,
            "SUCCESS", "{}", PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Profile Update ────────

    @PatchMapping("/profile")
    @Transactional
    public ApiResponse<Map<String, Object>> updateProfile(
            @PathVariable String tenantId,
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {

        permService.requirePermission("platform.tenant.profile.update");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        // Verify exists
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenants WHERE tenant_id = ?", Integer.class, tenantId);
        if (count == null || count == 0)
            throw new ResourceNotFoundException("Tenant not found: " + tenantId);

        // Build dynamic update
        List<String> setClauses = new ArrayList<>();
        List<Object> params = new ArrayList<>();

        if (body.containsKey("tenantName")) { setClauses.add("tenant_name = ?"); params.add(body.get("tenantName")); }
        if (body.containsKey("contactName")) { setClauses.add("contact_name = ?"); params.add(body.get("contactName")); }
        if (body.containsKey("contactPhone")) { setClauses.add("contact_phone = ?"); params.add(body.get("contactPhone")); }
        if (body.containsKey("contactEmail")) { setClauses.add("contact_email = ?"); params.add(body.get("contactEmail")); }

        if (setClauses.isEmpty()) {
            return ApiResponse.error("BAD_REQUEST", "No updatable fields provided", requestId);
        }

        setClauses.add("updated_at = NOW()");
        setClauses.add("updated_by = ?");
        params.add(PlatformContextHolder.getUserId());
        params.add(tenantId);

        jdbcTemplate.update(
            "UPDATE tenant_app.tenants SET " + String.join(", ", setClauses) + " WHERE tenant_id = ?",
            params.toArray());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tenantId", tenantId);
        result.put("updated", body.keySet());
        result.put("updatedBy", PlatformContextHolder.getUserId());

        auditService.logPlatform("PLATFORM_TENANT_PROFILE_UPDATE", "TENANT", tenantId,
            "SUCCESS", "{\"fields\":" + body.keySet() + "}",
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Usage Summary ────────

    @GetMapping("/usage-summary")
    @Transactional
    public ApiResponse<Map<String, Object>> usageSummary(
            @PathVariable String tenantId, HttpServletRequest request) {

        permService.requirePermission("platform.tenant.usage.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        // Quota from tenants table
        List<Map<String, Object>> tenantRows = jdbcTemplate.queryForList(
            "SELECT seats_limit, storage_quota_mb FROM tenant_app.tenants WHERE tenant_id = ?", tenantId);
        if (tenantRows.isEmpty()) throw new ResourceNotFoundException("Tenant not found: " + tenantId);

        Map<String, Object> tenant = tenantRows.get(0);

        // Counts from real tables
        Integer casesCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE tenant_id = ?", Integer.class, tenantId);
        Integer cluesCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.asset_clues WHERE tenant_id = ?", Integer.class, tenantId);
        Integer evidencesCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.evidences WHERE tenant_id = ?", Integer.class, tenantId);
        Integer documentsCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.documents WHERE tenant_id = ?", Integer.class, tenantId);
        Integer usersCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenant_users WHERE tenant_id = ?", Integer.class, tenantId);
        String lastActivityAt = jdbcTemplate.queryForObject(
            "SELECT MAX(created_at)::text FROM tenant_app.audit_events WHERE tenant_id = ?",
            String.class, tenantId);

        // Storage: sum file sizes from files table (bytes → MB)
        Long storageBytesRaw = null;
        try {
            storageBytesRaw = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(file_size), 0) FROM tenant_app.files WHERE tenant_id = ?",
                Long.class, tenantId);
        } catch (Exception e) {
            // files table may not exist — graceful fallback
        }
        long storageUsedMb = storageBytesRaw != null ? storageBytesRaw / (1024 * 1024) : 0;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tenantId", tenantId);
        result.put("casesCount", nn(casesCount));
        result.put("cluesCount", nn(cluesCount));
        result.put("evidencesCount", nn(evidencesCount));
        result.put("documentsCount", nn(documentsCount));
        result.put("usersCount", nn(usersCount));
        result.put("storageUsedMb", storageUsedMb);
        result.put("storageQuotaMb", tenant.get("storage_quota_mb"));
        result.put("seatsUsed", nn(usersCount));
        result.put("seatsLimit", tenant.get("seats_limit"));
        result.put("lastActivityAt", lastActivityAt);

        auditService.logPlatform("PLATFORM_TENANT_USAGE_VIEW", "TENANT", tenantId,
            "SUCCESS", "{}", PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Users List ────────

    @GetMapping("/users")
    @Transactional
    public ApiResponse<Map<String, Object>> listUsers(
            @PathVariable String tenantId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            HttpServletRequest request) {

        permService.requirePermission("platform.tenant.user.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        Integer total = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenant_users WHERE tenant_id = ?",
            Integer.class, tenantId);

        int offset = (page - 1) * size;
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT user_id, display_name, login_name, role_code, status, last_login_at, created_at " +
            "FROM tenant_app.tenant_users WHERE tenant_id = ? " +
            "ORDER BY created_at ASC LIMIT ? OFFSET ?",
            tenantId, size, offset);

        List<Map<String, Object>> items = rows.stream().map(row -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("userId", row.get("user_id"));
            item.put("displayName", row.get("display_name"));
            item.put("loginName", row.get("login_name"));
            item.put("roleCode", row.get("role_code"));
            item.put("status", row.get("status"));
            item.put("lastLoginAt", str(row.get("last_login_at")));
            item.put("createdAt", str(row.get("created_at")));
            return item;
        }).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", nn(total));

        auditService.logPlatform("PLATFORM_TENANT_USER_LIST_VIEW", "TENANT", tenantId,
            "SUCCESS", "{}", PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Reset Password (admin only) ────────

    @PostMapping("/users/{userId}/reset-password")
    @Transactional
    public ApiResponse<Map<String, Object>> resetPassword(
            @PathVariable String tenantId,
            @PathVariable String userId,
            HttpServletRequest request) {

        permService.requirePermission("platform.tenant.profile.update");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        // Verify user exists in this tenant
        List<Map<String, Object>> userRows = jdbcTemplate.queryForList(
            "SELECT user_id, display_name, login_name FROM tenant_app.tenant_users " +
            "WHERE tenant_id = ? AND user_id = ?", tenantId, userId);

        if (userRows.isEmpty()) {
            throw new ResourceNotFoundException("User not found: " + userId + " in tenant " + tenantId);
        }

        Map<String, Object> userRow = userRows.get(0);
        String loginName = (String) userRow.get("login_name");
        if (loginName == null || loginName.isBlank()) {
            throw new IllegalArgumentException("该用户未启用登录功能 (no login_name)");
        }

        // Do not generate or disclose any password; force user to reset on next login.
        jdbcTemplate.update(
            "UPDATE tenant_app.tenant_users SET must_reset_password = TRUE, " +
            "password_reset_required_at = NOW(), password_reset_required_by = ? " +
            "WHERE tenant_id = ? AND user_id = ?",
            PlatformContextHolder.getUserId(), tenantId, userId);

        // Audit
        auditService.logPlatform("PLATFORM_TENANT_USER_PASSWORD_RESET", "USER", userId,
            "SUCCESS", "{\"tenantId\":\"" + tenantId + "\",\"loginName\":\"" + loginName + "\",\"mustResetPassword\":true}",
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("userId", userId);
        result.put("loginName", loginName);
        result.put("displayName", userRow.get("display_name"));
        result.put("resetTriggered", true);
        result.put("credentialDisclosed", false);
        result.put("mustResetPassword", true);
        result.put("message", "已触发安全重置流程，请通过受控渠道通知用户完成重置");

        return ApiResponse.ok(result, requestId);
    }

    // ── helpers ──
    private static String str(Object o) { return o != null ? o.toString() : null; }
    private static int nn(Integer i) { return i != null ? i : 0; }
}
