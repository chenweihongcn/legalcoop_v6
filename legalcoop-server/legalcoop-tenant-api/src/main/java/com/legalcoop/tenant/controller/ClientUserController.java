package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.AuditService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Client User management API — team users manage client_viewer accounts.
 * Permissions: client.user.view, client.user.create, client.user.update
 */
@RestController
@RequestMapping("/api/tenant/client-users")
public class ClientUserController {

    private final JdbcTemplate jdbcTemplate;
    private final PermissionService permissionService;
    private final AuditService auditService;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public ClientUserController(JdbcTemplate jdbcTemplate, PermissionService permissionService, AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permissionService = permissionService;
        this.auditService = auditService;
    }

    // ========== GET list ==========
    @GetMapping
    public ApiResponse<Map<String, Object>> list(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "client.user.view");

        StringBuilder sql = new StringBuilder(
            "SELECT tu.id, tu.display_name, tu.login_name, tu.status, tu.created_at, tu.last_login_at, " +
            "(SELECT COUNT(*) FROM tenant_app.cases c WHERE c.client_user_id = tu.id) AS bound_cases_count " +
            "FROM tenant_app.tenant_users tu WHERE tu.role_code = 'client_viewer'");
        List<Object> params = new ArrayList<>();

        if (keyword != null && !keyword.isBlank()) {
            sql.append(" AND (tu.display_name ILIKE ? OR tu.login_name ILIKE ?)");
            params.add("%" + keyword + "%"); params.add("%" + keyword + "%");
        }
        if (status != null && !status.isBlank()) {
            sql.append(" AND tu.status = ?"); params.add(status);
        }
        sql.append(" ORDER BY tu.created_at DESC");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql.toString(), params.toArray());
        List<Map<String, Object>> items = rows.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("userId", r.get("id"));
            m.put("displayName", r.get("display_name"));
            m.put("loginName", r.get("login_name"));
            m.put("status", r.get("status"));
            m.put("boundCasesCount", r.get("bound_cases_count"));
            m.put("createdAt", r.get("created_at") != null ? r.get("created_at").toString() : null);
            m.put("lastLoginAt", r.get("last_login_at") != null ? r.get("last_login_at").toString() : null);
            return m;
        }).toList();

        auditService.log("CLIENT_USER_LIST_VIEW", "CLIENT_USER", null, "SUCCESS", null);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items); result.put("total", items.size());
        return ApiResponse.ok(result, TenantContextHolder.getRequestId());
    }

    // ========== POST create ==========
    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, String> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "client.user.create");
        String displayName = body.getOrDefault("displayName", "").trim();
        String loginName = body.getOrDefault("loginName", "").trim();
        String password = body.getOrDefault("password", "").trim();

        if (displayName.isEmpty() || loginName.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "displayName, loginName, password are required", TenantContextHolder.getRequestId()));
        }

        // Check loginName uniqueness within tenant
        Integer existing = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenant_users WHERE login_name = ?", Integer.class, loginName);
        if (existing != null && existing > 0) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("DUPLICATE_LOGIN_NAME", "Login name '" + loginName + "' already exists", TenantContextHolder.getRequestId()));
        }

        String userId = "U-CL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String tenantId = TenantContextHolder.getTenantId();
        String hash = passwordEncoder.encode(password);

        // Insert user
        jdbcTemplate.update(
            "INSERT INTO tenant_app.tenant_users (id, user_id, tenant_id, display_name, role_code, status, login_name, password_hash) " +
            "VALUES (?, ?, ?, ?, 'client_viewer', 'ACTIVE', ?, ?)",
            userId, userId, tenantId, displayName, loginName, hash);

        // Assign client_viewer role
        String roleId = jdbcTemplate.queryForObject(
            "SELECT id FROM tenant_app.roles WHERE role_code = 'client_viewer' AND tenant_id = ?",
            String.class, tenantId);
        jdbcTemplate.update(
            "INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at) VALUES (?, ?, ?, ?, NOW())",
            "UR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(), tenantId, userId, roleId);

        auditService.log("CLIENT_USER_CREATE", "CLIENT_USER", userId, "SUCCESS",
            "{\"loginName\":\"" + loginName + "\"}");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("userId", userId); result.put("displayName", displayName);
        result.put("loginName", loginName); result.put("status", "ACTIVE");
        return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
    }

    // ========== PATCH status ==========
    @PatchMapping("/{userId}/status")
    public ResponseEntity<?> updateStatus(@PathVariable String userId, @RequestBody Map<String, String> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "client.user.update");
        String newStatus = body.getOrDefault("status", "").trim();
        if (!newStatus.equals("ACTIVE") && !newStatus.equals("DISABLED")) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "status must be ACTIVE or DISABLED", TenantContextHolder.getRequestId()));
        }

        // Verify target is client_viewer
        List<Map<String, Object>> users = jdbcTemplate.queryForList(
            "SELECT role_code FROM tenant_app.tenant_users WHERE id = ?", userId);
        if (users.isEmpty()) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", "User not found", TenantContextHolder.getRequestId()));
        }
        if (!"client_viewer".equals(users.get(0).get("role_code"))) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "Cannot change status of non-client_viewer user via this API", TenantContextHolder.getRequestId()));
        }

        jdbcTemplate.update("UPDATE tenant_app.tenant_users SET status = ? WHERE id = ?", newStatus, userId);
        auditService.log("CLIENT_USER_STATUS_UPDATE", "CLIENT_USER", userId, "SUCCESS",
            "{\"newStatus\":\"" + newStatus + "\"}");

        return ResponseEntity.ok(ApiResponse.ok(Map.of("userId", userId, "status", newStatus), TenantContextHolder.getRequestId()));
    }
}
