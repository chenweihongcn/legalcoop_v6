package com.legalcoop.bootstrap.auth;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.tenant.TenantContext;
import com.legalcoop.common.tenant.TenantContextHolder;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.*;

import io.jsonwebtoken.Claims;

/**
 * Team-side authentication controller.
 *
 * POST /api/auth/login  — username/password → tenant JWT
 * GET  /api/auth/me     — current user info from JWT context
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final JdbcTemplate jdbcTemplate;
    private final SecretKey secretKey;
    private static final BCryptPasswordEncoder BCRYPT = new BCryptPasswordEncoder();

    public AuthController(JdbcTemplate jdbcTemplate,
                          @Value("${legalcoop.jwt.secret}") String jwtSecret) {
        this.jdbcTemplate = jdbcTemplate;
        this.secretKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
        String username = body.getOrDefault("username", "").trim();
        String password = body.getOrDefault("password", "").trim();
        String tenantSlug = body.getOrDefault("tenantSlug", "").trim();

        if (username.isBlank() || password.isBlank()) {
            return ResponseEntity.badRequest().body(
                Map.of("code", "BAD_REQUEST", "message", "username and password are required"));
        }

        // platform_bypass needed to query across tenants (RLS)
        // Use raw JDBC connection with SET LOCAL inside a transaction
        List<Map<String, Object>> rows = new ArrayList<>();
        javax.sql.DataSource ds = jdbcTemplate.getDataSource();
        java.sql.Connection conn = org.springframework.jdbc.datasource.DataSourceUtils.getConnection(ds);
        try {
            conn.setAutoCommit(false);
            try (java.sql.Statement st = conn.createStatement()) {
                st.execute("SET LOCAL app.platform_bypass = 'true'");
            }

            String sql;
            if (!tenantSlug.isBlank()) {
                // Tenant-scoped login: resolve slug → tenant_id, then match (tenant_id, login_name)
                sql = "SELECT tu.user_id, tu.tenant_id, tu.display_name, tu.role_code, tu.status, " +
                      "tu.password_hash, t.status AS tenant_status " +
                      "FROM tenant_app.tenant_users tu " +
                      "JOIN tenant_app.tenants t ON t.tenant_id = tu.tenant_id " +
                      "JOIN platform_app.tenants pt ON pt.id = tu.tenant_id " +
                      "WHERE tu.login_name = ? AND pt.slug = ?";
            } else {
                // Legacy login: query by login_name across all tenants
                sql = "SELECT tu.user_id, tu.tenant_id, tu.display_name, tu.role_code, tu.status, " +
                      "tu.password_hash, t.status AS tenant_status " +
                      "FROM tenant_app.tenant_users tu " +
                      "JOIN tenant_app.tenants t ON t.tenant_id = tu.tenant_id " +
                      "WHERE tu.login_name = ?";
            }

            try (java.sql.PreparedStatement ps = conn.prepareStatement(sql)) {
                ps.setString(1, username);
                if (!tenantSlug.isBlank()) {
                    ps.setString(2, tenantSlug);
                }
                try (java.sql.ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        Map<String, Object> row = new LinkedHashMap<>();
                        row.put("user_id", rs.getString("user_id"));
                        row.put("tenant_id", rs.getString("tenant_id"));
                        row.put("display_name", rs.getString("display_name"));
                        row.put("role_code", rs.getString("role_code"));
                        row.put("status", rs.getString("status"));
                        row.put("password_hash", rs.getString("password_hash"));
                        row.put("tenant_status", rs.getString("tenant_status"));
                        rows.add(row);
                    }
                }
            }
            conn.commit();
        } catch (java.sql.SQLException e) {
            try { conn.rollback(); } catch (java.sql.SQLException ignored) {}
            throw new RuntimeException("Login query failed", e);
        } finally {
            try { conn.setAutoCommit(true); } catch (java.sql.SQLException ignored) {}
            org.springframework.jdbc.datasource.DataSourceUtils.releaseConnection(conn, ds);
        }

        if (rows.isEmpty()) {
            logLoginEvent(null, null, username, "TEAM_LOGIN_FAILED");
            return ResponseEntity.status(401).body(
                Map.of("code", "UNAUTHORIZED", "message", "Invalid username or password"));
        }

        // Handle ambiguity: same login_name across multiple tenants without slug
        if (rows.size() > 1 && tenantSlug.isBlank()) {
            // Return tenant list so client can prompt user to choose
            List<Map<String, String>> tenantOptions = new ArrayList<>();
            for (Map<String, Object> r : rows) {
                tenantOptions.add(Map.of(
                    "tenantId", (String) r.get("tenant_id"),
                    "displayName", (String) r.get("display_name")
                ));
            }
            return ResponseEntity.status(409).body(
                Map.of("code", "MULTIPLE_TENANTS",
                       "message", "此用户名存在于多个团队中，请指定团队",
                       "tenants", tenantOptions));
        }

        Map<String, Object> user = rows.get(0);
        String storedHash = (String) user.get("password_hash");

        if (storedHash == null || !BCRYPT.matches(password, storedHash)) {
            logLoginEvent((String) user.get("tenant_id"), (String) user.get("user_id"),
                username, "TEAM_LOGIN_FAILED");
            return ResponseEntity.status(401).body(
                Map.of("code", "UNAUTHORIZED", "message", "Invalid username or password"));
        }

        // Suspended tenant check
        String tenantStatus = (String) user.get("tenant_status");
        if ("SUSPENDED".equals(tenantStatus)) {
            logLoginEvent((String) user.get("tenant_id"), (String) user.get("user_id"),
                username, "TEAM_LOGIN_FAILED");
            return ResponseEntity.status(403).body(
                Map.of("code", "TENANT_SUSPENDED", "message",
                    "Tenant is suspended. Contact platform administrator."));
        }

        // User account status check
        String userStatus = (String) user.get("status");
        if (!"ACTIVE".equals(userStatus)) {
            logLoginEvent((String) user.get("tenant_id"), (String) user.get("user_id"),
                username, "TEAM_LOGIN_FAILED");
            return ResponseEntity.status(403).body(
                Map.of("code", "ACCOUNT_DISABLED", "message", "Account is disabled"));
        }

        String userId = (String) user.get("user_id");
        String tenantId = (String) user.get("tenant_id");
        String roleCode = (String) user.get("role_code");
        String displayName = (String) user.get("display_name");

        // Sign JWT token
        long now = System.currentTimeMillis();
        String token = Jwts.builder()
            .claim("user_id", userId)
            .claim("tenant_id", tenantId)
            .claim("role_code", roleCode)
            .issuedAt(new Date(now))
            .expiration(new Date(now + 15 * 60 * 1000)) // 15 min
            .signWith(secretKey)
            .compact();

        // Sign refresh token (7 days, type=REFRESH_TEAM)
        String refreshToken = Jwts.builder()
            .claim("user_id", userId)
            .claim("tenant_id", tenantId)
            .claim("token_type", "REFRESH_TEAM")
            .issuedAt(new Date(now))
            .expiration(new Date(now + 7L * 24 * 60 * 60 * 1000)) // 7d
            .signWith(secretKey)
            .compact();

        // Update last_login_at
        try {
            jdbcTemplate.update(
                "UPDATE tenant_app.tenant_users SET last_login_at = NOW() " +
                "WHERE user_id = ? AND tenant_id = ?",
                userId, tenantId);
        } catch (Exception ignore) { /* non-critical */ }

        // Audit: login success
        logLoginEvent(tenantId, userId, username, "TEAM_LOGIN_SUCCESS");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("accessToken", token);
        result.put("refreshToken", refreshToken);
        result.put("expiresIn", 900); // 15 min
        result.put("refreshExpiresIn", 604800); // 7d
        result.put("tokenType", "Bearer");
        Map<String, Object> userInfo = new LinkedHashMap<>();
        userInfo.put("userId", userId);
        userInfo.put("displayName", displayName);
        userInfo.put("tenantId", tenantId);
        userInfo.put("roleCode", roleCode);
        result.put("user", userInfo);

        return ResponseEntity.ok(result);
    }

    // ========== POST /api/auth/refresh ==========
    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@RequestBody Map<String, String> body) {
        String rt = body.getOrDefault("refreshToken", "").trim();
        if (rt.isBlank()) {
            return ResponseEntity.badRequest().body(
                Map.of("code", "BAD_REQUEST", "message", "refreshToken is required"));
        }

        // Parse refresh token
        Claims claims;
        try {
            claims = Jwts.parser().verifyWith(secretKey).build()
                .parseSignedClaims(rt).getPayload();
        } catch (Exception e) {
            return ResponseEntity.status(401).body(
                Map.of("code", "INVALID_REFRESH_TOKEN", "message", "Invalid or expired refresh token"));
        }

        // Domain isolation: must be REFRESH_TEAM
        String tokenType = claims.get("token_type", String.class);
        if (!"REFRESH_TEAM".equals(tokenType)) {
            return ResponseEntity.status(403).body(
                Map.of("code", "TOKEN_TYPE_MISMATCH", "message", "Cannot use platform refresh token for team auth"));
        }

        String refUserId = claims.get("user_id", String.class);
        String refTenantId = claims.get("tenant_id", String.class);

        // Re-check user & tenant status
        List<Map<String, Object>> rows = new ArrayList<>();
        javax.sql.DataSource ds = jdbcTemplate.getDataSource();
        java.sql.Connection conn = org.springframework.jdbc.datasource.DataSourceUtils.getConnection(ds);
        try {
            conn.setAutoCommit(false);
            try (java.sql.Statement st = conn.createStatement()) { st.execute("SET LOCAL app.platform_bypass = 'true'"); }
            try (java.sql.PreparedStatement ps = conn.prepareStatement(
                "SELECT tu.status, tu.role_code, tu.display_name, t.status AS tenant_status, tu.password_changed_at " +
                "FROM tenant_app.tenant_users tu JOIN tenant_app.tenants t ON t.tenant_id = tu.tenant_id " +
                "WHERE tu.user_id = ? AND tu.tenant_id = ?")) {
                ps.setString(1, refUserId); ps.setString(2, refTenantId);
                try (java.sql.ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        Map<String, Object> r = new LinkedHashMap<>();
                        r.put("status", rs.getString("status"));
                        r.put("role_code", rs.getString("role_code"));
                        r.put("display_name", rs.getString("display_name"));
                        r.put("tenant_status", rs.getString("tenant_status"));
                        r.put("password_changed_at", rs.getTimestamp("password_changed_at"));
                        rows.add(r);
                    }
                }
            }
            conn.commit();
        } catch (java.sql.SQLException e) {
            try { conn.rollback(); } catch (java.sql.SQLException ignored) {}
            throw new RuntimeException("Refresh query failed", e);
        } finally {
            try { conn.setAutoCommit(true); } catch (java.sql.SQLException ignored) {}
            org.springframework.jdbc.datasource.DataSourceUtils.releaseConnection(conn, ds); }

        if (rows.isEmpty()) {
            return ResponseEntity.status(401).body(Map.of("code", "USER_NOT_FOUND", "message", "User no longer exists"));
        }

        Map<String, Object> u = rows.get(0);
        if ("SUSPENDED".equals(u.get("tenant_status"))) {
            return ResponseEntity.status(403).body(Map.of("code", "TENANT_SUSPENDED", "message", "Tenant is suspended"));
        }
        if (!"ACTIVE".equals(u.get("status"))) {
            return ResponseEntity.status(403).body(Map.of("code", "ACCOUNT_DISABLED", "message", "Account is disabled"));
        }

        // Check if password was changed after this refresh token was issued
        // Strict comparison: any token whose iat (in seconds) falls at or before password_changed_at is rejected.
        // JWT iat is in epoch seconds; we compare at millisecond precision for strict security.
        java.sql.Timestamp pwdChangedAt = (java.sql.Timestamp) u.get("password_changed_at");
        if (pwdChangedAt != null) {
            Date tokenIssuedAt = claims.getIssuedAt();
            if (tokenIssuedAt != null && !tokenIssuedAt.after(pwdChangedAt)) {
                return ResponseEntity.status(401).body(Map.of(
                    "code", "PASSWORD_CHANGED_REAUTH_REQUIRED",
                    "message", "Password was changed after this token was issued. Please re-login."));
            }
        }

        // Issue new access token
        long now2 = System.currentTimeMillis();
        String newAccessToken = Jwts.builder()
            .claim("user_id", refUserId)
            .claim("tenant_id", refTenantId)
            .claim("role_code", u.get("role_code"))
            .issuedAt(new Date(now2))
            .expiration(new Date(now2 + 15 * 60 * 1000))
            .signWith(secretKey)
            .compact();

        return ResponseEntity.ok(Map.of(
            "accessToken", newAccessToken,
            "expiresIn", 900,
            "tokenType", "Bearer"
        ));
    }

    // ========== POST /api/auth/change-password ==========
    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String, String> body) {
        TenantContext ctx = TenantContextHolder.get();
        if (ctx == null) {
            return ResponseEntity.status(401).body(
                Map.of("code", "UNAUTHORIZED", "message", "Not authenticated"));
        }

        String currentPassword = body.getOrDefault("currentPassword", "").trim();
        String newPassword = body.getOrDefault("newPassword", "").trim();

        if (currentPassword.isBlank() || newPassword.isBlank()) {
            return ResponseEntity.badRequest().body(
                Map.of("code", "BAD_REQUEST", "message", "currentPassword and newPassword are required"));
        }
        if (newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(
                Map.of("code", "BAD_REQUEST", "message", "newPassword must be at least 6 characters"));
        }

        String userId = ctx.userId();
        String tenantId = ctx.tenantId();

        // Fetch current password hash (with platform_bypass for RLS)
        List<Map<String, Object>> rows = new ArrayList<>();
        javax.sql.DataSource ds = jdbcTemplate.getDataSource();
        java.sql.Connection conn = org.springframework.jdbc.datasource.DataSourceUtils.getConnection(ds);
        try {
            conn.setAutoCommit(false);
            try (java.sql.Statement st = conn.createStatement()) { st.execute("SET LOCAL app.platform_bypass = 'true'"); }
            try (java.sql.PreparedStatement ps = conn.prepareStatement(
                "SELECT password_hash, status FROM tenant_app.tenant_users WHERE user_id = ? AND tenant_id = ?")) {
                ps.setString(1, userId); ps.setString(2, tenantId);
                try (java.sql.ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        Map<String, Object> row = new LinkedHashMap<>();
                        row.put("password_hash", rs.getString("password_hash"));
                        row.put("status", rs.getString("status"));
                        rows.add(row);
                    }
                }
            }
            conn.commit();
        } catch (java.sql.SQLException e) {
            try { conn.rollback(); } catch (java.sql.SQLException ignored) {}
            throw new RuntimeException("Change password query failed", e);
        } finally {
            try { conn.setAutoCommit(true); } catch (java.sql.SQLException ignored) {}
            org.springframework.jdbc.datasource.DataSourceUtils.releaseConnection(conn, ds);
        }

        if (rows.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("code", "USER_NOT_FOUND", "message", "User not found"));
        }

        Map<String, Object> user = rows.get(0);
        if (!"ACTIVE".equals(user.get("status"))) {
            logLoginEvent(tenantId, userId, userId, "TEAM_PASSWORD_CHANGE_FAILED");
            return ResponseEntity.status(403).body(
                Map.of("code", "ACCOUNT_DISABLED", "message", "Account is disabled"));
        }

        String storedHash = (String) user.get("password_hash");
        if (storedHash == null || !BCRYPT.matches(currentPassword, storedHash)) {
            logLoginEvent(tenantId, userId, userId, "TEAM_PASSWORD_CHANGE_FAILED");
            return ResponseEntity.status(400).body(
                Map.of("code", "INVALID_PASSWORD", "message", "Current password is incorrect"));
        }

        // Update password + password_changed_at
        String newHash = BCRYPT.encode(newPassword);
        try {
            java.sql.Connection conn2 = org.springframework.jdbc.datasource.DataSourceUtils.getConnection(ds);
            try {
                conn2.setAutoCommit(false);
                try (java.sql.Statement st = conn2.createStatement()) { st.execute("SET LOCAL app.platform_bypass = 'true'"); }
                try (java.sql.PreparedStatement ps = conn2.prepareStatement(
                    "UPDATE tenant_app.tenant_users SET password_hash = ?, password_changed_at = NOW() WHERE user_id = ? AND tenant_id = ?")) {
                    ps.setString(1, newHash); ps.setString(2, userId); ps.setString(3, tenantId);
                    ps.executeUpdate();
                }
                conn2.commit();
            } catch (java.sql.SQLException e2) {
                try { conn2.rollback(); } catch (java.sql.SQLException ignored) {}
                throw e2;
            } finally {
                try { conn2.setAutoCommit(true); } catch (java.sql.SQLException ignored) {}
                org.springframework.jdbc.datasource.DataSourceUtils.releaseConnection(conn2, ds);
            }
        } catch (java.sql.SQLException e) { throw new RuntimeException("Update password failed", e); }

        // Audit: password changed (no plaintext passwords logged)
        logLoginEvent(tenantId, userId, userId, "TEAM_PASSWORD_CHANGED");

        // Token strategy: password_changed_at is now set. Old refresh tokens will be rejected.
        // Existing access tokens continue until natural expiry (max 15 min).
        return ResponseEntity.ok(Map.of(
            "code", "OK",
            "message", "Password changed successfully. Old refresh tokens are now invalid. Please re-login for new sessions."));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me() {
        TenantContext ctx = TenantContextHolder.get();
        if (ctx == null) {
            return ResponseEntity.status(401).body(
                Map.of("code", "UNAUTHORIZED", "message", "Not authenticated"));
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("userId", ctx.userId());
        result.put("tenantId", ctx.tenantId());
        result.put("roleCode", ctx.roleCode());
        return ResponseEntity.ok(result);
    }

    // ── Login audit helper ──
    private void logLoginEvent(String tenantId, String userId, String loginName, String actionCode) {
        try {
            String eventId = "AE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
            // Use ops_app.platform_audit_events for cross-tenant audit (no RLS)
            jdbcTemplate.update(
                "INSERT INTO ops_app.platform_audit_events " +
                "(id, actor_user_id, actor_role, action_code, target_type, target_id, " +
                "result_code, reason, request_id, created_at) " +
                "VALUES (?, ?, 'team_user', ?, 'AUTH', ?, ?, ?, ?, NOW())",
                eventId, userId != null ? userId : "anonymous", actionCode,
                loginName,
                actionCode.contains("SUCCESS") ? "SUCCESS" : "FAILED",
                "Login attempt: " + loginName,
                UUID.randomUUID().toString());
        } catch (Exception ignore) { /* audit failure must never block login */ }
    }
}
