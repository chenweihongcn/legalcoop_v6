package com.legalcoop.bootstrap.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.common.dto.graph.GraphExpandRequest;
import com.legalcoop.common.tenant.TenantContext;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.bootstrap.filter.JwtTenantFilter;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Integration tests for Graph API using MockMvc.
 * Per docs/39-test-case-library.md:
 *   - 正常路径 200
 *   - 同租户无权限 403 (via sensitive)
 *   - 跨租户 404
 *   - 节点详情
 *
 * Requires PostgreSQL (uses real Flyway migrations + seed data).
 * Run with: mvn test -Dtest=GraphControllerIntegrationTest -Dspring.profiles.active=dev
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class GraphControllerIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper objectMapper;

    private static final String DEV_SECRET = "dev-secret-key-for-local-development-only-must-be-at-least-256-bits-long!!";
    private static final String CASE_ID = "CASE-DEMO-001";

    private String generateToken(String tenantId, String userId, String roleCode) {
        SecretKey key = Keys.hmacShaKeyFor(DEV_SECRET.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder()
            .subject(userId)
            .claim("tenant_id", tenantId)
            .claim("user_id", userId)
            .claim("role_code", roleCode)
            .issuedAt(Date.from(Instant.now()))
            .expiration(Date.from(Instant.now().plus(1, ChronoUnit.HOURS)))
            .signWith(key)
            .compact();
    }

    // ---------- Health ----------

    @Test
    @Order(1)
    @DisplayName("Health check: liveness returns 200")
    void healthLiveness() throws Exception {
        mockMvc.perform(get("/actuator/health/liveness"))
            .andExpect(status().isOk());
    }

    // ---------- GET /graph ----------

    @Test
    @Order(10)
    @DisplayName("GET /graph: returns GraphDTO with nodes and edges (200)")
    void getGraph_ok() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/graph", CASE_ID)
                .header("Authorization", "Bearer " + token)
                .param("mode", "penetration")
                .param("depth", "1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value("OK"))
            .andExpect(jsonPath("$.data.meta.caseId").value(CASE_ID))
            .andExpect(jsonPath("$.data.nodes").isArray())
            .andExpect(jsonPath("$.data.nodes").isNotEmpty())
            .andExpect(jsonPath("$.data.edges").isArray());
    }

    @Test
    @Order(11)
    @DisplayName("GET /graph: without token returns 401")
    void getGraph_noToken_401() throws Exception {
        mockMvc.perform(get("/api/tenant/cases/{caseId}/graph", CASE_ID))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    @Order(12)
    @DisplayName("GET /graph: cross-tenant case returns 404 (doc 09 §3)")
    void getGraph_crossTenant_404() throws Exception {
        // T-DEMO-001 user tries to access T-OTHER-001's case
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/graph", "CASE-OTHER-001")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    // ---------- POST /graph/expand ----------

    @Test
    @Order(20)
    @DisplayName("POST /graph/expand: returns delta with connected nodes")
    void expandGraph_ok() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        GraphExpandRequest req = new GraphExpandRequest("SUB-001", 1,
            Map.of("includeTypes", List.of("SUBJECT", "CLUE", "EVENT")));

        mockMvc.perform(post("/api/tenant/cases/{caseId}/graph/expand", CASE_ID)
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value("OK"))
            .andExpect(jsonPath("$.data.deltaNodes").isArray())
            .andExpect(jsonPath("$.data.deltaEdges").isArray());
    }

    @Test
    @Order(21)
    @DisplayName("POST /graph/expand: missing nodeId returns 400")
    void expandGraph_missingNodeId_400() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        String body = "{\"depth\":1}";

        mockMvc.perform(post("/api/tenant/cases/{caseId}/graph/expand", CASE_ID)
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isBadRequest());
    }

    // ---------- GET /graph/node/{nodeId} ----------

    @Test
    @Order(30)
    @DisplayName("GET /graph/node: returns node detail for subject")
    void nodeDetail_subject_ok() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/graph/node/{nodeId}", CASE_ID, "SUB-002")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value("OK"))
            .andExpect(jsonPath("$.data.node.id").value("SUB-002"))
            .andExpect(jsonPath("$.data.node.type").value("SUBJECT"))
            .andExpect(jsonPath("$.data.actions").isArray());
    }

    @Test
    @Order(31)
    @DisplayName("GET /graph/node: sensitive node requires elevated permission")
    void nodeDetail_sensitive_403() throws Exception {
        // U-9999 is NOT elevated, SUB-001 has risk_level=HIGH
        String token = generateToken("T-DEMO-001", "U-9999", "STAFF");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/graph/node/{nodeId}", CASE_ID, "SUB-001")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    @Order(32)
    @DisplayName("GET /graph/node: node not found returns 404")
    void nodeDetail_notFound_404() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/graph/node/{nodeId}", CASE_ID, "NONEXISTENT")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    // ---------- Cross-tenant isolation ----------

    @Test
    @Order(40)
    @DisplayName("Cross-tenant: team A requests team B graph → 404 (doc 39 test 1)")
    void crossTenant_teamA_teamB_404() throws Exception {
        // T-OTHER-001 user trying to access T-DEMO-001's case
        String token = generateToken("T-OTHER-001", "U-2001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/graph", CASE_ID)
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound());
    }

    @Test
    @Order(41)
    @DisplayName("Cross-tenant: expand on wrong tenant → 404")
    void crossTenant_expand_404() throws Exception {
        String token = generateToken("T-OTHER-001", "U-2001", "LAWYER");

        GraphExpandRequest req = new GraphExpandRequest("SUB-001", 1, null);
        mockMvc.perform(post("/api/tenant/cases/{caseId}/graph/expand", CASE_ID)
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
            .andExpect(status().isNotFound());
    }
}
