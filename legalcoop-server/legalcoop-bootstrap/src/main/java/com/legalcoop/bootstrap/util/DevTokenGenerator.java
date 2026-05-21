package com.legalcoop.bootstrap.util;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

/**
 * Utility to generate dev JWT tokens for smoke testing.
 * Run: mvn exec:java -pl legalcoop-bootstrap -Dexec.mainClass="com.legalcoop.bootstrap.util.DevTokenGenerator"
 * Or just run this main method from IDE.
 */
public class DevTokenGenerator {

    private static final String DEV_SECRET = "dev-secret-key-for-local-development-only-must-be-at-least-256-bits-long!!";

    public static void main(String[] args) {
        String tenantId = args.length > 0 ? args[0] : "T-DEMO-001";
        String userId = args.length > 1 ? args[1] : "U-1001";
        String roleCode = args.length > 2 ? args[2] : "LAWYER";

        SecretKey key = Keys.hmacShaKeyFor(DEV_SECRET.getBytes(StandardCharsets.UTF_8));

        String token = Jwts.builder()
            .subject(userId)
            .claim("tenant_id", tenantId)
            .claim("user_id", userId)
            .claim("role_code", roleCode)
            .issuedAt(Date.from(Instant.now()))
            .expiration(Date.from(Instant.now().plus(365, ChronoUnit.DAYS)))
            .signWith(key)
            .compact();

        System.out.println("=== Dev JWT Token ===");
        System.out.println("Tenant: " + tenantId);
        System.out.println("User:   " + userId);
        System.out.println("Role:   " + roleCode);
        System.out.println();
        System.out.println(token);
        System.out.println();
        System.out.println("Usage:");
        System.out.println("  export TENANT_TOKEN=\"" + token + "\"");
        System.out.println("  ./scripts/smoke_test.sh");
    }
}
