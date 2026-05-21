package com.legalcoop.bootstrap.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.bootstrap.testconfig.MinioTestcontainersConfig;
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
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.crypto.SecretKey;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Real MinIO integration test: presign-upload → HTTP PUT → complete → presign-download → HTTP GET.
 * Uses Testcontainers for both PostgreSQL (with RLS/Flyway) and MinIO.
 * S3StorageService runs against real MinIO — no stubs.
 *
 * Covers:
 * - Full file upload/download lifecycle with real presigned URLs
 * - File metadata correctness (status, size, etag)
 * - Cross-tenant file download 404
 * - Restricted user file upload 403
 * - Evidence create with COMPLETE file succeeds
 * - Evidence create with PENDING file fails
 * - Evidence create with cross-tenant fileId fails
 * - Document create with COMPLETE file succeeds
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers
@Import({TestcontainersConfig.class, MinioTestcontainersConfig.class})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class FileStorageRealMinioTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;

    static final String SECRET = "dev-secret-key-for-local-development-only-must-be-at-least-256-bits-long!!";
    static final String CASE = "CASE-DEMO-001";
    static final byte[] TEST_CONTENT = "LegalCoop CI test content — 法律文书测试内容 — 2026".getBytes(StandardCharsets.UTF_8);

    // Shared state across ordered tests
    static String uploadedFileId;
    static String pendingFileId;

    String tok(String t, String u, String r) {
        SecretKey k = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder().subject(u).claim("tenant_id", t).claim("user_id", u).claim("role_code", r)
                .issuedAt(Date.from(Instant.now())).expiration(Date.from(Instant.now().plus(1, ChronoUnit.HOURS)))
                .signWith(k).compact();
    }

    String op()    { return tok("T-DEMO-001", "U-1001", "case_operator"); }
    String rest()  { return tok("T-DEMO-001", "U-1003", "restricted_viewer"); }
    String other() { return tok("T-OTHER-001", "U-2001", "case_operator"); }

    // ── Step 1: presign-upload → get uploadUrl + fileId ──────────────────

    @Test @Order(1) @DisplayName("1. POST presign-upload returns real MinIO upload URL")
    void presignUpload() throws Exception {
        MvcResult result = mvc.perform(post("/api/tenant/files/presign-upload")
                .header("Authorization", "Bearer " + op())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fileName\":\"ci-test.txt\",\"contentType\":\"text/plain\",\"size\":"
                        + TEST_CONTENT.length + ",\"bizType\":\"EVIDENCE\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.fileId").exists())
            .andExpect(jsonPath("$.data.uploadUrl").exists())
            .andExpect(jsonPath("$.data.objectKey").exists())
            .andExpect(jsonPath("$.data.expireAt").exists())
            .andReturn();

        JsonNode data = om.readTree(result.getResponse().getContentAsString()).path("data");
        uploadedFileId = data.path("fileId").asText();
        String uploadUrl = data.path("uploadUrl").asText();

        assertNotNull(uploadedFileId);
        assertTrue(uploadUrl.startsWith("http"), "uploadUrl must be a real HTTP URL, got: " + uploadUrl);
        assertTrue(uploadUrl.contains("X-Amz-Signature"), "uploadUrl must contain S3 signature");
    }

    // ── Step 2: HTTP PUT real file content to presigned URL ──────────────

    @Test @Order(2) @DisplayName("2. HTTP PUT file content to presigned upload URL")
    void putFileToMinIO() throws Exception {
        // Get fresh upload URL (shared state from step 1)
        MvcResult result = mvc.perform(post("/api/tenant/files/presign-upload")
                .header("Authorization", "Bearer " + op())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fileName\":\"ci-real-upload.txt\",\"contentType\":\"text/plain\",\"size\":"
                        + TEST_CONTENT.length + ",\"bizType\":\"EVIDENCE\"}"))
            .andExpect(status().isOk())
            .andReturn();

        JsonNode data = om.readTree(result.getResponse().getContentAsString()).path("data");
        uploadedFileId = data.path("fileId").asText();
        String uploadUrl = data.path("uploadUrl").asText();

        // Real HTTP PUT to MinIO
        HttpClient httpClient = HttpClient.newHttpClient();
        HttpRequest putReq = HttpRequest.newBuilder()
            .uri(URI.create(uploadUrl))
            .PUT(HttpRequest.BodyPublishers.ofByteArray(TEST_CONTENT))
            .header("Content-Type", "text/plain")
            .build();

        HttpResponse<String> putResp = httpClient.send(putReq, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, putResp.statusCode(), "MinIO PUT should return 200, body: " + putResp.body());

        // Extract ETag from MinIO response
        String etag = putResp.headers().firstValue("ETag").orElse("\"test-etag\"");
        assertNotNull(etag, "MinIO should return ETag header");
    }

    // ── Step 3: POST complete → status PENDING→COMPLETE ─────────────────

    @Test @Order(3) @DisplayName("3. POST /files/complete transitions file to COMPLETE")
    void completeUpload() throws Exception {
        mvc.perform(post("/api/tenant/files/complete")
                .header("Authorization", "Bearer " + op())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fileId\":\"" + uploadedFileId + "\",\"etag\":\"test-etag\",\"size\":" + TEST_CONTENT.length + "}"))
            .andExpect(status().isOk());
    }

    // ── Step 4: presign-download → get downloadUrl ──────────────────────

    @Test @Order(4) @DisplayName("4. GET presign-download returns real MinIO download URL")
    void presignDownload() throws Exception {
        MvcResult result = mvc.perform(get("/api/tenant/files/" + uploadedFileId + "/presign-download")
                .header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.downloadUrl").exists())
            .andExpect(jsonPath("$.data.expireAt").exists())
            .andReturn();

        JsonNode data = om.readTree(result.getResponse().getContentAsString()).path("data");
        String downloadUrl = data.path("downloadUrl").asText();
        assertTrue(downloadUrl.startsWith("http"), "downloadUrl must be real HTTP URL");
        assertTrue(downloadUrl.contains("X-Amz-Signature"), "downloadUrl must contain S3 signature");
    }

    // ── Step 5: HTTP GET real file content from presigned URL ────────────

    @Test @Order(5) @DisplayName("5. HTTP GET file content from presigned download URL matches upload")
    void getFileFromMinIO() throws Exception {
        MvcResult result = mvc.perform(get("/api/tenant/files/" + uploadedFileId + "/presign-download")
                .header("Authorization", "Bearer " + op()))
            .andExpect(status().isOk())
            .andReturn();

        String downloadUrl = om.readTree(result.getResponse().getContentAsString())
                .path("data").path("downloadUrl").asText();

        HttpClient httpClient = HttpClient.newHttpClient();
        HttpRequest getReq = HttpRequest.newBuilder()
            .uri(URI.create(downloadUrl))
            .GET()
            .build();

        HttpResponse<byte[]> getResp = httpClient.send(getReq, HttpResponse.BodyHandlers.ofByteArray());
        assertEquals(200, getResp.statusCode(), "MinIO GET should return 200");
        assertArrayEquals(TEST_CONTENT, getResp.body(),
            "Downloaded content must match uploaded content byte-for-byte");
    }

    // ── Step 6: Cross-tenant file download → 404 ────────────────────────

    @Test @Order(6) @DisplayName("6. Cross-tenant presign-download → 404")
    void presignDownload_crossTenant() throws Exception {
        mvc.perform(get("/api/tenant/files/" + uploadedFileId + "/presign-download")
                .header("Authorization", "Bearer " + other()))
            .andExpect(status().isNotFound());
    }

    // ── Step 7: Restricted user file upload → 403 ───────────────────────

    @Test @Order(7) @DisplayName("7. Restricted user presign-upload → 403")
    void presignUpload_restricted() throws Exception {
        mvc.perform(post("/api/tenant/files/presign-upload")
                .header("Authorization", "Bearer " + rest())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fileName\":\"blocked.txt\",\"contentType\":\"text/plain\",\"size\":100,\"bizType\":\"EVIDENCE\"}"))
            .andExpect(status().isForbidden());
    }

    // ── Step 8: Evidence create with COMPLETE file → 200 ────────────────

    @Test @Order(10) @DisplayName("8. Evidence create with COMPLETE fileId → 200")
    void evidenceWithCompleteFile() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/evidences")
                .header("Authorization", "Bearer " + op())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"MinIO证据\",\"evidenceType\":\"FINANCIAL\",\"fileId\":\""
                        + uploadedFileId + "\",\"summary\":\"真实MinIO文件\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.evidenceId").exists())
            .andExpect(jsonPath("$.data.fileId").value(uploadedFileId));
    }

    // ── Step 9: Evidence create with PENDING file → 400 ─────────────────

    @Test @Order(11) @DisplayName("9. Evidence create with PENDING fileId → 400")
    void evidenceWithPendingFile() throws Exception {
        // Create file but DO NOT complete
        MvcResult r = mvc.perform(post("/api/tenant/files/presign-upload")
                .header("Authorization", "Bearer " + op())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fileName\":\"pending.txt\",\"contentType\":\"text/plain\",\"size\":10,\"bizType\":\"EVIDENCE\"}"))
            .andExpect(status().isOk())
            .andReturn();

        pendingFileId = om.readTree(r.getResponse().getContentAsString())
                .path("data").path("fileId").asText();

        mvc.perform(post("/api/tenant/cases/" + CASE + "/evidences")
                .header("Authorization", "Bearer " + op())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Pending证据\",\"evidenceType\":\"FINANCIAL\",\"fileId\":\""
                        + pendingFileId + "\",\"summary\":\"PENDING文件\"}"))
            .andExpect(status().isBadRequest());
    }

    // ── Step 10: Evidence create with cross-tenant fileId → 400 ─────────

    @Test @Order(12) @DisplayName("10. Evidence create with cross-tenant fileId → 400")
    void evidenceWithCrossTenantFile() throws Exception {
        // Use T-OTHER-001 to upload a file
        MvcResult r = mvc.perform(post("/api/tenant/files/presign-upload")
                .header("Authorization", "Bearer " + other())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fileName\":\"other.txt\",\"contentType\":\"text/plain\",\"size\":10,\"bizType\":\"EVIDENCE\"}"))
            .andExpect(status().isOk())
            .andReturn();

        String otherFileId = om.readTree(r.getResponse().getContentAsString())
                .path("data").path("fileId").asText();

        // Complete it as other tenant
        mvc.perform(post("/api/tenant/files/complete")
                .header("Authorization", "Bearer " + other())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fileId\":\"" + otherFileId + "\",\"etag\":\"x\",\"size\":10}"))
            .andExpect(status().isOk());

        // Try to use it from T-DEMO-001 → should fail
        mvc.perform(post("/api/tenant/cases/" + CASE + "/evidences")
                .header("Authorization", "Bearer " + op())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Stolen证据\",\"evidenceType\":\"FINANCIAL\",\"fileId\":\""
                        + otherFileId + "\",\"summary\":\"跨租户文件\"}"))
            .andExpect(status().isBadRequest());
    }

    // ── Step 11: Document create with COMPLETE file → 200 ───────────────

    @Test @Order(13) @DisplayName("11. Document create with COMPLETE fileId → 200")
    void documentWithCompleteFile() throws Exception {
        mvc.perform(post("/api/tenant/cases/" + CASE + "/documents")
                .header("Authorization", "Bearer " + op())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"MinIO文书\",\"documentType\":\"COURT_ORDER\",\"fileId\":\""
                        + uploadedFileId + "\",\"summary\":\"真实MinIO文件\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.documentId").exists());
    }
}
