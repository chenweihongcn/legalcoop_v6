package com.legalcoop.bootstrap.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.bootstrap.platform.PlatformContextHolder;
import com.legalcoop.bootstrap.platform.PlatformContextHolder.PlatformContext;
import com.legalcoop.common.dto.ApiResponse;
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

import javax.crypto.SecretKey;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * JWT filter for platform console requests (/api/platform/**).
 * Extracts platform_role from JWT. Does NOT set TenantContext.
 * Per docs/09: platform and tenant sessions are completely separate.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 5)
public class JwtPlatformFilter implements Filter {

    private static final Logger log = LoggerFactory.getLogger(JwtPlatformFilter.class);
    private static final ObjectMapper objectMapper = new ObjectMapper();
    private static final String PLATFORM_PREFIX = "/api/platform/";

    private final SecretKey secretKey;

    public JwtPlatformFilter(@Value("${legalcoop.jwt.secret}") String jwtSecret) {
        this.secretKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public void doFilter(ServletRequest servletRequest, ServletResponse servletResponse, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest request = (HttpServletRequest) servletRequest;
        HttpServletResponse response = (HttpServletResponse) servletResponse;
        String path = request.getRequestURI();

        // Only handle platform API requests
        if (!path.startsWith(PLATFORM_PREFIX)) {
            chain.doFilter(request, response);
            return;
        }

        // Login and refresh endpoints do not require JWT
        if (path.equals("/api/platform/auth/login") || path.equals("/api/platform/auth/refresh")) {
            chain.doFilter(request, response);
            return;
        }

        String requestId = request.getHeader("X-Request-Id");
        if (requestId == null || requestId.isBlank()) requestId = UUID.randomUUID().toString();

        String authHeader = request.getHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            writeError(response, 401, "UNAUTHORIZED", "Missing Authorization header", requestId);
            return;
        }

        try {
            Claims claims = Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(authHeader.substring(7))
                .getPayload();

            String platformRole = claims.get("platform_role", String.class);
            String userId = claims.get("user_id", String.class);

            // Reject tenant tokens trying to access platform API
            if (platformRole == null || platformRole.isBlank()) {
                String tenantId = claims.get("tenant_id", String.class);
                if (tenantId != null) {
                    writeError(response, 403, "FORBIDDEN",
                        "Tenant tokens cannot access platform API", requestId);
                    return;
                }
                writeError(response, 401, "UNAUTHORIZED",
                    "JWT missing platform_role claim", requestId);
                return;
            }

            PlatformContextHolder.set(new PlatformContext(userId, platformRole, requestId));
            try {
                chain.doFilter(request, response);
            } finally {
                PlatformContextHolder.clear();
            }
        } catch (Exception e) {
            log.warn("Platform JWT validation failed: {}", e.getMessage());
            writeError(response, 401, "UNAUTHORIZED", "Invalid or expired token", requestId);
        }
    }

    private void writeError(HttpServletResponse response, int status, String code, String message, String requestId)
            throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write(objectMapper.writeValueAsString(ApiResponse.error(code, message, requestId)));
    }
}
