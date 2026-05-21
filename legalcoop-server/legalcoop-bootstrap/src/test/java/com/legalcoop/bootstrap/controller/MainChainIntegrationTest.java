package com.legalcoop.bootstrap.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.bootstrap.testconfig.StubObjectStorageConfig;
import com.legalcoop.bootstrap.testconfig.TestcontainersConfig;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Full main-chain integration test against Testcontainers PostgreSQL.
 * - Flyway migrations run against real PG (RLS, seed data, RBAC all real)
 * - S3 stubbed via StubObjectStorageConfig (file metadata flow tested, URLs are fake)
 * - Each controller tested with operator 200, restricted 403 (write ops), cross-tenant 404
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers
@Import({TestcontainersConfig.class, StubObjectStorageConfig.class})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class MainChainIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;

    static final String SECRET = "dev-secret-key-for-local-development-only-must-be-at-least-256-bits-long!!";
    static final String CASE = "CASE-DEMO-001";

    String tok(String t, String u, String r) {
        SecretKey k = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder().subject(u).claim("tenant_id", t).claim("user_id", u).claim("role_code", r)
                .issuedAt(Date.from(Instant.now())).expiration(Date.from(Instant.now().plus(1, ChronoUnit.HOURS)))
                .signWith(k).compact();
    }

    String op()   { return tok("T-DEMO-001", "U-1001", "case_operator"); }
    String rest() { return tok("T-DEMO-001", "U-1003", "restricted_viewer"); }
    String other(){ return tok("T-OTHER-001", "U-2001", "case_operator"); }

    // ── Case ─────────────────────────────────────────────────────────────

    @Test @Order(1) @DisplayName("Case list 200")
    void caseList() throws Exception {
        mvc.perform(get("/api/tenant/cases").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items").isArray());
    }

    @Test @Order(2) @DisplayName("Case detail 200")
    void caseDetail() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE).header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.caseId").value(CASE));
    }

    @Test @Order(3) @DisplayName("Case detail cross-tenant 404")
    void caseDetail_cross() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE).header("Authorization", "Bearer " + other()))
            .andExpect(status().isNotFound());
    }

    @Test @Order(4) @DisplayName("Case overview 200")
    void caseOverview() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/overview").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.caseId").value(CASE));
    }

    // ── Graph ────────────────────────────────────────────────────────────

    @Test @Order(10) @DisplayName("Graph view 200")
    void graphView() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/graph").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.nodes").isArray());
    }

    @Test @Order(11) @DisplayName("Graph expand 200")
    void graphExpand() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/graph/expand")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"nodeId\":\"subject:S-DEMO-001\"}"))
            .andExpect(status().isOk());
    }

    @Test @Order(12) @DisplayName("Graph expand restricted 403")
    void graphExpand_restricted() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/graph/expand")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"nodeId\":\"subject:S-DEMO-001\"}"))
            .andExpect(status().isForbidden());
    }

    @Test @Order(13) @DisplayName("Graph cross-tenant 404")
    void graphView_cross() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/graph").header("Authorization", "Bearer " + other()))
            .andExpect(status().isNotFound());
    }

    // ── Clue / Investigation ─────────────────────────────────────────────

    @Test @Order(20) @DisplayName("Clue list 200")
    void clueList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/clues").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    @Test @Order(21) @DisplayName("Clue create 200")
    void clueCreate() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/clues")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"clueType\":\"BANK_DEPOSIT\",\"subjectId\":\"S-DEMO-001\",\"amount\":10000,\"currency\":\"CNY\",\"source\":\"CI-TEST\",\"summary\":\"集成测试线索\",\"discoveredAt\":\"2026-03-01T00:00:00Z\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.clueId").exists());
    }

    @Test @Order(22) @DisplayName("Clue create restricted 403")
    void clueCreate_restricted() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/clues")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"clueType\":\"BANK_DEPOSIT\",\"subjectId\":\"S-DEMO-001\",\"amount\":1,\"currency\":\"CNY\",\"source\":\"TEST\",\"summary\":\"test\",\"discoveredAt\":\"2026-03-01T00:00:00Z\"}"))
            .andExpect(status().isForbidden());
    }

    // ── Tracks ────────────────────────────────────────────────────────────

    @Test @Order(30) @DisplayName("Track list 200")
    void trackList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/tracks").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    @Test @Order(31) @DisplayName("Track create 200")
    void trackCreate() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/tracks")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"relatedClueId\":\"CLUE-001\",\"type\":\"FIELD_VISIT\",\"title\":\"CI测试调查\",\"note\":\"自动化测试\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.trackId").exists());
    }

    @Test @Order(32) @DisplayName("Track create restricted 403")
    void trackCreate_restricted() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/tracks")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"relatedClueId\":\"CLUE-001\",\"type\":\"FIELD_VISIT\",\"title\":\"test\",\"note\":\"test\"}"))
            .andExpect(status().isForbidden());
    }

    // ── File (stubbed S3) ────────────────────────────────────────────────

    @Test @Order(40) @DisplayName("File presign-upload 200 (stub S3)")
    void filePresign() throws Exception {
        mvc.perform(post("/api/tenant/files/presign-upload")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"fileName\":\"test.pdf\",\"contentType\":\"application/pdf\",\"size\":1024,\"bizType\":\"EVIDENCE\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.fileId").exists())
            .andExpect(jsonPath("$.data.uploadUrl", startsWith("http://stub-s3/upload/")));
    }

    @Test @Order(41) @DisplayName("File presign restricted 403")
    void filePresign_restricted() throws Exception {
        mvc.perform(post("/api/tenant/files/presign-upload")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"fileName\":\"test.pdf\",\"contentType\":\"application/pdf\",\"size\":1024,\"bizType\":\"EVIDENCE\"}"))
            .andExpect(status().isForbidden());
    }

    // ── Evidence ─────────────────────────────────────────────────────────

    @Test @Order(50) @DisplayName("Evidence list 200")
    void evidenceList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/evidences").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    @Test @Order(51) @DisplayName("Evidence create 200")
    void evidenceCreate() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/evidences")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"CI测试证据\",\"evidenceType\":\"FINANCIAL\",\"relatedClueId\":\"CLUE-001\",\"summary\":\"自动化测试\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.evidenceId").exists());
    }

    @Test @Order(52) @DisplayName("Evidence create restricted 403")
    void evidenceCreate_restricted() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/evidences")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"test\",\"evidenceType\":\"FINANCIAL\",\"summary\":\"test\"}"))
            .andExpect(status().isForbidden());
    }

    @Test @Order(53) @DisplayName("Evidence cross-tenant 404")
    void evidenceList_cross() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/evidences").header("Authorization", "Bearer " + other()))
            .andExpect(status().isNotFound());
    }

    // ── Document ─────────────────────────────────────────────────────────

    @Test @Order(60) @DisplayName("Document list 200")
    void docList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/documents").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    @Test @Order(61) @DisplayName("Document create 200")
    void docCreate() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/documents")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"CI测试文书\",\"documentType\":\"COURT_ORDER\",\"summary\":\"自动化测试\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.documentId").exists());
    }

    @Test @Order(62) @DisplayName("Document create restricted 403")
    void docCreate_restricted() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/documents")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"test\",\"documentType\":\"COURT_ORDER\",\"summary\":\"test\"}"))
            .andExpect(status().isForbidden());
    }

    // ── Timeline ─────────────────────────────────────────────────────────

    @Test @Order(70) @DisplayName("Timeline list 200")
    void timelineList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/timeline").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    @Test @Order(71) @DisplayName("Timeline cross-tenant 404")
    void timelineList_cross() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/timeline").header("Authorization", "Bearer " + other()))
            .andExpect(status().isNotFound());
    }

    // ── Task ─────────────────────────────────────────────────────────────

    @Test @Order(80) @DisplayName("Task list 200")
    void taskList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/tasks").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    @Test @Order(81) @DisplayName("Task create 200")
    void taskCreate() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/tasks")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"CI测试任务\",\"taskType\":\"REVIEW\",\"priority\":\"MEDIUM\",\"dueDate\":\"2026-04-01\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.taskId").exists());
    }

    @Test @Order(82) @DisplayName("Task create restricted 403")
    void taskCreate_restricted() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/tasks")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"test\",\"taskType\":\"REVIEW\",\"priority\":\"LOW\",\"dueDate\":\"2026-04-01\"}"))
            .andExpect(status().isForbidden());
    }

    // ── Alert ────────────────────────────────────────────────────────────

    @Test @Order(85) @DisplayName("Alert list 200")
    void alertList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/alerts").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    // ── Fund ─────────────────────────────────────────────────────────────

    @Test @Order(90) @DisplayName("Fund summary 200")
    void fundSummary() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/funds/summary").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.caseId").value(CASE))
            .andExpect(jsonPath("$.data.totalReceived").isNumber());
    }

    @Test @Order(91) @DisplayName("Fund transaction list 200")
    void fundTxnList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/fund-transactions").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    @Test @Order(92) @DisplayName("Fund transaction create 200")
    void fundTxnCreate() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/fund-transactions")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"type\":\"RECEIPT\",\"amount\":100,\"currency\":\"CNY\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.transactionId").exists());
    }

    @Test @Order(93) @DisplayName("Fund txn create restricted 403")
    void fundTxnCreate_restricted() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/fund-transactions")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"type\":\"RECEIPT\",\"amount\":1,\"currency\":\"CNY\"}"))
            .andExpect(status().isForbidden());
    }

    @Test @Order(94) @DisplayName("Fund allocation list 200")
    void fundAllocList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/fund-allocations").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    @Test @Order(95) @DisplayName("Fund summary cross-tenant 404")
    void fundSummary_cross() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/funds/summary").header("Authorization", "Bearer " + other()))
            .andExpect(status().isNotFound());
    }

    // ── Audit ────────────────────────────────────────────────────────────

    @Test @Order(100) @DisplayName("Audit list 200")
    void auditList() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/audit-events").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());
    }

    @Test @Order(101) @DisplayName("Audit restricted 403")
    void auditList_restricted() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/audit-events").header("Authorization", "Bearer " + rest()))
            .andExpect(status().isForbidden());
    }

    @Test @Order(102) @DisplayName("Audit cross-tenant 404")
    void auditList_cross() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/audit-events").header("Authorization", "Bearer " + other()))
            .andExpect(status().isNotFound());
    }

    // ── Archive / Retrospective ──────────────────────────────────────────

    @Test @Order(110) @DisplayName("Archive readiness 200")
    void archiveReadiness() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/archive-readiness").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.caseId").value(CASE))
            .andExpect(jsonPath("$.data.checklist").isArray());
    }

    @Test @Order(111) @DisplayName("Archive readiness cross-tenant 404")
    void archiveReadiness_cross() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/archive-readiness").header("Authorization", "Bearer " + other()))
            .andExpect(status().isNotFound());
    }

    @Test @Order(112) @DisplayName("Retrospective get 200")
    void retroGet() throws Exception {
        mvc.perform(get("/api/tenant/cases/" + CASE + "/retrospective").header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.caseId").value(CASE));
    }

    @Test @Order(113) @DisplayName("Retrospective save 200")
    void retroSave() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/retrospective")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"outcome\":\"CI测试完毕\",\"lessonsLearned\":\"自动化测试覆盖\",\"nextActions\":\"持续集成\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.outcome").value("CI测试完毕"));
    }

    @Test @Order(114) @DisplayName("Retrospective save restricted 403")
    void retroSave_restricted() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/retrospective")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"outcome\":\"test\",\"lessonsLearned\":\"test\",\"nextActions\":\"test\"}"))
            .andExpect(status().isForbidden());
    }

    @Test @Order(115) @DisplayName("Archive finalize restricted 403")
    void archiveFinalize_restricted() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/archive/finalize")
            .header("Authorization", "Bearer " + rest())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"summary\":\"test\",\"resultNote\":\"test\"}"))
            .andExpect(status().isForbidden());
    }

    @Test @Order(116) @DisplayName("Archive finalize not-ready 400")
    void archiveFinalize_notReady() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/archive/finalize")
            .header("Authorization", "Bearer " + op())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"summary\":\"test\",\"resultNote\":\"test\"}"))
            .andExpect(status().isBadRequest());
    }
}
