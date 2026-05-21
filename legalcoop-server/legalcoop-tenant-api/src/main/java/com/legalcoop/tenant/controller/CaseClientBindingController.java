package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.AuditService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Case ↔ Client binding API.
 * Allows team users to bind/unbind client_viewer accounts to cases.
 *
 * Rules:
 * - Only same-tenant, client_viewer, ACTIVE users can be bound
 * - Set clientUserId=null to unbind
 * - Binding updates cases.client_user_id + client_bound_at + client_bound_by
 */
@RestController
@RequestMapping("/api/tenant/cases/{caseId}/client-binding")
public class CaseClientBindingController {

    private final JdbcTemplate jdbcTemplate;
    private final PermissionService permissionService;
    private final AuditService auditService;

    public CaseClientBindingController(JdbcTemplate jdbcTemplate, PermissionService permissionService, AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permissionService = permissionService;
        this.auditService = auditService;
    }

    // ========== GET binding ==========
    @GetMapping
    public ResponseEntity<?> getBinding(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.client_binding.view");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT c.id, c.client_user_id, c.client_bound_at, c.client_bound_by, " +
            "tu.display_name AS client_display_name, tu.login_name AS client_login_name " +
            "FROM tenant_app.cases c LEFT JOIN tenant_app.tenant_users tu ON c.client_user_id = tu.id " +
            "WHERE c.id = ?", caseId);

        if (rows.isEmpty()) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", "Case not found", TenantContextHolder.getRequestId()));
        }

        Map<String, Object> row = rows.get(0);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("caseId", caseId);
        result.put("clientUserId", row.get("client_user_id"));
        result.put("clientDisplayName", row.get("client_display_name"));
        result.put("clientLoginName", row.get("client_login_name"));
        result.put("boundAt", row.get("client_bound_at") != null ? row.get("client_bound_at").toString() : null);
        result.put("boundBy", row.get("client_bound_by"));

        auditService.log("CASE_CLIENT_BINDING_VIEW", "CASE", caseId, "SUCCESS", null);
        return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
    }

    // ========== PATCH binding ==========
    @PatchMapping
    public ResponseEntity<?> updateBinding(@PathVariable String caseId, @RequestBody Map<String, Object> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.client_binding.update");

        // Verify case exists
        Integer caseExists = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE id = ?", Integer.class, caseId);
        if (caseExists == null || caseExists == 0) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", "Case not found", TenantContextHolder.getRequestId()));
        }

        Object clientUserIdRaw = body.get("clientUserId");
        String actorId = TenantContextHolder.getUserId();

        // Unbind: clientUserId is null or empty string
        if (clientUserIdRaw == null || clientUserIdRaw.toString().isBlank()) {
            jdbcTemplate.update(
                "UPDATE tenant_app.cases SET client_user_id = NULL, client_bound_at = NULL, client_bound_by = NULL WHERE id = ?",
                caseId);
            auditService.log("CASE_CLIENT_BINDING_UPDATE", "CASE", caseId, "SUCCESS", "{\"action\":\"unbind\"}");
            return ResponseEntity.ok(ApiResponse.ok(
                Map.of("caseId", caseId, "clientUserId", "", "action", "unbound"), TenantContextHolder.getRequestId()));
        }

        String clientUserId = clientUserIdRaw.toString().trim();

        // Validate: must be same-tenant, client_viewer, ACTIVE
        List<Map<String, Object>> clientRows = jdbcTemplate.queryForList(
            "SELECT role_code, status FROM tenant_app.tenant_users WHERE id = ?", clientUserId);
        if (clientRows.isEmpty()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("INVALID_CLIENT", "Client user not found", TenantContextHolder.getRequestId()));
        }
        Map<String, Object> client = clientRows.get(0);
        if (!"client_viewer".equals(client.get("role_code"))) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("INVALID_CLIENT", "User is not a client_viewer account", TenantContextHolder.getRequestId()));
        }
        if (!"ACTIVE".equals(client.get("status"))) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("INVALID_CLIENT", "Client account is disabled", TenantContextHolder.getRequestId()));
        }

        // Bind
        jdbcTemplate.update(
            "UPDATE tenant_app.cases SET client_user_id = ?, client_bound_at = NOW(), client_bound_by = ? WHERE id = ?",
            clientUserId, actorId, caseId);

        auditService.log("CASE_CLIENT_BINDING_UPDATE", "CASE", caseId, "SUCCESS",
            "{\"action\":\"bind\",\"clientUserId\":\"" + clientUserId + "\"}");

        return ResponseEntity.ok(ApiResponse.ok(
            Map.of("caseId", caseId, "clientUserId", clientUserId, "action", "bound"), TenantContextHolder.getRequestId()));
    }
}
