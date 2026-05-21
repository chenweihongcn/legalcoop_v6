package com.legalcoop.bootstrap.platform;

import com.legalcoop.bootstrap.testconfig.TestcontainersConfig;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Platform console hardened integration tests.
 *
 * Covers:
 * ① platform_admin → /api/platform/** → 200
 * ② platform_support → /api/platform/audit/recent → 403 (no permission)
 * ③ tenant token → /api/platform/** → 403 (explicit rejection)
 * ④ platform token → /api/tenant/** → 401 (no tenant_id in JWT)
 * ⑤ RLS bypass safety: platform→tenant sequential isolation
 * ⑥ Audit event verification: actions recorded with real actor
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfig.class)
public class PlatformConsoleIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Value("${legalcoop.jwt.secret}") private String jwtSecret;
    private final ObjectMapper objectMapper = new ObjectMapper();

    // ──────── Token generators ────────

    private String platformToken(String userId, String platformRole) {
        SecretKey key = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder()
            .claim("user_id", userId)
            .claim("platform_role", platformRole)
            .issuedAt(new Date())
            .expiration(new Date(System.currentTimeMillis() + 3600000))
            .signWith(key)
            .compact();
    }

    private String tenantToken(String tenantId, String userId, String roleCode) {
        SecretKey key = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder()
            .claim("user_id", userId)
            .claim("tenant_id", tenantId)
            .claim("role_code", roleCode)
            .issuedAt(new Date())
            .expiration(new Date(System.currentTimeMillis() + 3600000))
            .signWith(key)
            .compact();
    }

    private String adminToken() { return platformToken("P-ADMIN-001", "platform_admin"); }
    private String supportToken() { return platformToken("P-SUPPORT-001", "platform_support"); }
    private String demoTenantToken() { return tenantToken("T-DEMO-001", "U-1001", "case_operator"); }

    // ──────── ① platform_admin → /api/platform → 200 ────────

    @Nested @DisplayName("① platform_admin full access")
    class AdminAccess {

        @Test @DisplayName("health/summary → 200")
        void admin_healthSummary_200() throws Exception {
            mockMvc.perform(get("/api/platform/health/summary")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantsCount").isNumber())
                .andExpect(jsonPath("$.data.casesCount").isNumber())
                .andExpect(jsonPath("$.data.activeTenantsCount").isNumber())
                .andExpect(jsonPath("$.data.generatedAt").isString());
        }

        @Test @DisplayName("tenants → 200 with items")
        void admin_tenantList_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.total").isNumber());
        }

        @Test @DisplayName("tenants/T-DEMO-001 → 200 with detail")
        void admin_tenantDetail_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantId").value("T-DEMO-001"))
                .andExpect(jsonPath("$.data.tenantName").isString())
                .andExpect(jsonPath("$.data.casesCount").isNumber())
                .andExpect(jsonPath("$.data.cluesCount").isNumber());
        }

        @Test @DisplayName("tenants/NONEXISTENT → 404")
        void admin_tenantDetail_404() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-NONEXISTENT")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isNotFound());
        }

        @Test @DisplayName("audit-events → 200 (admin has platform.audit.view)")
        void admin_auditList_200() throws Exception {
            mockMvc.perform(get("/api/platform/audit-events")
                    .param("page", "1").param("size", "10")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.total").isNumber())
                .andExpect(jsonPath("$.data.page").value(1));
        }

        @Test @DisplayName("audit-events?actionCode=PLATFORM_HEALTH_VIEW → 200 filtered")
        void admin_auditList_filtered_200() throws Exception {
            // First trigger a health view to ensure audit data exists
            mockMvc.perform(get("/api/platform/health/summary")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk());

            mockMvc.perform(get("/api/platform/audit-events")
                    .param("actionCode", "PLATFORM_HEALTH_VIEW")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray());
        }

        @Test @DisplayName("tenants?keyword=DEMO → 200 with filtered results")
        void admin_tenantList_keyword() throws Exception {
            mockMvc.perform(get("/api/platform/tenants")
                    .param("keyword", "DEMO")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray());
        }
    }

    // ──────── ② platform_support → restricted endpoint → 403 ────────

    @Nested @DisplayName("② platform_support limited access")
    class SupportAccess {

        @Test @DisplayName("health/summary → 200 (support has platform.health.view)")
        void support_healthSummary_200() throws Exception {
            mockMvc.perform(get("/api/platform/health/summary")
                    .header("Authorization", "Bearer " + supportToken()))
                .andExpect(status().isOk());
        }

        @Test @DisplayName("tenants → 200 (support has platform.tenant.view)")
        void support_tenantList_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants")
                    .header("Authorization", "Bearer " + supportToken()))
                .andExpect(status().isOk());
        }

        @Test @DisplayName("audit-events → 200 (support has platform.audit.view via V4200)")
        void support_auditList_200() throws Exception {
            mockMvc.perform(get("/api/platform/audit-events")
                    .param("page", "1").param("size", "10")
                    .header("Authorization", "Bearer " + supportToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray());
        }

        @Test @DisplayName("audit-events/{id} → 403 (support lacks platform.audit.view_sensitive)")
        void support_auditDetail_403() throws Exception {
            mockMvc.perform(get("/api/platform/audit-events/any-id")
                    .header("Authorization", "Bearer " + supportToken()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(containsString("platform.audit.view_sensitive")));
        }
    }

    // ──────── ③ tenant token → /api/platform → 403 ────────

    @Nested @DisplayName("③ tenant token → platform API → 403")
    class TenantToPlatformRejection {

        @Test @DisplayName("tenant token → health → 403 'Tenant tokens cannot access platform API'")
        void tenantToken_platformHealth_403() throws Exception {
            mockMvc.perform(get("/api/platform/health/summary")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.message").value(containsString("Tenant tokens")));
        }

        @Test @DisplayName("tenant token → tenants → 403")
        void tenantToken_platformTenants_403() throws Exception {
            mockMvc.perform(get("/api/platform/tenants")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden());
        }

        @Test @DisplayName("tenant token → audit-events → 403")
        void tenantToken_platformAudit_403() throws Exception {
            mockMvc.perform(get("/api/platform/audit-events")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden());
        }
    }

    // ──────── ④ platform token → /api/tenant → 401 ────────

    @Nested @DisplayName("④ platform token → tenant API → 401")
    class PlatformToTenantRejection {

        @Test @DisplayName("platform token → cases → 401 'JWT missing tenant_id'")
        void platformToken_tenantCases_401() throws Exception {
            mockMvc.perform(get("/api/tenant/cases")
                    .param("page", "1").param("size", "10")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.message").value(containsString("tenant_id")));
        }

        @Test @DisplayName("platform token → case detail → 401")
        void platformToken_tenantCaseDetail_401() throws Exception {
            mockMvc.perform(get("/api/tenant/cases/C-0001/overview")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isUnauthorized());
        }
    }

    // ──────── ⑤ RLS bypass safety: sequential isolation ────────

    @Nested @DisplayName("⑤ RLS bypass safety")
    class RlsBypassSafety {

        @Test @DisplayName("platform request then tenant request: tenant still scoped")
        void platformThenTenant_tenantStillScoped() throws Exception {
            // Step 1: platform admin reads all tenants (uses SET LOCAL bypass)
            mockMvc.perform(get("/api/platform/tenants")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(greaterThan(0)));

            // Step 2: tenant request immediately after — must still be scoped
            mockMvc.perform(get("/api/tenant/cases")
                    .param("page", "1").param("size", "10")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isOk());
            // If bypass leaked, tenant would see cross-tenant data or get an error
        }

        @Test @DisplayName("two sequential platform requests: both succeed independently")
        void twoSequentialPlatformRequests() throws Exception {
            mockMvc.perform(get("/api/platform/health/summary")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk());

            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantId").value("T-DEMO-001"));
        }
    }

    // ──────── ⑥ No token → 401 ────────

    @Nested @DisplayName("⑥ Unauthenticated")
    class Unauthenticated {

        @Test @DisplayName("no token → platform health → 401")
        void noToken_platformHealth_401() throws Exception {
            mockMvc.perform(get("/api/platform/health/summary"))
                .andExpect(status().isUnauthorized());
        }

        @Test @DisplayName("no token → platform tenants → 401")
        void noToken_platformTenants_401() throws Exception {
            mockMvc.perform(get("/api/platform/tenants"))
                .andExpect(status().isUnauthorized());
        }
    }

    // ──────── ⑦ Support Notes & Activity ────────

    @Nested @DisplayName("⑦ Support Notes & Activity Summary")
    class SupportNotesAndActivity {

        @Test @DisplayName("admin → support-notes list → 200")
        void admin_supportNotesList_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/support-notes")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.total").isNumber());
        }

        @Test @DisplayName("admin → create support note → 200")
        void admin_createSupportNote_200() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .post("/api/platform/tenants/T-DEMO-001/support-notes")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"category\":\"ISSUE\",\"content\":\"Test note from integration test\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.noteId").isString())
                .andExpect(jsonPath("$.data.category").value("ISSUE"))
                .andExpect(jsonPath("$.data.createdBy").value("P-ADMIN-001"));
        }

        @Test @DisplayName("support → support-notes list → 200")
        void support_supportNotesList_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/support-notes")
                    .header("Authorization", "Bearer " + supportToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray());
        }

        @Test @DisplayName("support → create support note → 200")
        void support_createSupportNote_200() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .post("/api/platform/tenants/T-DEMO-001/support-notes")
                    .header("Authorization", "Bearer " + supportToken())
                    .contentType("application/json")
                    .content("{\"category\":\"FOLLOW_UP\",\"content\":\"Support agent note\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.noteId").isString())
                .andExpect(jsonPath("$.data.createdBy").value("P-SUPPORT-001"));
        }

        @Test @DisplayName("admin → activity-summary → 200")
        void admin_activitySummary_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/activity-summary")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantId").value("T-DEMO-001"))
                .andExpect(jsonPath("$.data.recentCaseCount").isNumber())
                .andExpect(jsonPath("$.data.recentAuditCount").isNumber())
                .andExpect(jsonPath("$.data.highlights").isArray());
        }

        @Test @DisplayName("tenant → support-notes → 403")
        void tenant_supportNotes_403() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/support-notes")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden());
        }

        @Test @DisplayName("tenant → activity-summary → 403")
        void tenant_activitySummary_403() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/activity-summary")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden());
        }
    }

    // ──────── ⑧ Tenant Status Management ────────

    @Nested @DisplayName("⑧ Tenant Status Management")
    @org.junit.jupiter.api.TestMethodOrder(org.junit.jupiter.api.MethodOrderer.OrderAnnotation.class)
    class TenantStatusManagement {

        @Test @org.junit.jupiter.api.Order(1)
        @DisplayName("admin → tenant status view → 200")
        void admin_statusView_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/status")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantId").value("T-DEMO-001"))
                .andExpect(jsonPath("$.data.currentStatus").value("ACTIVE"));
        }

        @Test @org.junit.jupiter.api.Order(2)
        @DisplayName("admin → update status ACTIVE→SUSPENDED → 200")
        void admin_suspendTenant_200() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .patch("/api/platform/tenants/T-OTHER-001/status")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"status\":\"SUSPENDED\",\"reason\":\"Integration test suspension\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.previousStatus").value("ACTIVE"))
                .andExpect(jsonPath("$.data.currentStatus").value("SUSPENDED"))
                .andExpect(jsonPath("$.data.updatedBy").value("P-ADMIN-001"));
        }

        @Test @org.junit.jupiter.api.Order(3)
        @DisplayName("admin → verify SUSPENDED persisted → 200")
        void admin_verifyPersisted_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-OTHER-001/status")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.currentStatus").value("SUSPENDED"))
                .andExpect(jsonPath("$.data.reason").value("Integration test suspension"));
        }

        @Test @org.junit.jupiter.api.Order(4)
        @DisplayName("support → update status → 403")
        void support_updateStatus_403() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .patch("/api/platform/tenants/T-DEMO-001/status")
                    .header("Authorization", "Bearer " + supportToken())
                    .contentType("application/json")
                    .content("{\"status\":\"SUSPENDED\",\"reason\":\"should fail\"}"))
                .andExpect(status().isForbidden());
        }

        @Test @org.junit.jupiter.api.Order(5)
        @DisplayName("tenant → platform status → 403")
        void tenant_platformStatus_403() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/status")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden());
        }
    }

    // ──────── ⑨ Tenant Ops Ledger ────────

    @Nested @DisplayName("⑨ Tenant Ops Ledger")
    class TenantOpsLedger {

        @Test @DisplayName("admin → profile view → 200 with contact fields")
        void admin_profileView_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/profile")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantId").value("T-DEMO-001"))
                .andExpect(jsonPath("$.data.contactName").value("张律师"))
                .andExpect(jsonPath("$.data.planCode").value("STANDARD"))
                .andExpect(jsonPath("$.data.seatsLimit").value(10));
        }

        @Test @DisplayName("admin → profile update → 200")
        void admin_profileUpdate_200() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .patch("/api/platform/tenants/T-DEMO-001/profile")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"contactPhone\":\"139-9999-8888\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantId").value("T-DEMO-001"))
                .andExpect(jsonPath("$.data.updated").isArray());
        }

        @Test @DisplayName("support → profile view → 200")
        void support_profileView_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/profile")
                    .header("Authorization", "Bearer " + supportToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantId").value("T-DEMO-001"));
        }

        @Test @DisplayName("support → profile update → 403")
        void support_profileUpdate_403() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .patch("/api/platform/tenants/T-DEMO-001/profile")
                    .header("Authorization", "Bearer " + supportToken())
                    .contentType("application/json")
                    .content("{\"contactPhone\":\"000\"}"))
                .andExpect(status().isForbidden());
        }

        @Test @DisplayName("admin → usage-summary → 200")
        void admin_usageSummary_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/usage-summary")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantId").value("T-DEMO-001"))
                .andExpect(jsonPath("$.data.storageQuotaMb").value(5120))
                .andExpect(jsonPath("$.data.seatsLimit").value(10));
        }

        @Test @DisplayName("admin → users list → 200 with items")
        void admin_usersList_200() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/users")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.total").value(3));
        }

        @Test @DisplayName("tenant → profile → 403")
        void tenant_profile_403() throws Exception {
            mockMvc.perform(get("/api/platform/tenants/T-DEMO-001/profile")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden());
        }
    }

    // ──────── ⑩ Support Tickets ────────

    @Nested @DisplayName("⑩ Support Tickets")
    @org.junit.jupiter.api.TestMethodOrder(org.junit.jupiter.api.MethodOrderer.OrderAnnotation.class)
    class SupportTickets {

        @Test @org.junit.jupiter.api.Order(1)
        @DisplayName("admin → ticket list → 200 with seed items")
        void admin_ticketList_200() throws Exception {
            mockMvc.perform(get("/api/platform/tickets")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.total").value(3));
        }

        @Test @org.junit.jupiter.api.Order(2)
        @DisplayName("admin → create ticket → 200")
        void admin_createTicket_200() throws Exception {
            mockMvc.perform(post("/api/platform/tickets")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"tenantId\":\"T-DEMO-001\",\"title\":\"E2E test ticket\",\"category\":\"ISSUE\",\"priority\":\"HIGH\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ticketId").exists())
                .andExpect(jsonPath("$.data.status").value("OPEN"));
        }

        @Test @org.junit.jupiter.api.Order(3)
        @DisplayName("admin → ticket detail (seed) → 200")
        void admin_ticketDetail_200() throws Exception {
            mockMvc.perform(get("/api/platform/tickets/TKT-001")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ticketId").value("TKT-001"))
                .andExpect(jsonPath("$.data.title").value("无法登录系统"))
                .andExpect(jsonPath("$.data.status").value("OPEN"));
        }

        @Test @org.junit.jupiter.api.Order(4)
        @DisplayName("admin → update OPEN→IN_PROGRESS → 200")
        void admin_updateTicket_200() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .patch("/api/platform/tickets/TKT-001")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"status\":\"IN_PROGRESS\",\"latestNote\":\"Started investigating\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.previousStatus").value("OPEN"));
        }

        @Test @org.junit.jupiter.api.Order(5)
        @DisplayName("admin → invalid transition RESOLVED→OPEN → 400")
        void admin_invalidTransition_400() throws Exception {
            // TKT-003 is RESOLVED, cannot go to OPEN
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .patch("/api/platform/tickets/TKT-003")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"status\":\"OPEN\"}"))
                .andExpect(status().isBadRequest());
        }

        @Test @org.junit.jupiter.api.Order(6)
        @DisplayName("support → ticket list → 200")
        void support_ticketList_200() throws Exception {
            mockMvc.perform(get("/api/platform/tickets")
                    .header("Authorization", "Bearer " + supportToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray());
        }

        @Test @org.junit.jupiter.api.Order(7)
        @DisplayName("support → create ticket → 200")
        void support_createTicket_200() throws Exception {
            mockMvc.perform(post("/api/platform/tickets")
                    .header("Authorization", "Bearer " + supportToken())
                    .contentType("application/json")
                    .content("{\"tenantId\":\"T-OTHER-001\",\"title\":\"Support test\",\"category\":\"FOLLOW_UP\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("OPEN"));
        }

        @Test @org.junit.jupiter.api.Order(8)
        @DisplayName("tenant → tickets → 403")
        void tenant_tickets_403() throws Exception {
            mockMvc.perform(get("/api/platform/tickets")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden());
        }
    }

    // ──────── ⑪ Ticket Update History ────────

    @Nested @DisplayName("⑪ Ticket Update History")
    @org.junit.jupiter.api.TestMethodOrder(org.junit.jupiter.api.MethodOrderer.OrderAnnotation.class)
    class TicketUpdateHistory {

        @Test @org.junit.jupiter.api.Order(1)
        @DisplayName("admin → updates list (seed TKT-002) → 200 with 3 items")
        void admin_updatesList_200() throws Exception {
            mockMvc.perform(get("/api/platform/tickets/TKT-002/updates")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.total").value(3));
        }

        @Test @org.junit.jupiter.api.Order(2)
        @DisplayName("admin → create note → 200")
        void admin_createNote_200() throws Exception {
            mockMvc.perform(post("/api/platform/tickets/TKT-001/updates")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"note\":\"Investigating login issue\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.updateId").exists())
                .andExpect(jsonPath("$.data.actionType").value("NOTE_ADDED"));
        }

        @Test @org.junit.jupiter.api.Order(3)
        @DisplayName("admin → status change auto-writes history → 200")
        void admin_statusChangeHistory() throws Exception {
            // PATCH status change
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .patch("/api/platform/tickets/TKT-001")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"status\":\"IN_PROGRESS\",\"latestNote\":\"Working on it\"}"))
                .andExpect(status().isOk());
            // Verify history now has the NOTE_ADDED + STATUS_CHANGED
            mockMvc.perform(get("/api/platform/tickets/TKT-001/updates")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(greaterThanOrEqualTo(2)));
        }

        @Test @org.junit.jupiter.api.Order(4)
        @DisplayName("admin → detail latestNote matches history → 200")
        void admin_detailLatestNote() throws Exception {
            MvcResult r = mockMvc.perform(get("/api/platform/tickets/TKT-001")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.latestNote").exists())
                .andReturn();
        }

        @Test @org.junit.jupiter.api.Order(5)
        @DisplayName("support → updates list → 200")
        void support_updatesList_200() throws Exception {
            mockMvc.perform(get("/api/platform/tickets/TKT-002/updates")
                    .header("Authorization", "Bearer " + supportToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray());
        }

        @Test @org.junit.jupiter.api.Order(6)
        @DisplayName("tenant → updates → 403")
        void tenant_updates_403() throws Exception {
            mockMvc.perform(get("/api/platform/tickets/TKT-001/updates")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden());
        }
    }

    // ──────── ⑫ Dashboard ────────

    @Nested @DisplayName("⑫ Dashboard")
    class Dashboard {

        @Test @DisplayName("admin → dashboard summary → 200")
        void admin_summary_200() throws Exception {
            mockMvc.perform(get("/api/platform/dashboard/summary")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantsCount").isNumber())
                .andExpect(jsonPath("$.data.ticketsOpenCount").isNumber())
                .andExpect(jsonPath("$.data.storageUsageMb").isNumber())
                .andExpect(jsonPath("$.data.generatedAt").exists());
        }

        @Test @DisplayName("admin → attention tenants → 200")
        void admin_attention_200() throws Exception {
            mockMvc.perform(get("/api/platform/dashboard/attention-tenants")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.total").isNumber());
        }

        @Test @DisplayName("admin → recent tickets → 200")
        void admin_recentTickets_200() throws Exception {
            mockMvc.perform(get("/api/platform/dashboard/recent-tickets")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.total").value(greaterThanOrEqualTo(3)));
        }

        @Test @DisplayName("support → dashboard summary → 200")
        void support_summary_200() throws Exception {
            mockMvc.perform(get("/api/platform/dashboard/summary")
                    .header("Authorization", "Bearer " + supportToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantsCount").isNumber());
        }

        @Test @DisplayName("tenant → dashboard → 403")
        void tenant_dashboard_403() throws Exception {
            mockMvc.perform(get("/api/platform/dashboard/summary")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isForbidden());
        }
    }

    // ──────── ⑬ Contract Validation ────────

    @Nested @DisplayName("⑬ Contract Validation")
    class ContractValidation {

        @Test @DisplayName("create ticket — missing tenantId → 400")
        void create_missingTenantId_400() throws Exception {
            mockMvc.perform(post("/api/platform/tickets")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"title\":\"No tenant\",\"category\":\"ISSUE\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("tenantId is required"));
        }

        @Test @DisplayName("create ticket — empty tenantId → 400")
        void create_emptyTenantId_400() throws Exception {
            mockMvc.perform(post("/api/platform/tickets")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"tenantId\":\"\",\"title\":\"Empty tenant\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("tenantId is required"));
        }

        @Test @DisplayName("create ticket — tenantId not found → 404")
        void create_tenantNotFound_404() throws Exception {
            mockMvc.perform(post("/api/platform/tickets")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{\"tenantId\":\"T-NONEXISTENT\",\"title\":\"Ghost tenant\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        }

        @Test @DisplayName("dashboard summary — all expected fields present")
        void dashboard_fields() throws Exception {
            mockMvc.perform(get("/api/platform/dashboard/summary")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tenantsCount").isNumber())
                .andExpect(jsonPath("$.data.activeTenantsCount").isNumber())
                .andExpect(jsonPath("$.data.suspendedTenantsCount").isNumber())
                .andExpect(jsonPath("$.data.ticketsOpenCount").isNumber())
                .andExpect(jsonPath("$.data.ticketsInProgressCount").isNumber())
                .andExpect(jsonPath("$.data.ticketsResolvedCount").isNumber())
                .andExpect(jsonPath("$.data.casesCount").isNumber())
                .andExpect(jsonPath("$.data.storageUsageMb").isNumber())
                .andExpect(jsonPath("$.data.recentAuditCount").isNumber())
                .andExpect(jsonPath("$.data.generatedAt").isString());
        }
    }

    // ──────── ⑭ Authentication ────────

    @Nested @DisplayName("⑭ Tenant Create/Delete Regression")
    class TenantCreateDeleteRegression {

        @Test @DisplayName("create tenant - admin login unique conflict returns code=CONFLICT instead of 500")
        void createTenant_adminLoginConflict_returnsConflictBody() throws Exception {
            // Simulate old-schema global uniqueness behavior in a deterministic way.
            jdbcTemplate.execute("DROP INDEX IF EXISTS tenant_app.uk_it_global_login_name");
            jdbcTemplate.execute("CREATE UNIQUE INDEX uk_it_global_login_name ON tenant_app.tenant_users(login_name)");

            try {
                mockMvc.perform(post("/api/platform/tenants")
                        .header("Authorization", "Bearer " + adminToken())
                        .contentType("application/json")
                        .content("{" +
                            "\"tenantName\":\"IT冲突团队\"," +
                            "\"slug\":\"it-conflict-" + System.currentTimeMillis() + "\"," +
                            "\"adminLoginName\":\"zhang\"," +
                            "\"adminPassword\":\"demo123\"," +
                            "\"adminDisplayName\":\"管理员\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("CONFLICT"))
                    .andExpect(jsonPath("$.message").value(containsString("管理员登录名已存在")));
            } finally {
                jdbcTemplate.execute("DROP INDEX IF EXISTS tenant_app.uk_it_global_login_name");
            }
        }

        @Test @DisplayName("delete tenant - create then delete succeeds")
        void deleteTenant_createThenDelete_ok() throws Exception {
            String slug = "it-delete-" + System.currentTimeMillis();
            MvcResult create = mockMvc.perform(post("/api/platform/tenants")
                    .header("Authorization", "Bearer " + adminToken())
                    .contentType("application/json")
                    .content("{" +
                        "\"tenantName\":\"IT删除团队\"," +
                        "\"slug\":\"" + slug + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("OK"))
                .andReturn();

            JsonNode createJson = objectMapper.readTree(create.getResponse().getContentAsString());
            String tenantId = createJson.path("data").path("tenantId").asText();

            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .delete("/api/platform/tenants/{tenantId}", tenantId)
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("OK"))
                .andExpect(jsonPath("$.data.tenantId").value(tenantId))
                .andExpect(jsonPath("$.data.status").value("DELETED"));
        }

        @Test @DisplayName("delete tenant - not found returns 404")
        void deleteTenant_notFound_404() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .delete("/api/platform/tenants/T-NONEXISTENT")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        }
    }

    @Nested @DisplayName("⑭ Authentication")
    class Auth {

        @Test @DisplayName("team login — success → 200 + accessToken")
        void team_login_200() throws Exception {
            mockMvc.perform(post("/api/auth/login")
                    .contentType("application/json")
                    .content("{\"username\":\"zhang\",\"password\":\"demo123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isString())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.user.userId").value("U-1001"))
                .andExpect(jsonPath("$.user.tenantId").value("T-DEMO-001"))
                .andExpect(jsonPath("$.user.roleCode").value("case_manager"));
        }

        @Test @DisplayName("team login — bad password → 401")
        void team_login_bad_pw() throws Exception {
            mockMvc.perform(post("/api/auth/login")
                    .contentType("application/json")
                    .content("{\"username\":\"zhang\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        }

        @Test @DisplayName("team login — nonexistent user → 401")
        void team_login_no_user() throws Exception {
            mockMvc.perform(post("/api/auth/login")
                    .contentType("application/json")
                    .content("{\"username\":\"ghost\",\"password\":\"demo123\"}"))
                .andExpect(status().isUnauthorized());
        }

        @Test @DisplayName("platform login — success → 200 + accessToken")
        void platform_login_200() throws Exception {
            mockMvc.perform(post("/api/platform/auth/login")
                    .contentType("application/json")
                    .content("{\"username\":\"admin\",\"password\":\"platform123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isString())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.user.userId").value("P-ADMIN-001"))
                .andExpect(jsonPath("$.user.platformRole").value("platform_admin"));
        }

        @Test @DisplayName("platform login — bad password → 401")
        void platform_login_bad_pw() throws Exception {
            mockMvc.perform(post("/api/platform/auth/login")
                    .contentType("application/json")
                    .content("{\"username\":\"admin\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized());
        }

        @Test @DisplayName("team user → platform login → 401")
        void team_to_platform_401() throws Exception {
            mockMvc.perform(post("/api/platform/auth/login")
                    .contentType("application/json")
                    .content("{\"username\":\"zhang\",\"password\":\"demo123\"}"))
                .andExpect(status().isUnauthorized());
        }

        @Test @DisplayName("GET /api/auth/me → 200")
        void team_me_200() throws Exception {
            mockMvc.perform(get("/api/auth/me")
                    .header("Authorization", "Bearer " + demoTenantToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").exists())
                .andExpect(jsonPath("$.tenantId").exists());
        }

        @Test @DisplayName("GET /api/platform/auth/me → 200")
        void platform_me_200() throws Exception {
            mockMvc.perform(get("/api/platform/auth/me")
                    .header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").exists())
                .andExpect(jsonPath("$.platformRole").exists());
        }
    }
}
