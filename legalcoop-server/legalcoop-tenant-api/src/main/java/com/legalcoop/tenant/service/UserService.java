package com.legalcoop.tenant.service;

import com.legalcoop.common.dto.PageDTO;
import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Team user management service.
 * Provides list, create, status update, and password reset for tenant users.
 */
@Service
public class UserService {

    private final JdbcTemplate jdbcTemplate;
    private final QuotaService quotaService;
    private static final BCryptPasswordEncoder BCRYPT = new BCryptPasswordEncoder();

    public UserService(JdbcTemplate jdbcTemplate, QuotaService quotaService) {
        this.jdbcTemplate = jdbcTemplate;
        this.quotaService = quotaService;
    }

    // ========== GET /api/tenant/users ==========

    @Transactional(readOnly = true)
    public PageDTO<Map<String, Object>> listUsers(int pageNo, int pageSize,
                                                    String keyword, String status, String roleCode) {
        String tenantId = TenantContextHolder.getTenantId();

        StringBuilder where = new StringBuilder("WHERE tu.tenant_id = ?");
        List<Object> params = new ArrayList<>();
        params.add(tenantId);

        if (keyword != null && !keyword.isBlank()) {
            where.append(" AND (tu.display_name ILIKE ? OR tu.login_name ILIKE ?)");
            params.add("%" + keyword.trim() + "%");
            params.add("%" + keyword.trim() + "%");
        }
        if (status != null && !status.isBlank()) {
            where.append(" AND tu.status = ?");
            params.add(status.trim());
        }
        if (roleCode != null && !roleCode.isBlank()) {
            where.append(" AND tu.role_code = ?");
            params.add(roleCode.trim());
        }

        // Count
        Long total = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenant_users tu " + where, Long.class, params.toArray());

        // Query
        int offset = (pageNo - 1) * pageSize;
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT tu.user_id, tu.display_name, tu.login_name, tu.role_code, " +
            "tu.status, tu.last_login_at, tu.created_at " +
            "FROM tenant_app.tenant_users tu " + where +
            " ORDER BY tu.created_at DESC LIMIT ? OFFSET ?",
            appendAll(params, pageSize, offset));

        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("userId", row.get("user_id"));
            item.put("displayName", row.get("display_name"));
            item.put("loginName", row.get("login_name"));
            item.put("roleCode", row.get("role_code"));
            item.put("loginEnabled", row.get("login_name") != null);
            item.put("status", row.get("status"));
            item.put("lastLoginAt", row.get("last_login_at") != null ? row.get("last_login_at").toString() : null);
            item.put("createdAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
            items.add(item);
        }

        return new PageDTO<>(pageNo, pageSize, total != null ? total : 0, items);
    }

    // ========== POST /api/tenant/users ==========

    @Transactional
    public Map<String, Object> createUser(String displayName, String loginName,
                                           String password, String roleCode) {
        String tenantId = TenantContextHolder.getTenantId();
        String currentUserId = TenantContextHolder.getUserId();
        String normalizedRoleCode = normalizeRoleCode(roleCode);

        // Quota enforcement: check seats limit
        quotaService.checkSeatsQuota(tenantId);

        // Validate loginName uniqueness within tenant
        Integer existing = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenant_users WHERE tenant_id = ? AND login_name = ?",
            Integer.class, tenantId, loginName);
        if (existing != null && existing > 0) {
            throw new IllegalArgumentException("loginName already exists: " + loginName);
        }

        // Validate roleCode exists in tenant roles
        Integer roleExists = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.roles WHERE tenant_id = ? AND role_code = ?",
            Integer.class, tenantId, normalizedRoleCode);
        if (roleExists == null || roleExists == 0) {
            throw new IllegalArgumentException("Invalid roleCode: " + roleCode);
        }

        // Password validation
        if (password.length() < 6) {
            throw new IllegalArgumentException("Password must be at least 6 characters");
        }

        // Generate IDs
        String userId = "U-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String tuId = "TU-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String passwordHash = BCRYPT.encode(password);

        // Insert tenant_users
        jdbcTemplate.update(
            "INSERT INTO tenant_app.tenant_users " +
            "(id, tenant_id, user_id, display_name, login_name, password_hash, role_code, status, created_at) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', NOW())",
            tuId, tenantId, userId, displayName, loginName, passwordHash, normalizedRoleCode);

        // Map user to matching role in user_roles
        List<Map<String, Object>> roles = jdbcTemplate.queryForList(
            "SELECT id FROM tenant_app.roles WHERE tenant_id = ? AND role_code = ?",
            tenantId, normalizedRoleCode);
        if (!roles.isEmpty()) {
            String roleId = (String) roles.get(0).get("id");
            String urId = "UR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
            jdbcTemplate.update(
                "INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at) " +
                "VALUES (?, ?, ?, ?, NOW())",
                urId, tenantId, userId, roleId);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("userId", userId);
        result.put("displayName", displayName);
        result.put("loginName", loginName);
        result.put("roleCode", normalizedRoleCode);
        result.put("status", "ACTIVE");
        return result;
    }

    // ========== PATCH /api/tenant/users/{userId}/status ==========

    @Transactional
    public Map<String, Object> updateUserStatus(String targetUserId, String newStatus) {
        String tenantId = TenantContextHolder.getTenantId();
        String currentUserId = TenantContextHolder.getUserId();

        // Cannot disable yourself
        if (targetUserId.equals(currentUserId)) {
            throw new IllegalArgumentException("Cannot change your own status");
        }

        // Validate status
        if (!"ACTIVE".equals(newStatus) && !"DISABLED".equals(newStatus)) {
            throw new IllegalArgumentException("Status must be ACTIVE or DISABLED");
        }

        // Verify target user exists in same tenant
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenant_users WHERE user_id = ? AND tenant_id = ?",
            Integer.class, targetUserId, tenantId);
        if (count == null || count == 0) {
            throw new IllegalArgumentException("User not found: " + targetUserId);
        }

        jdbcTemplate.update(
            "UPDATE tenant_app.tenant_users SET status = ? WHERE user_id = ? AND tenant_id = ?",
            newStatus, targetUserId, tenantId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("userId", targetUserId);
        result.put("status", newStatus);
        return result;
    }

    // ========== PATCH /api/tenant/users/{userId}/role ==========

    @Transactional
    public Map<String, Object> updateUserRole(String targetUserId, String rawRoleCode) {
        String tenantId = TenantContextHolder.getTenantId();
        String currentUserId = TenantContextHolder.getUserId();

        if (targetUserId.equals(currentUserId)) {
            throw new IllegalArgumentException("Cannot change your own role");
        }

        String roleCode = normalizeRoleCode(rawRoleCode);
        if (roleCode.isBlank()) {
            throw new IllegalArgumentException("roleCode is required");
        }

        List<Map<String, Object>> targetRows = jdbcTemplate.queryForList(
            "SELECT user_id, display_name FROM tenant_app.tenant_users WHERE user_id = ? AND tenant_id = ?",
            targetUserId, tenantId);
        if (targetRows.isEmpty()) {
            throw new IllegalArgumentException("User not found: " + targetUserId);
        }

        List<Map<String, Object>> roleRows = jdbcTemplate.queryForList(
            "SELECT id, role_code FROM tenant_app.roles WHERE tenant_id = ? AND LOWER(role_code) = LOWER(?)",
            tenantId, roleCode);
        if (roleRows.isEmpty()) {
            throw new IllegalArgumentException("Invalid roleCode: " + rawRoleCode);
        }
        String roleId = (String) roleRows.get(0).get("id");
        String persistedRoleCode = (String) roleRows.get(0).get("role_code");

        jdbcTemplate.update(
            "UPDATE tenant_app.tenant_users SET role_code = ? WHERE user_id = ? AND tenant_id = ?",
            persistedRoleCode, targetUserId, tenantId);

        jdbcTemplate.update(
            "DELETE FROM tenant_app.user_roles WHERE tenant_id = ? AND user_id = ?",
            tenantId, targetUserId);
        String userRoleId = "UR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at) VALUES (?, ?, ?, ?, NOW())",
            userRoleId, tenantId, targetUserId, roleId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("userId", targetUserId);
        result.put("displayName", targetRows.get(0).get("display_name"));
        result.put("roleCode", persistedRoleCode);
        return result;
    }

    // ========== POST /api/tenant/users/{userId}/reset-password ==========

    @Transactional
    public Map<String, Object> resetPassword(String targetUserId, String newPassword) {
        String tenantId = TenantContextHolder.getTenantId();

        if (newPassword == null || newPassword.length() < 6) {
            throw new IllegalArgumentException("Password must be at least 6 characters");
        }

        // Verify target user exists in same tenant AND has loginName
        List<Map<String, Object>> userRows = jdbcTemplate.queryForList(
            "SELECT login_name FROM tenant_app.tenant_users WHERE user_id = ? AND tenant_id = ?",
            targetUserId, tenantId);
        if (userRows.isEmpty()) {
            throw new IllegalArgumentException("User not found: " + targetUserId);
        }
        if (userRows.get(0).get("login_name") == null) {
            throw new IllegalArgumentException("Cannot reset password for non-login user");
        }

        String hash = BCRYPT.encode(newPassword);
        jdbcTemplate.update(
            "UPDATE tenant_app.tenant_users SET password_hash = ? WHERE user_id = ? AND tenant_id = ?",
            hash, targetUserId, tenantId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("userId", targetUserId);
        result.put("message", "Password reset successful");
        return result;
    }

    // ── Helpers ──

    private Object[] appendAll(List<Object> params, Object... extras) {
        List<Object> all = new ArrayList<>(params);
        Collections.addAll(all, extras);
        return all.toArray();
    }

    private String normalizeRoleCode(String value) {
        if (value == null) return "";
        String v = value.trim();
        if (v.isEmpty()) return "";
        return switch (v.toUpperCase(Locale.ROOT)) {
            case "TEAM_ADMIN", "TEAM_LEAD", "ADMIN", "OWNER" -> "team_admin";
            case "LEAD_LAWYER", "LAWYER", "SENIOR_LAWYER", "CASE_MANAGER", "CASE_OPERATOR" -> "case_operator";
            case "ASSISTANT" -> "restricted_viewer";
            case "READ_ONLY", "RESTRICTED_VIEWER" -> "restricted_viewer";
            case "CLIENT_VIEWER" -> "client_viewer";
            default -> v;
        };
    }
}
