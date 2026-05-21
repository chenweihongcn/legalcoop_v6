package com.legalcoop.bootstrap.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Integration tests for Case API (list, detail, overview, clues).
 * Requires PostgreSQL (uses real Flyway migrations + seed data).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class CaseControllerIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper objectMapper;

    private static final String DEV_SECRET = "dev-secret-key-for-local-development-only-must-be-at-least-256-bits-long!!";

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

    // ---------- GET /api/tenant/cases ----------

    @Test @Order(1)
    @DisplayName("GET /cases: returns paginated list for T-DEMO-001 (200)")
    void listCases_ok() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases")
                .header("Authorization", "Bearer " + token)
                .param("pageNo", "1")
                .param("pageSize", "20"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value("OK"))
            .andExpect(jsonPath("$.data.pageNo").value(1))
            .andExpect(jsonPath("$.data.items").isArray())
            .andExpect(jsonPath("$.data.items", hasSize(greaterThanOrEqualTo(3))))
            .andExpect(jsonPath("$.data.total", greaterThanOrEqualTo(3)));
    }

    @Test @Order(2)
    @DisplayName("GET /cases: T-OTHER-001 sees only its own cases")
    void listCases_otherTenant() throws Exception {
        String token = generateToken("T-OTHER-001", "U-2001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases")
                .header("Authorization", "Bearer " + token)
                .param("pageNo", "1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items", hasSize(greaterThanOrEqualTo(2))))
            // Verify none of DEMO cases leak
            .andExpect(jsonPath("$.data.items[*].id", not(hasItem("CASE-DEMO-001"))))
            .andExpect(jsonPath("$.data.items[*].id", not(hasItem("CASE-DEMO-002"))));
    }

    @Test @Order(3)
    @DisplayName("GET /cases: keyword search filters results")
    void listCases_keyword() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases")
                .header("Authorization", "Bearer " + token)
                .param("keyword", "王五"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items", hasSize(1)))
            .andExpect(jsonPath("$.data.items[0].caseTitle", containsString("王五")));
    }

    @Test @Order(4)
    @DisplayName("GET /cases: stageCodes filter works")
    void listCases_stageFilter() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases")
                .header("Authorization", "Bearer " + token)
                .param("stageCodes", "FILING"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items", hasSize(1)))
            .andExpect(jsonPath("$.data.items[0].stageCode").value("FILING"));
    }

    @Test @Order(5)
    @DisplayName("GET /cases: no token → 401")
    void listCases_noToken() throws Exception {
        mockMvc.perform(get("/api/tenant/cases"))
            .andExpect(status().isUnauthorized());
    }

    // ---------- GET /api/tenant/cases/{caseId} ----------

    @Test @Order(10)
    @DisplayName("GET /cases/{caseId}: returns detail with counts (200)")
    void getCaseDetail_ok() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}", "CASE-DEMO-001")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value("OK"))
            .andExpect(jsonPath("$.data.caseId").value("CASE-DEMO-001"))
            .andExpect(jsonPath("$.data.caseTitle").exists())
            .andExpect(jsonPath("$.data.riskLevel").value("HIGH"))
            .andExpect(jsonPath("$.data.respondentsCount", greaterThanOrEqualTo(0)))
            .andExpect(jsonPath("$.data.assetClueCount", greaterThanOrEqualTo(1)));
    }

    @Test @Order(11)
    @DisplayName("GET /cases/{caseId}: cross-tenant → 404")
    void getCaseDetail_crossTenant() throws Exception {
        String token = generateToken("T-OTHER-001", "U-2001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}", "CASE-DEMO-001")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    // ---------- GET /api/tenant/cases/{caseId}/overview ----------

    @Test @Order(20)
    @DisplayName("GET /cases/{caseId}/overview: returns overview with counts")
    void getCaseOverview_ok() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/overview", "CASE-DEMO-001")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.caseId").value("CASE-DEMO-001"))
            .andExpect(jsonPath("$.data.principalAmount").exists())
            .andExpect(jsonPath("$.data.respondentsCount", greaterThanOrEqualTo(0)));
    }

    @Test @Order(21)
    @DisplayName("GET /cases/{caseId}/overview: cross-tenant → 404")
    void getCaseOverview_crossTenant() throws Exception {
        String token = generateToken("T-OTHER-001", "U-2001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/overview", "CASE-DEMO-001")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound());
    }

    // ---------- GET /api/tenant/cases/{caseId}/clues ----------

    @Test @Order(30)
    @DisplayName("GET /cases/{caseId}/clues: returns clue list (200)")
    void listClues_ok() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/clues", "CASE-DEMO-001")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value("OK"))
            .andExpect(jsonPath("$.data").isArray())
            .andExpect(jsonPath("$.data", hasSize(greaterThanOrEqualTo(1))))
            .andExpect(jsonPath("$.data[0].clueId").exists())
            .andExpect(jsonPath("$.data[0].clueType").exists());
    }

    @Test @Order(31)
    @DisplayName("GET /cases/{caseId}/clues: cross-tenant → 404")
    void listClues_crossTenant() throws Exception {
        String token = generateToken("T-OTHER-001", "U-2001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/clues", "CASE-DEMO-001")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound());
    }

    @Test @Order(32)
    @DisplayName("GET /cases/{caseId}/clues: CASE-DEMO-003 has 3 clues")
    void listClues_case3() throws Exception {
        String token = generateToken("T-DEMO-001", "U-1001", "LAWYER");

        mockMvc.perform(get("/api/tenant/cases/{caseId}/clues", "CASE-DEMO-003")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data", hasSize(3)));
    }
}
