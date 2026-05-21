package com.legalcoop.bootstrap.auth;

import com.legalcoop.bootstrap.platform.PlatformContextHolder;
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
 * Platform-side authentication controller.
 *
 * POST /api/platform/auth/login  — username/password → platform JWT
 * GET  /api/platform/auth/me     — current platform user info from JWT context
 */
@RestController
@RequestMapping("/api/platform/auth")
public class PlatformAuthController {

    private final JdbcTemplate jdbcTemplate;
    private final SecretKey secretKey;
    private static final BCryptPasswordEncoder BCRYPT = new BCryptPasswordEncoder();

    public PlatformAuthController(JdbcTemplate jdbcTemplate,
                                   @Value("${legalcoop.jwt.secret}") String jwtSecret) {
        this.jdbcTemplate = jdbcTemplate;
        this.secretKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
        String username = body.getOrDefault("username", "").trim();
        String password = body.getOrDefault("password", "").trim();

        if (username.isBlank() || password.isBlank()) {
            return ResponseEntity.badRequest().body(
                Map.of("code", "BAD_REQUEST", "message", "username and password are required"));
        }

        // Lookup platform user by login_name (platform_app has no RLS)
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT pu.user_id, pu.username, pu.password_hash, pu.status, " +
            "pr.role_code " +
            "FROM platform_app.platform_users pu " +
            "JOIN platform_app.platform_roles pr ON pr.id = pu.role_id " +
            "WHERE pu.login_name = ?", username);

        if (rows.isEmpty()) {
            logLoginEvent(null, username, "PLATFORM_LOGIN_FAILED");
            return ResponseEntity.status(401).body(
                Map.of("code", "UNAUTHORIZED", "message", "Invalid username or password"));
        }

        Map<String, Object> user = rows.get(0);
        String storedHash = (String) user.get("password_hash");

        if (storedHash == null || !BCRYPT.matches(password, storedHash)) {
            logLoginEvent((String) user.get("user_id"), username, "PLATFORM_LOGIN_FAILED");
            return ResponseEntity.status(401).body(
                Map.of("code", "UNAUTHORIZED", "message", "Invalid username or password"));
        }

        // Account status check
        String status = (String) user.get("status");
        if (!"ACTIVE".equals(status)) {
            logLoginEvent((String) user.get("user_id"), username, "PLATFORM_LOGIN_FAILED");
            return ResponseEntity.status(403).body(
                Map.of("code", "ACCOUNT_DISABLED", "message", "Account is disabled"));
        }

        String userId = (String) user.get("user_id");
        String displayName = (String) user.get("username");
        String platformRole = (String) user.get("role_code");

        // Sign platform JWT
        long now = System.currentTimeMillis();
        String token = Jwts.builder()
            .claim("user_id", userId)
            .claim("platform_role", platformRole)
            .issuedAt(new Date(now))
            .expiration(new Date(now + 15 * 60 * 1000)) // 15 min
            .signWith(secretKey)
            .compact();

        // Sign platform refresh token (7 days)
        String refreshToken = Jwts.builder()
            .claim("user_id", userId)
            .claim("platform_role", platformRole)
            .claim("token_type", "REFRESH_PLATFORM")
            .issuedAt(new Date(now))
            .expiration(new Date(now + 7L * 24 * 60 * 60 * 1000))
            .signWith(secretKey)
            .compact();

        // Audit: login success
        logLoginEvent(userId, username, "PLATFORM_LOGIN_SUCCESS");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("accessToken", token);
        result.put("refreshToken", refreshToken);
        result.put("expiresIn", 900);
        result.put("refreshExpiresIn", 604800);
        result.put("tokenType", "Bearer");
        Map<String, Object> userInfo = new LinkedHashMap<>();
        userInfo.put("userId", userId);
        userInfo.put("displayName", displayName);
        userInfo.put("platformRole", platformRole);
        result.put("user", userInfo);

        return ResponseEntity.ok(result);
    }

    // ========== POST /api/platform/auth/refresh ==========
    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@RequestBody Map<String, String> body) {
        String rt = body.getOrDefault("refreshToken", "").trim();
        if (rt.isBlank()) {
            return ResponseEntity.badRequest().body(
                Map.of("code", "BAD_REQUEST", "message", "refreshToken is required"));
        }

        Claims claims;
        try {
            claims = Jwts.parser().verifyWith(secretKey).build()
                .parseSignedClaims(rt).getPayload();
        } catch (Exception e) {
            return ResponseEntity.status(401).body(
                Map.of("code", "INVALID_REFRESH_TOKEN", "message", "Invalid or expired refresh token"));
        }

        // Domain isolation: must be REFRESH_PLATFORM
        String tokenType = claims.get("token_type", String.class);
        if (!"REFRESH_PLATFORM".equals(tokenType)) {
            return ResponseEntity.status(403).body(
                Map.of("code", "TOKEN_TYPE_MISMATCH", "message", "Cannot use team refresh token for platform auth"));
        }

        String refUserId = claims.get("user_id", String.class);

        // Re-check platform user status
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT pu.status, pr.role_code, pu.password_changed_at " +
            "FROM platform_app.platform_users pu " +
            "JOIN platform_app.platform_roles pr ON pr.id = pu.role_id " +
            "WHERE pu.user_id = ?", refUserId);

        if (rows.isEmpty()) {
            return ResponseEntity.status(401).body(Map.of("code", "USER_NOT_FOUND", "message", "User no longer exists"));
        }
        Map<String, Object> u = rows.get(0);
        if (!"ACTIVE".equals(u.get("status"))) {
            return ResponseEntity.status(403).body(Map.of("code", "ACCOUNT_DISABLED", "message", "Account is disabled"));
        }

        // Check if password was changed after this refresh token was issued
        // Strict: reject any token whose iat falls at or before password_changed_at
        Object pwdChangedAtObj = u.get("password_changed_at");
        if (pwdChangedAtObj != null) {
            java.sql.Timestamp pwdChangedAt = (java.sql.Timestamp) pwdChangedAtObj;
            Date tokenIssuedAt = claims.getIssuedAt();
            if (tokenIssuedAt != null && !tokenIssuedAt.after(pwdChangedAt)) {
                return ResponseEntity.status(401).body(Map.of(
                    "code", "PASSWORD_CHANGED_REAUTH_REQUIRED",
                    "message", "Password was changed after this token was issued. Please re-login."));
            }
        }

        // Issue new access token
        long now2 = System.currentTimeMillis();
        String newToken = Jwts.builder()
            .claim("user_id", refUserId)
            .claim("platform_role", u.get("role_code"))
            .issuedAt(new Date(now2))
            .expiration(new Date(now2 + 15 * 60 * 1000))
            .signWith(secretKey)
            .compact();

        return ResponseEntity.ok(Map.of(
            "accessToken", newToken,
            "expiresIn", 900,
            "tokenType", "Bearer"
        ));
    }

    // ========== POST /api/platform/auth/change-password ==========
    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String, String> body) {
        String userId = PlatformContextHolder.getUserId();
        if (userId == null) {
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

        // Fetch current password hash (platform_app has no RLS)
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT password_hash, status FROM platform_app.platform_users WHERE user_id = ?", userId);

        if (rows.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("code", "USER_NOT_FOUND", "message", "User not found"));
        }

        Map<String, Object> user = rows.get(0);
        if (!"ACTIVE".equals(user.get("status"))) {
            logLoginEvent(userId, userId, "PLATFORM_PASSWORD_CHANGE_FAILED");
            return ResponseEntity.status(403).body(
                Map.of("code", "ACCOUNT_DISABLED", "message", "Account is disabled"));
        }

        String storedHash = (String) user.get("password_hash");
        if (storedHash == null || !BCRYPT.matches(currentPassword, storedHash)) {
            logLoginEvent(userId, userId, "PLATFORM_PASSWORD_CHANGE_FAILED");
            return ResponseEntity.status(400).body(
                Map.of("code", "INVALID_PASSWORD", "message", "Current password is incorrect"));
        }

        // Update password + password_changed_at
        String newHash = BCRYPT.encode(newPassword);
        jdbcTemplate.update(
            "UPDATE platform_app.platform_users SET password_hash = ?, password_changed_at = NOW() WHERE user_id = ?",
            newHash, userId);

        // Audit: password changed (no plaintext passwords logged)
        logLoginEvent(userId, userId, "PLATFORM_PASSWORD_CHANGED");

        // Token strategy: password_changed_at is now set. Old refresh tokens will be rejected.
        return ResponseEntity.ok(Map.of(
            "code", "OK",
            "message", "Password changed successfully. Old refresh tokens are now invalid. Please re-login for new sessions."));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me() {
        String userId = PlatformContextHolder.getUserId();
        String role = PlatformContextHolder.getPlatformRole();

        if (userId == null) {
            return ResponseEntity.status(401).body(
                Map.of("code", "UNAUTHORIZED", "message", "Not authenticated"));
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("userId", userId);
        result.put("platformRole", role);
        return ResponseEntity.ok(result);
    }

    // ── Login audit helper ──
    private void logLoginEvent(String userId, String loginName, String actionCode) {
        try {
            String eventId = "AE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
            jdbcTemplate.update(
                "INSERT INTO ops_app.platform_audit_events " +
                "(id, actor_user_id, actor_role, action_code, target_type, target_id, " +
                "result_code, reason, request_id, created_at) " +
                "VALUES (?, ?, 'platform_admin', ?, 'AUTH', ?, ?, ?, ?, NOW())",
                eventId, userId != null ? userId : "anonymous", actionCode,
                loginName,
                actionCode.contains("SUCCESS") ? "SUCCESS" : "FAILED",
                "Platform login attempt: " + loginName,
                UUID.randomUUID().toString());
        } catch (Exception ignore) { /* audit failure must never block login */ }
    }
}
