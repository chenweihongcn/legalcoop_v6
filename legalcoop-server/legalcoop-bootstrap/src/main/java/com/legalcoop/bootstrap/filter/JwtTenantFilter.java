package com.legalcoop.bootstrap.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.tenant.TenantContext;
import com.legalcoop.common.tenant.TenantContextHolder;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import org.springframework.jdbc.core.JdbcTemplate;

import javax.crypto.SecretKey;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * JWT tenant context filter per docs/09-security-and-multitenancy.md §4.
 *
 * Extracts tenant_id from JWT Bearer token and sets TenantContextHolder.
 * In dev profile: if JWT_SECRET is "dev-secret-key-for-local-development-only",
 * accepts tokens signed with that key (for easy smoke test).
 *
 * Per doc 09: tenant_id MUST come from JWT, never from request parameters.
 * Per doc 09: MUST clear context at end of request.
 *
 * Suspended tenant enforcement (Strategy A): blocks ALL operations with 403.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class JwtTenantFilter implements Filter {

    private static final Logger log = LoggerFactory.getLogger(JwtTenantFilter.class);
    private static final ObjectMapper objectMapper = new ObjectMapper();

    private final SecretKey secretKey;
    private final JdbcTemplate jdbcTemplate;

    /**
     * Paths that skip tenant JWT authentication.
     * Platform API has its own filter (JwtPlatformFilter).
     */
    private static final String[] PUBLIC_PATHS = {
        "/actuator/",
        "/error",
        "/api/platform/",
        "/api/auth/login",
        "/api/auth/refresh"
    };

    public JwtTenantFilter(@Value("${legalcoop.jwt.secret}") String jwtSecret,
                           JdbcTemplate jdbcTemplate) {
        this.secretKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void doFilter(ServletRequest servletRequest, ServletResponse servletResponse, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest request = (HttpServletRequest) servletRequest;
        HttpServletResponse response = (HttpServletResponse) servletResponse;

        String path = request.getRequestURI();
        String requestId = request.getHeader("X-Request-Id");
        if (requestId == null || requestId.isBlank()) {
            requestId = UUID.randomUUID().toString();
        }

        // Skip auth for public paths
        for (String publicPath : PUBLIC_PATHS) {
            if (path.startsWith(publicPath)) {
                chain.doFilter(request, response);
                return;
            }
        }

        String authHeader = request.getHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            writeError(response, 401, "UNAUTHORIZED", "Missing or invalid Authorization header", requestId);
            return;
        }

        String token = authHeader.substring(7);
        try {
            Claims claims = Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();

            String tenantId = claims.get("tenant_id", String.class);
            String userId = claims.get("user_id", String.class);
            String roleCode = claims.get("role_code", String.class);

            if (tenantId == null || tenantId.isBlank()) {
                writeError(response, 401, "UNAUTHORIZED", "JWT missing tenant_id claim", requestId);
                return;
            }

            // ── Suspended tenant check (Strategy A: block ALL operations) ──
            try {
                List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                    "SELECT status FROM tenant_app.tenants WHERE tenant_id = ?", tenantId);
                if (!rows.isEmpty()) {
                    String status = (String) rows.get(0).get("status");
                    if ("SUSPENDED".equals(status)) {
                        writeError(response, 403, "TENANT_SUSPENDED",
                            "Tenant " + tenantId + " is suspended. Contact platform administrator.", requestId);
                        return;
                    }
                }
            } catch (Exception e) {
                log.warn("Tenant status check failed for {}: {}", tenantId, e.getMessage());
                // Non-fatal: if check fails, allow through (fail-open for status check only)
            }

            TenantContextHolder.set(new TenantContext(tenantId, userId, roleCode, requestId));

            try {
                chain.doFilter(request, response);
            } finally {
                // Per doc 09 §4: MUST clear context at end of request
                TenantContextHolder.clear();
            }
        } catch (Exception e) {
            log.warn("JWT validation failed: {}", e.getMessage());
            writeError(response, 401, "UNAUTHORIZED", "Invalid or expired token", requestId);
        }
    }

    private void writeError(HttpServletResponse response, int status, String code, String message, String requestId) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        ApiResponse<?> err = ApiResponse.error(code, message, requestId);
        response.getWriter().write(objectMapper.writeValueAsString(err));
    }
}
